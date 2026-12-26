import { readFile } from 'node:fs/promises';
import { AnimationMixer, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test, vi } from 'vitest';
import { playerAppearance } from '../editions/2027/player-appearance';
import { createPlayerReactions } from '../editions/2027/player-reactions';
import { practiceDelivery } from '../game/pace-practice';
import { CREASE } from '../sim/agents/running';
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
import { CLUB_MOTION, CLUB_STROKES, capturedTake, clubBase } from './club-motion';
import { FIRST_BALL_CLIPS } from './first-ball-assets';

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
  const rightWrist = joint('hand_r');
  const restWrist = rightWrist.quaternion.clone();
  const direction = (name: string) =>
    new Vector3(0, 0, 1).transformDirection(joint(name).matrixWorld).setY(0).normalize();
  scene.updateMatrixWorld(true);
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
    const blade = new Vector3(0, -1, 0).transformDirection(socket.matrixWorld);
    expect(blade.y).toBeGreaterThan(0.5);
    expect(blade.y).toBeLessThan(0.58);
    expect(blade.x).toBeLessThan(-0.3);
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
    const topIndex = inBat('index_01_l');
    const topPinky = inBat('pinky_01_l');
    expect(topPinky.y - topIndex.y).toBeGreaterThan(0.05);
    expect(topPinky.y - topThumb.y).toBeGreaterThan(0.04);
    expect(Math.abs(topThumb.y - inBat('thumb_03_l').y)).toBeLessThan(0.02);
    const topForearm = position('hand_l').sub(position('lowerarm_l'));
    const topHand = position('middle_01_l').sub(position('hand_l'));
    expect(topForearm.angleTo(topHand)).toBeLessThan(0.58);
    const lowerWrist = inBat('hand_r');
    expect(lowerWrist.y - inBat('index_01_r').y).toBeGreaterThan(0.035);
    const lowerElbow = position('lowerarm_r');
    for (const side of ['l', 'r']) {
      const elbow = position(`lowerarm_${side}`);
      const shoulder = position(`upperarm_${side}`);
      expect(shoulder.y - elbow.y).toBeGreaterThan(0.145);
      expect(Math.abs(shoulder.x - elbow.x)).toBeLessThan(shoulder.y - elbow.y);
    }
    const forearm = position('hand_r').sub(lowerElbow);
    const hand = position('middle_01_r').sub(position('hand_r'));
    expect(forearm.angleTo(hand)).toBeLessThan(0.55);
    // In the right-side viewer preset X is depth, so check the visible wrist profile too.
    expect(forearm.setX(0).angleTo(hand.setX(0))).toBeLessThan(0.46);
    // A straight silhouette alone can hide a palm rolled far around the wrist.
    expect(rightWrist.quaternion.angleTo(restWrist)).toBeLessThan(1.08);
    for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const base = position(`${digit}_01_r`);
      const middle = position(`${digit}_02_r`);
      const distal = position(`${digit}_03_r`);
      const tip = position(`${digit}_04_leaf_r`);
      const proximal = middle.clone().sub(base);
      const medial = distal.clone().sub(middle);
      const terminal = tip.sub(distal);
      for (const bend of [proximal.angleTo(medial), medial.angleTo(terminal)]) {
        expect(bend, `${digit} bend`).toBeGreaterThan(0.3);
        expect(bend, `${digit} bend`).toBeLessThan(1.48);
      }
    }
    expect(inBat('thumb_04_leaf_r').y).toBeLessThan(topThumb.y - 0.09);
    expect(position('hand_r').x).toBeLessThan(position('hand_l').x - 0.08);
    for (const digit of ['index', 'middle', 'ring', 'pinky']) {
      const upperKnuckle = inBat(`${digit}_01_l`).setY(0);
      const upperTip = inBat(`${digit}_04_leaf_l`).setY(0);
      expect(upperKnuckle.angleTo(upperTip)).toBeGreaterThan(Math.PI / 2);
      expect(inBat(`${digit}_04_leaf_r`).y).toBeLessThan(inBat(`${digit}_04_leaf_l`).y - 0.09);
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
  const feet = [right, left].map(({ scene }) =>
    vi.spyOn(scene.getObjectByName('foot_l')!, 'getWorldPosition'),
  );
  const batters = {
    right: createBatterStroke(asCharacter(right.scene), new Object3D(), clips, 'right'),
    left: createBatterStroke(asCharacter(left.scene), new Object3D(), clips, 'left'),
  };
  for (const foot of feet) {
    expect(foot).not.toHaveBeenCalled();
    foot.mockRestore();
  }
  for (const [view, batter] of [
    [right.scene, batters.right],
    [left.scene, batters.left],
  ] as const) {
    const front = view.getObjectByName('foot_l');
    const back = view.getObjectByName('foot_r');
    const head = view.getObjectByName('Head');
    const socket = view.getObjectByName('socket_bat');
    if (!front || !back || !head || !socket) throw new Error('Missing guard joints');
    const footUpdate = vi.spyOn(front, 'updateMatrix');
    batter.sample(0);
    expect(footUpdate).not.toHaveBeenCalled();
    footUpdate.mockRestore();
    for (const time of [0, 0.55, 0.9, 0.55]) {
      batter.sample(time);
      const downPitch = new Vector3(0, 0, -1);
      const face = new Vector3(0, 0, 1).transformDirection(head.matrixWorld);
      const blade = new Vector3(0, -1, 0).applyQuaternion(batter.bat.quaternion);
      const stance = front
        .getWorldPosition(new Vector3())
        .sub(back.getWorldPosition(new Vector3()));
      expect(face.setY(0).normalize().dot(downPitch)).toBeGreaterThan(0.995);
      expect(blade.y).toBeGreaterThan(0.5);
      expect(blade.y).toBeLessThan(0.58);
      expect(stance.setY(0).normalize().dot(downPitch)).toBeGreaterThan(0.995);
      const sample = `${batter === batters.right ? 'right' : 'left'} guard at ${time}s`;
      expect(batter.readout.handError, sample).toBeLessThan(0.01);
      expect(batter.readout.bottomHandError, sample).toBeLessThan(0.01);
    }
    // The match bat must overlay the same socket attachment as the viewer even
    // when a roster entry changes the character's height and build.
    const scale = view.scale.clone();
    const pitch = new Object3D();
    pitch.rotation.y = Math.PI;
    pitch.position.z = 20;
    pitch.add(view, batter.bat);
    view.scale.multiply(new Vector3(0.94, 0.96, 0.94));
    batter.sample(0.55);
    for (const point of [new Vector3(0.017, 0, 0), new Vector3(0, -0.6, 0.01)]) {
      expect(
        batter.bat.localToWorld(point.clone()).distanceTo(socket.localToWorld(point)),
      ).toBeLessThan(1e-5);
    }
    pitch.remove(view, batter.bat);
    view.scale.copy(scale);
    const guardTime = 0.55;
    batter.sample(guardTime);
    const guardPosition = batter.bat.position.clone();
    const guardRotation = batter.bat.quaternion.clone();
    batter.plan('forward-defence', guardTime, guardTime + 0.35, null);
    batter.sample(0.9);
    const planned = batter.bat.position.clone();
    for (const elapsed of [0, 0.47, 1.04]) {
      batter.sample(4, elapsed);
      expect(back.getWorldPosition(new Vector3()).z).toBeGreaterThan(CREASE.striker);
      expect(batter.readout.handError).toBeLessThan(0.01);
    }
    batter.sample(0.9);
    expect(batter.bat.position.distanceTo(planned)).toBeLessThan(0.001);
    batter.sample(guardTime);
    expect(batter.bat.position.distanceTo(guardPosition)).toBeLessThan(0.01);
    expect(batter.bat.quaternion.angleTo(guardRotation)).toBeLessThan(0.03);
    for (const elapsed of [0.01, 0.02, 0.03, 0.04, 0.05, 0.06]) {
      batter.sample(guardTime + elapsed);
      const sample = `${batter === batters.right ? 'right' : 'left'} grip at ${elapsed}s`;
      expect(batter.readout.handError, sample).toBeLessThan(0.015);
      expect(batter.readout.bottomHandError, sample).toBeLessThan(0.015);
    }
    batter.reset();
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

  const pack = (await load(CLUB_MOTION)).animations;
  const strokes = Object.keys(FEEDS) as StrokeId[];
  for (const [i, shot] of [...strokes, ...strokes].entries()) {
    const stroke = i < strokes.length ? shot : 'captured-' + shot;
    if (i >= strokes.length) {
      const name = CLUB_STROKES[shot];
      const base = clips.find((clip) => clip.name === clubBase(name))!;
      const captured = capturedTake(base, pack, name);
      for (const batter of Object.values(batters)) batter.installStroke(captured);
    }
    for (const hand of ['left', 'right'] as const) {
      const ball = feedBall(FEEDS[shot], env, hand === 'right' ? 1 : -1);
      const { time, impact } = playStroke(ball, env, {
        stroke: shot,
        hand,
        assist: ASSIST.pro,
        timingError: 0,
      });
      if (!impact) throw new Error(`Missing ideal ${hand} ${stroke} impact`);
      const batter = batters[hand];
      batter.reset();
      batter.plan(shot, time - 0.32, time, impact);
      const rig = hand === 'right' ? right.scene : left.scene;
      const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map((name) => {
        const foot = rig.getObjectByName(name);
        if (!foot) throw new Error(`Missing ${name}`);
        return { foot, plant: new Vector3() };
      });
      for (const after of [
        -0.31, -0.29, -0.24, -0.18, -0.12, -0.07, 0, 0.018, 0.05, 0.09, 0.15, 0.24, 0.42, -0.04,
        -0.032, 0.04, 0,
      ]) {
        batter.sample(time + after);
        const sample = `${hand} ${stroke}, ${after}s from contact`;
        expect(batter.readout.handInReach, sample).toBe(true);
        expect(batter.readout.handError, sample).toBeLessThan(0.006);
        expect(batter.readout.bottomHandError, sample).toBeLessThan(0.006);
        if (after === 0) {
          const spot = batter.bat.localToWorld(sweetSpot.clone());
          expect(spot.distanceTo(impact.sweet), sample).toBeLessThan(1e-6);
        }
        for (const { foot, plant } of feet) {
          const position = foot.getWorldPosition(new Vector3());
          expect(position.y, sample).toBeGreaterThan(0.009);
          if (after === 0 && !plant.lengthSq()) plant.copy(position);
          if (Math.abs(after) <= 0.04)
            expect(position.distanceTo(plant), sample).toBeLessThan(0.005);
        }
      }
    }
  }
});

