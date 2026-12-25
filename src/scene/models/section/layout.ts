import * as THREE from 'three';

// All heights are world elevations, with the plan in the stable's local XZ frame.
export const WATER = .405;
export const BASE = -2.04;
export const BED = BASE + .32;
export const POOL = WATER - .75 * (WATER - BASE);
export const CAVE = { x: .78, y: -.94, rx: 1.94, ry: .77, floor: -1.385 };
export const FRONT = 5.03;
export const SIDE = 8.08;
export const BACK = -6.03;

// The normal points out of the cliff. 'across' increases to the viewer's right
// when the waterfall is seen head-on.
export class Spillway {
  constructor(
    readonly x: number, readonly z: number,
    readonly nx: number, readonly nz: number,
    readonly width: number, readonly seed: number
  ) { }

  point(across: number, y: number, out: number) {
    return new THREE.Vector3(
      this.x + this.nz * across + this.nx * out, y,
      this.z - this.nx * across + this.nz * out
    );
  }
}

export const SPILLS = [
  new Spillway(-4.74, FRONT, 0, 1, 1.91, 73),
  new Spillway(SIDE, -.82, 1, 0, 1.23, 391),
  new Spillway(2.16, BACK, 0, -1, 1.54, 212),
  new Spillway(-SIDE, -.63, -1, 0, .93, 47),
];

// Normalised distance from the thalweg, shared by rocks and waterside plants.
export function spillDistance(x: number, z: number) {
  let min = Infinity;
  for (const s of SPILLS) {
    const dx = x - s.x, dz = z - s.z;
    if (Math.abs(dx * s.nx + dz * s.nz) < .7) {
      min = Math.min(min, Math.abs(dx * s.nz - dz * s.nx) * 2 / s.width);
    }
  }
  return min;
}
