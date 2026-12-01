// Operación Miguelete: one campus zone per level, in the order you would walk the campus, then "horas extra" on loop.
// Fiction inspired by the boar that crossed Campus Miguelete on 14/6/2018. No real people.
import { MORDOR_LEVEL } from './config';
import type { Door, Obstacle } from './logic/board';
import PROPS from './props.json';

/**
 * A straight lane something crosses now and then, from one side of the zone to the other: across at height `y` (cells),
 * or (marches only, down a street) up or down at column `x`.
 */
export type Lane = { kind: 'train' | 'bus' | 'march'; y: number } | { kind: 'march'; x: number };
/**
 * obstacles: what blocks the way in this zone's background, in cells (traced from the drawing).
 * map: where it is on the campus minimap (0–1 across, 0–1 down); the exit points toward the next zone's spot.
 * props: pieces of the background drawn again over the characters behind them (see Prop).
 * entry/exit: where the drawn path comes in and goes out, when it matters (otherwise: the exit toward the next zone on
 * the map, the entry opposite the previous zone's exit, both near the middle of their edge).
 */
export interface Zone {
  name: string; intro: string; tint: number; background: string; obstacles: Obstacle[]; map: { x: number; y: number }; lanes?: Lane[];
  entry?: Door; exit?: Door; props?: Prop[];
}

/**
 * Something tall in the background (a tree crown, a sculpture, the mast), cut out of it by scripts/import-art.mjs and
 * drawn on top again at x/y (its image's top-left, in cells), so whoever walks behind it is hidden. `ground`: the y
 * (cells) where it stands, which sorts it among the characters (they are sorted by their feet). src/props.json lists
 * them per background, with the shape of each cut.
 */
export interface Prop { key: string; x: number; y: number; ground: number }
type PropCut = { ground: number; box?: number[]; circles?: number[][]; poly?: number[][] };
/** Same image box as propBox in scripts/import-art.mjs (circles grown by its GROW, 1.2). */
const propsFor = (background: string): Prop[] =>
  ((PROPS as Record<string, PropCut[]>)[background] ?? []).map((p, n) => {
    const [x, y] = p.box ?? (p.circles ? [Math.min(...p.circles.map((c) => c[0] - c[2] * 1.2)), Math.min(...p.circles.map((c) => c[1] - c[2] * 1.2))]
      : [Math.min(...p.poly!.map((q) => q[0])), Math.min(...p.poly!.map((q) => q[1]))]);
    // the image starts at the whole pixel at or before the box, as cut
    return { key: `prop-${background}-${n}`, x: Math.max(0, Math.floor(x * 75)) / 75, y: Math.max(0, Math.floor(y * 75)) / 75, ground: p.ground };
  });

const tree = (x: number, y: number, r = 0.5): Obstacle => ({ kind: 'circle', x, y, r });
const rect = (x: number, y: number, w: number, h: number): Obstacle => ({ kind: 'rect', x, y, w, h });
/** A lamp post: as tall as it is drawn (h cells above its base), so nobody can stand behind it with his feet on it. */
const lamp = (x: number, y: number, h = 1.4) => rect(x - 0.12, y - h, 0.24, h + 0.12);

// Traced on art/fondo-N.png (dev build: press O in game to see them over the drawing).
const TORNAVIA: Obstacle[] = [
  { kind: 'arena', x: 7.5, y: 6.33, a: 8.98, b: 5.43 }, // the ring building: its edge follows where the grass meets the roof, and lets you out by the porch at the top
  // turntable pit, an oval: three overlapping circles, so the grass around it stays walkable
  { kind: 'circle', x: 7.45, y: 6.1, r: 2.5 }, { kind: 'circle', x: 5.9, y: 6.1, r: 1.85 }, { kind: 'circle', x: 9.0, y: 6.1, r: 1.85 },
  // bleachers, only the steps, which curve in toward the middle (the path between their two blocks leads up to them)
  rect(0, 3.6, 1.7, 0.5), rect(0, 4.1, 2.25, 1.1), rect(0, 5.2, 1.85, 2.75),
  rect(13.3, 3.6, 1.7, 0.5), rect(12.75, 4.1, 2.25, 1.1), rect(13.15, 5.2, 1.85, 2.75),
  tree(2.7, 2.85, 0.25), tree(4.0, 2.3, 0.25), tree(10.0, 2.25, 0.25), tree(11.05, 2.05, 0.25), tree(12.15, 2.85, 0.25), // trunks: crowns are props
  // the two big trees at the bottom block only by their trunk, so nobody gets boxed in between a crown and the ring
  tree(1.6, 9.95, 0.3), tree(13.3, 9.95, 0.3),
  tree(4.71, 11.2, 0.35), tree(10.7, 11.0, 0.35), tree(12.86, 10.3, 0.35), // bushes on the edge of the roof
];

