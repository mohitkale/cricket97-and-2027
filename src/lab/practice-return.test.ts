import { expect, test } from 'vitest';
import type { FieldKey, FieldTrace } from '../game/field-trace';
import type { PracticeFrame } from '../game/pace-practice';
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

test('after a body deflection the keeper checks the chase and takes the return from a clear mark', () => {
  const key = (z: number, time: number, dz: number): FieldKey => ({
    time,
    x: 0,
    z,
    dx: 0,
    dz,
    speed: 1,
    distance: time,
  });
  const bowler = [0, 1, 2, 3, 4].map((z, time) => key(z, time, 1));
  const keeper = [8, 7, 6, 5, 4].map((z, time) => key(z, time, -1));
  const ball = { x: 0, y: 0.036, z: 4 };
  const field: FieldTrace = {
    bowler: 0,
    keeper: 1,
    track: new Map([
      [0, { keys: bowler, events: [{ ...key(4, 4, 1), kind: 'gather', ball, aim: undefined }] }],
      [1, { keys: keeper, events: [] }],
    ]),
    running: [],
    wicket: null,
  };
  const frames: PracticeFrame[] = [{ time: 4, pos: ball, spin: { x: 0, y: 0, z: 0 }, bounces: 1 }];
  const outcome = { credit: 'leg-byes', runsRun: 1 } as const;
  expect(appendPracticeReturn(field, frames, outcome, undefined, true)).toBeTruthy();
  expect(keeper.map(({ z }) => z)).toEqual([8, 7, 6, 6, 6]);
  const take = field.track.get(1)?.events.at(-1);
  expect(take).toMatchObject({ kind: 'take', ball: { x: 0, z: 6 } });
  expect(frames.at(-1)?.pos).toEqual(take?.ball);
  expect(outcome.runsRun).toBe(1);
});
