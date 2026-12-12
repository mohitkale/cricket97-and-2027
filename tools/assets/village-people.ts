/** Stationary boundary spectators, baked into the village asset in metres. */
import { stadiumSeats } from '../../src/game/stadium-seating.ts';
import { GROUND } from '../../src/sim/agents/field.ts';
import { type Point, quad } from './grounds-shapes.ts';

const dyes = [0x9c3024, 0x237478, 0xb14a1c, 0x4c5783, 0xd18b29, 0x81364e, 0x267762];
const cotton = [0xe0c492, 0xb67843, 0xffedc6, 0xbe8563, 0xf1dcb1];
const complexions = [0x914527, 0xba6539, 0x753521, 0x9c4b2f];
const hair = 0x2e1b17;
const trim = 0xf3b741;

export function villagers() {
  // The real-time shadow map covers the pitch. Bake the contact shadows near the rope.
  function shade(x: number, z: number) {
    const profile = (angle: number, span: number, y: number): Point => [
      x + span * 0.48 * Math.sin(angle),
      y,
      z + span * 0.23 * Math.cos(angle),
    ];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        b = ((i + 1) * Math.PI) / 6;
      for (const [scale, y, paint] of [
        [1, 0.003, 0x79512e],
        [0.75, 0.006, 0x65402b],
        [0.52, 0.009, 0x462716],
      ] as const) {
        const p: Point = [x, y, z];
        quad({ scorer: paint }, profile(a, scale, y), profile(b, scale, y), p, p);
      }
    }
  }
  shade(0, -67.4);
  // Scuffs and small stones around the scorer break up the sunlit soil.
  for (let i = 1; i <= 240; i++) {
    const x = 4 * Math.sin(57 * i),
      z = -68 + 2.3 * Math.cos(i * 1.618),
      s = 0.01 + 0.039 * Math.cos(7 * i) ** 2;
    const tip: Point = [x, s * 0.4, z + s * 0.77];
    quad({ scorer: i % 3 ? 0x9c693a : 0x774526 }, [x - s, 0, z], [x + s, 0, z], tip, tip);
  }
  const spots = stadiumSeats('lagaan', false);
  for (let i = 0; i < spots.length; i += 4) {
    const n = i / 4,
      shawl = (n * 11) % 7 < 3;
    const skin = complexions[(n * 3) % 4]!,
      cloth = dyes[(n * 3 + 1) % dyes.length]!,
      tunic = cotton[n % 5]!;
    const hem = shawl ? cloth : tunic,
      top = shawl ? dyes[n % 7]! : cotton[(n + 2) % 5]!;
    const yaw = spots[i + 3]! + Math.PI + 0.28 * Math.sin(n * 11);
    const h = (shawl ? 0.91 : 0.98) + Math.sin(n * 19.7) * 0.067;
    const detail = Math.abs(spots[i]!) < 4;
    if (detail) shade(spots[i]!, spots[i + 2]! - GROUND.centre.z);
    const point = (x: number, y: number, z: number): Point => [
      spots[i]! + x * Math.cos(yaw) + z * Math.sin(yaw),
      y * h,
      spots[i + 2]! - GROUND.centre.z + z * Math.cos(yaw) - x * Math.sin(yaw),
    ];
    // A section describes the height, horizontal and depth radii and centre of a garment.
    type Section = [number, number, number, number?, number?];
    const form = (colour: number, ...rings: Section[]) => {
      const segments = detail ? 10 : 6;
      function edge([y, w, d, x = 0, z = 0]: Section, j: number) {
        const a = (j * 2 * Math.PI) / segments;
        return point(x + w * Math.sin(a), y, z + d * Math.cos(a));
      }
      for (let k = 1; k < rings.length; k++)
        for (let j = 0; j < segments; j++) {
          const a = rings[k - 1]!,
            b = rings[k]!;
          quad(
            detail ? { scorer: colour } : colour,
            edge(a, j),
            edge(a, j + 1),
            edge(b, j + 1),
            edge(b, j),
          );
        }
    };
    for (const sign of [-1, 1]) {
      const foot = sign * (0.112 + 0.021 * Math.cos(n));
      form(
        skin,
        [0, 0.072, 0.123, foot, 0.04],
        [0.1, 0.043, 0.045, foot],
        [0.4, 0.073, 0.071, foot],
      );
      if (!shawl)
        form(
          hem,
          [0.16, 0.054, 0.067, foot],
          [0.49, 0.095, 0.108, sign * 0.096],
          [0.84, 0.12, 0.144, sign * 0.081],
        );
    }
    if (shawl) {
      form(trim, [0.09, 0.32, 0.221], [0.14, 0.31, 0.209]);
      form(hem, [0.14, 0.31, 0.209], [0.76, 0.207, 0.153], [0.96, 0.154, 0.12]);
    }
    form(
      top,
      [shawl ? 0.83 : 0.64, 0.213, 0.157],
      [1.01, 0.163, 0.131],
      [1.32, 0.207, 0.144],
      [1.4, 0.184, 0.116],
      [1.44, 0.074, 0.073],
    );
    form(shawl ? trim : cloth, [0.91, 0.196, 0.15], [0.992, 0.177, 0.147]);
    for (const s of [-1, 1]) {
      const elbow = s * (0.247 + 0.027 * Math.sin(n * s)),
        hand = s * 0.21;
      form(
        top,
        [1.11, 0.065, 0.07, elbow],
        [1.334, 0.071, 0.08, s * 0.19],
        [1.395, 0.041, 0.048, s * 0.163],
      );
      form(
        skin,
        [0.782, 0.036, 0.043, hand, 0.141],
        [0.876, 0.039, 0.047, hand, 0.12],
        [1.14, 0.057, 0.061, elbow],
      );
      if (detail) form(trim, [0.907, 0.046, 0.051, hand, 0.103], [0.94, 0.047, 0.052, hand, 0.095]);
    }
    form(
      skin,
      [1.39, 0.075, 0.07],
      [1.51, 0.065, 0.064],
      [1.526, 0.087, 0.104, 0, 0.023],
      [1.643, 0.111, 0.128, 0, 0.019],
      [1.74, 0.099, 0.091],
    );
    form(hair, [1.68, 0.116, 0.132, 0, 0.01], [1.762, 0.114, 0.124], [1.81, 0, 0]);
    if (detail) {
      for (const side of [-1, 1]) {
        const x = side * 0.049;
        form(hair, [1.626, 0.012, 0.008, x, 0.139], [1.64, 0.014, 0.009, x, 0.137]);
        form(hair, [1.651, 0.025, 0.007, x, 0.129], [1.66, 0.022, 0.006, x, 0.126]);
        form(
          skin,
          [1.558, 0.012, 0.015, side * 0.105, 0.012],
          [1.646, 0.024, 0.025, side * 0.102, 0.017],
        );
        if (shawl)
          form(
            trim,
            [1.545, 0.014, 0.011, side * 0.107, 0.035],
            [1.579, 0.008, 0.008, side * 0.108, 0.033],
          );
      }
      form(skin, [1.579, 0.022, 0.038, 0, 0.143], [1.648, 0.011, 0.014, 0, 0.128]);
      form(0x60251a, [1.544, 0.025, 0.008, 0, 0.133], [1.557, 0.031, 0.009, 0, 0.135]);
      if (!shawl) form(hair, [1.551, 0.065, 0.016, 0, 0.127], [1.581, 0.047, 0.021, 0, 0.132]);
    }
    if (shawl) {
      form(cloth, [1.69, 0.15, 0.167], [1.79, 0.136, 0.151], [1.84, 0.043, 0.051], [1.85, 0, 0]);
      for (const s of [-1, 1]) {
        const edge = (x: number, y: number, z: number) => point(s * x, y, z);
        quad(
          cloth,
          edge(0.134, 1.74, 0.087),
          edge(0.216, 1.35, 0.11),
          edge(0.191, 1.29, -0.103),
          edge(0.137, 1.73, -0.096),
        );
      }
      quad(
        cloth,
        point(-0.17, 1.4, 0.13),
        point(-0.032, 1.394, 0.15),
        point(0.179, 0.982, 0.108),
        point(0.046, 0.933, 0.153),
      );
    } else if (n % 4) {
      form(cloth, [1.68, 0.128, 0.146], [1.76, 0.173, 0.165], [1.84, 0.127, 0.143], [1.86, 0, 0]);
      form(trim, [1.741, 0.171, 0.168], [1.762, 0.176, 0.17]);
    }
  }
}
