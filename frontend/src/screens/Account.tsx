import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { api, ApiError, type User } from '../api';
import { setSession } from '../data';
import scene from '../welcome.svg?raw';
import { Icon, TopBar, useSlow } from '../ui';

export function Welcome() {
  return (
    <main className="welcome">
      <div className="welcome-text">
        <span className="logo"><Icon name="check" size={30} weight={3} /></span>
        <h1>Your tasks,<br /><em>all in one place</em></h1>
        <p>Add what you need to do, plan your day and see what you have finished.</p>
      </div>
      {/* A fixed drawing from this project, never user content. */}
      <div className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scene }} />
      <div className="welcome-actions">
        <Link className="button dark" to="/signup">Get started <Icon name="arrow" size={20} weight={2.2} /></Link>
        <p>Already have an account? <Link to="/login">Log in</Link></p>
      </div>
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
    <main className="full account">
      <TopBar fallback="/" />
      <form onSubmit={onSubmit} noValidate>
        <div>
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="muted">{signup ? 'Your tasks will be on every device you log in to.' : 'Log in to see your tasks.'}</p>
        </div>
        {signup && <label>Name<input name="name" autoComplete="name" maxLength={60} {...invalid('name')} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" {...invalid('email')} /></label>
        <div className="field">
          <label htmlFor="password">Password</label>
          <div className="with-button">
            <input id="password" name="password" type={visible ? 'text' : 'password'} maxLength={128}
              autoComplete={signup ? 'new-password' : 'current-password'} {...invalid('password')} />
            <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
          </div>
          {signup && <small>Use at least 10 characters.</small>}
        </div>
        {error && <p className="form-error" id="form-error" role="alert">{error.message}</p>}
        <button className="button" disabled={submit.isPending}>
          {submit.isPending ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}
        </button>
        {slow && <p className="muted" role="status">The server is waking up. This can take up to a minute.</p>}
        <p className="switch-mode">
          {signup ? 'Already have an account? ' : 'New here? '}
          <Link to={signup ? '/login' : '/signup'} replace state={state}>{signup ? 'Log in' : 'Create an account'}</Link>
        </p>
      </form>
      <div className="account-scene" aria-hidden="true"><div className="scene" dangerouslySetInnerHTML={{ __html: scene }} /></div>
    </main>
  );
}
export const SignUp = () => <AccountForm key="signup" mode="signup" />;
export const LogIn = () => <AccountForm key="login" mode="login" />;
