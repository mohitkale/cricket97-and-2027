import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { isSeasonal } from '../../game/special-grounds';
import { type LightCondition, VENUES, type VenueKey } from '../../game/venues';
import { loadModel } from '../../render/assets';
import { dressPlayingSurface } from '../../render/playing-surface';
import { GROUND } from '../../sim/agents/field';
import type { GroundConditions } from '../../sim/ball/ball';

function graphic(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Venue screens require Canvas 2D');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { context, texture };
}

/** Ropes and cushions share baked batches with the apron, chalk and even village scenery. */
export function fitBoundary(root: Object3D, { square, straight }: GroundConditions) {
  const radius = GROUND.boundaryRadius;
  if (square === radius && straight === radius) return;
  root.updateMatrixWorld(true);
  const p = new Vector3();
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || !['white', 'rope', 'cushion', 'concrete'].includes(mesh.name))
      return;
    const inverse = mesh.matrixWorld.clone().invert();
    const source = mesh.geometry;
    const positions = source.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      // Meshopt encodes normalised positions in a different local frame per batch.
      p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      if (p.y < 0.005 || p.y > 0.24) continue;
      const dz = p.z - GROUND.centre.z;
      const r = Math.hypot(p.x, dz);
      if (r < radius - 0.15 || r > radius + 0.95) continue;
      if (mesh.geometry === source) mesh.geometry = source.clone();
      p.set((p.x * square) / radius, p.y, GROUND.centre.z + (dz * straight) / radius).applyMatrix4(
        inverse,
      );
      mesh.geometry.getAttribute('position').setXYZ(i, p.x, p.y, p.z);
    }
    if (mesh.geometry === source) return;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  });
}

