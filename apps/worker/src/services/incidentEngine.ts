import type { Env, IncidentRow, MonitorLastStatus, MonitorRow } from '../types';
import { generateId } from '../utils/crypto';
import { sendIncidentAlert } from './notifier';

interface OwnerInfo {
  email: string;
  name: string;
  workspace_name: string;
}

export interface StateTransitionInput {
  monitor: MonitorRow;
  previousStatus: MonitorLastStatus;
  isUp: boolean;
  statusCode: number | null;
  errorMessage: string | null;
  checkedAt: string;
}

export type TransitionOutcome = 'opened' | 'resolved' | 'none';

function formatDuration(startedAt: string, resolvedAt: string): string {
  const startMs = Date.parse(startedAt.includes('T') ? startedAt : `${startedAt.replace(' ', 'T')}Z`);
  const endMs = Date.parse(resolvedAt.includes('T') ? resolvedAt : `${resolvedAt.replace(' ', 'T')}Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 'unknown duration';
  }
  const totalSeconds = Math.floor((endMs - startMs) / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}

async function getWorkspaceOwner(env: Env, workspaceId: string): Promise<OwnerInfo | null> {
  return env.DB.prepare(
    `SELECT u.email AS email, u.name AS name, w.name AS workspace_name
     FROM workspaces w
     JOIN users u ON u.id = w.owner_id
     WHERE w.id = ?1
     LIMIT 1`
  )
    .bind(workspaceId)
    .first<OwnerInfo>();
}

/**
 * Evaluates a monitor's status transition and persists incidents + dispatches alerts:
 * - UP/UNKNOWN -> DOWN: opens a new incident (`status = 'open'`) and notifies owner.
 * - DOWN -> UP: resolves the open incident with `resolved_at` and sends a recovery alert.
 */
export async function handleStateTransition(
  env: Env,
  input: StateTransitionInput
): Promise<TransitionOutcome> {
  const { monitor, previousStatus, isUp, statusCode, errorMessage, checkedAt } = input;
  const prev = previousStatus ? previousStatus.toUpperCase() : null;

  // Transition: UP or UNKNOWN -> DOWN
  if ((prev === null || prev === 'UP') && !isUp) {
    const existingOpen = await env.DB.prepare(
      `SELECT id FROM incidents WHERE monitor_id = ?1 AND status = 'open' LIMIT 1`
    )
      .bind(monitor.id)
      .first<{ id: string }>();

    if (existingOpen) {
      return 'none';
    }

    const cause =
      errorMessage ||
      (statusCode !== null
        ? `Unexpected HTTP status ${statusCode} (expected ${monitor.expected_status})`
        : 'Endpoint unreachable');

    await env.DB.prepare(
      `INSERT INTO incidents (id, monitor_id, started_at, resolved_at, status, cause)
       VALUES (?1, ?2, ?3, NULL, 'open', ?4)`
    )
      .bind(generateId(), monitor.id, checkedAt, cause)
      .run();

    const owner = await getWorkspaceOwner(env, monitor.workspace_id);
    if (owner) {
      await sendIncidentAlert(env, {
        type: 'down',
        recipientEmail: owner.email,
        recipientName: owner.name,
        workspaceName: owner.workspace_name,
        monitorName: monitor.name,
        monitorUrl: monitor.url,
        statusCode,
        cause,
        startedAt: checkedAt,
      });
    }

    return 'opened';
  }

  // Transition: DOWN -> UP
  if (prev === 'DOWN' && isUp) {
    const openIncident = await env.DB.prepare(
      `SELECT id, monitor_id, started_at, resolved_at, status, cause
       FROM incidents
       WHERE monitor_id = ?1 AND status = 'open'
       ORDER BY started_at DESC
       LIMIT 1`
    )
      .bind(monitor.id)
      .first<IncidentRow>();

    if (!openIncident) {
      return 'none';
    }

    await env.DB.prepare(
      `UPDATE incidents
       SET status = 'resolved', resolved_at = ?1
       WHERE monitor_id = ?2 AND status = 'open'`
    )
      .bind(checkedAt, monitor.id)
      .run();

    const owner = await getWorkspaceOwner(env, monitor.workspace_id);
    if (owner) {
      await sendIncidentAlert(env, {
        type: 'recovered',
        recipientEmail: owner.email,
        recipientName: owner.name,
        workspaceName: owner.workspace_name,
        monitorName: monitor.name,
        monitorUrl: monitor.url,
        statusCode,
        cause: openIncident.cause,
        startedAt: openIncident.started_at,
        resolvedAt: checkedAt,
        durationLabel: formatDuration(openIncident.started_at, checkedAt),
      });
    }

    return 'resolved';
  }

  return 'none';
}
