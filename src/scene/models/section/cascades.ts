import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../mathHelpers';
import { BED, POOL, SPILLS, WATER, type Spillway } from './layout';
import type { Scree } from './scree';

export const waterNoise = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
      mix(hash(i+vec2(0.,1.)), hash(i+1.),f.x),f.y);
  }
`;

export function waterClock() {
  return { uTime: { value: 0 }, uNight: { value: 0 }, uLamp: { value: 1 } };
}
export type WaterClock = ReturnType<typeof waterClock>;

// The vertical UV is flight time, not height. This lets the sheet fold over
// the sill and stretches the flecks and streaks as the water accelerates.
function curtain(clock: WaterClock) {
  const mat = new THREE.ShaderMaterial({
    uniforms: clock,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec4 aFlow;
      varying vec2 vUv;
      varying vec2 vStream;
      void main() {
        vUv = uv;
        // Match streak density to physical width, even on a single thin thread.
        vStream = aFlow.zw;
        float v = uv.y, t = v * 6. - uTime * 8.;
        float p = uv.x * 26. * vStream.y + vStream.x;
        vec3 pt = position;
        float ripple = sin(p + t) + .59 * sin(2.7*p - t*.8) + .35 * sin(5.5*p - t);
        pt.xz += aFlow.xy * (.007 + .012 * v) * ripple * smoothstep(-.08,.32,v);
        pt.xz += vec2(aFlow.y,-aFlow.x) * ripple * (.006 + .01*vStream.y) * smoothstep(-.01,.79,v);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pt, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight;
      varying vec2 vUv;
      varying vec2 vStream;
      ${waterNoise}
      void main() {
        float v = vUv.y, t = uTime;
        float x = vUv.x * vStream.y + vStream.x;
        float flow = v - t * 1.29;
        float swirl = noise(vec2(x * 11., flow * 4.));
        float s = x + .049 * (swirl - .5) + .009 * sin(v * 10. - t * 7. + x * 37.);
        float ridges = noise(vec2(s * 16., flow * 3.4));
        float lace = noise(vec2(s * 56., flow * 9.));
        float spark = noise(vec2(s * 116., flow * 28.));
        float bead = smoothstep(.74,.9,lace * .6 + spark * .4);
        float rim = abs(2.*vUv.x - 1.) + .074 * (lace-.5) + .045 * (swirl-.5);
        float mist = smoothstep(.7,1.,v + .23*(swirl-.5));
        float fold = exp(-pow(abs(v - .098 + .111 * (swirl-.5)) * 11., 2.));
        float ribbon = smoothstep(.59, .91, .62 * ridges + .38 * lace);
        float breakUp = smoothstep(.12, .46, ridges * .73 + swirl * .27 + .06);
        float edge = smoothstep(.87, .994, rim) * smoothstep(.02,.32,v);
        float white = clamp(.27 * fold + .81 * mist + .87 * ribbon + .43 * bead + .37 * edge,0.,1.);
        vec3 jade = mix(vec3(.005,.185,.184), vec3(.14,.695,.74), .15 + .75*swirl);
        vec3 col = mix(jade, vec3(.87,.99,1.), white);
        float lip = 1. - smoothstep(.0,.28,v);
        float opacity = (.33 + .27 * lace + .42 * white) * mix(.13,1.,breakUp);
        opacity = mix(opacity, .87, lip);
        col = mix(col, vec3(.005,.24,.23), .52 * lip * (1. - white));
        opacity *= (1. - smoothstep(.9, 1.022, rim)) * smoothstep(-.345,-.04,v);
        col *= mix(vec3(1.),vec3(.31,.46,.65),uNight);
        gl_FragColor = vec4(col, opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  mat.forceSinglePass = true;
  return mat;
}

function pool(clock: WaterClock) {
  return new THREE.ShaderMaterial({
    uniforms: clock, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight;
      varying vec2 vUv;
      ${waterNoise}
      void main() {
        vec2 p = vUv;
        vec2 uv = p * vec2(7.,21.);
        float t = uTime;
        float a = noise(uv + vec2(0.,-2.7*t));
        float b = noise(uv * 3.8 - vec2(1.,-3.7)*t);
        float edge = length(vec2(max(0., abs(p.x) - .69)*.62,p.y-.49));
        float foam = 1. - smoothstep(.045,.256,edge + .12*(a-.5));
        float rings = pow(.5+.5*cos(edge * 58. + 3.5*a - 5.8*t), 6.);
        vec3 col = mix(vec3(.008,.13,.142),vec3(.045,.46,.48), .8*a);
        col += vec3(.66,.87,.9) * (foam * (.52+.43*b) + .48 * rings * b);
        col *= mix(vec3(1.),vec3(.28,.45,.61),uNight);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

// An irregular rock bowl projects from the lowest stratum. It receives
// the water above the wood and conceals the submerged edge of the sheet.
function catchment(s: Spillway, parent: THREE.Group, stone: THREE.MeshStandardMaterial,
  water: THREE.Material, rocks: Scree) {
  const rand = createRng(s.seed);
  const reach = s.width * .5 + .39;
  const basin = new THREE.PlaneGeometry(1, 1, 34, 1);
  const cols: number[] = [];
  // Turn down sharply inside the lip. Sloping directly to the back would
  // cause long, thin stone triangles to cut through the foam at the impact.
  const profile = [
    [-.11, BED - .02], [.28, BED - .013], [.62, POOL - .185],
    [.833, POOL - .102], [.75, POOL + .034], [.637, POOL - .068], [-.14, POOL - .083],
  ];
  const shelf = new THREE.PlaneGeometry(1, 1, 34, profile.length - 1);
  for (let i = 0; i <= 34; i++) {
    const x = i / 17 - 1;
    const limit = Math.sqrt(Math.max(0, 1 - x ** 4));
    const r = limit * (1 + .047 * Math.sin(x * 8 + s.seed) + .067 * rand());
    const u = x * reach;
    const sun = .79 + rand() * .24;
    const taper = .052 * Math.abs(x) ** 3;
    for (const [j, [out, h]] of profile.entries()) {
      const v = s.point(u, h + (rand() - .5) * .061, out * r - taper);
      const k = j * 35 + i;
      shelf.attributes.position.setXYZ(k, v.x, v.y, v.z);
      shelf.attributes.uv.setXY(k, u * .14, (.11 + h) * .38);
      const c = new THREE.Color(j === 4 ? 0x706557 : 0x514a45).multiplyScalar(sun);
      cols[k * 3] = c.r;
      cols[k * 3 + 1] = c.g;
      cols[k * 3 + 2] = c.b;
    }
    for (const j of [0, 1]) {
      const out = j ? .75 * r - taper : -.16;
      const v = s.point(u, POOL, out);
      basin.attributes.position.setXYZ(j * 35 + i, v.x, v.y, v.z);
      basin.attributes.uv.setXY(j * 35 + i, u * 2 / s.width, out);
    }
    const yaw = Math.atan2(s.nx, s.nz);
    if (i % 3 === 0 || Math.abs(x) > .75) {
      rocks.add(s.point(u, POOL - .155 + rand() * .054, r * .335), .21 + rand() * .25,
        .075 + rand() * .081, .27 + rand() * .18, rand() < .4 ? 0x4d4849 : 0x62534a, yaw, .24);
    }
    const size = .056 + rand() ** 2 * .085 + .148 * Math.abs(x) ** 3;
    rocks.add(s.point(u, POOL - .036 + .053 * Math.abs(x) ** 3, r * .772), size * 1.67, size * .79, size,
      rand() > .66 ? 0x68604e : 0x48504d, yaw, .43);
  }
  shelf.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  shelf.computeVertexNormals();
  basin.computeVertexNormals();
  const ledge = new THREE.Mesh(shelf, stone);
  ledge.name = 'Eroded plunge shelf';
  ledge.receiveShadow = true;
  const waterline = new THREE.Mesh(basin, water);
  waterline.name = 'Plunge pool';
  parent.add(ledge, waterline);
}

// One draw for the fine back-spray at all four impacts. Each mote follows
// a short, independent ballistic arc and shrinks as it re-enters the pool.
function spray(clock: WaterClock) {
  const rand = createRng(9285);
  const vertices: number[] = [], vectors: number[] = [], phases: number[] = [];
  for (const s of SPILLS) {
    for (let i = 0; i < s.width * 57; i++) {
      const start = s.point((rand() - .5) * s.width * .96, POOL, .39 + rand() * .167);
      const offset = s.point((rand() - .5) * .37, .046 + rand() ** 3 * .218, (rand() - .34) * .38);
      vertices.push(...start.toArray());
      vectors.push(offset.x - s.x, offset.y, offset.z - s.z);
      phases.push(rand(), 1.7 + rand() * 1.73, .011 + rand() ** 2 * .029);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('aJump', new THREE.Float32BufferAttribute(vectors, 3));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { ...clock, uPixels: { value: 60 } },
    vertexShader: /* glsl */ `
      uniform float uTime, uPixels;
      attribute vec3 aPhase, aJump;
      varying float vAlpha;
      void main() {
        float t = fract(aPhase.x + uTime * aPhase.y);
        float h = 4.*t*(1.-t);
        vec3 p = position + aJump*vec3(t,h,t);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_PointSize = max(1., aPhase.z * uPixels * (.58+.53*h));
        vAlpha = .82 * h;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      uniform float uNight;
      void main() {
        float d = length(gl_PointCoord-.5);
        gl_FragColor = vec4(vec3(.84,.97,1.)*(1.-.52*uNight), vAlpha * (1.-smoothstep(.22,.5,d)));
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(g, mat);
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer, _scene, camera) => {
    mat.uniforms.uPixels.value = .5 * renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5];
  };
  points.renderOrder = 6;
  points.name = 'Suspended spray';
  return points;
}