// Big trees block by their trunk; their crowns are props (src/props.json), drawn over whoever walks behind them.
const TANQUES: Obstacle[] = [
  { kind: 'circle', x: 2.6, y: 2.9, r: 2.7 }, rect(4.0, 3.6, 1.9, 2.0), // Auditorio Tanque + its entrance
  { kind: 'circle', x: 12.7, y: 8.0, r: 3.0 }, rect(8.2, 6.5, 1.6, 2.2), // MicroLab + its entrance
  tree(6.1, 2.15, 0.3), tree(12.6, 1.3, 0.75), tree(14.85, 2.5, 0.3), tree(13.4, 4.5, 0.6), // the way out at the top right: between the 2nd and 3rd
  tree(1.35, 11.3, 0.3), tree(3.3, 11.65, 0.3), tree(4.6, 11.2), tree(9.5, 9.9, 0.55), tree(14.6, 11.5, 0.3), tree(12.8, 11.3, 0.6),
  tree(0.4, 5.3, 0.4), tree(2.5, 5.9, 0.45),
  rect(9.0, 2.5, 1.1, 0.6), rect(1.0, 6.7, 1.1, 0.7), rect(7.2, 9.4, 1.1, 0.6), // benches
  lamp(10.4, 2.3), lamp(0.65, 6.8), lamp(6.85, 9.3),
];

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
  rect(3.35, 6.6, 1.05, 0.35), // ring sculpture: its plinth (the rings are a prop, you walk behind them)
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
  rect(13.6, 8.9, 0.8, 0.9), tree(13.9, 10.3, 0.6), tree(0.65, 11.3, 0.35), // AC unit, grass, palm (its trunk; the fronds are a prop)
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

