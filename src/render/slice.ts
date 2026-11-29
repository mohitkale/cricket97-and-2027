import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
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
import type { End } from '../sim/agents/running';
import type { WicketBreak } from '../sim/match/delivery';
import { PITCH } from '../sim/units';
import { loadModel } from './assets';
import { WICKET_PIECES, type WicketPiece, wicketPose } from './wicket';

/** The first-ball ground (issue #26), in the sim's frame. */
export interface SliceGround {
  /** Pose the striker's wicket `since` seconds after it was broken (rest pose for null). */
  breakWicket(hit: WicketBreak | null, since: number): void;
  setStrikerEnd(swapped: boolean): void;
}

/** Shadow map size for the sun: the phone tier's budget, enough for contact shadows at the crease. */
const SHADOW_MAP = 1024;

export async function addSliceGround(
  scene: Scene,
  renderer: WebGLRenderer,
  pitch: Object3D = scene,
  retro = false,
): Promise<SliceGround> {
  renderer.shadowMap.enabled = !retro;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // The sky shader is physically based; without tone mapping it renders white.
  renderer.toneMapping = retro ? NoToneMapping : ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;

  const [ground, bowlerEnd, strikerEnd] = await Promise.all([
    loadModel('ground/slice-ground.glb'),
    loadModel('equipment/stumps.glb'),
    loadModel('equipment/stumps.glb'),
  ]);
  ground.traverse((object) => {
    object.receiveShadow = !retro;
    if (!retro || !('isMesh' in object) || !object.isMesh || !('material' in object)) return;
    const name = object.name || object.parent?.name;
    const colours =
      name?.includes('outfield') || object.parent?.name === 'outfield'
        ? ['#657e47', '#789051']
        : [name?.includes('crease') ? '#f3e8bb' : '#cdb079'];
    const color = colours[name?.endsWith('_1') ? 1 : 0] ?? colours[0];
    object.material = new MeshLambertMaterial(color ? { color } : {});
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
  const sun = new DirectionalLight('#fff1d6', retro ? 1.42 : 2.7);
  sun.position.set(-6, 14, PITCH.length - 10);
  sun.target.position.set(0, 0, PITCH.length);
  sun.castShadow = !retro;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  scene.add(
    new HemisphereLight('#dbf1ff', '#5b783e', retro ? 0.84 : 1.2),
    new AmbientLight('#ffffff', 0.2),
  );

  const sky = new Sky();
  sky.scale.setScalar(450);
  const uniforms = sky.material.uniforms;
  uniforms.turbidity && (uniforms.turbidity.value = 2);
  uniforms.rayleigh && (uniforms.rayleigh.value = 2.6);
  uniforms.mieCoefficient && (uniforms.mieCoefficient.value = 0.003);
  uniforms.sunPosition?.value.copy(sun.position).sub(sun.target.position).normalize();
  if (!retro) scene.add(sky);
  scene.background = new Color(retro ? '#a9bba9' : '#9cc4e8');
  if (retro) scene.fog = new Fog('#a9bba9', 40, 145);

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
    setStrikerEnd(swapped) {
      const end = swapped ? 0 : PITCH.length;
      sun.position.z = end - 10;
      sun.target.position.z = end;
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
