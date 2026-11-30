import { hashString } from '../sim/core/prng';
import type { BallOutcome } from '../sim/rules/match';
import type { practiceDelivery } from './pace-practice';

export type BroadcastView = 'follow' | 'bowler' | 'stumps' | 'aerial' | 'crowd';
type Delivery = ReturnType<typeof practiceDelivery>;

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
    end: Math.max(0.6, dead + 0.32),
  };
}

export function replayTime(
  replay: Pick<ReturnType<typeof recordReplay>, 'start' | 'end'>,
  seconds: number,
) {
  return Math.min(replay.end, replay.start + Math.max(0, seconds));
}
