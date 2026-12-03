import type { Mesh, MeshBasicMaterial } from 'three';
import { loadModel } from '../../render/assets';
import { FIRST_BALL_GROUND } from '../../render/first-ball-assets';

export async function loadAlderOval() {
  const root = await loadModel(FIRST_BALL_GROUND.retroOval);
  const crowd = root.getObjectByName('alder-crowd') as Mesh<never, MeshBasicMaterial> | undefined;
  const map = crowd?.material.map?.clone();
  if (!crowd || !map) throw new Error('Missing Alder Oval crowd atlas');
  crowd.material = crowd.material.clone();
  crowd.material.map = map;
  map.needsUpdate = true;
  return {
    root,
    sample(time: number) {
      const frame = Math.floor(time * 3) & 1;
      map.offset.y = frame / 2;
      return frame;
    },
  };
}
