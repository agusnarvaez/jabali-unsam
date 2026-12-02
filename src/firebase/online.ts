// What the scenes use from Firebase. The SDK (a third of all the code) downloads once the menu shows, not before; each of
// these waits for it, and rejects if it can't be downloaded. The next call tries again.
import type * as All from './all';
import { firebaseEnabled } from './config';
import type { Player } from './session';

export type { ScoreRow } from './scores';

const all = (): Promise<typeof All> => import('./all');

/** Downloads the SDK, which then looks for the player's session (see session.ts). */
export async function startOnline() {
  if (firebaseEnabled) await all();
}

export const openAuth = async () => (await all()).openAuth();
export const openAccount = async () => (await all()).openAccount();
export const openContribute = async () => (await all()).openContribute();

/** Never rejects: what can't be counted isn't. */
export const countStat = (stat: All.Stat) => void all().then((f) => f.countStat(stat), () => undefined);
export const rankFor = async (score: number, day?: number) => (await all()).rankFor(score, day);
export const submitScore = async (p: Player, score: number, level: number) => (await all()).submitScore(p, score, level);
export const submitDaily = async (p: Player, day: number, score: number, level: number) => (await all()).submitDaily(p, day, score, level);
export const awardSkins = async (p: Player, run: { best: number; level: number; daily?: boolean }) => (await all()).awardSkins(p, run);
export const saveGuestScore = async (p: Player) => (await all()).saveGuestScore(p);
export const allScores = async () => (await all()).allScores();
export const recentScores = async () => (await all()).recentScores();
export const dailyScores = async () => (await all()).dailyScores();
