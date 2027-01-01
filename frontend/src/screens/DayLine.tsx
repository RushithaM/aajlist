import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { List, Task } from '../api';
import { timeLabel } from '../dates';

const hours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
const clock = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const partOfDay = (h: number) => (h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night');

/** Today from 8 AM to 8 PM, stretched when something falls outside. Dots are timed tasks, and the large one is now. */
export function DayLine({ tasks, lists }: { tasks: Task[]; lists?: List[] }) {
  const [now, setNow] = useState(clock);
  useEffect(() => { const t = setInterval(() => setNow(clock()), 30_000); return () => clearInterval(t); }, []);
  const timed = tasks.filter((t) => t.dueTime);
  const at = [now, ...timed.map((t) => hours(t.dueTime!))];
  let from = Math.min(8, Math.floor(Math.min(...at)));
  let to = Math.max(20, Math.ceil(Math.max(...at)));
  // Four labels need a span that divides by three.
  while ((to - from) % 3) { if (to < 24) to++; else from--; }
  const place = (h: number) => `${((h - from) / (to - from)) * 100}%`;
  const time = `${Math.floor(now)}:${Math.floor((now % 1) * 60)}`;
  return (
    <section className="card dayline" aria-label="Your day, hour by hour">
      <div className="section-head"><h2>Your day</h2><span>{partOfDay(now)}, {timeLabel(time)}</span></div>
      <div className="line-track">
        <i className="gone" style={{ width: place(now) }} />
        {timed.map((t) => (
          <Link key={t.id} to={`/tasks/${t.id}`} viewTransition className={`stop${t.completedAt ? ' done' : ''}${Math.abs(hours(t.dueTime!) - now) < 0.5 ? ' under' : ''}`} style={{ left: place(hours(t.dueTime!)), '--at': place(hours(t.dueTime!)) } as CSSProperties}
            aria-label={`${t.title}, ${timeLabel(t.dueTime!)}${t.completedAt ? ', done' : ''}`}>
            <span><i className={`dot list-${lists?.find((l) => l.id === t.listId)?.color ?? 'slate'}`} />{t.title}, {timeLabel(t.dueTime!)}</span></Link>))}
        <i className="now-mark" style={{ left: place(now) }} />
      </div>
      <div className="hours" aria-hidden="true">{[0, 1, 2, 3].map((i) => { const h = from + (i * (to - from)) / 3; return <span key={i} style={{ left: place(h) }}>{hourLabel(h)}</span>; })}</div>
    </section>
  );
}
