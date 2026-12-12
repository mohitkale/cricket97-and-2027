/** Suggested pitch and local light are editable. Turf colours only affect presentation. */
export const SPECIAL = {
  lagaan: {
    name: 'Lagaan Ground',
    asset: 'ground/venue-lagaan.glb',
    profile: 'dust',
    pitch: 'dry',
    light: 'day',
    colour: 0xc38f5b,
  },
  rooftop: {
    name: 'Skyline XI · Rooftop',
    asset: 'ground/venue-rooftop.glb',
    profile: 'deck',
    pitch: 'hard',
    light: 'night',
    colour: 0x418d81,
  },
  dome: {
    name: 'Aurora Dome',
    asset: 'ground/venue-dome.glb',
    profile: 'dome',
    pitch: 'green',
    light: 'night',
    colour: 0x42844b,
  },
  offshore: {
    name: 'Ocean Float',
    asset: 'ground/venue-offshore.glb',
    profile: 'deck',
    pitch: 'hard',
    light: 'day',
    colour: 0x409782,
  },
  beach: {
    name: 'Palm Beach',
    asset: 'ground/venue-beach.glb',
    profile: 'sand',
    pitch: 'dry',
    light: 'day',
    colour: 0xe1bf89,
  },
  gully: {
    name: 'Gully Cricket · India',
    asset: 'ground/venue-gully.glb',
    profile: 'paving',
    pitch: 'hard',
    light: 'day',
    colour: 0x817d76,
  },
} as const;

export function specialGround(key: string) {
  return Object.hasOwn(SPECIAL, key) ? SPECIAL[key as keyof typeof SPECIAL] : undefined;
}
