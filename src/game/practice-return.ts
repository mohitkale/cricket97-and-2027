import type { End } from '../sim/agents/running';
import type { BallOutcome } from '../sim/rules/match';
import { GRAVITY, SIM_DT } from '../sim/units';
import type { FieldEvent, FieldKey, FieldTrace, FieldTrack } from './field-trace';
import type { PracticeFrame } from './pace-practice';

const FIELDER_SPACE = 1.15;

/** The player receiving the return gives the collector space to pick up and throw. */
function holdReceiverClear(receiver: FieldTrack, collector: FieldTrack, end: FieldKey) {
  const tooClose = (a: FieldKey, b: FieldKey) => Math.hypot(a.x - b.x, a.z - b.z) < FIELDER_SPACE;
  const crowded = receiver.keys.findIndex((key, i) => tooClose(key, collector.keys[i] ?? end));
  if (crowded < 1) return undefined;
  for (let markIndex = crowded - 1; markIndex >= 0; markIndex--) {
    const mark = receiver.keys[markIndex];
    if (!mark || collector.keys.some((key, i) => i >= markIndex && tooClose(mark, key))) continue;
    for (let i = markIndex; i < receiver.keys.length; i++) {
      const key = receiver.keys[i];
      if (key) receiver.keys[i] = { ...mark, time: key.time, speed: 0 };
    }
    return receiver.keys.at(-1);
  }
  return undefined;
}

/** Append a dead-ball return to the existing trace after an open-play pickup. */
export function appendPracticeReturn(
  field: FieldTrace,
  frames: PracticeFrame[],
  outcome: BallOutcome,
  preferred?: End,
  batterDeflection = false,
) {
  if (outcome.boundary || outcome.dismissal) return null;
  let held: { id: number; event: FieldEvent } | undefined;
  for (const [id, track] of field.track) {
    const event = track.events.at(-1);
    if (event && (!held || held.event.time < event.time)) held = { id, event };
  }
  if (held?.event.kind !== 'gather') return null;
  const thrower = field.track.get(held.id);
  const from = thrower?.keys.at(-1);
  const last = frames.at(-1);
  if (!thrower || !from || !last) return null;
  const ends = (
    preferred === 'bowler' ? [field.bowler, field.keeper] : [field.keeper, field.bowler]
  )
    .filter((id) => id !== held?.id)
    .flatMap((id) => {
      const track = field.track.get(id);
      const key = track?.keys.at(-1);
      return track && key
        ? [{ id, track, key, range: Math.hypot(key.x - from.x, key.z - from.z) }]
        : [];
    });
  if (!preferred) ends.sort((a, b) => a.range - b.range);
  const target = ends[0];
  if (!target) return null;
  const guardsCollecting =
    batterDeflection &&
    ((held.id === field.bowler && target.id === field.keeper) ||
      (held.id === field.keeper && target.id === field.bowler));
  const to = (guardsCollecting && holdReceiverClear(target.track, thrower, from)) || target.key;
  const range = Math.hypot(to.x - from.x, to.z - from.z);
  const start = Math.max(held.event.time + 0.58, last.time + 0.4);
  const duration = Math.max(0.28, range / 32);
  const end = start + duration;
  const launch = range <= 8 ? 1.05 : 1.6;
  const catchHeight = 1.15;
  const landing = { x: to.x, y: catchHeight, z: to.z };
  thrower.events.push({
    ...from,
    time: start,
    speed: 0,
    kind: 'release',
    ball: { x: from.x, y: launch, z: from.z },
    aim: landing,
  });
  target.track.events.push({
    ...to,
    time: end,
    speed: 0,
    kind: 'take',
    ball: landing,
    aim: from,
  });
  const steps = Math.ceil(duration / SIM_DT);
  for (let step = 0; step <= steps; step++) {
    const share = step / steps;
    const t = share * duration;
    frames.push({
      time: step === steps ? end : start + t,
      pos:
        step === steps
          ? landing
          : {
              x: from.x + (landing.x - from.x) * share,
              y: launch + (catchHeight - launch) * share + 0.5 * GRAVITY * t * (duration - t),
              z: from.z + (landing.z - from.z) * share,
            },
      spin: { x: 8, y: 0, z: 0 },
      bounces: last.bounces,
    });
  }
  return { start, end, dead: last.time };
}
