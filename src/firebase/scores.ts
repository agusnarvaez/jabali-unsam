import {
  collection, doc, getCountFromServer, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { db } from './app';
import type { Player } from './player';
import { schoolTag } from '../logic/unsam';

export interface ScoreRow { uid: string; nickname: string; best: number; level: number; tag?: string }

/** Keeps only the player's best run. Returns the stored best and whether this run beat it. */
export async function submitScore(p: Player, score: number, level: number) {
  const ref = doc(db!, 'scores', p.uid);
  const prev = await getDoc(ref);
  const best = prev.exists() ? (prev.data().best as number) : -1;
  if (score <= best) return { best, record: false };
  const tag = schoolTag(p.school);
  await setDoc(ref, { nickname: p.nickname, best: score, level, updatedAt: serverTimestamp(), ...(tag ? { tag } : {}) });
  return { best: score, record: true };
}

export async function topScores(n = 10): Promise<ScoreRow[]> {
  const snap = await getDocs(query(collection(db!, 'scores'), orderBy('best', 'desc'), limit(n)));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ScoreRow, 'uid'>) }));
}

export async function myRank(uid: string): Promise<ScoreRow & { rank: number } | null> {
  const mine = await getDoc(doc(db!, 'scores', uid));
  if (!mine.exists()) return null;
  const row = { uid, ...(mine.data() as Omit<ScoreRow, 'uid'>) };
  const better = await getCountFromServer(query(collection(db!, 'scores'), where('best', '>', row.best)));
  return { ...row, rank: better.data().count + 1 };
}

/** stats/{day}: the day in Argentina (UTC-3) as days since 1970, same as isToday in firestore.rules. */
export const statsDay = (ms = Date.now()) => String(Math.floor((ms - 3 * 3600_000) / 86_400_000));

/** Counts a finished game for the admin panel (no personal data). Never throws: offline it just isn't counted. */
export function countPlay(signedIn: boolean) {
  setDoc(doc(db!, 'stats', statsDay()), { [signedIn ? 'member' : 'guest']: increment(1) }, { merge: true }).catch(() => {});
}