const VIAS: Obstacle[] = [
  rect(0, 0, 15, 5.95), // trees and grass behind the station fence: off limits
  rect(0, 5.9, 2.4, 1.45), rect(4.5, 5.9, 5.1, 1.45), rect(12.75, 5.9, 2.25, 1.45), // platform shelters with benches
  lamp(3.55, 7.2), lamp(11.45, 7.2), lamp(9.67, 7.1), rect(12.05, 6.9, 0.95, 0.5), // lamps, bin, bike rack
];
const RECTORADO: Obstacle[] = [
  rect(2.1, 0, 10.65, 4.4), // Rectorado with its columns
  tree(6.0, 8.7, 1.75), tree(8.95, 8.7, 1.75), // Mástil Firulete: its round platform
  tree(1.04, 5.9, 0.35), tree(0.73, 9.0, 0.35), tree(13.9, 5.9, 0.35), tree(14.2, 9.0, 0.35),
];
const ESCULTURAS: Obstacle[] = [
  rect(0, 0.5, 4.9, 2.0), rect(0, 2.5, 1.0, 1.7), // amphitheatre steps (its stage is walkable)
  tree(5.7, 0.8, 0.8), tree(7.9, 0.5, 0.6), tree(5.0, 2.3), // trees, bushes
  rect(8.85, 4.2, 1.8, 0.9), // blue mosaic totem
  rect(12.4, 3.4, 2.5, 1.3), // wire curtain
  rect(2.2, 6.3, 2.7, 1.2), // disc with a hole
  rect(1.8, 9.65, 1.0, 0.95), // loops
  rect(11.7, 8.6, 3.0, 1.5), // ring with triangles
  tree(7.04, 5.5, 0.4), tree(8.67, 6.2, 0.4), tree(6.24, 7.2, 0.4), tree(7.93, 7.6, 0.4), tree(9.27, 8.1, 0.4), // steel letters
  rect(6.5, 10.0, 1.3, 0.5), tree(6.2, 11.3, 0.3), tree(8.7, 11.2, 0.6), tree(9.3, 11.4), // bench, cube, bushes
  tree(0.5, 11.1, 0.7), tree(14.5, 10.8, 0.7),
  lamp(6.27, 3.7), lamp(0.3, 5.9), lamp(6.2, 9.0), lamp(11.64, 11.2),
];
const TRES_IA: Obstacle[] = [
  rect(0, 0, 2.0, 7.0), tree(1.47, 7.5, 0.2), rect(1.9, 0, 6.7, 6.7), // 3iA tower, its pillar, the main building
  rect(3.45, 6.9, 5.1, 1.0), tree(9.13, 5.73), // planter with bike racks, tree
  rect(11.9, 0.9, 3.1, 2.7), rect(11.75, 3.55, 3.25, 0.35), // lab module top right + its planter
  rect(12.3, 4.65, 2.7, 2.75), rect(11.4, 4.65, 0.9, 3.85), rect(12.3, 7.4, 2.7, 1.05), // lab module right + planters (the path left of the bike racks is open)
  rect(7.1, 8.25, 4.15, 2.85), // lab module bottom
  tree(5.9, 10.3, 0.7), tree(3.87, 10.3, 0.25), tree(6.7, 8.7), tree(14.7, 10.1, 0.6), tree(0.33, 10.9, 0.6), tree(10.8, 0.6, 0.3),
  lamp(10.4, 3.6, 2.1), lamp(4.67, 10.3, 2.4), lamp(12.24, 8.1, 2.4), // tall ones here
];
const AULARIO: Obstacle[] = [
  rect(0, 0, 2.95, 6.6), rect(4.0, 0, 3.07, 6.6), rect(8.65, 0, 3.1, 6.6), rect(12.7, 0, 2.3, 6.6), // the four naves
  // the passages between naves stay open: trees there count only by their trunk
  tree(3.53, 3.27, 0.2), lamp(2.87, 4.7), rect(3.5, 5.05, 0.4, 0.6), tree(3.2, 6.0, 0.3),
  tree(8.0, 3.07, 0.2), lamp(7.33, 4.73), lamp(7.6, 1.6), rect(7.6, 5.85, 0.75, 0.35), rect(7.6, 1.5, 0.7, 0.3), tree(8.0, 4.9, 0.3),
  tree(12.27, 2.8, 0.2), lamp(11.93, 1.45), rect(12.0, 5.3, 0.4, 0.6), tree(12.13, 4.8, 0.3),
  lamp(2.67, 8.85), lamp(11.93, 8.8), lamp(3.44, 11.2), lamp(12.9, 11.3), tree(3.1, 8.4, 0.25), // lamps, bin
  rect(0.4, 8.15, 1.35, 0.4), rect(1.25, 9.35, 1.1, 0.5), rect(9.35, 8.75, 1.0, 0.5), rect(6.55, 10.95, 1.65, 0.45), rect(13.95, 10.05, 1.0, 0.5), // benches
  tree(6.95, 9.6, 0.7), tree(6.07, 9.93, 0.4), tree(8.73, 10.0), tree(9.53, 10.4, 0.4), tree(14.53, 8.0, 0.6), tree(14.0, 9.27, 0.4),
];
const ITS: Obstacle[] = [
  rect(6.8, 1.65, 7.75, 3.55), rect(7.85, 5.2, 7.15, 1.5), rect(5.85, 2.8, 2.0, 3.7), // ITS, its ground floor, the stairs
  tree(10.07, 6.9, 0.45), tree(14.7, 2.1), tree(5.2, 2.47, 0.6), tree(6.27, 2.27), // trees, bushes
  rect(0, 2.0, 2.75, 1.0), rect(0, 4.4, 1.85, 1.4), rect(0, 6.1, 1.0, 2.5), tree(0.33, 9.2, 0.4), // planters, parked cars
  lamp(1.13, 3.73), lamp(4.5, 5.73), lamp(8.17, 8.2), lamp(2.37, 9.6), lamp(14.67, 9.6),
  tree(1.67, 10.87, 0.45), tree(4.64, 10.87, 0.45), tree(7.67, 10.87, 0.45), tree(10.73, 10.87, 0.45), tree(13.3, 10.87, 0.45), // sidewalk trees
];

