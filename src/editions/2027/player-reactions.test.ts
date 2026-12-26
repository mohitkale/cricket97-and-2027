import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, SkinnedMesh } from 'three';
import { expect, test } from 'vitest';
import { playerAppearance } from './player-appearance';
import { createPlayerReactions, portraitBlink, reactionTake } from './player-reactions';

test('individuals acknowledge successes and respond differently to a setback', () => {
  expect(reactionTake(true, 'fielder', 2)).toBe('Player_Celebration');
  expect(reactionTake(true, 'scorer', 0)).toBeUndefined();
  expect(reactionTake(false, 'fielder', 0)).toBe('Idle_Talking_Loop');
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

test('the striker keeps both hands on the bat even for a match-winning six', () => {
  const root = new Group();
  const glove = new Bone();
  glove.name = 'hand_l';
  const finger = new Bone();
  finger.name = 'index_01_l';
  root.add(glove, finger);
  const track = new QuaternionKeyframeTrack('hand_l.quaternion', [0, 1], [0, 0, 0, 1, 0, 1, 0, 0]);
  const curl = track.clone();
  curl.name = 'index_01_l.quaternion';
  const reactions = createPlayerReactions([
    new AnimationClip('Player_Celebration', 1, [track, curl]),
  ]);
  const profile = {
    ...playerAppearance({ team: 'India', gender: 'female', number: 2 }),
    manner: 2,
  };
  reactions.sample(root, profile, 'scorer', true, 0.8, true);
  expect(glove.quaternion.y).toBe(0);
  reactions.clear();
  reactions.sample(root, profile, 'partner', true, 0.8, true);
  expect(glove.quaternion.y).toBeGreaterThan(0);
  expect(finger.quaternion.y).toBe(0);
  reactions.clear();
  reactions.sample(root, profile, 'scorer', true, 0.8, true, { acknowledge: true });
  expect(glove.quaternion.y).toBeGreaterThan(0);
  expect(finger.quaternion.y).toBe(0);
  reactions.clear();
  expect(glove.quaternion.y).toBe(0);
  expect(reactionTake(true, 'scorer', 1)).toBe('Yes');
  expect(reactionTake(false, 'dismissed', 2)).toBe('Idle_No_Loop');
});

test('a quiet bowler still shows the full wicket gesture before deferred motion arrives', () => {
  const player = new Group();
  const arm = new Bone();
  arm.name = 'upperarm_r';
  player.add(arm);
  const track = new QuaternionKeyframeTrack(
    'upperarm_r.quaternion',
    [0, 1],
    [0, 0.8, 0, 0.6, 0, 0.8, 0, 0.6],
  );
  const reactions = createPlayerReactions([new AnimationClip('Player_Celebration', 1, [track])]);
  const profile = { ...playerAppearance({ team: 'India', gender: 'male', number: 1 }), manner: 0 };
  reactions.sample(player, profile, 'fielder', true, 0.7, true);
  expect(arm.quaternion.y).toBeCloseTo(0.8);
  reactions.clear();
  expect(arm.quaternion.y).toBe(0);
});

test('even a quiet milestone uses the full captured salute and leaves the bat hand alone', () => {
  const player = new Group();
  const gloves = ['l', 'r'].map((side) => {
    const glove = new Bone();
    glove.name = 'hand_' + side;
    player.add(glove);
    return glove;
  });
  const clip = (height: number) =>
    new AnimationClip(
      'Player_Celebration',
      1,
      gloves.map(
        (glove) =>
          new QuaternionKeyframeTrack(
            glove.name + '.quaternion',
            [0, 1],
            [
              0,
              height,
              0,
              Math.sqrt(1 - height * height),
              0,
              height,
              0,
              Math.sqrt(1 - height * height),
            ],
          ),
      ),
    );
  const reactions = createPlayerReactions(
    [clip(0.2)],
    new Map([['Player_Celebration', clip(0.8)]]),
  );
  const profile = {
    ...playerAppearance({ team: 'India', gender: 'female', number: 2 }),
    manner: 0,
    reactionSpeed: 1,
  };
  reactions.sample(player, profile, 'scorer', true, 0.72, true, { acknowledge: true });
  expect(gloves[0]!.quaternion.y).toBeCloseTo(0.8);
  expect(gloves[1]!.quaternion.y).toBe(0);
  reactions.clear();
  expect(gloves[0]!.quaternion.y).toBe(0);
});

test('brows lead the smile, a shout subsides first and eyes reopen after a setback', () => {
  const root = new SkinnedMesh();
  root.morphTargetDictionary = { Smile: 0, BrowLift: 1, Appeal: 2, Blink: 3 };
  const face = [0.08, 0, 0, 0];
  root.morphTargetInfluences = face;
  const actor = {
    ...playerAppearance({ team: 'India', gender: 'female', number: 2 }),
    manner: 2,
    reactionSpeed: 1,
  };
  const reactions = createPlayerReactions([]);
  function sample(at: number, won: boolean) {
    reactions.clear();
    reactions.sample(root, actor, 'fielder', won, at + 0.14, true);
    return [...face];
  }
  const onset = sample(0.23, true);
  const peak = sample(0.54, true);
  const settle = sample(1.01, true);
  expect(onset[1]).toBeGreaterThan(peak[1]!);
  expect(peak[0]).toBeGreaterThan(onset[0]!);
  expect(peak[2]).toBeGreaterThan(settle[2]!);
  expect(settle[0]).toBeGreaterThan(0.6);
  expect(sample(0.34, false)[3]).toBeCloseTo(1);
  expect(sample(0.7, false)[3]).toBe(0);
  expect(sample(0.54, true)).toEqual(peak);
  reactions.clear();
  expect(face).toEqual([0.08, 0, 0, 0]);
  expect(portraitBlink(0)).toBe(0);
  expect(portraitBlink(0.72)).toBeCloseTo(1);
});
