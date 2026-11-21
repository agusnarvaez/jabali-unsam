import {
  CATCH_BONUS_SECONDS, CATCH_POINTS, CLOCK_START, COMBO_MAX, COMBO_WINDOW_TICKS, FLEE_CHANCE, FLEE_RADIUS, LIVES,
  MATE_SECONDS, MAX_TRAPS, POWERUP_EVERY_TICKS, POWERUP_TTL_TICKS, RAT_JUMP, RAT_JUMP_EVERY, SPAWN_MIN_DISTANCE,
  TICK_MS, TRAPS, enemyStepEvery,
} from '../config';
import { around, distance, isValid, randomCell, same, type Cell } from './board';
import { pick, type Rng } from './rng';

export type Facing = 'left' | 'right';
export type EnemyKind = 'jabali' | 'rata';
export type PowerUpKind = 'mate' | 'credencial';

export interface Enemy extends Cell { id: number; kind: EnemyKind; facing: Facing; caught: boolean }
export interface Trap extends Cell { id: number; placed: boolean }
export interface PowerUp extends Cell { kind: PowerUpKind; ttl: number }

export type GameEvent =
  | { type: 'catch'; enemy: Enemy; by: 'guard' | 'trap'; points: number; combo: number }
  | { type: 'trapPlaced'; trap: Trap }
  | { type: 'powerUpSpawned'; powerUp: PowerUp }
  | { type: 'powerUpTaken'; kind: PowerUpKind }
  | { type: 'powerUpExpired' }
  | { type: 'lifeLost' }
  | { type: 'levelUp'; level: number }
  | { type: 'gameOver' };

export interface GameState {
  level: number;
  score: number;
  lives: number;
  clock: number; // seconds left
  tick: number;
  combo: number; // catches chained within COMBO_WINDOW_TICKS of each other
  lastCatchTick: number;
  guard: Cell & { facing: Facing };
  enemies: Enemy[];
  traps: Trap[];
  powerUp: PowerUp | null;
  over: boolean;
}

export function newGame(rng: Rng): GameState {
  const s: GameState = {
    level: 1, score: 0, lives: LIVES, clock: CLOCK_START, tick: 0, combo: 0, lastCatchTick: -Infinity,
    guard: { x: 7, y: 6, facing: 'right' }, enemies: [], traps: [], powerUp: null, over: false,
  };
  startLevel(s, rng);
  return s;
}

const cellAwayFromGuard = (s: GameState, rng: Rng, min: number) => {
  let c = randomCell(rng);
  while (distance(c, s.guard) < min) c = randomCell(rng);
  return c;
};

function startLevel(s: GameState, rng: Rng) {
  s.clock = CLOCK_START;
  s.combo = 0;
  s.powerUp = null;
  s.traps = Array.from({ length: TRAPS }, (_, id) => ({ id, x: 0, y: 0, placed: false }));
  const kinds: EnemyKind[] = [
    ...Array<EnemyKind>(s.level).fill('jabali'),
    ...Array<EnemyKind>(Math.floor(s.level / 3)).fill('rata'),
  ];
  s.enemies = kinds.map((kind, id) => ({ id, kind, ...cellAwayFromGuard(s, rng, SPAWN_MIN_DISTANCE), facing: 'left', caught: false }));
}

function stepTo(e: Enemy, to: Cell) {
  if (to.x !== e.x) e.facing = to.x > e.x ? 'right' : 'left';
  e.x = to.x;
  e.y = to.y;
}

/** Jabalíes near the guard usually step to the neighbour farthest from him; otherwise they wander. */
function enemyStep(s: GameState, e: Enemy, rng: Rng): Cell {
  const options = around(e, 1);
  if (e.kind === 'jabali' && distance(e, s.guard) <= FLEE_RADIUS && rng() < FLEE_CHANCE) {
    const far = Math.max(...options.map((c) => distance(c, s.guard)));
    return pick(rng, options.filter((c) => distance(c, s.guard) === far));
  }
  return pick(rng, options);
}