export function addCascades(parent: THREE.Group, clock: WaterClock,
  stone: THREE.MeshStandardMaterial, rocks: Scree) {
  const sheet = curtain(clock);
  const poolMat = pool(clock);
  const shoreMat = stone.clone();
  shoreMat.side = THREE.DoubleSide;
  for (const s of SPILLS) {
    catchment(s, parent, shoreMat, poolMat, rocks);
    const rand = createRng(s.seed);
    const yaw = Math.atan2(s.nx, s.nz);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const r = .094 + .121 * rand();
        rocks.add(s.point(side * (.5 * s.width + .04 + rand() * .23),
          WATER + .03 - i * .084, .04 + rand() * .089), r * 1.43, r * .7, r * 1.42,
          i === 0 ? 0x677240 : 0x675e4b, yaw, .5);
      }
    }
    // A broad stream, a thinner separated tongue, and a few trailing threads.
    const cut = .42 + .26 * rand();
    const streams = s.width < 1 ? [[-.43, .05], [.12, .42]]
      : [[-.466, cut - .523], [cut - .485, .396], [.42, .456]];
    const sheets: THREE.BufferGeometry[] = [];
    for (const [k, [lo, hi]] of streams.entries()) {
      // Start with a continuous sheet over the lip and let air enter
      // between adjacent streams only after the water starts to fall.
      const lipLo = k ? (lo + streams[k - 1][1]) / 2 - .009 : lo;
      const lipHi = k < streams.length - 1 ? (hi + streams[k + 1][0]) / 2 + .009 : hi;
      const width = s.width * (hi - lo);
      const n = Math.ceil(width * 32) + 3;
      const g = new THREE.PlaneGeometry(1, 1, n, 32);
      const flows: number[] = [];
      const seed = rand() * 13;
      const landing = .392 + .117 * rand();
      for (let j = 0; j <= 32; j++) {
        const t = (j - 8) / 23;
        const split = THREE.MathUtils.smoothstep(t, .035, .47);
        const start = THREE.MathUtils.lerp(lipLo, lo, split);
        const end = THREE.MathUtils.lerp(lipHi, hi, split);
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const wave = Math.sin(17 * u + seed) + .53 * Math.cos(u * 29 - t * 4);
          const out = t < 0 ? .068 + t * .97
            : .068 + landing * (t + .19 * Math.sin(t * Math.PI))
              + (wave * .028 + .017 * Math.sin(t * 6)) * Math.sin(t * 2.5);
          const pos = (start + (end - start) * u) * s.width;
          const across = pos * (1 - .13 * Math.sin(Math.max(t, 0) * 2.61))
            + .02 * wave * Math.sin(t * 3) + .035 * Math.sin(seed + t * 7) * t;
          const y = t < 0 ? WATER + .006 - .01 * Math.exp(t * 19) :
            WATER - .004 - (WATER - POOL) * (.096 * t + .904 * t * t);
          const pt = s.point(across, y, out);
          const index = (n + 1) * j + i;
          g.attributes.position.setXYZ(index, pt.x, pt.y, pt.z);
          g.attributes.uv.setXY(index, u, t);
          flows.push(s.nx, s.nz, seed, Math.max(.09, width));
        }
      }
      g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flows, 4));
      sheets.push(g);
    }
    // Batch the strands of each fall, keeping the four faces independently culled.
    const mesh = new THREE.Mesh(mergeGeometries(sheets), sheet);
    mesh.name = 'Spillway veil';
    mesh.renderOrder = 5;
    parent.add(mesh);
  }
  parent.add(spray(clock));
}
