import { expect, test } from 'vitest';
import { defaultKeys, padActions, withKey } from './actions';

test('reassigning a bound key swaps the two actions and preserves unbound and reserved keys', () => {
  const keys = defaultKeys();
  const swapped = withKey(keys, 'run', 'Space');
  expect(swapped.run).toBe('Space');
  expect(swapped.loft).toBe('KeyR');
  expect(withKey(swapped, 'run', 'Tab')).toBe(swapped);
  expect(withKey(swapped, 'run', 'KeyF').run).toBe('KeyF');
  expect(keys.run).toBe('KeyR');
});

test('a standard gamepad shares move, shot, run, pause and navigation actions', () => {
  const buttons = Array.from({ length: 16 }, (_, index) => ({
    pressed: [0, 1, 2, 3, 4, 5, 9, 14].includes(index),
    touched: false,
    value: 0,
  }));
  expect(padActions({ axes: [0.23, -0.7], buttons })).toEqual(
    new Set(['primary', 'back', 'loft', 'run', 'previous', 'next', 'pause', 'up', 'left']),
  );
  expect(padActions({ axes: [-0.13, 0.2], buttons: [] }).size).toBe(0);
});
