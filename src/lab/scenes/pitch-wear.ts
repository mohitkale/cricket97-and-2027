import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadModel } from '../../render/assets';
import { addSliceGround } from '../../render/slice';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';

export const pitchWearReview: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ antialias: true });
  stage.append(renderer.domElement);
  const scene = new Scene();
  const [ground, markings] = await Promise.all([
    addSliceGround(scene, renderer, scene, 'day', { pitch: 'dry', fineGrass: true }),
    loadModel('ground/playing-markings.glb'),
  ]);
  scene.add(markings);
  const camera = new PerspectiveCamera(34, 1, 0.025, 400);
  const caption = document.createElement('output');
  caption.style.cssText =
    'position:fixed;left:12px;top:12px;background:#15232d;color:white;padding:8px;font:14px system-ui';
  stage.append(caption);
  return {
    duration: 2,
    renderAt(t) {
      const balls = Math.min(48, Math.round(t * 24));
      ground.setWear(balls);
      camera.position.set(2.26, 2.82, PITCH.length + 2.65);
      camera.lookAt(0, 0, PITCH.length - 1.73);
      camera.aspect = stage.clientWidth / stage.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      renderer.render(scene, camera);
      caption.textContent = `Dry pitch · ${balls} balls`;
    },
    dispose() {
      renderer.dispose();
      caption.remove();
    },
  };
};
