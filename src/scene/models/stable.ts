import * as THREE from 'three';
import { batchRigid } from '../batchRigid';
import { CAM_DIR, screenToWorld } from '../../config/camera';
import {
  addBox,
  addGlowSprite,
  createRng,
  makeCyl,
  makeEllipsoid,
  makeRibbonGeom,
  makeTaperedRod,
  makeTube,
  pick,
  polarPos,
  randRange,
  tagInteractive,
  type DioramaState,
} from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { buildHitchingRail, buildHorse } from './horsesAndPond';
import { buildCampfire, type Campfire } from './campfire';
import { buildHeroOakTree, type HeroOakHandle } from './trees';

export interface StableBundle {
  group: THREE.Group;
  frontDir: THREE.Vector3;
  head: THREE.Group;
  horse: THREE.Group;
  horse2: THREE.Group;
  hitch: THREE.Group;
  trees: THREE.Group[];
  oakHandles: HeroOakHandle[];
  garden: THREE.Group | null;
  flowers: THREE.Group;
  anchors: Record<string, THREE.Vector3>;
  warmAnchors: Array<{ local: THREE.Vector3; intensity: number; distance: number; color?: number }>;
  campfire: Campfire;
  potGroup: THREE.Group;
  wagonGroup: THREE.Group;
  bellGroup: THREE.Group | null;
  bellWaveRing: THREE.Mesh | null;
  bellLight: THREE.PointLight | null;
}

function addCurvedPanel(
  parent: THREE.Object3D,
  opts: { r: number; a0: number; a1: number; y0: number; y1: number; material: THREE.Material; bulge?: number; segA?: number; segY?: number }
): THREE.Mesh {
  const { r, a0, a1, y0, y1, material, bulge = 0.035, segA = 4, segY = 2 } = opts;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= segY; j++) {
    const v = j / segY;
    const y = y0 + (y1 - y0) * v;
    for (let i = 0; i <= segA; i++) {
      const u = i / segA;
      const a = a0 + (a1 - a0) * u;
      const rad = r + bulge * Math.sin(Math.PI * v) + 0.012 * Math.sin(u * Math.PI * 3) * Math.sin(Math.PI * v);
      pos.push(Math.sin(a) * rad, y, Math.cos(a) * rad);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segA; i++) {
      const a = j * (segA + 1) + i;
      const b = a + 1;
      const c = a + segA + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTorus(
  parent: THREE.Object3D,
  radius: number,
  tube: number,
  mat: THREE.Material,
  x: number, y: number, z: number,
  rx = Math.PI / 2, ry = 0, radial = 7, tubular = 36
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, radial, tubular), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildLantern(M: MaterialBank, opts: { size?: number; cord?: number; glow?: boolean } = {}): THREE.Group {
  const { size = 0.2, cord = 0.2, glow = true } = opts;
  const g = new THREE.Group();
  g.name = 'Stable lantern';
  g.add(makeCyl(size * 0.34, size * 0.39, size * 0.76, M.lanternPaper, 8));
  g.add(makeCyl(size * 0.27, size * 0.45, size * 0.19, M.ironDark, 8, 0, size * 0.44, 0));
  g.add(makeCyl(size * 0.43, size * 0.33, size * 0.14, M.brass, 8, 0, -size * 0.44, 0));
  g.add(makeCyl(size * 0.035, size * 0.035, cord, M.ironDark, 6, 0, size * 0.54 + cord / 2, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const bar = addBox(g, size * 0.035, size * 0.77, size * 0.035, M.ironDark, Math.cos(a) * size * 0.355, 0, Math.sin(a) * size * 0.355);
    bar.rotation.y = -a;
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(size * 0.15, size * 0.03, 6, 14), M.ironDark);
  hook.position.y = size * 0.61 + cord;
  hook.rotation.x = Math.PI / 2;
  g.add(hook);
  g.add(makeEllipsoid(M.brass, new THREE.Vector3(0, size * 0.6, 0), size * 0.07, size * 0.11, size * 0.07, 8));
  if (glow) addGlowSprite(g, new THREE.Vector3(0, 0, 0.04), size * 4.8, 0xffc66e, 0.62);
  return g;
}

function buildBoulder(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, r: number, seed: number): THREE.Mesh {
  const rng = createRng(seed * 99 + 3);
  const geom = new THREE.IcosahedronGeometry(1, 1);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Non-indexed neighbouring faces must displace their shared edges alike.
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const f = 1 + .085 * Math.sin(x * 4 + z * 3 + seed) + .053 * Math.cos(y * 6 - z * 4 - seed * 1.7);
    pos.setXYZ(i, x * f, y * f * .8, z * f);
  }
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(x, y + r * 0.36, z);
  mesh.scale.set(r, r * randRange(rng, 0.6, 0.82), r * randRange(rng, 0.72, 0.95));
  mesh.rotation.y = rng() * 6;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildWheel(M: MaterialBank, radius: number, tube: number): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 7, 26), M.woodDark);
  rim.castShadow = true;
  g.add(rim);
  g.add(new THREE.Mesh(new THREE.TorusGeometry(radius + tube * 0.75, tube * 0.28, 6, 26), M.iron));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.add(makeTaperedRod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9, 0), 0.022, 0.022, M.woodLight, 6));
  }
  const hub = makeCyl(radius * 0.19, radius * 0.19, tube * 2.7, M.brass, 10);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  return g;
}

function buildPennantString(
  parent: THREE.Group,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  count: number,
  mats: THREE.Material[],
  ropeMat: THREE.Material,
  state: DioramaState,
  sag = 0.3,
  wBase = 0.16,
  hBase = 0.25
): THREE.Mesh[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const p = p0.clone().lerp(p1, t);
    p.y -= Math.sin(Math.PI * t) * sag;
    pts.push(p);
  }
  parent.add(makeTube(pts, 0.012, ropeMat, { segments: 28, radial: 5, cast: false }));
  const curve = new THREE.CatmullRomCurve3(pts);
  const flags: THREE.Mesh[] = [];
  for (let i = 0; i < count; i++) {
    const p = curve.getPoint((i + 0.7) / (count + 0.4));
    const w = wBase * (0.78 + 0.22 * Math.sin(i * 2.3));
    const h = hBase * (0.8 + 0.25 * Math.cos(i * 1.7));
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0.015, -h, 0], 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
    geom.setIndex([0, 2, 1]);
    geom.computeVertexNormals();
    const flag = new THREE.Mesh(geom, mats[i % mats.length]);
    flag.position.copy(p);
    flag.userData.flagBase = flag.rotation.z;
    parent.add(flag);
    flags.push(flag);
  }
  state.animated.push({ type: 'flags', flags });
  return flags;
}

function buildDais(parent: THREE.Group, M: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Round stone dais with steps';
  parent.add(g);
  g.add(makeCyl(2.5, 2.58, 0.085, M.stoneStep, 36, 0, 0.045, 0));
  g.add(makeCyl(2.36, 2.42, 0.09, M.stoneLight, 36, 0, 0.125, 0));
  g.add(makeCyl(2.2, 2.25, 0.1, M.stoneTop, 36, 0, 0.22, 0));
  for (const r of [2.17, 1.48, 0.82]) addTorus(g, r, 0.022, M.daisJoint, 0, 0.271, 0, Math.PI / 2, 0, 5, 64);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12 + 0.07;
    const r0 = i % 2 ? 0.82 : 1.48;
    const r1 = i % 2 ? 1.48 : 2.17;
    const p0 = polarPos(r0, a, 0.273);
    const p1 = polarPos(r1, a + ((i % 3) - 1) * 0.012, 0.273);
    const seam = addBox(g, 0.024, 0.008, r1 - r0, M.daisJoint, (p0.x + p1.x) * 0.5, 0.273, (p0.z + p1.z) * 0.5);
    seam.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
  }
  addBox(g, 2.08, 0.075, 0.34, M.stoneStep, 0, 0.032, 2.8);
  addBox(g, 1.94, 0.08, 0.3, M.stoneLight, 0, 0.102, 2.6);
  addBox(g, 1.8, 0.085, 0.28, M.stoneStep, 0, 0.18, 2.42);
  const rng = createRng(51);
  for (let i = 0; i < 16; i++) {
    g.add(makeEllipsoid(M.moss, polarPos(1.7 + rng() * 0.45, -1.4 + rng() * 2.8, 0.276), 0.12 + rng() * 0.12, 0.02, 0.055 + rng() * 0.035, 8));
  }
  return g;
}

function buildRoof(parent: THREE.Group, M: MaterialBank, opts: { eaveR: number; eaveY: number; apexR: number; apexY: number }): THREE.Group {
  const { eaveR, eaveY, apexR, apexY } = opts;
  const g = new THREE.Group();
  g.name = 'Patchwork conical canvas roof';
  parent.add(g);
  const roofY = (r: number) => {
    const t = THREE.MathUtils.clamp((r - apexR) / (eaveR - apexR), 0, 1);
    return apexY - (apexY - eaveY) * Math.pow(t, 0.93) - 0.055 * Math.sin(Math.PI * t);
  };
  const outerCols = [M.clothCream, M.clothRed, M.clothCreamWarm, M.clothTeal, M.clothGold, M.clothPink, M.clothCream, M.clothRed, M.clothCreamWarm, M.clothTeal, M.clothGold, M.clothPink];
  const innerCols = [M.clothRed, M.clothCreamWarm, M.clothTeal, M.clothCream, M.clothPink, M.clothCream, M.clothGold, M.clothCream, M.clothRed, M.clothCream, M.clothTeal, M.clothCreamWarm];
  const midR = apexR + (eaveR - apexR) * 0.42;

  for (let i = 0; i < 12; i++) {
    const a0 = (i * Math.PI) / 6 - Math.PI / 12;
    const a1 = (i * Math.PI) / 6 + Math.PI / 12;
    for (const [r0, r1, mat] of [[apexR - 0.012, midR + 0.01, innerCols[i]], [midR - 0.008, eaveR + 0.015, outerCols[i]]] as Array<[number, number, THREE.Material]>) {
      const segR = 10;
      const segA = 3;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let b = 0; b <= segR; b++) {
        const r = r0 + ((r1 - r0) * b) / segR;
        const y = roofY(r);
        for (let a = 0; a <= segA; a++) {
          const ang = a0 + ((a1 - a0) * a) / segA;
          pos.push(Math.sin(ang) * r, y, Math.cos(ang) * r);
          uv.push(a / segA + i * 0.43, (b / segR) * 0.42 + (i % 2) * 0.3);
        }
      }
      for (let b = 0; b < segR; b++) {
        for (let a = 0; a < segA; a++) {
          const p = b * (segA + 1) + a;
          const q = p + 1;
          const u = p + segA + 1;
          const v = u + 1;
          idx.push(p, u, q, q, u, v);
        }
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geom.setIndex(idx);
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
  }

  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * Math.PI) / 6;
    const ribPts: THREE.Vector3[] = [];
    for (let j = 0; j <= 12; j++) {
      const r = apexR + (eaveR - apexR + 0.03) * (j / 12);
      ribPts.push(polarPos(r, a, roofY(r) + 0.026));
    }
    ribPts.push(polarPos(eaveR + 0.11, a, eaveY + 0.11));
    g.add(makeTube(ribPts, 0.039, M.woodDark, { segments: 20, radial: 6 }));
    g.add(makeEllipsoid(M.brass, ribPts[ribPts.length - 1].clone().add(new THREE.Vector3(0, 0.025, 0)), 0.068, 0.062, 0.068, 10));
  }

  for (const r of [apexR + 0.24, midR, eaveR - 0.12]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 72; i++) pts.push(polarPos(r, (i / 72) * Math.PI * 2, roofY(r) + 0.035));
    g.add(makeTube(pts, 0.017, M.rope, { segments: 90, radial: 5, closed: false, cast: false }));
  }
  addTorus(g, eaveR + 0.025, 0.07, M.woodDark, 0, eaveY - 0.015, 0, Math.PI / 2, 0, 7, 72);
  addTorus(g, eaveR + 0.065, 0.027, M.rope, 0, eaveY - 0.055, 0, Math.PI / 2, 0, 5, 72);
  g.add(makeCyl(0.62, 0.68, 0.3, M.clothCreamWarm, 12, 0, apexY + 0.06, 0));
  addTorus(g, 0.67, 0.065, M.woodDark, 0, apexY + 0.18, 0, Math.PI / 2, 0, 7, 40);
  addTorus(g, 0.6, 0.036, M.rope, 0, apexY - 0.04, 0, Math.PI / 2, 0, 5, 36);
  tagInteractive(g, 'tent');
  return g;
}

