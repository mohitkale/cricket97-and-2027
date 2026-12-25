import type { GroundConditions } from '../sim/ball/ball.ts';
import { SPECIAL } from './special-grounds.ts';
export const VENUES = {
  stadium: { name: 'Horizon Arena', asset: 'ground/venue-horizon.glb' },
  coastal: { name: 'Coastal Oval', asset: 'ground/venue-coastal.glb' },
  riverside: { name: 'Riverside Ground', asset: 'ground/venue-riverside.glb' },
  'vca-sadar': { name: 'VCA, Sadar · Nagpur', asset: 'ground/venue-vca-sadar.glb' },
  'vca-jamtha': { name: 'VCA, Jamtha · Nagpur', asset: 'ground/venue-vca-jamtha.glb' },
  wankhede: { name: 'Wankhede Stadium · Mumbai', asset: 'ground/venue-wankhede.glb' },
  eden: { name: 'Eden Gardens · Kolkata', asset: 'ground/venue-eden.glb' },
  dharamshala: { name: 'HPCA Stadium · Dharamshala', asset: 'ground/venue-dharamshala.glb' },
  ahmedabad: { name: 'Narendra Modi Stadium · Ahmedabad', asset: 'ground/venue-ahmedabad.glb' },
  lords: { name: 'Lord’s · London', asset: 'ground/venue-lords.glb' },
  mcg: { name: 'Melbourne Cricket Ground', asset: 'ground/venue-mcg.glb' },
  oval: { name: 'Practice oval', asset: undefined },
  ...SPECIAL,
} as const;
export type VenueKey = keyof typeof VENUES;

export const LIGHT_CONDITIONS = ['day', 'dusk', 'night'] as const;
export type LightCondition = (typeof LIGHT_CONDITIONS)[number];

// Playing dimensions fitted to the authored bowls, not surveyed ground records.
// Square and straight are radii from pitch centre. Pace and air are relative
// to the practice oval. The individual pitch choice still controls the strip.
const conditions = (square: number, straight: number, pace = 1, air = 1): GroundConditions => ({
  square,
  straight,
  pace,
  air,
});
const grounds: Record<VenueKey, GroundConditions> = {
  oval: conditions(65, 65),
  stadium: conditions(65, 65),
  coastal: conditions(62, 65, 0.97, 1.02),
  riverside: conditions(64, 62, 0.96),
  'vca-sadar': conditions(62, 63, 1.04, 0.99),
  'vca-jamtha': conditions(65, 64, 1.01, 0.99),
  wankhede: conditions(62, 65, 1.05, 1.01),
  eden: conditions(65, 63, 0.99, 1.01),
  dharamshala: conditions(63, 65, 1.02, 0.96),
  ahmedabad: conditions(65, 64, 1.03),
  lords: conditions(63, 65, 0.97),
  mcg: conditions(65, 62, 1.02),
  lagaan: conditions(64, 62, 0.97),
  rooftop: conditions(62, 63, 1.03, 0.98),
  dome: conditions(64, 65),
  offshore: conditions(63, 62, 0.98, 1.02),
  beach: conditions(62, 64, 0.95, 1.02),
  gully: conditions(62, 65, 1.05),
  snow: conditions(63, 64, 0.99, 0.92),
  winter: conditions(64, 62, 1.04, 1.01),
  desert: conditions(62, 64, 0.97, 0.99),
  rain: conditions(64, 64, 0.95, 1.02),
  wind: { ...conditions(63, 65, 1.01, 0.98), crosswind: 6 },
  thunderstorm: { ...conditions(65, 63, 0.96, 1.02), crosswind: 5 },
  tornado: { ...conditions(64, 63, 1.02, 1), crosswind: 8 },
  bijli: conditions(62, 65, 1.04, 1),
  charminar: conditions(63, 62, 0.98, 1),
  taj: conditions(65, 64, 1, 0.99),
  lalaland: conditions(62, 63, 1.03, 0.9),
};

export function groundConditions(key: VenueKey): GroundConditions {
  return { ...grounds[key] };
}
