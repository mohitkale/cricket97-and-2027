import { expect, test } from 'vitest';
import { practiceDelivery } from '../game/pace-practice';
import { createPracticeInnings } from '../game/practice-innings';
import { type CommentaryIntent, commentaryIntent, createCommentary, stitch } from './commentary';
import bank from './commentary-lines.json';
import { leadCommentary } from './match-calls';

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

test('the late chase adds factual captions without changing the spoken parts', () => {
  function call(needed: number, balls: number) {
    const commentary = createCommentary();
    commentary.enqueue(
      commentaryIntent(
        { ...context, chase: { needed, balls } },
        { legal: true, runs: 1, wicket: null },
      ),
    );
    const rendered = commentary.advance(context.at);
    if (!rendered) throw new Error('Missing chase call');
    const spoken = rendered.parts.map(({ value }) => value).join('');
    return rendered.caption.slice(spoken.length);
  }
  expect(call(20, 13)).toBe('');
  expect(call(14, 12)).toBe(' 14 needed off 12 balls.');
  expect(call(1, 1)).toBe(' 1 needed off 1 ball.');
  expect(call(1, 0)).toBe(' Scores level.');
  expect(call(2, 0)).toBe('');
  expect(call(-2, 0)).toBe(' Winning runs!');
});

test('shared recorded sentences get a rest even when the clip IDs differ', () => {
  const dot = ['Quiet. Good line.', '{bowler}. Quiet. Good length.', 'No run. Well bowled.'];
  const commentary = createCommentary(1, { ...bank, dot, regular: [] }, 90);
  let previous = '';
  for (let ball = 1; ball <= 10; ball++) {
    commentary.enqueue(
      commentaryIntent({ ...context, ball }, { legal: true, runs: 0, wicket: null }),
    );
    const caption = commentary.advance(context.at + ball * 5)?.caption;
    expect(caption).toBeDefined();
    if (ball === 2) expect(caption?.includes('Quiet.')).not.toBe(previous.includes('Quiet.'));
    previous = caption ?? '';
  }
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

test('a boundary wide calls the ruled extras before four, with a wicket still taking priority', () => {
  const ruling = { legal: false, runs: 5, wicket: null };
  const event = commentaryIntent(context, ruling, 4, 'wide');
  expect(event).toMatchObject({ kind: 'extra', result: 'a wide', runs: 5, wideBoundary: true });
  expect(leadCommentary()(event)?.text).toMatch(/wide/i);
  const commentary = createCommentary();
  commentary.enqueue(commentaryIntent(context, { legal: true, runs: 0, wicket: null }));
  commentary.enqueue(event);
  expect(commentary.advance(context.at)?.caption).toBe('Five wides · Boundary.');
  expect(commentaryIntent(context, { ...ruling, wicket: 'stumped' }, undefined, 'wide').kind).toBe(
    'wicket',
  );
  expect(commentaryIntent(context, { ...ruling, legal: true, runs: 4 }, 4).result).toBe('four');
});

test('a winning wide boundary keeps the total, with no promise of another ball', () => {
  const event = commentaryIntent(
    { ...context, chase: { needed: 0, balls: 4 } },
    { legal: false, runs: 5, wicket: null },
    4,
    'wide',
  );
  const commentary = createCommentary();
  commentary.enqueue(event);
  expect(commentary.advance(context.at)?.caption).toBe('Five wides · Boundary. Winning runs!');
  expect(leadCommentary()(event)?.text).toBe("It's a wide.");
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
