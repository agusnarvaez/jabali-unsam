// Uniforms won by playing. Same ids as the skins rules in firestore.rules (skins.test.ts checks).
import type { Cloth } from './uniform';

/** What a player has done so far. `days`: how many different days they saved a run of the daily challenge. */
export interface Feats { best: number; level: number; days: number }
export interface Skin { name: string; how: string; cloth: Cloth; banana?: boolean; won: (f: Feats) => boolean }

/** Blotches: smooth noise made of a few waves, always the same. */
const blotch = (x: number, y: number) => Math.sin(x / 13 + Math.sin(y / 9) * 1.7) + Math.sin(y / 11 + Math.sin(x / 15) * 2.1);

export const SKINS: Record<string, Skin> = {
  cuadros: {
    name: 'Cuadros', how: 'Guardá un puntaje en el desafío del día', won: (f) => f.days >= 1,
    cloth: (x, y) => ((Math.floor(x / 22) + Math.floor(y / 22)) % 2 ? { hue: 185, sat: 0.7, light: 1.3 } : { hue: 300, sat: 0.6, light: 1.2 }),
  },
  noche: {
    name: 'Noche', how: 'Guardá puntajes en 3 desafíos distintos', won: (f) => f.days >= 3,
    cloth: (x, y) => ((x * 7 + y * 13) % 97 < 3 ? { hue: 50, sat: 0.9, light: 2.4 } : { hue: 250, sat: 0.6, light: 0.7 }),
  },
  rayas: {
    name: 'Rayas', how: 'Hacé 500 puntos', won: (f) => f.best >= 500,
    cloth: (_x, y) => (Math.floor(y / 16) % 2 ? { hue: 0, sat: 0.02, light: 2.1 } : { hue: 250, sat: 0.1, light: 0.6 }),
  },
  oro: {
    name: 'Oro', how: 'Hacé 1500 puntos', won: (f) => f.best >= 1500,
    cloth: (x, y) => ({ hue: 46, sat: 0.9, light: 1.35 + Math.sin((x + y) / 18) * 0.35 }),
  },
  camuflado: {
    name: 'Camuflado', how: 'Llegá al nivel 6', won: (f) => f.level >= 6,
    cloth: (x, y) => {
      const b = blotch(x, y);
      return b > 0.6 ? { hue: 35, sat: 0.35, light: 0.8 } : b < -0.5 ? { hue: 95, sat: 0.35, light: 0.75 } : { hue: 75, sat: 0.35, light: 1.15 };
    },
  },
  fuego: {
    name: 'Fuego', how: 'Llegá al nivel 12', won: (f) => f.level >= 12,
    cloth: (x, y) => ({ hue: 26 + Math.sin(y / 26 + Math.sin(x / 14) * 1.2) * 24, sat: 0.9, light: 1.3 }),
  },
  // Inspired by the shirts UNSAM teams wear (no logos or sponsors) and by the boar mural on Francia street.
  deportes: {
    name: 'Deportes', how: 'Hacé 300 puntos', won: (f) => f.best >= 300,
    cloth: (x, y) => (Math.sin((x + y * 2) / 9) + Math.sin((x - y * 0.6) / 14) * 0.9 > 0.95 ? { hue: 210, sat: 0.1, light: 3.2 } : { hue: 214, sat: 0.85, light: 1.3 }),
  },
  titular: {
    name: 'Titular', how: 'Hacé 800 puntos', won: (f) => f.best >= 800,
    cloth: (_x, y) => (Math.floor(y / 18) % 2 ? { hue: 203, sat: 0.8, light: 1.6 } : { hue: 203, sat: 0.1, light: 3.2 }),
  },
  suplente: {
    name: 'Suplente', how: 'Llegá al nivel 4', won: (f) => f.level >= 4,
    cloth: (x, y) => (blotch(x * 1.4, y * 1.4) > 0.3 ? { hue: 200, sat: 0.4, light: 0.95 } : { hue: 215, sat: 0.3, light: 0.5 }),
  },
  arquero: {
    name: 'Arquero', how: 'Llegá al nivel 8', won: (f) => f.level >= 8,
    cloth: (x, y) => ((x + y) % 40 < 5 ? { hue: 325, sat: 0.8, light: 1.1 } : { hue: 335, sat: 0.85, light: 1.75 }),
  },
  mural: {
    name: 'Mural', how: 'Guardá puntajes en 5 desafíos distintos', won: (f) => f.days >= 5,
    cloth: (x, y) => ({ hue: Math.round((blotch(x, y) + 2) * 2) * 47, sat: 0.8, light: 1.4 }),
  },
  // Just graduated: the banana instead of the cap (scenes/banana.ts), flour and egg all over.
  recibido: {
    name: 'Recibido', how: 'Hacé 2000 puntos', won: (f) => f.best >= 2000, banana: true,
    cloth: (x, y) => {
      const b = blotch(x * 1.2, y * 1.2);
      return b > 0.4 ? { hue: 45, sat: 0.08, light: 3.2 } : b < -1.1 ? { hue: 46, sat: 0.95, light: 2 } : { hue: 222, sat: 0.35, light: 0.9 };
    },
  },
};

/** The skins these feats win that were not won yet. */
export const newlyWon = (won: string[], feats: Feats) => Object.keys(SKINS).filter((id) => !won.includes(id) && SKINS[id].won(feats));
