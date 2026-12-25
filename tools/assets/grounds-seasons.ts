/** Offline landscapes and skylines for the exhibition grounds. Dimensions in metres. */
import type { Season } from '../../src/game/special-grounds.ts';
import { beam, box, type Point, polar, quad, rim } from './grounds-shapes.ts';

type Paint = Parameters<typeof quad>[0];
const tau = 2 * Math.PI,
  ice = 0xe4f7ff,
  ink = 0x263441,
  brass = 0xd4993a;
const palette = [0xfa4c64, 0xffb032, 0xffea8a, 0x40dacc, 0x4099eb, 0xa077ee];
const wave = (i: number) => 0.5 + 0.5 * Math.sin(74.3 * i + 1.27);
const each = (n: number, f: (i: number, a: number) => void) => {
  for (let i = 0; i < n; i++) f(i, (i * tau) / n);
};

// A stack of turned sections, with optional displaced centres for the funnel.
function ring(
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top: number,
  n = 12,
  dx = 0,
) {
  const p = (a: number, radius: number, rise: number): Point => [
    x + radius * Math.sin(a) + (rise ? dx : 0),
    y + rise,
    z + radius * Math.cos(a),
  ];
  each(n, (_, a) => {
    const b = a + tau / n;
    quad(c, p(a, r, 0), p(b, r, 0), p(b, top, h), p(a, top, h));
  });
}

function cupola(x: number, y: number, z: number, r: number, c: number) {
  let last = 0.8;
  for (const [level, next] of [1, 1.04, 0.97, 0.79, 0.49, 0.14, 0.025].entries()) {
    ring(c, x, y + level * 0.25 * r, z, last * r, r * 0.25, next * r, 20);
    last = next;
  }
  ring(brass, x, y + 1.74 * r, z, 0.07 * r, 0.42 * r, 0.01, 8);
}

function gateway(x: number, y: number, z: number, w: number, h: number) {
  for (const [i, c] of [0xc09255, 0xffedce, 0x574438, ink].entries()) {
    const width = w * (0.5 - i * 0.037);
    const peak = h * (1 - i * 0.046);
    const point = (j: number): Point => [
      x + width * j,
      y + peak * (0.54 + 0.46 * Math.sqrt(1 - Math.abs(j))),
      z - i * 0.065,
    ];
    const foot = (j: number): Point => [x + width * j, y, z - i * 0.065];
    for (let j = -8; j < 8; j++)
      quad(c, foot(j / 8), foot((j + 1) / 8), point((j + 1) / 8), point(j / 8));
  }
}

