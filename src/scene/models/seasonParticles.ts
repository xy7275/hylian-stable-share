import * as THREE from 'three';
import type { SeasonId } from '../../config/seasons';
import { createRng } from '../mathHelpers';

export interface SeasonParticleSystem {
  setSeason: (season: SeasonId) => void;
  update: (
    dt: number,
    elapsed: number,
    opts?: { weatherSnow?: boolean; nightFactor?: number; dpr?: number; globe?: number }
  ) => void;
}

interface ParticleState {
  x: number;
  y: number;
  z: number;
  baseY: number;
  fallSpeed: number;
  driftX: number;
  driftZ: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spinSpeed: number;
  tier: number; // 0 = far/fine, 1 = mid/crisp, 2 = near/bokeh
}

const VERT_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSpin;
  attribute float aFlutter;
  attribute float aWarmth;
  attribute float aSoft;
  attribute vec3 aColor;

  uniform vec4 uSphere;
  uniform float uGlobe;
  uniform float uPixelRatio;
  uniform float uMinY;
  uniform float uMaxY;
  uniform float uFadeBand;
  uniform float uTime;

  varying float vAlpha;
  varying float vSpin;
  varying float vFlutter;
  varying float vWarmth;
  varying float vSoft;
  varying vec3 vColor;

  void main() {
    vec3 p = position;
    p.y += uGlobe * (position.y - uMinY) * .345;
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float hFadeIn = 1. - smoothstep(uMaxY - uFadeBand * 1.35, uMaxY, position.y);
    float hFadeOut = smoothstep(uMinY, uMinY + uFadeBand, position.y);
    float outside = smoothstep(uSphere.w - 1.4, uSphere.w - .3, distance(p, uSphere.xyz));
    vAlpha = aAlpha * hFadeIn * hFadeOut * (1. - outside * uGlobe);
    vSpin = aSpin;
    vFlutter = aFlutter + uTime * (1.2 + aSoft * 0.6);
    vWarmth = aWarmth;
    vSoft = aSoft;
    vColor = aColor;

    gl_PointSize = clamp(aSize * uPixelRatio * (1. - .32 * uGlobe), 2.0, 38.0);
  }
