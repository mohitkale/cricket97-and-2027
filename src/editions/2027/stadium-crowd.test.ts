import { expect, test } from 'vitest';
import { stadiumSeats } from '../../game/stadium-seating';
import { crowdExcitement, crowdResponse } from './stadium-crowd';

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
