// A guest's best run, kept on the device until they sign in (then src/firebase/scores.ts saveGuestScore uploads it).
// It expires after a day: on a shared computer (the campus labs) the next person should not inherit it.

export interface GuestScore { best: number; level: number; at: number }

const KEY = 'guestScore';
export const GUEST_SCORE_TTL = 24 * 3600_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const local = (): Store | null => { try { return localStorage; } catch { return null; } }; // private mode can throw

/** The kept run, or null if there is none, it expired or the storage holds something else. */
export function readGuestScore(store = local(), now = Date.now()): GuestScore | null {
  try {
    const g = JSON.parse(store?.getItem(KEY) ?? 'null') as GuestScore | null;
    const valid = g && Number.isInteger(g.best) && g.best > 0 && Number.isInteger(g.level) && now - g.at < GUEST_SCORE_TTL;
    return valid ? g : null;
  } catch {
    return null;
  }
}

/** Keeps a guest's run if it beats the one already kept (or that one expired). */
export function keepGuestScore(best: number, level: number, store = local(), now = Date.now()) {
  const kept = readGuestScore(store, now);
  if (best <= 0 || (kept && kept.best >= best)) return;
  try { store?.setItem(KEY, JSON.stringify({ best, level, at: now })); } catch { /* full or blocked: nothing kept */ }
}

export function forgetGuestScore(store = local()) {
  try { store?.removeItem(KEY); } catch { /* blocked */ }
}
