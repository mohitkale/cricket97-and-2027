import { chooseField, faultsOf, fieldPositions } from '../sim/agents/field';
import type { Point } from '../sim/agents/movement';
import type { DiveCommand } from '../sim/agents/play';
import type { End, RunControl } from '../sim/agents/running';
import { AI_LEVELS, chooseStroke, placeStroke, WORKED } from '../sim/ai/ai';
import { type BallObserver, type GroundConditions, groundEnvironment } from '../sim/ball/ball';
import type { GroundProfile, PitchType } from '../sim/ball/coefficients';
import { BROADCAST_BAT, strokeDistance } from '../sim/contact/contact';
import { ASSIST, type Assist } from '../sim/contact/strokes';
import { Rng } from '../sim/core/prng';
import {
  type BattingIntent,
  type BowlingIntent,
  followThrough,
  LIMITED_OVERS_WIDE_LIMITS,
  playDelivery,
} from '../sim/match/delivery';
import type { Bowling, SimTeam } from '../sim/match/players';
import { standardTeam } from '../sim/match/players';
import type { RuleSet } from '../sim/rules/rule-sets';
import { PITCH } from '../sim/units';
import { recordField } from './field-trace';
import { PRACTICE_OVERS } from './practice-innings';
import { appendPracticeReturn } from './practice-return';

export type PracticeShot = Pick<BattingIntent, 'stroke' | 'lofted' | 'aim' | 'advance'> & {
  checked?: boolean;
};
export type PracticeAssist = keyof typeof ASSIST;
export type PracticeFrame = Parameters<BallObserver>[1] & { readonly time: number };
function pitchEnvironments(profile?: GroundProfile, ground?: GroundConditions) {
  return {
    hard: groundEnvironment('hard', profile, ground),
    dry: groundEnvironment('dry', profile, ground),
    green: groundEnvironment('green', profile, ground),
  };
}
const standardPitches = pitchEnvironments();
export const practiceGround = standardPitches.hard;
export const PRACTICE_WIDE_DISTANCE = LIMITED_OVERS_WIDE_LIMITS.off;
export const STANDING_CATCH_HEIGHT = 1.68;
export const PRACTICE_TIMING = {
  casual: { speed: 0.65, lead: 0.105, cue: 0.19, earlyBuffer: 0.065, contactHold: 0.075 },
  classic: { speed: 0.82, lead: 0.13, cue: 0.19, earlyBuffer: 0.06, contactHold: 0.05 },
  pro: { speed: 1, lead: 0.13, cue: 0.15, earlyBuffer: 0, contactHold: 0 },
} as const;

/** First usable cue and last usable input are in simulation seconds from release. */
export function practiceWindow(arrival: number, assist: PracticeAssist) {
  const { lead, cue } = PRACTICE_TIMING[assist];
  return { ideal: arrival - lead, opens: arrival - lead - cue, closes: arrival - 0.035 };
}

export function practiceSwingError(time: number, arrival: number, assist: PracticeAssist) {
  const window = practiceWindow(arrival, assist);
  const error = time - window.ideal;
  const { earlyBuffer } = PRACTICE_TIMING[assist];
  return time >= window.opens && earlyBuffer ? Math.max(-earlyBuffer, error) : error;
}

/** Only the practice view slows the incoming ball and briefly holds a successful impact. */
export function practiceClock(
  elapsedFromRelease: number,
  assist: PracticeAssist,
  impact?: number,
  pass?: number,
  speed = PRACTICE_TIMING[assist].speed,
) {
  const { contactHold } = PRACTICE_TIMING[assist];
  const flight = elapsedFromRelease * speed;
  if (elapsedFromRelease <= 0) return elapsedFromRelease;
  const resume = impact ?? pass;
  if (resume === undefined || flight < resume) return flight;
  const hold = impact === undefined ? 0 : contactHold;
  return resume + Math.max(0, elapsedFromRelease - resume / speed - hold);
}

const battingTeam = standardTeam(1);
const fieldingTeam = standardTeam(2).map((player) => ({
  ...player,
  fielding: {
    ...player.fielding,
    pace: Math.min(1, player.fielding.pace + 0.28),
    agility: Math.min(1, player.fielding.agility + 0.36),
  },
}));

