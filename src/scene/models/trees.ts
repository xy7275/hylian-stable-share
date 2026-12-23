import * as THREE from 'three';
import type { SeasonId } from '../../config/seasons';
import { addGlowSprite, createRng, makeCyl, makeEllipsoid, randRange } from '../mathHelpers';
import { makeBlossomTex, makeBotanicalTuftTex } from '../textures';
import type { MaterialBank } from '../materials';

const UP = new THREE.Vector3(0, 1, 0);

// Curated Breath of the Wild / Ghibli painterly botanical palettes per season
const TUFT_PALETTES: Record<SeasonId, { oak: string[]; cherry: string[] }> = {
  spring: {
    oak: ['#75384f', '#b6496a', '#d77395', '#fca3bb', '#ffdee2'],
    cherry: ['#904359', '#bc637e', '#e3859c', '#ffb8c3', '#ffe6ec'],
  },
  summer: {
    oak: ['#1f4320', '#2f612b', '#478439', '#6aa94d', '#a1cf6c'],
    cherry: ['#264c24', '#396f32', '#529140', '#79b556', '#b1da77'],
  },
  autumn: {
    oak: ['#5a2414', '#8f381b', '#c65d24', '#e59436', '#f7cf6c'],
    cherry: ['#6b3612', '#a65c1b', '#d98926', '#f0b942', '#fae07a'],
  },
  winter: {
    oak: ['#3b4d56', '#566d78', '#7d96a1', '#b6c9d4', '#eef5fa'],
    cherry: ['#45565f', '#637a85', '#8da4af', '#c6d6df', '#f4f8fc'],
  },
};

// Shared cached seasonal botanical tuft textures
const tuftTexCache = new Map<string, THREE.CanvasTexture>();
function getTuftTex(season: SeasonId, kind: 'oak' | 'cherry', variant: number): THREE.CanvasTexture {
  const key = `${season}:${kind}:${variant}`;
  const hit = tuftTexCache.get(key);
  if (hit) return hit;
  const seed = (kind === 'cherry' ? 311 : 173) + variant * 41 + ['spring', 'summer', 'autumn', 'winter'].indexOf(season) * 19;
  const draw = season === 'spring' ? makeBlossomTex : makeBotanicalTuftTex;
  const tex = draw(seed, TUFT_PALETTES[season][kind]);
  tuftTexCache.set(key, tex);
  return tex;
}

// Six overlapping sprays curve around each shoot. Their outlines stay
// scalloped by the flower texture even when seen from the side or above.
function buildTuftTemplate() {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const forward = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const point = new THREE.Vector3();
  const axes = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];
  for (const axis of axes) {
    q.setFromUnitVectors(forward, point.fromArray(axis));
    const base = pos.length / 3;
    for (let j = 0; j <= 2; j++) {
      for (let i = 0; i <= 2; i++) {
        point.set((i - 1) * .62, (j - 1) * .58, .395).setLength(.412).applyQuaternion(q);
        pos.push(point.x, point.y * .9, point.z);
        uv.push(i / 2, j / 2);
        if (i && j) {
          const k = base + j * 3 + i;
          idx.push(k - 4, k - 3, k - 1, k - 3, k, k - 1);
        }
      }
    }
  }
  return { pos, uv, idx };
}

const tuftTemplate = buildTuftTemplate();

interface CanopyPlacement {
  pos: THREE.Vector3;
  center: THREE.Vector3;
  scale: number;
  rot: THREE.Euler;
  shadeBase: number;
}

