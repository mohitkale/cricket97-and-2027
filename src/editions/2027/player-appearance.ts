import type { Character } from '../../render/character';
import type { LineupPlayer } from './lineup-kit';

const SKIN = [
  [0.99, 0.91, 0.84],
  [0.85, 0.7, 0.61],
  [0.7, 0.53, 0.43],
  [0.53, 0.35, 0.28],
] as const;
const HAIR = [
  [0.81, 0.79, 0.77],
  [1.21, 0.96, 0.8],
  [1.09, 1.04, 0.98],
  [1.36, 1.13, 0.92],
] as const;
const BUILDS = [0.955, 0.985, 1.015, 1.045] as const;
const HEIGHT_VARIATION = [-0.045, -0.015, 0.015, 0.045] as const;

export function playerAppearance({
  team,
  gender,
  number,
}: Pick<LineupPlayer, 'team' | 'gender' | 'number'>) {
  // The jersey number and team keep a player recognisable when a roster name is edited.
  let key = 2166136261;
  for (const letter of team) key = Math.imul(key ^ (letter.codePointAt(0) ?? 0), 16777619);
  key = Math.imul(key ^ number, 16777619) >>> 0;
  const base = gender === 'male' ? 1.83 : 1.71;
  return {
    stature: base + (HEIGHT_VARIATION[(key >>> 3) % HEIGHT_VARIATION.length] ?? 0),
    skin: SKIN[(key >>> 1) % SKIN.length] ?? SKIN[0],
    hair: HAIR[(key >>> 5) % HAIR.length] ?? HAIR[0],
    build: BUILDS[(key >>> 7) % BUILDS.length] ?? 1,
  };
}

export function fitOutfieldBody(character: Character, player: LineupPlayer) {
  const { build, stature } = playerAppearance(player);
  character.setStature(stature);
  character.root.scale.x *= build;
  character.root.scale.z *= build;
  return stature;
}
