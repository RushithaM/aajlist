import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useLists, useMoveTask, useTasks, useToday, useRoomy } from '../data';
import { addDays, dayLabel, format, timeLabel, weekOf } from '../dates';
import { glide } from '../motion';
import { Empty, Icon, Status, toast } from '../ui';

export function Calendar() {
  const now = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const [day, setDay] = useState(now);
  const grid = useRoomy();
  const move = useMoveTask();
  const [drag, setDrag] = useState<{ id: string; over?: string } | null>(null);
  const drop = (id: string, to: string) => {
    const from = tasks.data?.find((t) => t.id === id)?.dueDate;
    setDrag(null);
    if (!from || from === to) return;
    glide(() => move.mutate({ id, dueDate: to }));
    toast(`Moved to ${dayLabel(to, now).replace(/^(T|Y)/, (c) => c.toLowerCase())}`, { label: 'Undo', run: () => glide(() => move.mutate({ id, dueDate: from })) });
  };
  const due = tasks.data?.filter((t) => t.dueDate === day);
  const busy = new Set(tasks.data?.map((t) => t.dueDate));
  return (
    <>
      <header className="week-head">
        <div className="section-head">
          <h1 className="page-title">{format(day, { month: 'long', year: 'numeric' })}</h1>
          <div className="week-nav">
            {day !== now && <button type="button" className="text-button" onClick={() => setDay(now)}>Today</button>}
            <button type="button" className="icon-button" aria-label="Previous week" onClick={() => glide(() => setDay(addDays(day, -7)))}><Icon name="prev" weight={2.2} /></button>
            <button type="button" className="icon-button" aria-label="Next week" onClick={() => glide(() => setDay(addDays(day, 7)))}><Icon name="next" weight={2.2} /></button>
          </div>
        </div>
        {!grid && <div className="week">
          {weekOf(day).map((d) => (
            <button key={d} type="button" aria-pressed={d === day} className={d === now ? 'now' : undefined}
              aria-label={`${format(d, { weekday: 'long', day: 'numeric', month: 'long' })}${busy.has(d) ? ', has tasks' : ''}`} onClick={() => setDay(d)}>
              <span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b><i className={busy.has(d) ? 'dot' : undefined} />
            </button>))}
        </div>}
      </header>
      {grid ? (tasks.data ? (
        <div className="week-grid">{weekOf(day).map((d) => (
          <section key={d} className={`${d === now ? 'now' : ''}${drag?.over === d ? ' over' : ''}`}
            onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== d) setDrag({ ...drag, over: d }); }}
            onDrop={(e) => { e.preventDefault(); if (drag) drop(drag.id, d); }}
            aria-label={format(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
            <h2><span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b></h2>
            <ul>{tasks.data.filter((t) => t.dueDate === d).map((t) => (
              <li key={t.id} style={{ '--vt': `task-${t.id}` } as CSSProperties} data-row={t.id} className={drag?.id === t.id ? 'dragging' : undefined}
                draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.title); setDrag({ id: t.id }); }} onDragEnd={() => setDrag(null)}>
                <Link draggable={false} viewTransition to={`/tasks/${t.id}`} className={`event list-${lists?.find((l) => l.id === t.listId)?.color ?? 'slate'}${t.completedAt ? ' done' : ''}`}>
                <strong>{t.title}</strong><small>{t.dueTime ? timeLabel(t.dueTime) : 'Any time'}{t.completedAt && <span className="sr">, done</span>}</small></Link></li>))}</ul>
            <Link className="day-add" to={`/new?date=${d}`} aria-label={`Add task on ${format(d, { weekday: 'long', day: 'numeric', month: 'long' })}`}><Icon name="plus" size={20} /></Link>
          </section>))}
        </div>) : <Status error={tasks.error} retry={() => tasks.refetch()} />)
      : <div className="stack agenda">
        <div className="section-head">
          <h2>{day === now ? `Today, ${format(day, { day: 'numeric', month: 'long' })}` : format(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <Link to={`/new?date=${day}`}>Add task</Link>
        </div>
        {!due ? <Status error={tasks.error} retry={() => tasks.refetch()} />
          : !due.length ? <Empty><p>Nothing planned for {['Today', 'Tomorrow', 'Yesterday'].includes(dayLabel(day, now)) ? dayLabel(day, now).toLowerCase() : 'this day'}.</p></Empty>
          : <ul>{due.map((t) => {
            const list = lists?.find((l) => l.id === t.listId);
            return (
              <li key={t.id}>
                <span className="muted">{t.dueTime ? timeLabel(t.dueTime) : 'Any time'}</span>
                <Link to={`/tasks/${t.id}`} className={`event list-${list?.color ?? 'slate'}${t.completedAt ? ' done' : ''}`}>
                  <strong>{t.title}</strong><small>{list?.name}{t.completedAt ? ', done' : ''}</small></Link>
              </li>);
          })}</ul>}
      </div>}
    </>
  );
}
