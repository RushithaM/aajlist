import { MutationCache, onlineManager, QueryCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { api, ApiError, type List, type Routine, type RoutineInput, type Stat, type Task, type TaskInput, type User } from './api';
import { addDays, streak, today, weekOf, type Day } from './dates';
import { saved } from './device';
import { glide } from './motion';
import { toast } from './toast';

const signedOut = (err: unknown) => err instanceof ApiError && err.status === 401;
const gone = (err: unknown) => err instanceof ApiError && err.status === 404;

/** The login ended. Anything typed in a form is kept as a draft, and the login page leads back to it. */
function endSession() {
  if (!client.getQueryData(['me'])) return;
  setSession(null);
  toast('Your login ended. Log in to carry on.');
}

export const client: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (err) => { if (signedOut(err)) endSession(); },
    onSuccess: (_data, query) => { if (KEPT.includes(query.queryKey[0] as string)) keepSoon(); },
  }),
  mutationCache: new MutationCache({ onError: (err) => { if (signedOut(err)) endSession(); } }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (n, err) => n < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500) },
    // Without this a change made offline would wait in silence. Now it fails at once and says why.
    mutations: { networkMode: 'always', onError: (err) => { if (!signedOut(err)) toast(err.message); } },
  },
});
// The library assumes a connection when the page opens, so tell it the truth.
onlineManager.setOnline(navigator.onLine);

/* The last tasks seen are kept on this device while logged in, so the app opens at once and also without a connection. */
const KEPT = ['me', 'tasks', 'lists', 'stats', 'routines'];
let keeping: ReturnType<typeof setTimeout> | undefined;
function keepSoon() {
  clearTimeout(keeping);
  keeping = setTimeout(() => {
    if (client.getQueryData(['me'])) saved.set('last-seen', JSON.stringify({ at: Date.now(), data: Object.fromEntries(KEPT.map((k) => [k, client.getQueryData([k])])) }));
  }, 1000);
}
export const lastSeen = () => { try { return (JSON.parse(saved.get('last-seen') ?? 'null') as { at: number; data: Record<string, unknown> } | null); } catch { return null; } };
export function openLastSeen() {
  const last = wasSignedIn() ? lastSeen() : null;
  if (last) for (const key of KEPT) if (last.data[key]) client.setQueryData([key], last.data[key], { updatedAt: last.at });
}

/** Only a hint for what to show first. The server decides who is logged in. */
export const rememberSession = (on: boolean) => { if (on) saved.set('signed-in', '1'); else { saved.remove('signed-in'); clearTimeout(keeping); saved.remove('last-seen'); } };
export const wasSignedIn = () => saved.get('signed-in') === '1';

/** Switches person, and forgets everything loaded for the one before. */
export function setSession(me: User | null) {
  rememberSession(!!me);
  client.setQueryData(['me'], me);
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
}
// Logging out in one tab logs out the others.
addEventListener('storage', (e) => { if (e.key === 'signed-in' && !e.newValue && client.getQueryData(['me'])) setSession(null); });

export const useMe = () => useQuery({
  queryKey: ['me'],
  queryFn: () => api<User>('GET', '/me').catch((err) => { if (signedOut(err)) return null; throw err; }),
});
// Checked every minute while the app is open, so changes from another device show up.
export const useTasks = () => useQuery({ queryKey: ['tasks'], queryFn: () => api<Task[]>('GET', '/tasks'), refetchInterval: 60_000 });
/** Finished tasks older than the normal list, for looking back in the calendar. */
export const useRange = (from: Day, to: Day, enabled: boolean) => useQuery({ queryKey: ['range', from], queryFn: () => api<Task[]>('GET', `/tasks?from=${from}&to=${to}`), enabled });
export const useRoutines = () => useQuery({ queryKey: ['routines'], queryFn: () => api<Routine[]>('GET', '/routines') });
export const useLists = () => useQuery({ queryKey: ['lists'], queryFn: () => api<List[]>('GET', '/lists') });
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: () => api<Stat[]>('GET', '/stats') });

/** Uses the loaded list when it can, and asks the server for older finished tasks. */
export function useTask(id: string) {
  const tasks = useTasks();
  const found = tasks.data?.find((t) => t.id === id);
  const single = useQuery({ queryKey: ['task', id], queryFn: () => api<Task>('GET', `/tasks/${id}`), enabled: tasks.isSuccess && !found, retry: false });
  return { task: found ?? single.data, error: found ? null : (tasks.error ?? single.error) };
}

const byDue = (a: Task, b: Task) =>
  a.dueDate.localeCompare(b.dueDate) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99');

function store(task: Task) {
  client.setQueryData<Task[]>(['tasks'], (old) => old && [...old.filter((t) => t.id !== task.id), task].sort(byDue));
  client.setQueryData(['task', task.id], task);
}

