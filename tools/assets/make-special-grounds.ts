/** Build the six Beyond the stadium scenes offline. Pass a venue key for one. */
import { SPECIAL } from '../../src/game/special-grounds.ts';
import { TERRACES, terraceRow, terraceRows } from '../../src/game/stadium-seating.ts';
import { GROUND } from '../../src/sim/agents/field.ts';
import { PITCH } from '../../src/sim/units.ts';
import { localGround } from './grounds-local.ts';
import { seaGround } from './grounds-sea.ts';
import { beam, box, polar, quad, rim, save } from './grounds-shapes.ts';

const tau = 2 * Math.PI;
const ink = 0x152b3b,
  light = 0xe8ecda,
  gold = 0xffad28,
  steel = 0x45607a;
const r = GROUND.boundaryRadius;

function rooftop() {
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72,
      b = a + tau / 72;
    rim(ink, a, b, 75, 0, 75, -75);
    rim(0x19243b, a, b, 75, -62, 174, -62);
    rim(0x374862, a, b, 146, -65, 146, 4 + ((i * 47) % 15));
    for (const u of [a, a + 0.034, a + 0.068])
      rim(0x273c55, u, u + 0.032, 144, -65, 144, (u * 38) % 11);
    rim(gold, a, b, 74.1, 0.01, 74.4, 0.01);
    rim(steel, a, b, 74.8, 0.85, 74.8, 1);
    beam(steel, polar(74.8, a, 0), polar(74.8, a, 1), 0.14);
    if (i % 4 === 0) beam('lamp', polar(74.8, a, 1), polar(74.8, a, 1.28), 0.28);
    // Multiple elevations leave streets and lower roof decks visible from above.
    const t = a + 0.03,
      far = i % 2 === 0;
    const w = far ? 14 : 9,
      d = far ? 132 : 101;
    const h = far ? 12 + 17 * Math.sin(i * 13.21) : 3 + 12 * Math.sin(5.3 * i);
    const [x, , z] = polar(d, t, 0);
    box(far ? 0x708399 : ink, x, -66, z, w, 66 + h, 11, t);
    box(steel, x, h, z, w * 0.54, 2, 5, t);
    if (far) beam(steel, [x, h, z], [x, h + 6, z], 0.43);
    for (let j = 0; j < 14; j++) {
      const y = h - j * 2.6;
      rim(steel, t - 0.047, t + 0.047, d - 5.6, y - 1.7, d - 5.6, y);
      for (let k = -2; k <= 2; k++) {
        const angle = t + k * 0.018;
        rim(
          (i * k + j * 3) % 7 === 0 ? 'lamp' : 0x203d58,
          angle - 0.007,
          angle + 0.007,
          d - 5.68,
          y - 1.4,
          d - 5.68,
          y - 0.28,
        );
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 85;
    box(ink, x, -26, 0, 24, 26, 26);
    for (let j = 0; j < 48; j++) {
      const mark = (a: number, rad: number): [number, number, number] => [
        x + rad * Math.cos(a),
        0.08,
        rad * Math.sin(a),
      ];
      const a = (tau * j) / 48,
        b = (tau * (j + 1)) / 48;
      quad(gold, mark(a, 9), mark(b, 9), mark(b, 8.4), mark(a, 8.4));
    }
    for (const u of [-3, 3]) box(light, x + u, 0.02, 0, 1.55, 0.06, 11);
    box(light, x, 0.02, 0, 5, 0.06, 1.55);
  }
}

function dome() {
  const shell = (j: number) =>
    [90 * Math.cos((j * Math.PI) / 28), 16 + 58 * Math.sin((j * Math.PI) / 28)] as const;
  for (let i = 0; i < 96; i++) {
    const a = (tau * i) / 96,
      b = (tau * (i + 1)) / 96;
    rim(ink, a, b, 90, -0.1, 90, 16);
    rim(i % 2 ? 0x109da9 : steel, a, b, 89.8, 11, 89.8, 14);
    rim('lamp', a, b - 0.005, 89, 14, 89, 14.6);
    for (let j = 0; j < 14; j++) {
      const [d, y] = shell(j),
        [e, h] = shell(j + 1);
      rim((j + i) % 2 ? 0x385778 : 0x496783, a, b, d, y, e, h);
      rim(j % 4 === 0 ? 'lamp' : steel, a, b, d * 0.98, y - 0.15, d * 0.98, y + 0.18);
      if (i % 3 === 0) {
        beam(light, polar(d, a, y - 0.65), polar(e, a, h - 0.65), 0.65);
        beam(steel, polar(d, a, y - 1.9), polar(e, b, h - 0.65), 0.31);
      }
    }
  }
}

for (const key of Object.keys(SPECIAL) as (keyof typeof SPECIAL)[]) {
  if (process.argv[2] && key !== process.argv[2]) continue;
  const sky = key === 'rooftop',
    indoor = key === 'dome',
    sea = key === 'offshore' || key === 'beach';
  const shade = indoor ? ink : sky ? steel : key === 'offshore' ? 0xa9c3be : SPECIAL[key].colour;
  for (let i = 0; i < 160; i++) {
    const a = (tau * i) / 160,
      b = (tau * (i + 1)) / 160;
    rim(shade, a, b, r - 1, -0.024, sky || sea ? 75 : 165, -0.024);
    rim(i % 6 < 3 ? light : 0xe33539, a, b, r - 0.12, 0.01, r, 0.16);
    rim(light, a, b, r, 0.16, r + 0.12, 0.01);
    if (sea && (key === 'offshore' || i < 40 || i >= 120)) rim('sea', a, b, 74, -0.35, 1950, -0.35);
    if (key === 'offshore') rim(i % 5 ? ink : gold, a, b, 75, 0, 75, -0.57);
    if (i % 4 === 0 && (indoor || (i % 40 >= 8 && i % 40 < 31))) {
      rim(ink, a, a + 0.15, 68.1, 0, 68.1, 0.89);
      rim('led', a + 0.15, a, 68, 0.09, 68, 0.83);
    }
    for (let row = 0; row < terraceRows(TERRACES[key], Math.floor(i / 10)); row++) {
      const { radius: d, height: h } = terraceRow(row);
      rim(indoor ? 0x26668a : 0x9f6f44, a, b, d - 0.28, 0, d - 0.28, h);
      rim(row % 3 === 0 ? gold : light, a, b, d - 0.28, h, d + 1, h);
    }
  }
  for (const side of [-1, 1]) {
    const z = (side * PITCH.length) / 2;
    const dot = (x: number, y: number) =>
      quad(
        light,
        [x - 0.18, 0.012, y - 0.18],
        [x + 0.18, 0.012, y - 0.18],
        [x + 0.18, 0.012, y + 0.18],
        [x - 0.18, 0.012, y + 0.18],
      );
    for (let j = 0; j <= 46; j++) {
      const [x, , dz] = polar(GROUND.circleRadius, (j * Math.PI) / 46 - Math.PI / 2, 0);
      dot(x, z + side * dz);
    }
    for (let j = 1; j < 11; j++) dot(side * GROUND.circleRadius, PITCH.length * (j / 11 - 0.5));
    const a = side > 0 ? 0.66 : Math.PI + 0.66;
    for (const b of [a - 0.075, a + 0.075]) beam(steel, polar(70, b, 0), polar(70, b, 5.5), 0.27);
    rim('screen', a + 0.09, a - 0.09, 69.5, 1.58, 69.5, 5.9);
  }
  if (sky) rooftop();
  else if (indoor) dome();
  else if (sea) seaGround(key === 'offshore');
  else localGround(key === 'lagaan');
  await save(key);
}
