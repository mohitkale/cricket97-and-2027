import {
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { BATTING_HANDS_NODE } from '../../anim/skeleton';
import type { SkinTone } from '../../game/match-setup';
import { jerseySponsor, SPONSOR_PRINT } from './jersey-sponsor';
import { playerAppearance, playerMorph } from './player-appearance';
import { bindRosterHead } from './roster-head';

export const LINEUP_SIZE = 3;
const TILE = 256;

export interface LineupPlayer {
  tone?: SkinTone;
  name: string;
  number: number;
  gender: 'male' | 'female';
  team: string;
  color: number;
  accent?: number;
  trousers?: number;
  pattern?: number;
  mirrored?: boolean;
  longSleeves?: boolean;
  wearsCap?: boolean;
  wearsHelmet?: boolean;
  wearsBattingGloves?: boolean;
  wearsHat?: boolean;
}

/** The lineup or field uses one canvas and GPU texture for its shirt names and numbers. */
export function createJerseyAtlas(playerCount = LINEUP_SIZE) {
  const canvas = document.createElement('canvas');
  const columns = Math.ceil(playerCount / 3);
  const rows = Math.ceil(playerCount / columns);
  const tileWidth = 320;
  canvas.width = tileWidth * columns;
  canvas.height = TILE * rows;
  const draw = canvas.getContext('2d');
  if (!draw) throw new Error('Jersey atlas requires Canvas 2D');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return {
    texture,
    scale: new Vector2(1 / columns, 1 / rows),
    offset(slot: number) {
      return new Vector2((slot % columns) / columns, 1 - (Math.floor(slot / columns) + 1) / rows);
    },
    write(players: readonly (LineupPlayer | undefined)[]) {
      draw.clearRect(0, 0, canvas.width, canvas.height);
      draw.textAlign = 'center';
      draw.textBaseline = 'middle';
      players.forEach((player, slot) => {
        if (!player) return;
        const { name, number, color } = player;
        if (!name && number === 0) return;
        const tileTop = Math.floor(slot / columns) * TILE;
        const center = ((slot % columns) + 0.5) * tileWidth;
        const jersey = new Color(color);
        const luminance = 0.2126 * jersey.r + 0.7152 * jersey.g + 0.0722 * jersey.b;
        draw.fillStyle = luminance > 0.45 ? '#142534' : '#f9fbff';
        draw.font = 'bold 61px Arial';
        const surname = name.trim().split(/\s+/).at(-1)?.toUpperCase() ?? '';
        const backName = surname.endsWith('.') ? name.toUpperCase() : surname;
        draw.fillText(backName, center, tileTop + 37, 290);
        draw.font = 'bold 142px Arial';
        draw.fillText(String(number), center, tileTop + 154, 280);
      });
      texture.needsUpdate = true;
    },
  };
}

/** Resolve the meshopt-quantized rest positions once before a clip or stage transform runs. */
export function prepareJerseyProjection(root: Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const vertices = mesh.geometry.getAttribute('position').count;
    const rest = new Float32Array(vertices * 3);
    const point = new Vector3();
    for (let vertex = 0; vertex < vertices; vertex++) {
      mesh.getVertexPosition(vertex, point).applyMatrix4(mesh.matrixWorld);
      point.toArray(rest, vertex * 3);
    }
    mesh.geometry.setAttribute('jerseyRest', new Float32BufferAttribute(rest, 3));
  });
}

const TEAM_ACCENTS: Record<string, number> = {
  India: 0xe4b54e,
  Australia: 0x203c2f,
  England: 0xcad9ed,
  'West Indies': 0xe9ab7d,
  Pakistan: 0xd3e9d2,
  'South Africa': 0xebba48,
};

