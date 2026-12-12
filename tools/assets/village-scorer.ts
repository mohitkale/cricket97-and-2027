/** Original static portrait for the village ground. All tailoring profiles in centimetres. */

import profiles from '../../assets/src/ground/village-scorer.json' with { type: 'json' };
import { type Point, quad } from './grounds-shapes.ts';

type Row = [y: number, rx: number, rz: number, x?: number, z?: number, tilt?: number];
const place = ([x, y, z]: Point): Point => [x / 100, y / 100, z / 100 - 67.4];

function panel(color: number, a: Point, b: Point, c: Point, d: Point) {
  quad({ scorer: color }, place(a), place(b), place(c), place(d));
}

// The tilt across a cross section lets folds cross over each other.
type Cut = { sides: number; pleat?: number; arm?: number };
function loft(color: number, cut: Cut, ...rows: Row[]) {
  const { sides, pleat = 0, arm = 0 } = cut;
  const edge = ([h, w, d, x = 0, z = 0, tilt = 0]: Row, i: number): Point => {
    const a = (i * 2 * Math.PI) / sides;
    const u = Math.sin(a),
      v = Math.cos(a);
    const tuck = i % 2 === 0 ? 1 : 1 - pleat;
    const across = x + w * u * tuck,
      up = h + u * tilt,
      depth = z + d * v * tuck;
    return arm ? [arm * up, across, depth] : [across, up, depth];
  };
  for (let j = 1; j < rows.length; j++) {
    const lo = rows[j - 1]!,
      hi = rows[j]!;
    for (let i = 0; i < sides; i++) {
      panel(color, edge(lo, i), edge(lo, i + 1), edge(hi, i + 1), edge(hi, i));
    }
  }
}

// Flat details and cloth profiles share the same centimetre-scale local frame.
export function villageScorer() {
  for (const part of profiles) {
    const colour = Number.parseInt(part.paint.slice(1), 16);
    if (part.rows) loft(colour, part, ...(part.rows as Row[]));
    else {
      const points = part.points as [Point, Point, Point, Point];
      if (part.paint === 'slate')
        quad('slate', place(points[0]), place(points[1]), place(points[2]), place(points[3]));
      else panel(colour, ...points);
    }
  }
}
