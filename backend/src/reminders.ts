import type { FastifyInstance } from 'fastify';
import { generateVAPIDKeys, sendNotification } from 'web-push';
import { z } from 'zod';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { AppError, parse } from './errors.js';

/** Uses the keys from the settings when given, and otherwise creates a pair once and keeps it in the database. */
export async function reminderKeys(db: Db, config: Config): Promise<NonNullable<Config['vapid']>> {
  if (config.vapid) return config.vapid;
  await db.query("INSERT INTO settings (name, value) VALUES ('vapid', $1::jsonb) ON CONFLICT (name) DO NOTHING",
    [JSON.stringify(generateVAPIDKeys())]);
  const [row] = await db.query("SELECT value FROM settings WHERE name = 'vapid'");
  const site = config.origins[0]!;
  return { ...row!.value, subject: site.startsWith('https:') ? site : 'mailto:dev@example.com' };
}

/** The server posts to these addresses, so only real push services are accepted. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const isPushService = (value: string) => {
  const url = URL.parse(value);
  return !!url && url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.some((h) => h.test(url.hostname));
};
const subscription = z.object({
  endpoint: z.string().max(2000).refine(isPushService, 'This browser\'s notification service is not supported.'),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

export function pushRoutes(app: FastifyInstance, db: Db, config: Config) {
  app.get('/api/push/key', async () => ({ key: config.vapid?.publicKey ?? null }));

  app.post('/api/push/subscriptions', async (req, reply) => {
    if (!config.vapid) throw new AppError(503, 'Reminders are not set up on this server yet.');
    const body = parse(subscription, req.body);
    // A shared phone belongs to whoever logged in last.
    await db.query(
      `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [body.endpoint, req.userId, body.keys.p256dh, body.keys.auth]);
    return reply.code(204).send();
  });

  app.post('/api/push/unsubscribe', async (req, reply) => {
    const body = parse(z.object({ endpoint: z.string().max(2000) }), req.body);
    await db.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [body.endpoint, req.userId]);
    return reply.code(204).send();
  });
}

const REMIND_AT = `((t.due_date + coalesce(t.due_time, time '08:00')) AT TIME ZONE u.timezone
  - CASE WHEN t.due_time IS NULL THEN interval '0' ELSE interval '10 minutes' END)`;

/**
 * Marks due reminders as sent and returns them, in one statement so none goes out twice.
 * With a time: 10 minutes before. Without one: 8:00 that morning.
 * Reminders more than an hour late are dropped rather than sent at an odd moment.
 */
export function claimReminders(db: Db, now = new Date()) {
  return db.query(
    `UPDATE tasks t SET reminded_at = $1::timestamptz FROM users u
     WHERE u.id = t.user_id AND u.reminders_enabled AND t.remind
       AND t.reminded_at IS NULL AND t.completed_at IS NULL
       AND t.due_date BETWEEN ($1::timestamptz)::date - 2 AND ($1::timestamptz)::date + 2
       AND ${REMIND_AT} <= $1::timestamptz AND ${REMIND_AT} > $1::timestamptz - interval '1 hour'
       AND ${REMIND_AT} >= t.scheduled_at
     RETURNING t.id, t.user_id AS "userId", t.title, to_char(t.due_time, 'FMHH12:MI AM') AS time`, [now.toISOString()]);
}

export async function sendReminders(db: Db, config: Config, log: { error(obj: unknown, msg: string): void }) {
  if (!config.vapid) return;
  for (const task of await claimReminders(db)) {
    const devices = await db.query('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [task.userId]);
    const payload = JSON.stringify({ title: task.title, body: task.time ? `Due at ${task.time}` : 'Due today', url: `/tasks/${task.id}` });
    await Promise.all(devices.map(async (d) => {
      try {
        await sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload,
          { vapidDetails: config.vapid!, TTL: 3600, timeout: 10_000 });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // The app was removed from that device.
        if (status === 404 || status === 410) await db.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [d.endpoint]);
        else log.error({ status }, 'Could not send a reminder');
      }
    }));
  }
}
