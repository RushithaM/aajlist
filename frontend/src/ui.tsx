import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import type { List, Task } from './api';
import { client, missed, setDone, useDesktop, useMe, useTasks, type Summary } from './data';
import { Bell } from './Bell';
import { bump, calm, celebrate, spark } from './motion';
import { clearToast, onToast, toast, undoLast, type Toast } from './toast';
import { addDays, dayLabel, format, timeLabel, toDay, type Day } from './dates';
import { MOD, openSearch } from './search';
import scene from './scene.svg?raw';
import sprout from './sprout.svg?raw';

export const APP_NAME = import.meta.env.VITE_APP_NAME as string;

export type IconName = keyof typeof ICONS;
const ICONS = {
  home: 'M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM10 20.5V14h4v6.5',
  tasks: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM8.5 12.3l2.5 2.5 4.8-5',
  calendar: 'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8.5 3v4M15.5 3v4',
  profile: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6',
  arrow: 'M5 12h14M13 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5',
  edit: 'M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5',
  trash: 'M4.5 7h15M9 7V4.5h6V7M6.5 7l.8 13h9.4l.8-13M10 11v5.5M14 11v5.5',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  chart: 'M5 20v-7M12 20V5M19 20v-10', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  phone: 'M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3zM11 18h2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.400M17.3 17.3l1.4 1.400M18.7 5.3l-1.4 1.400M6.7 17.3l-1.4 1.4',
  repeat: 'M17 3.5l3 3-3 3M20 6.5H9a5 5 0 0 0-5 5M7 20.5l-3-3 3-3M4 17.5h11a5 5 0 0 0 5-5', lock: 'M7 10.5h10a1.5 1.5 0 0 1 1.5 1.5v6.5A1.5 1.5 0 0 1 17 20H7a1.5 1.5 0 0 1-1.5-1.5V12A1.5 1.5 0 0 1 7 10.5zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5', download: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
  menu: 'M4 7h16M4 12h16M4 17h16', alert: 'M12 4l9 16H3zM12 10v4M12 17h.01', logout: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9', down: 'M6 9l6 6 6-6',
  devices: 'M4 17V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2M3 17h9M14 10h6a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
  flame: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .8-3.5 2-4.5.3 1.5 1 2.3 2 2.5C10 9 10.5 5.5 12 3z',
};
export function Icon({ name, size = 22, weight = 1.9 }: { name: keyof typeof ICONS; size?: number; weight?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" strokeWidth={weight} aria-hidden="true"><path d={ICONS[name]} /></svg>
  );
}

export function Check({ done, label, onToggle }: { done: boolean; label: string; onToggle: (el: Element) => void }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={`Done: ${label}`} onClick={(e) => { if (!done) bump(e.currentTarget.firstElementChild!); onToggle(e.currentTarget); }}>
      <span><Icon name="check" size={18} weight={3} /></span>
    </button>
  );
}

export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <span><i /></span>
    </button>
  );
}

const PRIORITY = { high: 'High', medium: 'Medium', low: 'Low' };
export const PriorityTag = ({ value }: { value: Task['priority'] }) => <span className={`tag tone-${value}`}>{PRIORITY[value]}</span>;

/** Ticks a task: it is saved at once, the mark draws, then the row glides to its new place. A second tap takes it back. */
export function useTick(task: Task, today: string) {
  const [showing, setShowing] = useState<boolean | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { setShowing(null); }, [task.completedAt]);
  const done = showing ?? !!task.completedAt;
  const send = (value: boolean, wait: number) => setDone(task, value, wait).then((latest) => { if (mounted.current && latest && wait) setTimeout(() => mounted.current && setShowing(null), wait); return latest; })
    .catch(() => { if (mounted.current) setShowing(null); return false; });
  const tick = (el: Element) => {
    const next = !done;
    setShowing(next);
    if (!next) { clearToast(); return void send(false, 0); }
    if (navigator.onLine) spark(el);
    const last = task.dueDate === today && !client.getQueryData<Task[]>(['tasks'])?.some((t) => t.id !== task.id && t.dueDate === today && !t.completedAt);
    send(true, calm() ? 0 : 430).then((saved) => {
      if (!saved) return;
      if (last) celebrate();
      toast(last ? 'That’s everything for today. Well done.' : 'Ticked off', { label: 'Undo', run: () => void send(false, 0) });
    });
  };
  return { done, tick };
}

