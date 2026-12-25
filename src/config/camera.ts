import * as THREE from 'three';

export const REF_WIDTH = 1329;
export const REF_HEIGHT = 1080;
export const PIXELS_PER_UNIT = 77.85;

export const CAM_RIGHT = new THREE.Vector3(0.834, 0, -0.552).normalize();
const RAW_UP = new THREE.Vector3(-0.392, 0.767, -0.508).normalize();
export const CAM_UP = RAW_UP.clone().addScaledVector(CAM_RIGHT, -RAW_UP.dot(CAM_RIGHT)).normalize();
export const CAM_DIR = new THREE.Vector3().crossVectors(CAM_RIGHT, CAM_UP).normalize();

export const VIEW_OFFSET_X = 1.4030094000515527;
export const VIEW_OFFSET_Y = 0.8766742816984203;
export const WORLD_PIVOT = new THREE.Vector3(0, 1.5, 0);

export const VIEW_WORLD_W = REF_WIDTH / PIXELS_PER_UNIT;
export const VIEW_WORLD_H = REF_HEIGHT / PIXELS_PER_UNIT;
export const ELEVATION_PX_FACTOR = PIXELS_PER_UNIT * CAM_UP.y;

// Dimensions in world units, unobstructed edges as fractions of the canvas.
export interface SceneViewport {
  width: number;
  height: number;
  left: number;
  top: number;
  bottom: number;
  shiftX: number;
  shiftY: number;
}

export function frameViewport(
  camera: THREE.OrthographicCamera, view: SceneViewport,
  blend = 0, centerX = 0, centerY = 0, scale = 1
) {
  // Release the overview's toolbar clearance when moving into a close-up.
  const overview = 1 - THREE.MathUtils.smoothstep(camera.zoom, 1, 1.38);
  const x = THREE.MathUtils.lerp(VIEW_OFFSET_X + view.shiftX * overview, centerX, blend);
  const y = THREE.MathUtils.lerp(VIEW_OFFSET_Y + view.shiftY * overview, centerY, blend);
  const left = x - view.width * scale / 2, right = x + view.width * scale / 2;
  const top = y + view.height * scale / 2, bottom = y - view.height * scale / 2;
  if (camera.left === left && camera.right === right && camera.top === top && camera.bottom === bottom) return;
  camera.left = left;
  camera.right = right;
  camera.top = top;
  camera.bottom = bottom;
  camera.updateProjectionMatrix();
}

export function projectScreenToGround(px: number, py: number): { x: number; z: number } {
  const rx = CAM_RIGHT.x;
  const rz = CAM_RIGHT.z;
  const ux = -CAM_UP.x;
  const uz = -CAM_UP.z;
  const dx = (px - REF_WIDTH / 2) / PIXELS_PER_UNIT + VIEW_OFFSET_X;
  const dy = (py - REF_HEIGHT / 2) / PIXELS_PER_UNIT - CAM_UP.y * WORLD_PIVOT.y - VIEW_OFFSET_Y;
  const det = rx * uz - rz * ux;
  return {
    x: (dx * uz - rz * dy) / det,
    z: (rx * dy - dx * ux) / det,
  };
}

export function screenToWorld(px: number, py: number, y = 0): THREE.Vector3 {
  const ground = projectScreenToGround(px, py + ELEVATION_PX_FACTOR * y);
  return new THREE.Vector3(ground.x, y, ground.z);
}

export function screenPolygonTo2D(points: Array<[number, number]>, y = 0): THREE.Vector2[] {
  return points.map(([px, py]) => {
    const g = projectScreenToGround(px, py + ELEVATION_PX_FACTOR * y);
    return new THREE.Vector2(g.x, g.z);
  });
}

export function createDioramaCamera(): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(
    -VIEW_WORLD_W / 2 + VIEW_OFFSET_X,
    VIEW_WORLD_W / 2 + VIEW_OFFSET_X,
    VIEW_WORLD_H / 2 + VIEW_OFFSET_Y,
    -VIEW_WORLD_H / 2 + VIEW_OFFSET_Y,
    0.05,
    90
  );
  camera.position.copy(WORLD_PIVOT).addScaledVector(CAM_DIR, 28);
  camera.lookAt(WORLD_PIVOT);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

export function getViewBasis(viewDir: THREE.Vector3): { right: THREE.Vector3; up: THREE.Vector3; dir: THREE.Vector3 } {
  const dir = viewDir.clone().normalize();
  const worldUp = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  return { right, up, dir };
}

/**
 * Compute an OrthographicCamera `target` so `focusWorld` lands at the viewport center
 * (plus optional world-unit shifts along the camera's own right/up axes), accurately
 * compensating for `VIEW_OFFSET_X/Y` scaled by `zoom`.
 */
