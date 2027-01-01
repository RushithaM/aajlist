export type Action = { label: string; run: () => void };
export type Toast = { message: string; action?: Action; key: number };
let show: (toast: Toast | null) => void = () => {};
let current: Toast | null = null;
const set = (t: Toast | null) => { current = t; show(t); };
/** A short message at the bottom. Its action can also be run with Ctrl+Z or Command+Z when it is an undo. */
export const toast = (message: string, action?: Action) => set({ message, action, key: Math.random() });
export const clearToast = () => set(null);
export const onToast = (fn: typeof show) => { show = fn; };
export const undoLast = () => { const run = current?.action?.label === 'Undo' ? current.action.run : null; if (run) { set(null); run(); } return !!run; };
