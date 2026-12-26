import type { Document, Primitive } from '@gltf-transform/core';
import { MathUtils, Vector3 } from 'three';

function colour(
  doc: Document,
  part: Primitive,
  data: Uint8Array<ArrayBuffer>,
  type: 'VEC3' | 'VEC4',
) {
  const tint = doc.createAccessor().setBuffer(part.getAttribute('POSITION')!.getBuffer());
  part.setAttribute('COLOR_0', tint.setType(type).setNormalized(true).setArray(data));
}

// Fit the scan in metres before meshopt centres and quantizes it. The two
// scans have different wrist and elbow proportions but share one skeleton.
export function finishArms(doc: Document) {
  const root = doc.getRoot();
  const joints = root.listSkins()[0]!.listJoints();
  const smooth = MathUtils.smoothstep;
  for (const mesh of root.listMeshes()) {
    if (!/^body_lod[01]$/.test(mesh.getName())) continue;
    const arm = mesh.listPrimitives()[0]!;
    const positions = arm.getAttribute('POSITION')!;
    const normals = arm.getAttribute('NORMAL')!;
    const indices = arm.getAttribute('JOINTS_0')!;
    const weights = arm.getAttribute('WEIGHTS_0')!;
    const targets = mesh.getExtras().targetNames as string[];
    const clearance = arm
      .listTargets()
      [targets.indexOf('GloveClearance')]!.getAttribute('POSITION')!;
    const shade = new Uint8Array(positions.getCount() * 3).fill(255);
    // Share a one-ring neighbourhood across UV seams, so smoothing
    // cannot separate two copies of the same point.
    const rings = new Map<string, Set<number>>();
    const points = Array.from({ length: positions.getCount() }, (_, i) =>
      new Vector3().fromArray(positions.getElement(i, [])),
    );
    const neighbours = points.map((p) => {
      const key = p.toArray().join();
      if (!rings.has(key)) rings.set(key, new Set());
      return rings.get(key)!;
    });
    const triangles = arm.getIndices()!.getArray()!;
    for (let i = 0; i < triangles.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = triangles[i + k]!,
          b = triangles[i + ((k + 1) % 3)]!;
        neighbours[a]!.add(b);
        neighbours[b]!.add(a);
      }
    }
    const hand = new Map<number, Vector3>();
    for (let i = 0; i < positions.getCount(); i++) {
      const p = points[i]!.clone();
      const x = Math.abs(p.x);
      if (x <= 0.305 || (x >= 0.49 && x <= 0.686) || !neighbours[i]!.size) continue;
      const normal = new Vector3().fromArray(normals.getElement(i, []));
      const offset = new Vector3();
      for (const j of neighbours[i]!) offset.add(points[j]!);
      offset.multiplyScalar(1 / neighbours[i]!.size).sub(p);
      if (x < 0.49) {
        // Centre the bend on the shared rig joint.
        const side = p.x > 0 ? 'l' : 'r';
        const lower = joints.findIndex((j) => j.getName() === 'lowerarm_' + side);
        const upper = joints.findIndex((j) => j.getName() === 'upperarm_' + side);
        const joint = new Vector3().fromArray(joints[lower]!.getWorldTranslation());
        const distance = x - Math.abs(joint.x);
        const share = smooth(distance, -0.069, 0.069);
        indices.setElement(i, [upper, lower, 0, 0]);
        weights.setElement(i, [1 - share, share, 0, 0]);
        const elbow = 1 - smooth(Math.abs(distance), 0.025, 0.085);
        const outward = p.clone().sub(joint).setX(0).normalize();
        p.addScaledVector(offset.clampLength(0, 0.012), 0.56 * elbow);
        positions.setElement(i, p.toArray());
        normal.lerp(outward, 0.8 * elbow).normalize();
        normals.setElement(i, normal.toArray());
        shade.fill(Math.round(255 - 32 * elbow), 3 * i, 3 * i + 3);
        continue;
      }
      const tip = smooth(x, 0.724, 0.796);
      offset.clampLength(0, 0.005).multiplyScalar(0.43 * tip);
      offset.z += (p.z + 0.062) * 0.13 * tip;
      positions.setElement(i, p.add(offset).toArray());
      // Preserve the authored glove tuck exactly.
      const tuck = new Vector3().fromArray(clearance.getElement(i, []));
      clearance.setElement(i, tuck.sub(offset).toArray());
      hand.set(i, p);
    }
    // Bake short-range occlusion into the finger webs using the opposing
    // surfaces. Keep the top of each knuckle and the fingertips exposed.
    const delta = new Vector3();
    for (const [i, p] of hand) {
      const normal = new Vector3().fromArray(normals.getElement(i, []));
      let occlusion = 0;
      for (const q of hand.values()) {
        const d = p.distanceTo(q);
        if (d < 0.002 || d > 0.027) continue;
        const facing = normal.dot(delta.subVectors(q, p)) / d;
        occlusion = Math.max(occlusion, facing * (1 - smooth(d, 0.006, 0.027)));
      }
      shade.fill(Math.round(255 - 134 * occlusion), 3 * i, 3 * i + 3);
    }
    colour(doc, arm, shade, 'VEC3');
  }
}

// Feather the existing cutouts along the hairline. The sides of the bob
// and braid remain dense below the temple.
export function finishHair(doc: Document) {
  for (const mesh of doc.getRoot().listMeshes()) {
    const base = mesh.getName() === 'Coils' ? 0.163 : mesh.getName() === 'Fringe' ? 0.149 : 0.188;
    for (const cut of mesh.listPrimitives()) {
      const p = cut.getAttribute('POSITION')!;
      const color = new Uint8Array(p.getCount() * 4).fill(255);
      for (let i = 0; i < p.getCount(); i++) {
        const [x = 0, y = 0, z = 0] = p.getElement(i, []);
        const along = base - 0.063 * MathUtils.smoothstep(Math.abs(x), 0.034, 0.084);
        const root =
          (1 - MathUtils.smoothstep(y, along - 0.004, along + 0.015)) *
          MathUtils.smoothstep(z, 0.053, 0.096);
        color[4 * i + 3] = Math.round(255 - 146 * root);
      }
      colour(doc, cut, color, 'VEC4');
    }
  }
}
