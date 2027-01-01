import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { List, Task } from '../api';
import { timeLabel } from '../dates';

const SKY: [number, string][] = [[0, '#12163A'], [4.5, '#262B66'], [6, '#F2A68D'], [7.5, '#FFD9B8'], [9, '#BBD8FF'], [13, '#8FC4FF'], [16.5, '#AECBFF'], [18.2, '#FFBE94'], [19.2, '#C98BC4'], [20.5, '#4A3F92'], [22, '#1C2156'], [24, '#12163A']];
const hours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
const clock = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const PILL = 176, GAP = 8;

/** Today as a sky from morning to night. Timed tasks sit at their hour, and the sun or moon marks now. */
export function DayLine({ tasks, lists }: { tasks: Task[]; lists?: List[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  const [now, setNow] = useState(clock);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { const t = setInterval(() => setNow(clock()), 30_000); return () => clearInterval(t); }, []);

  const timed = tasks.filter((t) => t.dueTime).sort((a, b) => a.dueTime!.localeCompare(b.dueTime!));
  const at = timed.map((t) => hours(t.dueTime!));
  const from = Math.max(0, Math.floor(Math.min(6, now, ...at)));
  const to = Math.min(24, Math.ceil(Math.max(22, now + 0.5, ...at.map((h) => h + 1))));
  const pct = (h: number) => ((h - from) / (to - from)) * 100;
  const ends: number[] = [];
  const pills = timed.map((task, i) => {
    const left = Math.min((pct(at[i]!) / 100) * width, width - PILL - 12);
    let lane = ends.findIndex((end) => end + GAP <= left);
    if (lane < 0) lane = ends.length;
    ends[lane] = left + PILL;
    return { task, left, lane };
  });
  const night = now < 6 || now >= 19;
  const every = (to - from) * 46 > width ? 3 : 2;
  const marks = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((h) => (h - from) % every === 0 && h < to);
  return (
    <section className="dayline" aria-label="Your day, hour by hour">
      <div className="sky" ref={box} style={{ height: Math.max(118, 62 + Math.max(1, ends.length) * 54), background: `linear-gradient(90deg, ${SKY.map(([h, c]) => `${c} ${pct(h).toFixed(1)}%`).join(', ')})` }}>
        <div className="gone" style={{ width: `${pct(now)}%` }} />
        <div className={night ? 'now-mark moon' : 'now-mark'} style={{ left: `${pct(now)}%` }}><i /><span>{timeLabel(`${String(Math.floor(now)).padStart(2, '0')}:${String(Math.floor((now % 1) * 60)).padStart(2, '0')}`)}</span></div>
        {pills.map(({ task, left, lane }, i) => (
          <Link key={task.id} to={`/tasks/${task.id}`} viewTransition className={task.completedAt ? 'pill done' : 'pill'} style={{ left, top: 48 + lane * 54, width: PILL, animationDelay: `${i * 45}ms` }}>
            <i className={`swatch list-${lists?.find((l) => l.id === task.listId)?.color ?? 'slate'}`} />
            <span><strong>{task.title}</strong><small>{timeLabel(task.dueTime!)}{task.completedAt && <span className="sr">, done</span>}</small></span>
          </Link>))}
        {!pills.length && <p className="sky-note">Give a task a time and it will land here.</p>}
      </div>
      <div className="hours" aria-hidden="true">{marks.map((h) => <span key={h} style={{ left: `${pct(h)}%` }}>{hourLabel(h)}</span>)}</div>
    </section>
  );
}
