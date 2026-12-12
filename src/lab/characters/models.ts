import {
  AmbientLight,
  AnimationMixer,
  CircleGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { DEFAULT_STATURE } from '../../anim/skeleton';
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
import { createPlayerReactions } from '../../editions/2027/player-reactions';
import { loadClips, loadModel } from '../../render/assets';
import { asCharacter, attach } from '../../render/character';
import { FIRST_BALL_CLIPS, FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { createPracticeBoots } from '../../render/practice-boots';

export type Role = 'batter' | 'bowler' | 'keeper' | 'fielder' | 'bowler-umpire' | 'square-umpire';

/** Inspect the assets used by the match, posed with their authored idle and stance clips. */
export async function characterModels(canvas: HTMLCanvasElement) {
  const files = FIRST_BALL_MODELS;
  const [
    bodies,
    idle,
    attention,
    stance,
    ready,
    bat,
    helmet,
    pads,
    keeping,
    cap,
    hat,
    boots,
    gestures,
    officials,
  ] = await Promise.all([
    loadPlayerBodies(),
    loadClips('clips/ual1-candidates.glb'),
    loadClips(FIRST_BALL_CLIPS.attention),
    loadClips('clips/batting-stance.glb'),
    loadClips('clips/keeper-ready.glb'),
    loadModel(files.bat),
    loadModel(files.helmet),
    loadModel(files.pads),
    loadModel(files.keepingGloves),
    loadModel(files.playerCap),
    loadModel(files.umpireHat),
    loadModel(files.boots),
    loadClips(FIRST_BALL_CLIPS.reactions),
    loadClips(FIRST_BALL_CLIPS.officials),
  ]);
  const reactions = createPlayerReactions([...gestures, ...officials]);
  let portrait = false;
  const takes = [...idle, ...attention, ...stance, ...ready];
  const scene = new Scene();
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const camera = new PerspectiveCamera(33, 1, 0.1, 30);
  const key = new DirectionalLight('#fff1dc', 2.15);
  key.position.set(3, 5, 4);
  const fill = new DirectionalLight('#dfebff', 1.5);
  fill.position.set(-2, 4, -3);
  const floor = new Mesh(
    new CircleGeometry(0.78, 64),
    new MeshStandardMaterial({ color: '#354b54' }),
  );
  floor.position.y = -0.025;
  floor.rotation.x = -Math.PI / 2;
  scene.add(new AmbientLight('#f1f7ff', 1.4), key, fill, floor);

  const atlas = createJerseyAtlas(1);
  const actor = (gender: LineupPlayer['gender']) => {
    const character = asCharacter(clone(bodies[gender]));
    const { root } = character;
    const batModel = bat.clone(true);
    const helmetModel = helmet.clone(true);
    const hatModel = hat.clone(true);
    attach(character, 'bat', batModel);
    attach(character, 'helmet', helmetModel);
    attach(character, 'helmet', hatModel);
    const capModel = fitPlayerCap(character, cap);
    const parts = (
      file: typeof pads,
      slots: readonly ('pad_l' | 'pad_r' | 'glove_l' | 'glove_r')[],
      prefix = '',
    ) =>
      slots.map((slot) => {
        const part = file.getObjectByName(prefix + slot)?.clone(true);
        if (!part) throw new Error(`Missing equipment ${slot}`);
        attach(character, slot, part);
        return part;
      });
    const battingGear = [helmetModel, ...parts(pads, ['pad_l', 'pad_r'])];
    const keepingGear = [
      ...parts(keeping, ['glove_l', 'glove_r']),
      ...parts(pads, ['pad_l', 'pad_r'], 'keeper_'),
    ];
    scene.add(root);
    const dress = makeJersey(root, atlas, 0, true);
    const mixer = new AnimationMixer(root);
    return { character, batModel, hatModel, capModel, battingGear, keepingGear, dress, mixer };
  };
  const actors = { male: actor('male'), female: actor('female') };
  const drawBoots = createPracticeBoots(
    boots,
    scene,
    Object.values(actors).map(({ character }) => character.root),
    false,
  );
  let stageWidth = 0;
  let stageHeight = 0;
  let modelHeight = DEFAULT_STATURE;

  return {
    select(kit: LineupPlayer, role: Role, pose: string, leftHanded: boolean) {
      reactions.clear();
      const matchStance = pose === 'match';
      portrait = kit.number > 0 && !matchStance && pose !== 'kit';
      const { character, batModel, hatModel, capModel, battingGear, keepingGear, dress, mixer } =
        actors[kit.gender];
      actors.male.character.root.visible = kit.gender === 'male';
      actors.female.character.root.visible = kit.gender === 'female';
      const official = kit.number === 0;
      const batting = role === 'batter' && !portrait;
      const keeper = role === 'keeper' && !portrait;
      const height = official ? DEFAULT_STATURE : fitOutfieldBody(character, kit);
      modelHeight = height;
      if (official) character.setStature(height);
      const mirrored = batting && leftHanded && matchStance;
      if (mirrored) character.root.scale.x *= -1;
      atlas.write([kit]);
      const wearsCap = capModel(kit, !official && !batting && !portrait);
      dress({ ...kit, wearsCap, wearsHelmet: batting, wearsBattingGloves: batting, mirrored });
      hatModel.visible = official;
      batModel.visible = batting && matchStance;
      for (const item of battingGear) item.visible = batting;
      showKeepingGear(character.root, keepingGear, keeper);

      const take = official
        ? 'Umpire_Attention'
        : !matchStance || role === 'bowler'
          ? 'Match_Attention'
          : batting
            ? 'Batting_Stance_Loop'
            : keeper
              ? 'Keeper_Ready_Loop'
              : 'Idle_Loop';
      const clip = takes.find(({ name }) => name === take);
      if (!clip) throw new Error(`Missing pose ${take}`);
      mixer.stopAllAction();
      character.restPose();
      mixer.clipAction(clip).reset().play();
      mixer.setTime(0);
      if (portrait && pose !== 'portrait') {
        // Freeze the same reaction at its peak so the player can orbit the face.
        const profile = playerAppearance(kit);
        reactions.sample(
          character.root,
          profile,
          role === 'batter' ? 'scorer' : 'fielder',
          pose === 'celebrate',
          0.62 / profile.reactionSpeed + 0.07 * profile.manner,
          true,
        );
      }
      return height;
    },

    render(angle: number, tilt: number, zoom: number) {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const aspect = width / height;
      if (width !== stageWidth || height !== stageHeight) {
        renderer.setSize(width, height, false);
        camera.aspect = aspect;
        stageWidth = width;
        stageHeight = height;
      }
      const target = portrait
        ? ((1.59 + 0.06 * (zoom - 1)) * modelHeight) / DEFAULT_STATURE
        : (0.93 * modelHeight) / DEFAULT_STATURE + (zoom - 1) * 0.27;
      const distance = (portrait ? 1.24 : 3.95) / (zoom * Math.min(1, aspect * 1.55));
      const horizontal = distance * Math.cos(tilt);
      camera.position.set(
        Math.sin(angle) * horizontal,
        target + Math.sin(tilt) * distance,
        Math.cos(angle) * horizontal,
      );
      camera.lookAt(0, target, 0);
      camera.updateProjectionMatrix();
      drawBoots();
      renderer.render(scene, camera);
    },
  };
}
