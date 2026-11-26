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

/** ponytail: arena distance is radial in ellipse-space, not the exact closest point; fine for a playfield edge. */
function arenaEdge(o: Extract<Obstacle, { kind: 'arena' }>, p: Vec) {
  const q = { x: (p.x - o.x) / o.a, y: (p.y - o.y) / o.b };
  const k = len(q) || 1e-9;
  const at = { x: o.x + (q.x / k) * o.a, y: o.y + (q.y / k) * o.b };
  return { at, inside: k > 1, gap: (1 - k) * Math.min(o.a, o.b) }; // "inside the obstacle" = outside the ellipse
}

/** Closest point of an obstacle's outline to `p`, and whether `p` is inside it. */
function closest(o: Obstacle, p: Vec): { at: Vec; inside: boolean } {
  if (o.kind === 'arena') return arenaEdge(o, p);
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
  if (o.kind === 'arena') return arenaEdge(o, p).gap;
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
  const c = closest(o, b);
  const d = dist(b, c.at);
  if (o.kind === 'arena' ? gap(o, b) >= BODY_RADIUS : !c.inside && d >= BODY_RADIUS) return false;
  let n = norm({ x: b.x - c.at.x, y: b.y - c.at.y });
  if (o.kind === 'arena') n = norm({ x: -(b.x - o.x) / (o.a * o.a), y: -(b.y - o.y) / (o.b * o.b) }); // points inward
  else if (c.inside || !d) n = scaleV(n, -1); // from inside, the normal points the other way
  if (!len(n)) n = { x: 0, y: -1 };
  b.x = c.at.x + n.x * BODY_RADIUS;
  b.y = c.at.y + n.y * BODY_RADIUS;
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

/**
 * A free spot on one edge of the board, as close to the middle of that edge as possible, with room to walk
 * in from it (null if the edge is walled off). Used for the zone exits and for where the guard comes in.
 */
const edgeCache = new WeakMap<readonly Obstacle[], Map<Side, Vec | null>>(); // zones' obstacle lists never change
export function edgeSpot(side: Side, obstacles: readonly Obstacle[]): Vec | null {
  let cached = edgeCache.get(obstacles);
  if (!cached) edgeCache.set(obstacles, (cached = new Map()));
  if (!cached.has(side)) cached.set(side, findEdgeSpot(side, obstacles));
  return cached.get(side)!;
}

function findEdgeSpot(side: Side, obstacles: readonly Obstacle[]): Vec | null {
  const across = side === 'up' || side === 'down';
  const edge = { left: BOUNDS.minX, right: BOUNDS.maxX, up: BOUNDS.minY, down: BOUNDS.maxY }[side];
  const inward = side === 'left' || side === 'up' ? 1 : -1;
  const [lo, hi] = across ? [BOUNDS.minX, BOUNDS.maxX] : [BOUNDS.minY, BOUNDS.maxY];
  let best: Vec | null = null;
  for (let t = lo; t <= hi; t += 0.1) {
    const at = (d: number): Vec => (across ? { x: t, y: edge + inward * d } : { x: edge + inward * d, y: t });
    if (!standable(at(0), obstacles) || !standable(at(0.8), obstacles)) continue;
    const mid = (lo + hi) / 2;
    if (!best || Math.abs(t - mid) < Math.abs((across ? best.x : best.y) - mid)) best = at(0);
  }
  return best;
}