/** Shows its value at once, and counts only when the value changes on screen. */
export function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(shown);
  useEffect(() => {
    if (calm()) { setShown(value); return; }
    const start = performance.now(), first = from.current;
    let frame = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - start) / 650);
      from.current = Math.round(first + (value - first) * (1 - (1 - p) ** 3));
      setShown(from.current);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}

/** The time for today and tomorrow, and the day for anything further away. */
function whenLabel(task: Task, today: Day, show?: 'day' | 'time') {
  const time = task.dueTime && timeLabel(task.dueTime);
  const near = task.dueDate === today || task.dueDate === addDays(today, 1);
  if (show === 'time' || (near && show !== 'day')) return time ?? 'Any time';
  if (task.dueDate < today) return dayLabel(task.dueDate, today);
  const day = near || task.dueDate > addDays(today, 6) ? dayLabel(task.dueDate, today) : format(task.dueDate, { weekday: 'short' });
  return time ? `${day}, ${time}` : day;
}

/** `show` always gives the day or only the time. Otherwise the row decides by how near the task is. */
export function TaskRow({ task, list, today, tag, show, selected, actions, drag }: { task: Task; list?: List; today: string; tag?: boolean; show?: 'day' | 'time'; selected?: boolean; actions?: ReactNode; drag?: HTMLAttributes<HTMLLIElement> & { draggable: true } }) {
  const { done, tick } = useTick(task, today);
  const { pathname, search } = useLocation();
  const late = missed(task, today);
  return (
    <li {...drag} className={`row${done ? ' done' : ''}${selected ? ' selected' : ''}`} data-row={task.id} style={{ '--vt': `task-${task.id}` } as CSSProperties}>
      <Check done={done} label={task.title} onToggle={tick} />
      <Link draggable={false} to={`/tasks/${task.id}${pathname.startsWith('/tasks') ? search : ''}`} aria-current={selected || undefined}>
        <strong><span className="strike">{task.title}</span></strong>
        {(list || task.routineId) && <small>{list && <><i className={`dot list-${list.color}`} /><span>{list.name}</span></>}{task.routineId && <span className="repeats"><Icon name="repeat" size={13} /><span className="sr">Repeats</span></span>}</small>}
      </Link>
      {tag && <PriorityTag value={task.priority} />}
      <span className={late ? 'when late' : 'when'}>{late && <span className="sr">Time passed, </span>}{whenLabel(task, today, show)}</span>
      {actions}
    </li>
  );
}

export function Ring({ value }: { value: number }) {
  return (
    <span className="ring">
      <svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="38.5" />
        {value > 0 && <circle cx="44" cy="44" r="38.5" pathLength="100" strokeDasharray={`${100 * value} 100`} transform="rotate(-90 44 44)" />}</svg>
      <b><Count value={Math.round(value * 100)} />%</b>
    </span>
  );
}
export const Meter = ({ value }: { value: number }) => <div className="meter" aria-hidden="true"><i style={{ width: `${Math.round(value * 100)}%` }} /></div>;

export type Tone = 'sage' | 'sand' | 'rose' | 'sky';
/** A soft coloured number. The small form is for phones. */
export function Stat({ icon, label, value, note, tone, to, small }: { icon: IconName; label: string; value: ReactNode; note?: string; tone: Tone; to?: string; small?: boolean }) {
  const inside = small
    ? <><Icon name={icon} /><strong>{value}</strong><small>{label}</small></>
    : <><span className="stat-icon"><Icon name={icon} size={21} weight={2} /></span><span><span>{label}</span><strong>{value}</strong><small>{note}</small></span></>;
  const look = `stat ${tone}${small ? ' small' : ''}`;
  return to ? <Link className={look} to={to}>{inside}</Link> : <div className={look}>{inside}</div>;
}

