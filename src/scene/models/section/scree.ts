import * as THREE from 'three';
import { createRng } from '../../mathHelpers';

// Chunky fractured stone, with flat bedding planes on top and underneath.
// Share the geometry across all the pools, the cave and the eroded lip.
export class Scree {
  private rand = createRng(9163);
  private stones: { frame: THREE.Matrix4; tint: THREE.Color }[] = [];

  add(p: THREE.Vector3, rx: number, ry: number, rz: number, tint: number, yaw = 0, slope = .18) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(
      (this.rand() - .5) * slope, yaw + (this.rand() - .5) * .63, (this.rand() - .5) * slope, 'YXZ'
    ));
    matrix.scale(new THREE.Vector3(rx, ry, rz));
    matrix.setPosition(p);
    this.stones.push({ frame: matrix, tint: new THREE.Color(tint).multiplyScalar(.74 + .49 * this.rand()) });
  }

  build(stone: THREE.MeshStandardMaterial) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const tint: number[] = [];
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const scale = 1 + .084 * Math.sin(x * 10 + z * 9) + .051 * Math.cos(z * 11 + y * 5);
      const cap = THREE.MathUtils.clamp(y * 1.32, -.71, .77 + .12 * x);
      pos.setXYZ(i, (x + y * .16) * scale, cap, z * scale);
      g.getAttribute('uv').setXY(i, (x - z) * .085, (y - x * .2) * .109);
      const light = .68 + .34 * cap;
      tint.push(light, light, light);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, stone, this.stones.length);
    this.stones.forEach(({ frame, tint }, i) => {
      mesh.setMatrixAt(i, frame);
      mesh.setColorAt(i, tint);
    });
    mesh.name = 'Water-worn scree';
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
