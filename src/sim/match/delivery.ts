/**
 * One delivery from the bowler's hand to dead ball.
 *
 * Inputs are intentions: where the bowler means to pitch it and what the batter means
 * to play. Everything after that is the simulation: execution error, flight, the bat,
 * the stumps, the pad, the keeper, the field. The result is a BallOutcome for the
 * rules engine plus the detail presentation and commentary will want.
 */
import { type FieldName, fieldPositions, keeperPosition } from '../agents/field.ts';
import { type Agent, createAgent, type Point } from '../agents/movement.ts';
import {
  type DiveCommand,
  type FieldObserver,
  type PlayResult,
  resolvePlay,
} from '../agents/play.ts';
import { createRunner, type End, type RunControl } from '../agents/running.ts';
import {
  type BallEnvironment,
  type BallObserver,
  type BallOptions,
  type BallState,
  cloneBall,
  createBall,
  stepBall,
} from '../ball/ball.ts';
import { solveRelease } from '../ball/release.ts';
import {
  type BatTuning,
  type ContactResult,
  missedSwing,
  planSwing,
  stepSwing,
} from '../contact/contact.ts';
import type { Assist, StrokeId } from '../contact/strokes.ts';
import type { RandomStream } from '../core/prng.ts';
import { clamp, lerp, type Vec3 } from '../core/vec.ts';
import { type LbwFacts, type Line, lbwDecision } from '../rules/lbw.ts';
import type { BallOutcome } from '../rules/match.ts';
import { BALL, PITCH, SIM_DT, WICKET } from '../units.ts';
import type { Bowling, SimPlayer, SimTeam } from './players.ts';

const L = PITCH.length;
const CREASE_Z = L - PITCH.poppingCrease;
/** Half the wicket plus the ball: a ball's centre inside this hits the stumps. */
const STUMP_REACH = WICKET.width / 2 + BALL.radius;
type WideLimits = { readonly off: number; readonly leg: number };
/** The off- and leg-side wide thresholds in metres from middle stump. */
export const LIMITED_OVERS_WIDE_LIMITS = { off: 0.89, leg: 0.45 } as const;
const SHOULDER = 1.45;
const HEAD = 2.0;
export const STRIKER_GUARD = { x: 0.33, z: L - 1.35 };

/** The live guard stands on the opposite side of middle stump from the headless guard. */
function legSide(hand: SimPlayer['hand'], liveGuard = false): number {
  return (hand === 'right' ? 1 : -1) * (liveGuard ? -1 : 1);
}

/** World-space guide marks used by the limited-overs wide rule. */
export function wideGuides(
  hand: SimPlayer['hand'],
  limits: WideLimits = LIMITED_OVERS_WIDE_LIMITS,
  liveGuard = false,
): { off: number; leg: number } {
  const side = legSide(hand, liveGuard);
  return { off: -limits.off * side, leg: limits.leg * side };
}

export interface BowlingIntent {
  /** Where the ball should pitch: metres from middle stump (right-hander's off side negative). */
  line: number;
  /** Metres in front of the striker's stumps. */
  length: number;
  /** Release speed, km/h. */
  kmh: number;
  /** Seam presentation for swing, -1 to 1. See BallState.seamTilt. */
  swing: number;
  /** Side spin, -1 to 1: positive turns the ball towards +x off the pitch. */
  turn: number;
  /** Side of the wicket selected for a practice delivery. */
  crease?: 'over' | 'around';
  /** A player-operated meter sets this target in pitch coordinates, including execution error. */
  pitchTarget?: Point;
}

export interface BattingIntent {
  /** The stroke, or 'leave' to let the ball go. */
  stroke: StrokeId | 'leave';
  lofted: boolean;
  /** Seconds: positive is late. */
  timingError: number;
  assist: Assist;
  /** Bat speed multiplier. Rated power hitters may exceed 1. */
  power: number;
  /** Misjudgement of the ball's position, metres. See SwingInput.misread. */
  misread: { x: number; y: number };
  /** Placement either side of the stroke's line. See SwingInput.steer. */
  steer?: number;
  aim?: Point;
  advance?: boolean;
}

