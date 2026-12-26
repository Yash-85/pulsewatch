import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { analyzeIncident } from '../services/diagnostics';
import type { AppEnv, IncidentWithMonitorRow } from '../types';

const incidentRoutes = new Hono<AppEnv>();

incidentRoutes.use('*', authMiddleware);

// GET /api/incidents?status=open|resolved
incidentRoutes.get('/', async (c) => {
  const workspaceId = c.get('workspaceId');
  const statusFilter = c.req.query('status');

  let query = `
    SELECT
      i.id,
      i.monitor_id,
      i.started_at,
      i.resolved_at,
      i.status,
      i.cause,
      m.name AS monitor_name,
      m.url AS monitor_url,
      m.method AS monitor_method
    FROM incidents i
    JOIN monitors m ON m.id = i.monitor_id
    WHERE m.workspace_id = ?1
  `;

  const bindings: string[] = [workspaceId];

  if (statusFilter === 'open' || statusFilter === 'resolved') {
    query += ' AND i.status = ?2';
    bindings.push(statusFilter);
  }

  query += ' ORDER BY i.started_at DESC LIMIT 100';

  const stmt = c.env.DB.prepare(query);
  const { results } = await (bindings.length === 2
    ? stmt.bind(bindings[0], bindings[1])
    : stmt.bind(bindings[0])
  ).all<IncidentWithMonitorRow>();

  const incidents = (results || []).map((inc) => ({
    ...inc,
    diagnosis: analyzeIncident(inc),
  }));

  return c.json({ incidents });
});

export default incidentRoutes;
