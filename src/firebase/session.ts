// Who is playing, without the Firebase SDK: null until it loads (online.ts) and player.ts finds a session.
import type { School } from '../logic/unsam';

/** uid is the player's, even when signed in with a linked account (aliases/{uid}); school and career, the UNSAM profile's;
 * skin, the uniform they chose of those they won (logic/skins.ts). */
export interface Player { uid: string; nickname: string | null; school?: School; career?: string; skin?: string }

let current: Player | null = null;
const listeners = new Set<(p: Player | null) => void>();

export const getPlayer = () => current;
export function onPlayer(cb: (p: Player | null) => void) {
  listeners.add(cb);
  cb(current);
  return () => listeners.delete(cb);
}
// The last player's school and skin on this device ('' without them): the guard wears their uniform while the session is being found.
const KEY = 'lastSchool', SKIN_KEY = 'lastSkin';
/** The player or, until it is known who they are, what is remembered of the last one. Null: nobody had signed in. */
export function playerOrLast(): { school?: School; skin?: string } | null {
  if (current) return current;
  try {
    const school = localStorage.getItem(KEY);
    return school === null ? null : { school: (school || undefined) as School | undefined, skin: localStorage.getItem(SKIN_KEY) ?? undefined };
  } catch { return null; }
}

export function setPlayer(p: Player | null) {
  current = p;
  try {
    if (p) {
      localStorage.setItem(KEY, p.school ?? '');
      localStorage.setItem(SKIN_KEY, p.skin ?? '');
    } else for (const key of [KEY, SKIN_KEY]) localStorage.removeItem(key);
  } catch { /* private mode */ }
  listeners.forEach((cb) => cb(p));
}
