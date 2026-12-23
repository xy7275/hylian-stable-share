import * as THREE from 'three';
import { createRng, makeCyl, makeEllipsoid, makeTube, pick, randRange } from '../mathHelpers';
import { makeStarGlowTex } from '../textures';
import type { MaterialBank } from '../materials';

const UP = new THREE.Vector3(0, 1, 0);

function makeStarShape(outerR: number, innerR: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? innerR : outerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

interface InstanceSpec {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  color?: number;
}

function addInstanced(
  parent: THREE.Object3D,
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  items: InstanceSpec[],
  colorFn?: (it: InstanceSpec) => THREE.Color
): THREE.InstancedMesh | null {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geom, mat, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((it, idx) => {
    dummy.position.copy(it.pos);
    dummy.quaternion.copy(it.quat);
    dummy.scale.copy(it.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
    if (colorFn) mesh.setColorAt(idx, colorFn(it));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

let cachedStarGlow: THREE.CanvasTexture | null = null;

function makeRibbonBow(mat: THREE.Material, sc: number): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const loop = makeEllipsoid(mat, new THREE.Vector3(s * 0.08 * sc, 0.015 * sc, 0), 0.085 * sc, 0.048 * sc, 0.032 * sc, 8);
    loop.rotation.z = s * 0.42;
    g.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.032 * sc, 0.14 * sc, 0.016 * sc), mat);
    tail.position.set(s * 0.04 * sc, -0.075 * sc, 0.01 * sc);
    tail.rotation.z = s * -0.28;
    g.add(tail);
  }
  g.add(makeEllipsoid(mat, new THREE.Vector3(0, 0, 0.01 * sc), 0.032 * sc, 0.03 * sc, 0.028 * sc, 8));
  return g;
}

function makeCandyCane(sc: number): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.14 * sc, 0),
    new THREE.Vector3(0.035 * sc, -0.185 * sc, 0),
    new THREE.Vector3(0.068 * sc, -0.15 * sc, 0),
  ];
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.3, metalness: 0.05 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc92121, roughness: 0.3, metalness: 0.08 });
  g.add(makeTube(pts, 0.016 * sc, whiteMat, { segments: 14, radial: 6, cast: false }));
  for (let i = 0; i < 4; i++) {
    const band = makeCyl(0.019 * sc, 0.019 * sc, 0.014 * sc, redMat, 6, 0, -0.025 * sc - i * 0.032 * sc, 0);
    band.castShadow = false;
    g.add(band);
  }
  return g;
}

interface FirAnimHandle {
  starGroup: THREE.Group;
  halo: THREE.Sprite;
  fairySprites: THREE.Sprite[];
  baseScales: number[];
  fairyPhases: number[];
  treeLightA: THREE.PointLight;
  treeLightB: THREE.PointLight;
  baseIntensityA: number;
  baseIntensityB: number;
  baseStarScale: number;
}