// Use the branch centre for continuous lighting across adjacent sprays.
function buildMergedCanopyGeom(placements: CanopyPlacement[], crownH: number): THREE.BufferGeometry {
  const tmpl = tuftTemplate;
  const vCount = tmpl.pos.length / 3;
  const totalVerts = placements.length * vCount;
  const totalIdx = placements.length * tmpl.idx.length;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const sprig = new THREE.Vector3();

  let vCursor = 0;
  let iCursor = 0;

  for (let p = 0; p < placements.length; p++) {
    const pl = placements[p];
    q.setFromEuler(pl.rot);
    const vStart = vCursor;

    for (let k = 0; k < vCount; k++) {
      v.set(tmpl.pos[k * 3], tmpl.pos[k * 3 + 1], tmpl.pos[k * 3 + 2])
        .multiplyScalar(pl.scale)
        .applyQuaternion(q)
        .add(pl.pos);

      const p3 = vCursor * 3;
      const p2 = vCursor * 2;
      positions[p3] = v.x;
      positions[p3 + 1] = v.y;
      positions[p3 + 2] = v.z;

      uvs[p2] = tmpl.uv[k * 2];
      uvs[p2 + 1] = tmpl.uv[k * 2 + 1];

      // Blend the branch and individual spray normals for soft relief.
      n.subVectors(v, pl.center);
      if (n.lengthSq() < 1e-5) n.copy(UP);
      else n.normalize();
      sprig.subVectors(v, pl.pos).normalize();
      n.multiplyScalar(.6).addScaledVector(UP, .17).addScaledVector(sprig, .34).normalize();
      normals[p3] = n.x;
      normals[p3 + 1] = n.y;
      normals[p3 + 2] = n.z;

      // Soft vertical AO (deep moss shadow underside, warm sunlit crown top)
      const hNorm = Math.max(0, Math.min(1, (v.y + crownH * 0.48) / (crownH * 1.05)));
      const radialAO = Math.max(0, Math.min(1, v.distanceTo(pl.center) / 0.85));
      const brightness = Math.max(0.32, Math.min(1.06, (0.37 + 0.5 * hNorm + 0.13 * radialAO) * pl.shadeBase));
      // Subtle warm highlight / cool shadow tint shift
      colors[p3] = Math.min(1.08, brightness * (0.97 + 0.08 * hNorm));
      colors[p3 + 1] = Math.min(1.06, brightness * (0.99 + 0.03 * hNorm));
      colors[p3 + 2] = Math.min(1.04, brightness * (1.03 - 0.08 * hNorm));

      vCursor++;
    }

    for (let k = 0; k < tmpl.idx.length; k++) {
      indices[iCursor++] = vStart + tmpl.idx[k];
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  return geom;
}

function buildOrganicLimb(
  pts: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  mat: THREE.Material,
  segments = 14,
  radial = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const geom = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const stride = radial + 1;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const rad = rStart + (rEnd - rStart) * Math.pow(t, 0.78);
    curve.getPointAt(t, c);
    for (let j = 0; j < stride; j++) {
      const idx = i * stride + j;
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(rad).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildHangingLantern(M: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  // Wrought-iron S-hook gripping the branch cleanly
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 12, Math.PI * 1.4), M.iron);
  hook.position.set(0, 0.025, 0);
  hook.rotation.z = Math.PI * 0.2;
  g.add(hook);

  const cord = makeCyl(0.008, 0.008, 0.3, M.rope, 6, 0, -0.15, 0);
  cord.castShadow = false;
  g.add(cord);

  const housing = new THREE.Group();
  housing.position.y = -0.37;
  g.add(housing);
  housing.add(makeCyl(0.032, 0.095, 0.055, M.woodDark, 6, 0, 0.095, 0));
  housing.add(makeCyl(0.074, 0.07, 0.145, M.lanternPaper, 6, 0, 0, 0));
  housing.add(makeCyl(0.092, 0.052, 0.045, M.woodDark, 6, 0, -0.09, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    housing.add(makeCyl(0.007, 0.007, 0.165, M.iron, 4, Math.cos(a) * 0.078, 0, Math.sin(a) * 0.078));
  }
  addGlowSprite(housing, new THREE.Vector3(0, 0, 0), 0.78, 0xffd088, 0.38);
  const pt = new THREE.PointLight(0xffc970, 5.6, 4.0, 2);
  pt.position.set(0, -0.02, 0);
  housing.add(pt);
  g.userData.light = pt;
  return g;
}

export interface HeroOakHandle {
  group: THREE.Group;
  setSeason: (season: SeasonId) => void;
  update: (elapsed: number, nightFactor?: number) => void;
}

export function buildHeroOakTree(
  scene: THREE.Scene,
  M: MaterialBank,
  base: THREE.Vector3,
  opts: {
    height?: number;
    crownW?: number;
    crownH?: number;
    seed?: number;
    golden?: boolean;
    withLantern?: boolean;
    withApples?: boolean;
  } = {}
): HeroOakHandle {
  const {
    height = 5.4,
    crownW = 3.05,
    crownH = 2.35,
    seed = 3,
    golden = false,
    withLantern = false,
    withApples = false,
  } = opts;

  const rng = createRng(seed * 199 + 29);
  const tree = new THREE.Group();
  tree.name = golden ? 'Botanical hero cherry-oak tree' : 'Botanical grand oak tree';
  tree.position.copy(base);

  const sc = height / 5.4;
  const kind: 'oak' | 'cherry' = golden ? 'cherry' : 'oak';
  const lean = new THREE.Vector3(randRange(rng, -0.18, 0.18) * sc, 0, randRange(rng, -0.12, 0.12) * sc);

  // 1. Sculpted buttress roots (8 sinuous roots gripping the meadow + mossy cushions + tiny woodland mushrooms)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + randRange(rng, -0.2, 0.2);
    const rLen = (0.7 + rng() * 0.36) * sc;
    const midA = a + randRange(rng, -0.18, 0.18);
    tree.add(buildOrganicLimb([
      new THREE.Vector3(Math.cos(a) * 0.18 * sc, 0.52 * sc, Math.sin(a) * 0.18 * sc),
      new THREE.Vector3(Math.cos(midA) * rLen * 0.52, 0.2 * sc, Math.sin(midA) * rLen * 0.52),
      new THREE.Vector3(Math.cos(a) * rLen, -0.05 * sc, Math.sin(a) * rLen),
    ], 0.15 * sc, 0.042 * sc, i % 2 ? M.barkDark : M.bark, 11, 7));

    if (rng() < 0.72) {
      const m = makeEllipsoid(
        M.moss,
        new THREE.Vector3(Math.cos(a) * rLen * 0.4, 0.11 * sc, Math.sin(a) * rLen * 0.4),
        0.16 * sc,
        0.048 * sc,
        0.13 * sc,
        8
      );
      tree.add(m);
    }
  }

  // Tiny woodland mushrooms nestled beside roots
  const capMat = new THREE.MeshStandardMaterial({ color: golden ? 0xc87a38 : 0xb84632, roughness: 0.68 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xeadcc4, roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const d = (0.52 + rng() * 0.28) * sc;
    const mh = (0.06 + rng() * 0.045) * sc;
    const mr = (0.038 + rng() * 0.028) * sc;
    const mg = new THREE.Group();
    mg.position.set(Math.cos(a) * d, 0.01, Math.sin(a) * d);
    mg.add(makeCyl(mr * 0.26, mr * 0.34, mh, stemMat, 6, 0, mh * 0.5, 0));
    mg.add(makeEllipsoid(capMat, new THREE.Vector3(0, mh, 0), mr, mr * 0.55, mr, 9));
    tree.add(mg);
  }

  // 2. Curved organic tapered trunk with subtle S-bend & low fork starting ~44% height
  const trunkBaseR = golden ? 0.28 : 0.4;
  const trunkTopR = golden ? 0.115 : 0.175;
  const t0 = new THREE.Vector3(0, -0.06, 0);
  const t1 = new THREE.Vector3((golden ? 0.09 : -0.14) * sc, height * 0.2, 0.04 * sc);
  const t2 = new THREE.Vector3((golden ? -0.04 : 0.1) * sc, height * 0.42, (golden ? -0.04 : 0.06) * sc);
  const t3 = new THREE.Vector3(lean.x * 0.5, height * 0.56, lean.z * 0.5);
  tree.add(buildOrganicLimb([t0, t1, t2, t3], trunkBaseR, trunkTopR, M.bark, 22, 12));

  // Charming tree hollow facing gently forward
  const hollow = makeEllipsoid(M.ink, new THREE.Vector3(0.06 * sc, height * 0.26, trunkBaseR * 0.72), 0.06 * sc, 0.092 * sc, 0.032 * sc, 10);
  tree.add(hollow);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068 * sc, 0.02 * sc, 6, 14), M.barkDark);
  rim.position.set(0.06 * sc, height * 0.26, trunkBaseR * 0.74);
  tree.add(rim);

  // 3. Asymmetric multi-tier dome blueprint (high rounded peak + staggered shoulder clouds + sweeping low boughs!)
  const crownCenter = new THREE.Vector3(lean.x * 0.5, height * 0.67, lean.z * 0.5);
  const lobes: Array<{ center: THREE.Vector3; radius: number; count: number; isTop: boolean; shade: number }> = [];
  let lanternAnchor: THREE.Vector3 | null = null;
  const appleAnchors: THREE.Vector3[] = [];
  const branchSnowPillows: THREE.Mesh[] = [];
  const snowPillowMat = new THREE.MeshStandardMaterial({ color: 0xf1f7fc, roughness: 0.94, emissive: 0x2c3c4f, emissiveIntensity: 0.1 });

  interface BoughSpec {
    a: number;
    reach: number;
    yOff: number;
    rad: number;
    startT: number;
    count: number;
    shade: number;
    isTop: boolean;
    hangLantern?: boolean;
  }

  // Hand-composed asymmetric canopy silhouettes — ZERO flat heart/broccoli tops!
  const boughs: BoughSpec[] = golden
    ? [
        // The companion tree has a lower, spreading crown.
        { a: 0.2, reach: 0.45, yOff: 0.04, rad: 0.33, startT: 0.2, count: 22, shade: 0.92, isTop: false },
        { a: 1.55, reach: 0.42, yOff: -0.02, rad: 0.35, startT: 0.1, count: 24, shade: 0.88, isTop: false },
        { a: 2.9, reach: 0.45, yOff: 0.08, rad: 0.32, startT: 0.3, count: 22, shade: 0.94, isTop: false },
        { a: 4.35, reach: 0.36, yOff: 0.18, rad: 0.34, startT: 0.45, count: 24, shade: 1.0, isTop: true },
        { a: 5.5, reach: 0.28, yOff: 0.28, rad: 0.32, startT: 0.65, count: 24, shade: 1.02, isTop: true },
      ]
    : [
        // Grand guardian left oak: wide sheltering lower arms + staggered rounded shoulders + majestic peak
        { a: 0.35, reach: 0.56, yOff: -0.08, rad: 0.33, startT: 0.08, count: 34, shade: 0.86, isTop: false, hangLantern: true },
        { a: 1.65, reach: 0.5, yOff: -0.02, rad: 0.32, startT: 0.18, count: 30, shade: 0.88, isTop: false },
        { a: 2.85, reach: 0.58, yOff: -0.06, rad: 0.34, startT: 0.12, count: 34, shade: 0.84, isTop: false },
        { a: 4.15, reach: 0.48, yOff: 0.06, rad: 0.31, startT: 0.28, count: 30, shade: 0.92, isTop: false },
        { a: 5.35, reach: 0.44, yOff: 0.12, rad: 0.3, startT: 0.4, count: 28, shade: 0.96, isTop: true },
        // Mid-upper shoulder limbs
        { a: 0.95, reach: 0.32, yOff: 0.24, rad: 0.33, startT: 0.55, count: 34, shade: 1.0, isTop: true },
        { a: 3.35, reach: 0.34, yOff: 0.28, rad: 0.32, startT: 0.65, count: 32, shade: 1.02, isTop: true },
      ];

  for (let i = 0; i < boughs.length; i++) {
    const b = boughs[i];
    const start = t2.clone().lerp(t3, b.startT);
    const end = crownCenter.clone().add(new THREE.Vector3(
      Math.cos(b.a) * crownW * b.reach,
      b.yOff * crownH,
      Math.sin(b.a) * crownW * b.reach * 0.86
    ));
    const mid = start.clone().lerp(end, 0.48).add(new THREE.Vector3(0, 0.16 * crownH, 0));
    const limbR0 = (golden ? 0.106 : 0.145) * (1 - b.startT * 0.32);
    tree.add(buildOrganicLimb([start, mid, end], limbR0, limbR0 * 0.28, M.bark, 12, 8));

    const pillow = makeEllipsoid(snowPillowMat, mid.clone().add(new THREE.Vector3(0, 0.05 * sc, 0)), 0.17 * sc, 0.042 * sc, 0.1 * sc, 9);
    pillow.rotation.y = -b.a;
    pillow.visible = false;
    tree.add(pillow);
    branchSnowPillows.push(pillow);

    if (withLantern && b.hangLantern && !lanternAnchor) {
      lanternAnchor = mid.clone().lerp(end, 0.56);
    }
    if (withApples && appleAnchors.length < 5 && b.yOff < 0.1) {
      appleAnchors.push(mid.clone().lerp(end, 0.72).add(new THREE.Vector3(0, -0.18 * sc, 0)));
    }

    lobes.push({
      center: end.clone().sub(crownCenter),
      radius: crownW * b.rad,
      count: b.count,
      isTop: b.isTop,
      shade: b.shade,
    });

    // Secondary upward-reaching fork twig for lush rounded volume
    const sa = b.a + (i % 2 === 0 ? -0.58 : 0.58);
    const sp = mid.clone().lerp(end, 0.4);
    const se = sp.clone().add(new THREE.Vector3(
      Math.cos(sa) * crownW * 0.2,
      crownH * 0.18,
      Math.sin(sa) * crownW * 0.18
    ));
    const sm = sp.clone().lerp(se, 0.5).add(new THREE.Vector3(0, 0.07 * crownH, 0));
    tree.add(buildOrganicLimb([sp, sm, se], limbR0 * 0.42, limbR0 * 0.14, M.barkDark, 8, 6));
    lobes.push({
      center: se.clone().sub(crownCenter),
      radius: crownW * (b.rad * 0.78),
      count: Math.round(b.count * 0.65),
      isTop: true,
      shade: Math.min(1.04, b.shade + 0.06),
    });
  }

  // Tall, softly rounded apex crown peak (gives majestic natural silhouette!)
  lobes.push({
    center: new THREE.Vector3((golden ? 0.06 : -0.12) * crownW * 0.25, crownH * 0.46, 0),
    radius: crownW * (golden ? 0.4 : 0.36),
    count: golden ? 42 : 52,
    isTop: true,
    shade: 1.06,
  });
  lobes.push({
    center: new THREE.Vector3((golden ? -0.16 : 0.18) * crownW * 0.28, crownH * 0.34, 0.08 * crownW),
    radius: crownW * 0.32,
    count: golden ? 28 : 36,
    isTop: true,
    shade: 1.02,
  });

  // Alternate two flower arrangements along each branch.
  const placementsA: CanopyPlacement[] = [];
  const placementsB: CanopyPlacement[] = [];

  for (const lobe of lobes) {
    for (let i = 0; i < lobe.count; i++) {
      // Distribute nicely across the outer shell & slight depth inside each branch lobe
      const u = rng() * Math.PI * 2;
      const v = Math.acos(2 * rng() - 1);
      const r = lobe.radius * (0.36 + 0.64 * Math.cbrt(rng()));
      const pos = lobe.center.clone().add(new THREE.Vector3(
        Math.sin(v) * Math.cos(u) * r,
        Math.cos(v) * r * 0.72,
        Math.sin(v) * Math.sin(u) * r
      ));
      const spec: CanopyPlacement = {
        pos,
        center: lobe.center,
        scale: randRange(rng, 0.56, 0.94) * sc * (golden ? 0.96 : 1.02),
        rot: new THREE.Euler(randRange(rng, -0.65, 0.65), rng() * Math.PI * 2, randRange(rng, -0.65, 0.65)),
        shadeBase: lobe.shade * (.75 + rng() * .32),
      };
      if (i % 2 === 0) placementsA.push(spec);
      else placementsB.push(spec);
    }
  }

  const crownGroup = new THREE.Group();
  crownGroup.name = 'Botanical sphere-normal canopy';
  crownGroup.position.copy(crownCenter);
  tree.add(crownGroup);

  const geomA = buildMergedCanopyGeom(placementsA, crownH);
  const geomB = buildMergedCanopyGeom(placementsB, crownH);

  const matA = new THREE.MeshStandardMaterial({
    map: getTuftTex('spring', kind, 0),
    alphaTest: 0.42,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0,
  });
  const matB = new THREE.MeshStandardMaterial({
    map: getTuftTex('spring', kind, 1),
    alphaTest: 0.42,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0,
  });

  const meshA = new THREE.Mesh(geomA, matA);
  const meshB = new THREE.Mesh(geomB, matB);
  meshA.castShadow = true;
  meshA.receiveShadow = true;
  meshB.castShadow = true;
  meshB.receiveShadow = true;
  crownGroup.add(meshA, meshB);

  // Subtle winter frost leaf veil (only upper crown tufts, NO big white balloon spheres!)
  const snowTufts: CanopyPlacement[] = [];
  for (const pl of placementsA) {
    if (pl.pos.y > crownH * 0.08 && rng() < 0.42) {
      snowTufts.push({
        pos: pl.pos.clone().add(new THREE.Vector3(0, 0.12 * sc, 0)),
        center: pl.center,
        scale: pl.scale * 0.82,
        rot: pl.rot,
        shadeBase: 1.05,
      });
    }
  }
  const snowMat = new THREE.MeshStandardMaterial({
    map: getTuftTex('winter', kind, 0),
    alphaTest: 0.46,
    vertexColors: true,
    color: 0xf4f9ff,
    roughness: 0.94,
    metalness: 0,
    emissive: 0x263547,
    emissiveIntensity: 0.12,
  });
  const snowMesh = new THREE.Mesh(buildMergedCanopyGeom(snowTufts, crownH), snowMat);
  snowMesh.receiveShadow = true;
  snowMesh.visible = false;
  crownGroup.add(snowMesh);

  // Optional wrought-iron hanging lantern on the left oak
  let lantern: THREE.Group | null = null;
  if (withLantern) {
    lantern = buildHangingLantern(M);
    lantern.position.copy(lanternAnchor ?? new THREE.Vector3(crownW * 0.42, height * 0.56, crownW * 0.16));
    tree.add(lantern);
  }

  // Optional glossy Hylian apples tucked cleanly beneath the left oak limbs
  const fruit = new THREE.Group();
  if (withApples && appleAnchors.length) {
    tree.add(fruit);
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xcc2c26, roughness: 0.28, metalness: 0.04, emissive: 0x3b0806, emissiveIntensity: 0.1 });
    for (const ap of appleAnchors) {
      const ag = new THREE.Group();
      ag.position.copy(ap);
      const body = makeEllipsoid(appleMat, new THREE.Vector3(0, -0.055 * sc, 0), 0.072 * sc, 0.066 * sc, 0.072 * sc, 10);
      body.castShadow = true;
      ag.add(body);
      ag.add(makeCyl(0.006 * sc, 0.007 * sc, 0.058 * sc, M.barkDark, 5, 0, 0.015 * sc, 0));
      fruit.add(ag);
    }
  }

  function setSeason(season: SeasonId): void {
    matA.map = getTuftTex(season, kind, 0);
    matB.map = getTuftTex(season, kind, 1);
    tree.name = season === 'spring' ? (golden ? 'Blush cherry blossoms' : 'Rose cherry blossoms') : (golden ? 'Wayside cherry' : 'Grand oak');
    fruit.visible = season === 'summer' || season === 'autumn';
    snowMesh.visible = season === 'winter';
    for (const p of branchSnowPillows) p.visible = season === 'winter';
  }

  setSeason('spring');
  scene.add(tree);

  return {
    group: tree,
    setSeason,
    update(elapsed: number, nightFactor = 0) {
      const swayPhase = elapsed * 0.62 + seed * 1.4;
      crownGroup.rotation.z = Math.sin(swayPhase) * 0.012;
      crownGroup.rotation.x = Math.cos(swayPhase * 0.78) * 0.008;
      if (lantern) {
        lantern.rotation.z = Math.sin(elapsed * 1.32 + seed) * 0.06;
        lantern.rotation.x = Math.cos(elapsed * 1.02 + seed) * 0.036;
        const pt = lantern.userData.light as THREE.PointLight | undefined;
        if (pt) pt.intensity = (4.0 + nightFactor * 4.6) * (0.94 + Math.sin(elapsed * 4.7) * 0.06);
      }
    },
  };
}
