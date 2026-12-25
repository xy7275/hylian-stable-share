import * as THREE from 'three';
import { batchRigid } from '../batchRigid';
import {
  createRng,
  extrudePoly,
  makeShape,
  tagInteractive,
} from '../mathHelpers';
import type { MaterialBank } from '../materials';
import { buildLotusBlossom, buildLotusBud } from './horsesAndPond';
import { BACK, BASE, BED, CAVE, FRONT, SIDE, WATER, spillDistance } from './section/layout';
import { buildRockSection, cavePicker } from './section/limestone';
import { addCascades, waterClock } from './section/cascades';
import { Scree } from './section/scree';
import { addGrotto } from './section/grotto';
import { riverbank } from './section/riverbank';

export interface TerraceBundle {
  group: THREE.Group;
  cutaway: THREE.Group;
  water: THREE.Mesh;
  snowCap: THREE.Mesh;
  moatCurve: THREE.CatmullRomCurve3;
  koiCurves: THREE.CatmullRomCurve3[];
  lotusAnchor: THREE.Vector3;
  grottoFocus: THREE.Vector3;
  hitsGrotto: (ray: THREE.Ray) => boolean;
  update: (elapsed: number, night: number) => void;
}

// Turned, dark walnut foot. Heights are relative to the underside.
const PROFILE: [number, number, number, boolean?][] = [
  [.04, 0, .18], [.196, 0, .27], [.261, .038, .35],
  [.279, .066, .52], [.279, .096, .53], [.245, .124, .48],
  [.21, .134, .18], [.21, .161, .21], [.24, .184, .48],
  [.24, .221, .48, true], [.24, .232, .43], [.24, .253, .55],
  [.285, .28, .61], [.289, .299, .67], [.273, .32, .73],
  [.054, .32, .23], [.054, .27, .23],
];

