import type { CheckResult, Env, MonitorRow, ServerTelemetry } from '../types';
import { generateId } from '../utils/crypto';
import { validateMonitorUrl } from '../utils/ssrf';
import { handleStateTransition, type TransitionOutcome } from './incidentEngine';

const CONCURRENCY_BATCH_SIZE = 5;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 10_000;
const MAX_TELEMETRY_BYTES = 16 * 1024; // 16 KB safety cap
const USER_AGENT = 'Mozilla/5.0 (compatible; PulseWatch/1.0; +https://pulsewatch-chv.pages.dev)';
const ACCEPT_HEADER = 'text/html,application/json,*/*;q=0.8';
const KNOWN_SELF_WORKER_HOST = 'pulsewatch-worker.pulsewatch-yash.workers.dev';

export interface ScheduledCheckSummary {
  total: number;
  up: number;
  down: number;
  incidentsOpened: number;
  incidentsResolved: number;
  durationMs: number;
}

export interface PingMonitorResult {
  status: 'UP' | 'DOWN';
  statusCode: number | null;
  latencyMs: number;
  checkedAt: string;
  errorMessage: string | null;
  telemetry: ServerTelemetry | null;
  incidentOutcome: TransitionOutcome;
}

export interface CheckOptions {
  /** Hostname of the Worker handling the current request, used to detect self-fetches. */
  selfHost?: string;
}

/**
 * Formats a Date as SQLite-friendly ISO UTC string (`YYYY-MM-DD HH:MM:SS`)
 * matching `datetime('now')` in D1 so string comparisons and date() work reliably.
 */
export function toSqliteUtcTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

function isSelfWorkerTarget(targetHost: string, selfHost?: string): boolean {
  const normalizedTarget = targetHost.toLowerCase();
  if (normalizedTarget === KNOWN_SELF_WORKER_HOST) {
    return true;
  }
  if (selfHost) {
    const normalizedSelf = selfHost.toLowerCase();
    if (normalizedTarget === normalizedSelf) {
      return true;
    }
  }
  return false;
}

function isCloudflareSelfFetchError(message: string): boolean {
  return /same zone|self[- ]?fetch|error code:\s*1000|loop detected|circular/i.test(message);
}

function formatErrorMessage(
  error: unknown,
  timeoutMs: number,
  targetHost: string,
  selfHost?: string
): string {
  if (error instanceof Error && error.name === 'AbortError') {
    return `Request timed out after ${Math.round(timeoutMs / 1000)}s (${timeoutMs}ms)`;
  }

  const raw = error instanceof Error ? error.message : 'Network request failed';

  if (isSelfWorkerTarget(targetHost, selfHost) || isCloudflareSelfFetchError(raw)) {
    return `Cloudflare Workers cannot self-ping the same worker domain (${targetHost}). Monitor an external endpoint instead.`;
  }

  if (/ENOTFOUND|getaddrinfo|NXDOMAIN|no such host|failed to resolve|dns/i.test(raw)) {
    return `DNS lookup failed for ${targetHost}`;
  }

  if (/SSL|TLS|certificate|handshake/i.test(raw)) {
    return `TLS/SSL handshake failed for ${targetHost}`;
  }

  if (/ECONNREFUSED|connection refused/i.test(raw)) {
    return `Connection refused by ${targetHost}`;
  }

  return raw.slice(0, 280);
}

function buildHttpStatusError(
  statusCode: number,
  statusText: string,
  expectedStatus: number,
  targetHost: string,
  selfHost?: string
): string {
  const text = statusText ? ` ${statusText}` : '';
  if (
    targetHost.toLowerCase().endsWith('.workers.dev') &&
    (isSelfWorkerTarget(targetHost, selfHost) || statusCode === 522 || statusCode === 530)
  ) {
    return `HTTP ${statusCode}${text} — Cloudflare Workers cannot self-ping the same worker domain (${targetHost}).`;
  }
  if (statusCode < 200 || statusCode >= 400) {
    return `HTTP ${statusCode}${text} (expected ${expectedStatus})`;
  }
  return `Unexpected HTTP ${statusCode}${text} (expected ${expectedStatus})`;
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<string | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          // Response exceeds safety limit — cancel stream and ignore telemetry
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
  } catch {
    return null;
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function asFiniteNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function pickPercent(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const num = asFiniteNumber(obj[key]);
    if (num !== null && num >= 0 && num <= 100) {
      return Math.round(num * 10) / 10;
    }
  }
  return undefined;
}

function pickNonNegative(
  obj: Record<string, unknown>,
  keys: string[],
  roundInt = false
): number | undefined {
  for (const key of keys) {
    const num = asFiniteNumber(obj[key]);
    if (num !== null && num >= 0) {
      return roundInt ? Math.round(num) : Math.round(num * 10) / 10;
    }
  }
  return undefined;
}

