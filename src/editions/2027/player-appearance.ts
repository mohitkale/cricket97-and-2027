import {
  BufferGeometry,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import type { SkinTone } from '../../game/match-setup';
import { attach, type Character } from '../../render/character';
import type { LineupPlayer } from './lineup-kit';

// Linear multipliers on the body albedo. Portraits use this same reference.
const SKIN = {
  Fair: [1.17, 1.36, 1.39],
  Light: [1.04, 1.11, 1.06],
  Medium: [0.85, 0.82, 0.72],
  Tan: [0.66, 0.57, 0.48],
  Brown: [0.42, 0.33, 0.28],
  Deep: [0.22, 0.16, 0.14],
} as const satisfies Record<SkinTone, readonly number[]>;
const DEFAULT_TONES = ['Light', 'Medium', 'Tan', 'Brown'] as const;
const HAIR = [
  [0.24, 0.28, 0.32],
  [1.05, 0.75, 0.55],
  [0.52, 0.54, 0.54],
  [1.62, 1.35, 1.1],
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
  tone,
}: Pick<LineupPlayer, 'team' | 'gender' | 'number' | 'tone'>) {
  // The jersey number and team keep a player recognisable when a roster name is edited.
  let key = 2166136261;
  for (const letter of team) key = Math.imul(key ^ (letter.codePointAt(0) ?? 0), 16777619);
  const squadKey = key >>> 0;
  key = Math.imul(key ^ number, 16777619) >>> 0;
  // Mix adjacent shirt numbers before splitting the bits into independent facial traits.
  let faceKey = key ^ (gender === 'female' ? 0x5bd1e995 : 0);
  faceKey = Math.imul(faceKey ^ (faceKey >>> 16), 0x85ebca6b);
  faceKey = Math.imul(faceKey ^ (faceKey >>> 13), 0xc2b2ae35);
  faceKey ^= faceKey >>> 16;
  const trait = (shift: number) => (number === 0 ? 0 : ((faceKey >>> shift) & 31) / 15.5 - 1);
  const complexion = tone ?? DEFAULT_TONES[(key >>> 1) % DEFAULT_TONES.length]!;
  const heights = STATURES[gender];
  const styles =
    gender === 'female'
      ? ['Bob', 'Coils', 'Ponytail', 'Swept', 'Braid']
      : ['Coils', 'Fringe', 'Swept', 'Natural'];
  const hairstyle =
    number > 0
      ? styles[(squadKey + number + Math.floor(number / styles.length)) % styles.length]
      : 'Natural';
  const manner = (faceKey >>> 21) % 3;
  const roster = gender === 'female' ? (squadKey ^ 0x5bd1e995) >>> 0 : squadKey;
  const head = ((roster % 13) + number * (1 + ((roster >>> 7) % 12))) % 13;
  return {
    // Thirteen shirt slots permute thirteen fitted, independently sculpted heads.
    head,
    secondaryHead: (head + 1 + ((faceKey >>> 10) % 12)) % 13,
    headBlend: 0.06 + (0.13 * ((faceKey >>> 4) & 255)) / 255,
    portraitSkin:
      complexion === 'Deep' || complexion === 'Brown'
        ? 2
        : complexion === 'Light' || complexion === 'Fair'
          ? 0
          : 1,
    face: {
      Jawline: 0.45 * trait(0),
      Cheekbones: 0.45 * trait(5),
      NoseBridge: 0.45 * trait(10),
      EyeSpacing: 0.3 * trait(15),
      MouthWidth: 0.4 * trait(20),
    },
    hairstyle,
    manner,
    bowlingAction: trait(9),
    cadence: trait(16),
    reactionSpeed: 0.88 + ((faceKey >>> 12) & 7) * 0.04,
    restSmile: number ? [0.13, 0.015, 0.065][manner]! : 0.13,
    restBrow: number && manner === 1 ? 0.18 : 0.04,
    beard: gender === 'male' && number > 0 ? (squadKey + (head >> 1) + number) % 4 : 0,
    stature: heights[(key >>> 3) % heights.length] ?? heights[0],
    cap: (key >>> 13) % 4 === 0,
    ponytail: hairstyle === 'Braid' || hairstyle === 'Ponytail',
    skin: SKIN[complexion],
    hair: HAIR[(key >>> 5) % HAIR.length] ?? HAIR[0],
    build: BUILDS[(key >>> 7) % BUILDS.length] ?? 1,
  };
}

export function fitOutfieldBody(character: Character, player: LineupPlayer) {
  const { stature } = playerAppearance(player);
  character.setStature(stature);
  return stature;
}

// The bare hand and the hidden skin under a glove share buffers. Rebind
// the tucked vertices to the wrist so digit tracks only move the glove.
const gloves = new WeakMap<BufferGeometry, [BufferGeometry, BufferGeometry]>();
export function playerMorph(root: Object3D, name: string, weight: number) {
  root.traverse((part) => {
    const mesh = part as SkinnedMesh;
    const index = mesh.morphTargetDictionary?.[name];
    if (index === undefined || !mesh.morphTargetInfluences) return;
    mesh.morphTargetInfluences[index] = weight;
    if (name !== 'GloveClearance') return;
    const base = mesh.geometry;
    let pair = gloves.get(base);
    if (!pair) {
      if (!weight) return;
      const attributes = base.attributes;
      const skinIndex = attributes.skinIndex!.clone({});
      // Shared rig order in both body exports. Each hand is immediately
      // followed by its five chains of four digit bones.
      const ids = skinIndex.array;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i]!;
        if (id > 10 && id < 31) ids[i] = 10;
        if (id > 34 && id < 55) ids[i] = 34;
      }
      const tucked = new BufferGeometry();
      Object.assign(tucked, base, {
        uuid: tucked.uuid,
        attributes: { ...attributes, skinIndex },
      });
      pair = [base, tucked];
      gloves.set(base, pair).set(tucked, pair);
    }
    mesh.geometry = pair[weight ? 1 : 0];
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
    cap.visible =
      enabled && player.outfit !== 'kurta' && !player.shades && playerAppearance(player).cap;
    for (const material of materials) material.color.setHex(player.color).multiplyScalar(0.52);
    return cap.visible;
  };
}