const drop = (id: string) => {
  client.setQueryData<Task[]>(['tasks'], (old) => old?.filter((t) => t.id !== id));
  client.removeQueries({ queryKey: ['task', id] });
};
const refreshCounts = () => { client.invalidateQueries({ queryKey: ['stats'] }); client.invalidateQueries({ queryKey: ['lists'] }); };
export const refreshTasks = () => { client.invalidateQueries({ queryKey: ['tasks'] }); client.invalidateQueries({ queryKey: ['range'] }); refreshCounts(); };

/** Shows the change at once and puts things back if the server refuses it. */
function useTaskChange<V>(send: (v: V) => Promise<Task>, apply: (task: Task, v: V) => Task, idOf: (v: V) => string) {
  return useMutation({
    mutationFn: send,
    onMutate: async (v: V) => {
      await client.cancelQueries({ queryKey: ['tasks'] });
      const id = idOf(v);
      const before = client.getQueryData<Task[]>(['tasks'])?.find((t) => t.id === id) ?? client.getQueryData<Task>(['task', id]);
      if (before) store(apply(before, v));
      return { before };
    },
    onSuccess: store,
    onError: (err, v, context) => {
      if (signedOut(err)) return;
      if (gone(err)) drop(idOf(v)); else if (context?.before) store(context.before);
      toast(err.message);
    },
    onSettled: refreshCounts,
  });
}

/* Ticking saves at once. Only the row's move waits, so the mark can finish drawing, and a second tap cancels it. */
const ticking = new Map<string, { timer: ReturnType<typeof setTimeout>; last: Promise<unknown> }>();
export async function setDone(task: Task, done: boolean, wait: number) {
  const { id } = task;
  const before = ticking.get(id);
  clearTimeout(before?.timer);
  const show = (value: boolean) => glide(() => {
    const now = client.getQueryData<Task[]>(['tasks'])?.find((t) => t.id === id) ?? task;
    store({ ...now, completedAt: value ? now.completedAt ?? new Date().toISOString() : null });
  });
  await client.cancelQueries({ queryKey: ['tasks'] });
  const timer = setTimeout(() => show(done), wait);
  const last = Promise.resolve(before?.last).catch(() => {}).then(() => api<Task>('PATCH', `/tasks/${id}`, { completed: done }));
  ticking.set(id, { timer, last });
  const latest = () => ticking.get(id)?.last === last;
  try {
    await last;
    return latest();
  } catch (err) {
    if (latest()) { clearTimeout(timer); if (gone(err)) drop(id); else if (signedOut(err)) endSession(); else show(!done); }
    if (!signedOut(err)) toast((err as Error).message);
    throw err;
  } finally {
    setTimeout(() => { if (latest()) ticking.delete(id); }, wait + 100);
    refreshCounts();
  }
}

/** One change to many tasks, such as moving everything that is late to today. */
export const useBulk = () => useMutation({
  mutationFn: (v: { ids: string[]; dueDate?: Day; completed?: boolean }) => api('POST', '/tasks/bulk', v),
  onSuccess: (_r, { ids, dueDate, completed }) => {
    const all = new Set(ids);
    glide(() => client.setQueryData<Task[]>(['tasks'], (old) => old?.map((t) => (all.has(t.id)
      ? { ...t, ...(dueDate && { dueDate }), ...(completed !== undefined && { completedAt: completed ? t.completedAt ?? new Date().toISOString() : null }) } : t)).sort(byDue)));
    refreshTasks();
  } });

export const useMoveTask = () => useTaskChange(
  (v: { id: string; dueDate: string }) => api<Task>('PATCH', `/tasks/${v.id}`, { dueDate: v.dueDate }),
  (task, v) => ({ ...task, dueDate: v.dueDate }), (v) => v.id);

export const useToggleStep = () => useTaskChange(
  (v: { taskId: string; id: string; done: boolean }) => api<Task>('PATCH', `/steps/${v.id}`, { done: v.done }),
  (task, v) => ({ ...task, steps: task.steps.map((s) => (s.id === v.id ? { ...s, done: v.done } : s)) }), (v) => v.taskId);

export const useAddStep = () => useMutation({
  mutationFn: (v: { taskId: string; title: string }) => api<Task>('POST', `/tasks/${v.taskId}/steps`, { title: v.title }), onSuccess: store });
export const useDeleteStep = () => useMutation({ mutationFn: (id: string) => api<Task>('DELETE', `/steps/${id}`), onSuccess: store });

/** The form shows its own errors, so these stay out of the floating message. */
const quiet = { onError: () => {} };
export const useSaveTask = () => useMutation({
  mutationFn: ({ id, ...body }: Partial<TaskInput> & { id?: string }) => (id ? api<Task>('PATCH', `/tasks/${id}`, body) : api<Task>('POST', '/tasks', body)),
  onSuccess: (task) => { store(task); refreshCounts(); }, ...quiet });
