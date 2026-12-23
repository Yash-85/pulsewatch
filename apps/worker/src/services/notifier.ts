import type { Env } from '../types';

export interface IncidentAlertPayload {
  type: 'down' | 'recovered';
  recipientEmail: string;
  recipientName: string;
  workspaceName: string;
  monitorName: string;
  monitorUrl: string;
  statusCode: number | null;
  cause?: string | null;
  startedAt: string;
  resolvedAt?: string;
  durationLabel?: string;
}

const DEFAULT_FROM_EMAIL = 'onboarding@resend.dev';
const RESEND_API_URL = 'https://api.resend.com/emails';

function buildAlertContent(payload: IncidentAlertPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const isDown = payload.type === 'down';
  const subject = isDown
    ? `[DOWN] ${payload.monitorName} is unreachable (${payload.workspaceName})`
    : `[RECOVERED] ${payload.monitorName} is back UP (${payload.workspaceName})`;

  const statusLine = isDown ? 'DOWN — Incident Opened' : 'UP — Incident Resolved';
  const detailLine = isDown
    ? payload.cause || (payload.statusCode ? `HTTP ${payload.statusCode}` : 'Request failed')
    : `Recovered after ${payload.durationLabel || 'a brief interruption'}`;

  const text = [
    `Hi ${payload.recipientName},`,
    '',
    `${statusLine}`,
    `Workspace: ${payload.workspaceName}`,
    `Monitor:   ${payload.monitorName}`,
    `URL:       ${payload.monitorUrl}`,
    `Details:   ${detailLine}`,
    `Started:   ${payload.startedAt}`,
    ...(payload.resolvedAt ? [`Resolved:  ${payload.resolvedAt}`] : []),
    '',
    '— PulseWatch',
  ].join('\n');

  const accent = isDown ? '#EF4444' : '#10B981';
  const badgeBg = isDown ? '#2A0A0E' : '#052E23';

  const html = `
  <div style="background:#0B0F19;color:#F9FAFB;font-family:Inter,Arial,sans-serif;padding:24px;border-radius:12px;">
    <div style="max-width:560px;margin:0 auto;background:#111827;border:1px solid #1F2937;border-radius:12px;padding:24px;">
      <span style="display:inline-block;padding:4px 10px;border-radius:9999px;background:${badgeBg};color:${accent};font-family:monospace;font-size:12px;font-weight:600;border:1px solid ${accent}55;">
        ${isDown ? 'INCIDENT OPENED' : 'INCIDENT RESOLVED'}
      </span>
      <h2 style="margin:14px 0 6px;font-size:20px;color:#F9FAFB;">${escapeHtml(payload.monitorName)}</h2>
      <p style="margin:0 0 18px;font-family:monospace;font-size:13px;color:#9CA3AF;">${escapeHtml(payload.monitorUrl)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;color:#D1D5DB;">
        <tr><td style="padding:6px 0;color:#848B98;">Workspace</td><td style="padding:6px 0;text-align:right;">${escapeHtml(payload.workspaceName)}</td></tr>
        <tr><td style="padding:6px 0;color:#848B98;">Details</td><td style="padding:6px 0;text-align:right;color:${accent};">${escapeHtml(detailLine)}</td></tr>
        <tr><td style="padding:6px 0;color:#848B98;">Started</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escapeHtml(payload.startedAt)}</td></tr>
        ${
          payload.resolvedAt
            ? `<tr><td style="padding:6px 0;color:#848B98;">Resolved</td><td style="padding:6px 0;text-align:right;font-family:monospace;">${escapeHtml(payload.resolvedAt)}</td></tr>`
            : ''
        }
      </table>
      <p style="margin:20px 0 0;font-size:12px;color:#848B98;">Sent by PulseWatch Monitoring</p>
    </div>
  </div>`;

  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sends an incident alert email via Resend API when RESEND_API_KEY is configured,
 * otherwise logs the alert payload cleanly to stdout for local development.
 */
export async function sendIncidentAlert(
  env: Env,
  payload: IncidentAlertPayload
): Promise<{ sent: boolean; mode: 'resend' | 'console' }> {
  const { subject, text, html } = buildAlertContent(payload);
  const from = env.ALERT_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;

  if (!env.RESEND_API_KEY || !env.RESEND_API_KEY.trim()) {
    console.log(
      '[PulseWatch Alert][console]',
      JSON.stringify({
        type: payload.type,
        to: payload.recipientEmail,
        from,
        subject,
        monitor: payload.monitorName,
        url: payload.monitorUrl,
        cause: payload.cause ?? null,
        startedAt: payload.startedAt,
        resolvedAt: payload.resolvedAt ?? null,
        durationLabel: payload.durationLabel ?? null,
      })
    );
    return { sent: false, mode: 'console' };
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [payload.recipientEmail],
        subject,
        text,
        html,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      console.error(
        `[PulseWatch Alert][resend] HTTP ${response.status} failed for ${payload.recipientEmail}: ${errorBody.slice(0, 300)}`
      );
      return { sent: false, mode: 'resend' };
    }

    console.log(
      `[PulseWatch Alert][resend] HTTP ${response.status} sent (${payload.type}) to ${payload.recipientEmail} for "${payload.monitorName}"`
    );
    return { sent: true, mode: 'resend' };
  } catch (error) {
    console.error('[PulseWatch Alert][resend] Network error:', error);
    return { sent: false, mode: 'resend' };
  }
}