function monument(taj: boolean) {
  const stone = taj ? 0xfff6df : 0xe5b27c;
  const trim = taj ? 0xe1d1b7 : 0x965433;
  const span = taj ? 47 : 28;
  box(trim, 0, 0, 107, span + 24, 3, 49);
  box(stone, 0, 2.8, 107, span + 25, 0.6, 49);
  box(stone, 0, 3, 109, span, 18, 24);
  box(trim, 0, 20, 109, span + 2, 0.6, 25);
  box(stone, 0, 3, 96, 18, taj ? 22 : 18, 4);
  gateway(0, 3.3, 93.8, 15, taj ? 20 : 14);
  if (taj) {
    ring(stone, 0, 21, 109, 9, 6, 9, 26);
    cupola(0, 26, 109, 10, stone);
    box(0x46bfc1, 0, 0.04, 76, 9, 0.08, 13);
    for (const s of [-1, 1]) {
      box(trim, s * 4.7, 0, 76, 0.5, 0.26, 13);
      for (let i = 0; i < 5; i++)
        ring(0x265649, s * (7 + i * 0.5), 0, 70 + i * 2.8, 1, 5 + i * 0.68, 0.08, 8);
      for (const z of [101, 117]) {
        ring(stone, s * 16, 21, z, 3.3, 3, 3.3);
        cupola(s * 16, 24, z, 3.5, stone);
      }
      for (const x of [12.8, 19.6]) for (const y of [3.3, 11.8]) gateway(x * s, y, 96.9, 5, 7.4);
    }
  } else {
    for (let i = -3; i <= 3; i++) gateway(i * 3, 17.6, 93.8, 2.3, 2.9);
    box(trim, 0, 16.9, 97, 29, 0.7, 9);
  }
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const x = side * (taj ? 31 : 12),
        z = 108 + end * (taj ? 20 : 14),
        r = taj ? 1.8 : 3.2;
      ring(stone, x, 3, z, r, 29, r * 0.72);
      for (const y of [12, 21, 30]) {
        ring(trim, x, y, z, r, 0.65, r * 1.28);
        ring(stone, x, y + 0.65, z, r * 1.3, 0.55, r * 1.3);
      }
      ring(ink, x, 32, z, r * 0.74, 2.4, r * 0.74);
      each(8, (_, a) =>
        box(stone, x + r * 0.8 * Math.sin(a), 31, z + r * 0.8 * Math.cos(a), 0.38, 3.5, 0.38),
      );
      cupola(x, 34, z, r, stone);
    }
  // Garden wall and the old city behind the arcade.
  each(96, (i, a) => {
    const [x, , z] = polar(126, a, 0),
      h = 4 + wave(i) * (taj ? 4 : 10);
    box(taj ? 0xb26950 : i % 2 ? 0xd5966c : 0xc07453, x, 0, z, 9, h, 7, a);
    box(stone, x, h, z, 9.3, 0.5, 7.2, a);
    if (i % 5 === 1) cupola(x, h, z, 2.9, trim);
    const [u, , v] = polar(115, a, 0);
    ring(0x315e46, u, 0, v, 5, 4, 4, 8);
    ring(0x49754a, u, 4, v, 4, 3, 0.02, 8);
  });
  each(56, (i, a) => {
    if (Math.cos(a) > (taj ? 0.88 : 0.945)) return;
    const [x, , z] = polar(86, a, 0);
    if (taj) {
      ring(0x204c3b, x, 0, z, 2, 6 + wave(i) * 5, 0.06, 7);
    } else {
      const h = 4 + wave(i) * 7;
      box(i % 2 ? 0xbc7653 : 0xf4c488, x, 0, z, 10, h, 8, a);
      box(brass, x, h, z, 10.5, 0.42, 8.6, a);
      const [u, , v] = polar(81, a, 0);
      box(palette[i % 6]!, u, 3, v, 9, 0.45, 3.2, a);
      box(ink, u, 0, v, 7, 3, 0.4, a);
      for (const s of [-1, 1])
        box(ink, u + 2 * s * Math.cos(a), h - 1.9, v - 2 * s * Math.sin(a), 1.6, 1.45, 0.3, a);
    }
  });
}

