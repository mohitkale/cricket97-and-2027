import type { BroadcastSegment } from './broadcast-voices';
import type { CommentaryIntent } from './commentary';

const call = (offset: number, end: number, text: string): BroadcastSegment => ({
  file: 'match-calls.mp3',
  offset,
  duration: end - offset,
  text,
  voice: 'lead',
});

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
