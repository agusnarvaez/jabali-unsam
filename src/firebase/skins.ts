import { doc, getDoc, setDoc } from 'firebase/firestore';
import { argentinaDay } from '../logic/daily';
import { SKINS, newlyWon } from '../logic/skins';
import { db } from './app';
import { getPlayer, setPlayer, type Player } from './session';

/** skins/{player}: what they won, the days (up to 5) they saved a daily challenge, and the one they wear ('' for none). */
export interface Wardrobe { won: string[]; days: number[]; chosen: string }

const ref = (uid: string) => doc(db!, 'skins', uid);
export async function getWardrobe(uid: string): Promise<Wardrobe> {
  const w = (await getDoc(ref(uid))).data() as Wardrobe | undefined;
  return w ?? { won: [], days: [], chosen: '' };
}

/** After saving a run: gives the skins it wins and returns their names. `daily`: it was the daily challenge. */
export async function awardSkins(p: Player, run: { best: number; level: number; daily?: boolean }) {
  const w = await getWardrobe(p.uid), today = argentinaDay();
  const days = run.daily && !w.days.includes(today) && w.days.length < 5 ? [...w.days, today] : w.days;
  const won = newlyWon(w.won, { best: run.best, level: run.level, days: days.length });
  if (won.length || days !== w.days) await setDoc(ref(p.uid), { ...w, days, won: [...w.won, ...won] });
  return won.map((id) => SKINS[id].name);
}

/** Their best run in the general ranking, so what they had done before skins existed counts too. */
export async function awardForBest(p: Player) {
  const best = (await getDoc(doc(db!, 'scores', p.uid))).data();
  return best ? awardSkins(p, { best: best.best as number, level: best.level as number }) : [];
}

export async function wearSkin(p: Player, chosen: string) {
  await setDoc(ref(p.uid), { ...(await getWardrobe(p.uid)), chosen });
  const now = getPlayer();
  if (now?.uid === p.uid) setPlayer({ ...now, skin: chosen || undefined });
}
