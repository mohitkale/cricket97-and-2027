import { chooseField, fieldPositions, insideCircle } from '../sim/agents/field';
import { AI_LEVELS, type AiLevel, chooseDelivery, type Situation } from '../sim/ai/ai';
import { Rng } from '../sim/core/prng';
import type { Bowling } from '../sim/match/players';
import type { InningsState } from '../sim/rules/match';
import type { RuleSet } from '../sim/rules/rule-sets';
import type { BowlingProfile } from './bowling-aim';
import type { PracticeBowl } from './practice-feed';

/** The same saved state must give the same ball after a reload or run command. */
export function matchFeed(
  seed: number,
  innings: number,
  attempt: number,
  state: InningsState,
  rules: RuleSet,
  profile: BowlingProfile,
  hand: Bowling['hand'],
  assist: AiLevel,
): PracticeBowl {
  const random = new Rng(seed).stream(`match-feed:${innings}:${attempt}`);
  const { ballsPerOver, overs } = rules;
  const situation: Situation = {
    over: Math.floor(state.legalBalls / ballsPerOver),
    overs,
    wickets: state.wickets,
    toWin: state.target === null ? null : state.target - state.runs,
    ballsLeft: overs * ballsPerOver - state.legalBalls,
    bouncersLeft: rules.bouncersPerOver - state.over.bouncers,
    ballAge: attempt / ballsPerOver,
  };
  // All-rounders can mix in their other release rather than switch on a fixed ball.
  const bowler: Bowling =
    profile.kind === 'spin' && profile.paceKmh && random.chance(0.22)
      ? { ...profile, kind: 'pace', kmh: profile.paceKmh, turn: null }
      : profile.alternateSpin && random.chance(0.3)
        ? { ...profile, turn: profile.alternateSpin }
        : profile;
  const squeezed = situation.toWin !== null && situation.toWin <= situation.ballsLeft;
  const pressure =
    state.freeHit || situation.ballsLeft <= ballsPerOver ? 0.85 : squeezed ? 0.45 : 0;
  const plan = chooseDelivery(bowler, situation, AI_LEVELS[assist], random, pressure);
  const field = chooseField(rules, situation.over, bowler.kind, true, true);
  const off = hand === 'right' ? 1 : -1;
  let cover = 0;
  for (const spot of fieldPositions(field, hand, bowler.kind)) {
    if (!insideCircle(spot)) cover += spot.x * off > 0 ? 1 : -1;
  }
  // For a live right-hander +x is off. playDelivery mirrors the line for left-handers.
  // Bowl towards the protected side, but keep the yorker on the stumps.
  const line = -plan.line + (plan.length > 2 ? cover * 0.045 : 0);
  return {
    style: bowler.turn,
    hand: bowler.hand,
    timing: 'On time',
    intent: {
      ...plan,
      line,
      turn: bowler.hand === 'left' ? -plan.turn : plan.turn,
      swing: plan.swing * off,
      crease: random.chance(0.18) ? 'around' : 'over',
    },
  };
}