function buildValance(parent: THREE.Group, M: MaterialBank, opts: { eaveR: number; eaveY: number }): void {
  const { eaveR, eaveY } = opts;
  for (let i = 1; i < 12; i++) {
    const c = (i * Math.PI) / 6;
    const half = Math.PI / 12;
    const seg = 6;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      const a = c - half + 2 * half * t;
      const yBot = eaveY - 0.3 - 0.17 * Math.sin(Math.PI * t);
      pos.push(Math.sin(a) * (eaveR + 0.035), eaveY - 0.015, Math.cos(a) * (eaveR + 0.035));
      pos.push(Math.sin(a) * (eaveR + 0.06), yBot, Math.cos(a) * (eaveR + 0.06));
      uv.push(t, 1, t, 0);
    }
    for (let j = 0; j < seg; j++) {
      const a = j * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geom.setIndex(idx);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, M.valanceCloth);
    mesh.castShadow = true;
    parent.add(mesh);

    const tp = polarPos(eaveR + 0.075, c, eaveY - 0.035);
    parent.add(makeCyl(0.014, 0.014, 0.18, M.rope, 6, tp.x, tp.y - 0.09, tp.z));
    parent.add(makeEllipsoid(i % 2 ? M.clothRed : M.clothGold, new THREE.Vector3(tp.x, tp.y - 0.19, tp.z), 0.042, 0.055, 0.042, 8));
    parent.add(makeCyl(0.025, 0.032, 0.12, i % 2 ? M.clothRed : M.gold, 7, tp.x, tp.y - 0.265, tp.z));
  }
}

function buildHornPost(parent: THREE.Group, side: number, M: MaterialBank): void {
  const g = new THREE.Group();
  g.name = side < 0 ? 'Left carved horse-horn eave post' : 'Right carved horse-horn eave post';
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(polarPos(2.68 + 0.27 * Math.sin(Math.PI * t) - 0.04 * t, side * (0.97 - 0.27 * t), 0.04 + 3.22 * t));
  }
  pts.push(polarPos(2.42, side * 0.7, 3.34), polarPos(2.16, side * 0.66, 3.37));
  g.add(makeTube(pts, 0.058, M.hornWood, { segments: 28, radial: 8 }));
  g.add(makeTube(pts.map((p) => p.clone().add(new THREE.Vector3(side * 0.035, 0.035, 0.02))), 0.02, M.hornLight, { segments: 22, radial: 5 }));
  const tip = pts[pts.length - 1].clone();
  const knob = makeEllipsoid(M.hornLight, tip.clone().add(new THREE.Vector3(-side * 0.1, 0.01, 0.03)), 0.16, 0.12, 0.105, 14);
  knob.rotation.z = side * 0.2;
  g.add(knob);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.049, 0.19, 7), M.hornWood);
    ear.position.copy(tip).add(new THREE.Vector3(-side * 0.06, 0.16, s * 0.055));
    ear.rotation.z = side * -0.25;
    g.add(ear);
  }
  const muzzle = makeEllipsoid(M.hornWood, tip.clone().add(new THREE.Vector3(-side * 0.22, -0.05, 0.04)), 0.11, 0.075, 0.075, 12);
  muzzle.rotation.z = side * 0.35;
  g.add(muzzle);
  parent.add(g);
}

function buildTentWalls(parent: THREE.Group, M: MaterialBank, radius: number, y0: number, y1: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Twelve-bay cloth tent walls';
  parent.add(g);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * Math.PI) / 6;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    const postMat = i % 4 === 0 ? M.bark : i % 3 === 0 ? M.woodWarm : M.woodMid;
    const h = y1 - y0 + 0.1;
    const post = makeCyl(0.06, 0.087, h, postMat, 8, x, y0 + h / 2, z);
    post.rotation.z = Math.sin(a) * -0.018;
    post.rotation.x = Math.cos(a) * 0.018;
    g.add(post);
    g.add(makeCyl(0.12, 0.145, 0.075, M.stoneLight, 9, x, y0 + 0.03, z));
    g.add(makeCyl(0.078, 0.078, 0.055, M.brass, 8, x, y1 - 0.01, z));
    const rope = addTorus(g, 0.092, 0.022, M.rope, x, y0 + 0.96, z, Math.PI / 2, 0, 5, 16);
    rope.rotation.z = a * 0.8;
  }
  addTorus(g, radius + 0.005, 0.095, M.woodDark, 0, y1, 0, Math.PI / 2, 0, 7, 72);
  addTorus(g, radius + 0.035, 0.03, M.rope, 0, y1 + 0.085, 0, Math.PI / 2, 0, 5, 72);
  addTorus(g, radius + 0.012, 0.05, M.woodWarm, 0, y0 + 0.72, 0, Math.PI / 2, 0, 6, 72);

  const bays: Record<number, THREE.Material> = {
    1: M.clothCreamBright, 2: M.clothTan, 3: M.clothCream, 4: M.clothPink, 5: M.clothTeal,
    6: M.clothCreamWarm, 7: M.clothGold, 8: M.clothCream, 9: M.clothMauve, 10: M.clothCreamBright, 11: M.clothInteriorDark,
  };
  const trims: Record<number, THREE.Material> = {
    1: M.clothRed, 2: M.clothTeal, 3: M.clothGold, 4: M.clothCream, 5: M.clothCream,
    6: M.clothRed, 7: M.clothCream, 8: M.clothTeal, 9: M.clothCream, 10: M.clothRed, 11: M.clothCream,
  };
  for (let i = 1; i <= 11; i++) {
    const a0 = (i * Math.PI) / 6 - Math.PI / 12 + 0.022;
    const a1 = (i * Math.PI) / 6 + Math.PI / 12 - 0.022;
    addCurvedPanel(g, { r: radius, a0, a1, y0: y0 + 0.012, y1: y1 - 0.035, material: bays[i], bulge: 0.048, segA: 5, segY: 3 });
    addCurvedPanel(g, { r: radius + 0.022, a0, a1, y0: y0 + 0.014, y1: y0 + 0.25, material: trims[i], bulge: 0.008, segA: 5, segY: 1 });
    addCurvedPanel(g, { r: radius + 0.028, a0, a1, y0: y1 - 0.25, y1: y1 - 0.04, material: trims[i], bulge: 0.006, segA: 5, segY: 1 });
  }

  const patch = (bay: number, dA: number, w: number, h: number, y: number, mat: THREE.Material) => {
    const a = (bay * Math.PI) / 6 + dA;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    p.position.set(Math.sin(a) * (radius + 0.055), y, Math.cos(a) * (radius + 0.055));
    p.rotation.y = a;
    g.add(p);
  };
  patch(2, 0.02, 0.37, 0.36, y0 + 1.22, M.clothRed);
  patch(2, -0.06, 0.26, 0.25, y0 + 1.5, M.clothCream);
  patch(3, 0.01, 0.34, 0.42, y0 + 1.1, M.clothTeal);
  patch(3, 0.04, 0.19, 0.19, y0 + 1.48, M.clothCream);
  patch(4, -0.02, 0.45, 0.26, y0 + 1.42, M.clothCream);
  patch(4, 0.04, 0.31, 0.31, y0 + 0.9, M.clothGold);
  patch(5, 0, 0.38, 0.38, y0 + 1.34, M.clothCream);
  patch(5, -0.02, 0.24, 0.24, y0 + 0.94, M.clothRed);
  patch(6, 0.02, 0.45, 0.28, y0 + 1.17, M.clothRed);
  patch(7, -0.03, 0.36, 0.36, y0 + 1.32, M.clothTeal);
  patch(7, 0.02, 0.25, 0.25, y0 + 0.94, M.clothCream);
  patch(8, 0, 0.42, 0.25, y0 + 1.28, M.clothRed);
  patch(9, 0.02, 0.33, 0.35, y0 + 1.28, M.clothCream);

  // Notice board on bay 1
  const nb = new THREE.Group();
  nb.position.copy(polarPos(radius + 0.085, Math.PI / 6, y0 + 1.17));
  nb.rotation.y = Math.PI / 6;
  g.add(nb);
  addBox(nb, 0.68, 0.89, 0.055, M.woodDark);
  addBox(nb, 0.76, 0.065, 0.085, M.woodWarm, 0, 0.44, 0.01);
  addBox(nb, 0.76, 0.065, 0.085, M.woodWarm, 0, -0.44, 0.01);
  const nbPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.8), M.noticeBoard);
  nbPlane.position.z = 0.033;
  nb.add(nbPlane);
  const nbLantern = buildLantern(M, { size: 0.17, cord: 0.12 });
  nbLantern.position.set(0.43, 0.32, 0.18);
  nb.add(nbLantern);

  // Rosette curtain
  const ros = new THREE.Group();
  ros.name = 'Gathered pink rosette curtain';
  ros.position.copy(polarPos(radius + 0.095, -Math.PI / 3, y0 + 0.93));
  ros.rotation.y = -Math.PI / 3;
  g.add(ros);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), M.rosetteCloth);
  disc.position.z = 0.012;
  ros.add(disc);
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.042, 7, 44), M.hornDark);
  r1.position.z = 0.018;
  ros.add(r1);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.022, 6, 44), M.brass);
  r2.position.z = 0.022;
  ros.add(r2);
  for (let i = -2; i <= 2; i++) {
    ros.add(makeEllipsoid(i % 2 ? M.clothCream : M.clothRose, new THREE.Vector3(i * 0.18, 0.66 - 0.1 * Math.cos(i * 0.8), 0.035), 0.15, 0.075, 0.065, 10));
  }

  // Draped side curtains
  const da0 = (11 * Math.PI) / 6 - Math.PI / 12 + 0.03;
  const da1 = (11 * Math.PI) / 6 + Math.PI / 12 - 0.03;
  const span = da1 - da0;
  addCurvedPanel(g, { r: radius + 0.074, a0: da0, a1: da0 + span * 0.36, y0: y0 + 0.03, y1: y1 - 0.15, material: M.clothDeepTeal, bulge: 0.065, segA: 3, segY: 3 });
  addCurvedPanel(g, { r: radius + 0.074, a0: da1 - span * 0.36, a1: da1, y0: y0 + 0.03, y1: y1 - 0.15, material: M.clothTeal, bulge: 0.065, segA: 3, segY: 3 });
  addCurvedPanel(g, { r: radius + 0.088, a0: da0, a1: da1, y0: y1 - 0.27, y1: y1 - 0.04, material: M.clothCream, bulge: 0.02, segA: 5, segY: 1 });
  const dc = (11 * Math.PI) / 6;
  for (const s of [-1, 1]) {
    const a = dc + s * span * 0.27;
    g.add(makeEllipsoid(M.gold, polarPos(radius + 0.11, a, y0 + 0.92), 0.065, 0.055, 0.065, 9));
    addBox(g, 0.027, 0.21, 0.027, M.gold, Math.sin(a) * (radius + 0.11), y0 + 0.79, Math.cos(a) * (radius + 0.11));
  }

  const sideLantern = buildLantern(M, { size: 0.17, cord: 0.15, glow: true });
  sideLantern.position.copy(polarPos(radius + 0.04, -Math.PI / 6 - 0.05, y0 + 1.62));
  g.add(sideLantern);
  tagInteractive(g, 'tent');
  return g;
}

