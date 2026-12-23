import * as THREE from 'three';
import { createRng } from '../mathHelpers';

export interface NaturalSnowSystem {
  points: THREE.Points;
  setVisible: (visible: boolean) => void;
  update: (dt: number, elapsed: number, opts?: { nightFactor?: number; intensity?: number; dpr?: number }) => void;
}

interface SnowParticle {
  x: number;
  y: number;
  z: number;
  fallSpeed: number;
  driftX: number;
  driftZ: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spinSpeed: number;
  tier: number; // 0 = far/fine, 1 = mid, 2 = near/bokeh
}

const VERT_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSpin;
  attribute float aWarmth;
  attribute float aSoft;

  uniform float uPixelRatio;
  uniform float uMinY;
  uniform float uMaxY;
  uniform float uFadeBand;

  varying float vAlpha;
  varying float vSpin;
  varying float vWarmth;
  varying float vSoft;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float hFadeIn = smoothstep(uMaxY, uMaxY - uFadeBand * 1.35, position.y);
    float hFadeOut = smoothstep(uMinY, uMinY + uFadeBand, position.y);
    vAlpha = aAlpha * hFadeIn * hFadeOut;
    vSpin = aSpin;
    vWarmth = aWarmth;
    vSoft = aSoft;

    gl_PointSize = clamp(aSize * uPixelRatio, 1.8, 34.0);
  }
`;

const FRAG_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform float uNightFactor;

  varying float vAlpha;
  varying float vSpin;
  varying float vWarmth;
  varying float vSoft;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    // Soft radial bokeh + subtle crystalline hexagon shimmer for crisp mid/near flakes
    float c = cos(vSpin);
    float s = sin(vSpin);
    vec2 rot = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
    float ang = atan(rot.y, rot.x);
    float hex = 0.5 + 0.5 * cos(ang * 6.0);

    float core = exp(-r * r * mix(6.4, 2.8, vSoft));
    float crystal = smoothstep(0.66, 0.14, r) * (0.28 * pow(hex, 2.6)) * (1.0 - vSoft * 0.85);
    float disc = smoothstep(1.0, mix(0.28, 0.0, vSoft), r) * mix(0.45, 0.62, vSoft);

    float alpha = clamp(core * 0.82 + disc * 0.36 + crystal, 0.0, 1.0) * vAlpha * uOpacity;
    if (alpha < 0.015) discard;

    vec3 coolSnow = mix(vec3(0.86, 0.92, 1.0), vec3(0.99, 0.995, 1.0), clamp(core + crystal, 0.0, 1.0));
    vec3 warmTint = vec3(1.0, 0.90, 0.72);
    float warmMix = vWarmth * (0.14 + 0.42 * uNightFactor);
    vec3 color = mix(coolSnow, warmTint, warmMix);

    gl_FragColor = vec4(color, alpha);
  }
`;

