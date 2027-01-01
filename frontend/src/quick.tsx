import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from 'react';
import { useNavigate } from 'react-router';
import type { List } from './api';
import { useLists, useSaveTask, useTasks, useToday } from './data';
import { dayLabel } from './dates';
import { saved, switchTheme } from './device';
import { parseTask, type Parsed } from './parse';
import { Icon, toast, type IconName } from './ui';

export const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';

/** What was understood from the sentence, so nothing is filed by surprise. */
export const Found = ({ parsed }: { parsed: Parsed }) => (
  <span className="found" role="status">{parsed.found.map((f) => <span key={f.kind} className={`chip ${f.kind.startsWith('list-') ? f.kind : ''} tone-${f.kind}`}>{f.label}</span>)}</span>
);

export function useQuickSave() {
  const lists = useLists().data;
  const day = useToday();
  const save = useSaveTask();
  const navigate = useNavigate();
  const pick = (p: Parsed, all: List[]) => p.listId ?? all.find((l) => l.id === saved.get('last-list'))?.id ?? all[0]?.id;
  return {
    lists: lists ?? [], day, pending: save.isPending,
    add(parsed: Parsed, done?: () => void) {
      const listId = lists && pick(parsed, lists);
      if (!parsed.title || !listId) return;
      save.mutate({ title: parsed.title.slice(0, 200), notes: '', dueDate: parsed.dueDate ?? day, dueTime: parsed.dueTime ?? null, priority: parsed.priority ?? 'medium', listId, remind: true }, {
        onSuccess: (task) => { done?.(); toast(`Added for ${dayLabel(task.dueDate, day).replace(/^T/, 't')}`, { label: 'Open', run: () => navigate(`/tasks/${task.id}`) }); },
      });
    },
  };
}

export function QuickAdd() {
  const quick = useQuickSave();
  const [text, setText] = useState('');
  const parsed = parseTask(text, quick.lists, quick.day);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!quick.pending) quick.add(parsed, () => setText('')); };
  return (
    <form className="quick" onSubmit={submit}>
      <Icon name="plus" size={22} weight={2.4} />
      <input aria-label="Add a task in your own words" data-quick placeholder="Add a task, like “Call the bank tomorrow 11am #personal”" value={text} onChange={(e) => setText(e.target.value)} />
      <Found parsed={parsed} />
      {text ? <button className="button small" disabled={!parsed.title || quick.pending}>Add task</button> : <kbd>N</kbd>}
    </form>
  );
}

type Item = { id: string; icon: IconName; label: string; hint?: string; parsed?: Parsed; run: () => void };

/** Search, jump and add from one box. */
export function Palette({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const quick = useQuickSave();
  const tasks = useTasks().data;
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const q = text.trim().toLowerCase();

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => () => { onClose(); navigate(to, { viewTransition: true }); };
    const actions: Item[] = [
      { id: 'home', icon: 'home', label: 'Go to Home', run: go('/') },
      { id: 'tasks', icon: 'tasks', label: 'Go to Tasks', run: go('/tasks') },
      { id: 'calendar', icon: 'calendar', label: 'Go to Calendar', run: go('/calendar') },
      { id: 'progress', icon: 'chart', label: 'Go to Progress', run: go('/progress') },
      { id: 'new', icon: 'plus', label: 'New task with all the options', run: go('/new') },
      { id: 'lists', icon: 'list', label: 'Edit lists', run: go('/lists') },
      { id: 'theme', icon: 'moon', label: 'Switch between light and dark', run: () => { onClose(); switchTheme(); } },
      { id: 'profile', icon: 'profile', label: 'Open profile', run: go('/profile') },
    ];
    if (!q) return actions;
    const found = (tasks ?? []).filter((t) => t.title.toLowerCase().includes(q)).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt)).slice(0, 6)
      .map<Item>((t) => ({ id: t.id, icon: t.completedAt ? 'check' : 'tasks', label: t.title, hint: t.completedAt ? 'Done' : dayLabel(t.dueDate, quick.day), run: go(`/tasks/${t.id}`) }));
    const parsed = parseTask(text, quick.lists, quick.day);
    const add: Item[] = parsed.title ? [{ id: 'add', icon: 'plus', label: `Add “${parsed.title}”`, parsed, run: () => quick.add(parsed, onClose) }] : [];
    return [...found, ...actions.filter((a) => a.label.toLowerCase().includes(q)), ...add];
  }, [q, text, tasks, quick.lists, quick.day]); // eslint-disable-line

  const active = Math.min(at, items.length - 1);
  useEffect(() => { document.getElementById(`item-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length); }
    if (e.key === 'Enter') { e.preventDefault(); items[active]?.run(); }
  };
  return (
    <dialog ref={dialog} className="palette" aria-label="Search and commands" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <div className="palette-box">
        <label><Icon name="search" size={20} weight={2.2} />
          <input autoFocus role="combobox" aria-expanded aria-controls="palette-items" aria-activedescendant={`item-${active}`} aria-label="Search or type a task"
            placeholder="Search, jump somewhere, or type a new task" value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={onKeyDown} /><kbd>Esc</kbd></label>
        <ul id="palette-items" role="listbox">
          {items.map((item, i) => (
            <li key={item.id} id={`item-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setAt(i)} onClick={item.run}>
              <Icon name={item.icon} size={20} /><span className="grow">{item.label}</span>{item.parsed && <Found parsed={item.parsed} />}{item.hint && <small>{item.hint}</small>}</li>))}
        </ul>
        <p className="palette-foot"><span><kbd>N</kbd> add a task</span><span><kbd>J</kbd> <kbd>K</kbd> move through tasks</span><span><kbd>X</kbd> tick one off</span></p>
      </div>
    </dialog>
  );
}

/** Single-key shortcuts, ignored while typing or while a dialog is open. */
export function useKeys(keys: Record<string, () => void>) {
  const current: Ref<Record<string, () => void>> & { current: Record<string, () => void> } = useRef(keys);
  current.current = keys;
  useEffect(() => {
    const press = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if ((e.target as Element).closest?.('input, textarea, select, dialog') || document.querySelector('dialog[open]')) return;
      const run = current.current[e.key.toLowerCase()];
      if (run) { e.preventDefault(); run(); }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
}
