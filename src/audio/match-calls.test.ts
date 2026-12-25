import { expect, test } from 'vitest';
import { matchCalls } from './match-calls';

test('specific calls wait for the decision and leave space for the other voices', () => {
  const next = matchCalls();
  const event = { kind: 'boundary' as const, result: 'six', runs: 6, ball: 1 };
  expect(next(event)?.text).toBe('All the way for six!');
  expect(next({ ...event, ball: 2 })?.text).toContain('Six more');
  expect(next({ ...event, ball: 31 })).toBeUndefined();
  expect(next({ ...event, ball: 32 })?.text).toBe('All the way for six!');
  expect(next({ ...event, ball: 33, chase: { needed: 0, balls: 2 } })?.text).toContain('finish');
  expect(next({ ...event, ball: 34, kind: 'wicket', result: 'run out', runs: 1 })?.text).toBe(
    'Run out!',
  );
  expect(next({ ...event, ball: 35, kind: 'extra', result: 'a no-ball', runs: 1 })).toBeUndefined();
  expect(
    next({
      ...event,
      ball: 36,
      kind: 'extra',
      result: 'a wide',
      runs: 1,
      chase: { needed: 0, balls: 3 },
    }),
  ).toBeUndefined();
  expect(
    next({ ...event, ball: 37, kind: 'dot', runs: 0, chase: { needed: 8, balls: 3 } })?.text,
  ).toContain('Pressure');
});
