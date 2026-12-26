import {
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three';

/** Use shared draw calls for the boots while letting each one follow its rig's foot. */
export function createPracticeBoots(
  asset: Object3D,
  pitch: Object3D,
  bodies: Object3D[],
  castShadow: boolean,
) {
  const feet = bodies.flatMap((body) => {
    const mesh = body.getObjectByName('body_lod0');
    if (!(mesh instanceof SkinnedMesh)) throw new Error('Missing boot rig');
    return ['foot_l', 'foot_r'].map((name) => {
      const index = mesh.skeleton.bones.findIndex((bone) => bone.name === name);
      const foot = mesh.skeleton.bones[index];
      const bind = mesh.skeleton.boneInverses[index];
      if (!foot || !bind) throw new Error(`Missing boot joint ${name}`);
      const socket = bind.clone();
      socket.setPosition(0, 0, 0);
      return { body, foot, socket };
    });
  });
  const pieces: { batch: InstancedMesh; local: Matrix4 }[] = [];
  asset.updateMatrixWorld(true);
  asset.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const batch = new InstancedMesh(node.geometry, node.material, feet.length);
    batch.frustumCulled = false;
    batch.castShadow = castShadow;
    pitch.add(batch);
    pieces.push({ batch, local: node.matrixWorld.clone() });
  });
  const pose = new Matrix4();
  const instance = new Matrix4();
  const pitchInverse = new Matrix4();
  const ankle = new Vector3();
  const rotation = new Quaternion();
  const size = new Vector3();
  const unmirror = new Vector3(-1, 1, 1);
  return (worldReady = false) => {
    let index = 0;
    if (!worldReady) pitch.updateWorldMatrix(true, false);
    pitchInverse.copy(pitch.matrixWorld).invert();
    for (const { body, foot, socket } of feet) {
      if (!body.visible) continue;
      if (!worldReady) foot.updateWorldMatrix(true, false);
      pose.multiplyMatrices(foot.matrixWorld, socket).premultiply(pitchInverse);
      // The boot is symmetric across X and instancing requires positive determinants.
      if (pose.determinant() < 0) pose.scale(unmirror);
      // The ankle drives position and rotation. Animated foot scale must not resize a boot.
      pose.decompose(ankle, rotation, size);
      pose.compose(ankle, rotation, size.setScalar(Math.abs(body.scale.y)));
      for (const { batch, local } of pieces)
        batch.setMatrixAt(index, instance.multiplyMatrices(pose, local));
      index++;
    }
    for (const { batch } of pieces) {
      batch.count = index;
      batch.instanceMatrix.needsUpdate = true;
    }
  };
}