function landscape(key: Season) {
  const cold = key === 'snow' || key === 'winter',
    sand = key === 'desert';
  const colours = cold
    ? [0x7293ac, 0x59738e, ice]
    : sand
      ? [0xbc6536, 0xe19753, 0xffc57d]
      : [0x294e5c, 0x48775d, 0x73a34e];
  // Two ridgelines, with a broken snow line on the higher peaks.
  each(120, (i, a) => {
    const ridge = (j: number, layer: number): Point => {
      const b = (j * tau) / 120;
      const peak =
        1 + 0.25 * Math.sin(6 * b) + 0.26 * Math.sin(11 * b) + (cold ? 0.46 : 0.11) * wave(j % 120);
      return polar(
        [80, 110, 127 + 5 * wave(j % 120), 151][layer]!,
        b,
        [
          0,
          7 + 3 * Math.cos(13 * b),
          10 + (cold ? 11 : 3) * wave(j % 120),
          (key === 'snow' ? 30 : sand ? 13 : 19) * peak + (cold ? 11 * wave((j % 120) * 6) : 0),
        ][layer]!,
      );
    };
    for (let j = 0; j < 3; j++)
      quad(
        cold && j === 2 && wave(i * 6) < 0.35 ? 0x89abc6 : colours[j]!,
        ridge(i, j),
        ridge(i + 1, j),
        ridge(i + 1, j + 1),
        ridge(i, j + 1),
      );
    if (cold || sand) rim(cold ? ice : 0xda985e, a, a + tau / 120, 66, 0.005, 83, 0.24);
  });
  if (cold || key === 'rain' || key === 'thunderstorm' || key === 'wind' || key === 'tornado') {
    each(cold ? 100 : key === 'wind' ? 47 : key === 'tornado' ? 35 : 78, (i, a) => {
      const [x, , z] = polar(81 + wave(i) * 12, a, 0),
        h = (6 + wave(i + 23) * 10) * (key === 'wind' || key === 'tornado' ? 0.53 : 1);
      box(0x543c28, x, 0, z, 0.66, 4, 0.66);
      for (let j = 0; j < 3; j++) {
        const y = h * (0.16 + 0.2 * j),
          r = h * (0.23 - 0.034 * j);
        ring(j === 1 ? 0x275c4d : 0x163f45, x, y, z, r, 0.45 * h, 0.03, 7);
        if (cold) ring(ice, x, y + 0.11 * h, z, r * 0.8, 0.36 * h, 0.04, 7);
      }
    });
  }
  if (key === 'winter' || key === 'rain' || key === 'tornado')
    each(key === 'winter' ? 12 : 8, (i, a) => {
      const [x, , z] = polar(78, a + 0.24, 0);
      box(cold ? 0x844633 : 0x99362c, x, 0, z, 11, 6, 8);
      for (const s of [-1, 1]) {
        box(cold ? { canopy: 0xffc355 } : ink, x + 3 * s, 2, z + 4 * s, 1.6, 1.6, 0.32);
        box(ink, x, 0, z + 4 * s, 1.85, 3.6, 0.35);
        quad(
          0x743f33,
          [x - 5.5, 6, z + 4 * s],
          [x + 5.5, 6, z + 4 * s],
          [x + 0.1, 10, z + 4 * s],
          [x - 0.1, 10, z + 4 * s],
        );
        box(cold ? { canopy: 0xffc355 } : ink, x - 3 * s, 2, z + 4 * s, 1.6, 1.6, 0.32);
        quad(
          cold ? ice : 0x333d50,
          [x, 10, z - 5],
          [x, 10, z + 5],
          [x + 6 * s, 6, z + 5],
          [x + 6 * s, 6, z - 5],
        );
      }
      box(0x6c3526, x + 2, 6, z, 1.2, 4 + (i % 3), 1);
    });
  if (sand)
    each(36, (i, a) => {
      const [x, , z] = polar(93, a, 0),
        h = i % 3 ? 7 : 12;
      box(0xad512a, x, 0, z, 17, h, 7, a);
      if (i % 3 === 0) {
        ring(0xe39b51, x, 0, z, 6, 14, 5);
        ring(0x9e4628, x, 13, z, 5.5, 1, 5.8);
        if (i % 2 === 0) cupola(x, 14, z, 3.6, 0xffcf77);
      }
      for (let j = -3; j <= 3; j++) {
        const [u, , v] = polar(90, a + j * 0.024, 0);
        box(0xd78e4f, u, h - 1, v, 1.25, 2.3, 3, a);
        box(ink, u * 0.993, h - 4, v * 0.993, 0.55, 2, 0.48, a);
      }
    });
  if (key === 'wind')
    each(10, (i, a) => {
      const [x, , z] = polar(104, a + 0.24, 0);
      ring(ice, x, 0, z, 1.45, 26, 0.55);
      const pivot: Point = [x, 26, z - Math.sign(z) * 1.5];
      each(3, (_, b) => {
        const phase = b + i * 1.2;
        beam(
          `rotor-${i}`,
          pivot,
          [x + 13 * Math.sin(phase), 26 + 13 * Math.cos(phase), pivot[2]],
          1.1,
        );
      });
    });
}

