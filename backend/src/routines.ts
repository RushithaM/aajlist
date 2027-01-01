import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.js';
import { AppError, notFound, parse } from './errors.js';
import { badList, idParam, taskFields } from './tasks.js';

/** How far ahead the days of a routine are made. */
const AHEAD_DAYS = 366;

const repeat = z.object({
  freq: z.enum(['week', 'month']),
  days: z.array(z.int().min(1).max(7)).max(7),
  ends: z.iso.date('Pick an end date.').nullable(),
  /** The number that replaces {n} on the first day, or null for the same title every time. */
  countFrom: z.int().min(0).max(1_000_000).nullable(),
}).refine((r) => r.freq === 'month' || r.days.length > 0, 'Pick at least one day.');
const body = z.object({
  title: taskFields.shape.title, notes: taskFields.shape.notes, dueTime: taskFields.shape.dueTime, priority: taskFields.shape.priority,
  listId: taskFields.shape.listId, remind: taskFields.shape.remind, starts: z.iso.date('Pick a date.'), repeat,
}).refine((b) => !b.repeat.ends || b.repeat.ends >= b.starts, 'The end date is before the start.');

/** True for the days a routine falls on. A monthly one uses the last day when a month is too short. */
const FALLS = (r: string, d: string) => `CASE WHEN ${r}.freq = 'week' THEN extract(isodow FROM ${d})::int = ANY(${r}.days)
  ELSE extract(day FROM ${d}) = least(extract(day FROM ${r}.starts), extract(day FROM date_trunc('month', ${d}) + interval '1 month - 1 day')) END`;

/** Adds the days that are missing up to a year ahead. Safe to call at any time, and for everyone when no person is given. */
export async function makeOccurrences(db: Db, userId: string | null) {
  await db.query(
    `WITH due AS (
       SELECT r.*, least(r.ends, (now() AT TIME ZONE u.timezone)::date + ${AHEAD_DAYS}) AS upto
       FROM routines r JOIN users u ON u.id = r.user_id
       WHERE ($1::uuid IS NULL OR r.user_id = $1)
         AND coalesce(r.made_until, r.starts - 1) < least(r.ends, (now() AT TIME ZONE u.timezone)::date + ${AHEAD_DAYS})
       FOR UPDATE OF r
     ), days AS (
       SELECT due.*, g::date AS d, row_number() OVER (PARTITION BY due.id ORDER BY g) AS n
       FROM due, generate_series(due.starts::timestamp, due.upto::timestamp, interval '1 day') g
       WHERE ${FALLS('due', 'g')}
     ), made AS (
       INSERT INTO tasks (user_id, list_id, title, notes, due_date, due_time, priority, remind, routine_id, occurrence)
       SELECT user_id, list_id, left(replace(title, '{n}', (coalesce(count_from, 0) + n - 1)::text), 200), notes, d, due_time, priority, remind, id, d
       FROM days WHERE d > coalesce(made_until, starts - 1)
       ON CONFLICT (routine_id, occurrence) DO NOTHING
     )
     UPDATE routines r SET made_until = due.upto FROM due WHERE r.id = due.id`, [userId]);
}

const COLUMNS = `r.id, r.title, r.freq, r.days, to_char(r.starts, 'YYYY-MM-DD') AS starts, (SELECT CASE WHEN bool_or(s.ends IS NULL) THEN NULL ELSE to_char(max(s.ends), 'YYYY-MM-DD') END FROM routines s WHERE s.user_id = r.user_id AND s.series = r.series) AS ends, r.count_from AS "countFrom"`;

export function routineRoutes(app: FastifyInstance, db: Db) {
  const add = async (userId: string, b: z.infer<typeof body>, series: string | null = null) => {
    const [row] = await db.query(
      `INSERT INTO routines (user_id, list_id, title, count_from, notes, due_time, priority, remind, freq, days, starts, ends, series)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::int[], $11, $12, coalesce($13::uuid, gen_random_uuid())) RETURNING id`,
      [userId, b.listId, b.title, b.title.includes('{n}') ? b.repeat.countFrom ?? 1 : null, b.notes, b.dueTime, b.priority, b.remind, b.repeat.freq,
        `{${[...new Set(b.repeat.days)].sort().join(',')}}`, b.starts, b.repeat.ends, series]).catch(badList);
    await makeOccurrences(db, userId);
    return row!.id as string;
  };
  /** Ends a series before a day, with any later changes to it, and removes its open tasks from that day on. Finished ones stay. */
  const stop = async (userId: string, id: string, from: string) => {
    const [row] = await db.query(
      `WITH same AS (SELECT id, series FROM routines WHERE user_id = $1 AND series = (SELECT series FROM routines WHERE id = $2 AND user_id = $1)),
         gone AS (DELETE FROM tasks WHERE user_id = $1 AND routine_id IN (SELECT id FROM same) AND occurrence >= $3 AND completed_at IS NULL)
       UPDATE routines r SET ends = least(r.ends, $3::date - 1), made_until = least(r.made_until, $3::date - 1) FROM same WHERE r.id = same.id RETURNING same.series`, [userId, id, from]);
    if (!row) throw notFound('routine');
    return row.series as string;
  };
  const tidy = (userId: string) => db.query(
    'DELETE FROM routines r WHERE user_id = $1 AND ends < starts AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.routine_id = r.id)', [userId]);

  app.get('/api/routines', (req) => db.query(`SELECT ${COLUMNS} FROM routines r WHERE r.user_id = $1 ORDER BY r.created_at`, [req.userId]));

  app.post('/api/routines', async (req, reply) => {
    const b = parse(body, req.body);
    const [{ count }] = await db.query('SELECT count(*)::int AS count FROM routines WHERE user_id = $1 AND (ends IS NULL OR ends >= now()::date)', [req.userId]) as [any];
    if (count >= 50) throw new AppError(400, 'You can have up to 50 repeating tasks.');
    const id = await add(req.userId, b);
    const [first] = await db.query('SELECT id FROM tasks WHERE routine_id = $1 ORDER BY occurrence LIMIT 1', [id]);
    return reply.code(201).send({ id, taskId: first?.id ?? null });
  });

  // Changes one day and everything after it. What came before keeps its old title, time and days.
  app.put('/api/routines/:id', async (req) => {
    const { id } = parse(idParam, req.params);
    const b = parse(body, req.body);
    const [owned] = await db.query('SELECT 1 FROM lists WHERE id = $1 AND user_id = $2', [b.listId, req.userId]);
    if (!owned) throw new AppError(400, 'Pick one of your lists.', 'listId');
    const series = await stop(req.userId, id, b.starts);
    const next = await add(req.userId, b, series);
    await tidy(req.userId);
    return { id: next };
  });

  app.delete('/api/routines/:id', async (req, reply) => {
    const { from } = parse(z.object({ from: z.iso.date() }), req.query);
    await stop(req.userId, parse(idParam, req.params).id, from);
    await tidy(req.userId);
    return reply.code(204).send();
  });
}
