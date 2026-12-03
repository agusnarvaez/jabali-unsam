// The guard's uniform: a colour for signing in, and each UNSAM school's own. They are the game's, not official ones.
import { SKINS } from './skins';
import type { School } from './unsam';

/** Hue (degrees), saturation (0..1) and how much lighter or darker than the drawing. */
export interface Dye { hue: number; sat: number; light: number }

/** One colour, or a pattern: the dye of each pixel of the drawing. */
export type Cloth = Dye | ((x: number, y: number) => Dye);

export const SCHOOL_DYES: Record<School, Dye> = {
  ECyT: { hue: 200, sat: 0.6, light: 1.35 }, // light blue
  EH: { hue: 2, sat: 0.6, light: 1.15 }, // red
  EPyG: { hue: 222, sat: 0.75, light: 1.2 }, // royal blue
  EEyN: { hue: 130, sat: 0.5, light: 1 }, // green
  IDAES: { hue: 285, sat: 0.5, light: 1.2 }, // violet
  EAyP: { hue: 328, sat: 0.6, light: 1.4 }, // pink
  EHyS: { hue: 82, sat: 0.6, light: 1.1 }, // lime
  EByN: { hue: 160, sat: 0.65, light: 1.1 }, // sea green
  ICRyM: { hue: 345, sat: 0.6, light: 0.8 }, // maroon
  ICI: { hue: 46, sat: 0.75, light: 1.25 }, // yellow
  Sabato: { hue: 210, sat: 0.08, light: 1.5 }, // silver
  Beninson: { hue: 22, sat: 0.8, light: 1.25 }, // orange
  OESPU: { hue: 180, sat: 0.6, light: 0.85 }, // petrol
  Otra: { hue: 30, sat: 0.3, light: 1.05 }, // brown
};
export const MEMBER_DYE: Dye = { hue: 250, sat: 0.12, light: 0.5 }; // black: signed in, no UNSAM profile

/** The uniform someone plays with; undefined is the one in the drawings, for guests. */
export const dyeFor = (player: { school?: School; skin?: string } | null | undefined): Cloth | undefined =>
  player ? (player.skin && SKINS[player.skin]?.cloth) || ((player.school && SCHOOL_DYES[player.school]) ?? MEMBER_DYE) : undefined;

/** Whether they wear the banana instead of the cap. */
export const bananaFor = (player: { skin?: string } | null | undefined) => !!player?.skin && !!SKINS[player.skin]?.banana;

/** Recolours the cloth in RGBA pixels, in place. The uniform is the only bluish thing drawn: skin, hair and boots stay. */
export function dyePixels(px: Uint8ClampedArray | Uint8Array, cloth: Cloth, width: number) {
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2], max = Math.max(r, g, b), min = Math.min(r, g, b);
    // Bluish, and neither the black outline nor a grey buckle.
    if (b !== max || r < g - 4 || max < 40 || max - min < 12) continue;
    const dye = typeof cloth === 'function' ? cloth((i / 4) % width, Math.floor(i / 4 / width)) : cloth;
    const l = Math.min(0.85, ((max + min) / 510) * dye.light), c = (1 - Math.abs(2 * l - 1)) * dye.sat;
    const channel = (n: number) => {
      const k = (n + dye.hue / 30) % 12;
      return Math.round(255 * (l - (c / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    px[i] = channel(0);
    px[i + 1] = channel(8);
    px[i + 2] = channel(4);
  }
}
