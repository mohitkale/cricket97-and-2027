import { beam, box, type Point, polar, quad, rim } from './grounds-shapes.ts';

import { villageGrove } from './village-grove.ts';

const tau = Math.PI * 2;
const cloth = [0xf78c25, 0x148d8e, 0xed415d, 0xffcf42, 0x296abd];
const plaster = [0xef926d, 0x78b9c9, 0xf8ca75, 0x8fbea5, 0xe1a1bd, 0xc1aad9];
const chalk = 0xffe9bb;
const wood = 0x593629;
const shade = 0x223343;

// Local rings form the rooftop water tanks.
function taper(c: number, [x, y, z]: Point, r: number, h: number, top: number) {
  function edge(i: number, size: number, dy: number): Point {
    const [dx, , dz] = polar(size, (i * tau) / 10, 0);
    return [x + dx, y + dy, z + dz];
  }
  for (let i = 0; i < 10; i++)
    quad(c, edge(i, r, 0), edge(i + 1, r, 0), edge(i + 1, top, h), edge(i, top, h));
}

export function localGround(village: boolean) {
  if (village) {
    villageGrove();
    // Low grey basalt outcrops behind field margins. Furrows run across each
    // smallholding and leave a sinuous, dry channel beyond the outfield.
    const colours = [0x837b48, 0x736040, 0xa18b53, 0x73673c, 0x95804e];
    for (let i = 0; i < 192; i++) {
      const angle = (i: number) => (i * tau) / 192;
      const a = angle(i),
        b = angle(i + 1);
      const field = Math.floor(i / 6);
      const left = 72 + 3 * Math.sin(5 * a) + Math.cos(13 * a),
        right = 72 + 3 * Math.sin(5 * b) + Math.cos(13 * b);
      const hill = (u: number, h: number, r: number) =>
        polar(
          r,
          u,
          h * (0.72 + 0.28 * Math.sin(5 * u) + 0.27 * Math.cos(11 * u) + 0.07 * Math.sin(29 * u)),
        );
      const far = (u: number) => hill(u + 0.057, 12, 139 + 2 * Math.sin(32 * u));
      const crest = (u: number) => hill(u, 6.1, 119 + 3 * Math.cos(17 * u));
      const foot = (u: number) => polar(108, u, 2.1 + Math.cos(14 * u) + 0.45 * Math.sin(35 * u));
      quad(0x59565d, far(a), far(b), polar(125, b, 0), polar(125, a, 0));
      quad(i % 7 < 4 ? 0x585333 : 0x625b3a, crest(a), crest(b), foot(b), foot(a));
      quad(colours[(field + 2) % 5]!, foot(a), foot(b), polar(98, b, 0), polar(98, a, 0));
      const strip = (c: number, o: number, y: number, e: number, d: number) =>
        quad(
          c,
          polar(left + o, a, y),
          polar(right + o, b, y),
          polar(right + e, b, d),
          polar(left + e, a, d),
        );
      strip(0x574b3f, 0, 0, 1.25, 0);
      strip(0x766045, 1.25, 0, 2, 0.37);
      strip(colours[field % 5]!, 2, 0.37, 16, 0.16);
      strip(colours[(field + 3) % 5]!, 16, 0.16, 45, 1.6);
      for (let row = 0; row < 6; row++) {
        const r = 3 + row * 2.1;
        strip(
          field % 3 === 0 ? 0xb3995c : 0x605233,
          r,
          0.43 - row * 0.031,
          r + 0.43,
          0.3 - row * 0.03,
        );
      }
      if (i % 6 === 0)
        quad(
          0x5c6138,
          polar(left + 2, a, 0.39),
          polar(left + 2, a + 0.008, 0.43),
          polar(left + 32, a + 0.008, 1.3),
          polar(left + 32, a, 1.25),
        );
      for (let j = 0; j < 4 + (i % 3); j++) {
        const u = a + 0.005 * j + 0.002 * Math.sin(11 * i + j * 4),
          d = left + 2.5 + Math.sin(i * 37 + j) * 0.25;
        for (const lean of [-0.0019, 0.0013]) {
          const tip = polar(
            d,
            u + lean + 0.001 * Math.sin(i * j),
            0.46 + 0.35 * Math.abs(Math.sin(i * 3 + j + lean * 710)),
          );
          quad(
            i % 3 ? 0x8d854c : 0xb59758,
            polar(d, u - 0.0004, 0.3),
            polar(d, u + 0.0004, 0.3),
            tip,
            tip,
          );
        }
      }
    }
    return;
  }
  // A second street of flats in town.
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180;
    const b = ((i + 1) * tau) / 180;
    if (i % 3 === 0) {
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
    {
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
    const high = 9 + (block % 3);
    for (const x of [-29, 29]) beam(wood, p(x, 0, 78), p(x, high + 1, 78), 0.17);
    const cord = (x: number) => p(x, high - 2 + 2 * (x / 29) ** 2, 78);
    for (let x = -29; x < 29; x += 2) {
      beam(shade, cord(x), cord(x + 2), 0.055);
      const tip = p(x + 1, cord(x + 1)[1] - 1.23, 78.18);
      quad(cloth[(x + 29) % 5]!, cord(x), cord(x + 2), tip, tip);
    }
  }
}
