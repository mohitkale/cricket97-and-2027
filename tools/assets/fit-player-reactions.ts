// Keep just the authored rotation tracks used by the upper-body reaction layer.
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';

const io = new NodeIO();
const input = process.argv[2];
assert(input, 'Pass UAL2_Standard.glb');
const doc = await io.read(input);
const root = doc.getRoot();
for (const clip of root.listAnimations()) {
  const keep = ['Yes', 'Idle_No_Loop', 'Idle_FoldArms_Loop'].includes(clip.getName());
  for (const channel of clip.listChannels()) {
    const bone = channel.getTargetNode()?.getName() ?? '';
    if (
      keep &&
      channel.getTargetPath() === 'rotation' &&
      /^(Head|neck_01|(clavicle|upperarm|lowerarm|hand)_[lr])$/.test(bone)
    )
      continue;
    channel.getSampler()?.dispose();
    channel.dispose();
  }
  if (!keep) clip.dispose();
}
for (const mesh of root.listMeshes()) mesh.dispose();
for (const skin of root.listSkins()) skin.dispose();
await doc.transform(prune({ keepLeaves: true }));
await io.write('assets/src/clips/2027-player-reactions.glb', doc);
