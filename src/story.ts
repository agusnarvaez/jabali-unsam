// Operación Miguelete: one campus zone per level, then "horas extra" on loop.
// Fiction inspired by the boar that crossed Campus Miguelete on 14/6/2018. No real people.
import { MORDOR_LEVEL } from './config';
import type { Obstacle } from './logic/board';

/** obstacles: what blocks the way in this zone's background, in cells (traced from the drawing). */
export interface Zone { name: string; intro: string; tint: number; background: 'tornaviasConBarra' | 'mordor'; obstacles: Obstacle[] }

const ZONES: Omit<Zone, 'background' | 'obstacles'>[] = [
  { name: 'Tornavías', tint: 0xffffff, intro: 'Junio de 2018. Un jabalí cruzó el arroyo y apareció en el Tornavías. Encerralo sin lastimarlo antes de que termine tu turno.' },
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
  if (z) return { ...z, background: 'tornaviasConBarra', obstacles: [] };
  return {
    name: `Horas extra ${level - ZONES.length}`, tint: 0xd0d8ff, background: 'tornaviasConBarra', obstacles: [],
    intro: 'Llegan más desde el arroyo. Seguí hasta que te alcance el turno.',
  };
}
