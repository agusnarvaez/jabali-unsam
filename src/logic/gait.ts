// Walk cycle drawn as key poses instead of a sine wave: contact, down, passing, up, then the same with the other leg.
// Angles in degrees for one leg: hip > 0 swings it forward, knee > 0 bends it (the foot goes back).
const LEG = [
  [24, 0], // contact: lands in front, straight
  [14, 22], // down: takes the weight, the knee gives
  [0, 6], // passing: right under the body
  [-14, 2], // up: pushes off
  [-24, 12], // contact, behind: toes still on the floor
  [-12, 42], // down: lifts off
  [8, 62], // passing: knee up, foot tucked
  [22, 18], // up: reaches forward
];
const BOB = [0, -1, 0.3, 1]; // hip height at contact, down, passing, up (twice per stride, once per step)

/** Catmull-Rom: goes through every key pose with no stop and no corner, unlike a straight blend. */
const spline = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
const track = (keys: number[], f: number) => {
  const n = keys.length, i = Math.floor(f), t = f - i;
  return spline(keys[(i + n - 1) % n], keys[i % n], keys[(i + 1) % n], keys[(i + 2) % n], t);
};

export interface Stride { hip: number; knee: number; bob: number }

/** Pose of a leg at stride position u (0 to 1 is a whole stride, both steps); the other leg is at u + 0.5. */
export function stride(u: number): Stride {
  const f = (((u % 1) + 1) % 1) * LEG.length;
  return { hip: track(LEG.map((k) => k[0]), f), knee: track(LEG.map((k) => k[1]), f), bob: track(BOB, f % 4) };
}
