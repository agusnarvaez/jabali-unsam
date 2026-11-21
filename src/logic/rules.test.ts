import { describe, expect, it } from 'vitest';
import { CATCH_POINTS, CLOCK_START, COLS, HUD_ROWS, LIVES, ROWS, SPAWN_MIN_DISTANCE, TICK_MS, TRAPS } from '../config';
import { distance, isValid } from './board';
import { seeded } from './rng';
import { dropTrap, moveGuard, newGame, tick, trapsLeft, type GameState } from './rules';

const rng = () => seeded(42);
const secondTicks = 1000 / TICK_MS;

/** Put every enemy far away and frozen-in-place-ish so a test controls the board. */
function onlyEnemyAt(s: GameState, x: number, y: number) {
  s.enemies = [{ id: 0, kind: 'jabali', x, y, facing: 'left', caught: false }];
}

describe('newGame', () => {
  it('starts level 1 with 1 jabalí, full lives, clock and traps', () => {
    const s = newGame(rng());
    expect(s.level).toBe(1);
    expect(s.enemies.map((e) => e.kind)).toEqual(['jabali']);
    expect(s.lives).toBe(LIVES);
    expect(s.clock).toBe(CLOCK_START);
    expect(trapsLeft(s)).toBe(TRAPS);
  });

  it('never spawns an enemy next to the guard', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = newGame(seeded(seed));
      expect(s.enemies.every((e) => distance(e, s.guard) >= SPAWN_MIN_DISTANCE)).toBe(true);
    }
  });
});

describe('guard', () => {
  it('stays inside the board and out of the HUD row', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [];
    for (let i = 0; i < 30; i++) moveGuard(s, 0, -1, r);
    expect(s.guard.y).toBe(HUD_ROWS);
    for (let i = 0; i < 30; i++) moveGuard(s, 1, 0, r);
    expect(s.guard.x).toBe(COLS - 1);
    for (let i = 0; i < 30; i++) moveGuard(s, 0, 1, r);
    expect(s.guard.y).toBe(ROWS - 1);
  });

  it('catches by walking onto an enemy: +points, +2s capped', () => {
    const r = rng();
    const s = newGame(r);
    s.level = 2; // keep the game going after the catch
    onlyEnemyAt(s, s.guard.x + 1, s.guard.y);
    s.enemies.push({ id: 1, kind: 'jabali', x: 0, y: 1, facing: 'left', caught: false });
    s.clock = 100;
    const ev = moveGuard(s, 1, 0, r);
    expect(ev).toEqual([expect.objectContaining({ type: 'catch', by: 'guard' })]);
    expect(s.score).toBe(CATCH_POINTS);
    expect(s.clock).toBe(102);
    s.clock = CLOCK_START;
    s.guard = { x: 1, y: 1, facing: 'left' };
    moveGuard(s, -1, 0, r);
    expect(s.clock).toBe(CLOCK_START);
  });
});

describe('traps', () => {
  it('places in the facing cell, max 3, not twice in the same cell', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies.forEach((e) => Object.assign(e, { x: 0, y: ROWS - 1 }));
    s.guard = { x: 7, y: 6, facing: 'right' };
    expect(dropTrap(s, r)[0]).toMatchObject({ type: 'trapPlaced', trap: { x: 8, y: 6 } });
    expect(dropTrap(s, r)).toEqual([]); // same cell
    s.guard.facing = 'left';
    dropTrap(s, r);
    moveGuard(s, 0, 1, r);
    dropTrap(s, r);
    expect(trapsLeft(s)).toBe(0);
    moveGuard(s, 0, 1, r);
    expect(dropTrap(s, r)).toEqual([]);
  });

  it('catches an enemy that walks in and returns to stock', () => {
    const r = rng();
    const s = newGame(r);
    s.level = 2;
    onlyEnemyAt(s, 8, 6);
    s.enemies.push({ id: 1, kind: 'jabali', x: 0, y: 1, facing: 'left', caught: false });
    s.guard = { x: 7, y: 6, facing: 'right' };
    const ev = dropTrap(s, r); // enemy already on the cell
    expect(ev.map((e) => e.type)).toEqual(['trapPlaced', 'catch']);
    expect(trapsLeft(s)).toBe(TRAPS);
  });
});

describe('enemies', () => {
  it('always stay on the board', () => {
    const r = rng();
    const s = newGame(r);
    s.level = 9;
    s.guard = { x: -10, y: -10, facing: 'right' }; // out of the way so nobody gets caught
    s.enemies = Array.from({ length: 12 }, (_, id) => ({
      id, kind: id % 3 ? 'jabali' : 'rata', x: id % COLS, y: 1 + (id % (ROWS - 1)), facing: 'left', caught: false,
    }));
    for (let i = 0; i < 500; i++) {
      tick(s, r);
      for (const e of s.enemies) expect(isValid(e)).toBe(true);
    }
  });

  it('level N spawns N jabalíes + N/3 ratas, traps back in stock', () => {
    const r = rng();
    const s = newGame(r);
    s.level = 5;
    dropTrap(s, r);
    onlyEnemyAt(s, s.guard.x + 1, s.guard.y);
    const ev = moveGuard(s, 1, 0, r);
    expect(ev.at(-1)).toEqual({ type: 'levelUp', level: 6 });
    expect(s.enemies.filter((e) => e.kind === 'jabali')).toHaveLength(6);
    expect(s.enemies.filter((e) => e.kind === 'rata')).toHaveLength(2);
    expect(trapsLeft(s)).toBe(TRAPS);
    expect(s.clock).toBe(CLOCK_START);
  });
});

describe('clock and lives', () => {
  it('loses a life when the clock runs out, then game over', () => {
    const r = rng();
    const s = newGame(r);
    s.guard = { x: -10, y: -10, facing: 'right' };
    const runOut = () => {
      const events = [];
      for (let i = 0; i < CLOCK_START * secondTicks; i++) events.push(...tick(s, r));
      return events.map((e) => e.type);
    };
    expect(runOut()).toEqual(['lifeLost']);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.clock).toBe(CLOCK_START);
    runOut();
    expect(runOut()).toEqual(['gameOver']);
    expect(s.over).toBe(true);
    expect(tick(s, r)).toEqual([]);
  });
});

describe('score plausibility (mirrors firestore.rules)', () => {
  it('a perfect player never exceeds 14 * level * (level + 1)', () => {
    const r = rng();
    const s = newGame(r);
    while (s.level < 60) {
      const e = s.enemies.find((x) => !x.caught)!;
      s.guard.x = e.x - 1 >= 0 ? e.x - 1 : e.x + 1;
      s.guard.y = e.y;
      moveGuard(s, e.x - s.guard.x, 0, r);
      expect(s.score).toBeLessThan(14 * s.level * (s.level + 1));
      expect(s.score % 20).toBe(0);
    }
  });
});
