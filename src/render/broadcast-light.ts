import {
  Color,
  DataTexture,
  DataUtils,
  DirectionalLight,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
  type Scene,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { LightCondition } from '../game/venues';
import { PITCH } from '../sim/units';
import { assetUrl } from './assets';
import { FIRST_BALL_GROUND } from './first-ball-assets';
import { mapSkyRows } from './sky-rows';

const skies = {
  day: { brightness: 0.53, tint: '#94bcd5' },
  dusk: { brightness: 0.19, tint: '#8b6c6b' },
  night: { brightness: 0.45, tint: '#172437' },
} as const;

// The panoramas have different radiometric scales. Keep their original
// energy for reflections but roll off the visible sun before bloom and ACES.
export function exposeSky(data: Uint16Array, condition: LightCondition) {
  const exposure = skies[condition].brightness;
  const knee = 0.42;
  const ceiling = 1.02;
  const threshold = DataUtils.toHalfFloat(knee / exposure);
  for (let i = 0; i < data.length; i += 4) {
    const peak = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
    if (peak <= threshold) continue;
    const raw = DataUtils.fromHalfFloat(peak) * exposure;
    const gain = (knee + ((ceiling - knee) * (raw - knee)) / (raw + ceiling - 2 * knee)) / raw;
    for (let c = i; c < i + 3; c++)
      data[c] = DataUtils.toHalfFloat(DataUtils.fromHalfFloat(data[c]!) * gain);
  }
}

// Native decompression avoids decoding half a million RGBE pixels in JS.
// Keep the original path on browsers without streaming gzip support.
async function loadSky(url: string, condition: LightCondition) {
  if (typeof DecompressionStream === 'undefined') {
    const raw = await new HDRLoader().setDataType(HalfFloatType).loadAsync(url);
    const { data, width, height } = raw.image;
    if (data instanceof Uint16Array) mapSkyRows(data, width, height, condition);
    return raw;
  }
  const file = await fetch(url.replace(/\.hdr$/, '.bin'));
  if (!file.ok || !file.body) return;
  const stream = file.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = await new Response(stream).arrayBuffer();
  if (bytes.byteLength !== 1024 * 512 * 8) return;
  const sky = new DataTexture(new Uint16Array(bytes), 1024, 512, RGBAFormat, HalfFloatType);
  sky.colorSpace = LinearSRGBColorSpace;
  sky.flipY = true;
  sky.minFilter = sky.magFilter = LinearFilter;
  sky.needsUpdate = true;
  return sky;
}

export async function setBroadcastSky(scene: Scene, condition: LightCondition, phone: boolean) {
  const { brightness, tint } = skies[condition];
  scene.background = new Color(tint);
  const url = assetUrl(FIRST_BALL_GROUND.skies[condition]);
  const panorama = await loadSky(url, condition).catch(() => undefined);
  if (!panorama) return false;
  const { width, height, data } = panorama.image;
  if (!(data instanceof Uint16Array)) return false;
  panorama.mapping = EquirectangularReflectionMapping;
  // The phone tier never samples environment reflections. Reuse its pixels.
  const pixels = phone ? data : data.slice();
  exposeSky(pixels, condition);
  const display = phone
    ? panorama
    : new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  display.mapping = panorama.mapping;
  display.flipY = panorama.flipY;
  display.colorSpace = panorama.colorSpace;
  display.minFilter = display.magFilter = LinearFilter;
  display.needsUpdate = true;
  scene.background = display;
  scene.backgroundIntensity = brightness;
  if (!phone) {
    scene.environment = panorama;
    scene.environmentIntensity = condition === 'night' ? 0.22 : 0.32;
  }
  return true;
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

export function stadiumFloodlights(
  scene: Scene,
  condition: 'dusk' | 'night',
  phone: boolean,
  shadowCount = 4,
) {
  const night = condition === 'night';
  const lights = CORNERS.map(([x, z], index) => {
    const strength = night ? (index === 0 ? 0.88 : 0.63) : 0.27;
    const light = new DirectionalLight(index < 2 ? '#e5ecff' : '#fff2dc', strength);
    // Keep all four light sources. Reserve phone draw calls for the animated scenery.
    light.castShadow = night && index < shadowCount;
    const edge = 6;
    Object.assign(light.shadow.camera, {
      left: -edge,
      right: edge,
      top: edge,
      bottom: -edge,
      near: 1,
      far: 36,
    });
    const size = phone ? 256 : 512;
    light.shadow.mapSize.set(size, size);
    light.shadow.radius = 3;
    light.shadow.bias = -0.0018;
    light.shadow.normalBias = 0.018;
    scene.add(light, light.target);
    return { light, x, z };
  });
  function setEnd(end: number) {
    for (const { light, x, z } of lights) {
      light.position.set(x * 9, 12, end + z * 10);
      light.target.position.set(0, 0.15, end - (end === 0 ? -1 : 1) * 1.75);
    }
  }
  setEnd(PITCH.length);
  return setEnd;
}
