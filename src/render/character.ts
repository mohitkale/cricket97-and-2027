import {
  AttachedBindMode,
  Matrix4,
  Mesh,
  type Object3D,
  type Quaternion,
  type Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three';
import {
  BATTING_HANDS_NODE,
  BODY_LODS,
  DEFAULT_STATURE,
  REST_STATURE,
  type SocketName,
  socketNode,
} from '../anim/skeleton';
import { loadModel } from './assets';

/** A character on the shared skeleton (docs/skeleton.md). Clips bind to `root` by bone name. */
export interface Character {
  root: Object3D;
  /** The socket node for a piece of equipment; it follows its bone. */
  socket(name: SocketName): Object3D;
  /** Show one level of detail: 0 is the full body, 2 the cheapest. */
  setLod(level: number): void;
  /** Scale the whole character, skeleton and clips included, to a standing height in metres. */
  setStature(metres: number): void;
  /** Put every bone back where the asset authored it (the T-pose), undoing any clip. */
  restPose(): void;
}

export function asCharacter(
  root: Object3D,
  lodCount: 1 | typeof BODY_LODS.length = BODY_LODS.length,
  skipHidden = false,
): Character {
  const lods = BODY_LODS.slice(0, lodCount).map((_, level) => {
    const lod = root.getObjectByName(`body_lod${level}`);
    if (!lod) throw new Error(`Character has no body_lod${level}`);
    return lod;
  });
  // Every bone's authored transform, captured before any clip moves it.
  const rest: [Object3D, Vector3, Quaternion, Vector3][] = [];
  // SkeletonUtils clones each skinned mesh separately. Restore the shared bone
  // texture within this actor, keeping each mesh's own bind transform.
  const rigs: Skeleton[] = [];
  root.traverse((node) => {
    // Three updates even hidden rigs and inverts the bind matrix of every
    // unused skin. Keep the bones live and refresh a mesh when it reappears.
    if (skipHidden && (node === root || node instanceof Mesh)) {
      const update = node.updateMatrixWorld;
      node.updateMatrixWorld = function (force) {
        if (this.visible && this.parent?.visible !== false) update.call(this, force);
      };
    }
    if (node instanceof SkinnedMesh && node.skeleton) {
      const { bones, boneInverses } = node.skeleton;
      const rig = rigs.find(
        (r) =>
          r.boneInverses === boneInverses &&
          r.bones.length === bones.length &&
          bones.every((bone, i) => r.bones[i] === bone),
      );
      if (rig) node.skeleton = rig;
      else rigs.push(node.skeleton);
    }
    if ((node as { isBone?: boolean }).isBone)
      rest.push([node, node.position.clone(), node.quaternion.clone(), node.scale.clone()]);
  });
  const hair = root.getObjectByName('RosterHair');
  const accessories = root.getObjectByName('RosterAccessories');
  const heads = root.getObjectByName('RosterHeads');
  const midHeads = root.getObjectByName('RosterHeadsMid');
  const character: Character = {
    root,
    socket(name) {
      const node = root.getObjectByName(socketNode(name));
      if (!node) throw new Error(`Character has no socket ${name}`);
      return node;
    },
    setLod(level) {
      if (heads) heads.visible = level === 0;
      if (midHeads) midHeads.visible = level === 1;
      if (hair) hair.visible = level < 2;
      if (accessories) accessories.visible = level < 2;
      for (let i = 0; i < lods.length; i++) lods[i]!.visible = lods.length === 1 || i === level;
    },
    setStature(metres) {
      root.scale.setScalar(metres / REST_STATURE);
    },
    restPose() {
      for (const [bone, position, quaternion, scale] of rest) {
        bone.position.copy(position);
        bone.quaternion.copy(quaternion);
        bone.scale.copy(scale);
      }
    },
  };
  const battingHands = root.getObjectByName(BATTING_HANDS_NODE);
  if (battingHands) {
    battingHands.visible = false;
    battingHands.frustumCulled = false;
  }
  character.setLod(0);
  character.setStature(DEFAULT_STATURE);
  return character;
}

// Three otherwise skins every vertex synchronously the first time a player
// enters a camera or shadow frustum. Its cached first pose can also become
// stale on a dive. Centre a conservative sphere on each moving skeleton.
export function trackPlayerBounds(roots: readonly Object3D[]) {
  const inverse = new Matrix4();
  const rigs = roots.flatMap((root) => {
    const pelvis = root.getObjectByName('pelvis'),
      head = root.getObjectByName('Head');
    if (!pelvis || !head) return [];
    const parts: { mesh: SkinnedMesh; portrait: boolean }[] = [];
    root.traverse((mesh) => {
      if (mesh instanceof SkinnedMesh) {
        mesh.boundingSphere ??= new Sphere();
        parts.push({ mesh, portrait: !!mesh.parent?.name.startsWith('RosterHeads') });
      }
    });
    return [{ root, pelvis, head, parts }];
  });
  return (worldReady = false) => {
    for (const { root, pelvis, head, parts } of rigs) {
      if (!root.visible) continue;
      for (const { mesh, portrait } of parts) {
        if (!mesh.visible || !mesh.parent?.visible) continue;
        const bound = mesh.boundingSphere!;
        const anchor = portrait ? head : pelvis;
        if (!worldReady) {
          anchor.updateWorldMatrix(true, false);
          mesh.updateWorldMatrix(true, false);
        }
        // The renderer just computed this inverse for attached skins.
        const local =
          worldReady && mesh.bindMode === AttachedBindMode
            ? mesh.bindMatrixInverse
            : inverse.copy(mesh.matrixWorld).invert();
        bound.center.setFromMatrixPosition(anchor.matrixWorld).applyMatrix4(local);
        // Meshopt uses a separate local scale for each compressed primitive.
        bound.radius =
          ((portrait ? 0.36 : 1.67) * Math.abs(root.scale.y)) /
          mesh.matrixWorld.getMaxScaleOnAxis();
      }
    }
  };
}

export async function loadCharacter(path = 'characters/base-body.glb'): Promise<Character> {
  return asCharacter(await loadModel(path));
}

/**
 * Put a model in a socket. The model is authored in the socket's frame, so no offset is
 * needed. Pass the node as loaded and keep its own transform: the asset build's mesh
 * quantization stores a scale and offset there that the geometry needs.
 */
export function attach(character: Character, socket: SocketName, model: Object3D): void {
  character.socket(socket).add(model);
}

export function equipBatter(player: Character, helmet: Object3D, pads?: Object3D | null) {
  attach(player, 'helmet', helmet.clone(true));
  for (const name of ['pad_l', 'pad_r'] as const) {
    const piece = pads?.getObjectByName(name);
    if (piece) attach(player, name, piece.clone(true));
  }
}
