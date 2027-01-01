import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { User } from '../api';
import { useStats, useTasks, useToday, useUpdateMe } from '../data';
import { format, streak } from '../dates';
import { PUSH_MESSAGE, pushIsOn, saved, turnOnPush } from '../device';
import { Empty, Icon, Status, TaskRow, toast } from '../ui';

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase()).join('');
export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{initials(name)}</span>;

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export function Home({ user }: { user: User }) {
  const day = useToday();
  const tasks = useTasks();
  const stats = useStats();
  if (!tasks.data) return <Status error={tasks.error} retry={() => tasks.refetch()} />;
  const open = tasks.data.filter((t) => !t.completedAt);
  const due = tasks.data.filter((t) => t.dueDate === day).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt));
  const done = due.filter((t) => t.completedAt).length;
  const left = due.length - done;
  const days = streak(new Set(stats.data?.map((s) => s.day)), day);
  return (
    <div className="stack">
      <header className="hello">
        <div><p className="muted">{format(day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greeting()}, {user.name.split(' ')[0]}</h1></div>
        <Link to="/profile" aria-label="Open profile"><Avatar name={user.name} /></Link>
      </header>
      <ReminderPrompt user={user} />
      <Link to="/progress" className="hero">
        <Ring value={due.length ? done / due.length : 0} />
        <span className="grow">
          <strong>{due.length ? `${done} of ${due.length} ${due.length === 1 ? 'task' : 'tasks'} done` : 'Nothing due today'}</strong>
          <span>{!due.length ? 'Add a task or enjoy the day.' : left ? `${left} ${left === 1 ? 'task' : 'tasks'} left for today` : 'Everything for today is finished.'}</span>
        </span>
        <Icon name="next" weight={2.2} />
      </Link>
      <div className="tiles">
        <Link to="/tasks"><strong>{open.filter((t) => t.dueDate < day).length}</strong><span className="overdue">Overdue</span></Link>
        <Link to="/tasks?show=upcoming"><strong>{open.filter((t) => t.dueDate > day).length}</strong><span>Upcoming</span></Link>
        <Link to="/progress"><strong>{days} {days === 1 ? 'day' : 'days'}</strong><span>Streak</span></Link>
      </div>
      <section>
        <div className="section-head"><h2>Today</h2><Link to="/tasks">See all</Link></div>
        {due.length
          ? <ul className="card rows">{due.map((t) => <TaskRow key={t.id} task={t} today={day} compact />)}</ul>
          : <Empty><p>No tasks for today.</p><Link className="button quiet" to="/new">Add a task</Link></Empty>}
      </section>
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const length = 2 * Math.PI * 38;
  return (
    <span className="ring">
      <svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="38" />
        {value > 0 && <circle cx="44" cy="44" r="38" strokeDasharray={`${length * value} ${length}`} transform="rotate(-90 44 44)" />}</svg>
      <b>{Math.round(value * 100)}%</b>
    </span>
  );
}

function ReminderPrompt({ user }: { user: User }) {
  const [shown, setShown] = useState(false);
  const [needsInstall, setNeedsInstall] = useState(false);
  const update = useUpdateMe();
  useEffect(() => { if (!saved.get('reminder-prompt')) pushIsOn().then((on) => setShown(!on)); }, []);
  if (!shown) return null;
  const close = () => { saved.set('reminder-prompt', 'closed'); setShown(false); };
  const turnOn = async () => {
    try {
      const result = await turnOnPush();
      if (result === 'install') return setNeedsInstall(true);
      if (result === 'on' && !user.remindersEnabled) update.mutate({ remindersEnabled: true });
      toast(PUSH_MESSAGE[result]);
      close();
    } catch { toast('Could not turn on reminders. Try again.'); }
  };
  return (
    <section className="card prompt">
      <span className="badge"><Icon name="bell" /></span>
      <div className="grow">
        <strong>{needsInstall ? 'Add the app to your Home Screen' : 'Get reminders on this device'}</strong>
        <p>{needsInstall ? 'On iPhone, reminders work once the app is on your Home Screen.' : 'We will let you know before a task is due.'}</p>
        <div className="prompt-actions">
          {needsInstall ? <Link className="button small" to="/install">Show me how</Link> : <button type="button" className="button small" onClick={turnOn}>Turn on</button>}
          <button type="button" className="button small quiet" onClick={close}>Not now</button>
        </div>
      </div>
    </section>
  );
}
