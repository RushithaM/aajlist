import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import type { User } from './api';
import { rememberSession, useDesktop, useMe, useRoomy, useUpdateMe, wasSignedIn } from './data';
import { isInstalled } from './device';
import { LogIn, SignUp, Welcome } from './screens/Account';
import { Calendar } from './screens/Calendar';
import { Home } from './screens/Home';
import { Landing } from './screens/Landing';
import { Install, Lists, Profile } from './screens/Profile';
import { Privacy } from './screens/Privacy';
import { Progress } from './screens/Progress';
import { TaskDetail } from './screens/TaskDetail';
import { EditTask, NewTask } from './screens/TaskForm';
import { Tasks, TasksSplit } from './screens/Tasks';
import { Palette, useKeys } from './quick';
import { openSearch } from './search';
import { Sidebar } from './Sidebar';
import { OfflineBar, Status, Tabs, Toasts } from './ui';

export function App() {
  const me = useMe();
  const { pathname } = useLocation();
  useEffect(() => { if (me.data !== undefined) rememberSession(!!me.data); }, [me.data]);
  const page = pathname.split('/')[1];
  const roomy = useRoomy();
  const first = useRef(true);
  useEffect(() => {
    scrollTo(0, 0);
    if (first.current) { first.current = false; return; }
    // After moving to a page, the reader and the Tab key start at its heading, unless a field was already chosen.
    const t = setTimeout(() => { if (!document.activeElement?.closest('input, textarea, dialog')) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }); }, 30);
    return () => clearTimeout(t);
  }, [roomy ? page : pathname]);
  return (
    <div className={me.data ? 'app' : 'app signed-out'}>
      {me.data ? <SignedIn user={me.data} /> : me.data === null || !wasSignedIn() ? <SignedOut /> : <Status error={me.error} retry={() => me.refetch()} />}
      <Toasts />
    </div>
  );
}

function SignedOut() {
  const { pathname, search } = useLocation();
  return (
    <Routes>
      <Route path="/" element={isInstalled() ? <Welcome /> : <Landing />} />
      <Route path="/login" element={<LogIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/privacy" element={<main className="full"><Privacy /></main>} />
      <Route path="/install" element={<main className="full"><Install /></main>} />
      {/* After logging in, the person lands on the page they first asked for. */}
      <Route path="*" element={<Navigate to="/login" replace state={{ from: pathname + search }} />} />
    </Routes>
  );
}

function SignedIn({ user }: { user: User }) {
  const update = useUpdateMe();
  const { state } = useLocation();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Keeps reminders on local time when the person travels.
  useEffect(() => { if (zone && zone !== user.timezone) update.mutate({ timezone: zone }); }, [zone]); // eslint-disable-line
  const desktop = useDesktop();
  const roomy = useRoomy();
  const navigate = useNavigate();
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setSearching((on) => !on); }
    };
    const show = () => setSearching(true);
    addEventListener('keydown', open);
    addEventListener('open-search', show);
    return () => { removeEventListener('keydown', open); removeEventListener('open-search', show); };
  }, []);
  useKeys({
    n: () => { const box = document.querySelector<HTMLInputElement>('[data-quick]'); if (box) box.focus(); else navigate('/new'); },
    '/': openSearch,
  });
  const landing = <Navigate to={state?.from ?? '/'} replace />;
  return (
    <>
    {desktop && <Sidebar />}
    {searching && <Palette onClose={() => setSearching(false)} />}
    <Routes>
      <Route element={<><main><OfflineBar /><Outlet /></main>{!desktop && <Tabs />}</>}>
        <Route path="/" element={<Home user={user} />} />
        {roomy ? <Route path="/tasks/:id?" element={<TasksSplit />} /> : <Route path="/tasks" element={<Tasks />} />}
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/profile" element={<Profile user={user} />} />
        <Route path="/lists" element={<Lists />} />
      </Route>
      <Route element={<main className="full"><OfflineBar /><Outlet /></main>}>
        <Route path="/new" element={<NewTask />} />
        {!roomy && <Route path="/tasks/:id" element={<TaskDetail />} />}
        <Route path="/tasks/:id/edit" element={<EditTask />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/install" element={<Install signedIn />} />
        <Route path="/privacy" element={<Privacy />} />
      </Route>
      <Route path="/login" element={landing} />
      <Route path="/signup" element={landing} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
