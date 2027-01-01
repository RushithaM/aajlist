import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { List } from '../api';
import { format, today, weekOf } from '../dates';
import { spark } from '../motion';
import { Found, useParsed } from '../quick';
import { greeting } from './Home';
import { Brand, Check, Icon, Ring, Scene, type IconName, type Tone } from '../ui';

const SECTIONS = [['#features', 'Features'], ['#how', 'How it works'], ['/install', 'Install']] as const;
const FEATURES: [IconName, Tone, string, string][] = [
  ['tasks', 'sage', 'Plan your day', 'Say “gym every day 7am” and it repeats by itself. Anything you miss waits at the top, one tap from today.'],
  ['calendar', 'sand', 'Stay on schedule', 'See the whole month at a glance, and move a task to another day when plans change.'],
  ['chart', 'sky', 'Track progress', 'Watch your week fill up, and keep your streak going.'],
  ['devices', 'rose', 'On all your devices', 'Use it in your browser, or install it on iPhone and Android.'],
];
const NO_LISTS: List[] = [];
const SAMPLE = [{ id: 1, title: 'Update documentation', time: '4:00 PM', done: false }, { id: 2, title: 'Evening walk', time: 'Any time', done: false }, { id: 3, title: 'Review proposal', time: '9:00 AM', done: true }, { id: 4, title: 'Reply to emails', time: '10:00 AM', done: true }];
/** A made-up week, for show. */
const WEEK = [2, 3, 1, 3, 2, 2, 1];
const soFar = () => WEEK.slice(0, ((new Date().getDay() + 6) % 7) + 1).reduce((a, b) => a + b, 0);

/** What people see in a browser before they log in. The installed app opens on Welcome instead. */
export function Landing() {
  const menu = useRef<HTMLDivElement>(null);
  return (
    <div className="landing">
      <header><div className="wrap">
        <Brand />
        <nav aria-label="Page">{SECTIONS.map(([to, label]) => (to.startsWith('#') ? <a key={to} href={to}>{label}</a> : <Link key={to} to={to}>{label}</Link>))}</nav>
        <div className="landing-account"><Link className="button small line-button" to="/login">Log in</Link><Link className="button small" to="/signup">Create account</Link></div>
        <button type="button" className="icon-button" aria-label="Menu" popoverTarget="menu"><Icon name="menu" size={20} /></button>
        <div id="menu" ref={menu} popover="auto" onClick={() => menu.current?.hidePopover()}>{SECTIONS.map(([to, label]) => (to.startsWith('#') ? <a key={to} href={to}>{label}</a> : <Link key={to} to={to}>{label}</Link>))}<Link to="/login">Log in</Link></div>
      </div></header>
      <main>
        <section className="landing-hero"><div className="wrap">
          <div>
            <span className="pill">Aaj means today</span>
            <h1>A simple way to plan, focus and get things done.</h1>
            <p>Type a task the way you’d say it. Aajlist picks out the day and time, and reminds you before it’s due.</p>
            <TryIt />
            <div className="landing-actions"><Link className="button" to="/signup">Get started free <Icon name="arrow" size={18} weight={2} /></Link><a className="button line-button" href="#how">See how it works</a></div>
            <ul className="ticks">{['Reminders', 'Repeating tasks', 'Phone and computer'].map((x) => <li key={x}><Icon name="check" size={17} weight={2.3} />{x}</li>)}</ul>
          </div>
          <Preview />
        </div></section>
        <section className="wrap features" id="features">{FEATURES.map(([icon, tone, title, text]) => (
          <div key={title} className="card"><span className={`tile ${tone}`}><Icon name={icon} size={26} /></span><div><h2>{title}</h2><p>{text}</p></div></div>))}</section>
        <section className="landing-how" id="how"><div className="wrap">
          <WeekCard />
          <div><h2>Three small steps</h2><ol className="how-steps"><li><b>Write it down.</b> “Pay rent on 5th” is enough.</li><li><b>Get a nudge.</b> A reminder comes 10 minutes before, or at 8 in the morning.</li><li><b>Tick it off.</b> Your week and your streak add up by themselves.</li></ol><Link className="button small" to="/signup">Create account <Icon name="arrow" size={18} weight={2} /></Link></div>
          <section className="card"><div className="section-head"><h3>Your progress</h3><span className="muted">This week</span></div><p className="eleven"><b>{soFar()}</b> tasks done</p><SampleBars /></section>
        </div></section>
        <section className="wrap landing-end" id="install"><div>
          <div><h2>What’s on for today?</h2><p>Create a free account, then add Aajlist to your home screen.</p><Link className="button" to="/signup">Get started free <Icon name="arrow" size={18} weight={2} /></Link></div>
          <Scene />
        </div></section>
      </main>
      <footer className="wrap"><Brand /><p>A simple way to plan, focus and get things done.</p><a href="#features">Features</a><Link to="/login">Log in</Link><Link to="/privacy">Privacy</Link></footer>
    </div>
  );
}

