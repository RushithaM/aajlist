import { useState } from 'react';
import { Link } from 'react-router';
import { useLists, useTasks, useToday } from '../data';
import { addDays, dayLabel, format, timeLabel, weekOf } from '../dates';
import { Empty, Icon, Status } from '../ui';

export function Calendar() {
  const now = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const [day, setDay] = useState(now);
  const due = tasks.data?.filter((t) => t.dueDate === day);
  const busy = new Set(tasks.data?.map((t) => t.dueDate));
  return (
    <>
      <header className="week-head">
        <div className="section-head">
          <h1 className="page-title">{format(day, { month: 'long', year: 'numeric' })}</h1>
          <div className="week-nav">
            {day !== now && <button type="button" className="text-button" onClick={() => setDay(now)}>Today</button>}
            <button type="button" className="icon-button" aria-label="Previous week" onClick={() => setDay(addDays(day, -7))}><Icon name="prev" weight={2.2} /></button>
            <button type="button" className="icon-button" aria-label="Next week" onClick={() => setDay(addDays(day, 7))}><Icon name="next" weight={2.2} /></button>
          </div>
        </div>
        <div className="week">
          {weekOf(day).map((d) => (
            <button key={d} type="button" aria-pressed={d === day} className={d === now ? 'now' : undefined}
              aria-label={`${format(d, { weekday: 'long', day: 'numeric', month: 'long' })}${busy.has(d) ? ', has tasks' : ''}`} onClick={() => setDay(d)}>
              <span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b><i className={busy.has(d) ? 'dot' : undefined} />
            </button>))}
        </div>
      </header>
      <div className="stack agenda">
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
      </div>
    </>
  );
}