test.each([true, false])(
  'modern=%s shared batting takes keep their footwork but vary the finish only in 2027',
  async (modern) => {
    const [{ scene }, files] = await Promise.all([
      load(modern ? 'characters/base-body.glb' : 'characters/1997-shared-body.glb'),
      Promise.all(STROKE_CLIP_FILES.map(load)),
    ]);
    const batter = createBatterStroke(
      asCharacter(scene, modern ? undefined : 1),
      new Object3D(),
      files.flatMap((f) => f.animations),
      'right',
      undefined,
      modern,
    );
    const foot = scene.getObjectByName('foot_l');
    if (!foot) throw new Error('Missing lead foot');
    const finish = (stroke: StrokeId) => {
      batter.plan(stroke, 0, 0.32, null);
      batter.sample(0.62);
      return {
        blade: batter.bat.localToWorld(new Vector3(...BAT_FACE_SWEET_SPOT)),
        foot: foot.getWorldPosition(new Vector3()),
      };
    };
    for (const [base, variant] of [
      ['pull', 'hook'],
      ['glance', 'flick'],
      ['straight-drive', 'lofted-drive'],
    ] as const) {
      const a = finish(base);
      const b = finish(variant);
      expect(a.foot.distanceTo(b.foot)).toBeLessThan(1e-6);
      const distance = a.blade.distanceTo(b.blade);
      if (modern) expect(distance, variant).toBeGreaterThan(0.12);
      else expect(distance, variant).toBeLessThan(1e-6);
      batter.sample(-1);
      batter.sample(0.62);
      expect(
        batter.bat.localToWorld(new Vector3(...BAT_FACE_SWEET_SPOT)).distanceTo(b.blade),
      ).toBeLessThan(1e-6);
    }
  },
);

