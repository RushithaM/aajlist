import { QueryCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, ApiError, type List, type Stat, type Task, type TaskInput, type User } from './api';
import { today } from './dates';
import { saved } from './device';
import { toast } from './ui';

const signedOut = (err: unknown) => err instanceof ApiError && err.status === 401;

export const client: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (err) => { if (signedOut(err)) client.setQueryData(['me'], null); } }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (n, err) => n < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500) },
    mutations: { onError: (err) => toast(err.message) },
  },
});

/** Only a hint for what to show first. The server decides who is logged in. */
export const rememberSession = (on: boolean) => (on ? saved.set('signed-in', '1') : saved.remove('signed-in'));
export const wasSignedIn = () => saved.get('signed-in') === '1';

/** Switches person, and forgets everything loaded for the one before. */
export function setSession(me: User | null) {
  rememberSession(!!me);
  client.setQueryData(['me'], me);
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
}

export const useMe = () => useQuery({
  queryKey: ['me'],
  queryFn: () => api<User>('GET', '/me').catch((err) => { if (signedOut(err)) return null; throw err; }),
});
export const useTasks = () => useQuery({ queryKey: ['tasks'], queryFn: () => api<Task[]>('GET', '/tasks') });
export const useLists = () => useQuery({ queryKey: ['lists'], queryFn: () => api<List[]>('GET', '/lists') });
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: () => api<Stat[]>('GET', '/stats') });

/** Uses the loaded list when it can, and asks the server for older finished tasks. */
export function useTask(id: string) {
  const tasks = useTasks();
  const found = tasks.data?.find((t) => t.id === id);
  const single = useQuery({ queryKey: ['task', id], queryFn: () => api<Task>('GET', `/tasks/${id}`), enabled: tasks.isSuccess && !found });
  return { task: found ?? single.data, error: found ? null : (tasks.error ?? single.error) };
}

const byDue = (a: Task, b: Task) =>
  a.dueDate.localeCompare(b.dueDate) || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99');

function store(task: Task) {
  client.setQueryData<Task[]>(['tasks'], (old) => old && [...old.filter((t) => t.id !== task.id), task].sort(byDue));
  client.setQueryData(['task', task.id], task);
}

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
    onError: (err, _v, context) => { if (context?.before) store(context.before); toast(err.message); },
    onSettled: () => client.invalidateQueries({ queryKey: ['stats'] }),
  });
}

export const useToggleTask = () => useTaskChange(
  (v: { id: string; done: boolean }) => api<Task>('PATCH', `/tasks/${v.id}`, { completed: v.done }),
  (task, v) => ({ ...task, completedAt: v.done ? new Date().toISOString() : null }), (v) => v.id);

export const useMoveTask = () => useTaskChange(
  (v: { id: string; dueDate: string }) => api<Task>('PATCH', `/tasks/${v.id}`, { dueDate: v.dueDate }),
  (task, v) => ({ ...task, dueDate: v.dueDate }), (v) => v.id);

export const useToggleStep = () => useTaskChange(
  (v: { taskId: string; id: string; done: boolean }) => api<Task>('PATCH', `/steps/${v.id}`, { done: v.done }),
  (task, v) => ({ ...task, steps: task.steps.map((s) => (s.id === v.id ? { ...s, done: v.done } : s)) }), (v) => v.taskId);

export const useAddStep = () => useMutation({
  mutationFn: (v: { taskId: string; title: string }) => api<Task>('POST', `/tasks/${v.taskId}/steps`, { title: v.title }), onSuccess: store });
export const useDeleteStep = () => useMutation({ mutationFn: (id: string) => api<Task>('DELETE', `/steps/${id}`), onSuccess: store });

export const useSaveTask = () => useMutation({
  mutationFn: ({ id, ...body }: TaskInput & { id?: string }) => (id ? api<Task>('PATCH', `/tasks/${id}`, body) : api<Task>('POST', '/tasks', body)),
  onSuccess: store });

export const useDeleteTask = () => useMutation({
  mutationFn: (id: string) => api('DELETE', `/tasks/${id}`),
  onSuccess: (_r, id) => {
    client.setQueryData<Task[]>(['tasks'], (old) => old?.filter((t) => t.id !== id));
    client.invalidateQueries({ queryKey: ['stats'] });
  } });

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
/** The week in seven columns, and a task beside the list, need more room than the rest. */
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
