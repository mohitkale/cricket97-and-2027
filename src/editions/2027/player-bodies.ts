import { Group, type Object3D } from 'three';
import { loadModel } from '../../render/assets';
import { FIRST_BALL_MODELS } from '../../render/first-ball-assets';
import { prepareJerseyProjection } from './lineup-kit';

let bodies: Promise<{ male: Object3D; female: Object3D }> | undefined;

/** Share the fitted meshes and their rest-pose jersey coordinates between intro and field. */
export function loadPlayerBodies() {
  bodies ??= Promise.all([
    loadModel(FIRST_BALL_MODELS.maleBody),
    loadModel(FIRST_BALL_MODELS.femaleBody),
    loadModel(FIRST_BALL_MODELS.hairstyles),
    loadModel(FIRST_BALL_MODELS.heads),
  ])
    .then(([male, female, hair, heads]) => {
      for (const body of [male, female]) {
        const socket = body.getObjectByName('socket_helmet');
        if (!socket) throw new Error('Missing head socket');
        const styles = new Group();
        styles.name = 'RosterHair';

        for (const cut of hair.children) {
          const model = cut.clone();
          model.visible = false;
          styles.add(model);
        }
        socket.add(styles);
        for (const suffix of ['', 'Mid']) {
          const faces = new Group();
          faces.name = 'RosterHeads' + suffix;
          const template = heads.getObjectByName(
            (body === female ? 'female' : 'male') + 'Head' + suffix,
          );
          if (!template) throw new Error('Missing fitted head');
          const face = template.clone();
          face.visible = false;
          faces.add(face);
          socket.add(faces);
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
