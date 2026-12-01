import { expect, test } from 'vitest';
import { PITCH } from '../sim/units';
import {
  practiceArrival,
  practiceDelivery,
  practiceSwingError,
  practiceWindow,
} from './pace-practice';
import { practiceFeed } from './practice-feed';

test('a match attack mixes stock spin, quick reverse spin and a 130 km/h pace change', () => {
  const spin = { kind: 'spin', hand: 'left', kmh: 85, skill: 0.73, turn: 'off' } as const;
  const pace = { kind: 'pace', hand: 'right', kmh: 142, skill: 0.75, turn: null } as const;
  const feed = (attempt: number, profile: typeof spin | typeof pace) =>
    practiceFeed(attempt, 2, 'mixed', 'straight-drive', 'right', profile);
  expect(feed(6, spin)).toMatchObject({ hand: 'left', style: 'off', intent: { kmh: 99 } });
  expect(feed(6, spin).intent.turn).toBeLessThan(0);
  expect(feed(11, spin)).toMatchObject({ hand: 'left', style: 'off', intent: { kmh: 130 } });
  expect(feed(11, spin).intent.turn).toBeGreaterThan(0);
  expect(feed(3, pace).intent.kmh).toBe(130);
  expect(feed(7, pace).intent.kmh).toBe(160);
});

import { createPracticeInnings } from './practice-innings';

test('the practice innings rotates both bowling arms and both spin styles', () => {
  const session = createPracticeInnings();
  const seen = [];
  for (let over = 0; over < 5; over++) {
    const feed = practiceFeed(session.attempts, session.batting.bowler, 'mixed', 'straight-drive');
    seen.push([feed.hand, feed.style, feed.intent.kmh]);
    for (let ball = 0; ball < 6; ball++) session.finish({});
  }
  expect(seen.map(([arm, style]) => [arm, style])).toEqual([
    ['right', null],
    ['left', null],
    ['right', 'leg'],
    ['left', null],
    ['right', 'off'],
  ]);
  expect(seen[1]?.[2]).toBeLessThan(Number(seen[0]?.[2]));
});

test('a mixed pace over pitches on both sides and includes full and short deliveries', () => {
  const landings = Array.from({ length: 6 }, (_, attempt) => {
    const feed = practiceFeed(attempt, 9, 'mixed', 'straight-drive');
    expect(practiceFeed(attempt, 9, 'mixed', 'straight-drive')).toEqual(feed);
    expect(feed.intent.crease).toBe('over');
    return practiceDelivery(attempt, 'casual', undefined, undefined, { feed }).result.pitched;
  });
  expect(landings.some((pitch) => pitch && pitch.x < -0.25)).toBe(true);
  expect(landings.some((pitch) => pitch && pitch.x > 0.12)).toBe(true);
  expect(landings.some((pitch) => pitch && PITCH.length - pitch.z < 4)).toBe(true);
  expect(landings.some((pitch) => pitch && PITCH.length - pitch.z > 8)).toBe(true);
});

test('off and leg spin change the actual post-bounce heading in opposite directions', () => {
  const turn = (style: 'off-spin' | 'leg-spin') => {
    const feed = practiceFeed(0, 9, style, 'straight-drive');
    const { frames } = practiceDelivery(0, 'casual', undefined, undefined, { feed });
    const bounce = frames.findIndex(({ bounces }) => bounces >= 1);
    expect(bounce).toBeGreaterThan(3);
    const slope = (a: number, b: number) => {
      const from = frames[a]?.pos;
      const to = frames[b]?.pos;
      if (!from || !to) throw new Error('Missing spin frames');
      return (to.x - from.x) / (to.z - from.z);
    };
    return slope(bounce + 2, bounce + 5) - slope(bounce - 3, bounce - 1);
  };
  expect(turn('off-spin')).toBeGreaterThan(0.05);
  expect(turn('leg-spin')).toBeLessThan(-0.05);
});

test.each([
  ['hook', 'right'],
  ['cut', 'right'],
  ['helicopter', 'right'],
  ['sweep', 'left'],
] as const)(
  'the %s drill can be played from the cue by a %s-handed batter',
  (stroke, strikerHand) => {
    const feed = practiceFeed(0, 9, 'shot', stroke, strikerHand);
    const options = { feed, strikerHand };
    const preview = practiceDelivery(0, 'casual', undefined, undefined, options);
    const arrival = practiceArrival(preview.frames, stroke);
    const press = practiceWindow(arrival, 'casual').opens + 0.17;
    const error = practiceSwingError(press, arrival, 'casual');
    const { result } = practiceDelivery(0, 'casual', { stroke, lofted: false }, error, options);
    expect(result.contact?.impact).toBeTruthy();
    expect(result.contact?.time).toBeGreaterThan(press);
  },
);
