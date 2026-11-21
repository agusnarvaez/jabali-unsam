// All gameplay tunables in one place. Values ported from the Wollok version unless noted.
export const COLS = 15;
export const ROWS = 12;
export const CELL = 75;
export const HUD_ROWS = 1; // row 0 is the HUD bar; playable rows are 1..ROWS-1

export const TICK_MS = 250;
export const CLOCK_START = 140; // seconds per level
export const CATCH_POINTS = 20;
export const CATCH_BONUS_SECONDS = 2;
export const LIVES = 3;
export const TRAPS = 3;
export const MORDOR_LEVEL = 20;

// Not in Wollok (there everything moved every tick, which looked like jitter).
// Jabalíes step every N ticks, faster with level; ratas also jump every RAT_JUMP_EVERY ticks.
export const enemyStepEvery = (level: number) => (level < 5 ? 2 : 1);
export const RAT_JUMP_EVERY = 4;
export const RAT_JUMP = 3;
export const SPAWN_MIN_DISTANCE = 3; // new enemies never appear right next to the guard
