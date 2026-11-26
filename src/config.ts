// All gameplay tunables in one place. Values ported from the Wollok version unless noted.
export const COLS = 15;
export const ROWS = 12;
export const CELL = 75;
export const HUD_ROWS = 1; // row 0 is the HUD bar; playable rows are 1..ROWS-1

export const CLOCK_START = 140; // seconds per level
export const CATCH_POINTS = 20;
export const CATCH_BONUS_SECONDS = 2;
export const LIVES = 3;
export const TRAPS = 3;
export const MORDOR_LEVEL = 20;

// Free movement. Positions are in cells (floats), speeds in cells/s, the simulation steps at STEP seconds.
export const STEP = 1 / 60;
export const GUARD_SPEED = 4.5;
export const GUARD_ACCEL = 28; // how fast he reaches top speed (higher = snappier)
export const GUARD_FRICTION = 22; // how fast he stops when you let go
export const BODY_RADIUS = 0.35; // everything is a circle for collisions
export const CATCH_DISTANCE = 0.7; // guard centre to a power-up, or to a charging jabalí that hits him
// The tackle (like the real one in 2018): he dives the way he was walking and catches whatever he touches
// in the air. Miss, and he is face down on the grass for a moment.
export const DIVE_SPEED = 10;
export const DIVE_TIME = 0.3; // ≈ 2.5 cells of flight
export const DIVE_REACH = 2.6; // for the aim line on screen
export const LAND_TIME = 0.75;
export const TACKLE_DISTANCE = 0.8; // guard centre to animal centre during the dive
export const CROUCH_TIME = 0.35; // dropping a trap: he crouches and stops for a moment
export const TRAP_DISTANCE = 0.55;
export const SPAWN_MIN_DISTANCE = 3; // new enemies never appear right next to the guard

export const jabaliSpeed = (level: number) => Math.min(3.4, 1.8 + level * 0.12);
export const FLEE_RADIUS = 3; // jabalíes this close to the guard run away...
export const FLEE_BOOST = 1.6; // ...this much faster than their walk
export const TURN_RATE = 6; // how fast animals steer toward where they want to go (they skid when it is low)
// Charge: a cornered jabalí (near a wall with the guard close) winds up, then charges at him.
export const CHARGE_RADIUS = 2.2;
export const CHARGE_WINDUP = 0.6;
export const CHARGE_TIME = 0.6;
export const CHARGE_SPEED = 8;
export const TIRED_TIME = 1.4; // after charging it is slow: the moment to catch it
export const STUN_TIME = 1; // guard hit by a charge
export const KNOCKBACK = 9;
export const RAT_SPEED = 2.8;
export const RAT_DASH_SPEED = 7;
export const RAT_DASH_TIME = 0.25;
export const RAT_DASH_EVERY = [0.8, 2] as const; // seconds between dashes (min, max)

export const COMBO_WINDOW = 3; // seconds between catches that keep the combo going
export const COMBO_MAX = 4; // points per catch = CATCH_POINTS × combo
export const POWERUP_EVERY = 20; // a power-up appears every 20 s if none is on the board
export const POWERUP_TTL = 10; // and lasts 10 s
export const MATE_SECONDS = 15; // mate: +15 s on the clock
export const MAX_TRAPS = 5; // credencial: +1 trap for this level, up to 5
// Firestore plausibility cap (mirrored in firestore.rules): score < SCORE_CAP_FACTOR × L × (L + 1).
export const SCORE_CAP_FACTOR = 14 * COMBO_MAX;

// Vehicles: the Mitre train on the tracks and the Tornabús on some paths. A warning, then they cross the zone.
export const VEHICLES = {
  train: { speed: 11, length: 5.4, warn: 1.8, every: [10, 18] },
  bus: { speed: 4.5, length: 3.0, warn: 1.2, every: [16, 28] },
  march: { speed: 1.7, length: 3.2, warn: 1.8, every: [14, 24] }, // militants walking down a campus street, slow and wide
} as const;
export const VEHICLE_HALF_WIDTH = { train: 0.6, bus: 0.6, march: 0.9 } as const; // half its size across the lane
export const RUN_OVER_STUN = 1.3;
export const SCARE_DISTANCE = 2.5; // animals this close to a moving vehicle get out of the way
