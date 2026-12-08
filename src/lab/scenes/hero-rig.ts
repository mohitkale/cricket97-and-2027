import {
  AmbientLight,
  AnimationMixer,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  type SkinnedMesh,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, type LineupPlayer, makeJersey } from '../../editions/2027/lineup-kit';
import {
  fitOutfieldBody,
  fitPlayerCap,
  playerAppearance,
} from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { loadClips, loadModel } from '../../render/assets';
import { createBroadcastRender } from '../../render/broadcast-render';
import { asCharacter, attach } from '../../render/character';
import { createPracticeBoots } from '../../render/practice-boots';
import { addSliceGround } from '../../render/slice';
import type { LabSceneFactory } from '../scene';

// Two batters, bowler, keeper, nine other fielders and two official stand-ins.
const FIELD = [
  [-1, 20],
  [1, 0],
  [0, -5],
  [0, 24],
  [-5, 23],
  [7, 19],
  [-9, 11],
  [2, -2],
  [27, 8],
  [-29, 5],
  [-18, 34],
  [19, 35],
  [-22, -14],
  [23, -16],
  [18, 17],
] as const;
const PHONE_TRIANGLES = 250_000;
const PHONE_CALLS = 120;

/** Independent fit review for #48. Both bodies play the same authored library idle. */
function heroScene(field: boolean, replay = false, headwear = false): LabSceneFactory {
  return async ({ stage }) => {
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const [bodies, clips, helmet, pads, gloves] = await Promise.all([
      loadPlayerBodies(),
      loadClips('clips/ual1-candidates.glb'),
      loadModel('equipment/helmet.glb'),
      loadModel('equipment/pads.glb'),
      loadModel('equipment/batting-gloves.glb'),
    ]);
    const idle = clips.find((clip) => clip.name === 'Idle_Loop');
    if (!idle) throw new Error('Missing authored Idle_Loop');
    const [cap, hat, boots] = headwear
      ? await Promise.all([
          loadModel('equipment/2027-player-cap.glb'),
          loadModel('equipment/umpire-hat.glb'),
          loadModel('equipment/cricket-boots.glb'),
        ])
      : [];
    const camera = new PerspectiveCamera(field ? 39 : headwear ? 33 : 28, 1, 0.1, 500);
    if (field) {
      await addSliceGround(scene, renderer);
      camera.position.set(0, 30, -58);
      camera.lookAt(0, 0, 10);
    } else {
      scene.background = new Color('#263744');
      scene.add(new AmbientLight('#ffffff', 1.25));
      const key = new DirectionalLight('#fff1dc', 2.1);
      key.position.set(3, 4, 3);
      const rim = new DirectionalLight('#c9e4ff', 1.3);
      rim.position.set(-3, 2, -4);
      scene.add(key, rim);
      camera.position.set(0, headwear ? 1.03 : 1.22, headwear ? 3.75 : 3.35);
      camera.lookAt(0, headwear ? 0.93 : 1.16, 0);
    }

    if (replay) {
      const ground = await addSliceGround(scene, renderer, scene, 'night', undefined, {
        phone: false,
      });
      ground.setStrikerEnd(true);
      camera.position.set(0, 1.31, 3.35);
      camera.lookAt(0, 1.16, 0);
    }
    const graphics = replay
      ? createBroadcastRender(renderer, scene, camera, 'night', 'desktop', 3.35)
      : undefined;
    const marks = field
      ? FIELD
      : headwear
        ? ([
            [-0.78, 0],
            [0, 0],
            [0.78, 0],
          ] as const)
        : [
            [-0.48, 0],
            [0.48, 0],
          ];
    const lineup: LineupPlayer[] = marks.map((_, index) =>
      index % 2 === 0
        ? {
            name: 'Neel Joshi',
            number: 18 + index,
            team: 'India',
            gender: 'male',
            color: 0x2867bb,
            accent: 0xe4b54e,
          }
        : {
            name: 'Ellie Ward',
            number: 16 + index,
            team: 'England',
            gender: 'female',
            color: 0x703f67,
            accent: 0xcad9ed,
          },
    );
    if (headwear) {
      const number = (cap: boolean, gender: LineupPlayer['gender']) =>
        Array.from({ length: 33 }, (_, i) => i + 1).find((number) => {
          const appearance = playerAppearance({ number, gender, team: 'India' });
          return appearance.cap === cap && (gender === 'male' || appearance.ponytail);
        }) ?? 1;
      lineup[0] = {
        name: 'Priya Shah',
        number: number(true, 'female'),
        team: 'India',
        gender: 'female',
        color: 0x2867bb,
      };
      lineup[1] = {
        name: 'Tara Basu',
        number: number(false, 'female'),
        team: 'India',
        gender: 'female',
        color: 0x2867bb,
      };
      lineup[2] = {
        name: '',
        number: 0,
        team: 'Official',
        gender: 'male',
        color: 0xedf2f1,
        trousers: 0x222839,
        longSleeves: true,
        wearsHat: true,
      };
    }
    const atlas = createJerseyAtlas(lineup.length);
    atlas.write(lineup);
    const characters = lineup.map((player, index) => {
      const [x = 0, z = 0] = marks[index] ?? [];
      const character = asCharacter(clone(bodies[player.gender]));
      fitOutfieldBody(character, player);
      character.setLod(index < 2 ? 0 : index < 7 ? 1 : 2);
      character.root.position.set(x, 0, z);
      const wearsCap = cap && index === 0 ? fitPlayerCap(character, cap)(player) : false;
      makeJersey(
        character.root,
        atlas,
        index,
        Boolean(boots),
      )({
        ...player,
        wearsCap,
        wearsHelmet: !headwear && index < 2,
      });
      if (hat && index === 2) attach(character, 'helmet', hat.clone(true));
      if (headwear) character.setLod(0);
      if (index < 2 && !headwear) {
        attach(character, 'helmet', helmet.clone(true));
        for (const socket of ['pad_l', 'pad_r', 'glove_l', 'glove_r'] as const) {
          const item = (socket.startsWith('pad') ? pads : gloves).getObjectByName(socket);
          if (item) attach(character, socket, item.clone(true));
        }
      }
      if (field) character.root.rotation.y = Math.atan2(-x, 10 - z);
      if (replay)
        character.root.traverse((node) => {
          node.castShadow = true;
        });
      scene.add(character.root);
      const mixer = new AnimationMixer(character.root);
      mixer.clipAction(idle).play();
      return { character, mixer };
    });
    const drawBoots =
      boots &&
      createPracticeBoots(
        boots,
        scene,
        characters.map(({ character }) => character.root),
        false,
      );

    const readout = document.createElement('p');
    readout.style.cssText =
      'position:fixed;left:12px;top:8px;margin:0;padding:6px 9px;background:#142633;color:#edf1f2;font:13px ui-monospace,monospace';
    stage.append(readout);
    const duration = field ? 2 : 4;
    return {
      duration,
      renderAt(t) {
        const { clientWidth, clientHeight } = stage;
        if (graphics) graphics.resize(clientWidth, clientHeight);
        else renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        camera.updateProjectionMatrix();
        for (const [index, { character, mixer }] of characters.entries()) {
          if (!field) character.root.rotation.y = (t / duration) * 2 * Math.PI;
          mixer.setTime((t + index * 0.21) % idle.duration);
        }
        drawBoots?.();
        if (graphics) graphics.render();
        else renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        if (field && (calls > PHONE_CALLS || triangles > PHONE_TRIANGLES)) {
          throw new Error(`Phone geometry budget exceeded: ${calls} calls, ${triangles} triangles`);
        }
        readout.textContent = field
          ? `${characters.length} bodies · ${calls} calls · ${triangles.toLocaleString('en')} triangles`
          : replay
            ? 'Night replay lens · depth of field'
            : 'Cricket 2027 · Shared rig and kits';
      },
      dispose() {
        graphics?.dispose();
        atlas.texture.dispose();
        for (const { character } of characters) {
          character.root.traverse((node) => {
            const mesh = node as SkinnedMesh;
            if (mesh.isSkinnedMesh && !Array.isArray(mesh.material)) mesh.material.dispose();
          });
        }
        renderer.dispose();
        readout.remove();
      },
    };
  };
}

export const heroRig = heroScene(false);
export const heroHeadwear = heroScene(false, false, true);
export const heroField = heroScene(true);

export const heroNightReplay = heroScene(false, true);
