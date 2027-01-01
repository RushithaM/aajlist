import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().optional(),
  APP_ORIGIN: z.string().default('http://localhost:5173'),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
});

export type Config = {
  production: boolean;
  port: number;
  databaseUrl: string | undefined;
  /** Web addresses allowed to send changes to the API. */
  origins: string[];
  vapid: { publicKey: string; privateKey: string; subject: string } | null;
};

export function loadConfig(source: NodeJS.ProcessEnv): Config {
  // A blank line in .env means "not set".
  const env = schema.parse(Object.fromEntries(Object.entries(source).filter(([, v]) => v !== '')));
  const production = env.NODE_ENV === 'production';
  if (production && !env.DATABASE_URL) throw new Error('DATABASE_URL is required in production');
  if (production && !source.APP_ORIGIN) throw new Error('APP_ORIGIN is required in production');
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  return {
    production,
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    origins: env.APP_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, '')),
    vapid: publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null,
  };
}
