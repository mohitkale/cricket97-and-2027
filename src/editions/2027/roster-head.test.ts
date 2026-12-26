import { readFile } from 'node:fs/promises';
import {
  AnimationMixer,
  BufferGeometry,
  Camera,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Scene,
  SkinnedMesh,
  Texture,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, test, vi } from 'vitest';
import { trackPlayerBounds } from '../../render/character';
import { prepareJerseyProjection } from './lineup-kit';
import { playerAppearance, playerMorph } from './player-appearance';
import {
  bindRosterHead,
  installPortraits,
  PORTRAITS,
  prepareBatter,
  preparePortraits,
  skinPortrait,
  THROAT_RISE,
} from './roster-head';

test('redressing a shared actor replaces its face and preserves the reaction bindings', async () => {
  const root = new Group();
  const bodyGeometry = new BufferGeometry();
  bodyGeometry.setAttribute(
    'jerseyRest',
    new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  bodyGeometry.setIndex([0, 1, 2]);
  const headGeometry = new BufferGeometry();
  const original = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  headGeometry.setAttribute('position', new Float32BufferAttribute(original, 3));
  headGeometry.setIndex([0, 1, 2]);
  headGeometry.morphTargetsRelative = true;
  headGeometry.morphAttributes.position = [0.02, -0.04, 0.01, 0.012].map(
    (delta) => new Float32BufferAttribute([delta, 0, 0, 0, 0, 0, 0, 0, 0], 3),
  );
  const atlas = new Texture();
  const parts = ['', 'Mid'].map((suffix, lod) => {
    const body = new SkinnedMesh(bodyGeometry);
    body.name = 'body_lod' + lod;
    const heads = new Group();
    heads.name = 'RosterHeads' + suffix;
    const face = new Mesh(headGeometry, new MeshStandardMaterial({ map: atlas }));
    face.name = 'maleHead' + suffix;
    face.morphTargetDictionary = { Identity1: 0, Identity2: 1, Smile: 2, IdentityJawline: 3 };
    heads.add(face);
    root.add(body, heads);
    return { face, body };
  });
  const dress = bindRosterHead(root)!;
  const profile = {
    ...playerAppearance({ team: 'India', number: 1, gender: 'male' }),
    head: 1,
    secondaryHead: 2,
    headBlend: 0.1,
  };
  profile.face.Jawline = 0;
  dress(profile, true, new Color(1, 1, 1));
  const previous = parts[0]!.face.geometry;
  const first = parts[0]!.face.material;
  const version = atlas.source.version;
  for (const portraitSkin of [0, 1, 2]) {
    dress({ ...profile, portraitSkin }, true, new Color(0.8, 0.7, 0.6));
    const material = parts[0]!.face.material;
    expect(material).not.toBe(first);
    expect(material.map!.source).toBe(atlas.source);
    expect(material.map!.offset.x).toBeCloseTo(portraitSkin / 3);
    expect(material.map!.repeat.x).toBeCloseTo(1 / 3);
    if (portraitSkin === profile.portraitSkin) expect(material.map).toBe(first.map);
  }
  expect(atlas.source.version).toBe(version);
  expect(atlas.repeat.x).toBe(1);
  dress(profile, true, new Color(1, 1, 1));
  const weights = parts[0]!.face.morphTargetInfluences!;
  const appearance = previous.getAttribute('neckBlend');
  const iris = appearance.getY(0);
  expect(appearance.array.byteLength).toBe(appearance.count * 4);
  expect(appearance.normalized).toBe(true);
  expect(parts[1]!.face.geometry.getAttribute('neckBlend').getY(0)).toBe(iris);
  expect(previous.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(parts[1]!.face.geometry.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(parts[0]!.face.morphTargetDictionary).toEqual({ Smile: 0 });
  dress({ ...profile, face: { ...profile.face, Jawline: 0.25 } }, true, new Color(1, 1, 1));
  for (const { face } of parts) {
    expect(face.geometry.getAttribute('position').getX(0)).toBeCloseTo(0.017, 5);
    expect(face.morphTargetDictionary).toEqual({ Smile: 0 });
  }
  dress(profile, true, new Color(1, 1, 1));
  expect(parts[0]!.face.geometry).toBe(previous);
  const incoming = { ...profile, head: 2, secondaryHead: 1 };
  const nextFrame = vi.fn(async () => {});
  const stale = prepareBatter(root, { ...incoming, headBlend: 0.5 }, nextFrame);
  const next = prepareBatter(root, incoming, nextFrame);
  await Promise.all([stale, next]);
  expect(nextFrame).toHaveBeenCalledTimes(3); // cancelled request, then both levels
  expect(parts[0]!.face.geometry).toBe(previous);
  const read = vi.spyOn(headGeometry.getAttribute('position'), 'getX');
  dress(incoming, true, new Color(1, 1, 1));
  expect(read).not.toHaveBeenCalled();
  read.mockRestore();
  expect(parts[0]!.face.geometry.getAttribute('position').getX(0)).toBeCloseTo(-0.034);
  expect(parts[0]!.face.geometry.getAttribute('neckBlend').getY(0)).not.toBe(iris);
  expect(parts[0]!.face.morphTargetInfluences).toBe(weights);
  expect(previous.getAttribute('position').getX(0)).toBeCloseTo(0.014);
  expect(headGeometry.getAttribute('position').getX(0)).toBe(0);
  dress(profile, false, new Color(1, 1, 1));
  for (const { body, face } of parts) {
    expect(face.visible).toBe(false);
    expect(body.geometry).toBe(bodyGeometry);
  }
});

test.each([
  ['male', false],
  ['female', false],
  ['male', true],
  ['female', true],
  ['male', 'deferred'],
  ['female', 'deferred'],
] as const)(
  'both %s collar cuts stay inside the portrait through the run-up, spin release and recovery (streamed %s)',
  async (gender, streamed) => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => ({
      name: 'collar-geometry',
      async beforeRoot() {
        parser.json.materials = parser.json.materials?.map(() => ({})) ?? [];
      },
    }));
    const load = async (path: string) =>
      loader.parseAsync(Uint8Array.from(await readFile(`public/assets/${path}.glb`)).buffer, '');
    const [{ scene }, heads, gait, spin] = await Promise.all([
      load(`characters/2027-${gender}-fit`),
      load('characters/2027-heads'),
      load('clips/ual1-fielding'),
      load('clips/over-spin'),
    ]);
    prepareJerseyProjection(scene);
    const socket = scene.getObjectByName('socket_helmet')!;
    const levels = ['', 'Mid'].map((suffix, level) => {
      const face = heads.scene.getObjectByName(gender + 'Head' + suffix) as Mesh;
      const group = new Group().add(face);
      group.name = 'RosterHeads' + suffix;
      socket.add(group);
      const body = scene.getObjectByName('body_lod' + level) as SkinnedMesh;
      const source = body.geometry;
      const original = ['position', 'skinWeight', 'jerseyRest'].map((name) => ({
        name,
        values: source.getAttribute(name).array.slice(),
      }));
      face.updateWorldMatrix(true, false);
      const portrait = skinPortrait(face, body);
      group.remove(face).add(portrait);
      return { face: portrait, body, source, original };
    });
    const profile = playerAppearance({ team: 'Team NGP', number: 1, gender });
    const dress = bindRosterHead(scene)!;
    dress(profile, true, new Color());
    for (const { body } of levels) {
      expect(body.morphTargetInfluences).toHaveLength(4);
      expect(body.geometry.morphAttributes.position).toHaveLength(4);
      expect(body.morphTargetDictionary?.GloveClearance).toBe(3);
      expect(body.morphTargetDictionary?.Jawline).toBeUndefined();
    }
    dress(profile, false, new Color());
    expect(levels[0]!.body.morphTargetInfluences).toHaveLength(16);
    const opening = levels[0]!.face.geometry.getAttribute('neckBlend');
    for (const tone of ['Fair', 'Light', 'Medium', 'Tan', 'Brown', 'Deep'] as const) {
      const selected = playerAppearance({ team: 'Team NGP', number: 1, gender, tone });
      dress(selected, true, new Color(...selected.skin));
      for (const { face } of levels) {
        const attr = face.geometry.getAttribute('neckBlend');
        expect(attr.getY(attr.count - 1)).toBe(opening.getY(0));
      }
    }
    dress(profile, true, new Color());
    if (streamed) {
      const close = levels[0]!.face;
      const mid = levels[1]!.face.geometry;
      const reaction = close.morphTargetInfluences;
      expect(installPortraits(scene, new Group())).toBe(false);
      const detail = await load(PORTRAITS.slice(0, -4));
      if (streamed === 'deferred') {
        const original = close.geometry;
        const atlas = new Texture();
        const template = detail.scene.getObjectByName(gender + 'Head') as Mesh;
        (template.material as MeshStandardMaterial).map = atlas;
        const step = vi.fn(async () => {});
        const compile = vi.fn(async (mesh: Mesh) => mesh);
        const upload = vi.fn();
        const prepare = () =>
          preparePortraits(
            scene,
            detail.scene,
            step,
            {
              compileAsync: async (mesh) => compile(mesh as Mesh),
              initTexture: upload,
              copyTextureToTexture: vi.fn(),
            },
            new Camera(),
            new Scene(),
            scene,
          );
        const dictionary = template.morphTargetDictionary!;
        template.morphTargetDictionary = {};
        expect(await prepare()).toBeUndefined();
        expect(compile).not.toHaveBeenCalled();
        template.morphTargetDictionary = dictionary;
        step.mockClear();
        // A second wicket during the upload must schedule another sliced fit.
        let atUpload = 0;
        if (gender === 'female')
          upload.mockImplementationOnce(() => {
            atUpload = step.mock.calls.length;
            dress(playerAppearance({ team: 'Team NGP', number: 5, gender }), true, new Color());
          });
        let now = 0;
        const clock = vi
          .spyOn(performance, 'now')
          .mockImplementation(() => (now += gender === 'female' ? 8 : 0));
        const install = await prepare().finally(() => clock.mockRestore());
        if (gender === 'female') {
          expect(atUpload).toBeGreaterThan(10);
          expect(step.mock.calls.length - atUpload).toBeGreaterThan(10);
          expect(close.geometry).not.toBe(original);
          dress(profile, true, new Color());
        } else expect(step).toHaveBeenCalledTimes(4);
        expect(compile).toHaveBeenCalledTimes(1);
        const sample = compile.mock.calls[0]![0];
        expect(sample.parent).toBeNull();
        const reference = sample.geometry.clone();
        reference.computeVertexNormals();
        const actual = sample.geometry.getAttribute('normal');
        const expected = reference.getAttribute('normal');
        const blend = sample.geometry.getAttribute('neckBlend');
        let error = 0;
        for (let i = 0; i < actual.count; i++) {
          if (blend.getX(i)) continue; // the collar has its own shading
          error = Math.max(
            error,
            new Vector3()
              .fromBufferAttribute(actual, i)
              .distanceTo(new Vector3().fromBufferAttribute(expected, i)),
          );
        }
        expect(error).toBeLessThan(1e-6);
        expect(upload.mock.calls[0]![0].source).toBe(atlas.source);
        expect(close.geometry).toBe(original);
        // A wicket during a slow transfer can put another batter on the same rig.
        dress(playerAppearance({ team: 'Team NGP', number: 3, gender }), true, new Color());
        install!();
        expect(close.geometry).not.toBe(sample.geometry);
        dress(profile, true, new Color());
        expect(close.geometry).toBe(sample.geometry);
      } else expect(installPortraits(scene, detail.scene)).toBe(true);
      const enhanced = close.geometry;
      expect(enhanced.index!.count / 3).toBeGreaterThan(8500);
      expect(enhanced.getAttribute('neckBlend').getY(0)).toBe(opening.getY(0));
      expect(close.morphTargetInfluences).toBe(reaction);
      const lighting = enhanced.morphAttributes.normal!;
      expect(lighting).toHaveLength(reaction!.length);
      const dictionary = close.morphTargetDictionary!;
      for (const name of ['Blink', 'LipPress', 'Appeal', 'Smile', 'AimX', 'AimY']) {
        const delta = lighting[dictionary[name]!]!;
        let change = 0;
        for (let i = 0; i < delta.count; i++)
          change = Math.max(
            change,
            Math.abs(delta.getX(i)),
            Math.abs(delta.getY(i)),
            Math.abs(delta.getZ(i)),
          );
        if (name.startsWith('Aim')) expect(change).toBe(0);
        else expect(change, name).toBeGreaterThan(0.05);
      }
      expect(levels[1]!.face.geometry).toBe(mid);
      dress(profile, true, new Color());
      expect(close.geometry).toBe(enhanced);
    }
    // Measure jaw span in the fitted socket instead of relying on the
    // cosmetic profile alone. Changing jaw width keeps the eye aim intact.
    const portrait = levels[0]!.face;
    function jawline(weight: number) {
      dress({ ...profile, face: { ...profile.face, Jawline: weight } }, true, new Color());
      const positions = portrait.geometry.getAttribute('position');
      const p = new Vector3();
      let radius = 0;
      for (let i = 0; i < positions.count; i++) {
        p.fromBufferAttribute(positions, i).multiply(portrait.scale).add(portrait.position);
        if (p.y > 0.025 && p.y < 0.05 && p.z > 0.04) radius = Math.max(radius, Math.abs(p.x));
      }
      return radius;
    }
    const narrow = jawline(-0.45);
    expect(narrow).toBeGreaterThan(0.025);
    expect(jawline(0.45)).toBeGreaterThan(narrow + 0.001);
    dress(profile, true, new Color());
    playerMorph(scene, 'JerseyFit', 1 + 2 * (profile.build - 1));
    const mixer = new AnimationMixer(scene);
    const jog = gait.animations.find((clip) => clip.name === 'Jog_Fwd_Loop')!;
    const delivery = spin.animations.find((clip) => clip.name === 'Bowling_Leg_Spin')!;
    const track = trackPlayerBounds([scene]);
    const ray = new Raycaster();
    for (const { face, body, source, original } of levels) {
      for (const { name, values } of original) {
        const current = source.getAttribute(name).array;
        expect(
          values.every((v, i) => v === current[i]),
          name,
        ).toBe(true);
      }
      for (const name of ['AimX', 'AimY']) {
        const target = face.geometry.morphAttributes.position![face.morphTargetDictionary![name]!]!;
        expect(target.array.some((v) => v !== 0)).toBe(true);
      }
      // Every detail level must retain a feathered ScalpFit transition and
      // reach the same socket-space shading normal at the body overlap.
      const scalp = face.geometry.getAttribute('scalp');
      const blend = face.geometry.getAttribute('neckBlend');
      const head = face.geometry.getAttribute('position');
      const normal = face.geometry.getAttribute('normal');
      let roots = 0,
        crown = 0,
        overlap = 0;
      const p = new Vector3(),
        n = new Vector3();
      for (let i = 0; i < head.count; i++) {
        const crop = -scalp.getY(i);
        if (crop >= 0.065) crown++;
        else if (crop > 0.001) roots++;
        p.fromBufferAttribute(head, i).multiply(face.scale).add(face.position);
        // Cover the rear UV split below the ears without flattening the chin.
        if (p.z < 0 && p.y < 0.031) expect(blend.getX(i)).toBe(1);
        if (p.z > 0.07 && p.y > 0.03) expect(blend.getX(i)).toBe(0);
        if (blend.getX(i) !== 1) continue;
        p.set(p.x, THROAT_RISE, p.z + 0.009).normalize();
        expect(n.fromBufferAttribute(normal, i).dot(p)).toBeGreaterThan(0.999);
        overlap++;
      }
      expect(roots).toBeGreaterThan(5);
      expect(crown).toBeGreaterThan(20);
      expect(overlap).toBeGreaterThan(5);
      const rest = body.geometry.getAttribute('jerseyRest');
      // Compare the garment refit with the exact packed source. Both
      // levels must broaden the shoulder and taper the waist while keeping
      // every vertex used for hand and bat contact at its authored position.
      const originalFit = source.getAttribute('position');
      const fit = body.geometry.getAttribute('position');
      let lift = 0,
        taper = 0,
        handError = 0,
        crease = 1,
        elbows = 0;
      const ink = source.getAttribute('color');
      const ids = source.getAttribute('skinIndex');
      const weights = source.getAttribute('skinWeight');
      for (let i = 0; i < fit.count; i++) {
        const x = Math.abs(rest.getX(i)),
          y = rest.getY(i);
        p.fromBufferAttribute(fit, i).sub(n.fromBufferAttribute(originalFit, i));
        if (x > 0.74) crease = Math.min(crease, ink.getX(i));
        if (Math.abs(x - 0.373) < 0.031) {
          // Skinning must hand over to the forearm at the actual elbow pivot.
          const lower = body.skeleton.bones[ids.getX(i)]!.name.startsWith('lowerarm');
          const slot = lower ? ids.getX(i) : ids.getY(i);
          expect(body.skeleton.bones[slot]!.name).toBe(
            rest.getX(i) > 0 ? 'lowerarm_l' : 'lowerarm_r',
          );
          const share = lower ? weights.getX(i) : weights.getY(i);
          expect(Math.abs(share - 0.5 - (x - 0.373) * 10)).toBeLessThan(0.085);
          elbows++;
        }
        if (x > 0.58) handError = Math.max(handError, p.length());
        if (x > 0.16 && x < 0.28 && y > 1.4) lift = Math.max(lift, p.y);
        if (y > 1 && y < 1.11) taper = Math.max(taper, -Math.sign(rest.getX(i)) * p.x);
      }
      expect(lift).toBeGreaterThan(0.01);
      expect(taper).toBeGreaterThan(0.005);
      expect(handError).toBe(0);
      expect(crease).toBeLessThan(0.92);
      expect(elbows).toBeGreaterThan(0);
      const index = body.geometry.getIndex()!;
      const count = Math.min(index.count, body.geometry.drawRange.count);
      // Every ray in one pose intersects the same skinned triangles. Cache the
      // exact deformed vertices per pose rather than reskinning for each ray.
      const skin = face.getVertexPosition.bind(face);
      const vertices: Vector3[] = [];
      face.getVertexPosition = (i, target) => target.copy((vertices[i] ??= skin(i, new Vector3())));
      const point = (id: number) =>
        body.getVertexPosition(id, new Vector3()).applyMatrix4(body.matrixWorld);
      for (const [clip, time] of [
        [jog, 0.15 * jog.duration],
        [jog, 0.65 * jog.duration],
        [delivery, 0.4],
        [delivery, 0.6],
        [delivery, 0.78],
      ] as const) {
        vertices.length = 0;
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        mixer.setTime(time);
        scene.updateMatrixWorld(true);
        track();
        for (const mesh of [face, body]) {
          const sphere = mesh.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld);
          const point = new Vector3();
          let worst = -Infinity;
          for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 29) {
            mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
            worst = Math.max(worst, sphere.distanceToPoint(point));
          }
          expect(worst, mesh.name).toBeLessThan(0);
        }
        face.computeBoundingSphere();
        let crossings = 0;
        // Interpolate where the fragment shader actually cuts each animated triangle.
        for (let i = 0; i < count; i++) {
          const a = index.getX(i),
            b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
          const lo = rest.getY(a),
            hi = rest.getY(b);
          if (lo >= 1.556 || hi < 1.556) continue;
          const rim = point(a).lerp(point(b), (1.556 - lo) / (hi - lo));
          const local = socket.worldToLocal(rim.clone());
          const centre = socket.localToWorld(new Vector3(0, local.y, -0.012));
          const inward = centre.sub(rim).normalize();
          // From outside the neck the skin should be hit before the cut, allowing 3 mm.
          ray.set(rim.addScaledVector(inward, -0.15), inward);
          const hit = ray.intersectObject(face)[0];

          expect(hit?.distance ?? Infinity, body.name).toBeLessThan(0.153);
          crossings++;
        }
        expect(crossings).toBeGreaterThan(10);
      }
    }
  },
);