// The static seating colours share the same rough, untextured finish.
// Bake their tints into one vertex stream so the full bowl needs one draw.
export function batchStands(root: Object3D) {
  const parts = ['sky', 'blue', 'teal', 'gold', 'metal', 'roof', 'brick']
    .map((name) => root.getObjectByName(name))
    .filter(
      (part): part is Mesh<BufferGeometry, MeshStandardMaterial> =>
        part instanceof Mesh &&
        part.material instanceof MeshStandardMaterial &&
        !part.material.map &&
        part.material.vertexColors &&
        part.geometry.index &&
        part.geometry.hasAttribute('normal'),
    );
  const first = parts[0];
  if (!first || parts.length < 2) return;
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const size = parts.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);
  const attribute = () => new BufferAttribute(new Float32Array(size * 3), 3);
  const pos = attribute(),
    normal = attribute(),
    tint = attribute();
  const indices: number[] = [];
  const v = new Vector3();
  let base = 0;
  for (const part of parts) {
    const transform = part.matrixWorld.clone().premultiply(inverse);
    const normals = new Matrix3().getNormalMatrix(transform);
    const g = part.geometry;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      c = g.getAttribute('color');
    const { r, g: green, b } = part.material.color;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(transform);
      pos.setXYZ(base + i, v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyNormalMatrix(normals);
      normal.setXYZ(base + i, v.x, v.y, v.z);
      tint.setXYZ(base + i, c.getX(i) * r, c.getY(i) * green, c.getZ(i) * b);
    }
    const index = g.index!;
    for (let i = 0; i < index.count; i++) indices.push(base + index.getX(i));
    base += p.count;
    part.removeFromParent();
  }
  const combined = new BufferGeometry();
  combined.setAttribute('position', pos).setAttribute('normal', normal).setAttribute('color', tint);
  combined.setIndex(indices);
  const finish = first.material.clone();
  finish.color.setScalar(1);
  // Weather the existing bowl in world space, keeping all sections in one draw.
  finish.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 facade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfacade=position;',
      );
    shader.fragmentShader =
      'varying vec3 facade;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float above = smoothstep(.25,6.,facade.y);
      float bay = floor(atan(facade.x, facade.z-10.)*48.);
      float panel = fract(sin(bay*41.3)*431.1);
      float ledge = smoothstep(.0,.07,abs(fract(facade.y*.68)-.5));
      float detail = 1.-smoothstep(.12,.48,fwidth(facade.y));
      float skyLight = mix(.78,.92,above)*(.95+.10*panel);
      diffuseColor.rgb *= skyLight*(1.-.12*(1.-ledge)*detail);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.21,.72,.07))),.105);
    `,
      );
  };
  const stands = new Mesh(combined, finish);
  stands.name = 'stands';
  root.add(stands);
}

// The original hard-ball grounds pack white sightscreens in with painted
// trim. For a white ball only the screen faces need a dark matte finish.
// Match the dimensions of the wall panels in make-practice-arena.ts. The two
// baked venues store them in the concrete batch. No new meshes or textures.
export function dressSightScreens(root: Object3D, key: VenueKey) {
  const baked = key === 'ahmedabad' || key === 'dharamshala';
  const panel = root.getObjectByName(baked ? 'concrete' : 'white');
  if (!(panel instanceof Mesh)) return;
  panel.updateWorldMatrix(true, false);
  const positions = panel.geometry.getAttribute('position');
  const tint = panel.geometry.getAttribute('color');
  if (!tint) return;
  const p = new Vector3();
  const sadar = key === 'vca-sadar';
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i).applyMatrix4(panel.matrixWorld);
    const z = Math.abs(p.z - GROUND.centre.z);
    if (Math.abs(z - (sadar ? 69.35 : 69)) > 0.035 || Math.abs(p.x) > (sadar ? 9.02 : 6.3))
      continue;
    if (p.y < 0.07 || p.y > 5.24) continue;
    tint.setXYZ(i, 0.029, 0.045, 0.054);
  }
}

export async function loadVenue(
  key: VenueKey,
  condition: LightCondition = 'day',
  boundary?: GroundConditions,
) {
  const { asset, name } = VENUES[key];
  if (!asset) return undefined;
  const root = await loadModel(asset);
  if (boundary) fitBoundary(root, boundary);
  if (!('profile' in VENUES[key])) {
    dressSightScreens(root, key);
    batchStands(root);
  }
  if (key === 'lagaan') {
    // Carry the cracked clay beyond the rope and beneath the crowd's feet.
    dressPlayingSurface(root, { venue: key, pitch: 'dry', fineGrass: false });
    const scorer = root.getObjectByName('scorer');
    // The scorer faces into the field, in shade. Lift the bounce from the clay.
    if (scorer instanceof Mesh)
      scorer.material.color.multiplyScalar(condition === 'day' ? 1.82 : 2.25);
    const slate = root.getObjectByName('slate');
    if (!(slate instanceof Mesh)) throw new Error('Missing village score placard');
    const { context: chalk, texture } = graphic(768, 384);
    slate.material = new MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: 0xb6b6b6,
      roughness: 1,
      side: DoubleSide,
    });
    return {
      root,
      waves(_t: number) {},
      // Wait for the confirmed score. The villager never announces predicted results.
      highlight(_event: 'FOUR' | 'SIX' | 'WICKET') {},
      scoreboard(team: string, runs: number, wickets: number, overs: string) {
        chalk.fillStyle = '#203730';
        chalk.fillRect(0, 0, 768, 384);
        chalk.fillStyle = '#e6ce90';
        chalk.textAlign = 'center';
        chalk.font = 'bold 68px Georgia, serif';
        chalk.fillText(team.toUpperCase(), 384, 79, 640);
        chalk.fillRect(56, 97, 656, 4);
        chalk.fillStyle = '#fff6d8';
        chalk.font = 'bold 180px Georgia, serif';
        chalk.fillText(`${runs} / ${wickets}`, 384, 258, 608);
        chalk.font = 'italic bold 66px Georgia, serif';
        chalk.fillText(overs, 384, 345, 552);
        // Flecks of the dark slate show through the chalk.
        chalk.fillStyle = '#18292058';
        for (let i = 1; i < 2800; i++)
          chalk.fillRect((i * 617) % 767, (i * 83 + i * i) % 383, 2 + (i % 4), 2);
        texture.needsUpdate = true;
      },
    };
  }
  // Glazed galleries use their existing facade batch. Narrow mullions divide
  // reflections of the sky by day and individually occupied suites after dark.
  const glass = root.getObjectByName('glass');
  if (glass instanceof Mesh)
    glass.material = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        bays: { value: key === 'mcg' ? 224 : key === 'lords' ? 136 : 176 },
        sky: {
          value: new Color(
            condition === 'day' ? 0x608797 : condition === 'dusk' ? 0xb48972 : 0x22364a,
          ),
        },
        light: { value: condition === 'day' ? 0 : condition === 'dusk' ? 0.38 : 0.68 },
      },
      vertexShader: `varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader: `varying vec3 world; uniform float bays, light; uniform vec3 sky;
        void main(){
          float u=atan(world.x,world.z-${GROUND.centre.z})*bays/6.2831853;
          float frame=smoothstep(.018,.018+min(.3,fwidth(u)),abs(fract(u)-.5));
          float occupied=step(.34,fract(floor(u)*.38197+floor(world.y/4.)*.72));
          vec3 pane=mix(sky,vec3(.96,.67,.38),occupied*light);
          gl_FragColor=vec4(pane*(.26+.74*frame),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  const lamps = root.getObjectByName('lamp');
  // Continuous lamp bands must stay below the desktop bloom threshold.
  // Otherwise adjacent halos merge into a veil across a high ball.
  if (lamps instanceof Mesh && (condition !== 'day' || key === 'dome')) {
    lamps.material = new MeshBasicMaterial({
      color:
        key === 'dome'
          ? 0xb1d2e5
          : key === 'ahmedabad'
            ? new Color('#dcecff').multiplyScalar(condition === 'night' ? 1.4 : 1)
            : new Color('#dcecff').multiplyScalar(condition === 'night' ? 5.5 : 2.2),
      side: DoubleSide,
    });
  }
  // Under the dome the roof sees light from the bowl, while outdoor
  // floodlights illuminate only its exterior. Preserve the baked interior
  // lighting at every elevation, including the closed crown.
  const canopy = root.getObjectByName('canopy');
  if (canopy instanceof Mesh)
    canopy.material = new MeshBasicMaterial({
      color: condition === 'night' ? 0xcde5ff : condition === 'dusk' ? 0xffe6cf : 0xffffff,
      vertexColors: true,
      side: DoubleSide,
    });
  const sea = root.getObjectByName('sea');
  const clock = { value: 0 };
  const rotors: Group[] = [];
  for (const part of [...root.children]) {
    if (!part.userData.hub) continue;
    const rotor = new Group();
    rotor.position.fromArray(part.userData.hub);
    root.add(rotor);
    rotor.attach(part);
    rotors.push(rotor);
  }
  const clouds = root.getObjectByName('clouds');
  if (clouds instanceof Mesh) {
    clouds.frustumCulled = false;
    clouds.material = new ShaderMaterial({
      side: DoubleSide,
      depthWrite: false,
      uniforms: {
        clock,
        light: { value: condition === 'night' ? 0.17 : condition === 'dusk' ? 0.65 : 1.2 },
      },
      vertexShader: `varying vec3 ray;
        void main(){
          ray=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,0.,${GROUND.centre.z});
          gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
        }`,
      fragmentShader: `uniform float clock,light; varying vec3 ray;
        float hash(vec2 p){return fract(sin(dot(p,vec2(73.7,249.1)))*4129.31);}
        float noise2d(vec2 p){
          vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
            mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec3 d=normalize(ray);
          vec2 p=d.xz*3./(.26+max(d.y,0.))-vec2(.05*clock,0.);
          float n=.55*noise2d(p)+.28*noise2d(p*2.3)+.12*noise2d(p*5.)+.05*noise2d(p*11.);
          vec3 shade=mix(vec3(.045,.061,.11),vec3(.48,.63,.73),smoothstep(.26,.85,n));
          shade+=vec3(.26,.24,.19)*(1.-smoothstep(.0,.38,d.y));
          gl_FragColor=vec4(shade*light,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  const funnel = root.getObjectByName('funnel');
  if (funnel instanceof Mesh)
    funnel.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock },
      vertexShader: `varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;uniform float clock;
      void main(){
        float swirl=sin(p.y*2.5+p.x*.33+sin(.34*p.y-clock)*2.-clock*2.);
        float mist=1.-smoothstep(19.,43.,p.y+1.4*swirl);
        gl_FragColor=vec4(vec3(.076,.065,.085)+.023*swirl,mist*.91);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
  const weather = root.getObjectByName('weather');
  if (weather instanceof Mesh) {
    const rain = key === 'rain' || key === 'thunderstorm';
    const snow = key === 'snow';
    weather.frustumCulled = false;
    weather.material = new ShaderMaterial({
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        clock,
        fall: { value: rain ? 14 : snow ? 1.65 : 0 },
        wind: { value: boundary?.crosswind ?? (rain ? 4 : 0.65) },
        tint: { value: new Color(snow ? 0xeefaff : rain ? 0xa7d6ed : 0xffca65) },
      },
      vertexShader: `uniform float clock,fall,wind;
        varying float opacity;
        void main(){
          vec3 p=(modelMatrix*vec4(position,1.)).xyz;
          float speed=fall>0.?fall:max(.1,wind);
          float phase=mod(uv.x*32.-speed*clock,32.);
          if(fall>0.) p.y+=phase-uv.x*32.;
          p.x+=(16.-phase)*wind/speed;
          opacity=smoothstep(0.,4.,phase)*(1.-smoothstep(28.,32.,phase));
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `uniform vec3 tint;
        varying float opacity;
        void main(){
          gl_FragColor=vec4(tint,opacity*.52);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  if (sea instanceof Mesh)
    sea.material = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        clock,
        sun: { value: condition === 'day' ? 1 : condition === 'dusk' ? 0.6 : 0.17 },
      },
      vertexShader: `varying vec2 sea;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.0);
        sea=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
        // Keep the distant horizon behind boats, independent of camera clipping.
        gl_Position.z=gl_Position.w*.99999;
      }`,
      fragmentShader: `varying vec2 sea; uniform float clock, sun;
    void main(){
      vec2 p=sea*.64;
      float drift=sin(p.x*.23+p.y*.1+clock*.41)+.45*cos(p.x-p.y*.76+clock);
      float swell=.58*sin(p.y*1.6+clock+drift)+.42*cos(p.x*.56+p.y*2.41+drift-clock);
      swell*=1.0-smoothstep(.0,4.0,fwidth(p.y));
      float glint=smoothstep(.79,1.,swell)*.40;
      float distance=clamp((length(sea)-78.)/85.,0.,1.);
      vec3 seaColour=mix(vec3(.018,.5,.51),vec3(.01,.15,.32),distance);
      gl_FragColor=vec4(sun*(mix(seaColour,vec3(.14,.32,.56),smoothstep(160.,480.,length(sea)))+glint+.07*swell),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    });
  const perimeter = root.getObjectByName('led');
  const screen = root.getObjectByName('screen');
  if (!(screen instanceof Mesh) || !(perimeter instanceof Mesh))
    throw new Error(`${name} must contain the two stadium screens`);

  const led = graphic(512, 80);
  function ribbon(text: string, background: string, ink: string) {
    const draw = led.context;
    draw.fillStyle = background;
    draw.fillRect(0, 0, 512, 80);
    draw.fillStyle = ink;
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    draw.font = '900 64px system-ui';
    draw.fillText(text, 256, 37, 472);
    led.texture.needsUpdate = true;
  }
  const sponsor = () => ribbon('CREASEWICK SUPPLY', '#133550', '#e3f9ec');
  sponsor();
  perimeter.material = new MeshBasicMaterial({ map: led.texture, side: DoubleSide });

  const board = graphic(768, 256);
  screen.material = new MeshBasicMaterial({ map: board.texture, side: DoubleSide });
  return {
    root,
    waves(t: number) {
      clock.value = t;
      for (const rotor of rotors) rotor.rotation.z = -t * 0.79;
    },
    highlight(event: 'FOUR' | 'SIX' | 'WICKET') {
      const accent = event === 'WICKET' ? '#ff8064' : event === 'SIX' ? '#ffe16c' : '#69f2d0';
      const ink = '#081b32';
      const draw = board.context;
      draw.fillStyle = accent;
      draw.fillRect(0, 0, 768, 256);
      draw.save();
      draw.translate(384, 128);
      draw.transform(1, 0, -0.12, 1, 0, 0);
      draw.fillStyle = ink;
      for (const x of [-378, -344, 322, 356]) draw.fillRect(x, -128, 22, 256);
      draw.font = '1000 226px system-ui';
      draw.textAlign = 'center';
      draw.fillText(event, 0, 81, 590);
      draw.restore();
      board.texture.needsUpdate = true;
      ribbon([event, event, event].join('   '), accent, ink);
    },
    scoreboard(team: string, runs: number, wickets: number, overs: string) {
      const draw = board.context;
      sponsor();
      draw.fillStyle = '#081b32';
      draw.fillRect(0, 0, 768, 256);
      draw.fillStyle = '#69f2d0';
      draw.fillRect(0, 0, 14, 256);
      draw.font = 'bold 50px system-ui';
      draw.fillText(team.toUpperCase(), 44, 68, 680);
      draw.fillStyle = '#f3f5ea';
      draw.font = '900 144px system-ui';
      draw.fillText(`${runs}/${wickets}`, 36, 216, 414);
      draw.fillStyle = '#d5ee93';
      draw.font = 'bold 42px system-ui';
      draw.textAlign = 'right';
      draw.fillText(overs, 728, 211, 248);
      draw.textAlign = 'left';
      board.texture.needsUpdate = true;
    },
  };
}

