import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import type { List, Task } from './api';
import { useToggleTask } from './data';
import { dayLabel, timeLabel } from './dates';

export const APP_NAME = import.meta.env.VITE_APP_NAME as string;

const ICONS = {
  home: 'M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM10 20.5V14h4v6.5',
  tasks: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM8.5 12.3l2.5 2.5 4.8-5',
  calendar: 'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8.5 3v4M15.5 3v4',
  profile: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', back: 'M19 12H5M11 6l-6 6 6 6', next: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6',
  arrow: 'M5 12h14M13 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5',
  edit: 'M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5',
  trash: 'M4.5 7h15M9 7V4.5h6V7M6.5 7l.8 13h9.4l.8-13M10 11v5.5M14 11v5.5',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  chart: 'M5 20v-7M12 20V5M19 20v-10', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  phone: 'M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3zM11 18h2',
  flame: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .8-3.5 2-4.5.3 1.5 1 2.3 2 2.5C10 9 10.5 5.5 12 3z',
};
export function Icon({ name, size = 22, weight = 2 }: { name: keyof typeof ICONS; size?: number; weight?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" strokeWidth={weight} aria-hidden="true"><path d={ICONS[name]} /></svg>
  );
}

export function Check({ done, label, onToggle }: { done: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={`Done: ${label}`} onClick={onToggle}>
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

export function Choice<T extends string>({ label, options, value, onChange, tone }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; tone?: boolean;
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={tone ? `choice tone-${o.value}` : 'choice'} aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

const PRIORITY = { high: 'High', medium: 'Medium', low: 'Low' };
export const PriorityTag = ({ value }: { value: Task['priority'] }) => <span className={`tag tone-${value}`}>{PRIORITY[value]}</span>;

export function TaskRow({ task, list, today, compact }: { task: Task; list?: List; today: string; compact?: boolean }) {
  const toggle = useToggleTask();
  const done = !!task.completedAt;
  const time = task.dueTime ? timeLabel(task.dueTime) : null;
  const when = task.dueDate === today ? `${time ?? 'Any time'}${list ? `, ${list.name}` : ''}` : [dayLabel(task.dueDate, today), time].filter(Boolean).join(', ');
  return (
    <li className={done ? 'row done' : 'row'}>
      <Check done={done} label={task.title} onToggle={() => toggle.mutate({ id: task.id, done: !done })} />
      <Link to={`/tasks/${task.id}`}>
        <strong>{task.title}</strong>
        {!compact && <small>{when}</small>}
      </Link>
      {compact ? <small className="when">{time ?? 'Any time'}</small> : <PriorityTag value={task.priority} />}
    </li>
  );
}

export function Ring({ value }: { value: number }) {
  const length = 2 * Math.PI * 38;
  return (
    <span className="ring">
      <svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="38" />
        {value > 0 && <circle cx="44" cy="44" r="38" strokeDasharray={`${length * value} ${length}`} transform="rotate(-90 44 44)" />}</svg>
      <b>{Math.round(value * 100)}%</b>
    </span>
  );
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase()).join('');
export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{initials(name)}</span>;

export const Brand = () => <span className="brand"><span className="logo"><Icon name="check" size={20} weight={3.2} /></span>{APP_NAME}</span>;

const SIDE = [['/', 'home', 'Home'], ['/tasks', 'tasks', 'Tasks'], ['/calendar', 'calendar', 'Calendar'], ['/progress', 'chart', 'Progress'], ['/lists', 'list', 'Lists']] as const;
/** Replaces the bottom tabs on wide screens. */
export function Sidebar({ name }: { name: string }) {
  return (
    <div className="sidebar">
      <Link to="/"><Brand /></Link>
      <Link className="button" to="/new"><Icon name="plus" size={20} weight={2.4} />Add task</Link>
      <nav aria-label="Main">{SIDE.map(([to, icon, label]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}</nav>
      <NavLink className="side-profile" to="/profile"><Avatar name={name} /><span>{name}</span></NavLink>
    </div>
  );
}

const TABS = [['/', 'home', 'Home'], ['/tasks', 'tasks', 'Tasks'], null, ['/calendar', 'calendar', 'Calendar'], ['/profile', 'profile', 'Profile']] as const;
export function Tabs() {
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map((t) => t
        ? <NavLink key={t[0]} to={t[0]} end><Icon name={t[1]} size={24} />{t[2]}</NavLink>
        : <Link key="new" to="/new" className="add" aria-label="Add task"><Icon name="plus" size={26} weight={2.4} /></Link>)}
    </nav>
  );
}

/** Goes back to where the person came from, or to a sensible page if they opened a link directly. */
export function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => ((history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}
export function TopBar({ title, fallback, icon = 'back', children }: { title?: string; fallback: string; icon?: 'back' | 'close'; children?: ReactNode }) {
  const back = useBack(fallback);
  return (
    <header className="topbar">
      <button type="button" className="icon-button" aria-label={icon === 'back' ? 'Back' : 'Close'} onClick={back}><Icon name={icon} size={24} weight={2.2} /></button>
      {title ? <h1>{title}</h1> : <span className="grow" />}
      {children}
    </header>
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

export function Confirm({ open, title, action, onConfirm, onClose, children }: {
  open: boolean; title: string; action: string; onConfirm: () => void; onClose: () => void; children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); else ref.current?.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className="dialog-actions">
        <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
        <button type="button" className="button danger" onClick={onConfirm}>{action}</button>
      </div>
    </dialog>
  );
}

let show: (message: string) => void = () => {};
export const toast = (message: string) => show(message);
export function Toasts() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { show = setMessage; }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(t);
  }, [message]);
  return <div className="toasts" role="status">{message && <p>{message}</p>}</div>;
}