/** Tasks finished on each day of this week. */
export function WeekBars({ summary, day }: { summary: Summary; day: Day }) {
  const { week, perDay } = summary;
  const top = Math.max(1, ...week.map((d) => perDay.get(d) ?? 0));
  return (
    <div className="bars" role="img" aria-label={`Tasks done each day: ${week.filter((d) => d <= day).map((d) => `${format(d, { weekday: 'long' })} ${perDay.get(d) ?? 0}`).join(', ')}`}>
      {week.map((d) => { const n = perDay.get(d) ?? 0; return (
        <div key={d} title={`${format(d, { weekday: 'long' })}: ${d > day ? 'not yet' : `${n} done`}`} className={d === day ? 'now' : undefined}>
          <span>{d > day ? '' : n}</span><i className={n ? undefined : 'none'} style={{ '--h': n / top } as CSSProperties} /><small>{format(d, { weekday: 'short' })}</small></div>); })}
    </div>
  );
}

/* Fixed drawings from this project, never user content. */
export const Scene = () => <div className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scene }} />;
export const Sprout = () => <div className="sprout" aria-hidden="true" dangerouslySetInnerHTML={{ __html: sprout }} />;

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase()).join('');
export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{initials(name)}</span>;

export const Leaf = () => (
  <svg className="leaf" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21v-8.5A9.5 9.5 0 0 1 12.5 3H21v8.5A9.5 9.5 0 0 1 11.5 21z" fill="var(--mid)" /><path d="M3 21L21 3v8.5A9.5 9.5 0 0 1 11.5 21z" fill="var(--p)" /></svg>
);
export const Brand = ({ note }: { note?: string }) => <span className="brand"><Leaf /><span>{APP_NAME}{note && <small>{note}</small>}</span></span>;

const TABS = [['/', 'home', 'Home'], ['/tasks', 'tasks', 'Tasks'], null, ['/calendar', 'calendar', 'Calendar'], ['/profile', 'profile', 'Profile']] as const;
export function Tabs() {
  const { pathname } = useLocation();
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map((t) => t
        ? <NavLink key={t[0]} to={t[0]} end className={({ isActive }) => (isActive || (t[0] === '/profile' && pathname === '/lists') ? 'active' : undefined)}><Icon name={t[1]} />{t[2]}</NavLink>
        : <Link key="new" to="/new" className="add" aria-label="Add task"><Icon name="plus" size={25} weight={2.1} /></Link>)}
    </nav>
  );
}

/** The name in the browser tab, and where the reader starts after moving to a new page. */
export function usePageTitle(title: string) {
  useEffect(() => { document.title = title ? `${title} | ${APP_NAME}` : APP_NAME; }, [title]);
}

