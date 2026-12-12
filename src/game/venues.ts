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
