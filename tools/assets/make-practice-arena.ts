/** Author the 2027 ovals from the same terrace, roof, tower and board components. */
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { Vector3 } from 'three';
import { TERRACES, terraceRow, terraceRows } from '../../src/game/stadium-seating.ts';
import { GROUND } from '../../src/sim/agents/field.ts';
import { PITCH } from '../../src/sim/units.ts';

type Point = [number, number, number];
type Batch = {
  positions: number[];
  normals: number[];
  indices: number[];
  uv: number[];
  shade: number[];
};
const materials = {
  apron: [0.11, 0.29, 0.11],
  concrete: [0.36, 0.39, 0.42],
  shadow: [0.035, 0.072, 0.086],
  teal: [0.028, 0.29, 0.34],
  blue: [0.035, 0.12, 0.32],
  gold: [0.78, 0.35, 0.052],
  roof: [0.78, 0.81, 0.76],
  white: [0.93, 0.94, 0.82],
  rope: [0.77, 0.12, 0.045],
  led: [0.07, 0.09, 0.12],
  screen: [0.08, 0.11, 0.17],
  lamp: [0.84, 0.89, 0.91],
  bank: [0.09, 0.22, 0.123],
  grounds: [0.126, 0.195, 0.121],
  water: [0.062, 0.16, 0.21],
  cushion: [0.69, 0.72, 0.65],
  brick: [0.42, 0.144, 0.085],
  glass: [0.17, 0.3, 0.35],
  sky: [0.1, 0.5, 0.66],
  metal: [0.38, 0.48, 0.5],
} as const;
type Surface = keyof typeof materials;
const batches = new Map<Surface, Batch>();
const TAU = Math.PI * 2;
const centre = GROUND.centre.z;
const VENUES = {
  practice: { rows: 10, roof: 'full', open: [], shade: false },
  markings: { rows: 0, roof: 'full', open: [], shade: false },
  horizon: { ...TERRACES.stadium, roof: 'full', shade: true },
  coastal: { ...TERRACES.coastal, roof: 'one-side', shade: true },
  riverside: { ...TERRACES.riverside, roof: 'pavilions', shade: true },
  'vca-sadar': { ...TERRACES['vca-sadar'], roof: 'pavilions', shade: true },
  'vca-jamtha': { ...TERRACES['vca-jamtha'], roof: 'pavilions', shade: true },
  wankhede: { ...TERRACES.wankhede, roof: 'full', shade: true },
  eden: { ...TERRACES.eden, roof: 'one-side', shade: true },
  lords: { ...TERRACES.lords, roof: 'pavilions', shade: true },
  mcg: { ...TERRACES.mcg, roof: 'full', shade: true },
} as const;
const venueKey = process.argv[2] ?? 'practice';
if (!Object.hasOwn(VENUES, venueKey)) throw new Error(`Unknown venue ${venueKey}`);
const venue = VENUES[venueKey as keyof typeof VENUES];
const profile = 'profile' in venue ? venue.profile : undefined;
const file =
  venueKey === 'practice'
    ? 'practice-arena'
    : venueKey === 'markings'
      ? 'playing-markings'
      : `venue-${venueKey}`;
