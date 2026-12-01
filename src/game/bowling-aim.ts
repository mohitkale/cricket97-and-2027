import type { Point } from '../sim/agents/movement';
import type { BowlingIntent } from '../sim/match/delivery';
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

export function bowlAim(x: number, z: number): Point {
  return { x: clamp(x, -1.6, 1.6), z: clamp(z, PITCH.length - 11.2, PITCH.length - 0.4) };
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
) {
  const { style, kmh, swing, turn } = VARIATIONS[variation];
  const timing = meter - BOWL_TARGET;
  const tolerance = BOWL_TOLERANCE[assist];
  const error = Math.max(0, Math.abs(timing) - tolerance) * Math.sign(timing);
  const x = aim.x + error * (assist === 'casual' ? 0.25 : 0.72);
  const z = Math.min(PITCH.length - 0.3, aim.z + error * (assist === 'casual' ? 0.8 : 3));
  const intent: BowlingIntent = {
    line: (batterHand === 'left' ? -1 : 1) * x,
    length: PITCH.length - z,
    kmh: Math.max(style ? 0 : 100, kmh * (1 - Math.abs(error) * 0.29)),
    swing: batterHand === 'left' ? -swing : swing,
    turn: hand === 'right' ? turn : -turn,
    crease,
    ...(batterHand && { pitchTarget: { x, z } }),
  };
  return { style, hand, intent, timing: error === 0 ? 'On time' : timing < 0 ? 'Early' : 'Late' };
}
