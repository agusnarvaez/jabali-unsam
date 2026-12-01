import { describe, expect, it } from 'vitest';
import {
  CATCH_POINTS, CHARGE_WINDUP, DIVE_TIME, LAND_TIME, CLOCK_START, COMBO_MAX, GUARD_SPEED, LIVES, MATE_SECONDS, POWERUP_EVERY,
  POWERUP_TTL, ROWS, SCORE_CAP_FACTOR, SPAWN_MIN_DISTANCE, STEP, TRAPS, RUN_OVER_STUN, VEHICLES,
} from '../config';
import { BOUNDS, OPPOSITE, clearance, dist, edgeSpot, gap, inBounds, onMainGround, type Obstacle } from './board';
import { seeded } from './rng';
import { CAMPUS } from '../story';
import { doorSpot, dropTrap, leaveZone, makeEnemy, newGame, step, tackle, trapsLeft, type GameEvent, type GameState } from './rules';

const rng = () => seeded(42);
/** A level-1 game on an empty board (no zone obstacles), guard in the middle, so each test sets up its own scene. */
function game(r: ReturnType<typeof seeded>): GameState {
  const s = newGame(r);
  s.obstacles = [];
  Object.assign(s.guard, { x: 7.5, y: 6.5 });
  return s;
}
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
/** An enemy just ahead of the guard (he faces right at the start), within one dive. */
const ahead = (s: GameState, id: number, d = 1.2) => makeEnemy(id, 'jabali', { x: s.guard.x + d, y: s.guard.y });
/** Dives and lets the flight play out; returns every event. */
function dive(s: GameState, r = rng(), seconds = DIVE_TIME + 0.05): GameEvent[] {
  return [...tackle(s), ...run(s, seconds, NONE, r)];
}
const freeze = (s: GameState) => s.enemies.forEach((e) => (e.timer = Infinity)); // walkers keep heading, never turn

describe('newGame', () => {
  it('starts level 1 with 1 jabalí, full lives, clock and traps', () => {
    const s = game(rng());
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
    const s = game(rng());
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
    const s = game(rng());
    s.enemies = [];
    run(s, 0.5, { x: 1, y: 1 });
    expect(Math.hypot(s.guard.vx, s.guard.vy)).toBeCloseTo(GUARD_SPEED);
    expect(s.guard.face.x).toBeCloseTo(Math.SQRT1_2);
    run(s, 0.3, { x: 0, y: -1 });
    expect(s.guard.side).toBe(1); // straight up keeps the side he was looking
    run(s, 0.3, { x: -1, y: -1 });
    expect(s.guard.side).toBe(-1);
  });

  it('stays inside the board and out of the HUD', () => {
    const s = game(rng());
    s.enemies = [];
    for (const input of [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]) {
      run(s, 5, input);
      expect(inBounds(s.guard)).toBe(true);
    }
    expect(s.guard.y).toBe(BOUNDS.maxY);
  });
});

