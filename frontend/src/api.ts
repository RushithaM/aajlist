export type User = { id: string; email: string; name: string; timezone: string; remindersEnabled: boolean };
export type Priority = 'low' | 'medium' | 'high';
export type Step = { id: string; title: string; done: boolean };
export type List = { id: string; name: string; color: string };
export type Stat = { day: string; listId: string; count: number };
export type TaskInput = {
  title: string; notes: string; dueDate: string; dueTime: string | null; priority: Priority; listId: string; remind: boolean;
};
export type Task = TaskInput & { id: string; completedAt: string | null; steps: Step[] };

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly field?: string) { super(message); }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, navigator.onLine ? 'Could not reach the server. Try again.' : 'You are offline. Connect and try again.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new ApiError(res.ok ? 502 : res.status, data?.error ?? 'The server is not responding. Try again in a minute.', data?.field);
  return data;
}