test.each(['left', 'right'] as const)(
  'the %s advance keeps the grip through the stride and plants before contact',
  async (hand) => {
    const [{ scene }, files] = await Promise.all([
      load('characters/base-body.glb'),
      Promise.all([...STROKE_CLIP_FILES, FIRST_BALL_CLIPS.running].map(load)),
    ]);
    const batter = createBatterStroke(
      asCharacter(scene),
      new Object3D(),
      files.flatMap((f) => f.animations),
      hand,
    );
    const shot = { stroke: 'lofted-drive', lofted: true, advance: true } as const;
    const options = { playerPlacement: true, tactical: true, strikerHand: hand };
    const play = (advance: boolean) =>
      practiceDelivery(0, 'casual', { ...shot, advance }, 0, options).result.contact;
    const impact = play(true)?.impact;
    const ordinary = play(false)?.impact;
    const foot = scene.getObjectByName('foot_l');
    if (!impact || !ordinary || !foot) throw new Error('Missing step fixture');
    expect(ordinary.centre.z - impact.centre.z).toBeGreaterThan(0.7);
    batter.plan(shot.stroke, 0, 0.32, impact, shot);
    let plant: Vector3 | undefined;
    for (let i = 0; i <= 20; i++) {
      batter.sample(0.016 * i);
      expect(batter.readout.handError).toBeLessThan(0.01);
      expect(batter.readout.bottomHandError).toBeLessThan(0.01);
      const lead = foot.getWorldPosition(new Vector3());
      expect(lead.y).toBeGreaterThan(0.095);
      if (i === 15) plant = lead;
      if (plant) expect(lead.distanceTo(plant)).toBeLessThan(0.02);
    }
    const sweet = batter.bat.localToWorld(new Vector3(...BAT_FACE_SWEET_SPOT));
    expect(sweet.distanceTo(new Vector3().copy(impact.sweet))).toBeLessThan(0.05);
  },
);