const TDA: Obstacle[] = [
  rect(0, 1.0, 4.2, 2.0), rect(10.8, 1.0, 4.2, 2.0), // trees between the plaza and the tracks
  rect(4.24, 1.6, 2.83, 3.6), rect(7.9, 1.25, 2.87, 3.95), // TICA and TDA (the gap between them is passable)
  rect(0, 3.25, 1.8, 1.65), rect(13.2, 3.25, 1.8, 1.65), rect(0, 6.7, 0.5, 2.7), rect(14.5, 6.7, 0.5, 2.7), // planters
  rect(2.85, 4.75, 0.9, 0.3), rect(11.2, 4.75, 0.9, 0.3), rect(0, 5.6, 1.47, 0.65), rect(13.53, 5.6, 1.47, 0.65), // bollards, ramps
  rect(2.4, 5.85, 1.65, 0.4), rect(10.95, 5.85, 1.65, 0.4), rect(3.0, 10.1, 1.3, 0.3), rect(10.6, 10.1, 1.3, 0.3), // benches (the bottom ones leave room to walk past the planter)
  tree(3.09, 8.7, 0.4), tree(4.83, 8.7, 0.4), tree(6.6, 8.7, 0.4), tree(8.33, 8.7, 0.4), tree(10.04, 8.7, 0.4), tree(11.8, 8.7, 0.4),
  rect(4.95, 10.75, 5.01, 0.85), tree(0.47, 11.1, 0.6), tree(14.4, 11.1, 0.6), // long planter, corner bushes
  lamp(2.47, 4.25), lamp(12.5, 4.25), lamp(1.1, 8.3), lamp(13.87, 8.3), lamp(2.1, 10.7), lamp(12.87, 10.7),
];
const SOCIALES: Obstacle[] = [
  rect(0, 1.5, 2.15, 4.8), rect(1.67, 4.4, 2.2, 1.0), // Ciencias Sociales and its ramp
  rect(12.0, 1.5, 3.0, 2.5), rect(12.5, 4.0, 2.5, 1.0), rect(14.1, 5.0, 0.9, 1.25), rect(11.05, 4.4, 1.95, 1.0), // FAN and its ramp
  rect(2.9, 1.0, 8.3, 1.9), tree(2.53, 2.2, 0.45), tree(11.53, 2.2), // tree bed at the top
  rect(4.4, 4.6, 1.36, 0.87), rect(9.13, 4.6, 1.34, 0.87), rect(2.9, 9.6, 1.53, 1.07), rect(10.5, 9.6, 1.57, 1.07), // palm planters
  rect(2.0, 5.7, 2.7, 0.35), rect(10.2, 5.7, 2.8, 0.35), // bollards
  tree(0.6, 7.85, 0.4), tree(3.44, 7.85, 0.4), tree(5.87, 7.85, 0.4), tree(8.93, 7.85, 0.4), tree(11.57, 7.85, 0.4), tree(14.4, 7.85, 0.4),
  rect(0, 8.9, 2.0, 0.4), rect(12.96, 8.9, 2.04, 0.4), rect(5.17, 10.75, 1.85, 0.4), rect(7.87, 10.75, 1.9, 0.4), // benches
  rect(0, 9.85, 2.1, 1.4), rect(12.85, 9.85, 2.15, 1.4), // corner beds
  lamp(6.33, 5.0), lamp(8.6, 5.0), lamp(5.27, 10.0), lamp(9.8, 10.0),
];

