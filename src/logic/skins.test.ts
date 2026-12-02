import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SKINS, newlyWon } from './skins';
import { MEMBER_DYE, SCHOOL_DYES, bananaFor, dyeFor, dyePixels } from './uniform';

const nothing = { best: 0, level: 1, days: 0 };

describe('skins', () => {
  it('uses the same ids as firestore.rules', () => {
    const ids = readFileSync('firestore.rules', 'utf8').match(/function skinIds\(\) \{ return (\[[^\]]*\]);/)![1];
    expect(JSON.parse(ids.replaceAll("'", '"'))).toEqual(Object.keys(SKINS));
  });
  it('are won by score, level and daily challenges, once', () => {
    expect(newlyWon([], nothing)).toEqual([]);
    expect(newlyWon([], { ...nothing, best: 500 })).toEqual(['rayas', 'deportes']);
    expect(newlyWon(['rayas', 'deportes'], { ...nothing, best: 1500 })).toEqual(['oro', 'titular']);
    expect(newlyWon([], { ...nothing, level: 6, days: 1 })).toEqual(['cuadros', 'camuflado', 'suplente']);
    expect(newlyWon([], { ...nothing, level: 8, days: 5 })).toEqual(['cuadros', 'noche', 'camuflado', 'suplente', 'arquero', 'mural']);
    expect(newlyWon([], { best: 99_999, level: 99, days: 99 })).toEqual(Object.keys(SKINS));
  });
  it('are worn instead of the school uniform; an unknown one is ignored', () => {
    expect(dyeFor({ school: 'EH', skin: 'oro' })).toBe(SKINS.oro.cloth);
    expect(dyeFor({ school: 'EH', skin: 'nada' })).toBe(SCHOOL_DYES.EH);
    expect(dyeFor({ skin: '' })).toBe(MEMBER_DYE);
    expect(dyeFor(null)).toBeUndefined();
    expect([{ skin: 'recibido' }, { skin: 'oro' }, { skin: '' }, null].map(bananaFor)).toEqual([true, false, false, false]);
  });
  it('have a pattern: the same cloth comes out in more than one colour', () => {
    for (const [id, skin] of Object.entries(SKINS)) {
      const px = new Uint8Array(96 * 96 * 4);
      for (let i = 0; i < px.length; i += 4) px.set([72, 68, 100, 255], i);
      dyePixels(px, skin.cloth, 96);
      const colours = new Set<string>();
      for (let i = 0; i < px.length; i += 4) colours.add(px.slice(i, i + 3).join());
      expect(colours.size, id).toBeGreaterThan(1);
    }
  });
});
