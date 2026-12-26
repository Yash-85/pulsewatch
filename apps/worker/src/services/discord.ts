export const DISCORD_COLOR_DOWN = 15158332; // Red (#E74C3C)
export const DISCORD_COLOR_RECOVERED = 3066993; // Green (#2ECC71)
export const DISCORD_COLOR_TEST = 5793266; // Blurple (#5865F2)

const PUBLIC_WEB_ORIGIN = 'https://pulsewatch-chv.pages.dev';
const ALLOWED_DISCORD_HOSTS = new Set(['discord.com', 'discordapp.com']);
const DISCORD_WEBHOOK_PATH_RE = /^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+\/?$/;

export interface DiscordValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
}

export type DiscordAlertPayload =
  | {
      type: 'down';
      monitorName: string;
      monitorUrl: string;
      workspaceName: string;
      workspaceSlug: string;
      statusCode: number | null;
      errorMessage?: string | null;
      latencyMs?: number | null;
      likelyCause?: string | null;
      topRecommendation?: string | null;
      timestamp: string;
    }
  | {
      type: 'recovered';
      monitorName: string;
      monitorUrl: string;
      workspaceName: string;
      workspaceSlug: string;
      latencyMs?: number | null;
      durationLabel: string;
      timestamp: string;
    }
  | {
      type: 'test';
      workspaceName: string;
      workspaceSlug: string;
      timestamp: string;
    };

export interface DiscordSendResult {
  ok: boolean;
  status: number;
  error?: string;
}

/**
 * Strictly validates that a webhook URL targets Discord's official webhook endpoint
 * to prevent SSRF attacks.
 */
export function validateDiscordWebhookUrl(rawUrl: string): DiscordValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid webhook URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Discord webhook URL must use https://.' };
  }

  if (parsed.username || parsed.password || parsed.port) {
    return { valid: false, reason: 'Discord webhook URL cannot include credentials or custom ports.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DISCORD_HOSTS.has(host)) {
    return {
      valid: false,
      reason: 'Only https://discord.com/api/webhooks/... or https://discordapp.com/api/webhooks/... URLs are allowed.',
    };
  }

  if (!DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname)) {
    return {
      valid: false,
      reason: 'Webhook path must match /api/webhooks/<id>/<token>.',
    };
  }

  // Strip query/hash so callers cannot inject unexpected parameters
  const cleanUrl = `https://${host}${parsed.pathname.replace(/\/+$/, '')}`;
  return { valid: true, normalizedUrl: cleanUrl };
}

/**
 * Masks the secret token suffix of a Discord webhook URL for safe display in the UI.
 */
export function maskDiscordWebhookUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/').filter(Boolean);
    // ["api", "webhooks", "<id>", "<token>"]
    if (parts.length >= 4) {
      const token = parts[3];
      const suffix = token.length > 4 ? token.slice(-4) : '';
      return `https://${parsed.hostname}/api/webhooks/${parts[2]}/••••••••${suffix}`;
    }
    return `https://${parsed.hostname}/api/webhooks/••••••••`;
  } catch {
    return null;
  }
}

function buildStatusPageUrl(slug: string): string {
  return `${PUBLIC_WEB_ORIGIN}/status/${encodeURIComponent(slug)}`;
}

