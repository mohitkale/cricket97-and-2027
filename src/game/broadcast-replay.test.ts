import { expect, test } from 'vitest';
import { deliveryHash, postBallView, recordReplay, replayTime } from './broadcast-replay';
import { practiceDelivery } from './pace-practice';

test('the director holds the live shot until dead ball', () => {
  expect(postBallView(0.5, 3, { boundary: 6 }, 0)).toBeUndefined();
  expect(postBallView(3, 3, { boundary: 6 }, 0)).toBeUndefined();
  expect(postBallView(3.25, 3, { boundary: 6 }, 0)).toBe('crowd');
  expect(postBallView(3.25, 3, { dismissal: { kind: 'bowled' } }, 0)).toBe('stumps');
  expect(postBallView(3.25, 3, { dismissal: { kind: 'caught' } }, 0)).toBe('follow');
  expect(postBallView(3.25, 3, { runsRun: 2 }, 2)).toBe('aerial');
  expect(postBallView(3.25, 3, { runsRun: 2 }, 0)).toBe('bowler');
});

test('replay runs from a separate snapshot of the exact recorded ball and fielder tracks', () => {
  const delivery = practiceDelivery(0, 'casual', { stroke: 'lofted-drive', lofted: true });
  const replay = recordReplay(delivery, 1.2, delivery.frames.at(-1)?.time ?? 0);
  const expected = deliveryHash(delivery);
  expect(deliveryHash(replay.source)).toBe(expected);
  expect(replay.source.field.track).not.toBe(delivery.field.track);
  expect(replayTime(replay, -1)).toBe(replay.start);
  expect(replayTime(replay, 0.4)).toBeCloseTo(replay.start + 0.4);
  expect(replayTime(replay, 90)).toBe(replay.end);
  replay.source.field.track.clear();
  expect(deliveryHash(replay.source)).not.toBe(expected);
  expect(deliveryHash(delivery)).toBe(expected);
});
