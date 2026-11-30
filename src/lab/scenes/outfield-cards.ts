import {
  AmbientLight,
  AnimationMixer,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, type LineupPlayer, makeJersey } from '../../editions/2027/lineup-kit';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { loadClips } from '../../render/assets';
import { asCharacter } from '../../render/character';
import type { LabSceneFactory } from '../scene';

export const outfieldCards: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(48, 96, false);
  stage.append(renderer.domElement);
  const [bodies, standing, moving] = await Promise.all([
    loadPlayerBodies(),
    loadClips('clips/ual1-candidates.glb'),
    loadClips('clips/ual1-fielding.glb'),
  ]);
  const idle = standing.find(({ name }) => name === 'Idle_Loop');
  const jog = moving.find(({ name }) => name === 'Jog_Fwd_Loop');
  if (!idle || !jog) throw new Error('Missing authored outfield card poses');
  const scene = new Scene();
  const key = new DirectionalLight('#ffffff', 1.8);
  key.position.set(2, 4, 5);
  scene.add(new AmbientLight('#ffffff', 2), key);
  const camera = new OrthographicCamera(-0.6, 0.6, 1.06, -1.06, 0.01, 12);
  camera.position.set(0, 1.01, 5);
  camera.lookAt(0, 1.01, 0);
  const atlas = createJerseyAtlas(2);
  const models = (['male', 'female'] as const).map((gender, slot) => {
    const character = asCharacter(clone(bodies[gender]));
    const player: LineupPlayer = {
      name: '',
      number: 0,
      gender,
      team: '',
      color: 0x00c600,
      accent: 0x00c600,
      trousers: 0x00c600,
    };
    makeJersey(character.root, atlas, slot)(player);
    scene.add(character.root);
    const mixer = new AnimationMixer(character.root);
    return {
      root: character.root,
      mixer,
      actions: [mixer.clipAction(idle), mixer.clipAction(jog)],
    };
  });
  return {
    duration: 23,
    renderAt(t) {
      const frame = Math.min(23, Math.max(0, Math.round(t)));
      const row = Math.floor(frame / 4);
      const pose = row % 3;
      models.forEach(({ root, mixer, actions }, gender) => {
        root.visible = gender === Math.floor(row / 3);
        if (!root.visible) return;
        root.rotation.y = (-(frame % 4) * Math.PI) / 2;
        mixer.stopAllAction();
        const action = actions[pose === 0 ? 0 : 1];
        action?.play();
        mixer.setTime(pose === 2 ? jog.duration * 0.28 : 0);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
      atlas.texture.dispose();
    },
  };
};
