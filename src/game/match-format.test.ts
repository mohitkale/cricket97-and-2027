import { expect, test } from 'vitest';
import { countField, faultsOf } from '../sim/agents/field';
import { currentInnings } from '../sim/rules/match';
import { ruleSet } from '../sim/rules/rule-sets';
import { DEFAULT_SETUP, MATCH_OVERS } from './match-setup';
import { practiceDelivery } from './pace-practice';
import { createPracticeInnings } from './practice-innings';
import { newMatch } from './saved-match';

test('all four match durations use legal fields and practice retains nine fielding players', () => {
  expect(MATCH_OVERS).toEqual([2, 5, 10, 20]);
  expect(practiceDelivery(0, 'casual').field.track.size).toBe(9);
  for (const overs of MATCH_OVERS) {
    const rules = ruleSet('2027-t20', overs);
    for (const over of [0, overs - 1]) {
      const { field } = practiceDelivery(over * 6, 'casual', undefined, undefined, {
        overs,
        rules,
      });
      const points = [...field.track].flatMap(([id, track]) => {
        const first = track.keys[0];
        return first && id !== field.bowler && id !== field.keeper ? [first] : [];
      });
      expect(points).toHaveLength(9);
      expect(faultsOf(points, rules, over, 'right', true)).toEqual([]);
      if (over === 0) expect(countField(points, 'right', true).outsideCircle).toBe(2);
    }
  }
});

test('a tied match plays a super over with a legal free hit and a winning chase', () => {
  const saved = newMatch(DEFAULT_SETUP, 'heads', 'bat', 'heads');
  for (let leg = 0; leg < 2; leg++) {
    const innings = createPracticeInnings(2, undefined, saved.match);
    for (let ball = 0; ball < 12; ball++) innings.finish(ball === 0 ? { runsRun: 2 } : {});
  }
  expect(saved.match.superOver).toBe(true);
  expect(currentInnings(saved.match).battingTeam).toBe(1);
  const first = createPracticeInnings(1, undefined, saved.match);
  first.finish({ illegal: 'no-ball' });
  expect(first.batting).toMatchObject({ freeHit: true, legalBalls: 0, runs: 1 });
  const free = first.finish({ dismissal: { kind: 'bowled' } });
  expect(free).toMatchObject({ wasFreeHit: true, dismissalDisallowed: true, freeHitNext: false });
  for (let ball = 1; ball < 6; ball++) first.finish({});
  const second = createPracticeInnings(1, undefined, saved.match);
  expect(second.batting.target).toBe(2);
  second.finish({ runsRun: 2 });
  expect(saved.match.result).toMatchObject({ type: 'win', winner: 0 });
  expect(saved.match.innings.slice(0, 2).map(({ runs }) => runs)).toEqual([2, 2]);
});
