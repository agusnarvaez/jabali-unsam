import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAREERS, ROLES, SCHOOLS, isUnsamEmail } from './unsam';

describe('UNSAM profile', () => {
  it('uses the same lists as firestore.rules', () => {
    const rules = readFileSync('firestore.rules', 'utf8');
    const list = (field: string) => JSON.parse(rules.match(new RegExp(String.raw`d\.${field} in (\[[^\]]*\])`))![1].replaceAll("'", '"'));
    expect(list('role')).toEqual(Object.keys(ROLES));
    expect(list('school')).toEqual(Object.keys(SCHOOLS));
    const map = rules.match(/function careersOf\(\) \{\s*return (\{[\s\S]*?\});/)![1];
    const careers = JSON.parse(map.replaceAll("'", '"'));
    expect(careers).toEqual(Object.fromEntries(Object.entries(CAREERS).map(([s, c]) => [s, Object.keys(c)])));
  });
  it('recognises university accounts only', () => {
    expect(isUnsamEmail('ana@estudiantes.unsam.edu.ar')).toBe(true);
    expect(isUnsamEmail('Ana@UNSAM.edu.ar')).toBe(true);
    for (const bad of ['ana@gmail.com', 'ana@unsam.edu.ar.evil.com', 'ana@otro.unsam.edu.ar', '', null])
      expect(isUnsamEmail(bad)).toBe(false);
  });
});