/** The walk across the campus (see docs/niveles.md); zones without a drawing yet are left out. */
export const CAMPUS: Zone[] = ([
  { name: 'Tornavía', map: { x: 0.1, y: 0.6 }, exit: { side: 'up', at: 7.5 }, background: 'fondo-1', obstacles: TORNAVIA, tint: 0xffffff, intro: 'Junio de 2018. Un jabalí cruzó el arroyo y apareció en el patio del Tornavía. Encerralo sin lastimarlo antes de que termine tu turno.' },
  { name: 'Vías del Mitre', map: { x: 0.22, y: 0.18 }, lanes: [{ kind: 'train', y: 9.4 }, { kind: 'train', y: 10.5 }], background: 'fondo-vias', obstacles: VIAS, tint: 0xffffff, intro: 'Se escapó por el andén de la estación Miguelete. Ahora son dos, y no hay muchos lugares para acorralarlos.' },
  { name: 'Auditorio Tanque', map: { x: 0.2, y: 0.55 }, entry: { side: 'left', at: 8.0 }, exit: { side: 'up', at: 13.9 }, background: 'fondo-2', obstacles: TANQUES, tint: 0xffffff, intro: 'Se metieron entre el Tanque y el MicroLab, y aparecieron las ratas, que pican en velocidad.' },
  { name: 'Rectorado', map: { x: 0.27, y: 0.75 }, lanes: [{ kind: 'bus', y: 4.95 }, { kind: 'march', y: 4.95 }], entry: { side: 'right', at: 4.05 }, exit: { side: 'left', at: 10.35 }, background: 'fondo-rectorado', obstacles: RECTORADO, tint: 0xffffff, intro: 'Están en la explanada del Rectorado, abierta y sin rincones. Usá las trampas: dejalas en el camino y empujalos hacia ellas.' },
  { name: 'Parque de Esculturas', map: { x: 0.31, y: 0.5 }, entry: { side: 'up', at: 11.9 }, background: 'fondo-esculturas', obstacles: ESCULTURAS, tint: 0xffffff, intro: 'Se esconden entre las esculturas del campus. Un mate te da tiempo extra; una credencial te devuelve una trampa que ya cerró.' },
  { name: 'Comedor Mensa', map: { x: 0.36, y: 0.62 }, background: 'fondo-3', obstacles: COMEDOR, tint: 0xffffff, intro: 'Olieron el choripán de la Mensa. Si atrapás varios seguidos, el combo multiplica los puntos.' },
  { name: 'La Carpa', map: { x: 0.42, y: 0.8 }, background: 'fondo-4', obstacles: CARPA, tint: 0xffffff, intro: 'Dan vueltas alrededor de la Carpa. Acorralados contra una pared embisten: esquivalos y tacleálos cuando se cansan.' },
  { name: 'Laboratorios', map: { x: 0.46, y: 0.55 }, lanes: [{ kind: 'march', x: 7.6 }], background: 'fondo-5', obstacles: LABS, tint: 0xffffff, intro: 'Corren entre Bioseguridad y el IIB. Los pasillos entre edificios son buenos embudos.' },
  { name: '3iA y Nanoatelier', map: { x: 0.5, y: 0.4 }, background: 'fondo-3ia', obstacles: TRES_IA, tint: 0xffffff, intro: 'Se metieron entre los módulos de investigación. Cuidado con los pasillos angostos.' },
  { name: 'TDA y TICA', map: { x: 0.57, y: 0.32 }, lanes: [{ kind: 'bus', y: 7.35 }, { kind: 'march', y: 10.3 }], background: 'fondo-tda', obstacles: TDA, tint: 0xffffff, intro: 'Corren por la plaza seca entre la TDA y la TICA. Hay un pasillo angosto entre las dos torres: usalo para cortarles el paso.' },
  { name: 'Aulario', map: { x: 0.76, y: 0.45 }, lanes: [{ kind: 'bus', y: 7.3 }, { kind: 'march', y: 7.3 }], background: 'fondo-aulario', obstacles: AULARIO, tint: 0xffffff, intro: 'Corren por los pasillos entre las naves del Aulario: si entrás por uno, se escapan por el de al lado.' },
  { name: 'Ciencias Sociales', map: { x: 0.82, y: 0.7 }, lanes: [{ kind: 'bus', y: 6.65 }, { kind: 'march', y: 6.65 }], background: 'fondo-sociales', obstacles: SOCIALES, tint: 0xffffff, intro: 'Llegaron a Ciencias Sociales. La fila de árboles parte la plaza en dos: rodeala o metete entre los troncos.' },
  { name: 'Edificio ITS', map: { x: 0.9, y: 0.8 }, lanes: [{ kind: 'march', y: 11.1 }], background: 'fondo-its', obstacles: ITS, tint: 0xffffff, intro: 'Ya ven la avenida desde el ITS. Que no lleguen a la vereda.' },
  { name: '25 de Mayo', map: { x: 0.3, y: 0.93 }, lanes: [{ kind: 'march', y: 11.1 }], background: 'fondo-6', obstacles: ENTRADA, tint: 0xffffff, intro: 'Están llegando a la entrada de 25 de Mayo. Si cruzan la reja, se van a la avenida: atrapalos antes.' },
] as Zone[]).map((z) => ({ ...z, props: propsFor(z.background) }));

export function zoneFor(level: number): Zone {
  if (level >= MORDOR_LEVEL)
    return { name: 'Mordor', tint: 0xffffff, background: 'mordor', obstacles: [], map: { x: 0.5, y: 0.5 }, intro: 'Nadie sabe cómo llegaste acá. Los jabalíes, tampoco.' };
  const z = CAMPUS[level - 1];
  if (z) return z;
  // After the last zone: the same walk again, at dusk.
  const again = CAMPUS[(level - 1) % CAMPUS.length];
  return {
    ...again, name: `Horas extra: ${again.name}`, tint: 0xc8d0ff,
    intro: 'Se hizo de noche y siguen llegando desde el arroyo. Seguí hasta que te alcance el turno.',
  };
}
