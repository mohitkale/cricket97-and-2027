import { type Camera, type Scene, Vector2, type WebGLRenderer } from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type { LightCondition } from '../game/venues';
import { shouldStepDown, type Tier } from '../platform/tier';

export const minimumScale = (tier: Tier) =>
  tier === 'desktop' ? 0.68 : tier === 'phone' ? 0.62 : 0.55;

/** Count delivered animation frames, independently of simulation speed or input redraws. */
export function liveFrameRate() {
  let start: number | undefined;
  let intervals = 0;
  return (now?: number) => {
    if (start === undefined || now === undefined) {
      start = now;
      intervals = 0;
      return;
    }
    intervals++;
    const elapsed = now - start;
    if (elapsed < 1000) return;
    const rate = Math.round((1000 * intervals) / elapsed);
    intervals = 0;
    start = now;
    return rate;
  };
}

export function lowerResolution(tier: Tier, current: number, gaps: readonly number[]) {
  // The browser's refresh interval is separate from short bursts of poor rendering.
  const activeTier = tier === 'phone-low' ? 'phone' : tier;
  return shouldStepDown(activeTier, gaps)
    ? Math.max(minimumScale(tier), Math.round((current - 0.11) * 100) / 100)
    : current;
}

// A phone can miss most of its first delivery before a 120-frame window fills.
// Ignore pauses and isolated hitches. Restore detail more slowly than we shed it.
export function frameScale(tier: Tier, auto = false) {
  const gaps: number[] = [];
  let scale = 1,
    last = -1,
    smooth = 0;
  return {
    get value() {
      return scale;
    },
    observe(now: number) {
      const gap = now - last;
      const first = last < 0;
      last = now;
      if (first || gap < 5) return;
      if (tier === 'desktop') {
        if (auto && gap > 400) {
          gaps.length = 0;
          return;
        }
        if (auto || gap <= 125) gaps.push(gap);
        // Hidden adapter names are common. Respond to persistently sub-27 fps
        // during the first ball, keeping the ordinary 120-frame rule for mild load.
        if (auto && gaps.length % 16 === 0 && gaps.slice(-16).filter((t) => t > 37).length >= 12) {
          scale = Math.max(minimumScale(tier), Math.round(100 * (scale - 0.11)) / 100);
          gaps.length = 0;
        } else if (gaps.length === 120) {
          scale = lowerResolution(tier, scale, gaps);
          gaps.length = 0;
        }
        return;
      }
      if (gap > 400) {
        gaps.length = 0;
        smooth = 0;
        return;
      }
      gaps.push(gap);
      if (gaps.length < 16) return;
      const late = gaps.filter((t) => t > 37).length;
      const severe = gaps.filter((t) => t > 52).length;
      if (late >= 5 || severe >= 3) {
        const drop = severe >= 5 ? 0.16 : 0.08;
        scale = Math.max(minimumScale(tier), Math.round(100 * (scale - drop)) / 100);
        smooth = 0;
      } else if (late <= 1 && gaps.filter((t) => t < 24).length >= 13) {
        if (++smooth === 5) {
          scale = Math.min(1, Math.round(100 * (scale + 0.05)) / 100);
          smooth = 0;
        }
      } else smooth = 0;
      gaps.length = 0;
    },
  };
}

export function createBroadcastRender(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  condition: LightCondition,
  tier: Tier,
  replayFocus?: number,
  indoor = false,
  auto = false,
) {
  const bloom = condition !== 'day' && tier === 'desktop';
  let composer: EffectComposer | undefined;
  let antialias: ShaderPass | undefined;
  let bokeh: BokehPass | undefined;
  function startComposer() {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bokeh = new BokehPass(scene, camera, { focus: 3.5, aperture: 0.0006, maxblur: 0.007 });
    bokeh.enabled = false;
    composer.addPass(bokeh);
    if (bloom) composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.23, 0.34, 1.65));
    composer.addPass(new OutputPass());
    antialias = new ShaderPass(FXAAShader);
    composer.addPass(antialias);
    return composer;
  }
  if (bloom || replayFocus !== undefined) startComposer();
  const base = Math.min(
    globalThis.devicePixelRatio || 1,
    tier === 'desktop' ? 1.5 : tier === 'phone' ? 1.19 : 0.9,
  );
  const resolution = frameScale(tier, auto);
  let oldWidth = 0;
  let oldHeight = 0;
  let oldRatio = 0;
  return {
    observe: resolution.observe,
    get scale() {
      return resolution.value;
    },
    get bloom() {
      return bloom;
    },
    resize(width: number, height: number) {
      const ratio = base * resolution.value;
      if (oldWidth === width && oldHeight === height && oldRatio === ratio) return;
      oldWidth = width;
      oldHeight = height;
      oldRatio = ratio;
      // One allocation even when the orientation and pixel ratio both change.
      renderer.setDrawingBufferSize(width, height, ratio);
      composer?.setPixelRatio(ratio);
      composer?.setSize(width, height);
      antialias?.uniforms.resolution?.value.set(1 / (width * ratio), 1 / (height * ratio));
    },
    render(focus = replayFocus) {
      // Keep the roof in focus. It is a playable surface in every replay angle.
      const depth = !indoor && tier === 'desktop' && focus !== undefined;
      if (depth && !composer) {
        composer = startComposer();
        composer.setPixelRatio(oldRatio);
        composer.setSize(oldWidth, oldHeight);
        antialias?.uniforms.resolution?.value.set(
          1 / (oldWidth * oldRatio),
          1 / (oldHeight * oldRatio),
        );
      }
      if (bokeh) {
        bokeh.enabled = depth;
        if (depth) (bokeh.uniforms as { focus: { value: number } }).focus.value = focus;
      }
      if (composer && (depth || bloom)) {
        renderer.info.autoReset = false;
        renderer.info.reset();
        composer.render();
        renderer.info.autoReset = true;
      } else renderer.render(scene, camera);
    },
    dispose() {
      bokeh?.dispose();
      composer?.dispose();
    },
  };
}
