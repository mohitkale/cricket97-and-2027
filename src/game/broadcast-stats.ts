import type { DeliveryResult } from '../sim/match/delivery';
import type {
  BallOutcome,
  BallSummary,
  BatterCard,
  BowlerCard,
  InningsState,
} from '../sim/rules/match';
import { BALL, PITCH, WICKET } from '../sim/units';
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
  // Play events use seconds since the bat. Recorded frames use delivery time.
  const start = delivery.field.running[0]?.time ?? result.contact?.time ?? 0;
  const end = (event && frames.find(({ time }) => time >= start + event.t - 1e-8)) ?? frames.at(-1);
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

/** The field may be fooled by a near miss. Keep the actual decision and review evidence intact. */
export function credibleAppeal(
  e: DeliveryResult['lbw'],
  ruling: Pick<BallSummary, 'legal' | 'wasFreeHit'>,
) {
  if (
    !e ||
    !ruling.legal ||
    ruling.wasFreeHit ||
    e.batFirst ||
    e.pitched === 'outside-leg' ||
    e.impact === 'outside-leg' ||
    (e.impact === 'outside-off' && e.shotOffered)
  )
    return false;
  const p = e.projected.at(-1);
  return (
    e.hitting ||
    (!!p &&
      p.z >= PITCH.length - 0.001 &&
      Math.abs(p.x) <= WICKET.width / 2 + 2 * BALL.radius &&
      p.y <= WICKET.height + 2 * BALL.radius)
  );
}

export function battingMilestone(outcome: BallOutcome, ruling: BallSummary, runs: number) {
  if (ruling.wicket || outcome.illegal === 'wide' || (outcome.credit ?? 'bat') !== 'bat') return 0;
  const next = 50 * (Math.floor(runs / 50) + 1);
  return runs + (outcome.boundary ?? outcome.runsRun ?? 0) >= next ? next : 0;
}

/** A boundary earns a batter close-up when it brings up a fifty or wins the chase. */
export function boundaryMilestone(outcome: BallOutcome, ruling: BallSummary, strikerRuns: number) {
  if (!outcome.boundary || ruling.wicket) return false;
  if (ruling.inningsEnded === 'target-reached') return true;
  return !!battingMilestone(outcome, ruling, strikerRuns);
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

const rate = (runs: number, count: number, factor = 1) =>
  count ? ((runs * factor) / count).toFixed(2) : '—';

export function battingAverage(innings: readonly InningsState[], team: 0 | 1, player: number) {
  let runs = 0;
  let dismissals = 0;
  for (const card of innings) {
    if (card.battingTeam !== team) continue;
    const batter = card.batters[player];
    runs += batter?.runs ?? 0;
    if (batter?.out) dismissals++;
  }
  return rate(runs, dismissals);
}

export const strikeRate = (batter?: BatterCard) => rate(batter?.runs ?? 0, batter?.balls ?? 0, 100);
export const economyRate = (bowler?: BowlerCard) => rate(bowler?.runs ?? 0, bowler?.balls ?? 0, 6);
