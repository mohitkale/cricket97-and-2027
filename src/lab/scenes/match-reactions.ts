import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import { loadOpeningLineup } from '../../editions/2027/opening-lineup';
import { playerAppearance } from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { createPlayerReactions } from '../../editions/2027/player-reactions';
import { rosterKit } from '../../editions/2027/team-kits';
import { defaultRoster } from '../../game/match-setup';
import { loadClips, loadModel } from '../../render/assets';
import { asCharacter, attach } from '../../render/character';
import { CLUB_MOTION, CLUB_REACTIONS, capturedTake, clubBase } from '../../render/club-motion';
import { createFielder, loadFieldingClips } from '../../render/fielding';
import {
  FIRST_BALL_CLIPS as clips,
  FIRST_BALL_MODELS as models,
} from '../../render/first-ball-assets';
import { createPracticeBoots } from '../../render/practice-boots';
import { addSliceGround } from '../../render/slice';
import type { LabSceneFactory } from '../scene';

export async function reviewReactions(tracked: boolean) {
  const [calls, gestures, idle, pack] = await Promise.all([
    loadClips(clips.officials),
    loadClips(clips.reactions),
    loadClips(clips.idle),
    tracked ? loadClips(CLUB_MOTION) : [],
  ]);
  const bases = [...calls, ...idle];
  const fitted = tracked
    ? new Map(
        CLUB_REACTIONS.map((name) => [
          name,
          capturedTake(bases.find((c) => c.name === clubBase(name))!, pack, name),
        ]),
      )
    : undefined;
  return createPlayerReactions([...calls, ...gestures], fitted);
}

export const arrival: LabSceneFactory = async ({ stage }) => {
  const tracked = new URLSearchParams(location.search).get('club') === '1';
  const lineup = await loadOpeningLineup(tracked ? loadClips(clips.locomotion) : undefined);
  const renderer = new WebGLRenderer({ antialias: true });
  stage.append(renderer.domElement);
  const players = defaultRoster('India', 'mixed')
    .slice(0, 3)
    .map((p) => rosterKit('India', p));
  lineup.setPlayers(players);
  return {
    duration: 3.8,
    renderAt(t) {
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      lineup.render(renderer, stage.clientWidth / stage.clientHeight, t * 0.65, false, false);
    },
    dispose() {
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
};

// Bring the two performers into one frame to compare the timing of their calls.
export const matchReactions: LabSceneFactory = async ({ stage }) => {
  const params = new URLSearchParams(location.search),
    appeal = params.has('appeal'),
    tracked = params.get('club') === '1';
  const renderer = new WebGLRenderer({ antialias: true }),
    scene = new Scene();
  stage.append(renderer.domElement);
  const [bodies, library, gloves, pads, boots, reactions, calls] = await Promise.all([
    loadPlayerBodies(),
    loadFieldingClips(),
    loadModel(models.keepingGloves),
    loadModel(models.pads),
    loadModel(models.boots),
    reviewReactions(tracked),
    loadClips(clips.officials),
    addSliceGround(scene, renderer, scene, 'day', undefined, { phone: true }),
  ]);
  for (const c of calls) library.set(c.name, c);
  if (tracked)
    library.set(
      'Keeper_Ready_Loop',
      capturedTake(library.get('Keeper_Ready_Loop')!, await loadClips(CLUB_MOTION)),
    );
  const atlas = createJerseyAtlas(2);
  const kits = defaultRoster('Australia', 'male')
    .slice(0, 2)
    .map((p) => ({ ...rosterKit('Australia', p), color: 0xe8af2b, trousers: 0x167157 }));
  atlas.write(kits);
  const pair = kits.map((kit, i) => {
    const body = asCharacter(clone(bodies.male)),
      keeper = i === 1;
    makeJersey(body.root, atlas, i, true)(kit);
    if (keeper) {
      for (const name of ['glove_l', 'glove_r'] as const)
        attach(body, name, gloves.getObjectByName(name)!);
      for (const name of ['pad_l', 'pad_r'] as const)
        attach(body, name, pads.getObjectByName('keeper_' + name)!);
    }
    scene.add(body.root);
    body.root.traverse((node) => {
      node.castShadow = true;
    });
    const actor = createFielder(body, library, keeper);
    actor.plan({
      keys: [{ time: 0, x: i ? 0.82 : -0.82, z: 10, speed: 0, distance: 0, dx: 0, dz: 1 }],
      events: [],
    });
    return { root: body.root, actor, keeper, profile: playerAppearance(kit) };
  });
  const draw = createPracticeBoots(
    boots,
    scene,
    pair.map((p) => p.root),
    true,
  );
  const camera = new PerspectiveCamera(32, 1, 0.05, 150),
    look = new Vector3(0, 1.6, 3);
  camera.position.set(0, 1.35, 5.45);
  camera.lookAt(0, 1.1, 10);
  return {
    duration: 3.4,
    renderAt(t) {
      reactions.clear();
      const time = t * 0.62 - 0.2;
      for (const { root, actor, profile, keeper } of pair) {
        actor.sample(time, look);
        if (!appeal || tracked)
          reactions.sample(root, profile, 'fielder', !appeal, time, true, { keeper, appeal });
        else if (!keeper && time >= 0) actor.react('Bowling_Appeal', time);
      }
      draw();
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      camera.aspect = stage.clientWidth / stage.clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    dispose() {
      atlas.texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
};