/** Catch every free enemy standing on the guard or on a placed trap. */
function resolveCatches(s: GameState, rng: Rng): GameEvent[] {
  const events: GameEvent[] = [];
  for (const e of s.enemies) {
    if (e.caught) continue;
    const trap = s.traps.find((t) => t.placed && same(t, e));
    const byGuard = same(s.guard, e);
    if (!byGuard && !trap) continue;
    e.caught = true;
    s.combo = s.tick - s.lastCatchTick <= COMBO_WINDOW_TICKS ? Math.min(COMBO_MAX, s.combo + 1) : 1;
    s.lastCatchTick = s.tick;
    const points = CATCH_POINTS * s.combo;
    s.score += points;
    s.clock = Math.min(CLOCK_START, s.clock + CATCH_BONUS_SECONDS);
    if (!byGuard && trap) trap.placed = false; // a used trap goes back to stock
    events.push({ type: 'catch', enemy: e, by: byGuard ? 'guard' : 'trap', points, combo: s.combo });
  }
  if (events.length && s.enemies.every((e) => e.caught)) {
    s.level++;
    startLevel(s, rng);
    events.push({ type: 'levelUp', level: s.level });
  }
  return events;
}

function takePowerUp(s: GameState): GameEvent[] {
  const p = s.powerUp;
  if (!p || !same(p, s.guard)) return [];
  s.powerUp = null;
  if (p.kind === 'mate') s.clock = Math.min(CLOCK_START, s.clock + MATE_SECONDS);
  else if (s.traps.length < MAX_TRAPS) s.traps.push({ id: s.traps.length, x: 0, y: 0, placed: false });
  return [{ type: 'powerUpTaken', kind: p.kind }];
}

export function moveGuard(s: GameState, dx: number, dy: number, rng: Rng): GameEvent[] {
  if (s.over) return [];
  if (dx) s.guard.facing = dx > 0 ? 'right' : 'left';
  const to = { x: s.guard.x + dx, y: s.guard.y + dy };
  if (isValid(to)) {
    s.guard.x = to.x;
    s.guard.y = to.y;
  }
  return [...takePowerUp(s), ...resolveCatches(s, rng)];
}

export const trapsLeft = (s: GameState) => s.traps.filter((t) => !t.placed).length;

export function dropTrap(s: GameState, rng: Rng): GameEvent[] {
  if (s.over) return [];
  const at = { x: s.guard.x + (s.guard.facing === 'right' ? 1 : -1), y: s.guard.y };
  const trap = s.traps.find((t) => !t.placed);
  if (!trap || !isValid(at) || s.traps.some((t) => t.placed && same(t, at))) return [];
  Object.assign(trap, at, { placed: true });
  return [{ type: 'trapPlaced', trap }, ...resolveCatches(s, rng)];
}

function tickPowerUp(s: GameState, rng: Rng): GameEvent[] {
  if (s.powerUp && --s.powerUp.ttl <= 0) {
    s.powerUp = null;
    return [{ type: 'powerUpExpired' }];
  }
  if (!s.powerUp && s.tick % POWERUP_EVERY_TICKS === 0) {
    const kind: PowerUpKind = rng() < 0.5 ? 'mate' : 'credencial';
    s.powerUp = { kind, ...cellAwayFromGuard(s, rng, 2), ttl: POWERUP_TTL_TICKS };
    return [{ type: 'powerUpSpawned', powerUp: s.powerUp }];
  }
  return [];
}

export function tick(s: GameState, rng: Rng): GameEvent[] {
  if (s.over) return [];
  s.tick++;
  if (s.tick % enemyStepEvery(s.level) === 0)
    for (const e of s.enemies) if (!e.caught) stepTo(e, enemyStep(s, e, rng));
  if (s.tick % RAT_JUMP_EVERY === 0)
    for (const e of s.enemies) if (!e.caught && e.kind === 'rata') stepTo(e, pick(rng, around(e, RAT_JUMP)));

  const events = [...resolveCatches(s, rng), ...tickPowerUp(s, rng)];
  if (s.tick % (1000 / TICK_MS) === 0) { // one game second
    s.clock--;
    if (s.clock <= 0) {
      s.lives--;
      if (s.lives <= 0) {
        s.over = true;
        events.push({ type: 'gameOver' });
      } else {
        s.clock = CLOCK_START;
        events.push({ type: 'lifeLost' });
      }
    }
  }
  return events;
}
