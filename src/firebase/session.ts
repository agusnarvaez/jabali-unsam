// Who is playing, without the Firebase SDK: null until it loads (online.ts) and player.ts finds a session.
import type { School } from '../logic/unsam';

/** uid is the player's, even when signed in with a linked account (aliases/{uid}); school and career, the UNSAM profile's. */
export interface Player { uid: string; nickname: string | null; school?: School; career?: string }

let current: Player | null = null;
const listeners = new Set<(p: Player | null) => void>();

export const getPlayer = () => current;
export function onPlayer(cb: (p: Player | null) => void) {
  listeners.add(cb);
  cb(current);
  return () => listeners.delete(cb);
}
export function setPlayer(p: Player | null) {
  current = p;
  listeners.forEach((cb) => cb(p));
}
