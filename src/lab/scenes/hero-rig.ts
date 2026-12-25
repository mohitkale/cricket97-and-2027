import {
  AmbientLight,
  AnimationMixer,
  Color,
  DirectionalLight,
  MathUtils,
  PerspectiveCamera,
  Scene,
  type SkinnedMesh,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import {
  createJerseyAtlas,
  type LineupPlayer,
  makeJersey,
  showKeepingGear,
} from '../../editions/2027/lineup-kit';
import {
  fitOutfieldBody,
  fitPlayerCap,
  playerAppearance,
} from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { rosterKit } from '../../editions/2027/team-kits';
import { defaultRoster } from '../../game/match-setup';
import { TEAM_CHAMPANEER, TEAM_NGP } from '../../game/t20-rosters';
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

// Each turntable has a batter, two uncovered fielders and the squad's keeper.
// Keep Mohit's sunglasses and Jigar's turban clear of the batting helmets.
function localLineup() {
  return ([TEAM_NGP, TEAM_CHAMPANEER] as const).flatMap((team) => {
    const roster = defaultRoster(team, 'male');
    const ids = team === TEAM_NGP ? [2, 1, 0, 6] : [0, 3, 2, 6];
    return ids.map((id) => rosterKit(team, roster[id]!));
  });
}

/** Independent fit review for #48. Both bodies play the same authored library idle. */
function heroScene(mode: 'rig' | 'field' | 'headwear' | 'replay' | 'local'): LabSceneFactory {
  const field = mode === 'field';
  const replay = mode === 'replay';
  const headwear = mode === 'headwear';
  const local = mode === 'local';
  return async ({ stage }) => {
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const [bodies, clips, helmet, pads] = await Promise.all([
      loadPlayerBodies(),
      loadClips('clips/ual1-candidates.glb'),
      loadModel('equipment/helmet.glb'),
      loadModel('equipment/pads.glb'),
    ]);
    const idle = clips.find((clip) => clip.name === 'Idle_Loop');
    if (!idle) throw new Error('Missing authored Idle_Loop');
    const [cap, hat, boots, gloves] = await Promise.all([
      headwear && loadModel('equipment/2027-player-cap.glb'),
      headwear && loadModel('equipment/umpire-hat.glb'),
      headwear || local ? loadModel('equipment/cricket-boots.glb') : undefined,
      local && loadModel('equipment/keeping-gloves.glb'),
    ]);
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
    const samples: LineupPlayer[] = marks.map((_, index) =>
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
    const lineup = local ? localLineup() : samples;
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
      const slot = index % 4;
      const [x = 0, z = 0] = local ? [(slot - 1.5) * 0.87, 0] : (marks[index] ?? []);
      const character = asCharacter(clone(bodies[player.gender]));
      fitOutfieldBody(character, player);
      character.setLod(index < 2 ? 0 : index < 7 ? 1 : 2);
      character.root.position.set(x, 0, z);
      const wearsCap = cap && index === 0 ? fitPlayerCap(character, cap)(player) : false;
      if (hat && index === 2) attach(character, 'helmet', hat.clone(true));
      if (headwear || local) character.setLod(0);
      const batting = local ? slot === 0 : !headwear && index < 2;
      const keeping = local && slot === 3;
      if (batting) attach(character, 'helmet', helmet.clone(true));
      if (batting || keeping) {
        for (const socket of ['pad_l', 'pad_r'] as const) {
          const item = pads.getObjectByName(keeping ? 'keeper_' + socket : socket);
          if (item) attach(character, socket, item.clone(true));
        }
      }
      makeJersey(
        character.root,
        atlas,
        index,
        Boolean(boots),
      )({
        ...player,
        wearsCap,
        wearsHelmet: batting,
        wearsBattingGloves: batting,
      });
      if (gloves && keeping) {
        const pair = (['glove_l', 'glove_r'] as const).map((socket) => {
          const glove = gloves.getObjectByName(socket)!.clone(true);
          attach(character, socket, glove);
          return glove;
        });
        showKeepingGear(character.root, pair, true);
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
    const duration = local ? 8 : field ? 2 : 4;
    return {
      duration,
      renderAt(t) {
        const { clientWidth, clientHeight } = stage;
        if (graphics) graphics.resize(clientWidth, clientHeight);
        else renderer.setSize(clientWidth, clientHeight, false);
        camera.aspect = clientWidth / clientHeight;
        const squad = t < duration / 2 ? 0 : 1;
        if (local) {
          camera.position.set(0, 1.03, Math.max(4.65, 7.5 / camera.aspect));
          camera.lookAt(0, 0.99, 0);
        }
        camera.updateProjectionMatrix();
        const turn = local ? MathUtils.smoothstep((2 * t) / duration - squad, 0, 1) : t / duration;
        for (const [index, { character, mixer }] of characters.entries()) {
          if (local) character.root.visible = Math.floor(index / 4) === squad;
          if (!field) character.root.rotation.y = turn * 2 * Math.PI;
          mixer.setTime((t + index * 0.21) % idle.duration);
        }
        drawBoots?.();
        if (graphics) graphics.render();
        else renderer.render(scene, camera);
        const { calls, triangles } = renderer.info.render;
        if (field && (calls > PHONE_CALLS || triangles > PHONE_TRIANGLES)) {
          throw new Error(`Phone geometry budget exceeded: ${calls} calls, ${triangles} triangles`);
        }
        if (local) {
          const team = lineup.slice(4 * squad, 4 * squad + 4);
          readout.textContent = [team[0]!.team, ...team.map(({ name }) => name)].join('  ·  ');
          return;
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

export const heroRig = heroScene('rig');
export const heroHeadwear = heroScene('headwear');
export const heroField = heroScene('field');
export const heroNightReplay = heroScene('replay');
export const localXI = heroScene('local');
