import sharp from 'sharp';

const width = 320;
const height = 240;
const scale = 3;
const ink = {
  deep: '#101c2a',
  navy: '#17273a',
  slate: '#27394d',
  bevel: '#506775',
  cream: '#f2e5be',
  sand: '#cdb079',
  amber: '#ffcb71',
  rust: '#ae6741',
  pine: '#315442',
  leaf: '#52714b',
  grass: '#66834c',
  lightGrass: '#779252',
  mint: '#9eb88b',
  cloud: '#ecdbad',
  sky: '#a9bba9',
  highSky: '#8fa9a8',
  chalk: '#eed9a1',
  orange: '#d8754b',
  blue: '#286787',
  blueLight: '#3d89a1',
  shadow: '#1e3440',
  white: '#f5ead6',
  skin: '#aa704d',
  bright: '#e4a875',
  dust: '#b59262',
  rail: '#777a6a',
};
const glyph = {
  A: '0e11111f111111',
  B: '1e11111e11111e',
  C: '0e11101010110e',
  D: '1e11111111111e',
  E: '1f10101e10101f',
  F: '1f10101e101010',
  G: '0e11101711110f',
  H: '1111111f111111',
  I: '0e04040404040e',
  J: '0702020212120c',
  K: '11121418141211',
  L: '1010101010101f',
  M: '111b1515111111',
  N: '11191915131311',
  O: '0e11111111110e',
  P: '1e11111e101010',
  Q: '0e11111115120d',
  R: '1e11111e141211',
  S: '0f10100e01011e',
  T: '1f040404040404',
  U: '1111111111110e',
  V: '11111111110a04',
  W: '1111111515150a',
  X: '11110a040a1111',
  Y: '11110a04040404',
  Z: '1f01020408101f',
  0: '0e11131519110e',
  1: '040c040404040e',
  2: '0e11010204081f',
  3: '1e01010e01011e',
  4: '02060a121f0202',
  5: '1f10101e01011e',
  6: '0e10101e11110e',
  7: '1f010204080808',
  8: '0e11110e11110e',
  9: '0e11110f01010e',
  '/': '01010204081010',
  '.': '00000000000c0c',
  '-': '0000001f000000',
};
const data = Buffer.alloc(width * height * 3);
const colours = new Map(
  Object.values(ink).map((hex) => [hex, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))]),
);
function pixel(x, y, colour) {
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  const offset = (y * width + x) * 3;
  const rgb = colours.get(colour);
  data[offset] = rgb[0];
  data[offset + 1] = rgb[1];
  data[offset + 2] = rgb[2];
}
function rect(x, y, w, h, colour) {
  for (let iy = y; iy < y + h; iy++) for (let ix = x; ix < x + w; ix++) pixel(ix, iy, colour);
}
function polygon(points, colour) {
  const low = Math.max(0, Math.min(...points.map(([, y]) => y)));
  const high = Math.min(height, Math.max(...points.map(([, y]) => y)));
  for (let y = low; y < high; y++) {
    const crossings = [];
    for (let j = 0; j < points.length; j++) {
      const [ax, ay] = points[j],
        [bx, by] = points[(j + 1) % points.length];
      if ((ay <= y && by > y) || (by <= y && ay > y))
        crossings.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    crossings.sort((a, b) => a - b);
    for (let j = 0; j < crossings.length; j += 2) {
      for (let x = Math.ceil(crossings[j]); x < crossings[j + 1]; x++) pixel(x, y, colour);
    }
  }
}
function line(x0, y0, x1, y1, colour) {
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  while (true) {
    pixel(x0, y0, colour);
    if (x0 === x1 && y0 === y1) break;
    const double = 2 * error;
    if (double >= dy) {
      error += dy;
      x0 += sx;
    }
    if (double <= dx) {
      error += dx;
      y0 += sy;
    }
  }
}
function text(label, x, y, colour, s = 1) {
  for (const char of label) {
    const shape = glyph[char];
    if (shape)
      for (let row = 0; row < 7; row++) {
        const mask = parseInt(shape.slice(2 * row, 2 * row + 2), 16);
        for (let col = 0; col < 5; col++)
          if (mask & (16 >> col)) rect(x + col * s, y + row * s, s, s, colour);
      }
    x += 6 * s;
  }
}
function panel(x, y, w, h, colour) {
  rect(x + 2, y + 3, w, h, ink.deep);
  rect(x, y, w, h, colour);
  line(x, y, x + w - 1, y, ink.bevel);
  line(x, y, x, y + h - 1, ink.bevel);
  line(x, y + h - 1, x + w - 1, y + h - 1, ink.deep);
}
function wicket(x, y, size) {
  for (const offset of [-size, 0, size]) rect(x + offset, y, 1, size * 3, ink.cream);
  rect(x - size, y - 1, size * 2 + 1, 1, ink.sand);
}
function actor(cx, feet, s, kit, shade, kind) {
  const pts = (coordinates) =>
    coordinates.map(([x, y]) => [cx + Math.round(x * s), feet + Math.round(y * s)]);
  const shape = (p, c) => polygon(pts(p), c);
  shape(
    [
      [-8, -2],
      [4, -4],
      [16, 0],
      [0, 2],
    ],
    ink.pine,
  );
  shape(
    [
      [-5, -17],
      [2, -15],
      [1, -9],
      [-4, -1],
      [-7, -2],
      [-7, -8],
    ],
    shade,
  );
  shape(
    [
      [1, -16],
      [7, -17],
      [8, -7],
      [11, -2],
      [7, -1],
      [3, -6],
      [0, -10],
    ],
    kit,
  );
  shape(
    [
      [-8, -2],
      [-3, -2],
      [-2, 0],
      [-9, 0],
    ],
    ink.white,
  );
  shape(
    [
      [7, -3],
      [12, -3],
      [13, -1],
      [7, 0],
    ],
    ink.white,
  );
  shape(
    [
      [-5, -29],
      [2, -31],
      [8, -27],
      [7, -17],
      [-5, -16],
      [-7, -23],
    ],
    kit,
  );
  shape(
    [
      [-5, -29],
      [1, -31],
      [3, -23],
      [1, -17],
      [-5, -16],
      [-7, -23],
    ],
    shade,
  );
  shape(
    [
      [-7, -27],
      [-10, -24],
      [-10, -20],
      [-7, -18],
      [-5, -20],
      [-7, -22],
    ],
    ink.skin,
  );
  shape(
    [
      [6, -28],
      [10, -25],
      [10, -20],
      [7, -17],
      [5, -18],
      [7, -22],
    ],
    ink.bright,
  );
  shape(
    [
      [-3, -35],
      [2, -36],
      [6, -33],
      [5, -28],
      [-1, -28],
      [-3, -31],
    ],
    ink.skin,
  );
  if (kind === 'batter') {
    shape(
      [
        [-4, -34],
        [-2, -37],
        [4, -37],
        [7, -34],
        [8, -32],
        [-4, -32],
      ],
      ink.navy,
    );
    shape(
      [
        [-4, -16],
        [0, -16],
        [-3, -3],
        [-7, -3],
      ],
      ink.cream,
    );
    shape(
      [
        [3, -16],
        [6, -16],
        [9, -3],
        [6, -3],
      ],
      ink.white,
    );
    shape(
      [
        [8, -20],
        [10, -21],
        [17, -9],
        [14, -8],
      ],
      ink.chalk,
    );
  } else if (kind === 'umpire') {
    shape(
      [
        [-7, -34],
        [-3, -34],
        [-2, -37],
        [4, -37],
        [6, -34],
        [9, -33],
        [9, -31],
        [-7, -32],
      ],
      ink.cream,
    );
  } else {
    shape(
      [
        [-4, -34],
        [-3, -36],
        [4, -37],
        [7, -34],
        [5, -32],
        [-4, -32],
      ],
      ink.deep,
    );
  }
}
function field() {
  rect(0, 0, width, height, ink.sky);
  rect(0, 0, width, 43, ink.highSky);
  polygon(
    [
      [0, 55],
      [25, 53],
      [62, 43],
      [106, 45],
      [132, 53],
      [170, 53],
      [189, 45],
      [243, 49],
      [265, 43],
      [320, 51],
      [320, 82],
      [0, 82],
    ],
    ink.sky,
  );
  polygon(
    [
      [10, 49],
      [42, 45],
      [61, 45],
      [76, 48],
      [35, 49],
    ],
    ink.cloud,
  );
  polygon(
    [
      [220, 44],
      [245, 41],
      [275, 43],
      [289, 47],
      [230, 46],
    ],
    ink.cloud,
  );
  rect(0, 62, width, 22, ink.pine);
  for (let bay = 0; bay < 8; bay++) {
    const x = bay * 41 - 7;
    polygon(
      [
        [x, 64],
        [x + 36, 64],
        [x + 42, 68],
        [x + 42, 70],
        [x, 70],
      ],
      ink.slate,
    );
    rect(x, 71, 41, 9, ink.rail);
    for (let y = 72; y < 79; y += 2)
      for (let col = 1; col < 40; col += 3) {
        const tone = [ink.cream, ink.rust, ink.slate, ink.mint][(bay * 13 + col * 7 + y * 9) % 4];
        rect(x + col, y, 2, 1, tone);
      }
    rect(x + 36, 70, 3, 12, ink.dust);
  }
  rect(141, 57, 33, 23, ink.cream);
  rect(144, 60, 27, 17, ink.white);
  rect(0, 81, width, 5, ink.navy);
  rect(0, 86, width, 154, ink.grass);
  for (const [a, b] of [
    [-130, -44],
    [32, 77],
    [127, 148],
    [186, 204],
    [254, 310],
    [377, 469],
  ]) {
    polygon(
      [
        [150 + (a - 150) * 0.22, 86],
        [150 + (b - 150) * 0.22, 86],
        [b, 239],
        [a, 239],
      ],
      ink.lightGrass,
    );
  }
  for (let index = 0; index < 7; index++) {
    const x = index * 58 - 16;
    rect(x, 80, 44, 9, ink.slate);
    text(index % 2 ? 'ALDER' : 'VALE', x + 5, 82, ink.cream);
  }
  polygon(
    [
      [141, 96],
      [165, 96],
      [205, 215],
      [101, 215],
    ],
    ink.dust,
  );
  polygon(
    [
      [142, 96],
      [164, 96],
      [200, 213],
      [108, 213],
    ],
    ink.sand,
  );
  line(141, 103, 167, 103, ink.white);
  line(138, 111, 172, 111, ink.chalk);
  line(112, 185, 191, 185, ink.chalk);
  line(105, 203, 198, 203, ink.white);
  line(129, 116, 113, 161, ink.chalk);
  line(172, 116, 185, 158, ink.chalk);
  wicket(150, 99, 2);
  wicket(155, 193, 3);
  actor(149, 100, 0.42, ink.orange, ink.rust, 'bowler');
  actor(111, 92, 0.4, ink.orange, ink.rust, 'bowler');
  actor(211, 93, 0.39, ink.orange, ink.rust, 'bowler');
  actor(252, 105, 0.5, ink.orange, ink.rust, 'bowler');
  actor(157, 111, 0.52, ink.blueLight, ink.blue, 'batter');
  actor(197, 170, 0.73, ink.blueLight, ink.blue, 'batter');
  actor(156, 209, 0.91, ink.cream, ink.rail, 'umpire');
  actor(108, 224, 1.07, ink.orange, ink.rust, 'bowler');
}
function hud(overs = '7.5 OVERS') {
  panel(8, 8, 304, 26, ink.navy);
  rect(10, 10, 90, 22, ink.slate);
  text('ALD', 16, 17, ink.cream);
  text('48/2', 45, 13, ink.amber, 2);
  text(overs, 111, 17, ink.white);
  text('VALE   FIELDING', 205, 17, ink.mint);
}
function scorecard() {
  field();
  hud('8.0 OVERS');
  panel(17, 49, 212, 151, ink.navy);
  rect(19, 51, 208, 27, ink.slate);
  rect(19, 51, 208, 2, ink.amber);
  text('END OF OVER 8', 26, 58, ink.white, 2);
  text('ALDER', 26, 88, ink.mint);
  text('48/2', 78, 83, ink.amber, 2);
  text('BATTER', 26, 116, ink.cream);
  text('R', 177, 116, ink.cream);
  text('B', 204, 116, ink.cream);
  line(25, 128, 218, 128, ink.bevel);
  text('T. ROWAN', 26, 135, ink.white);
  text('25', 171, 135, ink.white);
  text('21', 199, 135, ink.white);
  text('I. LIN', 26, 150, ink.white);
  text('14', 171, 150, ink.white);
  text('16', 199, 150, ink.white);
  const balls = ['0', '1', '0', '4', '0', '0'];
  for (let i = 0; i < balls.length; i++) {
    rect(26 + i * 19, 172, 15, 16, i === 3 ? ink.rust : ink.slate);
    text(balls[i], 31 + i * 19, 177, ink.white);
  }
  text('NEXT BALL', 160, 177, ink.amber);
}
function menu() {
  field();
  rect(0, 0, 157, 240, ink.navy);
  rect(157, 0, 3, 240, ink.amber);
  rect(160, 0, 6, 240, ink.deep);
  rect(0, 0, 157, 7, ink.slate);
  text('CRICKET', 15, 28, ink.cream, 2);
  text('1997', 14, 50, ink.amber, 4);
  line(15, 94, 143, 94, ink.bevel);
  text('ALDER OVAL', 16, 106, ink.mint);
  panel(13, 125, 132, 23, ink.amber);
  text('QUICK PLAY', 25, 133, ink.deep);
  for (const [i, label] of ['SET UP MATCH', 'PRACTICE', 'SETTINGS', 'CHANGE EDITION'].entries()) {
    panel(13, 152 + i * 19, 132, 17, ink.slate);
    text(label, 25, 158 + i * 19, ink.white);
  }
}
const save = (name) =>
  sharp(Buffer.from(data), { raw: { width, height, channels: 3 } })
    .resize(width * scale, height * scale, { kernel: 'nearest' })
    .png({ palette: true, colours: 32 })
    .toFile(new URL(name, import.meta.url).pathname);
field();
hud();
await save('batting.png');
scorecard();
await save('scoreboard.png');
menu();
await save('menu.png');
