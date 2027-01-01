import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.js';
import { AppError, notFound, parse } from './errors.js';
import { makeOccurrences } from './routines.js';

const COLORS = ['indigo', 'amber', 'green', 'pink', 'blue', 'slate'] as const;
export const idParam = z.object({ id: z.uuid('That link is not valid.') });
const title = z.string().trim().min(1, 'Give the task a name.').max(200, 'Use 200 characters or fewer for the name.');
export const taskFields = z.object({
  title,
  notes: z.string().trim().max(5000, 'Use 5,000 characters or fewer for the note.'),
  dueDate: z.iso.date('Pick a date.'),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a valid time.').nullable(),
  priority: z.enum(['low', 'medium', 'high']),
  listId: z.uuid('Pick a list.'),
  remind: z.boolean(),
});
const newTask = taskFields.partial({ notes: true, dueTime: true, priority: true, remind: true });
const taskPatch = taskFields.extend({ completed: z.boolean() }).partial();
const stepTitle = z.string().trim().min(1, 'Write the step first.').max(200, 'Use 200 characters or fewer for the step.');
const listBody = z.object({
  name: z.string().trim().min(1, 'Give the list a name.').max(30, 'Use 30 characters or fewer for the list name.'),
  color: z.enum(COLORS),
});

const TASK_COLUMNS = `t.id, t.title, t.notes, to_char(t.due_date, 'YYYY-MM-DD') AS "dueDate",
  to_char(t.due_time, 'HH24:MI') AS "dueTime", t.priority, t.list_id AS "listId", t.remind,
  t.completed_at AS "completedAt", t.routine_id AS "routineId", to_char(t.occurrence, 'YYYY-MM-DD') AS occurrence,
  coalesce((SELECT json_agg(json_build_object('id', s.id, 'title', s.title, 'done', s.done) ORDER BY s.created_at, s.id)
            FROM steps s WHERE s.task_id = t.id), '[]') AS steps`;

const isCode = (err: unknown, code: string) => (err as { code?: string })?.code === code;

export const badList = (err: unknown): never => {
  if (isCode(err, '23503')) throw new AppError(400, 'Pick one of your lists.', 'listId');
  throw err;
};

/** Deletes tasks, and keeps the day each finished one was done so streaks and totals do not change. */
const DELETE_TASKS = (where: string) => `WITH gone AS (DELETE FROM tasks t WHERE t.user_id = $1 AND ${where} RETURNING t.list_id, t.completed_at)
  INSERT INTO finished_days (user_id, list_id, day, count)
  SELECT $1, gone.list_id, (gone.completed_at AT TIME ZONE u.timezone)::date, count(*)
  FROM gone JOIN users u ON u.id = $1 WHERE gone.completed_at IS NOT NULL GROUP BY 2, 3`;
const bulkBody = z.object({
  ids: z.array(z.uuid()).min(1, 'Pick at least one task.').max(1000, 'Change up to 1,000 tasks at a time.'),
  dueDate: z.iso.date('Pick a date.').optional(), completed: z.boolean().optional(), remove: z.literal(true).optional(),
});

