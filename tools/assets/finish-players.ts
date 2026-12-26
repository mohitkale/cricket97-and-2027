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
export function finishArms(doc: Document, male: boolean) {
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
    const directions = points.map((_, i) => new Vector3().fromArray(normals.getElement(i, [])));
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
      if (x <= 0.171 || p.y < 1.23 || !neighbours[i]!.size) continue;
      const normal = directions[i]!.clone();
      const offset = new Vector3();
      const adjacent = new Vector3();
      for (const j of neighbours[i]!) {
        offset.add(points[j]!);
        adjacent.add(directions[j]!);
      }
      offset.multiplyScalar(1 / neighbours[i]!.size).sub(p);
      // Soften the faceted shoulder and the long triangles down the
      // outside of the sleeve. Leave the collar and armpit seam alone.
      const sleeve =
        smooth(x, 0.171, 0.235) * (1 - smooth(x, 0.275, 0.36)) * smooth(p.y, 1.29, 1.398);
      p.addScaledVector(offset.clone().clampLength(0, 0.014), 0.72 * sleeve);
      normal.lerp(adjacent.normalize(), 0.65 * sleeve).normalize();
      if (x <= 0.305) {
        positions.setElement(i, p.toArray());
        normals.setElement(i, normal.toArray());
        continue;
      }
      // Taper the sleeve-to-elbow transition at the lower-arm bind centre.
      if (x > 0.32 && x < 0.52 && p.y > 1.33) {
        const taper = smooth(x, 0.32, 0.4) * (1 - smooth(x, 0.415, 0.52));
        p.y -= 0.2 * (p.y - 1.44) * taper;
        p.z -= 0.14 * (p.z + (male ? 0.009 : 0.003) + 0.07) * taper;
      }
      if (x < 0.49) {
        // Centre the bend on the shared rig joint.
        const side = p.x > 0 ? 'l' : 'r';
        const lower = joints.findIndex((j) => j.getName() === 'lowerarm_' + side);
        const upper = joints.findIndex((j) => j.getName() === 'upperarm_' + side);
        const joint = new Vector3().fromArray(joints[lower]!.getWorldTranslation());
        const distance = x - Math.abs(joint.x);
        const elbow = 1 - smooth(Math.abs(distance), 0.025, 0.085);
        const outward = p.clone().sub(joint).setX(0).normalize();
        p.addScaledVector(offset.clampLength(0, 0.012), 0.73 * elbow);
        const share = smooth(Math.abs(p.x) - Math.abs(joint.x), -0.069, 0.069);
        indices.setElement(i, [upper, lower, 0, 0]);
        weights.setElement(i, [1 - share, share, 0, 0]);
        positions.setElement(i, p.toArray());
        normal.lerp(outward, 0.8 * elbow).normalize();
        normals.setElement(i, normal.toArray());
        shade.fill(Math.round(255 - 32 * elbow), 3 * i, 3 * i + 3);
        continue;
      }
      // A short, bounded smoothing pass across the wrist and digit tips.
      const tip = smooth(x, 0.715, 0.79);
      offset.clampLength(0, 0.005).multiplyScalar(0.46 * smooth(x, 0.5, 0.63) + 0.11 * tip);
      offset.z += (p.z + 0.062) * 0.145 * tip;
      normal.lerp(adjacent, 0.38 * smooth(x, 0.52, 0.66)).normalize();
      normals.setElement(i, normal.toArray());
      positions.setElement(i, p.add(offset).toArray());
      // Preserve the authored glove tuck exactly.
      const tuck = new Vector3().fromArray(clearance.getElement(i, []));
      clearance.setElement(i, tuck.addScaledVector(offset, -smooth(x, 0.625, 0.655)).toArray());
      if (x <= 0.686) continue;
      hand.set(i, p);
      // Transfer the scan's curled fingers to the nearest digit chain in
      // the shared palm. Retain some wrist weight for the baked rest curl.
      const side = p.x > 0 ? 'l' : 'r';
      // The two scans have different palm widths. Use the gaps between
      // digits in each source, before the fingertip spread above.
      const z = points[i]!.z;
      const digit =
        z > (male ? -0.015 : -0.028)
          ? 'thumb'
          : z > (male ? -0.041 : -0.054)
            ? 'index'
            : z > (male ? -0.065 : -0.074)
              ? 'middle'
              : z > (male ? -0.088 : -0.085)
                ? 'ring'
                : 'pinky';
      const palm = joints.findIndex((j) => j.getName() === 'hand_' + side);
      const first = joints.findIndex((j) => j.getName() === digit + '_01_' + side);
      const thumb = digit === 'thumb';
      const along = Math.hypot(x - 0.739, (male ? 1.423 : 1.438) - p.y);
      const reach = thumb
        ? smooth(x, 0.687, male ? 0.734 : 0.76)
        : smooth(x, 0.738, 0.772) * smooth(along, 0.011, 0.079);
      const curl = smooth(along, 0.034, 0.11);
      if (!reach) continue;
      const grip = thumb ? 0.91 : 0.63;
      indices.setElement(i, [palm, first, first + 1, first + 2]);
      weights.setElement(i, [
        1 - grip * reach,
        (grip - 0.21 * curl) * reach,
        0.16 * curl * reach,
        0.05 * curl * reach,
      ]);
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

// Transfer only the authored clench, release and re-grip on the shared
// skeleton. Keep the celebration time, wrist path and officials' signals.
export function transferRelease(doc: Document, source: Document) {
  const root = doc.getRoot();
  const pose = root.listAnimations().find((a) => a.getName() === 'Player_Celebration')!;
  const release = source
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === 'OverhandThrow')!;
  const digit = /^(thumb|index|middle|ring|pinky)_0[123]_[lr]$/;
  for (const channel of pose.listChannels()) {
    if (!digit.test(channel.getTargetNode()!.getName())) continue;
    const sampler = channel.getSampler()!;
    channel.dispose();
    if (!pose.listChannels().some((c) => c.getSampler() === sampler)) sampler.dispose();
  }
  const duration = Math.max(...pose.listSamplers().map((s) => s.getInput()!.getArray()!.at(-1)!));
  const seconds = Math.max(...release.listSamplers().map((s) => s.getInput()!.getArray()!.at(-1)!));
  const buffer = root.listBuffers()[0]!;
  for (const channel of release.listChannels()) {
    const name = channel.getTargetNode()!.getName();
    if (channel.getTargetPath() !== 'rotation' || !digit.test(name)) continue;
    const node = root.listNodes().find((n) => n.getName() === name)!;
    const sourceSampler = channel.getSampler()!;
    const times = Float32Array.from(
      sourceSampler.getInput()!.getArray()!,
      (t) => (t * duration) / seconds,
    );
    const values = new Float32Array(sourceSampler.getOutput()!.getArray()!);
    const sampler = doc
      .createAnimationSampler()
      .setInterpolation(sourceSampler.getInterpolation())
      .setInput(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(times))
      .setOutput(doc.createAccessor().setBuffer(buffer).setType('VEC4').setArray(values));
    pose
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(node)
          .setTargetPath('rotation')
          .setSampler(sampler),
      );
  }
}