export interface PracticeOptions {
  tactical?: boolean;
  throwEnd?: End;
  bowl?: { intent: BowlingIntent; style: 'off' | 'leg' | null; hand?: Bowling['hand'] };
  feed?: PracticeOptions['bowl'];
  strikerHand?: Bowling['hand'];
  teams?: { batting: SimTeam; fielding: SimTeam };
  overs?: number;
  rules?: RuleSet;
  contactAssist?: Assist;
  playerPlacement?: boolean;
  broadcastField?: boolean;
  catchHeight?: number;
  pitchType?: PitchType;
  profile?: GroundProfile;
  ground?: GroundConditions;
  routineReturns?: boolean;
  running?: RunControl;
  dives?: readonly DiveCommand[];
  manualField?: readonly Point[];
  releaseScale?: number;
  innings?: {
    striker: number;
    nonStriker: number;
    bowler: number | null;
    legalBalls: number;
    wickets: number;
    target?: number | null;
    runs?: number;
    over?: { bouncers: number };
  };
}

/** The best available pair of hands takes the gloves while the regular keeper bowls. */
export function practiceKeeper(players: SimTeam, bowler: number) {
  const regular = players.findIndex(({ keeper }) => keeper);
  if (regular !== bowler) return regular;
  let replacement = -1;
  let hands = -1;
  for (const [index, player] of players.entries()) {
    if (index === bowler || player.fielding.hands <= hands) continue;
    replacement = index;
    hands = player.fielding.hands;
  }
  return replacement;
}

