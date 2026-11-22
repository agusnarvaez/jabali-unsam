// Single input channel shared by the keyboard and the on-screen touch buttons.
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

document.querySelectorAll<HTMLButtonElement>('#controls [data-dir]').forEach((btn) => {
  const c = btn.dataset.dir as Control;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    held.add(c);
    // Keeps the release on this button even if the finger slides off it.
    try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capturable pointer */ }
    emit(c); // menus and the trap button react to single presses
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => held.delete(c));
});
