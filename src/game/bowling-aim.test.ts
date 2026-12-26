import { expect, test } from 'vitest';
import { BALL, PITCH } from '../sim/units';
import {
  BOWL_TARGET,
  bowlAim,
  bowlMeter,
  GOOD_LENGTH,
  pointerAim,
  selectBowling,
  yorkerAim,
} from './bowling-aim';
import { defaultRoster, lineupAbilities } from './match-setup';
import { practiceDelivery } from './pace-practice';

test('an elite pace bowler delivers a fast, wicket-taking yorker with better control', () => {
  const batting = lineupAbilities('Australia', defaultRoster('Australia', 'male'));
  const fielding = lineupAbilities('India', defaultRoster('India', 'male'));
  const elite = fielding[9]?.bowling;
  if (!elite) throw new Error('Missing opening bowler');
  const ordinary = { ...elite, kmh: 125, skill: 0.65 };
  const aim = yorkerAim(elite.hand, 'over');
  const select = (bowler: typeof elite, meter: number) =>
    selectBowling(aim, 'yorker', meter, 'pro', elite.hand, 'over', 'right', bowler);
  const { result } = practiceDelivery(0, 'pro', undefined, 0, {
    feed: select(elite, BOWL_TARGET),
    strikerHand: 'right',
    teams: { batting, fielding },
    broadcastField: true,
  });
  expect(result.kmh).toBeGreaterThan(150);
  expect(result.outcome.dismissal?.kind).toBe('bowled');
  expect(result.wicketBroken).toBeDefined();
  const miss = (bowler: typeof elite) =>
    Math.abs((select(bowler, 0.5).intent.pitchTarget?.x ?? 0) - aim.x);
  expect(miss(elite)).toBeLessThan(miss(ordinary));
  expect(select(elite, BOWL_TARGET).intent.kmh).toBeGreaterThan(
    select(ordinary, BOWL_TARGET).intent.kmh,
  );
});

test('arrow and drag targets stay inside the selectable pitch area', () => {
  expect(bowlAim(12, -10)).toEqual({ x: 1.6, z: PITCH.length - 11.2 });
  expect(bowlAim(-12, 30)).toEqual({ x: -1.6, z: PITCH.length - 0.4 });
  expect(bowlAim(GOOD_LENGTH.x, GOOD_LENGTH.z)).toEqual(GOOD_LENGTH);
});

test('Casual taps start on the pitch while deliberate drags and advanced aiming retain full range', () => {
  const { x, z } = GOOD_LENGTH;
  expect(pointerAim(x, z, 'casual', false)).toEqual(GOOD_LENGTH);
  for (const [side, length] of [
    [20, z],
    [-20, z],
    [0, -10],
    [0, 40],
  ] as const) {
    expect(pointerAim(side, length, 'casual', false)).toBeUndefined();
    const edge = bowlAim(side, length);
    expect(pointerAim(side, length, 'casual', true)).toEqual(edge);
    expect(pointerAim(side, length, 'classic', false)).toEqual(edge);
    expect(pointerAim(side, length, 'pro', false)).toEqual(edge);
  }
});

test('the first six Casual stock bowls with varied presses are legal', () => {
  const timings = [0.5, 0.56, 0.68, 0.78, 0.85, 0.9];
  for (const [ball, timing] of timings.entries()) {
    const selected = selectBowling(GOOD_LENGTH, 'stock', bowlMeter(timing * 1.7), 'casual');
    expect(selected.timing).toBe('On time');
    expect(
      practiceDelivery(ball, 'casual', undefined, undefined, { bowl: selected }).result.outcome
        .illegal,
    ).toBeUndefined();
  }
});

test('the bowling controls can release both 100 and 160 km/h pace deliveries', () => {
  for (const [variation, kmh] of [
    ['slower', 100],
    ['stock', 160],
  ] as const) {
    const bowl = selectBowling(
      GOOD_LENGTH,
      variation,
      BOWL_TARGET,
      'pro',
      'right',
      'over',
      'right',
    );
    const { result } = practiceDelivery(0, 'pro', undefined, 0, { bowl });
    expect(result.kmh).toBe(kmh);
  }
});