const routinesChanged = () => { refreshTasks(); return client.invalidateQueries({ queryKey: ['routines'] }); };
export const useSaveRoutine = () => useMutation({
  mutationFn: async ({ id, replaces, ...body }: RoutineInput & { id?: string; replaces?: string }) => {
    const made = await api<{ id: string; taskId?: string | null }>(id ? 'PUT' : 'POST', id ? `/routines/${id}` : '/routines', body);
    // A single task that now repeats is replaced by its first day.
    if (replaces) await api('DELETE', `/tasks/${replaces}`);
    return made;
  },
  onSuccess: async () => { await client.invalidateQueries({ queryKey: ['tasks'] }); void routinesChanged(); }, ...quiet });
export const useStopRoutine = () => useMutation({
  mutationFn: (v: { id: string; from: Day }) => api('DELETE', `/routines/${v.id}?from=${v.from}`), onSuccess: routinesChanged });

export const useDeleteTask = () => useMutation({
  mutationFn: (id: string) => api('DELETE', `/tasks/${id}`),
  onSuccess: (_r, id) => { drop(id); refreshCounts(); toast('Task deleted'); } });

export const useUpdateMe = () => useMutation({
  mutationFn: (body: Partial<User>) => api<User>('PATCH', '/me', body), onSuccess: (me) => client.setQueryData(['me'], me) });

const watch = (query: string) => {
  const media = matchMedia(query);
  const subscribe = (change: () => void) => {
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  };
  return () => useSyncExternalStore(subscribe, () => media.matches);
};
export const useDesktop = watch('(min-width: 960px)');
/** A task beside the list needs more room than the rest. */
export const useRoomy = watch('(min-width: 1200px)');

/** The current day, which moves on by itself when the app stays open past midnight. */
export function useToday() {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, []);
  return day;
}

/** Repeating tasks count once, however many days are waiting. */
export const countOpen = (tasks: Task[]) => new Set(tasks.map((t) => t.routineId ?? t.id)).size;
/** Due today with a time that has gone by. */
export const missed = (t: Task, day: Day, now = new Date()) => !t.completedAt && t.dueDate === day && !!t.dueTime && new Date(`${day}T${t.dueTime}`) < now;

/** Everything the home, progress and profile screens count, worked out in one place. */
export function useSummary(day: Day) {
  const tasks = useTasks().data;
  const stats = useStats().data;
  return useMemo(() => {
    const perDay = new Map<Day, number>();
    for (const s of stats ?? []) perDay.set(s.day, (perDay.get(s.day) ?? 0) + s.count);
    const finished = new Set(perDay.keys());
    const sum = (days: Day[]) => days.reduce((n, d) => n + (perDay.get(d) ?? 0), 0);
    const week = weekOf(day);
    const weekTotal = sum(week);
    const open = tasks?.filter((t) => !t.completedAt) ?? [];
    const due = (tasks?.filter((t) => t.dueDate === day) ?? []).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt));
    const done = due.filter((t) => t.completedAt).length;
    const weekdays = Array<number>(7).fill(0);
    for (const [d, n] of perDay) weekdays[(new Date(`${d}T12:00`).getDay() + 6) % 7]! += n;
    // What comes after today, with each repeating task shown once.
    const seen = new Set<string>();
    const next = open.filter((t) => t.dueDate > day && !seen.has(t.routineId ?? t.id) && seen.add(t.routineId ?? t.id));
    return {
      // Numbers are only true once they have loaded. Until then the screens show a dash.
      ready: !!stats && !!tasks, hasStats: !!stats,
      open, toDo: countOpen(open), due, done, left: due.length - done, share: due.length ? done / due.length : 0, next,
      overdue: open.filter((t) => t.dueDate < day), missed: due.filter((t) => missed(t, day)),
      perDay, sum, week, weekTotal, doneToday: perDay.get(day) ?? 0,
      // Compared with the same number of days, so Monday is not measured against a whole week.
      change: weekTotal - sum(week.filter((d) => d <= day).map((d) => addDays(d, -7))),
      streak: streak(finished, day),
      best: [...finished].reduce((top, d) => Math.max(top, finished.has(addDays(d, 1)) ? 0 : streak(finished, d)), 0),
      total: [...perDay.values()].reduce((a, b) => a + b, 0),
      first: [...finished].sort()[0],
      busiest: finished.size ? week[weekdays.indexOf(Math.max(...weekdays))] : undefined,
    };
  }, [tasks, stats, day]);
}
export type Summary = ReturnType<typeof useSummary>;
export const doneLabel = (s: Summary) => (s.due.length ? `${s.done} of ${s.due.length} ${s.due.length === 1 ? 'task' : 'tasks'} done` : 'Nothing due today');
export const leftLabel = (s: Summary) => (!s.due.length ? 'Tap to add a task' : s.left ? `${s.left} left for today` : 'All done for today');
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
