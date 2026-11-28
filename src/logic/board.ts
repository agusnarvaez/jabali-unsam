import { BODY_RADIUS, COLS, HUD_ROWS, ROWS } from '../config';
import type { Rng } from './rng';

/** A point on the board in cell units (cell (2, 3) has its centre at (2.5, 3.5)). */
export interface Vec { x: number; y: number }

export const BOUNDS = {
  minX: BODY_RADIUS, maxX: COLS - BODY_RADIUS,
  minY: HUD_ROWS + BODY_RADIUS, maxY: ROWS - BODY_RADIUS,
} as const;

export const inBounds = ({ x, y }: Vec) => x >= BOUNDS.minX && x <= BOUNDS.maxX && y >= BOUNDS.minY && y <= BOUNDS.maxY;
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const len = (v: Vec) => Math.hypot(v.x, v.y);
export const norm = (v: Vec): Vec => {
  const l = len(v);
  return l ? { x: v.x / l, y: v.y / l } : { x: 0, y: 0 };
};
/** Distance from a point to the nearest wall. */
export const wallDistance = ({ x, y }: Vec) => Math.min(x - BOUNDS.minX, BOUNDS.maxX - x, y - BOUNDS.minY, BOUNDS.maxY - y);

export const randomPoint = (rng: Rng): Vec => ({
  x: BOUNDS.minX + rng() * (BOUNDS.maxX - BOUNDS.minX),
  y: BOUNDS.minY + rng() * (BOUNDS.maxY - BOUNDS.minY),
});

/**
 * Something in the way, in cells. circle/rect block their inside (rects are axis-aligned, x/y = top-left corner);
 * arena is the opposite: an ellipse (centre x/y, radii a/b) you can't leave, like the ring of the Tornavía.
 */
export type Obstacle =
  | { kind: 'circle'; x: number; y: number; r: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'arena'; x: number; y: number; a: number; b: number };

type Arena = Extract<Obstacle, { kind: 'arena' }>;
/**
 * How far `p` is inside the arena: the d for which it sits on the ellipse with radii a - d, b - d (exact along the
 * axes, close enough elsewhere; negative = outside). ponytail: bisection, 30 steps is far below a pixel.
 */
function arenaGap(o: Arena, p: Vec): number {
  const dx = p.x - o.x, dy = p.y - o.y;
  let lo = -(Math.abs(dx) + Math.abs(dy)), hi = Math.min(o.a, o.b);
  for (let i = 0; i < 30; i++) {
    const d = (lo + hi) / 2;
    if ((dx / (o.a - d)) ** 2 + (dy / (o.b - d)) ** 2 <= 1) lo = d;
    else hi = d;
  }
  return lo;
}

/** Closest point of an obstacle's outline to `p`, and whether `p` is inside it. */
function closest(o: Exclude<Obstacle, Arena>, p: Vec): { at: Vec; inside: boolean } {
  if (o.kind === 'circle') {
    const n = norm({ x: p.x - o.x, y: p.y - o.y });
    return { at: { x: o.x + (len(n) ? n.x : 1) * o.r, y: o.y + n.y * o.r }, inside: dist(p, o) < o.r };
  }
  const at = { x: Math.min(o.x + o.w, Math.max(o.x, p.x)), y: Math.min(o.y + o.h, Math.max(o.y, p.y)) };
  const inside = p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + o.h;
  if (!inside) return { at, inside };
  // Inside a rect: the nearest edge is the way out.
  const edges = [
    { d: p.x - o.x, at: { x: o.x, y: p.y } }, { d: o.x + o.w - p.x, at: { x: o.x + o.w, y: p.y } },
    { d: p.y - o.y, at: { x: p.x, y: o.y } }, { d: o.y + o.h - p.y, at: { x: p.x, y: o.y + o.h } },
  ];
  return { at: edges.reduce((a, b) => (b.d < a.d ? b : a)).at, inside };
}

/** Signed gap between `p` and the obstacle's outline (negative = inside). */
export function gap(o: Obstacle, p: Vec): number {
  if (o.kind === 'arena') return arenaGap(o, p);
  const c = closest(o, p);
  return c.inside ? -dist(p, c.at) : dist(p, c.at);
}

/** Distance to the nearest wall or obstacle edge: how much room an animal has. */
export const clearance = (p: Vec, obstacles: readonly Obstacle[]) =>
  Math.min(wallDistance(p), ...obstacles.map((o) => gap(o, p) - BODY_RADIUS));

/**
 * Pushes a body of radius BODY_RADIUS out of an obstacle and removes the velocity going into it
 * (it slides along the edge). Returns true if it was touching.
 */
