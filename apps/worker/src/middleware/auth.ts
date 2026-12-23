import { createMiddleware } from 'hono/factory';
import { verify } from 'hono/jwt';
import type { AppEnv } from '../types';

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const secret = c.env.JWT_SECRET;
  if (!secret) {
    return c.json({ error: 'Server authentication is not configured.' }, 500);
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Missing or malformed Authorization header.' }, 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return c.json({ error: 'Missing bearer token.' }, 401);
  }

  try {
    const payload = await verify(token, secret, 'HS256');
    const userId = payload.sub;
    const workspaceId = payload.workspaceId;

    if (typeof userId !== 'string' || !userId || typeof workspaceId !== 'string' || !workspaceId) {
      return c.json({ error: 'Invalid token claims.' }, 401);
    }

    c.set('userId', userId);
    c.set('workspaceId', workspaceId);
    await next();
  } catch {
    return c.json({ error: 'Invalid or expired token.' }, 401);
  }
});
