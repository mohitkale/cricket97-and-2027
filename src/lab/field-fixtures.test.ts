import { expect, test } from 'vitest';
import { GROUND } from '../sim/agents/field';
import { PITCH } from '../sim/units';
import { practiceCatchFixture } from './field-fixtures';

test.each(['practice-edge-keeper', 'practice-edge-slip', 'practice-loft-catch'] as const)(
  '%s resolves an airborne catch with nine practice fielders',
  (kind) => {
    const { result, frames, field } = practiceCatchFixture(kind);
    const dismissal = result.play?.dismissal;
    expect(field.track.size).toBe(9);
    expect(field.track.has(field.bowler)).toBe(true);
    expect(field.track.has(field.keeper)).toBe(true);
    if (dismissal?.kind !== 'caught') throw new Error('Expected a simulated catch');
    expect(result.outcome.illegal).toBeUndefined();
    const track = field.track.get(dismissal.fielder);
    const take = track?.events.find(({ kind }) => kind === 'catch');
    if (!take) throw new Error('Expected a catch animation marker');
    if (kind === 'practice-edge-keeper') {
      expect(result.contact?.kind).toBe('edge');
      expect(dismissal.fielder).toBe(field.keeper);
    } else if (kind === 'practice-edge-slip') {
      expect(result.contact?.kind).toBe('edge');
      expect([...field.track.keys()].slice(0, 2)).toContain(dismissal.fielder);
      expect(take.z).toBeGreaterThan(PITCH.length);
    } else {
      expect(Math.max(...frames.map(({ pos }) => pos.y))).toBeGreaterThan(6);
      expect(Math.hypot(take.x, take.z - GROUND.centre.z)).toBeGreaterThan(GROUND.circleRadius);
    }
  },
);
