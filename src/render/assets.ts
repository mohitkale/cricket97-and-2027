import { type AnimationClip, type Object3D, Texture, TextureLoader } from 'three';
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
  // Only the streamed packs use this parser. Three requests all 71 animations
  // together, which otherwise creates over a thousand tracks in a single frame.
  const deferred = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => {
    // Without workers Meshopt queues all 108 portrait views in one microtask
    // drain. Limit the morph buffers per reset frame, including on cache hits.
    if (parser.json.images) {
      let views = 0;
      let gate: Promise<void>;
      parser.options.meshoptDecoder = {
        ...MeshoptDecoder,
        decodeGltfBufferAsync(...args: Parameters<typeof MeshoptDecoder.decodeGltfBufferAsync>) {
          if (views++ % 8 === 0) gate = nextFrame();
          return gate.then(() => MeshoptDecoder.decodeGltfBufferAsync(...args));
        },
      };
    }
    // WebKit can block several animation frames in createImageBitmap for the
    // two embedded 3072px WebPs. Wait for an async decode before exposing them
    // to Three, which still owns their blob URLs, samplers and colour space.
    if (typeof Image !== 'undefined' && typeof Image.prototype.decode === 'function') {
      const textures = new TextureLoader();
      textures.load = (url, ready, _, fail) => {
        const image = new Image();
        const texture = new Texture(image);
        image.decoding = 'async';
        image.src = url;
        image.decode().then(() => {
          texture.needsUpdate = true;
          ready?.(texture);
        }, fail);
        return texture;
      };
      parser.textureLoader = textures;
    }
    let batch: Promise<void>;
    return {
      name: 'between-balls',
      loadAnimation(index: number) {
        if (index % 6 === 0) batch = nextFrame();
        return batch.then(() => parser.loadAnimation(index));
      },
    };
  });
  return {
    resume,
    nextFrame,
    async load(path: string) {
      const response = await fetch(assetUrl(path));
      if (!response.ok) throw new Error(`Could not load ${path}`);
      const data = await response.arrayBuffer();
      await nextFrame();
      return deferred.parseAsync(data, '');
    },
  };
}
