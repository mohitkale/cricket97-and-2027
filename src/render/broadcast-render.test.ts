import { expect, test } from 'vitest';
import { lowerResolution, minimumScale } from './broadcast-render';

test('resolution responds to sustained slow frames and stays inside the selected tier', () => {
  expect(lowerResolution('desktop', 1, Array(120).fill(16))).toBe(1);
  expect(lowerResolution('desktop', 1, Array(119).fill(42))).toBe(1);
  expect(lowerResolution('desktop', 1, Array(120).fill(42))).toBe(0.89);
  expect(lowerResolution('phone', 0.69, Array(120).fill(46))).toBe(minimumScale('phone'));
  expect(lowerResolution('phone-low', 0.57, Array(120).fill(46))).toBe(minimumScale('phone-low'));
});
