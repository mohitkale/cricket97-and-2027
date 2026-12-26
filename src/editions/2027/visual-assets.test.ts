import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { playerAppearance } from './player-appearance';

test('every fitted hairstyle supplies UVs and an alpha mask for the shared finish', async () => {
  await MeshoptDecoder.ready;
  const file = new URL('../../../public/assets/characters/2027-hairstyles.glb', import.meta.url);
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .read(file.pathname);
  const styles = doc.getRoot().listMeshes();
  expect(styles).toHaveLength(6);
  for (const mesh of styles) {
    for (const primitive of mesh.listPrimitives()) {
      expect(primitive.getAttribute('TEXCOORD_0')?.getCount()).toBe(
        primitive.getAttribute('POSITION')!.getCount(),
      );
      const colour = primitive.getAttribute('COLOR_0')!;
      const coverage = Array.from(
        { length: colour.getCount() },
        (_, i) => colour.getElement(i, [])[3]!,
      );
      expect(Math.min(...coverage)).toBeLessThan(0.85);
      expect(Math.max(...coverage)).toBe(1);
      const material = primitive.getMaterial()!;
      expect(material.getBaseColorTexture()).toBeTruthy();
      expect(material.getAlphaMode()).toBe('MASK');
    }
  }
});

test('both socket accessories ship as single draws with a shared 500 triangle budget', async () => {
  await MeshoptDecoder.ready;
  const file = new URL('../../../public/assets/equipment/2027-local-headwear.glb', import.meta.url);
  const doc = await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .read(file.pathname);
  const scene = doc.getRoot().listScenes()[0]!;
  expect(scene.getName()).toBe('RosterAccessories');
  expect(
    scene
      .listChildren()
      .map((node) => node.getName())
      .sort(),
  ).toEqual(['Pagri', 'WrapShades']);
  let triangles = 0;
  for (const node of scene.listChildren()) {
    const parts = node.getMesh()!.listPrimitives();
    expect(parts).toHaveLength(1);
    expect(parts[0]!.getAttribute('COLOR_0')).toBeTruthy();
    triangles += parts[0]!.getIndices()!.getCount() / 3;
  }
  expect(triangles).toBeLessThanOrEqual(500);
});

test('the helmet has four separate horizontal steel bars across the front', async () => {
  const file = new URL('../../../assets/src/equipment/helmet.glb', import.meta.url);
  const doc = await new NodeIO().read(file.pathname);
  const steel = doc
    .getRoot()
    .listMeshes()[0]
    ?.listPrimitives()
    .find((primitive) => primitive.getMaterial()?.getName() === 'steel');
  const positions = steel?.getAttribute('POSITION')?.getArray();
  const heights = new Set<number>();
  if (!positions) throw new Error('The steel grille is missing its geometry');
  for (let index = 0; index < positions.length; index += 3) {
    const [x, y, z] = positions.slice(index, index + 3);
    if (x !== undefined && y !== undefined && z !== undefined && Math.abs(x) < 0.004 && z > 0.135) {
      heights.add(Math.round((y - 0.011) / 0.022));
    }
  }
  expect([...heights].sort()).toEqual([0, 1, 2, 3]);
});

test('both outfield cards have an opaque figure in every pose and transparent margins', async () => {
  const file = new URL(
    '../../../public/assets/characters/2027-outfield-cards.webp',
    import.meta.url,
  );
  const { data, info } = await sharp(file.pathname)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([192, 576]);
  const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      const left = col * 48;
      const top = row * 96;
      expect(alpha(left, top)).toBe(0);
      let pixels = 0;
      for (let y = top; y < top + 96; y++) {
        for (let x = left; x < left + 48; x++) {
          if ((alpha(x, y) ?? 0) > 192) pixels++;
        }
      }
      expect(pixels).toBeGreaterThan(200);
    }
  }
});