export interface DeliveryInput {
  bowler: Bowling;
  intent: BowlingIntent;
  batting: BattingIntent;
  striker: SimPlayer;
  nonStriker: SimPlayer;
  fieldingTeam: SimTeam;
  /** Index of the bowler in the fielding team. */
  bowlerIndex: number;
  field: FieldName;
  env: BallEnvironment;
  /** Age of the ball in overs. */
  ballAge: number;
  random: RandomStream;
  /** Seconds of safety the batters want before running. */
  caution?: number;
  throwEnd?: End;
  running?: RunControl;
  dives?: readonly DiveCommand[];
  catchHeight?: number;
  wideLimits?: WideLimits;
  /** The striker has left their ground playing the delivery and is not attempting a run. */
  strikerAdvanced?: boolean;
  nonStrikerBacksUp?: boolean;
  /** Height of the batter standing at the practice guard, in metres. */
  guardHeight?: number;
  /** Independent seeded estimate of how well the on-field umpire saw the line. */
  umpireAccuracy?: number;
  batTuning?: BatTuning;
  /** Place slips and judge edges, wides and LBW relative to the rendered batting guard. */
  liveGuard?: boolean;
  manualField?: readonly Point[];
  releaseScale?: number;
}

export type DeliveryEnding =
  | 'bowled'
  | 'lbw'
  | 'caught'
  | 'run-out'
  | 'stumped'
  | 'hit'
  | 'pad'
  | 'body'
  | 'left'
  | 'missed';

/**
 * The ball breaking the striker's wicket, for presentation to knock the bails off in the
 * right direction. Sim frame: metres, x across (off side negative for a right-hander),
 * y up, z along the pitch from the bowler's stumps; time in seconds from release.
 */
export interface WicketBreak {
  t: number;
  end?: End;
  /** Where the ball's centre crossed the line of the stumps (z is the stumps). */
  at: { x: number; y: number; z: number };
  /** The ball's velocity there, m/s. */
  vel: { x: number; y: number; z: number };
}

export interface LbwEvidence extends LbwFacts {
  out: boolean;
  onFieldOut: boolean;
  at: Vec3;
  time: number;
  projected: Vec3[];
}

export interface DeliveryResult {
  outcome: BallOutcome;
  ending: DeliveryEnding;
  /** Where the ball pitched, or null for a full toss. */
  pitched: { x: number; z: number } | null;
  pitchTime: number | null;
  /** Speed at release, km/h. */
  kmh: number;
  contact: ContactResult | null;
  /** Time from release when the ball struck the batter without touching the bat. */
  batterHit: number | null;
  play: PlayResult | null;
  lbw: LbwEvidence | null;
  /** Set when the wicket was broken by the delivery or the keeper. */
  wicketBroken: WicketBreak | null;
}

/** Two uniform draws make a bell-ish error without needing a normal distribution. */
const spread = (random: RandomStream, size: number) => (random.next() + random.next() - 1) * size;

function lineOf(x: number, side: number): Line {
  const across = x * side; // right-hander's frame: off negative, leg positive
  if (across < -STUMP_REACH) return 'outside-off';
  if (across > STUMP_REACH) return 'outside-leg';
  return 'in-line';
}

function crossingAt(before: Vec3, after: Vec3, z: number) {
  const part = (z - before.z) / (after.z - before.z);
  return { part, point: lerp(before, after, part) };
}

function hitsWicket(point: Vec3) {
  return (
    point.x >= -STUMP_REACH && point.x <= STUMP_REACH && point.y <= WICKET.height + BALL.radius
  );
}

/** Release side in pitch coordinates. An over-the-wicket bowler has the wicket on the arm side. */
export function bowlingReleaseX(hand: Bowling['hand'], crease?: BowlingIntent['crease']): number {
  const side = hand === 'right' ? 1 : -1;
  if (crease === undefined) return -0.45 * side;
  return (crease === 'over' ? 0.42 : -1.02) * side;
}

/** The bowler occupies this patch after the follow-through, including when a batter picks a gap. */
export function followThrough(hand: Bowling['hand'], crease?: BowlingIntent['crease']) {
  return { x: bowlingReleaseX(hand, crease) > 0 ? 0.7 : -0.7, z: 4 };
}

