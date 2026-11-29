import { expect, test } from 'vitest';
import { appendPracticeReturn } from '../game/practice-return';
import { fieldFixture } from './field-fixtures';

test.each(['bowler', 'striker'] as const)(
  'a routine pickup is thrown to the selected %s end without changing the result',
  (end) => {
    const { field, frames, play } = fieldFixture('gather', 1, undefined, {
      automatic: false,
      commands: [],
    });
    expect(play?.runs).toBe(0);
    const count = frames.length;
    const last = frames.at(-1)?.time;
    const flight = appendPracticeReturn(field, frames, {}, end);
    if (!flight) throw new Error('Expected possession and return');
    const receiver = end === 'bowler' ? field.bowler : field.keeper;
    expect(flight.dead).toBe(last);
    expect(flight.start).toBeGreaterThan(flight.dead);
    expect(flight.end).toBeGreaterThan(flight.start);
    expect(frames.length).toBeGreaterThan(count);
    const take = field.track.get(receiver)?.events.at(-1);
    expect(take?.kind).toBe('take');
    expect(take?.time).toBe(flight.end);
    expect(frames.at(-1)?.pos).toEqual(take?.ball);
    expect(field.wicket).toBeNull();
    expect(play?.events.some(({ type }) => type === 'throw')).toBe(false);
    expect(appendPracticeReturn(field, frames, {}, end)).toBeNull();
  },
);

test('a boundary or a wicket ends play without a routine return', () => {
  const { field, frames } = fieldFixture('gather', 1, undefined, {
    automatic: false,
    commands: [],
  });
  const count = frames.length;
  expect(appendPracticeReturn(field, frames, { boundary: 4 })).toBeNull();
  expect(appendPracticeReturn(field, frames, { dismissal: { kind: 'caught' } })).toBeNull();
  expect(frames).toHaveLength(count);
});
