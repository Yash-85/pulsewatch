import { Hono } from 'hono';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import { checkSingleMonitor } from '../services/checker';
import { analyzeMonitorHealth, parseTelemetryJson } from '../services/diagnostics';
import type { AppEnv, CheckRow, IncidentRow, MetricsRange, MonitorRow } from '../types';
import { generateId } from '../utils/crypto';
import { validateMonitorUrl } from '../utils/ssrf';

const monitorRoutes = new Hono<AppEnv>();

// Protect every monitors endpoint with JWT auth
monitorRoutes.use('*', authMiddleware);

const httpMethodEnum = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);

const SAMPLE_MONITORS = [
  {
    name: 'PulseWatch Web',
    url: 'https://pulsewatch-chv.pages.dev',
    method: 'GET' as const,
    expected_status: 200,
    timeout_ms: 10000,
  },
  {
    name: 'JSONPlaceholder API',
    url: 'https://jsonplaceholder.typicode.com/posts/1',
    method: 'GET' as const,
    expected_status: 200,
    timeout_ms: 10000,
  },
  {
    name: 'DummyJSON Health',
    url: 'https://dummyjson.com/test',
    method: 'GET' as const,
    expected_status: 200,
    timeout_ms: 10000,
  },
];

function normalizeUrlForDedup(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

const createMonitorSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  url: z.string().trim().url('URL must be a valid http(s) URL.').max(2048),
  method: httpMethodEnum.default('GET'),
  expected_status: z.number().int().min(100).max(599).default(200),
  timeout_ms: z.number().int().min(1000).max(30000).default(10000),
  is_active: z.boolean().default(true),
});

const updateMonitorSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    url: z.string().trim().url().max(2048).optional(),
    method: httpMethodEnum.optional(),
    expected_status: z.number().int().min(100).max(599).optional(),
    timeout_ms: z.number().int().min(1000).max(30000).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update.',
  });

const rangeQuerySchema = z.enum(['24h', '7d', '30d']).default('24h');

