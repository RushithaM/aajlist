import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from 'react';
import { useNavigate } from 'react-router';
import type { List } from './api';
import { plural, useLists, useSaveRoutine, useSaveTask, useTasks, useToday } from './data';
import { dayLabel } from './dates';
import { saved, switchTheme } from './device';
import { parseTask, repeatLabel, type Parsed, type Part } from './parse';
import { Icon, toast, type IconName } from './ui';

const clock = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Reads a sentence, and remembers which parts the person took back. Those return when the text is emptied. */
export function useParsed(text: string, lists: List[], day: string) {
  const [skip, setSkip] = useState<ReadonlySet<Part>>(new Set());
  useEffect(() => { if (!text && skip.size) setSkip(new Set()); }, [text, skip]);
  return { parsed: parseTask(text, lists, day, { skip, clock: clock() }), takeBack: (part: Part) => setSkip(new Set([...skip, part])) };
}

/** What was understood from the sentence, so nothing is filed by surprise. Pressing one puts its words back in the title. */
export const Found = ({ parsed, onTakeBack, title }: { parsed: Parsed; onTakeBack?: (part: Part) => void; title?: boolean }) => (
  <span className="found" role="status">
    {title && parsed.found.some((f) => f.part) && parsed.title && <span className="found-title">“{parsed.title}”</span>}
    {parsed.found.map((f) => { const look = `chip ${f.kind.startsWith('list-') ? f.kind : ''} tone-${f.kind}`; return f.part && onTakeBack
      ? <button key={f.kind} type="button" className={look} aria-label={`${f.label}. Remove`} onClick={() => onTakeBack(f.part!)}>{f.label}<Icon name="close" size={12} weight={2.4} /></button>
      : <span key={f.kind} className={look}>{f.label}</span>; })}</span>
);

export function useQuickSave() {
  const lists = useLists().data;
  const day = useToday();
  const save = useSaveTask(), repeat = useSaveRoutine();
  const navigate = useNavigate();
  const pick = (p: Parsed, all: List[]) => p.listId ?? all.find((l) => l.id === saved.get('last-list'))?.id ?? all[0]?.id;
  return {
    lists: lists ?? [], day, pending: save.isPending || repeat.isPending,
    add(parsed: Parsed, done?: () => void) {
      const listId = lists && pick(parsed, lists);
      if (!parsed.title || !listId) return;
      const base = { title: parsed.title.slice(0, 200), notes: '', dueTime: parsed.dueTime ?? null, priority: parsed.priority ?? 'medium' as const, listId, remind: true };
      const onError = (err: Error) => toast(err.message);
      const added = (id?: string | null) => { done?.(); toast(addedMessage(parsed.dueDate ?? day, day, parsed.repeat && repeatLabel(parsed.repeat, day)), id ? { label: 'Open', run: () => navigate(`/tasks/${id}`) } : undefined); };
      if (parsed.repeat) repeat.mutate({ ...base, starts: parsed.dueDate ?? day, repeat: { ...parsed.repeat, countFrom: null } }, { onSuccess: (r) => added(r.taskId), onError });
      else save.mutate({ ...base, dueDate: parsed.dueDate ?? day }, { onSuccess: (task) => added(task.id), onError });
    },
  };
}
export const addedMessage = (date: string, day: string, repeats?: string) => (repeats ? `Added. ${repeats}` : `Added for ${dayLabel(date, day).replace(/^(Today|Tomorrow|Yesterday)/, (c) => c.toLowerCase())}`);

export function QuickAdd() {
  const quick = useQuickSave();
  const [text, setText] = useState('');
  const { parsed, takeBack } = useParsed(text, quick.lists, quick.day);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!quick.pending) quick.add(parsed, () => setText('')); };
  return (
    <form className="quick" onSubmit={submit}>
      <Icon name="plus" size={20} weight={2.1} />
      <input aria-label="Add a task in your own words" data-quick placeholder="Add a task, like “Call mom tomorrow 6pm”" maxLength={250} value={text} onChange={(e) => setText(e.target.value)} />
      <Found parsed={parsed} onTakeBack={takeBack} title />
      {text ? <button className="button small" disabled={!parsed.title || quick.pending}>{quick.pending ? 'Adding…' : 'Add'}</button> : <kbd>N</kbd>}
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
    const go = (to: string) => () => { onClose(); navigate(to); };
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
    const seen = new Set<string>();
    const matches = (tasks ?? []).filter((t) => `${t.title}\n${t.notes}`.toLowerCase().includes(q)).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt))
      // One line for a repeating task, not one for every day.
      .filter((t) => t.completedAt || !t.routineId || (!seen.has(t.routineId) && seen.add(t.routineId)));
    const found = matches.slice(0, 6)
      .map<Item>((t) => ({ id: t.id, icon: t.completedAt ? 'check' : t.routineId ? 'repeat' : 'tasks', label: t.title, hint: t.completedAt ? 'Done' : dayLabel(t.dueDate, quick.day), run: go(`/tasks/${t.id}`) }));
    const all: Item[] = matches.length > 6 ? [{ id: 'all', icon: 'search', label: `See all ${matches.length} matches`, run: go(`/tasks?q=${encodeURIComponent(text.trim())}`) }] : [];
    const inLists = quick.lists.filter((l) => l.name.toLowerCase().includes(q)).map<Item>((l) => ({ id: l.id, icon: 'list', label: l.name, hint: `List, ${plural(l.open, 'task')} to do`, run: go(`/tasks?list=${l.id}`) }));
    const parsed = parseTask(text, quick.lists, quick.day, { clock: clock() });
    const add: Item[] = parsed.title ? [{ id: 'add', icon: 'plus', label: `Add “${parsed.title}”`, parsed, run: () => quick.add(parsed, onClose) }] : [];
    return [...inLists, ...found, ...all, ...actions.filter((a) => a.label.toLowerCase().includes(q)), ...add];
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