function storm(key: Season) {
  const neon = key === 'bijli';
  if (neon)
    each(67, (i, a) => {
      const [x, , z] = polar(99, a, 0),
        h = 5 + wave(i) * 17;
      box(0x20204d, x, 0, z, 9, h, 9, a);
      box({ canopy: palette[i % 6]! }, x, h, z, 9.2, 0.65, 9.2, a);
      for (let j = 3; j < h; j += 3)
        box({ canopy: 0x63b4cc }, x * 0.953, j, z * 0.953, 6, 0.52, 0.3, a);
    });
  if (key === 'thunderstorm' || key === 'tornado' || key === 'rain') {
    ring('clouds', 0, -5, 0, 120, 118, 1, 36);
    ring('clouds', 0, 113, 0, 1, 1, 0.001, 36);
  }
  if (key === 'tornado') {
    for (const side of [-1, 1]) {
      const bend = (i: number) => side * (26 + 4 * Math.sin(i * 0.28) + i * 0.46);
      const width = (i: number) => 2 + 0.028 * i * i;
      for (let i = 0; i < 26; i++) {
        ring(
          'funnel',
          bend(i),
          1.65 * i,
          side * 108,
          width(i),
          1.65,
          width(i + 1),
          18,
          bend(i + 1) - bend(i),
        );
      }
    }
  }
  if (key === 'thunderstorm' || neon)
    each(neon ? 12 : 6, (i, a) => {
      const [x, , z] = polar(110, a + 0.3, 0);
      const point = (j: number): Point => [x + 8 * wave(j + 3 * i) + j * 0.6, 44 - 3.3 * j, z];
      for (let j = 0; j < 11; j++) {
        const p = point(j);
        beam('lamp', p, point(j + 1), 0.41);
        if (j % 3 === 1) beam('lamp', p, [p[0] - 7, p[1] - 6, z], 0.17);
      }
    });
}

function balloons() {
  each(22, (i, a) => {
    const [x, , z] = polar(94, a, 0),
      y = 11 + 23 * wave(i);
    const c = palette[i % 6]!;
    ring(0x73568d, x, 1.5, z, 0.02, 6.5, 8);
    ring(0x58bd9b, x, 8, z, 8, 1, 0.01);
    for (const s of [-1, 1]) {
      box(ink, x + 3 * s, 9, z, 0.5, 2, 0.5);
      ring(palette[(i + 2) % 6]!, x + 3 * s, 10, z, 2, 4, 0.05, 8);
    }
    box(brass, x, y, z, 2, 1.5, 2);
    for (const s of [-1, 1]) beam(ink, [x + s, y, z], [x + 2 * s, y + 5, z], 0.16);
    ring(c, x, y + 4, z, 2, 5, 5);
    ring(0xffdeac, x, y + 9, z, 5, 2, 5);
    ring(c, x, y + 11, z, 5, 3, 3.8);
    ring(c, x, y + 14, z, 3.8, 1.8, 0.01);
  });
  for (const z of [-123, 123])
    each(64, (j, a) => {
      if (j >= 32) return;
      const p = (r: number, b: number): Point => [r * Math.cos(b), r * Math.sin(b), z];
      palette.forEach((c, i) => {
        const r = 45 - i * 1.6,
          b = a + tau / 64;
        quad({ canopy: c }, p(r, a), p(r, b), p(r - 1.6, b), p(r - 1.6, a));
      });
    });
}

export function seasons(key: Season) {
  if (key === 'taj' || key === 'charminar') monument(key === 'taj');
  else if (key === 'lalaland') balloons();
  else if (key !== 'bijli') landscape(key);
  storm(key);
  const snow = key === 'snow',
    rain = key === 'rain' || key === 'thunderstorm';
  if (snow || rain || key === 'tornado' || key === 'wind') {
    // Rain, flurries and drifting leaves at the edge of the oval. Each has its own phase.
    each(rain ? 2100 : snow ? 1100 : 440, (i, a) => {
      const [x, y, z] = polar(43 + 38 * wave(i * 2), a, 4 + 31 * wave(i * 3));
      const w = snow ? 0.23 : rain ? 0.12 : 0.34;
      const h = snow ? 0.18 : rain ? 1.08 : 0.11;
      const d = rain ? -0.31 : 0;
      quad('weather', [x, y, z], [x + w, y, z], [x + w + d, y + h, z], [x + d, y + h, z]);
    });
  }
}
