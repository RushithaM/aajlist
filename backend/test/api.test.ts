import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { embedded, migrate, poolOptions, type Db } from '../src/db.js';
import { claimReminders, reminderKeys } from '../src/reminders.js';

const origin = 'http://localhost:5173';
const vapid = { VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'mailto:a@example.com' };
let db: Db, app: FastifyInstance;

beforeAll(async () => {
  db = await embedded();
  await migrate(db);
  await migrate(db); // running twice must be harmless
  app = await buildApp(db, loadConfig({ ...vapid }));
});
afterAll(async () => { await app.close(); await db.close(); });

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
async function call(method: Method, url: string, payload?: object, cookie = '', headers: Record<string, string> = { origin }) {
  const res = await app.inject({ method, url, payload, headers: { ...headers, cookie } });
  return { status: res.statusCode, body: res.body ? res.json() : null, cookie: String(res.headers['set-cookie'] ?? '') };
}
let n = 0;
async function person(timezone = 'Asia/Calcutta') {
  const email = `p${++n}@example.com`;
  const res = await call('POST', '/api/auth/signup', { email, name: 'Ayesha', password: 'correct horse', timezone });
  expect(res.status).toBe(201);
  const cookie = res.cookie.split(';')[0]!;
  const lists = (await call('GET', '/api/lists', undefined, cookie)).body;
  return { email, cookie, lists, id: res.body.id };
}

describe('accounts', () => {
  it('signs up, keeps the session, logs out and back in', async () => {
    const p = await person();
    expect(p.lists.map((l: any) => l.name)).toEqual(['Work', 'Personal', 'Health']);
    expect((await call('GET', '/api/me', undefined, p.cookie)).body).toMatchObject({ email: p.email, remindersEnabled: true });
    expect((await call('POST', '/api/auth/logout', undefined, p.cookie)).status).toBe(204);
    expect((await call('GET', '/api/me', undefined, p.cookie)).status).toBe(401);
    const login = await call('POST', '/api/auth/login', { email: p.email.toUpperCase(), password: 'correct horse' });
    expect(login.status).toBe(200);
    expect(login.cookie).toMatch(/HttpOnly/);
    expect(JSON.stringify(login.body)).not.toMatch(/scrypt|password/);
  });
  it('uses a locked-down cookie in production', async () => {
    const prod = await buildApp(db, loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'x', APP_ORIGIN: origin }));
    const res = await prod.inject({ method: 'POST', url: '/api/auth/signup', headers: { origin },
      payload: { email: 'prod@example.com', name: 'P', password: 'correct horse', timezone: 'UTC' } });
    expect(String(res.headers['set-cookie'])).toMatch(/^__Host-session=.*Path=\/; HttpOnly; Secure; SameSite=Lax/);
    await prod.close();
  });
  it('rejects bad sign ups with a usable message', async () => {
    const p = await person();
    const base = { email: 'new@example.com', name: 'N', password: 'correct horse', timezone: 'UTC' };
    expect((await call('POST', '/api/auth/signup', { ...base, email: p.email })).status).toBe(409);
    expect((await call('POST', '/api/auth/signup', { ...base, password: 'short' })).body).toMatchObject({ field: 'password' });
    expect((await call('POST', '/api/auth/signup', { ...base, email: 'nope' })).body).toMatchObject({ field: 'email' });
    expect((await call('POST', '/api/auth/signup', { ...base, timezone: 'Mars/Base' })).status).toBe(400);
  });
  it('gives the same answer for a wrong password and an unknown email, and stops guessing', async () => {
    const guessing = await buildApp(db, loadConfig({}));
    const p = await person();
    const tryLogin = (email: string, ip: string) => guessing.inject({ method: 'POST', url: '/api/auth/login', headers: { origin },
      remoteAddress: ip, payload: { email, password: 'wrong password' } });
    const a = await tryLogin(p.email, '10.0.0.1'), b = await tryLogin('nobody@example.com', '10.0.0.1');
    expect([a.statusCode, a.body]).toEqual([b.statusCode, b.body]);
    for (let i = 0; i < 9; i++) await tryLogin(p.email, `10.0.1.${i}`);
    expect((await tryLogin(p.email, '10.0.2.1')).statusCode).toBe(429);
    await guessing.close();
  });
  it('refuses changes from other websites', async () => {
    const p = await person();
    const body = { name: 'Hacked' };
    expect((await call('PATCH', '/api/me', body, p.cookie, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('PATCH', '/api/me', body, p.cookie, {})).status).toBe(403);
  });
});

