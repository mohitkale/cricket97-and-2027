import { GROUND } from '../sim/agents/field.ts';
import type { VenueKey } from './venues.ts';

export const TERRACES = {
  stadium: { rows: 11, open: [] },
  coastal: { rows: 7, open: [0, 1, 14, 15] },
  riverside: { rows: 5, open: [2, 3, 4, 5, 10, 11, 12, 13] },
  'vca-sadar': { rows: 4, open: [1, 2, 3, 4, 5, 6, 10, 11] },
  'vca-jamtha': { rows: 12, open: [4, 12], phoneLimit: 14_000 },
  wankhede: { rows: 10, open: [0, 8], phoneLimit: 16_000 },
  eden: { rows: 13, open: [5, 12], phoneLimit: 13_000 },
  lords: { rows: 8, open: [0, 7, 8, 15] },
  mcg: { rows: 15, open: [], phoneLimit: 10_000 },
} as const satisfies Record<
  StadiumKey,
  { rows: number; open: readonly number[]; phoneLimit?: number }
>;

export type StadiumKey = Exclude<VenueKey, 'oval'>;

export function terraceRow(row: number) {
  const upper = row >= 6;
  const gallery = row >= 12;
  return {
    radius: 71 + row * 1.12 + (upper ? 2.5 : 0) + (gallery ? 2 : 0),
    height: 1.42 + row * 0.57 + (upper ? 1.3 : 0) + (gallery ? 2.1 : 0),
  };
}

export function stadiumSeats(key: StadiumKey, phone: boolean) {
  const terrace = TERRACES[key];
  const { rows, open } = terrace;
  const seatsPerTier = phone ? 68 : 84;
  const seats: number[] = [];
  for (let bay = 0; bay < 16; bay++) {
    if ((open as readonly number[]).includes(bay)) continue;
    const first = (Math.PI * 2 * bay) / 16 + 0.035;
    const span = Math.PI / 8 - 0.07;
    for (let row = 0; row < rows; row++) {
      const { radius, height } = terraceRow(row);
      for (let line = 0; line < 2; line++) {
        for (let seat = 0; seat < seatsPerTier; seat++) {
          const step = (seat + (line ? 0.73 : 0.27)) / seatsPerTier;
          const angle = first + span * step;
          const distance = radius + 0.21 + line * 0.54;
          seats.push(
            distance * Math.sin(angle),
            height + line * 0.13,
            GROUND.centre.z + distance * Math.cos(angle),
            angle,
          );
        }
      }
    }
  }
  const phoneLimit = 'phoneLimit' in terrace ? terrace.phoneLimit : 20_000;
  const limit = (phone ? phoneLimit : 28_000) * 4;
  if (seats.length <= limit) return new Float32Array(seats);
  const selected = new Float32Array(limit);
  for (let i = 0; i < limit / 4; i++) {
    const span = Math.floor(i * (seats.length / limit)) * 4;
    selected.set(seats.slice(span, span + 4), i * 4);
  }
  return selected;
}