function rangeToSqliteOffset(range: MetricsRange): string {
  switch (range) {
    case '7d':
      return '-7 days';
    case '30d':
      return '-30 days';
    case '24h':
    default:
      return '-24 hours';
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function roundPct(up: number, total: number): number | null {
  if (total === 0) return null;
  return Math.round((up / total) * 10000) / 100;
}

// GET /api/monitors
monitorRoutes.get('/', async (c) => {
  const workspaceId = c.get('workspaceId');

  const [monitorsRes, statsRes, recentBarsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
       FROM monitors
       WHERE workspace_id = ?1
       ORDER BY created_at DESC`
    )
      .bind(workspaceId)
      .all<MonitorRow>(),
    c.env.DB.prepare(
      `SELECT
         c.monitor_id AS monitor_id,
         COUNT(*) AS total_checks,
         SUM(c.is_up) AS up_checks,
         AVG(c.latency_ms) AS avg_latency_ms
       FROM checks c
       JOIN monitors m ON m.id = c.monitor_id
       WHERE m.workspace_id = ?1
         AND c.checked_at >= datetime('now', '-24 hours')
       GROUP BY c.monitor_id`
    )
      .bind(workspaceId)
      .all<{
        monitor_id: string;
        total_checks: number;
        up_checks: number;
        avg_latency_ms: number;
      }>(),
    c.env.DB.prepare(
      `SELECT id, monitor_id, status_code, latency_ms, is_up, error_message, checked_at
       FROM (
         SELECT
           c.id,
           c.monitor_id,
           c.status_code,
           c.latency_ms,
           c.is_up,
           c.error_message,
           c.checked_at,
           ROW_NUMBER() OVER (PARTITION BY c.monitor_id ORDER BY c.checked_at DESC) AS rn
         FROM checks c
         JOIN monitors m ON m.id = c.monitor_id
         WHERE m.workspace_id = ?1
       )
       WHERE rn <= 24
       ORDER BY checked_at ASC`
    )
      .bind(workspaceId)
      .all<CheckRow>(),
  ]);

  const statsMap = new Map(
    (statsRes.results || []).map((s) => [s.monitor_id, s])
  );

  const barsMap = new Map<string, CheckRow[]>();
  for (const row of recentBarsRes.results || []) {
    const list = barsMap.get(row.monitor_id) || [];
    list.push(row);
    barsMap.set(row.monitor_id, list);
  }

  const monitors = (monitorsRes.results || []).map((m) => {
    const stat = statsMap.get(m.id);
    const bars = barsMap.get(m.id) || [];
    const latest = bars.length > 0 ? bars[bars.length - 1] : null;

    return {
      ...m,
      is_active: m.is_active === 1,
      latest_status_code: latest?.status_code ?? null,
      latest_error_message: latest?.error_message ?? null,
      uptime_24h: stat ? roundPct(stat.up_checks, stat.total_checks) : null,
      avg_latency_ms: stat ? Math.round(stat.avg_latency_ms) : null,
      last_24_checks: bars.map((b) => ({
        status_code: b.status_code,
        latency_ms: b.latency_ms,
        is_up: b.is_up === 1,
        checked_at: b.checked_at,
      })),
    };
  });

  return c.json({ monitors });
});

// POST /api/monitors
monitorRoutes.post('/', async (c) => {
  const workspaceId = c.get('workspaceId');

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const parsed = createMonitorSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const ssrf = validateMonitorUrl(parsed.data.url);
  if (!ssrf.valid || !ssrf.normalizedUrl) {
    return c.json({ error: ssrf.reason || 'URL is not allowed.' }, 400);
  }

  const id = generateId();
  await c.env.DB.prepare(
    `INSERT INTO monitors (id, workspace_id, name, url, method, expected_status, timeout_ms, is_active)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
  )
    .bind(
      id,
      workspaceId,
      parsed.data.name,
      ssrf.normalizedUrl,
      parsed.data.method,
      parsed.data.expected_status,
      parsed.data.timeout_ms,
      parsed.data.is_active ? 1 : 0
    )
    .run();

  const createdMonitor = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1
     LIMIT 1`
  )
    .bind(id)
    .first<MonitorRow>();

  if (!createdMonitor) {
    return c.json({ error: 'Failed to retrieve created monitor.' }, 500);
  }

  // Trigger one immediate initial check using the shared check engine
  const selfHost = (() => {
    try {
      return new URL(c.req.url).hostname;
    } catch {
      return undefined;
    }
  })();
  const initialCheck = await checkSingleMonitor(c.env.DB, c.env, createdMonitor, { selfHost });

  const updatedMonitor = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1
     LIMIT 1`
  )
    .bind(id)
    .first<MonitorRow>();

  return c.json(
    {
      monitor: updatedMonitor
        ? { ...updatedMonitor, is_active: updatedMonitor.is_active === 1 }
        : { ...createdMonitor, is_active: createdMonitor.is_active === 1 },
      initialCheck,
    },
    201
  );
});

// POST /api/monitors/samples — seed 3 reliable starter monitors with live initial pings
monitorRoutes.post('/samples', async (c) => {
  const workspaceId = c.get('workspaceId');

  const existingRes = await c.env.DB.prepare(
    `SELECT url FROM monitors WHERE workspace_id = ?1`
  )
    .bind(workspaceId)
    .all<{ url: string }>();

  const existingUrls = new Set(
    (existingRes.results || []).map((row) => normalizeUrlForDedup(row.url))
  );

  const toCreate = SAMPLE_MONITORS.filter(
    (sample) => !existingUrls.has(normalizeUrlForDedup(sample.url))
  );
  const skipped = SAMPLE_MONITORS.length - toCreate.length;

  if (toCreate.length === 0) {
    return c.json(
      {
        created: [],
        skipped,
        message: 'Sample monitors are already loaded',
      },
      200
    );
  }

  const insertedIds: string[] = [];
  const insertStatements = toCreate.map((sample) => {
    const id = generateId();
    insertedIds.push(id);
    return c.env.DB.prepare(
      `INSERT INTO monitors (id, workspace_id, name, url, method, expected_status, timeout_ms, is_active)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1)`
    ).bind(
      id,
      workspaceId,
      sample.name,
      sample.url,
      sample.method,
      sample.expected_status,
      sample.timeout_ms
    );
  });

  await c.env.DB.batch(insertStatements);

  const placeholders = insertedIds.map((_, i) => `?${i + 1}`).join(', ');
  const { results: createdRows } = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id IN (${placeholders})`
  )
    .bind(...insertedIds)
    .all<MonitorRow>();

  const selfHost = (() => {
    try {
      return new URL(c.req.url).hostname;
    } catch {
      return undefined;
    }
  })();

  await Promise.allSettled(
    (createdRows || []).map((monitor) =>
      checkSingleMonitor(c.env.DB, c.env, monitor, { selfHost })
    )
  );

  const { results: updatedRows } = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id IN (${placeholders})
     ORDER BY created_at ASC`
  )
    .bind(...insertedIds)
    .all<MonitorRow>();

  const created = (updatedRows || []).map((m) => ({
    ...m,
    is_active: m.is_active === 1,
  }));

  const message =
    skipped === 0
      ? `Loaded ${created.length} sample monitors with live pings!`
      : `Loaded ${created.length} sample ${created.length === 1 ? 'monitor' : 'monitors'} with live pings! (${skipped} already existed)`;

  return c.json({ created, skipped, message }, 201);
});

