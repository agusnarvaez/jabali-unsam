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

// Phase 2 dynamics.
export const FLEE_RADIUS = 3; // jabalíes this close to the guard try to run away...
export const FLEE_CHANCE = 0.7; // ...this often (so traps matter, but they can still be cornered)
export const COMBO_WINDOW_TICKS = 12; // 3 s between catches keeps the combo going
export const COMBO_MAX = 4; // points per catch = CATCH_POINTS × combo
export const POWERUP_EVERY_TICKS = 80; // a power-up appears every 20 s if none is on the board
export const POWERUP_TTL_TICKS = 40; // and lasts 10 s
export const MATE_SECONDS = 15; // mate: +15 s on the clock
export const MAX_TRAPS = 5; // credencial: +1 trap for this level, up to 5
// Firestore plausibility cap (mirrored in firestore.rules): score < SCORE_CAP_FACTOR × L × (L + 1).
export const SCORE_CAP_FACTOR = 14 * COMBO_MAX;
