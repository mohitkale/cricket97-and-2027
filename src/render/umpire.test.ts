import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';
import type { UmpireSignal } from '../game/umpire-signals';
import { asCharacter } from './character';
import { CLUB_MOTION, CLUB_SIGNALS, capturedTake } from './club-motion';
import { createUmpire } from './umpire';

async function checkCalls(tracked: boolean) {
  const loader = new GLTFLoader();
  const load = async (file: string) => {
    const bytes = await readFile('assets/src/' + file + '.glb');
    return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  };
  const [body, ...files] = await Promise.all([
    load('characters/base-body'),
    load('clips/ual1-candidates'),
    load('clips/match-attention'),
    load('clips/over-officials'),
  ] as const);
  const clips = new Map(files.flatMap((file) => file.animations).map((clip) => [clip.name, clip]));
  const umpire = createUmpire(asCharacter(body.scene), clips, 'bowler', 'Umpire_Attention');
  if (tracked) {
    const file = await readFile('public/assets/' + CLUB_MOTION);
    const pack = (
      await loader.setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(file).buffer, '')
    ).animations;
    umpire.installCalls(
      new Map(
        Object.values(CLUB_SIGNALS).map((name) => [name, capturedTake(clips.get(name)!, pack)]),
      ),
    );
  }
  const plan: UmpireSignal[] = [
    { signal: 'out', official: 'bowler', start: 1, end: 2.15, text: 'Out' },
  ];
  const hand = (time: number, side = 'r') => {
    umpire.sample(time, plan);
    return body.scene.getObjectByName('hand_' + side)!.getWorldPosition(new Vector3());
  };
  expect(hand(0).distanceTo(hand(0.6))).toBeGreaterThan(0.002);
  for (const signal of [
    'out',
    'four',
    'six',
    'wide',
    'no-ball',
    'bye',
    'dead-ball',
    'leg-bye',
  ] as const) {
    plan[0]!.signal = signal;
    expect(hand(0.999).distanceTo(hand(1.001))).toBeLessThan(0.005);
    const peak = hand(1.575);
    const other = hand(1.575, 'l');
    if (signal === 'out' || signal === 'six') {
      expect(
        body.scene.getObjectByName('index_04_leaf_r')!.getWorldPosition(new Vector3()).y,
      ).toBeGreaterThan(2);
      expect(peak.y).toBeGreaterThan(1.82);
    }
    if (signal === 'out') {
      const tip = body.scene.getObjectByName('index_04_leaf_r')!.getWorldPosition(new Vector3());
      const knuckle = body.scene.getObjectByName('index_01_r')!.getWorldPosition(new Vector3());
      expect(tip.sub(knuckle).normalize().y).toBeGreaterThan(0.96);
    }
    if (signal === 'out' || signal === 'four') expect(other.y).toBeLessThan(1.05);
    if (signal === 'leg-bye') {
      const knee = body.scene.getObjectByName('calf_l')!.getWorldPosition(new Vector3());
      const palm = body.scene.getObjectByName('middle_01_l')!.getWorldPosition(new Vector3());
      expect(palm.x - knee.x).toBeGreaterThan(0.03);
      expect(palm.distanceTo(knee)).toBeLessThan(0.135);
    }
    if (signal === 'four') {
      const joint = (name: string) =>
        body.scene.worldToLocal(body.scene.getObjectByName(name)!.getWorldPosition(new Vector3()));
      let inward = -Infinity;
      let outward = Infinity;
      for (let frame = 12; frame <= 57; frame++) {
        umpire.sample(1 + frame / 60, plan);
        const wrist = joint('hand_r');
        const tip = joint('middle_04_leaf_r');
        inward = Math.max(inward, tip.x);
        outward = Math.min(outward, tip.x);
        if (wrist.x > -0.16) {
          expect(joint('lowerarm_r').x).toBeLessThan(-0.18);
          expect(wrist.z).toBeGreaterThan(0.21);
          expect(tip.z).toBeGreaterThan(0.25);
        }
      }
      expect(inward).toBeGreaterThan(0.05);
      expect(outward).toBeLessThan(-0.42);
    }
    if (signal === 'six') expect(other.y).toBeGreaterThan(1.7);
    if (signal === 'wide') expect(other.x - peak.x).toBeGreaterThan(1.1);
    expect(hand(2.149).distanceTo(hand(2.151))).toBeLessThan(0.005);
    expect(hand(1.575).distanceTo(peak)).toBeLessThan(0.00001);
  }
}

test.each([false, true])(
  'officials breathe, blend both edges of a call and repeat it on a seek (tracked %s)',
  checkCalls,
);
