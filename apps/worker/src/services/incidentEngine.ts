import type { Env, IncidentRow, MonitorLastStatus, MonitorRow } from '../types';
import { generateId } from '../utils/crypto';
import { analyzeIncident } from './diagnostics';
import { sendDiscordAlert } from './discord';
import { sendIncidentAlert } from './notifier';

interface OwnerAlertContext {
  email: string;
  name: string;
  workspace_name: string;
  workspace_slug: string;
  discord_webhook_url: string | null;
  discord_enabled: number | null;
}

export interface StateTransitionInput {
  monitor: MonitorRow;
  previousStatus: MonitorLastStatus;
  isUp: boolean;
  statusCode: number | null;
  latencyMs?: number | null;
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

async function getWorkspaceAlertContext(
  env: Env,
  workspaceId: string
): Promise<OwnerAlertContext | null> {
  return env.DB.prepare(
    `SELECT
       u.email AS email,
       u.name AS name,
       w.name AS workspace_name,
       w.slug AS workspace_slug,
       s.discord_webhook_url AS discord_webhook_url,
       s.discord_enabled AS discord_enabled
     FROM workspaces w
     JOIN users u ON u.id = w.owner_id
     LEFT JOIN workspace_alert_settings s ON s.workspace_id = w.id
     WHERE w.id = ?1
     LIMIT 1`
  )
    .bind(workspaceId)
    .first<OwnerAlertContext>();
}

/**
 * Evaluates a monitor's status transition, persists incidents, and dispatches
 * both Email (Resend) and Discord Webhook alerts concurrently via Promise.allSettled
 * so a rejected or unconfigured channel never blocks the other.
 */
export async function handleStateTransition(
  env: Env,
  input: StateTransitionInput
): Promise<TransitionOutcome> {
  const { monitor, previousStatus, isUp, statusCode, latencyMs = null, errorMessage, checkedAt } =
    input;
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

    const ctx = await getWorkspaceAlertContext(env, monitor.workspace_id);
    if (ctx) {
      const deliveries: Promise<unknown>[] = [
        sendIncidentAlert(env, {
          type: 'down',
          recipientEmail: ctx.email,
          recipientName: ctx.name,
          workspaceName: ctx.workspace_name,
          monitorName: monitor.name,
          monitorUrl: monitor.url,
          statusCode,
          cause,
          startedAt: checkedAt,
        }),
      ];

      if (ctx.discord_webhook_url && ctx.discord_enabled === 1) {
        const diagnosis = analyzeIncident({ cause, status: 'open' });
        deliveries.push(
          sendDiscordAlert(ctx.discord_webhook_url, {
            type: 'down',
            monitorName: monitor.name,
            monitorUrl: monitor.url,
            workspaceName: ctx.workspace_name,
            workspaceSlug: ctx.workspace_slug,
            statusCode,
            errorMessage: cause,
            latencyMs,
            likelyCause: diagnosis.likelyCause,
            topRecommendation: diagnosis.recommendations[0] ?? null,
            timestamp: checkedAt,
          })
        );
      }

      await Promise.allSettled(deliveries);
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

    const ctx = await getWorkspaceAlertContext(env, monitor.workspace_id);
    if (ctx) {
      const durationLabel = formatDuration(openIncident.started_at, checkedAt);
      const deliveries: Promise<unknown>[] = [
        sendIncidentAlert(env, {
          type: 'recovered',
          recipientEmail: ctx.email,
          recipientName: ctx.name,
          workspaceName: ctx.workspace_name,
          monitorName: monitor.name,
          monitorUrl: monitor.url,
          statusCode,
          cause: openIncident.cause,
          startedAt: openIncident.started_at,
          resolvedAt: checkedAt,
          durationLabel,
        }),
      ];

      if (ctx.discord_webhook_url && ctx.discord_enabled === 1) {
        deliveries.push(
          sendDiscordAlert(ctx.discord_webhook_url, {
            type: 'recovered',
            monitorName: monitor.name,
            monitorUrl: monitor.url,
            workspaceName: ctx.workspace_name,
            workspaceSlug: ctx.workspace_slug,
            latencyMs,
            durationLabel,
            timestamp: checkedAt,
          })
        );
      }

      await Promise.allSettled(deliveries);
    }

    return 'resolved';
  }

  return 'none';
}
