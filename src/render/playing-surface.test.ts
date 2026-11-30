import { expect, test } from 'vitest';
import { practiceDelivery } from '../game/pace-practice';
import { pitchWear } from './playing-surface';

test('wear develops at a fixed rate as the innings records legal balls', () => {
  expect([-1, 0, 6, 12, 24, 48, 90].map(pitchWear)).toEqual([0, 0, 0.125, 0.25, 0.5, 1, 1]);
});

test('choosing a dry pitch retains the target and lowers the bounce', () => {
  const hard = practiceDelivery(0, 'casual', undefined, undefined, { pitchType: 'hard' });
  const dry = practiceDelivery(0, 'casual', undefined, undefined, { pitchType: 'dry' });
  expect(dry.result.pitched).toEqual(hard.result.pitched);
  const highPoint = ({ frames, result }: typeof hard) =>
    Math.max(
      ...frames
        .filter(
          ({ time }) =>
            time > (result.pitchTime ?? Infinity) && time < (result.pitchTime ?? 0) + 0.2,
        )
        .map(({ pos }) => pos.y),
    );
  expect(highPoint(hard)).toBeGreaterThan(highPoint(dry));
});
