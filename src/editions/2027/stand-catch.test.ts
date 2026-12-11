import { readFile } from 'node:fs/promises';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { expect, test } from 'vitest';
import { FIELDER_BALL_ON_PALM } from '../../anim/skeleton';
import { stadiumSeats } from '../../game/stadium-seating';
import { asCharacter } from '../../render/character';
import { PITCH, SIM_DT } from '../../sim/units';
import { createStandFans, FAN_CONTACT, standCatch } from './stand-catch';

const seats = stadiumSeats('stadium', true);
const centre = PITCH.length / 2;
const angle = seats[3]!;
const tail = Array.from({ length: 65 }, (_, index) => {
  const radius = 65 + 19 * index * SIM_DT;
  return {
    pos: {
      x: radius * Math.sin(angle),
      y: 6.6 - 12 * index * SIM_DT,
      z: centre + radius * Math.cos(angle),
    },
    spin: { x: 0, y: 0, z: 0 },
    bounces: 1,
    time: index * SIM_DT,
  };
});

test('a descending six reaches an occupied row from either bowling end', () => {
  const front = standCatch(tail, seats, false)!;
  const back = standCatch(tail, seats, true)!;
  expect(front.from.time).toBeGreaterThan(0);
  expect(front.from.pos.y).toBeGreaterThan(front.root.y + 1.65);
  expect(back.point.z).toBeLessThan(0);
  expect(back.point.x).toBeLessThan(0);
  expect(back.root.distanceTo(front.root)).toBeLessThan(0.4);
  expect(standCatch(tail, stadiumSeats('coastal', true), false)).toBeUndefined();
  expect(standCatch(tail, stadiumSeats('coastal', true), true)).toBeDefined();
  expect(
    standCatch(
      tail.map((frame) => ({ ...frame, pos: { ...frame.pos, y: frame.pos.y + 7 } })),
      seats,
      false,
    ),
  ).toBeUndefined();
  expect(
    standCatch(
      tail.map((frame, i) => ({ ...frame, bounces: i < 10 ? 1 : 2 })),
      seats,
      false,
    ),
  ).toBeUndefined();
});

test('the ball meets the palms without a jump, follows the take and repeats on seek', async () => {
  const loader = new GLTFLoader();
  const load = async (file: string) =>
    loader.parseAsync(Uint8Array.from(await readFile('assets/src/' + file + '.glb')).buffer, '');
  const [body, field, calls] = await Promise.all([
    load('characters/base-body'),
    load('clips/over-field-actions'),
    load('clips/over-officials'),
  ]);
  const clips = new Map(
    [...field.animations, ...calls.animations].map((clip) => [clip.name, clip]),
  );
  const fans = createStandFans(new Group(), clips, () => asCharacter(clone(body.scene)));
  const camera = new PerspectiveCamera();
  const play = standCatch(tail, seats, false)!;
  const sample = (age: number) => {
    const ball = new Vector3();
    fans.sample(play, age, camera, ball);
    return ball;
  };
  expect(sample(0).distanceTo(play.from.pos)).toBeLessThan(0.0001);
  const approaching = sample(FAN_CONTACT - 0.0001);
  const hit = sample(FAN_CONTACT);
  expect(hit.distanceTo(approaching)).toBeLessThan(0.001);
  const held = sample(1.22);
  expect(held.y).toBeLessThan(hit.y - 0.25);
  const [x, y, z] = FIELDER_BALL_ON_PALM;
  const palm = (side: string, offset: number) =>
    fans.group.children[0]!.getObjectByName('socket_glove_' + side)!.localToWorld(
      new Vector3(offset, y, z),
    );
  expect(held.distanceTo(palm('l', -x).lerp(palm('r', x), 0.5))).toBeLessThan(0.037);
  expect(sample(FAN_CONTACT).distanceTo(hit)).toBeLessThan(0.00001);
});
