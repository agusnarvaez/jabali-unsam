import { describe, expect, it } from 'vitest';
import { challengeUrl, readChallenge } from './challenge';

describe('challenge link', () => {
  it('goes and comes back', () => {
    const url = challengeUrl('https://jabali.web.app/?reto=5#x', 1300, 'Jose');
    expect(url).toBe('https://jabali.web.app/?reto=1300&de=Jose');
    expect(readChallenge(new URL(url).search)).toEqual({ score: 1300, from: 'Jose' });
  });
  it('works without a name', () => {
    expect(readChallenge(new URL(challengeUrl('https://x.app/', 240)).search)).toEqual({ score: 240, from: '' });
  });
  it('rejects missing, broken and absurd scores', () => {
    for (const s of ['', '?reto=', '?reto=abc', '?reto=-5', '?reto=0', '?reto=12.5', '?reto=99999999']) expect(readChallenge(s)).toBeNull();
  });
  it('cleans the name', () => {
    expect(readChallenge('?reto=10&de=<script>niko923</script>')?.from).toBe('scriptniko923script');
    expect(readChallenge('?reto=10&de=Matías Pañi')?.from).toBe('Matías Pañi');
    expect(readChallenge(`?reto=10&de=${'a'.repeat(50)}`)?.from).toHaveLength(20);
  });
});