describe('tasks', () => {
  it('needs a date but not a time', async () => {
    const p = await person();
    const base = { title: 'Call the plumber', listId: p.lists[1].id };
    expect((await call('POST', '/api/tasks', base, p.cookie)).body).toMatchObject({ field: 'dueDate' });
    const made = await call('POST', '/api/tasks', { ...base, dueDate: '2027-01-02' }, p.cookie);
    expect(made.body).toMatchObject({ dueDate: '2027-01-02', dueTime: null, priority: 'medium', remind: true, completedAt: null, steps: [] });
    const timed = await call('PATCH', `/api/tasks/${made.body.id}`, { dueTime: '10:00' }, p.cookie);
    expect(timed.body.dueTime).toBe('10:00');
    expect((await call('PATCH', `/api/tasks/${made.body.id}`, { dueTime: null }, p.cookie)).body.dueTime).toBeNull();
  });
  it('finishes, counts, and deletes tasks with steps', async () => {
    const p = await person();
    const { body: task } = await call('POST', '/api/tasks', { title: 'Docs', listId: p.lists[0].id, dueDate: '2027-01-01' }, p.cookie);
    await call('POST', `/api/tasks/${task.id}/steps`, { title: 'One' }, p.cookie);
    const two = await call('POST', `/api/tasks/${task.id}/steps`, { title: 'Two' }, p.cookie);
    expect(two.body.steps.map((s: any) => s.title)).toEqual(['One', 'Two']);
    const ticked = await call('PATCH', `/api/steps/${two.body.steps[0].id}`, { done: true }, p.cookie);
    expect(ticked.body.steps[0].done).toBe(true);
    await call('PATCH', `/api/tasks/${task.id}`, { completed: true }, p.cookie);
    expect((await call('GET', '/api/stats', undefined, p.cookie)).body).toMatchObject([{ listId: p.lists[0].id, count: 1 }]);
    expect((await call('DELETE', `/api/lists/${p.lists[0].id}`, undefined, p.cookie)).status).toBe(409);
    expect((await call('DELETE', `/api/tasks/${task.id}`, undefined, p.cookie)).status).toBe(204);
    expect((await call('GET', '/api/tasks', undefined, p.cookie)).body).toEqual([]);
    expect((await call('DELETE', `/api/lists/${p.lists[0].id}`, undefined, p.cookie)).status).toBe(204);
  });
  it('keeps people out of each other\'s data', async () => {
    const a = await person(), b = await person();
    const { body: task } = await call('POST', '/api/tasks', { title: 'Private', listId: a.lists[0].id, dueDate: '2027-01-01' }, a.cookie);
    const { body: stepped } = await call('POST', `/api/tasks/${task.id}/steps`, { title: 'Secret' }, a.cookie);
    const step = stepped.steps[0].id;
    expect((await call('GET', '/api/tasks', undefined, b.cookie)).body).toEqual([]);
    expect((await call('GET', `/api/tasks/${task.id}`, undefined, b.cookie)).status).toBe(404);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { title: 'x' }, b.cookie)).status).toBe(404);
    expect((await call('POST', `/api/tasks/${task.id}/steps`, { title: 'x' }, b.cookie)).status).toBe(404);
    expect((await call('PATCH', `/api/steps/${step}`, { done: true }, b.cookie)).status).toBe(404);
    expect((await call('DELETE', `/api/steps/${step}`, undefined, b.cookie)).status).toBe(404);
    expect((await call('PATCH', `/api/lists/${a.lists[0].id}`, { name: 'x' }, b.cookie)).status).toBe(404);
    expect((await call('POST', '/api/tasks', { title: 'x', listId: a.lists[0].id, dueDate: '2027-01-01' }, b.cookie)).status).toBe(400);
    await call('DELETE', `/api/tasks/${task.id}`, undefined, b.cookie);
    await call('DELETE', `/api/lists/${a.lists[2].id}`, undefined, b.cookie);
    expect((await call('GET', `/api/tasks/${task.id}`, undefined, a.cookie)).body).toMatchObject({ title: 'Private', steps: [{ done: false }] });
    expect((await call('GET', '/api/lists', undefined, a.cookie)).body).toHaveLength(3);
  });
  it('needs a login', async () => {
    for (const url of ['/api/tasks', '/api/lists', '/api/stats', '/api/me', '/api/push/key'])
      expect((await call('GET', url)).status).toBe(401);
  });
});

