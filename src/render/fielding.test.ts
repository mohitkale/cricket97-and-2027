import { readFile } from 'node:fs/promises';
import { type AnimationClip, Group, InstancedMesh, Matrix4, type Object3D, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { beforeAll, expect, test, vi } from 'vitest';
import * as motion from '../anim/clips';
import { FIELDER_BALL_ON_PALM, KEEPER_BALL_ON_PALM, KEEPER_PALM_ON_GLOVE } from '../anim/skeleton';
import { playerAppearance } from '../editions/2027/player-appearance';
import { createPlayerReactions } from '../editions/2027/player-reactions';
import { fieldFixture } from '../lab/field-fixtures';
import { PITCH } from '../sim/units';
import { asCharacter } from './character';
import { CLUB_KEEPING, CLUB_MOTION, CLUB_REACTIONS, capturedTake, clubBase } from './club-motion';
import { createFielder, FIELD_CLIP_FILES } from './fielding';
import { FIRST_BALL_CLIPS } from './first-ball-assets';
import { createPracticeBoots } from './practice-boots';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => ({
  name: 'fielding-test-materials',
  async beforeRoot() {
    // Node tests load the actual skeleton and skin without requesting browser image decoders.
    parser.json.materials = parser.json.materials?.map(() => ({})) ?? [];
  },
}));
const load = async (path: string) => {
  const bytes = await readFile(new URL(`../../public/assets/${path}`, import.meta.url));
  return loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  );
};
let rigs: Object3D[];
const clips = new Map<string, AnimationClip>();
beforeAll(async () => {
  rigs = await Promise.all(
    ['base-body', '2027-male-fit', '2027-female-fit'].map(
      async (id) => (await load(`characters/${id}.glb`)).scene,
    ),
  );
  for (const file of [...FIELD_CLIP_FILES, FIRST_BALL_CLIPS.officials]) {
    for (const clip of (await load(file)).animations) clips.set(clip.name, clip);
  }
});

test('a fielder returning from a distant card shows the current pose even on a replay seek', () => {
  const track = [...fieldFixture('gather', 1).field.track.values()].find((t) => !t.events.length)!;
  const roots = [clone(rigs[1]!), clone(rigs[1]!)];
  const distantClips = new Map(clips);
  const [normal, deferred] = roots.map((root, i) =>
    createFielder(asCharacter(root), i ? distantClips : clips, false),
  );
  const reads = vi.spyOn(distantClips, 'get');
  const ball = new Vector3(0, 1, 18);
  normal!.plan(track);
  deferred!.plan(track);
  const wrist = (i: number) => roots[i]!.getObjectByName('hand_r')!.getWorldPosition(new Vector3());
  const deferredArm = roots[1]!.getObjectByName('upperarm_r')!;
  const rest = deferredArm.quaternion.clone();
  for (const time of [-1.1, -0.7, 0.3, 0.8, -0.4]) {
    reads.mockClear();
    expect(deferred!.sample(time, ball, undefined, 0, true)).toBe(normal!.sample(time, ball));
    expect(reads).not.toHaveBeenCalled();
    expect(roots[1]!.position).toEqual(roots[0]!.position);
    if (time < -0.5) {
      expect(deferredArm.quaternion.equals(rest)).toBe(true);
      continue;
    }
    deferred!.showPose();
    expect(reads).toHaveBeenCalled();
    reads.mockClear();
    deferred!.showPose();
    expect(reads).not.toHaveBeenCalled();
    expect(wrist(1).distanceTo(wrist(0))).toBeLessThan(1e-6);
  }
});

