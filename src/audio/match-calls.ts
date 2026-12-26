import type { BroadcastSegment } from './broadcast-voices';
import type { CommentaryIntent } from './commentary';

const call = (offset: number, end: number, text: string): BroadcastSegment => ({
  file: 'match-calls.mp3',
  offset,
  duration: end - offset,
  text,
  voice: 'lead',
});

const feature = (start: number, end: number, text: string) => ({
  ...call(start, end, text),
  file: 'highlights.mp3',
});
export const highlights = {
  maiden: feature(0.57, 1.9, 'A maiden over!'),
  wicketMaiden: feature(2.95, 5.48, 'A wicket maiden! Superb bowling.'),
  fifty: feature(6.55, 9.1, 'Fifty! A fine half century.'),
  hundred: feature(10.26, 13.32, "There's the hundred! What an innings!"),
  stumped: feature(14.72, 17.12, 'Stumped! Lightning quick work!'),
  lbw: feature(18.5, 21.2, 'Out! Leg before wicket!'),
};

// Keep cricket claims as narrow as the official decision. A bowled batter may
// have played on and a run-out can happen without a throw.
const six = [call(0, 2.4, 'All the way for six!'), call(3.08, 5.62, "Oh, that's huge! Six more!")];
const four = [
  call(6.14, 8.52, "Four! That's raced away."),
  call(9.08, 11.62, 'And it reaches the rope for four!'),
];
const out = [
  call(12.13, 14.58, "Gone! That's a big wicket."),
  call(15.14, 17.4, 'Out! The fielding side erupts!'),
];
const dot = call(19.35, 20.56, 'No run there.');
const pressure = call(21.19, 23.56, 'A dot ball. Pressure building.');
const single = [call(25.25, 26.54, 'They pick up a single.'), call(28.32, 29.54, 'Just the one.')];
const two = call(30.04, 32.55, 'Back for two. Good running.');
const wide = call(33.19, 35.6, "Wide. They'll have to bowl that again.");
const bowled = call(36.55, 37.43, 'Bowled!');
const caught = call(39.11, 41.6, 'Taken! A safe pair of hands.');
const runOut = call(42.37, 43.18, 'Run out!');
const winner = call(45.12, 47.44, 'Six! What a way to finish!');

function candidates({
  kind,
  result,
  runs,
  chase,
}: Pick<CommentaryIntent, 'kind' | 'result' | 'runs' | 'chase'>) {
  switch (kind) {
    case 'wicket':
      if (result === 'stumped' || result === 'lbw') return [highlights[result], ...out];
      if (result === 'bowled') return [bowled, ...out];
      if (result === 'caught') return [caught, ...out];
      if (result === 'run out') return [runOut, ...out];
      return out;
    case 'boundary':
      return runs === 6 ? (chase?.needed === 0 ? [winner, ...six] : six) : four;
    case 'dot':
      return chase && chase.needed > 0 && chase.balls > 0 && chase.balls <= 12
        ? [pressure, dot]
        : [dot];
    case 'runs':
      return runs === 1 ? single : runs === 2 ? [two] : [];
    case 'extra':
      return result === 'a wide' && chase?.needed !== 0 ? [wide] : [];
  }
}

// Use the wider commentary bank once these short calls have been heard.
export function matchCalls() {
  const last = new Map<BroadcastSegment, number>();
  return (event: Pick<CommentaryIntent, 'ball' | 'kind' | 'result' | 'runs' | 'chase'>) => {
    const selected = candidates(event).find((c) => event.ball - (last.get(c) ?? -Infinity) > 30);
    if (selected) last.set(selected, event.ball);
    return selected;
  };
}

// Continued from the lead's original session. Keep lineup announcements
// separate so a dismissal never changes speaker halfway through a sentence.
const reserve = [
  call(0.1, 2.66, 'Six! Right over the rope!'),
  call(3.84, 5.5, "That's gone for six!"),
  call(7.22, 8.46, 'Four runs!'),
  call(10.12, 11.75, "And that's four!"),
  call(12.08, 14.79, 'Out! A wicket for the fielding side!'),
  call(16.68, 17.71, 'Gone!'),
  call(19.25, 20.7, 'Nothing off that one.'),
  call(22.18, 23.68, 'A dot ball.'),
  call(25.42, 26.64, 'No run.'),
  call(28.75, 29.73, 'A single.'),
  call(30.73, 32.58, 'One more to the total.'),
  call(34.32, 35.77, 'Two runs there.'),
  call(37.19, 38.74, 'They come back for three.'),
  call(40.55, 41.82, "It's a wide."),
  call(43.52, 44.77, 'No ball!'),
  call(45.88, 47.63, 'Runs added to the total.'),
  call(49.7, 50.7, "That's out!"),
  call(52.72, 53.74, 'One run.'),
].map((c) => ({ ...c, file: 'lead-calls.mp3' }));
export function leadCommentary() {
  const primary = matchCalls();
  const usage = new Map<number, number>();
  return (e: Parameters<typeof primary>[0]) => {
    const first = primary(e);
    if (first) return first;
    const choices = {
      boundary: e.runs === 6 ? [0, 1] : [2, 3],
      wicket: [4, 5, 16],
      dot: [6, 7, 8],
      runs: e.runs === 1 ? [9, 10, 17] : e.runs === 2 ? [11, 15] : e.runs === 3 ? [12, 15] : [15],
      extra: e.result === 'a wide' ? [13] : [14],
    }[e.kind];
    const i = choices.find(
      (id) =>
        e.ball - (usage.get(id) ?? -Infinity) > (e.kind === 'dot' || e.kind === 'runs' ? 5 : 1),
    );
    if (i === undefined) return;
    usage.set(i, e.ball);
    return reserve[i];
  };
}
