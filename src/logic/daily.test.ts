import { describe, expect, it } from 'vitest';
import { argentinaDay, dailyZones } from './daily';
import { seeded } from './rng';
import { leaveZone, newGame, step, type GameState } from './rules';
import { STEP } from '../config';

/** What a player finds in the first zones, having played (and so used up randomness) their own way. */
function zones(day: number, played: number) {
  const game: { s?: GameState } = {}; // none yet while its first zone is set up
  const zone = dailyZones(day, () => game.s?.level ?? 1), play = seeded(played);
  const s = (game.s = newGame(zone));
  const seen = [];
  for (let i = 0; i < 3; i++) {
    seen.push({ level: s.level, exit: s.exit, enemies: s.enemies.map((e) => [e.kind, e.x, e.y]) });
    for (let t = 0; t < played % 7; t += STEP) step(s, { x: 0, y: 0 }, STEP, play, zone);
    Object.assign(s, { cleared: true, over: false });
    Object.assign(s.guard, { x: 7.5, y: 6, stun: 0 });
    leaveZone(s, zone);
  }
  return seen;
}

describe('daily challenge', () => {
  it('sets up the same zones for everybody, however each one plays', () => {
    expect(zones(20_000, 2)).toEqual(zones(20_000, 5));
  });
  it('changes from one day to the next', () => {
    expect(zones(20_000, 2)).not.toEqual(zones(20_001, 2));
  });
  it('changes day at midnight in Argentina', () => {
    const midnight = Date.UTC(2026, 11, 2, 3); // 0:00 in Buenos Aires
    expect(argentinaDay(midnight) - argentinaDay(midnight - 1)).toBe(1);
  });
});