test.each(['male', 'female'] as const)(
  'the shipped %s rig carries separate facial and clothing shapes at every detail level',
  async (gender) => {
    await MeshoptDecoder.ready;
    const file = new URL(
      `../../../public/assets/characters/2027-${gender}-fit.glb`,
      import.meta.url,
    );
    const doc = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
      .read(file.pathname);
    const features = Object.keys(playerAppearance({ team: 'India', number: 1, gender }).face);
    if (gender === 'male') features.push('DhotiFit');
    for (const level of [0, 1, 2]) {
      const mesh = doc
        .getRoot()
        .listMeshes()
        .find((item) => item.getName() === `body_lod${level}`);
      const names = mesh?.getExtras().targetNames as string[] | undefined;
      const prim = mesh?.listPrimitives()[0];
      if (!prim || !names) throw new Error('Missing fitted body and morph targets');
      for (const feature of [...features, 'HairCrop']) {
        const target = prim.listTargets()[names.indexOf(feature)];
        const offsets = target?.getAttribute('POSITION');
        expect(
          offsets?.getArray()?.some((value) => value !== 0),
          `${level}: ${feature}`,
        ).toBe(true);
      }
      if (level === 0)
        expect(names).toEqual(
          expect.arrayContaining([
            'Smile',
            'HalfSmile',
            'LipPress',
            'BrowLift',
            'Brow',
            'Appeal',
            'HeadwearFit',
          ]),
        );
    }
  },
);

test.each(['male', 'female'] as const)(
  'all thirteen %s shirts have different facial geometry in the shipped close and field models',
  async (gender) => {
    await MeshoptDecoder.ready;
    const doc = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
      .read(new URL('../../../public/assets/characters/2027-heads.glb', import.meta.url).pathname);
    const squad = Array.from({ length: 13 }, (_, slot) =>
      playerAppearance({ team: 'India', gender, number: slot + 1 }),
    );
    expect(new Set(squad.map((p) => p.head)).size).toBe(13);
    for (const detail of ['', 'Mid']) {
      const node = doc
        .getRoot()
        .listNodes()
        .find((n) => n.getName() === gender + 'Head' + detail)!;
      const mesh = node.getMesh()!;
      const prim = mesh.listPrimitives()[0]!;
      const targets = prim.listTargets();
      const names = mesh.getExtras().targetNames as string[];
      expect(names).toEqual(
        expect.arrayContaining([
          'Smile',
          'HalfSmile',
          'LipPress',
          'Brow',
          'BrowLift',
          'Appeal',
          'Blink',
          ...Object.keys(squad[0]!.face).map((name) => 'Identity' + name),
        ]),
      );
      if (detail) expect(prim.getIndices()!.getCount() / 3).toBeLessThanOrEqual(560);
      const position = prim.getAttribute('POSITION')!;
      const scale = node.getScale()[0];
      const [tx, ty, tz] = node.getTranslation();
      const faceVertices = Array.from({ length: position.getCount() }, (_, i) => i).filter((i) => {
        const [x, y, z] = position.getElement(i, [0, 0, 0]);
        const height = ty + y! * scale;
        return (
          Math.abs(tx + x! * scale) < 0.067 &&
          height > 0.032 &&
          height < 0.155 &&
          tz + z! * scale > 0.047
        );
      });
      expect(faceVertices.length).toBeGreaterThan(15);
      if (!detail) {
        const atlas = prim.getMaterial()!.getBaseColorTexture()!;
        const image = await sharp(atlas.getImage()!).metadata();
        expect([image.width, image.height]).toEqual([2304, 1152]);
        const colour = prim.getAttribute('COLOR_0')!,
          uv = prim.getAttribute('TEXCOORD_0')!;
        const eyes = Array.from({ length: uv.getCount() }, (_, i) => i)
          .filter((i) => colour.getElement(i, [])[2] === 0)
          .map((i) => uv.getElement(i, []))
          .filter(([, v]) => v! * 768 < 300);
        expect(eyes.length).toBeGreaterThan(250);
        // The transparent cornea island would be black in the opaque face atlas.
        expect(eyes.some(([u, v]) => u! * 512 > 494 && v! * 768 > 278)).toBe(false);
        // Both eyelids close on the actual shipped surface. Smiles also reach the eyes.
        for (const side of [1, -1]) {
          const lid = faceVertices.filter((i) => {
            const [x, y] = position.getElement(i, [0, 0, 0]);
            const lateral = side * (tx + x! * scale);
            return lateral > 0.017 && lateral < 0.049 && Math.abs(ty + y! * scale - 0.127) < 0.01;
          });
          for (const [name, minimum] of [
            ['Blink', 0.003],
            ['Smile', 0.00025],
          ] as const) {
            const shape = targets[names.indexOf(name)]!.getAttribute('POSITION')!;
            expect(
              Math.max(...lid.map((i) => Math.abs(shape.getElement(i, [0, 0, 0])[1]! * scale))),
            ).toBeGreaterThan(minimum);
          }
        }
      }
      const sculpts = squad.map((profile) => {
        const sample = (id: number, i: number) =>
          id === 0
            ? [0, 0, 0]
            : targets[names.indexOf('Identity' + id)]!.getAttribute('POSITION')!.getElement(
                i,
                [0, 0, 0],
              );
        return faceVertices.flatMap((i) => {
          const a = sample(profile.head, i),
            b = sample(profile.secondaryHead, i);
          return a.map((v, k) => scale * (v * (1 - profile.headBlend) + b[k]! * profile.headBlend));
        });
      });
      // Compare the central face only. Ears, scalp, neck, clothing and paint cannot satisfy it.
      for (const [i, a] of sculpts.entries())
        for (const b of sculpts.slice(i + 1)) {
          expect(Math.max(...a.map((v, k) => Math.abs(v - b[k]!)))).toBeGreaterThan(0.003);
        }
    }
  },
);

