import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import type { Point } from '../sim/agents/movement';
import { PITCH } from '../sim/units';

export function createPracticeMarkings(wideDistance: number) {
  const root = new Group();
  const ring = new Mesh(
    new RingGeometry(0.31, 0.57, 40),
    new MeshBasicMaterial({ color: 0xcaff44, side: DoubleSide, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  root.add(ring);
  const guidePaint = new MeshBasicMaterial({
    color: 0xf0fcff,
    side: DoubleSide,
    toneMapped: false,
  });
  const guideShape = new PlaneGeometry(0.075, 1.8);
  const guides = [-wideDistance, wideDistance].map((x) => {
    const mark = new Mesh(guideShape, guidePaint);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(x, 0.014, PITCH.length - PITCH.poppingCrease + 0.23);
    root.add(mark);
    return mark;
  });
  return {
    root,
    wide(off: number, leg: number) {
      for (const [index, x] of [off, leg].entries()) {
        const mark = guides[index];
        if (mark) mark.position.x = x;
      }
    },
    landing(point: Point | null) {
      ring.visible = point !== null;
      if (point) ring.position.set(point.x, 0.025, point.z);
    },
    showLanding(visible: boolean, scale = 1) {
      ring.visible = visible;
      if (visible) ring.scale.setScalar(scale);
    },
  };
}