test('fifty seeded fielding plays align the displayed hands to each sim catch and gather', () => {
  const ball = new Vector3();
  let catches = 0;
  let gathers = 0;
  let worst = 0;
  for (let seed = 0; seed < 50; seed++) {
    const aerial = seed % 2 === 0;
    const kind = aerial ? (seed % 4 === 0 ? 'caught-behind' : 'catch') : 'gather';
    const { field } = fieldFixture(kind, seed);
    let touches = 0;
    for (const [id, track] of field.track) {
      if (!track.events.length) continue;
      const rig = rigs[seed % rigs.length];
      if (!rig) throw new Error('Missing fielding rig');
      const character = asCharacter(clone(rig));
      character.setStature([1.8, 1.83, 1.71][seed % rigs.length] ?? 1.8);
      const actor = createFielder(character, clips, id === field.keeper);
      actor.plan(track);
      for (const event of track.events) {
        if (event.kind !== 'catch' && event.kind !== 'gather') continue;
        ball.set(event.ball.x, event.ball.y, event.ball.z);
        actor.sample(event.time, ball);
        const error = actor.contactError(ball);
        expect(error, `seed ${seed}, ${kind}, ${actor.actionName}`).toBeLessThan(0.05);
        worst = Math.max(worst, error);
        if (event.kind === 'catch') catches++;
        else gathers++;
        touches++;
      }
    }
    expect(touches, `seed ${seed}, ${kind}`).toBeGreaterThan(0);
  }
  expect(catches).toBeGreaterThanOrEqual(20);
  expect(gathers).toBeGreaterThanOrEqual(25);
  console.info(
    `${catches} catches, ${gathers} gathers. Worst hand error ${(worst * 100).toFixed(2)} cm.`,
  );
});

test('a moving pickup drops the hips before contact without swivelling to either side', () => {
  for (const x of [-0.44, 0.44]) {
    const body = asCharacter(clone(rigs[1]!)),
      actor = createFielder(body, clips, false);
    const key = { time: 1, x: 0, z: 3, dx: 0, dz: 1, speed: 3, distance: 3 };
    const ball = new Vector3(x, 0.036, 3.1);
    actor.plan({
      keys: [{ ...key, time: 0, z: 0, distance: 0 }, key],
      events: [{ ...key, kind: 'gather', ball, aim: undefined }],
    });
    const hips = body.root.getObjectByName('pelvis')!;
    const height = (t: number) => {
      actor.sample(t, ball);
      return hips.getWorldPosition(new Vector3()).y;
    };
    expect(height(0.8)).toBeLessThan(height(0.52) - 0.1);
    expect(height(1)).toBeLessThan(0.48);
    expect(Math.abs(body.root.rotation.y)).toBeLessThan(0.6);
    expect(actor.contactError(ball)).toBeLessThan(0.05);
  }
});

test('the same fielder can use the late pickup on the next ball and keep the gather on replay', async () => {
  const pack = (await load(CLUB_MOTION)).animations;
  const library = new Map(clips);
  const actor = createFielder(asCharacter(clone(rigs[1]!)), library, false);
  const { field } = fieldFixture('chase', 1);
  const track = field.track.get(0)!;
  const event = track.events[0]!;
  const ball = new Vector3().copy(event.ball);
  const gather = () => {
    actor.plan(track);
    actor.sample(event.time, ball);
    expect(actor.actionName).toMatch(/^Field_Pickup_/);
    expect(actor.contactError(ball)).toBeLessThan(0.05);
  };
  gather();
  const name = actor.actionName!;
  library.set(name, capturedTake(clips.get(name)!, pack));
  gather();
  actor.sample(event.time + 0.25, ball);
  gather();
});

test('deferred dives, keeper takes, catches and both returns keep their event on replay', async () => {
  const pack = (await load(CLUB_MOTION)).animations;
  const library = new Map(clips);
  const key = { time: 1, x: 0, z: 20, dx: 0, dz: 1, speed: 0, distance: 0 };
  for (const [name, kind, x, y] of [
    ['Field_Catch_High', 'catch', 0.15, 1.44],
    ['Field_Catch_Low', 'catch', 0.1, 0.65],
    ['Field_Throw_Underarm', 'release', 0.1, 1.05],
    ['OverhandThrow', 'release', 0.1, 1.6],
    ['Field_Dive_Left', 'gather', 0.83, 0.08],
    ['Field_Dive_Right', 'gather', -0.83, 0.08],
    ['Keeper_Regulation_Take', 'take', 0.1, 1.03],
    ['Keeper_Take_Low', 'take', 0.1, 0.39],
    ['Keeper_Take_Wide', 'take', 0.6, 0.82],
    ['Keeper_Dive', 'take', 1.38, 0.72],
  ] as const) {
    const actor = createFielder(asCharacter(clone(rigs[1]!)), library, name.startsWith('Keeper'));
    const ball = new Vector3(x, y, 20.15);
    const event = { ...key, kind, ball, aim: undefined, speed: kind === 'gather' ? 5 : 0 };
    const track = { keys: [key], events: [event] };
    actor.plan(track);
    actor.sample(1, ball);
    library.set(name, capturedTake(clips.get(name)!, pack));
    actor.plan(track);
    for (const time of [0.78, 1, 1.16, 1]) {
      actor.sample(time, ball);
      if (time === 1) {
        expect(actor.actionName).toBe(name);
        expect(actor.contactError(ball), name).toBeLessThan(0.05);
      }
    }
  }
});

