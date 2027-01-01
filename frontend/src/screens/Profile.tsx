import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, type ApiError, type List, type User } from '../api';
import { client, plural, refreshTasks, rememberSession, useDesktop, useLists, useSummary, useTasks, useToday, useUpdateMe } from '../data';
import { canInstall, getTheme, install, isInstalled, isIos, PUSH_MESSAGE, pushIsOn, setTheme, turnOffPush, turnOnPush, type Theme } from '../device';
import { Avatar, Confirm, Empty, Head, Icon, Meter, Scene, Sheet, Stat, Status, Switch, TaskRow, toast, TopBar, type IconName, type Tone } from '../ui';
import qr from '../qr.svg?raw';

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
    onSuccess: () => { rememberSession(false); location.replace('/'); },
  });
  const [managing, manage] = useState<Manage | null>(null);
  const download = useMutation({ mutationFn: exportTasks });
  const logOutButton = <button type="button" className="button soft-danger" disabled={logOut.isPending} onClick={() => logOut.mutate()}><Icon name="logout" size={19} weight={2} />Log out</button>;
  const chevron = <Icon name="next" size={18} />;
  const tile = (icon: IconName, tone: Tone) => <span className={`tile ${tone}`}><Icon name={icon} size={20} /></span>;
  return (
    <div className="page profile">
      <Head title="Profile" sub="Your account and settings." />
      <div className="profile-main">
        <div>
          <section className="person"><Avatar name={user.name} /><div><h2>{user.name}</h2><p>{user.email}</p></div><button type="button" className="button small line-button" onClick={() => manage('name')}><Icon name="edit" size={17} />Edit name</button></section>
          <div className="stats">
            <Stat small icon="check" tone="sage" label="Done" value={s.hasStats ? s.total : '–'} to="/progress" />
            <Stat small icon="flame" tone="sand" label="Streak" value={s.hasStats ? plural(s.streak, 'day') : '–'} to="/progress" />
            <Stat small icon="tasks" tone="sky" label="To do" value={s.toDo} to="/tasks" />
          </div>
          {desktop && logOutButton}
        </div>
        <div>
          <div className="card menu">
            <div>{tile('bell', 'sage')}<span className="grow">Reminders on this device</span><Switch label="Reminders on this device" on={reminders} disabled={busy} onChange={setReminders} /></div>
            <label>{tile('moon', 'sky')}<span className="grow">Appearance</span>
              <select value={theme} onChange={(e) => { const t = e.target.value as Theme; pickTheme(t); setTheme(t); }}>
                <option value="light">Light</option><option value="dark">Dark</option><option value="system">Match device</option></select><Icon name="down" size={18} /></label>
            <Link to="/lists">{tile('list', 'sand')}<span className="grow">Lists</span><small>{lists?.length}</small>{chevron}</Link>
            {!isInstalled() && <Link to="/install">{tile('phone', 'sage')}<span className="grow">Install on your phone</span>{chevron}</Link>}
          </div>
          <div className="card menu">
            <button type="button" onClick={() => manage('email')}>{tile('profile', 'sky')}<span className="grow">Change email</span>{chevron}</button>
            <button type="button" onClick={() => manage('password')}>{tile('lock', 'sand')}<span className="grow">Change password</span>{chevron}</button>
            <button type="button" onClick={() => manage('sessions')}>{tile('devices', 'sage')}<span className="grow">Log out other devices</span>{chevron}</button>
            <button type="button" disabled={download.isPending} onClick={() => download.mutate()}>{tile('download', 'sky')}<span className="grow">Download my tasks</span>{chevron}</button>
            <button type="button" onClick={() => manage('delete')}>{tile('trash', 'rose')}<span className="grow">Delete my account</span>{chevron}</button>
            <Link to="/privacy">{tile('list', 'sage')}<span className="grow">Privacy</span>{chevron}</Link>
          </div>
        </div>
      </div>
      {!desktop && logOutButton}
      {managing && <ManageAccount key={managing} what={managing} user={user} onClose={() => manage(null)} />}
    </div>
  );
}

