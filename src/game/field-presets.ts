import { countField, faultsOf, fieldPositions, POSITIONS } from '../sim/agents/field';
import type { Point } from '../sim/agents/movement';
import { fieldPhaseFor, type RuleSet } from '../sim/rules/rule-sets';

export const FIELD_PRESETS = {
  '2027-powerplay': ['Powerplay attack', 'Close catchers for edges, with deep point and fine leg.'],
  balanced: ['Balanced ring', 'Covers both drives, with third man and deep square leg back.'],
  'leg-side': [
    'Leg-side protection',
    'Deep square leg and deep midwicket cover pulls and slog sweeps.',
  ],
  '2027-pace': ['Pace spread', 'Protects drives and pulls, with third man back for edges.'],
  '2027-spin': ['Spin attack', 'A slip for edges and five boundary riders for lofted shots.'],
  '2027-death': ['Boundary defence', 'Five boundary riders with short third and fine leg inside.'],
} as const;

type FieldPreset = keyof typeof FIELD_PRESETS;
export type FieldChoice = FieldPreset | 'automatic' | 'custom';
export interface FieldPlan {
  choice: Exclude<FieldChoice, 'automatic'>;
  bowler: number;
  byPlayer: Partial<Record<number, Point>>;
}

/** Right-handed live coordinates. The delivery mirrors them for left-handers. */
export function presetField(preset: FieldPreset, spin: boolean): Point[] {
  if (preset === 'balanced' || preset === 'leg-side') {
    const ring = [
      'cover',
      'mid-off',
      'mid-on',
      'mid-wicket',
      'square-leg',
      'deep-square-leg',
    ] as const;
    const support =
      preset === 'balanced'
        ? (['backward-point', 'short-fine-leg', 'third-man'] as const)
        : (['point', 'short-third-man', 'deep-mid-wicket'] as const);
    return [...ring, ...support].map((station) => ({
      x: -POSITIONS[station].x,
      z: POSITIONS[station].z,
    }));
  }
  return fieldPositions(preset, 'right', spin ? 'spin' : 'pace');
}

export function fieldPlanPosition(plan: FieldPlan | undefined, player: number, bowler: number) {
  return plan?.byPlayer?.[player === plan.bowler ? bowler : player];
}

export function checkField(points: readonly Point[], rules: RuleSet, over: number) {
  const outside = countField(points, 'right', true).outsideCircle;
  const limit = fieldPhaseFor(rules, over).maxOutsideCircle;
  const faults = faultsOf(points, rules, over, 'right', true);
  const duplicate = points.some(({ x, z }, i) =>
    points.slice(0, i).some((point) => Math.hypot(x - point.x, z - point.z) < 0.5),
  );
  const error = duplicate
    ? 'Choose a different position for each fielder.'
    : faults.includes('too-many-outside-circle')
      ? `This over allows up to ${limit} outside the circle.`
      : faults.includes('too-many-behind-square-leg')
        ? 'Move a fielder from behind square leg.'
        : faults.includes('too-few-close-catchers')
          ? 'Add a close catcher.'
          : '';
  return { error, outside, limit };
}
