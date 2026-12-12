import { expect, test } from 'vitest';
import { WORKED } from '../sim/ai/ai';
import { currentInnings } from '../sim/rules/match';
import type { BowlingProfile } from './bowling-aim';
import { matchFeed } from './match-feed';
import { DEFAULT_SETUP, lineupAbilities } from './match-setup';
import { practiceDelivery } from './pace-practice';
import { createPracticeInnings } from './practice-innings';
import { newMatch } from './saved-match';

const pace: BowlingProfile = { kind: 'pace', hand: 'right', kmh: 140, skill: 0.8, turn: null };

test('a new toss fixes the pitch across bowler changes without changing the selected setup or old saves', () => {
  const start = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads', '2027-t20', 0);
  expect(start.bowlingSeed).toBe(0);
  expect(start.setup.surface).toBe('hard');
  expect(DEFAULT_SETUP.surface).toBe('standard');
  const old = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
  expect(old.setup.surface).toBe('standard');
  expect(old.bowlingSeed).toBeUndefined();
  const dry = newMatch(
    { ...DEFAULT_SETUP, surface: 'dry' },
    'heads',
    'bowl',
    'heads',
    '2027-t20',
    9,
  );
  const innings = createPracticeInnings(2, undefined, dry.match);
  const firstBowler = innings.batting.bowler;
  for (let i = 0; i < 6; i++) innings.finish({});
  expect(innings.batting.bowler).not.toBe(firstBowler);
  expect(dry.setup.surface).toBe('dry');
});

test('seeded choices survive reloads, vary across overs and adjust to chase pressure and bouncer limits', () => {
  const game = newMatch({ ...DEFAULT_SETUP, overs: 20 }, 'heads', 'bat', 'heads', '2027-t20', 45);
  const innings = currentInnings(game.match);
  const sample = (state = innings, seed = 45, profile = pace) =>
    Array.from(
      { length: 96 },
      (_, i) => matchFeed(seed, 1, i, state, game.match.rules, profile, 'right', 'pro').intent,
    );
  const opening = sample();
  expect(sample(JSON.parse(JSON.stringify(innings)))).toEqual(opening);
  expect(sample(innings, 12)).not.toEqual(opening);
  expect(opening.slice(0, 6)).not.toEqual(opening.slice(6, 12));
  expect(opening.some((ball) => ball.length > 10)).toBe(true);
  const used = sample({
    ...innings,
    over: { ...innings.over, bouncers: game.match.rules.bouncersPerOver },
  });
  expect(used.some((ball) => ball.length > 10)).toBe(false);
  const tight = sample({ ...innings, target: 90 });
  const yorkers = (list: typeof tight) => list.filter((ball) => ball.length < 2).length;
  expect(yorkers(tight)).toBeGreaterThan(yorkers(opening));
  const spin = sample(innings, 45, {
    kind: 'spin',
    hand: 'left',
    kmh: 90,
    skill: 0.8,
    turn: 'off',
  });
  expect(spin.some((ball) => ball.turn < 0)).toBe(true);
  expect(spin.every((ball) => ball.turn <= 0)).toBe(true);
});

test('a controlled push can rotate strike in a chase of eight from six, while hold still overrides it', () => {
  const game = newMatch(DEFAULT_SETUP, 'heads', 'bowl', 'heads', '2027-t20', 1);
  const first = createPracticeInnings(2, undefined, game.match);
  first.finish({ boundary: 6 });
  first.finish({ runsRun: 1 });
  for (let i = 2; i < 12; i++) first.finish({});
  const chase = createPracticeInnings(2, undefined, game.match);
  for (let i = 0; i < 6; i++) chase.finish({});
  const teams = {
    batting: lineupAbilities('India', game.lineups[0]),
    fielding: lineupAbilities('Australia', game.lineups[1]),
  };
  const profile = teams.fielding[chase.batting.bowler ?? 9]?.bowling;
  const hand = teams.batting[chase.batting.striker]?.hand;
  if (!profile || !hand) throw new Error('Missing players');
  const feed = matchFeed(1, 2, chase.attempts, chase.batting, chase.rules, profile, hand, 'casual');
  const play = (checked: boolean, automatic = true) =>
    practiceDelivery(
      chase.attempts,
      'casual',
      { stroke: 'straight-drive', lofted: false, checked },
      0,
      {
        tactical: true,
        teams,
        feed,
        strikerHand: hand,
        playerPlacement: true,
        broadcastField: true,
        innings: chase.batting,
        overs: 2,
        rules: chase.rules,
        pitchType: 'hard',
        running: { automatic, commands: [], queueNext: true },
      },
    );
  const push = play(true);
  expect(push.batting.power).toBe(WORKED);
  expect(push.batting.power).toBeLessThan(play(false).batting.power);
  expect(push.batting.steer).not.toBe(0);
  expect(push.result.outcome.runsRun).toBe(1);
  expect(play(true, false).result.outcome.runsRun).toBe(0);
  expect(chase.batting.target).toBe(8);
  chase.finish(push.result.outcome);
  expect(chase.batting).toMatchObject({ striker: 0, runs: 1, legalBalls: 7 });
});
