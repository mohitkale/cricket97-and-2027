import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, SkinnedMesh } from 'three';
import { expect, test } from 'vitest';
import { playerAppearance } from './player-appearance';
import { createPlayerReactions, reactionTake } from './player-reactions';

test('individuals acknowledge successes and respond differently to a setback', () => {
  expect(reactionTake(true, 'fielder', 2)).toBe('Player_Celebration');
  expect(reactionTake(true, 'scorer', 0)).toBeUndefined();
  expect(reactionTake(false, 'fielder', 1)).toBe('Idle_FoldArms_Loop');
  expect(reactionTake(false, 'dismissed', 1)).toBeUndefined();
});
test('reaction sampling preserves the batting grip and restores the original face and head on seek', () => {
  const root = new Group();
  const head = new Bone();
  head.name = 'Head';
  const arm = new Bone();
  arm.name = 'upperarm_r';
  const skin = new SkinnedMesh();
  skin.morphTargetDictionary = { Smile: 0, HalfSmile: 1 };
  skin.morphTargetInfluences = [0.27, 0];
  root.add(head, arm, skin);
  const gestures = [head, arm].map(
    (bone) =>
      new QuaternionKeyframeTrack(
        bone.name + '.quaternion',
        [0, 1],
        [0, 0, 0, 1, 0, 0.5, 0, Math.sqrt(0.75)],
      ),
  );
  const react = createPlayerReactions([new AnimationClip('Player_Celebration', 1, gestures)]);
  const profile = { ...playerAppearance({ team: 'India', gender: 'male', number: 1 }), manner: 2 };
  react.sample(root, profile, 'scorer', true, 0.8);
  expect(head.quaternion.y).toBeGreaterThan(0);
  expect(arm.quaternion.y).toBe(0);
  expect(skin.morphTargetInfluences[0]).toBeGreaterThan(0.6);
  const sample = head.quaternion.clone();
  react.clear();
  expect(head.quaternion.y).toBe(0);
  expect(skin.morphTargetInfluences).toEqual([0.27, 0]);
  react.sample(root, profile, 'scorer', true, 0.8);
  expect(head.quaternion.equals(sample)).toBe(true);
  react.clear();
  react.sample(root, { ...profile, manner: 0 }, 'scorer', true, 0.8);
  expect(head.quaternion.y).toBe(0);
  expect(skin.morphTargetInfluences[1]).toBeGreaterThan(0.6);
});
