import * as THREE from 'three';
import { createRng } from '../../mathHelpers';
import { BACK, FRONT, POOL, SIDE, SPILLS, Spillway, WATER } from './layout';
import type { Scree } from './scree';

// Small patches only where moisture collects. The blades, stems and trailing
// leaves share a single mesh so a distant view needs just one draw.
export function riverbank(rocks: Scree) {
  const rand = createRng(52711);
  const vertices: number[] = [], colors: number[] = [], faces: number[] = [];
  const add = (p: THREE.Vector3, color: THREE.Color) => {
    colors.push(color.r, color.g, color.b);
    vertices.push(p.x, p.y, p.z);
    return vertices.length / 3 - 1;
  };
  function leaf(start: THREE.Vector3, end: THREE.Vector3, side: THREE.Vector3, tint: THREE.Color, rise: number) {
    const center = start.clone().lerp(end, .44);
    center.y += rise;
    const a = add(start, tint.clone().multiplyScalar(.4));
    const b = add(center.clone().add(side), tint);
    const c = add(center.clone().sub(side), tint.clone().multiplyScalar(.75));
    const d = add(end, tint.clone().multiplyScalar(1.26));
    center.y += side.length() * .43;
    const e = add(center, tint);
    faces.push(a, b, e, a, e, c, b, d, e, c, e, d);
  }

  function patch(s: Spillway, x: number, y: number, depth: number, size: number, trail = 0) {
    const yaw = Math.atan2(s.nx, s.nz);
    for (let i = 0; i < 9; i++) {
      const u = x + (rand() - .5) * size * .75;
      const scale = (.055 + rand() * .09) * size;
      rocks.add(s.point(u, y - .032, depth - .042 + rand() * .087), scale * 1.44, scale * .51, scale,
        i % 3 === 0 ? 0x687339 : 0x47552e, yaw, .42);
      const root = s.point(u, y - .035, depth);
      for (let j = 0; j < 7; j++) {
        const a = rand() * Math.PI * 2;
        const spread = .067 + rand() * .122;
        const tip = s.point(u + Math.cos(a) * spread * size,
          y + (.033 + rand() * .19) * size, depth + Math.sin(a) * spread * size);
        const side = new THREE.Vector3().subVectors(tip, root).cross(new THREE.Vector3(0, 1, 0))
          .setLength((.014 + .012 * rand()) * size);
        const tint = new THREE.Color(rand() < .4 ? 0x8d9c44 : 0x5c7c34);
        leaf(root, tip, side, tint, .055 * size);
      }
    }
    for (let vine = 0; vine < trail; vine++) {
      const start = x + (rand() - .5) * size * .48;
      const length = size * (.41 + rand() * .54);
      const count = Math.floor(length / .046);
      let previous = s.point(start, y, depth);
      for (let j = 1; j <= count; j++) {
        const t = j / count;
        const u = start + .042 * Math.sin(8 * t + vine);
        const height = y + .055 - length * t * t;
        const d = depth + (1 - Math.exp(-t * 9)) * (.18 + .035 * Math.sin(11 * t + vine));
        const p = s.point(u, height, d);
        const across = new THREE.Vector3(s.nz, 0, -s.nx);
        const k = add(previous, new THREE.Color(0x44502c));
        add(previous.clone().addScaledVector(across, .011), new THREE.Color(0x44502c));
        add(p, new THREE.Color(0x586031));
        add(p.clone().addScaledVector(across, .011), new THREE.Color(0x586031));
        faces.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        const w = (.052 + rand() * .05) * (1.1 - .47 * t);
        const direction = j % 2 ? 1 : -1;
        const tip = s.point(u + direction * w * .81, height - w, d + .049);
        const side = across.multiplyScalar(w * .37);
        side.y = direction * w * .31;
        leaf(p, tip, side, new THREE.Color(rand() > .5 ? 0x778e3e : 0x49652c), .006);
        previous = p;
      }
    }
  }

  for (const [i, s] of SPILLS.entries()) {
    const sign = i % 2 ? 1 : -1;
    patch(s, sign * (s.width / 2 + .22), WATER + .11, .137, .92, 2);
    patch(s, -sign * (s.width / 2 + .17), WATER + .09, .125, .55, 1);
    patch(s, -sign * (s.width / 2 + .13), POOL + .063, .48, .58);
  }
  for (const [x, z, nx, nz, size] of [
    [-1.58, FRONT, 0, 1, .64], [3.69, FRONT, 0, 1, .87], [6.83, FRONT, 0, 1, .53],
    [SIDE, 3.74, 1, 0, .68], [-SIDE, -4.53, -1, 0, .72], [-3.37, BACK, 0, -1, .84],
  ]) {
    patch(new Spillway(x, z, nx, nz, 0, 0), 0, WATER + .091, .115, size, 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const leaves = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .94,
  }));
  leaves.name = 'Spillway ferns and maidenhair';
  leaves.receiveShadow = true;
  return leaves;
}
