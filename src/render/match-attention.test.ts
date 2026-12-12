import { readFile } from 'node:fs/promises';
import { AnimationMixer, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test } from 'vitest';

test.each(['Match_Attention', 'Umpire_Attention'])(
  '%s keeps the knees straight and palms inward',
  async (name) => {
    const loader = new GLTFLoader();
    const load = async (file: string) =>
      loader.parseAsync(Uint8Array.from(await readFile(`assets/src/${file}`)).buffer, '');
    const [{ scene }, { animations }] = await Promise.all([
      load('characters/base-body.glb'),
      load('clips/match-attention.glb'),
    ]);
    const attention = animations.find((clip) => clip.name === name);
    if (!attention) throw new Error('Missing attention pose');
    const joint = (name: string) => {
      const bone = scene.getObjectByName(name);
      if (!bone) throw new Error(`Missing ${name}`);
      return bone;
    };
    const hands = (['l', 'r'] as const).map((side) => {
      const hand = joint(`hand_${side}`);
      const palm = new Vector3(0, -1, 0).applyQuaternion(
        hand.getWorldQuaternion(new Quaternion()).invert(),
      );
      return { side, hand, palm };
    });
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(attention).play();
    mixer.setTime(0.4);
    for (const { side, hand, palm } of hands) {
      const thigh = joint(`thigh_${side}`).getWorldPosition(new Vector3());
      const knee = joint(`calf_${side}`).getWorldPosition(new Vector3());
      const ankle = joint(`foot_${side}`).getWorldPosition(new Vector3());
      expect(thigh.sub(knee).normalize().dot(knee.sub(ankle).normalize())).toBeGreaterThan(0.99);
      palm.applyQuaternion(hand.getWorldQuaternion(new Quaternion()));
      expect(palm.x * (side === 'l' ? -1 : 1)).toBeGreaterThan(0.9);
      const elbow = joint(`lowerarm_${side}`).getWorldPosition(new Vector3());
      expect(Math.abs(elbow.x)).toBeGreaterThan(0.21);
      const wrist = hand.getWorldPosition(new Vector3());
      expect(Math.abs(wrist.x)).toBeGreaterThan(0.22);
      if (name === 'Umpire_Attention') {
        expect(Math.abs(wrist.x)).toBeCloseTo(0.214, 1);
        expect(wrist.y).toBeLessThan(0.98);
        expect(Math.abs(wrist.z)).toBeLessThan(0.045);
        const fingers = joint(`middle_01_${side}`).getWorldPosition(new Vector3());
        expect(fingers.sub(wrist).normalize().y).toBeLessThan(-0.97);
      }
    }
  },
);