function buildEntrance(parent: THREE.Group, M: MaterialBank, radius: number, y0: number, bundle: { anchors: Record<string, THREE.Vector3>; warmAnchors: Array<{ local: THREE.Vector3; intensity: number; distance: number; color?: number }> }): { group: THREE.Group; bell: THREE.Group; bellWaveRing: THREE.Mesh; bellLight: THREE.PointLight } {
  const zFront = radius * Math.cos(Math.PI / 12) + 0.035;
  const g = new THREE.Group();
  g.name = 'STABLE sign, reception counter and hanging lanterns';
  parent.add(g);
  const archY = y0 + 1.235;
  const archW = 0.495;

  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.88), M.clothInteriorWine);
  back.position.set(0, y0 + 0.99, zFront - 1.05);
  g.add(back);
  for (const x of [-0.8, 0.8]) {
    const wall = addBox(g, 0.055, 1.92, 1.18, M.clothInteriorDark, x, y0 + 0.99, zFront - 0.5);
    wall.castShadow = false;
  }
  addBox(g, 1.7, 0.055, 1.15, M.woodWarm, 0, y0 + 0.025, zFront - 0.52);
  addBox(g, 1.46, 0.058, 0.08, M.woodDark, 0, y0 + 1.53, zFront - 0.98);
  addBox(g, 1.36, 0.052, 0.07, M.woodDark, 0, y0 + 1.22, zFront - 0.99);
  for (let i = 0; i < 4; i++) {
    const roll = makeCyl(0.055, 0.055, 0.24, i % 2 ? M.clothTeal : M.clothCream, 10, -0.45 + i * 0.17, y0 + 1.32, zFront - 0.95);
    roll.rotation.x = Math.PI / 2;
    g.add(roll);
  }
  for (let i = 0; i < 3; i++) g.add(makeCyl(0.055, 0.065, 0.13, i % 2 ? M.brass : M.terracotta, 10, 0.34 + i * 0.13, y0 + 1.08, zFront - 0.91));

  for (const s of [-1, 1]) {
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.42, 3, 4), M.clothRed);
    const pos = drape.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setZ(k, Math.sin(pos.getX(k) * 28 + k) * 0.028);
    drape.position.set(s * 0.47, y0 + 0.95, zFront - 0.25);
    drape.rotation.y = s * -0.5;
    drape.castShadow = true;
    g.add(drape);
    g.add(makeEllipsoid(M.gold, new THREE.Vector3(s * 0.46, y0 + 0.78, zFront - 0.09), 0.065, 0.065, 0.055, 10));
  }

  for (const s of [-1, 1]) {
    addBox(g, 0.095, archY - y0, 0.115, M.woodDark, s * archW, y0 + (archY - y0) / 2, zFront - 0.005);
    addBox(g, 0.035, archY - y0 - 0.08, 0.028, M.brass, s * (archW - 0.035), y0 + (archY - y0) / 2, zFront + 0.065);
    addBox(g, 0.16, 0.11, 0.16, M.stoneLight, s * archW, y0 + 0.05, zFront - 0.005);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(archW, 0.075, 8, 28, Math.PI), M.woodDark);
  arch.position.set(0, archY, zFront);
  arch.castShadow = true;
  g.add(arch);
  const archTrim = new THREE.Mesh(new THREE.TorusGeometry(archW - 0.045, 0.022, 6, 26, Math.PI), M.brass);
  archTrim.position.set(0, archY, zFront + 0.06);
  g.add(archTrim);
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * (i + 0.5)) / 5;
    const knot = makeEllipsoid(i % 2 ? M.clothCream : M.clothGold, new THREE.Vector3(Math.cos(a) * (archW + 0.07), archY + Math.sin(a) * (archW + 0.07) + 0.03, zFront + 0.075), 0.13, 0.06, 0.05, 9);
    knot.rotation.z = a - Math.PI / 2;
    g.add(knot);
  }

  // Reception counter
  const cz = zFront + 0.03;
  const cy = y0 + 0.81;
  addBox(g, 1.3, 0.078, 0.48, M.woodWarm, 0, cy + 0.04, cz);
  addBox(g, 1.34, 0.035, 0.055, M.woodDark, 0, cy + 0.083, cz + 0.22);
  addBox(g, 1.16, 0.7, 0.055, M.clothRed, 0, cy - 0.34, cz + 0.205);
  for (const s of [-1, 1]) {
    addBox(g, 0.31, 0.47, 0.038, M.woodDark, s * 0.31, cy - 0.34, cz + 0.245);
    addBox(g, 0.235, 0.36, 0.03, M.woodWarm, s * 0.31, cy - 0.34, cz + 0.272);
    addBox(g, 0.25, 0.03, 0.03, M.brass, s * 0.31, cy - 0.22, cz + 0.296);
    addBox(g, 0.25, 0.03, 0.03, M.brass, s * 0.31, cy - 0.46, cz + 0.296);
  }
  const val = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.24), M.valanceCloth);
  val.position.set(0, cy - 0.095, cz + 0.29);
  g.add(val);
  addBox(g, 1.3, 0.07, 0.48, M.woodDark, 0, y0 + 0.037, cz + 0.03);

  // Guestbook + quill
  const book = new THREE.Group();
  book.position.set(-0.3, cy + 0.085, cz + 0.03);
  g.add(book);
  addBox(book, 0.34, 0.022, 0.23, M.leather, 0, 0.014, 0).rotation.y = -0.13;
  addBox(book, 0.155, 0.012, 0.2, M.paperNote, -0.084, 0.033, 0).rotation.y = -0.13;
  addBox(book, 0.155, 0.012, 0.2, M.paperNote, 0.084, 0.033, 0).rotation.y = -0.13;
  for (let i = 0; i < 4; i++) addBox(book, 0.105, 0.003, 0.008, M.ink, -0.08, 0.041, -0.05 + i * 0.033).rotation.y = -0.13;
  for (let i = 0; i < 3; i++) addBox(book, 0.085, 0.003, 0.008, M.ink, 0.078, 0.041, -0.035 + i * 0.035).rotation.y = -0.13;
  addBox(book, 0.045, 0.032, 0.045, M.brass, 0.22, 0.035, -0.05);
  book.add(makeTaperedRod(new THREE.Vector3(0.23, 0.05, -0.03), new THREE.Vector3(0.19, 0.36, -0.09), 0.014, 0.028, M.hSculptWhite, 6));
  book.add(makeTaperedRod(new THREE.Vector3(0.23, 0.05, -0.03), new THREE.Vector3(0.229, 0.19, -0.035), 0.009, 0.013, M.hSculptCream, 6));

  // Sculpted hero brass counter bell: stationary walnut base + vibrating dome & plunger (zero counter clipping!)
  const bell = new THREE.Group();
  bell.name = 'Counter brass bell';
  bell.position.set(0.28, cy + 0.081, cz + 0.15);
  bell.scale.setScalar(1.36);
  g.add(bell);

  // Dark walnut pedestal base (stays flush & motionless on counter top)
  const walnutBase = makeCyl(0.086, 0.098, 0.024, M.woodDark, 18, 0, 0.012, 0);
  walnutBase.castShadow = true;
  bell.add(walnutBase);
  // Stepped brass collar ring
  bell.add(makeCyl(0.072, 0.08, 0.016, M.brass, 20, 0, 0.032, 0));
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 8, 24), M.brassBright);
  rimTorus.rotation.x = Math.PI / 2;
  rimTorus.position.y = 0.04;
  bell.add(rimTorus);

  // Vibrating dome assembly pivoted ABOVE the brass ring so it never dips into the wood counter
  const bellDomeGroup = new THREE.Group();
  bellDomeGroup.name = 'Bell vibrating dome';
  bellDomeGroup.position.set(0, 0.042, 0);
  bell.add(bellDomeGroup);

  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xf4c85d,
    roughness: 0.18,
    metalness: 0.92,
    emissive: 0x3b2406,
    emissiveIntensity: 0.22,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.072, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), domeMat);
  dome.scale.set(1, 0.96, 1);
  dome.castShadow = true;
  bellDomeGroup.add(dome);

  // Top brass plunger stem & button (presses down on ring!)
  const bellPlunger = new THREE.Group();
  bellPlunger.name = 'Bell plunger';
  bellPlunger.add(makeCyl(0.014, 0.016, 0.028, M.brass, 12, 0, 0.076, 0));
  bellPlunger.add(makeEllipsoid(M.brassBright, new THREE.Vector3(0, 0.096, 0), 0.026, 0.011, 0.026, 14));
  bellDomeGroup.add(bellPlunger);
  bell.userData.bellDomeGroup = bellDomeGroup;
  bell.userData.bellPlunger = bellPlunger;

  // Tiny decorative wooden-handled handbell resting flat beside the pedestal
  const miniBell = new THREE.Group();
  miniBell.position.set(-0.118, 0.002, -0.02);
  miniBell.rotation.z = 0.22;
  miniBell.add(makeCyl(0.01, 0.012, 0.055, M.woodDark, 8, 0, 0.048, 0));
  miniBell.add(makeCyl(0.014, 0.028, 0.036, domeMat, 12, 0, 0.018, 0));
  bell.add(miniBell);

  // Expanding golden soundwave ring triggered when ringing the bell
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xffe07d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const bellWaveRing = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.105, 36), waveMat);
  bellWaveRing.name = 'Bell soundwave ring';
  bellWaveRing.rotation.x = -Math.PI / 2;
  bellWaveRing.position.set(0, 0.095, 0);
  bellWaveRing.visible = false;
  bell.add(bellWaveRing);

  // Short-range warm accent fill so the brass dome gleams even under the porch eaves
  const bellLight = new THREE.PointLight(0xffdca0, 2.8, 1.9, 2);
  bellLight.position.set(0.18, cy + 0.36, cz + 0.42);
  g.add(bellLight);

  addBox(g, 0.25, 0.018, 0.2, M.paperNote, 0.24, cy + 0.088, cz - 0.14).rotation.y = 0.21;
  addBox(g, 0.2, 0.016, 0.17, M.paperNote, 0.23, cy + 0.107, cz - 0.13).rotation.y = 0.06;
  // Counter lantern seated cleanly with brass pedestal base flush on counter top
  const counterLantern = buildLantern(M, { size: 0.155, cord: 0 });
  counterLantern.position.set(0.5, cy + 0.185, cz - 0.02);
  const cBase = makeCyl(0.065, 0.078, 0.026, M.brass, 12, 0.5, cy + 0.092, cz - 0.02);
  g.add(cBase, counterLantern);

  // STABLE sign
  const sign = new THREE.Group();
  sign.name = 'STABLE wooden sign';
  sign.position.set(0, 1.93, zFront + 0.58);
  g.add(sign);
  addBox(sign, 1.46, 0.47, 0.095, M.woodDark);
  addBox(sign, 1.5, 0.06, 0.115, M.woodWarm, 0, 0.24, 0.01);
  addBox(sign, 1.5, 0.06, 0.115, M.woodWarm, 0, -0.24, 0.01);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.422), M.stableSign);
  signFace.position.z = 0.054;
  sign.add(signFace);
  sign.rotation.x = 0.035;
  for (const s of [-1, 1]) {
    sign.add(makeTaperedRod(new THREE.Vector3(s * 0.52, 0.24, 0), new THREE.Vector3(s * 0.68, 0.36, 0.16), 0.018, 0.018, M.rope, 6));
    sign.add(makeTaperedRod(new THREE.Vector3(s * 0.68, 0.36, 0.16), new THREE.Vector3(s * 0.86, 0.42, 0.27), 0.018, 0.018, M.rope, 6));
    sign.add(makeTaperedRod(new THREE.Vector3(s * 0.53, 0.12, -0.055), new THREE.Vector3(s * 0.56, 0.21, -0.2), 0.025, 0.025, M.woodDark, 7));
  }

  const lx = 0.68;
  const ly = y0 + 1.72;
  const lz = zFront + 0.29;
  const lL = buildLantern(M, { size: 0.21, cord: 0.22 });
  lL.position.set(-lx, ly, lz);
  g.add(lL);
  const lR = buildLantern(M, { size: 0.21, cord: 0.22 });
  lR.position.set(lx, ly, lz);
  g.add(lR);

  bundle.warmAnchors.push({ local: new THREE.Vector3(0, y0 + 1.45, zFront - 0.35), intensity: 20, distance: 4.6, color: 16756306 });
  bundle.warmAnchors.push({ local: new THREE.Vector3(-lx, ly - 0.03, lz + 0.05), intensity: 8, distance: 2.8, color: 16758622 });
  bundle.warmAnchors.push({ local: new THREE.Vector3(lx, ly - 0.03, lz + 0.05), intensity: 8, distance: 2.8, color: 16758622 });
  addGlowSprite(g, new THREE.Vector3(0, y0 + 1.05, zFront - 0.25), 1.65, 0xffd6ac, 0.24);
  bundle.anchors.entrance = new THREE.Vector3(0, 1.97, zFront + 0.6);
  bundle.anchors.counter = new THREE.Vector3(0, cy + 0.12, zFront + 0.25);
  bundle.anchors.arch = new THREE.Vector3(0, archY + 0.36, zFront + 0.15);

  tagInteractive(g, 'entrance');
  tagInteractive(bell, 'bell');
  return { group: g, bell, bellWaveRing, bellLight };
}

