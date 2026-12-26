import { Hono } from 'hono';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import {
  maskDiscordWebhookUrl,
  sendDiscordAlert,
  validateDiscordWebhookUrl,
} from '../services/discord';
import type { AppEnv } from '../types';

const alertRoutes = new Hono<AppEnv>();

alertRoutes.use('*', authMiddleware);

interface AlertSettingsRow {
  discord_webhook_url: string | null;
  discord_enabled: number;
  updated_at: string;
}

interface WorkspaceEmailRow {
  workspace_name: string;
  workspace_slug: string;
  owner_email: string;
}

const updateDiscordSchema = z
  .object({
    webhookUrl: z.string().nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((obj) => obj.webhookUrl !== undefined || obj.enabled !== undefined, {
    message: 'Provide webhookUrl and/or enabled to update Discord alert settings.',
  });

const testDiscordSchema = z
  .object({
    webhookUrl: z.string().optional(),
  })
  .optional();

// GET /api/alerts/settings
alertRoutes.get('/settings', async (c) => {
  const workspaceId = c.get('workspaceId');

  const [settingsRow, wsRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT discord_webhook_url, discord_enabled, updated_at
       FROM workspace_alert_settings
       WHERE workspace_id = ?1
       LIMIT 1`
    )
      .bind(workspaceId)
      .first<AlertSettingsRow>(),
    c.env.DB.prepare(
      `SELECT w.name AS workspace_name, w.slug AS workspace_slug, u.email AS owner_email
       FROM workspaces w
       JOIN users u ON u.id = w.owner_id
       WHERE w.id = ?1
       LIMIT 1`
    )
      .bind(workspaceId)
      .first<WorkspaceEmailRow>(),
  ]);

  const hasResendKey = Boolean(c.env.RESEND_API_KEY && c.env.RESEND_API_KEY.trim());
  const fromEmail = c.env.ALERT_FROM_EMAIL?.trim() || 'onboarding@resend.dev';

  return c.json({
    discord: {
      configured: Boolean(settingsRow?.discord_webhook_url),
      enabled: Boolean(settingsRow?.discord_webhook_url && settingsRow.discord_enabled === 1),
      maskedUrl: maskDiscordWebhookUrl(settingsRow?.discord_webhook_url),
      updatedAt: settingsRow?.updated_at ?? null,
    },
    email: {
      configured: hasResendKey,
      provider: hasResendKey ? 'resend' : 'console',
      recipientEmail: wsRow?.owner_email ?? null,
      fromEmail,
      sandboxMode: fromEmail.toLowerCase().endsWith('@resend.dev'),
    },
  });
});

// PUT /api/alerts/discord
alertRoutes.put('/discord', async (c) => {
  const workspaceId = c.get('workspaceId');

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const parsed = updateDiscordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const existing = await c.env.DB.prepare(
    `SELECT discord_webhook_url, discord_enabled, updated_at
     FROM workspace_alert_settings
     WHERE workspace_id = ?1
     LIMIT 1`
  )
    .bind(workspaceId)
    .first<AlertSettingsRow>();

  let nextUrl: string | null = existing?.discord_webhook_url ?? null;
  let nextEnabled = existing?.discord_enabled ?? 1;

  if (parsed.data.webhookUrl !== undefined) {
    const raw = parsed.data.webhookUrl === null ? '' : parsed.data.webhookUrl.trim();
    if (raw === '') {
      // Clear webhook URL and disable
      nextUrl = null;
      nextEnabled = 0;
    } else {
      const validation = validateDiscordWebhookUrl(raw);
      if (!validation.valid || !validation.normalizedUrl) {
        return c.json({ error: validation.reason || 'Invalid Discord webhook URL.' }, 400);
      }
      nextUrl = validation.normalizedUrl;
      // Default to enabled when a webhook URL is newly saved
      nextEnabled = parsed.data.enabled !== undefined ? (parsed.data.enabled ? 1 : 0) : 1;
    }
  } else if (parsed.data.enabled !== undefined) {
    if (parsed.data.enabled && !nextUrl) {
      return c.json(
        { error: 'Save a valid Discord webhook URL before enabling Discord alerts.' },
        400
      );
    }
    nextEnabled = parsed.data.enabled ? 1 : 0;
  }

  await c.env.DB.prepare(
    `INSERT INTO workspace_alert_settings (workspace_id, discord_webhook_url, discord_enabled, updated_at)
     VALUES (?1, ?2, ?3, datetime('now'))
     ON CONFLICT(workspace_id) DO UPDATE SET
       discord_webhook_url = excluded.discord_webhook_url,
       discord_enabled = excluded.discord_enabled,
       updated_at = datetime('now')`
  )
    .bind(workspaceId, nextUrl, nextEnabled)
    .run();

  const updated = await c.env.DB.prepare(
    `SELECT discord_webhook_url, discord_enabled, updated_at
     FROM workspace_alert_settings
     WHERE workspace_id = ?1
     LIMIT 1`
  )
    .bind(workspaceId)
    .first<AlertSettingsRow>();

  return c.json({
    discord: {
      configured: Boolean(updated?.discord_webhook_url),
      enabled: Boolean(updated?.discord_webhook_url && updated.discord_enabled === 1),
      maskedUrl: maskDiscordWebhookUrl(updated?.discord_webhook_url),
      updatedAt: updated?.updated_at ?? null,
    },
  });
});

// POST /api/alerts/discord/test
alertRoutes.post('/discord/test', async (c) => {
  const workspaceId = c.get('workspaceId');

  let body: unknown = undefined;
  const contentType = c.req.header('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      body = await c.req.json();
    } catch {
      body = undefined;
    }
  }

  const parsed = testDiscordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ ok: false, error: 'Invalid request body.' }, 400);
  }

  const [settingsRow, wsRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT discord_webhook_url FROM workspace_alert_settings WHERE workspace_id = ?1 LIMIT 1`
    )
      .bind(workspaceId)
      .first<{ discord_webhook_url: string | null }>(),
    c.env.DB.prepare(
      `SELECT w.name AS workspace_name, w.slug AS workspace_slug, u.email AS owner_email
       FROM workspaces w
       JOIN users u ON u.id = w.owner_id
       WHERE w.id = ?1
       LIMIT 1`
    )
      .bind(workspaceId)
      .first<WorkspaceEmailRow>(),
  ]);

  const providedUrl = parsed.data?.webhookUrl?.trim();
  const targetUrl = providedUrl || settingsRow?.discord_webhook_url || '';

  if (!targetUrl) {
    return c.json(
      { ok: false, error: 'No Discord webhook URL configured. Paste a URL and try again.' },
      400
    );
  }

  const validation = validateDiscordWebhookUrl(targetUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return c.json(
      { ok: false, error: validation.reason || 'Invalid Discord webhook URL.' },
      400
    );
  }

  const result = await sendDiscordAlert(
    validation.normalizedUrl,
    {
      type: 'test',
      workspaceName: wsRow?.workspace_name || 'PulseWatch Workspace',
      workspaceSlug: wsRow?.workspace_slug || 'demo',
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
    },
    { wait: true }
  );

  if (!result.ok) {
    return c.json(
      {
        ok: false,
        status: result.status,
        error: result.error || 'Failed to deliver Discord test alert.',
      },
      result.status === 400 ? 400 : 502
    );
  }

  return c.json({ ok: true, status: result.status });
});

export default alertRoutes;
