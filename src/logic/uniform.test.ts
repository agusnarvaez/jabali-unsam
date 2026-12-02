import { describe, expect, it } from 'vitest';
import { MEMBER_DYE, SCHOOL_DYES, dyeFor, dyePixels } from './uniform';
import { SCHOOLS } from './unsam';

const dyed = (rgb: number[], dye = SCHOOL_DYES.EH) => {
  const px = Uint8Array.from([...rgb, 200]);
  dyePixels(px, dye, 1);
  return [...px];
};

describe('uniforms', () => {
  it('each school has its own, different from the others and from the plain member one', () => {
    expect(Object.keys(SCHOOL_DYES)).toEqual(Object.keys(SCHOOLS));
    const all = [...Object.values(SCHOOL_DYES), MEMBER_DYE].map((d) => JSON.stringify(d));
    expect(new Set(all).size).toBe(all.length);
  });
  it('guests wear the one drawn, players the member one or their school\'s', () => {
    expect(dyeFor(null)).toBeUndefined();
    expect(dyeFor({})).toBe(MEMBER_DYE);
    expect(dyeFor({ school: 'EH' })).toBe(SCHOOL_DYES.EH);
  });
  it('dyes the cloth and leaves skin, hair, boots, outlines and greys as they are', () => {
    const [r, g, b, a] = dyed([72, 68, 100]);
    expect(r).toBeGreaterThan(Math.max(g, b) + 30); // EH is red
    expect(a).toBe(200);
    for (const rgb of [[240, 170, 120], [90, 60, 45], [10, 8, 14], [128, 128, 130]]) expect(dyed(rgb)).toEqual([...rgb, 200]);
  });
});
