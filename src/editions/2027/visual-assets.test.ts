import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { expect, test } from 'vitest';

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
