import {
  collection, doc, getCountFromServer, getDoc, getDocs, getDocsFromServer, increment, limit, orderBy, query, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { db } from './app';
import type { Player } from './player';
import { argentinaDay } from '../logic/daily';
import { forgetGuestScore, readGuestScore } from '../logic/guestScore';
import { rankingTags, type School } from '../logic/unsam';

export interface ScoreRow { uid: string; nickname: string; best: number; level: number; tag?: School; career?: string }

/** Keeps only the player's best run. Returns the stored best and whether this run beat it. */
export async function submitScore(p: Player, score: number, level: number) {
  const ref = doc(db!, 'scores', p.uid);
  const prev = await getDoc(ref);
  const best = prev.exists() ? (prev.data().best as number) : -1;
  if (score <= best) return { best, record: false };
  const tags = p.school && p.career ? rankingTags({ school: p.school, career: p.career }) : {};
  await setDoc(ref, { nickname: p.nickname, best: score, level, updatedAt: serverTimestamp(), ...tags });
  forgetRecentScores();
  return { best: score, record: true };
}

/** A day's ranking of the daily challenge: daily/{day}/scores/{uid}, each player's best run of that day. */
const daily = (day: number) => collection(db!, 'daily', String(day), 'scores');

/** Like submitScore, for a run of the daily challenge. Null if its day is over: yesterday's ranking is closed. */
export async function submitDaily(p: Player, day: number, score: number, level: number) {
  if (day !== argentinaDay()) return null;
  const ref = doc(daily(day), p.uid);
  const prev = await getDoc(ref);
  const best = prev.exists() ? (prev.data().best as number) : -1;
  if (score <= best) return { best, record: false };
  await setDoc(ref, { nickname: p.nickname, best: score, level, updatedAt: serverTimestamp() });
  return { best: score, record: true };
}

/** Today's ranking of the daily challenge, best first. */
export async function dailyScores(): Promise<ScoreRow[]> {
  const snap = await getDocsFromServer(query(daily(argentinaDay()), orderBy('best', 'desc')));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ScoreRow, 'uid'>) }));
}

let uploading: Promise<{ score: number; level: number; best: number; record: boolean } | null> | null = null;

/**
 * Uploads the best run the player made as a guest on this device (src/logic/guestScore.ts), once they have a nickname.
 * Resolves with what was saved, or null if there was nothing to save. Only one upload at a time: the menu and the game
 * over can both ask right after a login. Kept on a failure (offline), to try again on the next login.
 */
export function saveGuestScore(p: Player) {
  const kept = readGuestScore();
  if (!p.nickname || !kept) return Promise.resolve(null);
  return (uploading ??= submitScore(p, kept.best, kept.level)
    .then((r) => {
      forgetGuestScore();
      return { score: kept.best, level: kept.level, ...r };
    })
    .finally(() => { uploading = null; }));
}

export async function topScores(n = 10): Promise<ScoreRow[]> {
  const snap = await getDocs(query(collection(db!, 'scores'), orderBy('best', 'desc'), limit(n)));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ScoreRow, 'uid'>) }));
}

/**
 * Every player's best run, for the ranking and the copa. From the server: without connection getDocs gives an empty list
 * instead of failing, and the game would say nobody has played.
 */
export async function allScores(): Promise<ScoreRow[]> {
  const snap = await getDocsFromServer(collection(db!, 'scores'));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ScoreRow, 'uid'>) }));
}

let recent: { rows: Promise<ScoreRow[]>; at: number } | null = null;
/** Call it when this player's score or tags change, so the menu's copa line is read again. */
export const forgetRecentScores = () => { recent = null; };
/** allScores, at most every 10 minutes: the menu shows on every game and each read of a score is billed. */
export function recentScores() {
  if (!recent || Date.now() - recent.at > 600_000) {
    const mine = { rows: allScores(), at: Date.now() };
    recent = mine;
    mine.rows.catch(() => { if (recent === mine) recent = null; }); // offline: try again next time
  }
  return recent.rows;
}

/** The id of today's stats/{day} and daily/{day}. */
export const statsDay = () => String(argentinaDay());

/**
 * The counters of stats/{day} (see firestore.rules): games played, the save-your-score invitation's funnel, challenge
 * links sent (share) and visits that came from one (challenged).
 */
export type Stat = 'guest' | 'member' | 'invite' | 'inviteTap' | 'inviteSaved' | 'share' | 'challenged';

/** Adds 1 to a counter for the admin panel (no personal data). Never throws: offline it just isn't counted. */
export function countStat(stat: Stat) {
  setDoc(doc(db!, 'stats', statsDay()), { [stat]: increment(1) }, { merge: true }).catch(() => {});
}

/** The place a score would take in the ranking, or in a day's challenge (1 = first). One read per 1000 scores. */
export async function rankFor(score: number, day?: number) {
  const scores = day === undefined ? collection(db!, 'scores') : daily(day);
  return (await getCountFromServer(query(scores, where('best', '>', score)))).data().count + 1;
}
