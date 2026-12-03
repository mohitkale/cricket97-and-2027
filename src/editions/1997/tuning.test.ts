import { expect, test } from 'vitest';
import {
  practiceArrival,
  practiceDelivery,
  practiceSwingError,
  practiceWindow,
} from '../../game/pace-practice';
import { ruleSet } from '../../sim/rules/rule-sets';
import { RETRO_ASSIST } from './tuning';

test('1997 Casual keeps stock drives playable at full match speed', () => {
  const rules = ruleSet('1997-odi', 5);
  const tuning = { rules, contactAssist: RETRO_ASSIST.casual };
  const stroke = 'straight-drive';
  let hits = 0;
  for (let ball = 0; ball < 24; ball++) {
    const { frames } = practiceDelivery(ball, 'casual', undefined, 0, tuning);
    const arrival = practiceArrival(frames, stroke);
    const cue = practiceWindow(arrival, 'casual');
    const press = cue.opens + 0.15 + (ball % 5) * 0.019;
    const { result } = practiceDelivery(
      ball,
      'casual',
      { stroke, lofted: false },
      practiceSwingError(press, arrival, 'casual'),
      tuning,
    );
    if (result.contact?.impact) hits++;
  }
  expect(hits).toBeGreaterThanOrEqual(20);
});