export function computeOrthoTargetForView(
  focusWorld: THREE.Vector3,
  viewDir: THREE.Vector3,
  screenShiftX = 0,
  screenShiftY = 0,
  zoom = 1
): THREE.Vector3 {
  const { right, up } = getViewBasis(viewDir);
  const invZ = 1 / Math.max(0.15, zoom);
  return focusWorld
    .clone()
    .addScaledVector(right, -(VIEW_OFFSET_X * invZ + screenShiftX))
    .addScaledVector(up, -(VIEW_OFFSET_Y * invZ + screenShiftY));
}

export interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
}

// Fly around the subject. A straight chord between opposite viewpoints can
// put the near plane through the globe, especially after a low manual orbit.
export function orbitFlight(camera: THREE.OrthographicCamera, target: THREE.Vector3,
  destination: CameraPreset, duration: number) {
  const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
  const to = new THREE.Spherical().setFromVector3(destination.pos.clone().sub(destination.target));
  const angle = to.theta - from.theta;
  const sweep = Math.atan2(Math.sin(angle), Math.cos(angle));
  const startTarget = target.clone();
  const startZoom = camera.zoom;
  const start = performance.now();
  return (now: number) => {
    const t = THREE.MathUtils.smoothstep(now - start, 0, duration);
    target.lerpVectors(startTarget, destination.target, t);
    camera.position.setFromSphericalCoords(
      THREE.MathUtils.lerp(from.radius, to.radius, t),
      THREE.MathUtils.lerp(from.phi, to.phi, t),
      from.theta + sweep * t
    ).add(target);
    camera.zoom = THREE.MathUtils.lerp(startZoom, destination.zoom, t);
    camera.updateProjectionMatrix();
    return t === 1;
  };
}

export function buildCameraPresets(stableGroup: THREE.Group, grottoFocus: THREE.Vector3): Record<string, CameraPreset> {
  const center = stableGroup.localToWorld(new THREE.Vector3(0, 3.15, -0.05));
  const refDir = new THREE.Vector3(0.44, 0.3, 0.84).normalize();
  const refTarget = computeOrthoTargetForView(center.clone().add(new THREE.Vector3(0, -1.69, 0)), refDir);

  // Traveler preset: closer & lower greeting view facing STABLE entrance & campfire
  const travelerFocus = stableGroup.localToWorld(new THREE.Vector3(0.7, 1.55, 1.55));
  const travelerDir = new THREE.Vector3(0.32, 0.14, 0.94).normalize();
  const travelerTarget = computeOrthoTargetForView(travelerFocus, travelerDir, 0, 0, 1.78);

  const grottoDir = new THREE.Vector3(-.114, .205, 1).normalize().applyQuaternion(stableGroup.quaternion);
  const grottoTarget = computeOrthoTargetForView(grottoFocus, grottoDir, .205);

  const backDir = new THREE.Vector3(-0.55, 0.34, -0.76).normalize();
  const leftDir = new THREE.Vector3(-0.92, 0.34, 0.1).normalize();
  const rightDir = new THREE.Vector3(0.9, 0.34, -0.18).normalize();
  const topDir = new THREE.Vector3(0.07, 1, 0.27).normalize();

  const backTarget = computeOrthoTargetForView(center.clone().add(new THREE.Vector3(0, -1.76, 0)), backDir, 0, 0, 0.9);
  const leftTarget = computeOrthoTargetForView(center.clone().add(new THREE.Vector3(0, -1.1, 0)), leftDir, 0, 0, 0.82);
  const rightTarget = computeOrthoTargetForView(center.clone().add(new THREE.Vector3(0, -1.1, 0)), rightDir, 0, 0, 0.82);
  const topTarget = computeOrthoTargetForView(center.clone().add(new THREE.Vector3(0, -1.4, 0)), topDir, 0, 0, 0.72);

  const reference: CameraPreset = {
    pos: refTarget.clone().addScaledVector(refDir, 25),
    target: refTarget,
    zoom: 1,
  };

  return {
    reference,
    grotto: {
      pos: grottoTarget.clone().addScaledVector(grottoDir, 20),
      target: grottoTarget,
      zoom: 4.42,
    },
    traveler: {
      pos: travelerTarget.clone().addScaledVector(travelerDir, 22),
      target: travelerTarget,
      zoom: 1.78,
    },
    overlook: {
      pos: WORLD_PIVOT.clone().addScaledVector(CAM_DIR, 28),
      target: WORLD_PIVOT.clone(),
      zoom: 0.74,
    },
    back: {
      pos: backTarget.clone().addScaledVector(backDir, 28),
      target: backTarget,
      zoom: 0.9,
    },
    left: {
      pos: leftTarget.clone().addScaledVector(leftDir, 28),
      target: leftTarget,
      zoom: 0.82,
    },
    right: {
      pos: rightTarget.clone().addScaledVector(rightDir, 28),
      target: rightTarget,
      zoom: 0.82,
    },
    top: {
      pos: topTarget.clone().addScaledVector(topDir, 26),
      target: topTarget,
      zoom: 0.72,
    },
    hero: reference,
    gamelow: reference,
  };
}
