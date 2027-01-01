import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { List, Task, User } from '../api';
import { Bell } from '../Bell';
import { doneLabel, leftLabel, plural, useDesktop, useLists, useMoveTask, useSummary, useTasks, useToday, useUpdateMe, type Summary } from '../data';
import { addDays, dayLabel, format, timeLabel, type Day } from '../dates';
import { PUSH_MESSAGE, pushIsOn, saved, turnOnPush } from '../device';
import { Found, QuickAdd, useParsed, useQuickSave } from '../quick';
import { Avatar, Brand, Count, Empty, Head, Icon, Ring, Scene, Stat, Status, TaskRow, toast, usePageTitle, WeekBars } from '../ui';

export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const mood = ({ due, left, overdue }: Summary) => {
  const today = !due.length ? 'Nothing planned for today.' : !left ? 'All done for today.' : left === 1 ? 'One task left for today.' : left < 6 ? 'A few tasks for today.' : 'A full day today.';
  return overdue.length ? `${overdue.length} overdue${left ? `, and ${left} for today` : ''}.` : today;
};

export function Home({ user }: { user: User }) {
  const day = useToday();
  const tasks = useTasks();
  const lists = useLists().data;
  const desktop = useDesktop();
  const s = useSummary(day);
  const first = user.name.split(' ')[0];
  usePageTitle('Home');
  if (!tasks.data) return <Status error={tasks.error} retry={() => tasks.refetch()} />;
  const listOf = (id: string) => lists?.find((l) => l.id === id);
  const hello = `${greeting()}, ${first}`;
  const bar = <header className="home-bar"><Brand /><Bell /><Link to="/profile" aria-label="Your profile"><Avatar name={user.name} /></Link></header>;
  const fresh = s.hasStats && !tasks.data.length && !s.total;

  if (fresh) return (
    <div className={desktop ? 'page home' : 'stack home'}>
      {desktop ? <Head title={hello} sub="Let’s plan your first day." /> : <>{bar}<div className="hello"><h1 tabIndex={-1}>{greeting()},<br />{first}</h1></div></>}
      <FirstTask />
    </div>);

  // Anything whose time has gone is shown above, once.
  const rest = s.due.filter((t) => !s.missed.includes(t));
  const today = (
    <section className="home-today">
      <div className="section-head"><h2>Today</h2><Link to="/tasks">See all</Link></div>
      {rest.length
        ? <ul className="rows">{rest.map((t) => <TaskRow key={t.id} task={t} today={day} {...(desktop && { tag: true, list: listOf(t.listId) })} />)}</ul>
        : <Empty><p>{s.due.length ? 'Nothing else for today.' : 'No tasks for today.'}</p><Link className="button quiet" to="/new">Add a task</Link></Empty>}
    </section>);
  const late = s.overdue.length > 0 || s.missed.length > 0;
  const attention = late ? <Attention summary={s} day={day} lists={lists} /> : <ComingUp summary={s} day={day} lists={lists} />;
  const prompt = tasks.data.some((t) => t.dueTime) && <ReminderPrompt user={user} />;

  if (!desktop) return (
    <div className="stack home">
      {bar}
      <div className="hello"><h1 tabIndex={-1}>{greeting()},<br />{first}</h1><p>{mood(s)}</p></div>
      {prompt}
      <Link to={s.due.length ? '/progress' : '/new'} className="card today-card">
        {s.due.length ? <><Ring value={s.share} /><i className="rule" /></> : <span className="tile sage"><Icon name="plus" /></span>}
        <span className="grow"><strong>{doneLabel(s)}</strong><span>{leftLabel(s)}</span></span>
        <Icon name="next" size={20} weight={2} />
      </Link>
      {late && attention}
      {today}
      {!late && attention}
    </div>);

  const oldest = s.overdue[0];
  const next = s.due.find((t) => !t.completedAt && t.dueTime && !s.missed.includes(t));
  const dash = '–';
  return (
    <div className="page home">
      <Head title={hello} sub={`Here’s your day for ${format(day, { weekday: 'long' })}, ${format(day, { day: 'numeric', month: 'long' })}.`} />
      {prompt}
      <div className="home-top">
        <section className="today-hero" aria-label="Today so far">
          <div><Ring value={s.share} /><div><strong>{s.due.length ? `${s.done} of ${s.due.length} due today done` : 'Nothing due today'}</strong><p>{s.due.length ? leftLabel(s) : 'Add a task or enjoy the day'}</p>{next && <Link to={`/tasks/${next.id}`}>Next one at {timeLabel(next.dueTime!)}</Link>}</div></div>
          <Scene />
        </section>
        <div className="stats">
          <Stat icon="check" tone="sage" label="Done today" value={s.hasStats ? <Count value={s.doneToday} /> : dash} note={s.hasStats ? `${s.weekTotal} this week` : 'Could not load'} to="/progress" />
          <Stat icon={oldest ? 'alert' : 'check'} tone={oldest ? 'rose' : 'sky'} label="Overdue" value={<Count value={s.overdue.length} />} note={oldest ? `Since ${dayLabel(oldest.dueDate, day).replace('Y', 'y')}` : 'Nothing late'} to="/tasks?show=overdue" />
          <Stat icon="flame" tone="sand" label="Streak" value={s.hasStats ? <><Count value={s.streak} /> {s.streak === 1 ? 'day' : 'days'}</> : dash} note={!s.hasStats ? 'Could not load' : s.best ? `Best is ${plural(s.best, 'day')}` : 'Starts today'} to="/progress" />
        </div>
      </div>
      <div className="card add-bar">
        <QuickAdd />
        <Link className="button small" to="/new"><Icon name="plus" size={19} weight={2} />New task</Link>
        <Link className="button small line-button" to={`/new?date=${addDays(day, 1)}`}><Icon name="calendar" size={19} weight={2} />Plan tomorrow</Link>
      </div>
      <div className="home-main">
        <div>{late && attention}<div className="card">{today}</div>{!late && attention}</div>
        <div>
          <section className="card"><div className="section-head"><h2>{format(day, { month: 'long', year: 'numeric' })}</h2><Link to="/calendar">Open calendar</Link></div><WeekStrip week={s.week} day={day} tasks={tasks.data} lists={lists} /></section>
          <section className="card"><div className="section-head"><h2>This week</h2><Link to="/progress">Details</Link></div><p className="muted">{s.hasStats ? `${plural(s.weekTotal, 'task')} done` : 'Could not load your numbers.'}</p>{s.hasStats && <WeekBars summary={s} day={day} />}</section>
        </div>
      </div>
    </div>);
}

