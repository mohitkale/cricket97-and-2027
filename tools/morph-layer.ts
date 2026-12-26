import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';

// Three r187 has no public hook for the CPU packing step. Keep the adapter
// local to this one pinned module. Its native loop handles all other layouts.
const moduleId = normalizePath(fileURLToPath(import.meta.resolve('three')));
const reader = normalizePath(
  fileURLToPath(new URL('../src/render/morph-layer.ts', import.meta.url)),
);
const loop = 'for ( let j = 0; j < morphTarget.count; j ++ ) {';
const scope = 'function WebGLMorphtargets( gl, capabilities, textures ) {';

export function withMorphLayers(code: string) {
  const at = code.indexOf(loop);
  const start = code.indexOf(scope);
  if (start < 0 || at < start || at !== code.lastIndexOf(loop)) return;
  const body = code.slice(start, at);
  if (
    !body.includes('const buffer = new Float32Array( width * height * 4 * morphTargetsCount );') ||
    !body.trimEnd().endsWith('const offset = width * height * 4 * i;')
  )
    return;
  return (
    `import {packMorphLayer} from ${JSON.stringify(reader)};\n` +
    code.slice(0, at) +
    'if (hasMorphPosition && !hasMorphColors && (!hasMorphNormals || morphNormal) && packMorphLayer(buffer, offset, morphTarget, morphNormal)) continue;\n' +
    code.slice(at)
  );
}

export function morphLayers(): Plugin {
  return {
    name: 'cricket-morph-layers',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0] !== moduleId) return;
      return withMorphLayers(code);
    },
  };
}