test.each(['dive', 'chase', 'short-return'] as const)(
  '%s blends the stop into the throw without a snap',
  async (kind) => {
    const track = fieldFixture(kind, 1).field.track.get(0)!;
    const [stop, release] = track.events;
    if (!stop || !release || release.kind !== 'release') throw new Error('Missing return');
    const pack = (await load(CLUB_MOTION)).animations;
    const library = new Map(clips);
    for (const clip of pack)
      if (clips.has(clip.name)) library.set(clip.name, capturedTake(clips.get(clip.name)!, pack));
    const character = asCharacter(clone(rigs[1]!));
    const actor = createFielder(character, library, false);
    actor.plan(track);
    const short = kind === 'short-return';
    const start =
      release.time - Math.min((release.time - stop.time) * 0.88, (short ? 16 : 10.5) / 30);
    const at = (t: number) => {
      const ball = new Vector3().copy(release.ball);
      actor.sample(t, ball);
      return ['Head', 'pelvis', 'hand_r', 'hand_l'].map((name) =>
        character.root.getObjectByName(name)!.getWorldPosition(new Vector3()),
      );
    };
    const from = at(start - 1 / 480);
    at(start + 1 / 480).forEach((p, i) => expect(p.distanceTo(from[i]!)).toBeLessThan(0.045));
    at(release.time);
    expect(actor.actionName).toBe(short ? 'Field_Throw_Underarm' : 'OverhandThrow');
    expect(actor.contactError(new Vector3().copy(release.ball))).toBeLessThan(0.03);
  },
);

test('returns release from the presented hand at the sim release event', () => {
  const { field } = fieldFixture('chase', 1);
  const track = field.track.get(0);
  const release = track?.events.find(({ kind }) => kind === 'release');
  const rig = rigs[0];
  if (!release || !rig) throw new Error('Missing outfield throw fixture');
  const actor = createFielder(asCharacter(clone(rig)), clips, false);
  actor.plan(track);
  const ball = new Vector3(release.ball.x, release.ball.y, release.ball.z);
  actor.sample(release.time, ball);
  expect(actor.heldBall(new Vector3())).toBe(false);
  expect(actor.contactError(ball)).toBeLessThan(0.05);
});

test('a completed catch cradles the ball in one palm above the hip', () => {
  const rig = rigs[2];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const { field } = fieldFixture('catch', 3);
  const track = [...field.track.values()].find(({ events }) =>
    events.some(({ kind }) => kind === 'catch'),
  );
  const contact = track?.events.find(({ kind }) => kind === 'catch');
  const pelvis = character.root.getObjectByName('pelvis');
  if (!track || !contact || !pelvis) throw new Error('Missing completed catch fixture');
  const actor = createFielder(character, clips, false);
  actor.plan(track);
  const ball = new Vector3(contact.ball.x, contact.ball.y, contact.ball.z);
  actor.sample(contact.time + 1.4, ball);
  expect(actor.heldBall(ball)).toBe(true);
  const palm = character.socket('glove_r').localToWorld(new Vector3(...FIELDER_BALL_ON_PALM));
  expect(ball.distanceTo(palm)).toBeLessThan(0.005);
  expect(ball.y - pelvis.getWorldPosition(new Vector3()).y).toBeGreaterThan(0.23);
  actor.react('Player_Celebration', 0.7);
  expect(actor.heldBall(ball)).toBe(true);
  character.socket('glove_r').localToWorld(palm.set(...FIELDER_BALL_ON_PALM));
  expect(ball.distanceTo(palm)).toBeLessThan(0.005);
});