`;

// 0 = petal (spring), 1 = firefly (summer), 2 = leaf (autumn), 3 = snow (winter)
const FRAG_SHADER = /* glsl */ `
  uniform int uKind;
  uniform float uOpacity;
  uniform float uNightFactor;

  varying float vAlpha;
  varying float vSpin;
  varying float vFlutter;
  varying float vWarmth;
  varying float vSoft;
  varying vec3 vColor;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    float c = cos(vSpin);
    float s = sin(vSpin);
    vec2 rot = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);

    float alpha = 0.0;
    vec3 color = vColor;

    if (uKind == 3) {
      // Winter snow: crystalline hex shimmer + dreamy foreground bokeh
      float ang = atan(rot.y, rot.x);
      float hex = 0.5 + 0.5 * cos(ang * 6.0);
      float core = exp(-r * r * mix(6.4, 2.8, vSoft));
      float crystal = smoothstep(0.66, 0.14, r) * (0.28 * pow(hex, 2.6)) * (1.0 - vSoft * 0.85);
      float disc = smoothstep(1.0, mix(0.28, 0.0, vSoft), r) * mix(0.45, 0.62, vSoft);
      alpha = clamp(core * 0.82 + disc * 0.36 + crystal, 0.0, 1.0) * vAlpha * uOpacity;
      vec3 coolSnow = mix(vec3(0.86, 0.92, 1.0), vec3(0.99, 0.995, 1.0), clamp(core + crystal, 0.0, 1.0));
      float warmMix = vWarmth * (0.14 + 0.42 * uNightFactor);
      color = mix(coolSnow, vec3(1.0, 0.90, 0.72), warmMix);
    } else if (uKind == 0) {
      // Spring sakura petal: subtle notched heart-petal with 3D tumbling squash + soft bokeh
      float tumble = 0.42 + 0.58 * abs(cos(vFlutter * 1.15));
      vec2 p = vec2(rot.x * 1.08, rot.y / max(0.32, tumble) * 0.92);
      float pr = length(p * vec2(1.0, 1.38));
      // Soft sakura tip notch
      float notch = smoothstep(0.0, 0.16, abs(p.x)) * 0.06 * smoothstep(0.0, 0.35, -p.y);
      float petalShape = smoothstep(0.62, mix(0.42, 0.02, vSoft), pr + notch);
      float centerGlow = exp(-pr * pr * 4.5) * 0.25;
      float bokeh = smoothstep(1.0, 0.08, r) * 0.38 * vSoft;
      alpha = clamp(petalShape * (1.0 - vSoft * 0.45) + bokeh, 0.0, 1.0) * vAlpha * uOpacity;
      color = mix(vColor, vec3(1.0, 0.97, 0.98), clamp(centerGlow + 0.15 * (1.0 - p.y), 0.0, 0.7));
      color = mix(color, vec3(1.0, 0.89, 0.72), vWarmth * (0.08 + 0.32 * uNightFactor));
    } else if (uKind == 2) {
      // Autumn maple/oak leaf: tapered curved leaf silhouette + glowing midrib + 3D flutter
      float tumble = 0.38 + 0.62 * abs(cos(vFlutter * 1.05));
      vec2 p = vec2(rot.x * 0.96, rot.y / max(0.3, tumble) * 1.18);
      // Tapered pointed leaf envelope
      float wEnv = 0.36 * (1.0 - clamp(abs(p.x) * 2.15, 0.0, 1.0)) + 0.04;
      float lobed = 1.0 + 0.28 * cos(atan(p.y, p.x + 1e-4) * 5.0) * (1.0 - vSoft * 0.7);
      float dist = max(abs(p.x) / 0.44, abs(p.y) / max(0.06, wEnv * lobed));
      float leafShape = smoothstep(1.04, mix(0.76, 0.12, vSoft), dist);
      float midRib = smoothstep(0.045, 0.0, abs(p.y)) * smoothstep(0.42, 0.0, abs(p.x)) * (1.0 - vSoft) * 0.38;
      float bokeh = smoothstep(1.0, 0.05, r) * 0.32 * vSoft;
      alpha = clamp(leafShape * (1.0 - vSoft * 0.4) + bokeh, 0.0, 1.0) * vAlpha * uOpacity;
      color = mix(vColor, vec3(1.0, 0.88, 0.56), midRib + vWarmth * 0.24 * uNightFactor);
    } else {
      // Summer firefly: radiant warm core + soft dreamy halo + breathing twinkle
      float pulse = 0.58 + 0.42 * sin(vFlutter * 1.65);
      float core = exp(-r * r * 10.5);
      float halo = exp(-r * r * 2.6) * 0.62;
      float nightBoost = 0.72 + 0.68 * uNightFactor;
      alpha = clamp((core * 1.15 + halo) * pulse * vAlpha * uOpacity * nightBoost, 0.0, 1.0);
      color = mix(vColor, vec3(1.0, 1.0, 0.88), core * 0.75);
    }

    if (alpha < 0.015) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

interface LayerSpec {
  season: SeasonId;
  kindInt: number;
  count: number;
  spanX: number;
  spanZ: number;
  minY: number;
  maxY: number;
  baseOpacity: number;
  windX: number;
  windZ: number;
  colors: string[];
  additive?: boolean;
  seed: number;
}

