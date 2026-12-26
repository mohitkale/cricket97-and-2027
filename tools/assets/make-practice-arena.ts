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
  dharamshala: { ...TERRACES.dharamshala, roof: 'open', shade: true },
  ahmedabad: { ...TERRACES.ahmedabad, roof: 'ring', shade: true },
  lords: { ...TERRACES.lords, roof: 'pavilions', shade: true },
  mcg: { ...TERRACES.mcg, roof: 'full', shade: true },
} as const;
const venueKey = process.argv[2] ?? 'practice';
if (!Object.hasOwn(VENUES, venueKey)) throw new Error(`Unknown venue ${venueKey}`);
const venue = VENUES[venueKey as keyof typeof VENUES];
const hills = venue.roof === 'open';
const ring = venue.roof === 'ring';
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
  dharamshala: {
    teal: [0.07, 0.53, 0.23],
    blue: [0.04, 0.33, 0.74],
    gold: [0.98, 0.74, 0.06],
    roof: [0.63, 0.025, 0.023],
    glass: [0.033, 0.16, 0.21],
    sky: [0.35, 0.5, 0.66],
    metal: [0.13, 0.23, 0.33],
    bank: [0.055, 0.16, 0.12],
  },
  ahmedabad: { gold: [1, 0.22, 0.014], blue: [0.018, 0.105, 0.46], roof: [0.95, 0.98, 1] },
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
  // These grounds share one matte finish. Bake the paint into the vertex
  // colours, leaving only the three live surfaces with their own draw call.
  const bake = (hills || ring) && !['lamp', 'screen', 'led'].includes(material);
  const [red, green, blue] = bake ? (palette?.[material] ?? materials[material]) : [1, 1, 1];
  if (bake) material = 'concrete';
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
    batch.shade.push(red * exposure, green * exposure, blue * exposure);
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

function jamthaTerrace(start: number, end: number) {
  const edge = 13.8;
  const front = 77.8;
  const rear = 90;
  rim('roof', start, end, front, edge, rear - 2.4, edge - 0.7);
  rim('roof', start, end, rear - 2.4, edge - 0.7, rear, edge - 1.55);
  rim('roof', start, end, front, edge - 0.34, front, edge);
  rim('metal', start, end, front, edge - 0.34, rear, edge - 1.58, 0.67);
  rim('metal', start, start + 0.007, front, edge - 0.22, rear, edge - 1.77);
  const outer = rear + 0.12;
  rim('concrete', start, end, outer, 0, outer, edge - 1.55);
  rim('glass', start, end, outer + 0.08, 2.9, outer + 0.08, edge - 2.15);
  for (const floor of [3.1, 6.8, 10.5])
    rim('white', start, end, outer + 0.16, floor, outer + 0.16, floor + 0.34);
  rim('metal', start, start + 0.008, outer + 0.1, 0, outer + 0.1, edge - 1.25);
}

// A stairwell sits entirely in the unoccupied aisle between two seating bays.
// Its landing follows the rake, including the taller Jamtha and Sadar steps.
function stairHead(axis: number, gap: number, rows: number) {
  const row = Math.min(4, rows - 1);
  const { radius: r, height: y } = terraceRow(row, profile);
  const half = Math.min(0.018, gap * 0.84);
  const a = axis - half,
    b = axis + half;
  const lintel = y + 1.97;
  rim('shadow', a, b, r + 0.43, y - 0.18, r + 0.43, lintel, 0.32);
  rim('concrete', a - 0.002, b + 0.002, r - 0.24, lintel, r + 1.02, lintel + 0.18);
  rim('roof', a - 0.002, b + 0.002, r - 0.24, lintel - 0.2, r - 0.24, lintel);
  for (const angle of [a, b]) {
    quad(
      'concrete',
      polar(r - 0.2, angle, y - 0.27),
      polar(r + 0.48, angle, y - 0.27),
      polar(r + 0.48, angle, lintel),
      polar(r - 0.2, angle, lintel),
      0.62,
    );
    rim('metal', angle - 0.0009, angle + 0.0009, r - 0.22, y - 0.23, r - 0.22, lintel);
    // Handrails follow the flight down to the lower concourse.
    quad(
      'metal',
      polar(71, angle, 2.25),
      polar(r - 0.21, angle, y + 0.8),
      polar(r - 0.21, angle, y + 0.91),
      polar(71, angle, 2.36),
    );
    rim('metal', angle - 0.0008, angle + 0.0008, 71, 1.41, 71, 2.32);
  }
  rim('teal', axis - 0.006, axis + 0.006, r - 0.27, lintel - 0.42, r - 0.27, lintel - 0.17, 1.7);
}

