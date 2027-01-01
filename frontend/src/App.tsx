import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import type { User } from './api';
import { useMe, useUpdateMe } from './data';
import { LogIn, SignUp, Welcome } from './screens/Account';
import { Calendar } from './screens/Calendar';
import { Home } from './screens/Home';
import { Install, Lists, Profile } from './screens/Profile';
import { Progress } from './screens/Progress';
import { TaskDetail } from './screens/TaskDetail';
import { EditTask, NewTask } from './screens/TaskForm';
import { Tasks } from './screens/Tasks';
import { Status, Tabs, Toasts } from './ui';

export function App() {
  const me = useMe();
  const { pathname } = useLocation();
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  return (
    <div className="app">
      {me.data ? <SignedIn user={me.data} /> : me.data === null ? <SignedOut /> : <Status error={me.error} retry={() => me.refetch()} />}
      <Toasts />
    </div>
  );
}

function SignedOut() {
  const { pathname } = useLocation();
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<LogIn />} />
      <Route path="/signup" element={<SignUp />} />
      {/* After logging in, the person lands on the page they first asked for. */}
      <Route path="*" element={<Navigate to="/login" replace state={{ from: pathname }} />} />
    </Routes>
  );
}

function SignedIn({ user }: { user: User }) {
  const update = useUpdateMe();
  const { state } = useLocation();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Keeps reminders on local time when the person travels.
  useEffect(() => { if (zone && zone !== user.timezone) update.mutate({ timezone: zone }); }, [zone]); // eslint-disable-line
  const landing = <Navigate to={state?.from ?? '/'} replace />;
  return (
    <Routes>
      <Route element={<><main><Outlet /></main><Tabs /></>}>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/profile" element={<Profile user={user} />} />
      </Route>
      <Route element={<main className="full"><Outlet /></main>}>
        <Route path="/new" element={<NewTask />} />
        <Route path="/tasks/:id" element={<TaskDetail />} />
        <Route path="/tasks/:id/edit" element={<EditTask />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/lists" element={<Lists />} />
        <Route path="/install" element={<Install />} />
      </Route>
      <Route path="/login" element={landing} />
      <Route path="/signup" element={landing} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
