import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.js';
import { AppError, notFound, parse } from './errors.js';

const COLORS = ['indigo', 'amber', 'green', 'pink', 'blue', 'slate'] as const;
const idParam = z.object({ id: z.uuid('That link is not valid.') });
const title = z.string().trim().min(1, 'Give the task a name.').max(200, 'Use 200 characters or fewer for the name.');
const taskFields = z.object({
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
  t.completed_at AS "completedAt",
  coalesce((SELECT json_agg(json_build_object('id', s.id, 'title', s.title, 'done', s.done) ORDER BY s.created_at, s.id)
            FROM steps s WHERE s.task_id = t.id), '[]') AS steps`;

const isCode = (err: unknown, code: string) => (err as { code?: string })?.code === code;

/** Every query here filters by user id, so one person can never reach another's data. */
export function taskRoutes(app: FastifyInstance, db: Db) {
  async function getTask(userId: string, id: string) {
    const [task] = await db.query(`SELECT ${TASK_COLUMNS} FROM tasks t WHERE t.id = $1 AND t.user_id = $2`, [id, userId]);
    if (!task) throw notFound('task');
    return task;
  }
  const badList = (err: unknown): never => {
    if (isCode(err, '23503')) throw new AppError(400, 'Pick one of your lists.', 'listId');
    throw err;
  };

  // Open tasks, plus everything finished in the last 90 days.
  app.get('/api/tasks', (req) => db.query(
    `SELECT ${TASK_COLUMNS} FROM tasks t
     WHERE t.user_id = $1 AND (t.completed_at IS NULL OR t.completed_at > now() - interval '90 days')
     ORDER BY t.due_date, t.due_time NULLS LAST, t.created_at`, [req.userId]));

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
    await db.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [parse(idParam, req.params).id, req.userId]);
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
    `SELECT to_char(t.completed_at AT TIME ZONE u.timezone, 'YYYY-MM-DD') AS day, t.list_id AS "listId", count(*)::int AS count
     FROM tasks t JOIN users u ON u.id = t.user_id
     WHERE t.user_id = $1 AND t.completed_at IS NOT NULL GROUP BY 1, 2 ORDER BY 1`, [req.userId]));

  app.get('/api/lists', (req) => db.query('SELECT id, name, color FROM lists WHERE user_id = $1 ORDER BY position, name', [req.userId]));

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

  app.delete('/api/lists/:id', async (req, reply) => {
    await db.query('DELETE FROM lists WHERE id = $1 AND user_id = $2', [parse(idParam, req.params).id, req.userId])
      .catch((err) => {
        if (isCode(err, '23503')) throw new AppError(409, 'This list still has tasks. Move or delete them first.');
        throw err;
      });
    return reply.code(204).send();
  });
}
