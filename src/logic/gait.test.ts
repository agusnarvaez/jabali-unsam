import { expect, test } from 'vitest';
import { stride } from './gait';

test('stride hits the key poses, the other leg is half a stride behind, and the loop has no jump', () => {
  expect(stride(0)).toEqual({ hip: 24, knee: 0, bob: 0 });
  expect(stride(1 / 8)).toEqual({ hip: 14, knee: 22, bob: -1 });
  expect(stride(0.5).hip).toBe(-24);
  expect(stride(-0.25)).toEqual(stride(0.75));
  const [end, start] = [stride(0.99999), stride(0)];
  expect(end.hip).toBeCloseTo(start.hip, 2);
  expect(end.knee).toBeCloseTo(start.knee, 2);
  expect(end.bob).toBeCloseTo(start.bob, 2);
});