describe('setup', () => {
  it('checks the Supabase certificate, and leaves other databases alone', () => {
    const supabase = poolOptions('postgresql://u:p%40ss@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require');
    expect(supabase.ssl).toMatchObject({ rejectUnauthorized: true, ca: expect.stringContaining('BEGIN CERTIFICATE') });
    expect(supabase.connectionString).toBe('postgresql://u:p%40ss@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres');
    expect(poolOptions('postgresql://u:p@localhost/db').ssl).toBeUndefined();
  });
  it('creates reminder keys once', async () => {
    const config = loadConfig({ APP_ORIGIN: 'https://app.example' });
    const first = await reminderKeys(db, config);
    expect(first).toMatchObject({ subject: 'https://app.example', publicKey: expect.stringMatching(/^[\w-]{80,}$/) });
    expect(await reminderKeys(db, config)).toEqual(first);
  });
  it('locks every table', async () => {
    expect(await db.query("SELECT relname FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace AND NOT relrowsecurity")).toEqual([]);
  });
});

describe('reminders', () => {
  it('fires once, 10 minutes before a timed task and at 8:00 for the rest', async () => {
    const p = await person('Asia/Kolkata');
    const make = (title: string, extra: object) =>
      call('POST', '/api/tasks', { title, listId: p.lists[0].id, dueDate: '2030-03-10', ...extra }, p.cookie);
    await make('Timed', { dueTime: '16:00' });
    await make('Any time', {});
    await make('Silent', { dueTime: '16:00', remind: false });
    const at = async (iso: string) => (await claimReminders(db, new Date(iso))).filter((t) => t.userId === p.id).map((t) => t.title);
    expect(await at('2030-03-10T07:59:00+05:30')).toEqual([]);
    expect(await at('2030-03-10T08:00:30+05:30')).toEqual(['Any time']);
    expect(await at('2030-03-10T15:49:00+05:30')).toEqual([]);
    expect(await at('2030-03-10T15:50:10+05:30')).toEqual(['Timed']);
    expect(await at('2030-03-10T15:51:00+05:30')).toEqual([]);
  });
  it('respects the reminder switch', async () => {
    const p = await person('UTC');
    await call('POST', '/api/tasks', { title: 'Muted', listId: p.lists[0].id, dueDate: '2031-01-01' }, p.cookie);
    await call('PATCH', '/api/me', { remindersEnabled: false }, p.cookie);
    expect((await claimReminders(db, new Date('2031-01-01T08:00:30Z'))).filter((t) => t.userId === p.id)).toEqual([]);
  });
  it('only accepts real push services', async () => {
    const p = await person();
    const keys = { p256dh: 'x', auth: 'y' };
    const sub = (endpoint: string) => call('POST', '/api/push/subscriptions', { endpoint, keys }, p.cookie);
    expect((await sub('https://fcm.googleapis.com/fcm/send/abc')).status).toBe(204);
    for (const bad of ['https://169.254.169.254/latest', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com:8443/x'])
      expect((await sub(bad)).status).toBe(400);
  });
});

describe('sample data', () => {
  const fill = (email: string) => db.exec(readFileSync(new URL('../scripts/sample-data.sql', import.meta.url), 'utf8').replace('{{email}}', email));
  it('fills one empty account and leaves everyone else alone', async () => {
    const p = await person(), other = await person();
    await fill(p.email);
    const tasks = (await call('GET', '/api/tasks', undefined, p.cookie)).body;
    expect(tasks.find((t: any) => t.title === 'Update documentation').steps).toHaveLength(3);
    const stats = (await call('GET', '/api/stats', undefined, p.cookie)).body;
    expect(new Set(stats.slice(-20).map((s: any) => s.day)).size).toBeGreaterThan(4);
    expect((await call('GET', '/api/tasks', undefined, other.cookie)).body).toEqual([]);
  });
  it('refuses an account with tasks, or none at all', async () => {
    const p = await person();
    await call('POST', '/api/tasks', { title: 'Mine', listId: p.lists[0].id, dueDate: '2027-01-01' }, p.cookie);
    await expect(fill(p.email)).rejects.toThrow(/already has tasks/);
    await expect(fill('nobody@example.com')).rejects.toThrow(/No account/);
  });
});