/** Every query here filters by user id, so one person can never reach another's data. */
export function taskRoutes(app: FastifyInstance, db: Db) {
  async function getTask(userId: string, id: string) {
    const [task] = await db.query(`SELECT ${TASK_COLUMNS} FROM tasks t WHERE t.id = $1 AND t.user_id = $2`, [id, userId]);
    if (!task) throw notFound('task');
    return task;
  }

  // Open tasks, plus everything finished in the last 90 days. With dates, everything due between them.
  app.get('/api/tasks', async (req) => {
    const range = parse(z.object({ from: z.iso.date(), to: z.iso.date() }).partial(), req.query);
    if (range.from && range.to) return db.query(
      `SELECT ${TASK_COLUMNS} FROM tasks t WHERE t.user_id = $1 AND t.due_date BETWEEN $2 AND least($3::date, $2::date + 62)
       ORDER BY t.due_date, t.due_time NULLS LAST, t.created_at`, [req.userId, range.from, range.to]);
    await makeOccurrences(db, req.userId);
    return db.query(
    `SELECT ${TASK_COLUMNS} FROM tasks t
     WHERE t.user_id = $1 AND (t.completed_at IS NULL OR t.completed_at > now() - interval '90 days')
     ORDER BY t.due_date, t.due_time NULLS LAST, t.created_at, t.title`, [req.userId]);
  });

  app.post('/api/tasks/bulk', async (req, reply) => {
    const b = parse(bulkBody, req.body);
    const ids = `{${b.ids.join(',')}}`;
    if (b.remove) await db.query(DELETE_TASKS('t.id = ANY($2::uuid[])'), [req.userId, ids]);
    else await db.query(
      `UPDATE tasks SET due_date = coalesce($3, due_date),
         reminded_at = CASE WHEN $3::date IS NULL THEN reminded_at END, scheduled_at = CASE WHEN $3::date IS NULL THEN scheduled_at ELSE now() END,
         completed_at = CASE $4::boolean WHEN true THEN coalesce(completed_at, now()) WHEN false THEN NULL ELSE completed_at END
       WHERE user_id = $1 AND id = ANY($2::uuid[])`, [req.userId, ids, b.dueDate ?? null, b.completed ?? null]);
    return reply.code(204).send();
  });

  app.get('/api/tasks/:id', (req) => getTask(req.userId, parse(idParam, req.params).id));

  app.post('/api/tasks', async (req, reply) => {
    const b = parse(newTask, req.body);
    const [row] = await db.query(
      `INSERT INTO tasks (user_id, list_id, title, notes, due_date, due_time, priority, remind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [req.userId, b.listId, b.title, b.notes ?? '', b.dueDate, b.dueTime ?? null, b.priority ?? 'medium', b.remind ?? true],
    ).catch(badList);
    return reply.code(201).send(await getTask(req.userId, row!.id));
  });

  app.patch('/api/tasks/:id', async (req) => {
    const { id } = parse(idParam, req.params);
    const b = parse(taskPatch, req.body);
    const params: unknown[] = [id, req.userId];
    const sets: string[] = [];
    const set = (column: string, value: unknown) => { if (value !== undefined) sets.push(`${column} = $${params.push(value)}`); };
    set('title', b.title); set('notes', b.notes); set('due_date', b.dueDate); set('due_time', b.dueTime);
    set('priority', b.priority); set('list_id', b.listId); set('remind', b.remind);
    if (b.completed !== undefined) sets.push(b.completed ? 'completed_at = coalesce(completed_at, now())' : 'completed_at = NULL');
    // A new date or time deserves its own reminder.
    if (b.dueDate !== undefined || b.dueTime !== undefined || b.remind !== undefined) sets.push('reminded_at = NULL', 'scheduled_at = now()');
    if (sets.length) await db.query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = $1 AND user_id = $2`, params).catch(badList);
    return getTask(req.userId, id);
  });

  app.delete('/api/tasks/:id', async (req, reply) => {
    await db.query(DELETE_TASKS('t.id = $2'), [req.userId, parse(idParam, req.params).id]);
    return reply.code(204).send();
  });

  app.post('/api/tasks/:id/steps', async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const body = parse(z.object({ title: stepTitle }), req.body);
    const task = await getTask(req.userId, id);
    if (task.steps.length >= 50) throw new AppError(400, 'A task can have up to 50 steps.');
    await db.query('INSERT INTO steps (task_id, title) VALUES ($1, $2)', [id, body.title]);
    return reply.code(201).send(await getTask(req.userId, id));
  });

  app.patch('/api/steps/:id', async (req) => {
    const { id } = parse(idParam, req.params);
    const body = parse(z.object({ title: stepTitle, done: z.boolean() }).partial(), req.body);
    const [row] = await db.query(
      `UPDATE steps s SET title = coalesce($3, s.title), done = coalesce($4, s.done)
       FROM tasks t WHERE s.id = $1 AND t.id = s.task_id AND t.user_id = $2 RETURNING t.id`,
      [id, req.userId, body.title ?? null, body.done ?? null]);
    if (!row) throw notFound('step');
    return getTask(req.userId, row.id);
  });

  app.delete('/api/steps/:id', async (req) => {
    const [row] = await db.query(
      'DELETE FROM steps s USING tasks t WHERE s.id = $1 AND t.id = s.task_id AND t.user_id = $2 RETURNING t.id',
      [parse(idParam, req.params).id, req.userId]);
    if (!row) throw notFound('step');
    return getTask(req.userId, row.id);
  });

  // Tasks finished per day and list, by the person's own calendar day.
  app.get('/api/stats', (req) => db.query(
    `SELECT day, "listId", sum(count)::int AS count FROM (
       SELECT to_char(t.completed_at AT TIME ZONE u.timezone, 'YYYY-MM-DD') AS day, t.list_id AS "listId", count(*) AS count
       FROM tasks t JOIN users u ON u.id = t.user_id
       WHERE t.user_id = $1 AND t.completed_at IS NOT NULL GROUP BY 1, 2
       UNION ALL SELECT to_char(day, 'YYYY-MM-DD'), list_id, count FROM finished_days WHERE user_id = $1
     ) AS s GROUP BY 1, 2 ORDER BY 1`, [req.userId]));

  // A repeating task counts once, however many days it has.
  app.get('/api/lists', (req) => db.query(
    `SELECT l.id, l.name, l.color,
       (SELECT count(DISTINCT coalesce(t.routine_id, t.id))::int FROM tasks t WHERE t.list_id = l.id AND t.completed_at IS NULL) AS open,
       (SELECT count(*)::int FROM tasks t WHERE t.list_id = l.id AND t.completed_at IS NOT NULL) AS done,
       (SELECT count(*)::int FROM tasks t WHERE t.list_id = l.id) AS total
     FROM lists l WHERE l.user_id = $1 ORDER BY l.position, l.name`, [req.userId]));

  const nameTaken = (err: unknown): never => {
    if (isCode(err, '23505')) throw new AppError(409, 'You already have a list with that name.', 'name');
    throw err;
  };

  app.post('/api/lists', async (req, reply) => {
    const body = parse(listBody, req.body);
    const [{ count }] = await db.query('SELECT count(*)::int AS count FROM lists WHERE user_id = $1', [req.userId]) as [any];
    if (count >= 20) throw new AppError(400, 'You can have up to 20 lists.');
    const [row] = await db.query(
      'INSERT INTO lists (user_id, name, color, position) VALUES ($1, $2, $3, $4) RETURNING id, name, color',
      [req.userId, body.name, body.color, count]).catch(nameTaken);
    return reply.code(201).send(row);
  });

  app.patch('/api/lists/:id', async (req) => {
    const body = parse(listBody.partial(), req.body);
    const [row] = await db.query(
      'UPDATE lists SET name = coalesce($3, name), color = coalesce($4, color) WHERE id = $1 AND user_id = $2 RETURNING id, name, color',
      [parse(idParam, req.params).id, req.userId, body.name ?? null, body.color ?? null]).catch(nameTaken);
    if (!row) throw notFound('list');
    return row;
  });

  // A list with tasks needs a choice: move them to another list, or delete them with it.
  app.delete('/api/lists/:id', async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const { move, tasks } = parse(z.object({ move: z.uuid(), tasks: z.literal('delete') }).partial(), req.query);
    if (move && move !== id) {
      await db.query(
        `WITH r AS (UPDATE routines SET list_id = $3 WHERE list_id = $2 AND user_id = $1)
         UPDATE tasks SET list_id = $3 WHERE list_id = $2 AND user_id = $1`, [req.userId, id, move]).catch(badList);
    } else if (tasks) {
      await db.query(DELETE_TASKS('t.list_id = $2'), [req.userId, id]);
      await db.query('DELETE FROM routines WHERE list_id = $2 AND user_id = $1', [req.userId, id]);
    }
    await db.query('DELETE FROM lists WHERE id = $1 AND user_id = $2', [id, req.userId]).catch((err) => {
      if (isCode(err, '23503')) throw new AppError(409, 'This list still has tasks. Move or delete them first.');
      throw err;
    });
    return reply.code(204).send();
  });
}
