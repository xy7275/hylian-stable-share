import * as THREE from 'three';
import { screenToWorld } from '../../config/camera';
import {
  addBox,
  createRng,
  makeCyl,
  makeEllipsoid,
  makeTaperedRod,
  makeTube,
  randRange,
  type DioramaState,
} from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { makeMoonSurfaceTex } from '../textures';

export function buildHorse(M: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Chestnut travel horse with teal saddle';
  const coat = M.horseCoat;
  const mane = M.horseMane;
  const hoof = M.hoof;
  const leather = M.leather;

  const part = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, seg = 16) => {
    const m = makeEllipsoid(mat, new THREE.Vector3(x, y, z), sx, sy, sz, seg);
    g.add(m);
    return m;
  };

  part(coat, 0, 0.79, 0, 0.58, 0.33, 0.25, 20);
  part(coat, 0.37, 0.84, 0, 0.3, 0.34, 0.255, 18);
  part(coat, -0.37, 0.8, 0, 0.34, 0.33, 0.27, 18);
  part(coat, -0.46, 0.88, 0, 0.24, 0.27, 0.24, 14);
  g.add(makeTaperedRod(new THREE.Vector3(0.31, 0.99, 0), new THREE.Vector3(0.64, 1.4, 0), 0.205, 0.13, coat, 14));
  g.add(makeTaperedRod(new THREE.Vector3(0.62, 1.37, 0), new THREE.Vector3(0.83, 1.48, 0), 0.13, 0.105, coat, 14));

  const head = part(coat, 0.82, 1.42, 0, 0.185, 0.14, 0.125, 16);
  head.rotation.z = -0.42;
  const snout = part(coat, 1.02, 1.34, 0, 0.135, 0.105, 0.105, 14);
  snout.rotation.z = -0.44;
  part(M.horseMuzzle, 1.07, 1.3, 0, 0.075, 0.064, 0.078, 12);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 8), coat);
    ear.position.set(0.74, 1.62, s * 0.083);
    ear.rotation.z = -0.12;
    ear.rotation.x = s * -0.1;
    ear.castShadow = true;
    g.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.11, 6), M.horseEarInner);
    inner.position.set(0.742, 1.62, s * 0.096);
    ear.add(inner);
  }

  for (const s of [-1, 1]) {
    part(M.eye, 0.86, 1.485, s * 0.117, 0.022, 0.025, 0.018, 8);
    part(M.eyeGlint, 0.868, 1.494, s * 0.133, 0.007, 0.008, 0.006, 6);
  }
  for (const s of [-1, 1]) {
    part(M.horseMuzzleDark, 1.11, 1.33, s * 0.06, 0.018, 0.022, 0.012, 8);
  }

  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const mx = 0.29 + t * 0.48;
    const my = 1.03 + t * 0.54;
    const lock = makeEllipsoid(mane, new THREE.Vector3(mx - 0.04 + 0.02 * Math.sin(i * 1.7), my + 0.065, i % 2 ? 0.025 : -0.025), 0.075, 0.105, 0.06, 10);
    lock.rotation.z = 0.75;
    g.add(lock);
  }
  for (let i = 0; i < 4; i++) {
    const bang = makeEllipsoid(mane, new THREE.Vector3(0.6 + i * 0.05, 1.5 - i * 0.025, i % 2 ? 0.05 : -0.015), 0.07, 0.045, 0.055, 10);
    bang.rotation.z = -0.7;
    g.add(bang);
  }

  g.add(makeTube([
    new THREE.Vector3(-0.62, 0.93, 0),
    new THREE.Vector3(-0.84, 0.94, 0.04),
    new THREE.Vector3(-1, 0.72, 0.06),
    new THREE.Vector3(-1.06, 0.42, 0.03),
    new THREE.Vector3(-1, 0.18, -0.02),
  ], 0.048, mane, { segments: 25, radial: 8 }));
  for (let i = 0; i < 4; i++) {
    const tuft = makeEllipsoid(mane, new THREE.Vector3(-1.01 - i * 0.035, 0.38 - i * 0.08, 0.03 * (i % 2 ? 1 : -1)), 0.065, 0.14, 0.055, 10);
    tuft.rotation.z = 0.38;
    g.add(tuft);
  }
  g.add(makeTube([new THREE.Vector3(-0.64, 0.91, 0), new THREE.Vector3(-0.76, 0.73, 0), new THREE.Vector3(-0.82, 0.5, 0)], 0.065, coat, { segments: 14, radial: 8 }));

  const addLegs = (x: number, hind = false) => {
    for (const s of [-1, 1]) {
      const z = s * (hind ? 0.168 : 0.145);
      const kneeShift = hind ? -0.05 : 0.03;
      const hoofShift = hind ? -0.02 : 0.035;
      g.add(makeEllipsoid(coat, new THREE.Vector3(x, 0.64, z), 0.115, 0.17, 0.095, 12));
      g.add(makeTaperedRod(new THREE.Vector3(x, 0.64, z), new THREE.Vector3(x + kneeShift, 0.36, z), 0.075, 0.052, coat, 10));
      g.add(makeEllipsoid(coat, new THREE.Vector3(x + kneeShift, 0.36, z), 0.06, 0.066, 0.06, 10));
      g.add(makeTaperedRod(new THREE.Vector3(x + kneeShift, 0.36, z), new THREE.Vector3(x + hoofShift, 0.11, z), 0.047, 0.037, coat, 10));
      g.add(makeCyl(0.06, 0.073, 0.095, hoof, 12, x + hoofShift, 0.065, z));
      g.add(makeCyl(0.08, 0.082, 0.028, M.iron, 12, x + hoofShift, 0.03, z));
    }
  };
  addLegs(0.37, false);
  addLegs(-0.38, true);

  // Saddle blanket (linked to M.saddleCloth so the horse bond saddle themes swap live!)
  const cloth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.267, 0.267, 0.48, 18, 1, true, Math.PI * 0.03, Math.PI * 0.94),
    M.saddleCloth
  );
  cloth.rotation.z = Math.PI / 2;
  cloth.position.set(-0.025, 0.795, 0);
  cloth.scale.z = 0.97;
  g.add(cloth);

  for (const s of [-1, 1]) {
    g.add(makeTaperedRod(new THREE.Vector3(-0.265, 0.565, s * 0.215), new THREE.Vector3(0.215, 0.565, s * 0.215), 0.018, 0.018, M.brass, 8));
    g.add(makeTaperedRod(new THREE.Vector3(-0.265, 0.605, s * 0.235), new THREE.Vector3(0.215, 0.605, s * 0.235), 0.026, 0.026, M.brassBright, 8));
  }
  part(leather, -0.02, 1.095, 0, 0.28, 0.085, 0.235, 18);
  part(leather, 0.16, 1.105, 0, 0.085, 0.105, 0.2, 14);
  part(leather, -0.2, 1.14, 0, 0.095, 0.125, 0.205, 14);
  part(M.saddleClothDark, -0.02, 1.045, 0, 0.25, 0.045, 0.25, 16);

  for (const s of [-1, 1]) {
    g.add(makeTaperedRod(new THREE.Vector3(-0.02, 1.04, s * 0.237), new THREE.Vector3(0, 0.58, s * 0.25), 0.024, 0.024, leather, 8));
    const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 14), M.brass);
    stirrup.position.set(0, 0.53, s * 0.26);
    stirrup.rotation.y = Math.PI / 2;
    g.add(stirrup);
    g.add(makeTaperedRod(new THREE.Vector3(0, 0.47, s * 0.265), new THREE.Vector3(0, 0.58, s * 0.265), 0.04, 0.045, M.woodDark, 8));
  }

  const girth = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.026, 6, 24), leather);
  girth.position.set(-0.02, 0.795, 0);
  girth.rotation.y = Math.PI / 2;
  girth.scale.set(1.12, 1.12, 0.87);
  g.add(girth);

  const roll = makeCyl(0.1, 0.1, 0.42, M.blanket, 14, -0.24, 1.14, 0);
  roll.rotation.x = Math.PI / 2;
  g.add(roll);
  for (const rx of [-0.36, -0.12]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.015, 5, 16), leather);
    strap.position.set(rx, 1.14, 0);
    strap.rotation.y = Math.PI / 2;
    g.add(strap);
  }

  for (const s of [-1, 1]) {
    part(leather, 1.03, 1.34, s * 0.065, 0.06, 0.025, 0.016, 10);
    g.add(makeTaperedRod(new THREE.Vector3(0.94, 1.43, s * 0.11), new THREE.Vector3(0.72, 1.49, s * 0.105), 0.015, 0.015, leather, 6));
    g.add(makeTaperedRod(new THREE.Vector3(1.02, 1.35, s * 0.095), new THREE.Vector3(0.69, 1.22, s * 0.25), 0.012, 0.012, leather, 6));
    g.add(makeTube([
      new THREE.Vector3(0.72, 1.5, s * 0.1),
      new THREE.Vector3(0.57, 1.26, s * 0.19),
      new THREE.Vector3(0.14, 1.08, s * 0.23),
    ], 0.01, leather, { segments: 12, radial: 5, cast: false }));
    part(M.brassBright, 0.72, 1.49, s * 0.113, 0.023, 0.023, 0.014, 8);
  }

  g.scale.setScalar(0.83);
  return g;
}