function buildTower(parent: THREE.Group, M: MaterialBank, apexY: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Scaffolded timber tower under the horse head';
  parent.add(g);
  const add = <T extends THREE.Object3D>(o: T): T => (g.add(o), o);

  add(makeCyl(0.64, 0.74, 0.32, M.clothGold, 12, 0, apexY + 0.12, 0));
  addTorus(g, 0.68, 0.065, M.woodDark, 0, apexY + 0.27, 0, Math.PI / 2, 0, 7, 36);
  addTorus(g, 0.67, 0.026, M.rope, 0, apexY + 0.02, 0, Math.PI / 2, 0, 5, 36);
  add(makeCyl(0.6, 0.66, 0.68, M.clothTan, 12, 0, 4.02, 0));

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + 0.08;
    const p = polarPos(0.685, a, 4.02);
    const pole = makeCyl(0.044, 0.058, 0.82, i % 3 === 0 ? M.woodWarm : M.bark, 7, p.x, p.y, p.z);
    pole.rotation.z = Math.sin(a) * -0.03;
    pole.rotation.x = Math.cos(a) * 0.03;
    add(pole);
    add(makeCyl(0.07, 0.07, 0.035, M.brass, 7, p.x, 4.44, p.z));
  }
  addTorus(g, 0.71, 0.068, M.clothRed, 0, 3.88, 0, Math.PI / 2, 0, 7, 36);
  addTorus(g, 0.7, 0.072, M.clothTeal, 0, 4.22, 0, Math.PI / 2, 0, 7, 36);
  addTorus(g, 0.69, 0.03, M.rope, 0, 4.36, 0, Math.PI / 2, 0, 5, 36);
  add(makeCyl(0.89, 0.82, 0.075, M.woodWarm, 12, 0, 4.41, 0));
  for (const [y, ry] of [[4.06, 0.25], [4.53, -0.32], [4.95, 0.16]]) {
    addBox(g, 1.12 - (y - 4) * 0.25, 0.085, 0.105, M.woodDark, 0, y, 0).rotation.y = ry;
  }

  const rng = createRng(481);
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const y = 3.94 + rng() * 0.4;
    add(makeTaperedRod(polarPos(0.73, a, y), polarPos(0.95 + rng() * 0.14, a + (rng() - 0.5) * 0.3, y + (rng() - 0.4) * 0.15), 0.029, 0.008, i % 3 ? M.hSculptStraw : M.clothRed, 5));
  }

  add(makeCyl(0.41, 0.48, 0.64, M.clothOchre, 10, 0, 4.8, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.14;
    add(makeTaperedRod(polarPos(0.5, a, 4.48), polarPos(0.4, a, 5.12), 0.055, 0.042, i % 2 ? M.woodWarm : M.bark, 7));
    add(makeTaperedRod(polarPos(0.5, a, 4.75), polarPos(0.43, a + 0.4, 5.04), 0.022, 0.022, M.rope, 5));
    add(makeTaperedRod(polarPos(0.5, a + 0.4, 4.75), polarPos(0.45, a, 5.04), 0.022, 0.022, M.rope, 5));
  }
  addTorus(g, 0.585, 0.05, M.clothTeal, 0, 4.53, 0, Math.PI / 2, 0, 7, 32);
  addTorus(g, 0.48, 0.066, M.clothCream, 0, 4.81, 0, Math.PI / 2, 0, 7, 30);
  addTorus(g, 0.445, 0.055, M.clothRed, 0, 5.06, 0, Math.PI / 2, 0, 7, 28);
  for (const [a, mat, h] of [[0.36, M.clothRed, 0.42], [-0.42, M.clothCream, 0.36], [1.04, M.clothTeal, 0.4], [2.6, M.clothCream, 0.3]] as Array<[number, THREE.Material, number]>) {
    const p = polarPos(0.54, a, 4.52);
    const f = addBox(g, 0.055, h, 0.025, mat, p.x, p.y - h / 2, p.z);
    f.rotation.y = a;
    f.rotation.z = 0.13;
  }
  add(makeCyl(0.245, 0.31, 0.4, M.woodDark, 10, 0, 5.3, 0));
  for (const y of [5.2, 5.4, 5.58]) addTorus(g, 0.285, 0.038, y === 5.4 ? M.clothCream : M.rope, 0, y, 0, Math.PI / 2, 0, 6, 24);
  add(makeCyl(0.43, 0.37, 0.095, M.woodWarm, 12, 0, 5.56, 0));
  add(makeCyl(0.34, 0.4, 0.075, M.brass, 12, 0, 5.64, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    add(makeCyl(0.03, 0.03, 0.08, M.woodDark, 6, Math.sin(a) * 0.37, 5.68, Math.cos(a) * 0.37));
  }
  add(makeCyl(0.23, 0.28, 0.25, M.woodDark, 9, 0, 5.81, 0));
  addTorus(g, 0.27, 0.035, M.clothRed, 0, 5.89, 0, Math.PI / 2, 0, 6, 24);

  const ladder = new THREE.Group();
  ladder.name = 'Tower ladder';
  g.add(ladder);
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const y = 3.82 + i * 0.19;
      const z = y < 4.42 ? 0.72 : y < 5.08 ? 0.51 + (5.1 - y) * 0.03 : 0.32;
      pts.push(new THREE.Vector3(s * 0.125, y, z + 0.055));
    }
    ladder.add(makeTube(pts, 0.022, M.woodWarm, { segments: 22, radial: 5 }));
  }
  for (let i = 1; i < 10; i++) {
    const y = 3.82 + i * 0.19;
    const z = y < 4.42 ? 0.72 : y < 5.08 ? 0.51 + (5.1 - y) * 0.03 : 0.32;
    addBox(ladder, 0.26, 0.034, 0.04, i % 2 ? M.woodLight : M.woodWarm, 0, y, z + 0.065);
  }
  tagInteractive(g, 'head');
  return g;
}