/** The first part of the skippable team introduction, shared with the lab. */
export function visitGround(camera: PerspectiveCamera, key: VenueKey, aspect: number, t: number) {
  if (key === 'lagaan') {
    const z = GROUND.centre.z - 67.4;
    const distance = 4.35 - 0.54 * Math.min(1, t);
    camera.aspect = aspect;
    camera.fov = Math.max(34, (Math.atan(0.82 / (aspect * 3.5)) * 360) / Math.PI);
    camera.position.set(-0.54 + 0.44 * t, 1.23, z + distance);
    camera.lookAt(0, 0.97, z + 0.25);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return;
  }
  const high = key === 'offshore' || key === 'rooftop';
  const a = (key === 'rooftop' ? 1.1 : -0.45) + 0.31 * t;
  const dome = key === 'dome';
  const r = dome ? 60 - t * 4 : high ? 55 : 36;
  camera.position.set(
    r * Math.sin(a),
    dome ? 16 - t * 2 : high ? 43 - t * 8 : 22 - t * 4,
    GROUND.centre.z - r * Math.cos(a),
  );
  camera.aspect = aspect;
  camera.fov = aspect < 1 ? 67 : dome ? 60 : 49;
  if (dome) camera.lookAt(0, 19, GROUND.centre.z);
  else if (isSeasonal(key)) camera.lookAt(0, 10, GROUND.centre.z + 52);
  else camera.lookAt(0, 1, GROUND.centre.z + (high ? 20 : 35));
  camera.updateProjectionMatrix();
}
