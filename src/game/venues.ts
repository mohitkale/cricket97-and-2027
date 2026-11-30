export const VENUES = {
  stadium: { name: 'Horizon Arena', asset: 'ground/venue-horizon.glb' },
  coastal: { name: 'Coastal Oval', asset: 'ground/venue-coastal.glb' },
  riverside: { name: 'Riverside Ground', asset: 'ground/venue-riverside.glb' },
  oval: { name: 'Practice oval', asset: undefined },
} as const;
export type VenueKey = keyof typeof VENUES;

export const LIGHT_CONDITIONS = ['day', 'dusk', 'night'] as const;
export type LightCondition = (typeof LIGHT_CONDITIONS)[number];
