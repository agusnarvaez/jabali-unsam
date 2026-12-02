import {
  CATCH_BONUS_SECONDS, CATCH_DISTANCE, CATCH_POINTS, CHARGE_RADIUS, CHARGE_SPEED, CHARGE_TIME, CHARGE_WINDUP, CLOCK_START,
  COMBO_MAX, COMBO_WINDOW, CROUCH_TIME, DIVE_SPEED, DIVE_TIME, LAND_TIME, TACKLE_DISTANCE, FLEE_BOOST, FLEE_RADIUS, GUARD_ACCEL, GUARD_FRICTION, GUARD_SPEED, KNOCKBACK, LIVES, MATE_SECONDS,
  POWERUP_EVERY, POWERUP_TTL, RAT_DASH_EVERY, RAT_DASH_SPEED, RAT_DASH_TIME, RAT_SPEED, SPAWN_MIN_DISTANCE,
  STUN_TIME, TIRED_TIME, TRAP_DISTANCE, TRAPS, TURN_RATE, jabaliSpeed, VEHICLES, VEHICLE_HALF_WIDTH, RUN_OVER_STUN, SCARE_DISTANCE,
  BODY_RADIUS, COLS, ROWS,
} from '../config';
import { zoneFor, type Lane } from '../story';
import {
  BOUNDS, OPPOSITE, clearance, dist, edgeSpot, len, norm, onMainGround, pushOut, randomPoint, type Obstacle, type Side, type Vec,
} from './board';
import { pick, type Rng } from './rng';

export type EnemyKind = 'jabali' | 'rata';
export type PowerUpKind = 'mate' | 'credencial';
/** walk/flee: normal; graze: stops to sniff and root; windup → charge → tired: a cornered jabalí's attack; dash: a rat's sprint. */
export type EnemyMode = 'walk' | 'graze' | 'flee' | 'windup' | 'charge' | 'tired' | 'dash';

export interface Body extends Vec { vx: number; vy: number }
/**
 * face: last direction walked (he dives that way); side: which way the drawing looks (1 right, -1 left), traps go there.
 * Seconds left of each state: stun (knocked down by a charge), dive (in the air), land (face down after a dive),
 * crouch (putting a trap down).
 */
export interface Guard extends Body { face: Vec; side: 1 | -1; stun: number; dive: number; land: number; crouch: number }
/** pace: this animal's own speed (personality, fixed); gait: how fast it is going right now when wandering. */
export interface Enemy extends Body {
  id: number; kind: EnemyKind; heading: Vec; mode: EnemyMode; timer: number; caught: boolean; pace: number; gait: number;
}
/** used: it already caught something and is spent for this level (a credencial re-arms it). */
export interface Trap extends Vec { id: number; placed: boolean; used: boolean }
/** A train or the Tornabús crossing its lane; `warn` > 0 while the warning shows and it has not entered yet. */
/** The train, the Tornabús or a march. `vertical`: it goes up or down a street instead of across. */
export interface Vehicle extends Vec { kind: Lane['kind']; variant: number; dir: 1 | -1; warn: number; length: number; vertical: boolean }
export interface PowerUp extends Vec { kind: PowerUpKind; ttl: number }

export type GameEvent =
  | { type: 'catch'; enemy: Enemy; by: 'tackle' | 'trap'; points: number; combo: number }
  | { type: 'dive' }
  | { type: 'landed' }
  | { type: 'trapPlaced'; trap: Trap }
  | { type: 'windup'; enemy: Enemy }
  | { type: 'guardHit'; enemy: Enemy }
  | { type: 'powerUpSpawned'; powerUp: PowerUp }
  | { type: 'powerUpTaken'; kind: PowerUpKind }
  | { type: 'powerUpExpired' }
  | { type: 'lifeLost' }
  | { type: 'vehicleWarn'; vehicle: Vehicle }
  | { type: 'runOver'; vehicle: Vehicle }
  | { type: 'zoneCleared'; side: Side }
  | { type: 'levelUp'; level: number }
  | { type: 'gameOver' };