function buildChristmasFir(opts: {
  base: THREE.Vector3;
  height: number;
  baseRadius: number;
  seed: number;
  small: boolean;
  M: MaterialBank;
}): { root: THREE.Group; anim: FirAnimHandle } {
  const { base, height: h, baseRadius, seed, small, M } = opts;
  const rng = createRng(seed * 193 + 17);
  const root = new THREE.Group();
  root.name = small ? 'Small Christmas fir' : 'Grand Christmas fir';
  root.position.copy(base);

  const sc = h / 5.2;
  // Much fuller conical skirt starting low (0.14 * h) instead of bare trunk!
  const yStart = h * 0.14;
  const yEnd = h * 0.945;
  const radiusAt = (t: number) => baseRadius * Math.pow(1 - Math.max(0, Math.min(1, t)), 0.88) + 0.07 * sc;
  const trunkR = (y: number) => sc * (0.21 - 0.16 * Math.min(1, y / (h * 0.95)));

  const p0 = new THREE.Vector3(0, 0, 0);
  const p1 = new THREE.Vector3(0.015 * sc, h * 0.24, 0.01 * sc);
  const p2 = new THREE.Vector3(-0.015 * sc, h * 0.5, 0);
  const p3 = new THREE.Vector3(0.01 * sc, h * 0.74, 0.01 * sc);
  const p4 = new THREE.Vector3(0, h * 0.95, 0);
  root.add(makeTube([p0, p1, p2], 0.2 * sc, M.bark, { segments: 18, radial: 10 }));
  root.add(makeTube([p1, p2, p3], 0.13 * sc, M.bark, { segments: 16, radial: 9 }));
  root.add(makeTube([p2, p3, p4], 0.075 * sc, M.bark, { segments: 14, radial: 8 }));

  // Plush crimson velvet tree skirt with embroidered gold rim
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x991a1e, roughness: 0.9, metalness: 0.02 });
  const skirtTrimMat = new THREE.MeshStandardMaterial({ color: 0xe6b94c, roughness: 0.35, metalness: 0.62 });
  const skirt = makeCyl(0.28 * sc, baseRadius * 0.72, 0.055 * sc, skirtMat, 28, 0, 0.028 * sc, 0);
  skirt.receiveShadow = true;
  root.add(skirt);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(baseRadius * 0.71, 0.024 * sc, 8, 36), skirtTrimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.018 * sc;
  root.add(trim);

  const branches: InstanceSpec[] = [];
  const needles: InstanceSpec[] = [];
  const snowCaps: InstanceSpec[] = [];
  const baubles: Array<{ pos: THREE.Vector3; radius: number; color: number }> = [];
  const lights: Array<{ pos: THREE.Vector3; color: number }> = [];

  const needleColors = [0x1c4727, 0x235931, 0x2c6b3b, 0x357a45, 0x1e4d2b, 0x3f824e, 0x296236];
  const baubleColors = [0xd42228, 0xf2c14e, 0x2b7dc4, 0xf9f3e3, 0xe86a2e, 0x9b3cb8, 0xd83254];
  const fairyColors = [0xfff0a8, 0xffd166, 0xff9b54, 0xa8f5d0, 0xff8088, 0xd1ebff];

  const pushSeg = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 0.001) return;
    branches.push({
      pos: a.clone().add(b).multiplyScalar(0.5),
      quat: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
      scale: new THREE.Vector3(r, len, r),
    });
  };

  const pushNeedles = (a: THREE.Vector3, b: THREE.Vector3, w = 0.016 * sc, l = 0.21 * sc) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 0.001) return;
    d.normalize();
    const ref = Math.abs(d.y) > 0.93 ? new THREE.Vector3(1, 0, 0) : UP;
    const u = new THREE.Vector3().crossVectors(d, ref).normalize();
    const v = new THREE.Vector3().crossVectors(d, u).normalize();
    const steps = Math.max(2, Math.ceil(len / (0.068 * sc)));
    for (let i = 0; i < steps; i++) {
      const t = (i + rng() * 0.78) / steps;
      const p = a.clone().lerp(b, Math.min(0.98, t));
      for (let j = 0; j < 2; j++) {
        const ang = rng() * Math.PI * 2;
        const dir = d.clone().multiplyScalar(0.36).addScaledVector(u, Math.cos(ang) * 0.9).addScaledVector(v, Math.sin(ang) * 0.9 + 0.14).normalize();
        const nl = l * (0.68 + rng() * 0.56);
        const nw = w * (0.76 + rng() * 0.56);
        needles.push({
          pos: p.clone().addScaledVector(dir, nl * 0.48),
          quat: new THREE.Quaternion().setFromUnitVectors(UP, dir),
          scale: new THREE.Vector3(nw, nl, nw),
          color: rng() < 0.09 ? 0xeef5fc : pick(rng, needleColors),
        });
      }
    }
  };

  const branchAt = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number) =>
    t < 0.55 ? a.clone().lerp(b, t / 0.55) : b.clone().lerp(c, (t - 0.55) / 0.45);

  const bowMat = new THREE.MeshStandardMaterial({ color: 0xbf1e24, roughness: 0.45, metalness: 0.1, emissive: 0x2a0508, emissiveIntensity: 0.25 });
  const tiers = small ? 12 : 14;

  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const ty = yStart + (yEnd - yStart) * t + randRange(rng, -0.012, 0.012) * h;
    const rad = radiusAt(t) * (0.95 + rng() * 0.1);
    const count = Math.max(6, Math.round((small ? 12 : 15) * (1 - t * 0.48)));
    const aOff = tier * 0.47 + rng() * 0.35;
    for (let k = 0; k < count; k++) {
      const a = aOff + (k / count) * Math.PI * 2 + randRange(rng, -0.14, 0.14);
      const blen = rad * (0.88 + rng() * 0.18);
      const droop = (h * 0.032 + blen * 0.19) * (0.72 + rng() * 0.48);
      const r0 = trunkR(ty) * 0.72;
      const pA = new THREE.Vector3(Math.cos(a) * r0, ty + randRange(rng, -0.015, 0.015) * sc, Math.sin(a) * r0);
      const pB = new THREE.Vector3(Math.cos(a) * blen * 0.55, ty - droop * 0.54, Math.sin(a) * blen * 0.55);
      const pC = new THREE.Vector3(Math.cos(a) * blen, ty - droop, Math.sin(a) * blen);
      const br = (0.028 + rng() * 0.01) * sc * (1 - t * 0.24);
      pushSeg(pA, pB, br);
      pushSeg(pB, pC, br * 0.45);
      pushNeedles(pA, pB, 0.015 * sc, 0.2 * sc);
      pushNeedles(pB, pC, 0.013 * sc, 0.18 * sc);

      // Soft snow frost caps resting atop outer boughs
      if (rng() < 0.7) {
        const sp = branchAt(pA, pB, pC, 0.58 + rng() * 0.26);
        const sSize = (0.11 + rng() * 0.075) * sc * (1 - t * 0.4);
        snowCaps.push({
          pos: new THREE.Vector3(sp.x, sp.y + 0.055 * sc, sp.z),
          quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)),
          scale: new THREE.Vector3(sSize * 1.45, sSize * 0.36, sSize * 0.92),
        });
      }

      for (let s = 0; s < 2; s++) {
        const st = 0.42 + s * 0.3 + randRange(rng, -0.04, 0.04);
        const s0 = branchAt(pA, pB, pC, st);
        const sa = a + (s === 0 ? 0.62 : -0.62) + randRange(rng, -0.2, 0.2);
        const sl = blen * (0.3 + rng() * 0.16);
        const s2 = new THREE.Vector3(s0.x + Math.cos(sa) * sl, s0.y - droop * (0.12 + rng() * 0.08), s0.z + Math.sin(sa) * sl);
        const s1 = s0.clone().lerp(s2, 0.54).add(new THREE.Vector3(0, 0.024 * sc, 0));
        pushSeg(s0, s1, br * 0.45);
        pushSeg(s1, s2, br * 0.22);
        pushNeedles(s0, s1, 0.012 * sc, 0.17 * sc);
        pushNeedles(s1, s2, 0.01 * sc, 0.15 * sc);
      }

      if (rng() < 0.34) {
        const bp = branchAt(pA, pB, pC, 0.72 + rng() * 0.2);
        baubles.push({ pos: new THREE.Vector3(bp.x, bp.y - 0.068 * sc, bp.z), radius: (0.065 + rng() * 0.036) * sc, color: pick(rng, baubleColors) });
      } else if (rng() < 0.095 && t > 0.12 && t < 0.8) {
        const cp = branchAt(pA, pB, pC, 0.86);
        const cane = makeCandyCane(sc);
        cane.position.set(cp.x, cp.y, cp.z);
        cane.rotation.y = a + Math.PI * 0.5;
        root.add(cane);
      } else if (rng() < 0.1 && t > 0.16 && t < 0.82) {
        const bp = branchAt(pA, pB, pC, 0.82);
        const bow = makeRibbonBow(bowMat, sc);
        bow.position.set(bp.x, bp.y + 0.02 * sc, bp.z);
        bow.rotation.y = -a + Math.PI * 0.5;
        root.add(bow);
      }
    }
  }

  // Delicate flat velvet ribbon swag garland (replaces thick red tube!) + ultra-fine catenary pearl chain
  const turns = small ? 4.4 : 5.6;
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xaa1d22,
    roughness: 0.52,
    metalness: 0.14,
    emissive: 0x2b0508,
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
  });

  // Build flat ribbon strip geometry conforming smoothly to the outer conifer cone with graceful swags
  const buildFlatRibbon = () => {
    const segs = 220;
    const halfW = 0.019 * sc;
    const ribbonTurns = turns - 0.8;
    const lobesPerTurn = 6;
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const idx: number[] = [];
    const radial = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = -t * Math.PI * 2 * ribbonTurns + seed * 1.3;
      const swag = Math.abs(Math.sin(t * ribbonTurns * lobesPerTurn * Math.PI * 0.5));
      const y = yStart + 0.04 * sc + (yEnd - yStart - 0.06 * sc) * t - swag * 0.085 * sc * (1 - t * 0.48);
      const r = radiusAt(t) * (0.93 + 0.055 * swag) + 0.025 * sc;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      // Gentle outward normal tilt so the flat ribbon face catches warm light cleanly
      radial.set(Math.cos(a), 0.35, Math.sin(a)).normalize();
      const topOff = i * 6;
      const botOff = topOff + 3;
      pos[topOff] = cx + radial.x * 0.004 * sc;
      pos[topOff + 1] = y + halfW;
      pos[topOff + 2] = cz + radial.z * 0.004 * sc;
      pos[botOff] = cx - radial.x * 0.002 * sc;
      pos[botOff + 1] = y - halfW;
      pos[botOff + 2] = cz - radial.z * 0.002 * sc;

      if (i < segs) {
        const v0 = i * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        idx.push(v0, v1, v2, v1, v3, v2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, ribbonMat);
  };
  root.add(buildFlatRibbon());

  // 14–18 petite velvet bows perched delicately along the ribbon swag crests
  const bowCount = small ? 14 : 18;
  for (let i = 0; i < bowCount; i++) {
    const t = 0.06 + (i / (bowCount - 1)) * 0.84;
    const ribbonTurns = turns - 0.8;
    const a = -t * Math.PI * 2 * ribbonTurns + seed * 1.3;
    const y = yStart + 0.05 * sc + (yEnd - yStart - 0.06 * sc) * t;
    const r = radiusAt(t) * 0.94 + 0.032 * sc;
    const bow = makeRibbonBow(ribbonMat, sc * 0.72);
    bow.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    bow.rotation.y = -a + Math.PI * 0.5;
    root.add(bow);
  }

  // Ultra-fine golden wire + delicate catenary pearl garland swags
  const pearlWirePts: THREE.Vector3[] = [];
  const pearlSwagTurns = turns - 0.3;
  const pearlSwags = 7;
  for (let i = 0; i <= 180; i++) {
    const t = i / 180;
    const swag = Math.abs(Math.sin(t * pearlSwagTurns * pearlSwags * Math.PI * 0.5));
    const y = yStart + 0.08 * sc + (yEnd - yStart - 0.08 * sc) * t - swag * 0.095 * sc * (1 - t * 0.42);
    const a = t * Math.PI * 2 * pearlSwagTurns + seed * 2.1 + 1.1;
    const r = radiusAt(t) * (0.91 + 0.06 * swag) + 0.034 * sc;
    pearlWirePts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const goldWireMat = new THREE.MeshStandardMaterial({ color: 0xe8c468, roughness: 0.25, metalness: 0.88 });
  root.add(makeTube(pearlWirePts, 0.0045 * sc, goldWireMat, { segments: 190, radial: 4, cast: false }));

  const pearlCount = small ? 110 : 150;
  const pearlSpecs: InstanceSpec[] = [];
  for (let i = 0; i < pearlCount; i++) {
    const t = i / (pearlCount - 1);
    const swag = Math.abs(Math.sin(t * pearlSwagTurns * pearlSwags * Math.PI * 0.5));
    const y = yStart + 0.08 * sc + (yEnd - yStart - 0.08 * sc) * t - swag * 0.095 * sc * (1 - t * 0.42);
    const a = t * Math.PI * 2 * pearlSwagTurns + seed * 2.1 + 1.1;
    const r = radiusAt(t) * (0.91 + 0.06 * swag) + 0.036 * sc;
    pearlSpecs.push({
      pos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(0.014 * sc, 0.014 * sc, 0.014 * sc),
    });
  }
  addInstanced(
    root,
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xfbe9b4, roughness: 0.16, metalness: 0.88, emissive: 0x4f350a, emissiveIntensity: 0.35 }),
    pearlSpecs
  );

  // Fairy light wire + 120 (large) / 84 (small) glowing bulbs + soft glow sprites
  const lightCount = small ? 84 : 120;
  const wireCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: 140 }, (_, i) => {
      const t = i / 139;
      const y = yStart + (yEnd - yStart) * t;
      const a = t * Math.PI * 2 * turns + seed * 0.8;
      const r = radiusAt(t) * 0.95 + 0.02 * sc;
      return new THREE.Vector3(Math.cos(a) * r, y - 0.015 * sc, Math.sin(a) * r);
    }),
    false,
    'centripetal'
  );
  root.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 190, 0.008 * sc, 4, false), new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.6, metalness: 0.35 })));
  for (let i = 0; i < lightCount; i++) {
    const p = wireCurve.getPointAt(i / (lightCount - 1));
    lights.push({ pos: p.clone().add(new THREE.Vector3(0, 0.016 * sc, 0)), color: fairyColors[(i + seed) % fairyColors.length] });
  }

  addInstanced(root, new THREE.CylinderGeometry(0.36, 1, 1, 5, 1), M.bark, branches);
  addInstanced(root, new THREE.ConeGeometry(1, 1, 4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, flatShading: true }), needles, (it) => new THREE.Color(it.color!));
  addInstanced(
    root,
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.92, metalness: 0, emissive: 0x2f435a, emissiveIntensity: 0.16 }),
    snowCaps
  );

  // High-gloss baubles with metallic brass caps
  const baubleMesh = addInstanced(
    root,
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.78, emissive: 0x221004, emissiveIntensity: 0.5 }),
    baubles.map((b) => ({ pos: b.pos, quat: new THREE.Quaternion(), scale: new THREE.Vector3(b.radius, b.radius, b.radius), color: b.color })),
    (it) => new THREE.Color(it.color!)
  );
  if (baubleMesh) baubleMesh.name = 'Christmas baubles';

  addInstanced(
    root,
    new THREE.CylinderGeometry(0.26, 0.34, 0.34, 6),
    new THREE.MeshStandardMaterial({ color: 0xe6be63, roughness: 0.25, metalness: 0.88 }),
    baubles.map((b) => ({
      pos: new THREE.Vector3(b.pos.x, b.pos.y + b.radius * 0.95, b.pos.z),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(b.radius, b.radius, b.radius),
    }))
  );

  const fairyMesh = addInstanced(
    root,
    new THREE.SphereGeometry(0.044 * sc, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    lights.map((l) => ({ pos: l.pos, quat: new THREE.Quaternion(), scale: new THREE.Vector3(1, 1, 1), color: l.color })),
    (it) => new THREE.Color(it.color!)
  );
  if (fairyMesh) fairyMesh.name = 'Christmas fairy lights';

  // Soft additive glow sprites on ~36 fairy lights for dreamy night bokeh
  cachedStarGlow ??= makeStarGlowTex();
  const spriteCount = small ? 24 : 36;
  const fairySprites: THREE.Sprite[] = [];
  const baseScales: number[] = [];
  const fairyPhases: number[] = [];
  for (let i = 0; i < spriteCount; i++) {
    const idx = Math.floor((i / spriteCount) * lights.length);
    const l = lights[idx];
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cachedStarGlow,
      color: l.color,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.72,
      toneMapped: false,
    }));
    sp.position.copy(l.pos);
    const bScale = (0.36 + rng() * 0.2) * sc;
    sp.scale.setScalar(bScale);
    root.add(sp);
    fairySprites.push(sp);
    baseScales.push(bScale);
    fairyPhases.push(rng() * Math.PI * 2);
  }

  // Dual-layer rotating glowing star topper
  const starGroup = new THREE.Group();
  starGroup.position.set(0, h * 0.985, 0);
  root.add(starGroup);
  const starGeom = new THREE.ExtrudeGeometry(makeStarShape(0.36 * sc, 0.145 * sc), {
    depth: 0.06 * sc,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.028 * sc,
    bevelThickness: 0.028 * sc,
    curveSegments: 1,
  });
  starGeom.translate(0, 0, -0.03 * sc);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd76a,
    roughness: 0.22,
    metalness: 0.7,
    emissive: 0xffb133,
    emissiveIntensity: 1.45,
  });
  starGroup.add(new THREE.Mesh(starGeom, starMat));
  const starB = new THREE.Mesh(starGeom, starMat);
  starB.rotation.y = Math.PI / 2;
  starGroup.add(starB);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cachedStarGlow,
    color: 0xffeba8,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.95,
    toneMapped: false,
  }));
  const baseStarScale = 1.65 * sc;
  halo.scale.setScalar(baseStarScale);
  starGroup.add(halo);

  // Dual tree lights: warm body glow + bright star top shimmer
  const baseIntensityA = 5.4 * sc;
  const baseIntensityB = 3.2 * sc;
  const treeLightA = new THREE.PointLight(0xffcb78, baseIntensityA, 5.8 * sc, 2);
  treeLightA.position.set(0.3 * sc, h * 0.5, 0.65 * sc);
  root.add(treeLightA);
  const treeLightB = new THREE.PointLight(0xffe7a8, baseIntensityB, 4.4 * sc, 2);
  treeLightB.position.set(0, h * 0.96, 0.15 * sc);
  root.add(treeLightB);

  return {
    root,
    anim: {
      starGroup,
      halo,
      fairySprites,
      baseScales,
      fairyPhases,
      treeLightA,
      treeLightB,
      baseIntensityA,
      baseIntensityB,
      baseStarScale,
    },
  };
}

