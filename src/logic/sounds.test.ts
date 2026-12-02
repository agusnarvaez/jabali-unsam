import { expect, test } from 'vitest';
import { SOUND_NAMES, SOUND_RATE, soundSamples } from './sounds';

test.each(SOUND_NAMES)('%s is loud from the start, never clips and ends in silence', (name) => {
  const s = soundSamples(name).map(Math.abs);
  const max = s.reduce((a, b) => Math.max(a, b), 0);
  expect(max).toBeLessThanOrEqual(1);
  expect(s.slice(0, SOUND_RATE * 0.04).reduce((a, b) => Math.max(a, b), 0)).toBeGreaterThan(max * 0.5);
  expect(s.at(-1)).toBeLessThan(0.01);
});
