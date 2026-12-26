import { Hono } from 'hono';
import { cors } from 'hono/cors';
import alertRoutes from './routes/alerts';
import authRoutes from './routes/auth';
import incidentRoutes from './routes/incidents';
import monitorRoutes from './routes/monitors';
import statusRoutes from './routes/status';
import { runScheduledChecks } from './services/checker';
import type { AppEnv, Env } from './types';

const app = new Hono<AppEnv>();

const isAllowedOrigin = (origin: string, envAllowedOrigin?: string): boolean => {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1' || host === '::1')
    ) {
      return true;
    }

    if (
      parsed.protocol === 'https:' &&
      host.endsWith('.pages.dev') &&
      host.length > '.pages.dev'.length
    ) {
      return true;
    }

    if (envAllowedOrigin) {
      const configured = envAllowedOrigin
        .split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean);
      const normalized = origin.replace(/\/+$/, '');
      if (configured.includes(normalized)) {
        return true;
      }
    }

    return false;
  } catch {
    return false;
  }
};

app.use(
  '*',
  cors({
    origin: (origin, c) => {
      if (!origin) return '*';
      return isAllowedOrigin(origin, c.env.ALLOWED_ORIGIN) ? origin : '';
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  })
);

// Health check
app.get('/api/health', async (c) => {
  try {
    const result = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    return c.json({
      status: 'ok',
      service: 'pulsewatch-worker',
      db: result?.ok === 1 ? 'connected' : 'unexpected_result',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Database connection failed';
    return c.json(
      {
        status: 'error',
        service: 'pulsewatch-worker',
        db: 'disconnected',
        error: message,
        timestamp: new Date().toISOString(),
      },
      500
    );
  }
});

// Mount routes
app.route('/api/auth', authRoutes);
app.route('/api/alerts', alertRoutes);
app.route('/api/monitors', monitorRoutes);
app.route('/api/incidents', incidentRoutes);
app.route('/api/public/status', statusRoutes);

// Global 404 & error handlers
app.notFound((c) => c.json({ error: 'Route not found.' }, 404));

app.onError((err, c) => {
  console.error('[PulseWatch Worker] Unhandled error:', err);
  return c.json({ error: 'Internal server error.' }, 500);
});

async function runRetentionCleanup(env: Env): Promise<void> {
  try {
    const result = await env.DB.prepare(
      `DELETE FROM checks WHERE checked_at < datetime('now', '-30 days')`
    ).run();
    console.log(
      `[PulseWatch Retention] Deleted ${result.meta.changes ?? 0} check rows older than 30 days.`
    );
  } catch (error) {
    console.error('[PulseWatch Retention] Cleanup failed:', error);
  }
}

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === '0 0 * * *') {
      ctx.waitUntil(runRetentionCleanup(env));
      return;
    }
    ctx.waitUntil(runScheduledChecks(env));
  },
};
