import {
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Matrix4,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { BATTING_HANDS_NODE } from '../../anim/skeleton';
import type { SkinTone } from '../../game/match-setup';
import { localXI } from '../../game/t20-rosters';
import { jerseySponsor, SPONSOR_PRINT } from './jersey-sponsor';
import { playerAppearance, playerMorph } from './player-appearance';
import { bindRosterHead, THROAT, THROAT_RISE } from './roster-head';

export const LINEUP_SIZE = 3;
const TILE = 256;
// Daywear shader index and sleeve length in the outstretched rest pose.
const cuts = { tee: [1, 0.418], shirt: [2, 0.5], kurta: [3, 0.57] } as const;

function luminance({ r, g, b }: Color) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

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
  sponsorFree?: boolean;
  outfit?: 'tee' | 'shirt' | 'kurta';
  checks?: boolean;
  shades?: boolean;
  pagri?: boolean;
}

/** Keep the bare fingers tucked inside the cuff only while the gloves are on.
 * The character viewer can switch from keeping directly to batting on this rig. */
export function showKeepingGear(root: Object3D, gear: readonly Object3D[], keeping: boolean) {
  if (!gear.length) return;
  for (const piece of gear) piece.visible = keeping;
  const batting = root.getObjectByName(BATTING_HANDS_NODE)?.visible;
  playerMorph(root, 'GloveClearance', keeping || batting ? 1 : 0);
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
  let printed: string | undefined;
  return {
    texture,
    scale: new Vector2(1 / columns, 1 / rows),
    offset(slot: number) {
      return new Vector2((slot % columns) / columns, 1 - (Math.floor(slot / columns) + 1) / rows);
    },
    write(players: readonly (LineupPlayer | undefined)[]) {
      // Reset, replay and the next delivery can all request the same shirts.
      // Compare the painted fields in slot order, including in-place edits.
      const next = JSON.stringify(
        players.map((p) => (p && !localXI(p.team) ? [p.team, p.name, p.number, p.color] : null)),
      );
      if (next === printed) return;
      draw.clearRect(0, 0, canvas.width, canvas.height);
      draw.textAlign = 'center';
      draw.textBaseline = 'middle';
      players.forEach((player, slot) => {
        if (!player || localXI(player.team)) return;
        const { name, number, color } = player;
        if (!name && number === 0) return;
        const tileTop = Math.floor(slot / columns) * TILE;
        const center = ((slot % columns) + 0.5) * tileWidth;
        draw.fillStyle = luminance(new Color(color)) > 0.45 ? '#142534' : '#f9fbff';
        draw.font = 'bold 61px Arial';
        const surname = name.trim().split(/\s+/).at(-1)?.toUpperCase() ?? '';
        const backName = surname.endsWith('.') ? name.toUpperCase() : surname;
        draw.fillText(backName, center, tileTop + 37, 290);
        draw.font = 'bold 142px Arial';
        draw.fillText(String(number), center, tileTop + 154, 280);
        // Reserve the unused strip below the number for the chest print.
        draw.font = '900 31px Arial';
        draw.save();
        draw.translate(center, tileTop + 236);
        draw.scale(1.85, player.team.length > 8 ? 0.83 : 1);
        draw.fillText(player.team.toUpperCase(), 0, 0, 124);
        draw.restore();
      });
      texture.needsUpdate = true;
      printed = next;
    },
  };
}

