import { readFile } from 'node:fs/promises';
import { AnimationMixer, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { groundEnvironment } from '../sim/ball/ball';
import { playStroke } from '../sim/contact/contact';
import { FEEDS, feedBall } from '../sim/contact/feeds';
import { ASSIST, type StrokeId } from '../sim/contact/strokes';
import { Rng } from '../sim/core/prng';
import { playDelivery } from '../sim/match/delivery';
import { standardTeam } from '../sim/match/players';
import { BALL } from '../sim/units';
import { BAT_FACE_SWEET_SPOT, setBatAtImpact } from './bat-impact';
import { createBatterStroke, STROKE_CLIP_FILES } from './batter-stroke';
import { asCharacter } from './character';

const loader = new GLTFLoader();
const load = async (file: string) => {
  const bytes = await readFile(`assets/src/${file}`);
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
};

test('the guard keeps an even shoulder line, a gentle lean and fingers around the handle', async () => {
  const [{ scene }, { animations }] = await Promise.all([
    load('characters/base-body.glb'),
    load('clips/batting-stance.glb'),
  ]);
  const clip = animations.find(({ name }) => name === 'Batting_Stance_Loop');
  if (!clip) throw new Error('Missing authored batting guard');
  const joint = (name: string) => {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error(`Missing guard joint ${name}`);
    return node;
  };
  const position = (name: string) => joint(name).getWorldPosition(new Vector3());
  const direction = (name: string) =>
    new Vector3(0, 0, 1).transformDirection(joint(name).matrixWorld).setY(0).normalize();
  const bottomHand = joint('hand_r');
  const upperHand = joint('hand_l');
  scene.updateMatrixWorld(true);
  // The palm faces down in the rig's rest pose. Store that normal in hand space.
  const restPalm = new Vector3(0, -1, 0).transformDirection(
    bottomHand.matrixWorld.clone().invert(),
  );
  const upperRestPalm = new Vector3(0, -1, 0).transformDirection(
    upperHand.matrixWorld.clone().invert(),
  );
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const socket = joint('socket_bat');
  const inBat = (name: string) => socket.worldToLocal(position(name));
  for (const fraction of [0, 0.15, 0.37, 0.65, 0.9]) {
    mixer.setTime(clip.duration * fraction);
    scene.updateMatrixWorld(true);
    const torso = position('neck_01').sub(position('pelvis'));
    const forwardLean = torso.angleTo(new Vector3(0, 1, 0));
    expect(forwardLean).toBeGreaterThan(Math.PI / 12);
    expect(forwardLean).toBeLessThan(Math.PI / 9);
    expect(torso.dot(direction('spine_03'))).toBeGreaterThan(0);
    expect(direction('Head').angleTo(direction('spine_03'))).toBeLessThan(1.09);
    expect(Math.abs(position('upperarm_l').y - position('upperarm_r').y)).toBeLessThan(0.04);
    for (const side of ['l', 'r']) {
      for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
        const tip = inBat(`${digit}_04_leaf_${side}`);
        const radius = Math.hypot(tip.x, tip.z);
        expect(radius).toBeGreaterThan(0.022);
        expect(radius).toBeLessThan(digit === 'thumb' ? 0.038 : 0.034);
        expect(tip.y).toBeGreaterThan(-0.1);
        expect(tip.y).toBeLessThan(0.24);
        if (digit !== 'thumb') {
          // The palm should sit beside the shaft, even where the fingers cross around it.
          const palm = inBat(`hand_${side}`).lerp(inBat(`${digit}_01_${side}`), 0.6);
          expect(Math.hypot(palm.x, palm.z)).toBeGreaterThan(0.024);
        }
      }
    }
    const topThumb = inBat('thumb_04_leaf_l');
    expect(topThumb.y - inBat('index_01_l').y).toBeLessThan(0.034);
    expect(Math.abs(topThumb.y - inBat('thumb_03_l').y)).toBeLessThan(0.02);
    const towardBody = inBat('pelvis').setY(0).normalize();
    const topForearm = position('hand_l').sub(position('lowerarm_l'));
    const topHand = position('middle_01_l').sub(position('hand_l'));
    expect(topForearm.angleTo(topHand)).toBeLessThan(1.02);
    const upperPalmDirection = upperRestPalm.clone().transformDirection(upperHand.matrixWorld);
    expect(upperPalmDirection.dot(direction('spine_03'))).toBeLessThan(-0.9);
    const lowerWrist = inBat('hand_r');
    expect(lowerWrist.dot(towardBody)).toBeLessThan(-0.06);
    expect(lowerWrist.y - inBat('index_01_r').y).toBeGreaterThan(0.035);
    const lowerElbow = position('lowerarm_r');
    expect(position('upperarm_r').y - lowerElbow.y).toBeGreaterThan(0.12);
    const forearm = position('hand_r').sub(lowerElbow);
    const hand = position('middle_01_r').sub(position('hand_r'));
    expect(forearm.angleTo(hand)).toBeLessThan(0.55);
    // In the right-side viewer preset X is depth, so check the visible wrist profile too.
    expect(forearm.setX(0).angleTo(hand.setX(0))).toBeLessThan(0.46);
    const palmDirection = restPalm.clone().transformDirection(bottomHand.matrixWorld);
    expect(
      palmDirection.dot(towardBody.clone().transformDirection(socket.matrixWorld)),
    ).toBeGreaterThan(0.7);
    const rightThigh = position('thigh_r').lerp(position('calf_r'), 0.2);
    const abdomen = position('spine_01').lerp(position('spine_02'), 0.5);
    const lowerThumb = position('thumb_04_leaf_r');
    const upperThumb = position('thumb_04_leaf_l');
    expect(lowerThumb.distanceTo(rightThigh)).toBeLessThan(lowerThumb.distanceTo(abdomen));
    expect(upperThumb.distanceTo(abdomen)).toBeLessThan(upperThumb.distanceTo(rightThigh));
    const upperWristToThigh = position('hand_l').distanceTo(rightThigh);
    for (const digit of ['index', 'middle', 'ring', 'pinky']) {
      const upperTip = inBat(`${digit}_04_leaf_l`);
      const upperKnuckle = inBat(`${digit}_01_l`);
      const upperDistal = inBat(`${digit}_03_l`);
      expect(upperKnuckle.dot(towardBody)).toBeLessThan(0);
      expect(upperTip.dot(towardBody)).toBeGreaterThan(0.003);
      expect(upperTip.sub(upperDistal).dot(towardBody)).toBeGreaterThan(0);
      const lowerKnuckle = position(`${digit}_01_r`);
      const lowerTip = position(`${digit}_04_leaf_r`);
      const lowerKnuckleToThigh = lowerKnuckle.distanceTo(rightThigh);
      expect(lowerKnuckleToThigh).toBeLessThan(upperWristToThigh);
      expect(lowerTip.distanceTo(rightThigh)).toBeLessThan(lowerKnuckleToThigh);
      const worldUpperTip = position(`${digit}_04_leaf_l`);
      expect(worldUpperTip.distanceTo(abdomen)).toBeLessThan(lowerTip.distanceTo(abdomen));
    }
  }
});

