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
const cookieOptions = (config: Config) => ({ path: '/', httpOnly: true, sameSite: 'lax', secure: config.production }) as const;
const cookieName = (config: Config) => (config.production ? '__Host-session' : 'session');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
const name = z.string().trim().min(1, 'Enter your name.').max(60, 'Use 60 characters or fewer for your name.');
const timezone = z.string().max(64).regex(/^[A-Za-z]/, 'That time zone is not recognised.');
const newPassword = z.string().min(10, 'Use at least 10 characters for your password.').max(128, 'Use 128 characters or fewer for your password.');
const signupBody = z.object({ email, name, timezone, password: newPassword });
const currentPassword = z.string().min(1, 'Enter your password.').max(128);

const COMMON = /^(.)\1+$|^(0?1234567890?|1234567891|0987654321|9876543210|qwertyuiop|1q2w3e4r5t|(password|welcome|iloveyou|qwerty|admin|india|letmein)[\d@!#*]*)$/i;
/** Refuses the passwords people try first. */
function checkNewPassword(password: string, ...own: string[]) {
  const plain = password.toLowerCase();
  if (COMMON.test(password)) throw new AppError(400, 'That password is easy to guess. Pick a less common one.', 'password');
  if (own.some((o) => o && plain === o.toLowerCase())) throw new AppError(400, 'Do not use your name or email as your password.', 'password');
}
const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) });
const profileBody = z.object({ name, timezone, remindersEnabled: z.boolean() }).partial();

/** Slows down password guessing. */
class LoginGuard {
  private failures = new Map<string, { count: number; until: number }>();
  constructor(private max = 10, private windowMs = 15 * 60_000) {}
  check(key: string) {
    const entry = this.failures.get(key);
    if (entry && entry.until > Date.now() && entry.count >= this.max)
      {
      const minutes = Math.ceil((entry.until - Date.now()) / 60_000);
      throw new AppError(429, `Too many tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`);
    }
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
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const token = req.cookies[cookieName(config)];
    const [session] = token
      ? await db.query("SELECT user_id, expires_at < now() + interval '45 days' AS aging FROM sessions WHERE token_hash = $1 AND expires_at > now()", [hashToken(token)])
      : [];
    if (!session) throw new AppError(401, 'Log in to continue.');
    req.userId = session.user_id;
    // People who keep using the app stay logged in.
    if (session.aging) {
      await db.query('UPDATE sessions SET expires_at = now() + make_interval(days => $2) WHERE token_hash = $1', [hashToken(token!), SESSION_DAYS]);
      reply.setCookie(cookieName(config), token!, { ...cookieOptions(config), maxAge: SESSION_DAYS * 86_400 });
    }
  };
}

export function authRoutes(app: FastifyInstance, db: Db, config: Config) {
  // One address gets 10 tries at an account. The account as a whole gets many more, so a stranger
  // cannot lock its owner out by guessing.
  const guard = new LoginGuard(10), wide = new LoginGuard(200);
  const cookie = cookieOptions(config);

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
    checkNewPassword(body.password, body.email, body.email.split('@')[0]!, body.name);
    await checkTimezone(body.timezone);
    const [user] = await db.query(
      `WITH u AS (
         INSERT INTO users (email, name, password_hash, timezone) VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING RETURNING id
       ), l AS (
         INSERT INTO lists (user_id, name, color, position)
         SELECT u.id, v.name, v.color, v.position
         FROM u, (VALUES ('Work', 'indigo', 0), ('Personal', 'amber', 1), ('Health', 'pink', 2)) AS v(name, color, position)
       )
       SELECT id FROM u`,
      [body.email, body.name, await hashPassword(body.password), body.timezone]);
    if (!user) throw new AppError(409, 'That email already has an account. Log in instead.', 'email');
    await startSession(user.id, reply);
    return reply.code(201).send(await profile(user.id));
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const body = parse(loginBody, req.body);
    const from = `${req.ip} ${body.email}`;
    guard.check(from);
    wide.check(body.email);
    const [user] = await db.query('SELECT id, password_hash FROM users WHERE email = $1', [body.email]);
    if (!(await checkPassword(body.password, user?.password_hash))) {
      guard.fail(from);
      wide.fail(body.email);
      throw new AppError(401, 'That email and password do not match.');
    }
    guard.clear(from);
    wide.clear(body.email);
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

  /** The bigger account changes ask for the password again, in case someone else has the device. */
  async function confirmPassword(req: FastifyRequest, password: string) {
    const key = `confirm ${req.userId}`;
    guard.check(key);
    const [user] = await db.query('SELECT email, name, password_hash FROM users WHERE id = $1', [req.userId]);
    if (!(await checkPassword(password, user?.password_hash))) {
      guard.fail(key);
      throw new AppError(400, 'That is not your current password.', 'current');
    }
    guard.clear(key);
    return user!;
  }
  const endOtherSessions = (req: FastifyRequest) =>
    db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [req.userId, hashToken(req.cookies[cookieName(config)]!)]);

  app.post('/api/me/password', signedIn, async (req, reply) => {
    const body = parse(z.object({ current: currentPassword, password: newPassword }), req.body);
    const user = await confirmPassword(req, body.current);
    checkNewPassword(body.password, user.email, user.email.split('@')[0]!, user.name);
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.userId, await hashPassword(body.password)]);
    await endOtherSessions(req);
    return reply.code(204).send();
  });

  app.post('/api/me/email', signedIn, async (req) => {
    const body = parse(z.object({ current: currentPassword, email }), req.body);
    await confirmPassword(req, body.current);
    await db.query('UPDATE users SET email = $2 WHERE id = $1', [req.userId, body.email]).catch((err) => {
      if ((err as { code?: string }).code === '23505') throw new AppError(409, 'Another account uses that email.', 'email');
      throw err;
    });
    return profile(req.userId);
  });

  app.delete('/api/me/sessions', signedIn, async (req, reply) => { await endOtherSessions(req); return reply.code(204).send(); });

  app.post('/api/me/delete', signedIn, async (req, reply) => {
    await confirmPassword(req, parse(z.object({ current: currentPassword }), req.body).current);
    await db.query('DELETE FROM users WHERE id = $1', [req.userId]);
    reply.clearCookie(cookieName(config), cookie);
    return reply.code(204).send();
  });

  app.get('/api/me/export', signedIn, (req) => db.query(
    `SELECT t.title, l.name AS list, t.notes, to_char(t.due_date, 'YYYY-MM-DD') AS date, to_char(t.due_time, 'HH24:MI') AS time, t.priority,
       to_char(t.completed_at AT TIME ZONE u.timezone, 'YYYY-MM-DD HH24:MI') AS finished,
       (SELECT string_agg((CASE WHEN s.done THEN '[x] ' ELSE '[ ] ' END) || s.title, '; ' ORDER BY s.created_at) FROM steps s WHERE s.task_id = t.id) AS steps
     FROM tasks t JOIN lists l ON l.id = t.list_id JOIN users u ON u.id = t.user_id WHERE t.user_id = $1 ORDER BY t.due_date, t.due_time`, [req.userId]));
}
