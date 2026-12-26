import {
  AmbientLight,
  type AnimationClip,
  AnimationMixer,
  Color,
  DirectionalLight,
  MathUtils,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadClips } from '../../render/assets';
import { asCharacter } from '../../render/character';
import { capturedTake } from '../../render/club-motion';
import { createContactShadows } from '../../render/contact-shadows';
import { ENTRANCE_FILE, FIRST_BALL_CLIPS } from '../../render/first-ball-assets';
import { createJerseyAtlas, LINEUP_SIZE, type LineupPlayer, makeJersey } from './lineup-kit';
import { fitOutfieldBody, playerMorph } from './player-appearance';
import { loadPlayerBodies } from './player-bodies';
import { portraitBlink } from './player-reactions';

const nightBackground = new Color('#143146');
const dayBackground = new Color('#214456');

/** A broadcast introduction for the starting batters and bowler, on the match renderer. */
export async function loadOpeningLineup(locomotion?: Promise<AnimationClip[]>) {
  const [bodies, clips, takes, gestures, steps, entry] = await Promise.all([
    loadPlayerBodies(),
    loadClips(FIRST_BALL_CLIPS.idle),
    loadClips(FIRST_BALL_CLIPS.attention),
    loadClips(FIRST_BALL_CLIPS.reactions),
    locomotion,
    locomotion && loadClips(ENTRANCE_FILE).catch(() => undefined),
  ]);
  const walk = steps?.find((c) => c.name === 'Walk_Loop');
  const arrival = walk && entry?.length ? capturedTake(walk, entry, 'Walk_In') : undefined;
  const idle = clips.find((clip) => clip.name === 'Idle_Loop');
  const ready = takes.find((clip) => clip.name === 'Match_Attention');
  const nod = gestures.find((clip) => clip.name === 'Yes')?.clone();
  if (!idle || !ready || !nod) throw new Error('Missing lineup pose');

  // Keep the bowler's acknowledgement above the collar, with the same relaxed
  // hand placement as the batters. Leave the match's full gesture untouched.
  nod.tracks = nod.tracks.filter((track) => /^(Head|neck_01)\./.test(track.name));

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.05, 20);
  const atlas = createJerseyAtlas();
  // Keep the face key warm and bring the opposite shoulder out of the
  // background with the existing back light. No extra shadow map.
  const ambient = new AmbientLight('#eaf2ff');
  const key = new DirectionalLight('#fff1df', 2.72);
  const rim = new DirectionalLight('#bbddff', 3.15);
  key.position.set(3.5, 3.8, 4);
  rim.position.set(-3.5, 3.4, -2.9);
  scene.add(ambient, key, rim);

  const players = Array.from({ length: LINEUP_SIZE }, (_, slot) => {
    const build = (body: Object3D) => {
      const character = asCharacter(clone(body));
      const { root } = character;
      root.position.x = (slot - 1) * 0.73;
      root.visible = false;
      scene.add(root);
      const mixer = new AnimationMixer(root);
      const posture = [0.62, 0.94, 0.78][slot]!;
      const nodding = slot === 2 && mixer.clipAction(nod).setEffectiveWeight(0.68).play();
      const stop = mixer.clipAction(ready).play(),
        wait = mixer.clipAction(idle).play();
      const entry = arrival && mixer.clipAction(arrival).play();
      function sample(time: number, still: boolean) {
        const age = Math.max(0, time * (0.96 + slot * 0.05));
        const moving = entry && !still ? 1 - MathUtils.smoothstep(age, 0.68, 1.06) : 0;
        stop.setEffectiveWeight(posture * (1 - moving));
        wait.setEffectiveWeight((1 - posture) * (1 - moving));
        wait.time = still ? 0 : (time + slot * 0.29) % wait.getClip().duration;
        if (nodding) {
          nodding.time = still ? 0 : (time + slot * 0.29) % nodding.getClip().duration;
          nodding.setEffectiveWeight(0.68 * (1 - moving));
        }
        if (entry) {
          const phase = Math.min(1, age);
          entry.setEffectiveWeight(moving);
          entry.time = ((phase + slot * 0.31) % 1) * entry.getClip().duration;
          root.position.z = still ? 0 : (phase - 1) * 1.3 * root.scale.z;
        }
        mixer.update(0);
      }
      return { character, root, sample, dress: makeJersey(root, atlas, slot) };
    };
    return { male: build(bodies.male), female: build(bodies.female) };
  });

  const shadows = createContactShadows(
    players.flatMap((p) => [p.male, p.female]),
    0.55,
  );
  scene.add(shadows.mesh);
  let solo: Object3D | undefined;
  return {
    setPlayers(lineup: readonly (LineupPlayer | undefined)[]): void {
      atlas.write(lineup);
      solo = undefined;
      const single = lineup.filter(Boolean).length === 1;
      players.forEach((options, slot) => {
        options.male.root.visible = false;
        options.female.root.visible = false;
        const player = lineup[slot];
        if (player) {
          const actor = options[player.gender];
          fitOutfieldBody(actor.character, player);
          actor.dress(player);
          actor.root.visible = true;
          if (single) solo = actor.root;
        }
      });
    },

    render(
      renderer: WebGLRenderer,
      aspect: number,
      time: number,
      night: boolean,
      still: boolean,
    ): void {
      scene.background = night ? nightBackground : dayBackground;
      ambient.intensity = night ? 0.82 : 1.02;
      const turn = Math.min(1, Math.max(0, (time - 1.05) / 1.4));
      const angle = still ? 0 : turn * turn * (3 - 2 * turn) * 0.36;
      const reveal = arrival && !still ? 1 - MathUtils.smoothstep(time, 0.4, 1.28) : 0;
      const height = solo ? Math.max(0.57, 0.46 / aspect) : Math.max(1.23, 2.24 / aspect);
      const centreX = solo?.position.x ?? 0;
      const targetY = MathUtils.lerp(solo ? 1.62 * solo.scale.y : 1.37, 1.02, reveal);
      camera.aspect = aspect;
      camera.position.set(
        centreX,
        targetY + 0.08,
        MathUtils.lerp(height, Math.max(1.95, height), reveal) / (2 * Math.tan(Math.PI / 12)),
      );
      camera.lookAt(centreX, targetY, 0);
      camera.updateProjectionMatrix();
      players.forEach((options, slot) => {
        const { root, sample } = options.female.root.visible ? options.female : options.male;
        if (!root.visible) return;
        root.rotation.y = angle - (slot - 1) * 0.19 * (1 - reveal);
        sample(time, still);
        playerMorph(root, 'Blink', still ? 0 : portraitBlink(time - slot * 0.57));
      });
      shadows.update();
      renderer.render(scene, camera);
    },
  };
}