test('the animated bat preserves the sim face and offsets across 30 seeded contacts', async () => {
  const [right, left, files] = await Promise.all([
    load('characters/base-body.glb'),
    load('characters/base-body.glb'),
    Promise.all(STROKE_CLIP_FILES.map(load)),
  ]);
  const clips = files.flatMap((file) => file.animations);
  const batters = {
    right: createBatterStroke(asCharacter(right.scene), new Object3D(), clips, 'right'),
    left: createBatterStroke(asCharacter(left.scene), new Object3D(), clips, 'left'),
  };
  for (const [view, batter] of [
    [right.scene, batters.right],
    [left.scene, batters.left],
  ] as const) {
    const front = view.getObjectByName('foot_l');
    const back = view.getObjectByName('foot_r');
    const head = view.getObjectByName('Head');
    if (!front || !back || !head) throw new Error('Missing guard joints');
    for (const time of [0, 0.55, 0.9, 0.55]) {
      batter.sample(time);
      const downPitch = new Vector3(0, 0, -1);
      const face = new Vector3(0, 0, 1).transformDirection(head.matrixWorld);
      const blade = new Vector3(0, 0, 1).applyQuaternion(batter.bat.quaternion);
      const stance = front
        .getWorldPosition(new Vector3())
        .sub(back.getWorldPosition(new Vector3()));
      expect(face.setY(0).normalize().dot(downPitch)).toBeGreaterThan(0.995);
      expect(blade.setY(0).normalize().dot(downPitch)).toBeGreaterThan(0.995);
      expect(stance.setY(0).normalize().dot(downPitch)).toBeGreaterThan(0.995);
      const sample = `${batter === batters.right ? 'right' : 'left'} guard at ${time}s`;
      expect(batter.readout.handError, sample).toBeLessThan(0.01);
      expect(batter.readout.bottomHandError, sample).toBeLessThan(0.01);
    }
  }
  const [striker, nonStriker] = standardTeam(1);
  const fieldingTeam = standardTeam(2);
  const bowler = fieldingTeam[9]?.bowling;
  if (!striker || !nonStriker || !bowler) throw new Error('Missing delivery fixture');
  const env = groundEnvironment('hard');
  const reference = new Object3D();
  const sweetSpot = new Vector3(...BAT_FACE_SWEET_SPOT);
  let tested = 0;
  let edges = 0;
  let misses = 0;
  for (let seed = 0; seed < 90 && tested < 30; seed++) {
    const hand = seed % 2 ? 'left' : 'right';
    const { contact } = playDelivery({
      bowler,
      intent: { line: -0.05, length: 5, kmh: 136, swing: 0, turn: 0 },
      batting: {
        stroke: 'cover-drive',
        lofted: false,
        timingError: 0,
        assist: ASSIST.pro,
        power: 0.8,
        misread: { x: 0, y: 0 },
      },
      striker: { ...striker, hand },
      nonStriker,
      fieldingTeam,
      bowlerIndex: 9,
      field: 'pace-spread',
      env,
      ballAge: 5,
      random: new Rng(seed).stream('delivery'),
    });
    if (!contact) throw new Error(`Seed ${seed} never completed its swing`);
    if (contact.kind === 'miss') {
      expect(contact.impact).toBeNull();
      misses++;
      continue;
    }
    const { impact } = contact;
    if (!impact) throw new Error(`Seed ${seed} has no impact geometry`);
    setBatAtImpact(reference, impact);
    const batter = batters[hand];
    batter.reset();
    batter.plan('cover-drive', contact.time - 0.35, contact.time, impact);
    batter.sample(contact.time - 0.09);
    expect(batter.bat.position.distanceTo(reference.position)).toBeGreaterThan(0.04);
    batter.sample(contact.time);
    const bat = batter.bat;

    const normal = new Vector3(impact.normal.x, impact.normal.y, impact.normal.z);
    const mappedFace = new Vector3(0, 0, 1).applyQuaternion(bat.quaternion);
    expect(mappedFace.distanceTo(normal)).toBeLessThan(1e-6);
    const surfaceX = new Vector3(impact.centre.x, impact.centre.y, impact.centre.z);
    surfaceX.addScaledVector(normal, -BALL.radius);
    bat.worldToLocal(surfaceX).sub(sweetSpot);
    expect(surfaceX.x).toBeCloseTo(-contact.offset.across, 6);
    expect(surfaceX.y).toBeCloseTo(-contact.offset.along, 6);
    expect(Math.abs(surfaceX.z)).toBeLessThan(0.005);
    expect(batter.readout.handError).toBeLessThan(0.045);
    expect(batter.readout.bottomHandError).toBeLessThan(0.045);
    batter.sample(contact.time);
    expect(batter.bat.position.distanceTo(reference.position)).toBeLessThan(1e-6);
    expect(batter.readout.handError).toBeLessThan(0.045);
    expect(batter.readout.bottomHandError).toBeLessThan(0.045);
    for (const after of [0.02, 0.045, 0.07, 0.095, 0.12, 0.145, 0.17, 0.3]) {
      batter.sample(contact.time + after);
      expect(
        batter.readout.handError,
        `${hand} seed ${seed}, ${after}s after contact`,
      ).toBeLessThan(0.02);
      expect(
        batter.readout.bottomHandError,
        `${hand} seed ${seed}, ${after}s after contact`,
      ).toBeLessThan(0.02);
    }
    if (contact.kind === 'edge') edges++;
    tested++;
  }
  expect(tested).toBe(30);
  expect(edges).toBeGreaterThan(0);
  expect(misses).toBeGreaterThan(0);

  for (const stroke of Object.keys(FEEDS) as StrokeId[]) {
    for (const hand of ['left', 'right'] as const) {
      const ball = feedBall(FEEDS[stroke], env, hand === 'right' ? 1 : -1);
      const { time, impact } = playStroke(ball, env, {
        stroke,
        hand,
        assist: ASSIST.pro,
        timingError: 0,
      });
      if (!impact) throw new Error(`Missing ideal ${hand} ${stroke} impact`);
      const batter = batters[hand];
      batter.reset();
      batter.plan(stroke, time - 0.32, time, impact);
      for (const after of [0.018, 0.05, 0.09, 0.15, 0.24, 0.42]) {
        batter.sample(time + after);
        expect(
          batter.readout.bottomHandError,
          `${hand} ${stroke}, ${after}s after contact`,
        ).toBeLessThan(0.006);
      }
    }
  }
});