export function buildHitchingRail(M: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Hitching rail and oat trough';
  addBox(g, 1.05, 0.1, 0.1, M.woodDark, 0, 0.72, 0);
  addBox(g, 1.05, 0.07, 0.07, M.woodDark, 0, 0.38, 0);
  for (const x of [-0.45, 0.45]) {
    addBox(g, 0.12, 0.88, 0.12, M.woodDark, x, 0.44, 0);
    addBox(g, 0.18, 0.055, 0.18, M.brass, x, 0.91, 0);
  }
  addBox(g, 0.74, 0.19, 0.22, M.woodWarm, 0, 0.2, 0.35);
  addBox(g, 0.65, 0.03, 0.15, M.waterDeep, 0, 0.295, 0.35);
  for (let i = 0; i < 6; i++) {
    g.add(makeEllipsoid(i % 2 ? M.hay : M.leafGold, new THREE.Vector3(-0.26 + i * 0.09, 0.31 + (i % 2) * 0.015, 0.35), 0.055, 0.022, 0.035, 8));
  }
  return g;
}

function makePetalGeom(len: number, width: number, arch: number, cup: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= 7; r++) {
    const v = r / 7;
    const wf = Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.9)) * (1 - 0.3 * v);
    for (let c = 0; c <= 4; c++) {
      const u = (c / 4 - 0.5) * 2;
      const x = u * width * wf;
      const z = v * len;
      const y = Math.sin(v * Math.PI * 0.78) * arch + v * len * 0.1 + cup * u * u * wf;
      pos.push(x, y, z);
      uv.push(c / 4, v);
    }
  }
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 4; c++) {
      const a = r * 5 + c;
      const b = a + 1;
      const d = a + 5;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

export function buildLotusBlossom(M: MaterialBank, scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Pink lotus blossom';
  const rng = createRng(seed * 31 + 5);
  const outer = makePetalGeom(0.27, 0.105, 0.085, 0.03);
  const mid = makePetalGeom(0.21, 0.085, 0.13, 0.022);
  const inner = makePetalGeom(0.145, 0.062, 0.155, 0.014);
  const layers: Array<[THREE.BufferGeometry, number, THREE.Material, number]> = [
    [outer, 9, M.petalPink, 0.22],
    [mid, 8, M.petalLight, 0.56],
    [inner, 7, M.petalPale, 0.82],
  ];
  for (const [geom, n, mat, pitch] of layers) {
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(geom, mat);
      p.rotation.y = (i / n) * Math.PI * 2 + (seed % 3) * 0.4;
      p.rotation.x = -pitch;
      p.scale.setScalar(randRange(rng, 0.9, 1.08));
      p.castShadow = false;
      g.add(p);
    }
  }
  g.add(makeEllipsoid(M.stamen, new THREE.Vector3(0, 0.1, 0), 0.043, 0.033, 0.043, 10));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283;
    g.add(makeEllipsoid(M.stamen, new THREE.Vector3(Math.cos(a) * 0.052, 0.11 + (i % 2) * 0.012, Math.sin(a) * 0.052), 0.014, 0.018, 0.014, 6));
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildLotusBud(M: MaterialBank, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(makeEllipsoid(M.petalPink, new THREE.Vector3(0, 0.085, 0), 0.036, 0.082, 0.036, 12));
  g.add(makeEllipsoid(M.petalLight, new THREE.Vector3(0.014, 0.1, 0), 0.022, 0.06, 0.022, 10));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), M.padMat);
    leaf.position.set(Math.cos(a) * 0.03, 0.025, Math.sin(a) * 0.03);
    leaf.rotation.z = 0.48 * Math.cos(a);
    leaf.rotation.x = 0.48 * Math.sin(a);
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

