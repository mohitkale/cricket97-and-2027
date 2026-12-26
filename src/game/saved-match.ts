import type { GroundConditions } from '../sim/ball/ball';
import { createMatch, currentInnings, type MatchState } from '../sim/rules/match';
import { type RuleSetId, ruleSet } from '../sim/rules/rule-sets';
import type { BroadcastBall } from './broadcast-stats';
import type { FieldPlan } from './field-presets';
import {
  type MatchSetup,
  mittiCup,
  type RosterPlayer,
  readRoster,
  restoreTeamNames,
  rosterNames,
} from './match-setup';
import { TEAM_NGP } from './t20-rosters';
import { groundConditions } from './venues';

export type Coin = 'heads' | 'tails';
export type TossChoice = 'bat' | 'bowl';
export interface SavedMatch {
  version: 1;
  setup: MatchSetup;
  lineups: [RosterPlayer[], RosterPlayer[]];
  match: MatchState;
  stage: 'play' | 'break' | 'result';
  attempts: number;
  /** Saved at the toss. Old matches retain their original delivery sequence. */
  bowlingSeed?: number;
  /** Fixed at the toss. Pre-M14 saves retain their original circular field. */
  ground?: GroundConditions;
  broadcastBalls?: BroadcastBall[];
  fieldPlan?: FieldPlan;
  toss: { coin: Coin; playerWon: boolean; battingFirst: 0 | 1 };
}

const key = 'cricket:active-match';

/** A side contest only. Read the official batting cards, including super overs. */
export function mittiSixes({ setup, match }: SavedMatch) {
  if (!mittiCup(setup)) return;
  const teams = [setup.batting, setup.fielding];
  const totals = { ngp: 0, champaneer: 0 };
  for (const { battingTeam, batters } of match.innings) {
    const side = teams[battingTeam] === TEAM_NGP ? 'ngp' : 'champaneer';
    for (const batter of batters) totals[side] += batter.sixes;
  }
  return totals;
}

export function newMatch(
  setup: MatchSetup,
  call: Coin,
  ifWon: TossChoice,
  coin: Coin,
  format: RuleSetId = '2027-t20',
  bowlingSeed?: number,
): SavedMatch {
  const playerWon = call === coin;
  // The opposition takes first use of the pitch when they win.
  const battingFirst = playerWon && ifWon === 'bat' ? 0 : 1;
  const edition = format === '1997-odi' ? '1997' : '2027';
  return {
    version: 1,
    ...(edition === '2027' && { ground: groundConditions(setup.venue) }),
    setup:
      bowlingSeed !== undefined && setup.surface === 'standard'
        ? { ...setup, surface: 'hard' }
        : setup,
    ...(bowlingSeed !== undefined && { bowlingSeed }),
    lineups: [
      readRoster(setup.batting, setup.mode, edition).slice(0, 11),
      readRoster(setup.fielding, setup.mode, edition).slice(0, 11),
    ],
    match: createMatch(ruleSet(format, setup.overs), battingFirst),
    stage: 'play',
    attempts: 0,
    toss: { coin, playerWon, battingFirst },
  };
}

/** Before the first delivery, the toss describes the original teams, even when the player fields. */
export function openingToss({ stage, attempts, match, setup, toss }: SavedMatch) {
  if (stage !== 'play' || attempts || match.innings.length !== 1) return;
  return {
    face: toss.coin === 'heads' ? 'Heads' : 'Tails',
    winner: `${toss.playerWon ? setup.batting : setup.fielding} won the toss`,
    action: toss.battingFirst === 0 ? 'You bat first' : 'You bowl first',
  };
}

export function readSavedMatch(): SavedMatch | undefined {
  try {
    const match = JSON.parse(localStorage.getItem(key) ?? 'null') as SavedMatch | null;
    if (!match || match.version !== 1 || !['play', 'break', 'result'].includes(match.stage)) return;
    if (!Number.isSafeInteger(match.attempts) || match.attempts < 0) return;
    if (match.ground !== undefined) {
      const { square, straight, pace, air, crosswind } = match.ground ?? {};
      const valid = (n: number, min: number, max: number) =>
        Number.isFinite(n) && n >= min && n <= max;
      if (
        !valid(square, 62, 65) ||
        !valid(straight, 62, 65) ||
        !valid(air, 0.9, 1.02) ||
        (crosswind !== undefined && !valid(crosswind, 0, 8)) ||
        !valid(pace, 0.95, 1.05)
      )
        delete match.ground;
    }
    if (match.lineups.length !== 2 || match.lineups.some((xi) => xi.length !== 11)) return;
    if (match.match.innings.length < 1 || match.match.teamSize !== 11) return;
    restoreTeamNames(match.setup);
    match.lineups[0] = rosterNames(match.setup.batting, match.lineups[0]);
    match.lineups[1] = rosterNames(match.setup.fielding, match.lineups[1]);
    return match;
  } catch {
    return undefined;
  }
}

export function storeMatch(saved: SavedMatch) {
  try {
    localStorage.setItem(key, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

export function progressMatch(saved: SavedMatch, attempts: number) {
  saved.stage = saved.match.result
    ? 'result'
    : currentInnings(saved.match).bowler === null &&
        currentInnings(saved.match).legalBalls === 0 &&
        saved.match.innings.length > 1
      ? 'break'
      : 'play';
  saved.attempts = saved.stage === 'play' ? attempts : 0;
  return storeMatch(saved);
}