export interface GameState {
  level: number;
  score: number;
  lives: number;
  clock: number; // seconds left (float)
  time: number; // seconds played
  combo: number; // catches chained within COMBO_WINDOW of each other
  lastCatchAt: number;
  guard: Guard;
  enemies: Enemy[];
  traps: Trap[];
  obstacles: Obstacle[]; // this level's zone
  lanes: Lane[];
  vehicle: Vehicle | null;
  nextVehicle: number; // seconds until the next one
  cleared: boolean; // everyone caught: walk out through `exit` to the next zone
  exit: Side;
  powerUp: PowerUp | null;
  nextPowerUp: number; // seconds until the next power-up may appear
  over: boolean;
  invulnerable?: boolean; // dev playtesting (key V): charges and vehicles go through the guard
}

export function newGame(rng: Rng): GameState {
  const s: GameState = {
    level: 1, score: 0, lives: LIVES, clock: CLOCK_START, time: 0, combo: 0, lastCatchAt: -Infinity,
    guard: { x: 7.5, y: 10.3, vx: 0, vy: 0, face: { x: 1, y: 0 }, side: 1, stun: 0, dive: 0, land: 0, crouch: 0 },
    enemies: [], traps: [], obstacles: [], lanes: [], vehicle: null, nextVehicle: 0, cleared: false, exit: 'right',
    powerUp: null, nextPowerUp: POWERUP_EVERY, over: false,
  };
  startLevel(s, rng);
  return s;
}

/** A free spot (not in an obstacle, nor in a nook nobody can walk into) at least `min` cells from the guard. */
const pointAwayFromGuard = (s: GameState, rng: Rng, min: number) => {
  let p = randomPoint(rng);
  while (dist(p, s.guard) < min || clearance(p, s.obstacles) < 0.2 || !onMainGround(p, s.obstacles)) p = randomPoint(rng);
  return p;
};

export const makeEnemy = (id: number, kind: EnemyKind, at: Vec, pace = 1): Enemy =>
  ({ id, kind, ...at, vx: 0, vy: 0, heading: { x: -1, y: 0 }, mode: 'walk', timer: 0, caught: false, pace, gait: 1 });

const between = (rng: Rng, [a, b]: readonly [number, number]) => a + rng() * (b - a);

/**
 * Which edge leads to the next zone: the zone's own exit if it has one (where its path leaves), else toward the next
 * zone's spot on the campus map, or the next best edge that is open.
 */
function exitSide(s: GameState): Side {
  const zone = zoneFor(s.level);
  if (zone.exit) return zone.exit.side;
  const here = zone.map, next = zoneFor(s.level + 1).map;
  const dx = next.x - here.x, dy = next.y - here.y;
  const h: Side = dx >= 0 ? 'right' : 'left', v: Side = dy >= 0 ? 'down' : 'up';
  const order = Math.abs(dx) >= Math.abs(dy) ? [h, v, OPPOSITE[v], OPPOSITE[h]] : [v, h, OPPOSITE[h], OPPOSITE[v]];
  return order.find((side) => edgeSpot(side, s.obstacles)) ?? h;
}

/**
 * Where the guard comes into or leaves the current zone, for the edge `side`: on the zone's path if its entry or exit
 * is on that edge, else the free spot nearest the middle of the edge.
 */
export function doorSpot(s: GameState, side: Side): Vec | null {
  const { entry, exit } = zoneFor(s.level);
  const door = [exit, entry].find((d) => d?.side === side);
  return edgeSpot(side, s.obstacles, door?.at);
}

/**
 * Sets up zone `s.level`. `from`: the edge the guard walks in from, opposite the one he left by (none at the start of
 * a game); the zone's own entry, if it has one, wins.
 */
function startLevel(s: GameState, rng: Rng, from?: Side) {
  const zone = zoneFor(s.level);
  const entry = from && (zone.entry?.side ?? from);
  s.obstacles = zone.obstacles;
  s.lanes = zone.lanes ?? [];
  s.vehicle = null;
  s.nextVehicle = between(rng, [4, 8]);
  s.cleared = false;
  s.exit = exitSide(s);
  const g = s.guard;
  const door = entry && doorSpot(s, entry);
  if (door) {
    const inward = { left: { x: 1, y: 0 }, right: { x: -1, y: 0 }, up: { x: 0, y: 1 }, down: { x: 0, y: -1 } }[entry!];
    Object.assign(g, { x: door.x + inward.x * 0.5, y: door.y + inward.y * 0.5, vx: 0, vy: 0, face: inward });
    if (inward.x) g.side = inward.x > 0 ? 1 : -1;
  }
  // Otherwise he keeps his spot; if the zone has something there he is nudged out,
  // and if that wedges him between two things or in a walled-off nook, he is moved to a free spot.
  for (let i = 0; i < 3; i++) for (const o of s.obstacles) pushOut(g, o, false);
  if (clearance(g, s.obstacles) < 0 || !onMainGround(g, s.obstacles)) Object.assign(g, pointAwayFromGuard(s, rng, 0));
  s.clock = CLOCK_START;
  s.combo = 0;
  s.powerUp = null;
  s.nextPowerUp = POWERUP_EVERY;
  s.traps = Array.from({ length: TRAPS }, (_, id) => ({ id, x: 0, y: 0, placed: false, used: false }));
  const kinds: EnemyKind[] = [
    ...Array<EnemyKind>(s.level).fill('jabali'),
    ...Array<EnemyKind>(Math.floor(s.level / 3)).fill('rata'),
  ];
  s.enemies = kinds.map((kind, id) => makeEnemy(id, kind, pointAwayFromGuard(s, rng, SPAWN_MIN_DISTANCE), 0.85 + rng() * 0.3));
}

