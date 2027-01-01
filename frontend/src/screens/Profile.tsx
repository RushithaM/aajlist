import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, type List, type User } from '../api';
import { client, plural, useDesktop, useLists, useSummary, useTasks, useToday, useUpdateMe } from '../data';
import { canInstall, getTheme, install, isInstalled, isIos, PUSH_MESSAGE, pushIsOn, setTheme, turnOffPush, turnOnPush, type Theme } from '../device';
import { Avatar, Confirm, Empty, Head, Icon, Meter, Scene, Sheet, Stat, Status, Switch, TaskRow, toast, type IconName, type Tone } from '../ui';

export function Profile({ user }: { user: User }) {
  const s = useSummary(useToday());
  const desktop = useDesktop();
  const navigate = useNavigate();
  const lists = useLists().data;
  const update = useUpdateMe();
  const [theme, pickTheme] = useState(getTheme);
  const [busy, setBusy] = useState(false);
  const [reminders, showReminders] = useState(false);
  useEffect(() => { pushIsOn().then((on) => showReminders(on && user.remindersEnabled)); }, [user.remindersEnabled]);
  const setReminders = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const result = await turnOnPush();
        toast(PUSH_MESSAGE[result]);
        if (result === 'install') navigate('/install');
        if (result !== 'on') return;
        if (!user.remindersEnabled) await update.mutateAsync({ remindersEnabled: true });
      } else await turnOffPush();
      showReminders(on);
    } catch { toast('Could not change reminders. Try again.'); } finally { setBusy(false); }
  };
  const logOut = useMutation({
    mutationFn: async () => { await turnOffPush().catch(() => {}); await api('POST', '/auth/logout'); },
    // A full reload leaves nothing of this person in memory.
    onSuccess: () => location.replace('/'),
  });
  const logOutButton = <button type="button" className="button soft-danger" disabled={logOut.isPending} onClick={() => logOut.mutate()}><Icon name="logout" size={19} weight={2} />Log out</button>;
  const chevron = <Icon name="next" size={18} />;
  const tile = (icon: IconName, tone: Tone) => <span className={`tile ${tone}`}><Icon name={icon} size={20} /></span>;
  return (
    <div className="page profile">
      <Head title="Profile" sub="Your account and settings." />
      <div className="profile-main">
        <div>
          <section className="person"><Avatar name={user.name} /><div><h2>{user.name}</h2><p>{user.email}</p></div></section>
          <div className="stats">
            <Stat small icon="check" tone="sage" label="Done" value={s.total} to="/progress" />
            <Stat small icon="flame" tone="sand" label="Streak" value={plural(s.streak, 'day')} to="/progress" />
            <Stat small icon="tasks" tone="sky" label="To do" value={s.open.length} to="/tasks" />
          </div>
          {desktop && logOutButton}
        </div>
        <div>
          <div className="card menu">
            <div>{tile('bell', 'sage')}<span className="grow">Reminders on this device</span><Switch label="Reminders on this device" on={reminders} disabled={busy} onChange={setReminders} /></div>
            <label>{tile('moon', 'sky')}<span className="grow">Appearance</span>
              <select value={theme} onChange={(e) => { const t = e.target.value as Theme; pickTheme(t); setTheme(t); }}>
                <option value="light">Light</option><option value="dark">Dark</option><option value="system">Match device</option></select><Icon name="down" size={18} /></label>
            <Link to="/lists" viewTransition>{tile('list', 'sand')}<span className="grow">Lists</span><small>{lists?.length}</small>{chevron}</Link>
            {!isInstalled() && <Link to="/install" viewTransition>{tile('phone', 'sage')}<span className="grow">Install on your phone</span>{chevron}</Link>}
          </div>
          {desktop && <div className="how-to"><InstallSteps /></div>}
        </div>
      </div>
      {!desktop && logOutButton}
    </div>
  );
}

/** The first name is what the database calls it. */
const COLORS = [['indigo', 'Green'], ['amber', 'Amber'], ['pink', 'Rose'], ['blue', 'Blue'], ['green', 'Teal'], ['slate', 'Grey']].map(([value, label]) => ({ value: value!, label: label! }));
const iconFor = (name: string): IconName => (/work|office|job/i.test(name) ? 'tasks' : /personal|family/i.test(name) ? 'profile' : /health|fitness|gym|sport/i.test(name) ? 'flame' : /home|house/i.test(name) ? 'home' : 'list');