/** What has slipped: days that were missed, and times that have gone by today. Each can be finished or moved with one tap. */
function Attention({ summary: s, day, lists }: { summary: Summary; day: Day; lists?: List[] }) {
  const move = useMoveTask();
  const tomorrow = addDays(day, 1);
  const rows = [...s.overdue, ...s.missed];
  const go = (t: Task, dueDate: Day) => { const from = t.dueDate; move.mutate({ id: t.id, dueDate }, { onSuccess: () => toast(`Moved to ${dueDate === day ? 'today' : 'tomorrow'}`, { label: 'Undo', run: () => move.mutate({ id: t.id, dueDate: from }) }) }); };
  return (
    <section className="card attention">
      <div className="section-head"><h2>Needs attention</h2>{rows.length > 3 && <Link to={s.overdue.length ? '/tasks?show=overdue' : '/tasks?show=today'}>See all {rows.length}</Link>}</div>
      <ul className="rows">{rows.slice(0, 3).map((t) => (
        <TaskRow key={t.id} task={t} today={day} list={lists?.find((l) => l.id === t.listId)}
          actions={<span className="row-actions">{t.dueDate < day && <button type="button" aria-label={`Move ${t.title} to today`} onClick={() => go(t, day)}>Today</button>}<button type="button" aria-label={`Move ${t.title} to tomorrow`} onClick={() => go(t, tomorrow)}>Tomorrow</button></span>} />))}</ul>
    </section>
  );
}

/** When nothing is late, the same place looks ahead. */
function ComingUp({ summary: s, day, lists }: { summary: Summary; day: Day; lists?: List[] }) {
  const rows = s.next.slice(0, 3);
  return (
    <section className="card coming-up">
      <div className="section-head"><h2>Coming up</h2><Link to="/tasks?show=upcoming">See all</Link></div>
      {rows.length ? <ul className="rows">{rows.map((t) => <TaskRow key={t.id} task={t} today={day} show="day" list={lists?.find((l) => l.id === t.listId)} />)}</ul>
        : <p className="muted">Nothing planned after today.</p>}
    </section>
  );
}

const EXAMPLES = ['Call mom tomorrow 6pm', 'Pay rent every month on 5th', 'Gym every day 7am'];
/** The first thing a new person sees: one box, and proof that it understands. */
function FirstTask() {
  const quick = useQuickSave();
  const [text, setText] = useState('');
  const { parsed, takeBack } = useParsed(text, quick.lists, quick.day);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!quick.pending) quick.add(parsed, () => setText('')); };
  return (
    <section className="card first-task">
      <div><h2>What’s on your mind?</h2><p>Write it the way you’d say it. The day and time are picked out for you.</p>
        <form onSubmit={submit}>
          <input className="input" aria-label="Your first task" data-quick maxLength={250} placeholder="Call mom tomorrow 6pm" value={text} onChange={(e) => setText(e.target.value)} />
          <Found parsed={parsed} onTakeBack={takeBack} title />
          <button className="button" disabled={!parsed.title || quick.pending}>{quick.pending ? 'Adding…' : 'Add my first task'}</button>
        </form>
        <p>Or try one of these:</p>
        <div className="choices">{EXAMPLES.map((x) => <button key={x} type="button" className="choice" onClick={() => setText(x)}>{x}</button>)}</div></div>
      <Scene />
    </section>
  );
}

function WeekStrip({ week, day, tasks, lists }: { week: Day[]; day: Day; tasks: Task[]; lists?: List[] }) {
  return (
    <div className="week-strip">{week.map((d) => {
      const open = tasks.filter((t) => t.dueDate === d && !t.completedAt);
      const colors = [...new Set(open.map((t) => lists?.find((l) => l.id === t.listId)?.color ?? 'slate'))].slice(0, 3);
      return <Link key={d} to={`/calendar?day=${d}`} className={d === day ? 'now' : undefined} aria-label={`${format(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${open.length ? `${plural(open.length, 'task')} to do` : 'nothing to do'}`}>
        <span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b><span className="dots">{colors.map((c) => <i key={c} className={`dot list-${c}`} />)}</span></Link>; })}</div>);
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
