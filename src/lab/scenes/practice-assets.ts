import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadModel } from '../../render/assets';
import { attach, loadCharacter } from '../../render/character';
import { addSliceGround } from '../../render/slice';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';

export const practiceHelmet: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ antialias: true });
  const scene = new Scene();
  const [player, helmet] = await Promise.all([
    loadCharacter('characters/2027-female-fit.glb'),
    loadModel('equipment/helmet.glb'),
    addSliceGround(scene, renderer),
  ]);
  attach(player, 'helmet', helmet);
  scene.add(player.root);
  stage.append(renderer.domElement);
  const camera = new PerspectiveCamera(20, 1, 0.05, 180);
  return {
    duration: 1.3,
    renderAt(t) {
      const angle = -0.48 + t * 0.46;
      camera.position.set(1.05 * Math.sin(angle), 1.74, Math.cos(angle) * 1.05);
      camera.lookAt(0, 1.71, 0.035);
      camera.aspect = stage.clientWidth / stage.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
    },
  };
};

export const practiceArena: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ antialias: true });
  const scene = new Scene();
  const [arena] = await Promise.all([
    loadModel('ground/practice-arena.glb'),
    addSliceGround(scene, renderer),
  ]);
  scene.add(arena);
  stage.append(renderer.domElement);
  const camera = new PerspectiveCamera(47, 1, 0.05, 270);
  return {
    duration: 1.6,
    renderAt(t) {
      const angle = -0.85 + t * 0.27;
      camera.position.set(121 * Math.sin(angle), 100, PITCH.length / 2 + 121 * Math.cos(angle));
      camera.lookAt(0, 0, PITCH.length / 2);
      camera.aspect = stage.clientWidth / stage.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
    },
  };
};
