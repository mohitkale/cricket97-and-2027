import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import type { Point } from '../sim/agents/movement';
import { wideGuides } from '../sim/match/delivery';
import { PITCH } from '../sim/units';

export function createPracticeMarkings() {
  const root = new Group();
  const ring = new Mesh(
    new RingGeometry(0.31, 0.57, 40),
    new MeshBasicMaterial({ color: 0xcaff44, side: DoubleSide, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  root.add(ring);
  const line = (color: number) => {
    const mark = new Mesh(
      new PlaneGeometry(0.075, 1.8),
      new MeshBasicMaterial({ color, side: DoubleSide, toneMapped: false }),
    );
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(0, 0.014, PITCH.length - PITCH.poppingCrease + 0.23);
    root.add(mark);
    return mark;
  };
  const off = line(0xf0fcff);
  const leg = line(0xfaf1cf);
  return {
    root,
    hand(hand: 'right' | 'left') {
      const guide = wideGuides(hand);
      off.position.x = guide.off;
      leg.position.x = guide.leg;
    },
    landing(point: Point | null) {
      ring.visible = point !== null;
      if (point) ring.position.set(point.x, 0.025, point.z);
    },
    showLanding(visible: boolean) {
      ring.visible = visible;
    },
  };
}
