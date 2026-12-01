import { describe, expect, it } from 'vitest';
import { padDirs } from './pad';

describe('padDirs', () => {
  it('maps the finger to 8 directions around the centre', () => {
    expect(padDirs(0, 0, 10)).toEqual([]);
    expect(padDirs(30, 0, 10)).toEqual(['right']);
    expect(padDirs(0, -30, 10)).toEqual(['up']);
    expect(padDirs(-30, 30, 10)).toEqual(['left', 'down']);
    expect(padDirs(30, -28, 10)).toEqual(['right', 'up']);
    expect(padDirs(-30, -5, 10)).toEqual(['left']);
  });
});
