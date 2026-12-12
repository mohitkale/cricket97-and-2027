import { expect, test } from 'vitest';
import { stadiumSeats } from '../../game/stadium-seating';
import { GROUND } from '../../sim/agents/field';
import {
  chasePressure,
  crowdAttention,
  crowdExcitement,
  crowdResponse,
  squadCamera,
} from './stadium-crowd';

test('a live final over lifts the right section after a dot or a scoring shot', () => {
  const tight = chasePressure(8, 6);
  expect(tight).toBeGreaterThan(0.8);
  expect(chasePressure(7, 1)).toBe(0);
  expect(chasePressure(0, 5)).toBe(0);
  expect(chasePressure(15, 16)).toBe(0);
  expect(crowdResponse('FOUR', tight).peak).toBeGreaterThan(crowdResponse('FOUR').peak);
  expect(crowdResponse('DOT', tight).fielding).toBe(1);
  expect(crowdResponse('RUN', tight).batting).toBe(1);
  expect(crowdResponse('WIN', tight).peak).toBe(1);
});

test('camera respects opt outs and lets the other side celebrate immediately', () => {
  const last = { team: 'India', ball: 2 };
  expect(squadCamera(false, false, 'India', 1)).toBe(false);
  expect(squadCamera(true, true, 'India', 1)).toBe(false);
  expect(squadCamera(true, false, 'India', 3, last)).toBe(false);
  expect(squadCamera(true, false, 'Australia', 3, last)).toBe(true);
  expect(squadCamera(true, false, 'India', 4, last)).toBe(true);
});

test('the large bowl has twenty thousand phone seats and a denser desktop tier', () => {
  expect(stadiumSeats('stadium', true).length / 4).toBe(20_000);
  expect(stadiumSeats('stadium', false).length / 4).toBe(28_000);
  expect(stadiumSeats('coastal', true).length).toBeLessThan(stadiumSeats('stadium', true).length);
  expect(stadiumSeats('riverside', true).length).toBeLessThan(stadiumSeats('coastal', true).length);
});

test('a six puts the crowd on its feet within half a second, then settles', () => {
  expect(crowdExcitement(-0.1, 1)).toBe(0);
  expect(crowdExcitement(0.31, 1)).toBeGreaterThan(0.73);
  expect(crowdExcitement(0.34, 1)).toBe(1);
  expect(crowdExcitement(5, 1)).toBe(0);
});

test('only the successful side stands, and sixes get the biggest response', () => {
  const six = crowdResponse('SIX');
  const four = crowdResponse('FOUR');
  const wicket = crowdResponse('WICKET');
  for (const response of [four, six]) {
    expect(response.peak * response.batting).toBeGreaterThan(0.5);
    expect(response.peak * response.fielding).toBeLessThan(0.18);
  }
  expect(wicket.peak * wicket.fielding).toBeGreaterThan(0.73);
  expect(wicket.peak * wicket.batting).toBeLessThan(0.18);
  expect(six.peak).toBeGreaterThan(Math.max(four.peak, wicket.peak));
});

test('incoming balls rouse the nearest stand before a score, mirrored when the end changes', () => {
  const z = GROUND.centre.z;
  const ball = { x: 62, y: 0.04, z: z + 18 };
  const first = crowdAttention(ball, false)!;
  const other = crowdAttention(ball, true)!;
  expect(first.strength).toBeGreaterThan(0.95);
  expect(first.strength).toBeLessThanOrEqual(1);
  expect(first.x).toBeCloseTo(-other.x);
  expect(first.z + other.z).toBeCloseTo(2 * z);
  expect(first.pan).toBeLessThan(-0.85);
  expect(other.pan).toBeCloseTo(-first.pan);
  expect(Math.hypot(first.x, first.z - z)).toBeCloseTo(74);
  expect(crowdAttention({ x: 2, y: 1, z }, false)).toBeUndefined();
  const skied = crowdAttention({ x: 0, y: 26, z }, true)!;
  expect(skied.strength).toBeGreaterThan(0.5);
  expect(skied.pan).toBeCloseTo(0);
});
