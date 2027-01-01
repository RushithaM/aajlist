import { api } from './api';
import { glide } from './motion';

export type Theme = 'light' | 'dark' | 'system';

/** Storage can be blocked, for example in private windows. These are conveniences, so failing is fine. */
export const saved = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* keep going */ } },
  remove(key: string) { try { localStorage.removeItem(key); } catch { /* keep going */ } },
};

const darkMode = matchMedia('(prefers-color-scheme: dark)');
export const getTheme = () => (saved.get('theme') ?? 'light') as Theme;
export function applyTheme(theme = getTheme()) {
  const dark = theme === 'dark' || (theme === 'system' && darkMode.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131814' : '#F6F9F5');
}
/** Opens the new theme as a circle from the button that was pressed. */
export async function switchTheme(from?: Element) {
  const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : innerHeight / 2;
  const view = await glide(() => setTheme(next), 'theme');
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  if (view) document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
    { duration: 520, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' });
}
export function setTheme(theme: Theme) { saved.set('theme', theme); applyTheme(theme); }
darkMode.addEventListener('change', () => applyTheme());

export const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

type InstallPrompt = Event & { prompt(): Promise<void> };
let installPrompt: InstallPrompt | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e as InstallPrompt; });
export const canInstall = () => installPrompt !== null;
export async function install() { await installPrompt?.prompt(); installPrompt = null; }

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export type PushResult = 'on' | 'blocked' | 'install' | 'unsupported' | 'server';

/** Call from a tap: browsers only show the permission question then. */
export async function turnOnPush(): Promise<PushResult> {
  if (!pushSupported()) return isIos && !isInstalled() ? 'install' : 'unsupported';
  if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
  const { key } = await api<{ key: string | null }>('GET', '/push/key');
  if (!key) return 'server';
  const registration = await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription())
    ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await api('POST', '/push/subscriptions', subscription.toJSON());
  return 'on';
}
export async function turnOffPush() {
  if (!pushSupported()) return;
  const subscription = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!subscription) return;
  await api('POST', '/push/unsubscribe', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}
export const pushIsOn = async () =>
  pushSupported() && Notification.permission === 'granted'
  && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription());

export const PUSH_MESSAGE: Record<PushResult, string> = {
  on: 'Reminders are on for this device.',
  blocked: 'Notifications are blocked. Allow them for this app in your device settings.',
  install: 'Add the app to your Home Screen first, then turn on reminders.',
  unsupported: 'This browser does not support reminders.',
  server: 'Reminders are not set up on the server yet.',
};