function buildGiantHorseHead(M: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Giant patchwork horse-head sculpture';
  const add = <T extends THREE.Object3D>(o: T): T => (g.add(o), o);

  add(makeEllipsoid(M.hSculptTan, new THREE.Vector3(0, 0, 0), 0.51, 0.435, 0.385, 22));
  add(makeEllipsoid(M.hSculptGold, new THREE.Vector3(-0.18, 0.095, 0), 0.395, 0.32, 0.345, 20));
  add(makeEllipsoid(M.hSculptCream, new THREE.Vector3(-0.61, -0.085, 0), 0.5, 0.252, 0.29, 20)).rotation.z = -0.09;
  add(makeEllipsoid(M.hSculptGold, new THREE.Vector3(-0.56, -0.015, 0), 0.36, 0.16, 0.265, 18));
  add(makeEllipsoid(M.hSculptTeal, new THREE.Vector3(-0.93, -0.225, 0), 0.23, 0.19, 0.265, 20));
  add(makeEllipsoid(M.hSculptCream, new THREE.Vector3(-1.01, -0.31, 0), 0.19, 0.105, 0.235, 18));
  add(makeEllipsoid(M.hSculptCream, new THREE.Vector3(-0.65, -0.425, 0.03), 0.42, 0.108, 0.225, 18)).rotation.z = 0.03;
  add(makeEllipsoid(M.hSculptGold, new THREE.Vector3(-1.12, -0.245, 0), 0.092, 0.122, 0.16, 16));
  add(makeEllipsoid(M.hSculptDark, new THREE.Vector3(-1.1, -0.205, 0.075), 0.035, 0.028, 0.018, 8));
  add(makeEllipsoid(M.hSculptDark, new THREE.Vector3(-1.1, -0.205, -0.075), 0.035, 0.028, 0.018, 8));
  addBox(g, 0.35, 0.032, 0.215, M.hSculptDark, -0.85, -0.365, 0).rotation.z = 0.035;
  add(makeEllipsoid(M.hSculptPink, new THREE.Vector3(-1.055, -0.375, 0), 0.08, 0.05, 0.155, 12));
  addTorus(g, 0.24, 0.025, M.rope, -0.77, -0.17, 0, 0, Math.PI / 2, 6, 24).scale.set(1, 0.82, 1.04);
  addTorus(g, 0.33, 0.025, M.rope, -0.2, -0.31, 0, 0, Math.PI / 2, 6, 24).scale.set(1, 0.88, 1.04);

  for (const s of [-1, 1]) {
    add(makeEllipsoid(M.hSculptWhite, new THREE.Vector3(-0.235, 0.12, s * 0.346), 0.135, 0.112, 0.032, 16));
    add(makeEllipsoid(M.hSculptPupil, new THREE.Vector3(-0.265, 0.11, s * 0.378), 0.06, 0.072, 0.018, 14));
    add(makeEllipsoid(M.hSculptWhite, new THREE.Vector3(-0.287, 0.141, s * 0.394), 0.018, 0.022, 0.009, 8));
    add(makeTaperedRod(new THREE.Vector3(-0.405, 0.245, s * 0.315), new THREE.Vector3(-0.115, 0.225, s * 0.338), 0.026, 0.021, M.hSculptDark, 7));
    add(makeTaperedRod(new THREE.Vector3(-0.4, 0.252, s * 0.318), new THREE.Vector3(-0.12, 0.234, s * 0.343), 0.012, 0.009, M.hSculptCream, 5));
    add(makeEllipsoid(M.hSculptTeal, new THREE.Vector3(-0.015, -0.045, s * 0.344), 0.205, 0.205, 0.038, 16)).rotation.z = 0.15;
    add(makeEllipsoid(M.hSculptCream, new THREE.Vector3(-0.305, -0.205, s * 0.315), 0.105, 0.135, 0.028, 14)).rotation.z = 0.48;
    add(makeEllipsoid(M.hSculptRed, new THREE.Vector3(-0.02, -0.05, s * 0.372), 0.064, 0.068, 0.02, 10));
    for (let k = -1; k <= 1; k++) addBox(g, 0.014, 0.055, 0.014, M.hSculptCream, 0.14 + k * 0.035, 0.265, s * 0.31).rotation.z = 0.2 + k * 0.1;
  }
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.118, 0.45, 8), M.hSculptGold);
    ear.position.set(0.175, 0.675, s * 0.225);
    ear.rotation.z = 0.24;
    ear.rotation.x = -s * 0.23;
    ear.castShadow = true;
    add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.31, 7), s > 0 ? M.hSculptTeal : M.hSculptRed);
    inner.position.set(0.199, 0.655, s * 0.252);
    inner.rotation.z = 0.24;
    inner.rotation.x = -s * 0.23;
    add(inner);
  }
  add(makeEllipsoid(M.hSculptRed, new THREE.Vector3(0.04, 0.425, 0), 0.405, 0.115, 0.345, 20)).rotation.z = 0.035;
  addTorus(g, 0.365, 0.03, M.hSculptGold, 0.04, 0.408, 0, Math.PI / 2, 0, 7, 32).scale.set(1.1, 1, 0.95);
  addBox(g, 0.31, 0.1, 0.035, M.hSculptRed, 0.355, 0.31, 0).rotation.z = -0.52;
  addBox(g, 0.31, 0.035, 0.04, M.hSculptCream, 0.365, 0.27, 0).rotation.z = -0.52;
  add(makeEllipsoid(M.brassBright, new THREE.Vector3(0.04, 0.552, 0), 0.064, 0.078, 0.064, 12));
  add(makeCyl(0.022, 0.032, 0.1, M.brass, 8, 0.04, 0.63, 0));
  add(makeEllipsoid(M.brassBright, new THREE.Vector3(0.04, 0.69, 0), 0.043, 0.052, 0.043, 10));

  const maneMats = [M.hSculptStraw, M.hSculptCream, M.hSculptGold, M.hSculptRed, M.hSculptStraw, M.hSculptPink, M.hSculptStraw, M.hSculptTeal];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 7; c++) {
      const dz = (c - 3) * 0.105 + (r % 2 ? 0.035 : -0.02);
      const p0 = new THREE.Vector3(0.13 + r * 0.105, 0.245 + r * 0.07, dz);
      const p1 = new THREE.Vector3(0.94 + r * 0.27 + (c % 2) * 0.14, 0.42 + r * 0.165 + 0.075 * Math.sin(c * 1.8 + r), dz * 1.25 + 0.035 * Math.sin(c + r));
      add(makeTaperedRod(p0, p1, 0.062, 0.012, maneMats[(c + r * 2) % maneMats.length], 5));
    }
  }
  for (let i = 0; i < 5; i++) {
    const dz = (i - 2) * 0.07;
    add(makeTaperedRod(new THREE.Vector3(0.02, 0.43, dz * 0.5), new THREE.Vector3(-0.22 - 0.04 * Math.sin(i), 0.535 + 0.03 * (i % 2), dz * 1.6), 0.036, 0.008, i % 2 ? M.hSculptStraw : M.hSculptGold, 5));
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      add(makeTaperedRod(new THREE.Vector3(-0.42 - i * 0.06, -0.34 - (i % 2) * 0.025, s * 0.225), new THREE.Vector3(-0.58 - i * 0.11, -0.6 - (i % 3) * 0.06, s * (0.3 + i * 0.025)), 0.034, 0.007, i % 2 ? M.hSculptCream : M.hSculptStraw, 5));
    }
  }
  add(makeCyl(0.29, 0.39, 0.25, M.hSculptGold, 12, 0.1, -0.47, 0));
  addTorus(g, 0.32, 0.045, M.hSculptTeal, 0.1, -0.43, 0, Math.PI / 2, 0, 6, 24);
  tagInteractive(g, 'head');
  return g;
}

