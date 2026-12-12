import {
  AmbientLight,
  AnimationMixer,
  Color,
  DirectionalLight,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadClips } from '../../render/assets';
import { asCharacter } from '../../render/character';
import { FIRST_BALL_CLIPS } from '../../render/first-ball-assets';
import { createJerseyAtlas, LINEUP_SIZE, type LineupPlayer, makeJersey } from './lineup-kit';
import { fitOutfieldBody, playerMorph } from './player-appearance';
import { loadPlayerBodies } from './player-bodies';
import { portraitBlink } from './player-reactions';

const nightBackground = new Color('#182739');
const dayBackground = new Color('#3a5364');

/** A broadcast introduction for the starting batters and bowler, on the match renderer. */
export async function loadOpeningLineup() {
  const [bodies, clips, takes, gestures] = await Promise.all([
    loadPlayerBodies(),
    loadClips(FIRST_BALL_CLIPS.idle),
    loadClips(FIRST_BALL_CLIPS.attention),
    loadClips(FIRST_BALL_CLIPS.reactions),
  ]);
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
  const ambient = new AmbientLight('#eaf2ff', 1.2);
  const key = new DirectionalLight('#fff0df', 2.3);
  const rim = new DirectionalLight('#c9e4ff', 1.5);
  key.position.set(2.5, 3.6, 4);
  rim.position.set(-2.9, 1.9, -3.5);
  scene.add(ambient, key, rim);

  const players = Array.from({ length: LINEUP_SIZE }, (_, slot) => {
    const build = (body: Object3D) => {
      const character = asCharacter(clone(body));
      const { root } = character;
      root.position.x = (slot - 1) * 0.66;
      root.visible = false;
      scene.add(root);
      const mixer = new AnimationMixer(root);
      const posture = [0.62, 0.94, 0.78][slot]!;
      if (slot === 2) mixer.clipAction(nod).setEffectiveWeight(0.68).play();
      mixer.clipAction(ready).setEffectiveWeight(posture).play();
      mixer
        .clipAction(idle)
        .setEffectiveWeight(1 - posture)
        .play();
      return { character, root, mixer, dress: makeJersey(root, atlas, slot) };
    };
    return { male: build(bodies.male), female: build(bodies.female) };
  });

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
      ambient.intensity = night ? 1.2 : 1.55;
      const turn = Math.min(1, Math.max(0, (time - 1.05) / 1.4));
      const angle = still ? 0 : turn * turn * (3 - 2 * turn) * 0.36;
      const height = solo ? Math.max(0.57, 0.46 / aspect) : Math.max(1.13, 2.08 / aspect);
      const centreX = solo?.position.x ?? 0;
      const targetY = solo ? 1.62 * solo.scale.y : 1.37;
      camera.aspect = aspect;
      camera.position.set(centreX, targetY + 0.08, height / (2 * Math.tan(Math.PI / 12)));
      camera.lookAt(centreX, targetY, 0);
      camera.updateProjectionMatrix();
      players.forEach((options, slot) => {
        const { root, mixer } = options.female.root.visible ? options.female : options.male;
        if (!root.visible) return;
        root.rotation.y = angle - (slot - 1) * 0.19;
        mixer.setTime(still ? 0 : time + slot * 0.29);
        playerMorph(root, 'Blink', still ? 0 : portraitBlink(time - slot * 0.57));
      });
      renderer.render(scene, camera);
    },
  };
}
