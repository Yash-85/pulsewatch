import { Hono } from 'hono';
import type { AppEnv, IncidentStatus, MonitorLastStatus, WorkspaceRow } from '../types';

const statusRoutes = new Hono<AppEnv>();

interface DailyCheckAgg {
  monitor_id: string;
  day: string;
  total_checks: number;
  up_checks: number;
}

interface PublicMonitorRow {
  id: string;
  name: string;
  method: string;
  last_status: MonitorLastStatus;
  last_checked_at: string | null;
}

interface PublicIncidentRow {
  id: string;
  monitor_id: string;
  monitor_name: string;
  started_at: string;
  resolved_at: string | null;
  status: IncidentStatus;
  cause: string | null;
}

function getLast90DateKeys(): string[] {
  const days: string[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let offset = 89; offset >= 0; offset--) {
    const d = new Date(today.getTime() - offset * 86_400_000);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

// PUBLIC — GET /api/public/status/:slug (no auth required)
statusRoutes.get('/:slug', async (c) => {
  const slug = c.req.param('slug').trim().toLowerCase();

  const workspace = await c.env.DB.prepare(
    `SELECT id, name, slug, owner_id, created_at
     FROM workspaces
     WHERE slug = ?1
     LIMIT 1`
  )
    .bind(slug)
    .first<WorkspaceRow>();

  if (!workspace) {
    return c.json({ error: 'Status page not found.' }, 404);
  }

  const [monitorsRes, dailyAggRes, incidentsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, name, method, last_status, last_checked_at
       FROM monitors
       WHERE workspace_id = ?1 AND is_active = 1
       ORDER BY created_at ASC`
    )
      .bind(workspace.id)
      .all<PublicMonitorRow>(),
    c.env.DB.prepare(
      `SELECT
         c.monitor_id AS monitor_id,
         date(c.checked_at) AS day,
         COUNT(*) AS total_checks,
         SUM(c.is_up) AS up_checks
       FROM checks c
       JOIN monitors m ON m.id = c.monitor_id
       WHERE m.workspace_id = ?1
         AND m.is_active = 1
         AND c.checked_at >= datetime('now', '-90 days')
       GROUP BY c.monitor_id, date(c.checked_at)`
    )
      .bind(workspace.id)
      .all<DailyCheckAgg>(),
    c.env.DB.prepare(
      `SELECT
         i.id,
         i.monitor_id,
         m.name AS monitor_name,
         i.started_at,
         i.resolved_at,
         i.status,
         i.cause
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       WHERE m.workspace_id = ?1
       ORDER BY i.started_at DESC
       LIMIT 15`
    )
      .bind(workspace.id)
      .all<PublicIncidentRow>(),
  ]);

  const dateKeys = getLast90DateKeys();
  const aggByMonitor = new Map<string, Map<string, DailyCheckAgg>>();

  for (const row of dailyAggRes.results || []) {
    let dayMap = aggByMonitor.get(row.monitor_id);
    if (!dayMap) {
      dayMap = new Map();
      aggByMonitor.set(row.monitor_id, dayMap);
    }
    dayMap.set(row.day, row);
  }

  const activeMonitors = monitorsRes.results || [];
  let downCount = 0;

  const monitors = activeMonitors.map((m) => {
    if (m.last_status === 'DOWN') downCount++;

    const dayMap = aggByMonitor.get(m.id);
    let totalChecks90d = 0;
    let upChecks90d = 0;

    const days90 = dateKeys.map((date) => {
      const agg = dayMap?.get(date);
      if (!agg || agg.total_checks === 0) {
        return {
          date,
          totalChecks: 0,
          upChecks: 0,
          uptimePercent: null,
          status: 'no_data' as const,
        };
      }

      totalChecks90d += agg.total_checks;
      upChecks90d += agg.up_checks;
      const pct = Math.round((agg.up_checks / agg.total_checks) * 10000) / 100;

      const status: 'up' | 'degraded' | 'down' =
        agg.up_checks === agg.total_checks
          ? 'up'
          : agg.up_checks === 0
            ? 'down'
            : 'degraded';

      return {
        date,
        totalChecks: agg.total_checks,
        upChecks: agg.up_checks,
        uptimePercent: pct,
        status,
      };
    });

    const uptime90d =
      totalChecks90d > 0 ? Math.round((upChecks90d / totalChecks90d) * 10000) / 100 : null;

    return {
      id: m.id,
      name: m.name,
      method: m.method,
      last_status: m.last_status,
      last_checked_at: m.last_checked_at,
      uptime_90d: uptime90d,
      days_90: days90,
    };
  });

  const overallStatus: 'operational' | 'degraded' | 'outage' =
    activeMonitors.length === 0
      ? 'operational'
      : downCount === activeMonitors.length
        ? 'outage'
        : downCount > 0
          ? 'degraded'
          : 'operational';

  return c.json({
    workspace: {
      name: workspace.name,
      slug: workspace.slug,
    },
    overallStatus,
    updatedAt: new Date().toISOString(),
    monitors,
    recentIncidents: incidentsRes.results || [],
  });
});

export default statusRoutes;
