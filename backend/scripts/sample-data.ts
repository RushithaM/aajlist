import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { loadConfig } from '../src/config.js';
import { connect } from '../src/db.js';

// The address is checked as an email and its quotes are doubled, because it goes into the SQL as text.
const email = z.email('Give the email of an existing account: npm run sample-data -- someone@example.com').safeParse(process.argv[2]);
if (!email.success) { console.error(email.error.issues[0]!.message); process.exit(1); }
const db = await connect(loadConfig(process.env).databaseUrl);
try {
  await db.exec(readFileSync(new URL('./sample-data.sql', import.meta.url), 'utf8').replace('{{email}}', () => email.data.replaceAll("'", "''")));
  console.log(`Sample tasks added for ${email.data}.`);
} catch (err) { console.error((err as Error).message); process.exitCode = 1; } finally { await db.close(); }
