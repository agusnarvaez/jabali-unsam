import { describe, expect, it } from 'vitest';
import { byCareer, bySchool } from './rankingStats';

const rows = [
  { nickname: 'Ana', best: 800, tag: 'ECyT', career: 'lic-software' },
  { nickname: 'Beto', best: 200, tag: 'ECyT', career: 'ing-ambiental' },
  { nickname: 'Caro', best: 600, tag: 'EH', career: 'lic-filosofia' },
  { nickname: 'Dani', best: 400, tag: 'EHyS', career: 'ing-ambiental' },
  { nickname: 'Eli', best: 900, tag: 'EH', career: 'posgrado' },
  { nickname: 'Sin', best: 5000 }, // no UNSAM profile: not in any group
];

describe('ranking by school and career', () => {
  it('adds up each school, with average, players and champion, biggest total first', () => {
    expect(bySchool(rows)).toEqual([
      { key: 'EH', total: 1500, avg: 750, players: 2, champion: { nickname: 'Eli', best: 900 } },
      { key: 'ECyT', total: 1000, avg: 500, players: 2, champion: { nickname: 'Ana', best: 800 } },
      { key: 'EHyS', total: 400, avg: 400, players: 1, champion: { nickname: 'Dani', best: 400 } },
    ]);
  });
  it('keeps the same career apart in each school and leaves posgrado out', () => {
    expect(byCareer(rows).map((g) => g.key)).toEqual(['ECyT/lic-software', 'EH/lic-filosofia', 'EHyS/ing-ambiental', 'ECyT/ing-ambiental']);
  });
});
