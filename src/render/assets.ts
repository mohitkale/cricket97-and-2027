import type { AnimationClip, Object3D } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Address of a built asset, e.g. assetUrl('equipment/cricket-ball.glb'). Honours the base path. */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`;

/** Load a .glb built by `npm run assets` (meshopt geometry, WebP textures). */
export async function loadModel(path: string): Promise<Object3D> {
  const gltf = await loader.loadAsync(assetUrl(path));
  return gltf.scene;
}

// Three shares in-flight transfers but parses each GLTF separately. The opening
// lineup and the field use the same read-only clips, with their own mixers.
const pendingClips = new Map<string, Promise<AnimationClip[]>>();

export function loadClips(path: string): Promise<AnimationClip[]> {
  const pending = pendingClips.get(path);
  if (pending) return pending;
  const clips = decodeClips(path).finally(() => pendingClips.delete(path));
  pendingClips.set(path, clips);
  return clips;
}

async function decodeClips(path: string) {
  const early = globalThis.window?.openingClips;
  const data = early?.get(path);
  if (data) early?.delete(path);
  const bytes = data && (await data);
  const gltf = await (bytes ? loader.parseAsync(bytes, '') : loader.loadAsync(assetUrl(path)));
  return gltf.animations;
}

/** A transfer may finish during a later delivery. Start at most one preparation
 * step per free frame, including when the player advances the ball manually. */
export function betweenBallLoader(available: () => boolean) {
  const waiting: (() => void)[] = [];
  let scheduled = false;
  function resume() {
    if (scheduled || !waiting.length || !available()) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!available()) return;
      waiting.shift()?.();
      resume();
    });
  }
  function nextFrame() {
    return new Promise<void>((resolve) => {
      waiting.push(resolve);
      resume();
    });
  }
  return {
    resume,
    nextFrame,
    async load(path: string) {
      const response = await fetch(assetUrl(path));
      if (!response.ok) throw new Error(`Could not load ${path}`);
      const data = await response.arrayBuffer();
      await nextFrame();
      return loader.parseAsync(data, '');
    },
  };
}
