// Single input channel shared by the keyboard and the on-screen touch buttons.
export type Control = 'up' | 'down' | 'left' | 'right' | 'trap';
type Listener = (c: Control) => void;

const listeners = new Set<Listener>();
export function onControl(cb: Listener) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const emit = (c: Control) => listeners.forEach((cb) => cb(c));

// Holding a D-pad button repeats the move, like holding an arrow key.
const REPEAT_MS = 140;
document.querySelectorAll<HTMLButtonElement>('#controls [data-dir]').forEach((btn) => {
  const c = btn.dataset.dir as Control;
  let timer = 0;
  const stop = () => clearInterval(timer);
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    emit(c);
    if (c !== 'trap') timer = window.setInterval(() => emit(c), REPEAT_MS);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
});