/** Resolve the meshopt-quantized rest positions once before a clip or stage transform runs. */
export function prepareJerseyProjection(root: Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh || node.parent?.name.startsWith('RosterHeads')) return;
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
  const socket = root.getObjectByName('socket_helmet');
  const primary = new Color();
  const accent = new Color();
  const trousers = new Color();
  const printDirection = { value: 1 };
  const sponsorVisible = { value: 0 };
  const armFit = new Vector2();
  const pattern = { value: 0 };
  const daywear = new Vector2();
  const pagri = root.getObjectByName('Pagri');
  const shades = root.getObjectByName('WrapShades');
  const hairMeshes = root.getObjectByName('RosterHair')?.children ?? [];
  const fittedHead = { value: 0 };
  const beardStyle = { value: 0 };
  const skinTint = new Color();
  const hairTint = new Color();
  const tileOffset = atlas.offset(slot);
  const battingHands = root.getObjectByName(BATTING_HANDS_NODE);
  // The four guards in pads.glb share the same two materials. Keep that sharing
  // within each player so a keeper can wear a different kit from both batters.
  const guards = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  root.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (mesh.isMesh && /^(keeper_)?pad_[lr]$/.test(node.parent?.name ?? '')) {
      const source = mesh.material as MeshStandardMaterial;
      const finish = guards.get(source) ?? source.clone();
      guards.set(source, finish);
      mesh.material = finish;
    }
    if (!mesh.isSkinnedMesh || node.parent?.name.startsWith('RosterHeads')) return;
    const material = (mesh.material as MeshStandardMaterial).clone();
    material.transparent = false;
    material.alphaTest = 0;
    material.opacity = 1;
    const gloveMesh = mesh === battingHands;
    material.customProgramCacheKey = () =>
      gloveMesh ? '2027-kit-gloves' : footwear ? '2027-kit-boots' : '2027-kit';
    mesh.material = material;
    const collarFrame = new Matrix4();
    const portrait = mesh.name === 'body_lod0' || mesh.name === 'body_lod1';
    if (socket && portrait) {
      mesh.onBeforeRender = () => {
        collarFrame.copy(socket.matrixWorld).invert().multiply(mesh.matrixWorld);
      };
    }
    // Project collar trim in the moving socket frame so folded panels meet.
    // The piping and knit share the existing cloth normal response. Keep
    // fine ribs on the collar only while a stitch is wider than a pixel.
    // Local patterns use bind coordinates for stable checks, pleats and
    // buttons. Derive cloth bumps in view space. Only the distant model
    // uses the body texture for facial details under the skin tint.
    // kitArm.y picks the nail centres on each fitted hand. Project in
    // bind space so the print stays attached when the wrist turns.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.throat = { value: THROAT };
      shader.uniforms.collarFrame = { value: collarFrame };
      shader.uniforms.kitHead = portrait ? fittedHead : { value: 0 };
      shader.uniforms.kitPrimary = { value: primary };
      shader.uniforms.kitAccent = { value: accent };
      shader.uniforms.kitTrousers = { value: trousers };
      shader.uniforms.kitPrintDirection = printDirection;
      shader.uniforms.kitSponsor = { value: jerseySponsor() };
      shader.uniforms.kitSponsorVisible = sponsorVisible;
      shader.uniforms.kitArm = { value: armFit };
      shader.uniforms.kitPattern = pattern;
      shader.uniforms.kitDaywear = { value: daywear };
      shader.uniforms.kitAtlas = { value: atlas.texture };
      shader.uniforms.kitTileOffset = { value: tileOffset };
      shader.uniforms.kitTileScale = { value: atlas.scale };
      shader.uniforms.kitSkinTint = { value: skinTint };
      shader.uniforms.kitBeard = beardStyle;
      shader.uniforms.kitHairTint = { value: hairTint };
      shader.vertexShader =
        `uniform mat4 collarFrame; attribute vec3 jerseyRest; varying vec3 vJerseyRest; varying vec3 vCollar; varying vec3 vThroat;\n${shader.vertexShader}`.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vJerseyRest = jerseyRest;
          vCollar = (collarFrame * vec4(transformed, 1.)).xyz;
          vThroat = normalMatrix * transpose(mat3(collarFrame)) * vec3(vCollar.x,${THROAT_RISE},vCollar.z+.009);`,
        );
      shader.fragmentShader = `varying vec3 vJerseyRest;
        varying vec3 vCollar; varying vec3 vThroat; uniform float kitHead; uniform vec3 throat;
        uniform vec3 kitPrimary;
        uniform vec3 kitAccent;
        uniform vec3 kitTrousers;
        uniform float kitPrintDirection;
        uniform sampler2D kitSponsor;
        uniform float kitSponsorVisible;
        uniform vec2 kitArm;
        uniform float kitPattern;
        uniform vec2 kitDaywear;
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
        float kitSleeve = kitArm.x;
        float sleeve = 1.0 - smoothstep(kitSleeve, kitSleeve + 0.007, abs(p.x));
        float neckline = 1.562 - max(0., .078 - abs(p.x)) * smoothstep(-.05,.04,p.z) * .76;
        if (kitDaywear.x > .5) neckline = 1.562 - .027 * (1. - smoothstep(.015,.081,abs(p.x))) * smoothstep(-.05,.04,p.z);
        float shirt = sleeve * (1.0 - smoothstep(neckline, neckline + 0.007, p.y));
        if (kitHead > .5) {
          neckline = p.y + 1.;
          if (abs(p.x) < .19 && p.y > 1.39) {
            vec3 rim = vCollar + vec3(0.,.003,.009);
            rim.z *= mix(.83,.5,smoothstep(-.055,.02,rim.z));
            neckline = p.y + length(rim) - .065;
            shirt = 1. - smoothstep(-.003, .004, p.y - neckline);
            diffuseColor.rgb = throat;
          }
        }
        float clothing = mix(1.0, shirt, smoothstep(0.98, 1.04, p.y));
        float shoulder = smoothstep(1.466, 1.48, p.y) * smoothstep(0.178, 0.193, abs(p.x));
        float side = 1.0 - smoothstep(0.01, 0.024, abs(p.z));
        side *= smoothstep(0.136, 0.181, abs(p.x)) * (1.0 - smoothstep(1.25, 1.39, p.y));
        float upper = smoothstep(0.998, 1.011, p.y);
        vec2 weave = p.xy * 1750.0;
        vec2 weaveDetail = sin(weave) * (1.0 - smoothstep(vec2(0.7), vec2(2.4), fwidth(weave)));
        float fibreHeight = weaveDetail.x * weaveDetail.y;
        float knit = .97 + .055 * fibreHeight;
        vec3 cloth = mix(kitTrousers, kitPrimary, upper);
        cloth = mix(cloth, kitAccent, max(shoulder, side) * 0.06);
        float torso = (1.0 - smoothstep(0.155, 0.22, abs(p.x))) * upper;
        float stripe = 1.0 - smoothstep(0.16, 0.34, abs(fract((p.y + p.x * 0.52) * 31.0) - 0.5));
        float sash = smoothstep(1.13, 1.15, p.y - p.x * 0.46) * (1.0 - smoothstep(1.27, 1.30, p.y - p.x * 0.46));
        float panel = smoothstep(0.06, 0.15, abs(p.x)) * (1.0 - smoothstep(1.33, 1.48, p.y));
        float design = kitPattern < 0.5 ? 0.0 : kitPattern < 1.5 ? stripe * 0.026 : kitPattern < 2.5 ? sash * 0.32 : panel * 0.34;
        cloth = mix(cloth, kitAccent, torso * design);
        float neck = p.y - neckline;
        float collar = smoothstep(-.023,-.018,neck);
        if (kitHead < .5) collar *= 1. - smoothstep(.077, .091, abs(p.x));
        float seam = abs(abs(p.x) + .61 * p.y - 1.025);
        float raglan = (1. - smoothstep(.002,.005,seam)) * smoothstep(1.33,1.4,p.y);
        float sleeveBinding = smoothstep(kitSleeve - .023, kitSleeve - .018, abs(p.x)) * upper;
        float hem = (1. - smoothstep(.003, .01, abs(p.y - 1.008))) * (1. - smoothstep(.185, .22, abs(p.x)));
        cloth *= 1.-.52*max(collar,hem);
        float piping = collar * (1. - smoothstep(-.018,-.016,neck));
        cloth = mix(cloth, kitAccent, max(max(piping, sleeveBinding),raglan * .67 * (1. - collar)) * .87);
        if (kitDaywear.x > .5) {
          bool kurta = kitDaywear.x > 2.5;
          float y = p.y + .009 * sin(31. * p.x);
          upper = kurta ? smoothstep(.824,.83,y) : smoothstep(.98,.99,y);
          cloth = mix(kitTrousers, kitPrimary, upper);
          float facing = smoothstep(.02,.075,p.z);
          float cuff = (1. - smoothstep(.012,.017,abs(abs(p.x) - kitSleeve + .012))) * upper;
          cloth *= 1. - .20 * collar - .25 * cuff;
          if (kitDaywear.x > 1.5) {
            float opening = facing * smoothstep(kurta ? 1.23 : 1., kurta ? 1.24 : 1.01, p.y);
            float strip = 1. - smoothstep(.012,.016,abs(p.x));
            cloth *= 1. - opening * strip * (.16 + .38 * smoothstep(.008,.012,abs(p.x)));
            vec2 button = vec2(p.x, mod(p.y - .017,.074) - .037);
            cloth = mix(cloth,vec3(.66,.56,.45),opening * (1. - smoothstep(.003,.006,length(button))));
          }
          if (kurta) {
            float sashY = abs(p.y - .968 + p.x * .13);
            float border = abs(abs(p.x) - .05 - (p.y - .74) * .066);
            float fold = cos(210. * border) * (1. - smoothstep(.01,.07,border));
            cloth *= 1. + .16 * fold * (1. - upper) * facing;
            float piping = min(abs(y - .848), abs(p.y - .218));
            float borderInk = 1. - smoothstep(.003,.008,piping);
            float belt = 1. - smoothstep(.028,.035,sashY);
            cloth = mix(cloth,kitAccent,max(borderInk * .7,belt));
            cloth = mix(cloth,vec3(.84,.53,.21),1. - smoothstep(.001,.004,abs(sashY - .019)));
          } else if (kitDaywear.y > .5) {
            vec2 cell = vec2(p.x + .47 * p.z, p.y) * 14.;
            vec2 distanceToLine = abs(fract(cell) - .5);
            vec2 bands = 1. - smoothstep(vec2(.09),vec2(.14),distanceToLine);
            float detail = 1. - smoothstep(.18,.55,length(fwidth(cell)));
            float pale = 1. - smoothstep(.012,.045,min(distanceToLine.x,distanceToLine.y));
            cloth *= 1. - .31 * (bands.x + bands.y) * detail * (1. - upper);
            cloth += vec3(.13,.112,.092) * pale * detail * (1. - upper);
          }
        }
        float stitch = max(piping,raglan*(1.-collar));
        float roll = smoothstep(-.04,-.021,neck)*(1.-collar);
        float rib = collar*cos(1350.*neck)*(1.-smoothstep(.001,.003,fwidth(neck)));
        knit *= 1.-.29*roll-.13*stitch+.09*rib-.26*smoothstep(-.01,0.,neck);
        fibreHeight += 16.*stitch + 22.*collar + 2.*rib;
        float folds = sin(p.y * 62.0 + abs(p.x) * 29.0) * (1.0 - smoothstep(0.12, 0.27, abs(p.y - 0.5)));
        float tuck = (1.0 - smoothstep(0.006, 0.024, abs(p.y - 1.075 - abs(p.x) * 0.28))) * torso;
        float armpit = 1.-smoothstep(.015,.12,abs(abs(p.x)-.175)+abs(p.y-1.37)*.5);
        float foldPhase = 138.*p.y + 61.*abs(p.x) + 42.*p.z;
        float gathers = sin(foldPhase)*(1.-smoothstep(1.,3.,fwidth(foldPhase)));
        fibreHeight += 11.*armpit*gathers;
        cloth *= 1.+(1.-upper)*folds*.085-tuck*.15-armpit*(.37-.095*gathers);
        cloth = mix(vec3(0.81, 0.85, 0.84), cloth, smoothstep(0.085, 0.118, p.y));
        float skinChroma = smoothstep(0.012, 0.08, diffuseColor.r - diffuseColor.b);
        float facialSkin = skinChroma * (1.0 - smoothstep(1.745, 1.78, p.y));
        vec3 exposed = diffuseColor.rgb * mix(vec3(1.0), kitSkinTint, max(facialSkin, 1.0 - smoothstep(1.59, 1.62, p.y)));
        float dark = 1.0 - smoothstep(0.045, 0.11, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
        float hairline = 1.751 - 0.034 * smoothstep(0.055, 0.088, abs(p.x))
          - 0.076 * (1.0 - smoothstep(-0.04, 0.055, p.z));
        float hair = smoothstep(hairline, hairline + 0.015, p.y) * (0.65 + 0.35 * dark);
        exposed *= mix(vec3(1.0), kitHairTint, hair);
        float forearm = smoothstep(.29,.36,abs(p.x));
        vec3 skin = throat*kitSkinTint;
        exposed = mix(exposed,clamp(exposed*.84,skin*1.21,skin*1.74),forearm);
        #ifdef USE_COLOR
        if (abs(p.x)>.772 && p.y<1.4) {
          float f=kitArm.y;
          vec3 h=vec3(abs(p.x),p.y,p.z)*vec3(125.,119.,173.);
          float nail=min(min(
            length(h-mix(vec3(102.,160.,-4.7),vec3(102.,162.6,-6.5),f)),
            length(h-mix(vec3(102.,158.5,-9.1),vec3(102.,162.3,-10.8),f))),
            min(length(h-mix(vec3(101.,158.9,-13.5),vec3(100.6,163.6,-13.6),f)),
            length(h-mix(vec3(98.3,160.,-17.5),vec3(99.3,164.5,-16.4),f))));
          exposed *= 1.-.11*(1.-smoothstep(.08,.3,abs(nail-.9)));
          exposed = mix(exposed,exposed*vec3(1.01,.96,.94)+vec3(.083,.051,.049),1.-smoothstep(.58,1.,nail));
        }
        #endif
        if (kitBeard > .5 && kitBeard < 2.5)
          exposed *= 1. - .56 * smoothstep(.003,.04,p.z) * smoothstep(1.57,1.6,p.y)
            * (1. - smoothstep(1.62,1.64,p.y - .46 * abs(p.x)));
        diffuseColor.rgb = mix(exposed, cloth * knit, clothing);
        float armX = abs(p.x);
        float glove = ${gloveMesh ? '1.0' : '0.0'};
        float gloveBack = smoothstep(1.406, 1.439, p.y);
        vec3 leather = mix(vec3(0.46, 0.49, 0.50), vec3(0.91, 0.91, 0.86), gloveBack);
        float wristBinding = 1.0 - smoothstep(0.007, 0.012, abs(armX - 0.637));
        float seams = 1.0 - smoothstep(0.002, 0.006, min(abs(armX - 0.687), abs(armX - 0.749)));
        ${
          gloveMesh
            ? `float grooves = 1.-smoothstep(.001,.005,abs(mod(p.z+.015,.03)-.015));
        seams = max(seams,gloveBack*grooves*smoothstep(.66,.69,armX));
        fibreHeight = -22.*seams;`
            : ''
        }
        leather = mix(leather * (1.0 - 0.36 * seams), kitPrimary * 0.53, wristBinding * 0.91);
        diffuseColor.rgb = mix(diffuseColor.rgb, leather, glove);
        float front = smoothstep(.025,.062,p.z);
        float rear = 1. - smoothstep(-.062,-.025,p.z);
        vec2 printUV = front > 0.
          ? vec2(.5 + kitPrintDirection * p.x / .36, (p.y - 1.155) / .82)
          : vec2(.5 - kitPrintDirection * p.x / .32, (p.y - 1.093) / .374);
        vec4 ink = texture2D(kitAtlas, kitTileOffset + kitTileScale * clamp(printUV,.015,.985));
        float printable = front * kitSponsorVisible * step(.01,printUV.y) * step(printUV.y,.14)
          + rear * step(.15,printUV.y) * step(printUV.y,1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb,
          ink.a * clothing * printable * step(abs(printUV.x - .5),.5));
        vec2 sponsorUV = vec2(0.5 + kitPrintDirection * p.x / ${SPONSOR_PRINT.width},
          (p.y - ${SPONSOR_PRINT.bottom}) / ${SPONSOR_PRINT.height});
        vec4 sponsorInk = texture2D(kitSponsor, sponsorUV);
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
          `vec3 surface = normal;
          #include <normal_fragment_maps>
          normal = normalize(mix(normal,surface,.95*forearm*(1.-clothing)));
          if (kitHead > .5 && neck > -.015) normal = normalize(mix(normal,normalize(vThroat),smoothstep(-.015,-.004,neck)));
          vec3 fabricDx = dFdx(-vViewPosition);
          vec3 fabricDy = dFdy(-vViewPosition);
          float area = dot(cross(fabricDx, fabricDy), normal);
          vec3 slope = cross(fabricDy, normal) * dFdx(fibreHeight) +
            cross(normal, fabricDx) * dFdy(fibreHeight);
          vec3 bump = (0.000045 * max(clothing,glove) * sign(area) / max(abs(area), 1e-8)) * slope;
          normal = normalize(normal - bump * min(1.0, 0.19 / max(length(bump), 1e-8)));`,
        );
    };
  });
  return (player: LineupPlayer, profile = playerAppearance(player)) => {
    const { color, team, accent: trim, trousers: pants, mirrored, longSleeves } = player;
    primary.setHex(color);
    accent.setHex(trim ?? TEAM_ACCENTS[team] ?? 0xc9d9d4);
    if (pants === undefined) trousers.copy(primary).multiplyScalar(0.6);
    else trousers.setHex(pants);
    // Use the darker trousers for bright shirts to keep the white ball distinct.
    const leather = luminance(primary) > 0.2 ? trousers : primary;
    const kurta = player.outfit === 'kurta';
    const cut = player.outfit && cuts[player.outfit];
    daywear.set(cut?.[0] ?? 0, player.checks ? 1 : 0);
    for (const guard of guards.values()) {
      guard.color.copy(kurta ? accent : leather);
      if (guard.name === 'stitching') guard.color.multiplyScalar(0.58);
    }
    printDirection.value = mirrored ? -1 : 1;
    // Officials and the neutral outfield baking models have no player number.
    sponsorVisible.value = player.number > 0 && !player.sponsorFree ? 1 : 0;
    armFit.set(cut?.[1] ?? (longSleeves ? 0.612 : 0.362), player.gender === 'female' ? 1 : 0);
    const gloved = Boolean(battingHands && player.wearsBattingGloves);
    if (battingHands) battingHands.visible = gloved;
    pattern.value = player.pattern ?? 0;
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
    skinTint.setRGB(red, green, blue);
    const portrait = player.number > 0 || !!player.wearsHat;
    fittedHead.value = dressHead && portrait ? 1 : 0;
    const free = !player.wearsCap && !player.wearsHat && !player.wearsHelmet;
    const turban = Boolean(free && pagri && player.pagri);
    if (pagri) pagri.visible = turban;
    if (shades) shades.visible = Boolean(free && player.shades);
    dressHead?.(profile, portrait, skinTint, turban || player.wearsHelmet || player.wearsHat);
    for (const [name, weight] of Object.entries(face)) playerMorph(root, name, weight);
    hairTint.setRGB(hairRed, hairGreen, hairBlue);
    const covered = !free || turban;
    for (const model of hairMeshes) model.visible = !covered && model.name === hairstyle;
    const wig = hairMeshes.some((model) => model.visible);
    playerMorph(root, 'ScalpFit', wig || covered ? 1 : 0);
    playerMorph(root, 'HairCrop', wig ? 1 : 0);
    playerMorph(root, 'Smile', restSmile);
    playerMorph(root, 'Brow', restBrow);
    playerMorph(root, 'Appeal', 0);
    playerMorph(root, 'HeadwearFit', covered ? 1 : 0);
    playerMorph(root, 'DhotiFit', kurta ? 1 : 0);
    playerMorph(root, 'GloveClearance', gloved ? 1 : 0);
    playerMorph(root, 'JerseyFit', 1 + (build - 1) * 2);
  };
}
