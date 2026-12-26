import {
  type AnimationClip,
  AnimationMixer,
  Group,
  type Object3D,
  type PerspectiveCamera,
  Vector3,
} from 'three';
import { FIELDER_BALL_ON_PALM } from '../../anim/skeleton';
import type { TeamName } from '../../game/match-setup';
import { type Character, trackPlayerBounds } from '../../render/character';
import { createPracticeBoots } from '../../render/practice-boots';
import { GROUND } from '../../sim/agents/field';
import { createJerseyAtlas, type LineupPlayer, makeJersey } from './lineup-kit';
import { fitOutfieldBody, playerMorph } from './player-appearance';
import { portraitBlink } from './player-reactions';
import { TEAM_KITS } from './team-kits';

export function createCheerSquad(
  team: TeamName,
  side: 'batting' | 'fielding',
  cloneBody: (gender: LineupPlayer['gender']) => Character,
  clip: AnimationClip,
  pom: Object3D,
  boots: Object3D,
) {
  const group = new Group();
  // Opposite sections, clear of the dugouts and in front of occupied terraces.
  const angle = side === 'fielding' ? Math.PI + 0.5 : 0.59;
  const r = GROUND.boundaryRadius + 1.94;
  group.position.set(r * Math.sin(angle), 0, GROUND.centre.z + r * Math.cos(angle));
  group.rotation.y = Math.PI + angle;
  const atlas = createJerseyAtlas();
  const uniforms = [-1, 0, 1].map(
    (slot): LineupPlayer => ({
      ...TEAM_KITS[team],
      team,
      number: 71 + slot,
      gender: 'female',
      name: '',
      pattern: 2,
      trousers: 0x192338,
      longSleeves: true,
    }),
  );
  atlas.write(uniforms);
  const members = uniforms.map((kit, index) => {
    const actor = cloneBody(kit.gender);
    const root = actor.root;
    const lane = index - 1;
    makeJersey(root, atlas, index, true)(kit);
    actor.setLod(lane ? 1 : 0);
    fitOutfieldBody(actor, kit);
    root.position.set(lane * 0.88, 0, lane ? -0.21 : 0);
    root.rotation.y = -lane * 0.19;
    group.add(root);
    const [x, y, z] = FIELDER_BALL_ON_PALM;
    for (const hand of ['glove_l', 'glove_r'] as const) {
      const streamers = pom.clone();
      streamers.position.set(hand === 'glove_l' ? -x : x, y, z);
      actor.socket(hand).add(streamers);
    }
    const mixer = new AnimationMixer(root);
    const action = mixer.clipAction(clip).play();
    return { root, mixer, action, lane };
  });
  const roots = members.map(({ root }) => root);
  const footwear = createPracticeBoots(boots, group, roots, false);
  const trackBounds = trackPlayerBounds(roots);
  const target = new Vector3();
  group.visible = false;
  return {
    group,
    sample(camera: PerspectiveCamera, age: number) {
      for (const { root, action, mixer, lane } of members) {
        action.time = Math.min(clip.duration - 0.001, 0.12 + age + lane * 0.074);
        mixer.update(0);
        playerMorph(root, 'Smile', 0.86);
        playerMorph(root, 'Blink', portraitBlink(age + 0.53 * (lane + 1)));
      }
      // Keep both flanks in shot on tall phones. Push in slightly as the hands lift.
      trackBounds();
      footwear();
      const distance = Math.max(4, 5.5 / camera.aspect);
      group.localToWorld(camera.position.set(0.46 - 0.36 * age, 1.55, distance - 0.17 * age));
      camera.fov = 31;
      camera.lookAt(group.localToWorld(target.set(0, camera.aspect < 1 ? 0.72 : 0.96, 0)));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