export interface MoonHandle {
  group: THREE.Group;
  update: (skyValue: number, nightFactor: number, ceiling: number) => void;
}

export function buildMoon(scene: THREE.Scene, camera: THREE.OrthographicCamera): MoonHandle {
  const group = new THREE.Group();
  group.name = 'Moon and atmospheric halo';
  scene.add(group);
  const uniforms = {
    uMap: { value: makeMoonSurfaceTex() },
    uNight: { value: 0 },
    uTwilight: { value: 0 },
    uTint: { value: new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uNight, uTwilight;
      uniform vec3 uTint;
      varying vec2 vPoint;
      void main() {
        float radius = length(vPoint);
        float aa = max(0.002, fwidth(radius) * 0.65);
        float disc = 1. - smoothstep(1. - aa, 1. + aa, radius);
        float z = sqrt(max(0., 1. - radius * radius));
        float light = dot(vec3(vPoint, z), normalize(vec3(.28, .19, 1.)));
        float lit = smoothstep(-.33, .2, light);
        float surface = texture2D(uMap, vPoint * 0.5 + 0.5).r;
        float relief = mix(1., .24 + .93 * surface, .33 + .67 * uNight);
        vec3 ivory = uTint * relief * (.83 + .23 * max(light, 0.));
        vec3 shade = mix(uTint * .66, vec3(.28, .36, .56), .57 * uNight) * (.6 + surface * .44);
        vec3 moon = mix(shade, ivory, lit);
        float edge = max(0., radius - 1.);
        float scatter = .36 * exp(-edge * 6.3) + .29 * exp(-edge * 1.25) + .09 * exp(-edge * .42);
        float strength = min(1., uNight + .42 * uTwilight);
        float halo = scatter * (1. - smoothstep(3.6, 5., radius)) * strength;
        vec3 haze = mix(vec3(.25, .5, .94), uTint, .28 + .7 * exp(-edge * 2.6));
        float alpha = mix(halo, strength * mix(.87, 1., lit), disc);
        gl_FragColor = vec4(mix(haze, moon, disc), alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), mat);
  moon.renderOrder = -10;
  group.add(moon);
  const twilight = new THREE.Color(0xffcd94);
  const pearl = new THREE.Color(0xfff7e6);

  function update(skyValue: number, nightFactor: number, ceiling: number) {
    // Follow a closed path in the sky, with constant angular diameter while
    // orbiting, zooming or moving between the camera presets.
    const a = (skyValue - 75) * Math.PI / 50;
    const wide = camera.right - camera.left;
    const high = camera.top - camera.bottom;
    const portrait = wide / high < 0.82;
    const radius = Math.min(wide, high) * (portrait ? 0.055 : 0.045) / camera.zoom;
    const arc = (portrait ? .44 : .60) + .045 * Math.cos(a);
    const y = Math.min(arc, 1 - 2 * (ceiling + radius * camera.zoom / high));
    const x = Math.min(.84, .64 - .12 * Math.sin(a) + .6 * (arc - y));
    group.position.set(x, y, .91).unproject(camera);
    group.quaternion.copy(camera.quaternion);
    group.scale.setScalar(radius);
    const sunset = Math.exp(-(((skyValue - 54) / 8.5) ** 2));
    const sunrise = Math.exp(-((Math.min(skyValue, 100 - skyValue) / 7.5) ** 2));
    uniforms.uTwilight.value = sunset + sunrise;
    uniforms.uNight.value = nightFactor;
    moon.visible = nightFactor > 0 || uniforms.uTwilight.value > .01;
    uniforms.uTint.value.copy(pearl).lerp(twilight, uniforms.uTwilight.value * 0.85);
  }

  return { group, update };
}

export function buildDawnMotes(scene: THREE.Scene, state: DioramaState): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Drifting dawn motes';
  const rng = createRng(987);
  for (let i = 0; i < 26; i++) {
    const base = screenToWorld(randRange(rng, 230, 1090), randRange(rng, 470, 820), randRange(rng, 0.5, 2.4));
    const mote = new THREE.Mesh(
      new THREE.SphereGeometry(randRange(rng, 0.018, 0.04), 6, 5),
      new THREE.MeshBasicMaterial({ color: i % 3 ? 0xffdc97 : 0xa8f2df, toneMapped: false })
    );
    mote.position.copy(base);
    const phase = rng() * 6.28;
    const amp = randRange(rng, 0.06, 0.18);
    g.add(mote);
    state.animated.push({ type: 'mote', mote, basePos: base.clone(), phase, amp });
  }
  scene.add(g);
  return g;
}

export interface KoiEntry {
  group: THREE.Group;
  start: number;
  speed: number;
  curve: THREE.CatmullRomCurve3;
  yaw: number | null;
}

export function buildKoiSchool(scene: THREE.Scene, curves: THREE.CatmullRomCurve3[]): { group: THREE.Group; koi: KoiEntry[] } {
  const root = new THREE.Group();
  root.name = 'Lotus pond koi';
  root.visible = false;
  scene.add(root);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.25 });
  const makeFish = (bodyHex: number, finHex: number, size: number, phase: number) => {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.46, metalness: 0.04, emissive: new THREE.Color(bodyHex).multiplyScalar(0.3), emissiveIntensity: 0.24 });
    const finMat = new THREE.MeshStandardMaterial({ color: finHex, roughness: 0.62, emissive: new THREE.Color(finHex).multiplyScalar(0.25), emissiveIntensity: 0.2 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9), bodyMat);
    body.scale.set(0.086 * size, 0.054 * size, 0.235 * size);
    g.add(body);
    const dorsal = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), finMat);
    dorsal.scale.set(0.052 * size, 0.046 * size, 0.075 * size);
    dorsal.position.set(0.022 * size, 0.018 * size, 0.065 * size);
    g.add(dorsal);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.105 * size, 0.23 * size, 7), finMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.3 * size;
    tail.scale.z = 0.7;
    g.add(tail);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012 * size, 7, 5), eyeMat);
      eye.position.set(s * 0.057 * size, 0.022 * size, 0.155 * size);
      g.add(eye);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.052 * size, 0.13 * size, 5), finMat);
      fin.rotation.z = (s * Math.PI) / 2;
      fin.rotation.y = s * 0.38;
      fin.position.set(s * 0.082 * size, -0.006 * size, -0.015 * size);
      g.add(fin);
    }
    g.userData = { size, phase, tail };
    root.add(g);
    return g;
  };

  const specs: Array<[number, number, number, number, number]> = [
    [15760181, 16769971, 1.02, 0.43, 0.055],
    [16764770, 16773564, 0.88, 0.46, 0.049],
    [15919578, 14240559, 0.92, 0.49, 0.061],
    [14240559, 16771276, 1.0, 0.52, 0.052],
    [16100946, 16777215, 0.84, 0.56, 0.05],
    [16773340, 15760181, 0.87, 0.6, 0.057],
    [16762220, 15986657, 0.95, 0.63, 0.048],
  ];
  const starts = [0.12, 0.2, 0.45, 0.58, 0.72, 0.82, 0.32];
  const koi: KoiEntry[] = specs.map(([b, f, sz, ph, sp], idx) => ({
    group: makeFish(b, f, sz, ph),
    start: starts[idx],
    speed: sp,
    curve: curves[idx % curves.length],
    yaw: null,
  }));

  return { group: root, koi };
}
