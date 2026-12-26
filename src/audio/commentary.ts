import { Rng } from '../sim/core/prng';
import type { BallSummary } from '../sim/rules/match';
import bank from './commentary-lines.json';

export type CommentaryKind = Exclude<keyof typeof bank, 'regular'>;
export type CommentaryBank = Record<keyof typeof bank, string[]>;
export interface CommentaryIntent {
  kind: CommentaryKind;
  ball: number;
  at: number;
  batter: string;
  bowler: string;
  runs: number;
  score: readonly [runs: number, wickets: number];
  result: string;
  wideBoundary?: boolean;
  /** Runs still required and legal balls left after this delivery. */
  chase?: { needed: number; balls: number };
}
type VoicePart = { kind: 'phrase' | 'name' | 'number'; value: string | number };

const PRIORITY: Record<CommentaryKind, number> = {
  boundary: 3,
  wicket: 3,
  extra: 2,
  runs: 1,
  dot: 1,
};
const RECENT_BALLS = 30;
const HOLD_SECONDS = 1.75;

export function chaseCaption(chase: CommentaryIntent['chase']) {
  if (!chase) return '';
  const { needed, balls } = chase;
  if (needed <= 0) return ' Winning runs!';
  if (balls <= 0) return needed === 1 ? ' Scores level.' : '';
  if (balls > 12) return '';
  return ` ${needed} needed off ${balls} ${balls === 1 ? 'ball' : 'balls'}.`;
}

// Several recorded lines share an opening or closing sentence, sometimes after a name.
const phrases = (line: string) => line.replace(/^\{\w+\}\. /, '').split('. ');

export function wideBoundaryLabel(runs: number) {
  return (runs === 5 ? 'Five' : runs) + ' wides · Boundary';
}

export function commentaryIntent(
  context: Omit<CommentaryIntent, 'kind' | 'runs' | 'result'>,
  ruling: Pick<BallSummary, 'legal' | 'runs' | 'wicket'>,
  boundary?: 4 | 6,
  illegal?: 'wide' | 'no-ball',
): CommentaryIntent {
  const { runs, wicket, legal } = ruling;
  if (wicket) return { ...context, kind: 'wicket', runs, result: wicket.replaceAll('-', ' ') };
  if (illegal === 'wide') {
    return {
      ...context,
      kind: 'extra',
      runs,
      result: 'a wide',
      ...(boundary && { wideBoundary: true }),
    };
  }
  if (boundary) {
    return {
      ...context,
      kind: 'boundary',
      runs: boundary,
      result: boundary === 4 ? 'four' : 'six',
    };
  }
  if (!legal) return { ...context, kind: 'extra', runs, result: 'a no-ball' };
  return runs
    ? { ...context, kind: 'runs', runs, result: runs === 1 ? 'one run' : `${runs} runs` }
    : { ...context, kind: 'dot', runs, result: 'a dot ball' };
}

export function stitch(line: string, event: CommentaryIntent): VoicePart[] {
  return line
    .split(/(\{[a-z]+\})/)
    .filter(Boolean)
    .flatMap((part): VoicePart[] => {
      switch (part) {
        case '{batter}':
          return [{ kind: 'name', value: event.batter }];
        case '{bowler}':
          return [{ kind: 'name', value: event.bowler }];
        case '{ball}':
          return [{ kind: 'number', value: event.ball }];
        case '{runs}':
          return [{ kind: 'number', value: event.runs }];
        case '{score}':
          return [
            { kind: 'number', value: event.score[0] },
            { kind: 'phrase', value: ' for ' },
            { kind: 'number', value: event.score[1] },
          ];
        case '{result}':
          return [{ kind: 'phrase', value: event.result }];
        default:
          return [{ kind: 'phrase', value: part }];
      }
    });
}

export function createCommentary(
  seed = 1,
  lines: CommentaryBank = bank,
  repeatAfter = RECENT_BALLS,
) {
  const random = new Rng(seed).stream('commentary');
  const recent = new Map<string, number>();
  const recentPhrases: string[][] = [];
  let queue: CommentaryIntent[] = [];
  let active: { priority: number; until: number } | undefined;

  return {
    enqueue(intent: CommentaryIntent) {
      queue.push(intent);
    },
    advance(now: number) {
      if (!queue.length) return undefined;
      const ready = queue
        .filter(({ at }) => at <= now)
        .sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || a.at - b.at);
      const event = ready[0];
      if (!event) return undefined;
      const priority = PRIORITY[event.kind];
      if (active && priority < active.priority && now < active.until) return undefined;
      queue = queue.filter(
        (pending) =>
          pending !== event &&
          (pending.ball > event.ball ||
            (pending.ball === event.ball && PRIORITY[pending.kind] > priority)),
      );
      // The offline text bank is smaller than the full broadcast repeat window.
      const window = Math.min(repeatAfter, lines[event.kind].length + lines.regular.length - 1);
      const available = ([event.kind, 'regular'] as const)
        .flatMap((kind) =>
          lines[kind].map((line, index) => ({
            id: `${kind}/${index}`,
            line,
            kind,
            weight: kind === 'regular' ? 1 : 5,
          })),
        )
        .filter(({ id }) => event.ball - (recent.get(id) ?? -Infinity) > window);
      const suffix = chaseCaption(event.chase);
      // Avoid a generic reset or a promise of another delivery when the chase ends.
      const ended = event.chase && (event.chase.needed <= 0 || event.chase.balls <= 0);
      const relevant = available.filter(
        ({ kind, line }) =>
          kind === event.kind &&
          (!ended || !/\b(next|another|reset|again|moving|can still)\b/i.test(line)),
      );
      const pool = (suffix || ended) && relevant.length ? relevant : available;
      const varied = pool.filter(({ line }) =>
        phrases(line).every((part) => !recentPhrases.some((last) => last.includes(part))),
      );
      const choices = varied.length ? varied : pool;
      let draw = random.next() * choices.reduce((sum, choice) => sum + choice.weight, 0);
      const choice = choices.find(({ weight }) => (draw -= weight) < 0) ?? choices.at(-1);
      if (!choice) throw new Error('Commentary bank needs more lines');
      recent.set(choice.id, event.ball);
      recentPhrases.push(phrases(choice.line));
      if (recentPhrases.length > 3) recentPhrases.shift();
      active = { priority, until: now + HOLD_SECONDS };
      const parts = stitch(choice.line, event);
      const caption = parts.map(({ value }) => value).join('');
      return {
        id: choice.id,
        event,
        parts,
        caption:
          (event.wideBoundary
            ? wideBoundaryLabel(event.runs) + '.'
            : caption.charAt(0).toUpperCase() + caption.slice(1)) + suffix,
      };
    },
  };
}
