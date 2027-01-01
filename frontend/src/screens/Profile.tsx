import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type List, type User } from '../api';
import { client, useLists, useStats, useTasks, useToday, useUpdateMe } from '../data';
import { streak, weekOf } from '../dates';
import { canInstall, getTheme, install, isInstalled, isIos, PUSH_MESSAGE, pushIsOn, setTheme, turnOffPush, turnOnPush, type Theme } from '../device';
import { Avatar, Confirm, Icon, Status, Switch, toast, TopBar } from '../ui';

export function Profile({ user }: { user: User }) {
  const day = useToday();
  const navigate = useNavigate();
  const tasks = useTasks().data, lists = useLists().data, stats = useStats().data;
  const update = useUpdateMe();
  const [theme, pickTheme] = useState(getTheme);
  const [busy, setBusy] = useState(false);
  const [reminders, showReminders] = useState(false);
  useEffect(() => { pushIsOn().then((on) => showReminders(on && user.remindersEnabled)); }, [user.remindersEnabled]);
  const week = new Set(weekOf(day));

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
  return (
    <>
      <header className="profile-head">
        <div><Avatar name={user.name} /><span><h1>{user.name}</h1><p>{user.email}</p></span></div>
        <dl>
          <div><dd>{tasks?.filter((t) => !t.completedAt).length ?? '–'}</dd><dt>To do</dt></div>
          <div><dd>{stats?.filter((s) => week.has(s.day)).reduce((n, s) => n + s.count, 0) ?? '–'}</dd><dt>Done this week</dt></div>
          <div><dd>{stats ? streak(new Set(stats.map((s) => s.day)), day) : '–'}</dd><dt>Day streak</dt></div>
        </dl>
      </header>
      <div className="stack narrow">
        <div className="card menu">
          <Link to="/progress"><Icon name="chart" /><span className="grow">Your progress</span><Icon name="next" size={20} /></Link>
          <Link to="/lists"><Icon name="list" /><span className="grow">Lists</span><span className="muted">{lists?.length}</span><Icon name="next" size={20} /></Link>
          <div><Icon name="bell" /><span className="grow">Reminders on this device</span><Switch label="Reminders on this device" on={reminders} disabled={busy} onChange={setReminders} /></div>
          <label><Icon name="moon" /><span className="grow">Appearance</span>
            <select value={theme} onChange={(e) => { const t = e.target.value as Theme; pickTheme(t); setTheme(t); }}>
              <option value="light">Light</option><option value="dark">Dark</option><option value="system">Match device</option></select></label>
          {!isInstalled() && <Link to="/install"><Icon name="phone" /><span className="grow">Install on your phone</span><Icon name="next" size={20} /></Link>}
        </div>
        <button type="button" className="button quiet" disabled={logOut.isPending} onClick={() => logOut.mutate()}>Log out</button>
      </div>
    </>
  );
}

const COLORS = [['indigo', 'Indigo'], ['amber', 'Amber'], ['green', 'Green'], ['pink', 'Pink'], ['blue', 'Blue'], ['slate', 'Grey']].map(([value, label]) => ({ value: value!, label: label! }));

export function Lists() {
  const lists = useLists();
  const [editing, setEditing] = useState<List | 'new' | null>(null);
  return (
    <>
      <TopBar title="Lists" fallback="/profile" />
      {!lists.data ? <Status error={lists.error} retry={() => lists.refetch()} /> : (
        <div className="stack narrow">
          <div className="card menu">{lists.data.map((l) => (
            <button key={l.id} type="button" onClick={() => setEditing(l)}><span className={`swatch list-${l.color}`} /><span className="grow">{l.name}</span><span className="muted">Edit</span></button>))}</div>
          {editing ? <ListForm key={editing === 'new' ? 'new' : editing.id} list={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
            : <button type="button" className="button" onClick={() => setEditing('new')}>Add a list</button>}
        </div>)}
    </>
  );
}

function ListForm({ list, onClose }: { list?: List; onClose: () => void }) {
  const [name, setName] = useState(list?.name ?? '');
  const [color, setColor] = useState(list?.color ?? 'blue');
  const [confirming, setConfirming] = useState(false);
  const finish = { onSuccess: () => { client.invalidateQueries({ queryKey: ['lists'] }); onClose(); }, onError: () => setConfirming(false) };
  const save = useMutation({ mutationFn: () => api(list ? 'PATCH' : 'POST', list ? `/lists/${list.id}` : '/lists', { name, color }), ...finish });
  const remove = useMutation({ mutationFn: () => api('DELETE', `/lists/${list!.id}`), ...finish });
  const error = save.error ?? remove.error;
  return (
    <form className="card pad list-form" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
      <h2>{list ? 'Edit list' : 'New list'}</h2>
      <label>Name<input value={name} maxLength={30} autoFocus onChange={(e) => setName(e.target.value)} /></label>
      <div className="field"><span>Colour</span><div className="colors" role="group" aria-label="Colour">{COLORS.map((c) => (
        <button key={c.value} type="button" aria-pressed={c.value === color} onClick={() => setColor(c.value)}><i className={`swatch list-${c.value}`}>{c.value === color && <Icon name="check" size={18} weight={3} />}</i>{c.label}</button>))}</div></div>
      {error && <p className="form-error" role="alert">{error.message}</p>}
      <button className="button" disabled={save.isPending}>Save list</button>
      <div className="dialog-actions">
        <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
        {list && <button type="button" className="button quiet overdue" onClick={() => setConfirming(true)}>Delete list</button>}
      </div>
      {list && <Confirm open={confirming} title={`Delete “${list.name}”?`} action="Delete" onClose={() => setConfirming(false)} onConfirm={() => remove.mutate()}>
        <p>A list can only be deleted once it has no tasks, including finished ones.</p></Confirm>}
    </form>
  );
}

const Steps = ({ title, children }: { title: string; children: ReactNode }) => <section className="card pad how"><h2>{title}</h2><ol>{children}</ol></section>;
export function Install() {
  const [ready, setReady] = useState(canInstall);
  const iphone = <Steps key="ios" title="iPhone and iPad"><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</li><li>Open the app from your Home Screen and turn on reminders.</li></Steps>;
  const android = <Steps key="android" title="Android"><li>Open this page in Chrome.</li><li>Tap the menu with three dots.</li><li>Choose <b>Add to Home screen</b> or <b>Install app</b>, then confirm.</li></Steps>;
  return (
    <>
      <TopBar title="Install on your phone" fallback="/profile" />
      <div className="stack narrow">
        {ready && <button type="button" className="button" onClick={async () => { await install(); setReady(false); }}>Install now</button>}
        {isIos ? [iphone, android] : [android, iphone]}
      </div>
    </>
  );
}
