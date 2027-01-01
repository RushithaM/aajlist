import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { authRoutes, requireUser } from './auth.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { AppError } from './errors.js';
import { pushRoutes } from './reminders.js';
import { routineRoutes } from './routines.js';
import { taskRoutes } from './tasks.js';

export async function buildApp(db: Db, config: Config, logger = false) {
  // Requests arrive through the frontend host and the backend host, so the caller's address is in X-Forwarded-For.
  const app = Fastify({ logger, trustProxy: config.production, bodyLimit: 64 * 1024 });
  await app.register(helmet);
  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof AppError) return reply.code(err.statusCode).send({ error: err.message, field: err.field });
    if (err.statusCode === 429) {
      const minutes = Math.ceil(Number(reply.getHeader('retry-after') ?? 60) / 60);
      return reply.code(429).send({ error: `Too many tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.` });
    }
    if (err.statusCode >= 400 && err.statusCode < 500) return reply.code(err.statusCode).send({ error: 'That request is not valid.' });
    req.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong on our side. Try again.' });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'Not found.' }));

  // Together with SameSite cookies, this stops other websites from making changes as a logged-in person.
  app.addHook('onRequest', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD' && !config.origins.includes(req.headers.origin ?? ''))
      throw new AppError(403, 'This request came from an address the server does not allow.');
  });

  app.get('/api/health', async () => {
    await db.query('SELECT 1');
    return { ok: true };
  });
  authRoutes(app, db, config);
  await app.register(async (signedIn) => {
    signedIn.addHook('preHandler', requireUser(db, config));
    taskRoutes(signedIn, db);
    routineRoutes(signedIn, db);
    pushRoutes(signedIn, db, config);
  });
  return app;
}
