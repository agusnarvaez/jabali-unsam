// Single input channel shared by the keyboard and the on-screen touch buttons.
import { padDirs } from '../logic/pad';

export type Control = 'up' | 'down' | 'left' | 'right' | 'tackle' | 'trap';
type Listener = (c: Control) => void;

const listeners = new Set<Listener>();
export function onControl(cb: Listener) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const emit = (c: Control) => listeners.forEach((cb) => cb(c));

/** D-pad directions currently held down (the game reads this every frame for free movement). */
export const held = new Set<Control>();
const DIRS: Control[] = ['up', 'down', 'left', 'right'];

// The pad is one touch area, not four buttons: sliding the finger changes direction, diagonals included.
const pad = document.querySelector<HTMLElement>('#controls .dpad');
if (pad) {
  const buttons = new Map([...pad.querySelectorAll<HTMLButtonElement>('[data-dir]')].map((b) => [b.dataset.dir as Control, b]));
  const set = (dirs: Control[]) => {
    for (const c of DIRS) {
      const on = dirs.includes(c);
      if (on && !held.has(c)) emit(c); // menus react to single presses
      if (on) held.add(c); else held.delete(c);
      buttons.get(c)?.classList.toggle('on', on);
    }
  };
  const aim = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    set(padDirs(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width / 8));
  };
  let finger: number | null = null;
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    finger = e.pointerId;
    // Keeps the move and release on the pad even if the finger slides off it.
    try { pad.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capturable pointer */ }
    aim(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === finger) aim(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, () => { finger = null; set([]); });
}

document.querySelectorAll<HTMLButtonElement>('#controls .actions [data-dir]').forEach((btn) => {
  const c = btn.dataset.dir as Control;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    held.add(c);
    try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capturable pointer */ }
    emit(c);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => held.delete(c));
});
