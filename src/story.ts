// Operación Miguelete: one campus zone per level, then "horas extra" on loop.
// Fiction inspired by the boar that crossed Campus Miguelete on 14/6/2018. No real people.
import { MORDOR_LEVEL } from './config';
import type { Obstacle } from './logic/board';

/** obstacles: what blocks the way in this zone's background, in cells (traced from the drawing). */
export interface Zone { name: string; intro: string; tint: number; background: string; obstacles: Obstacle[] }

const tree = (x: number, y: number, r = 0.5): Obstacle => ({ kind: 'circle', x, y, r });

// Traced on art/fondo-N.png (dev build: press O in game to see them over the drawing).
const TORNAVIA: Obstacle[] = [
  { kind: 'arena', x: 7.5, y: 6.56, a: 8.79, b: 5.16 }, // the ring building around the courtyard
  { kind: 'circle', x: 7.41, y: 6.04, r: 3.0 }, // turntable pit
  // bleachers, wider at the bottom
  { kind: 'rect', x: 0, y: 3.6, w: 2.2, h: 2.2 }, { kind: 'rect', x: 0, y: 5.8, w: 3.1, h: 2.2 },
  { kind: 'rect', x: 12.8, y: 3.6, w: 2.2, h: 2.2 }, { kind: 'rect', x: 11.9, y: 5.8, w: 3.1, h: 2.2 },
  tree(2.72, 2.17), tree(4.01, 1.64), tree(10.04, 1.52), tree(11.04, 1.64), tree(12.15, 2.23),
  tree(1.61, 9.02, 0.7), tree(13.27, 8.9, 0.7),
  tree(4.71, 11.2, 0.35), tree(10.7, 11.0, 0.35), tree(12.86, 10.3, 0.35), tree(12.97, 2.93, 0.35),
];

/** Zones with their own drawing; the rest still use the TP background with a tint. */
const ART: Record<number, Pick<Zone, 'background' | 'obstacles'>> = { 1: { background: 'fondo-1', obstacles: TORNAVIA } };

const ZONES: Omit<Zone, 'background' | 'obstacles'>[] = [
  { name: 'Tornavía', tint: 0xffffff, intro: 'Junio de 2018. Un jabalí cruzó el arroyo y apareció en el patio del Tornavía. Encerralo sin lastimarlo antes de que termine tu turno.' },
  { name: 'Laboratorios', tint: 0xd8e4ff, intro: 'Se metió entre los laboratorios. Ahora son dos y no quieren saber nada con la ciencia.' },
  { name: 'Comedor', tint: 0xffe2c4, intro: 'Olieron el choripán del comedor y vinieron con amigas: aparecieron las ratas, que saltan.' },
  { name: 'Biblioteca', tint: 0xe8dcc0, intro: 'Silencio en la biblioteca... salvo por los gruñidos. Los jabalíes se escapan si te acercás: usá las trampas.' },
  { name: 'Estacionamiento', tint: 0xc8c8d0, intro: 'Corren entre los autos. Un mate te da tiempo extra; una credencial, otra trampa.' },
  { name: 'Calle Francia', tint: 0xffc8c8, intro: 'Están llegando al mural de la calle Francia. Si atrapás varios seguidos, el combo multiplica los puntos.' },
];

export function zoneFor(level: number): Zone {
  if (level >= MORDOR_LEVEL)
    return { name: 'Mordor', tint: 0xffffff, background: 'mordor', obstacles: [], intro: 'Nadie sabe cómo llegaste acá. Los jabalíes, tampoco.' };
  const z = ZONES[level - 1];
  if (z) return { ...z, ...(ART[level] ?? { background: 'tornaviasConBarra', obstacles: [] }) };
  return {
    name: `Horas extra ${level - ZONES.length}`, tint: 0xd0d8ff, background: 'tornaviasConBarra', obstacles: [],
    intro: 'Llegan más desde el arroyo. Seguí hasta que te alcance el turno.',
  };
}