/** Project the lineup uniform onto the fitted body. The source texture stays on exposed skin. */
export function makeJersey(
  root: Object3D,
  atlas: ReturnType<typeof createJerseyAtlas>,
  slot: number,
  footwear = false,
) {
  const dressHead = bindRosterHead(root);
  const primary = new Color();
  const accent = new Color();
  const trousers = new Color();
  const printDirection = { value: 1 };
  const sponsorVisible = { value: 0 };
  const sleeveLength = { value: 0.418 };
  const pattern = { value: 0 };
  const hairMeshes = root.getObjectByName('RosterHair')?.children ?? [];
  const fittedHead = { value: 0 };
  const beardStyle = { value: 0 };
  const skinTint = new Color();
  const hairTint = new Color();
  const tileOffset = atlas.offset(slot);
  const battingHands = root.getObjectByName(BATTING_HANDS_NODE);
  root.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const material = (mesh.material as MeshStandardMaterial).clone();
    material.transparent = false;
    material.alphaTest = 0;
    material.opacity = 1;
    const gloveMesh = mesh === battingHands;
    material.customProgramCacheKey = () =>
      gloveMesh ? '2027-kit-gloves' : footwear ? '2027-kit-boots' : '2027-kit';
    mesh.material = material;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.kitHead =
        mesh.name === 'body_lod0' || mesh.name === 'body_lod1' ? fittedHead : { value: 0 };
      shader.uniforms.kitPrimary = { value: primary };
      shader.uniforms.kitAccent = { value: accent };
      shader.uniforms.kitTrousers = { value: trousers };
      shader.uniforms.kitPrintDirection = printDirection;
      shader.uniforms.kitSponsor = { value: jerseySponsor() };
      shader.uniforms.kitSponsorVisible = sponsorVisible;
      shader.uniforms.kitSleeve = sleeveLength;
      shader.uniforms.kitPattern = pattern;
      shader.uniforms.kitAtlas = { value: atlas.texture };
      shader.uniforms.kitTileOffset = { value: tileOffset };
      shader.uniforms.kitTileScale = { value: atlas.scale };
      shader.uniforms.kitSkinTint = { value: skinTint };
      shader.uniforms.kitBeard = beardStyle;
      shader.uniforms.kitHairTint = { value: hairTint };
      shader.vertexShader =
        `attribute vec3 jerseyRest; varying vec3 vJerseyRest;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvJerseyRest = jerseyRest;',
        );
      shader.fragmentShader = `varying vec3 vJerseyRest;
        uniform float kitHead;
        uniform vec3 kitPrimary;
        uniform vec3 kitAccent;
        uniform vec3 kitTrousers;
        uniform float kitPrintDirection;
        uniform sampler2D kitSponsor;
        uniform float kitSponsorVisible;
        uniform float kitSleeve;
        uniform float kitPattern;
        uniform sampler2D kitAtlas;
        uniform vec2 kitTileOffset;
        uniform vec2 kitTileScale;
        uniform vec3 kitSkinTint;
        uniform vec3 kitHairTint;
        uniform float kitBeard;
        ${shader.fragmentShader}`
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec3 p = vJerseyRest;
        if (kitHead > 0.5 && abs(p.x)<0.115 && p.y>1.556) discard;
        ${footwear ? 'if (p.y < 0.117) discard;' : ''}
        diffuseColor.a = 1.0;
        float sleeve = 1.0 - smoothstep(kitSleeve, kitSleeve + 0.007, abs(p.x));
        float neckline = 1.54 + smoothstep(0.04, 0.15, abs(p.x)) * 0.01;
        float shirt = sleeve * (1.0 - smoothstep(neckline, neckline + 0.007, p.y));
        if (kitHead > 0.5 && abs(p.x)<0.115) shirt = 1.0;
        float clothing = mix(1.0, shirt, smoothstep(0.98, 1.04, p.y));
        float shoulder = smoothstep(1.466, 1.48, p.y) * smoothstep(0.178, 0.193, abs(p.x));
        float side = 1.0 - smoothstep(0.01, 0.024, abs(p.z));
        side *= smoothstep(0.136, 0.181, abs(p.x)) * (1.0 - smoothstep(1.25, 1.39, p.y));
        float upper = smoothstep(0.998, 1.011, p.y);
        vec2 weave = p.xy * 1750.0;
        vec2 weaveDetail = sin(weave) * (1.0 - smoothstep(vec2(0.7), vec2(2.4), fwidth(weave)));
        float fibreHeight = weaveDetail.x * weaveDetail.y;
        float knit = 0.985 + 0.015 * fibreHeight;
        vec3 cloth = mix(kitTrousers, kitPrimary, upper);
        cloth = mix(cloth, kitAccent, max(shoulder, side) * 0.18);
        float torso = (1.0 - smoothstep(0.155, 0.22, abs(p.x))) * upper;
        float stripe = 1.0 - smoothstep(0.16, 0.34, abs(fract((p.y + p.x * 0.52) * 31.0) - 0.5));
        float sash = smoothstep(1.13, 1.15, p.y - p.x * 0.46) * (1.0 - smoothstep(1.27, 1.30, p.y - p.x * 0.46));
        float panel = smoothstep(0.06, 0.15, abs(p.x)) * (1.0 - smoothstep(1.33, 1.48, p.y));
        float design = kitPattern < 0.5 ? 0.0 : kitPattern < 1.5 ? stripe * 0.065 : kitPattern < 2.5 ? sash * 0.32 : panel * 0.34;
        cloth = mix(cloth, kitAccent, torso * design);
        float collar = smoothstep(neckline - 0.021, neckline - 0.014, p.y) * (1.0 - smoothstep(0.15, 0.185, abs(p.x)));
        float sleeveBinding = smoothstep(kitSleeve - 0.018, kitSleeve - 0.009, abs(p.x)) * upper;
        float hem = (1.0 - smoothstep(0.003, 0.010, abs(p.y - 1.008))) * (1.0 - smoothstep(0.185, 0.22, abs(p.x)));
        cloth = mix(cloth, kitPrimary * 0.73, max(max(collar, sleeveBinding), hem));
        float piping = collar * (1.0 - smoothstep(neckline - 0.012, neckline - 0.007, p.y));
        cloth = mix(cloth, kitAccent, max(piping, sleeveBinding) * 0.85);
        float folds = sin(p.y * 62.0 + abs(p.x) * 29.0) * (1.0 - smoothstep(0.12, 0.27, abs(p.y - 0.5)));
        float tuck = (1.0 - smoothstep(0.006, 0.024, abs(p.y - 1.075 - abs(p.x) * 0.28))) * torso;
        cloth *= 1.0 + (1.0 - upper) * folds * 0.085 - tuck * 0.065;
        cloth = mix(vec3(0.81, 0.85, 0.84), cloth, smoothstep(0.085, 0.118, p.y));
        // Preserve the painted eyes, teeth and scalp while tinting skin up to the hairline.
        float skinChroma = smoothstep(0.012, 0.08, diffuseColor.r - diffuseColor.b);
        float facialSkin = skinChroma * (1.0 - smoothstep(1.745, 1.78, p.y));
        vec3 exposed = diffuseColor.rgb * mix(vec3(1.0), kitSkinTint, max(facialSkin, 1.0 - smoothstep(1.59, 1.62, p.y)));
        float dark = 1.0 - smoothstep(0.045, 0.11, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
        float hairline = 1.751 - 0.034 * smoothstep(0.055, 0.088, abs(p.x))
          - 0.076 * (1.0 - smoothstep(-0.04, 0.055, p.z));
        float hair = smoothstep(hairline, hairline + 0.015, p.y) * (0.65 + 0.35 * dark);
        exposed *= mix(vec3(1.0), kitHairTint, hair);
        if (kitBeard > 0.5 && p.y > 1.571 && p.y < 1.705 && abs(p.x) < 0.085 && p.z > 0.002) {
          float side = abs(p.x);
          float cheekLine = 1.622 + 0.044 * smoothstep(0.022, 0.084, side);
          float beard = (1.0 - smoothstep(cheekLine - 0.012, cheekLine + 0.008, p.y))
            * smoothstep(1.572, 1.595, p.y) * smoothstep(0.003, 0.042, p.z);
          float lip = length(vec2(p.x / 0.037, (p.y - 1.632) / 0.010));
          beard *= smoothstep(0.83, 1.3, lip);
          float moustache = (1.0 - smoothstep(0.65, 1.1,
            length(vec2(p.x / 0.034, (p.y - 1.645 + 0.005 * side / 0.034) / 0.007))));
          float coverage = kitBeard > 2.5 ? moustache : max(beard, moustache);
          // Break up the hairline at portrait distances. Average it at match distance.
          vec2 follicles = vec2(p.x + 0.37 * p.z, p.y + 0.21 * p.z) * 680.0;
          vec2 cell = floor(follicles);
          float grain = fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
          grain = mix(grain, 0.5, smoothstep(0.4, 1.5, length(fwidth(follicles))));
          exposed *= 1.0 - coverage * (kitBeard < 1.5 ? 0.40 : 0.73) * (1.22 - 0.68 * grain);
        }
        diffuseColor.rgb = mix(exposed, cloth * knit, clothing);
        float armX = abs(p.x);
        float glove = ${gloveMesh ? '1.0' : '0.0'};
        float gloveBack = smoothstep(1.406, 1.439, p.y);
        vec3 leather = mix(vec3(0.46, 0.49, 0.50), vec3(0.91, 0.91, 0.86), gloveBack);
        float wristBinding = 1.0 - smoothstep(0.007, 0.012, abs(armX - 0.637));
        float seams = 1.0 - smoothstep(0.001, 0.005, min(abs(armX - 0.776), abs(armX - 0.816)));
        leather = mix(leather * (1.0 - 0.18 * seams), kitPrimary * 0.53, wristBinding * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, leather, glove);
        vec2 printUV = vec2(0.5 - kitPrintDirection * p.x / 0.32, (p.y - 1.093) / 0.374);
        vec2 within = step(vec2(0.0), printUV) * step(printUV, vec2(1.0));
        vec2 atlasUV = kitTileOffset + kitTileScale * clamp(printUV, 0.015, 0.985);
        vec4 ink = texture2D(kitAtlas, atlasUV);
        float rear = 1.0 - smoothstep(-0.062, -0.025, p.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb,
          ink.a * within.x * within.y * rear * clothing * step(0.15, printUV.y));
        vec2 sponsorUV = vec2(0.5 + kitPrintDirection * p.x / ${SPONSOR_PRINT.width},
          (p.y - ${SPONSOR_PRINT.bottom}) / ${SPONSOR_PRINT.height});
        vec4 sponsorInk = texture2D(kitSponsor, sponsorUV);
        float front = smoothstep(0.025, 0.062, p.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, sponsorInk.rgb,
          sponsorInk.a * front * clothing * kitSponsorVisible);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.83, max(clothing, glove));',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - max(clothing, glove);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          // The weave fades below pixel resolution. Derive bump in view space so it follows
          // the skinned cloth without depending on the source model's normal map.
          vec3 fabricDx = dFdx(-vViewPosition);
          vec3 fabricDy = dFdy(-vViewPosition);
          float area = dot(cross(fabricDx, fabricDy), normal);
          vec3 slope = cross(fabricDy, normal) * dFdx(fibreHeight) +
            cross(normal, fabricDx) * dFdy(fibreHeight);
          vec3 bump = (0.000045 * clothing * sign(area) / max(abs(area), 1e-8)) * slope;
          normal = normalize(normal - bump * min(1.0, 0.065 / max(length(bump), 1e-8)));`,
        );
    };
  });
  return (player: LineupPlayer) => {
    const { color, team, accent: trim, trousers: pants, mirrored, longSleeves } = player;
    primary.setHex(color);
    accent.setHex(trim ?? TEAM_ACCENTS[team] ?? 0xc9d9d4);
    if (pants === undefined) trousers.copy(primary).multiplyScalar(0.6);
    else trousers.setHex(pants);
    printDirection.value = mirrored ? -1 : 1;
    // Officials and the neutral outfield baking models have no player number.
    sponsorVisible.value = player.number > 0 ? 1 : 0;
    sleeveLength.value = longSleeves ? 0.612 : 0.418;
    const gloved = Boolean(battingHands && player.wearsBattingGloves);
    if (battingHands) battingHands.visible = gloved;
    pattern.value = player.pattern ?? 0;
    const profile = playerAppearance(player);
    const {
      skin: [red, green, blue],
      hair: [hairRed, hairGreen, hairBlue],
      face,
      hairstyle,
      restSmile,
      restBrow,
      beard,
      build,
    } = profile;
    beardStyle.value = beard;
    for (const [name, weight] of Object.entries(face)) playerMorph(root, name, weight);
    skinTint.setRGB(red, green, blue);
    const portrait = player.number > 0 || !!player.wearsHat;
    fittedHead.value = dressHead && portrait ? 1 : 0;
    dressHead?.(profile, portrait, skinTint, player.wearsHelmet || player.wearsHat);
    hairTint.setRGB(hairRed, hairGreen, hairBlue);
    const covered = Boolean(player.wearsCap || player.wearsHat || player.wearsHelmet);
    for (const model of hairMeshes) model.visible = !covered && model.name === hairstyle;
    const wig = hairMeshes.some((model) => model.visible);
    playerMorph(root, 'ScalpFit', wig || covered ? 1 : 0);
    playerMorph(root, 'HairCrop', wig ? 1 : 0);
    playerMorph(root, 'Smile', restSmile);
    playerMorph(root, 'Brow', restBrow);
    playerMorph(root, 'Appeal', 0);
    playerMorph(
      root,
      'HeadwearFit',
      player.wearsHelmet || player.wearsHat || player.wearsCap ? 1 : 0,
    );
    playerMorph(root, 'GloveClearance', gloved ? 1 : 0);
    playerMorph(root, 'JerseyFit', 1 + (build - 1) * 2);
  };
}
