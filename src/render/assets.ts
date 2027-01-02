import {
  type AnimationClip,
  DataTexture,
  type Loader,
  type Object3D,
  Texture,
  TextureLoader,
  Vector2,
  type WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { productionAsset, unpack } from './packed';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Address of a built asset, e.g. assetUrl('equipment/cricket-ball.glb'). Honours the base path. */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`;

async function loadGLTF(path: string, early?: Response) {
  // A preload can fail after the response headers arrive. Retry the normal
  // path once if reading the body fails, as for a failed early fetch.
  const preloaded = early && (await unpack(early).catch(() => undefined));
  if (preloaded) return loader.parseAsync(preloaded, '');
  if (import.meta.env.DEV) return loader.loadAsync(assetUrl(path));
  return loader.parseAsync(await unpack(await fetch(assetUrl(productionAsset(path)))), '');
}

/** Load a .glb built by `npm run assets` (meshopt geometry, WebP textures). */
export async function loadModel(path: string): Promise<Object3D> {
  const gltf = await loadGLTF(path);
  return gltf.scene;
}

// The opening lineup and the field share one download and decode for their
// read-only clips. Each actor still has its own mixer.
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
  const gltf = await loadGLTF(path, await data);
  return gltf.animations;
}

// WebKit can spend >100 ms converting an already decoded 3072px image
// inside texSubImage2D. Read straight RGBA in strips before that upload.
// Keep a single scratch strip per atlas. Copy replaces transparent pixels
// as well, so an eyebrow never picks up colour from the preceding strip.
async function portraitPixels(image: HTMLImageElement, frame: () => Promise<void>) {
  const { width, height } = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 128;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.globalCompositeOperation = 'copy';
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += canvas.height) {
    await frame();
    ctx.drawImage(image, 0, -y);
    const rows = Math.min(canvas.height, height - y);
    pixels.set(ctx.getImageData(0, 0, width, rows).data, y * width * 4);
  }
  return new DataTexture(pixels, width, height);
}

/** GPU process transfers can block the next paint even after the WebGL
 * call returns. Reserve the shared storage first, then send consecutive
 * views of the CPU buffer. The actor keeps its old face until this resolves. */
export async function uploadPortrait(
  map: Texture,
  renderer: Pick<WebGLRenderer, 'initTexture' | 'copyTextureToTexture'>,
  frame: () => Promise<void>,
) {
  await frame();
  if (!(map instanceof DataTexture)) return renderer.initTexture(map);
  const { data, width, height } = map.image;
  if (!(data instanceof Uint8Array)) return renderer.initTexture(map);
  map.source.dataReady = false;
  try {
    renderer.initTexture(map);
  } finally {
    map.source.dataReady = true;
  }
  const auto = map.mipmapsAutoUpdate;
  for (let y = 0; y < height; y += 192) {
    await frame();
    const end = Math.min(y + 192, height);
    const strip = new DataTexture(data.subarray(y * width * 4, end * width * 4), width, end - y);
    // Rebuild the mip chain only once. Keep the full CPU copy available
    // for context restoration, including if a delivery interrupts the queue.
    map.mipmapsAutoUpdate = auto && end === height;
    try {
      renderer.copyTextureToTexture(strip, map, null, new Vector2(0, y));
    } finally {
      map.mipmapsAutoUpdate = auto;
    }
  }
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
      parser.textureLoader = new TextureLoader();
      const textures: Loader<Texture> = parser.textureLoader;
      textures.load = (url, ready, _, fail) => {
        const image = new Image();
        const texture = new Texture(image);
        image.decoding = 'async';
        image.src = url;
        image.decode().then(async () => {
          const map = (await portraitPixels(image, nextFrame).catch(() => undefined)) ?? texture;
          map.needsUpdate = true;
          ready(map);
        }, fail);
        return texture;
      };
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
      const response = await fetch(assetUrl(import.meta.env.PROD ? productionAsset(path) : path));
      if (!response.ok) throw new Error(`Could not load ${path}`);
      const data = await (import.meta.env.PROD ? unpack(response) : response.arrayBuffer());
      await nextFrame();
      return deferred.parseAsync(data, '');
    },
  };
}
