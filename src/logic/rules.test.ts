import { describe, expect, it } from 'vitest';
import {
  CATCH_POINTS, CHARGE_WINDUP, CLOCK_START, COMBO_MAX, GUARD_SPEED, LIVES, MATE_SECONDS, MAX_TRAPS, POWERUP_EVERY,
  POWERUP_TTL, SCORE_CAP_FACTOR, SPAWN_MIN_DISTANCE, STEP, TRAPS,
} from '../config';
import { BOUNDS, dist, inBounds } from './board';
import { seeded } from './rng';
import { dropTrap, makeEnemy, newGame, step, trapsLeft, type GameEvent, type GameState } from './rules';

const rng = () => seeded(42);
const NONE = { x: 0, y: 0 };

/** Runs the simulation for `seconds` while holding `input`; returns every event. */
function run(s: GameState, seconds: number, input = NONE, r = rng()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...step(s, input, STEP, r));
  return events;
}
const types = (ev: GameEvent[]) => ev.map((e) => e.type);
/** Leaves one jabalí parked in the far corner so catching others does not end the level. */
const keepLevelAlive = (s: GameState, id = 99) => s.enemies.push({ ...makeEnemy(id, 'jabali', { x: BOUNDS.maxX, y: BOUNDS.maxY }), caught: false });
const freeze = (s: GameState) => s.enemies.forEach((e) => (e.timer = Infinity)); // walkers keep heading, never turn

describe('newGame', () => {
  it('starts level 1 with 1 jabalí, full lives, clock and traps', () => {
    const s = newGame(rng());
    expect(s.level).toBe(1);
    expect(s.enemies.map((e) => e.kind)).toEqual(['jabali']);
    expect(s.lives).toBe(LIVES);
    expect(s.clock).toBe(CLOCK_START);
    expect(trapsLeft(s)).toBe(TRAPS);
  });

  it('never spawns an enemy near the guard', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = newGame(seeded(seed));
      expect(s.enemies.every((e) => dist(e, s.guard) >= SPAWN_MIN_DISTANCE)).toBe(true);
    }
  });
});

describe('guard physics', () => {
  it('accelerates up to top speed, then glides to a stop', () => {
    const s = newGame(rng());
    s.enemies = [];
    run(s, 0.05, { x: 1, y: 0 });
    expect(s.guard.vx).toBeGreaterThan(0);
    expect(s.guard.vx).toBeLessThan(GUARD_SPEED); // not instant
    run(s, 0.5, { x: 1, y: 0 });
    expect(s.guard.vx).toBeCloseTo(GUARD_SPEED);
    const x = s.guard.x;
    run(s, 0.05);
    expect(s.guard.x).toBeGreaterThan(x); // inertia
    run(s, 1);
    expect(s.guard.vx).toBe(0);
  });

  it('moves diagonally at the same top speed', () => {
    const s = newGame(rng());
    s.enemies = [];
    run(s, 0.5, { x: 1, y: 1 });
    expect(Math.hypot(s.guard.vx, s.guard.vy)).toBeCloseTo(GUARD_SPEED);
    expect(s.guard.face.x).toBeCloseTo(Math.SQRT1_2);
  });

  it('stays inside the board and out of the HUD', () => {
    const s = newGame(rng());
    s.enemies = [];
    for (const input of [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]) {
      run(s, 5, input);
      expect(inBounds(s.guard)).toBe(true);
    }
    expect(s.guard.y).toBe(BOUNDS.maxY);
  });
});

