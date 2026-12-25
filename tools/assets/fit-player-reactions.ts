// Keep just the authored rotation tracks used by the upper-body reaction layer.
import assert from 'node:assert/strict';
import { AnimationSampler, NodeIO } from '@gltf-transform/core';
import { copyToDocument, prune, unpartition } from '@gltf-transform/functions';

const io = new NodeIO();
const [, , input, gestures] = process.argv;
assert(input && gestures, 'Pass UAL2_Standard.glb and UAL1_Standard.glb');
const doc = await io.read(input);
const root = doc.getRoot();
// Copy the authored conversation gesture onto the shared rig by bone name.
// Only its rotation samplers are needed, not another skeleton or mesh.
const library = await io.read(gestures);
const conversation = library
  .getRoot()
  .listAnimations()
  .find((clip) => clip.getName() === 'Idle_Talking_Loop');
assert(conversation, 'Missing conversation gesture');
const gesture = doc.createAnimation(conversation.getName());
const upper = /^(Head|neck_01|(clavicle|upperarm|lowerarm|hand)_[lr])$/;
const channels = conversation
  .listChannels()
  .filter(
    (channel) =>
      channel.getTargetPath() === 'rotation' &&
      upper.test(channel.getTargetNode()?.getName() ?? ''),
  );
const copies = copyToDocument(
  doc,
  library,
  channels.map((c) => c.getSampler()!),
);
for (const channel of channels) {
  const bone = channel.getTargetNode()?.getName() ?? '';

  const target = root.listNodes().find((node) => node.getName() === bone);
  const source = channel.getSampler()!;
  assert(target, 'Missing shared bone ' + bone);
  const sampler = copies.get(source);
  assert(sampler instanceof AnimationSampler);
  gesture
    .addSampler(sampler)
    .addChannel(
      doc
        .createAnimationChannel()
        .setTargetNode(target)
        .setTargetPath('rotation')
        .setSampler(sampler),
    );
}
for (const clip of root.listAnimations()) {
  if (clip === gesture) continue;
  const keep = ['Yes', 'Idle_No_Loop', 'Idle_FoldArms_Loop'].includes(clip.getName());
  for (const channel of clip.listChannels()) {
    const bone = channel.getTargetNode()?.getName() ?? '';
    if (keep && channel.getTargetPath() === 'rotation' && upper.test(bone)) continue;
    channel.getSampler()?.dispose();
    channel.dispose();
  }
  if (!keep) clip.dispose();
}
for (const mesh of root.listMeshes()) mesh.dispose();
for (const skin of root.listSkins()) skin.dispose();
await doc.transform(prune({ keepLeaves: true }), unpartition());
await io.write('assets/src/clips/2027-player-reactions.glb', doc);
