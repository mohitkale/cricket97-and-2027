import { BOWL_TARGET, GOOD_LENGTH, selectBowling } from '../game/bowling-aim';
import { recordField } from '../game/field-trace';
import { defaultRoster, lineupAbilities } from '../game/match-setup';
import { type PracticeFrame, practiceDelivery, STANDING_CATCH_HEIGHT } from '../game/pace-practice';
import { keeperPosition } from '../sim/agents/field';
import { createAgent } from '../sim/agents/movement';
import { resolvePlay } from '../sim/agents/play';
import { createRunner, type End, type RunControl } from '../sim/agents/running';
import { type BallObserver, createBall, groundEnvironment } from '../sim/ball/ball';
import { ASSIST } from '../sim/contact/strokes';
import { Rng } from '../sim/core/prng';
import { playDelivery } from '../sim/match/delivery';
import { standardTeam } from '../sim/match/players';
import { ruleSet } from '../sim/rules/rule-sets';
import { BALL, PITCH } from '../sim/units';

const env = groundEnvironment('hard');
const SAFE = { pace: 0.8, agility: 0.85, hands: 1, arm: 0.9 };
const practiceCatches = {
  'practice-edge-keeper': { attempt: 1, variation: 'medium', crease: 'around', x: -3, z: 6 },
  'practice-edge-slip': { attempt: 2, variation: 'off-spin', crease: 'around', x: 6, z: 6 },
  'practice-loft-catch': { attempt: 3, variation: 'off-spin', crease: 'over', x: -8, z: 0 },
} as const;
export type PracticeCatch = keyof typeof practiceCatches;
export type FieldScene =
  | 'chase'
  | 'short-return'
  | 'dive'
  | 'caught-behind'
  | 'stumping'
  | PracticeCatch
  | 'match-skier';

export function practiceCatchFixture(kind: PracticeCatch) {
  const { attempt, variation, crease, x, z } = practiceCatches[kind];
  const target = { x: GOOD_LENGTH.x + x * 0.1, z: GOOD_LENGTH.z + z * 0.36 };
  const bowl = selectBowling(target, variation, BOWL_TARGET, 'casual', 'right', crease, 'right');
  return practiceDelivery(attempt, 'casual', undefined, 0, {
    bowl,
    strikerHand: 'right',
    ...(kind === 'practice-loft-catch' && { catchHeight: STANDING_CATCH_HEIGHT }),
  });
}

export function fieldFixture(
  kind: FieldScene | 'catch' | 'gather',
  seed: number,
  throwEnd?: End,
  running?: RunControl,
) {
  if (kind === 'match-skier') {
    const { result, frames, field } = practiceDelivery(
      2,
      'casual',
      { stroke: 'lofted-drive', lofted: true },
      0.065,
      {
        teams: {
          batting: lineupAbilities('India', defaultRoster('India', 'male')),
          fielding: lineupAbilities('Australia', defaultRoster('Australia', 'male')),
        },
        broadcastField: true,
        playerPlacement: true,
        tactical: true,
        rules: ruleSet('2027-t20', 2),
        pitchType: 'green',
      },
    );
    if (result.contact?.kind !== 'mistimed' || result.outcome.dismissal?.kind !== 'caught')
      throw new Error('Expected a skied catch');
    return { field, frames, wicket: result.wicketBroken, play: result.play };
  }
  if (Object.hasOwn(practiceCatches, kind)) {
    const { result, frames, field } = practiceCatchFixture(kind as PracticeCatch);
    return { field, frames, wicket: result.wicketBroken, play: result.play };
  }
  const field = recordField(1, 2);
  const frames: PracticeFrame[] = [];
  const observe: BallObserver = (time, { pos, spin, bounces }) => {
    frames.push({ time, pos: { ...pos }, spin: { ...spin }, bounces });
  };
  const random = new Rng(seed).stream('fixture');
  if (kind === 'stumping') {
    const batting = standardTeam(1);
    const fieldingTeam = standardTeam(2);
    const [striker, nonStriker] = batting;
    const bowler = fieldingTeam[8]?.bowling;
    if (!striker || !nonStriker || !bowler) throw new Error('Missing spin fixture players');
    // Same ratings and keeper, with the fixture IDs used by the delivery.
    const actual = recordField(
      fieldingTeam.findIndex(({ keeper }) => keeper),
      8,
    );
    const result = playDelivery(
      {
        striker: { ...striker, hand: 'right' },
        nonStriker,
        bowler,
        bowlerIndex: 8,
        fieldingTeam,
        batting: {
          stroke: 'cover-drive',
          timingError: -0.45,
          lofted: false,
          assist: ASSIST.pro,
          power: 0.8,
          misread: { x: 0, y: 0 },
        },
        intent: { line: -0.42, length: 5, kmh: 83, swing: 0, turn: 0.12 },
        field: 'spin-spread',
        env,
        ballAge: 3,
        random,
        strikerAdvanced: true,
      },
      observe,
      actual.observer,
    );
    return { field: actual.trace, frames, wicket: result.wicketBroken, play: result.play };
  }
  const behind = kind === 'caught-behind';
  const aerial = kind === 'catch' || behind;
  const x = random.range(-0.16, 0.16);
  const placed = aerial
    ? { x, y: behind ? 0.95 : random.range(0.9, 1.8), z: PITCH.length - (behind ? 0.7 : 2.8) }
    : { x, y: BALL.radius + 0.02, z: PITCH.length - 2.5 };
  const keeper = keeperPosition(behind);
  const close = kind === 'short-return';
  let cover = { x: 17, z: placed.z - 1.3 };
  if (behind) cover = { x: -12, z: 14 };
  else if (aerial) cover = { x: 0.1, z: placed.z - 1.45 };
  else if (kind === 'dive') cover = { x: 21, z: 21 };
  else if (close) cover = { x: 5, z: placed.z - 0.25 };
  const fielders = [
    createAgent(0, cover.x, cover.z, SAFE),
    createAgent(1, keeper.x, keeper.z, SAFE),
    createAgent(2, 0.2, 2.4, SAFE),
  ];
  const ball = createBall(
    placed,
    aerial
      ? {
          x: random.range(-0.2, 0.2),
          y: behind ? 1.3 : random.range(0.8, 2.2),
          z: behind ? 10 : -9,
        }
      : {
          x: kind === 'dive' ? 15.5 : close ? 10 : 17 + random.range(-1, 1),
          y: 0,
          z: -0.6,
        },
  );
  if (!aerial) {
    ball.bounces = 1;
    ball.rolling = true;
  }
  observe(0, ball);
  const play = resolvePlay(
    {
      ball,
      fielders,
      env,
      guards: { striker: 1, bowler: 2 },
      runners: [createRunner('striker', SAFE), createRunner('non-striker', SAFE)],
      random,
      ...(aerial ? {} : { caution: -2, noCatch: true }),
      ...(throwEnd === undefined ? {} : { throwEnd }),
      ...(running === undefined ? {} : { running }),
      ...(close
        ? {
            throwEnd: 'striker',
            running: { automatic: false, commands: [{ time: 0.02, action: 'run' as const }] },
          }
        : {}),
    },
    observe,
    field.observer,
  );
  return { field: field.trace, frames, wicket: null, play };
}

/** One grounded and one short at the frame the return puts the wicket down. */
export function runningFixture(short: boolean) {
  return fieldFixture('dive', short ? 1 : 9, 'striker', {
    automatic: false,
    commands: [{ time: short ? 0.2 : 1.25, action: 'run' }],
  });
}
