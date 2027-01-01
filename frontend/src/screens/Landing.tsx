import { useState, type FormEvent, type PointerEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useToday } from '../data';
import { saved } from '../device';
import { celebrate, spark } from '../motion';
import { parseTask } from '../parse';
import { Found } from '../quick';
import { APP_NAME, Brand, Check, Icon, Ring } from '../ui';
import scene from '../welcome.svg?raw';

/** What people see in a browser before they log in. The installed app opens on Welcome instead. */
export function Landing() {
  return (
    <div className="landing">
      <header className="site-head wrap">
        <Brand />
        <nav aria-label="Account"><Link to="/login">Log in</Link><Link className="button small" to="/signup">Create account</Link></nav>
      </header>
      <main>
        <section className="site-hero" onPointerMove={lean}>
          <div className="wrap">
            <div className="site-hero-text">
              <h1>Aaj means today. Start there.</h1>
              <p>{APP_NAME} is a simple to-do list for your phone and your computer. Write down what needs doing, get a reminder before it’s due, and see what you’ve finished.</p>
              <div className="site-actions"><Link className="button dark" to="/signup">Create account</Link><a className="button ghost" href="#try">Try it first</a></div>
            </div>
            <div className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scene }} />
          </div>
        </section>

        <section className="wrap try" id="try">
          <div>
            <h2>Type it the way you’d say it</h2>
            <p>Write “Call the bank tomorrow 11am #personal” and the date, time and list fill themselves in.</p>
            <p>This one works, so go on. Add something, or tick a few off. Nothing here is saved.</p>
          </div>
          <Demo />
        </section>

        <section className="day">
          <div>
            <h2 className="wrap">What a day looks like</h2>
            <ol>
              <li className="dawn"><i className="orb" aria-hidden="true" /><div className="wrap"><time>8:00 AM</time>
                <div><h3>The morning nudge</h3><p>Only the date is required. Tasks with no set time remind you once, at the start of the day.</p></div>
                <Notice title="Evening walk" body="Due today" /></div></li>
              <li className="noon"><i className="orb" aria-hidden="true" /><div className="wrap"><time>3:50 PM</time>
                <div><h3>Ten minutes’ warning</h3><p>Give a task a time and the reminder comes ten minutes before, while you can still do something about it.</p></div>
                <Notice title="Update documentation" body="Due at 4:00 PM" /></div></li>
              <li className="night"><i className="orb" aria-hidden="true" /><div className="wrap"><time>9:00 PM</time>
                <div><h3>Proof you did things</h3><p>Look back at the week, see where your time went, and keep your streak going.</p></div>
                <div className="streak"><Icon name="flame" size={36} /><div><strong>5-day streak</strong><p>At least one task done every day.</p></div></div></div></li>
            </ol>
          </div>
        </section>

        <section className="wrap devices">
          <div>
            <h2>On your phone and on your desk</h2>
            <p>Open {APP_NAME} in your browser and add it to your Home Screen. It then opens like any other app, on iPhone and on Android, with nothing to download from a store.</p>
            <p>Log in on your computer and the same list is waiting, with the whole week laid out. Drag a task to another day, or press a key to search, jump and add without touching the mouse.</p>
          </div>
          <div className="shots">
            <img className="shot-wide" src="/landing/desktop.webp" width="1440" height="900" loading="lazy" alt="The home screen on a computer, with today’s tasks placed along a sky that runs from morning to night" />
            <img className="shot-phone" src="/landing/phone.webp" width="390" height="844" loading="lazy" alt="The home screen on a phone, showing today’s progress and tasks" />
          </div>
        </section>

        <FirstTask />
      </main>
      <footer className="wrap site-foot"><Brand /><p>A simple to-do list, one day at a time.</p></footer>
    </div>
  );
}

const Notice = ({ title, body }: { title: string; body: string }) => (
  <div className="notice"><span className="logo"><Icon name="check" size={20} weight={3.2} /></span><div><strong>{title}</strong><p>{body}</p></div><small>now</small></div>
);

/** The cards in the scene lean a little towards the pointer. */
const lean = (e: PointerEvent<HTMLElement>) => {
  if (e.pointerType !== 'mouse') return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', String((e.clientX - r.left) / r.width - 0.5));
  e.currentTarget.style.setProperty('--my', String((e.clientY - r.top) / r.height - 0.5));
};

const DEMO_LISTS = [{ id: 'work', name: 'Work', color: 'indigo' }, { id: 'personal', name: 'Personal', color: 'amber' }, { id: 'health', name: 'Health', color: 'green' }];

function Demo() {
  const day = useToday();
  const [tasks, setTasks] = useState<{ id: number; title: string; done: boolean; when?: string }[]>([
    { id: 1, title: 'Reply to client emails', done: true },
    { id: 2, title: 'Pay electricity bill', done: false },
    { id: 3, title: 'Buy groceries', done: false },
    { id: 4, title: 'Call home', done: false },
  ]);
  const [title, setTitle] = useState('');
  const parsed = parseTask(title, DEMO_LISTS, day);
  const done = tasks.filter((t) => t.done).length;
  const toggle = (id: number, el: Element) => {
    const next = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(next);
    if (!next.find((t) => t.id === id)!.done) return;
    spark(el);
    if (next.every((t) => t.done)) celebrate();
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!parsed.title) return;
    setTasks([...tasks, { id: Date.now(), title: parsed.title, done: false, when: parsed.found.map((f) => f.label).join(', ') }]);
    setTitle('');
  };
  return (
    <div className="demo">
      <div className="hero"><Ring value={done / tasks.length} />
        <span className="grow" role="status"><strong>{done} of {tasks.length} tasks done</strong>
          <span>{done === tasks.length ? 'That’s everything. Well done.' : `${tasks.length - done} left for today`}</span></span></div>
      <div className="card">
        <ul className="rows">{tasks.map((t) => (
          <li key={t.id} className={t.done ? 'row done' : 'row'}>
            <Check done={t.done} label={t.title} onToggle={(el) => toggle(t.id, el)} /><div className="grow"><strong><span className="strike">{t.title}</span></strong>{t.when && <small>{t.when}</small>}</div></li>))}</ul>
        <form className="add-step" onSubmit={add}>
          <input aria-label="New task" placeholder="Call the bank tomorrow 11am #personal" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Found parsed={parsed} />
          <button className="icon-button" aria-label="Add task" disabled={!parsed.title}><Icon name="plus" weight={2.4} /></button>
        </form>
      </div>
    </div>
  );
}

/** Keeps the first task on this device, and opens it in the new task form once the account exists. */
function FirstTask() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) saved.set('first-task', title.trim());
    navigate('/signup', { state: title.trim() ? { from: '/new' } : undefined });
  };
  return (
    <section className="first-task">
      <div className="wrap">
        <h2>What’s on for today?</h2>
        <form onSubmit={submit}>
          <input aria-label="Your first task" placeholder="Write your first task" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="button">Create account</button>
        </form>
        <p>We’ll have it ready for you after you sign up.</p>
      </div>
    </section>
  );
}