// ---------- physics ----------

/** Moves velocity toward `target` by at most `rate * dt` (constant acceleration). */
function accelerate(b: Body, target: Vec, rate: number, dt: number) {
  const dx = target.x - b.vx, dy = target.y - b.vy;
  const d = Math.hypot(dx, dy), max = rate * dt;
  if (d <= max) [b.vx, b.vy] = [target.x, target.y];
  else [b.vx, b.vy] = [b.vx + (dx / d) * max, b.vy + (dy / d) * max];
}

/** Eases velocity toward `target` (animals: they drift and skid when they turn). */
const steer = (b: Body, target: Vec, dt: number) => {
  const k = Math.min(1, TURN_RATE * dt);
  b.vx += (target.x - b.vx) * k;
  b.vy += (target.y - b.vy) * k;
};

/** Integrates position and keeps the body inside the board and out of obstacles. Returns true if it hit something. */
function integrate(s: GameState, b: Body, dt: number, bounce: boolean): boolean {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  let hit = false;
  const clamp = (axis: 'x' | 'y', v: 'vx' | 'vy', min: number, max: number) => {
    if (b[axis] < min || b[axis] > max) {
      b[axis] = Math.min(max, Math.max(min, b[axis]));
      b[v] = bounce ? -b[v] * 0.5 : 0;
      hit = true;
    }
  };
  clamp('x', 'vx', BOUNDS.minX, BOUNDS.maxX);
  clamp('y', 'vy', BOUNDS.minY, BOUNDS.maxY);
  for (const o of s.obstacles) hit = pushOut(b, o, bounce) || hit;
  return hit;
}

const scale = (v: Vec, k: number): Vec => ({ x: v.x * k, y: v.y * k });
const randomHeading = (rng: Rng): Vec => {
  const a = rng() * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a) };
};

function stepGuard(s: GameState, input: Vec, dt: number): GameEvent[] {
  const g = s.guard;
  const dir = norm(input);
  const events: GameEvent[] = [];
  if (g.dive > 0) { // flying: no control
    if ((g.dive -= dt) <= 0) {
      g.land = LAND_TIME;
      [g.vx, g.vy] = [g.vx * 0.25, g.vy * 0.25]; // belly hits the grass: a short slide, not another flight
      events.push({ type: 'landed' });
    }
  } else if (g.land > 0) { // face down, sliding on the grass
    g.land -= dt;
    accelerate(g, { x: 0, y: 0 }, GUARD_FRICTION * 1.5, dt);
  } else if (g.stun > 0) {
    g.stun -= dt;
    accelerate(g, { x: 0, y: 0 }, GUARD_FRICTION * 0.6, dt); // slides from the knockback
  } else if (g.crouch > 0) {
    g.crouch -= dt;
    accelerate(g, { x: 0, y: 0 }, GUARD_FRICTION * 2, dt);
  } else if (len(dir)) {
    g.face = dir;
    if (dir.x) g.side = dir.x > 0 ? 1 : -1;
    accelerate(g, scale(dir, GUARD_SPEED), GUARD_ACCEL, dt);
  } else {
    accelerate(g, { x: 0, y: 0 }, GUARD_FRICTION, dt);
  }
  integrate(s, g, dt, false);
  return events;
}

