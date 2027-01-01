import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { connect, migrate } from './db.js';
import { sendReminders } from './reminders.js';

const config = loadConfig(process.env);
const db = await connect(config.databaseUrl);
await migrate(db);
const app = await buildApp(db, config, true);
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : 'localhost' });
if (!config.vapid) app.log.warn('Reminders are off: the VAPID settings are missing');

let running = false;
const reminders = setInterval(async () => {
  if (running) return;
  running = true;
  try { await sendReminders(db, config, app.log); } catch (err) { app.log.error(err, 'Reminder check failed'); } finally { running = false; }
}, 30_000);
const cleanup = setInterval(() => {
  db.query('DELETE FROM sessions WHERE expires_at < now()').catch((err) => app.log.error(err));
}, 6 * 3_600_000);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, async () => {
    clearInterval(reminders);
    clearInterval(cleanup);
    await app.close();
    await db.close();
    process.exit(0);
  });
