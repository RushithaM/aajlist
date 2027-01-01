import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { Task } from './api';
import { useMe, useTasks, useToday } from './data';
import { dayLabel, timeLabel, toDay } from './dates';
import { pushIsOn } from './device';
import { Icon } from './ui';

/** Ten minutes before a timed task, and 8:00 on the day for the rest, as the server sends them. */
const remindAt = (t: Task) => new Date(new Date(`${t.dueDate}T${t.dueTime ?? '08:00'}:00`).getTime() - (t.dueTime ? 600_000 : 0));

/** The next reminders, and whether this device will show them. */
export function Bell() {
  const me = useMe().data;
  const day = useToday();
  const tasks = useTasks().data;
  const { pathname } = useLocation();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { if (open) pushIsOn().then((push) => setOn(push && !!me?.remindersEnabled)); }, [open, me?.remindersEnabled]);
  useEffect(() => { if (panel.current?.matches(':popover-open')) panel.current.hidePopover(); }, [pathname]);
  const seen = new Set<string>();
  const next = open ? (tasks ?? []).filter((t) => t.remind && !t.completedAt).map((t) => ({ t, at: remindAt(t) })).filter(({ at }) => at.getTime() > Date.now())
    .sort((a, b) => a.at.getTime() - b.at.getTime()).filter(({ t }) => !t.routineId || (!seen.has(t.routineId) && seen.add(t.routineId))).slice(0, 5) : [];
  return (
    <>
      <button type="button" className="icon-button bell" aria-label="Reminders" popoverTarget="reminders"><Icon name="bell" size={20} /></button>
      <div id="reminders" ref={panel} popover="auto" onToggle={(e) => setOpen((e.nativeEvent as ToggleEvent).newState === 'open')}>
        <h2>Next reminders</h2>
        {next.length ? <ul>{next.map(({ t, at }) => (
          <li key={t.id}><Link to={`/tasks/${t.id}`}><strong>{t.title}</strong><small>{dayLabel(toDay(at), day)}, {timeLabel(`${at.getHours()}:${at.getMinutes()}`)}</small></Link></li>))}</ul>
          : <p>No reminders are waiting.</p>}
        {on !== null && <p className="bell-foot">{on ? 'Reminders are on for this device.' : <>Reminders are off on this device. <Link to="/profile">Turn on</Link></>}</p>}
      </div>
    </>
  );
}
