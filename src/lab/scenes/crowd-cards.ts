import {
  AmbientLight,
  AnimationMixer,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { loadClips } from '../../render/assets';
import { asCharacter } from '../../render/character';
import type { LabSceneFactory } from '../scene';

export const crowdCards: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(64, 96, false);
  stage.append(renderer.domElement);
  const scene = new Scene();
  const light = new DirectionalLight('#ffffff', 2);
  light.position.set(2, 3, 5);
  scene.add(light, new AmbientLight('#ffffff', 2.1));
  const camera = new OrthographicCamera(-0.87, 0.87, 1.3, -1.3, 0.025, 12);
  camera.position.set(0, 1.24, 5);
  camera.lookAt(0, 1.24, 0);
  const [bodies, idle, reception, officials] = await Promise.all([
    loadPlayerBodies(),
    loadClips('clips/ual1-fielding.glb'),
    loadClips('clips/keeper-regulation-take.glb'),
    loadClips('clips/over-officials.glb'),
  ]);
  const crouch = idle.find(({ name }) => name === 'Crouch_Idle_Loop');
  const clap = reception.find(({ name }) => name === 'Keeper_Regulation_Take');
  const stand = officials.find(({ name }) => name === 'Umpire_Six');
  if (!crouch || !clap || !stand) throw new Error('Missing crowd card clips');
  const poses = [
    [crouch, 0.2],
    [crouch, 0.6],
    [clap, 0.26],
    [clap, 0.52],
    [stand, 0.15],
    [stand, 0.32],
    [stand, 0.58],
    [stand, 0.69],
  ] as const;
  const atlas = createJerseyAtlas(2);
  const models = (['male', 'female'] as const).map((gender, index) => {
    const person = asCharacter(clone(bodies[gender]));
    makeJersey(
      person.root,
      atlas,
      index,
    )({
      name: '',
      number: 0,
      gender,
      team: '',
      color: 0x00ca00,
      accent: 0x00ca00,
      trousers: 0x202c39,
    });
    scene.add(person.root);
    return { root: person.root, mixer: new AnimationMixer(person.root) };
  });
  return {
    duration: 15,
    renderAt(time) {
      const frame = Math.min(15, Math.max(0, Math.round(time)));
      const [clip, phase] = poses[frame % 8] ?? poses[0];
      models.forEach(({ root, mixer }, body) => {
        root.visible = body === Math.floor(frame / 8);
        if (!root.visible) return;
        root.rotation.y = frame % 2 ? 0.18 : -0.18;
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        mixer.setTime(clip.duration * phase);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
      atlas.texture.dispose();
    },
  };
};