/** Opens in Excel or any spreadsheet app. */
async function exportTasks() {
  const rows = await api<Record<string, string | null>[]>('GET', '/me/export');
  const columns = ['title', 'list', 'date', 'time', 'priority', 'finished', 'notes', 'steps'];
  // Text that starts like a formula gets a quote in front, so a spreadsheet shows it and does not run it.
  const cell = (v: string | null | undefined) => `"${(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n');
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv' })), download: 'aajlist-tasks.csv' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast(`${plural(rows.length, 'task')} downloaded`);
}

type Manage = 'name' | 'email' | 'password' | 'sessions' | 'delete';
const MANAGE: Record<Manage, [string, string, string]> = {
  name: ['Edit name', 'Save', 'Name saved'], email: ['Change email', 'Change email', 'Email changed'], password: ['Change password', 'Change password', 'Password changed. Other devices are logged out'],
  sessions: ['Log out other devices', 'Log out other devices', 'Other devices are logged out'], delete: ['Delete my account', 'Delete everything', ''],
};
function ManageAccount({ what, user, onClose }: { what: Manage; user: User; onClose: () => void }) {
  const [title, action, done] = MANAGE[what];
  const change = useMutation({
    mutationFn: (v: Record<string, string>) => what === 'name' ? api<User>('PATCH', '/me', { name: v.name }) : what === 'email' ? api<User>('POST', '/me/email', v)
      : what === 'password' ? api('POST', '/me/password', v) : what === 'sessions' ? api('DELETE', '/me/sessions') : api('POST', '/me/delete', v),
    onSuccess: (me) => {
      if (what === 'delete') { rememberSession(false); location.replace('/'); return; }
      if (what === 'name' || what === 'email') client.setQueryData(['me'], me);
      toast(done); onClose();
    },
    onError: () => {},
  });
  const error = change.error as ApiError | null;
  const field = (name: string, label: string, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label className="field">{label}<input className="input" name={name} maxLength={128} aria-invalid={error?.field === name || undefined} {...props} /></label>);
  const current = field('current', what === 'password' ? 'Current password' : 'Your password', { type: 'password', autoComplete: 'current-password' });
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="list-form" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); change.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); }}>
        {what === 'name' && field('name', 'Name', { defaultValue: user.name, maxLength: 60, autoComplete: 'name', 'data-first': true } as InputHTMLAttributes<HTMLInputElement>)}
        {what === 'email' && <>{field('email', 'New email', { type: 'email', autoComplete: 'email' })}{current}</>}
        {what === 'password' && <>{current}{field('password', 'New password', { type: 'password', autoComplete: 'new-password', placeholder: 'At least 10 characters' })}<p className="hint">Every other device will be logged out.</p></>}
        {what === 'sessions' && <p className="muted">You stay logged in here. Everywhere else will need your password again.</p>}
        {what === 'delete' && <><p className="muted">This removes your account, tasks, lists and history for good. Nobody can bring them back. You may want to download your tasks first.</p>{current}</>}
        {error && <p className="form-error" role="alert">{error.message}</p>}
        <div className="list-actions"><span className="grow" /><button type="button" className="button small line-button" onClick={onClose}>Cancel</button><button className={what === 'delete' ? 'button small danger' : 'button small'} disabled={change.isPending}>{action}</button></div>
      </form>
    </Sheet>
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
  const seen = new Set<string>();
  const shown = mine && [...mine.filter((t) => !t.completedAt && (!t.routineId || (!seen.has(t.routineId) && seen.add(t.routineId)))), ...mine.filter((t) => t.completedAt).sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)).slice(0, 5)].slice(0, 9);
  const card = (l: List) => <><span className="tile"><Icon name={iconFor(l.name)} /></span><span><strong>{l.name}</strong><small>{l.total ? `${l.open} to do, ${l.done} done` : 'No tasks yet'}</small></span><Meter value={l.total ? l.done / (l.done + l.open) : 0} /></>;
  return (
    <div className="page lists-page">
      <Head title="Lists" back="/profile" sub="Keep each part of your life in its own list." actions={<button type="button" className="button small" onClick={() => openNew(true)}><Icon name="plus" size={19} weight={2} />New list</button>}>
        <button type="button" className="icon-button" aria-label="New list" onClick={() => openNew(true)}><Icon name="plus" size={20} /></button></Head>
      {!lists.data ? <Status error={lists.error} retry={() => lists.refetch()} /> : <>
        <div className="list-cards">{lists.data.map((l) => (
          <div key={l.id} className={`list-card list-${l.color}`}>
            {desktop ? <button type="button" aria-pressed={l.id === picked?.id} onClick={() => pick(l.id)}>{card(l)}</button>
              : <><Link to={`/tasks?list=${l.id}`}>{card(l)}</Link><button type="button" className="list-edit" aria-label={`Edit ${l.name}`} onClick={() => setEditing(l)}><Icon name="edit" size={18} /></button></>}
          </div>))}</div>
        {desktop ? picked && <div className="lists-main">
          <section className="card"><div className="section-head"><h2>{picked.name}</h2><Link to={`/tasks?list=${picked.id}`}>Open list</Link></div>
            {shown?.length ? <ul className="rows">{shown.map((t) => <TaskRow key={t.id} task={t} today={day} tag show="day" />)}</ul> : <Empty><p>No tasks in this list yet.</p></Empty>}</section>
          <section className="card"><h2>Edit list</h2><ListForm key={picked.id + picked.name + picked.color} list={picked} /></section>
        </div> : <>
          <button type="button" className="new-list" onClick={() => openNew(true)}><Icon name="plus" size={20} weight={2} />New list</button>
          <div className="lists-note"><Scene /><p>Keep each part of your life in its own list.</p></div></>}
      </>}
      {adding && <Sheet title="New list" onClose={() => openNew(false)}><ListForm onDone={(id) => { openNew(false); if (id) pick(id); }} /></Sheet>}
      {editing && <Sheet title="Edit list" onClose={() => setEditing(null)}><ListForm list={editing} onDone={() => setEditing(null)} /></Sheet>}
    </div>
  );
}

function ListForm({ list, onDone }: { list?: List; onDone?: (id?: string) => void }) {
  const others = useLists().data?.filter((l) => l.id !== list?.id) ?? [];
  const [name, setName] = useState(list?.name ?? '');
  const [color, setColor] = useState(list?.color ?? 'blue');
  const [confirming, setConfirming] = useState(false);
  const [moveTo, setMoveTo] = useState('');
  const target = others.find((l) => l.id === moveTo) ?? others[0];
  const save = useMutation({ mutationFn: (v: { name: string; color: string }) => api<List>(list ? 'PATCH' : 'POST', list ? `/lists/${list.id}` : '/lists', v),
    onSuccess: async (saved) => { await client.invalidateQueries({ queryKey: ['lists'] }); toast(list ? 'List saved' : 'List added'); onDone?.(saved.id); }, onError: () => {} });
  const remove = useMutation({ mutationFn: (how: string) => api('DELETE', `/lists/${list!.id}${how}`),
    onSuccess: () => { refreshTasks(); void client.invalidateQueries({ queryKey: ['routines'] }); toast('List deleted'); onDone?.(); }, onError: () => setConfirming(false) });
  const error = save.error ?? remove.error;
  // An existing list saves a colour at once, and the name when you leave the box, so nothing typed is lost.
  const keep = (v: { name: string; color: string }) => { if (list && v.name.trim() && (v.name.trim() !== list.name || v.color !== list.color)) save.mutate({ ...v, name: v.name.trim() }); };
  return (
    <form className="list-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (list) { keep({ name, color }); onDone?.(); } else save.mutate({ name, color }); }}>
      <label className="field">Name<input className="input" value={name} maxLength={30} data-first onChange={(e) => setName(e.target.value)} onBlur={() => keep({ name, color })} /></label>
      <div className="field"><span>Colour</span><div className="colors" role="group" aria-label="Colour">{COLORS.map((c) => (
        <button key={c.value} type="button" className={`list-${c.value}`} aria-label={c.label} title={c.label} aria-pressed={c.value === color} onClick={() => { setColor(c.value); keep({ name, color: c.value }); }}>{c.value === color && <Icon name="check" size={20} weight={2.6} />}</button>))}</div></div>
      {error && <p className="form-error" role="alert">{error.message}</p>}
      <div className="list-actions">
        {list && <button type="button" className="button small soft-danger" onClick={() => setConfirming(true)}><Icon name="trash" size={19} />Delete list</button>}
        <span className="grow" /><button className="button small" disabled={save.isPending || !name.trim()}>{list ? 'Save' : 'Add list'}</button>
      </div>
      {list && <Confirm open={confirming} title={`Delete “${list.name}”?`} onClose={() => setConfirming(false)}
        {...(!list.total ? { action: 'Delete', onConfirm: () => remove.mutate('') } : target
          ? { action: `Move tasks to ${target.name}, then delete`, onConfirm: () => remove.mutate(`?move=${target.id}`), more: { action: `Delete the list and its ${plural(list.total, 'task')}`, run: () => remove.mutate('?tasks=delete') } }
          : { action: `Delete the list and its ${plural(list.total, 'task')}`, onConfirm: () => remove.mutate('?tasks=delete') })}>
        {list.total > 0 && <><p>It holds {plural(list.total, 'task')}, including finished ones.</p>{others.length > 1 && <label className="field">Move them to<select className="input" value={target?.id} onChange={(e) => setMoveTo(e.target.value)}>{others.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}</>}</Confirm>}
    </form>
  );
}

const Steps = ({ title, children }: { title: string; children: ReactNode }) => <section className="card how"><h2><span className="tile sage"><Icon name="phone" /></span>{title}</h2><ol>{children}</ol></section>;
function InstallSteps() {
  const iphone = <Steps key="ios" title="iPhone and iPad"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li></Steps>;
  const android = <Steps key="android" title="Android"><li>Open this page in Chrome.</li><li>Tap the menu with three dots.</li><li>Choose Add to Home screen.</li></Steps>;
  return <>{isIos || !/Android/.test(navigator.userAgent) ? [iphone, android] : [android, iphone]}</>;
}
export function Install({ signedIn }: { signedIn?: boolean }) {
  const desktop = useDesktop();
  const [ready, setReady] = useState(canInstall);
  return (
    <div className="page">
      {signedIn ? <Head title="Install on your phone" sub="It opens like any other app, and can remind you." back="/profile" /> : <TopBar title="Install on your phone" fallback="/" />}
      {ready && <button type="button" className="button" onClick={async () => { await install(); setReady(false); }}>Install now</button>}
      {desktop && <section className="card qr"><div aria-hidden="true" dangerouslySetInnerHTML={{ __html: qr }} /><div><h2>Open Aajlist on your phone</h2><p className="muted">Point your phone’s camera at this code, or type <b>aajlist.vercel.app</b> in its browser. Then follow the steps below.</p></div></section>}
      <div className="how-to"><InstallSteps /></div>
      <p className="muted">Then open the app from your Home Screen and turn on reminders in your profile.</p>
    </div>
  );
}