export function Lists() {
  const day = useToday();
  const lists = useLists();
  const tasks = useTasks().data;
  const desktop = useDesktop();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<List | null>(null);
  const [pickedId, pick] = useState<string>();
  const adding = params.has('new');
  const openNew = (on: boolean) => setParams(on ? { new: '' } : {}, { replace: true });
  const picked = lists.data?.find((l) => l.id === pickedId) ?? lists.data?.[0];
  const mine = tasks?.filter((t) => t.listId === picked?.id);
  const shown = mine && [...mine.filter((t) => !t.completedAt), ...mine.filter((t) => t.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)).slice(0, 5)].slice(0, 9);
  const card = (l: List) => {
    const all = tasks?.filter((t) => t.listId === l.id) ?? [];
    const left = all.filter((t) => !t.completedAt).length;
    return <><span className="tile"><Icon name={iconFor(l.name)} /></span><span><strong>{l.name}</strong><small>{all.length ? `${left} left of ${all.length}` : 'No tasks yet'}</small></span><Meter value={all.length ? (all.length - left) / all.length : 0} /></>;
  };
  return (
    <div className="page lists-page">
      <Head title="Lists" back="/profile" sub="Keep each part of your life in its own list." actions={<button type="button" className="button small" onClick={() => openNew(true)}><Icon name="plus" size={19} weight={2} />New list</button>}>
        <button type="button" className="icon-button" aria-label="New list" onClick={() => openNew(true)}><Icon name="plus" size={20} /></button></Head>
      {!lists.data ? <Status error={lists.error} retry={() => lists.refetch()} /> : <>
        <div className="list-cards">{lists.data.map((l) => (
          <div key={l.id} className={`list-card list-${l.color}`}>
            {desktop ? <button type="button" aria-pressed={l.id === picked?.id} onClick={() => pick(l.id)}>{card(l)}</button>
              : <><Link to={`/tasks?list=${l.id}`} viewTransition>{card(l)}</Link><button type="button" className="list-edit" aria-label={`Edit ${l.name}`} onClick={() => setEditing(l)}><Icon name="edit" size={18} /></button></>}
          </div>))}</div>
        {desktop ? picked && <div className="lists-main">
          <section className="card"><div className="section-head"><h2>{picked.name}</h2><Link to={`/tasks?list=${picked.id}`} viewTransition>Open list</Link></div>
            {shown?.length ? <ul className="rows">{shown.map((t) => <TaskRow key={t.id} task={t} today={day} tag withDay />)}</ul> : <Empty><p>No tasks in this list yet.</p></Empty>}</section>
          <section className="card"><h2>Edit list</h2><ListForm key={picked.id + picked.name + picked.color} list={picked} /></section>
        </div> : <>
          <button type="button" className="new-list" onClick={() => openNew(true)}><Icon name="plus" size={20} weight={2} />New list</button>
          <div className="lists-note"><Scene /><p>Keep each part of your life in its own list.</p></div></>}
      </>}
      {adding && <Sheet title="New list" onClose={() => openNew(false)}><ListForm onDone={() => openNew(false)} /></Sheet>}
      {editing && <Sheet title="Edit list" onClose={() => setEditing(null)}><ListForm list={editing} onDone={() => setEditing(null)} /></Sheet>}
    </div>
  );
}

function ListForm({ list, onDone }: { list?: List; onDone?: () => void }) {
  const [name, setName] = useState(list?.name ?? '');
  const [color, setColor] = useState(list?.color ?? 'blue');
  const [confirming, setConfirming] = useState(false);
  const finish = (message: string) => ({ onSuccess: () => { client.invalidateQueries({ queryKey: ['lists'] }); toast(message); onDone?.(); }, onError: () => setConfirming(false) });
  const save = useMutation({ mutationFn: () => api(list ? 'PATCH' : 'POST', list ? `/lists/${list.id}` : '/lists', { name, color }), ...finish('List saved') });
  const remove = useMutation({ mutationFn: () => api('DELETE', `/lists/${list!.id}`), ...finish('List deleted') });
  const error = save.error ?? remove.error;
  return (
    <form className="list-form" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
      <label className="field">Name<input className="input" value={name} maxLength={30} data-first onChange={(e) => setName(e.target.value)} /></label>
      <div className="field"><span>Colour</span><div className="colors" role="group" aria-label="Colour">{COLORS.map((c) => (
        <button key={c.value} type="button" className={`list-${c.value}`} aria-label={c.label} title={c.label} aria-pressed={c.value === color} onClick={() => setColor(c.value)}>{c.value === color && <Icon name="check" size={20} weight={2.6} />}</button>))}</div></div>
      {error && <p className="form-error" role="alert">{error.message}</p>}
      <div className="list-actions">
        {list && <button type="button" className="button small soft-danger" onClick={() => setConfirming(true)}><Icon name="trash" size={19} />Delete list</button>}
        <span className="grow" /><button className="button small" disabled={save.isPending}>{list ? 'Save' : 'Add list'}</button>
      </div>
      {list && <Confirm open={confirming} title={`Delete “${list.name}”?`} action="Delete" onClose={() => setConfirming(false)} onConfirm={() => remove.mutate()}>
        <p>A list can only be deleted once it has no tasks, including finished ones.</p></Confirm>}
    </form>
  );
}

const Steps = ({ title, children }: { title: string; children: ReactNode }) => <section className="card how"><h2><span className="tile sage"><Icon name="phone" /></span>{title}</h2><ol>{children}</ol></section>;
function InstallSteps() {
  const iphone = <Steps key="ios" title="iPhone and iPad"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li></Steps>;
  const android = <Steps key="android" title="Android"><li>Open this page in Chrome.</li><li>Tap the menu with three dots.</li><li>Choose Add to Home screen.</li></Steps>;
  return <>{isIos || !/Android/.test(navigator.userAgent) ? [iphone, android] : [android, iphone]}</>;
}
export function Install() {
  const [ready, setReady] = useState(canInstall);
  return (
    <div className="page">
      <Head title="Install on your phone" sub="It opens like any other app, and can remind you." back="/profile" />
      {ready && <button type="button" className="button" onClick={async () => { await install(); setReady(false); }}>Install now</button>}
      <div className="how-to"><InstallSteps /></div>
      <p className="muted">Then open the app from your Home Screen and turn on reminders in your profile.</p>
    </div>
  );
}
