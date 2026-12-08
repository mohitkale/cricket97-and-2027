import { Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh } from 'three';
import { attach, type Character } from '../../render/character';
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
const STATURES = {
  male: [1.68, 1.78, 1.83, 1.93],
  female: [1.626, 1.676, 1.74, 1.829],
} as const;

export function playerAppearance({
  team,
  gender,
  number,
}: Pick<LineupPlayer, 'team' | 'gender' | 'number'>) {
  // The jersey number and team keep a player recognisable when a roster name is edited.
  let key = 2166136261;
  for (const letter of team) key = Math.imul(key ^ (letter.codePointAt(0) ?? 0), 16777619);
  key = Math.imul(key ^ number, 16777619) >>> 0;
  const heights = STATURES[gender];
  return {
    stature: heights[(key >>> 3) % heights.length] ?? heights[0],
    cap: (key >>> 13) % 4 === 0,
    ponytail: gender === 'female' && (key >>> 17) % 2 === 0,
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

export function playerMorph(root: Object3D, name: string, weight: number) {
  root.traverse((part) => {
    const mesh = part as SkinnedMesh;
    const index = mesh.morphTargetDictionary?.[name];
    if (index !== undefined && mesh.morphTargetInfluences)
      mesh.morphTargetInfluences[index] = weight;
  });
}

export function fitPlayerCap(character: Character, asset: Object3D) {
  const cap = asset.clone(true);
  const materials: MeshStandardMaterial[] = [];
  cap.traverse((part) => {
    if (!(part instanceof Mesh) || Array.isArray(part.material)) return;
    const cloth = part.material.clone() as MeshStandardMaterial;
    part.material = cloth;
    materials.push(cloth);
  });
  attach(character, 'helmet', cap);
  return (player: LineupPlayer, enabled = true) => {
    cap.visible = enabled && playerAppearance(player).cap;
    for (const material of materials) material.color.setHex(player.color).multiplyScalar(0.52);
    return cap.visible;
  };
}
