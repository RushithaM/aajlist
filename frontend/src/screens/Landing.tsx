import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { format, today, weekOf } from '../dates';
import { spark } from '../motion';
import { Brand, Check, Icon, Ring, Scene, type IconName, type Tone } from '../ui';

const SECTIONS = [['#features', 'Features'], ['#how', 'How it works'], ['#install', 'Install']] as const;
const FEATURES: [IconName, Tone, string, string][] = [
  ['tasks', 'sage', 'Plan your day', 'Type a task the way you’d say it. Aajlist sets the date, time and priority.'],
  ['calendar', 'sand', 'Stay on schedule', 'See the whole month, and drag a task to another day.'],
  ['chart', 'sky', 'Track progress', 'Watch your week fill up and keep your streak going.'],
  ['devices', 'rose', 'On all your devices', 'Use it in your browser, or install it on iPhone and Android.'],
];
const SAMPLE = [{ id: 1, title: 'Update documentation', time: '4:00 PM', done: false }, { id: 2, title: 'Evening walk', time: 'Any time', done: false }, { id: 3, title: 'Review proposal', time: '9:00 AM', done: true }, { id: 4, title: 'Reply to emails', time: '10:00 AM', done: true }];
/** A made-up week, for show. */
const WEEK = [2, 3, 1, 3, 2, 0, 0];

/** What people see in a browser before they log in. The installed app opens on Welcome instead. */
export function Landing() {
  const menu = useRef<HTMLDivElement>(null);
  return (
    <div className="landing">
      <header><div className="wrap">
        <Brand />
        <nav aria-label="Page">{SECTIONS.map(([to, label]) => <a key={to} href={to}>{label}</a>)}</nav>
        <div className="landing-account"><Link className="button small line-button" to="/login">Log in</Link><Link className="button small" to="/signup">Create account</Link></div>
        <button type="button" className="icon-button" aria-label="Menu" popoverTarget="menu"><Icon name="menu" size={20} /></button>
        <div id="menu" ref={menu} popover="auto" onClick={() => menu.current?.hidePopover()}>{SECTIONS.map(([to, label]) => <a key={to} href={to}>{label}</a>)}<Link to="/login">Log in</Link></div>
      </div></header>
      <main>
        <section className="landing-hero"><div className="wrap">
          <div>
            <span className="pill">Aaj means today</span>
            <h1>A simple way to plan, focus and get things done.</h1>
            <p>A clean, calm task list for your day. See what’s next, tick it off, and watch your week add up.</p>
            <div className="landing-actions"><Link className="button" to="/signup">Get started free <Icon name="arrow" size={18} weight={2} /></Link><a className="button line-button" href="#how">See how it works</a></div>
            <ul className="ticks">{['Tasks', 'Calendar', 'Progress'].map((x) => <li key={x}><Icon name="check" size={17} weight={2.3} />{x}</li>)}</ul>
          </div>
          <Preview />
        </div></section>
        <section className="wrap features" id="features">{FEATURES.map(([icon, tone, title, text]) => (
          <div key={title} className="card"><span className={`tile ${tone}`}><Icon name={icon} size={26} /></span><div><h2>{title}</h2><p>{text}</p></div></div>))}</section>
        <section className="landing-how" id="how"><div className="wrap">
          <WeekCard />
          <div><h2>Start with today</h2><p>Focus on what matters now, plan ahead with the calendar, and see your progress without trying.</p><Link className="button small" to="/signup">Create account <Icon name="arrow" size={18} weight={2} /></Link></div>
          <section className="card"><div className="section-head"><h3>Your progress</h3><span className="muted">This week</span></div><p className="eleven"><b>11</b> tasks done</p><SampleBars /></section>
        </div></section>
        <section className="wrap landing-end" id="install"><div>
          <div><h2>What’s on for today?</h2><p>Create a free account, then add Aajlist to your home screen.</p><Link className="button" to="/signup">Get started free <Icon name="arrow" size={18} weight={2} /></Link></div>
          <Scene />
        </div></section>
      </main>
      <footer className="wrap"><Brand /><p>A simple way to plan, focus and get things done.</p><a href="#features">Features</a><Link to="/login">Log in</Link></footer>
    </div>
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
        <div className="preview-head"><div><strong>Good afternoon, Ayesha</strong><p>A few tasks for today.</p></div><span aria-hidden="true">New task</span></div>
        <div className="preview-grid">
          <div className="preview-card preview-ring"><Ring value={done / tasks.length} /><div role="status"><strong>{done} of {tasks.length} tasks done</strong><p>{left ? `${left} left for today` : 'All done for today'}</p></div></div>
          <div className="preview-stats" aria-hidden="true"><div className="rose"><strong>1</strong><small>Overdue</small></div><div className="sand"><strong>5 days</strong><small>Streak</small></div></div>
          <div className="preview-card preview-tasks"><strong>Today</strong><ul>{tasks.map((t) => (
            <li key={t.id} className={t.done ? 'row done' : 'row'}><Check done={t.done} label={t.title} onToggle={(el) => toggle(t.id, el)} /><span className="grow"><span className="strike">{t.title}</span></span><small>{t.time}</small></li>))}</ul></div>
          <div className="preview-card preview-week" aria-hidden="true"><strong>This week</strong><p>11 tasks done</p><SampleBars /></div>
        </div>
      </div>
    </div>
  );
}

const SampleBars = () => (
  <div className="bars" role="img" aria-label="A sample week with 11 tasks done">{weekOf('2027-01-01').map((d, i) => (
    <div key={d} className={i === 4 ? 'now' : undefined}><span>{i > 4 ? '' : WEEK[i]}</span><i className={WEEK[i] ? undefined : 'none'} style={{ '--h': WEEK[i]! / 3 } as React.CSSProperties} /><small>{format(d, { weekday: 'short' })}</small></div>))}</div>
);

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