export function pushOut(b: Vec & { vx: number; vy: number }, o: Obstacle, bounce: boolean): boolean {
  let n: Vec;
  if (o.kind === 'arena') {
    if (arenaGap(o, b) >= BODY_RADIUS) return false;
    // Back onto the ellipse a body can stand on, along the line to the centre: only as far as it went over,
    // so it slides along the ring instead of jumping (snapping to another point of the edge let it hop past trees).
    const dx = b.x - o.x, dy = b.y - o.y, k = Math.hypot(dx / (o.a - BODY_RADIUS), dy / (o.b - BODY_RADIUS)) || 1;
    [b.x, b.y] = [o.x + dx / k, o.y + dy / k];
    n = norm({ x: -(b.x - o.x) / (o.a * o.a), y: -(b.y - o.y) / (o.b * o.b) }); // points inward
  } else {
    const c = closest(o, b);
    const d = dist(b, c.at);
    if (!c.inside && d >= BODY_RADIUS) return false;
    n = norm({ x: b.x - c.at.x, y: b.y - c.at.y });
    if (c.inside || !d) n = scaleV(n, -1); // from inside, the normal points the other way
    if (!len(n)) n = { x: 0, y: -1 };
    b.x = c.at.x + n.x * BODY_RADIUS;
    b.y = c.at.y + n.y * BODY_RADIUS;
  }
  const into = b.vx * n.x + b.vy * n.y;
  if (into < 0) {
    const k = bounce ? 1.5 : 1; // animals bounce off a little, the guard just stops
    b.vx -= n.x * into * k;
    b.vy -= n.y * into * k;
  }
  return true;
}
const scaleV = (v: Vec, k: number): Vec => ({ x: v.x * k, y: v.y * k });

export type Side = 'left' | 'right' | 'up' | 'down';
export const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', up: 'down', down: 'up' };

/** True if a body standing at `p` touches no obstacle. */
const standable = (p: Vec, obstacles: readonly Obstacle[]) => obstacles.every((o) => gap(o, p) >= BODY_RADIUS);

/** Where a zone is entered or left: an edge, and how far along it (in cells) the path meets it. */
export interface Door { side: Side; at: number }

/**
 * A free spot on one edge of the board, as close to `near` (cells along that edge; default its middle) as possible,
 * with room to walk in from it and on the zone's main ground (null if the edge is walled off). Used for the zone exits and for
 * where the guard comes in.
 */
const edgeCache = new WeakMap<readonly Obstacle[], Map<string, Vec | null>>(); // zones' obstacle lists never change
export function edgeSpot(side: Side, obstacles: readonly Obstacle[], near?: number): Vec | null {
  let cached = edgeCache.get(obstacles);
  if (!cached) edgeCache.set(obstacles, (cached = new Map()));
  const key = `${side}@${near}`;
  if (!cached.has(key)) cached.set(key, findEdgeSpot(side, obstacles, near));
  return cached.get(key)!;
}

function findEdgeSpot(side: Side, obstacles: readonly Obstacle[], near?: number): Vec | null {
  const across = side === 'up' || side === 'down';
  const edge = { left: BOUNDS.minX, right: BOUNDS.maxX, up: BOUNDS.minY, down: BOUNDS.maxY }[side];
  const inward = side === 'left' || side === 'up' ? 1 : -1;
  const [lo, hi] = across ? [BOUNDS.minX, BOUNDS.maxX] : [BOUNDS.minY, BOUNDS.maxY];
  const target = near ?? (lo + hi) / 2;
  let best: Vec | null = null;
  for (let t = lo; t <= hi; t += 0.1) {
    const at = (d: number): Vec => (across ? { x: t, y: edge + inward * d } : { x: edge + inward * d, y: t });
    if (!standable(at(0.8), obstacles) || !onMainGround(at(0), obstacles)) continue;
    if (!best || Math.abs(t - target) < Math.abs((across ? best.x : best.y) - target)) best = at(0);
  }
  return best;
}

/**
 * Whether `p` is on the zone's main stretch of ground: the biggest area a body can walk around in without leaving it.
 * Some drawings leave nooks walled off by trees, lamps and benches; nothing is placed there, or nobody could reach it.
 * ponytail: a flood fill on a 0.1-cell grid, once per zone (cached); a finer grid only if a nook narrower than that matters.
 */
const GRID = 0.1;
const groundCache = new WeakMap<readonly Obstacle[], Uint8Array>();
const GRID_W = Math.round((BOUNDS.maxX - BOUNDS.minX) / GRID) + 1, GRID_H = Math.round((BOUNDS.maxY - BOUNDS.minY) / GRID) + 1;
export function onMainGround(p: Vec, obstacles: readonly Obstacle[]): boolean {
  let main = groundCache.get(obstacles);
  if (!main) groundCache.set(obstacles, (main = mainGround(obstacles)));
  const i = Math.round((p.x - BOUNDS.minX) / GRID), j = Math.round((p.y - BOUNDS.minY) / GRID);
  return i >= 0 && j >= 0 && i < GRID_W && j < GRID_H && main[j * GRID_W + i] === 1;
}

function mainGround(obstacles: readonly Obstacle[]): Uint8Array {
  const free = new Uint8Array(GRID_W * GRID_H);
  for (let j = 0; j < GRID_H; j++)
    for (let i = 0; i < GRID_W; i++) free[j * GRID_W + i] = +standable({ x: BOUNDS.minX + i * GRID, y: BOUNDS.minY + j * GRID }, obstacles);
  const area = new Int32Array(GRID_W * GRID_H).fill(-1);
  let best = -1, bestSize = 0;
  for (let start = 0; start < area.length; start++) {
    if (!free[start] || area[start] !== -1) continue;
    let size = 0;
    const stack = [start];
    area[start] = start;
    while (stack.length) {
      const k = stack.pop()!, i = k % GRID_W;
      size++;
      for (const n of [i > 0 ? k - 1 : -1, i < GRID_W - 1 ? k + 1 : -1, k - GRID_W, k + GRID_W])
        if (n >= 0 && n < area.length && free[n] && area[n] === -1) { area[n] = start; stack.push(n); }
    }
    if (size > bestSize) [best, bestSize] = [start, size];
  }
  return Uint8Array.from(area, (a) => +(a === best));
}
