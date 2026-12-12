import {
  Color,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  type Vector3,
} from 'three';
import { DEFAULT_STATURE } from '../../anim/skeleton';
import { assetUrl } from '../../render/assets';
import { FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { jerseySponsor, SPONSOR_PRINT } from './jersey-sponsor';
import type { LineupPlayer } from './lineup-kit';

export async function loadOutfieldCards() {
  const atlas = await new TextureLoader().loadAsync(assetUrl(FIRST_BALL_MODELS.outfieldCards));
  atlas.colorSpace = SRGBColorSpace;
  atlas.generateMipmaps = true;
  return atlas;
}

export function createOutfieldImpostor(atlas: Texture, player: LineupPlayer, stature: number) {
  const map = atlas.clone();
  map.repeat.set(1 / 4, 1 / 6);
  const tint = new Color(player.color);
  const front = { value: 0 };
  const material = new SpriteMaterial({ map, alphaTest: 0.15 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.outfieldTint = { value: tint };
    shader.uniforms.outfieldLegs = {
      value: new Color(player.outfit ? player.trousers : player.color),
    };
    shader.uniforms.outfieldHem = { value: player.outfit === 'kurta' ? 0.83 : 1.0 };
    shader.uniforms.outfieldSponsor = { value: jerseySponsor() };
    shader.uniforms.outfieldFront = front;
    shader.fragmentShader = `uniform vec3 outfieldTint, outfieldLegs;
      uniform float outfieldHem;
      uniform sampler2D outfieldSponsor;
      uniform float outfieldFront;
      ${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float cloth = smoothstep(0.02, 0.14, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
      // Match the orthographic frame used to bake each 48×96 card.
      vec2 body = (fract(vMapUv * vec2(4.0, 6.0)) - 0.5) * vec2(1.2, 2.12) + vec2(0.0, 1.01);
      vec3 kit = mix(outfieldLegs, outfieldTint, smoothstep(outfieldHem - .025, outfieldHem + .025, body.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, kit * (0.35 + 0.95 * diffuseColor.g), cloth);
      vec2 printUV = vec2(0.5 + body.x / ${SPONSOR_PRINT.width},
        (body.y - ${SPONSOR_PRINT.bottom}) / ${SPONSOR_PRINT.height});
      vec4 printInk = texture2D(outfieldSponsor, printUV);
      diffuseColor.rgb = mix(diffuseColor.rgb, printInk.rgb, printInk.a * cloth * outfieldFront);`,
    );
  };
  const sprite = new Sprite(material);
  const height = stature * (2.12 / DEFAULT_STATURE);
  sprite.scale.set(height * (1.2 / 2.12), height, 1);
  sprite.center.set(0.5, 0.024);
  sprite.visible = false;
  const bodyRow = player.gender === 'female' ? 3 : 0;
  return {
    sprite,
    sample(eye: Vector3, origin: Vector3, yaw: number, pose: number) {
      const heading = Math.atan2(eye.x - origin.x, eye.z - origin.z) - yaw;
      const view = ((Math.round(heading / (Math.PI / 2)) % 4) + 4) % 4;
      front.value = view === 0 && !player.sponsorFree ? 1 : 0;
      map.offset.set(view / 4, (5 - bodyRow - pose) / 6);
      sprite.position.copy(origin);
      sprite.visible = true;
    },
  };
}
