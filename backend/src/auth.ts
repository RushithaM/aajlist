import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { AppError, parse } from './errors.js';
import { checkPassword, hashPassword } from './passwords.js';

declare module 'fastify' {
  interface FastifyRequest { userId: string }
}

const SESSION_DAYS = 60;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const cookieName = (config: Config) => (config.production ? '__Host-session' : 'session');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
const name = z.string().trim().min(1, 'Enter your name.').max(60, 'Use 60 characters or fewer for your name.');
const timezone = z.string().max(64).regex(/^[A-Za-z]/, 'That time zone is not recognised.');
const signupBody = z.object({
  email, name, timezone,
  password: z.string().min(10, 'Use at least 10 characters for your password.').max(128, 'Use 128 characters or fewer for your password.'),
});
const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) });
const profileBody = z.object({ name, timezone, remindersEnabled: z.boolean() }).partial();

/** Slows down password guessing against one account, whatever address it comes from. */
class LoginGuard {
  private failures = new Map<string, { count: number; until: number }>();
  constructor(private max = 10, private windowMs = 15 * 60_000) {}
  check(key: string) {
    const entry = this.failures.get(key);
    if (entry && entry.until > Date.now() && entry.count >= this.max)
      throw new AppError(429, 'Too many attempts. Wait 15 minutes and try again.');
  }
  fail(key: string) {
    const now = Date.now();
    if (this.failures.size > 10_000) for (const [k, v] of this.failures) if (v.until <= now) this.failures.delete(k);
    const entry = this.failures.get(key);
    if (entry && entry.until > now) entry.count++;
    else this.failures.set(key, { count: 1, until: now + this.windowMs });
  }
  clear(key: string) { this.failures.delete(key); }
}

export function requireUser(db: Db, config: Config) {
  return async (req: FastifyRequest) => {
    const token = req.cookies[cookieName(config)];
    const [session] = token
      ? await db.query('SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [hashToken(token)])
      : [];
    if (!session) throw new AppError(401, 'Log in to continue.');
    req.userId = session.user_id;
  };
}

export function authRoutes(app: FastifyInstance, db: Db, config: Config) {
  const guard = new LoginGuard();
  const cookie = { path: '/', httpOnly: true, sameSite: 'lax', secure: config.production } as const;

  async function checkTimezone(zone: string) {
    await db.query('SELECT now() AT TIME ZONE $1', [zone]).catch(() => {
      throw new AppError(400, 'That time zone is not recognised.', 'timezone');
    });
  }

  async function startSession(userId: string, reply: FastifyReply) {
    const token = randomBytes(32).toString('base64url');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))",
      [hashToken(token), userId, SESSION_DAYS]);
    reply.setCookie(cookieName(config), token, { ...cookie, maxAge: SESSION_DAYS * 86_400 });
  }

  async function profile(userId: string) {
    const [user] = await db.query(
      'SELECT id, email, name, timezone, reminders_enabled AS "remindersEnabled" FROM users WHERE id = $1', [userId]);
    return user;
  }

  const strict = { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } };

  app.post('/api/auth/signup', strict, async (req, reply) => {
    const body = parse(signupBody, req.body);
    await checkTimezone(body.timezone);
    const [user] = await db.query(
      `WITH u AS (
         INSERT INTO users (email, name, password_hash, timezone) VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING RETURNING id
       ), l AS (
         INSERT INTO lists (user_id, name, color, position)
         SELECT u.id, v.name, v.color, v.position
         FROM u, (VALUES ('Work', 'indigo', 0), ('Personal', 'amber', 1), ('Health', 'green', 2)) AS v(name, color, position)
       )
       SELECT id FROM u`,
      [body.email, body.name, await hashPassword(body.password), body.timezone]);
    if (!user) throw new AppError(409, 'That email already has an account. Log in instead.', 'email');
    await startSession(user.id, reply);
    return reply.code(201).send(await profile(user.id));
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const body = parse(loginBody, req.body);
    guard.check(body.email);
    const [user] = await db.query('SELECT id, password_hash FROM users WHERE email = $1', [body.email]);
    if (!(await checkPassword(body.password, user?.password_hash))) {
      guard.fail(body.email);
      throw new AppError(401, 'That email and password do not match.');
    }
    guard.clear(body.email);
    await startSession(user!.id, reply);
    return profile(user!.id);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[cookieName(config)];
    if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
    reply.clearCookie(cookieName(config), cookie);
    return reply.code(204).send();
  });

  const signedIn = { preHandler: requireUser(db, config) };
  app.get('/api/me', signedIn, (req) => profile(req.userId));

  app.patch('/api/me', signedIn, async (req) => {
    const body = parse(profileBody, req.body);
    if (body.timezone) await checkTimezone(body.timezone);
    await db.query(
      `UPDATE users SET name = coalesce($2, name), timezone = coalesce($3, timezone),
         reminders_enabled = coalesce($4, reminders_enabled) WHERE id = $1`,
      [req.userId, body.name ?? null, body.timezone ?? null, body.remindersEnabled ?? null]);
    return profile(req.userId);
  });
}