describe('tackling', () => {
  it('diving into an animal catches it: +points, +2 s capped; just touching does not', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [makeEnemy(0, 'jabali', { x: s.guard.x, y: s.guard.y })]; // right on top of him
    keepLevelAlive(s);
    s.enemies.forEach((e) => (e.mode = 'tired'));
    expect(types(step(s, NONE, STEP, r))).not.toContain('catch');
    s.enemies[0] = ahead(s, 0);
    s.clock = 100;
    const ev = dive(s, r);
    expect(ev[0]).toEqual({ type: 'dive' });
    expect(ev).toContainEqual(expect.objectContaining({ type: 'catch', by: 'tackle', points: CATCH_POINTS }));
    expect(s.score).toBe(CATCH_POINTS);
    expect(s.clock).toBeGreaterThan(101);
  });

  it('flies the way he was walking, ~2.5 cells', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [];
    run(s, 0.3, { x: 0, y: -1 }, r); // walking up
    const y = s.guard.y;
    dive(s, r, DIVE_TIME + LAND_TIME);
    expect(y - s.guard.y).toBeGreaterThan(2.3);
    expect(y - s.guard.y).toBeLessThan(3.5); // lands, short slide
    expect(Math.abs(s.guard.x - 7.5)).toBeLessThan(0.01);
  });

  it('a miss leaves him face down for a moment: no walking, no diving', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [makeEnemy(0, 'jabali', { x: s.guard.x - 1.2, y: s.guard.y })]; // behind him
    keepLevelAlive(s);
    expect(types(dive(s, r))).toEqual(['dive', 'landed']);
    expect(tackle(s)).toEqual([]);
    const x = s.guard.x;
    run(s, LAND_TIME * 0.5, { x: -1, y: 0 }, r);
    expect(s.guard.x).toBeGreaterThanOrEqual(x); // still on the ground (sliding, not walking back)
    run(s, LAND_TIME, NONE, r);
    expect(tackle(s)).toEqual([{ type: 'dive' }]);
  });

  it('catching the last one clears the zone; walking out leads to the next: N jabalíes + N/3 ratas, traps back', () => {
    const r = rng();
    const s = game(r);
    s.level = 5;
    s.enemies = [];
    dropTrap(s);
    s.guard.crouch = 0;
    s.enemies = [ahead(s, 0, 0.5)];
    expect(dive(s, r, STEP)).toContainEqual({ type: 'zoneCleared', side: s.exit });
    expect(s.cleared).toBe(true);
    expect(leaveZone(s, r)).toEqual([{ type: 'levelUp', level: 6 }]);
    expect(s.enemies.filter((e) => e.kind === 'jabali')).toHaveLength(6);
    expect(s.enemies.filter((e) => e.kind === 'rata')).toHaveLength(2);
    expect(trapsLeft(s)).toBe(TRAPS);
  });

  it('chained catches multiply points up to the max combo, then reset after the window', () => {
    const r = rng();
    const s = game(r);
    const pts: number[] = [];
    const catchOne = (id: number) => {
      Object.assign(s.guard, { x: 7.5, y: 6.5, dive: 0, land: 0 });
      s.enemies = [ahead(s, id, 0.5)];
      keepLevelAlive(s);
      return dive(s, r, STEP).flatMap((e) => (e.type === 'catch' ? [e] : []));
    };
    for (let i = 0; i < 5; i++) pts.push(...catchOne(i).map((e) => e.points));
    expect(pts).toEqual([1, 2, 3, 4, 4].map((c) => c * CATCH_POINTS));
    s.lastCatchAt = s.time - 10;
    expect(catchOne(9)).toEqual([expect.objectContaining({ points: CATCH_POINTS, combo: 1 })]);
    expect(COMBO_MAX).toBe(4);
  });
});

describe('traps', () => {
  it('crouches to drop one in front, not on top of another, max 3', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [];
    expect(dropTrap(s)[0]).toMatchObject({ type: 'trapPlaced', trap: { x: s.guard.x + 0.9, y: s.guard.y } });
    const x = s.guard.x;
    run(s, 0.2, { x: 1, y: 0 });
    expect(s.guard.x).toBe(x); // crouching: can't walk
    run(s, 0.3);
    expect(dropTrap(s)).toEqual([]); // same spot
    run(s, 0.8, { x: 0, y: 1 });
    dropTrap(s);
    run(s, 0.8, { x: 0, y: 1 });
    dropTrap(s);
    expect(trapsLeft(s)).toBe(0);
    run(s, 0.8, { x: 0, y: 1 });
    expect(dropTrap(s)).toEqual([]);
  });

  it('catches an enemy that walks in, and then that trap is spent for the level', () => {
    const r = rng();
    const s = game(r);
    s.guard = { ...s.guard, x: 2, y: 6.5 };
    s.enemies = [{ ...makeEnemy(0, 'jabali', { x: 8, y: 6.5 }), heading: { x: -1, y: 0 } }];
    keepLevelAlive(s);
    freeze(s);
    s.enemies[1].mode = 'tired'; // the parked one stays put
    s.enemies[1].timer = Infinity;
    dropTrap(s); // at x = 2.9
    s.guard.x = BOUNDS.minX; // step back, out of the flee radius
    s.guard.y = BOUNDS.minY;
    const ev = run(s, 5, NONE, r);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'catch', by: 'trap' }));
    expect(trapsLeft(s)).toBe(TRAPS - 1);
  });
});

