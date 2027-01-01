import { useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Task } from '../api';
import { plural, useDesktop, useLists, useMoveTask, useTasks, useToday } from '../data';
import { addDays, dayLabel, format, monthOf, shiftMonth, weekOf, type Day } from '../dates';
import { glide } from '../motion';
import { Empty, Head, Icon, Scene, Status, TaskRow, toast } from '../ui';
import { DayLine } from './DayLine';

const long = (d: Day) => format(d, { weekday: 'long', day: 'numeric', month: 'long' });
/** How many tasks a day shows before the rest is counted. */
const ROOM = 3;

export function Calendar() {
  const now = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const [params] = useSearchParams();
  const asked = params.get('day');
  const [day, setDay] = useState(asked && /^\d{4}-\d\d-\d\d$/.test(asked) ? asked : now);
  const desktop = useDesktop();
  const move = useMoveTask();
  const [drag, setDrag] = useState<{ id: string; over?: string } | null>(null);
  const listOf = (t: Task) => lists?.find((l) => l.id === t.listId);
  const drop = (id: string, to: string) => {
    const from = tasks.data?.find((t) => t.id === id)?.dueDate;
    setDrag(null);
    if (!from || from === to) return;
    glide(() => move.mutate({ id, dueDate: to }));
    toast(`Moved to ${dayLabel(to, now).replace(/^(T|Y)/, (c) => c.toLowerCase())}`, { label: 'Undo', run: () => glide(() => move.mutate({ id, dueDate: from })) });
  };
  // Open tasks first within each day.
  const byDay = new Map<Day, Task[]>();
  for (const t of [...(tasks.data ?? [])].sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt))) byDay.set(t.dueDate, [...(byDay.get(t.dueDate) ?? []), t]);
  const due = byDay.get(day) ?? [];
  const days = monthOf(day);
  const turn = (by: number) => glide(() => setDay(shiftMonth(day, by, now)));
  const nav = <>
    <button type="button" className="icon-button" aria-label="Previous month" onClick={() => turn(-1)}><Icon name="prev" size={20} /></button>
    {desktop && <button type="button" className="button small line-button" onClick={() => glide(() => setDay(now))}>Today</button>}
    <button type="button" className="icon-button" aria-label="Next month" onClick={() => turn(1)}><Icon name="next" size={20} /></button></>;
  const rows = !tasks.data ? <Status error={tasks.error} retry={() => tasks.refetch()} />
    : due.length ? <ul className="rows">{due.map((t) => <TaskRow key={t.id} task={t} today={now} list={listOf(t)} />)}</ul>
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

  const nextWeek = weekOf(addDays(now, 7)).reduce((n, d) => n + (byDay.get(d)?.filter((t) => !t.completedAt).length ?? 0), 0);
  const doneHere = due.filter((t) => t.completedAt).length;
  return (
    <div className="page calendar">
      <Head title={title} sub="Drag a task to another day to move it." actions={<>{nav}<Link className="button small" to={`/new?date=${day}`}><Icon name="plus" size={19} weight={2} />New task</Link></>} />
      <div className="calendar-main">
        <div className="card month-grid">{weekdays}{days.map((d) => {
          const all = byDay.get(d) ?? [];
          const shown = all.slice(0, all.length > ROOM ? ROOM - 1 : ROOM);
          return (
            <section key={d} className={`${look(d)}${drag?.over === d ? ' over' : ''}`} aria-label={long(d)}
              onClick={(e) => { if (!(e.target as Element).closest('a')) setDay(d); }}
              onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== d) setDrag({ ...drag, over: d }); }}
              onDrop={(e) => { e.preventDefault(); if (drag) drop(drag.id, d); }}>
              <button type="button" aria-pressed={d === day} aria-label={`Show ${long(d)}`}>{Number(d.slice(8))}</button>
              <ul>{shown.map((t) => (
                <li key={t.id} style={{ '--vt': `task-${t.id}` } as CSSProperties} data-row={t.id} className={drag?.id === t.id ? 'dragging' : undefined}
                  draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.title); setDrag({ id: t.id }); }} onDragEnd={() => setDrag(null)}>
                  <Link draggable={false} viewTransition to={`/tasks/${t.id}`} title={t.title} className={`event list-${listOf(t)?.color ?? 'slate'}${t.completedAt ? ' done' : ''}`}>{t.title}{t.completedAt && <span className="sr">, done</span>}</Link></li>))}</ul>
              {all.length > shown.length && <small>{all.length - shown.length} more</small>}
            </section>);
        })}</div>
        <aside>
          <section className="card"><h2>{long(day).replace(/^(\w+) /, '$1, ')}</h2><p className="muted">{due.length ? `${doneHere} of ${plural(due.length, 'task')} done` : 'A free day'}</p>{rows}</section>
          <DayLine tasks={byDay.get(now) ?? []} lists={lists} />
          <div className="calendar-note"><Scene /><p>{nextWeek ? `Next week ${nextWeek < 6 ? 'is light' : nextWeek < 13 ? 'looks steady' : 'is busy'}: ${plural(nextWeek, 'task')} so far.` : 'Nothing planned for next week yet.'}</p></div>
        </aside>
      </div>
    </div>);
}
