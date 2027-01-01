import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { User } from '../api';
import { Bell } from '../Bell';
import { doneLabel, leftLabel, plural, useDesktop, useLists, useSummary, useTasks, useToday, useUpdateMe, type Summary } from '../data';
import { addDays, dayLabel, format, timeLabel, type Day } from '../dates';
import { PUSH_MESSAGE, pushIsOn, saved, turnOnPush } from '../device';
import { QuickAdd } from '../quick';
import { DayLine } from './DayLine';
import { Avatar, Brand, Count, Empty, Head, Icon, Ring, Scene, Stat, Status, TaskRow, toast, WeekBars } from '../ui';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const mood = ({ due, left }: Summary) => (!due.length ? 'Nothing planned for today.' : !left ? 'All done for today.' : left === 1 ? 'One task left for today.' : left < 6 ? 'A few tasks for today.' : 'A full day today.');

export function Home({ user }: { user: User }) {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const desktop = useDesktop();
  const s = useSummary(day);
  const first = user.name.split(' ')[0];
  if (!tasks.data) return <Status error={tasks.error} retry={() => tasks.refetch()} />;
  const listOf = (id: string) => lists?.find((l) => l.id === id);
  const today = (
    <section className="home-today">
      <div className="section-head"><h2>Today</h2><Link to="/tasks" viewTransition>See all</Link></div>
      {s.due.length
        ? <ul className="rows">{s.due.map((t) => <TaskRow key={t.id} task={t} today={day} {...(desktop && { tag: true, list: listOf(t.listId) })} />)}</ul>
        : <Empty><p>No tasks for today.</p><Link className="button quiet" to="/new">Add a task</Link></Empty>}
    </section>);

  if (!desktop) return (
    <div className="stack home">
      <header className="home-bar"><Brand /><Bell /><Link to="/profile" viewTransition aria-label="Your profile"><Avatar name={user.name} /></Link></header>
      <div className="hello"><h1>{greeting()},<br />{first}</h1><p>{mood(s)}</p></div>
      <ReminderPrompt user={user} />
      <Link to="/progress" viewTransition className="card today-card">
        <Ring value={s.share} /><i className="rule" />
        <span className="grow"><strong>{doneLabel(s)}</strong><span>{leftLabel(s)}</span></span>
        <Icon name="next" size={20} weight={2} />
      </Link>
      {today}
      <DayLine tasks={s.due} lists={lists} />
    </div>);

  const late = s.overdue[0];
  const next = s.due.find((t) => !t.completedAt && t.dueTime && new Date(`${day}T${t.dueTime}`) > new Date());
  return (
    <div className="page home">
      <Head title={`${greeting()}, ${first}`} sub={`Here’s your day for ${format(day, { weekday: 'long' })}, ${format(day, { day: 'numeric', month: 'long' })}.`} />
      <ReminderPrompt user={user} />
      <div className="home-top">
        <section className="today-hero" aria-label="Today so far">
          <div><Ring value={s.share} /><div><strong>{doneLabel(s)}</strong><p>{leftLabel(s)}</p>{next && <Link to={`/tasks/${next.id}`} viewTransition>Next one at {timeLabel(next.dueTime!)}</Link>}</div></div>
          <Scene />
        </section>
        <div className="stats">
          <Stat icon="check" tone="sage" label="Done today" value={<Count value={s.done} />} note={`${s.weekTotal} this week`} to="/progress" />
          <Stat icon="alert" tone="rose" label="Overdue" value={<Count value={s.overdue.length} />} note={late ? `Since ${dayLabel(late.dueDate, day).replace('Y', 'y')}` : 'Nothing late'} to="/tasks?show=overdue" />
          <Stat icon="flame" tone="sand" label="Streak" value={<><Count value={s.streak} /> {s.streak === 1 ? 'day' : 'days'}</>} note={s.best ? `Best is ${plural(s.best, 'day')}` : 'Starts today'} to="/progress" />
        </div>
      </div>
      <div className="card add-bar">
        <QuickAdd />
        <Link className="button small" to="/new"><Icon name="plus" size={19} weight={2} />New task</Link>
        <Link className="button small line-button" to={`/new?date=${addDays(day, 1)}`}><Icon name="calendar" size={19} weight={2} />Plan tomorrow</Link>
        <Link className="button small line-button" to="/lists?new"><Icon name="list" size={19} weight={2} />New list</Link>
      </div>
      <div className="home-main">
        <div><div className="card">{today}</div><DayLine tasks={s.due} lists={lists} /></div>
        <div>
          <section className="card"><div className="section-head"><h2>{format(day, { month: 'long', year: 'numeric' })}</h2><Link to="/calendar" viewTransition>Open calendar</Link></div><WeekStrip week={s.week} day={day} /></section>
          <section className="card"><div className="section-head"><h2>This week</h2><Link to="/progress" viewTransition>Details</Link></div><p className="muted">{plural(s.weekTotal, 'task')} done</p><WeekBars summary={s} day={day} /></section>
        </div>
      </div>
    </div>);
}

const WeekStrip = ({ week, day }: { week: Day[]; day: Day }) => (
  <div className="week-strip">{week.map((d) => (
    <Link key={d} to={`/calendar?day=${d}`} viewTransition className={d === day ? 'now' : undefined} aria-label={format(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b></Link>))}</div>);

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
      <span className="tile sage"><Icon name="bell" /></span>
      <div className="grow">
        <strong>{needsInstall ? 'Add the app to your Home Screen' : 'Get reminders on this device'}</strong>
        <p>{needsInstall ? 'On iPhone, reminders work once the app is on your Home Screen.' : 'We will let you know before a task is due.'}</p>
      </div>
      <div className="prompt-actions">
        {needsInstall ? <Link className="button small" to="/install">Show me how</Link> : <button type="button" className="button small" onClick={turnOn}>Turn on</button>}
        <button type="button" className="button small quiet" onClick={close}>Not now</button>
      </div>
    </section>
  );
}
