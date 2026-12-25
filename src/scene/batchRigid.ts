import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Only at construction, on groups whose parts never move relative to each
// other. The group's transform, seasonal materials and hit targets stay live.
export function batchRigid(group: THREE.Group, excluded: THREE.Object3D[] = []) {
  const buckets = new Map<string, THREE.Mesh[]>();
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  function collect(obj: THREE.Object3D) {
    if (!obj.visible || excluded.includes(obj)) return;
    if (obj instanceof THREE.Mesh && !obj.children.length && !Array.isArray(obj.material)
      && !obj.material.transparent && !(obj instanceof THREE.InstancedMesh) && obj.matrixWorld.determinant() > 0) {
      const geo = obj.geometry;
      const key = [obj.material.id, obj.castShadow, obj.receiveShadow, obj.renderOrder,
        obj.userData.interactiveId, !!geo.index, ...Object.keys(geo.attributes).sort()].join('/');
      const parts = buckets.get(key) ?? [];
      parts.push(obj);
      buckets.set(key, parts);
    }
    obj.children.forEach(collect);
  }
  collect(group);
  const relative = new THREE.Matrix4();
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const first = parts[0];
    const geometry = mergeGeometries(parts.map(part =>
      part.geometry.clone().applyMatrix4(relative.multiplyMatrices(inverse, part.matrixWorld))
    ));
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    mesh.userData.interactiveId = first.userData.interactiveId;
    group.add(mesh);
    for (const part of parts) part.removeFromParent();
  }
  // Prune only the now-empty static subgroups.
  function prune(parent: THREE.Object3D) {
    for (const child of [...parent.children]) {
      if (!(child instanceof THREE.Group) || excluded.includes(child)) continue;
      prune(child);
      if (!child.children.length) child.removeFromParent();
    }
  }
  prune(group);
}
