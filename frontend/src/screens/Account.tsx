import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { api, ApiError, type User } from '../api';
import { setSession } from '../data';
import { Brand, Icon, Ring, Scene, TopBar, useSlow } from '../ui';

export function Welcome() {
  return (
    <main className="welcome">
      <Brand />
      <div className="welcome-scene" aria-hidden="true">
        <div className="float one"><Ring value={0.5} /><span><strong>2 of 4 tasks done</strong><small>2 left for today</small></span></div>
        <div className="float two"><Icon name="flame" size={20} /><strong>5 days in a row</strong></div>
        <Scene />
      </div>
      <div><h1>Plan today.<br />Finish today.</h1><p>A clean, calm place for your tasks, your calendar and your progress.</p></div>
      <div className="welcome-actions"><Link className="button" to="/signup" viewTransition>Create account</Link><Link className="button line-button" to="/login" viewTransition>Log in</Link></div>
    </main>
  );
}

function AccountForm({ mode }: { mode: 'login' | 'signup' }) {
  const signup = mode === 'signup';
  const { state } = useLocation();
  const [visible, setVisible] = useState(false);
  const submit = useMutation({
    mutationFn: (body: object) => api<User>('POST', `/auth/${mode}`, body),
    onSuccess: setSession,
    onError: () => {},
  });
  const error = submit.error as ApiError | null;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    submit.mutate(signup ? { ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } : form);
  };
  const invalid = (field: string) => (error?.field === field ? { 'aria-invalid': true, 'aria-describedby': 'form-error' } : {});
  const slow = useSlow(submit.isPending);
  return (
    <main className="account">
      <div className="account-side" aria-hidden="true"><Brand /><div><p>Plan today.<br />Finish today.</p><p>Your tasks, your calendar and your progress in one calm place.</p></div><Scene /></div>
      <div className="account-main">
        <TopBar fallback="/"><Brand /></TopBar>
        <div className="account-card"><Scene /></div>
        <form onSubmit={onSubmit} noValidate>
          <div>
            <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
            <p className="muted">{signup ? 'It takes less than a minute.' : 'Log in to see what’s on for today.'}</p>
          </div>
          {signup && <label className="field">Name<input className="input" name="name" autoComplete="name" maxLength={60} {...invalid('name')} /></label>}
          <label className="field">Email<input className="input" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" {...invalid('email')} /></label>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="with-button">
              <input className="input" id="password" name="password" type={visible ? 'text' : 'password'} maxLength={128} placeholder={signup ? 'At least 10 characters' : 'Your password'}
                autoComplete={signup ? 'new-password' : 'current-password'} {...invalid('password')} />
              <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          {error && <p className="form-error" id="form-error" role="alert">{error.message}</p>}
          <button className="button" disabled={submit.isPending}>
            {submit.isPending ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}
          </button>
          {slow && <p className="muted" role="status">The server is waking up. This can take up to a minute.</p>}
          <Link className="switch-mode" to={signup ? '/login' : '/signup'} replace state={state}>{signup ? 'I already have an account' : 'Create an account'}</Link>
        </form>
      </div>
    </main>
  );
}
export const SignUp = () => <AccountForm key="signup" mode="signup" />;
export const LogIn = () => <AccountForm key="login" mode="login" />;