test('both hands stay on the blade through reactions, reflections and backward seeks', async () => {
  const clips = (await Promise.all(STROKE_CLIP_FILES.map(load))).flatMap((c) => c.animations);
  const idle = (await load(FIRST_BALL_CLIPS.idle)).animations.find((c) => c.name === 'Idle_Loop')!;
  const pack = (await load(CLUB_MOTION)).animations;
  const fitted = new Map(
    pack
      .filter((c) => clubBase(c.name) === idle.name)
      .map((c) => [c.name, capturedTake(idle, pack, c.name)]),
  );
  const react = createPlayerReactions([], fitted);
  const profile = {
    ...playerAppearance({ team: 'India', gender: 'female', number: 3 }),
    manner: 1,
    reactionSpeed: 1,
  };
  for (const hand of ['left', 'right'] as const) {
    const { scene } = await load('characters/base-body.glb');
    const bat = new Object3D(),
      pitch = new Object3D();
    const stroke = createBatterStroke(asCharacter(scene), bat, clips, hand);
    pitch.rotation.y = Math.PI;
    pitch.add(scene, bat);
    stroke.plan('straight-drive', 0, 0.35, null);
    stroke.sample(1.7);
    const world = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
    const sample = () => [
      bat.worldToLocal(world('hand_l')),
      bat.worldToLocal(world('hand_r')),
      world('foot_l'),
      world('foot_r'),
      world('Head'),
      world('calf_r'),
    ];
    const original = sample();
    const auto = bat.matrixAutoUpdate;
    for (const role of ['dismissed', 'scorer', 'partner', 'dismissed'] as const) {
      let motion = 0,
        leg = 0;
      for (const t of [0.34, 0.75, 1.26, 0.55]) {
        const won = role === 'scorer';
        expect(react.sample(scene, profile, role, won, t, true, { bat })).toBe(
          role === 'partner' ? 'Batter_Partner' : won ? 'Batter_Acknowledge' : 'Batter_Beaten',
        );
        const distance = sample().map((p, i) => p.distanceTo(original[i]!));
        expect(Math.max(...distance.slice(0, 2))).toBeLessThan(0.00001);
        expect(Math.max(...distance.slice(2, 4))).toBeLessThan(0.01);
        motion = Math.max(motion, distance[4]!);
        leg = Math.max(leg, distance[5]!);
        react.clear();
        expect(bat.matrixAutoUpdate).toBe(auto);
        expect(sample()).toEqual(original);
      }
      expect(motion).toBeGreaterThan(0.01);
      expect(leg).toBeGreaterThan(0.002);
    }
  }
});

