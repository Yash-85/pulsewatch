import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import type { AppEnv, PublicUser, UserRow, WorkspaceRow } from '../types';
import {
  generateId,
  hashPassword,
  shortRandomSuffix,
  slugify,
  verifyPassword,
} from '../utils/crypto';

const authRoutes = new Hono<AppEnv>();

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  workspaceName: z.string().trim().min(2).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    created_at: row.created_at,
  };
}

async function issueJwt(secret: string, userId: string, workspaceId: string, email: string) {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      sub: userId,
      workspaceId,
      email,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    },
    secret,
    'HS256'
  );
}

async function generateUniqueWorkspaceSlug(db: D1Database, baseName: string): Promise<string> {
  const baseSlug = slugify(baseName);
  const existing = await db
    .prepare('SELECT id FROM workspaces WHERE slug = ?1 LIMIT 1')
    .bind(baseSlug)
    .first<{ id: string }>();

  if (!existing) return baseSlug;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `${baseSlug}-${shortRandomSuffix(4)}`;
    const conflict = await db
      .prepare('SELECT id FROM workspaces WHERE slug = ?1 LIMIT 1')
      .bind(candidate)
      .first<{ id: string }>();
    if (!conflict) return candidate;
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}

// POST /api/auth/register
authRoutes.post('/register', async (c) => {
  if (!c.env.JWT_SECRET) {
    return c.json({ error: 'Server authentication is not configured.' }, 500);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const { name, email, password, workspaceName } = parsed.data;

  const existingUser = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?1 LIMIT 1')
    .bind(email)
    .first<{ id: string }>();

  if (existingUser) {
    return c.json({ error: 'An account with this email already exists.' }, 409);
  }

  const userId = generateId();
  const workspaceId = generateId();
  const finalWorkspaceName = workspaceName || `${name}'s Workspace`;
  const workspaceSlug = await generateUniqueWorkspaceSlug(c.env.DB, finalWorkspaceName);
  const passwordHash = await hashPassword(password);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, email, name, password_hash)
       VALUES (?1, ?2, ?3, ?4)`
    ).bind(userId, email, name, passwordHash),
    c.env.DB.prepare(
      `INSERT INTO workspaces (id, name, slug, owner_id)
       VALUES (?1, ?2, ?3, ?4)`
    ).bind(workspaceId, finalWorkspaceName, workspaceSlug, userId),
  ]);

  const [userRow, workspaceRow] = await Promise.all([
    c.env.DB.prepare(
      'SELECT id, email, name, password_hash, created_at FROM users WHERE id = ?1 LIMIT 1'
    )
      .bind(userId)
      .first<UserRow>(),
    c.env.DB.prepare(
      'SELECT id, name, slug, owner_id, created_at FROM workspaces WHERE id = ?1 LIMIT 1'
    )
      .bind(workspaceId)
      .first<WorkspaceRow>(),
  ]);

  const token = await issueJwt(c.env.JWT_SECRET, userId, workspaceId, email);

  return c.json(
    {
      token,
      user: userRow ? toPublicUser(userRow) : { id: userId, email, name, created_at: new Date().toISOString() },
      workspace: workspaceRow,
    },
    201
  );
});

// POST /api/auth/login
authRoutes.post('/login', async (c) => {
  if (!c.env.JWT_SECRET) {
    return c.json({ error: 'Server authentication is not configured.' }, 500);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed.', details: parsed.error.flatten().fieldErrors },
      400
    );
  }

  const { email, password } = parsed.data;

  const userRow = await c.env.DB.prepare(
    'SELECT id, email, name, password_hash, created_at FROM users WHERE email = ?1 LIMIT 1'
  )
    .bind(email)
    .first<UserRow>();

  if (!userRow) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const valid = await verifyPassword(password, userRow.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const workspaceRow = await c.env.DB.prepare(
    'SELECT id, name, slug, owner_id, created_at FROM workspaces WHERE owner_id = ?1 ORDER BY created_at ASC LIMIT 1'
  )
    .bind(userRow.id)
    .first<WorkspaceRow>();

  if (!workspaceRow) {
    return c.json({ error: 'No workspace found for this account.' }, 404);
  }

  const token = await issueJwt(c.env.JWT_SECRET, userRow.id, workspaceRow.id, userRow.email);

  return c.json({
    token,
    user: toPublicUser(userRow),
    workspace: workspaceRow,
  });
});

// GET /api/auth/me (protected)
authRoutes.get('/me', authMiddleware, async (c) => {
  const userId = c.get('userId');
  const workspaceId = c.get('workspaceId');

  const [userRow, workspaceRow] = await Promise.all([
    c.env.DB.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?1 LIMIT 1')
      .bind(userId)
      .first<PublicUser>(),
    c.env.DB.prepare(
      'SELECT id, name, slug, owner_id, created_at FROM workspaces WHERE id = ?1 AND owner_id = ?2 LIMIT 1'
    )
      .bind(workspaceId, userId)
      .first<WorkspaceRow>(),
  ]);

  if (!userRow) {
    return c.json({ error: 'User not found.' }, 404);
  }

  return c.json({
    user: userRow,
    workspace: workspaceRow,
  });
});

export default authRoutes;