function stepJabali(s: GameState, e: Enemy, dt: number, rng: Rng): GameEvent[] {
  const g = s.guard;
  const speed = jabaliSpeed(s.level) * e.pace;
  const d = dist(e, g);
  e.timer -= dt;
  switch (e.mode) {
    case 'windup':
      steer(e, { x: 0, y: 0 }, dt);
      if (e.timer <= 0) {
        e.mode = 'charge';
        e.timer = CHARGE_TIME;
        e.heading = norm({ x: g.x - e.x, y: g.y - e.y });
        [e.vx, e.vy] = [e.heading.x * CHARGE_SPEED, e.heading.y * CHARGE_SPEED];
      }
      break;
    case 'charge':
      if (e.timer <= 0) [e.mode, e.timer] = ['tired', TIRED_TIME];
      break;
    case 'tired':
      steer(e, scale(e.heading, speed * 0.25), dt);
      if (e.timer <= 0) e.mode = 'walk';
      break;
    default:
      if (d < CHARGE_RADIUS && clearance(e, s.obstacles) < 0.8 && g.stun <= 0) {
        [e.mode, e.timer] = ['windup', CHARGE_WINDUP];
        return [{ type: 'windup', enemy: e }];
      }
      if (d < FLEE_RADIUS) {
        [e.mode, e.timer, e.gait] = ['flee', 0.7, 1.3]; // once out of reach it keeps running a little
        e.heading = norm({ x: e.x - g.x, y: e.y - g.y });
        steer(e, scale(e.heading, speed * FLEE_BOOST), dt);
      } else {
        // Wandering: now and then it stops to sniff the ground; otherwise it ambles or trots somewhere new.
        if (e.timer <= 0) {
          if (e.mode !== 'graze' && rng() < 0.35) [e.mode, e.timer] = ['graze', 1 + rng() * 2];
          else [e.mode, e.heading, e.gait, e.timer] = ['walk', randomHeading(rng), 0.5 + rng() * 0.9, 0.6 + rng() * 1.4];
        }
        if (e.mode === 'flee') e.mode = 'walk';
        steer(e, e.mode === 'graze' ? { x: 0, y: 0 } : scale(e.heading, speed * e.gait), dt);
      }
  }
  const hitWall = integrate(s, e, dt, true);
  if (hitWall && e.mode === 'charge') [e.mode, e.timer] = ['tired', TIRED_TIME]; // smacked into the wall
  if (hitWall && e.mode === 'walk') e.heading = norm({ x: e.vx, y: e.vy });
  return [];
}

function stepRata(s: GameState, e: Enemy, dt: number, rng: Rng) {
  e.timer -= dt;
  if (e.timer <= 0) {
    if (e.mode === 'dash') [e.mode, e.timer] = ['walk', RAT_DASH_EVERY[0] + rng() * (RAT_DASH_EVERY[1] - RAT_DASH_EVERY[0])];
    else {
      [e.mode, e.timer, e.heading] = ['dash', RAT_DASH_TIME, randomHeading(rng)];
      [e.vx, e.vy] = [e.heading.x * RAT_DASH_SPEED, e.heading.y * RAT_DASH_SPEED];
    }
  }
  if (e.mode === 'walk') steer(e, scale(e.heading, RAT_SPEED * e.pace), dt);
  if (integrate(s, e, dt, true)) e.heading = norm({ x: e.vx, y: e.vy });
}

// ---------- rules ----------

function catchEnemy(s: GameState, e: Enemy, by: 'tackle' | 'trap'): GameEvent {
  e.caught = true;
  s.combo = s.time - s.lastCatchAt <= COMBO_WINDOW ? Math.min(COMBO_MAX, s.combo + 1) : 1;
  s.lastCatchAt = s.time;
  const points = CATCH_POINTS * s.combo;
  s.score += points;
  s.clock = Math.min(CLOCK_START, s.clock + CATCH_BONUS_SECONDS);
  return { type: 'catch', enemy: e, by, points, combo: s.combo };
}

/** After any catch: if nobody is left, the zone is clear and its exit opens. */
function maybeClear(s: GameState, events: GameEvent[]): GameEvent[] {
  if (!s.cleared && events.some((e) => e.type === 'catch') && s.enemies.every((e) => e.caught)) {
    s.cleared = true;
    events.push({ type: 'zoneCleared', side: s.exit });
  }
  return events;
}

/** Walks out of a cleared zone into the next one, coming in from the opposite edge. */
export function leaveZone(s: GameState, rng: Rng): GameEvent[] {
  if (!s.cleared) return [];
  const entry = OPPOSITE[s.exit];
  s.level++;
  startLevel(s, rng, entry);
  return [{ type: 'levelUp', level: s.level }];
}