export function practiceDelivery(
  number: number,
  assist: PracticeAssist,
  shot: PracticeShot = { stroke: 'leave', lofted: false },
  timingError = 0,
  {
    tactical,
    throwEnd,
    bowl,
    feed,
    strikerHand,
    teams,
    overs = PRACTICE_OVERS,
    rules,
    contactAssist,
    playerPlacement,
    broadcastField,
    catchHeight = broadcastField ? STANDING_CATCH_HEIGHT : undefined,
    pitchType,
    profile,
    ground,
    routineReturns,
    running,
    dives,
    manualField,
    releaseScale,
    innings,
  }: PracticeOptions = {},
) {
  const battingSide = teams?.batting ?? battingTeam;
  const fieldingXI = teams?.fielding ?? fieldingTeam;
  const striker = battingSide[innings?.striker ?? 0];
  const nonStriker = battingSide[innings?.nonStriker ?? 1];
  const bowlerIndex = innings?.bowler ?? 9;
  const keeper = practiceKeeper(fieldingXI, bowlerIndex);
  const fieldingSide = fieldingXI[bowlerIndex]?.keeper
    ? fieldingXI.map((player, id) => ({ ...player, keeper: id === keeper }))
    : fieldingXI;
  const bowler = fieldingSide[bowlerIndex]?.bowling;
  if (!striker || !nonStriker || !bowler) throw new Error('Missing practice players');
  const length = 4.7 + (number % 5) * 0.25;
  const random = new Rng(number);
  const delivery = bowl ?? feed;
  const hand = delivery?.hand ?? 'right';
  const bowling = delivery?.style
    ? { ...bowler, kind: 'spin' as const, turn: delivery.style, hand }
    : { ...bowler, kind: 'pace' as const, turn: null, hand };
  const battingPlayer = { ...striker, hand: strikerHand ?? ('right' as const) };
  const positions = manualField?.map(({ x, z }) => ({
    x: battingPlayer.hand === 'right' ? x : -x,
    z,
  }));
  const legal = innings?.legalBalls ?? number;
  const situation = {
    over: Math.floor(legal / 6),
    overs,
    wickets: innings?.wickets ?? 0,
    toWin:
      innings?.target === null || innings?.target === undefined
        ? null
        : innings.target - (innings.runs ?? 0),
    ballsLeft: Math.max(1, overs * 6 - legal),
    bouncersLeft: Math.max(0, (rules?.bouncersPerOver ?? 1) - (innings?.over?.bouncers ?? 0)),
    ballAge: number / 6,
  };
  const formation = rules
    ? chooseField(rules, situation.over, bowling.kind, true, broadcastField)
    : broadcastField
      ? '2027-practice'
      : delivery?.style
        ? 'practice-spin'
        : 'practice-pace';
  const manual =
    rules &&
    positions?.length === 9 &&
    !faultsOf(positions, rules, situation.over, battingPlayer.hand, true).length
      ? positions
      : undefined;
  const gaps =
    (tactical && rules) || (shot.checked && !bowl)
      ? [
          ...(manual ?? fieldPositions(formation, battingPlayer.hand, bowling.kind)),
          followThrough(hand, delivery?.intent.crease),
        ]
      : [];
  const ai = bowl
    ? chooseStroke(
        battingPlayer,
        bowling,
        bowl.intent,
        situation,
        AI_LEVELS[assist],
        random.stream('batter'),
        gaps,
      )
    : null;
  // Loose deliveries give the practice opponent a chance to lift a drive.
  const attackingDrive =
    ai?.intent.stroke === 'straight-drive' ||
    ai?.intent.stroke === 'on-drive' ||
    ai?.intent.stroke === 'cover-drive';
  const aerial =
    bowl &&
    attackingDrive &&
    !(tactical && ai?.intent.power === WORKED) &&
    bowl.intent.length <= 6.2 &&
    bowl.intent.length >= 2.3 &&
    random.stream('practice-loft').chance(0.34);
  const ratedPower = battingPlayer.battingPower;
  const batting = ai
    ? {
        ...ai.intent,
        power:
          tactical && ai.intent.power === WORKED
            ? WORKED
            : ai.intent.power * (battingPlayer.battingPower ?? 1),
        ...(tactical &&
          (aerial || ai.intent.lofted) &&
          bowl &&
          canAdvance(ai.intent.stroke, bowl.intent) && { advance: true }),
        ...(aerial && {
          lofted: true,
          power: Math.max(0.86, ai.intent.power) * Math.max(1, ratedPower ?? 1),
        }),
      }
    : {
        ...shot,
        timingError,
        assist: contactAssist ?? ASSIST[assist],
        power: shot.stroke === 'helicopter' ? Math.max(1, ratedPower ?? 1) : (ratedPower ?? 0.8),
        // Push a checked drive past the bowler using the same field as the sim.
        ...(shot.checked &&
          gaps.length && {
            power: WORKED,
            steer: placeStroke('straight-drive', battingPlayer.hand, false, gaps),
          }),
        misread: { x: 0, y: 0 },
      };
  const frames: PracticeFrame[] = [];
  const field = recordField(keeper, bowlerIndex);
  const pitches = profile || ground ? pitchEnvironments(profile, ground) : standardPitches;
  const { hard: practiceGround, dry: spinGround } = pitches;
  const result = playDelivery(
    {
      bowler: bowling,
      intent: delivery?.intent ?? {
        line: 0.035 - (number % 4) * 0.035,
        length,
        kmh: 132 + (number % 4) * 2,
        swing: 0.15,
        turn: 0,
        crease: 'over',
      },
      batting,
      batTuning: {
        ...BROADCAST_BAT,
        mirrorStrokes: Boolean(playerPlacement && !bowl),
        skyMiscues: Boolean(tactical && playerPlacement),
      },
      ...(releaseScale !== undefined && { releaseScale }),
      ...(catchHeight !== undefined && { catchHeight }),
      liveGuard: Boolean(rules),
      strikerAdvanced: Boolean(playerPlacement && batting.advance),
      ...(manual && { manualField: manual }),
      striker: battingPlayer,
      nonStriker,
      fieldingTeam: fieldingSide,
      bowlerIndex,
      field: formation,
      env: pitchType ? pitches[pitchType] : bowling.kind === 'spin' ? spinGround : practiceGround,
      ballAge: number / 6,
      random: random.stream('delivery'),
      umpireAccuracy: random.stream('umpire-lbw').range(0.72, 1.13),
      ...(!rules && { wideLimits: { off: PRACTICE_WIDE_DISTANCE, leg: PRACTICE_WIDE_DISTANCE } }),
      nonStrikerBacksUp: false,
      guardHeight: 1.7,
      ...(ai ? { caution: ai.caution } : {}),
      ...(throwEnd === undefined ? {} : { throwEnd }),
      ...(running === undefined ? {} : { running }),
      ...(dives === undefined ? {} : { dives }),
    },
    (time, { pos, spin, bounces }) => {
      frames.push({ time, pos: { ...pos }, spin: { ...spin }, bounces });
    },
    field.observer,
  );
  const fieldReturn = routineReturns
    ? appendPracticeReturn(field.trace, frames, result.outcome, throwEnd, Boolean(result.lbw))
    : null;
  return {
    result,
    frames,
    field: field.trace,
    batting,
    fieldReturn,
    ...(profile && { profile }),
    ...(ground && { ground }),
  };
}

