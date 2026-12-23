import type { CheckResult, Env, MonitorRow } from '../types';
import { generateId } from '../utils/crypto';
import { validateMonitorUrl } from '../utils/ssrf';
import { handleStateTransition } from './incidentEngine';

const CONCURRENCY_BATCH_SIZE = 5;
const MAX_REDIRECTS = 3;

export interface ScheduledCheckSummary {
  total: number;
  up: number;
  down: number;
  incidentsOpened: number;
  incidentsResolved: number;
  durationMs: number;
}

/**
 * Formats a Date as SQLite-friendly ISO UTC string (`YYYY-MM-DD HH:MM:SS`)
 * matching `datetime('now')` in D1 so string comparisons and date() work reliably.
 */
export function toSqliteUtcTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Executes a single HTTP health check against a monitor with AbortController timeout
 * and SSRF protection across both the target URL and up to 3 redirect hops.
 */
export async function checkSingleEndpoint(monitor: MonitorRow): Promise<CheckResult> {
  const checkedAt = toSqliteUtcTimestamp();
  const initialValidation = validateMonitorUrl(monitor.url);

  if (!initialValidation.valid || !initialValidation.normalizedUrl) {
    return {
      monitorId: monitor.id,
      statusCode: null,
      latencyMs: 0,
      isUp: false,
      errorMessage: `Blocked URL: ${initialValidation.reason || 'SSRF validation failed'}`,
      checkedAt,
    };
  }

  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(monitor.timeout_ms || 10_000, 1000), 30_000);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();

  try {
    let currentUrl = initialValidation.normalizedUrl;
    let response: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      response = await fetch(currentUrl, {
        method: monitor.method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'PulseWatch-Monitor/1.0',
          Accept: '*/*',
        },
      });

      const isRedirect = response.status >= 300 && response.status < 400;
      const location = response.headers.get('location');
      if (isRedirect && location && hop < MAX_REDIRECTS) {
        const nextUrl = new URL(location, currentUrl).toString();
        const nextValidation = validateMonitorUrl(nextUrl);
        if (!nextValidation.valid || !nextValidation.normalizedUrl) {
          return {
            monitorId: monitor.id,
            statusCode: response.status,
            latencyMs: Date.now() - start,
            isUp: false,
            errorMessage: `Blocked redirect target: ${nextValidation.reason || 'SSRF validation failed'}`,
            checkedAt,
          };
        }
        currentUrl = nextValidation.normalizedUrl;
        continue;
      }
      break;
    }

    const latencyMs = Date.now() - start;
    const statusCode = response ? response.status : null;
    const isUp = statusCode === monitor.expected_status;

    return {
      monitorId: monitor.id,
      statusCode,
      latencyMs,
      isUp,
      errorMessage: isUp
        ? null
        : `Expected HTTP ${monitor.expected_status}, received ${statusCode ?? 'no response'}`,
      checkedAt,
    };
  } catch (error) {
    const latencyMs = Date.now() - start;
    const isAbort = error instanceof Error && error.name === 'AbortError';
    const message = isAbort
      ? `Timeout after ${timeoutMs}ms`
      : error instanceof Error
        ? error.message
        : 'Network request failed';

    return {
      monitorId: monitor.id,
      statusCode: null,
      latencyMs,
      isUp: false,
      errorMessage: message.slice(0, 280),
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs one immediate check for a newly created monitor, persists the result,
 * updates last_status, and triggers incident state handling if DOWN.
 */
export async function runImmediateCheck(env: Env, monitor: MonitorRow): Promise<CheckResult> {
  const result = await checkSingleEndpoint(monitor);
  const newStatus = result.isUp ? 'UP' : 'DOWN';

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO checks (id, monitor_id, status_code, latency_ms, is_up, error_message, checked_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    ).bind(
      generateId(),
      result.monitorId,
      result.statusCode,
      result.latencyMs,
      result.isUp ? 1 : 0,
      result.errorMessage,
      result.checkedAt
    ),
    env.DB.prepare(
      `UPDATE monitors SET last_status = ?1, last_checked_at = ?2 WHERE id = ?3`
    ).bind(newStatus, result.checkedAt, monitor.id),
  ]);

  await handleStateTransition(env, {
    monitor,
    previousStatus: monitor.last_status,
    isUp: result.isUp,
    statusCode: result.statusCode,
    errorMessage: result.errorMessage,
    checkedAt: result.checkedAt,
  });

  return result;
}

/**
 * Fetches all active monitors from D1, checks them in controlled concurrency batches
 * of 5 using Promise.allSettled(), persists all check results in a single env.DB.batch()
 * call, and processes UP/DOWN incident transitions.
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
    const settled = await Promise.allSettled(batch.map((m) => checkSingleEndpoint(m)));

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
        `INSERT INTO checks (id, monitor_id, status_code, latency_ms, is_up, error_message, checked_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
      ).bind(
        generateId(),
        result.monitorId,
        result.statusCode,
        result.latencyMs,
        result.isUp ? 1 : 0,
        result.errorMessage,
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