export interface ChristmasSystem {
  group: THREE.Group;
  setEnabled: (enabled: boolean) => void;
  update: (elapsed: number) => void;
}

export function buildChristmasScene(opts: {
  scene: THREE.Scene;
  stableGroup: THREE.Group;
  horse: THREE.Group;
  horse2: THREE.Group;
  trees: THREE.Group[];
  groundY: number;
  M: MaterialBank;
}): ChristmasSystem {
  const { scene, stableGroup, horse, horse2, trees, groundY, M } = opts;
  const root = new THREE.Group();
  root.name = 'Christmas at the Stable';
  root.visible = false;
  scene.add(root);

  const toggled: THREE.Object3D[] = [];
  const anims: FirAnimHandle[] = [];
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb61e1b, roughness: 0.68, metalness: 0.04, emissive: 0x3b0a0d, emissiveIntensity: 0.28 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff7e9, roughness: 0.92 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x1e6942, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c45f, roughness: 0.28, metalness: 0.68, emissive: 0x4d2f06, emissiveIntensity: 0.28 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1f4978, roughness: 0.65, metalness: 0.12 });

  const makeSantaHat = () => {
    const hat = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.185, 0.36, 16), redMat);
    cone.position.y = 0.19;
    cone.castShadow = true;
    hat.add(cone);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.052, 8, 24), whiteMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.012;
    hat.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), whiteMat);
    pom.position.y = 0.4;
    hat.add(pom);
    return hat;
  };

  for (const h of [horse, horse2]) {
    const hat = makeSantaHat();
    hat.position.set(0.735, 1.665, 0);
    hat.rotation.z = -0.22;
    hat.visible = false;
    h.add(hat);
    toggled.push(hat);
  }

  const bulbColors = [0xffd86b, 0xed4d47, 0x6fde90, 0xff904a, 0x8ad6f8];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length], toneMapped: false }));
    b.position.copy(stableGroup.localToWorld(new THREE.Vector3(
      Math.cos(a) * 2.83, 2.22 + Math.sin(a * 3) * 0.15, Math.sin(a) * 2.83
    )));
    b.visible = false;
    root.add(b);
    toggled.push(b);
  }

  const rng = createRng(1225);
  const bigBase = stableGroup.localToWorld(new THREE.Vector3(-4.1, 0, -0.58));
  bigBase.y = groundY;
  const smallBase = stableGroup.localToWorld(new THREE.Vector3(4.7, 0, -2.02));
  smallBase.y = groundY;

  const bigFir = buildChristmasFir({ base: bigBase, height: 5.35, baseRadius: 1.85, seed: 21, small: false, M });
  const smallFir = buildChristmasFir({ base: smallBase, height: 4.64, baseRadius: 1.56, seed: 37, small: true, M });
  bigFir.root.visible = false;
  smallFir.root.visible = false;
  root.add(bigFir.root, smallFir.root);
  toggled.push(bigFir.root, smallFir.root);
  anims.push(bigFir.anim, smallFir.anim);

  // Box + cylindrical gifts with ribbon bows around both skirts
  const giftSpecs: Array<[number, number, number, number, number, number, boolean]> = [
    [-5.05, -1.62, 0.44, 0.36, 0.4, 0, false],
    [-4.25, -1.92, 0.34, 0.48, 0.34, 1, false],
    [-5.4, -0.95, 0.32, 0.28, 0.32, 2, true],
    [-3.42, -1.46, 0.38, 0.32, 0.34, 3, false],
    [-3.9, -2.05, 0.26, 0.24, 0.26, 4, true],
    [3.92, -2.55, 0.36, 0.3, 0.32, 1, false],
    [5.38, -2.35, 0.3, 0.26, 0.3, 0, true],
    [4.62, -2.85, 0.32, 0.28, 0.28, 4, false],
  ];
  const mats = [redMat, greenMat, goldMat, whiteMat, navyMat];
  for (const [x, z, w, h, d, mi, isRound] of giftSpecs) {
    const pos = stableGroup.localToWorld(new THREE.Vector3(x, 0, z));
    pos.y = groundY;
    const gift = new THREE.Group();
    gift.position.copy(pos);
    gift.rotation.y = rng() * 1.2 - 0.6;
    const ribMat = mi === 2 ? redMat : goldMat;

    if (isRound) {
      const r = w * 0.5;
      const body = makeCyl(r, r, h, mats[mi], 18, 0, h / 2, 0);
      body.castShadow = true;
      gift.add(body);
      const lid = makeCyl(r * 1.05, r * 1.05, h * 0.18, mats[mi], 18, 0, h * 0.94, 0);
      gift.add(lid);
      gift.add(makeCyl(r * 1.06, r * 1.06, 0.04, ribMat, 18, 0, h * 0.5, 0));
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[mi]);
      box.position.y = h / 2;
      box.castShadow = true;
      gift.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h * 0.16, d + 0.03), mats[mi]);
      lid.position.y = h * 0.94;
      gift.add(lid);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, h + 0.035, d + 0.04), ribMat);
      r1.position.y = h / 2;
      gift.add(r1);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.035, 0.045), ribMat);
      r2.position.y = h / 2;
      gift.add(r2);
    }
    const bow = makeRibbonBow(ribMat, 0.85);
    bow.position.y = h + 0.05;
    gift.add(bow);
    gift.visible = false;
    root.add(gift);
    toggled.push(gift);
  }

  return {
    group: root,
    setEnabled(enabled: boolean) {
      for (const obj of toggled) obj.visible = enabled;
      root.visible = enabled;
      for (const t of trees) t.visible = !enabled;
    },
    update(elapsed: number) {
      if (!root.visible) return;
      for (let k = 0; k < anims.length; k++) {
        const a = anims[k];
        a.starGroup.rotation.y = elapsed * 0.36 + k * 0.8;
        const pulse = 0.92 + Math.sin(elapsed * 2.4 + k * 1.4) * 0.12;
        a.halo.scale.setScalar(a.baseStarScale * pulse);
        a.treeLightA.intensity = a.baseIntensityA * (0.94 + Math.sin(elapsed * 3.1 + k) * 0.08);
        a.treeLightB.intensity = a.baseIntensityB * (0.9 + Math.sin(elapsed * 2.4 + k) * 0.14);
        for (let i = 0; i < a.fairySprites.length; i++) {
          const sp = a.fairySprites[i];
          const tw = 0.65 + 0.35 * Math.sin(elapsed * 2.8 + a.fairyPhases[i]);
          sp.scale.setScalar(a.baseScales[i] * (0.8 + tw * 0.42));
          (sp.material as THREE.SpriteMaterial).opacity = 0.42 + tw * 0.42;
        }
      }
    },
  };
}
