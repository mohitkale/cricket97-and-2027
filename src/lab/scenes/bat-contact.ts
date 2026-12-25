import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import { playerAppearance } from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { rosterKit } from '../../editions/2027/team-kits';
import { defaultRoster } from '../../game/match-setup';
import { loadClips, loadModel } from '../../render/assets';
import { ballFocus } from '../../render/ball-focus';
import { BAT_FACE_SWEET_SPOT } from '../../render/bat-impact';
import { createBatterStroke, STROKE_CLIP_FILES } from '../../render/batter-stroke';
import { asCharacter, equipBatter } from '../../render/character';
import { CLUB_MOTION, CLUB_STROKES, capturedTake, clubBase } from '../../render/club-motion';
import { FIRST_BALL_CLIPS, FIRST_BALL_MODELS as models } from '../../render/first-ball-assets';
import { createPracticeBoots } from '../../render/practice-boots';
import { addSliceGround } from '../../render/slice';
import { groundEnvironment } from '../../sim/ball/ball';
import { BROADCAST_BAT } from '../../sim/contact/contact';
import { FEEDS } from '../../sim/contact/feeds';
import { ASSIST, type StrokeId } from '../../sim/contact/strokes';
import { Rng } from '../../sim/core/prng';
import { playDelivery } from '../../sim/match/delivery';
import { standardTeam } from '../../sim/match/players';
import { PITCH } from '../../sim/units';
import type { LabSceneFactory } from '../scene';
import { reviewReactions } from './match-reactions';

const CASES = {
  straight: {
    title: 'Straight drive',
    seed: 0,
    stroke: 'straight-drive',
    timingError: 0,
    kind: 'middled',
  },
  hook: { title: 'Right-handed hook', seed: 1, stroke: 'hook', timingError: 0, kind: 'middled' },
  flick: { title: 'Left-handed flick', seed: 0, stroke: 'flick', timingError: 0, kind: 'middled' },
  clean: {
    title: 'Clean contact',
    seed: 0,
    stroke: 'cover-drive',
    timingError: 0,
    kind: 'middled',
  },
  late: {
    title: 'Late contact',
    seed: 9,
    stroke: 'cover-drive',
    timingError: 0.028,
    kind: 'mistimed',
  },
  edge: { title: 'Edge', seed: 6, stroke: 'cover-drive', timingError: 0, kind: 'edge' },
  miss: { title: 'Miss', seed: 2, stroke: 'straight-drive', timingError: 0.13, kind: 'miss' },
  advance: {
    title: 'Step and loft',
    seed: 0,
    stroke: 'lofted-drive',
    timingError: 0,
    kind: 'middled',
  },
  offside: {
    title: 'Wide off-side square drive',
    seed: 0,
    stroke: 'square-drive',
    timingError: 0,
    kind: 'middled',
  },
} satisfies Record<
  string,
  { title: string; seed: number; stroke: StrokeId; timingError: number; kind: string }
>;