/** Goes back to where the person came from, or to a sensible page if they opened a link directly. */
export function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => ((history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}
/** The bar above a page on phones. */
export function TopBar({ title, fallback, icon = 'back', onLeave, children }: { title?: string; fallback: string; icon?: 'back' | 'close'; onLeave?: () => boolean; children?: ReactNode }) {
  const back = useBack(fallback);
  usePageTitle(title ?? '');
  return (
    <header className={icon === 'close' ? 'topbar centred' : 'topbar'}>
      <button type="button" className="icon-button" aria-label={icon === 'back' ? 'Back' : 'Close'} onClick={() => { if (!onLeave || onLeave()) back(); }}><Icon name={icon} size={20} /></button>
      {title ? <h1 tabIndex={-1}>{title}</h1> : <span className="grow" />}
      {children}
    </header>
  );
}

/** The top of a page: a title with search, reminders and profile on computers, and a simpler bar on phones. */
export function Head({ title, sub, back, actions, children }: { title: string; sub?: string; back?: string; actions?: ReactNode; children?: ReactNode }) {
  const desktop = useDesktop();
  const me = useMe().data;
  usePageTitle(title);
  if (!desktop) return back ? <TopBar title={title} fallback={back}>{children}</TopBar> : <header className="head"><h1 tabIndex={-1}>{title}</h1>{children}</header>;
  return (
    <header className="head">
      <div><h1 tabIndex={-1}>{title}</h1>{sub && <p>{sub}</p>}</div>
      {actions ?? <button type="button" className="search-button" onClick={openSearch}><Icon name="search" size={19} /><span className="grow">Search tasks and lists</span><kbd>{MOD}K</kbd></button>}
      <Bell />
      {me && <Link to="/profile" aria-label="Your profile"><Avatar name={me.name} /></Link>}
    </header>
  );
}

let opener: { el: Element; label: string } | null = null;
/** Notes what was pressed, because forms on computers are pages and the button may be drawn again afterwards. */
addEventListener('click', (e) => { const el = (e.target as Element).closest?.('a, button'); if (el && !el.closest('dialog')) opener = { el, label: el.getAttribute('aria-label') ?? el.textContent ?? '' }; }, true);
const focusOpener = () => {
  if (!opener || document.querySelector('dialog[open]') || (document.activeElement && !document.activeElement.matches('body, h1'))) return;
  const again = opener.el.isConnected ? opener.el : [...document.querySelectorAll('main a, main button')].find((el) => (el.getAttribute('aria-label') ?? el.textContent) === opener!.label);
  ((again ?? document.querySelector('h1')) as HTMLElement | null)?.focus();
};

/** A window over the page, for forms. Escape closes it, and focus goes back to what opened it. `onLeave` can stop it closing. */
export function Sheet({ title, onClose, onLeave, children }: { title: string; onClose: () => void; onLeave?: () => boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => () => void setTimeout(focusOpener, 60), []);
  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLElement>('[data-first]')?.focus(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onCancel={(e) => { if (e.target === ref.current && onLeave && !onLeave()) e.preventDefault(); }}>
      <header><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={() => { if (!onLeave || onLeave()) ref.current?.close(); }}><Icon name="close" size={20} /></button></header>
      {children}
    </dialog>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
export function Status({ error, retry }: { error: Error | null; retry?: () => void }) {
  const slow = useSlow(!error);
  if (error) return <Empty><p>{error.message}</p>{retry && <button type="button" className="button quiet" onClick={retry}>Try again</button>}</Empty>;
  return <Empty><p role="status">{slow ? 'Still loading. The server can take up to a minute to wake up.' : 'Loading…'}</p></Empty>;
}
export function useSlow(waiting: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [waiting]);
  return slow;
}

export function Confirm({ open, title, action, onConfirm, onClose, children, more }: {
  open: boolean; title: string; action: string; onConfirm: () => void; onClose: () => void; children?: ReactNode; more?: { action: string; run: () => void };
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); else ref.current?.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className={more ? 'dialog-actions stacked' : 'dialog-actions'}>
        {!more && <button type="button" className="button quiet" onClick={onClose}>Cancel</button>}
        <button type="button" className="button danger" onClick={onConfirm}>{action}</button>
        {more && <><button type="button" className="button soft-danger" onClick={more.run}>{more.action}</button><button type="button" className="button quiet" onClick={onClose}>Cancel</button></>}
      </div>
    </dialog>
  );
}

export { toast };
export function Toasts() {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [held, hold] = useState(false);
  useEffect(() => {
    onToast((t) => { setCurrent(t); hold(false); });
    const undo = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || (e.target as Element).closest?.('input, textarea')) return;
      if (undoLast()) e.preventDefault();
    };
    addEventListener('keydown', undo);
    return () => removeEventListener('keydown', undo);
  }, []);
  // Waits while someone is reaching for the button.
  useEffect(() => {
    if (!current || held) return;
    const t = setTimeout(() => setCurrent(null), current.action ? 7000 : 5000);
    return () => clearTimeout(t);
  }, [current, held]);
  return (
    <div className="toasts" role="status" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>{current && <p key={current.key}><span className="grow">{current.message}</span>
      {current.action && <button type="button" onClick={() => { const { run } = current.action!; clearToast(); run(); }}>{current.action.label}</button>}</p>}</div>
  );
}

/** Says plainly that nothing can be saved, and how old the tasks on screen are. */
export function OfflineBar() {
  const online = useSyncExternalStore((change) => { addEventListener('online', change); addEventListener('offline', change); return () => { removeEventListener('online', change); removeEventListener('offline', change); }; }, () => navigator.onLine);
  const tasks = useTasks();
  if (online) return null;
  const at = tasks.dataUpdatedAt ? new Date(tasks.dataUpdatedAt) : null;
  const when = at && (at.toDateString() === new Date().toDateString() ? timeLabel(`${at.getHours()}:${at.getMinutes()}`) : dayLabel(toDay(at)));
  return <p className="offline" role="status">You’re offline, so changes can’t be saved.{when && ` Showing your tasks from ${when}.`}</p>;
}