function extractTelemetryFromObject(data: unknown): ServerTelemetry | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const obj = data as Record<string, unknown>;

  const telemetry: ServerTelemetry = {};
  const cpu = pickPercent(obj, ['cpu_percent', 'cpu']);
  const memory = pickPercent(obj, ['memory_percent', 'memory', 'ram_percent']);
  const disk = pickPercent(obj, ['disk_percent', 'disk']);
  const activeUsers = pickNonNegative(obj, ['active_users', 'activeUsers'], true);
  const dbLatencyMs = pickNonNegative(obj, ['db_latency_ms', 'dbLatencyMs']);

  if (cpu !== undefined) telemetry.cpu_percent = cpu;
  if (memory !== undefined) telemetry.memory_percent = memory;
  if (disk !== undefined) telemetry.disk_percent = disk;
  if (activeUsers !== undefined) telemetry.active_users = activeUsers;
  if (dbLatencyMs !== undefined) telemetry.db_latency_ms = dbLatencyMs;

  return Object.keys(telemetry).length > 0 ? telemetry : null;
}

/**
 * Safely reads up to 16 KB of a 2xx JSON response and extracts recognized opt-in
 * server telemetry fields. Returns null for non-JSON or unrecognized payloads.
 */
async function tryExtractTelemetry(response: Response): Promise<ServerTelemetry | null> {
  if (response.status < 200 || response.status >= 300) return null;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) return null;

  try {
    const bodyText = await readBodyWithLimit(response, MAX_TELEMETRY_BYTES);
    if (!bodyText) return null;
    const parsed = JSON.parse(bodyText) as unknown;
    return extractTelemetryFromObject(parsed);
  } catch {
    return null;
  }
}

/**
 * Probes a single HTTP monitor endpoint with SSRF checks, redirect following,
 * browser-compatible headers, and a strict 10-second AbortController timeout.
 */
