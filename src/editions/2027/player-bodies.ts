import { Group, Mesh, type MeshStandardMaterial, type Object3D, SkinnedMesh } from 'three';
import { loadModel } from '../../render/assets';
import { FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { prepareJerseyProjection } from './lineup-kit';
import { skinPortrait } from './roster-head';

let bodies: Promise<{ male: Object3D; female: Object3D }> | undefined;

/** Share the fitted meshes and their rest-pose jersey coordinates between intro and field. */
export function loadPlayerBodies() {
  bodies ??= Promise.all([
    loadModel(FIRST_BALL_MODELS.maleBody),
    loadModel(FIRST_BALL_MODELS.femaleBody),
    loadModel(FIRST_BALL_MODELS.hairstyles),
    loadModel(FIRST_BALL_MODELS.heads),
    loadModel(FIRST_BALL_MODELS.localHeadwear),
  ])
    .then(([male, female, hair, heads, accessories]) => {
      for (const part of accessories.children) part.visible = false;
      // Share the finish across actors. Keep the MakeHuman cutout and soften
      // its edges on multisampled views. Roll off painted highlights and add
      // fine variation in the direction of the atlas strands at close range.
      hair.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const mat = part.material as MeshStandardMaterial;
        mat.alphaToCoverage = true;
        mat.roughness = 0.66;
        mat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            vec2 strand = vMapUv*vec2(245.,19.);
            float grain = fract(52.982*fract(dot(floor(strand),vec2(.0671,.00584))))-.5;
            float detail = 1.-smoothstep(1.,4.,length(fwidth(strand)));
            float fibre = sin(6.*strand.x+2.1*sin(strand.y));
            diffuseColor.a *= 1. + (.16*grain+.065*fibre)*detail;
            diffuseColor.rgb += .002;
            diffuseColor.rgb *= (1.+(.66*grain+.13*fibre)*detail)/(.71+3.4*diffuseColor.rgb);`,
          );
        };
      });
      for (const body of [male, female]) {
        const socket = body.getObjectByName('socket_helmet');
        if (!socket) throw new Error('Missing head socket');
        const styles = new Group();
        styles.name = 'RosterHair';
        // Compress excess bulk around the hairline, keeping the roots at
        // brow height in socket space on both builds.
        styles.scale.set(0.958, 0.904, 0.99);
        styles.position.y = 0.015;

        for (const cut of hair.children) {
          const model = cut.clone();
          model.visible = false;
          styles.add(model);
        }
        socket.add(styles);
        if (body === male) socket.add(accessories);
        for (const suffix of ['', 'Mid']) {
          const faces = new Group();
          faces.name = 'RosterHeads' + suffix;
          const template = heads.getObjectByName(
            (body === female ? 'female' : 'male') + 'Head' + suffix,
          );
          if (!template) throw new Error('Missing fitted head');
          const torso = body.getObjectByName('body_lod0');
          if (!(template instanceof Mesh) || !(torso instanceof SkinnedMesh))
            throw new Error('Missing portrait rig');
          const source = template.clone();
          socket.add(faces);
          faces.add(source);
          source.updateWorldMatrix(true, false);
          const face = skinPortrait(source, torso);
          face.visible = false;
          faces.remove(source).add(face);
        }
      }
      prepareJerseyProjection(male);
      prepareJerseyProjection(female);
      return { male, female };
    })
    .catch((error: unknown) => {
      bodies = undefined;
      throw error;
    });
  return bodies;
}
