import { expect, test } from 'vitest';
import { faultsOf, fieldPositions, POSITIONS } from '../sim/agents/field';
import { CREASE, NON_STRIKER_MARK } from '../sim/agents/running';
import { WORKED } from '../sim/ai/ai';
import { STRIKER_GUARD, wideGuides } from '../sim/match/delivery';
import { ruleSet } from '../sim/rules/rule-sets';
import { PITCH } from '../sim/units';
import { checkField, FIELD_PRESETS, fieldPlanPosition, presetField } from './field-presets';
import {
  practiceArrival,
  practiceClock,
  practiceDelivery,
  practiceSwingError,
  practiceWindow,
} from './pace-practice';
import { createPracticeInnings } from './practice-innings';

test.each(['cover-drive', 'straight-drive', 'on-drive', 'forward-defence'] as const)(
  'Casual %s makes contact on most deliveries with a human reaction after the cue',
  (stroke) => {
    let hits = 0;
    for (let ball = 0; ball < 30; ball++) {
      const { frames } = practiceDelivery(ball, 'casual');
      const arrival = practiceArrival(frames, stroke);
      const cue = practiceWindow(practiceArrival(frames, 'cover-drive'), 'casual');
      // 150–320 ms of real reaction time, with the same clock as the browser.
      const delay = 0.15 + (ball % 7) * (0.17 / 6);
      const press = practiceClock(cue.opens / 0.65 + delay, 'casual');
      expect(press).toBeLessThan(practiceWindow(arrival, 'casual').closes);
      const { result } = practiceDelivery(
        ball,
        'casual',
        { stroke, lofted: false },
        practiceSwingError(press, arrival, 'casual'),
      );
      if (result.contact?.impact && result.contact.time > press + 0.018) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(25);
  },
);

test('Quick Play Push uses the practice field and less power than a drive without match tactics', () => {
  const play = (checked: boolean) =>
    practiceDelivery(0, 'casual', { stroke: 'straight-drive', lofted: false, checked }, 0, {
      broadcastField: true,
      playerPlacement: true,
    });
  const drive = play(false);
  const push = play(true);
  expect(push.batting.power).toBe(WORKED);
  expect(push.batting.power).toBeLessThan(drive.batting.power);
  expect(Math.abs(push.batting.steer ?? 0)).toBeGreaterThan(0);
  expect(drive.batting.steer).toBeUndefined();
  expect(push.result.contact?.impact).toBeTruthy();
});

test('the assisted display holds the real contact while Pro plays at full speed', () => {
  const impact = 0.51;
  expect(practiceClock(impact / 0.65 + 0.04, 'casual', impact)).toBe(impact);
  expect(practiceClock(impact / 0.65 + 0.1, 'casual', impact)).toBeCloseTo(impact + 0.025);
  expect(practiceClock(impact + 0.04, 'pro', impact)).toBeCloseTo(impact + 0.04);
  expect(practiceClock(impact / 0.65 + 0.1, 'casual', undefined, impact)).toBeCloseTo(impact + 0.1);
  expect(practiceSwingError(0.1, 0.5, 'pro')).toBeCloseTo(-0.27);
});

test('the non-striker enters the first running frame at the same grounded mark', () => {
  const { field } = practiceDelivery(0, 'casual', { stroke: 'cover-drive', lofted: false });
  expect(field.running[0]?.batters[1].z).toBe(NON_STRIKER_MARK);
  expect(NON_STRIKER_MARK).toBeLessThan(CREASE.bowler);
});

test('full-speed match playback preserves the observed flight rate on Casual', () => {
  expect(practiceClock(0.32, 'casual', undefined, undefined, 1)).toBe(0.32);
});

test('a legal manual field holds the selected fielder at gully for either batting hand', () => {
  const rules = ruleSet('2027-t20', 5);
  const gully = POSITIONS.gully;
  const manualField = fieldPositions('new-ball', 'right', 'pace');
  manualField[0] = { x: -gully.x, z: gully.z };
  for (const strikerHand of ['right', 'left'] as const) {
    const { field } = practiceDelivery(0, 'casual', undefined, 0, {
      rules,
      strikerHand,
      manualField,
    });
    const fielder = [...field.track.values()][0]?.keys[0];
    expect(fielder).toMatchObject({ x: gully.x * (strikerHand === 'right' ? -1 : 1), z: gully.z });
  }
});

test('each preset sets nine legal stations in the intended T20 phase for both batting hands', () => {
  const rules = ruleSet('2027-t20', 20);
  const availableInPowerplay = ['2027-powerplay', 'balanced', 'leg-side'];
  for (const name of Object.keys(FIELD_PRESETS) as Array<keyof typeof FIELD_PRESETS>) {
    for (const spin of [false, true]) {
      const positions = presetField(name, spin);
      const early = checkField(positions, rules, 0);
      expect(!early.error, name).toBe(availableInPowerplay.includes(name));
      expect(early.outside, name).toBe(early.error ? 5 : 2);
      expect(checkField(positions, rules, 7).error, name).toBe('');
      for (const strikerHand of ['right', 'left'] as const) {
        const { field } = practiceDelivery(42, 'casual', undefined, 0, {
          rules,
          broadcastField: true,
          strikerHand,
          manualField: positions,
        });
        const stations = [...field.track]
          .filter(([id]) => id !== field.keeper && id !== field.bowler)
          .map(([, track]) => ({ x: track.keys[0]?.x, z: track.keys[0]?.z }));
        expect(stations, name).toEqual(
          positions.map(({ x, z }) => ({ x: strikerHand === 'left' ? -x : x, z })),
        );
      }
    }
  }
});

test('a new bowler leaves their field position to the previous bowler', () => {
  const station = { x: 12, z: 24 };
  const plan = { choice: 'custom' as const, bowler: 9, byPlayer: { 8: station } };
  expect(fieldPlanPosition(plan, 9, 8)).toBe(station);
  expect(fieldPlanPosition(plan, 9, 9)).toBeUndefined();
});

test('the simulated release point scales with the bowler’s reach', () => {
  const standard = practiceDelivery(0, 'casual').frames[0];
  const shorter = practiceDelivery(0, 'casual', undefined, 0, { releaseScale: 0.95 }).frames[0];
  if (!standard || !shorter) throw new Error('Expected both release frames');
  expect(shorter.pos.y).toBeCloseTo(standard.pos.y * 0.95);
  expect(shorter.pos.z).toBe(standard.pos.z);
});

test.each([
  ['full toss', -1],
  ['yorker', 1.2],
  ['low bounce', 2.3],
  ['good length', 6.5],
] as const)('a timed straight bat meets the %s at the ball’s height', (_, length) => {
  const options = {
    feed: {
      style: null,
      intent: {
        line: 0,
        length,
        kmh: 136,
        swing: 0,
        turn: 0,
        pitchTarget: { x: 0, z: PITCH.length - length },
      },
    },
  };
  const { result } = practiceDelivery(
    0,
    'casual',
    { stroke: 'straight-drive', lofted: false },
    0,
    options,
  );
  const impact = result.contact?.impact;
  expect(result.contact?.kind).toBe('middled');
  expect(result.outcome.dismissal).toBeUndefined();
  if (!impact) throw new Error('Expected bat contact');
  if (length === 2.3) {
    expect(impact.centre.y).toBeLessThan(0.1);
    expect(impact.sweet.y + impact.along.y * 0.17).toBeGreaterThanOrEqual(-1e-6);
  }
});

test.each(['right', 'left'] as const)(
  'a clean %s-handed helicopter clears long-on',
  (strikerHand) => {
    const side = strikerHand === 'right' ? 1 : -1;
    const { result, frames } = practiceDelivery(
      0,
      'casual',
      { stroke: 'helicopter', lofted: false },
      0,
      {
        strikerHand,
        feed: {
          style: null,
          intent: {
            line: 0,
            length: 1.2,
            kmh: 136,
            swing: 0,
            turn: 0,
            pitchTarget: { x: 0, z: PITCH.length - 1.2 },
          },
        },
      },
    );
    expect(result.contact?.kind).toBe('middled');
    expect(result.outcome.boundary).toBe(6);
    expect((frames.at(-1)?.pos.x ?? 0) * side).toBeGreaterThan(5);
    expect(frames.at(-1)?.pos.z).toBeLessThan(0);
  },
);

test.each([
  ['right', 'left', 6, 0.33],
  ['left', 'right', 1, 0.35],
] as const)(
  'a %s-handed new-ball outside edge carries to second slip across the guard',
  (strikerHand, bowlerHand, attempt, line) => {
    const side = strikerHand === 'right' ? 1 : -1;
    const { result, field } = practiceDelivery(
      attempt,
      'pro',
      { stroke: 'straight-drive', lofted: false },
      0,
      {
        strikerHand,
        rules: ruleSet('2027-t20', 20),
        feed: {
          style: null,
          hand: bowlerHand,
          intent: {
            line,
            length: 4.7,
            kmh: 136,
            swing: 0,
            turn: 0,
            pitchTarget: { x: line * side, z: PITCH.length - 4.7 },
          },
        },
      },
    );
    expect(result.contact?.kind).toBe('edge');
    expect(result.outcome.dismissal?.kind).toBe('caught');
    const slip = field.track.get(result.play?.dismissal?.fielder ?? -1);
    expect(result.contact?.viaPad).toBe(false);
    expect(slip?.keys[0]).toMatchObject({ x: 3.4 * side, z: PITCH.length + 9 });
    expect(slip?.events.some(({ kind }) => kind === 'catch')).toBe(true);
  },
);

test.each(['left', 'right'] as const)(
  'saved T20 powerplays put both pace and spin slips across the %s-handed guard',
  (strikerHand) => {
    const rules = ruleSet('2027-t20', 5);
    const guardX = strikerHand === 'right' ? -STRIKER_GUARD.x : STRIKER_GUARD.x;
    for (const style of [null, 'off'] as const) {
      const { field } = practiceDelivery(3, 'casual', undefined, 0, {
        rules,
        strikerHand,
        feed: { style, intent: { line: 0, length: 5, kmh: style ? 86 : 136, swing: 0, turn: 0 } },
      });
      const positions = [...field.track]
        .filter(([id]) => id !== field.keeper && id !== field.bowler)
        .flatMap(([, track]) => track.keys.slice(0, 1));
      const slips = positions.filter(({ x, z }) => Math.abs(x) < 4 && z > PITCH.length);
      expect(slips).toHaveLength(2);
      for (const slip of slips) {
        expect(slip.x * guardX).toBeLessThan(0);
        expect(slip.z - PITCH.length).toBeLessThan(style ? 3 : 10);
      }
      expect(faultsOf(positions, rules, 0, strikerHand, true)).toEqual([]);
    }
  },
);

test.each(['left', 'right'] as const)(
  'practice calls wides at the same distance either side for a %s-handed striker',
  (strikerHand) => {
    const tested = new Set<string>();
    const crease = PITCH.length - PITCH.poppingCrease;
    for (let offset = -15; offset <= 15; offset++) {
      const { result, frames } = practiceDelivery(0, 'casual', undefined, 0, {
        strikerHand,
        feed: {
          style: null,
          intent: { line: offset / 10, length: 5.45, kmh: 132, swing: 0, turn: 0 },
        },
      });
      if (result.ending === 'body') {
        expect(result.outcome.illegal).toBeUndefined();
        continue;
      }
      const index = frames.findIndex(({ pos }) => pos.z >= crease);
      const before = frames[index - 1]?.pos;
      const after = frames[index]?.pos;
      if (!before || !after) throw new Error('The test delivery must reach the crease');
      const fraction = (crease - before.z) / (after.z - before.z);
      const line = before.x + (after.x - before.x) * fraction;
      const wide = Math.abs(line) > 0.89;
      expect(result.outcome.illegal === 'wide').toBe(wide);
      if (Math.abs(line) > 0.45) tested.add(`${line < 0 ? 'left' : 'right'} ${wide}`);
    }
    expect(tested.size).toBe(4);
  },
);

test.each(['left', 'right'] as const)(
  'a match wide down the leg side of a %s-handed guard adds an extra and repeats the ball',
  (strikerHand) => {
    const side = strikerHand === 'right' ? 1 : -1;
    const { leg, off } = wideGuides(strikerHand, undefined, true);
    expect(leg).toBeCloseTo(-0.45 * side);
    expect(off).toBeCloseTo(0.89 * side);
    const innings = createPracticeInnings(2);
    const pitch = (x: number) =>
      practiceDelivery(0, 'casual', undefined, 0, {
        strikerHand,
        rules: innings.rules,
        feed: {
          style: null,
          intent: {
            line: 0,
            length: 5.45,
            kmh: 142,
            swing: 0,
            turn: 0,
            pitchTarget: { x, z: PITCH.length - 5.45 },
          },
        },
      });
    const { result } = pitch(-0.71 * side);
    expect(result.outcome.illegal).toBe('wide');
    expect(innings.finish(result.outcome).legal).toBe(false);
    expect(innings.batting.legalBalls).toBe(0);
    expect(innings.batting.extras.wides).toBe(1);
    expect(pitch(0.45 * side).result.outcome.illegal).toBeUndefined();
  },
);

test.each(['left', 'right'] as const)(
  'two slips set up across the wicket from the %s-handed practice guard',
  (strikerHand) => {
    const side = strikerHand === 'right' ? 1 : -1;
    for (const style of ['off', null] as const) {
      const { field } = practiceDelivery(0, 'casual', undefined, 0, {
        strikerHand,
        feed: { style, intent: { line: 0, length: 5, kmh: style ? 86 : 132, swing: 0, turn: 0 } },
      });
      const slips = [...field.track.values()].filter(({ keys }) => {
        const first = keys[0];
        return (
          first &&
          first.z > PITCH.length &&
          first.z < PITCH.length + 10 &&
          first.x * side > 1 &&
          first.x * side < 4
        );
      });
      expect(slips).toHaveLength(2);
      for (const { keys } of slips) {
        const spot = keys[0];
        if (!spot) throw new Error('Missing slip placement');
        expect(spot.x * spot.dx + (spot.z - PITCH.length) * spot.dz).toBeLessThan(0);
      }
    }
  },
);