test('both batting hands mark guard, settle and reset without losing grip, plants or a replay seek', async () => {
  const clips = (await Promise.all(STROKE_CLIP_FILES.map(load))).flatMap((c) => c.animations);
  const pack = (await load(CLUB_MOTION)).animations;
  const stance = clips.find((c) => c.name === 'Batting_Stance_Loop')!;
  const low = [];
  for (const hand of ['right', 'left'] as const) {
    const { scene } = await load('characters/base-body.glb');
    const batter = createBatterStroke(asCharacter(scene), new Object3D(), clips, hand);
    for (const c of pack)
      if (clubBase(c.name) === stance.name)
        batter.installStroke(capturedTake(stance, pack, c.name));
    batter.setGuardPhase(hand === 'left' ? 0.7 : 0);
    const foot = (side: string) =>
      scene.getObjectByName('foot_' + side)!.getWorldPosition(new Vector3());
    const tip = () => batter.bat.localToWorld(new Vector3(0, -0.715, 0.004));
    batter.sample(-0.8);
    const before = tip();
    expect(before.y).toBeGreaterThanOrEqual(0);
    expect(before.y).toBeLessThan(0.02);
    batter.plan('straight-drive', 0.36, 0.65, null);
    for (const between of [false, true]) {
      const sample = (t: number) => (between ? batter.sample(3, t) : batter.sample(t));
      const start = between ? 0 : -1.42;
      sample(start);
      const plants = [foot('l'), foot('r')];
      let min = Infinity;
      for (let t = start; t < (between ? 1.92 : 0.36); t += 1 / 80) {
        sample(t);
        expect(batter.readout.handError).toBeLessThan(0.005);
        expect(batter.readout.bottomHandError).toBeLessThan(0.005);
        expect(foot('l').distanceTo(plants[0]!)).toBeLessThan(0.01);
        expect(foot('r').distanceTo(plants[1]!)).toBeLessThan(0.01);
        if (t >= 0) min = Math.min(min, tip().y);
      }
      if (between) expect(min).toBeLessThan(0.4);
      else low.push(min);
    }
    batter.sample(0.65);
    batter.sample(-0.8);
    expect(tip().distanceTo(before)).toBeLessThan(1e-5);
  }
  expect(low[1]! - low[0]!).toBeGreaterThan(0.1);
});
