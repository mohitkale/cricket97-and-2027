import { expect, test } from 'vitest';
import { practiceDelivery } from '../game/pace-practice';
import { createPracticeInnings } from '../game/practice-innings';
import { type CommentaryIntent, commentaryIntent, createCommentary, stitch } from './commentary';

const context = {
  ball: 1,
  at: 3.66,
  batter: 'Avani Joshi',
  bowler: 'Alex Brannigan',
  score: [18, 2],
} as const;

test('captions stitch name and number segments in spoken order', () => {
  const event = commentaryIntent(context, { legal: true, runs: 4, wicket: null }, 4);
  const parts = stitch('{batter} scores {runs}. The total is {score}.', event);
  expect(parts.map(({ value }) => value).join('')).toBe(
    'Avani Joshi scores 4. The total is 18 for 2.',
  );
  expect(parts.filter(({ kind }) => kind === 'number').map(({ value }) => value)).toEqual([
    4, 18, 2,
  ]);
});

test('the rope event interrupts routine commentary within the next frame', () => {
  const commentary = createCommentary();
  const regular = commentaryIntent({ ...context, at: 2.4 }, { legal: true, runs: 0, wicket: null });
  const boundary = commentaryIntent(context, { legal: true, runs: 4, wicket: null }, 4);
  commentary.enqueue(boundary);
  commentary.enqueue(regular);
  expect(commentary.advance(2.4)?.event.kind).toBe('dot');
  expect(commentary.advance(boundary.at - 0.02)).toBeUndefined();
  const renderedAt = boundary.at + 0.017;
  expect(commentary.advance(renderedAt)?.event.kind).toBe('boundary');
  expect(renderedAt - boundary.at).toBeLessThan(0.4);
  expect(commentary.advance(renderedAt + 0.03)).toBeUndefined();
});

test('captions use distinct lines within 30 balls across fifty simulated overs', () => {
  const commentary = createCommentary();
  const used = new Map<string, number>();
  const captions = new Map<string, number>();
  const kinds = new Set<CommentaryIntent['kind']>();
  let innings = createPracticeInnings();
  let overs = 0;
  for (let ball = 1; overs < 50 && ball < 500; ball++) {
    const { result } = practiceDelivery(
      ball,
      'casual',
      { stroke: ball % 3 === 0 ? 'lofted-drive' : 'cover-drive', lofted: ball % 3 === 0 },
      ball % 4 === 0 ? 0.09 : 0,
      { innings: innings.batting },
    );
    const ruling = innings.finish(result.outcome);
    const event = commentaryIntent(
      { ...context, ball, at: ball * 4, score: [innings.batting.runs, innings.batting.wickets] },
      ruling,
      result.outcome.boundary,
      result.outcome.illegal,
    );
    commentary.enqueue(event);
    const line = commentary.advance(event.at);
    if (!line) throw new Error(`Missing commentary for ball ${ball}`);
    expect(ball - (used.get(line.id) ?? -Infinity)).toBeGreaterThan(30);
    expect(ball - (captions.get(line.caption) ?? -Infinity)).toBeGreaterThan(30);
    used.set(line.id, ball);
    captions.set(line.caption, ball);
    kinds.add(event.kind);
    if (ruling.overComplete) overs++;
    if (ruling.inningsEnded) innings = createPracticeInnings();
  }
  expect(overs).toBe(50);
  expect(kinds.has('boundary')).toBe(true);
});
