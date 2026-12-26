import { readFile } from 'node:fs/promises';
import { AnimationClip, type SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { REST_STATURE } from '../anim/skeleton';
import { bowlingReleaseX } from '../sim/match/delivery';
import { PITCH, WICKET } from '../sim/units';
import { asCharacter } from './character';
import { capturedTake, deliveryClip } from './club-motion';
import {
  approachClip,
  BOWLING_REACH,
  bowlingRhythm,
  createPaceBowler,
  PACE_APPROACH,
  runUpPhase,
} from './pace-bowler';
import { createPracticeCamera } from './practice-camera';

test('every match approach runs before and after streaming and accelerates into the gather', () => {
  const clips = new Map<string, AnimationClip>();
  for (const name of ['Sprint_Loop', 'Jog_Fwd_Loop', 'Walk_Loop'])
    clips.set(name, new AnimationClip(name, 1, []));
  for (const spin of [null, 'leg', 'off'] as const) {
    for (const signature of [-1, 0, 1]) {
      const initial = approachClip(clips, spin, signature);
      expect(initial?.name).toBe(spin ? 'Jog_Fwd_Loop' : 'Sprint_Loop');
      const rhythm = bowlingRhythm(146, spin, signature, signature);
      const slowest = (1 - rhythm.acceleration) * rhythm.stepsPerSecond;
      expect(slowest).toBeGreaterThan(spin ? 2.5 : 3.1);
      expect(rhythm.step * rhythm.stepsPerSecond).toBeGreaterThan(spin ? 3 : 6.9);
      let last = 0;
      for (let i = 1; i <= 120; i++) {
        const at = runUpPhase(i / 60, rhythm.step, !spin);
        expect(at).toBeGreaterThan(last);
        last = at;
      }
      expect(last).toBeCloseTo(1);
    }
  }
});

test.each([1, 1.2])(
  'the bowler matches release and foot placement at %s× run-up tempo',
  async (tempo) => {
    const loader = new GLTFLoader();
    const load = async (file: string) => {
      const bytes = await readFile(`assets/src/${file}`);
      return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    };
    const [body, gait, action] = await Promise.all([
      load('characters/base-body.glb'),
      load('clips/ual1-fielding.glb'),
      load('clips/bowling-pace-delivery.glb'),
    ]);
    const jog = gait.animations.find(({ name }) => name === 'Jog_Fwd_Loop');
    const pace = action.animations[0];
    const support = body.scene.getObjectByName('foot_l');
    if (!jog || !pace || !support) throw new Error('Missing pace fixture');
    const steady = new Vector3(-0.45, 2.12, PITCH.poppingCrease);
    const bowler = createPaceBowler(
      asCharacter(body.scene),
      jog,
      pace,
      steady,
      undefined,
      undefined,
      tempo,
    );
    const hand = new Vector3();
    const hips = new Vector3();
    const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map((name) => {
      const joint = body.scene.getObjectByName(name);
      if (!joint) throw new Error(`Missing ${name}`);
      return joint;
    });
    const framing = ['Head', 'hand_l', 'hand_r'].map((name) => {
      const joint = body.scene.getObjectByName(name);
      if (!joint) throw new Error(`Missing ${name}`);
      return joint;
    });
    const portrait = createPracticeCamera();
    const point = new Vector3();
    portrait.frame(390, 845, steady, 0);
    let closest = Infinity;
    for (let time = -PACE_APPROACH; time < 0.72; time += 1 / 120) {
      bowler.sample(time, hand, hips);
      for (const foot of feet) {
        foot.getWorldPosition(point);
        if (Math.abs(point.z) < 0.25) closest = Math.min(closest, Math.abs(point.x));
      }
      for (const joint of framing) {
        expect(
          Math.abs(joint.getWorldPosition(point).project(portrait.camera).x),
          `${joint.name} at ${time}`,
        ).toBeLessThan(0.92);
      }
    }
    expect(closest).toBeLessThan(Infinity);
    expect(closest - WICKET.width / 2).toBeGreaterThan(0.1);
    bowler.sample(-PACE_APPROACH, hand, hips);
    const start = hips.clone();
    bowler.sample(0, hand, hips);
    expect(hand.distanceTo(steady)).toBeLessThan(0.03);
    expect(hips.z - start.z).toBeGreaterThan(5);
    if (tempo > 1) expect(bowler.approachTime).toBeLessThan(PACE_APPROACH);
    const plant = support.getWorldPosition(new Vector3());
    bowler.sample(0.08, hand, hips);
    expect(support.getWorldPosition(new Vector3()).distanceTo(plant)).toBeLessThan(0.02);
    bowler.sample(-0.91, hand, hips);
    bowler.sample(0, hand, hips);
    expect(hand.distanceTo(steady)).toBeLessThan(0.03);
    for (const arm of ['right', 'left'] as const) {
      for (const crease of ['over', 'around'] as const) {
        const launch = steady.clone().setX(bowlingReleaseX(arm, crease));
        bowler.configure(pace, launch, arm);
        bowler.sample(0, hand, hips);
        expect(hand.distanceTo(launch)).toBeLessThan(0.03);
        expect(Math.sign(hips.x)).toBe(Math.sign(launch.x));
        expect(Math.sign(body.scene.scale.x)).toBe(arm === 'right' ? 1 : -1);
        portrait.frame(390, 845, launch, 0, bowlingReleaseX(arm, 'over'));
        for (let time = -PACE_APPROACH; time <= 0; time += 1 / 120) {
          bowler.sample(time, hand, hips);
          for (const joint of framing) {
            expect(
              Math.abs(joint.getWorldPosition(point).project(portrait.camera).x),
              `${arm} ${crease} ${joint.name} at ${time}`,
            ).toBeLessThan(0.95);
          }
        }
      }
    }
  },
);

test('the match bowler keeps the same roster height through every delivery and walk back', async () => {
  const loader = new GLTFLoader();
  const load = async (file: string) => {
    const bytes = await readFile(`assets/src/${file}.glb`);
    return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  };
  const [body, gait, paceAsset, spin, idle, attention, techniques, captures] = await Promise.all([
    load('characters/base-body'),
    load('clips/ual1-fielding'),
    load('clips/bowling-pace-delivery'),
    load('clips/over-spin'),
    load('clips/ual1-candidates'),
    load('clips/match-attention'),
    load('clips/2027-technique'),
    load('clips/2027-wrist-spin'),
  ]);
  const jog = gait.animations.find(({ name }) => name === 'Jog_Fwd_Loop');
  const walk = gait.animations.find(({ name }) => name === 'Walk_Loop');
  const pace = paceAsset.animations[0];
  if (!jog || !walk || !pace) throw new Error('Missing bowler clips');
  const character = asCharacter(body.scene);
  const launch = new Vector3();
  const hand = new Vector3();
  const stature = 1.676;
  const scale = stature / REST_STATURE;
  character.setStature(stature);
  const bowler = createPaceBowler(
    character,
    jog,
    pace,
    launch.set(0.42, 2.12, PITCH.poppingCrease),
    walk,
    attention.animations.find((clip) => clip.name === 'Match_Attention'),
    1.2,
    idle.animations.find((clip) => clip.name === 'Idle_Loop'),
    [...techniques.animations, ...captures.animations],
  );
  character.setStature(stature);
  const shirt = body.scene
    .getObjectByName('body_lod0')!
    .getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const head = character.socket('helmet');
  const checkBounds = () => {
    body.scene.updateMatrixWorld(true);
    const bounds = shirt.boundingSphere!.clone().applyMatrix4(shirt.matrixWorld);
    expect(bounds.containsPoint(head.getWorldPosition(new Vector3()))).toBe(true);
  };
  const pack = (await load('clips/2027-club-cricket')).animations;
  const captured = capturedTake(pace, pack);
  const installed = new Map(pack.map((clip) => [clip.name, clip]));
  const sprint = gait.animations.find((c) => c.name === 'Sprint_Loop')!;
  for (const kind of ['off', 'leg', null] as const) {
    for (const action of [-1, 1]) {
      const choice = approachClip(installed, kind, action)!;
      expect(choice.name).toBe(
        'Approach_' +
          (kind === 'off' ? 'Finger' : kind === 'leg' ? 'Wrist' : action > 0 ? 'Fast' : 'Seam'),
      );
      const gaitClip = capturedTake(kind ? jog : sprint, pack, choice.name);
      const take = kind
        ? spin.animations.find((c) => c.name.toLowerCase().includes(kind))!
        : captured;
      launch.y = BOWLING_REACH[kind ?? 'pace'] * scale;
      const profile = bowlingRhythm(146, kind, action, action);
      bowler.configure(take, launch, 'right', 1, true, action, gaitClip, profile);
      const start = new Vector3(),
        end = new Vector3();
      bowler.sample(-bowler.approachTime, hand, start);
      bowler.sample(-bowler.approachTime + profile.length - 0.14, hand, end);
      expect(end.z - start.z).toBeGreaterThan(kind ? 3.6 : 9);
      bowler.sample(0, hand);
      expect(hand.distanceTo(launch)).toBeLessThan(0.005);
    }
  }
  for (const kind of ['off', 'leg', null] as const) {
    const base = kind ? spin.animations.find((c) => c.name.toLowerCase().includes(kind))! : pace;
    const fallback = new Map([[base.name, base]]);
    const variants = new Set<string>();
    for (const arm of ['left', 'right'] as const) {
      const poses: Vector3[][] = [];
      for (const action of [-0.85, 0, 0.85]) {
        expect(deliveryClip(fallback, base.name, action)).toBe(base);
        const key = deliveryClip(installed, base.name, action)!.name;
        variants.add(key);
        const take = capturedTake(base, pack, key);
        launch.y = BOWLING_REACH[kind ?? 'pace'] * scale;
        bowler.configure(
          take,
          launch,
          arm,
          1,
          true,
          action,
          kind ? jog : sprint,
          bowlingRhythm(139, kind, action, 0),
        );
        const positions = [-0.34, -0.22, 0.23, 0.37].map((t) => {
          bowler.sample(t, hand);
          return character.socket('glove_l').getWorldPosition(new Vector3());
        });
        for (const previous of poses) {
          const offsets = positions.map((v, i) => v.distanceTo(previous[i]!));
          expect(Math.max(...offsets.slice(0, 2)), key + ' gather').toBeGreaterThan(0.035);
          expect(Math.max(...offsets.slice(2)), key + ' finish').toBeGreaterThan(0.035);
        }
        poses.push(positions);
        bowler.sample(0, hand);
        expect(hand.distanceTo(launch), key).toBeLessThan(0.005);
      }
    }
    expect(variants.size).toBe(3);
  }
  const spinTakes = spin.animations.map((c) => capturedTake(c, pack));
  // Loading a new object must not select the spinner's short run-up.
  const approach = (take: typeof captured) => {
    bowler.configure(take, launch, 'right', 1.2, true);
    const pelvis = new Vector3();
    bowler.sample(-bowler.approachTime, hand, pelvis);
    return pelvis;
  };
  expect(approach(captured).distanceTo(approach(pace))).toBeLessThan(0.005);
  // Changing styles on a reused actor must switch the approach as well.
  const startAt = (take: typeof captured, gait: typeof captured) => {
    bowler.configure(take, launch, 'right', 1.2, true, 0, gait);
    const hips = new Vector3();
    bowler.sample(-bowler.approachTime, hand, hips);
    return hips;
  };
  const quick = capturedTake(jog, pack, 'Approach_Pace');
  const compact = capturedTake(walk, pack, 'Approach_Spin');
  const fast = startAt(captured, quick);
  for (const take of spinTakes) {
    expect(startAt(take, compact).z).toBeGreaterThan(fast.z + 1);
    for (let t = -bowler.approachTime; t < -0.73; t += 1 / 60) {
      bowler.sample(t, hand);
      const heights = ['foot_l', 'foot_r'].map(
        (name) => body.scene.getObjectByName(name)!.getWorldPosition(new Vector3()).y,
      );
      expect(Math.min(...heights)).toBeLessThan(0.16);
    }
    expect(startAt(captured, quick).distanceTo(fast)).toBeLessThan(1e-5);
  }
  for (const take of [pace, captured, ...spin.animations, ...spinTakes]) {
    const gait =
      spinTakes.includes(take) || take === captured
        ? capturedTake(
            take === captured ? jog : walk,
            pack,
            take === captured ? 'Approach_Pace' : 'Approach_Spin',
          )
        : undefined;
    const kind = take.name.includes('Off') ? 'off' : take.name.includes('Leg') ? 'leg' : 'pace';
    for (const arm of ['left', 'right'] as const) {
      launch.set(bowlingReleaseX(arm, 'over'), BOWLING_REACH[kind] * scale, PITCH.poppingCrease);
      const starts = [-1, 1].map((s) => {
        const profile = bowlingRhythm(135 + s * 12, kind === 'pace' ? null : kind, s, s);
        bowler.configure(take, launch, arm, 1, true, s, gait, profile);
        const start = new Vector3();
        expect(bowler.approachTime).toBeGreaterThan(1.7);
        bowler.sample(-bowler.approachTime, hand, start);
        bowler.sample(0, hand);
        expect(hand.distanceTo(launch)).toBeLessThan(0.005);
        return start;
      });
      expect(starts[0]!.distanceTo(starts[1]!)).toBeGreaterThan(0.3);
      const samples = [-1, 1].map((style) => {
        bowler.configure(take, launch, arm, 1.2, true, style, gait);
        bowler.sample(-0.3, hand);
        const gather = hand.clone();
        bowler.sample(0, hand);
        expect(hand.distanceTo(launch)).toBeLessThan(0.005);
        bowler.sample(0.3, hand);
        const finish = hand.clone();
        bowler.sample(-0.3, hand);
        expect(hand.distanceTo(gather)).toBeLessThan(1e-6);
        return { gather, finish };
      });
      for (const key of ['gather', 'finish'] as const)
        expect(samples[0]![key].distanceTo(samples[1]![key])).toBeGreaterThan(0.03);
      bowler.configure(take, launch, arm, 1.2, true, 0, gait);
      for (const time of [-bowler.approachTime, 0, 0.43, bowler.followThrough]) {
        bowler.sample(time, hand);
        checkBounds();
      }
      bowler.sample(0, hand);
      expect(hand.distanceTo(launch)).toBeLessThan(0.005);
      const pelvis = new Vector3();
      for (const elapsed of [0.11, 0.32, 0.8]) {
        bowler.sample(bowler.followThrough + elapsed, hand, pelvis);
        expect(pelvis.setY(0).distanceTo(bowler.followPosition.clone().setY(0))).toBeLessThan(
          0.001,
        );
      }
      bowler.walkBack(0.45);
      checkBounds();
      expect(character.root.scale.y).toBe(scale);
      expect(character.root.position.z).toBeLessThan(bowler.followPosition.z);
      bowler.sample(0, hand);
      expect(hand.distanceTo(launch)).toBeLessThan(0.005);
      expect(character.root.scale.y).toBe(scale);
    }
  }
});
