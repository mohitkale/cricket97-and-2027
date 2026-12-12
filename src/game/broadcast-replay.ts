import { GROUND } from '../sim/agents/field';
import { createBall, groundEnvironment, stepBall } from '../sim/ball/ball';
import { hashString } from '../sim/core/prng';
import type { BallOutcome } from '../sim/rules/match';
import { SIM_DT } from '../sim/units';
import { type PracticeFrame, type practiceDelivery, practiceGround } from './pace-practice';

export type BroadcastView = 'follow' | 'bowler' | 'stumps' | 'aerial' | 'crowd';
export type FieldView = 'batter' | 'square' | 'outfield' | 'catch';
type Delivery = ReturnType<typeof practiceDelivery>;

function boundaryTail(
  frames: readonly PracticeFrame[],
  hold: number,
  profile: Delivery['profile'],
): PracticeFrame[] {
  const last = frames.at(-1);
  const previous = frames.at(-2);
  if (!last || !previous || previous.time >= last.time) return [];
  const dt = last.time - previous.time;
  const { x, y, z } = last.pos;
  const ball = createBall(
    last.pos,
    { x: (x - previous.pos.x) / dt, y: (y - previous.pos.y) / dt, z: (z - previous.pos.z) / dt },
    { spin: { ...last.spin } },
  );
  const env = profile ? groundEnvironment('hard', profile) : practiceGround;
  ball.bounces = last.bounces;
  ball.rolling = y <= practiceGround.radius + 0.002 && Math.abs(ball.vel.y) < 0.1;
  return Array.from({ length: Math.ceil(hold / SIM_DT) }, (_, i) => {
    stepBall(ball, SIM_DT, env);
    return {
      time: last.time + (i + 1) * SIM_DT,
      pos: { ...ball.pos },
      spin: { ...ball.spin },
      bounces: ball.bounces,
    };
  });
}

/** Use the recorded positions to choose cuts once per play, in delivery time. */
export function liveCoverage({ result, frames, field, fieldReturn, profile }: Delivery) {
  const rope = result.outcome.boundary ? frames.at(-1)?.time : undefined;
  const catcher = result.play?.dismissal?.fielder;
  const take =
    result.play?.dismissal?.kind === 'caught' && catcher !== undefined
      ? field.track.get(catcher)?.events.find(({ kind }) => kind === 'catch')
      : undefined;
  const toweringSix = result.outcome.boundary === 6 && (frames.at(-1)?.pos.y ?? 0) > 16;
  const hold = rope !== undefined ? (toweringSix ? 1.7 : 0.9) : take ? 0.85 : 0;
  const contact = result.contact?.impact ? result.contact : undefined;
  const start = contact
    ? contact.time + 0.14
    : rope === undefined
      ? Infinity
      : Math.max(0.14, rope - 1.3);
  const impact = contact?.impact?.centre;
  const next = contact && frames.find(({ time }) => time >= contact.time + 0.12);
  const heading =
    impact && next
      ? { x: next.pos.x - impact.x, z: next.pos.z - impact.z }
      : { x: 0, z: contact ? -1 : 1 };
  const length = Math.hypot(heading.x, heading.z) || 1;
  heading.x /= length;
  heading.z /= length;
  const catchAt = take && contact ? Math.max(contact.time + 0.05, take.time - 0.73) : Infinity;
  const deepAt =
    contact &&
    frames.find(
      ({ time, pos }) =>
        time >= contact.time + 0.72 &&
        time < Math.min(catchAt, rope ?? Infinity, fieldReturn?.dead ?? Infinity) - 0.46 &&
        Math.hypot(pos.x, pos.z - GROUND.centre.z) > 29,
    )?.time;
  const outer = heading.z < -0.76 ? 'batter' : 'square';
  return {
    roofs:
      result.play?.events.flatMap((e) =>
        e.type === 'roof' ? [{ ...e, time: (field.running[0]?.time ?? 0) + e.t }] : [],
      ) ?? [],
    take,
    rope,
    hold,
    heading,
    tail: rope !== undefined ? boundaryTail(frames, hold, profile) : [],
    view(time: number): FieldView | undefined {
      if (time >= catchAt) return 'catch';
      if (time < start) return undefined;
      return deepAt !== undefined && time >= deepAt ? 'outfield' : outer;
    },
  };
}

export function postBallView(
  time: number,
  dead: number,
  outcome: BallOutcome,
  attempt: number,
): BroadcastView | undefined {
  if (time < dead + 0.24) return undefined;
  if (outcome.dismissal?.kind === 'caught') return 'follow';
  if (outcome.dismissal) return 'stumps';
  if (outcome.boundary) return 'crowd';
  return attempt % 3 === 2 ? 'aerial' : 'bowler';
}

/** The trace includes the last input, fielders and running as well as the ball and result. */
export function deliveryHash(delivery: Delivery): string {
  const { track, ...field } = delivery.field;
  return hashString(JSON.stringify({ ...delivery, field: { ...field, track: [...track] } }))
    .toString(16)
    .padStart(8, '0');
}

export function recordReplay(delivery: Delivery, approach: number, dead: number) {
  const source = structuredClone(delivery);
  const start = -Math.min(approach, 0.65);
  return {
    source,
    start,
    end: Math.max(0.6, dead + Math.max(0.32, liveCoverage(delivery).hold)),
  };
}

export function replayTime(
  replay: Pick<ReturnType<typeof recordReplay>, 'start' | 'end'>,
  seconds: number,
) {
  return Math.min(replay.end, replay.start + Math.max(0, seconds));
}