describe('animals', () => {
  it('always stay on the board', () => {
    const r = rng();
    const s = game(r);
    s.guard.x = -100; // out of the way so nobody gets caught
    s.enemies = Array.from({ length: 12 }, (_, id) => makeEnemy(id, id % 3 ? 'jabali' : 'rata', { x: 1 + id, y: 2 + (id % 9) }));
    const out: unknown[] = []; // one expect at the end: one per step and body was most of the test's time
    for (let i = 0; i < 3000; i++) {
      step(s, NONE, STEP, r);
      for (const e of s.enemies) if (!inBounds(e)) out.push({ i, id: e.id, x: e.x, y: e.y });
    }
    expect(out).toEqual([]);
  });

  it('jabalíes run away from a guard that comes close', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [makeEnemy(0, 'jabali', { x: 7.5 + 2, y: 6.5 })];
    run(s, 0.3, NONE, r);
    expect(s.enemies[0].mode).toBe('flee');
    expect(dist(s.enemies[0], s.guard)).toBeGreaterThan(2);
  });

  it('each one has its own pace, and they stop to graze now and then', () => {
    const paces = Array.from({ length: 20 }, (_, seed) => newGame(seeded(seed)).enemies[0].pace);
    expect(new Set(paces).size).toBe(20);
    expect(paces.every((p) => p >= 0.85 && p <= 1.15)).toBe(true);

    const r = rng();
    const s = game(r);
    s.guard.x = -100; // far away: just wandering
    s.enemies = Array.from({ length: 8 }, (_, id) => makeEnemy(id, 'jabali', { x: 1 + id * 1.5, y: 6 }));
    const grazed = new Set<number>();
    for (let t = 0; t < 10; t += STEP) {
      step(s, NONE, STEP, r);
      s.enemies.filter((e) => e.mode === 'graze').forEach((e) => {
        grazed.add(e.id);
        expect(Math.hypot(e.vx, e.vy)).toBeLessThan(3); // slowing down to a stop
      });
    }
    expect(grazed.size).toBeGreaterThanOrEqual(6);
  });

  it('a cornered jabalí winds up, charges, knocks the guard down (a heart), then is tired', () => {
    const r = rng();
    const s = game(r);
    s.guard = { ...s.guard, x: BOUNDS.maxX - 1.5, y: 6.5 };
    s.enemies = [makeEnemy(0, 'jabali', { x: BOUNDS.maxX, y: 6.5 })];
    keepLevelAlive(s);
    s.enemies[1].x = BOUNDS.minX; // park the extra one on the other side
    const ev = run(s, CHARGE_WINDUP + 0.4, NONE, r);
    expect(types(ev)).toContain('windup');
    expect(types(ev)).toContain('guardHit');
    expect(types(ev)).not.toContain('catch');
    expect(s.guard.stun).toBeGreaterThan(0);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.enemies[0].mode).toBe('tired');
  });

  it('a charge goes through an invulnerable guard (dev key V)', () => {
    const r = rng();
    const s = game(r);
    s.invulnerable = true;
    s.guard = { ...s.guard, x: BOUNDS.maxX - 1.5, y: 6.5 };
    s.enemies = [makeEnemy(0, 'jabali', { x: BOUNDS.maxX, y: 6.5 })];
    keepLevelAlive(s);
    s.enemies[1].x = BOUNDS.minX;
    expect(types(run(s, CHARGE_WINDUP + 0.4, NONE, r))).not.toContain('guardHit');
    expect(s.guard.stun).toBe(0);
    expect(s.lives).toBe(LIVES);
  });
});

