import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Task } from '../api';
import { plural, useDesktop, useLists, useMoveTask, useRange, useTasks, useToday } from '../data';
import { addDays, dayLabel, format, monthOf, shiftMonth, timeLabel, type Day } from '../dates';
import { calm, glide } from '../motion';
import { Empty, Head, Icon, Status, TaskRow, toast } from '../ui';

const long = (d: Day) => format(d, { weekday: 'long', day: 'numeric', month: 'long' });
/** How many tasks a day shows before the rest is counted. */
const ROOM = 4;

export function Calendar() {
  const now = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const [params, setParams] = useSearchParams();
  const asked = params.get('day');
  const day = asked && /^\d{4}-\d\d-\d\d$/.test(asked) ? asked : now;
  // Kept in the address, so coming back from a task returns to the same day.
  const setDay = (d: Day) => setParams(d === now ? {} : { day: d }, { replace: true });
  const panel = useRef<HTMLElement>(null);
  const desktop = useDesktop();
  const move = useMoveTask();
  const [drag, setDrag] = useState<{ id: string; over?: string } | null>(null);
  const listOf = (t: Task) => lists?.find((l) => l.id === t.listId);
  const drop = (id: string, to: string) => {
    const from = tasks.data?.find((t) => t.id === id)?.dueDate;
    setDrag(null);
    if (!from || from === to) return;
    glide(() => move.mutate({ id, dueDate: to }));
    toast(`Moved to ${dayLabel(to, now).replace(/^(Today|Tomorrow|Yesterday)/, (c) => c.toLowerCase())}`, { label: 'Undo', run: () => glide(() => move.mutate({ id, dueDate: from })) });
  };
  // Open tasks first within each day.
  const days = monthOf(day);
  // The normal list goes back 90 days, so older months are fetched when they are opened.
  const older = useRange(days[0]!, days.at(-1)!, days[0]! < addDays(now, -85));
  const all = new Map([...(older.data ?? []), ...(tasks.data ?? [])].map((t) => [t.id, t]));
  const dragOf = (t: Task) => ({ draggable: true as const, onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.title); setDrag({ id: t.id }); }, onDragEnd: () => setDrag(null) });
  const byDay = new Map<Day, Task[]>();
  for (const t of [...all.values()].sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt))) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t]);
  const due = byDay.get(day) ?? [];
  const turn = (by: number) => glide(() => setDay(shiftMonth(day, by, now)));
  const nav = <>
    <button type="button" className="icon-button" aria-label="Previous month" onClick={() => turn(-1)}><Icon name="prev" size={20} /></button>
    {(desktop || day !== now) && <button type="button" className="button small line-button" onClick={() => glide(() => setDay(now))}>Today</button>}
    <button type="button" className="icon-button" aria-label="Next month" onClick={() => turn(1)}><Icon name="next" size={20} /></button></>;
  const rows = !tasks.data ? <Status error={tasks.error} retry={() => tasks.refetch()} />
    : older.isLoading ? <Status error={older.error} /> : due.length ? <ul className="rows">{due.map((t) => <TaskRow key={t.id} task={t} today={now} show="time" list={listOf(t)} drag={desktop ? dragOf(t) : undefined} />)}</ul>
    : <Empty><p>Nothing planned for {['Today', 'Tomorrow', 'Yesterday'].includes(dayLabel(day, now)) ? dayLabel(day, now).toLowerCase() : 'this day'}.</p></Empty>;
  const title = format(day, { month: 'long', year: 'numeric' });
  const weekdays = days.slice(0, 7).map((d) => <span key={d} className="weekday" aria-hidden="true">{format(d, { weekday: 'short' })}</span>);
  const look = (d: Day) => `${d === now ? 'now' : ''}${d === day ? ' picked' : ''}${d.slice(0, 7) !== day.slice(0, 7) ? ' other' : ''}`;

  if (!desktop) return (
    <div className="page calendar">
      <Head title={title}>{nav}</Head>
      <div className="card month">{weekdays}{days.map((d) => {
        const open = (byDay.get(d) ?? []).filter((t) => !t.completedAt);
        return <button key={d} type="button" className={look(d)} aria-pressed={d === day} aria-label={`${long(d)}${byDay.has(d) ? `, ${plural(byDay.get(d)!.length, 'task')}` : ''}`} onClick={() => setDay(d)}>
          {Number(d.slice(8))}<span>{[...new Set(open.map((t) => listOf(t)?.color ?? 'slate'))].slice(0, 3).map((c) => <i key={c} className={`dot list-${c}`} />)}</span></button>;
      })}</div>
      <section><div className="section-head"><h2>{long(day).replace(/^(\w+) /, '$1, ')}</h2><Link to={`/new?date=${day}`}>Add task</Link></div><div className="card">{rows}</div></section>
    </div>);

  const doneHere = due.filter((t) => t.completedAt).length;
  const late = (tasks.data ?? []).filter((t) => !t.completedAt && t.dueDate < now);
  const pick = (d: Day) => { setDay(d); if (matchMedia('(max-width: 1239px)').matches) setTimeout(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }), 50); };
  return (
    <div className="page calendar">
      <Head title={title} sub="Drag a task to another day to move it." actions={<>{nav}<Link className="button small" to={`/new?date=${day}`}><Icon name="plus" size={19} weight={2} />New task</Link></>} />
      <div className="calendar-main">
        <div className="card month-grid">{weekdays}{days.map((d) => {
          const here = byDay.get(d) ?? [];
          const shown = here.slice(0, here.length > ROOM ? ROOM - 1 : ROOM);
          return (
            <section key={d} className={`${look(d)}${drag?.over === d ? ' over' : ''}`} aria-label={long(d)}
              onClick={(e) => { if (!(e.target as Element).closest('a')) pick(d); }}
              onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== d) setDrag({ ...drag, over: d }); }}
              onDrop={(e) => { e.preventDefault(); if (drag) drop(drag.id, d); }}>
              <button type="button" aria-pressed={d === day} aria-label={`Show ${long(d)}`}>{Number(d.slice(8))}</button>
              <ul className={here.length === 1 ? 'single' : undefined}>{shown.map((t) => (
                <li key={t.id} style={{ '--vt': `task-${t.id}` } as CSSProperties} data-row={t.id} className={drag?.id === t.id ? 'dragging' : undefined}
                  {...dragOf(t)}>
                  <Link draggable={false} to={`/tasks/${t.id}`} title={`${t.title}${t.dueTime ? `, ${timeLabel(t.dueTime)}` : ''}`} className={`event list-${listOf(t)?.color ?? 'slate'}${t.completedAt ? ' done' : ''}`}>{t.title}{t.completedAt && <span className="sr">, done</span>}</Link></li>))}</ul>
              {here.length > shown.length && <small>{here.length - shown.length} more</small>}
            </section>);
        })}</div>
        <aside ref={panel}>
          <section className="card"><h2>{long(day).replace(/^(\w+) /, '$1, ')}</h2><p className="muted">{!tasks.data ? '' : due.length ? `${doneHere} of ${plural(due.length, 'task')} done` : 'A free day'}</p>{rows}
            <Link className="button small tint" to={`/new?date=${day}`}><Icon name="plus" size={19} weight={2} />Add a task here</Link></section>
          {late.length > 0 && <section className="card"><div className="section-head"><h2>Overdue</h2>{late.length > 5 && <Link to="/tasks?show=overdue">See all {late.length}</Link>}</div><p className="muted">Drag one to a day to plan it again.</p>
            <ul className="rows">{late.slice(0, 5).map((t) => <TaskRow key={t.id} task={t} today={now} list={listOf(t)} drag={dragOf(t)} />)}</ul></section>}
        </aside>
      </div>
    </div>);
}