const atEdge = (g: Guard, side: Side) => ({
  left: g.x <= BOUNDS.minX + 0.05, right: g.x >= BOUNDS.maxX - 0.05, up: g.y <= BOUNDS.minY + 0.05, down: g.y >= BOUNDS.maxY - 0.05,
})[side];

/** The train, the Tornabús or a march: waits out its warning, crosses, scares animals off its lane, knocks the guard down. */
function stepVehicle(s: GameState, dt: number, rng: Rng): GameEvent[] {
  if (!s.lanes.length) return [];
  const v = s.vehicle;
  if (!v) {
    if ((s.nextVehicle -= dt) > 0) return [];
    const lane = pick(rng, s.lanes), spec = VEHICLES[lane.kind];
    const dir = rng() < 0.5 ? 1 : -1, vertical = 'x' in lane, start = (end: number) => (dir > 0 ? -spec.length / 2 - 0.5 : end + spec.length / 2 + 0.5);
    s.vehicle = {
      kind: lane.kind, variant: lane.kind === 'train' && rng() < 0.3 ? 1 : 0, dir, warn: spec.warn, length: spec.length, vertical,
      ...('x' in lane ? { x: lane.x, y: start(ROWS) } : { x: start(COLS), y: lane.y }),
    };
    return [{ type: 'vehicleWarn', vehicle: s.vehicle }];
  }
  if (v.warn > 0) {
    v.warn -= dt;
    return [];
  }
  // a: the axis it moves along, c: the one across its lane.
  const spec = VEHICLES[v.kind], half = v.length / 2, wide = VEHICLE_HALF_WIDTH[v.kind];
  const [a, c] = v.vertical ? (['y', 'x'] as const) : (['x', 'y'] as const);
  v[a] += v.dir * spec.speed * dt;
  if (v[a] < -half - 1 || v[a] > (v.vertical ? ROWS : COLS) + half + 1) {
    s.vehicle = null;
    s.nextVehicle = between(rng, spec.every);
    return [];
  }
  const inside = (b: Vec) => Math.abs(b[c] - v[c]) < wide + BODY_RADIUS && Math.abs(b[a] - v[a]) < half + BODY_RADIUS;
  const push = (along: number, across: number) => (v.vertical ? { x: across, y: along } : { x: along, y: across });
  for (const e of s.enemies) { // animals get out of the way (nobody gets hurt)
    if (e.caught || Math.abs(e[c] - v[c]) > SCARE_DISTANCE || Math.abs(e[a] - v[a]) > half + SCARE_DISTANCE) continue;
    const away = e[c] >= v[c] ? 1 : -1;
    if (inside(e)) e[c] = v[c] + away * (wide + BODY_RADIUS + 0.05);
    if (e.mode !== 'windup' && e.mode !== 'charge' && e.mode !== 'tired')
      Object.assign(e, { mode: 'walk', heading: norm(push(v.dir * 0.4, away)), timer: 0.9, gait: 1.6 });
  }
  const g = s.guard;
  if (!s.invulnerable && g.stun <= 0 && inside(g)) {
    const away = g[c] >= v[c] ? 1 : -1, knock = push(v.dir * 3, away * 7);
    Object.assign(g, { stun: RUN_OVER_STUN, dive: 0, land: 0, crouch: 0, vx: knock.x, vy: knock.y });
    return hurt(s, { type: 'runOver', vehicle: v });
  }
  return [];
}

/**
 * Enemies stepping on a placed trap, or touched by the guard in mid-dive, are caught;
 * otherwise a charging jabalí that reaches the guard knocks him down.
 */
function resolveContacts(s: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  const g = s.guard;
  for (const e of s.enemies) {
    if (e.caught) continue;
    const trap = s.traps.find((t) => t.placed && dist(t, e) < TRAP_DISTANCE);
    if (trap) {
      Object.assign(trap, { placed: false, used: true }); // spent: it doesn't come back this level
      events.push(catchEnemy(s, e, 'trap'));
    } else if (g.dive > 0 && dist(g, e) < TACKLE_DISTANCE) {
      events.push(catchEnemy(s, e, 'tackle'));
    } else if (e.mode === 'charge' && !s.invulnerable && g.stun <= 0 && dist(g, e) < CATCH_DISTANCE) { // not again while he is down
      Object.assign(g, { stun: STUN_TIME, dive: 0, land: 0, crouch: 0, vx: e.heading.x * KNOCKBACK, vy: e.heading.y * KNOCKBACK });
      [e.mode, e.timer] = ['tired', TIRED_TIME];
      events.push(...hurt(s, { type: 'guardHit', enemy: e }));
    }
  }
  return maybeClear(s, events);
}