describe('clock and lives', () => {
  it('loses a life when the clock runs out, then game over', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [];
    const lives = (ev: GameEvent[]) => types(ev).filter((t) => t === 'lifeLost' || t === 'gameOver');
    expect(lives(run(s, CLOCK_START, NONE, r))).toEqual(['lifeLost']);
    expect(s.lives).toBe(LIVES - 1);
    run(s, CLOCK_START, NONE, r);
    expect(lives(run(s, CLOCK_START, NONE, r))).toEqual(['gameOver']);
    expect(s.over).toBe(true);
    expect(step(s, NONE, STEP, r)).toEqual([]);
  });

  it('every hit costs a heart and the last one ends the game, but not while he is still down', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [];
    const charge = () => {
      s.enemies = [{ ...makeEnemy(0, 'jabali', { x: s.guard.x + 0.3, y: s.guard.y }), mode: 'charge', timer: 1 }];
      return types(step(s, NONE, STEP, r));
    };
    expect(charge()).toContain('guardHit');
    expect(charge()).not.toContain('guardHit'); // still knocked down
    for (let i = 1; i < LIVES; i++) {
      s.guard.stun = 0;
      expect(charge()).toContain('guardHit');
    }
    expect(s.lives).toBe(0);
    expect(s.over).toBe(true);
  });
});

