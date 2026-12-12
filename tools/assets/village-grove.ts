import { beam, type Point, polar, quad } from './grounds-shapes.ts';

// Trees left along the edges of fields. X, Z, mature height and surviving leaf clusters.
const grove = [
  [-8.2, -79, 8.6, 8],
  [4.7, -86, 5.3, 0],
  [14, -88, 6.2, 4],
  [55, -66, 9.6, 9],
  [61, -73, 5, 2],
  [92, 21, 6.4, 0],
  [72, 49, 7.1, 6],
  [20, 81, 9, 7],
  [13, 78, 5.3, 1],
  [-36, 92, 5.7, 0],
  [-80, 26, 7.5, 7],
  [-78, -49, 8, 3],
  [-20, -99, 6, 5],
  [-16, -99, 4, 1],
  [31, -96, 5, 3],
  [-6, 97, 5, 0],
  [7, 101, 6.8, 5],
  [-55, 83, 6, 1],
  [18, -95, 4.8, 0],
  [89, -39, 6.2, 4],
] as const;

// Offset the sunlit edges of each tuft from the deeper, shaded undersides.
function leaves([x, y, z]: Point, size: number, phase: number) {
  const ring = (i: number, top: boolean): Point => {
    const a = (i * Math.PI) / 3 + phase;
    const r = size * (0.93 + 0.23 * Math.cos(7 * a + phase));
    return [
      x + r * Math.sin(a) + (top ? size * 0.17 : 0),
      y + size * ((top ? 0.23 : -0.24) + 0.19 * Math.sin(3 * a + x)),
      z + r * Math.cos(a) * (top ? 0.74 : 0.94),
    ];
  };
  const cap: Point = [x + size * 0.2, y + size * 0.63, z];
  const base: Point = [x, y - size * 0.42, z];
  for (let i = 0; i < 6; i++) {
    const a = ring(i, false),
      b = ring(i + 1, false),
      c = ring(i + 1, true),
      d = ring(i, true);
    quad(Math.sin(i + phase) > 0 ? 0x79773d : 0x606338, a, b, c, d);
    if (i % 2 === 0) {
      quad(i === 2 ? 0x838944 : 0x93934f, d, c, ring(i + 2, true), cap);
      quad(0x42462a, b, a, base, ring(i + 2, false));
    }
  }
}

export function villageGrove() {
  // Small, uneven clumps of thorn scrub along the raised edges of the far plots.
  for (let patch = 0; patch < 37; patch++) {
    const r = 89 + 7 * Math.cos(17 * patch);
    for (let i = 0; i <= patch % 4; i++) {
      const a = patch * 2.4 + 0.019 * i;
      const size = 0.8 + 0.74 * Math.cos(13 * a) ** 2;
      leaves(polar(r + Math.sin(9 * i), a, 0.31 + (r - 88) * 0.05 + size * 0.32), size, a);
    }
  }
  for (const [seed, [x, z, h, cover]] of grove.entries()) {
    const offset = ([u, v, w]: Point, angle: number, reach: number, rise: number): Point => [
      u + h * reach * Math.sin(angle),
      v + h * rise,
      w + h * reach * Math.cos(angle),
    ];
    const base: Point = [x, -0.3, z];
    const kink = offset(base, seed * 7, 0.052, 0.23);
    const fork = offset(kink, seed * 7 + 2.4, 0.066, 0.16);
    beam(0x493426, base, kink, h * 0.078);
    beam(0x60442d, kink, fork, h * 0.061);
    // A broken leader leaves a gap in the crown of the driest trees.
    const spine = offset(fork, seed, 0.1, 0.26);
    const crown = offset(spine, seed + 2, 0.12, cover > 3 ? 0.24 : 0.08);
    beam(0x493426, fork, spine, h * 0.046);
    beam(0x60442d, spine, crown, h * 0.022);
    if (cover > 3) leaves(crown, h * 0.18, seed);
    for (const sign of [-1, 1]) {
      beam(0x493426, offset(base, seed + sign * 1.8, 0.11, 0), kink, h * 0.039);
    }
    for (let i = 0; i < 5; i++) {
      const a = seed * 9 + i * 2.4;
      const bend = offset(fork, a, 0.08 + 0.09 * Math.cos(i + seed) ** 2, 0.11 + i * 0.025);
      const elbow = offset(bend, a + 0.5, 0.13, 0.06 + 0.06 * Math.sin(a));
      const tip = offset(elbow, a - 0.4, 0.13, 0.15 + 0.05 * Math.cos(a));
      const twig = offset(elbow, a + 1.73, 0.14, 0.1 + 0.07 * Math.sin(seed + i));
      beam(0x503627, fork, bend, h * 0.041);
      beam(0x6a4d37, bend, elbow, h * 0.027);
      beam(0x705439, elbow, tip, h * 0.015);
      beam(0x624630, elbow, twig, h * 0.011);
      if (i < cover) leaves(tip, h * (0.17 + 0.05 * Math.cos(a)), a);
      else beam(0x674b36, tip, offset(tip, a - 1.2, 0.12, 0.04), h * 0.009);
      if (i + 5 < cover) leaves(twig, h * 0.124, a + 1.2);
    }
  }
}