/** The real reader, working on the page. What is typed here waits in the new task form after signing up. */
function TryIt() {
  const navigate = useNavigate();
  const [text, setText] = useState('Call mom tomorrow 6pm');
  const { parsed, takeBack } = useParsed(text, NO_LISTS, today());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    try { sessionStorage.setItem('draft-task', JSON.stringify({ title: text, notes: '' })); } catch { /* the form opens empty */ }
    navigate('/signup', { state: { from: '/new' } });
  };
  return (
    <form className="try-it" onSubmit={submit}>
      <label htmlFor="try">Try it: type something you need to do</label>
      <div><input id="try" className="input" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} /><button className="button small" disabled={!parsed.title}>Save it</button></div>
      <Found parsed={parsed} onTakeBack={takeBack} title />
    </form>
  );
}

/** A small working copy of the home screen. Nothing ticked here is saved. */
function Preview() {
  const [tasks, setTasks] = useState(SAMPLE);
  const done = tasks.filter((t) => t.done).length;
  const left = tasks.length - done;
  const toggle = (id: number, el: Element) => {
    if (!tasks.find((t) => t.id === id)!.done) spark(el);
    setTasks(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };
  return (
    <div className="preview">
      <div className="preview-side" aria-hidden="true"><Brand />{([['home', 'Home'], ['tasks', 'Tasks'], ['calendar', 'Calendar'], ['chart', 'Progress'], ['list', 'Lists']] as const).map(([icon, label], i) => <span key={label} className={i ? undefined : 'active'}><Icon name={icon} size={16} />{label}</span>)}</div>
      <div className="preview-main">
        <div className="preview-head"><div><strong>{greeting()}, Ayesha</strong><p>A few tasks for today.</p></div><span aria-hidden="true">New task</span></div>
        <div className="preview-grid">
          <div className="preview-card preview-ring"><Ring value={done / tasks.length} /><div role="status"><strong>{done} of {tasks.length} tasks done</strong><p>{left ? `${left} left for today` : 'All done for today'}</p></div></div>
          <div className="preview-stats" aria-hidden="true"><div className="rose"><strong>1</strong><small>Overdue</small></div><div className="sand"><strong>5 days</strong><small>Streak</small></div></div>
          <div className="preview-card preview-tasks"><strong>Today</strong><ul>{tasks.map((t) => (
            <li key={t.id} className={t.done ? 'row done' : 'row'}><Check done={t.done} label={t.title} onToggle={(el) => toggle(t.id, el)} /><span className="grow"><span className="strike">{t.title}</span></span><small>{t.time}</small></li>))}</ul></div>
          <div className="preview-card preview-week" aria-hidden="true"><strong>This week</strong><p>{soFar()} tasks done</p><SampleBars /></div>
        </div>
      </div>
    </div>
  );
}

/** Shown as the week so far, whatever day it is. */
const SampleBars = () => { const at = (new Date().getDay() + 6) % 7; return (
  <div className="bars" role="img" aria-label="A sample week of finished tasks">{weekOf(today()).map((d, i) => (
    <div key={d} className={i === at ? 'now' : undefined}><span>{i > at ? '' : WEEK[i]}</span><i className={i > at ? 'none' : undefined} style={{ '--h': i > at ? 0 : WEEK[i]! / 3 } as React.CSSProperties} /><small>{format(d, { weekday: 'short' })}</small></div>))}</div>
); };

function WeekCard() {
  const day = today();
  return (
    <section className="card">
      <div className="section-head"><h3>{format(day, { month: 'long', year: 'numeric' })}</h3></div>
      <div className="week-strip">{weekOf(day).map((d) => <div key={d} className={d === day ? 'now' : undefined}><span>{format(d, { weekday: 'short' })}</span><b>{Number(d.slice(8))}</b></div>)}</div>
      <ul className="week-tasks"><li><i className="dot list-indigo" /><span className="grow">Update documentation</span><small>4:00 PM</small></li><li><i className="dot list-pink" /><span className="grow">Evening walk</span><small>Any time</small></li></ul>
    </section>
  );
}