test.each([false, true])(
  'the settled ball uses the inside palm on a fielding or keeper take (%s)',
  (keeper) => {
    const { field } = keeper
      ? fieldFixture('caught-behind', 0)
      : fieldFixture('chase', 1, 'bowler');
    const track = field.track.get(keeper ? field.keeper : field.bowler);
    const event = track?.events.find(({ kind }) => kind === (keeper ? 'catch' : 'take'));
    const rig = rigs[1];
    if (!track || !event || !rig) throw new Error('Missing settled take fixture');
    const character = asCharacter(clone(rig));
    const actor = createFielder(character, clips, keeper);
    actor.plan(track);
    const ball = new Vector3(event.ball.x, event.ball.y, event.ball.z);
    actor.sample(event.time + 0.48, ball);
    expect(actor.heldBall(ball)).toBe(true);
    const palm = character
      .socket('glove_r')
      .localToWorld(new Vector3(...(keeper ? KEEPER_BALL_ON_PALM : FIELDER_BALL_ON_PALM)));
    expect(ball.distanceTo(palm)).toBeLessThan(0.005);
  },
);

test('an outfielder faces the batting end through a catch and its recovery', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const actor = createFielder(character, clips, false);
  const catcher = { time: 1, x: 11, z: 40, dx: 0, dz: 1, speed: 0, distance: 0 };
  const ball = { x: 11.18, y: 1.45, z: 40.22 };
  actor.plan({ keys: [catcher], events: [{ ...catcher, ball, aim: undefined, kind: 'catch' }] });
  const target = new Vector3(ball.x, ball.y, ball.z);
  const inward = new Vector3(
    -catcher.x,
    0,
    PITCH.length - PITCH.poppingCrease - catcher.z,
  ).normalize();
  for (const time of [1, 1.25, 2.4]) {
    actor.sample(time, target);
    expect(character.root.position.y).toBe(0);
    const facing = new Vector3(0, 0, 1).applyQuaternion(character.root.quaternion);
    expect(facing.dot(inward)).toBeGreaterThan(0.99);
    expect(
      Math.hypot(character.root.position.x - catcher.x, character.root.position.z - catcher.z),
    ).toBeLessThanOrEqual(0.50001);
  }
  actor.sample(1, target);
  expect(actor.contactError(target)).toBeLessThan(0.05);
});

test.each([
  { rigIndex: 1, stature: 1.83, height: 1.92 },
  { rigIndex: 2, stature: 1.626, height: 1.68 },
])(
  'a $stature m fielder stays planted for a catch at $height m',
  ({ rigIndex, stature, height }) => {
    const rig = rigs[rigIndex];
    if (!rig) throw new Error('Missing high catch rig');
    const character = asCharacter(clone(rig));
    character.setStature(stature);
    const actor = createFielder(character, clips, false);
    const key = { time: 1, x: 0, z: 40, dx: 0, dz: -1, speed: 0, distance: 0 };
    const ball = { x: 0.02, y: height, z: 39.78 };
    const target = new Vector3(ball.x, ball.y, ball.z);
    actor.plan({ keys: [key], events: [{ ...key, ball, aim: undefined, kind: 'catch' }] });
    const feet = ['foot_l', 'foot_r'].map((name) => {
      const foot = character.root.getObjectByName(name);
      if (!foot) throw new Error(`Missing ${name}`);
      return foot;
    });
    const position = new Vector3();
    let lift = 0;
    let highestFoot = 0;
    for (let frame = -48; frame <= 30; frame++) {
      actor.sample(key.time + frame / 120, target);
      lift = Math.max(lift, character.root.position.y);
      highestFoot = Math.max(
        highestFoot,
        Math.min(...feet.map((foot) => foot.getWorldPosition(position).y)),
      );
      if (frame === 0) expect(actor.contactError(target)).toBeLessThan(0.05);
    }
    expect(lift).toBe(0);
    expect(highestFoot).toBeLessThan(0.14);
  },
);

test('a deep catch waits for the descending loft and keeps the catcher grounded', () => {
  const rig = rigs[1];
  const { field, frames } = fieldFixture('practice-loft-catch', 1);
  const track = [...field.track.values()].find(({ events }) =>
    events.some(({ kind }) => kind === 'catch'),
  );
  const contact = track?.events.find(({ kind }) => kind === 'catch');
  if (!rig || !track || !contact) throw new Error('Missing lofted catch fixture');
  const character = asCharacter(clone(rig));
  character.setStature(1.83);
  const actor = createFielder(character, clips, false);
  const { time, ball } = contact;
  const target = new Vector3(ball.x, ball.y, ball.z);
  expect(
    frames.some((frame) => frame.time > time - 0.17 && frame.time < time && frame.pos.y > 2.5),
  ).toBe(true);
  expect(ball.y).toBeLessThanOrEqual(1.68);
  actor.plan(track);
  for (let frame = -48; frame <= 30; frame++) {
    actor.sample(time + frame / 120, target);
    expect(character.root.position.y).toBe(0);
    if (frame === 0) expect(actor.contactError(target)).toBeLessThan(0.05);
  }
});

