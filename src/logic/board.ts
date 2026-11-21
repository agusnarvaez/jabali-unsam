import { COLS, HUD_ROWS, ROWS } from '../config';
import { randInt, type Rng } from './rng';

export interface Cell { x: number; y: number }

export const isValid = ({ x, y }: Cell) => x >= 0 && x < COLS && y >= HUD_ROWS && y < ROWS;
/** Chebyshev distance: king moves on the grid. */
export const distance = (a: Cell, b: Cell) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const randomCell = (rng: Rng): Cell => ({ x: randInt(rng, 0, COLS - 1), y: randInt(rng, HUD_ROWS, ROWS - 1) });

/** Valid cells within `radius` (Chebyshev) of `c`, including `c` itself. */
export function around(c: Cell, radius: number): Cell[] {
  const out: Cell[] = [];
  for (let dx = -radius; dx <= radius; dx++)
    for (let dy = -radius; dy <= radius; dy++) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (isValid(n)) out.push(n);
    }
  return out;
}