describe('catching', () => {
  it('touching a walking enemy catches it: +points, +2 s capped', () => {
    const s = newGame(rng());
    s.enemies = [makeEnemy(0, 'jabali', { x: s.guard.x + 0.5, y: s.guard.y })];
    keepLevelAlive(s);
    s.clock = 100;
    const ev = step(s, NONE, STEP, rng());
    expect(ev).toEqual([expect.objectContaining({ type: 'catch', by: 'guard', points: CATCH_POINTS })]);
    expect(s.score).toBe(CATCH_POINTS);
    expect(s.clock).toBeCloseTo(102 - STEP);
  });

  it('catching the last one levels up: N jabalíes + N/3 ratas, traps back in stock', () => {
    const r = rng();
    const s = newGame(r);
    s.level = 5;
    dropTrap(s, r);
    s.enemies = [makeEnemy(0, 'jabali', { x: s.guard.x + 0.3, y: s.guard.y })];
    const ev = step(s, NONE, STEP, r);
    expect(ev.at(-1)).toEqual({ type: 'levelUp', level: 6 });
    expect(s.enemies.filter((e) => e.kind === 'jabali')).toHaveLength(6);
    expect(s.enemies.filter((e) => e.kind === 'rata')).toHaveLength(2);
    expect(trapsLeft(s)).toBe(TRAPS);
    expect(s.clock).toBeCloseTo(CLOCK_START, 1);
  });

  it('chained catches multiply points up to the max combo, then reset after the window', () => {
    const r = rng();
    const s = newGame(r);
    const pts: number[] = [];
    for (let i = 0; i < 5; i++) {
      s.enemies = [makeEnemy(i, 'jabali', { x: s.guard.x + 0.2, y: s.guard.y })];
      keepLevelAlive(s);
      pts.push(...step(s, NONE, STEP, r).flatMap((e) => (e.type === 'catch' ? [e.points] : [])));
    }
    expect(pts).toEqual([1, 2, 3, 4, 4].map((c) => c * CATCH_POINTS));
    s.lastCatchAt = s.time - 10;
    s.enemies = [makeEnemy(9, 'jabali', { x: s.guard.x + 0.2, y: s.guard.y })];
    keepLevelAlive(s);
    expect(step(s, NONE, STEP, r)).toEqual([expect.objectContaining({ points: CATCH_POINTS, combo: 1 })]);
    expect(COMBO_MAX).toBe(4);
  });
});

describe('traps', () => {
  it('drops in front of the guard, not on top of another, max 3', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [];
    expect(dropTrap(s, r)[0]).toMatchObject({ type: 'trapPlaced', trap: { x: s.guard.x + 0.9, y: s.guard.y } });
    expect(dropTrap(s, r)).toEqual([]); // same spot
    run(s, 0.4, { x: 0, y: 1 });
    dropTrap(s, r);
    run(s, 0.4, { x: 0, y: 1 });
    dropTrap(s, r);
    expect(trapsLeft(s)).toBe(0);
    run(s, 0.4, { x: 0, y: 1 });
    expect(dropTrap(s, r)).toEqual([]);
  });

  it('catches an enemy that walks in and returns to stock', () => {
    const r = rng();
    const s = newGame(r);
    s.guard = { ...s.guard, x: 2, y: 6.5 };
    s.enemies = [{ ...makeEnemy(0, 'jabali', { x: 8, y: 6.5 }), heading: { x: -1, y: 0 } }];
    keepLevelAlive(s);
    freeze(s);
    s.enemies[1].mode = 'tired'; // the parked one stays put
    s.enemies[1].timer = Infinity;
    dropTrap(s, r); // at x = 2.9
    s.guard.x = BOUNDS.minX; // step back, out of the flee radius
    s.guard.y = BOUNDS.minY;
    const ev = run(s, 5, NONE, r);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'catch', by: 'trap' }));
    expect(trapsLeft(s)).toBe(TRAPS);
  });
});