test('jointly applies the variation and timing while the keeper stands up to spin', () => {
  const quick = selectBowling(GOOD_LENGTH, 'swing-in', BOWL_TARGET, 'pro');
  const early = selectBowling(GOOD_LENGTH, 'swing-in', 0.13, 'pro');
  expect(early.intent.kmh).toBeLessThan(quick.intent.kmh);
  expect(early.intent.line).toBeLessThan(quick.intent.line);
  expect(early.intent.swing).toBe(quick.intent.swing);
  const legSpin = selectBowling(GOOD_LENGTH, 'leg-spin', BOWL_TARGET, 'casual');
  expect(legSpin.intent.turn).toBeLessThan(0);
  const paceView = practiceDelivery(2, 'casual', undefined, undefined, { bowl: quick });
  const spinView = practiceDelivery(2, 'casual', undefined, undefined, { bowl: legSpin });
  expect(paceView.field.track.get(paceView.field.keeper)?.keys[0]?.z).toBe(PITCH.length + 10);
  expect(spinView.field.track.get(spinView.field.keeper)?.keys[0]?.z).toBe(PITCH.length + 1.3);
});

test('arm and crease choices place the release and follow-through on the selected side', () => {
  for (const hand of ['right', 'left'] as const) {
    for (const crease of ['over', 'around'] as const) {
      const bowl = selectBowling(GOOD_LENGTH, 'stock', BOWL_TARGET, 'casual', hand, crease);
      const { frames, field } = practiceDelivery(0, 'casual', undefined, undefined, { bowl });
      const expectedSide = (hand === 'right' ? 1 : -1) * (crease === 'over' ? 1 : -1);
      expect(Math.sign(frames[0]?.pos.x ?? 0)).toBe(expectedSide);
      expect(Math.sign(field.track.get(field.bowler)?.keys[0]?.x ?? 0)).toBe(expectedSide);
    }
  }
});

test('doosra and googly reverse their stock turn, and medium pace is slower than fast', () => {
  const atTarget = (variation: Parameters<typeof selectBowling>[1], hand: 'right' | 'left') =>
    selectBowling(GOOD_LENGTH, variation, BOWL_TARGET, 'casual', hand);
  for (const hand of ['right', 'left'] as const) {
    for (const [stock, variation] of [
      ['off-spin', 'doosra'],
      ['leg-spin', 'googly'],
    ] as const) {
      const regular = atTarget(stock, hand);
      const wrongOne = atTarget(variation, hand);
      expect(wrongOne.style).toBe(regular.style);
      const roll = (bowl: typeof regular) =>
        practiceDelivery(0, 'casual', undefined, undefined, { bowl }).frames[0]?.spin.z ?? 0;
      expect(roll(regular) * roll(wrongOne)).toBeLessThan(0);
    }
  }
  expect(atTarget('medium', 'right').intent.kmh).toBeLessThan(
    atTarget('stock', 'right').intent.kmh,
  );
});

test('a well timed pitch marker stays in the same place for either batter, arm and crease', () => {
  for (const batterHand of ['right', 'left'] as const) {
    const target = { x: batterHand === 'right' ? -0.6 : 0.6, z: PITCH.length - 4.4 };
    for (const bowlerHand of ['right', 'left'] as const) {
      for (const crease of ['over', 'around'] as const) {
        for (const variation of ['swing-in', 'googly'] as const) {
          const bowl = selectBowling(
            target,
            variation,
            BOWL_TARGET,
            'pro',
            bowlerHand,
            crease,
            batterHand,
          );
          const { result } = practiceDelivery(0, 'pro', undefined, undefined, {
            bowl,
            strikerHand: batterHand,
          });
          expect(result.pitched?.x).toBeCloseTo(target.x, 1);
          expect(result.pitched?.z).toBeCloseTo(target.z, 1);
        }
      }
    }
  }
});

test('the manual target is independent of who takes strike, and the trace meets it on the ground', () => {
  const aim = { x: 0.48, z: PITCH.length - 5.8 };
  const bowl = selectBowling(aim, 'swing-away', BOWL_TARGET, 'classic', 'left', 'around', 'right');
  for (const strikerHand of ['left', 'right'] as const) {
    const { result, frames } = practiceDelivery(8, 'classic', undefined, 0, { bowl, strikerHand });
    expect(result.pitched?.x).toBeCloseTo(aim.x, 1);
    expect(result.pitched?.z).toBeCloseTo(aim.z, 1);
    const impact = frames.find(({ time }) => time === result.pitchTime);
    expect(impact?.pos).toEqual({ ...result.pitched, y: BALL.radius });
    expect(impact?.bounces).toBe(1);
  }
});

test('even an immediate Casual release lands inside the selected ring at a good length', () => {
  const bowl = selectBowling(GOOD_LENGTH, 'stock', 0, 'casual', 'left', 'around', 'left');
  expect(bowl.timing).toBe('Early');
  const { result } = practiceDelivery(1, 'casual', undefined, 0, { bowl, strikerHand: 'left' });
  if (!result.pitched) throw new Error('Expected a good-length bounce');
  expect(
    Math.hypot(result.pitched.x - GOOD_LENGTH.x, result.pitched.z - GOOD_LENGTH.z),
  ).toBeLessThan(0.52);
});
