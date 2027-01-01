import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

export type Row = Record<string, any>;
export interface Db {
  query(text: string, params?: unknown[]): Promise<Row[]>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export async function connect(url: string | undefined): Promise<Db> {
  return url ? postgres(url) : embedded('.data');
}

/**
 * Supabase signs its database certificates itself, so its published root certificate is included
 * here and checked. For any other host, the connection string decides (add ?sslmode=require).
 */
export function poolOptions(databaseUrl: string): pg.PoolConfig {
  const url = new URL(databaseUrl);
  if (!/\.supabase\.(com|co)$/.test(url.hostname)) return { connectionString: databaseUrl };
  url.searchParams.delete('sslmode'); // would override the settings below
  const ca = readFileSync(new URL('../certs/supabase-ca.crt', import.meta.url), 'utf8');
  return { connectionString: url.href, ssl: { ca, rejectUnauthorized: true } };
}

function postgres(url: string): Db {
  const pool = new pg.Pool({ ...poolOptions(url), max: 10 });
  pool.on('error', (err) => console.error('Idle database connection failed', err.message));
  return {
    query: async (text, params) => (await pool.query(text, params)).rows,
    exec: async (sql) => void (await pool.query(sql)),
    close: () => pool.end(),
  };
}

/** An in-process Postgres for development and tests, so neither needs a database server. */
export async function embedded(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create(dir);
  return {
    query: async (text, params) => (await lite.query<Row>(text, params as any[])).rows,
    exec: async (sql) => void (await lite.exec(sql)),
    close: () => lite.close(),
  };
}

export async function migrate(db: Db) {
  await db.exec('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const applied = new Set((await db.query('SELECT name FROM migrations')).map((r) => r.name));
  const dir = new URL('../migrations/', import.meta.url);
  for (const name of (await readdir(dir)).filter((f) => /^\d+_\w+\.sql$/.test(f)).sort()) {
    if (applied.has(name)) continue;
    const sql = await readFile(new URL(name, dir), 'utf8');
    // One multi-statement call is one connection, so a failed migration rolls back whole.
    await db.exec(`BEGIN;\n${sql}\nINSERT INTO migrations (name) VALUES ('${name}');\nCOMMIT;`);
  }
}
