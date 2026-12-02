// The copa de escuelas line in the menu: what it says depends on who is looking.
import type { GroupStats } from './rankingStats';

/** join: sign in and fill in the UNSAM profile;  ranking: see the copa. `school` is whose icon goes with the text. */
export interface CupPitch { text: string; goal: 'join' | 'ranking'; school?: string }

const points = (n: number) => `${n} ${n === 1 ? 'punto' : 'puntos'}`;

/** `groups` is bySchool() (leader first); `school`, the player's, if they have a UNSAM profile. */
export function cupPitch(groups: GroupStats[], school?: string): CupPitch {
  const leader = groups[0];
  if (!leader) {
    return school
      ? { text: 'Copa UNSAM: nadie sumó todavía. ¡Abrí el marcador!', goal: 'ranking' }
      : { text: 'Copa UNSAM: nadie sumó todavía. ¿Estrenás a tu escuela?', goal: 'join' };
  }
  const leading = `Copa UNSAM: ${leader.key} va primera con ${points(leader.total)}`;
  if (!school) return { text: `${leading}. ¿Y tu escuela?`, goal: 'join', school: leader.key };
  // "Otra" has a profile but no school to play for.
  if (school === 'Otra') return { text: leading, goal: 'ranking', school: leader.key };

  const i = groups.findIndex((g) => g.key === school);
  if (i < 0) return { text: `${leading}. ${school} todavía no sumó`, goal: 'ranking', school };
  // Compared with the school right above, or with the second one when leading.
  const rival = groups[i === 0 ? 1 : i - 1];
  if (!rival) return { text: `Copa UNSAM: ${school} va primera. ¡Que no la alcancen!`, goal: 'ranking', school };
  const gap = Math.abs(rival.total - groups[i].total);
  if (!gap) return { text: `Copa UNSAM: ${school} y ${rival.key} empatan en ${points(rival.total)}`, goal: 'ranking', school };
  return {
    text: i === 0
      ? `Copa UNSAM: ${school} va primera, ${points(gap)} arriba de ${rival.key}`
      : `Copa UNSAM: ${school} va ${i + 1}.ª, a ${points(gap)} de ${rival.key}`,
    goal: 'ranking', school,
  };
}