const palettes: Record<string, Partial<Record<Surface, readonly [number, number, number]>>> = {
  coastal: { teal: [0.1, 0.46, 0.5], blue: [0.09, 0.23, 0.32], roof: [0.88, 0.9, 0.84] },
  riverside: { teal: [0.09, 0.28, 0.23], blue: [0.18, 0.26, 0.42], roof: [0.31, 0.13, 0.095] },
  'vca-sadar': {
    concrete: [0.66, 0.66, 0.6],
    teal: [0.24, 0.31, 0.28],
    blue: [0.19, 0.26, 0.27],
    gold: [0.78, 0.58, 0.24],
    roof: [0.19, 0.39, 0.37],
  },
  'vca-jamtha': {
    teal: [0.04, 0.41, 0.35],
    blue: [0.065, 0.25, 0.62],
    gold: [0.83, 0.59, 0.12],
    roof: [0.65, 0.81, 0.79],
    brick: [0.47, 0.1, 0.13],
  },
  wankhede: { teal: [0.07, 0.38, 0.66], blue: [0.09, 0.26, 0.58], roof: [0.89, 0.92, 0.95] },
  eden: { teal: [0.23, 0.12, 0.48], blue: [0.39, 0.14, 0.34], gold: [0.79, 0.64, 0.18] },
  lords: { teal: [0.22, 0.29, 0.27], blue: [0.35, 0.42, 0.41], roof: [0.85, 0.8, 0.65] },
  mcg: { teal: [0.1, 0.28, 0.23], blue: [0.075, 0.17, 0.22], gold: [0.44, 0.58, 0.28] },
};
const palette = palettes[venueKey];
const polar = (radius: number, angle: number, y: number): Point => [
  radius * Math.sin(angle),
  y,
  centre + radius * Math.cos(angle),
];