test('a fielder stays turned towards the thrower while securing a return', () => {
  const { field } = fieldFixture('chase', 1, 'bowler');
  const track = field.track.get(field.bowler);
  const take = track?.events.find(({ kind }) => kind === 'take');
  const rig = rigs[1];
  if (!rig || !track || !take?.from) throw new Error('Missing return and throw origin fixture');
  const character = asCharacter(clone(rig));
  const actor = createFielder(character, clips, false);
  actor.plan(track, { bowler: true });
  const ball = new Vector3(take.ball.x, take.ball.y, take.ball.z);
  const inbound = new Vector3(take.from.x - take.x, 0, take.from.z - take.z).normalize();
  for (const time of [take.time, take.time + 0.12]) {
    actor.sample(time, ball);
    expect(actor.heldBall(new Vector3())).toBe(true);
    expect(
      new Vector3(0, 0, 1).applyQuaternion(character.root.quaternion).dot(inbound),
    ).toBeGreaterThan(0.98);
  }
  actor.sample(take.time, ball);
  expect(actor.contactError(ball)).toBeLessThan(0.05);
});

test('the bowler follows through into a short chase with changing foot placement', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const leftFoot = character.root.getObjectByName('foot_l');
  if (!leftFoot) throw new Error('Missing chase foot');
  const actor = createFielder(character, clips, false);
  actor.plan({
    events: [],
    keys: [
      { time: 0.75, x: 0, z: 4, dx: 0, dz: 1, speed: 0, distance: 0 },
      { time: 1.75, x: 0, z: 6.5, dx: 0, dz: 1, speed: 3.4, distance: 2.5 },
    ],
  });
  const origin = new Vector3(0, 0, 2.0);
  const target = new Vector3(0, 0, 7);
  actor.sample(0.75, target, origin, 0.75);
  expect(character.root.position.z).toBeCloseTo(2.0);
  actor.sample(0.96, target, origin, 0.75);
  const start = leftFoot.quaternion.clone();
  actor.sample(1.18, target, origin, 0.75);
  expect(character.root.position.z).toBeGreaterThan(3.5);
  expect(leftFoot.quaternion.angleTo(start)).toBeGreaterThan(0.04);
  const gather = { time: 1.75, x: 0, z: 6.5, dx: 0, dz: 1, speed: 5, distance: 2.5 };
  const ball = { x: 0.8, y: 0.036, z: 6.5 };
  actor.plan(
    { keys: [gather], events: [{ ...gather, ball, aim: undefined, kind: 'gather' }] },
    { bowler: true },
  );
  actor.sample(gather.time, target, origin, 0.75);
  expect(actor.actionName).toBe('Field_Pickup_Moving');
});

test('a bowler marks only the planned footwork and reuses it on replay', () => {
  // Fresh clip identities exercise the first deflection even after other fielding tests.
  const takes = new Map([...clips].map(([name, take]) => [name, take.clone()]));
  const actor = createFielder(asCharacter(clone(rigs[1]!)), takes, false);
  const step = { time: 1, x: 0, z: 6.4, dx: 0, dz: 1, speed: 1.2, distance: 0.5 };
  const options = { bowler: true, batterDeflection: true };
  const mark = vi.spyOn(motion, 'markClip');
  const marked = () => mark.mock.calls.map(([take]) => take.name);
  try {
    actor.plan({ keys: [step], events: [] }, options);
    expect(marked()).toEqual(['Walk_Loop']);
    const end = { ...step, time: 2, z: 7.6, distance: 1.7 };
    const ball = { x: 0.25, y: 0.036, z: 7.7 };
    const gather = { ...end, kind: 'gather' as const, ball, aim: undefined };
    const track = { keys: [step, end], events: [gather] };
    for (let play = 0; play < 2; play++) {
      actor.plan(track, options);
      const target = new Vector3(ball.x, ball.y, ball.z);
      actor.sample(step.time, target);
      actor.sample(end.time, target);
      expect(actor.actionName).toBe('Field_Pickup_Moving');
      expect(actor.contactError(target)).toBeLessThan(0.05);
      expect(marked()).toEqual(['Walk_Loop', 'Jog_Fwd_Loop', 'Field_Pickup_Moving']);
    }
  } finally {
    const samples = mark.mock.calls.map(([gait, rig], i) => ({
      gait,
      rig,
      result: mark.mock.results[i]!.value,
    }));
    mark.mockRestore();
    for (const { gait, rig, result } of samples) {
      const original = takes.get(gait.name)!;
      expect(gait.tracks.length).toBeLessThan(original.tracks.length);
      const reference = motion.markClip(original, rig);
      expect(result.plants).toEqual(reference.plants);
      expect(result.stride).toBe(reference.stride);
    }
  }
});

