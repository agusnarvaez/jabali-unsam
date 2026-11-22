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