function quad(material: Surface, a: Point, b: Point, c: Point, d: Point, exposure = 1) {
  let batch = batches.get(material);
  if (!batch) {
    batch = { positions: [], normals: [], indices: [], uv: [], shade: [] };
    batches.set(material, batch);
  }
  const first = batch.positions.length / 3;
  const normal = new Vector3()
    .fromArray(b)
    .sub(new Vector3().fromArray(a))
    .cross(new Vector3().fromArray(c).sub(new Vector3().fromArray(a)))
    .normalize()
    .toArray();
  for (const point of [a, b, c, d]) {
    batch.positions.push(...point);
    batch.normals.push(...normal);
    batch.shade.push(exposure, exposure, exposure);
  }
  batch.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
  batch.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

function rim(
  material: Surface,
  a: number,
  b: number,
  r0: number,
  y0: number,
  r1: number,
  y1: number,
  exposure = 1,
) {
  quad(material, polar(r0, a, y0), polar(r0, b, y0), polar(r1, b, y1), polar(r1, a, y1), exposure);
}

// The playing surface and scoring boundary meet at the rope. The apron leads to the stands.
for (let segment = 0; segment < 160; segment++) {
  const a = (TAU * segment) / 160;
  const b = (TAU * (segment + 1)) / 160;
  const r = GROUND.boundaryRadius;
  const colour = segment % 8 < 5 ? 'white' : 'rope';
  rim('apron', a, b, r - 1, -0.005, 72, -0.005);
  rim(colour, a, b, r - 0.105, 0.019, r, 0.14);
  rim(colour, a, b, r, 0.14, r + 0.105, 0.019);
  if (venueKey !== 'practice') {
    const start = a + 0.004;
    const end = b - 0.004;
    rim('cushion', start, end, r + 0.43, 0.025, r + 0.49, 0.22);
    rim('cushion', start, end, r + 0.49, 0.22, r + 0.82, 0.22);
    rim('cushion', start, end, r + 0.82, 0.22, r + 0.88, 0.025);
  }
  if (venue.shade) {
    rim('grounds', a, b, r - 0.1, -0.045, 183, -0.045);
    if (venueKey === 'coastal' && (segment < 31 || segment >= 129)) {
      rim('water', a, b, 96, -0.025, 182, -0.025, segment % 3 === 0 ? 0.87 : 1);
    } else if (venueKey === 'riverside' && segment >= 24 && segment <= 60) {
      rim('water', a, b, 101 + 5 * Math.sin(a * 5), -0.025, 114 + 5 * Math.sin(b * 5), -0.025);
    }
  }
  if (venue.shade && segment % 5 === 0) {
    rim('shadow', a, b + 0.11, r + 3.05, 0, r + 3.05, 0.93);
    rim('led', b + 0.11, a, r + 3.02, 0.21, r + 3.02, 0.84);
  }
}

// The 30-yard line is two semicircles joined by tangents parallel to the pitch.
function dot(x: number, z: number) {
  const y = 0.012;
  quad(
    'white',
    [x - 0.17, y, z - 0.17],
    [x - 0.17, y, z + 0.17],
    [x + 0.17, y, z + 0.17],
    [x + 0.17, y, z - 0.17],
  );
}
const circle = GROUND.circleRadius;
for (const end of [0, PITCH.length]) {
  const outward = end === 0 ? -1 : 1;
  for (let step = 0; step <= 46; step++) {
    const angle = (step * Math.PI) / 46;
    dot(circle * Math.cos(angle), end + outward * circle * Math.sin(angle));
  }
}
for (let step = 1; step < 11; step++)
  for (const side of [-1, 1]) dot(side * circle, (PITCH.length * step) / 11);

// Curved terraces are broken by entrance aisles, with a separate upper gallery and roof.
const tall = venue.rows > 11;
const high = venue.rows >= 9;
const top = terraceRow(venue.rows - 1);
const canopyHeight = tall ? top.height + 3.7 : high ? 12.4 : venue.rows >= 7 ? 8.5 : 6.35;
const canopyRear = tall ? top.radius + 2.9 : high ? 85.2 : venue.rows >= 7 ? 83 : 79;
const jamthaSeats: Surface[] = ['sky', 'blue', 'gold', 'blue', 'teal', 'sky', 'gold', 'blue'];

function sadarTerrace(start: number, end: number, rows: number) {
  const last = terraceRow(rows - 1, 'sadar');
  const back = last.radius + 1.12;
  rim('white', start, end, back, 0, back, last.height + 0.15);
  rim('metal', start, end, back - 0.04, last.height + 0.77, back - 0.04, last.height + 0.85);
  rim('metal', start, start + 0.003, back, last.height + 0.08, back, last.height + 0.85);
  if (rows > 4) {
    rim('white', start, end, 75.1, 2.5, 75.1, 2.82);
    rim('shadow', start, end, 75.1, 2.47, 77.5, 2.52);
    rim('white', start, end, 77.57, 2.54, 77.57, 4.17);
    rim('glass', start + 0.012, end - 0.009, 77.51, 2.84, 77.51, 3.88);
  }
}

function jamthaTerrace(start: number, end: number, pavilion: boolean) {
  const edge = pavilion ? 18.2 : 13.8;
  const front = pavilion ? 77.4 : 77.8;
  const rear = pavilion ? 93 : 90;
  rim('roof', start, end, front, edge, rear - 2.4, edge - 0.7);
  rim('roof', start, end, rear - 2.4, edge - 0.7, rear, edge - 1.55);
  rim('shadow', start, end, front, edge - 0.22, front, edge);
  rim('metal', start, start + 0.007, front, edge - 0.22, rear, edge - 1.77);
  const outer = rear + 0.12;
  rim('concrete', start, end, outer, 0, outer, edge - 1.55);
  rim('glass', start, end, outer + 0.08, 2.9, outer + 0.08, edge - 2.15);
  for (const floor of [3.1, 6.8, 10.5])
    rim('white', start, end, outer + 0.16, floor, outer + 0.16, floor + 0.34);
  rim('metal', start, start + 0.008, outer + 0.1, 0, outer + 0.1, edge - 1.25);
  if (pavilion) {
    for (const [level, glassFront] of [
      [5.25, 77.9],
      [9.9, 85.4],
    ] as const) {
      rim('glass', start, end, glassFront, level - 1.06, glassFront, level + 0.44);
      rim('white', start, end, glassFront - 0.11, level + 0.42, glassFront - 0.11, level + 0.7);
    }
    rim('brick', start, end, 71.13, 1.39, 71.13, 1.73);
  }
}

for (let bay = 0; bay < (venue.rows > 0 ? 16 : 0); bay++) {
  const gap = profile === 'jamtha' ? 0.008 : profile === 'sadar' ? 0.018 : 0.029;
  const a = (TAU * bay) / 16 + gap;
  const b = (TAU * (bay + 1)) / 16 - gap;
  const rows = terraceRows(venue, bay);
  if (!rows) {
    rim('bank', a, b, 70.9, 0.05, 82, 2.8, 0.94);
    rim('bank', a, b, 82, 2.8, 95, 0.04, 0.83);
    continue;
  }
  const roofed =
    !profile && (venue.roof === 'full' || (venue.roof === 'one-side' ? bay >= 8 : bay % 2 === 0));
  for (let section = 0; section < 7; section++) {
    const start = a + ((b - a) * section) / 7;
    const end = a + ((b - a) * (section + 1)) / 7;
    rim('shadow', start, end, 71, 0, 71, 1.08);
    rim(profile ? 'white' : 'gold', start, end, 70.98, 1.08, 70.98, 1.43);
    for (let row = 0; row < rows; row++) {
      const upper = row >= 6;
      const { radius: r, height: rise } = terraceRow(row, profile);
      const exposure = venue.shade
        ? Math.max(
            0.65,
            (row > 5 && roofed ? 0.7 : 0.9) - (section === 0 || section === 6 ? 0.06 : 0),
          )
        : 1;
      rim('concrete', start, end, r, rise, r + 1.12, rise, exposure);
      rim('shadow', start, end, r + 1.12, rise, r + 1.12, rise + 0.57, exposure);
      const blocks = profile ? 4 : 5;
      for (let seat = 0; seat < blocks; seat++) {
        const from = start + ((end - start) * (seat + 0.12)) / blocks;
        const to = start + ((end - start) * (seat + 0.84)) / blocks;
        const accent = (bay * 5 + row * 7 + seat * 3 + section) % 23;
        const paint =
          profile === 'jamtha'
            ? (jamthaSeats[
                (bay * 2 + Math.floor(section / 3) + (upper ? 3 : 0)) % jamthaSeats.length
              ] ?? 'blue')
            : profile === 'sadar'
              ? upper
                ? 'blue'
                : 'teal'
              : accent < 3
                ? 'gold'
                : accent < 6
                  ? 'roof'
                  : upper
                    ? 'blue'
                    : 'teal';
        rim(paint, from, to, r + 0.42, rise + 0.055, r + 0.87, rise + 0.055, exposure);
        rim(paint, from, to, r + 0.87, rise + 0.055, r + 0.98, rise + 0.37, exposure);
      }
    }
    if (profile === 'sadar') sadarTerrace(start, end, rows);
    if (profile === 'jamtha') jamthaTerrace(start, end, rows > 12);
    if (roofed) {
      const span = canopyRear;
      if (venueKey === 'wankhede') {
        const edge = (index: number) => canopyHeight + (3.5 - Math.abs(3.5 - index)) * 0.7;
        quad(
          'roof',
          polar(76.8, start, edge(section)),
          polar(76.8, end, edge(section + 1)),
          polar(span - 3, end, canopyHeight + 1.3),
          polar(span - 3, start, canopyHeight + 1.3),
        );
      } else {
        rim('roof', start, end, 76.8, canopyHeight, span - 3, canopyHeight + 1.3);
        rim('shadow', start, end, 76.8, canopyHeight - 0.22, 76.8, canopyHeight);
      }
      rim('roof', start, end, span - 3, canopyHeight + 1.3, span, canopyHeight - 0.1);
      if (high) {
        rim('roof', start, end, 77.69, 4.85, 77.69, 5.07);
        rim('blue', start, end, 83.79, 8.3, 83.79, 10.4);
      }
      if (tall) {
        rim('glass', start, end, 88.84, 8.85, 88.84, 10.7);
        rim('roof', start, end, 88.8, 10.67, 88.8, 10.91);
      }
    }
  }
  if (roofed) {
    for (const column of [a + 0.01, b - 0.024]) {
      const height = canopyHeight + (high ? 0.7 : venue.rows >= 7 ? 0.7 : 0.55);
      const r = tall ? canopyRear - 1.3 : high ? 83.9 : 77;
      rim('roof', column, column + 0.014, r, 3.5, r, height);
      rim('concrete', column, column + 0.014, 71, 0, 71, 4.4);
    }
  }
}

if (venueKey === 'lords') {
  const direction = Math.PI;
  for (let bay = 0; bay < 18; bay++) {
    const a = direction + (bay - 9) * 0.043;
    const b = a + 0.043;
    const r = 76.3;
    const eaves = 9.1;
    const crown = eaves + (bay % 6 === 2 || bay % 6 === 3 ? 3.1 : 1.4);
    rim('brick', a, b, r, 0, r, eaves);
    rim('glass', a + 0.009, b - 0.009, r - 0.06, eaves - 3.05, r - 0.06, eaves - 0.9);
    rim('shadow', a, b, r - 0.45, eaves - 3.17, r, eaves - 3.17);
    rim('roof', a, b, r - 0.5, eaves, r + 4.2, crown);
    rim('roof', a, b, r + 4.2, crown, r + 9, eaves);
    rim('brick', b, a, r + 9, 0, r + 9, eaves);
    const nose = 76.1 + Math.abs(bay - 8.5) * 0.09;
    rim('shadow', a - Math.PI, b - Math.PI, 80, 0, 80, 10);
    rim('glass', a - Math.PI, b - Math.PI, nose, 10.6, nose, 13.65);
    rim('white', a - Math.PI, b - Math.PI, nose, 13.65, 83.5, 14.3);
    rim('white', a - Math.PI, b - Math.PI, nose, 10.6, 83.5, 9.8);
  }
}

function wall(
  material: Surface,
  x: number,
  z: number,
  width: number,
  from: number,
  to: number,
  side = 1,
) {
  quad(
    material,
    [x + (side * width) / 2, from, z],
    [x - (side * width) / 2, from, z],
    [x - (side * width) / 2, to, z],
    [x + (side * width) / 2, to, z],
  );
}

function sadarPavilion(side: number) {
  const z = centre + side * 77.9;
  const main = side === 1;
  const width = main ? 42 : 34;
  const eaves = main ? 7.1 : 6.5;
  wall('white', 0, z, width, 0.1, eaves, side);
  wall('shadow', 0, z - side * 0.22, width - 1.2, 0.45, 2.38, side);
  wall('white', 0, z - side * 0.32, width, 2.25, 2.72, side);
  for (let bay = 0; bay < 10; bay++) {
    const x = (bay - 4.5) * (width / 10);
    wall('glass', x, z - side * 0.1, width / 10 - 0.4, 3, 4.36, side);
    wall('glass', x, z - side * 0.1, width / 10 - 0.72, 5, eaves - 0.4, side);
    wall('white', x, z - side * 0.36, 0.29, 0.2, eaves, side);
  }
  const lean = z + side * 7;
  quad(
    'roof',
    [-width / 2, eaves, z - side * 1.3],
    [width / 2, eaves, z - side * 1.3],
    [width / 2, eaves + 0.48, lean],
    [-width / 2, eaves + 0.48, lean],
  );
  wall('white', 0, lean, width, 0, eaves + 0.48, -side);
  for (const x of [-width / 2, width / 2])
    quad('white', [x, 0, z], [x, 0, lean], [x, eaves + 0.48, lean], [x, eaves, z]);
  if (main) {
    // The pavilion veranda has a row of small, green-edged gables.
    const front = z - 8.1;
    const rear = z - 5.2;
    for (const x of [-13, -6.5, 0, 6.5, 13]) {
      const ridge: Point = [x, 3.38, front];
      quad(
        'gold',
        [x - 3.23, 2.67, front],
        [x + 3.23, 2.67, front],
        [x + 0.16, 3.34, front],
        [x - 0.16, 3.34, front],
      );
      quad('roof', [x - 3.23, 2.69, front], ridge, [x, 3.38, rear], [x - 3.23, 2.69, rear]);
      quad('roof', ridge, [x + 3.23, 2.69, front], [x + 3.23, 2.69, rear], [x, 3.38, rear]);
      wall('white', x - 3.18, front, 0.2, 0, 2.7);
    }
    wall('roof', 16.15, front, 0.2, 0, 2.7);
  } else {
    wall('shadow', -7, z + 0.18, 16, 6.45, 8.82, side);
    wall('glass', -7, z + 0.25, 14.8, 6.82, 8.41, side);
    wall('roof', -7, z + 0.48, 16.5, 8.68, 9.03, side);
  }
}

if (venue.shade) {
  for (const side of [-1, 1]) {
    if (profile === 'sadar') sadarPavilion(side);
    const z = centre + side * 72;
    const oldGround = profile === 'sadar';
    const board = oldGround ? 6.5 : 12.5;
    const boardWidth = oldGround ? 10.5 : 16.1;
    const boardX = oldGround ? 19 * side : 0;
    wall('white', 0, z - side * 3, oldGround ? 16 : 12.5, 0.15, oldGround ? 3.55 : 5.2, side);
    wall('shadow', boardX, z, boardWidth, board - 6.5, board, side);
    wall('screen', boardX, z - side * 0.16, boardWidth - 1.4, board - 5.95, board - 0.6, side);
    for (const x of [-5.5, 5.5])
      wall('concrete', boardX + x, z + side * 0.3, 1, 0, board - 6.4, side);
  }
  for (const angle of [0.7, 2.3, 3.8, 5.4]) {
    const height = profile === 'jamtha' ? 31 : venue.rows >= 9 ? 25 : 21.5;
    const [x, , z] = polar(85, angle, 0);
    wall('concrete', x, z, 1.85, 0, height);
    wall('roof', x, z - 0.15, 2.8, height - 3.8, height - 2.9);
    wall('shadow', x, z, 7.5, height - 0.8, height + 2.2);
    for (let lamp = 0; lamp < 5; lamp++) {
      wall('lamp', x + (lamp - 2) * 1.35, z - 0.06, 1.12, height - 0.39, height + 1.8);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 41;
    const z = centre - 54;
    wall('shadow', x, z - 0.5, 8.1, 0.4, 2.55);
    wall('teal', x, z + 0.3, 7.4, 0.42, 1.04);
    quad(
      'roof',
      [x - 4.2, 2.55, z - 0.9],
      [x + 4.2, 2.55, z - 0.9],
      [x + 4.2, 2.25, z + 1.65],
      [x - 4.2, 2.25, z + 1.65],
    );
  }
}

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene(file);
for (const [surface, { positions, normals, indices, uv, shade }] of batches) {
  const material = doc
    .createMaterial(surface)
    .setBaseColorFactor([...(palette?.[surface] ?? materials[surface]), 1])
    .setRoughnessFactor(0.93)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  const mesh = doc.createMesh(surface);
  const primitive = doc
    .createPrimitive()
    .setMaterial(material)
    .setAttribute(
      'POSITION',
      doc.createAccessor().setType('VEC3').setArray(Float32Array.from(positions)).setBuffer(buffer),
    )
    .setAttribute(
      'NORMAL',
      doc.createAccessor().setType('VEC3').setArray(Float32Array.from(normals)).setBuffer(buffer),
    )
    .setIndices(
      doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(indices)).setBuffer(buffer),
    );
  if (venue.shade) {
    primitive.setAttribute(
      'COLOR_0',
      doc.createAccessor().setType('VEC3').setArray(Float32Array.from(shade)).setBuffer(buffer),
    );
    if (surface === 'led' || surface === 'screen') {
      primitive.setAttribute(
        'TEXCOORD_0',
        doc.createAccessor().setType('VEC2').setArray(Float32Array.from(uv)).setBuffer(buffer),
      );
    }
  }
  mesh.addPrimitive(primitive);
  scene.addChild(doc.createNode(surface).setMesh(mesh));
}
await new NodeIO().write(join(import.meta.dirname, `../../assets/src/ground/${file}.glb`), doc);
