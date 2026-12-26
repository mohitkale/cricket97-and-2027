import type { Point } from '../sim/agents/movement';
import type { BowlingIntent } from '../sim/match/delivery';
import { bowlingReleaseX } from '../sim/match/delivery';
import type { Bowling } from '../sim/match/players';
import { PITCH } from '../sim/units';
import type { PracticeAssist } from './pace-practice';

export const GOOD_LENGTH = { x: -0.16, z: PITCH.length - 5.45 };
export const BOWL_TARGET = 0.7;
export const BOWL_SWEEP_SECONDS = 1.7;
export const BOWL_TOLERANCE = { casual: 0.23, classic: 0.12, pro: 0.07 } as const;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const VARIATIONS = {
  stock: { kmh: 160, swing: 0.12, turn: 0, style: null },
  yorker: { kmh: 150, swing: 0.04, turn: 0, style: null },
  medium: { kmh: 116, swing: 0.12, turn: 0, style: null },
  'pace-change': { kmh: 130, swing: 0.08, turn: 0, style: null },
  'swing-in': { kmh: 134, swing: 0.9, turn: 0, style: null },
  'swing-away': { kmh: 134, swing: -0.9, turn: 0, style: null },
  slower: { kmh: 100, swing: 0.12, turn: 0, style: null },
  'off-spin': { kmh: 86, swing: 0, turn: 0.8, style: 'off' },
  'leg-spin': { kmh: 84, swing: 0, turn: -0.8, style: 'leg' },
  doosra: { kmh: 83, swing: 0, turn: -0.64, style: 'off' },
  googly: { kmh: 81, swing: 0, turn: 0.66, style: 'leg' },
  'quick-doosra': { kmh: 130, swing: 0, turn: -0.69, style: 'off' },
  'quick-googly': { kmh: 128, swing: 0, turn: 0.71, style: 'leg' },
} as const;
export type Variation = keyof typeof VARIATIONS;

export interface BowlingProfile extends Bowling {
  paceKmh?: number;
  alternateSpin?: NonNullable<Bowling['turn']>;
}

export function yorkerAim(hand: Bowling['hand'], crease: NonNullable<BowlingIntent['crease']>) {
  const length = 0.82;
  return {
    x: (bowlingReleaseX(hand, crease) * length) / (PITCH.length - PITCH.poppingCrease),
    z: PITCH.length - length,
  };
}

export function bowlAim(x: number, z: number): Point {
  return { x: clamp(x, -1.6, 1.6), z: clamp(z, PITCH.length - 11.2, PITCH.length - 0.4) };
}

/** A stray tap on the outfield must not snap the Casual marker to the widest line. */
export function pointerAim(x: number, z: number, assist: PracticeAssist, dragging: boolean) {
  const aim = bowlAim(x, z);
  if (assist === 'casual' && !dragging && (aim.x !== x || aim.z !== z)) return;
  return aim;
}

export function bowlMeter(seconds: number): number {
  const swing = (Math.max(0, seconds) / BOWL_SWEEP_SECONDS) % 2;
  return swing > 1 ? 2 - swing : swing;
}

export function selectBowling(
  aim: Point,
  variation: Variation,
  meter: number,
  assist: PracticeAssist,
  hand: Bowling['hand'] = 'right',
  crease: NonNullable<BowlingIntent['crease']> = 'over',
  batterHand?: Bowling['hand'],
  bowler?: BowlingProfile,
) {
  const { style, kmh, swing, turn } = VARIATIONS[variation];
  const timing = meter - BOWL_TARGET;
  const tolerance = BOWL_TOLERANCE[assist];
  const control = bowler ? 1.42 - 0.66 * bowler.skill : 1;
  const error = Math.max(0, Math.abs(timing) - tolerance) * Math.sign(timing) * control;
  const x = aim.x + error * (assist === 'casual' ? 0.25 : 0.72);
  const z = Math.min(PITCH.length - 0.3, aim.z + error * (assist === 'casual' ? 0.8 : 3));
  const pace = bowler?.paceKmh ?? (bowler?.kind === 'pace' ? bowler.kmh : undefined);
  const speed =
    pace && (variation === 'stock' || variation === 'yorker')
      ? Math.min(160, pace + 7)
      : bowler?.kind === 'spin' && style && kmh < 100
        ? bowler.kmh + kmh - 86
        : kmh;
  const movement = bowler ? 0.67 + 0.48 * bowler.skill : 1;
  const intent: BowlingIntent = {
    line: (batterHand === 'left' ? -1 : 1) * x,
    length: PITCH.length - z,
    kmh: Math.max(style ? 0 : 100, speed * (1 - Math.abs(error) * 0.29)),
    swing: (batterHand === 'left' ? -swing : swing) * movement,
    turn: (hand === 'right' ? turn : -turn) * movement,
    crease,
    ...(batterHand && { pitchTarget: { x, z } }),
  };
  return { style, hand, intent, timing: error === 0 ? 'On time' : timing < 0 ? 'Early' : 'Late' };
}
