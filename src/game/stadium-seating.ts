import { GROUND } from '../sim/agents/field.ts';
import type { VenueKey } from './venues.ts';

type TerraceLayout = {
  rows: number;
  open: readonly number[];
  bayRows?: readonly number[];
  profile?: 'sadar' | 'jamtha';
  phoneLimit?: number;
};

const sideline = { rows: 1, open: [0, 1, 2, 5, 6, 7, 8, 9, 10, 13, 14, 15] } as const;
export const TERRACES = {
  lagaan: { rows: 0, open: [] },
  beach: sideline,
  gully: sideline,
  snow: sideline,
  winter: sideline,
  desert: sideline,
  rain: sideline,
  wind: sideline,
  thunderstorm: sideline,
  tornado: sideline,
  bijli: { ...sideline, rows: 3 },
  charminar: { ...sideline, rows: 3 },
  taj: { ...sideline, rows: 3 },
  lalaland: { ...sideline, rows: 3 },
  rooftop: sideline,
  offshore: sideline,
  dome: { rows: 10, open: [], phoneLimit: 10000 },
  stadium: { rows: 11, open: [] },
  coastal: { rows: 7, open: [0, 1, 14, 15] },
  riverside: { rows: 5, open: [2, 3, 4, 5, 10, 11, 12, 13] },
  'vca-sadar': {
    rows: 8,
    open: [],
    profile: 'sadar',
    phoneLimit: 10_000,
    bayRows: [3, 6, 8, 8, 8, 7, 6, 4, 4, 6, 7, 7, 7, 8, 6, 3],
  },
  'vca-jamtha': {
    rows: 12,
    open: [],
    profile: 'jamtha',
    phoneLimit: 14_000,
    bayRows: [7, 12, 12, 12, 12, 12, 12, 7, 7, 12, 12, 12, 12, 12, 12, 7],
  },
  wankhede: { rows: 10, open: [0, 8], phoneLimit: 16_000 },
  eden: { rows: 13, open: [5, 12], phoneLimit: 13_000 },
  dharamshala: { rows: 6, open: [0, 7, 8, 15] },
  ahmedabad: { rows: 11, open: [], phoneLimit: 12_000 },
  lords: { rows: 8, open: [0, 7, 8, 15] },
  mcg: { rows: 15, open: [], phoneLimit: 10_000 },
} as const satisfies Record<StadiumKey, TerraceLayout>;

export type StadiumKey = Exclude<VenueKey, 'oval'>;

export function terraceRows(layout: TerraceLayout, bay: number) {
  return layout.open.includes(bay) ? 0 : (layout.bayRows?.[bay] ?? layout.rows);
}

export function terraceRow(row: number, profile?: TerraceLayout['profile']) {
  if (profile === 'sadar') {
    const deck = row >= 4;
    return {
      radius: 71 + row * 1.12 + (deck ? 2.1 : 0),
      height: 1.15 + row * 0.45 + (deck ? 1.65 : 0),
    };
  }
  const upper = row >= 6;
  const gallery = row >= 12;
  const rise = profile === 'jamtha' ? 0.69 : 0.57;
  return {
    radius: 71 + row * 1.12 + (upper ? 2.5 : 0) + (gallery ? 2 : 0),
    height: 1.42 + row * rise + (upper ? 1.3 : 0) + (gallery ? 2.1 : 0),
  };
}

export function stadiumSeats(key: StadiumKey, phone: boolean) {
  if (key === 'lagaan') {
    // Standing groups in the dust. Keep gaps for the scorer and both sight lines.
    const spots: number[] = [];
    for (let group = 0; group < 12; group++) {
      const base = ((group + 0.5) * Math.PI) / 6;
      const size = 4 + (group % 3);
      for (let i = 0; i < size; i++) {
        const angle = base + (i - size / 2) * 0.016 + Math.sin(group * 31) * 0.06;
        const distance =
          GROUND.boundaryRadius + 2.3 + 0.57 * (i % 2) + 0.36 * Math.sin(i * 21 + group);
        spots.push(
          distance * Math.sin(angle),
          0,
          GROUND.centre.z + distance * Math.cos(angle),
          angle,
        );
      }
    }
    for (const sign of [-1, 1])
      for (const dx of [1.37, 2.25, 3.15, 4.62, 5.59])
        spots.push(
          sign * dx,
          0,
          GROUND.centre.z - 67.6 - 0.45 * Math.sin(dx * 4 + sign),
          Math.PI - sign * 0.14,
        );
    return new Float32Array(spots);
  }
  const terrace: TerraceLayout = TERRACES[key];
  const seatsPerTier = phone ? 68 : 84;
  const seats: number[] = [];
  for (let bay = 0; bay < 16; bay++) {
    const first = (Math.PI * 2 * bay) / 16 + 0.035;
    const span = Math.PI / 8 - 0.07;
    const rows = terraceRows(terrace, bay);
    for (let row = 0; row < rows; row++) {
      const { radius, height } = terraceRow(row, terrace.profile);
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
  const phoneLimit = terrace.phoneLimit ?? 20_000;
  const limit = (phone ? phoneLimit : 28_000) * 4;
  if (seats.length <= limit) return new Float32Array(seats);
  const selected = new Float32Array(limit);
  for (let i = 0; i < limit / 4; i++) {
    const span = Math.floor(i * (seats.length / limit)) * 4;
    selected.set(seats.slice(span, span + 4), i * 4);
  }
  return selected;
}
