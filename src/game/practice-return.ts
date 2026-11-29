import type { End } from '../sim/agents/running';
import type { BallOutcome } from '../sim/rules/match';
import { GRAVITY, SIM_DT } from '../sim/units';
import type { FieldEvent, FieldTrace } from './field-trace';
import type { PracticeFrame } from './pace-practice';

/** Append a dead-ball return to the existing trace after an open-play pickup. */
export function appendPracticeReturn(
  field: FieldTrace,
  frames: PracticeFrame[],
  outcome: BallOutcome,
  preferred?: End,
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
        ? [{ track, key, range: Math.hypot(key.x - from.x, key.z - from.z) }]
        : [];
    });
  if (!preferred) ends.sort((a, b) => a.range - b.range);
  const target = ends[0];
  if (!target) return null;
  const start = Math.max(held.event.time + 0.58, last.time + 0.4);
  const duration = Math.max(0.28, target.range / 32);
  const end = start + duration;
  const launch = target.range <= 8 ? 1.05 : 1.6;
  const catchHeight = 1.15;
  const landing = { x: target.key.x, y: catchHeight, z: target.key.z };
  thrower.events.push({
    ...from,
    time: start,
    speed: 0,
    kind: 'release',
    ball: { x: from.x, y: launch, z: from.z },
    aim: landing,
  });
  target.track.events.push({
    ...target.key,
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
