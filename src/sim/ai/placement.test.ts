import { expect, test } from 'vitest';
import { fieldPositions } from '../agents/field.ts';
import { followThrough } from '../match/delivery.ts';
import { placeStroke } from './ai.ts';

test.each(['left', 'right'] as const)(
  'straight strokes can go past a %s-arm follow-through',
  (arm) => {
    const field = fieldPositions('new-ball');
    const aim = (crease?: 'over' | 'around') =>
      placeStroke('straight-drive', 'right', false, [...field, followThrough(arm, crease)]);
    expect(placeStroke('straight-drive', 'right', false, field)).toBe(0);
    expect(aim('over')).toBe(-aim('around'));
    expect(aim('over') * followThrough(arm, 'over').x).toBeLessThan(0);
    expect(aim() * followThrough(arm).x).toBeLessThan(0);
  },
);
