import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import {
  createJerseyAtlas,
  makeJersey,
  prepareJerseyProjection,
} from '../../editions/2027/lineup-kit';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { loadClips, loadModel } from '../../render/assets';
import { flightScale } from '../../render/ball-view';
import { createBatterStroke, STROKE_CLIP_FILES } from '../../render/batter-stroke';
import { asCharacter, attach, loadCharacter } from '../../render/character';
import {
  CLUB_FIELD,
  CLUB_KEEPING,
  CLUB_MOTION,
  capturedTake,
  clubBase,
} from '../../render/club-motion';
import { createFielder, loadFieldingClips } from '../../render/fielding';
import { FIRST_BALL_CLIPS, FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { createPracticeBoots } from '../../render/practice-boots';
import { createPracticeCamera } from '../../render/practice-camera';
import { addSliceGround } from '../../render/slice';
import { PITCH } from '../../sim/units';
import { type FieldScene, fieldFixture } from '../field-fixtures';
import type { LabSceneFactory } from '../scene';

export const fieldingScene =
  (kind: FieldScene | 'catch', celebrate = false): LabSceneFactory =>
  async ({ stage, seed }) => {
    const club = new URLSearchParams(location.search).get('club');
    const trace = fieldFixture(kind, seed);
    const keeper =
      kind === 'caught-behind' || kind === 'stumping' || kind === 'practice-edge-keeper';
    const skier = kind === 'match-skier';
    const aerial = kind === 'practice-loft-catch' || skier;
    const practice = skier || kind.startsWith('practice-');
    const id = keeper ? trace.field.keeper : practice ? (trace.play?.dismissal?.fielder ?? 0) : 0;
    const track = trace.field.track.get(id);
    const contact = track?.events[0];
    if (!contact) throw new Error(`Missing ${kind} contact for seed ${seed}`);
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const [character, clips, ball, gloves, ground, arena, reactions, boots] = await Promise.all([
      club
        ? loadPlayerBodies().then((b) => asCharacter(clone(b.male)))
        : loadCharacter('characters/2027-male-fit.glb'),
      loadFieldingClips(),
      loadModel(club ? FIRST_BALL_MODELS.ball : 'equipment/cricket-ball.glb'),
      keeper ? loadModel('equipment/keeping-gloves.glb') : null,
      addSliceGround(scene, renderer, scene, 'day', undefined, club ? { phone: true } : undefined),
      practice ? loadModel('ground/practice-arena.glb') : null,
      celebrate ? loadClips(FIRST_BALL_CLIPS.officials) : [],
      celebrate || club ? loadModel(FIRST_BALL_MODELS.boots) : null,
    ]);
    if (club === '1') {
      const pack = await loadClips(CLUB_MOTION);
      const movement = await loadClips(FIRST_BALL_CLIPS.running);
      for (const name of [...CLUB_FIELD, ...CLUB_KEEPING]) {
        const base = clips.get(name) ?? movement.find((c) => c.name === clubBase(name))!;
        clips.set(name, capturedTake(base, pack, name));
      }
    }
    const celebration = reactions.find(({ name }) => name === 'Player_Celebration');
    if (celebration) clips.set(celebration.name, celebration);
    if (arena) scene.add(arena);
    const atlas = createJerseyAtlas(2);
    const fieldKit = {
      name: '',
      team: 'Australia',
      number: 4,
      gender: 'male',
      color: 0xd4ac2c,
    } as const;
    const batKit = {
      name: '',
      team: 'India',
      number: 18,
      gender: 'female',
      color: 0x276ed2,
    } as const;
    atlas.write([fieldKit, batKit]);
    if (!club) prepareJerseyProjection(character.root);
    makeJersey(character.root, atlas, 0, Boolean(boots))(fieldKit);
    for (const name of ['glove_l', 'glove_r'] as const) {
      const glove = gloves?.getObjectByName(name);
      if (glove) attach(character, name, glove);
    }
    scene.add(character.root, ball);
    if (celebrate || club) {
      character.root.traverse((part) => {
        part.castShadow = true;
      });
    }
    const drawBoots = boots && createPracticeBoots(boots, scene, [character.root], true);
    const actor = createFielder(character, clips, keeper);
    actor.plan(track);
    let batter: ReturnType<typeof createBatterStroke> | undefined;
    if (keeper) {
      const [batting, bat, strokes] = await Promise.all([
        loadCharacter('characters/2027-female-fit.glb'),
        loadModel('equipment/bat.glb'),
        Promise.all(STROKE_CLIP_FILES.map(loadClips)),
      ]);
      prepareJerseyProjection(batting.root);
      makeJersey(batting.root, atlas, 1)(batKit);
      batter = createBatterStroke(batting, bat, strokes.flat(), 'right');
      if (kind === 'stumping') batter.plan('cover-drive', 0.2, contact.time - 0.11, null);
      scene.add(batter.bat, batting.root);
    }
    const label = document.createElement('p');
    label.style.cssText =
      'position:fixed;top:12px;left:12px;background:#173622e8;color:#fff;padding:6px 9px;font:13px monospace';
    stage.append(label);
    const steps = keeper && new URLSearchParams(location.search).has('steps');
    const start = Math.max(
      0,
      contact.time - (skier ? 4 : aerial ? 2.45 : steps ? 0.94 : keeper ? 0.69 : 1.25),
    );
    const end = (track?.events.at(-1)?.time ?? contact.time) + (celebrate ? 2.1 : 0.52);
    const rate = steps ? 0.42 : 0.66;
    const duration = (end - start) / rate;
    const camera = new PerspectiveCamera(32, 1, 0.05, 150);
    const follow = aerial ? createPracticeCamera() : undefined;
    const point = new Vector3();
    return {
      duration,
      renderAt(t) {
        const time = start + t * rate;
        const index = trace.frames.findIndex((key) => key.time >= time);
        const upcoming = trace.frames[index];
        const current =
          trace.frames[index <= 0 ? (index < 0 ? trace.frames.length - 1 : 0) : index - 1];
        if (!current) throw new Error('Missing fielding flight');
        point.set(current.pos.x, current.pos.y, current.pos.z);
        if (upcoming && upcoming.time > current.time) {
          const f = (time - current.time) / (upcoming.time - current.time);
          point.x += (upcoming.pos.x - current.pos.x) * f;
          point.y += (upcoming.pos.y - current.pos.y) * f;
          point.z += (upcoming.pos.z - current.pos.z) * f;
        }
        actor.sample(time, point);
        const reactionAt = contact.time + 0.68;
        if (celebration && time >= reactionAt) actor.react(celebration.name, time - reactionAt);
        ball.position.copy(point);
        actor.heldBall(ball.position);
        batter?.sample(time);
        if (trace.wicket && time >= trace.wicket.t)
          ground.breakWicket(trace.wicket, time - trace.wicket.t);
        else ground.breakWicket(null, 0);
        const { x, z } = character.root.position;
        const closeEdge = practice && !aerial;
        camera.position.set(
          x + (closeEdge ? 7 : keeper ? 4.7 : 4.2),
          closeEdge ? 3.4 : keeper ? 2.35 : 2.55,
          z - (closeEdge ? 1.8 : keeper ? 4.7 : 3.7),
        );
        camera.lookAt(
          closeEdge ? x * 0.65 : keeper ? 0.1 : x,
          0.85,
          closeEdge ? contact.z * 0.65 + PITCH.length * 0.35 : keeper ? PITCH.length - 0.1 : z,
        );
        if (club) {
          // The diving return travels diagonally towards the bowler's end.
          // Stay outside its flight line so the ball never crosses the lens.
          if (kind === 'dive') camera.position.set(x - 4.7, 1.83, z - 1.4);
          else camera.position.set(x - 2.95, 1.8, z - 2.95);
          camera.lookAt(x, kind === 'dive' ? 0.74 : 0.91, z);
        }
        if (steps) {
          camera.position.set(-3.15, 1.18, 18.6);
          camera.lookAt(-0.15, 0.92, 21.25);
        }
        if (celebrate) {
          camera.position.set(x + 1.6, 1.93, z + 3.7);
          camera.lookAt(x, 1.02, z);
        }
        const { clientWidth: width, clientHeight: height } = stage;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        label.textContent = (
          celebration && time >= reactionAt
            ? 'Caught · Celebration'
            : (actor.actionName ?? (keeper ? 'Keeper ready' : 'In pursuit'))
        ).replaceAll('_', ' ');
        if (skier && follow) {
          label.textContent = `Skied loft · ${point.y.toFixed(1)} m · ${label.textContent}`;
          follow.field(
            width,
            height,
            point,
            { x: 0, z: -1 },
            time < contact.time - 0.73 ? 'batter' : 'catch',
            contact.ball,
          );
          ball.scale.setScalar(flightScale(follow.camera, point, height));
        } else if (follow) follow.frame(width, height, point, Math.max(0.1, time - start));
        drawBoots?.();
        renderer.render(scene, follow?.camera ?? camera);
      },
      dispose() {
        renderer.dispose();
        label.remove();
      },
    };
  };