describe('power-ups', () => {
  it('appear periodically, expire, and mate adds time', () => {
    const r = rng();
    const s = game(r);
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

  it('credencial re-arms a spent trap, never more than the level has; a new level brings them all back', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [];
    keepLevelAlive(s, 0);
    const credencial = () => { s.powerUp = { kind: 'credencial', x: s.guard.x, y: s.guard.y, ttl: 10 }; step(s, NONE, STEP, r); };
    credencial();
    expect(trapsLeft(s)).toBe(TRAPS); // nothing spent: nothing to give
    s.traps[0].used = s.traps[1].used = true;
    credencial();
    expect(trapsLeft(s)).toBe(TRAPS - 1);
    expect(s.traps).toHaveLength(TRAPS);
    Object.assign(s.enemies[0], { x: s.guard.x + 0.5, y: s.guard.y });
    dive(s, r, STEP); // catches the only jabalí
    leaveZone(s, r); // on to level 2
    expect(trapsLeft(s)).toBe(TRAPS);
  });
});

describe('score plausibility (mirrors firestore.rules)', () => {
  it('a perfect player (always max combo) stays under SCORE_CAP_FACTOR * level * (level + 1)', () => {
    const r = rng();
    const s = game(r);
    while (s.level < 60) {
      const e = s.enemies.find((x) => !x.caught)!;
      Object.assign(s.guard, { x: e.x - 0.5, y: e.y, face: { x: 1, y: 0 }, stun: 0, dive: 0, land: 0, crouch: 0 });
      dive(s, r, STEP);
      leaveZone(s, r);
      expect(s.score).toBeLessThan(SCORE_CAP_FACTOR * s.level * (s.level + 1));
      expect(s.score % 20).toBe(0);
    }
  });
});

describe('obstacles', () => {
  const tree: Obstacle = { kind: 'circle', x: 10, y: 6.5, r: 0.8 };
  const kiosk: Obstacle = { kind: 'rect', x: 4, y: 3, w: 2, h: 1.5 };

  it('nobody walks through them: the guard slides along, animals bounce off', () => {
    const r = rng();
    const s = game(r);
    s.obstacles = [tree, kiosk];
    s.enemies = Array.from({ length: 10 }, (_, id) => makeEnemy(id, id % 3 ? 'jabali' : 'rata', { x: 1 + id * 1.3, y: 9 }));
    keepLevelAlive(s, 50);
    Object.assign(s.guard, { x: 7.5, y: 6.5 });
    let closest = Infinity;
    for (let t = 0; t < 30; t += STEP) {
      step(s, { x: Math.cos(t), y: Math.sin(t * 0.7) }, STEP, r); // wander around everywhere
      for (const b of [s.guard, ...s.enemies]) for (const o of s.obstacles) closest = Math.min(closest, gap(o, b));
    }
    expect(closest).toBeGreaterThan(0.3);
  });

  it('the guard walking into a tree stops at its edge', () => {
    const r = rng();
    const s = game(r);
    s.obstacles = [tree];
    s.enemies = [];
    Object.assign(s.guard, { x: 7, y: 6.5 });
    run(s, 2, { x: 1, y: 0 }, r);
    expect(s.guard.x).toBeCloseTo(tree.x - 0.8 - 0.35, 1);
  });

  it('a jabalí backed against one charges, like against a wall', () => {
    const r = rng();
    const s = game(r);
    s.obstacles = [tree];
    s.enemies = [makeEnemy(0, 'jabali', { x: tree.x - 1.2, y: tree.y })];
    keepLevelAlive(s);
    s.enemies[1].x = BOUNDS.minX;
    Object.assign(s.guard, { x: tree.x - 3, y: tree.y });
    expect(types(run(s, 0.3, NONE, r))).toContain('windup');
  });

  it('an arena keeps everyone inside its ellipse', () => {
    const r = rng();
    const s = game(r);
    const ring: Obstacle = { kind: 'arena', x: 7.5, y: 6.5, a: 6, b: 4 };
    s.obstacles = [ring];
    s.enemies = Array.from({ length: 6 }, (_, id) => makeEnemy(id, id % 2 ? 'rata' : 'jabali', { x: 5 + id, y: 6 }));
    keepLevelAlive(s, 50);
    s.enemies.at(-1)!.x = 7.5;
    let closest = Infinity;
    for (let t = 0; t < 20; t += STEP) {
      step(s, { x: Math.cos(t * 0.5), y: Math.sin(t * 0.3) }, STEP, r);
      for (const b of [s.guard, ...s.enemies]) closest = Math.min(closest, gap(ring, b));
    }
    expect(closest).toBeGreaterThan(0.2);
  });

  it('sliding along an arena never makes anyone jump (Tornavía: the guard hopped past trees and got stuck at the edge)', () => {
    const s = newGame(rng());
    s.enemies = [];
    const g = s.guard;
    // ponytail: 1-unit grid; each 1.5 s walk sweeps ~6.75 units, so every edge still gets slid along.
    // A 0.5 grid took ~5 s under the full suite and tripped Vitest's timeout.
    for (let x = 0.5; x < 15; x += 1)
      for (let y = 1.5; y < 12; y += 1)
        for (let a = 0; a < 8; a++) {
          Object.assign(g, { x, y, vx: 0, vy: 0, stun: 0, dive: 0, land: 0, crouch: 0 });
          if (clearance(g, s.obstacles) < 0) continue;
          const dir = { x: Math.cos((a * Math.PI) / 4), y: Math.sin((a * Math.PI) / 4) };
          for (let t = 0; t < 1.5; t += STEP) {
            const from = { x: g.x, y: g.y };
            step(s, dir, STEP, rng());
            const moved = dist(from, g);
            const limit = GUARD_SPEED * STEP * 2; // walking speed, give or take a slide
            if (moved >= limit) expect(moved, `from (${x}, ${y}) heading ${a * 45}°`).toBeLessThan(limit); // expect only on a miss: one per step was most of the cost
          }
        }
  });

  it('traps cannot go inside one', () => {
    const r = rng();
    const s = game(r);
    s.obstacles = [{ kind: 'circle', x: s.guard.x + 1.2, y: s.guard.y, r: 0.5 }];
    s.enemies = [];
    expect(dropTrap(s)).toEqual([]);
  });
});

describe('drawn zones', () => {
  it('nobody starts inside an obstacle (every drawn zone, plus the first extra-time loop)', () => {
    const bad: unknown[] = [];
    for (let level = 1; level <= 15; level++)
      for (let seed = 0; seed < 12; seed++) {
        const r = seeded(seed);
        const s = newGame(r);
        if (level > 1) { // finish level - 1 by tackling the only one left
          s.level = level - 1;
          s.enemies = [makeEnemy(0, 'jabali', { x: s.guard.x + 0.5, y: s.guard.y })];
          Object.assign(s.guard, { face: { x: 1, y: 0 } });
          dive(s, r, STEP);
          leaveZone(s, r);
          expect(s.level).toBe(level);
        }
        expect(s.obstacles.length).toBeGreaterThan(0);
        for (const b of [s.guard, ...s.enemies]) {
          if (Math.min(...s.obstacles.map((o) => gap(o, b))) <= 0.2) bad.push({ level, seed, x: b.x, y: b.y, why: 'inside' });
          if (!onMainGround(b, s.obstacles)) bad.push({ level, seed, x: b.x, y: b.y, why: 'walled-off nook' });
        }
      }
    expect(bad).toEqual([]);
  });

  it('nooks walled off by the drawing are not main ground; the ways in and out are', () => {
    const tda = CAMPUS.find((z) => z.name === 'TDA y TICA')!.obstacles;
    expect(clearance({ x: 3.2, y: 3.6 }, tda)).toBeGreaterThan(0.2); // free, but boxed in by a planter, a lamp and bollards
    expect(onMainGround({ x: 3.2, y: 3.6 }, tda)).toBe(false);
    const tornavia = CAMPUS[0].obstacles; // the ring hugs the grass: no room on the roof behind the bushes at its edge
    for (const p of [{ x: 4.71, y: 11.55 }, { x: 10.7, y: 11.4 }, { x: 12.86, y: 10.7 }]) expect(clearance(p, tornavia)).toBeLessThan(0);
    for (const [i, zone] of CAMPUS.entries()) {
      const s = newGame(seeded(i));
      s.level = i + 1;
      s.obstacles = zone.obstacles;
      for (const side of ['left', 'right', 'up', 'down'] as const) {
        const door = doorSpot(s, side);
        if (door) expect(onMainGround(door, s.obstacles)).toBe(true);
      }
    }
  });
});

describe('walking across the campus', () => {
  it('every zone has an open exit toward the next one and a way in from the previous', () => {
    for (let level = 1; level <= CAMPUS.length; level++) {
      const s = newGame(seeded(level));
      s.level = level - 1 || 1;
      s.enemies = [];
      if (level > 1) {
        s.cleared = true;
        leaveZone(s, seeded(level));
      }
      expect(edgeSpot(s.exit, s.obstacles)).not.toBeNull();
      if (level > 1) for (const o of s.obstacles) expect(gap(o, s.guard)).toBeGreaterThan(0.2); // came in on free ground
    }
  });

  it('zones with a drawn path are entered and left on it', () => {
    for (let level = 1; level <= CAMPUS.length; level++) {
      const { entry, exit } = CAMPUS[level - 1];
      if (!entry && !exit) continue;
      const s = newGame(seeded(level)); // level 1: the game starts there
      if (level > 1) {
        s.level = level - 1;
        s.enemies = [];
        s.cleared = true;
        leaveZone(s, seeded(level));
      }
      const along = (side: string, p: { x: number; y: number }) => (side === 'up' || side === 'down' ? p.x : p.y);
      if (entry) expect(Math.abs(along(entry.side, s.guard) - entry.at)).toBeLessThan(0.5);
      if (exit) {
        expect(s.exit).toBe(exit.side);
        expect(Math.abs(along(exit.side, doorSpot(s, exit.side)!) - exit.at)).toBeLessThan(0.5);
      }
    }
  });

  it('the clock stops once the zone is clear; reaching the exit edge enters the next zone from the opposite side', () => {
    const r = rng();
    const s = game(r);
    s.enemies = [ahead(s, 0, 0.5)];
    dive(s, r, STEP);
    expect(s.cleared).toBe(true);
    const clock = s.clock;
    run(s, 2, NONE, r);
    expect(s.clock).toBe(clock);
    const exit = s.exit;
    const dir = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } }[exit];
    let ev: GameEvent[] = []; // empty board: walk straight to that edge
    for (let t = 0; t < 8 && !ev.length; t += STEP) ev = step(s, dir, STEP, r).filter((e) => e.type === 'levelUp');
    expect(ev).toEqual([{ type: 'levelUp', level: 2 }]);
    expect(s.cleared).toBe(false);
    const door = edgeSpot(OPPOSITE[exit], s.obstacles)!;
    expect(dist(s.guard, door)).toBeLessThan(1.5);
  });
});