/** Fresh fielders for a delivery: the nine in the field, the keeper and the bowler. */
export function setField(
  input: Pick<DeliveryInput, 'fieldingTeam' | 'bowlerIndex' | 'field' | 'bowler' | 'striker'> &
    Partial<Pick<DeliveryInput, 'intent' | 'liveGuard' | 'manualField'>>,
): { fielders: Agent[]; keeper: number; bowler: number } {
  const { fieldingTeam, bowlerIndex } = input;
  const keeperIndex = Math.max(
    0,
    fieldingTeam.findIndex((player) => player.keeper),
  );
  const others = fieldingTeam
    .map((_, index) => index)
    .filter((index) => index !== keeperIndex && index !== bowlerIndex);
  const spots =
    input.manualField ??
    fieldPositions(
      input.field,
      input.striker.hand,
      input.liveGuard || input.field === '2027-practice' ? input.bowler.kind : undefined,
    );
  const ready = input.liveGuard || input.field.includes('practice');
  const atStation = (id: number, spot: Point, player: SimPlayer) => {
    const dz = L - spot.z;
    const gap = Math.sqrt(spot.x * spot.x + dz * dz);
    const facing = ready && gap > 0 ? { x: -spot.x / gap, z: dz / gap } : undefined;
    return createAgent(id, spot.x, spot.z, player.fielding, facing);
  };
  const fielders: Agent[] = [];
  others.slice(0, spots.length).forEach((index, i) => {
    const spot = spots[i];
    const player = fieldingTeam[index];
    if (spot && player) fielders.push(atStation(index, spot, player));
  });
  const keeper = fieldingTeam[keeperIndex];
  const bowler = fieldingTeam[bowlerIndex];
  const stand = keeperPosition(input.bowler.kind === 'spin');
  if (keeper) fielders.push(atStation(keeperIndex, stand, keeper));
  if (bowler) {
    const spot = followThrough(input.bowler.hand, input.intent?.crease);
    fielders.push(createAgent(bowlerIndex, spot.x, spot.z, bowler.fielding));
  }
  return { fielders, keeper: keeperIndex, bowler: bowlerIndex };
}