const LAYER_SPECS: LayerSpec[] = [
  {
    season: 'spring',
    kindInt: 0,
    count: 285,
    spanX: 27,
    spanZ: 18,
    minY: 0.16,
    maxY: 9.8,
    baseOpacity: 0.94,
    windX: 0.34,
    windZ: 0.12,
    colors: ['#fff4f7', '#ffd1df', '#ffb5ca', '#ffe4d9', '#f7c2d6'],
    seed: 1013,
  },
  {
    season: 'summer',
    kindInt: 1,
    count: 220,
    spanX: 23,
    spanZ: 16,
    minY: 0.38,
    maxY: 6.8,
    baseOpacity: 0.98,
    windX: 0.05,
    windZ: 0.04,
    colors: ['#fff9b8', '#ffe97d', '#c5f98e', '#92f5cf'],
    additive: true,
    seed: 2027,
  },
  {
    season: 'autumn',
    kindInt: 2,
    count: 360,
    spanX: 27,
    spanZ: 18,
    minY: 0.16,
    maxY: 9.8,
    baseOpacity: 0.96,
    windX: 0.42,
    windZ: 0.14,
    colors: ['#f5b94c', '#e67d30', '#c74824', '#f7d678', '#b83722'],
    seed: 3037,
  },
  {
    season: 'winter',
    kindInt: 3,
    count: 680,
    spanX: 28,
    spanZ: 19,
    minY: 0.12,
    maxY: 10.2,
    baseOpacity: 0.96,
    windX: 0.24,
    windZ: 0.08,
    colors: ['#ffffff', '#e8f4ff', '#d5e8ff'],
    seed: 7219,
  },
];

interface LayerHandle {
  spec: LayerSpec;
  points: THREE.Points;
  geom: THREE.BufferGeometry;
  uniforms: Record<string, THREE.IUniform>;
  particles: ParticleState[];
  rng: () => number;
}

