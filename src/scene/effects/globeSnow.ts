import * as THREE from 'three';
import { createRng } from '../mathHelpers.ts';

// A finite bed of loose flakes, separate from the slow winter snowfall.
// Positions, currents and the glass boundary share the globe's local frame.
export function createGlobeSnow(radius: number, centerY: number) {
  const rng = createRng(2612);
  const count = 1800;
  const positions = new Float32Array(count * 3);
  const velocity = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const wall = radius - .26;
  const geom = new THREE.BufferGeometry();
  const vertices = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', vertices);
  geom.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { clock: { value: 0 }, pixels: { value: 1 }, fade: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float clock, pixels;
      varying float tilt, turn, glint, height;
      void main() {
        float phase = seed * 713.;
        turn = phase + clock * (1. + 4. * fract(phase));
        tilt = .33 + .67 * abs(sin(phase + clock * (2. + 3. * seed)));
        glint = pow(max(0., cos(turn * 1.72)), 14.);
        height = smoothstep(.54, 1.1, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = clamp((.075 + .155 * seed * seed) * pixels * (1. + .5 * glint), 2., 20.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float fade;
      varying float tilt, turn, glint, height;
      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.;
        float c = cos(turn), s = sin(turn);
        vec2 p = mat2(c, s, -s, c) * uv;
        p.y /= tilt;
        float core = 1. - smoothstep(.31, .93, length(p));
        float light = glint * max(0., 1. - length(uv) - 5. * abs(uv.x * uv.y));
        float alpha = fade * height * (core * (.52 + .43 * tilt) + light);
        if (alpha < .02) discard;
        gl_FragColor = vec4(mix(vec3(.71,.87,1.), vec3(1.,.98,.89), glint), alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const flakes = new THREE.Points(geom, mat);
  flakes.name = 'Loose snow in glass';
  flakes.frustumCulled = false;
  flakes.renderOrder = 25;
  flakes.visible = false;
  let spin = 0;

  function reset() {
    flakes.visible = false;
    spin = 0;
    velocity.fill(0);
    for (let i = 0; i < count; i++) {
      const angle = rng() * 2 * Math.PI;
      const r = Math.sqrt(8 + rng() * 84);
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = .54;
      positions[i * 3 + 2] = Math.sin(angle) * r;
    }
  }
  for (let i = 0; i < count; i++) seeds[i] = rng();
  reset();

  // The water lags behind the shake. Reversals stir the existing cloud
  // instead of spawning a fresh sheet at the top of the glass.
  function shake(dx: number, dz: number, strength: number, direction: number) {
    spin = THREE.MathUtils.clamp(spin + direction * strength * 1.45, -2.2, 2.2);
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      if (rng() > strength * 1.22) continue;
      const lift = 1 - .8 * THREE.MathUtils.smoothstep(positions[k + 1], .54, centerY + 4);
      const push = strength * (3 + 7 * rng());
      velocity[k] = .42 * velocity[k] + push * (dx + 1.3 * (rng() - .5));
      velocity[k + 1] = Math.min(22, .32 * velocity[k + 1] + lift * strength * (5 + 17 * rng()));
      velocity[k + 2] = .42 * velocity[k + 2] + push * (dz + 1.3 * (rng() - .5));
    }
    flakes.visible = true;
  }

  function step(dt: number, pixels: number, fade: number) {
    if (!flakes.visible) return;
    if (!fade) { reset(); return; }
    mat.uniforms.pixels.value = pixels;
    mat.uniforms.fade.value = fade;
    const t = mat.uniforms.clock.value += dt;
    spin *= Math.exp(-1.55 * dt);
    let active = 0;
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      let x = positions[k], y = positions[k + 1], z = positions[k + 2];
      if (y <= .54 + 1e-5 && velocity[k + 1] <= 0) continue;
      const seed = seeds[i];
      const phase = seed * 307 + t * (1.5 + seed);
      const current = spin * (.48 + .5 * Math.cos(y * .6 + t) + .24 * seed);
      const drag = 1.25 + .62 * seed;
      let vx = velocity[k] + dt * drag * (z * current + .6 * Math.sin(phase + z) - velocity[k]);
      let vz = velocity[k + 2] + dt * drag * (-x * current + .53 * Math.cos(phase + x) - velocity[k + 2]);
      let vy = velocity[k + 1] - dt * drag * (velocity[k + 1] + 1.12 + seed);
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;

      // Remove outward momentum at the curved glass, retaining tangential
      // velocity so the current curls up the sides and across the top.
      const dy = y - centerY;
      const r2 = x * x + dy * dy + z * z;
      if (r2 > wall * wall) {
        const impulse = 1.18 * Math.max(0, vx * x + vy * dy + vz * z) / r2;
        vx -= impulse * x;
        vy -= impulse * dy;
        vz -= impulse * z;
        const s = wall / Math.sqrt(r2);
        x *= s;
        y = centerY + dy * s;
        z *= s;
      }
      if (y <= .54) {
        y = .54;
        vx = vy = vz = 0;
      } else active++;
      positions[k] = x; positions[k + 1] = y; positions[k + 2] = z;
      velocity[k] = vx; velocity[k + 1] = vy; velocity[k + 2] = vz;
    }
    vertices.needsUpdate = true;
    flakes.visible = active > 0;
  }

  return { flakes, shake, step };
}