test.each(['male', 'female'])(
  'each %s portrait keeps a full neck at the helmet socket in close and field views',
  async (gender) => {
    await MeshoptDecoder.ready;
    const doc = await new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
      .read(new URL('../../../public/assets/characters/2027-heads.glb', import.meta.url).pathname);
    for (const detail of ['', 'Mid']) {
      const node = doc
        .getRoot()
        .listNodes()
        .find((n) => n.getName() === gender + 'Head' + detail)!;
      const mesh = node.getMesh()!;
      const prim = mesh.listPrimitives()[0]!;
      const positions = prim.getAttribute('POSITION')!;
      const indices = prim.getIndices()!.getArray()!;
      const scale = node.getScale()[0];
      const height = -node.getTranslation()[1] / scale;
      const names = mesh.getExtras().targetNames as string[];
      for (let id = 0; id < 13; id++) {
        const delta = prim.listTargets()[names.indexOf('Identity' + id)]?.getAttribute('POSITION');
        const points = Array.from({ length: positions.getCount() }, (_, i) => {
          const offset = delta?.getElement(i, [0, 0, 0]);
          return positions.getElement(i, [0, 0, 0]).map((v, k) => v + (offset?.[k] ?? 0));
        });
        // Cut the triangle edges at the socket. Vertex-only bounds would include
        // jaw and shirt edges and miss thin spots in the simplified field mesh.
        const x: number[] = [],
          z: number[] = [];
        for (let i = 0; i < indices.length; i++) {
          const a = points[indices[i]!]!;
          const b = points[indices[i % 3 === 2 ? i - 2 : i + 1]!]!;
          if (a[1]! >= height || b[1]! < height) continue;
          const t = (height - a[1]!) / (b[1]! - a[1]!);
          x.push(a[0]! + t * (b[0]! - a[0]!));
          z.push(a[2]! + t * (b[2]! - a[2]!));
        }
        const width = scale * (Math.max(...x) - Math.min(...x));
        const depth = scale * (Math.max(...z) - Math.min(...z));
        expect(width).toBeGreaterThan(gender === 'male' ? 0.108 : 0.089);
        expect(width).toBeLessThan(gender === 'male' ? 0.134 : 0.118);
        expect(depth).toBeGreaterThan(gender === 'male' ? 0.092 : 0.079);
      }
    }
  },
);