function buildSupplyCampAndWagon(parent: THREE.Group, M: MaterialBank) {
  const g = new THREE.Group();
  g.name = 'Stable supply awning, cooking fire and covered wagon';
  g.position.set(.85, 0, .25);
  parent.add(g);

  addBox(g, 2.08, 0.13, 1.95, M.woodPlankWarm, 3.28, 0.065, 1.3);
  for (const z of [0.4, 1.28, 2.24]) addBox(g, 2.08, 0.04, 0.055, M.woodDark, 3.28, 0.135, z);

  const posts: Array<[number, number, number]> = [[2.32, 0.48, 2.12], [4.22, 0.48, 2.12], [2.32, 2.04, 1.76], [4.22, 2.04, 1.76]];
  for (const [x, z, h] of posts) {
    g.add(makeCyl(0.062, 0.082, h, M.woodWarm, 8, x, 0.06 + h / 2, z));
    g.add(makeCyl(0.1, 0.11, 0.08, M.stoneLight, 9, x, 0.1, z));
  }
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r = 0.055) => g.add(makeTaperedRod(a, b, r, r, M.woodDark, 7));
  rod(new THREE.Vector3(2.26, 2.17, 0.46), new THREE.Vector3(4.28, 2.17, 0.46));
  rod(new THREE.Vector3(2.26, 1.8, 2.07), new THREE.Vector3(4.28, 1.8, 2.07));
  for (const x of [2.3, 4.24]) rod(new THREE.Vector3(x, 2.17, 0.46), new THREE.Vector3(x, 1.8, 2.07));
  for (const [x, z, h] of posts) rod(new THREE.Vector3(x, h * 0.72, z + (z > 1 ? -0.26 : 0.28)), new THREE.Vector3(x, h - 0.08, z + (z > 1 ? -0.02 : 0.33)), 0.032);

  // Sloped striped awning
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const sx = 10;
  const sz = 10;
  for (let j = 0; j <= sz; j++) {
    for (let i = 0; i <= sx; i++) {
      const u = i / sx;
      const v = j / sz;
      const x = 2.2 + u * 2.1;
      const z = 0.38 + v * 1.82;
      const y = 2.25 - v * 0.4 - 0.075 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) + 0.035 * Math.sin(u * Math.PI * 3);
      pos.push(x, y, z);
      uv.push(u * 1.25, v * 1.05);
    }
  }
  for (let j = 0; j < sz; j++) {
    for (let i = 0; i < sx; i++) {
      const a = j * (sx + 1) + i;
      const b = a + 1;
      const c = a + sx + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const awningGeom = new THREE.BufferGeometry();
  awningGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  awningGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  awningGeom.setIndex(idx);
  awningGeom.computeVertexNormals();
  const awningMesh = new THREE.Mesh(awningGeom, M.awningCloth);
  awningMesh.castShadow = true;
  awningMesh.receiveShadow = true;
  g.add(awningMesh);

  for (const x of [2.21, 4.31]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const v = i / 12;
      pts.push(new THREE.Vector3(x, 2.25 - v * 0.4 + 0.015, 0.38 + v * 1.82));
    }
    g.add(makeTube(pts, 0.036, M.woodDark, { segments: 20, radial: 6 }));
  }

  const v1 = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 0.23), M.valanceCloth);
  v1.position.set(3.27, 1.68, 2.205);
  g.add(v1);
  const v2 = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.21), M.valanceCloth);
  v2.position.set(4.31, 1.65, 1.3);
  v2.rotation.y = Math.PI / 2;
  g.add(v2);

  addBox(g, 1.36, 0.075, 0.44, M.woodPlank, 3.37, 1, 0.79);
  for (const x of [2.78, 3.95]) addBox(g, 0.085, 0.85, 0.085, M.woodDark, x, 0.58, 0.77);
  addBox(g, 1.22, 0.06, 0.06, M.woodDark, 3.37, 0.59, 0.79);
  for (let i = 0; i < 4; i++) addBox(g, 0.29, 0.07, 0.25, i % 2 ? M.clothTeal : M.clothCream, 2.9 + i * 0.3, 1.075 + (i % 2) * 0.07, 0.82).rotation.y = (i - 1.5) * 0.07;

  // Supply crates seated flush on wood deck (y = 0.13) with clean stacking (zero floating/clipping!)
  const crates: Array<[number, number, number, number]> = [
    [2.64, 0.13, 0.96, 0.42],
    [3.12, 0.13, 0.96, 0.32],
    [2.66, 0.55, 0.96, 0.25], // stacked precisely on top of 0.42 crate (0.13 + 0.42 = 0.55)
    [3.04, 0.13, 1.54, 0.32],
  ];
  for (const [x, y, z, s] of crates) {
    addBox(g, s, s, s, M.woodLight, x, y + s / 2, z);
    addBox(g, s + 0.025, 0.036, s + 0.025, M.woodDark, x, y + s * 0.28, z);
    addBox(g, s + 0.025, 0.036, s + 0.025, M.woodDark, x, y + s * 0.72, z);
  }
  const lA = buildLantern(M, { size: 0.23, cord: 0.22 });
  lA.position.set(4.08, 1.53, 2.13);
  g.add(lA);
  const lB = buildLantern(M, { size: 0.17, cord: 0.16 });
  lB.position.set(2.55, 1.56, 2.13);
  g.add(lB);
  const lC = buildLantern(M, { size: 0.19, cord: 0.28 });
  lC.position.set(3.2, 1.45, 2.13);
  g.add(lC);

  // Cooking fire + pot
  const fire = new THREE.Group();
  fire.name = 'Cooking fire with hanging pot';
  fire.position.set(1.45, .02, 3.66);
  g.add(fire);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    buildBoulder(fire, i % 2 ? M.rock : M.rockDark, Math.cos(a) * 0.37, 0, Math.sin(a) * 0.37, 0.075 + (i % 2) * 0.02, 80 + i);
  }
  const campfire = buildCampfire(fire, M);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.3;
    fire.add(makeTaperedRod(new THREE.Vector3(Math.cos(a) * 0.49, 0.015, Math.sin(a) * 0.49), new THREE.Vector3(0, 1.38, 0), 0.027, 0.022, M.woodDark, 6));
  }
  fire.add(makeCyl(0.07, 0.09, 0.1, M.ironDark, 8, 0, 1.38, 0));
  fire.add(makeCyl(0.016, 0.016, 0.35, M.ironDark, 6, 0, 1.24, 0));

  const pot = new THREE.Group();
  pot.name = 'Hanging cooking pot';
  pot.position.y = 0.82;
  fire.add(pot);
  const bowlMat = M.ironDark.clone();
  bowlMat.side = THREE.DoubleSide;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bowlMat);
  bowl.castShadow = true;
  pot.add(bowl);
  addTorus(pot, 0.25, 0.028, M.brass, 0, 0.015, 0, Math.PI / 2, 0, 7, 22);
  const broth = new THREE.Mesh(new THREE.CircleGeometry(0.22, 22), M.brothMat);
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = -0.015;
  pot.add(broth);
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 5, 14, Math.PI), M.ironDark);
    handle.position.set(s * 0.26, 0.01, 0);
    handle.rotation.y = s * 0.1;
    handle.rotation.z = (s * Math.PI) / 2;
    pot.add(handle);
  }
  pot.add(makeCyl(0.012, 0.012, 0.24, M.ironDark, 6, 0, 0.25, 0));

  tagInteractive(fire, 'camp');

  // Redesigned Covered Supply Wagon (zero floating parts, zero wheel/lantern clipping, clear wheel tagging!)
  const wagon = new THREE.Group();
  wagon.name = 'Covered supply wagon';
  wagon.position.set(4.92, 0.0, 1.05);
  wagon.rotation.y = -0.18;
  g.add(wagon);

  const rearAxleX = -0.44;
  const frontAxleX = 0.42;
  const rearR = 0.3;
  const frontR = 0.23;
  const bedY = 0.56;

  // Front & rear iron axles + spoked wooden wheels (explicitly tagged `isWagonWheel`!)
  for (const [ax, r] of [[rearAxleX, rearR], [frontAxleX, frontR]] as const) {
    const axle = makeCyl(0.028, 0.028, 0.88, M.ironDark, 8, ax, r, 0);
    axle.rotation.x = Math.PI / 2;
    wagon.add(axle);

    for (const s of [-1, 1]) {
      const wheel = buildWheel(M, r, 0.05);
      wheel.name = `Wagon wheel ${ax < 0 ? 'rear' : 'front'} ${s < 0 ? 'L' : 'R'}`;
      wheel.position.set(ax, r, s * 0.42);
      wheel.userData.isWagonWheel = true;
      wagon.add(wheel);
    }

    // Leaf-spring arched suspension blocks connecting axle cleanly up to chassis rails
    for (const s of [-1, 1]) {
      const strutH = bedY - r - 0.04;
      addBox(wagon, 0.08, strutH, 0.06, M.woodDark, ax, r + strutH * 0.5 + 0.02, s * 0.27);
      const spring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 5, 10, Math.PI), M.ironDark);
      spring.rotation.z = Math.PI;
      spring.position.set(ax, r + strutH * 0.65, s * 0.27);
      wagon.add(spring);
    }
  }

  // Longitudinal timber chassis beams under the bed
  for (const s of [-1, 1]) {
    addBox(wagon, 1.38, 0.065, 0.065, M.woodDark, 0, bedY - 0.045, s * 0.27);
  }

  // Plank wagon bed
  addBox(wagon, 1.36, 0.08, 0.72, M.woodPlank, 0, bedY + 0.02, 0);

  // Slatted wooden side rails (z = ±0.34, top at y = 0.86) + corner posts + end panels
  for (const s of [-1, 1]) {
    addBox(wagon, 1.34, 0.05, 0.045, M.woodWarm, 0, bedY + 0.14, s * 0.335);
    addBox(wagon, 1.38, 0.045, 0.058, M.woodDark, 0, 0.86, s * 0.335);
    for (const px of [-0.63, -0.32, 0, 0.32, 0.63]) {
      addBox(wagon, 0.045, 0.28, 0.045, M.woodDark, px, bedY + 0.16, s * 0.335);
    }
  }
  // Rear tailgate & front footboard
  addBox(wagon, 0.048, 0.26, 0.71, M.woodWarm, -0.66, bedY + 0.16, 0);
  addBox(wagon, 0.048, 0.24, 0.71, M.woodWarm, 0.66, bedY + 0.15, 0);

  // Elevated driver's bench & angled footrest at front end (+X)
  addBox(wagon, 0.22, 0.045, 0.72, M.woodLight, 0.56, 0.9, 0);
  for (const s of [-1, 1]) {
    addBox(wagon, 0.05, 0.16, 0.05, M.woodDark, 0.56, 0.82, s * 0.27);
  }
  const footRest = addBox(wagon, 0.18, 0.032, 0.68, M.woodPlank, 0.74, bedY + 0.11, 0);
  footRest.rotation.z = 0.25;

  // Dual wooden pulling shafts extending BELOW the front axle, cleanly clearing front wheels (z = ±0.20 < wheel z ±0.42)
  for (const s of [-1, 1]) {
    wagon.add(makeTaperedRod(new THREE.Vector3(frontAxleX + 0.06, frontR + 0.06, s * 0.19), new THREE.Vector3(1.22, frontR + 0.16, s * 0.21), 0.025, 0.019, M.woodDark, 6));
  }
  addBox(wagon, 0.045, 0.045, 0.44, M.woodDark, 0.76, frontR + 0.085, 0);

  // Bowed canvas cover supported by 5 wooden hoops rooted INSIDE top rail (y = 0.86)
  const coverR = 0.355;
  const coverLen = 0.98;
  const coverCenterX = -0.14;
  const coverBaseY = 0.86;
  const cover = new THREE.Mesh(
    new THREE.CylinderGeometry(coverR, coverR, coverLen, 22, 1, true, -Math.PI / 2, Math.PI),
    M.canvasCover
  );
  cover.rotation.z = Math.PI / 2;
  cover.position.set(coverCenterX, coverBaseY, 0);
  cover.castShadow = true;
  wagon.add(cover);

  for (const hx of [-0.61, -0.375, -0.14, 0.095, 0.33]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(coverR + 0.008, 0.02, 6, 22, Math.PI), M.woodWarm);
    hoop.rotation.y = Math.PI / 2;
    hoop.position.set(hx, coverBaseY, 0);
    wagon.add(hoop);
    for (const s of [-1, 1]) {
      const peg = makeCyl(0.016, 0.016, 0.055, M.rope, 6, hx, coverBaseY, s * 0.355);
      peg.rotation.x = Math.PI / 2;
      wagon.add(peg);
    }
  }

  // Neatly tucked cargo strictly INSIDE the wagon bed (no clipping through walls or cover!)
  const cargoY = bedY + 0.06;
  addBox(wagon, 0.32, 0.28, 0.36, M.woodLight, -0.36, cargoY + 0.14, -0.06);
  addBox(wagon, 0.34, 0.032, 0.38, M.woodDark, -0.36, cargoY + 0.28, -0.06);
  addBox(wagon, 0.24, 0.21, 0.26, M.woodWarm, 0.04, cargoY + 0.105, -0.12);
  const wRoll = makeCyl(0.082, 0.082, 0.38, M.blanket, 12, -0.06, cargoY + 0.085, 0.16);
  wRoll.rotation.z = Math.PI / 2;
  wagon.add(wRoll);
  const wSack = makeEllipsoid(M.clothTan, new THREE.Vector3(0.24, cargoY + 0.12, 0.08), 0.13, 0.12, 0.14, 10);
  wagon.add(wSack);

  // Wrought-iron L-bracket lantern hanger on front-right post + gentle swinging lantern (NEVER spins like a wheel!)
  const bracketBase = new THREE.Vector3(0.63, 0.86, 0.335);
  wagon.add(makeTaperedRod(bracketBase, new THREE.Vector3(0.66, 1.38, 0.335), 0.016, 0.014, M.ironDark, 6));
  wagon.add(makeTaperedRod(new THREE.Vector3(0.66, 1.38, 0.335), new THREE.Vector3(0.82, 1.36, 0.335), 0.014, 0.012, M.ironDark, 6));
  const wLanternPivot = new THREE.Group();
  wLanternPivot.name = 'Wagon hanging lantern';
  wLanternPivot.position.set(0.81, 1.35, 0.335);
  wLanternPivot.userData.isWagonLantern = true;
  const wLantern = buildLantern(M, { size: 0.165, cord: 0.1 });
  wLantern.position.set(0, -0.16, 0);
  wLanternPivot.add(wLantern);
  wagon.add(wLanternPivot);
  tagInteractive(wagon, 'wagon');

  const sack = makeEllipsoid(M.blanket, new THREE.Vector3(4.1, 0.18, 0.6), 0.25, 0.2, 0.2, 12);
  sack.rotation.y = 0.5;
  g.add(sack);

  // Small traveller wrap-tent (removed stray floating vertical pole that clipped the flap)
  const mini = new THREE.Group();
  mini.name = 'Small traveller wrap-tent';
  mini.position.set(3.15, 0.01, -0.58);
  mini.rotation.y = 0.34;
  g.add(mini);
  for (const s of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.86, 4, 3), M.clothTan);
    const pos2 = flap.geometry.attributes.position;
    for (let k = 0; k < pos2.count; k++) pos2.setZ(k, Math.sin(pos2.getX(k) * 11) * 0.035);
    flap.rotation.x = s > 0 ? -1 : Math.PI + 1;
    flap.position.set(0, 0.32, s * 0.24);
    flap.castShadow = true;
    mini.add(flap);
  }
  mini.add(makeTaperedRod(new THREE.Vector3(-0.53, 0.02, 0), new THREE.Vector3(-0.53, 0.82, 0), 0.032, 0.026, M.woodDark, 6));
  mini.add(makeTaperedRod(new THREE.Vector3(0.53, 0.02, 0), new THREE.Vector3(0.53, 0.82, 0), 0.032, 0.026, M.woodDark, 6));
  mini.add(makeTaperedRod(new THREE.Vector3(-0.6, 0.81, 0), new THREE.Vector3(0.6, 0.81, 0), 0.034, 0.034, M.woodDark, 6));

  // Trail signpost
  const post = new THREE.Group();
  post.name = 'Wooden trail signpost';
  post.position.set(-1.55, 0.01, 2.96);
  post.rotation.y = -0.12;
  g.add(post);
  post.add(makeCyl(0.055, 0.075, 1.54, M.woodDark, 8, 0, 0.77, 0));
  post.add(makeEllipsoid(M.brass, new THREE.Vector3(0, 1.58, 0), 0.08, 0.065, 0.08, 10));
  const arm = new THREE.Group();
  arm.position.set(0.29, 1.28, 0.04);
  arm.rotation.z = 0.04;
  post.add(arm);
  addBox(arm, 0.77, 0.22, 0.055, M.stablePaleWood);
  addBox(arm, 0.72, 0.028, 0.064, M.woodDark, 0, 0.095, 0);
  addBox(arm, 0.72, 0.028, 0.064, M.woodDark, 0, -0.095, 0);
  for (let i = 0; i < 3; i++) addBox(arm, 0.14, 0.018, 0.02, M.ink, (i - 1) * 0.18, 0, 0.036);
  const cross = new THREE.Group();
  cross.position.set(0, 1.05, 0.2);
  cross.rotation.z = 0.04;
  post.add(cross);
  addBox(cross, 0.4, 0.085, 0.03, M.hSculptCream);
  addBox(cross, 0.4, 0.085, 0.03, M.hSculptCream).rotation.z = Math.PI / 2;

  return { group: g, fire, pot, wagon, campfire };
}

