import { describe, expect, it } from 'vitest';
import { GUEST_SCORE_TTL, forgetGuestScore, keepGuestScore, readGuestScore } from './guestScore';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('guest score kept on the device', () => {
  it('keeps the best run only', () => {
    const s = memory();
    keepGuestScore(400, 3, s, 0);
    keepGuestScore(200, 2, s, 1);
    expect(readGuestScore(s, 2)).toEqual({ best: 400, level: 3, at: 0 });
    keepGuestScore(900, 5, s, 3);
    expect(readGuestScore(s, 4)?.best).toBe(900);
  });
  it('expires after a day, and then any new run replaces it', () => {
    const s = memory();
    keepGuestScore(900, 5, s, 0);
    expect(readGuestScore(s, GUEST_SCORE_TTL)).toBeNull();
    keepGuestScore(100, 1, s, GUEST_SCORE_TTL);
    expect(readGuestScore(s, GUEST_SCORE_TTL + 1)?.best).toBe(100);
  });
  it('ignores zero scores, junk in the storage and a missing storage', () => {
    const s = memory();
    keepGuestScore(0, 1, s, 0);
    expect(readGuestScore(s, 0)).toBeNull();
    s.setItem('guestScore', '{"best":"mucho"}');
    expect(readGuestScore(s, 0)).toBeNull();
    s.setItem('guestScore', 'no es json');
    expect(readGuestScore(s, 0)).toBeNull();
    expect(readGuestScore(null, 0)).toBeNull();
    keepGuestScore(100, 1, null, 0); // no throw
  });
  it('forgets it once uploaded', () => {
    const s = memory();
    keepGuestScore(400, 3, s, 0);
    forgetGuestScore(s);
    expect(readGuestScore(s, 1)).toBeNull();
  });
});