/** A charge or a train costs a heart (the clock keeps running); the last heart ends the game. */
function hurt(s: GameState, hit: GameEvent): GameEvent[] {
  if (--s.lives > 0) return [hit];
  s.over = true;
  return [hit, { type: 'gameOver' }];
}

/** He can act only on his feet: not flying, face down, knocked down or crouching. */
const busy = (g: Guard) => g.stun > 0 || g.dive > 0 || g.land > 0 || g.crouch > 0;

/** Throws himself the way he was walking; what he touches in the air is caught (see resolveContacts). */
export function tackle(s: GameState): GameEvent[] {
  const g = s.guard;
  if (s.over || busy(g)) return [];
  g.dive = DIVE_TIME;
  [g.vx, g.vy] = [g.face.x * DIVE_SPEED, g.face.y * DIVE_SPEED];
  return [{ type: 'dive' }];
}

function stepPowerUp(s: GameState, dt: number, rng: Rng): GameEvent[] {
  const p = s.powerUp;
  if (p && dist(p, s.guard) < CATCH_DISTANCE) {
    s.powerUp = null;
    if (p.kind === 'mate') s.clock = Math.min(CLOCK_START, s.clock + MATE_SECONDS);
    else { const spent = s.traps.find((t) => t.used); if (spent) spent.used = false; } // credencial: re-arms a spent trap
    return [{ type: 'powerUpTaken', kind: p.kind }];
  }
  if (p && (p.ttl -= dt) <= 0) {
    s.powerUp = null;
    return [{ type: 'powerUpExpired' }];
  }
  if (!p && (s.nextPowerUp -= dt) <= 0) {
    s.nextPowerUp = POWERUP_EVERY;
    s.powerUp = { kind: rng() < 0.5 ? 'mate' : 'credencial', ...pointAwayFromGuard(s, rng, 2), ttl: POWERUP_TTL };
    return [{ type: 'powerUpSpawned', powerUp: s.powerUp }];
  }
  return [];
}

export const trapsLeft = (s: GameState) => s.traps.filter((t) => !t.placed && !t.used).length;

/** Crouches and drops a cage just in front of the guard. */
export function dropTrap(s: GameState): GameEvent[] {
  const g = s.guard;
  const trap = s.traps.find((t) => !t.placed && !t.used);
  if (s.over || busy(g) || !trap) return [];
  const at = {
    x: Math.min(BOUNDS.maxX, Math.max(BOUNDS.minX, g.x + g.side * 0.9)),
    y: g.y,
  };
  if (s.traps.some((t) => t.placed && dist(t, at) < 0.8) || clearance(at, s.obstacles) < 0) return [];
  Object.assign(trap, at, { placed: true });
  g.crouch = CROUCH_TIME;
  return [{ type: 'trapPlaced', trap }, ...resolveContacts(s)];
}

/**
 * Advances the game by `dt` seconds. `input` is the direction the player is pushing (any length, 0 = none). `zoneRng`
 * sets up the next zone (the daily challenge has its own, see daily.ts).
 */
export function step(s: GameState, input: Vec, dt: number, rng: Rng, zoneRng = rng): GameEvent[] {
  if (s.over) return [];
  s.time += dt;
  const events: GameEvent[] = stepGuard(s, input, dt);
  for (const e of s.enemies) {
    if (e.caught) continue;
    if (e.kind === 'jabali') events.push(...stepJabali(s, e, dt, rng));
    else stepRata(s, e, dt, rng);
  }
  events.push(...stepVehicle(s, dt, rng), ...resolveContacts(s), ...stepPowerUp(s, dt, rng));
  if (s.cleared) {
    if (atEdge(s.guard, s.exit)) events.push(...leaveZone(s, zoneRng));
    return events; // the clock stops while you walk to the exit
  }
  s.clock -= dt;
  if (s.clock <= 0) {
    s.lives--;
    if (s.lives <= 0) {
      s.over = true;
      s.clock = 0;
      events.push({ type: 'gameOver' });
    } else {
      s.clock = CLOCK_START;
      events.push({ type: 'lifeLost' });
    }
  }
  return events;
}
