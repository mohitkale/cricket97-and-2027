import type { BufferAttribute, InterleavedBufferAttribute } from 'three';

type Attribute = BufferAttribute | InterleavedBufferAttribute;
const prepared = new WeakMap<Attribute, { normal: Attribute; layer: Float32Array }>();

// Only the immutable, authored expressions are common to every fitted head.
// Per-player eye offsets never enter this cache. Entries die with the pack.
export function prepareExpression(position: Attribute, normal: Attribute) {
  if (prepared.get(position)?.normal === normal) return;
  const layer = new Float32Array(position.count * 8);
  if (packMorphLayer(layer, 0, position, normal)) prepared.set(position, { normal, layer });
}

// GLTFLoader exposes the meshopt shapes as padded signed shorts. AimX and AimY
// are tightly packed floats. Respect attribute offsets and leave other shapes
// (including colours and half floats) to Three's general attribute reader.
function layout(a: Attribute) {
  if (a.itemSize !== 3) return;
  const data = a.array;
  if (
    !(data instanceof Int16Array && a.normalized) &&
    !(data instanceof Float32Array && !a.normalized)
  )
    return;
  const interleaved = 'data' in a;
  return {
    data,
    start: interleaved ? a.offset : 0,
    step: interleaved ? a.data.stride : 3,
    normalized: a.normalized,
  };
}

/** Pack one position or position/normal layer into Three's zero-filled RGBA32F buffer. */
export function packMorphLayer(
  output: Float32Array,
  offset: number,
  position: Attribute,
  normal?: Attribute,
) {
  const shared = prepared.get(position);
  if (shared && shared.normal === normal) {
    output.set(shared.layer, offset);
    return true;
  }
  const p = layout(position);
  const n = normal && layout(normal);
  if (!p || (normal && (!n || normal.count !== position.count))) return false;
  const stride = normal ? 8 : 4;
  for (const channel of [p, n]) {
    if (!channel) continue;
    const { data, start, step, normalized } = channel;
    let target = offset;
    for (let j = 0, i = start; j < position.count; j++, i += step) {
      const x = data[i]!,
        y = data[i + 1]!,
        z = data[i + 2]!;
      // Signed normalised -32768 and -32767 both decode to -1.
      if (!normalized || x || y || z) {
        output[target] = normalized ? Math.max(-1, x / 32767) : x;
        output[target + 1] = normalized ? Math.max(-1, y / 32767) : y;
        output[target + 2] = normalized ? Math.max(-1, z / 32767) : z;
      }
      target += stride;
    }
    offset += 4;
  }
  return true;
}