async function probeEndpoint(monitor: MonitorRow, selfHost?: string): Promise<CheckResult> {
  const checkedAt = toSqliteUtcTimestamp();
  const initialValidation = validateMonitorUrl(monitor.url);

  if (!initialValidation.valid || !initialValidation.normalizedUrl) {
    return {
      monitorId: monitor.id,
      statusCode: null,
      latencyMs: 0,
      isUp: false,
      errorMessage: `Blocked URL: ${initialValidation.reason || 'SSRF validation failed'}`,
      telemetryJson: null,
      checkedAt,
    };
  }

  const parsedTarget = new URL(initialValidation.normalizedUrl);
  const targetHost = parsedTarget.hostname.toLowerCase();

  // Short-circuit explicit self-pings targeting this Worker's own *.workers.dev domain
  if (isSelfWorkerTarget(targetHost, selfHost) && targetHost.endsWith('.workers.dev')) {
    return {
      monitorId: monitor.id,
      statusCode: null,
      latencyMs: 0,
      isUp: false,
      errorMessage: `Cloudflare Workers cannot self-ping the same worker domain (${targetHost}). Monitor an external endpoint instead.`,
      telemetryJson: null,
      checkedAt,
    };
  }

  const controller = new AbortController();
  const requestedTimeout = monitor.timeout_ms && monitor.timeout_ms > 0 ? monitor.timeout_ms : DEFAULT_TIMEOUT_MS;
  const timeoutMs = Math.min(Math.max(requestedTimeout, 1000), MAX_TIMEOUT_MS);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();

  try {
    const response = await fetch(initialValidation.normalizedUrl, {
      method: monitor.method,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: ACCEPT_HEADER,
      },
    });

    const latencyMs = Date.now() - start;
    const statusCode = response.status;
    const isExpected =
      statusCode === monitor.expected_status ||
      (monitor.expected_status === 200 && statusCode >= 200 && statusCode < 400);

    // Layer 2: Opt-in telemetry extraction (non-blocking, max 16 KB)
    const telemetry = isExpected ? await tryExtractTelemetry(response) : null;

    return {
      monitorId: monitor.id,
      statusCode,
      latencyMs,
      isUp: isExpected,
      errorMessage: isExpected
        ? null
        : buildHttpStatusError(
            statusCode,
            response.statusText,
            monitor.expected_status,
            targetHost,
            selfHost
          ),
      telemetryJson: telemetry ? JSON.stringify(telemetry) : null,
      checkedAt,
    };
  } catch (error) {
    const latencyMs = Date.now() - start;
    return {
      monitorId: monitor.id,
      statusCode: null,
      latencyMs,
      isUp: false,
      errorMessage: formatErrorMessage(error, timeoutMs, targetHost, selfHost),
      telemetryJson: null,
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Shared check execution, D1 persistence, and incident transition function used by
 * both manual pings (`POST /api/monitors/:id/ping`) and newly created monitor checks.
 */
export async function checkSingleMonitor(
  db: D1Database,
  env: Env,
  monitor: MonitorRow,
  options: CheckOptions = {}
): Promise<PingMonitorResult> {
  const result = await probeEndpoint(monitor, options.selfHost);
  const status: 'UP' | 'DOWN' = result.isUp ? 'UP' : 'DOWN';

  await db.batch([
    db
      .prepare(
        `INSERT INTO checks (id, monitor_id, status_code, latency_ms, is_up, error_message, telemetry_json, checked_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
      )
      .bind(
        generateId(),
        result.monitorId,
        result.statusCode,
        result.latencyMs,
        result.isUp ? 1 : 0,
        result.errorMessage,
        result.telemetryJson,
        result.checkedAt
      ),
    db
      .prepare(`UPDATE monitors SET last_status = ?1, last_checked_at = ?2 WHERE id = ?3`)
      .bind(status, result.checkedAt, monitor.id),
  ]);

  const incidentOutcome = await handleStateTransition(
    { ...env, DB: db },
    {
      monitor,
      previousStatus: monitor.last_status,
      isUp: result.isUp,
      statusCode: result.statusCode,
      latencyMs: result.latencyMs,
      errorMessage: result.errorMessage,
      checkedAt: result.checkedAt,
    }
  );

  return {
    status,
    statusCode: result.statusCode,
    latencyMs: result.latencyMs,
    checkedAt: result.checkedAt,
    errorMessage: result.errorMessage,
    telemetry: result.telemetryJson ? (JSON.parse(result.telemetryJson) as ServerTelemetry) : null,
    incidentOutcome,
  };
}

/**
 * Fetches all active monitors from D1, checks them in controlled concurrency batches
 * of 5 using the shared probe logic and Promise.allSettled(), persists all check results
 * in a single env.DB.batch() call, and processes UP/DOWN incident transitions.
 */
export async function runScheduledChecks(env: Env): Promise<ScheduledCheckSummary> {
  const startedAt = Date.now();
  const { results: monitors } = await env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE is_active = 1`
  ).all<MonitorRow>();

  if (!monitors || monitors.length === 0) {
    return {
      total: 0,
      up: 0,
      down: 0,
      incidentsOpened: 0,
      incidentsResolved: 0,
      durationMs: Date.now() - startedAt,
    };
  }

  const checkPairs: Array<{ monitor: MonitorRow; result: CheckResult }> = [];

  for (let i = 0; i < monitors.length; i += CONCURRENCY_BATCH_SIZE) {
    const batch = monitors.slice(i, i + CONCURRENCY_BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map((m) => probeEndpoint(m)));

    for (let j = 0; j < settled.length; j++) {
      const outcome = settled[j];
      const monitor = batch[j];
      if (outcome.status === 'fulfilled') {
        checkPairs.push({ monitor, result: outcome.value });
      } else {
        checkPairs.push({
          monitor,
          result: {
            monitorId: monitor.id,
            statusCode: null,
            latencyMs: 0,
            isUp: false,
            errorMessage:
              outcome.reason instanceof Error
                ? outcome.reason.message.slice(0, 280)
                : 'Unexpected checker error',
            telemetryJson: null,
            checkedAt: toSqliteUtcTimestamp(),
          },
        });
      }
    }
  }

  // Persist every check insert and monitor status update in a single D1 batch()
  const statements: D1PreparedStatement[] = [];
  let up = 0;
  let down = 0;

  for (const { monitor, result } of checkPairs) {
    if (result.isUp) up++;
    else down++;

    statements.push(
      env.DB.prepare(
        `INSERT INTO checks (id, monitor_id, status_code, latency_ms, is_up, error_message, telemetry_json, checked_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
      ).bind(
        generateId(),
        result.monitorId,
        result.statusCode,
        result.latencyMs,
        result.isUp ? 1 : 0,
        result.errorMessage,
        result.telemetryJson,
        result.checkedAt
      )
    );
    statements.push(
      env.DB.prepare(
        `UPDATE monitors SET last_status = ?1, last_checked_at = ?2 WHERE id = ?3`
      ).bind(result.isUp ? 'UP' : 'DOWN', result.checkedAt, monitor.id)
    );
  }

  await env.DB.batch(statements);

  // Evaluate state transitions after checks are safely persisted
  let incidentsOpened = 0;
  let incidentsResolved = 0;

  const transitionOutcomes = await Promise.allSettled(
    checkPairs.map(({ monitor, result }) =>
      handleStateTransition(env, {
        monitor,
        previousStatus: monitor.last_status,
        isUp: result.isUp,
        statusCode: result.statusCode,
        latencyMs: result.latencyMs,
        errorMessage: result.errorMessage,
        checkedAt: result.checkedAt,
      })
    )
  );

  for (const outcome of transitionOutcomes) {
    if (outcome.status === 'fulfilled') {
      if (outcome.value === 'opened') incidentsOpened++;
      if (outcome.value === 'resolved') incidentsResolved++;
    } else {
      console.error('[PulseWatch Checker] Incident transition error:', outcome.reason);
    }
  }

  const summary: ScheduledCheckSummary = {
    total: checkPairs.length,
    up,
    down,
    incidentsOpened,
    incidentsResolved,
    durationMs: Date.now() - startedAt,
  };

  console.log('[PulseWatch Checker] Completed scheduled run:', JSON.stringify(summary));
  return summary;
}
