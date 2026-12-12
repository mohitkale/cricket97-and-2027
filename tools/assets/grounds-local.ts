import { beam, box, type Point, polar, quad, rim } from './grounds-shapes.ts';

const tau = Math.PI * 2;
const cloth = [0xf78c25, 0x148d8e, 0xed415d, 0xffcf42, 0x296abd];
const plaster = [0xef926d, 0x78b9c9, 0xf8ca75, 0x8fbea5, 0xe1a1bd, 0xc1aad9];
const chalk = 0xffe9bb;
const wood = 0x593629;
const shade = 0x223343;

// Local rings form the thatch, water tanks, shade trees and gateway cupolas.
function taper(c: number, [x, y, z]: Point, r: number, h: number, top: number) {
  function edge(i: number, size: number, dy: number): Point {
    const [dx, , dz] = polar(size, (i * tau) / 10, 0);
    return [x + dx, y + dy, z + dz];
  }
  for (let i = 0; i < 10; i++)
    quad(c, edge(i, r, 0), edge(i + 1, r, 0), edge(i + 1, top, h), edge(i, top, h));
}

export function localGround(village: boolean) {
  // Broken ridgelines in the dry country, a second street of flats in town.
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180;
    const b = ((i + 1) * tau) / 180;
    if (village) {
      const ridge = (t: number, r: number, h: number) =>
        polar(r, t, h + 4 * Math.sin(7 * t) + 1.8 * Math.cos(t * 23) + Math.sin(t * 67));
      const peak = (t: number) => ridge(t, 132, 16);
      const spur = (t: number) => ridge(t + 0.06, 118, 9);
      quad(peak(a)[1] > peak(b)[1] ? 0xefba81 : 0xbb7851, peak(a), peak(b), spur(b), spur(a));
      quad(i % 3 ? 0xba8551 : 0xca8f51, spur(a), spur(b), polar(104, b, 0), polar(104, a, 0));
    } else if (i % 3 === 0) {
      const roof = 13 + 7 * Math.sin(i) + (i % 9);
      rim(0x798391, a, b + 0.07, 120, -1, 120, roof);
      for (let y = 3; y < roof - 2; y += 3)
        rim(0x425970, a + 0.01, b + 0.05, 119.7, y, 119.7, y + 1.45);
    }
  }
  for (let block = 0; block < 8; block++) {
    const a = (block * tau) / 8;
    const p = (x: number, y: number, r: number): Point => [
      r * Math.sin(a) + x * Math.cos(a),
      y,
      r * Math.cos(a) - x * Math.sin(a),
    ];
    const slab = (c: number, x: number, y: number, r: number, w: number, h: number, d: number) =>
      box(c, p(x, y, r)[0], y, p(x, y, r)[2], w, h, d, a);
    const face = (c: number | 'lamp', x: number, y: number, r: number, w: number, h: number) =>
      quad(c, p(x, y, r), p(x + w, y, r), p(x + w, y + h, r), p(x, y + h, r));
    if (village) {
      const gate = block % 4 === 0;
      const offset = block === 0 ? 14 : -14;
      if (gate) {
        slab(0xc66436, offset, 0, 88, 16, 8, 5);
        slab(chalk, offset, 7.8, 88, 16.6, 0.45, 5.6);
        for (let j = -15; j <= 15; j++) {
          const h = 4 + Math.sqrt(9 - (j * 0.2) ** 2);
          face(chalk, offset + j * 0.2 - 0.1, 0, 85.4, 0.21, h + 0.38);
          face(wood, offset + j * 0.2 - 0.1, 0, 85.3, 0.21, h);
        }
        for (const x of [offset - 7, offset + 7]) {
          slab(0xe49c50, x, 0, 87, 3.8, 10, 4);
          for (const y of [6, 9.8]) slab(chalk, x, y, 87, 4.6, 0.32, 4.8);
          face('lamp', x - 0.65, 7, 84.95, 1.3, 2);
          taper(0xb13c24, p(x, 10, 87), 2.72, 2.7, 0.4);
          taper(0xf5bd34, p(x, 12.7, 87), 0.3, 1.35, 0);
        }
      }
      for (const x of [-27, -16, -4, 9, 23]) {
        if (gate && Math.abs(x - offset) < 13) continue;
        const r = 92 + Math.sin(x + block) * 6;
        const hut = p(x, 0, r);
        taper(0xedbd7e, hut, 4, 4, 4);
        taper(0xb57a32, [hut[0], 4, hut[2]], 5.2, 3.8, 0.2);
        taper(wood, [hut[0], 3.72, hut[2]], 5, 0.28, 5.2);
        face(wood, x - 1, 0, r - 4.06, 2, 2.9);
        slab(0xb8653f, x, 0, 81, 10, 1.23, 0.5);
        slab(chalk, x, 1.2, 81, 10, 0.16, 0.62);
      }
      const tree = gate ? -offset * 1.5 : 20 * Math.cos(3.5 * block);
      beam(wood, p(tree, 0, 81), p(tree, 9, 81), 1.05);
      for (let j = 0; j < 11; j++) {
        const t = p(tree + 6 * Math.cos(j * 2.4), 8 + (j % 4), 81 + 4 * Math.sin(j * 2.4));
        beam(wood, p(tree, 5, 81), t, 0.35);
        taper(j % 2 ? 0x608033 : 0x807f26, t, 4, 3, 0);
        taper(0x405525, t, 4, -2, 0);
      }
    } else {
      slab(0x4d535a, 0, -0.06, 98, 9.3, 0.11, 43);
      for (let z = 80; z < 118; z += 5) slab(chalk, 0, 0.06, z, 0.16, 0.03, 2.6);
      for (const x of [-24, -11, 11, 24]) {
        const k = Math.abs(x + block * 5);
        const floors = 3 + (k % 4);
        const roof = floors * 3.3;
        slab(plaster[k % 6]!, x, 0, 87, 12.7, roof, 10);
        slab(chalk, x, roof, 87, 13.1, 0.46, 10.4);
        taper(shade, p(x + 2, roof + 0.46, 85), 1.4, 2.1, 1.4);
        taper(0x151d25, p(x + 2, roof + 2.56, 85), 1.4, 0.4, 0);
        for (let f = 0; f < floors; f++) {
          const y = f * 3.3;
          for (const u of [-5, -2, 1, 4])
            face((k + u + f) % 7 === 0 ? 'lamp' : shade, x + u, y + 0.55, 81.9, 1.85, 2.15);
          slab(chalk, x, y, 81.3, 12.9, 0.24, 1.52);
          if (f) {
            slab(shade, x, y + 1.16, 80.58, 12.7, 0.13, 0.13);
            for (let u = -6; u <= 6; u++) face(shade, x + u, y, 80.51, 0.09, 1.17);
            face(cloth[(f + k) % 5]!, x - 4 + f, y + 0.28, 80.43, 1.67, 0.99);
          } else {
            face(cloth[k % 5]!, x - 5.8, 2.37, 80.23, 11.6, 0.81);
            slab(cloth[k % 5]!, x, 3, 81, 11.7, 0.21, 1.87);
          }
        }
      }
      // The neighbourhood rickshaw waits at the end of the approach lane.
      slab(0x078859, -3, 0.4, 79, 3.2, 0.85, 1.55);
      slab(shade, -3, 1.25, 79, 2.85, 0.85, 1.4);
      slab(0xffc322, -3, 2.1, 79, 3.18, 0.38, 1.59);
      for (const x of [-4, -2]) slab(0x161a1e, x, 0, 78.29, 0.65, 0.71, 0.3);
    }
    const high = (village ? 7 : 9) + (block % 3);
    for (const x of [-29, 29]) beam(wood, p(x, 0, 78), p(x, high + 1, 78), 0.17);
    const cord = (x: number) => p(x, high - 2 + 2 * (x / 29) ** 2, 78);
    for (let x = -29; x < 29; x += 2) {
      beam(shade, cord(x), cord(x + 2), 0.055);
      const tip = p(x + 1, cord(x + 1)[1] - 1.23, 78.18);
      quad(cloth[(x + 29) % 5]!, cord(x), cord(x + 2), tip, tip);
    }
  }
}