test('a bowler plants an ankle during a short chase before picking up the ball', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const left = character.root.getObjectByName('foot_l');
  const right = character.root.getObjectByName('foot_r');
  if (!left || !right) throw new Error('Missing chase feet');
  const actor = createFielder(character, clips, false);
  const start = { time: 0, x: 0, z: 4, dx: 0, dz: 1, speed: 1.2, distance: 0 };
  const end = { ...start, time: 2, z: 6.4, distance: 2.4 };
  const ball = { x: 0.25, y: 0.036, z: 6.5 };
  actor.plan(
    { keys: [start, end], events: [{ ...end, ball, aim: undefined, kind: 'gather' }] },
    { bowler: true },
  );
  const target = new Vector3(ball.x, ball.y, ball.z);
  const plantedFrames = [0, 0];
  let longestPlant = 0;
  const last = [new Vector3(), new Vector3()];
  const current = new Vector3();
  for (let frame = 0; frame < 180; frame++) {
    actor.sample(frame / 120, target);
    for (const [i, foot] of [left, right].entries()) {
      foot.getWorldPosition(current);
      const previous = last[i];
      if (!previous) throw new Error('Missing foot sample');
      plantedFrames[i] = current.distanceTo(previous) < 0.002 ? (plantedFrames[i] ?? 0) + 1 : 0;
      longestPlant = Math.max(longestPlant, plantedFrames[i] ?? 0);
      previous.copy(current);
    }
  }
  expect(character.root.position.z).toBeGreaterThan(5.7);
  expect(longestPlant).toBeGreaterThanOrEqual(10);
});

test('a bowler holds the planted position after the loose ball is in hand', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const actor = createFielder(character, clips, false);
  const contact = { time: 1, x: 0, z: 6.4, dx: 0, dz: 1, speed: 2.2, distance: 1.6 };
  const ball = { x: 0.55, y: 0.036, z: 6.63 };
  actor.plan(
    { keys: [contact], events: [{ ...contact, ball, aim: undefined, kind: 'gather' }] },
    { bowler: true, batterDeflection: true },
  );
  const target = new Vector3(ball.x, ball.y, ball.z);
  actor.sample(1.08, target);
  const mark = character.root.position.clone().setY(0);
  actor.sample(1.95, target);
  expect(character.root.position.clone().setY(0).distanceTo(mark)).toBeLessThan(0.01);
  expect(actor.heldBall(new Vector3())).toBe(true);
});

test('a bowler takes alternating planted steps when covering a loose pad deflection', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  const left = character.root.getObjectByName('foot_l');
  const right = character.root.getObjectByName('foot_r');
  if (!left || !right) throw new Error('Missing bowler feet');
  const actor = createFielder(character, clips, false);
  const start = { time: 0.7, x: -0.7, z: 4, dx: 0, dz: -1, speed: 2, distance: 0 };
  const end = { ...start, time: 2.7, z: 0, distance: 4 };
  actor.plan({ keys: [start, end], events: [] }, { bowler: true, batterDeflection: true });
  const ball = new Vector3(0.3, 0.036, 20);
  const feet = [left, right].map((joint) => ({
    joint,
    previous: new Vector3(),
    lifted: false,
    planted: 0,
    longestPlant: 0,
  }));
  const current = new Vector3();
  for (let i = 0; i <= 180; i++) {
    actor.sample(start.time + i / 120, ball);
    for (const foot of feet) {
      foot.joint.getWorldPosition(current);
      if (current.y > 0.16) foot.lifted = true;
      foot.planted = current.distanceTo(foot.previous) < 0.002 ? foot.planted + 1 : 0;
      foot.longestPlant = Math.max(foot.longestPlant, foot.planted);
      foot.previous.copy(current);
    }
  }
  expect(character.root.position.z).toBeCloseTo(1);
  for (const foot of feet) {
    expect(foot.lifted).toBe(true);
    expect(foot.longestPlant).toBeGreaterThanOrEqual(5);
  }
});

