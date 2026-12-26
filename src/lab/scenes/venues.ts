import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadVenue, visitGround } from '../../editions/2027/venue';
import { specialGround } from '../../game/special-grounds';
import { groundConditions, VENUES, type VenueKey } from '../../game/venues';
import { addSliceGround } from '../../render/slice';
import { DOME } from '../../sim/ball/dome';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';

export function venueView(key: Exclude<VenueKey, 'oval'>): LabSceneFactory {
  return async ({ stage }) => {
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const preset = specialGround(key);
    const [venue] = await Promise.all([
      loadVenue(key, preset?.light, groundConditions(key)),
      preset
        ? addSliceGround(
            scene,
            renderer,
            scene,
            preset.light,
            { pitch: preset.pitch, fineGrass: true, venue: key },
            { phone: true },
          )
        : addSliceGround(scene, renderer, scene, 'day', undefined, { phone: true }),
    ]);
    if (!venue) throw new Error('Missing venue for review');
    scene.add(venue.root);
    venue.scoreboard('India', 84, 2, '9.4 overs');
    const camera = new PerspectiveCamera(49, 1, 0.1, 450);
    const nagpur = key === 'vca-sadar' || key === 'vca-jamtha';
    const architecture = new URLSearchParams(location.search).has('architecture');
    const caption = document.createElement('output');
    caption.style.cssText =
      'position:fixed;left:12px;top:12px;background:#15232d;color:#fff;padding:7px;font:14px system-ui';
    stage.append(caption);
    return {
      duration: 2,
      renderAt(t) {
        const centre = PITCH.length / 2;
        if (architecture) {
          // Look from the crease towards the lighting bank, then from the rope
          // into the break between two decks. The normal flyover stays available.
          const near = t > 1;
          // Riverside has open banks in bays 2–5. Frame the first aisle there.
          const aisle = key === 'riverside' ? 0.35 : 1.14;
          const angle = near ? aisle + (t - 1) * 0.1 : 0.54 + 0.26 * t;
          const radius = near ? 56 : 9;
          camera.fov = near ? 39 : 28;
          camera.position.set(
            radius * Math.sin(angle),
            near ? 3.5 : 1.8,
            centre + radius * Math.cos(angle),
          );
          camera.lookAt(81 * Math.sin(angle), near ? 5.8 : 13, centre + 81 * Math.cos(angle));
        } else if (preset) {
          venue.waves(t);
          visitGround(camera, key, stage.clientWidth / stage.clientHeight, t);
          if (key === 'dome' && t > 1.74) {
            camera.position.set(0, 1.6, centre - 6);
            camera.lookAt(0, DOME.crown, centre);
            camera.fov = 66;
          } else if (t > 1.12) {
            camera.position.set(8 * (t - 1.5), 5, centre + (t > 1.58 ? 26 : -26));
            camera.lookAt(0, 4, centre);
            camera.fov = 40;
          }
        } else if (nagpur && t > 0.92) {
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
