import type { DeliveryResult } from '../sim/match/delivery';
import type { BallOutcome, BallSummary, InningsState } from '../sim/rules/match';
import { PITCH } from '../sim/units';
import type { practiceDelivery } from './pace-practice';

type Delivery = ReturnType<typeof practiceDelivery>;
type Point = readonly [x: number, z: number];

export interface BroadcastBall {
  innings: number;
  over: number;
  runs: number;
  wicket: boolean;
  extra?: BallOutcome['illegal'];
  kmh: number;
  bowler?: number;
  creditedWicket?: boolean;
  pitch?: Point;
  strike?: Point;
}

export function onFieldOutcome(result: DeliveryResult): BallOutcome {
  if (result.outcome.dismissal?.kind !== 'lbw' || result.lbw?.onFieldOut !== false)
    return result.outcome;
  const { dismissal: _dismissal, ...outcome } = result.outcome;
  return outcome;
}

export function broadcastBall(
  delivery: Delivery,
  outcome: BallOutcome,
  ruling: BallSummary,
  innings: number,
  legalBefore: number,
  bowler?: number,
): BroadcastBall {
  const { result, frames } = delivery;
  const bounce = result.pitched;
  const event = result.play?.events.find(({ type }) => type === 'boundary' || type === 'catch');
  const end = event ? frames.find(({ time }) => time >= event.t) : frames.at(-1);
  return {
    innings,
    over: Math.floor(legalBefore / 6),
    runs: ruling.runs,
    wicket: Boolean(ruling.wicket),
    ...(!ruling.legal && { extra: outcome.illegal ?? 'no-ball' }),
    kmh: result.kmh,
    ...(bowler !== undefined && {
      bowler,
      creditedWicket: !!ruling.wicket && ruling.wicket !== 'run-out',
    }),
    ...(bounce && { pitch: [bounce.x, PITCH.length - bounce.z] }),
    ...(result.contact?.impact && end && { strike: [end.pos.x, end.pos.z - PITCH.length] }),
  };
}

export function hasHatTrick(rows: readonly BroadcastBall[], innings: number, bowler: number) {
  return (
    rows
      .filter((ball) => ball.innings === innings && ball.bowler === bowler)
      .slice(-3)
      .filter((ball) => ball.creditedWicket).length === 3
  );
}

export function liveTotals(innings: InningsState, overs: number) {
  const stand = innings.fallOfWickets.at(-1);
  const ballsLeft = Math.max(0, overs * 6 - innings.legalBalls);
  return {
    partnership: innings.runs - (stand?.runs ?? 0),
    partnershipBalls: innings.legalBalls - (stand?.legalBalls ?? 0),
    requiredRate:
      innings.target !== null && ballsLeft > 0
        ? (Math.max(0, innings.target - innings.runs) * 6) / ballsLeft
        : null,
  };
}