export function buildStableScene(
  scene: THREE.Scene,
  M: MaterialBank,
  state: DioramaState
): { bundle: StableBundle; groundY: number } {
  const islandTopY = 0.44;
  const origin = screenToWorld(704, 646, islandTopY);

  const root = new THREE.Group();
  root.name = 'Dueling Peaks Stable inspired in-game reconstruction';
  root.position.copy(origin);
  root.rotation.y = Math.atan2(CAM_DIR.x, CAM_DIR.z);
  scene.add(root);

  const frontDir = new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
  const bundle: StableBundle = {
    group: root,
    frontDir,
    head: null as any,
    horse: null as any,
    horse2: null as any,
    hitch: null as any,
    trees: [],
    oakHandles: [],
    garden: null,
    flowers: new THREE.Group(),
    anchors: {},
    warmAnchors: [],
    campfire: null as any,
    potGroup: null as any,
    wagonGroup: null as any,
    bellGroup: null,
    bellWaveRing: null,
    bellLight: null,
  };

  const wallR = 1.97;
  const daisTop = 0.275;
  const eaveTop = 2.33;
  const eaveR = 2.68;
  const eaveY = 2.13;
  const apexR = 0.56;
  const apexY = 3.58;

  batchRigid(buildDais(root, M));
  batchRigid(buildTentWalls(root, M, wallR, daisTop, eaveTop));
  const entrance = buildEntrance(root, M, wallR, daisTop, bundle);
  batchRigid(entrance.group, [entrance.bell, entrance.bellWaveRing]);
  bundle.bellGroup = entrance.bell;
  bundle.bellWaveRing = entrance.bellWaveRing;
  bundle.bellLight = entrance.bellLight;
  batchRigid(buildRoof(root, M, { eaveR, eaveY, apexR, apexY }));
  buildValance(root, M, { eaveR, eaveY });
  buildHornPost(root, -1, M);
  buildHornPost(root, 1, M);
  batchRigid(buildTower(root, M, apexY));

  const head = buildGiantHorseHead(M);
  batchRigid(head);
  head.position.set(0.14, 6.42, 0.06);
  root.add(head);
  bundle.head = head;

  const campRes = buildSupplyCampAndWagon(root, M);
  batchRigid(campRes.group, [campRes.fire, campRes.wagon]);
  batchRigid(campRes.wagon, campRes.wagon.children.filter(c => c.userData.isWagonWheel || c.userData.isWagonLantern));
  bundle.campfire = campRes.campfire;
  bundle.potGroup = campRes.pot;
  bundle.wagonGroup = campRes.wagon;

  // Front porch pots, coiled rope & miniature sign
  for (let i = 0; i < 3; i++) root.add(makeCyl(0.075 - i * 0.01, 0.095 - i * 0.01, 0.15 + i * 0.025, i % 2 ? M.terracotta : M.clothOchre, 10, -1.2 - i * 0.17, 0.345 + i * 0.012, 1.85 + i * 0.07));
  for (let i = 0; i < 4; i++) addTorus(root, 0.095 - i * 0.012, 0.015, M.rope, 1.13, 0.283 + i * 0.02, 1.9, Math.PI / 2, 0, 5, 16);
  const miniSign = new THREE.Group();
  miniSign.position.set(0.82, 1.48, 1.92);
  miniSign.rotation.y = 0.34;
  root.add(miniSign);
  addBox(miniSign, 0.24, 0.31, 0.035, M.woodDark);
  const msFace = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.29), M.stableSign);
  msFace.position.z = 0.022;
  miniSign.add(msFace);

  const pennantMats = [M.clothRed, M.clothCream, M.clothTeal, M.clothGold, M.clothPink, M.clothOchre];
  buildPennantString(root, new THREE.Vector3(0.44, 5.16, 0.1), polarPos(2.51, Math.PI * 0.3, 2.36), 9, pennantMats, M.rope, state, 0.28, 0.17, 0.25);
  buildPennantString(root, new THREE.Vector3(-0.43, 4.83, 0.12), polarPos(2.52, -Math.PI * 0.33, 2.34), 7, pennantMats, M.rope, state, 0.25, 0.15, 0.23);

  for (const [a, y, h, mat] of [[0.35, 4.52, 0.5, M.clothRed], [-0.38, 4.04, 0.35, M.clothCream], [1.1, 4.86, 0.33, M.clothTeal], [2.5, 4.52, 0.44, M.clothGold]] as Array<[number, number, number, THREE.Material]>) {
    const p = polarPos(y > 4.6 ? 0.55 : 0.72, a, y);
    const f = addBox(root, 0.075, h, 0.025, mat, p.x, y - h / 2, p.z);
    f.rotation.y = a;
    f.rotation.z = 0.11;
  }

  const horse = buildHorse(M);
  horse.scale.setScalar(0.86);
  // Nudge left horse slightly outward so muzzle clears the hitching rail cleanly
  horse.position.set(-3.32, 0.005, 1.84);
  horse.rotation.y = -0.36;
  tagInteractive(horse, 'horse');
  root.add(horse);
  bundle.horse = horse;

  const horse2 = buildHorse(M);
  horse2.scale.setScalar(0.78);
  horse2.position.set(3.62, 0.012, 3.42);
  horse2.rotation.y = 2.42;
  tagInteractive(horse2, 'horse');
  root.add(horse2);
  bundle.horse2 = horse2;

  const hitch = buildHitchingRail(M);
  hitch.position.set(-2.28, 0.01, 2.46);
  hitch.rotation.y = 0.82;
  root.add(hitch);
  bundle.hitch = hitch;

  Object.assign(bundle.anchors, {
    head: new THREE.Vector3(-0.1, 6.45, 0.55),
    tent: new THREE.Vector3(-1.34, 2.43, 1.54),
    rosette: new THREE.Vector3(-1.66, 1.3, 1.28),
    camp: campRes.fire.position.clone().add(campRes.group.position).setY(1.15),
    wagon: new THREE.Vector3(4.93, 0.97, 1.05).add(campRes.group.position),
    horse: new THREE.Vector3(-3.12, 0.93, 2.02),
    horse2: new THREE.Vector3(3.62, 0.8, 3.42),
    tower: new THREE.Vector3(0, 4.4, 0.45),
  });
  bundle.warmAnchors.push(
    { local: new THREE.Vector3(4.09, 1.4, 2.13).add(campRes.group.position), intensity: 7.5, distance: 2.8, color: 16758366 },
    { local: new THREE.Vector3(2.54, 1.42, 2.13).add(campRes.group.position), intensity: 6, distance: 2.6, color: 16758366 },
    { local: new THREE.Vector3(-0.98, 1.5, 1.68), intensity: 6.5, distance: 2.8, color: 16758366 }
  );

  // Curved packed-earth trail
  const right = new THREE.Vector3(frontDir.z, 0, -frontDir.x);
  const trPt = (u: number, v: number, y: number) => origin.clone().addScaledVector(right, u).addScaledVector(frontDir, v).add(new THREE.Vector3(0, y, 0));
  const trailPts = new THREE.CatmullRomCurve3([trPt(-4.15, 3.45, 0), trPt(-3.55, 3.85, 0), trPt(-2.45, 4.25, 0), trPt(-1.1, 3.95, 0), trPt(-0.35, 3.25, 0), trPt(0.12, 2.95, 0)], false, 'catmullrom', 0.5)
    .getPoints(32)
    .map((p) => new THREE.Vector2(p.x, p.z));
  const trail = new THREE.Mesh(makeRibbonGeom(trailPts, 0.62, 1.3), M.dirtPath);
  trail.position.y = 0.464;
  trail.receiveShadow = true;
  (trail.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  scene.add(trail);
  const stepPts = [trPt(-4.6, 3.05, 0.08), trPt(-4.28, 3.28, 0.08), trPt(-3.92, 3.63, 0.08), trPt(-3.6, 4.02, 0.08)];
  stepPts.forEach((p, idx) => {
    const stone = makeCyl(0.28 + (idx % 2) * 0.035, 0.31 + (idx % 2) * 0.035, 0.075, idx % 2 ? M.stoneStep : M.stoneLight, 9, p.x, p.y - 0.045, p.z);
    stone.rotation.y = idx * 0.8;
    stone.scale.z = 0.8;
    scene.add(stone);
  });

  // Keep the right crown clear of the wagon and slightly below the left one.
  root.updateMatrixWorld(true);
  const toWorld = (lx: number, lz: number, ly = 0) => root.localToWorld(new THREE.Vector3(lx, ly, lz));
  const leftOak = buildHeroOakTree(scene, M, toWorld(-4.15, -0.55, 0.025), {
    height: 6.15,
    crownW: 3.35,
    crownH: 2.85,
    seed: 3,
    golden: false,
    withLantern: true,
    withApples: true,
  });
  const rightOak = buildHeroOakTree(scene, M, toWorld(4.78, -2.18, 0.025), {
    height: 5.08,
    crownW: 2.55,
    crownH: 2.2,
    seed: 7,
    golden: true,
    withLantern: false,
    withApples: false,
  });
  bundle.oakHandles = [leftOak, rightOak];
  bundle.trees = [leftOak.group, rightOak.group];

  // Meadow tufts, wildflowers and boulders
  const rng = createRng(2077);
  const garden = new THREE.Group();
  garden.name = 'Meadow tufts, wildflowers and boulders';
  scene.add(garden);
  const ponds: Array<[number, number, number, number]> = [[-5.55, 3, 1.43, 1.19], [5.35, -3.55, 1.12, 0.94]];
  const canPlace = (x: number, z: number, pad = 0) => {
    if (Math.abs(x) > 7.25 - pad || z < -5.2 + pad || z > 4.2 - pad || Math.hypot(x, z) < 2.78 + pad) return false;
    for (const [cx, cz, rx, rz] of ponds) {
      if (((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1.22) return false;
    }
    // Leave the trail, horse pens, cooking area and wagon footprint open.
    if (z > 2.65 && x > -4.65 && x < 0.8) return false;
    if (z > 1.3 && z < 2.9 && x > -4.15 && x < -2.2) return false;
    if (x > 2.85 && x < 6.95 && z > 0.08 && z < 2.8) return false;
    const { camp, horse2 } = bundle.anchors;
    if (Math.hypot(x - camp.x, z - camp.z) < .9 || Math.hypot(x - horse2.x, z - horse2.z) < .85) return false;
    return Math.hypot(x + 4.15, z + 0.55) > 0.7 && Math.hypot(x - 4.78, z + 2.18) > 0.64;
  };

  // Low fans of bent blades, in small pockets with open ground between them.
  const tufts: Array<{ x: number; z: number }> = [];
  for (let tries = 0; tufts.length < 68 && tries < 1000; tries++) {
    const x = randRange(rng, -7.1, 7.1);
    const z = randRange(rng, -5.1, 4.1);
    if (!canPlace(x, z) || tufts.some((p) => Math.hypot(x - p.x, z - p.z) < 0.54)) continue;
    tufts.push({ x, z });
  }
  const blades: number[] = [];
  const shades: number[] = [];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const dx = Math.cos(a), dz = Math.sin(a);
    const r = rng() * 0.135;
    const h = 0.21 - r * 0.6 + rng() * 0.06;
    const at = (t: number, s: number) => {
      const reach = r + t * t * (0.065 + r * 0.5);
      blades.push(dx * reach - dz * s, h * t, dz * reach + dx * s);
      shades.push(0.34 + t * 0.81, 0.45 + t * 0.68, 0.23 + t * 0.53);
    };
    at(0, -0.02); at(0, 0.02); at(0.55, -0.014);
    at(0.55, -0.014); at(0, 0.02); at(0.55, 0.014);
    at(0.55, -0.014); at(0.55, 0.014); at(1, 0);
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  bladeGeo.computeVertexNormals();
  M.grassBlade.vertexColors = true;
  M.grassBlade.side = THREE.DoubleSide;
  const grasses = new THREE.InstancedMesh(bladeGeo, M.grassBlade, tufts.length);
  grasses.name = 'Meadow grass';
  grasses.receiveShadow = true;
  const dummy = new THREE.Object3D();
  tufts.forEach(({ x, z }, i) => {
    dummy.position.copy(toWorld(x, z, 0.011));
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.scale.setScalar(randRange(rng, 0.66, 1.18));
    dummy.updateMatrix();
    grasses.setMatrixAt(i, dummy.matrix);
  });
  garden.add(grasses);

  const flowerMats = [M.flowerWhite, M.flowerBlue, M.flowerYellow, M.flowerPink, M.flowerWhite, M.flowerYellow];
  bundle.flowers.name = 'Wildflowers';
  garden.add(bundle.flowers);
  for (let tries = 0; bundle.flowers.children.length < 38 && tries < 500; tries++) {
    const tuft = pick(rng, tufts);
    const x = tuft.x + randRange(rng, -0.32, 0.32);
    const z = tuft.z + randRange(rng, -0.32, 0.32);
    if (!canPlace(x, z, 0.05)) continue;
    const fl = new THREE.Group();
    fl.position.copy(toWorld(x, z, 0.011));
    bundle.flowers.add(fl);
    const sh = randRange(rng, 0.17, 0.3);
    fl.add(makeCyl(0.009, 0.012, sh, M.wildFlowerStem, 5, 0, sh / 2, 0));
    const headG = new THREE.Group();
    headG.position.y = sh + 0.012;
    headG.rotation.y = rng() * 6;
    fl.add(headG);
    const fm = pick(rng, flowerMats);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.3;
      const p = makeEllipsoid(fm, new THREE.Vector3(Math.cos(a) * 0.035, 0.01, Math.sin(a) * 0.035), 0.048, 0.017, 0.048, 7);
      p.rotation.y = -a;
      headG.add(p);
    }
    headG.add(makeEllipsoid(M.flowerYellow, new THREE.Vector3(0, 0.025, 0), 0.025, 0.021, 0.025, 7));
  }

  const rocks: Array<[number, number, number]> = [
    [-4.15, 2.25, 0.25], [-3.25, -2, 0.28], [-1.25, 3.52, 0.2], [1.42, -4.28, 0.3], [4, -3.5, 0.24],
    [-2.82, 3.15, 0.17], [4.55, 2.92, 0.2], [-4.12, 0.72, 0.21], [-6.55, -4.45, 0.23], [6.55, -4.55, 0.26],
    [-6.4, 3.65, 0.2], [6.55, 3.55, 0.22], [-5.7, -5, 0.17], [5.65, -4.85, 0.19],
  ];
  rocks.forEach(([x, z, r], idx) => {
    if (!canPlace(x, z, -0.1)) return;
    const wp = toWorld(x, z, 0.05);
    buildBoulder(garden, idx % 3 === 0 ? M.rockWarm : idx % 2 ? M.rock : M.rockDark, wp.x, wp.y - r * 0.36, wp.z, r, 120 + idx);
    for (let m = 0; m < 2; m++) {
      garden.add(makeEllipsoid(M.moss, new THREE.Vector3(wp.x + randRange(rng, -0.4, 0.4) * r, wp.y + r * 0.24, wp.z + randRange(rng, -0.32, 0.32) * r), r * (0.36 + rng() * 0.18), r * 0.085, r * (0.3 + rng() * 0.14), 9));
    }
  });
  bundle.garden = garden;
  bundle.flowers.userData.count = bundle.flowers.children.length;
  batchRigid(bundle.flowers);

  root.updateMatrixWorld(true);

  // Snap horses, hitching rail & wagon flush to meadow surface
  const groundY = islandTopY + 0.012;
  const seatOnGround = (obj: THREE.Object3D | null) => {
    if (!obj) return;
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.y += groundY - box.min.y;
    obj.updateMatrixWorld(true);
  };
  seatOnGround(bundle.horse);
  seatOnGround(bundle.horse2);
  seatOnGround(bundle.hitch);
  seatOnGround(bundle.wagonGroup);
  batchRigid(horse);
  batchRigid(horse2);
  root.updateMatrixWorld(true);

  return { bundle, groundY };
}
