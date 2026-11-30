import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadStadiumCrowd } from '../../editions/2027/stadium-crowd';
import { loadVenue } from '../../editions/2027/venue';
import { addSliceGround } from '../../render/slice';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';

export const crowdReview: LabSceneFactory = async ({ stage }) => {
  const renderer = new WebGLRenderer({ antialias: true });
  stage.append(renderer.domElement);
  const scene = new Scene();
  const [crowd, venue] = await Promise.all([
    loadStadiumCrowd('stadium', true, false),
    loadVenue('stadium'),
    addSliceGround(scene, renderer),
  ]);
  if (!venue) throw new Error('Missing crowd review venue');
  scene.add(venue.root, crowd.mesh);
  venue.scoreboard('India', 84, 2, '9.4 overs');
  const camera = new PerspectiveCamera(29, 1, 0.05, 400);
  camera.position.set(13, 4.6, PITCH.length / 2 + 48);
  camera.lookAt(13, 5.2, PITCH.length / 2 + 77);
  const label = document.createElement('output');
  label.style.cssText =
    'position:fixed;left:12px;top:12px;background:#142633;color:white;padding:8px;font:14px system-ui';
  stage.append(label);
  return {
    duration: 2,
    renderAt(t) {
      const { clientWidth, clientHeight } = stage;
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight, false);
      crowd.react(0.55, 1);
      const level = crowd.sample(t);
      renderer.render(scene, camera);
      label.textContent = `${crowd.count.toLocaleString('en')} spectators · ${t < 0.55 ? 'In play' : 'Six'} · ${Math.round(100 * level)}%`;
    },
    dispose() {
      renderer.dispose();
      label.remove();
    },
  };
};
