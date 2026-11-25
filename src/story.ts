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

const rect = (x: number, y: number, w: number, h: number): Obstacle => ({ kind: 'rect', x, y, w, h });
const TANQUES: Obstacle[] = [
  { kind: 'circle', x: 2.6, y: 2.9, r: 2.7 }, rect(4.0, 3.6, 1.9, 2.0), // Auditorio Tanque + its entrance
  { kind: 'circle', x: 12.7, y: 8.0, r: 3.0 }, rect(8.2, 6.5, 1.6, 2.2), // MicroLab + its entrance
  tree(6.2, 1.4, 1.0), tree(12.7, 1.1, 0.9), tree(14.8, 2.0, 0.6), tree(13.4, 4.5, 0.6),
  tree(1.4, 9.9, 1.2), tree(3.3, 10.8, 1.0), tree(4.6, 11.2), tree(9.5, 9.9, 0.55), tree(14.3, 10.3, 1.0), tree(12.8, 11.3, 0.6),
  tree(0.4, 5.3, 0.4), tree(2.5, 5.9, 0.45),
  rect(9.0, 2.5, 1.1, 0.6), rect(1.0, 6.7, 1.1, 0.7), rect(7.2, 9.4, 1.1, 0.6), // benches
  tree(10.4, 2.3, 0.25), tree(0.65, 6.8, 0.25), tree(6.85, 9.3, 0.25), // lamp posts
];

const lamp = (x: number, y: number) => tree(x, y, 0.25);
const COMEDOR: Obstacle[] = [
  rect(0, 0, 6.0, 6.1), rect(6.0, 1.8, 1.8, 4.1), // Mensa pavilion, its deck with tables and the sail shades
  rect(14.2, 0, 0.8, 12), rect(13.6, 2.8, 0.7, 3.2), // building on the right
  tree(13.7, 2.0), tree(14.1, 7.1, 0.45), tree(14.5, 8.7, 0.45), tree(13.3, 0.5, 0.8),
  tree(1.3, 11.3, 0.8), tree(10.5, 11.7), tree(11.6, 11.3, 0.7), tree(13.2, 10.9, 0.8), tree(14.4, 10.1, 0.9),
];
const CARPA: Obstacle[] = [
  // the tent is an oval: three overlapping circles, plus the entrance arches
  { kind: 'circle', x: 3.6, y: 3.0, r: 2.4 }, { kind: 'circle', x: 7.5, y: 2.6, r: 2.9 }, { kind: 'circle', x: 11.4, y: 3.0, r: 2.4 },
  rect(5.6, 5.0, 4.3, 1.1),
  tree(3.4, 5.9, 0.8), // ring sculpture
  tree(2.1, 5.3), tree(10.7, 6.1), tree(11.5, 5.9), tree(2.9, 10.7, 0.45), tree(12.2, 10.7, 0.45),
  lamp(1.33, 4.7), lamp(13.4, 5.3), lamp(3.6, 9.8), lamp(11.4, 9.8),
  tree(0.8, 1.2, 1.0), tree(0.3, 2.9, 0.6), tree(0.8, 11.5, 0.9), tree(0.3, 10.5, 0.6), tree(14.1, 11.3, 0.9),
];
const LABS: Obstacle[] = [
  rect(0, 0, 2.3, 4.0), rect(0, 3.0, 2.1, 6.0), rect(1.1, 7.2, 1.3, 1.9), rect(2.0, 0, 2.85, 6.3), // labs on the left
  tree(4.7, 5.7, 0.3), rect(4.85, 2.2, 1.1, 1.3), // AC unit, gas tubes
  rect(2.05, 6.5, 2.3, 1.1), rect(3.05, 7.2, 0.95, 0.45), // planters, bench
  rect(10.05, 3.8, 1.1, 0.75), rect(10.25, 9.2, 1.1, 0.75), // tree planters
  rect(12.2, 4.5, 1.0, 1.5), rect(12.4, 6.25, 1.0, 1.55), // bushes, bike racks
  rect(12.45, 0, 2.55, 3), rect(12.8, 3, 2.2, 3), rect(13.4, 6, 1.6, 3), rect(14.1, 9, 0.9, 3), // slanted lab on the right
  rect(13.6, 8.9, 0.8, 0.9), tree(13.9, 10.3, 0.6), tree(0.7, 10.3, 0.9), // AC unit, grass, palm
];
const ENTRADA: Obstacle[] = [
  rect(0, 0, 3.6, 3.0), rect(4.4, 0, 6.4, 2.9), rect(11.35, 1.6, 3.65, 6.6), // buildings (the container one on the right)
  rect(0.15, 3.3, 1.5, 5.2), // parked cars
  rect(4.1, 2.85, 1.45, 0.7), rect(9.85, 2.85, 1.3, 0.7), rect(7.25, 3.0, 0.8, 0.55), // planters
  tree(3.9, 2.1, 0.6), tree(10.7, 2.4), tree(10.85, 4.4), tree(10.95, 5.2), rect(10.65, 5.7, 1.1, 1.4), // bushes, bike racks
  tree(11.7, 7.7, 0.3), tree(12.2, 8.1),
  // the fence along the avenue: two open gates (x 4.75–5.85 and 7.75–9.1) are the only ways out
  rect(0, 8.6, 4.75, 0.75), rect(5.85, 8.4, 1.9, 0.95), rect(9.1, 8.4, 5.9, 0.95),
  rect(6.1, 9.8, 0.85, 0.75), // the totem's base
  rect(2.55, 9.85, 0.9, 0.5), rect(13.2, 9.85, 0.95, 0.5), tree(0.27, 10.6, 0.2), // sidewalk trees, traffic light
];

/** Zones with their own drawing; the rest still use the TP background with a tint. */
const ART: Record<number, Pick<Zone, 'background' | 'obstacles'>> = {
  1: { background: 'fondo-1', obstacles: TORNAVIA },
  2: { background: 'fondo-2', obstacles: TANQUES },
  3: { background: 'fondo-3', obstacles: COMEDOR },
  4: { background: 'fondo-4', obstacles: CARPA },
  5: { background: 'fondo-5', obstacles: LABS },
  6: { background: 'fondo-6', obstacles: ENTRADA },
};

const ZONES: Omit<Zone, 'background' | 'obstacles'>[] = [
  { name: 'Tornavía', tint: 0xffffff, intro: 'Junio de 2018. Un jabalí cruzó el arroyo y apareció en el patio del Tornavía. Encerralo sin lastimarlo antes de que termine tu turno.' },
  { name: 'Auditorio Tanque', tint: 0xffffff, intro: 'Se escaparon hacia el Tanque y el MicroLab. Ahora son dos, y los edificios redondos son buenos para acorralarlos.' },
  { name: 'Comedor Mensa', tint: 0xffe2c4, intro: 'Olieron el choripán de la Mensa y vinieron con amigas: aparecieron las ratas, que pican en velocidad.' },
  { name: 'La Carpa', tint: 0xe8dcc0, intro: 'Se metieron alrededor de la Carpa. Escapan si te acercás: dejá trampas en los caminos y empujalos hacia ellas.' },
  { name: 'Laboratorios', tint: 0xc8c8d0, intro: 'Corren entre los laboratorios. Un mate te da tiempo extra; una credencial, otra trampa.' },
  { name: '25 de Mayo', tint: 0xffc8c8, intro: 'Están llegando a la entrada de 25 de Mayo. Si cruzan la reja, se van a la avenida: atrapalos antes. Seguidos, el combo multiplica.' },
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
