import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createDioramaCamera, orbitFlight } from '../src/config/camera.ts';
import { createGlobeSnow } from '../src/scene/effects/globeSnow.ts';

test('a low flight to the opposite view keeps its orbit, even if interrupted', () => {
  const camera = createDioramaCamera();
  const target = new Vector3(0, 1, 0);
  camera.position.set(0, 3, 25);
  const back = { pos: new Vector3(1, 5, -28), target: new Vector3(1, 2, 0), zoom: .9 };
  const front = { pos: camera.position.clone(), target: target.clone(), zoom: 1 };
  for (const [destination, steps] of [[back, 48], [front, 100], [back, 100]]) {
    const fly = orbitFlight(camera, target, destination, 1000);
    const start = performance.now();
    for (let step = 0; step <= steps; step++) {
      fly(start + 10 * step);
      assert.ok(camera.position.distanceTo(target) >= 25);
    }
    if (steps === 100) {
      assert.ok(camera.position.distanceTo(destination.pos) < 1e-6);
      assert.ok(target.distanceTo(destination.target) < 1e-6);
      assert.equal(camera.zoom, destination.zoom);
    }
  }
});

test('turning across the azimuth seam takes the short arc', () => {
  const camera = createDioramaCamera();
  camera.position.set(-1, 2, -25);
  const target = new Vector3();
  const fly = orbitFlight(camera, target, { pos: new Vector3(1, 2, -25), target, zoom: 1 }, 1000);
  fly(performance.now() + 500);
  assert.ok(camera.position.z < -24);
});

test('shaken snow stays inside the glass, settles and resets on exit', () => {
  const snow = createGlobeSnow(10.88, 3.98);
  const p = snow.flakes.geometry.attributes.position;
  assert.equal(snow.flakes.visible, false);
  snow.shake(.8, -.2, 1, 1);
  let peak = 0;
  for (let frame = 0; frame < 400; frame++) {
    if (frame === 18) snow.shake(-1, 0, 1, -1);
    snow.step(.05, 30, 1);
    for (let i = 0; i < p.count; i++) {
      assert.ok(Math.hypot(p.getX(i), p.getY(i) - 3.98, p.getZ(i)) < 10.88);
      peak = Math.max(peak, p.getY(i));
    }
  }
  assert.ok(peak > 10);
  assert.equal(snow.flakes.visible, false);
  snow.shake(0, 1, 1, 1);
  snow.step(.04, 30, 1);
  assert.equal(snow.flakes.visible, true);
  snow.step(.04, 30, 0);
  assert.equal(snow.flakes.visible, false);
});
