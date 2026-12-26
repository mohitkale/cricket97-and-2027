import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  type Mesh,
  MeshLambertMaterial,
  NoToneMapping,
  Object3D,
  PCFSoftShadowMap,
  Quaternion,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { isSeasonal } from '../game/special-grounds';
import type { LightCondition } from '../game/venues';
import type { End } from '../sim/agents/running';
import type { WicketBreak } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import { loadModel } from './assets';
import { setBroadcastSky, stadiumFloodlights } from './broadcast-light';
import { FIRST_BALL_MODELS } from './first-ball-assets';
import { dressPlayingSurface, type SurfaceLook } from './playing-surface';
import { WICKET_PIECES, type WicketPiece, wicketPose } from './wicket';

/** The first-ball ground (issue #26), in the sim's frame. */
export interface SliceGround {
  /** Pose the striker's wicket `since` seconds after it was broken (rest pose for null). */
  breakWicket(hit: WicketBreak | null, since: number): void;
  setStrikerEnd(swapped: boolean): void;
  setWear(completed: number): void;
}

/** Shadow map size for the sun: the phone tier's budget, enough for contact shadows at the crease. */
const SHADOW_MAP = 1024;

export async function addSliceGround(
  scene: Scene,
  renderer: WebGLRenderer,
  pitch: Object3D = scene,
  lighting: LightCondition = 'day',
  look?: SurfaceLook,
  broadcast?: { phone: boolean },
  retro = false,
): Promise<SliceGround> {
  renderer.shadowMap.enabled = !retro;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // The sky shader is physically based; without tone mapping it renders white.
  renderer.toneMapping = retro ? NoToneMapping : ACESFilmicToneMapping;
  renderer.toneMappingExposure = broadcast && lighting !== 'day' ? 0.98 : 0.83;

  const [ground, bowlerEnd, panorama] = await Promise.all([
    loadModel(FIRST_BALL_MODELS.pitch),
    loadModel(FIRST_BALL_MODELS.stumps),
    broadcast && setBroadcastSky(scene, lighting, broadcast.phone),
  ]);
  // Both ends share geometry and materials but each bail needs its own transform.
  const strikerEnd = bowlerEnd.clone();
  const setWear = look ? dressPlayingSurface(ground, look) : () => {};
  ground.traverse((node) => {
    node.receiveShadow = !retro;
    const mesh = node as Mesh;
    if (!retro || !mesh.isMesh) return;
    const name = mesh.name || mesh.parent?.name || '';
    const outfield = name.includes('outfield') || mesh.parent?.name === 'outfield';
    const color = outfield
      ? name.endsWith('_1')
        ? '#789051'
        : '#657e47'
      : name.includes('crease')
        ? '#f3e8bb'
        : '#cdb079';
    mesh.material = new MeshLambertMaterial({ color });
  });
  scene.add(ground);
  bowlerEnd.rotation.y = Math.PI;
  strikerEnd.position.z = PITCH.length;
  for (const wicket of [bowlerEnd, strikerEnd]) {
    wicket.traverse((node) => {
      node.castShadow = true;
    });
    pitch.add(wicket);
  }

  // Afternoon sun from over the bowler's shoulder, the shadow box tight on the striker's end.
  const night = lighting === 'night';
  const dusk = lighting === 'dusk';
  const sun = new DirectionalLight(
    night ? '#d8e6ff' : dusk ? '#ffcca1' : '#fff1d6',
    retro ? 1.42 : night ? 2.4 : dusk ? 1.3 : 2.48,
  );
  sun.position.set(-6, 14, PITCH.length - 10);
  sun.target.position.set(0, 0, PITCH.length);
  sun.castShadow = !retro;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0005;
  const setFloodlightEnd =
    broadcast && lighting !== 'day'
      ? stadiumFloodlights(
          scene,
          lighting,
          broadcast.phone,
          broadcast.phone && isSeasonal(look?.venue ?? '') ? 2 : 4,
        )
      : undefined;
  if (!night || !broadcast) scene.add(sun, sun.target);
  const floodlit = night && broadcast;
  scene.add(
    new HemisphereLight('#dbf1ff', '#5b783e', retro ? 0.84 : floodlit ? 0.58 : 1.2),
    new AmbientLight('#ffffff', floodlit ? 0.12 : 0.2),
  );

  if (!broadcast && !retro && !night) {
    const sky = new Sky();
    sky.scale.setScalar(450);
    const uniforms = sky.material.uniforms;
    uniforms.turbidity && (uniforms.turbidity.value = 2);
    uniforms.rayleigh && (uniforms.rayleigh.value = 2.6);
    uniforms.mieCoefficient && (uniforms.mieCoefficient.value = 0.003);
    uniforms.sunPosition?.value.copy(sun.position).sub(sun.target.position).normalize();
    scene.add(sky);
  }
  if (retro) {
    scene.background = new Color('#a9bba9');
    scene.fog = new Fog('#a9bba9', 40, 145);
  } else if (!panorama && !broadcast) {
    scene.background = new Color(night ? '#151f36' : '#9cc4e8');
  }

  // Each piece hangs from a pivot at its rest position (a stump's foot, a bail's centre).
  // The break moves the pivot; the piece keeps its own transform, which holds the asset
  // build's quantization scale and offset.
  const pieces = (
    Object.entries({ striker: strikerEnd, bowler: bowlerEnd }) as [End, Object3D][]
  ).map(([end, wicket]) => ({
    end,
    items: (Object.entries(WICKET_PIECES) as [WicketPiece, readonly number[]][]).map(
      ([name, rest]) => {
        const node = wicket.getObjectByName(name);
        if (!node) throw new Error(`stumps.glb has no ${name}`);
        const pivot = new Object3D();
        pivot.position.set(rest[0] ?? 0, rest[1] ?? 0, rest[2] ?? 0);
        wicket.add(pivot);
        node.position.sub(pivot.position);
        pivot.add(node);
        return [name, pivot] as const;
      },
    ),
  }));
  const axis = new Vector3();
  const turn = new Quaternion();
  return {
    setWear,
    setStrikerEnd(swapped) {
      const end = swapped ? 0 : PITCH.length;
      sun.position.z = end - 10;
      sun.target.position.z = end;
      setFloodlightEnd?.(end);
    },
    breakWicket(hit, since) {
      for (const { end, items } of pieces) {
        const active = end === (hit?.end ?? 'striker') ? hit : null;
        const local =
          active && end === 'bowler'
            ? {
                ...active,
                at: { ...active.at, x: -active.at.x },
                vel: { x: -active.vel.x, y: active.vel.y, z: -active.vel.z },
              }
            : active;
        const pose = wicketPose(local, since);
        for (const [name, node] of items) {
          const { position, axis: around, angle } = pose[name];
          node.position.set(...position);
          node.quaternion.copy(turn.setFromAxisAngle(axis.set(...around), angle));
        }
      }
    },
  };
}