/** Inspect the precise collision frame returned by a simulated delivery. */
export const batContact: LabSceneFactory = async ({ stage }) => {
  const key = new URLSearchParams(location.search).get('case') ?? 'clean';
  const stroke = Object.hasOwn(FEEDS, key) ? (key as StrokeId) : undefined;
  const fixture = Object.hasOwn(CASES, key)
    ? CASES[key as keyof typeof CASES]
    : stroke
      ? {
          stroke,
          title: stroke.replaceAll('-', ' '),
          seed: stroke === 'back-defence' || stroke === 'glance' ? 1 : 0,
          timingError: 0,
          kind: 'middled',
        }
      : CASES.clean;
  const advancing = key === 'advance' || key === 'lofted-drive';
  const feed = key === 'straight' ? FEEDS['straight-drive'] : stroke ? FEEDS[stroke] : undefined;
  const line = feed ? feed.line * (key === 'flick' ? -1 : 1) : -0.05;
  const placement = advancing
    ? { advance: true }
    : key === 'offside'
      ? { aim: { x: 0.9724, z: -0.2334 } }
      : undefined;
  const [striker, nonStriker] = standardTeam(1);
  const fieldingTeam = standardTeam(2);
  const bowler = fieldingTeam[9]?.bowling;
  if (!striker || !nonStriker || !bowler) throw new Error('Missing delivery fixture');
  const path: { time: number; position: Vector3 }[] = [];
  const result = playDelivery(
    {
      bowler,
      intent: {
        line,
        length: feed?.length ?? 5,
        kmh: feed?.kmh ?? (advancing ? 119 : 136),
        ...(feed && { pitchTarget: { x: line, z: PITCH.length - feed.length } }),
        swing: 0,
        turn: 0,
        ...(key === 'offside' && { pitchTarget: { x: 0.81, z: PITCH.length - 4.2 } }),
      },
      batting: {
        stroke: fixture.stroke,
        lofted: advancing || key === 'hook',
        timingError: fixture.timingError,
        assist: placement ? ASSIST.casual : ASSIST.pro,
        power: 0.8,
        misread: { x: 0, y: 0 },
        ...placement,
      },
      striker:
        feed || placement ? { ...striker, hand: key === 'flick' ? 'left' : 'right' } : striker,
      nonStriker,
      fieldingTeam,
      bowlerIndex: 9,
      field: 'pace-spread',
      env: groundEnvironment('hard'),
      ballAge: 5,
      random: new Rng(fixture.seed).stream('delivery'),
      ...(placement && { batTuning: { ...BROADCAST_BAT, mirrorStrokes: true }, liveGuard: true }),
    },
    (time, { pos }) => path.push({ time, position: new Vector3(pos.x, pos.y, pos.z) }),
  );
  const contact = result.contact;
  if (!contact || contact.kind !== fixture.kind)
    throw new Error(`Unexpected ${fixture.title} fixture`);
  const point = contact.impact?.centre ?? result.wicketBroken?.at;
  if (!point) throw new Error('Missing sim contact or wicket position');
  const event = result.wicketBroken?.t ?? contact.time;
  const first = event - 0.38;
  const club = new URLSearchParams(location.search).get('club');
  const routine = new URLSearchParams(location.search).has('routine');
  const reactions = new URLSearchParams(location.search).has('response')
    ? await reviewReactions(club === '1')
    : undefined;
  const rate = reactions ? 0.7 : club && key !== 'straight' ? 0.4 : 0.25;

  const renderer = new WebGLRenderer({ antialias: true });
  stage.append(renderer.domElement);
  const scene = new Scene();
  const [ball, batModel, bodies, helmet, pads, boots, files, ground] = await Promise.all([
    loadModel(models.ball),
    loadModel(models.bat),
    loadPlayerBodies(),
    loadModel(models.helmet),
    loadModel(models.pads),
    loadModel(models.boots),
    Promise.all([...STROKE_CLIP_FILES, FIRST_BALL_CLIPS.running].map(loadClips)),
    addSliceGround(scene, renderer, scene, 'day', undefined, { phone: true }),
  ]);
  const kit = rosterKit('India', defaultRoster('India', key === 'flick' ? 'female' : 'male')[0]!);
  const character = asCharacter(clone(bodies[kit.gender]));
  equipBatter(character, helmet, pads);
  const atlas = createJerseyAtlas(1);
  atlas.write([kit]);
  makeJersey(character.root, atlas, 0, true)(kit);
  const drawBoots = createPracticeBoots(boots, scene, [character.root], true);
  const batter = createBatterStroke(
    character,
    batModel,
    files.flat(),
    feed || placement ? (key === 'flick' ? 'left' : 'right') : striker.hand,
  );
  if (club === '1') {
    const name = CLUB_STROKES[fixture.stroke];
    const base = files.flat().find((clip) => clip.name === clubBase(name))!;
    const pack = await loadClips(CLUB_MOTION);
    batter.installStroke(capturedTake(base, pack, name));
    if (routine) {
      const stance = files.flat().find((c) => c.name === 'Batting_Stance_Loop')!;
      for (const clip of pack)
        if (clubBase(clip.name) === stance.name)
          batter.installStroke(capturedTake(stance, pack, clip.name));
      batter.setGuardPhase(key === 'flick' ? 0.7 : 0);
    }
  }
  const focus = ballFocus(character.root);
  if (routine) ball.visible = false;
  else batter.plan(fixture.stroke, first, event, contact.impact, placement);
  scene.add(ball, batter.bat, character.root);
  for (const object of [ball, batter.bat, character.root]) {
    object.traverse((node) => {
      node.castShadow = true;
    });
  }

  const readout = document.createElement('p');
  readout.style.cssText =
    'position:fixed;left:12px;top:12px;margin:0;padding:6px 8px;border-radius:4px;background:#172925e8;color:#edf4ec;font:13px ui-monospace,monospace';
  const description = contact.impact
    ? `${fixture.title} · ${(contact.time * 1000).toFixed(0)} ms from release · ${(Math.abs(contact.offset.across) * 100).toFixed(1)} cm from blade centre`
    : `${fixture.title} · ball reaches the wicket without bat contact`;
  stage.append(readout);
  const camera = new PerspectiveCamera(34, 1, 0.05, 1000);
  camera.position.set(point.x + (club && key === 'flick' ? -3.6 : 3.6), 1.66, point.z - 2.8);
  camera.lookAt(point.x, 0.99, point.z + (contact.impact ? 0.5 : -0.7));
  const sweet = new Vector3();
  const expected = contact.impact?.sweet;
  const target = expected ? new Vector3(expected.x, expected.y, expected.z) : null;

  function draw() {
    const { clientWidth: width, clientHeight: height } = stage;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    duration: routine ? 5.1 : reactions ? 4.9 : club ? (key === 'straight' ? 4.1 : 3.5) : 2.92,
    renderAt(t) {
      const hold = contact.impact ? Math.min(0.32, Math.max(0, t - (event - first) / rate)) : 0;
      const time = (t - hold) * rate + first;
      if (reactions && result.wicketBroken)
        ground.breakWicket(time >= event ? result.wicketBroken : null, Math.max(0, time - event));
      reactions?.clear();
      focus?.restore();
      if (routine) {
        const at = t * 0.86;
        batter.sample(at - 1.42, at > 2.7 ? at - 2.7 : undefined);
        readout.textContent =
          at < 1.17 ? 'Taking guard' : at <= 2.7 ? 'Watching the bowler' : 'Between balls';
        drawBoots();
        return draw();
      }
      batter.sample(time);
      const next = path.findIndex((key) => key.time > time);
      const prev = path[next < 0 ? path.length - 1 : Math.max(0, next - 1)];
      const upcoming = path[next];
      if (prev) {
        ball.position.copy(prev.position);
        if (upcoming && upcoming.time > prev.time) {
          ball.position.lerp(upcoming.position, (time - prev.time) / (upcoming.time - prev.time));
        }
      }
      const elapsed = time - event - 0.85;
      if (reactions && elapsed > 0) {
        reactions.sample(
          character.root,
          playerAppearance(kit),
          contact.impact ? 'scorer' : 'dismissed',
          !!contact.impact,
          elapsed,
          true,
          { bat: batter.bat },
        );
      } else focus?.follow(ball.position, time);
      drawBoots();
      const onContact = target && Math.abs(time - event) < 1e-6;
      readout.textContent =
        reactions && elapsed > 0
          ? contact.impact
            ? 'Watching the boundary'
            : 'Bowled'
          : description;
      if (onContact) {
        batter.bat.localToWorld(sweet.set(...BAT_FACE_SWEET_SPOT));
        readout.textContent += ` · alignment ${(sweet.distanceTo(target) * 100).toFixed(1)} cm`;
        const grip = Math.max(batter.readout.handError, batter.readout.bottomHandError);
        readout.textContent += ` · grip error ${(100 * grip).toFixed(1)} cm`;
      }
      draw();
    },
    dispose() {
      renderer.dispose();
      readout.remove();
    },
  };
};