export function createSeasonParticleSystem(opts: {
  scene: THREE.Scene;
  center: THREE.Vector3;
  bounds: THREE.Sphere;
}): SeasonParticleSystem {
  const { scene, center } = opts;
  let activeSeason: SeasonId = 'spring';

  const group = new THREE.Group();
  group.name = 'Shader seasonal atmospheric particles';
  scene.add(group);

  const layers = new Map<SeasonId, LayerHandle>();
  const wrap = (val: number, min: number, span: number) => {
    while (val < min) val += span;
    while (val > min + span) val -= span;
    return val;
  };

  for (const spec of LAYER_SPECS) {
    const rng = createRng(spec.seed);
    const { count, spanX, spanZ, minY, maxY } = spec;
    const pos = new Float32Array(count * 3);
    const aSize = new Float32Array(count);
    const aAlpha = new Float32Array(count);
    const aSpin = new Float32Array(count);
    const aFlutter = new Float32Array(count);
    const aWarmth = new Float32Array(count);
    const aSoft = new Float32Array(count);
    const aColor = new Float32Array(count * 3);

    const particles: ParticleState[] = [];
    const tmpC = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const roll = rng();
      const tier = roll < 0.45 ? 0 : roll < 0.82 ? 1 : 2;
      const x = center.x + (rng() - 0.5) * spanX;
      const z = center.z + (rng() - 0.5) * spanZ;
      const y = minY + rng() * (maxY - minY);

      let size: number;
      let alpha: number;
      let fallSpeed: number;
      let swayAmp: number;
      let swayFreq: number;
      let soft: number;

      if (spec.kindInt === 1) {
        // Fireflies
        size = tier === 0 ? 7 + rng() * 5 : tier === 1 ? 12 + rng() * 6 : 19 + rng() * 8;
        alpha = tier === 0 ? 0.48 + rng() * 0.25 : tier === 1 ? 0.72 + rng() * 0.24 : 0.42 + rng() * 0.22;
        fallSpeed = 0;
        swayAmp = 0.28 + rng() * 0.34;
        swayFreq = 0.36 + rng() * 0.36;
        soft = tier === 2 ? 0.75 : 0.2;
      } else if (spec.kindInt === 3) {
        // Snow
        if (tier === 0) {
          size = 3.2 + rng() * 2.6; alpha = 0.34 + rng() * 0.28; fallSpeed = 0.24 + rng() * 0.18;
          swayAmp = 0.16 + rng() * 0.18; swayFreq = 0.45 + rng() * 0.35; soft = 0.25 + rng() * 0.25;
        } else if (tier === 1) {
          size = 5.6 + rng() * 4.4; alpha = 0.56 + rng() * 0.3; fallSpeed = 0.42 + rng() * 0.26;
          swayAmp = 0.28 + rng() * 0.26; swayFreq = 0.55 + rng() * 0.45; soft = 0.08 + rng() * 0.22;
        } else {
          size = 11.5 + rng() * 7.8; alpha = 0.24 + rng() * 0.28; fallSpeed = 0.68 + rng() * 0.34;
          swayAmp = 0.38 + rng() * 0.32; swayFreq = 0.4 + rng() * 0.35; soft = 0.72 + rng() * 0.26;
        }
      } else {
        // Spring petals & autumn leaves
        const isLeaf = spec.kindInt === 2;
        if (tier === 0) {
          size = (isLeaf ? 6.5 : 5.2) + rng() * 3.4; alpha = 0.42 + rng() * 0.25; fallSpeed = (isLeaf ? 0.38 : 0.26) + rng() * 0.18;
          swayAmp = 0.22 + rng() * 0.22; swayFreq = 0.5 + rng() * 0.4; soft = 0.24 + rng() * 0.22;
        } else if (tier === 1) {
          size = (isLeaf ? 11.5 : 9.2) + rng() * 4.8; alpha = 0.74 + rng() * 0.24; fallSpeed = (isLeaf ? 0.56 : 0.4) + rng() * 0.24;
          swayAmp = 0.34 + rng() * 0.28; swayFreq = 0.62 + rng() * 0.42; soft = 0.05 + rng() * 0.14;
        } else {
          size = (isLeaf ? 18.5 : 15.0) + rng() * 8.2; alpha = 0.26 + rng() * 0.26; fallSpeed = (isLeaf ? 0.8 : 0.58) + rng() * 0.32;
          swayAmp = 0.45 + rng() * 0.32; swayFreq = 0.45 + rng() * 0.36; soft = 0.72 + rng() * 0.24;
        }
      }

      particles.push({
        x, y, z, baseY: y,
        fallSpeed,
        driftX: (rng() - 0.5) * 0.18,
        driftZ: (rng() - 0.5) * 0.14,
        swayAmp,
        swayFreq,
        phase: rng() * Math.PI * 2,
        spinSpeed: (rng() - 0.5) * (spec.kindInt === 1 ? 0.2 : tier === 2 ? 0.6 : 1.25),
        tier,
      });

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      aSize[i] = size;
      aAlpha[i] = alpha;
      aSpin[i] = rng() * Math.PI * 2;
      aFlutter[i] = rng() * Math.PI * 2;
      aWarmth[i] = 0;
      aSoft[i] = soft;

      tmpC.set(spec.colors[i % spec.colors.length]);
      aColor[i * 3] = tmpC.r;
      aColor[i * 3 + 1] = tmpC.g;
      aColor[i * 3 + 2] = tmpC.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1));
    geom.setAttribute('aSpin', new THREE.BufferAttribute(aSpin, 1));
    geom.setAttribute('aFlutter', new THREE.BufferAttribute(aFlutter, 1));
    geom.setAttribute('aWarmth', new THREE.BufferAttribute(aWarmth, 1));
    geom.setAttribute('aSoft', new THREE.BufferAttribute(aSoft, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(aColor, 3));

    const uniforms: Record<string, THREE.IUniform> = {
      uKind: { value: spec.kindInt },
      uSphere: { value: new THREE.Vector4(...opts.bounds.center.toArray(), opts.bounds.radius) },
      uGlobe: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uMinY: { value: minY },
      uMaxY: { value: maxY },
      uFadeBand: { value: spec.kindInt === 1 ? 0.7 : 1.25 },
      uOpacity: { value: spec.baseOpacity },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT_SHADER,
      fragmentShader: FRAG_SHADER,
      transparent: true,
      depthWrite: false,
      blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    const points = new THREE.Points(geom, mat);
    points.name = `Shader particles (${spec.season})`;
    points.frustumCulled = false;
    points.renderOrder = 24;
    points.visible = false;
    group.add(points);

    layers.set(spec.season, { spec, points, geom, uniforms, particles, rng });
  }

  function updateLayer(handle: LayerHandle, dt: number, elapsed: number, nightFactor: number, dpr?: number) {
    const { spec, geom, uniforms, particles, rng } = handle;
    const clampedDt = Math.min(dt, 0.06);
    uniforms.uNightFactor.value = nightFactor;
    uniforms.uTime.value = elapsed;
    if (dpr) uniforms.uPixelRatio.value = Math.min(dpr, 2);

    const windX = spec.windX + Math.sin(elapsed * 0.21) * 0.16 + Math.sin(elapsed * 0.53 + 1.1) * 0.09;
    const windZ = spec.windZ + Math.cos(elapsed * 0.17) * 0.11;
    const halfX = spec.spanX * 0.5;
    const halfZ = spec.spanZ * 0.5;

    const posAttr = geom.attributes.position as THREE.BufferAttribute;
    const spinAttr = geom.attributes.aSpin as THREE.BufferAttribute;
    const warmAttr = geom.attributes.aWarmth as THREE.BufferAttribute;
    const pArr = posAttr.array as Float32Array;
    const sArr = spinAttr.array as Float32Array;
    const wArr = warmAttr.array as Float32Array;

    for (let i = 0; i < spec.count; i++) {
      const p = particles[i];
      if (spec.kindInt === 1) {
        // Summer fireflies: organic figure-8 hover & slow meander
        const flutterX = Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
        const flutterZ = Math.cos(elapsed * p.swayFreq * 0.8 + p.phase * 1.3) * p.swayAmp;
        pArr[i * 3] = p.x + flutterX;
        pArr[i * 3 + 1] = p.baseY + Math.sin(elapsed * 0.52 + p.phase) * 0.42;
        pArr[i * 3 + 2] = p.z + flutterZ;
        wArr[i] = 1.0;
      } else {
        const tierWindScale = p.tier === 0 ? 0.55 : p.tier === 1 ? 0.95 : 1.25;
        const flutterX = Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
        const flutterZ = Math.cos(elapsed * p.swayFreq * 0.78 + p.phase * 1.37) * p.swayAmp * 0.72;

        p.x += (windX * tierWindScale + p.driftX + flutterX * 0.35) * clampedDt;
        p.z += (windZ * tierWindScale + p.driftZ + flutterZ * 0.35) * clampedDt;
        p.y -= p.fallSpeed * (0.9 + 0.15 * Math.sin(elapsed * 0.8 + p.phase)) * clampedDt;

        p.x = wrap(p.x, center.x - halfX, spec.spanX);
        p.z = wrap(p.z, center.z - halfZ, spec.spanZ);

        if (p.y < spec.minY) {
          p.y = spec.maxY - rng() * 0.45;
          p.x = center.x + (rng() - 0.5) * spec.spanX;
          p.z = center.z + (rng() - 0.5) * spec.spanZ;
        }

        pArr[i * 3] = p.x + flutterX * 0.24;
        pArr[i * 3 + 1] = p.y;
        pArr[i * 3 + 2] = p.z + flutterZ * 0.24;
        sArr[i] += p.spinSpeed * clampedDt;

        const distSq = (p.x - center.x) ** 2 + (p.z - (center.z + 1.1)) ** 2;
        const nearY = p.y < 4.2 ? 1.0 - Math.max(0, p.y - 1.2) / 3.0 : 0.0;
        wArr[i] = Math.max(0, 1.0 - distSq / 32.0) * nearY;
      }
    }

    posAttr.needsUpdate = true;
    spinAttr.needsUpdate = true;
    warmAttr.needsUpdate = true;
  }

  return {
    setSeason(season: SeasonId) {
      activeSeason = season;
      for (const [s, h] of layers.entries()) h.points.visible = s === season;
    },
    update(dt: number, elapsed: number, uOpts = {}) {
      const weatherSnow = Boolean(uOpts.weatherSnow);
      const nightFactor = uOpts.nightFactor ?? 0;
      for (const [s, h] of layers.entries()) {
        const show = s === activeSeason || (s === 'winter' && weatherSnow);
        h.points.visible = show;
        h.uniforms.uGlobe.value = uOpts.globe ?? 0;
        if (show) updateLayer(h, dt, elapsed, nightFactor, uOpts.dpr);
      }
    },
  };
}
