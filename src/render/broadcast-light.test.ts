import { readFile } from 'node:fs/promises';
import { DataTexture, DataUtils, HalfFloatType, RGBAFormat, Scene } from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { expect, test, vi } from 'vitest';
import { setBroadcastSky } from './broadcast-light';
import { FIRST_BALL_GROUND } from './first-ball-assets';

test.each(['day', 'dusk', 'night'] as const)(
  '%s sky retains midtones, limits glare and leaves stadium lighting independent',
  async (light) => {
    const buffer = await readFile('public/assets/' + FIRST_BALL_GROUND.skies[light]);
    const { data, width, height } = new HDRLoader()
      .setDataType(HalfFloatType)
      .parse(Uint8Array.from(buffer).buffer);
    if (!width || !height || !data) throw new Error('Missing sky pixels');
    const load = vi
      .spyOn(HDRLoader.prototype, 'loadAsync')
      .mockImplementation(
        async () => new DataTexture(data.slice(), width, height, RGBAFormat, HalfFloatType),
      );
    const unpack = globalThis.DecompressionStream;
    vi.stubGlobal('DecompressionStream', undefined);
    try {
      const scene = new Scene(),
        mobile = new Scene();
      await setBroadcastSky(scene, light, false);
      await setBroadcastSky(mobile, light, true);
      expect(mobile.environment).toBeNull();
      const pixels = (s: Scene) => (s.background as DataTexture).image.data as Uint16Array;
      const hdr = (scene.environment as DataTexture).image.data as Uint16Array;
      const sky = pixels(scene);
      expect(sky).not.toBe(hdr);
      expect(Buffer.compare(Buffer.from(sky.buffer), Buffer.from(pixels(mobile).buffer))).toBe(0);
      // The build-time sky must match both the full HDR and the phone view
      // byte for byte, without falling back to JavaScript RGBE decoding.
      vi.stubGlobal('DecompressionStream', unpack);
      const path = FIRST_BALL_GROUND.skies[light].replace(/\.hdr$/, '.bin');
      const packed = await readFile('public/assets/' + path);
      expect(packed.length).toBeLessThan(buffer.length);
      vi.stubGlobal('fetch', async (url: string) => {
        if (!url.endsWith(path)) throw new Error('Unexpected sky request');
        return new Response(Uint8Array.from(packed));
      });
      for (const phone of [false, true]) {
        const fast = new Scene();
        expect(await setBroadcastSky(fast, light, phone)).toBe(true);
        expect((fast.background as DataTexture).flipY).toBe(true);
        expect(Buffer.compare(Buffer.from(sky.buffer), Buffer.from(pixels(fast).buffer))).toBe(0);
        if (phone) expect(fast.environment).toBeNull();
        else
          expect(
            Buffer.compare(
              Buffer.from(hdr.buffer),
              Buffer.from((fast.environment as DataTexture).image.data!.buffer),
            ),
          ).toBe(0);
      }
      expect(load).toHaveBeenCalledTimes(2);
      let max = 0,
        lights = 0,
        changed = 0;
      for (let i = 0; i < width * height * 0.54 * 4; i += 4) {
        max = Math.max(max, sky[i]!, sky[i + 1]!, sky[i + 2]!);
        if (hdr[i] !== sky[i]) changed++;
        if (DataUtils.fromHalfFloat(sky[i + 1]!) * scene.backgroundIntensity > 0.6) lights++;
      }
      expect(DataUtils.fromHalfFloat(max) * scene.backgroundIntensity).toBeLessThan(1.021);
      expect(lights / (width * height * 0.54)).toBeLessThan(0.08);
      expect(changed).toBeGreaterThan(0);
      expect(changed / (width * height * 0.54)).toBeLessThan(0.2);
    } finally {
      vi.unstubAllGlobals();
      load.mockRestore();
    }
  },
);
