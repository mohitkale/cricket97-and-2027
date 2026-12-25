import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import { runFrameAt } from '../game/field-trace';
import { fieldFixture, runningFixture } from '../lab/field-fixtures';
import { BAT_REACH, CREASE } from '../sim/agents/running';
import { asCharacter } from './character';
import { CLUB_MOTION, CLUB_RUNNING, capturedTake } from './club-motion';
import { createRunningBatter } from './running-batter';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = async (path: string) => {
  const bytes = await readFile(new URL(`../../public/assets/${path}`, import.meta.url));
  return loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
};

test.each([
  [false, false],
  [false, true],
  [true, false],
  [true, true],
] as const)(
  'the rendered bat agrees with the sim at a safe or short return (short %s, tracked %s)',
  async (short, tracked) => {
    const { field, play } = runningFixture(short);
    const wicket = field.wicket;
    if (!wicket) throw new Error('Missing replay wicket');
    const frame = runFrameAt(field.running, wicket.time).current;
    if (!frame) throw new Error('Missing replay runner');
    const slot = frame.batters[0].goal === wicket.end ? 0 : 1;
    const [body, bat, clips] = await Promise.all([
      load('characters/base-body.glb'),
      load('equipment/bat.glb'),
      load('clips/over-movement.glb'),
    ]);
    const actor = createRunningBatter(asCharacter(body.scene), bat.scene, clips.animations, slot);
    if (tracked) {
      const pack = (await load(CLUB_MOTION)).animations;
      actor.installRunning(
        new Map(
          CLUB_RUNNING.map((name) => [
            name,
            capturedTake(clips.animations.find((clip) => clip.name === name)!, pack),
          ]),
        ),
      );
    }
    actor.sample(wicket.time, field.running);
    const direction = wicket.end === 'striker' ? 1 : -1;
    const toe = actor.toe(new Vector3());
    const distance = (toe.z - CREASE[wicket.end]) * direction;
    expect(wicket.out).toBe(short);
    expect(play?.dismissal?.kind === 'run-out').toBe(short);
    expect(distance >= 0 && toe.y < 0.04).toBe(!short);
    expect(toe.z).toBeCloseTo(frame.batters[slot].z + direction * BAT_REACH, 1);
  },
);

test('a tracked sprint keeps each supporting foot planted and repeats after two steps', async () => {
  const [body, bat, clips, pack] = await Promise.all([
    load('characters/base-body.glb'),
    load('equipment/bat.glb'),
    load('clips/over-movement.glb'),
    load(CLUB_MOTION),
  ]);
  const actor = createRunningBatter(asCharacter(body.scene), bat.scene, clips.animations, 0);
  actor.installRunning(
    new Map(
      CLUB_RUNNING.map((name) => [
        name,
        capturedTake(clips.animations.find((c) => c.name === name)!, pack.animations),
      ]),
    ),
  );
  const frame = runningFixture(false).field.running[0]!;
  const stride = actor.root.scale.z;
  function foot(offset: number, side: string) {
    const distance = offset * stride;
    const runner = frame.batters[0];
    Object.assign(runner, { travelled: distance, z: 12 - distance, v: -7, goal: 'bowler' });
    actor.sample(frame.time, [frame]);
    return actor.root.getObjectByName('foot_' + side)!.getWorldPosition(new Vector3());
  }
  for (const [side, start] of [
    ['l', 0],
    ['r', 1.7],
  ] as const) {
    const plant = foot(start + 0.09, side);
    expect(plant.y).toBeLessThan(0.12);
    for (let i = 1; i <= 6; i++)
      expect(foot(start + 0.09 + i * 0.04, side).distanceTo(plant)).toBeLessThan(0.04);
    expect(foot(start + 1.5, side).y).toBeGreaterThan(plant.y + 0.06);
    const repeat = foot(start + 3.49, side);
    expect(repeat.z).toBeCloseTo(plant.z - 3.4 * stride, 4);
    expect(repeat.y).toBeCloseTo(plant.y, 4);
  }
});

test('manual running waits for the call and a cancel returns without a run', () => {
  const idle = fieldFixture('dive', 1, undefined, { automatic: false, commands: [] });
  expect(idle.play?.runs).toBe(0);
  expect(idle.field.running.some((frame) => frame.active)).toBe(false);
  const canceled = fieldFixture('dive', 1, undefined, {
    automatic: false,
    commands: [
      { time: 0, action: 'run' },
      { time: 0.45, action: 'cancel' },
    ],
  });
  expect(canceled.field.running.some((frame) => frame.returning)).toBe(true);
  expect(canceled.play?.runs).toBe(0);
  expect(canceled.play?.dismissal).toBeNull();
});

test('the non-striker holds the last sim position and faces the pitch during the result', async () => {
  const frame = runningFixture(false).field.running.find(({ batters }) => batters[1].v < -0.35);
  if (!frame) throw new Error('Missing non-striker in motion');
  const [body, bat, clips] = await Promise.all([
    load('characters/base-body.glb'),
    load('equipment/bat.glb'),
    load('clips/over-movement.glb'),
  ]);
  const actor = createRunningBatter(asCharacter(body.scene), bat.scene, clips.animations, 1);
  const mark = { x: 1.45, z: CREASE.bowler - 0.24 };
  actor.sample(frame.time + 0.5, [frame], mark, true);
  expect(actor.root.rotation.y).toBeCloseTo(-0.2);
  const hips = actor.root.getObjectByName('pelvis');
  const position = hips?.getWorldPosition(new Vector3());
  expect(position?.x).toBeCloseTo(mark.x);
  expect(position?.z).toBeCloseTo(frame.batters[1].z);
});

test('the waiting partner shifts weight at the mark and replays the same pose on seek', async () => {
  const [body, bat, clips, idle] = await Promise.all([
    load('characters/base-body.glb'),
    load('equipment/bat.glb'),
    load('clips/over-movement.glb'),
    load('clips/ual1-candidates.glb'),
  ]);
  const actor = createRunningBatter(
    asCharacter(body.scene),
    bat.scene,
    clips.animations,
    1,
    idle.animations.find(({ name }) => name === 'Idle_Loop'),
    true,
  );
  const mark = { x: 1.45, z: CREASE.bowler - 0.24 };
  const hand = actor.root.getObjectByName('hand_l');
  if (!hand) throw new Error('Missing runner hand');
  const sample = (time: number) => {
    actor.sample(time, [], mark);
    const toe = actor.toe(new Vector3());
    expect(toe.y).toBeGreaterThan(0);
    expect(toe.y).toBeLessThan(0.24);
    expect(Math.abs(toe.x - mark.x)).toBeGreaterThan(0.22);
    return hand.getWorldPosition(new Vector3());
  };
  const first = sample(-1.6);
  expect(first.distanceTo(sample(-0.8))).toBeGreaterThan(0.001);
  expect(first.distanceTo(sample(-1.6))).toBeLessThan(1e-6);
  actor.setHand('left');
  sample(0.43);
});
