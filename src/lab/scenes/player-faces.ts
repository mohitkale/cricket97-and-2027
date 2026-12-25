import {
  AmbientLight,
  AnimationMixer,
  Color,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  type SkinnedMesh,
  WebGLRenderer,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createJerseyAtlas, makeJersey } from '../../editions/2027/lineup-kit';
import {
  fitOutfieldBody,
  playerAppearance,
  playerMorph,
} from '../../editions/2027/player-appearance';
import { loadPlayerBodies } from '../../editions/2027/player-bodies';
import { createPlayerReactions, portraitBlink } from '../../editions/2027/player-reactions';
import { installPortraits, PORTRAITS } from '../../editions/2027/roster-head';
import { rosterKit } from '../../editions/2027/team-kits';
import { defaultRoster } from '../../game/match-setup';
import { loadClips, loadModel } from '../../render/assets';
import { asCharacter } from '../../render/character';
import type { LabSceneFactory } from '../scene';

/** Keep lighting, kit, focal length and pose identical so the face itself can be compared. */
function portraitsFor(neutral: boolean): LabSceneFactory {
  return async ({ stage }) => {
    const [bodies, takes, gestures, officials, detail] = await Promise.all([
      loadPlayerBodies(),
      loadClips('clips/match-attention.glb'),
      loadClips('clips/2027-player-reactions.glb'),
      loadClips('clips/over-officials.glb'),
      new URLSearchParams(location.search).has('close') ? loadModel(PORTRAITS) : undefined,
    ]);
    const reactions = createPlayerReactions([...gestures, ...officials]);
    const pose = takes.find(({ name }) => name === 'Match_Attention');
    if (!pose) throw new Error('Missing portrait pose');
    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setScissorTest(true);
    stage.append(renderer.domElement);
    const wide = !neutral && new URLSearchParams(location.search).get('view') === 'gestures';
    const half = wide ? 0.66 : 0.21;
    const camera = new OrthographicCamera(-half, half, half, -half, 0.02, 4);
    const columns = neutral ? 5 : 3;
    const atlas = createJerseyAtlas(columns * 2);
    const players = (['male', 'female'] as const).flatMap((gender) =>
      defaultRoster('India', gender)
        .filter(({ id }) =>
          neutral ? id < columns : (gender === 'male' ? [0, 1, 5] : [0, 2, 3]).includes(id),
        )
        .map((player) => rosterKit('India', player)),
    );
    atlas.write(players);
    const portraits = players.map((player, slot) => {
      const scene = new Scene();
      scene.background = new Color('#23333c');
      const key = new DirectionalLight('#fff2e5', 2.1);
      key.position.set(-2, 4, 3);
      const fill = new DirectionalLight('#d4e7ff', 1.25);
      fill.position.set(3, 2, 0.5);
      const body = asCharacter(clone(bodies[player.gender]));
      fitOutfieldBody(body, player);
      body.setLod(0);
      const profile = playerAppearance(neutral ? { ...player, tone: 'Light' } : player);
      // The neck and head must use the same reference complexion in the comparison.
      makeJersey(
        body.root,
        atlas,
        slot,
      )(player, neutral ? { ...profile, portraitSkin: 0, beard: 0 } : profile);
      if (detail && !installPortraits(body.root, detail)) throw Error('Missing close portraits');
      if (neutral) {
        const hair = body.root.getObjectByName('RosterHair');
        if (hair) hair.visible = false;
        playerMorph(body.root, 'ScalpFit', 0);
        playerMorph(body.root, 'Smile', 0);
        playerMorph(body.root, 'Brow', 0);
        body.setStature(1.808);
      }
      const mixer = new AnimationMixer(body.root);
      mixer.clipAction(pose).play();
      mixer.update(0);
      scene.add(body.root, new AmbientLight('#ffffff', 1.25), key, fill);
      return { scene, body, profile };
    });
    return {
      duration: neutral ? 2 : 5.4,
      renderAt(time) {
        reactions.clear();
        const { clientWidth: width, clientHeight: height } = stage;
        renderer.setSize(width, height, false);
        for (const [i, { scene, body, profile }] of portraits.entries()) {
          const x = Math.floor(((i % columns) * width) / columns);
          const w = Math.floor((((i % columns) + 1) * width) / columns) - x;
          const y = i < columns ? Math.floor(height / 2) : 0;
          const h = i < columns ? height - y : Math.floor(height / 2);
          renderer.setViewport(x, y, w, h);
          renderer.setScissor(x, y, w, h);
          camera.left = (-half * w) / h;
          camera.right = -camera.left;
          camera.updateProjectionMatrix();
          const target = (wide ? 1.34 : 1.67) * body.root.scale.y;
          camera.position.set(0, target, 1.4);
          camera.lookAt(0, target, 0);
          const turn = Math.min(1, time / 1.6);
          body.root.rotation.y =
            0.04 + (neutral ? 0.62 : 0.29 - 0.59 * Math.max(0, (time - 2.6) / 2.8)) * turn;
          if (!neutral) {
            playerMorph(body.root, 'Blink', portraitBlink(time - i * 0.41));
            if (time > 1.3) {
              const first = time < 3.3;
              reactions.sample(
                body.root,
                profile,
                'fielder',
                first === i < columns,
                time - (first ? 1.3 : 3.3),
                true,
              );
            }
          }
          renderer.render(scene, camera);
        }
      },
      dispose() {
        atlas.texture.dispose();
        for (const { body } of portraits)
          body.root.traverse((node) => {
            const mesh = node as SkinnedMesh;
            if (mesh.isSkinnedMesh && !Array.isArray(mesh.material)) mesh.material.dispose();
          });
        renderer.dispose();
        renderer.domElement.remove();
      },
    };
  };
}
export const playerFaces = portraitsFor(false);
export const faceIdentities = portraitsFor(true);
