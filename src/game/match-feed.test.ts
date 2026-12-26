import { expect, test } from 'vitest';
import type { RunCommand } from '../sim/agents/running';
import { WORKED } from '../sim/ai/ai';
import { currentInnings } from '../sim/rules/match';
import { ruleSet } from '../sim/rules/rule-sets';
import type { BowlingProfile } from './bowling-aim';
import { matchFeed } from './match-feed';
import { DEFAULT_SETUP, defaultRoster, lineupAbilities } from './match-setup';
import { canAdvance, practiceDelivery, stepOut } from './pace-practice';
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
  const play = (checked: boolean, automatic = true, commands: RunCommand[] = []) =>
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
        running: { automatic, commands, queueNext: true },
      },
    );
  const push = play(true);
  expect(push.batting.power).toBe(WORKED);
  expect(push.batting.power).toBeLessThan(play(false).batting.power);
  expect(push.batting.steer).not.toBe(0);
  expect(push.result.outcome.runsRun).toBe(1);
  const crossing = push.field.running.find((frame) => frame.active && frame.available);
  if (!crossing) throw new Error('Expected a live single');
  expect(crossing.margin).toBeGreaterThan(0);
  expect(crossing.nextMargin).toBeLessThan(0);
  const call = { time: crossing.time + 0.2, action: 'run' } as const;
  const second = play(true, true, [call]);
  expect(second.field.running.some((frame) => frame.queued)).toBe(true);
  const stop = { time: call.time + 0.3, action: 'hold' } as const;
  const single = play(true, true, [call, stop]);
  expect(single.field.running.some((frame) => frame.queued)).toBe(true);
  expect(single.field.running.some((frame) => frame.time > stop.time && frame.queued)).toBe(false);
  expect(single.result.outcome).toEqual(push.result.outcome);
  expect(play(true, false).result.outcome.runsRun).toBe(0);
  expect(chase.batting.target).toBe(8);
  chase.finish(push.result.outcome);
  expect(chase.batting).toMatchObject({ striker: 0, runs: 1, legalBalls: 7 });
});

test('the advancing loft needs a straight ball of suitable pace and length', () => {
  const options = { line: 0.15, length: 5, kmh: 108, swing: 0, turn: 0 };
  expect(canAdvance('lofted-drive', options)).toBe(true);
  for (const other of [{ length: 1 }, { length: 9 }, { line: -0.42 }, { line: 0.67 }, { kmh: 149 }])
    expect(canAdvance('lofted-drive', { ...options, ...other })).toBe(false);
  expect(canAdvance('pull', options)).toBe(false);
});

test('a forward loft can charge spin or stay home, with no reroll on touch revisions', () => {
  const ball = { line: 0.17, length: 5, kmh: 87, swing: 0, turn: 0.35 };
  const loft = { stroke: 'on-drive', lofted: true, aim: { x: -0.6, z: -0.8 } } as const;
  const count = (spin: boolean) =>
    Array.from({ length: 100 }, (_, i) => stepOut(loft, ball, 4, i, spin));
  const attempts = count(true);
  expect(attempts).toEqual(count(true));
  expect(attempts.filter(Boolean).length).toBeGreaterThan(count(false).filter(Boolean).length);
  expect(attempts).toContain(false);
  const n = attempts.indexOf(true);
  expect(stepOut({ ...loft, aim: { x: 1, z: 0 } }, ball, 4, n, true)).toBe(false);
  expect(stepOut({ ...loft, lofted: false }, ball, 4, n, true)).toBe(false);
});

test('a late high-blade loft creates a real catch chance and loses energy', () => {
  const teams = {
    batting: lineupAbilities('India', defaultRoster('India', 'male')),
    fielding: lineupAbilities('Australia', defaultRoster('Australia', 'male')),
  };
  const loft = (timingError: number, tactical = true, attempt = 2) =>
    practiceDelivery(attempt, 'casual', { stroke: 'lofted-drive', lofted: true }, timingError, {
      teams,
      broadcastField: true,
      playerPlacement: true,
      tactical,
      rules: ruleSet('2027-t20', 2),
      pitchType: 'green',
    });
  const high = loft(0.065);
  const ordinary = loft(0.065, false);
  const apex = (shot: typeof high) => Math.max(...shot.frames.map((f) => f.pos.y));
  expect(high.result.contact?.kind).toBe('mistimed');
  expect(high.result.contact?.exitSpeed).toBeLessThan(ordinary.result.contact!.exitSpeed);
  expect(apex(high)).toBeGreaterThan(40);
  expect(apex(ordinary)).toBeLessThan(35);
  expect(high.result.outcome.dismissal?.kind).toBe('caught');
  expect(high.result.play?.events.some((e) => e.type === 'catch')).toBe(true);
  expect(high.result.outcome.runsRun ?? 0).toBe(0);
  expect(loft(0.065, true, 0).result.outcome.dismissal).toBeUndefined();
  expect(loft(0).result).toEqual(loft(0, false).result);
  expect(loft(-0.065).result).toEqual(loft(-0.065, false).result);
});

test('a computer batter can reach the pitch of spin or miss it and be stumped', () => {
  const play = (n: number, tactical = true) =>
    practiceDelivery(n, 'classic', undefined, 0, {
      bowl: { intent: { line: 0, length: 4.5, kmh: 82, turn: 0.15, swing: 0 }, style: 'off' },
      tactical,
      playerPlacement: true,
      broadcastField: true,
      rules: ruleSet('2027-t20', 2),
    });
  const attack = play(7);
  expect(attack.batting.advance).toBe(true);
  expect(attack.result.contact?.impact?.centre.z).toBeLessThan(17.5);
  expect(play(7, false).batting.advance).toBeUndefined();
  const miss = play(24);
  expect(miss.batting.advance).toBe(true);
  expect(miss.result.outcome.dismissal?.kind).toBe('stumped');
});
