// The daily challenge: everybody plays the same campus, a new one each day.
import { seeded, type Rng } from './rng';

/** The day in Argentina (UTC-3) as days since 1970, same as isToday in firestore.rules. */
export const argentinaDay = (ms = Date.now()) => Math.floor((ms - 3 * 3600_000) / 86_400_000);

/**
 * The randomness that sets up each zone: animals, where they start, exit. It starts over on every level from the day and
 * the level, because the randomness of the play itself runs differently for each player.
 */
export function dailyZones(day: number, level: () => number): Rng {
  let at = -1, rng: Rng = Math.random;
  return () => {
    if (level() !== at) {
      at = level();
      rng = seeded(day * 1000 + at);
    }
    return rng();
  };
}
