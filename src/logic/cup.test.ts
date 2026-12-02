import { describe, expect, it } from 'vitest';
import { cupPitch } from './cup';
import { bySchool } from './rankingStats';

const groups = bySchool([
  { nickname: 'Ana', best: 800, tag: 'ECyT' }, { nickname: 'Caro', best: 500, tag: 'EH' }, { nickname: 'Dani', best: 100, tag: 'EHyS' },
]);

describe('copa line in the menu', () => {
  it('asks whoever has no profile to join', () => {
    expect(cupPitch(groups)).toEqual({ text: 'Copa UNSAM: ECyT va primera con 800 puntos. ¿Y tu escuela?', goal: 'join', school: 'ECyT' });
    expect(cupPitch([]).goal).toBe('join');
  });
  it('tells each school how it is doing', () => {
    expect(cupPitch(groups, 'ECyT').text).toBe('Copa UNSAM: ECyT va primera, 300 puntos arriba de EH');
    expect(cupPitch(groups, 'EH').text).toBe('Copa UNSAM: EH va 2.ª, a 300 puntos de ECyT');
    expect(cupPitch(groups, 'EHyS').text).toBe('Copa UNSAM: EHyS va 3.ª, a 400 puntos de EH'); // the one right above
    expect(cupPitch(groups, 'EPyG')).toMatchObject({ text: 'Copa UNSAM: ECyT va primera con 800 puntos. EPyG todavía no sumó', school: 'EPyG' });
  });
  it('covers a lone school, a tie, and a profile without a school', () => {
    expect(cupPitch(groups.slice(0, 1), 'ECyT').text).toContain('¡Que no la alcancen!');
    const tie = bySchool([{ nickname: 'A', best: 400, tag: 'ECyT' }, { nickname: 'B', best: 400, tag: 'EH' }]);
    expect(cupPitch(tie, 'EH').text).toBe('Copa UNSAM: EH y ECyT empatan en 400 puntos');
    expect(cupPitch(groups, 'Otra')).toMatchObject({ goal: 'ranking', school: 'ECyT' });
    expect(cupPitch([], 'EH').goal).toBe('ranking');
  });
});