export function createNaturalSnowSystem(opts: {
  scene: THREE.Scene;
  center: THREE.Vector3;
  count?: number;
  spanX?: number;
  spanZ?: number;
  minY?: number;
  maxY?: number;
}): NaturalSnowSystem {
  const {
    scene,
    center,
    count = 680,
    spanX = 28,
    spanZ = 19,
    minY = 0.12,
    maxY = 10.2,
  } = opts;

  const rng = createRng(7219);
  const pos = new Float32Array(count * 3);
  const aSize = new Float32Array(count);
  const aAlpha = new Float32Array(count);
  const aSpin = new Float32Array(count);
  const aWarmth = new Float32Array(count);
  const aSoft = new Float32Array(count);

  const particles: SnowParticle[] = [];

  for (let i = 0; i < count; i++) {
    // 3 natural depth tiers: 48% fine distant powder, 36% crisp mid flakes, 16% soft large foreground bokeh
    const roll = rng();
    const tier = roll < 0.48 ? 0 : roll < 0.84 ? 1 : 2;
    const x = center.x + (rng() - 0.5) * spanX;
    const z = center.z + (rng() - 0.5) * spanZ;
    const y = minY + rng() * (maxY - minY);

    let size: number;
    let alpha: number;
    let fallSpeed: number;
    let swayAmp: number;
    let swayFreq: number;
    let soft: number;

    if (tier === 0) {
      size = 3.2 + rng() * 2.6;
      alpha = 0.34 + rng() * 0.28;
      fallSpeed = 0.24 + rng() * 0.18;
      swayAmp = 0.16 + rng() * 0.18;
      swayFreq = 0.45 + rng() * 0.35;
      soft = 0.25 + rng() * 0.25;
    } else if (tier === 1) {
      size = 5.6 + rng() * 4.4;
      alpha = 0.56 + rng() * 0.3;
      fallSpeed = 0.42 + rng() * 0.26;
      swayAmp = 0.28 + rng() * 0.26;
      swayFreq = 0.55 + rng() * 0.45;
      soft = 0.08 + rng() * 0.22;
    } else {
      size = 11.5 + rng() * 7.8;
      alpha = 0.24 + rng() * 0.28;
      fallSpeed = 0.68 + rng() * 0.34;
      swayAmp = 0.38 + rng() * 0.32;
      swayFreq = 0.4 + rng() * 0.35;
      soft = 0.72 + rng() * 0.26;
    }

    const phase = rng() * Math.PI * 2;
    const spinSpeed = (rng() - 0.5) * (tier === 2 ? 0.55 : 1.15);

    particles.push({
      x,
      y,
      z,
      fallSpeed,
      driftX: (rng() - 0.5) * 0.18,
      driftZ: (rng() - 0.5) * 0.14,
      swayAmp,
      swayFreq,
      phase,
      spinSpeed,
      tier,
    });

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    aSize[i] = size;
    aAlpha[i] = alpha;
    aSpin[i] = rng() * Math.PI * 2;
    aWarmth[i] = 0;
    aSoft[i] = soft;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geom.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1));
  geom.setAttribute('aSpin', new THREE.BufferAttribute(aSpin, 1));
  geom.setAttribute('aWarmth', new THREE.BufferAttribute(aWarmth, 1));
  geom.setAttribute('aSoft', new THREE.BufferAttribute(aSoft, 1));

  const uniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uMinY: { value: minY },
    uMaxY: { value: maxY },
    uFadeBand: { value: 1.25 },
    uOpacity: { value: 0.96 },
    uNightFactor: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT_SHADER,
    fragmentShader: FRAG_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geom, mat);
  points.name = 'Natural 3D snowfall';
  points.frustumCulled = false;
  points.renderOrder = 24;
  points.visible = false;
  scene.add(points);

  const halfX = spanX * 0.5;
  const halfZ = spanZ * 0.5;
  const wrap = (val: number, min: number, span: number) => {
    while (val < min) val += span;
    while (val > min + span) val -= span;
    return val;
  };

  return {
    points,
    setVisible(visible: boolean) {
      points.visible = visible;
    },
    update(dt: number, elapsed: number, uOpts = {}) {
      if (!points.visible) return;
      const clampedDt = Math.min(dt, 0.06);
      const nightFactor = uOpts.nightFactor ?? 0;
      const intensity = uOpts.intensity ?? 1;
      uniforms.uNightFactor.value = nightFactor;
      uniforms.uOpacity.value = Math.min(1, 0.96 * intensity);
      if (uOpts.dpr) uniforms.uPixelRatio.value = Math.min(uOpts.dpr, 2);

      // Gentle prevailing breeze with natural layered gusts
      const windX = 0.24 + Math.sin(elapsed * 0.21) * 0.16 + Math.sin(elapsed * 0.53 + 1.1) * 0.09;
      const windZ = 0.08 + Math.cos(elapsed * 0.17) * 0.11;

      const posAttr = geom.attributes.position as THREE.BufferAttribute;
      const spinAttr = geom.attributes.aSpin as THREE.BufferAttribute;
      const warmAttr = geom.attributes.aWarmth as THREE.BufferAttribute;
      const pArr = posAttr.array as Float32Array;
      const sArr = spinAttr.array as Float32Array;
      const wArr = warmAttr.array as Float32Array;

      for (let i = 0; i < count; i++) {
        const p = particles[i];
        const tierWindScale = p.tier === 0 ? 0.55 : p.tier === 1 ? 0.95 : 1.25;
        const flutterX = Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
        const flutterZ = Math.cos(elapsed * p.swayFreq * 0.78 + p.phase * 1.37) * p.swayAmp * 0.72;

        // Continuous integration — zero horizontal teleport jumps!
        p.x += (windX * tierWindScale + p.driftX + flutterX * 0.35) * clampedDt;
        p.z += (windZ * tierWindScale + p.driftZ + flutterZ * 0.35) * clampedDt;
        p.y -= p.fallSpeed * (0.9 + 0.15 * Math.sin(elapsed * 0.8 + p.phase)) * clampedDt;

        // Seamless edge wrap
        p.x = wrap(p.x, center.x - halfX, spanX);
        p.z = wrap(p.z, center.z - halfZ, spanZ);

        // Respawn softly above top fade-in band
        if (p.y < minY) {
          p.y = maxY - rng() * 0.45;
          p.x = center.x + (rng() - 0.5) * spanX;
          p.z = center.z + (rng() - 0.5) * spanZ;
        }

        pArr[i * 3] = p.x + flutterX * 0.22;
        pArr[i * 3 + 1] = p.y;
        pArr[i * 3 + 2] = p.z + flutterZ * 0.22;
        sArr[i] += p.spinSpeed * clampedDt;

        // Warm lantern halo tint for flakes drifting near the stable entrance/campfire zone
        const distSq = (p.x - center.x) ** 2 + (p.z - (center.z + 1.1)) ** 2;
        const nearY = p.y < 4.2 ? 1.0 - Math.max(0, p.y - 1.2) / 3.0 : 0.0;
        wArr[i] = Math.max(0, 1.0 - distSq / 32.0) * nearY;
      }

      posAttr.needsUpdate = true;
      spinAttr.needsUpdate = true;
      warmAttr.needsUpdate = true;
    },
  };
}
