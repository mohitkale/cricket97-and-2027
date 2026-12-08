import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadVenue } from '../../editions/2027/venue';
import { VENUES, type VenueKey } from '../../game/venues';
import { addSliceGround } from '../../render/slice';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';

export function venueView(key: Exclude<VenueKey, 'oval'>): LabSceneFactory {
  return async ({ stage }) => {
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const [venue] = await Promise.all([loadVenue(key), addSliceGround(scene, renderer)]);
    if (!venue) throw new Error('Missing venue for review');
    scene.add(venue.root);
    venue.scoreboard('India', 84, 2, '9.4 overs');
    const camera = new PerspectiveCamera(49, 1, 0.1, 450);
    const nagpur = key === 'vca-sadar' || key === 'vca-jamtha';
    const caption = document.createElement('output');
    caption.style.cssText =
      'position:fixed;left:12px;top:12px;background:#15232d;color:#fff;padding:7px;font:14px system-ui';
    stage.append(caption);
    return {
      duration: 2,
      renderAt(t) {
        const centre = PITCH.length / 2;
        if (nagpur && t > 0.92) {
          const end = t <= 1.52 ? 1 : -1;
          camera.fov = 42;
          camera.position.set(-17 + 13 * (t % 0.6), 4.2, centre + end * 20);
          camera.lookAt(0, 4.8, centre + end * 72);
        } else {
          const angle = -0.42 + t * 0.28;
          camera.fov = 49;
          camera.position.set(128 * Math.sin(angle), 63, centre - 128 * Math.cos(angle));
          camera.lookAt(0, 0, centre);
        }
        camera.aspect = stage.clientWidth / stage.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(stage.clientWidth, stage.clientHeight, false);
        renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        if (calls > 120 || triangles > 250_000)
          throw new Error(`Venue exceeds phone geometry budget: ${calls} / ${triangles}`);
        caption.textContent = `${VENUES[key].name} · ${calls} calls · ${triangles.toLocaleString('en')} triangles`;
      },
      dispose() {
        renderer.dispose();
        caption.remove();
      },
    };
  };
}
