/** True when the person has asked their device for less movement. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let latest = 0;

/** Runs a change and lets the browser glide everything from where it was to where it ends up. */
export async function glide(change: () => void, kind: 'items' | 'theme' = 'items') {
  // Moving hundreds of rows freezes the page, so long lists change without the glide.
  if (!document.startViewTransition || calm() || (kind === 'items' && document.querySelectorAll('[data-row]').length > 60)) { change(); return null; }
  const turn = ++latest;
  const root = document.documentElement;
  root.dataset.vt = kind;
  // The short wait lets React draw the change before the browser takes its second picture.
  const view = document.startViewTransition(async () => { change(); await wait(30); });
  view.finished.finally(() => { if (turn === latest) delete root.dataset.vt; });
  await view.ready.catch(() => {});
  return view;
}

const COLORS = ['#3F6B48', '#7DA283', '#E0B671', '#DE8F8C', '#8DB3D3'];
function scatter(x: number, y: number, count: number, reach: number, ms: number) {
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('i');
    dot.className = 'spark';
    const size = 4 + Math.random() * (reach > 100 ? 8 : 3);
    dot.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size * (i % 3 ? 1 : 0.5)}px;background:${COLORS[i % COLORS.length]};border-radius:${i % 2 ? '50%' : '2px'}`;
    document.body.append(dot);
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const far = reach * (0.55 + Math.random() * 0.45);
    const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far;
    dot.animate([
      { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 260}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx * 1.1}px, ${dy + reach * 0.45}px) rotate(${Math.random() * 520}deg) scale(0.5)`, opacity: 0 },
    ], { duration: ms * (0.8 + Math.random() * 0.4), easing: 'cubic-bezier(0.15, 0.8, 0.4, 1)' }).finished.finally(() => dot.remove());
  }
}
/** A quick squeeze of the box being ticked. */
export function bump(el: Element) {
  if (!calm()) el.animate([{}, { transform: 'scale(0.78)', offset: 0.35 }, {}], { duration: 260, easing: 'ease-out' });
}
/** A small pop where something was ticked. */
export function spark(el: Element) {
  if (calm()) return;
  const r = el.getBoundingClientRect();
  scatter(r.left + r.width / 2, r.top + r.height / 2, 10, 34, 520);
}
/** For finishing the last task of the day. */
export function celebrate() {
  if (calm()) return;
  const r = (document.querySelector('.ring') ?? document.body).getBoundingClientRect();
  const y = Math.min(Math.max(r.top + r.height / 2, 80), innerHeight * 0.6);
  scatter(r.left + r.width / 2, y, 70, Math.min(340, innerWidth * 0.45), 1500);
}
