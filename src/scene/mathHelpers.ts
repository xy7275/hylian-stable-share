import * as THREE from 'three';

export interface AnimatedEntry {
  type: 'float' | 'smoke' | 'mote' | 'flags';
  object?: THREE.Object3D;
  baseY?: number;
  speed?: number;
  phase?: number;
  amp?: number;
  puffs?: THREE.Mesh[];
  mote?: THREE.Mesh;
  basePos?: THREE.Vector3;
  flags?: THREE.Mesh[];
}

export interface DioramaState {
  scene: THREE.Scene | null;
  time: number;
  animated: AnimatedEntry[];
  water: THREE.Mesh | null;
  mistGroup: THREE.Group | null;
}

export function createRng(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randRange = (rng: () => number, min: number, max: number) => min + (max - min) * rng();
export const pick = <T>(rng: () => number, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

export function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

export function rgba(r: number, g: number, b: number, a = 1): string {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

export function makeShape(pts: THREE.Vector2[]): THREE.Shape {
  const shape = new THREE.Shape();
  pts.forEach((p, idx) => (idx === 0 ? shape.moveTo(p.x, -p.y) : shape.lineTo(p.x, -p.y)));
  shape.closePath();
  return shape;
}

export function makePath(pts: THREE.Vector2[]): THREE.Path {
  const path = new THREE.Path();
  pts.forEach((p, idx) => (idx === 0 ? path.moveTo(p.x, -p.y) : path.lineTo(p.x, -p.y)));
  path.closePath();
  return path;
}

export function makeBox(
  w: number, h: number, d: number,
  mat: THREE.Material,
  x = 0, y = 0, z = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function addBox(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  mat: THREE.Material,
  x = 0, y = 0, z = 0
): THREE.Mesh {
  const mesh = makeBox(w, h, d, mat, x, y, z);
  parent.add(mesh);
  return mesh;
}

export function makeCyl(
  rTop: number, rBot: number, h: number,
  mat: THREE.Material,
  seg = 12, x = 0, y = 0, z = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeTube(
  points: THREE.Vector3[],
  radius: number,
  mat: THREE.Material,
  opts: { segments?: number; radial?: number; closed?: boolean; cast?: boolean } = {}
): THREE.Mesh {
  const { segments = 32, radial = 6, closed = false, cast = true } = opts;
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5);
  const geom = new THREE.TubeGeometry(curve, segments, radius, radial, closed);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

export function alignRod(mesh: THREE.Object3D, p1: THREE.Vector3, p2: THREE.Vector3): THREE.Object3D {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function makeStrut(
  p1: THREE.Vector3, p2: THREE.Vector3, r: number, mat: THREE.Material, seg = 6
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeTaperedRod(
  p1: THREE.Vector3, p2: THREE.Vector3, rBot: number, rTop: number, mat: THREE.Material, seg = 9
): THREE.Mesh {
  const len = p1.distanceTo(p2);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  alignRod(mesh, p1, p2);
  return mesh;
}

export function makeEllipsoid(
  mat: THREE.Material,
  pos: THREE.Vector3,
  sx: number, sy: number, sz: number,
  seg = 16
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(8, seg - 4)), mat);
  mesh.position.copy(pos);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makePipeFrame(
  points: THREE.Vector3[],
  radius: number,
  mat: THREE.Material,
  opts: { closed?: boolean; radial?: number } = {}
): THREE.Group {
  const { closed = false, radial = 6 } = opts;
  const g = new THREE.Group();
  const n = points.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i].clone();
    const b = points[(i + 1) % n].clone();
    g.add(makeStrut(a, b, radius, mat, radial));
    if (closed || i > 0) {
      const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 7, 5), mat);
      joint.position.copy(a);
      g.add(joint);
    }
  }
  if (closed && points[0]) {
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 7, 5), mat);
    joint.position.copy(points[0]);
    g.add(joint);
  }
  return g;
}

export function extrudePoly(
  pts: THREE.Vector2[],
  topY: number,
  height: number,
  mat: THREE.Material,
  opts: {
    holes?: THREE.Vector2[][];
    bevel?: boolean;
    bevelThickness?: number;
    bevelSize?: number;
    castShadow?: boolean;
    receiveShadow?: boolean;
  } = {}
): THREE.Mesh {
  const shape = makeShape(pts);
  if (opts.holes) {
    for (const h of opts.holes) shape.holes.push(makePath(h));
  }
  const bevelThickness = opts.bevelThickness ?? 0.035;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    steps: 1,
    curveSegments: 8,
    bevelEnabled: !!opts.bevel,
    bevelThickness,
    bevelSize: opts.bevelSize ?? 0.035,
    bevelSegments: 2,
  });
  geom.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = topY - height - (opts.bevel ? bevelThickness : 0);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  return mesh;
}

export function shrinkPoly(pts: THREE.Vector2[], amount: number): THREE.Vector2[] {
  const center = new THREE.Vector2();
  pts.forEach((p) => center.add(p));
  center.multiplyScalar(1 / pts.length);
  return pts.map((p) => p.clone().sub(center).multiplyScalar(1 - amount).add(center));
}

export function scalePoly(pts: THREE.Vector2[], factor: number): THREE.Vector2[] {
  const center = new THREE.Vector2();
  pts.forEach((p) => center.add(p));
  center.multiplyScalar(1 / pts.length);
  return pts.map((p) => p.clone().sub(center).multiplyScalar(factor).add(center));
}

export function makeGlowMaterial(color = 0xffcf79, opacity = 0.7): THREE.SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  const c = new THREE.Color(color);
  const r = c.r * 255;
  const g = c.g * 255;
  const b = c.b * 255;
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(0.22, `rgba(${r},${g},${b},.65)`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},.18)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity,
    color: 0xffffff,
  });
}

export function addGlowSprite(
  parent: THREE.Object3D,
  pos: THREE.Vector3,
  scale: number,
  color = 0xffcf79,
  opacity = 0.6
): THREE.Sprite {
  const sprite = new THREE.Sprite(makeGlowMaterial(color, opacity));
  sprite.position.copy(pos);
  sprite.scale.setScalar(scale);
  sprite.renderOrder = 20;
  parent.add(sprite);
  return sprite;
}

export function tagInteractive(obj: THREE.Object3D, id: string): void {
  obj.traverse((child) => {
    child.userData.interactiveId = id;
  });
}

export function makeRibbonGeom(pts: THREE.Vector2[], width: number, uvScale = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) acc += p.distanceTo(pts[i - 1]);
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2);
    const nz = (dx / len) * (width / 2);
    pos.push(p.x + nx, 0, p.y + nz, p.x - nx, 0, p.y - nz);
    uv.push(0, acc * uvScale, 1, acc * uvScale);
    if (i < pts.length - 1) {
      idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

export const polarPos = (r: number, angle: number, y = 0) =>
  new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