function buildDiscordEmbed(payload: DiscordAlertPayload) {
  const statusUrl = buildStatusPageUrl(payload.workspaceSlug);
  const isoTimestamp = payload.timestamp.includes('T')
    ? payload.timestamp
    : `${payload.timestamp.replace(' ', 'T')}Z`;

  if (payload.type === 'down') {
    const statusText = payload.errorMessage
      ? payload.errorMessage.slice(0, 200)
      : payload.statusCode !== null
        ? `HTTP ${payload.statusCode}`
        : 'Endpoint unreachable';

    const fields = [
      { name: 'URL', value: `\`${payload.monitorUrl}\``, inline: false },
      { name: 'HTTP Status / Error', value: statusText, inline: true },
      {
        name: 'Latency',
        value:
          payload.latencyMs !== null && payload.latencyMs !== undefined
            ? `${payload.latencyMs} ms`
            : '—',
        inline: true,
      },
      { name: 'Timestamp', value: payload.timestamp, inline: true },
    ];

    if (payload.likelyCause) {
      fields.push({
        name: 'Likely Cause',
        value: payload.likelyCause.slice(0, 1000),
        inline: false,
      });
    }
    if (payload.topRecommendation) {
      fields.push({
        name: 'Top Recommendation',
        value: payload.topRecommendation.slice(0, 1000),
        inline: false,
      });
    }

    return {
      title: `🔴 Monitor Down: ${payload.monitorName}`,
      description: `An incident was opened for **${payload.workspaceName}**. [View Public Status Page](${statusUrl})`,
      color: DISCORD_COLOR_DOWN,
      fields,
      footer: { text: 'PulseWatch Monitoring' },
      timestamp: isoTimestamp,
    };
  }

  if (payload.type === 'recovered') {
    return {
      title: `🟢 Monitor Recovered: ${payload.monitorName}`,
      description: `The open incident in **${payload.workspaceName}** is now resolved. [View Public Status Page](${statusUrl})`,
      color: DISCORD_COLOR_RECOVERED,
      fields: [
        { name: 'URL', value: `\`${payload.monitorUrl}\``, inline: false },
        {
          name: 'Latency',
          value: payload.latencyMs !== null && payload.latencyMs !== undefined ? `${payload.latencyMs} ms` : '—',
          inline: true,
        },
        { name: 'Downtime Duration', value: payload.durationLabel, inline: true },
      ],
      footer: { text: 'PulseWatch Monitoring' },
      timestamp: isoTimestamp,
    };
  }

  return {
    title: '⚡ PulseWatch Test Alert',
    description: `Discord notifications are wired up and active for **${payload.workspaceName}**. [View Public Status Page](${statusUrl})`,
    color: DISCORD_COLOR_TEST,
    fields: [
      { name: 'Workspace', value: payload.workspaceName, inline: true },
      { name: 'Timestamp', value: payload.timestamp, inline: true },
    ],
    footer: { text: 'PulseWatch Monitoring' },
    timestamp: isoTimestamp,
  };
}

/**
 * Posts a rich Discord Embed notification to the validated Discord webhook URL.
 * Pass `options.wait = true` for test alerts so Discord returns HTTP 200 with details.
 */
export async function sendDiscordAlert(
  webhookUrl: string,
  payload: DiscordAlertPayload,
  options: { wait?: boolean } = {}
): Promise<DiscordSendResult> {
  const validation = validateDiscordWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      status: 400,
      error: validation.reason || 'Invalid Discord webhook URL.',
    };
  }

  const targetUrl = options.wait ? `${validation.normalizedUrl}?wait=true` : validation.normalizedUrl;
  const embed = buildDiscordEmbed(payload);

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'PulseWatch',
        embeds: [embed],
      }),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const text = await response.text();
        if (text) {
          try {
            const parsed = JSON.parse(text) as { message?: string };
            detail = parsed.message || text;
          } catch {
            detail = text;
          }
        }
      } catch {
        detail = '';
      }
      const errMsg = detail
        ? `Discord API error (${response.status}): ${detail.slice(0, 240)}`
        : `Discord API error (${response.status} ${response.statusText})`;
      console.error(`[PulseWatch Alert][discord] HTTP ${response.status} failed: ${errMsg}`);
      return { ok: false, status: response.status, error: errMsg };
    }

    console.log(
      `[PulseWatch Alert][discord] HTTP ${response.status} sent (${payload.type}) for "${payload.workspaceName}"`
    );
    return { ok: true, status: response.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network error sending Discord alert.';
    console.error('[PulseWatch Alert][discord] Network error:', message);
    return { ok: false, status: 0, error: message };
  }
}