export function practiceArrival(
  frames: readonly PracticeFrame[],
  stroke: PracticeShot['stroke'],
  batterHit?: number | null,
  playerPlacement = false,
  advance = false,
): number {
  const plane =
    PITCH.length - (stroke === 'leave' ? 0 : strokeDistance(stroke, playerPlacement, advance));
  // A deflection can carry on (or reverse) after it hits the batter. Keep the
  // timing cue on the incoming delivery, projecting the last segment if needed.
  const i = frames.findIndex(
    ({ pos, time }) => pos.z >= plane || (batterHit != null && time >= batterHit),
  );
  const next = frames[i];
  const previous = frames[i - 1];
  if (!next || !previous) return frames.at(-1)?.time ?? 0.5;
  return (
    previous.time +
    ((next.time - previous.time) * (plane - previous.pos.z)) / (next.pos.z - previous.pos.z)
  );
}

/** A straight ball just short of driving length leaves room for a step.
 * Avoid charging a yorker, a short ball or a delivery wide of the body. */
/** Revisions to a queued loft and saved-match reloads reuse this ball's decision. */
export function stepOut(
  shot: PracticeShot,
  intent: BowlingIntent,
  seed: number,
  attempt: number,
  spin: boolean,
) {
  if (!shot.lofted || shot.checked || shot.advance || (shot.aim && shot.aim.z > -0.59))
    return false;
  const drive =
    shot.stroke === 'cover-drive' || shot.stroke === 'on-drive' ? 'straight-drive' : shot.stroke;
  return (
    canAdvance(drive, intent) &&
    new Rng(seed).stream('charge:' + attempt).chance(spin ? 0.62 : 0.28)
  );
}

export function canAdvance(stroke: PracticeShot['stroke'], intent: BowlingIntent) {
  return (
    (stroke === 'lofted-drive' || stroke === 'straight-drive') &&
    intent.line > -0.27 &&
    intent.line < 0.27 &&
    intent.length >= (intent.kmh < 110 ? 2.6 : 3.6) &&
    intent.length <= (intent.kmh < 110 ? 7.1 : 6.3) &&
    intent.kmh <= 140
  );
}

export function choosePlacedStroke(
  shot: PracticeShot,
  frames: readonly PracticeFrame[],
  hand: Bowling['hand'],
): PracticeShot {
  if (!shot.aim || shot.advance) return shot;
  const direction = hand === 'right' ? 1 : -1;
  const leg = shot.aim.x * direction < 0;
  const specialistLoft = shot.lofted && (shot.stroke === 'hook' || shot.stroke === 'helicopter');
  if (!specialistLoft && shot.stroke !== 'cover-drive' && shot.stroke !== 'on-drive') return shot;
  const ball = frames.find(({ pos }) => pos.z >= PITCH.length - 1.9);
  if (!ball) return shot;
  const { y, x } = ball.pos;
  const offLine = x * direction;
  if (shot.stroke === 'hook' && y >= 1.14 && leg && offLine < 0.23) return shot;
  if (shot.stroke === 'helicopter' && y <= 0.67 && offLine > -0.43 && offLine < 0.26) return shot;
  if (y > 0.87) return { ...shot, stroke: leg ? 'pull' : 'cut' };
  const stroke = leg
    ? 'on-drive'
    : shot.aim.z > -0.44 && offLine > 0.29
      ? 'square-drive'
      : 'cover-drive';
  return { ...shot, stroke };
}
