import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { saved } from '../device';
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
        <section className="site-hero">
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
            <h2>Go on, tick one off</h2>
            <p>This list works. Add a task of your own, or finish one of these. Nothing here is saved, so you can’t break anything.</p>
          </div>
          <Demo />
        </section>

        <section className="day">
          <div className="wrap">
            <h2>What a day looks like</h2>
            <ol>
              <li><time>8:00 AM</time>
                <div><h3>The morning nudge</h3><p>Only the date is required. Tasks with no set time remind you once, at the start of the day.</p></div>
                <Notice title="Evening walk" body="Due today" /></li>
              <li><time>3:50 PM</time>
                <div><h3>Ten minutes’ warning</h3><p>Give a task a time and the reminder comes ten minutes before, while you can still do something about it.</p></div>
                <Notice title="Update documentation" body="Due at 4:00 PM" /></li>
              <li><time>9:00 PM</time>
                <div><h3>Proof you did things</h3><p>Look back at the week, see where your time went, and keep your streak going.</p></div>
                <div className="streak"><Icon name="flame" size={36} /><div><strong>5-day streak</strong><p>At least one task done every day.</p></div></div></li>
            </ol>
          </div>
        </section>

        <section className="wrap devices">
          <div>
            <h2>On your phone and on your desk</h2>
            <p>Open {APP_NAME} in your browser and add it to your Home Screen. It then opens like any other app, on iPhone and on Android, with nothing to download from a store.</p>
            <p>Log in on your computer and the same list is waiting, with the whole week laid out.</p>
          </div>
          <div className="shots">
            <img className="shot-wide" src="/landing/desktop.webp" width="1440" height="900" loading="lazy" alt="The week view on a computer, with each day’s tasks in its own column" />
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

function Demo() {
  const [tasks, setTasks] = useState([
    { id: 1, title: 'Reply to client emails', done: true },
    { id: 2, title: 'Pay electricity bill', done: false },
    { id: 3, title: 'Buy groceries', done: false },
    { id: 4, title: 'Call home', done: false },
  ]);
  const [title, setTitle] = useState('');
  const done = tasks.filter((t) => t.done).length;
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setTasks([...tasks, { id: Date.now(), title: title.trim(), done: false }]);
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
            <Check done={t.done} label={t.title} onToggle={() => setTasks(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} /><strong className="grow">{t.title}</strong></li>))}</ul>
        <form className="add-step" onSubmit={add}>
          <input aria-label="New task" placeholder="Add a task" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="icon-button" aria-label="Add task" disabled={!title.trim()}><Icon name="plus" weight={2.4} /></button>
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
