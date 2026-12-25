import {
  AmbientLight,
  Color,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import { createMatchBlinks } from '../../editions/2027/match-blinks';
import {
  fitOutfieldBody,
  fitPlayerCap,
  playerAppearance,
} from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { rosterKit, umpireKit } from '../../editions/2027/team-kits';
import { defaultRoster } from '../../game/match-setup';
import { TEAM_NGP } from '../../game/t20-rosters';
import { loadClips, loadModel } from '../../render/assets';
import { asCharacter, attach } from '../../render/character';
import {
  CLUB_BOWLING,
  CLUB_MOTION,
  capturedTake,
  clubBase,
  deliveryClip,
} from '../../render/club-motion';
import {
  FIRST_BALL_CLIPS as clips,
  FIRST_BALL_MODELS as models,
  TECHNIQUE_FILE,
  WRIST_SPIN_FILE,
} from '../../render/first-ball-assets';
import { approachClip, bowlingRhythm, createPaceBowler } from '../../render/pace-bowler';
import { createPracticeBoots } from '../../render/practice-boots';
import { createUmpire } from '../../render/umpire';
import type { LabSceneFactory } from '../scene';

// Four synchronised angles on the same off-spin delivery and both officials at attention.
export const collarFit: LabSceneFactory = ({ stage }) => review(stage, false);
export const bowlingStyles: LabSceneFactory = ({ stage }) => review(stage, true);

async function review(stage: HTMLElement, compare: boolean) {
  const params = new URLSearchParams(location.search);
  const style = params.get('style');
  const action =
    style === 'leg'
      ? 'Bowling_Leg_Spin'
      : style === 'off'
        ? 'Bowling_Off_Spin'
        : 'Bowling_Pace_Delivery';
  const signatures = params.has('signatures');
  const approach = compare && params.has('runup');
  const [bodies, hat, cap, boots, ball, ...sets] = await Promise.all([
    loadPlayerBodies(),
    loadModel(models.umpireHat),
    loadModel(models.playerCap),
    loadModel(models.boots),
    loadModel(models.ball),
    ...[
      'clips/ual1-candidates.glb',
      clips.locomotion,
      clips.pace,
      clips.spin,
      clips.attention,
      clips.officials,
      TECHNIQUE_FILE,
      WRIST_SPIN_FILE,
    ].map(loadClips),
  ]);
  const takes = new Map(sets.flat().map((c) => [c.name, c]));
  const club = compare && params.has('club');
  if (club && params.get('club') === '1') {
    const pack = await loadClips(CLUB_MOTION);
    for (const name of CLUB_BOWLING)
      takes.set(name, capturedTake(takes.get(clubBase(name))!, pack, name));
  }
  const atlas = createJerseyAtlas();
  const kits = [
    rosterKit(TEAM_NGP, defaultRoster(TEAM_NGP, 'male')[0]!),
    umpireKit('bowler'),
    umpireKit('square'),
  ];
  atlas.write(kits);
  const actors = kits.map((kit, i) => {
    const body = asCharacter(clone(bodies[kit.gender]));
    const scene = new Scene();
    scene.background = new Color('#334553');
    const key = new DirectionalLight('#fff1dc', 2.1);
    key.position.set(3, 4, 3);
    const rim = new DirectionalLight('#dce9ff', 1.5);
    rim.position.set(-3, 2, -4);
    scene.add(body.root, key, rim, new AmbientLight('#fff', 1.3));
    if (i) attach(body, 'helmet', hat.clone(true));
    const wearsCap = !i && fitPlayerCap(body, cap)(kit);
    makeJersey(body.root, atlas, i, !i)({ ...kit, wearsCap });
    return { scene, body };
  });
  const { scene, body } = actors[0]!;
  const blink = createMatchBlinks(actors.map(({ body }) => body.root));
  scene.add(ball);
  const drawBoots = createPracticeBoots(boots, scene, [body.root], false);
  const release = { x: -0.32, y: 1.8, z: 1.22 };
  const bowler = createPaceBowler(
    body,
    takes.get('Jog_Fwd_Loop')!,
    takes.get('Bowling_Pace_Delivery')!,
    release,
    undefined,
    undefined,
    1,
    undefined,
    sets.flat(),
  );
  fitOutfieldBody(body, kits[0]!);
  bowler.configure(
    takes.get('Bowling_Off_Spin')!,
    release,
    'right',
    1.11,
    true,
    playerAppearance(kits[0]!).bowlingAction,
  );
  const officials = (['bowler', 'square'] as const).map((station, i) =>
    createUmpire(actors[i + 1]!.body, takes, station, 'Umpire_Attention'),
  );
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setScissorTest(true);
  stage.append(renderer.domElement);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  const aim = new Vector3();
  const duration = approach ? 4 : compare ? 3 : 4;
  return {
    duration,
    renderAt(t: number) {
      const time = signatures ? t - 2.98 : t * 0.5 - (compare && !approach ? 0.9 : 1.4);
      bowler.sample(time, ball.position, undefined, false, true);
      ball.visible = time < 0;
      drawBoots();
      for (const official of officials) official.sample(t, []);
      blink(t * 0.5, 1.4 - 0.35, 0);
      const { clientWidth: w, clientHeight: h } = stage;
      renderer.setSize(w, h, false);
      const turn = (t / duration) * Math.PI * 2;
      const angles = compare
        ? signatures
          ? [0.65, 0.65, 0.65]
          : club
            ? [0.44, 1.56, 3.36]
            : [0.44, 0.44, 0.44]
        : [
            Math.PI,
            Math.PI + 0.25,
            Math.PI / 2,
            0.64 - 0.68 * Math.min(1, t / 1.9),
            turn,
            turn - Math.PI / 2,
          ];
      for (const [i, yaw] of angles.entries()) {
        // Same athlete, camera and clock. Isolate the two extremes and centre timing.
        if (compare) {
          bowler.configure(
            deliveryClip(takes, action, signatures ? i - 1 : 0)!,
            release,
            'right',
            1.11,
            true,
            club && !signatures ? 0 : i - 1,
            signatures
              ? approachClip(takes, style === 'off' || style === 'leg' ? style : null, i - 1)
              : takes.get(action === 'Bowling_Pace_Delivery' ? 'Approach_Pace' : 'Approach_Spin'),
            signatures
              ? bowlingRhythm(
                  124 + 15 * i,
                  style === 'off' || style === 'leg' ? style : null,
                  i - 1,
                  i - 1,
                )
              : undefined,
          );
          bowler.sample(time, ball.position, undefined, false, true);
          drawBoots();
        }
        const actor = actors[Math.max(0, i - 3)]!;
        const x = Math.floor(((i % 3) * w) / 3),
          y = !compare && i < 3 ? Math.floor(h / 2) : 0;
        const width = Math.floor((((i % 3) + 1) * w) / 3) - x,
          height = compare ? h : i < 3 ? h - y : Math.floor(h / 2);
        renderer.setViewport(x, y, width, height);
        renderer.setScissor(x, y, width, height);
        if (compare || i === 0) actor.body.root.getObjectByName('pelvis')!.getWorldPosition(aim);
        else actor.body.socket('helmet').getWorldPosition(aim).y += 0.045;
        camera.top = compare || i === 0 ? 1.28 : 0.3;
        camera.bottom = -camera.top;
        camera.right = (camera.top * width) / height;
        camera.left = -camera.right;
        camera.updateProjectionMatrix();
        camera.position
          .set(2 * Math.sin(yaw), !compare && i === 1 ? 0.55 : 0.12, 2 * Math.cos(yaw))
          .add(aim);
        camera.lookAt(aim);
        renderer.render(actor.scene, camera);
      }
    },
    dispose() {
      atlas.texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
