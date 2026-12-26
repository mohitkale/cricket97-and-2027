import { readFile } from 'node:fs/promises';
import {
  Float32BufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Uint16BufferAttribute,
} from 'three';
import { expect, test } from 'vitest';
import { packMorphLayer, prepareExpression } from '../src/render/morph-layer';
import { withMorphLayers } from './morph-layer';

test('the pinned Three module accepts one fast path and retains its native fallback', async () => {
  const source = await readFile(new URL(import.meta.resolve('three')), 'utf8');
  const code = withMorphLayers(source);
  expect(code?.match(/packMorphLayer\(buffer/g)).toHaveLength(1);
  expect(code?.includes('morph.fromBufferAttribute( morphTarget, j )')).toBe(true);
  expect(
    withMorphLayers(source.replace('function WebGLMorphtargets(', 'function changed(')),
  ).toBeUndefined();
  expect(withMorphLayers(source + source)).toBeUndefined();
});

test('the packed layer matches Three getters for padded shapes, normals and float eye aim', () => {
  const data = new InterleavedBuffer(
    new Int16Array([99, -32768, 0, 32767, 99, 1462, -32767, -4, 99, 2, -3, 16]),
    4,
  );
  const shape = new InterleavedBufferAttribute(data, 3, 1, true);
  const eyes = new Float32BufferAttribute([-2, 3, 0, 0.13, -0.2, 0, 0, -0, 0], 3);
  for (const position of [shape, eyes]) {
    for (const normal of [undefined, shape]) {
      const packed = new Float32Array(48);
      const expected = packed.slice();
      for (let i = 0; i < position.count; i++) {
        const offset = 12 + i * (normal ? 8 : 4);
        expected.set([position.getX(i), position.getY(i), position.getZ(i)], offset);
        if (normal) expected.set([normal.getX(i), normal.getY(i), normal.getZ(i)], offset + 4);
      }
      expect(packMorphLayer(packed, 12, position, normal)).toBe(true);
      expect(packed).toStrictEqual(expected);
    }
  }
});

test('prepared expressions keep padding and never replace a different normal or an eye channel', () => {
  const pos = new Float32BufferAttribute([0.5, 0.25, 0], 3);
  const normal = new Float32BufferAttribute([1, 0, 1], 3);
  const eye = new Float32BufferAttribute([0, 0.25, 0], 3);
  prepareExpression(pos, normal);
  prepareExpression(pos, normal);
  const layers = new Float32Array(32);
  expect(packMorphLayer(layers, 0, pos, normal)).toBe(true);
  expect(packMorphLayer(layers, 8, pos, eye)).toBe(true);
  expect(packMorphLayer(layers, 16, eye, normal)).toBe(true);
  expect(packMorphLayer(layers, 24, pos)).toBe(true);
  expect([...layers.slice(0, 8)]).toEqual([0.5, 0.25, 0, 0, 1, 0, 1, 0]);
  expect([...layers.slice(8, 16)]).toEqual([0.5, 0.25, 0, 0, 0, 0.25, 0, 0]);
  expect([...layers.slice(16, 24)]).toEqual([0, 0.25, 0, 0, 1, 0, 1, 0]);
  expect([...layers.slice(24)]).toEqual([0.5, 0.25, 0, 0, 0, 0, 0, 0]);
});

test('unrecognised or mismatched layouts fall through without touching the texture', () => {
  const output = new Float32Array(16).fill(5);
  const shape = new Float32BufferAttribute([1, 2, 3], 3);
  const other = new Uint16BufferAttribute([1, 2, 3], 3, true);
  expect(packMorphLayer(output, 0, shape, other)).toBe(false);
  expect(packMorphLayer(output, 0, other)).toBe(false);
  expect(packMorphLayer(output, 0, shape, new Float32BufferAttribute([1, 2, 3, 4, 5, 6], 3))).toBe(
    false,
  );
  expect(output.every((value) => value === 5)).toBe(true);
});