// PATCH /api/monitors/:id
monitorRoutes.patch('/:id', async (c) => {
  const workspaceId = c.get('workspaceId');
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1 AND workspace_id = ?2
     LIMIT 1`
  )
    .bind(id, workspaceId)
    .first<MonitorRow>();

  if (!existing) {
    return c.json({ error: 'Monitor not found.' }, 404);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const parsed = updateMonitorSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  let nextUrl = existing.url;
  if (parsed.data.url !== undefined) {
    const ssrf = validateMonitorUrl(parsed.data.url);
    if (!ssrf.valid || !ssrf.normalizedUrl) {
      return c.json({ error: ssrf.reason || 'URL is not allowed.' }, 400);
    }
    nextUrl = ssrf.normalizedUrl;
  }

  const nextName = parsed.data.name ?? existing.name;
  const nextMethod = parsed.data.method ?? existing.method;
  const nextExpectedStatus = parsed.data.expected_status ?? existing.expected_status;
  const nextTimeoutMs = parsed.data.timeout_ms ?? existing.timeout_ms;
  const nextIsActive =
    parsed.data.is_active !== undefined ? (parsed.data.is_active ? 1 : 0) : existing.is_active;

  await c.env.DB.prepare(
    `UPDATE monitors
     SET name = ?1, url = ?2, method = ?3, expected_status = ?4, timeout_ms = ?5, is_active = ?6
     WHERE id = ?7 AND workspace_id = ?8`
  )
    .bind(
      nextName,
      nextUrl,
      nextMethod,
      nextExpectedStatus,
      nextTimeoutMs,
      nextIsActive,
      id,
      workspaceId
    )
    .run();

  const updated = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1 AND workspace_id = ?2
     LIMIT 1`
  )
    .bind(id, workspaceId)
    .first<MonitorRow>();

  return c.json({
    monitor: updated ? { ...updated, is_active: updated.is_active === 1 } : null,
  });
});

