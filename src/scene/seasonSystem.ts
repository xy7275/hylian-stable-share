import * as THREE from 'three';
import { screenToWorld } from '../config/camera';
import {
  SEASON_IDS,
  SEASON_MATERIAL_COLORS,
  SEASON_PAD_PALETTES,
  SEASON_THEMES,
  type SeasonId,
} from '../config/seasons';
import { createRng } from './mathHelpers';
import { makeSeasonParticleTex } from './textures';
import type { MaterialBank } from './materials';
import type { TerraceBundle } from './models/plinthAndTerrace';
import { createSeasonParticleSystem } from './effects/seasonParticles';
import type { HeroOakHandle } from './models/trees';

export interface SeasonSystem {
  apply: (season: SeasonId) => void;
  update: (dt: number, elapsed: number, opts?: boolean | { weatherSnow?: boolean; nightFactor?: number; dpr?: number; globe?: number }) => void;
  readonly current: SeasonId;
}

export function createSeasonSystem(opts: {
  scene: THREE.Scene;
  M: MaterialBank;
  flowers: THREE.Group;
  stableGroup: THREE.Group;
  globeBounds: THREE.Sphere;
  terrace: TerraceBundle;
  water: THREE.Mesh;
  oakHandles?: HeroOakHandle[];
  onSeasonChange?: (season: SeasonId) => void;
}): SeasonSystem {
  const { scene, M, flowers, stableGroup, terrace, water, oakHandles = [], onSeasonChange } = opts;
  let current: SeasonId = 'spring';

  // Unified Shader-driven 3D atmospheric particle system for ALL 4 seasons
  const pCenter = screenToWorld(700, 470, 3.8);
  const particles = createSeasonParticleSystem({ scene, center: pCenter, bounds: opts.globeBounds });

  // Autumn fallen leaf carpet
  const aRng = createRng(1907);
  const leafCount = 95;
  const leafPos = new Float32Array(leafCount * 3);
  const leafCol = new Float32Array(leafCount * 3);
  const leafPalette = [14047525, 15238447, 15905614, 12139552, 16175485];
  for (let i = 0; i < leafCount; i++) {
    const wp = stableGroup.localToWorld(new THREE.Vector3((aRng() - 0.5) * 13.8, 0, (aRng() - 0.5) * 9 - 0.5));
    leafPos[i * 3] = wp.x;
    leafPos[i * 3 + 1] = 0.459 + aRng() * 0.009;
    leafPos[i * 3 + 2] = wp.z;
    const c = new THREE.Color(leafPalette[i % leafPalette.length]);
    leafCol[i * 3] = c.r;
    leafCol[i * 3 + 1] = c.g;
    leafCol[i * 3 + 2] = c.b;
  }
  const carpetGeom = new THREE.BufferGeometry();
  carpetGeom.setAttribute('position', new THREE.BufferAttribute(leafPos, 3));
  carpetGeom.setAttribute('color', new THREE.BufferAttribute(leafCol, 3));
  const autumnCarpet = new THREE.Points(
    carpetGeom,
    new THREE.PointsMaterial({
      map: makeSeasonParticleTex('leaf'),
      size: 8.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      alphaTest: 0.06,
      vertexColors: true,
      toneMapped: false,
    })
  );
  autumnCarpet.name = 'Autumn fallen leaf carpet';
  autumnCarpet.visible = false;
  autumnCarpet.renderOrder = 4;
  scene.add(autumnCarpet);

  const waterUniforms = (water.material as THREE.ShaderMaterial).uniforms;

  function apply(season: SeasonId): void {
    current = season;
    const theme = SEASON_THEMES[season];
    document.documentElement.dataset.season = season;
    document.body.classList.remove('season-shift');
    void document.body.offsetWidth;
    document.body.classList.add('season-shift');

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.sky.top);

    document.querySelectorAll<HTMLButtonElement>('.season-btn').forEach((btn) => {
      const active = btn.dataset.season === season;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const cols = SEASON_MATERIAL_COLORS[season];
    for (const [k, hex] of Object.entries(cols)) {
      if (M[k]?.color) M[k].color.setHex(hex);
    }
    const pads = SEASON_PAD_PALETTES[season];
    M.padMats.forEach((mat, i) => mat.color.set(pads[i % pads.length]));

    flowers.visible = season !== 'winter';
    for (const oak of oakHandles) {
      oak.setSeason(season);
    }

    if (waterUniforms) {
      const keys = ['uDeep', 'uMid', 'uLight', 'uFoam', 'uWarm'];
      keys.forEach((k, i) => waterUniforms[k].value.set(theme.water[i]));
    }

    terrace.snowCap.visible = season === 'winter';
    autumnCarpet.visible = season === 'autumn';
    if (M.meadowTop) {
      M.meadowTop.emissive.setHex(season === 'winter' ? 0x9fb8cf : 0);
      M.meadowTop.emissiveIntensity = season === 'winter' ? 0.45 : 0;
    }

    particles.setSeason(season);
    onSeasonChange?.(season);
  }

  function update(
    dt: number,
    elapsed: number,
    optsArg: boolean | { weatherSnow?: boolean; nightFactor?: number; dpr?: number; globe?: number } = false
  ): void {
    const weatherSnow = typeof optsArg === 'boolean' ? optsArg : Boolean(optsArg.weatherSnow);
    const nightFactor = typeof optsArg === 'boolean' ? 0 : (optsArg.nightFactor ?? 0);
    const dpr = typeof optsArg === 'boolean' ? undefined : optsArg.dpr;
    const clampedDt = Math.min(dt, 0.06);

    const globe = typeof optsArg === 'boolean' ? 0 : optsArg.globe;
    particles.update(clampedDt, elapsed, { weatherSnow, nightFactor, dpr, globe });
    for (const oak of oakHandles) {
      oak.update(elapsed, nightFactor);
    }
  }

  const initParam = new URLSearchParams(location.search).get('season') as SeasonId | null;
  apply(initParam && SEASON_IDS.includes(initParam) ? initParam : 'spring');

  return {
    apply,
    update,
    get current() {
      return current;
    },
  };
}