test('boot sizing follows roster stature and stays stable under animated foot scaling', async () => {
  const rig = rigs[2];
  if (!rig) throw new Error('Missing 2027 rig');
  const character = asCharacter(clone(rig));
  character.setStature(1.64);
  const foot = character.root.getObjectByName('foot_l');
  if (!foot) throw new Error('Missing boot socket');
  const pitch = new Group();
  pitch.add(character.root);
  const asset = await load('equipment/cricket-boots.glb');
  const draw = createPracticeBoots(asset.scene, pitch, [character.root], false);
  const boots = pitch.children.find((node) => node instanceof InstancedMesh);
  if (!boots) throw new Error('Missing boot draw batch');
  const instance = new Matrix4();
  draw();
  boots.getMatrixAt(0, instance);
  const baseline = new Vector3().setFromMatrixScale(instance);
  foot.scale.set(1.45, 0.8, 1.3);
  pitch.rotation.y = Math.PI;
  draw();
  boots.getMatrixAt(0, instance);
  expect(new Vector3().setFromMatrixScale(instance).distanceTo(baseline)).toBeLessThan(0.00001);
  pitch.updateMatrixWorld(true);
  draw(true);
  const rendered = new Matrix4();
  boots.getMatrixAt(0, rendered);
  expect(rendered.elements).toEqual(instance.elements);
  character.root.scale.x *= -1;
  pitch.updateMatrixWorld(true);
  const determinant = vi.spyOn(Matrix4.prototype, 'determinant');
  try {
    draw(true);
    expect(determinant).not.toHaveBeenCalled();
  } finally {
    determinant.mockRestore();
  }
  boots.getMatrixAt(0, rendered);
  expect(rendered.determinant()).toBeGreaterThan(0);
  expect(new Vector3().setFromMatrixScale(rendered).distanceTo(baseline)).toBeLessThan(0.00001);
  expect(rendered.elements[12]).toBeCloseTo(-instance.elements[12]!, 5);
});

test('the sim respects either requested return end and preserves automatic fielding', () => {
  const destination = (end?: 'striker' | 'bowler') =>
    fieldFixture('chase', 1, end).play?.events.find((event) => event.type === 'throw')?.to;
  expect(destination()).toBe('striker');
  expect(destination('striker')).toBe('striker');
  expect(destination('bowler')).toBe('bowler');
});

test('the diving stop, catch behind and stumping play their matching authored markers', () => {
  const rig = rigs[1];
  if (!rig) throw new Error('Missing 2027 fielding rig');
  const cases = [
    ['dive', 'gather', /^Field_Dive_/],
    ['caught-behind', 'catch', /^Keeper_/],
    ['stumping', 'stump', /^Keeper_Stumping$/],
  ] as const;
  for (const [fixture, kind, animation] of cases) {
    const { field, wicket } = fieldFixture(fixture, 1);
    const keeper = fixture !== 'dive';
    const track = field.track.get(keeper ? field.keeper : 0);
    const contact = track?.events.find((event) => event.kind === kind);
    if (!contact) throw new Error(`Missing ${fixture} contact`);
    const actor = createFielder(asCharacter(clone(rig)), clips, keeper);
    actor.plan(track);
    const ball = new Vector3(contact.ball.x, contact.ball.y, contact.ball.z);
    actor.sample(contact.time, ball);
    expect(actor.actionName).toMatch(animation);
    expect(actor.contactError(ball)).toBeLessThan(0.05);
    if (fixture === 'stumping') expect(wicket?.t).toBe(contact.time);
  }
});

test('a close fielder lowers into a ready stance as the bowler releases', () => {
  const rig = rigs[0];
  if (!rig) throw new Error('Missing fielder rig');
  const character = asCharacter(clone(rig));
  const fielder = createFielder(character, clips, false, true, 3);
  const hips = character.root.getObjectByName('pelvis');
  if (!hips) throw new Error('Missing fielder pelvis');
  const ball = new Vector3(0, 0, PITCH.length);
  fielder.plan({
    keys: [{ time: 0, x: 4, z: PITCH.length, dx: -1, dz: 0, speed: 0, distance: 0 }],
    events: [],
  });
  fielder.sample(-1, ball);
  const standing = hips.getWorldPosition(new Vector3()).y;
  fielder.sample(0, ball);
  expect(standing - hips.getWorldPosition(new Vector3()).y).toBeGreaterThan(0.05);
  expect(character.root.position.toArray()).toEqual([4, 0, PITCH.length]);
});

