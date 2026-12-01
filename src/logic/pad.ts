export type Dir = 'up' | 'down' | 'left' | 'right';

/** Directions for a finger at (dx, dy) from the pad's centre: 8 ways, so the corners and the gaps between arrows go diagonal. */
export function padDirs(dx: number, dy: number, deadZone: number): Dir[] {
  if (Math.hypot(dx, dy) < deadZone) return [];
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)); // -4..4, 0 = right, 2 = down
  return [
    ...([-1, 0, 1].includes(sector) ? ['right' as const] : []),
    ...([3, 4, -4, -3].includes(sector) ? ['left' as const] : []),
    ...([1, 2, 3].includes(sector) ? ['down' as const] : []),
    ...([-1, -2, -3].includes(sector) ? ['up' as const] : []),
  ];
}

