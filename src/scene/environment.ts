import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Generates a lightweight procedural environment map so brass bells, iron pots,
 * plaques, and Christmas baubles catch warm believable reflections without any external HDR.
 */
export function setupProceduralEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): { dispose: () => void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  return {
    dispose: () => {
      scene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
    },
  };
}