// POST /api/monitors/:id/ping — run an immediate manual health check
monitorRoutes.post('/:id/ping', async (c) => {
  const workspaceId = c.get('workspaceId');
  const id = c.req.param('id');

  const monitor = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1 AND workspace_id = ?2
     LIMIT 1`
  )
    .bind(id, workspaceId)
    .first<MonitorRow>();

  if (!monitor) {
    return c.json({ error: 'Monitor not found.' }, 404);
  }

  const selfHost = (() => {
    try {
      return new URL(c.req.url).hostname;
    } catch {
      return undefined;
    }
  })();

  const result = await checkSingleMonitor(c.env.DB, c.env, monitor, { selfHost });

  return c.json({
    status: result.status,
    statusCode: result.statusCode,
    latencyMs: result.latencyMs,
    checkedAt: result.checkedAt,
    errorMessage: result.errorMessage,
  });
});

// DELETE /api/monitors/:id
monitorRoutes.delete('/:id', async (c) => {
  const workspaceId = c.get('workspaceId');
  const id = c.req.param('id');

  const result = await c.env.DB.prepare(
    `DELETE FROM monitors WHERE id = ?1 AND workspace_id = ?2`
  )
    .bind(id, workspaceId)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    return c.json({ error: 'Monitor not found.' }, 404);
  }

  return c.json({ deleted: true, id });
});

// GET /api/monitors/:id — monitor detail with root-cause diagnosis
monitorRoutes.get('/:id', async (c) => {
  const workspaceId = c.get('workspaceId');
  const id = c.req.param('id');

  const monitor = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1 AND workspace_id = ?2
     LIMIT 1`
  )
    .bind(id, workspaceId)
    .first<MonitorRow>();

  if (!monitor) {
    return c.json({ error: 'Monitor not found.' }, 404);
  }

  const { results: recentRows } = await c.env.DB.prepare(
    `SELECT id, monitor_id, status_code, latency_ms, is_up, error_message, telemetry_json, checked_at
     FROM checks
     WHERE monitor_id = ?1
     ORDER BY checked_at DESC
     LIMIT 24`
  )
    .bind(id)
    .all<CheckRow>();

  const recentChecks = recentRows || [];
  const latestCheck = recentChecks[0] ?? null;
  const diagnosis = analyzeMonitorHealth(latestCheck, recentChecks);

  const telemetryHistory = [...recentChecks]
    .reverse()
    .map((row) => {
      const telemetry = parseTelemetryJson(row.telemetry_json);
      return telemetry ? { checked_at: row.checked_at, telemetry } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const latestTelemetry =
    telemetryHistory.length > 0 ? telemetryHistory[telemetryHistory.length - 1].telemetry : null;

  return c.json({
    monitor: { ...monitor, is_active: monitor.is_active === 1 },
    latestCheck: latestCheck ? { ...latestCheck, is_up: latestCheck.is_up === 1 } : null,
    latestTelemetry,
    telemetryHistory,
    diagnosis,
  });
});

// GET /api/monitors/:id/metrics?range=24h|7d|30d
monitorRoutes.get('/:id/metrics', async (c) => {
  const workspaceId = c.get('workspaceId');
  const id = c.req.param('id');

  const rangeParsed = rangeQuerySchema.safeParse(c.req.query('range') || '24h');
  if (!rangeParsed.success) {
    return c.json({ error: 'Invalid range parameter. Use 24h, 7d, or 30d.' }, 400);
  }
  const range = rangeParsed.data;
  const offset = rangeToSqliteOffset(range);

  const monitor = await c.env.DB.prepare(
    `SELECT id, workspace_id, name, url, method, expected_status, timeout_ms, is_active, last_status, last_checked_at, created_at
     FROM monitors
     WHERE id = ?1 AND workspace_id = ?2
     LIMIT 1`
  )
    .bind(id, workspaceId)
    .first<MonitorRow>();

  if (!monitor) {
    return c.json({ error: 'Monitor not found.' }, 404);
  }

  const [checksRes, recentChecksRes, incidentsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, monitor_id, status_code, latency_ms, is_up, error_message, checked_at
       FROM checks
       WHERE monitor_id = ?1
         AND checked_at >= datetime('now', ?2)
       ORDER BY checked_at ASC`
    )
      .bind(id, offset)
      .all<CheckRow>(),
    c.env.DB.prepare(
      `SELECT id, monitor_id, status_code, latency_ms, is_up, error_message, telemetry_json, checked_at
       FROM checks
       WHERE monitor_id = ?1
       ORDER BY checked_at DESC
       LIMIT 50`
    )
      .bind(id)
      .all<CheckRow>(),
    c.env.DB.prepare(
      `SELECT id, monitor_id, started_at, resolved_at, status, cause
       FROM incidents
       WHERE monitor_id = ?1
       ORDER BY started_at DESC
       LIMIT 50`
    )
      .bind(id)
      .all<IncidentRow>(),
  ]);

  const seriesRows = checksRes.results || [];
  const totalChecks = seriesRows.length;
  const upChecks = seriesRows.filter((r) => r.is_up === 1).length;
  const latenciesSorted = seriesRows.map((r) => r.latency_ms).sort((a, b) => a - b);
  const avgLatencyMs =
    totalChecks > 0
      ? Math.round(latenciesSorted.reduce((sum, v) => sum + v, 0) / totalChecks)
      : null;

  const recentList = recentChecksRes.results || [];
  const latestCheck = recentList[0] ?? null;
  const diagnosis = analyzeMonitorHealth(latestCheck, recentList);

  const telemetryHistory = [...recentList]
    .reverse()
    .map((row) => {
      const telemetry = parseTelemetryJson(row.telemetry_json);
      return telemetry ? { checked_at: row.checked_at, telemetry } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const latestTelemetry =
    telemetryHistory.length > 0 ? telemetryHistory[telemetryHistory.length - 1].telemetry : null;

  return c.json({
    range,
    monitor: { ...monitor, is_active: monitor.is_active === 1 },
    latestTelemetry,
    telemetryHistory,
    diagnosis,
    summary: {
      totalChecks,
      upChecks,
      uptimePercent: roundPct(upChecks, totalChecks),
      avgLatencyMs,
      p50: percentile(latenciesSorted, 50),
      p95: percentile(latenciesSorted, 95),
      p99: percentile(latenciesSorted, 99),
    },
    latencySeries: seriesRows.map((r) => ({
      checked_at: r.checked_at,
      latency_ms: r.latency_ms,
      status_code: r.status_code,
      is_up: r.is_up === 1,
      error_message: r.error_message,
    })),
    recentChecks: (recentChecksRes.results || []).map((r) => ({
      ...r,
      is_up: r.is_up === 1,
    })),
    incidents: incidentsRes.results || [],
  });
});

export default monitorRoutes;
