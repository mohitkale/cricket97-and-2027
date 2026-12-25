import { expect, test } from 'vitest';
import { leadCommentary, matchCalls } from './match-calls';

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

test('a long spell keeps one commentator, including the reserve calls', () => {
  const next = leadCommentary();
  const calls = Array.from({ length: 45 }, (_, ball) =>
    next({ kind: 'boundary', ball, runs: 6, result: 'six' }),
  );
  expect(calls.every((c) => c?.voice === 'lead' && c.text.toLowerCase().includes('six'))).toBe(
    true,
  );
  expect(new Set(calls.map((c) => c?.file))).toEqual(
    new Set(['match-calls.mp3', 'lead-calls.mp3']),
  );
  expect(next({ kind: 'extra', ball: 46, runs: 1, result: 'a no-ball' })?.text).toBe('No ball!');
});
