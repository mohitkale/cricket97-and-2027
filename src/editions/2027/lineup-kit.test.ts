import { readFile } from 'node:fs/promises';
import {
  AnimationMixer,
  CanvasTexture,
  Color,
  Group,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  Vector2,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test, vi } from 'vitest';
import { defaultRoster } from '../../game/match-setup';
import { TEAM_CHAMPANEER, TEAM_NGP } from '../../game/t20-rosters';
import { asCharacter, attach } from '../../render/character';
import { CLUB_MOTION, capturedTake } from '../../render/club-motion';
import { FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { createJerseyAtlas, makeJersey, showKeepingGear } from './lineup-kit';
import { playerAppearance } from './player-appearance';
import { createPlayerReactions } from './player-reactions';
import { rosterKit, TEAM_KITS } from './team-kits';

async function load(file: string) {
  const bytes = await readFile(new URL('../../../public/assets/' + file, import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // The geometry checks don't need browser-only texture decoding.
  loader.register((parser) => ({
    name: 'kit-fit',
    async beforeRoot() {
      if (file.startsWith('characters/'))
        parser.json.materials = parser.json.materials.map(() => ({}));
    },
  }));
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
}

async function equipment(file: string) {
  return (await load(file)).scene;
}

function panel(root: Object3D, name: string, material = 'white') {
  const meshes = root.getObjectByName(name)!.children as Mesh[];
  return meshes
    .map((mesh) => mesh.material as MeshStandardMaterial)
    .find((m) => m.name === material)!;
}

const atlas = {
  offset: () => new Vector2(),
  scale: new Vector2(1, 1),
  texture: new CanvasTexture(),
  write() {},
};
const player = { name: 'Sam', number: 3, gender: 'male' } as const;

test('repeated lineups skip texture uploads but preserve swaps, edits and blank local kits', () => {
  const draw = {
    clearRect: vi.fn(),
    fillText: vi.fn(),
    save() {},
    translate() {},
    scale() {},
    restore() {},
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => draw }) });
  try {
    const names = createJerseyAtlas();
    const one = { ...player, team: 'India', color: 0x112233 };
    const two = { ...one, name: 'Lee', number: 7 };
    names.write([one, two]);
    const initial = names.texture.version;
    names.write([{ ...one }, two]);
    expect(names.texture.version).toBe(initial);
    names.write([two, one]);
    two.name = 'Ali';
    names.write([two, one]);
    draw.fillText.mockClear();
    names.write([
      { ...one, team: TEAM_NGP },
      { ...two, team: TEAM_CHAMPANEER },
    ]);
    expect(names.texture.version).toBe(initial + 3);
    expect(draw.clearRect).toHaveBeenCalledTimes(4);
    expect(draw.fillText).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('changing strike or sides never recolours the opposing keeper, gloves or shared asset', async () => {
  const pads = await equipment(FIRST_BALL_MODELS.pads);
  const gloves = await equipment(FIRST_BALL_MODELS.keepingGloves);
  const glove = panel(gloves, 'glove_l');
  const original = glove.color.clone();
  const batter = new Group();
  const keeper = new Group().add(gloves);
  for (const name of ['pad_l', 'pad_r']) {
    batter.add(pads.getObjectByName(name)!.clone());
    keeper.add(pads.getObjectByName('keeper_' + name)!.clone());
  }
  const bat = makeJersey(batter, atlas, 0);
  const keep = makeJersey(keeper, atlas, 0);
  bat({ ...player, team: 'India', ...TEAM_KITS.India, mirrored: true });
  keep({ ...player, team: 'Australia', ...TEAM_KITS.Australia });
  const shell = panel(batter, 'pad_l');
  expect(shell).toBe(panel(batter, 'pad_r'));
  expect(shell.color.getHex()).toBe(TEAM_KITS.India.color);
  bat({ ...player, team: 'South Africa', ...TEAM_KITS['South Africa'] });
  expect(panel(batter, 'pad_l')).toBe(shell);
  expect(shell.color.getHex()).toBe(TEAM_KITS['South Africa'].trousers);
  for (const leg of ['l', 'r']) {
    expect(panel(keeper, 'keeper_pad_' + leg).color.getHex()).toBe(TEAM_KITS.Australia.color);
    expect(panel(pads, 'pad_' + leg).color).toEqual(original);
  }
  expect(panel(keeper, 'glove_l')).toBe(glove);
  expect(glove.color).toEqual(original);
});

test('both pad styles leave room for the white ball in every team palette', async () => {
  const actor = await equipment(FIRST_BALL_MODELS.pads);
  const dress = makeJersey(actor, atlas, 0);
  for (const [team, kit] of Object.entries(TEAM_KITS)) {
    dress({ ...player, team, ...kit });
    for (const { name } of actor.children) {
      const shell = panel(actor, name).color;
      const ribs = panel(actor, name, 'stitching').color;
      expect([kit.color, kit.trousers]).toContain(shell.getHex());
      expect(0.2126 * shell.r + 0.7152 * shell.g + 0.0722 * shell.b).toBeLessThan(0.2);
      expect(ribs).toEqual(new Color(shell).multiplyScalar(0.58));
    }
  }
});

test.each(['maleBody', 'femaleBody'] as const)(
  '%s keeper fingers stay inside both cuffs through a take and return for fielding',
  async (body) => {
    const [rig, gloves, take] = await Promise.all([
      equipment(FIRST_BALL_MODELS[body]),
      equipment(FIRST_BALL_MODELS.keepingGloves),
      load('clips/keeper-regulation-take.glb'),
    ]);
    const character = asCharacter(rig);
    const mesh = rig.getObjectByName('body_lod0') as SkinnedMesh;
    const point = new Vector3();
    rig.updateMatrixWorld(true);
    const gear = (['glove_l', 'glove_r'] as const).map((slot) => {
      const part = gloves.getObjectByName(slot)!;
      attach(character, slot, part);
      return part;
    });
    const left = character.socket('glove_l');
    const right = character.socket('glove_r');
    const fingers = Array.from(
      { length: mesh.geometry.getAttribute('position').count },
      (_, id) => {
        const x = mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld).x;
        return { id, x, socket: x > 0 ? left : right };
      },
    ).filter(({ x }) => Math.abs(x) > 0.67);
    expect(fingers.length).toBeGreaterThan(100);
    const mixer = new AnimationMixer(rig);
    mixer.clipAction(take.animations[0]!).play();
    const reach = () =>
      Math.max(
        ...fingers.map(({ id, socket }) =>
          socket
            .worldToLocal(mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld))
            .length(),
        ),
      );
    showKeepingGear(rig, gear, true);
    for (const time of [0, 0.36, 0.48]) {
      mixer.setTime(time);
      rig.updateMatrixWorld(true);
      expect(reach()).toBeLessThan(0.02);
    }
    showKeepingGear(rig, gear, false);
    expect(gear.every((item) => !item.visible)).toBe(true);
    expect(reach()).toBeGreaterThan(0.15);
  },
);

test('local outfits follow player id, reset on swaps and leave a dark guard in every kit', async () => {
  const actor = await equipment(FIRST_BALL_MODELS.maleBody);
  const gear = await equipment(FIRST_BALL_MODELS.localHeadwear);
  actor.add(gear, await equipment(FIRST_BALL_MODELS.pads));
  const rig = asCharacter(actor);
  const dress = makeJersey(actor, atlas, 0);
  const pagri = gear.getObjectByName('Pagri')!,
    shades = gear.getObjectByName('WrapShades')!;
  for (const team of [TEAM_CHAMPANEER, TEAM_NGP, 'India'] as const) {
    for (const member of defaultRoster(team, 'male').reverse()) {
      const kit = rosterKit(team, member);
      dress(kit);
      expect(pagri.visible).toBe(team === TEAM_CHAMPANEER && member.id === 3);
      expect(shades.visible).toBe(team === TEAM_NGP && [1, 6, 9].includes(member.id));
      expect(!!kit.sponsorFree).toBe(team !== 'India');
      const { r, g, b } = panel(actor, 'keeper_pad_r').color;
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeLessThan(0.2);
      dress({ ...kit, wearsHelmet: true });
      expect(pagri.visible || shades.visible).toBe(false);
    }
  }
  rig.setLod(2);
  expect(gear.visible).toBe(false);
  rig.setLod(0);
  expect(gear.visible).toBe(true);
});

test.each(['maleBody', 'femaleBody'] as const)(
  '%s bare fingers flex independently of both wrists and still tuck under the cuffs',
  async (body) => {
    const [rig, officials, pack] = await Promise.all([
      equipment(FIRST_BALL_MODELS[body]),
      load('clips/over-officials.glb'),
      load(CLUB_MOTION),
    ]);
    const character = asCharacter(rig);
    const take = officials.animations.find((a) => a.name === 'Player_Celebration')!;
    const streamed = new Map([[take.name, capturedTake(take, pack.animations)]]);
    const motion = createPlayerReactions(officials.animations);
    const tracked = createPlayerReactions(officials.animations, streamed);
    const profile = {
      ...playerAppearance({
        ...player,
        gender: body === 'femaleBody' ? 'female' : 'male',
        team: 'India',
      }),
      manner: 2,
      reactionSpeed: 1,
    };
    for (const lod of [0, 1]) {
      const mesh = rig.getObjectByName('body_lod' + lod) as SkinnedMesh;
      const original = mesh.geometry;
      const indices = original.getAttribute('skinIndex');
      const fingers: { digit: string; at: () => Vector3 }[] = [];
      for (let i = 0; i < indices.count; i++) {
        const bones = mesh.skeleton.bones;
        const digit =
          [indices.getX(i), indices.getY(i), indices.getZ(i), indices.getW(i)]
            .map((id) => bones[id]!.name)
            .find((n) => n.includes('_01_')) ?? '';
        if (!/^(thumb|index|middle|ring|pinky)_01_[lr]$/.test(digit)) continue;
        const wrist = character.socket(digit.endsWith('_l') ? 'glove_l' : 'glove_r');
        const at = () =>
          wrist.worldToLocal(
            mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
          );
        fingers.push({ digit, at });
      }
      const sample = (t: number, reaction = motion) => {
        motion.clear();
        tracked.clear();
        reaction.sample(rig, profile, 'fielder', true, t);
        rig.updateMatrixWorld(true);
        return fingers.map(({ at }) => at());
      };
      const open = sample(0.73);
      const closing = sample(1.35);
      const travel = new Map<string, number>();
      fingers.forEach(({ digit }, i) => {
        const distance = open[i]!.distanceTo(closing[i]!);
        travel.set(digit, Math.max(travel.get(digit) ?? 0, distance));
      });
      // The club cricket overlay changes the arms. Each phalanx still has
      // the same position relative to its own wrist, even after seeking.
      const captured = sample(1.35, tracked);
      expect(Math.max(...captured.map((p, i) => p.distanceTo(closing[i]!)))).toBeLessThan(0.0001);
      expect(travel.size).toBe(10);
      expect(Math.min(...travel.values())).toBeGreaterThan(0.005);
      expect(Math.max(...travel.values())).toBeLessThan(0.13);
      const gloves = [new Group()];
      showKeepingGear(rig, gloves, true);
      expect(Math.max(...sample(1.35).map((p) => p.length()))).toBeLessThan(0.02);
      showKeepingGear(rig, gloves, false);
      expect(mesh.geometry).toBe(original);
      expect(sample(0.73)).toEqual(open);
    }
    motion.clear();
  },
);

test.each(['maleBody', 'femaleBody'] as const)(
  '%s shoulder and hand normals turn smoothly across the packed close-up mesh',
  async (body) => {
    const rig = await equipment(FIRST_BALL_MODELS[body]);
    rig.updateMatrixWorld(true);
    const mesh = rig.getObjectByName('body_lod0') as SkinnedMesh;
    const normals = mesh.geometry.getAttribute('normal');
    const corners = mesh.geometry.getIndex()!;
    const points = Array.from({ length: normals.count }, (_, i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
    );
    const directions = points.map((_, i) => new Vector3().fromBufferAttribute(normals, i));
    const neighbours = points.map(() => new Set<number>());
    for (let i = 0; i < corners.count; i++) {
      const a = corners.getX(i),
        b = corners.getX(i % 3 === 2 ? i - 2 : i + 1);
      neighbours[a]!.add(b);
      neighbours[b]!.add(a);
    }
    function meanAngle(min: number, max: number) {
      let sum = 0,
        edges = 0;
      for (const [i, { x, y }] of points.entries()) {
        const width = Math.abs(x);
        if (y < 1.34 || width < min || width > max) continue;
        for (const j of neighbours[i]!) {
          sum += directions[i]!.angleTo(directions[j]!);
          edges++;
        }
      }
      expect(edges).toBeGreaterThan(100);
      return (sum * 180) / (Math.PI * edges);
    }
    expect(meanAngle(0.18, 0.358)).toBeLessThan(19);
    expect(meanAngle(0.58, 0.84)).toBeLessThan(38);
  },
);
