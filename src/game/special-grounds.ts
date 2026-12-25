import type { GroundProfile, PitchType } from '../sim/ball/coefficients.ts';
import type { LightCondition } from './venues.ts';

function setting(
  key: string,
  name: string,
  pitch: PitchType,
  light: LightCondition,
  colour: number,
  profile: GroundProfile = 'grass',
) {
  return { name, pitch, light, colour, profile, asset: `ground/venue-${key}.glb` };
}
export const SEASONAL = {
  snow: setting('snow', 'Himalayan Snow Bowl', 'hard', 'day', 0x578982),
  winter: setting('winter', 'Winter Lantern Oval', 'hard', 'night', 0x397775),
  desert: setting('desert', 'Thar Desert Fort', 'dry', 'dusk', 0xb28151, 'sand'),
  rain: setting('rain', 'Monsoon Rain Park', 'green', 'day', 0x397753),
  wind: setting('wind', 'Windmill Ridge', 'green', 'day', 0x77a54a),
  thunderstorm: setting('thunderstorm', 'Thunderstorm Valley', 'green', 'night', 0x367566),
  tornado: setting('tornado', 'Tornado Alley', 'hard', 'dusk', 0x92834e),
  bijli: setting('bijli', 'Bijli Nights', 'hard', 'night', 0x3b7987),
  charminar: setting('charminar', 'Charminar · Hyderabad', 'dry', 'dusk', 0x659252),
  taj: setting('taj', 'Taj Mahal · Agra', 'green', 'day', 0x539451),
  lalaland: setting('lalaland', 'La La Land', 'hard', 'dusk', 0x517b88),
} as const;
export type Season = keyof typeof SEASONAL;
export function isSeasonal(key: string): key is Season {
  return Object.hasOwn(SEASONAL, key);
}

/** Suggested pitch and local light are editable. Turf colours only affect presentation. */
export const SPECIAL = {
  lagaan: {
    name: 'Lagaan Ground',
    asset: 'ground/venue-lagaan.glb',
    profile: 'dust',
    pitch: 'dry',
    light: 'day',
    colour: 0x826448,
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
  ...SEASONAL,
} as const;

export function specialGround(key: string) {
  return Object.hasOwn(SPECIAL, key) ? SPECIAL[key as keyof typeof SPECIAL] : undefined;
}