describe('animals', () => {
  it('always stay on the board', () => {
    const r = rng();
    const s = newGame(r);
    s.guard.x = -100; // out of the way so nobody gets caught
    s.enemies = Array.from({ length: 12 }, (_, id) => makeEnemy(id, id % 3 ? 'jabali' : 'rata', { x: 1 + id, y: 2 + (id % 9) }));
    for (let i = 0; i < 3000; i++) {
      step(s, NONE, STEP, r);
      for (const e of s.enemies) expect(inBounds(e)).toBe(true);
    }
  });

  it('jabalíes run away from a guard that comes close', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [makeEnemy(0, 'jabali', { x: 7.5 + 2, y: 6.5 })];
    run(s, 0.3, NONE, r);
    expect(s.enemies[0].mode).toBe('flee');
    expect(dist(s.enemies[0], s.guard)).toBeGreaterThan(2);
  });

  it('a cornered jabalí winds up, charges, knocks the guard down, then is tired', () => {
    const r = rng();
    const s = newGame(r);
    s.guard = { ...s.guard, x: BOUNDS.maxX - 1.5, y: 6.5 };
    s.enemies = [makeEnemy(0, 'jabali', { x: BOUNDS.maxX, y: 6.5 })];
    keepLevelAlive(s);
    s.enemies[1].x = BOUNDS.minX; // park the extra one on the other side
    const ev = run(s, CHARGE_WINDUP + 0.4, NONE, r);
    expect(types(ev)).toContain('windup');
    expect(types(ev)).toContain('guardHit');
    expect(types(ev)).not.toContain('catch');
    expect(s.guard.stun).toBeGreaterThan(0);
    expect(s.enemies[0].mode).toBe('tired');
  });
});

describe('clock and lives', () => {
  it('loses a life when the clock runs out, then game over', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [];
    const lives = (ev: GameEvent[]) => types(ev).filter((t) => t === 'lifeLost' || t === 'gameOver');
    expect(lives(run(s, CLOCK_START, NONE, r))).toEqual(['lifeLost']);
    expect(s.lives).toBe(LIVES - 1);
    run(s, CLOCK_START, NONE, r);
    expect(lives(run(s, CLOCK_START, NONE, r))).toEqual(['gameOver']);
    expect(s.over).toBe(true);
    expect(step(s, NONE, STEP, r)).toEqual([]);
  });
});

describe('power-ups', () => {
  it('appear periodically, expire, and mate adds time', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [];
    s.guard.x = -100;
    expect(types(run(s, POWERUP_EVERY + 0.1, NONE, r))).toContain('powerUpSpawned');
    expect(types(run(s, POWERUP_TTL + 0.1, NONE, r))).toContain('powerUpExpired');

    s.guard.x = 5;
    s.clock = 50;
    s.powerUp = { kind: 'mate', x: 5.3, y: s.guard.y, ttl: 10 };
    expect(step(s, NONE, STEP, r)).toEqual([{ type: 'powerUpTaken', kind: 'mate' }]);
    expect(s.clock).toBeCloseTo(50 + MATE_SECONDS - STEP);
  });

  it('credencial gives an extra trap up to the max, reset next level', () => {
    const r = rng();
    const s = newGame(r);
    s.enemies = [];
    keepLevelAlive(s, 0);
    for (let i = 0; i < MAX_TRAPS + 2; i++) {
      s.powerUp = { kind: 'credencial', x: s.guard.x, y: s.guard.y, ttl: 10 };
      step(s, NONE, STEP, r);
    }
    expect(s.traps).toHaveLength(MAX_TRAPS);
    Object.assign(s.enemies[0], { x: s.guard.x + 0.2, y: s.guard.y });
    step(s, NONE, STEP, r); // catches the only jabalí -> level 2
    expect(s.traps).toHaveLength(TRAPS);
  });
});

describe('score plausibility (mirrors firestore.rules)', () => {
  it('a perfect player (always max combo) stays under SCORE_CAP_FACTOR * level * (level + 1)', () => {
    const r = rng();
    const s = newGame(r);
    while (s.level < 60) {
      const e = s.enemies.find((x) => !x.caught)!;
      Object.assign(s.guard, { x: e.x, y: e.y, stun: 0 });
      e.mode = 'walk';
      step(s, NONE, STEP, r);
      expect(s.score).toBeLessThan(SCORE_CAP_FACTOR * s.level * (s.level + 1));
      expect(s.score % 20).toBe(0);
    }
  });
});
