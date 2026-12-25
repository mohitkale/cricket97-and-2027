import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { umpireKit } from '../../editions/2027/team-kits';
import { umpireSignals } from '../../game/umpire-signals';
import { loadClips, loadModel } from '../../render/assets';
import { asCharacter, attach } from '../../render/character';
import { CLUB_MOTION, CLUB_SIGNALS, capturedTake } from '../../render/club-motion';
import { addSliceGround } from '../../render/slice';
import { createUmpire } from '../../render/umpire';
import type { BallOutcome, DismissalKind } from '../../sim/rules/match';
import type { LabSceneFactory } from '../scene';

interface Example {
  outcome: BallOutcome;
  dead?: boolean;
}

const CASES: Record<string, Example[]> = {
  boundaries: [{ outcome: { boundary: 4 } }, { outcome: { boundary: 6 } }],
  extras: [
    { outcome: { illegal: 'wide' } },
    { outcome: { illegal: 'no-ball' } },
    { outcome: { credit: 'byes', runsRun: 1 } },
    { outcome: { credit: 'leg-byes', runsRun: 1 } },
    { outcome: {}, dead: true },
  ],
  dismissals: (
    ['bowled', 'caught', 'lbw', 'run-out', 'stumped', 'hit-wicket'] as DismissalKind[]
  ).map((kind) => ({ outcome: { dismissal: { kind } } })),
};

const BEAT = 1.3;

export const umpireScene =
  (group: 'boundaries' | 'extras' | 'dismissals'): LabSceneFactory =>
  async ({ stage }) => {
    const club = new URLSearchParams(location.search).get('club');
    const examples = CASES[group] ?? [];
    const renderer = new WebGLRenderer({ antialias: true });
    stage.append(renderer.domElement);
    const scene = new Scene();
    const [bodies, hat, idle, attention, signals] = await Promise.all([
      loadPlayerBodies(),
      loadModel('equipment/umpire-hat.glb'),
      loadClips('clips/ual1-candidates.glb'),
      loadClips('clips/match-attention.glb'),
      loadClips('clips/over-officials.glb'),
      addSliceGround(scene, renderer, scene, 'day', undefined, club ? { phone: true } : undefined),
    ]);
    const atlas = createJerseyAtlas(2);
    const motion = new Map([...idle, ...attention, ...signals].map((clip) => [clip.name, clip]));
    const pack = club === '1' ? await loadClips(CLUB_MOTION) : undefined;
    const tracked =
      pack &&
      new Map(
        Object.values(CLUB_SIGNALS).map((name) => [name, capturedTake(motion.get(name)!, pack)]),
      );
    const actor = (station: 'bowler' | 'square', slot: number) => {
      const kit = umpireKit(station);
      const character = asCharacter(clone(bodies[kit.gender]));
      makeJersey(character.root, atlas, slot)(kit);
      attach(character, 'helmet', hat.clone(true));
      scene.add(character.root);
      const official = createUmpire(character, motion, station, 'Umpire_Attention');
      if (tracked) official.installCalls(tracked);
      return official;
    };
    const actors = { bowler: actor('bowler', 0), square: actor('square', 1) };
    const cues = examples.map(({ outcome, dead }) => {
      const cue = umpireSignals(outcome, {
        dead: 0,
        calledDead: !!dead,
        returnEnd: 'striker',
      })[0];
      if (!cue) throw new Error('Missing lab umpire signal');
      return cue;
    });
    const camera = new PerspectiveCamera(club ? 35 : 33, 1, 0.05, 100);
    const focus = new Vector3();
    const caption = document.createElement('p');
    caption.style.cssText =
      'position:fixed;top:12px;left:12px;background:#173622ec;color:#fff;padding:6px 10px;font:13px monospace';
    stage.append(caption);
    return {
      duration: cues.length * BEAT,
      renderAt(t) {
        const index = Math.min(cues.length - 1, Math.floor(t / BEAT));
        const cue = cues[index];
        if (!cue) throw new Error('Missing umpire cue');
        const local = Math.min(cue.end - 0.01, cue.start + t - BEAT * index);
        actors.bowler.sample(local, [cue]);
        actors.square.sample(local, [cue]);
        focus.copy(actors[cue.official].root.position);
        focus.y = club ? 1.12 : 1.27;
        const close = cue.official === 'square';
        camera.position.set(focus.x + (close ? -3.8 : -1.8), 1.52, focus.z + (close ? 1.8 : 3.8));
        camera.lookAt(focus);
        const { clientWidth: width, clientHeight: height } = stage;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        caption.textContent = `${cue.text} · ${close ? 'Square leg' : 'Bowler’s end'}`;
        renderer.render(scene, camera);
      },
      dispose() {
        caption.remove();
        renderer.dispose();
      },
    };
  };