function lightTower(axis: number, height: number) {
  // Square lattice mast with tapered chords. The tilted bank faces the pitch.
  const at = (x: number, y: number, depth = 0) => polar(85 + depth, axis + x / 85, y);
  const steel = (x: number, y: number, u: number, v: number, w: number, depth = 0) =>
    quad(
      'metal',
      at(x - w, y, depth),
      at(x + w, y, depth),
      at(u + w, v, depth),
      at(u - w, v, depth),
      0.2,
    );
  const top = height - 1;
  for (const side of [-1, 1]) {
    for (const z of [-0.62, 0.62]) steel(1.4 * side, 0, 0.69 * side, top, 0.138, z);
    for (let i = 0; i < 8; i++) {
      const y = (top * i) / 8;
      const w = 1.4 - (0.71 * i) / 8;
      steel(side * w, y, -side * (w - 0.089), y + top / 8, 0.107, -0.6);
    }
  }
  rim('metal', axis - 0.041, axis + 0.041, 83.5, top, 86.4, top);
  rim('roof', axis - 0.043, axis + 0.043, 83.5, top - 0.26, 83.5, top);
  const face = (surface: Surface, x: number, y: number, w: number, h: number, depth: number) => {
    const point = (u: number, v: number) => at(u, top + v, depth - 0.24 * v);
    quad(surface, point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h));
  };
  face('shadow', -3.84, 0.1, 7.68, 3.26, 0);
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 4; j++) {
      face('lamp', -3.66 + i * 0.74, 0.27 + j * 0.74, 0.62, 0.61, -0.09);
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
  // Stair aisle in the gap between occupied bays. Landings follow each deck
  // setback, keeping the open grass banks and pavilion entrances unobstructed.
  if (venue.shade && !profile && terraceRows(venue, (bay + 15) % 16)) {
    const left = a - 2 * gap;
    for (let row = 0; row < rows; row++) {
      const step = terraceRow(row);
      const next = terraceRow(row + 1);
      const rise = row + 1 < rows ? next.height - step.height : 0.57;
      const count = Math.ceil(rise / 0.3);
      for (let i = 0; i < count; i++) {
        const y = step.height + (i * rise) / count;
        const r = step.radius + (i * (next.radius - step.radius)) / count;
        rim('concrete', left, a, r, y, r, y + rise / count, 0.48);
        rim(
          'concrete',
          left,
          a,
          r,
          y + rise / count,
          r + (next.radius - step.radius) / count,
          y + rise / count,
          0.88,
        );
      }
    }
  }
  const adjacent = terraceRows(venue, (bay + 15) % 16);
  if (venue.shade && adjacent && rows > 3 && bay % 2 === 1)
    stairHead(a - gap, gap, Math.min(rows, adjacent));
  const roofed =
    !profile &&
    !hills &&
    !ring &&
    (venue.roof === 'full' || (venue.roof === 'one-side' ? bay >= 8 : bay % 2 === 0));
  for (let section = 0; section < 7; section++) {
    const start = a + ((b - a) * section) / 7;
    const end = a + ((b - a) * (section + 1)) / 7;
    rim('shadow', start, end, 71, 0, 71, 1.08);
    rim(profile || hills ? 'white' : 'gold', start, end, 70.98, 1.08, 70.98, 1.43);
    for (let row = 0; row < rows; row++) {
      const upper = row >= 6;
      const { radius: r, height: rise } = terraceRow(row, profile);
      const exposure = venue.shade
        ? Math.max(
            0.65,
            (row > 5 && (roofed || ring) ? 0.7 : 0.9) - (section === 0 || section === 6 ? 0.06 : 0),
          )
        : 1;
      rim('concrete', start, end, r, rise, r + 1.12, rise, exposure);
      rim('shadow', start, end, r + 1.12, rise, r + 1.12, rise + 0.57, exposure);
      const blocks = profile || ring ? 4 : 5;
      for (let seat = 0; seat < blocks; seat++) {
        const from = start + ((end - start) * (seat + 0.12)) / blocks;
        const to = start + ((end - start) * (seat + 0.84)) / blocks;
        const accent = (bay * 5 + row * 7 + seat * 3 + section) % 23;
        let paint: Surface =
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
        if (hills) paint = (['blue', 'gold', 'teal', 'roof'] as const)[(bay + (section >> 1)) % 4]!;
        if (ring) paint = row % 6 < 2.5 + 1.5 * Math.sin(12 * from) ? 'gold' : 'blue';
        rim(paint, from, to, r + 0.42, rise + 0.055, r + 0.87, rise + 0.055, exposure);
        rim(paint, from, to, r + 0.87, rise + 0.055, r + 0.98, rise + 0.37, exposure);
      }
    }
    if (venue.shade && rows > 6 && profile !== 'sadar') {
      // Recessed boxes, dark soffits and the balcony rail occupy the horizontal
      // setback at row six. Keep the seat centres and sight screens clear.
      const { radius: r, height: y } = terraceRow(6, profile);
      rim('shadow', start, end, r - 2.5, y - 0.19, r, y - 0.19, 0.65);
      rim('glass', start, end, r - 0.29, y - 1.28, r - 0.29, y - 0.2);
      rim('roof', start, end, r - 2.5, y - 0.19, r - 2.5, y, 0.86);
      rim('metal', start, start + 0.0018, r - 1.94, y, r - 1.94, y + 0.64);
      rim('metal', start, end, r - 1.94, y + 0.59, r - 1.94, y + 0.67);
    }
    if (profile === 'sadar') sadarTerrace(start, end, rows);
    if (profile === 'jamtha' && rows === venue.rows) jamthaTerrace(start, end);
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
        // Exposed diagonal steelwork below the eaves, in the existing roof batch.
        if (venue.shade) {
          const bottom = canopyHeight - (high ? 1.08 : 0.72);
          rim('roof', start, end, 76.86, bottom, 76.86, bottom + 0.1, 0.72);
          for (const [from, to] of [
            [start, end],
            [end, start],
          ] as const) {
            const middle = (from + to) / 2;
            quad(
              'roof',
              polar(76.86, from, bottom),
              polar(76.86, middle, canopyHeight - 0.2),
              polar(76.86, middle, canopyHeight),
              polar(76.86, from, bottom + 0.2),
              0.86,
            );
          }
          rim('roof', start, start + 0.002, 76.86, bottom, 76.86, canopyHeight, 0.72);
        }
      }
      rim('roof', start, end, span - 3, canopyHeight + 1.3, span, canopyHeight - 0.1);
      if (high) {
        rim('roof', start, end, 77.69, 4.85, 77.69, 5.07);
        rim('blue', start, end, 83.79, 8.3, 83.79, 10.4);
        if (venue.shade && !tall) {
          // Recessed hospitality glazing, mullions and sill above the upper deck.
          rim('shadow', start + 0.002, end - 0.002, 83.73, 8.8, 83.73, 10.17);
          rim('concrete', start, end, 83.68, 8.64, 83.68, 8.8);
          rim('roof', start, start + 0.002, 83.65, 8.65, 83.65, 10.4, 0.72);
          rim('blue', start + 0.002, end - 0.002, 83.67, 9.88, 83.67, 10.08, 1.2);
        }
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

function roofPanel(
  material: Surface,
  x: number,
  width: number,
  front: number,
  rear: number,
  frontZ: number,
  rearZ: number,
  exposure = 1,
) {
  quad(
    material,
    [x - width / 2, front, frontZ],
    [x + width / 2, front, frontZ],
    [x + width / 2, rear, rearZ],
    [x - width / 2, rear, rearZ],
    exposure,
  );
}

// A continuous cable roof over two galleries. Light banks face the square
// and use the same switchable lamp material as the other grounds' towers.
if (ring) {
  for (let panel = 0; panel < 112; panel++) {
    const a = (TAU * panel) / 112;
    const b = (TAU * (panel + 1)) / 112;
    const mid = (a + b) / 2;
    rim('shadow', a, b, 77.7, 4.3, 80.5, 6.14);
    rim('glass', a, b, 78.4, 4.61, 78.4, 5.85);
    rim('roof', a, a + 0.002, 78.3, 4.53, 78.3, 5.96);
    rim('roof', a, b, 77.7, 5.84, 77.7, 6.18);
    rim('concrete', a, b, 86.1, 0, 86.1, 10.7);
    rim('glass', a, b, 86, 9.13, 86, 10.42);
    rim('blue', a, b, 85.9, 10.42, 85.9, 10.75);
    rim('glass', a, b, 94, 10.7, 94, 14.6, panel % 3 ? 0.65 : 0.8);
    rim('metal', a, b, 93.8, 11.7, 93.8, 11.9);
    rim('roof', a, a + 0.002, 93.8, 10.7, 93.8, 14.6);
    for (const [left, right] of [
      [a, mid],
      [b, mid],
    ] as const) {
      quad(
        'roof',
        polar(77, left, 14.1),
        polar(77, right, 14.6),
        polar(95, right, 15.4),
        polar(95, left, 14.45),
      );
    }
    rim('shadow', a, b, 76.9, 13.06, 77, 14.16);
    rim('roof', a, b, 76.8, 12.92, 76.8, 13.09);
    for (let j = 0; j < 5; j++) {
      const start = a + ((b - a) * j) / 5;
      rim('lamp', start, start + 0.008, 76.76, 13.18, 76.83, 13.95);
    }
    rim('metal', a, a + 0.0018, 77, 13, 95, 14.45);
    rim('metal', a, a + 0.002, 77, 14.14, 95, 17.2);
    rim('roof', a, b, 95, 14.18, 95, 14.59);
    rim('concrete', a, a + 0.007, 89, 0, 95, 17.24);
    for (const floor of [4, 8, 11]) {
      rim('concrete', a, b, 86, floor, 93, floor);
      rim('roof', a, b, 93, floor - 0.26, 93, floor + 0.25);
    }
    rim('concrete', a, b, 88, 0, 101, 0);
    rim('shadow', a, b, 101, 0, 109, 0);
    rim('white', a, mid, 104.95, 0.03, 105.05, 0.03);
    // A broken skyline beyond the ring road, with recessed window bands.
    if (panel % 9 < 6) {
      const top = 15 + 10 * Math.cos(0.6 * panel) + 4 * Math.sin(2 * panel);
      const radius = 132 + 6 * Math.sin(panel);
      rim('concrete', a, b, radius, 0, radius, top, 0.76);
      rim('shadow', a, a + 0.001, radius, 0, radius, top);
      for (let y = top - 2; y > 1; y -= 3)
        rim('glass', a + 0.004, b - 0.004, radius - 0.1, y, radius - 0.1, y + 1.5, 0.52);
    }
  }
}

// A jagged snow line breaks into gullies on the north face. Three layers
// sit within the match camera's far plane for parallax on boundary shots.
if (hills) {
  const ridge = (i: number) => {
    const a = (i * TAU) / 640;
    const wave = (n: number) => Math.cos(n * a + (n % 7) * 0.45);
    const north = Math.max(0, Math.cos(a));
    const relief = 2.3 * wave(17) - 1.2 * wave(45) + wave(79) + 0.47 * wave(217);
    const peak = 15 + 7 * north + relief + 2.45 * wave(8);
    const snow = Math.max(0, 7 * north - 2 + relief * 0.6 + wave(171) * 2.2);
    return [
      polar(137, a, peak),
      polar(137 - snow * 0.71, a + 0.006 * snow * wave(23), peak - snow),
      polar(126 + 2 * wave(23), a + 0.046 * wave(15), 9 + 2 * wave(13)),
      polar(120, a, 12 + 3.3 * wave(6) + 1.6 * wave(18) + 0.34 * wave(163)),
      polar(112, a + 0.06 * wave(11), 0),
      polar(108, a, 9 + 2.8 * wave(9) + wave(37) + 0.55 * wave(213)),
      polar(96, a + 0.04 * wave(21), 0),
    ] as const;
  };
  for (let i = 0; i < 640; i++) {
    const [a, b, c, d, e, f, g] = ridge(i);
    const [h, j, k, l, m, n, p] = ridge(i + 1);
    const sunlit = a[1] < h[1];
    if (b[1] < a[1] || j[1] < h[1]) quad(sunlit ? 'white' : 'sky', a, h, j, b);
    quad('sky', b, j, k, c, sunlit ? 0.84 : 0.62);
    quad('metal', d, l, m, e, d[1] < l[1] ? 0.86 : 0.73);
    quad('bank', f, n, p, g, f[1] < n[1] ? 0.81 : 0.65);
    const angle = (i * TAU) / 640;
    if (Math.cos(i * 0.6) + Math.cos(i * 0.14) > 0.5) {
      const roof = f[1] * 0.65;
      rim('white', angle, angle + 0.009, 102, 0, 102, roof, 0.63);
      rim('brick', angle, angle + 0.009, 102, roof, 103, roof + 0.36);
    } else {
      const y = 4.8 + 2.1 * Math.sin(i);
      rim('bank', angle, angle + 0.016, 94, 0, 95, 1.8, 0.48);
      const apex = polar(95, angle + 0.008, y);
      quad('bank', polar(95, angle, 1.8), polar(95, angle + 0.016, 1.8), apex, apex, 0.47);
    }
  }
}

function hillPavilion(side: number) {
  const z = centre + side * 76;
  const back = z + side * 10;
  for (const wing of [-2, -1, 0, 1, 2]) {
    const x = wing * 10;
    const height = (side === 1 ? 11 : 14) - Math.abs(wing) * 2.1;
    const face = z + side * Math.abs(wing);
    wall('glass', x, face, 10, 0, height, side);
    wall('white', x, back, 10, 0, height, -side);
    for (let level = 1.5; level < height - 1.5; level += 2.85)
      wall('glass', x, back + side * 0.1, 8.7, level, level + 1.45, -side);
    for (const edge of [x - 5, x + 5]) {
      quad('white', [edge, 0, face], [edge, 0, back], [edge, height, back], [edge, height, face]);
    }
    for (let level = height - 2.85; level > 1; level -= 2.85) {
      roofPanel('concrete', x, 10, level, level, face - side, face);
      wall('white', x, face - side, 10, level - 0.18, level + 0.41, side);
      wall('metal', x, face - side, 10, level + 0.92, level + 1.01, side);
      wall('shadow', x, face - side * 0.05, 10, level + 2.26, level + 2.83, side);
      for (let col = -2; col <= 2; col++)
        wall('white', x + col * 2.43, face - 0.1 * side, 0.22, level, level + 2.85, side);
    }
    // Overhanging red hips with raised corners, stepped back above the centre.
    const corner = (i: number, size: number, rise: number): Point => [
      x + (i % 4 < 2 ? size : -size),
      height + rise,
      z + side * (5 + (i % 3 === 0 ? size : -size)),
    ];
    for (let tier = 0; tier <= (wing === 0 ? 1 : 0); tier++) {
      const width = tier ? 3.6 : 5.5;
      const y = tier * 2.5;
      roofPanel('roof', x, 2, height + y + 2.7, height + y + 2.7, z + side * 4, z + side * 6);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const a = corner(i, width, y);
        const b = corner(j, width, y);
        quad('gold', a, b, corner(j, width, y - 0.26), corner(i, width, y - 0.26));
        quad('roof', a, b, corner(j, 1, y + 2.7), corner(i, 1, y + 2.7));
      }
    }
  }
}

function sadarPavilion(side: number) {
  const z = centre + side * 77.9;
  const jaika = side === 1;
  const width = jaika ? 56 : 37;
  const centreX = jaika ? -8 : 0;
  const top = jaika ? 6.83 : 7.15;
  const rear = z + side * 5.8;

  // Low, open concrete galleries behind the white sight screen.
  wall('white', centreX, rear, width, 0, top - 0.12, -side);
  wall('shadow', centreX, z + side * 2.8, width, 0.15, top, side);
  for (const x of [centreX - width / 2, centreX + width / 2])
    quad('white', [x, 0, z], [x, 0, rear], [x, top, rear], [x, top, z]);
  for (const level of [0.35, 2.75, 5.28]) {
    const front = z - side * (level < 5 ? 1.7 : 0.95);
    roofPanel('concrete', centreX, width, level, level, front, rear, 0.76);
    wall('white', centreX, front, width, level - 0.18, level + 0.13, side);
    wall('metal', centreX, front, width, level + 0.68, level + 0.74, side);
    if (level < 5) {
      const bays = jaika ? 13 : 9;
      for (let bay = 0; bay <= bays; bay++) {
        const x = centreX + width * (bay / bays - 0.5);
        wall('white', x, z, 0.54, level, level + 2.34, side);
        wall('metal', x, front, 0.085, level + 0.14, level + 0.74, side);
      }
    }
  }
  roofPanel('concrete', centreX, width, top, top, z, rear);
  wall('white', centreX, z, width, top - 0.23, top, side);
  if (jaika) {
    // Jaika End has a projecting green canopy, with the low gabled veranda alongside.
    const canopyFront = z - 3.1;
    roofPanel('roof', 6.4, 19.2, 9.18, 8.62, canopyFront, rear);
    roofPanel('roof', 6.4, 19.2, 8.7, 8.33, canopyFront, rear, 0.74);
    wall('roof', 6.4, canopyFront, 19.2, 8.7, 9.18, side);
    wall('glass', 6.4, z + 1.9, 17.8, 5.67, 8.25, side);
    for (const x of [-2.5, 3.45, 9.35, 15.3])
      wall('white', x, canopyFront + 0.5, 0.38, 5.28, 8.71, side);
    wall('white', 6.4, canopyFront + 0.2, 18.5, 5.38, 5.93, side);

    const front = centre + 65.6;
    for (const x of [-27.1, -22.5, -17.9, -13.3]) {
      const left = x - 2.29;
      const right = x + 2.29;
      const rear = front + 4;
      const ridge: Point = [x, 3.37, front];
      quad(
        'gold',
        [left, 2.42, front],
        [right, 2.42, front],
        [x + 0.12, 3.33, front],
        [x - 0.12, 3.33, front],
      );
      quad('roof', [left, 2.51, front], ridge, [x, 3.37, rear], [left, 2.51, rear]);
      quad('roof', ridge, [right, 2.51, front], [right, 2.51, rear], [x, 3.37, rear]);
      wall('white', left + 0.03, front, 0.16, 0, 2.49);
    }
    wall('white', -11.04, front, 0.16, 0, 2.49);
  } else {
    // The opposite pavilion is a white block with a recessed balcony and two flank wings.
    const front = z + 2.8;
    wall('white', 0, front, 27, 0, 3.63, side);
    for (const x of [-16, 16]) {
      wall('white', x, front, 5, 0, top, side);
      wall('white', x, front + 0.35, 4.8, 4.55, 4.81, side);
    }
    roofPanel('white', 0, width, top + 0.18, top + 0.18, front - 0.55, rear);
    wall('white', 0, front - 0.55, width, top - 0.19, top + 0.18, side);
  }
}

function jamthaPavilion(side: number) {
  const width = 59;
  const front = centre + side * 78;
  const rear = centre + side * 96;
  const glass = front + side * 7;
  const roofHeight = 17.6;
  wall('concrete', 0, rear, width, 0, roofHeight - 1.45, -side);
  wall('shadow', 0, glass + side * 1.8, width - 0.7, 4.9, roofHeight - 0.33, side);
  for (const level of [7.25, 10.08, 12.91]) {
    const balcony = front + side * (level === 7.25 ? 0 : 2.7);
    roofPanel('shadow', 0, width, level - 0.3, level - 0.3, balcony, rear);
    roofPanel('concrete', 0, width, level, level, balcony, rear);
    wall('white', 0, balcony, width, level - 0.31, level, side);
    wall(level < 12 ? 'brick' : 'metal', 0, balcony, width - 0.7, level + 0.32, level + 0.68, side);
    for (let bay = 0; bay < 14; bay++) {
      const x = width * ((bay + 0.5) / 14 - 0.5);
      wall('glass', x, glass, width / 14 - 0.29, level + 0.24, level + 1.91, side);
      wall('white', x - width / 28, glass - side * 0.07, 0.19, level, level + 2.5, side);
    }
  }
  // Deep, straight cantilevers rise above the curved canopies on either side.
  roofPanel('roof', 0, width + 1.6, roofHeight, roofHeight - 1.25, front - side, rear);
  roofPanel('metal', 0, width + 1.6, roofHeight - 0.35, roofHeight - 1.6, front - side, rear, 0.71);
  wall('roof', 0, front - side, width + 1.6, roofHeight - 0.36, roofHeight, side);
  for (let truss = 0; truss <= 8; truss++) {
    const x = width * (truss / 8 - 0.5);
    wall('white', x, glass, 0.31, 13.02, roofHeight - 0.4, side);
    quad(
      'white',
      [x, roofHeight - 0.35, front - side],
      [x, roofHeight - 0.68, front - side],
      [x, roofHeight - 1.44, rear],
      [x, roofHeight - 1.24, rear],
      0.85,
    );
  }
  for (const x of [-width / 2, width / 2]) {
    wall('white', x, front + side * 3, 1.15, 0, 13.0, side);
    quad(
      'concrete',
      [x, 0, front + side * 3],
      [x, 0, rear],
      [x, roofHeight - 1.24, rear],
      [x, 13.0, front + side * 3],
    );
  }
  wall('brick', 0, front - side * 2, width, 1.61, 2.05, side);
}

if (venue.shade) {
  for (const side of [-1, 1]) {
    if (profile === 'sadar') sadarPavilion(side);
    if (profile === 'jamtha') jamthaPavilion(side);
    if (hills) hillPavilion(side);
    const z = centre + side * 72;
    const board = profile === 'sadar' ? 5.75 : profile === 'jamtha' || hills ? 7.3 : 12.5;
    const boardWidth = profile === 'sadar' ? 9.8 : profile === 'jamtha' || hills ? 10.8 : 16.1;
    const boardX =
      profile === 'sadar' ? (side === 1 ? 26 : -22) : profile === 'jamtha' || hills ? 26 * side : 0;
    if (profile === 'sadar') {
      for (const x of [-6, 0, 6]) wall('white', x, z - side * 2.65, 5.94, 0.1, 3.92, side);
    } else {
      wall(profile === 'jamtha' ? 'shadow' : 'white', 0, z - side * 3, 12.5, 0.15, 5.2, side);
    }
    wall('shadow', boardX, z, boardWidth, Math.max(0.65, board - 6.5), board, side);
    wall(
      'screen',
      boardX,
      z - side * 0.16,
      boardWidth - 1.4,
      Math.max(1.25, board - 5.95),
      board - 0.6,
      side,
    );
    const post = profile || hills ? (boardWidth - 2) / 2 : 5.5;
    for (const x of [-post, post])
      wall('concrete', boardX + x, z + side * 0.3, 1, 0, Math.max(0.7, board - 6.4), side);
  }
  for (const angle of ring ? [] : [0.7, 2.3, 3.8, 5.4]) {
    const height = profile === 'jamtha' ? 31 : venue.rows >= 9 ? 25 : 21.5;
    lightTower(angle, height);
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
  const baked = (hills || ring) && surface === 'concrete';
  const material = doc
    .createMaterial(surface)
    .setBaseColorFactor(baked ? [1, 1, 1, 1] : [...(palette?.[surface] ?? materials[surface]), 1])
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
