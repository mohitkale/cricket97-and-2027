import {
  applyBall,
  type BallOutcome,
  bowlerRefusal,
  createMatch,
  currentInnings,
  type MatchState,
  setBowler,
} from '../sim/rules/match';
import { ruleSet } from '../sim/rules/rule-sets';

export const PRACTICE_OVERS = 5;
export const QUICK_PLAY_OVERS = 2;
export const RESET_WALK = 1.05;
export const RESULT_BEAT = (0.55 + RESET_WALK) * 1.2 - RESET_WALK;
// Play the reset under a score card, covering its full voice line. Live play
// keeps its own clock. A filmed introduction still has the lens to itself.
export function resetTiming(card: number, filmed: boolean) {
  const walk = RESULT_BEAT + RESET_WALK;
  return filmed ? { delay: card, rate: 1 } : { delay: 0, rate: walk / Math.max(walk, card) };
}

const BOWLERS = [9, 10, 6, 7, 8];

/** A practice session plays one innings using the shared score and strike rules. */
export function createPracticeInnings(
  overs = PRACTICE_OVERS,
  bowlers: readonly number[] = BOWLERS,
  match: MatchState = createMatch(ruleSet('2027-t20', overs)),
  initialAttempts = 0,
) {
  const batting = currentInnings(match);
  const firstBowler = bowlers[0];
  if (firstBowler === undefined) throw new Error('Missing practice bowler');
  if (batting.bowler === null) setBowler(match, firstBowler);
  let attempts = initialAttempts;
  return {
    batting,
    get rules() {
      return match.rules;
    },
    get attempts() {
      return attempts;
    },
    get end() {
      return Math.floor(batting.legalBalls / match.rules.ballsPerOver) % 2;
    },
    preview(outcome: BallOutcome) {
      return applyBall(structuredClone(match), outcome);
    },
    finish(outcome: BallOutcome) {
      const decision = applyBall(match, outcome);
      attempts++;
      if (decision.overComplete && !decision.inningsEnded) {
        const over = batting.legalBalls / match.rules.ballsPerOver;
        const rotated = bowlers.map((_, index) => bowlers[(over + index) % bowlers.length]);
        const bowler = rotated.find((index) => index !== undefined && !bowlerRefusal(match, index));
        if (bowler === undefined) throw new Error('Missing practice bowler');
        setBowler(match, bowler);
      }
      return decision;
    },
  };
}