export function playDelivery(
  input: DeliveryInput,
  observe?: BallObserver,
  field?: FieldObserver,
): DeliveryResult {
  const { bowler, intent, batting, striker, env, random } = input;
  const side = striker.hand === 'right' ? 1 : -1;

  // The bowler misses the mark by an amount that shrinks with skill.
  const wayward = 1 - bowler.skill;
  const spreadScale = intent.pitchTarget ? 0 : 1;
  const line = intent.line * side + spreadScale * spread(random, 0.1 + 0.3 * wayward);
  const length = Math.max(0.3, intent.length + spreadScale * spread(random, 0.35 + 1.1 * wayward));
  const releaseKmh = intent.kmh + spreadScale * spread(random, 3);
  const kmh = bowler.kind === 'pace' ? clamp(releaseKmh, 100, 160) : releaseKmh;
  const overstepped = random.chance(0.002 + 0.012 * wayward);

  const from = {
    x: bowlingReleaseX(bowler.hand, intent.crease),
    y: (bowler.kind === 'pace' ? 2.12 : 2.25) * (input.releaseScale ?? 1),
    z: PITCH.poppingCrease,
  };
  const spinRate = bowler.kind === 'spin' ? 190 : 0;
  const options: BallOptions = {
    age: input.ballAge,
    seamTilt: bowler.kind === 'pace' ? intent.swing : 0,
    seamUpright: bowler.kind === 'pace' ? 0.4 + 0.6 * bowler.skill : 0,
    spin:
      bowler.kind === 'spin' ? { x: 50, y: 0, z: -intent.turn * spinRate } : { x: -25, y: 0, z: 0 },
  };
  const release = solveRelease(
    {
      from,
      target: intent.pitchTarget ?? { x: line, z: L - length },
      pace: kmh / 3.6,
      ball: options,
    },
    env,
  );
  const ball = createBall(from, release.velocity, options);
  observe?.(0, ball);
  const initialField = field ? setField(input) : undefined;
  if (initialField) field?.frame(0, initialField.fielders);

  const swing =
    batting.stroke === 'leave'
      ? null
      : planSwing(ball, env, {
          stroke: batting.stroke,
          hand: striker.hand,
          lofted: batting.lofted,
          timingError: batting.timingError,
          assist: batting.assist,
          power: batting.power,
          misread: batting.misread,
          steer: batting.steer ?? 0,
          ...(input.batTuning && { tuning: input.batTuning }),
          ...(input.liveGuard && { guardX: -STRIKER_GUARD.x * side }),
          ...(batting.aim && { aim: batting.aim }),
          ...(batting.advance && { advance: true }),
        });

  // Fly the ball to the batter. Note where it pitches and how high it passes the crease.
  let contact: ContactResult | null = null;
  let heightAtCrease = 0;
  let lineAtCrease = 0;
  let crossedCrease = false;
  let pitched: DeliveryResult['pitched'] = null;
  const landing = release.landing;
  const observePitch = (until: number) => {
    if (pitched || !landing || landing.time > until) return;
    const { x, z } = landing.pos;
    pitched = { x, z };
    observe?.(landing.time, { pos: landing.pos, spin: ball.spin, bounces: 1 });
  };
  let wicketHit: WicketBreak | null = null;
  let obstruction: { kind: 'body' | 'pad'; at: Vec3; t: number } | null = null;
  const padX = swing ? swing.sweet.x + 0.17 * side : 0.14 * side;
  let flown = 0;
  for (let step = 0; step < 600 && ball.pos.z < L + 0.3; step++) {
    const previous = { ...ball.pos };
    flown++;
    if (swing) {
      contact = stepSwing(swing, ball, env, SIM_DT, random);
      if (contact?.impact) {
        observePitch(contact.time);
        observe?.(contact.time, {
          pos: contact.impact.centre,
          spin: ball.spin,
          bounces: ball.bounces,
        });
        observe?.(flown * SIM_DT, ball);
        break;
      }
    } else {
      stepBall(ball, SIM_DT, env, random);
    }
    if (input.guardHeight && previous.z < STRIKER_GUARD.z && ball.pos.z >= STRIKER_GUARD.z) {
      const { part, point } = crossingAt(previous, ball.pos, STRIKER_GUARD.z);
      const offBody = point.x + STRIKER_GUARD.x * side;
      if (
        offBody >= -0.18 - BALL.radius &&
        offBody <= 0.15 + BALL.radius &&
        point.y <= input.guardHeight + BALL.radius
      ) {
        obstruction = { kind: 'body', at: point, t: (flown - 1 + part) * SIM_DT };
      }
    }
    if (!obstruction && !crossedCrease && ball.pos.z >= CREASE_Z) {
      crossedCrease = true;
      const { part, point } = crossingAt(previous, ball.pos, CREASE_Z);
      heightAtCrease = point.y;
      lineAtCrease = point.x;
      const offPad = point.x - padX;
      if (offPad >= -0.11 - BALL.radius && offPad <= 0.11 + BALL.radius && point.y <= 0.78) {
        obstruction = { kind: 'pad', at: point, t: (flown - 1 + part) * SIM_DT };
      }
    }
    if (!obstruction && previous.z < L && ball.pos.z >= L) {
      const { part, point } = crossingAt(previous, ball.pos, L);
      if (hitsWicket(point)) {
        wicketHit = { t: (flown - 1 + part) * SIM_DT, at: point, vel: { ...ball.vel } };
      }
    }
    observePitch(obstruction?.t ?? wicketHit?.t ?? flown * SIM_DT);
    if (obstruction || wicketHit) break;
    observe?.(flown * SIM_DT, ball);
    if (ball.rolling && ball.vel.z < 0.5) break; // a ball that died on the pitch
  }
  const hit = contact !== null && contact.kind !== 'miss';
  const bouncer = !hit && crossedCrease && heightAtCrease > SHOULDER && heightAtCrease <= HEAD;

  const base: BallOutcome = {};
  if (overstepped) base.illegal = 'no-ball';
  if (bouncer) base.bouncer = true;
  const finish = (
    ending: DeliveryEnding,
    outcome: BallOutcome,
    play: PlayResult | null = null,
    lbw: DeliveryResult['lbw'] = null,
    wicketBroken: WicketBreak | null = null,
  ): DeliveryResult => ({
    outcome: { ...base, ...outcome },
    ending,
    pitched,
    pitchTime: pitched && landing ? landing.time : null,
    kmh,
    contact,
    batterHit: obstruction?.t ?? null,
    play,
    lbw,
    wicketBroken,
  });

  const live = (noCatch: boolean): PlayResult => {
    const start = flown * SIM_DT;
    const { fielders, keeper, bowler: bowlerId } = initialField ?? setField(input);
    const setup = {
      ball,
      env,
      fielders,
      guards: { striker: keeper, bowler: bowlerId },
      runners: [
        createRunner('striker', striker.fielding),
        createRunner('non-striker', input.nonStriker.fielding, input.nonStrikerBacksUp),
      ] as [ReturnType<typeof createRunner>, ReturnType<typeof createRunner>],
      random,
      noCatch,
      ...(input.catchHeight === undefined ? {} : { catchHeight: input.catchHeight }),
      ...(input.dives?.length && {
        dives: input.dives.map(({ time, direction }) => ({ time: time - start, direction })),
      }),
      ...(input.caution === undefined ? {} : { caution: input.caution }),
      ...(input.throwEnd === undefined ? {} : { throwEnd: input.throwEnd }),
      ...(input.running && {
        running: {
          automatic: input.running.automatic,
          commands: input.running.commands.map(({ time, action }) => ({
            time: time - start,
            action,
          })),
        },
      }),
    };
    return resolvePlay(
      setup,
      observe && ((time, frame) => observe(start + time, frame)),
      field && {
        frame: (time, agents) => field.frame(start + time, agents),
        touch: (time, actor, kind, point, aim) =>
          field.touch(start + time, actor, kind, point, aim),
        dive: (time, actor, direction) => field.dive?.(start + time, actor, direction),
        runners: (time, runners, status) => field.runners?.(start + time, runners, status),
        wicket: (time, end, out) => field.wicket?.(start + time, end, out),
      },
    );
  };
  const fromPlay = (play: PlayResult, credit: NonNullable<BallOutcome['credit']>): BallOutcome => {
    const outcome: BallOutcome = { credit };
    if (play.boundary) outcome.boundary = play.boundary;
    else outcome.runsRun = play.runs;
    if (play.dismissal)
      outcome.dismissal = {
        kind: play.dismissal.kind,
        batter: play.dismissal.batter,
        fielder: play.dismissal.fielder,
        crossed: play.dismissal.crossed,
      };
    return outcome;
  };

  if (hit) {
    const play = live(false);
    const ending: DeliveryEnding = play.dismissal ? play.dismissal.kind : 'hit';
    return finish(ending, fromPlay(play, 'bat'), play);
  }

  if (obstruction) {
    if (swing && !contact) contact = missedSwing(swing, obstruction.t);
    // Keep the exact unimpeded path used by the decision for broadcast ball tracking.
    let wicketPoint: Vec3 | undefined;
    const projected = [{ ...obstruction.at }];
    const probe = cloneBall(ball);
    for (let step = 0; step < 60 && probe.vel.z > 0; step++) {
      const before = { ...probe.pos };
      stepBall(probe, SIM_DT, env);
      if (probe.pos.z >= L) {
        wicketPoint = crossingAt(before, probe.pos, L).point;
        projected.push(wicketPoint);
        break;
      }
      projected.push({ ...probe.pos });
    }
    const leg = legSide(striker.hand, input.liveGuard);
    const facts: LbwFacts = {
      pitched: pitched ? lineOf(pitched.x, leg) : null,
      impact: lineOf(obstruction.at.x, leg),
      hitting: wicketPoint !== undefined && hitsWicket(wicketPoint),
      shotOffered: batting.stroke !== 'leave',
      batFirst: false,
    };
    ball.pos = { ...obstruction.at };
    observe?.(obstruction.t, ball);
    const decision = lbwDecision(facts);
    const out = decision.out && !overstepped;
    const margin = (input.umpireAccuracy ?? 1) * STUMP_REACH;
    const onFieldOut =
      out &&
      (input.umpireAccuracy === undefined ||
        (wicketPoint !== undefined && wicketPoint.x * wicketPoint.x <= margin * margin));
    const evidence = {
      ...facts,
      out,
      onFieldOut,
      at: obstruction.at,
      time: obstruction.t,
      projected,
    };
    ball.vel.x = (ball.vel.x + 4 * side) * 0.35 + spread(random, 2.5);
    ball.vel.z *= obstruction.kind === 'pad' ? 0.18 : -0.12;
    ball.vel.y = 0.5;
    ball.rolling = false;
    if (out) {
      showDeadBall();
      return finish('lbw', { dismissal: { kind: 'lbw' } }, null, evidence);
    }
    const play = live(true);
    const outcome = fromPlay(play, 'leg-byes');
    if (!facts.shotOffered) outcome.runsRun = 0;
    return finish(play.dismissal ? play.dismissal.kind : obstruction.kind, outcome, play, evidence);
  }

  function showDeadBall() {
    if (!observe) return;
    for (let step = 0; step < 36; step++) {
      stepBall(ball, SIM_DT, env);
      observe((flown + step) * SIM_DT, ball);
    }
  }

  if (wicketHit) {
    if (swing && !contact) contact = missedSwing(swing, wicketHit.t);
    ball.pos = { ...wicketHit.at };
    observe?.(wicketHit.t, ball);
    ball.vel.x += wicketHit.at.x < 0 ? -2.8 : 2.8;
    ball.vel.z *= 0.22;
    ball.vel.y = 1.5;
    ball.rolling = false;
    showDeadBall();
    return finish('bowled', { dismissal: { kind: 'bowled' } }, null, null, wicketHit);
  }

  const reached = ball.pos.z >= L;

  // Through to the keeper. Wide if it was out of the batter's reach.
  const { off, leg } = wideGuides(striker.hand, input.wideLimits, input.liveGuard);
  const wide =
    !overstepped &&
    crossedCrease &&
    (lineAtCrease < Math.min(off, leg) ||
      lineAtCrease > Math.max(off, leg) ||
      heightAtCrease > HEAD);
  const ending: DeliveryEnding = batting.stroke === 'leave' ? 'left' : 'missed';
  const keeperTakes =
    (lineAtCrease < 0 ? -lineAtCrease : lineAtCrease) <= 1.7 && heightAtCrease <= 2.4;
  if (keeperTakes && reached && (field || input.strikerAdvanced)) {
    const placement = initialField ?? setField(input);
    const keeper = placement.fielders.find(({ id }) => id === placement.keeper);
    if (keeper) {
      const collectAt = keeper.pos.z - 0.55;
      for (let step = 0; step < 240 && ball.pos.z < collectAt && ball.vel.z > 0.5; step++) {
        stepBall(ball, SIM_DT, env);
        flown++;
        observe?.(flown * SIM_DT, ball);
      }
      if (ball.pos.z >= collectAt) {
        field?.touch(flown * SIM_DT, keeper, 'take', ball.pos);
        if (input.strikerAdvanced && !overstepped && bowler.kind === 'spin') {
          const t = flown * SIM_DT + 0.2;
          const at = { x: 0, y: WICKET.height - BALL.radius, z: L };
          field?.touch(t, keeper, 'stump', at);
          return finish(
            'stumped',
            {
              ...(wide ? { illegal: 'wide' } : {}),
              dismissal: { kind: 'stumped', fielder: keeper.id },
            },
            null,
            null,
            { t, at, vel: { x: 0, y: 0, z: -1 } },
          );
        }
      }
    }
  }
  if (keeperTakes || !reached) return finish(ending, wide ? { illegal: 'wide' } : {});
  // Past the keeper: byes (or wides) while the ball is chased.
  const play = live(true);
  const outcome = fromPlay(play, 'byes');
  if (wide) outcome.illegal = 'wide';
  return finish(play.dismissal ? play.dismissal.kind : ending, outcome, play);
}