function buildTrayRim(edge: THREE.Vector2[], outer: THREE.Vector2[], M: MaterialBank) {
  const n = edge.length;
  const distance = [0];
  const normals = edge.map((p, i) => outer[i].clone().sub(p).normalize());
  for (let i = 0; i < n; i++) distance.push(distance[i] + edge[i].distanceTo(edge[(i + 1) % n]));
  const positions: number[] = [], normal: number[] = [], colors: number[] = [], uv: number[] = [];
  const wood: number[] = [], brass: number[] = [];
  let v = 0;
  for (let row = 0; row < PROFILE.length - 1; row++) {
    const [d0, y0, tint0, inlay] = PROFILE[row];
    const [d1, y1, tint1] = PROFILE[row + 1];
    const length = Math.hypot(y1 - y0, d1 - d0);
    const index = inlay ? brass : wood;
    // Separate vertices on every turned edge keep the bead and recess crisp.
    for (let i = 0; i <= n; i++) {
      const p = edge[i % n], dir = normals[i % n];
      const k = positions.length / 3;
      for (let side = 0; side < 2; side++) {
        const offset = side ? d1 : d0;
        const tint = side ? tint1 : tint0;
        positions.push(p.x + dir.x * offset, side ? y1 : y0, p.y + dir.y * offset);
        normal.push(dir.x * (y1 - y0) / length, (d0 - d1) / length, dir.y * (y1 - y0) / length);
        colors.push(tint, tint, tint);
        uv.push(distance[i] / distance[n] * 7, (v + side * length) * 0.64);
      }
      if (i < n) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    v += length;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(wood.concat(brass));
  geom.addGroup(0, wood.length, 0);
  geom.addGroup(wood.length, brass.length, 1);
  const woodFinish = M.woodPlinth.clone();
  woodFinish.roughness = .62;
  woodFinish.color.setHex(0xb3a49a);
  const rim = new THREE.Mesh(geom, [woodFinish, M.inlaidBrass]);
  rim.position.y = BASE;
  rim.name = 'Turned walnut rim with brass inlay';
  rim.receiveShadow = true;
  rim.castShadow = true;
  return rim;
}

export function buildRectangularTerrace(
  scene: THREE.Scene,
  M: MaterialBank,
  stableGroup: THREE.Group,
  waterMat: THREE.Material
): TerraceBundle {
  const root = new THREE.Group();
  root.name = 'Limestone island on walnut foot';
  scene.add(root);

  const toWorld = (lx: number, lz: number, wy = 0) => {
    const p = stableGroup.localToWorld(new THREE.Vector3(lx, wy, lz));
    return new THREE.Vector3(p.x, wy, p.z);
  };
  const toWorld2D = (pts: Array<[number, number]>) =>
    pts.map(([lx, lz]) => {
      const p = stableGroup.localToWorld(new THREE.Vector3(lx, 0, lz));
      return new THREE.Vector2(p.x, p.z);
    });

  function roundedRect(x0: number, x1: number, z0: number, z1: number, r: number, seg = 5): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    const corners: Array<[number, number, number, number]> = [
      [x1 - r, z0 + r, -Math.PI / 2, 0],
      [x1 - r, z1 - r, 0, Math.PI / 2],
      [x0 + r, z1 - r, Math.PI / 2, Math.PI],
      [x0 + r, z0 + r, Math.PI, Math.PI * 1.5],
    ];
    for (const [cx, cz, a0, a1] of corners) {
      for (let i = 0; i <= seg; i++) {
        const a = a0 + ((a1 - a0) * i) / seg;
        out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    }
    return out;
  }

  const inner = { x0: -7.6, x1: 7.6, z0: -5.55, z1: 4.55 };
  const pad = 0.55;
  const outer = { x0: inner.x0 - pad, x1: inner.x1 + pad, z0: inner.z0 - pad, z1: inner.z1 + pad };

  const innerPts = toWorld2D(roundedRect(inner.x0, inner.x1, inner.z0, inner.z1, 0.26));
  const meadowPts = toWorld2D(roundedRect(inner.x0 + 0.025, inner.x1 - 0.025, inner.z0 + 0.025, inner.z1 - 0.025, 0.23));
  const rimRaw = roundedRect(outer.x0, outer.x1, outer.z0, outer.z1, .35, 12);
  const outerPts = toWorld2D(rimRaw);
  const moatRaw = roundedRect(-SIDE, SIDE, BACK, FRONT, 0.28, 12);
  const moatPts = toWorld2D(moatRaw);
  const waterY = WATER;

  const ponds = [
    { id: 'lotus-cove', cx: -5.55, cz: 3, rx: 1.28, rz: 1.04, amp: [0.19, 0.09, 0.055], phase: [0.55, -0.5, -0.2] },
    { id: 'fern-pool', cx: 5.35, cz: -3.55, rx: 0.95, rz: 0.78, amp: [0.21, 0.1, 0], phase: [-1, 0.6, 0] },
  ];
  const pondWave = (p: typeof ponds[number], a: number) =>
    1 + p.amp[0] * Math.cos(3 * a + p.phase[0]) + p.amp[1] * Math.sin(2 * a + p.phase[1]) + p.amp[2] * Math.cos(5 * a + p.phase[2]);
  const pondPoly = (p: typeof ponds[number], scale = 1, n = 40): Array<[number, number]> => {
    const arr: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const w = pondWave(p, a) * scale;
      arr.push([p.cx + Math.cos(a) * p.rx * w, p.cz + Math.sin(a) * p.rz * w]);
    }
    return arr;
  };
  const pondHoles = ponds.map((p) => toWorld2D(pondPoly(p)));

  const floor = extrudePoly(moatPts, 0.35, 0.052, M.stoneDark);
  floor.name = 'Recessed basin';
  // The globe's snow covers the entire rock face, falls, lamp and wood tray.
  // Keep the surface and its two ponds independent of this lower assembly.
  const cutaway = new THREE.Group();
  cutaway.name = 'Rock and walnut foundation';
  cutaway.add(buildTrayRim(moatPts, outerPts, M), extrudePoly(outerPts, BED - .01, BED - BASE - .01, M.woodDark));
  root.add(floor, cutaway);

  const section = new THREE.Group();
  section.position.copy(stableGroup.position).setY(0);
  section.rotation.y = stableGroup.rotation.y;
  section.name = 'Limestone cutaway';
  cutaway.add(section);
  const outline = moatRaw.map(([x, z]) => new THREE.Vector2(x, z));
  const outward = rimRaw.map(([x, z], i) => new THREE.Vector2(x, z).sub(outline[i]).normalize());
  const stone = buildRockSection(section, outline, outward);
  const clock = waterClock();
  const rocks = new Scree();
  addCascades(section, clock, stone, rocks);
  const updateLamp = addGrotto(section, M, stone, rocks, clock);
  const ferns = riverbank(rocks);
  section.add(ferns, rocks.build(stone));
  function update(elapsed: number, night: number) {
    if (!cutaway.visible) return;
    clock.uTime.value = elapsed;
    clock.uNight.value = night;
    ferns.visible = !snowCap.visible;
    updateLamp(elapsed);
  }

  // Jade moat water
  const moatShape = makeShape(moatPts);
  const waterGeom = new THREE.ShapeGeometry(moatShape, 6);
  waterGeom.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeom, waterMat);
  water.position.y = waterY;
  water.name = 'Rectangular jade moat';
  water.receiveShadow = false;
  tagInteractive(water, 'pond');
  root.add(water);

  // Natural layered inner meadow bank wall + lush meadow top
  root.add(extrudePoly(innerPts, 0.44, 0.11, M.terraceStoneWall, { holes: pondHoles }));

  const meadow = extrudePoly(meadowPts, 0.452, 0.035, M.meadowTop, { holes: pondHoles });
  meadow.name = 'Full rectangular meadow';
  root.add(meadow);

  ponds.forEach((p, idx) => {
    const stoneRim = extrudePoly(toWorld2D(pondPoly(p, 1.11)), 0.462, 0.06, M.stoneLight, { holes: [pondHoles[idx]] });
    stoneRim.name = idx === 0 ? 'Lotus cove stone rim' : 'Garden pond stone rim';
    root.add(stoneRim);
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.96,
    metalness: 0,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowCap = extrudePoly(
    toWorld2D(roundedRect(inner.x0 + 0.09, inner.x1 - 0.09, inner.z0 + 0.09, inner.z1 - 0.09, 0.21)),
    0.457,
    0.006,
    snowMat,
    { holes: pondHoles }
  );
  snowCap.name = 'Winter snow blanket';
  snowCap.visible = false;
  root.add(snowCap);

  // Lily pads
  const lilies = new THREE.Group();
  lilies.name = 'Moat lily pads and lotus blossoms';
  root.add(lilies);
  const rng = createRng(8811);
  const padGeom = new THREE.CircleGeometry(1, 24, 0.16, Math.PI * 2 - 0.32);
  const pos = padGeom.getAttribute('position');
  for (let i = 1; i < pos.count; i++) {
    const r = 1 + Math.sin(i * 1.2) * 0.035;
    pos.setXYZ(i, pos.getX(i) * r, pos.getY(i) * r * 0.88, Math.sin(i * 0.81) * 0.02);
  }
  padGeom.computeVertexNormals();
  padGeom.rotateX(-Math.PI / 2);
  // Floating clusters leave open water in the straight stretches of the moat.
  const pads: Array<[number, number, number]> = [
    [-7.84, -3.17, 0.13], [-7.81, -2.76, 0.18], [-7.92, -2.45, 0.1],
    [-7.84, 1.72, 0.12], [-7.8, 2.15, 0.16], [-7.88, 2.45, 0.105],
    [-6.22, 4.76, 0.135], [-5.8, 4.83, 0.16], [-5.34, 4.78, 0.19],
    [-4.93, 4.87, 0.115], [-4.35, 4.77, 0.17], [-3.93, 4.85, 0.105],
    [-3.24, 4.75, 0.145], [-2.68, 4.77, 0.16], [-2.36, 4.89, 0.105],
    [1.49, 4.78, 0.12], [1.78, 4.82, 0.16], [5.4, 4.73, 0.115], [5.74, 4.79, 0.17],
    [7.84, 2.1, 0.17], [7.91, 1.7, 0.105], [7.85, 0.42, 0.15],
    [7.83, -2.35, 0.13], [7.81, -2.68, 0.17], [7.9, -3, 0.105],
    [-3, -5.78, 0.18], [-2.65, -5.88, 0.11], [3.6, -5.82, 0.15], [3.98, -5.74, 0.11],
    [-5.9, 3.45, 0.22], [-5.25, 3.55, 0.18], [-5.55, 2.85, 0.22], [-4.9, 3.05, 0.18],
    [-6.15, 3, 0.18], [-5.95, 2.65, 0.16], [-4.66, 3.25, 0.13], [-5.35, 3.85, 0.14],
    [-6.55, 2.7, 0.15], [-6.45, 3.35, 0.16], [-4.35, 2.95, 0.15],
    [5.1, -3.65, 0.18], [5.6, -3.45, 0.19], [5.45, -4.05, 0.16], [4.8, -3.45, 0.16], [5.95, -3.7, 0.16],
  ];
  pads.forEach(([x, z, s], idx) => {
    if (spillDistance(x, z) < 1.06) return;
    const padMesh = new THREE.Mesh(padGeom, M.padMats[idx % M.padMats.length]);
    padMesh.position.copy(toWorld(x, z, waterY + 0.009));
    padMesh.scale.setScalar(s);
    padMesh.rotation.y = rng() * 6.28;
    lilies.add(padMesh);
  });

  // Lotus blossoms
  const blossoms: Array<[number, number, number, number]> = [
    [-5.25, 4.84, 0.74, 1], [-4.1, 4.84, 0.58, 2], [-2.7, 4.83, 0.64, 3],
    [-7.84, 2.1, 0.72, 4], [-7.85, -2.7, 0.62, 5], [7.84, 2.2, 0.6, 6],
    [-5.55, 3.15, 0.85, 21], [-5.1, 2.95, 0.67, 22], [-5.9, 3.6, 0.64, 23],
    [5.25, -3.65, 0.78, 24], [5.6, -4.05, 0.58, 25],
  ];
  for (const [x, z, s, seed] of blossoms) {
    if (spillDistance(x, z) < 1.06) continue;
    const b = buildLotusBlossom(M, s, seed);
    b.position.copy(toWorld(x, z, waterY + 0.035));
    tagInteractive(b, 'pond');
    lilies.add(b);
  }

  for (const [x, z, s] of [[-5.75, 4.86, 0.63], [-3.35, 4.84, 0.55], [-7.84, 1.6, 0.58], [7.84, -2.5, 0.55]]) {
    if (spillDistance(x, z) < 1.06) continue;
    const bud = buildLotusBud(M, s);
    bud.position.copy(toWorld(x, z, waterY + 0.03));
    tagInteractive(bud, 'pond');
    lilies.add(bud);
  }
  batchRigid(lilies);

  const moatLoopPts = roundedRect(outer.x0 + 0.31, outer.x1 - 0.31, outer.z0 + 0.31, outer.z1 - 0.31, 0.3, 3).map(([lx, lz]) => {
    const p = stableGroup.localToWorld(new THREE.Vector3(lx, 0, lz));
    p.y = waterY + 0.12;
    return p;
  });
  const moatCurve = new THREE.CatmullRomCurve3(moatLoopPts, true, 'catmullrom', 0.08);
  const koiCurves = ponds.map((p) => {
    const pts = pondPoly(p, 0.64, 30).map(([lx, lz]) => {
      const wp = stableGroup.localToWorld(new THREE.Vector3(lx, 0, lz));
      wp.y = waterY + 0.068;
      return wp;
    });
    return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  });

  return {
    group: root, cutaway, water, snowCap, moatCurve, koiCurves,
    lotusAnchor: toWorld(-5.55, 3, .44),
    grottoFocus: toWorld(CAVE.x, FRONT - .2, CAVE.y + .08),
    hitsGrotto: cavePicker(section),
    update,
  };
}