test('a replacement keeper pushes off in both directions and still takes the ball on replay', async () => {
  const pack = (await load(CLUB_MOTION)).animations;
  const library = new Map(clips);
  const rig = asCharacter(clone(rigs[1]!)),
    actor = createFielder(rig, library, false);
  const movement = (await load(FIRST_BALL_CLIPS.running)).animations;
  const foot = (s: string) =>
    rig.root.getObjectByName('foot_' + s)!.getWorldPosition(new Vector3());
  const key = { time: 0, x: 0, z: 21.4, dx: 0, dz: -1, speed: 0, distance: 0 };
  for (const n of [...CLUB_KEEPING, 'Keeper_Take_Wide']) {
    const base = clips.get(n) ?? movement.find((c) => c.name === clubBase(n))!;
    library.set(n, capturedTake(base, pack, n));
  }
  for (const x of [-0.65, 0.65]) {
    const ball = new Vector3(x, 0.86, 20.7);
    actor.plan(
      { keys: [key], events: [{ ...key, time: 1, kind: 'take', ball, aim: undefined }] },
      { keeping: true },
    );
    actor.sample(0.61, ball);
    const raised = foot(x < 0 ? 'l' : 'r');
    expect(raised.y).toBeGreaterThan(foot(x < 0 ? 'r' : 'l').y + 0.05);
    actor.sample(1, ball);
    expect(actor.contactError(ball)).toBeLessThan(0.05);
    actor.sample(0.61, ball);
    expect(foot(x < 0 ? 'l' : 'r').distanceTo(raised)).toBeLessThan(0.00001);
  }
});

test('the keeper and bowler rise into distinct calls and restore the whole pose on a seek', async () => {
  const pack = (await load(CLUB_MOTION)).animations;
  const reactions = createPlayerReactions(
    [],
    new Map(CLUB_REACTIONS.map((n) => [n, capturedTake(clips.get(clubBase(n))!, pack, n)])),
  );
  const profile = {
    ...playerAppearance({ team: 'India', gender: 'male', number: 8 }),
    manner: 2,
    reactionSpeed: 1,
  };
  for (const keeper of [true, false]) {
    const character = asCharacter(clone(rigs[2]!)),
      actor = createFielder(character, clips, keeper);
    actor.plan({
      keys: [{ time: 0, x: 0, z: 0, speed: 0, distance: 0, dx: 0, dz: 1 }],
      events: [],
    });
    actor.sample(1.6, new Vector3(0, 1, 4));
    const pose = () =>
      ['hand_l', 'Head', 'calf_r', 'pelvis'].map((n) =>
        character.root.getObjectByName(n)!.getWorldPosition(new Vector3()),
      );
    const base = pose();
    for (const appeal of [true, false]) {
      const action = reactions.sample(character.root, profile, 'fielder', !appeal, 0.72, true, {
        keeper,
        appeal,
      });
      expect(action).toBe(
        appeal
          ? keeper
            ? 'Keeper_Appeal'
            : 'Bowling_Appeal'
          : keeper
            ? 'Keeper_Celebration'
            : 'Player_Celebration',
      );
      pose().forEach((v, i) => expect(v.distanceTo(base[i]!)).toBeGreaterThan(0.01));
      reactions.clear();
      expect(pose()).toEqual(base);
      const ankle = character.root.getObjectByName('foot_l')!;
      const plant = ankle.getWorldPosition(new Vector3());
      let last = base[0]!,
        peak = 0;
      for (let tick = 0; tick < 110; tick++) {
        reactions.sample(character.root, profile, 'fielder', !appeal, tick / 60, true, {
          keeper,
          appeal,
        });
        const hand = pose()[0]!;
        peak = Math.max(peak, hand.y);
        expect(last.distanceTo(hand)).toBeLessThan(0.2);
        expect(ankle.getWorldPosition(new Vector3()).distanceTo(plant)).toBeLessThan(0.02);
        last = hand;
        reactions.clear();
      }
      expect(peak).toBeGreaterThan(1.25);
    }
  }
});