describe('vehicles', () => {
  const onTracks = (r: ReturnType<typeof seeded>) => {
    const s = game(r);
    s.enemies = [];
    keepLevelAlive(s, 50);
    s.lanes = [{ kind: 'train', y: 9 }];
    s.nextVehicle = 0;
    return s;
  };

  it('a train warns first, then crosses the whole zone and leaves', () => {
    const r = rng();
    const s = onTracks(r);
    s.guard.y = 3;
    expect(types(step(s, NONE, STEP, r))).toContain('vehicleWarn');
    const x = s.vehicle!.x;
    run(s, VEHICLES.train.warn * 0.9, NONE, r);
    expect(s.vehicle!.x).toBe(x); // still waiting
    run(s, 4, NONE, r);
    expect(s.vehicle).toBeNull();
    expect(s.nextVehicle).toBeGreaterThan(0);
  });

  it('it knocks down a guard standing on its lane and pushes him off it', () => {
    const r = rng();
    const s = onTracks(r);
    s.guard.y = 9;
    const ev = run(s, 4, NONE, r);
    expect(types(ev)).toContain('runOver');
    expect(s.lives).toBe(LIVES - 1);
    expect(Math.abs(s.guard.y - 9)).toBeGreaterThan(0.9);
    expect(RUN_OVER_STUN).toBeGreaterThan(1);
  });

  it('animals get out of its way and nobody is left on the lane', () => {
    const r = rng();
    const s = onTracks(r);
    s.guard.y = 2;
    s.enemies.push(...[2, 5, 8, 11].map((x, i) => ({ ...makeEnemy(i + 1, 'jabali', { x, y: 9 }), mode: 'graze' as const, timer: 99 })));
    run(s, VEHICLES.train.warn + 0.1, NONE, r);
    for (let t = 0; t < 2; t += STEP) {
      step(s, NONE, STEP, r);
      const v = s.vehicle;
      if (!v) break;
      for (const e of s.enemies) if (Math.abs(e.x - v.x) < v.length / 2) expect(Math.abs(e.y - v.y)).toBeGreaterThan(0.6);
    }
  });

  it('a march comes down a street (up or down), knocks the guard aside and costs a heart', () => {
    const r = rng();
    const s = onTracks(r);
    s.lanes = [{ kind: 'march', x: 7 }];
    Object.assign(s.guard, { x: 7, y: 6 });
    expect(types(step(s, NONE, STEP, r))).toContain('vehicleWarn');
    const v = s.vehicle!;
    expect(v.vertical).toBe(true);
    expect(v.x).toBe(7);
    expect(v.y < 0 || v.y > ROWS).toBe(true); // starts off the board, at the top or the bottom
    const ev = run(s, VEHICLES.march.warn + 8, NONE, r);
    expect(types(ev)).toContain('runOver');
    expect(s.lives).toBe(LIVES - 1);
    expect(Math.abs(s.guard.x - 7)).toBeGreaterThan(0.9); // pushed off the street, sideways
  });
});
