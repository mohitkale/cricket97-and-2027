import { beam, box, type Point, polar, quad, rim } from './grounds-shapes.ts';

const ivory = 0xfff3d1;
const red = 0xe44829;
const navy = 0x15375b;
const tau = Math.PI * 2;

// Tapered sectors for the lighthouse, parasols and the lookout roofs.
function taper([x, y, z]: Point, r: number, h: number, end: number, c: number, d = c) {
  function p(i: number, w: number, v: number): Point {
    const [u, , t] = polar(w, (i * tau) / 16, v);
    return [u + x, v, t + z];
  }
  for (let i = 0; i < 16; i++)
    quad(i % 4 < 2 ? c : d, p(i, r, y), p(i + 1, r, y), p(i + 1, end, y + h), p(i, end, y + h));
}

function yacht(x: number, z: number, colour: number) {
  beam(navy, [x, 0, z], [x, 12, z], 0.15);
  for (const side of [-1, 1]) {
    const p = (u: number, y: number, v = 0): Point => [x + side * u, y, z + v];
    quad(side === 1 ? colour : ivory, p(0.2, 2), p(5.8, 1.6), p(2.8, 7, 0.8), p(0.2, 11 + side));
    for (const dz of [-1, 1])
      quad(ivory, p(0, -0.4, dz), p(5.8, -0.4, dz * 0.25), p(6.8, 1), p(0, 1, dz * 1.5));
  }
  box(navy, x, 0.8, z, 7, 0.7, 2);
}

function offshore() {
  // Basalt shoal and a red-banded light at the end of the pontoon.
  const [x, z] = [-31, 106];
  for (let i = 0; i < 32; i++) {
    const [dx, , dz] = polar(9 + (i % 5), i * 2.4, 0);
    taper([x + dx, -0.5, z + dz], 4, 2 + (i % 4), 0.06, i % 2 ? 0x344958 : 0x687681);
  }
  taper([x, -0.5, z], 12, 3.5, 7, 0x485464);
  for (let k = 0; k < 5; k++)
    taper([x, 3 + 3 * k, z], 3 - k * 0.3, 3, 2.7 - k * 0.3, k % 2 ? red : ivory);
  taper([x, 18, z], 2.6, 0.6, 2.6, navy);
  box('lamp', x, 18.6, z, 2, 2, 2);
  taper([x, 20.6, z], 2.4, 1.8, 0.04, red);
  for (let i = 0; i < 8; i++) {
    const [dx, , dz] = polar(1.45, (i * tau) / 8, 0);
    box(navy, x + dx, 18.6, z + dz, 0.16, 2, 0.16);
  }
  // Cable-stayed crossing above the far shipping channel.
  box(navy, 0, 5, -120, 222, 1, 6);
  for (const side of [-1, 1]) {
    const pier = side * 41;
    box(ivory, pier, -1, -120, 2, 24, 6);
    box('lamp', pier, 23, -120, 2, 0.7, 6);
    for (let i = 1; i <= 8; i++)
      for (const s of [-1, 1])
        beam(ivory, [pier, 16 + i * 0.82, -117], [pier + s * i * 5, 6, -117], 0.15);
    for (let i = 0; i < 8; i++) {
      const u = side * (12 + 7 * i);
      box('lamp', u, 6, -117, 0.6, 0.4, 0.6);
      taper([u, -0.4, 82 - i * 2.2], 0.7, 1.5, 0.35, red);
    }
    const a = side * 0.85;
    for (let i = 0; i < 6; i++) {
      const [u, , v] = polar(77 + i * 5, a, 0);
      box(navy, u, -0.6, v, 4, 1, 5, a);
      box(ivory, u, 0.4, v, 4, 0.3, 4.95, a);
      for (const offset of [-1.65, 1.65]) {
        const x = u + offset * Math.cos(a),
          z = v - offset * Math.sin(a);
        box(red, x, 0.7, z, 0.36, 1, 0.36);
        box('lamp', x, 1.7, z, 0.42, 0.35, 0.42);
      }
    }
    yacht(side * 22, -96, side > 0 ? 0xf7c94c : 0x48bdd0);
  }
  yacht(26, 99, red);
}

function palm(x: number, z: number, h: number) {
  const bend = (y: number): Point => [x + Math.sin(x) * 3 * y * y, y * h, z + Math.cos(x) * y * 2];
  for (let i = 0; i < 8; i++)
    beam(i % 2 ? 0x75492a : 0x8d5f3b, bend(i / 8), bend((i + 1) / 8), 0.85 - i * 0.05);
  const [u, , v] = bend(1);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + x;
    const leaf = (j: number, side: number): Point => {
      const t = j / 5;
      const w = side * (0.04 + 0.7 * Math.sin(Math.PI * t));
      const [dx, , dz] = polar(t * (4 + (i % 3)), a, 0);
      const y = h + t * (6 + (i % 4)) - 10 * t * t;
      return [u + dx + w * Math.cos(a), y, v + dz - w * Math.sin(a)];
    };
    const green = i % 2 ? 0x388142 : 0x759937;
    for (let j = 0; j < 5; j++)
      quad(green, leaf(j, -1), leaf(j, 1), leaf(j + 1, 1), leaf(j + 1, -1));
  }
}

export function seaGround(floating: boolean) {
  if (floating) return offshore();
  for (let i = 0; i < 128; i++) {
    const a = (i * tau) / 128,
      b = a + tau / 128;
    if (i >= 32 && i < 96) rim(0xedcb90, a, b, 74, -0.04, 210, -0.18);
    else {
      rim(0xeec788, a, b, 74, -0.04, 81, -0.28);
      rim(ivory, a, b, 81, -0.28, 82, -0.33);
    }
  }
  for (let i = 0; i < 31; i++) {
    const a = 1.6 + i * 0.103;
    const [x, , z] = polar(89 + (i % 4) * 5, a, 0);
    palm(x, z, 10 + ((i * 5) % 8));
    const [u, , v] = polar(78, a, 0);
    box(ivory, u, -0.12, v, 0.13, 2.8, 0.13);
    taper([u, 2.4, v], 2.4, 1, 0.08, ivory, i % 2 ? red : 0x1195be);
  }
  for (const x of [-58, -36, -14, 14, 36, 58, 27]) {
    const rescue = x === 27;
    const [y, z] = rescue ? [5, 72] : [1, -84];
    for (const dx of [-3, 3])
      for (const dz of [-3, 3]) box(ivory, x + dx, -0.4, z + dz, 0.36, y + 1, 0.36);
    box(ivory, x, y, z, 10, 0.4, 9);
    box(rescue ? red : 0x168b98, x, y + 0.4, z, 7, 2, 7);
    box(navy, x, y + 2.4, z, 7, 1.6, 7);
    taper([x, y + 4, z], 6, 2.8, 0.1, rescue ? ivory : 0xb36830);
    if (rescue) {
      box(ivory, x, y + 6, z, 0.2, 4, 0.2);
      box(red, x + 1.4, y + 8.4, z, 3, 1.6, 0.15);
      beam(ivory, [x - 3, y, z - 4], [x - 5, 0, z - 6], 0.5);
    }
  }
  for (const x of [-46, 44]) palm(x, 63, 14);
  yacht(-23, 113, 0xffa039);
}
