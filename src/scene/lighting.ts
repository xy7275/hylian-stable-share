import * as THREE from 'three';
import { SEASON_THEMES, type SeasonId } from '../config/seasons';

export interface SceneLights {
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  front: THREE.DirectionalLight;
  warmLights: THREE.PointLight[];
}

export interface TimeOfDayController {
  apply: (skyValue: number, seasonId: SeasonId) => {
    moodLabel: string;
    nightFactor: number;
    warmBoost: number;
  };
  getNightFactor: () => number;
  getWarmBoost: () => number;
  getSkyValue: () => number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const DAWN_TINT = new THREE.Color(0xffc9a8);
const DAY_TINT = new THREE.Color(0xffffff);
const DUSK_TINT = new THREE.Color(0xff9c66);
const NIGHT_TINT = new THREE.Color(0x5f7cb3);
const NIGHT_HEMI_SKY = new THREE.Color(0x3a5280);
const NIGHT_HEMI_GND = new THREE.Color(0x161924);

export interface GameClockInfo {
  text: string;
  mood: string;
  hours: number;
  minutes: number;
}

/**
 * Seamless 24h game clock mapped to skyValue (0..100):
 *   0  -> 06:00 (晨光)
 *  25  -> 12:00 (晴昼)
 *  50  -> 18:00 (暮色)
 *  75  -> 00:00 (星夜)
 * 100  -> 06:00 (破晓衔接晨光，零跳变闭环!)
 */
export function formatGameClock(skyValue: number): GameClockInfo {
  const norm = ((skyValue % 100) + 100) % 100;
  const totalMin = Math.floor(((6 + (norm / 100) * 24) % 24) * 60);
  const hours = Math.floor(totalMin / 60) % 24;
  const minutes = totalMin % 60;
  const text = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  let mood = '晴昼';
  if (hours >= 5 && hours < 8) mood = '晨光';
  else if (hours >= 8 && hours < 17) mood = '晴昼';
  else if (hours >= 17 && hours < 20) mood = '暮色';
  else mood = '星夜';
  return { text, mood, hours, minutes };
}

export function getRealWorldSkyValue(): number {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  const shifted = (h - 6 + 24) % 24;
  return (shifted / 24) * 100;
}

export function createLightingSystem(
  scene: THREE.Scene,
  lights: SceneLights,
  renderer: THREE.WebGLRenderer,
  lanternMat: THREE.MeshStandardMaterial,
  paperWinMat: THREE.MeshStandardMaterial
): TimeOfDayController {
  let currentSky = 33;
  let currentNight = 0;
  let currentWarmBoost = 1;

  const tmpSun = new THREE.Color();
  const tmpHemiSky = new THREE.Color();
  const tmpHemiGnd = new THREE.Color();
  const tmpAmb = new THREE.Color();
  const baseLanternEmissive = lanternMat.emissiveIntensity;
  const baseWinEmissive = paperWinMat.emissiveIntensity;

  function apply(skyValue: number, seasonId: SeasonId) {
    currentSky = ((skyValue % 100) + 100) % 100;
    const u = currentSky / 100;
    const theme = SEASON_THEMES[seasonId] || SEASON_THEMES.spring;
    const L = theme.light;

    let sunScale = 1;
    let hemiScale = 1;
    let ambScale = 1;
    let envScale = 0.42;
    let warmBoost = 1;
    let exposureDelta = 0;
    let nightFactor = 0;
    let sunX = -5.5;
    let sunY = 12.5;
    let sunZ = 8.5;
    let tint = DAY_TINT;
    let moodLabel = '晴昼';

    if (u < 0.14) {
      // 06:00 → 09:20 Morning Dawn seamlessly blending out of night
      const t = clamp01(u / 0.14);
      moodLabel = '晨光';
      sunScale = lerp(0.58, 1.0, t);
      hemiScale = lerp(0.68, 1.0, t);
      ambScale = lerp(0.68, 1.0, t);
      envScale = lerp(0.28, 0.44, t);
      warmBoost = lerp(1.55, 1.0, t);
      nightFactor = lerp(0.32, 0.0, t);
      exposureDelta = lerp(-0.04, 0, t);
      sunX = lerp(-11.0, -5.5, t);
      sunY = lerp(5.4, 12.5, t);
      sunZ = lerp(6.0, 8.5, t);
      tint = tmpSun.copy(DAWN_TINT).lerp(DAY_TINT, t);
    } else if (u < 0.46) {
      // 09:20 → 17:00 Bright Midday
      const t = clamp01((u - 0.14) / 0.32);
      moodLabel = '晴昼';
      sunScale = 1.0;
      hemiScale = 1.0;
      ambScale = 1.0;
      envScale = 0.44;
      warmBoost = 1.0;
      nightFactor = 0;
      sunX = lerp(-5.5, 5.2, t);
      sunY = lerp(12.5, 11.2, t);
      sunZ = lerp(8.5, 7.2, t);
      tint = tmpSun.copy(DAY_TINT);
    } else if (u < 0.62) {
      // 17:00 → 20:50 Golden Dusk
      const t = clamp01((u - 0.46) / 0.16);
      moodLabel = '暮色';
      sunScale = lerp(1.0, 0.68, t);
      hemiScale = lerp(1.0, 0.56, t);
      ambScale = lerp(1.0, 0.6, t);
      envScale = lerp(0.44, 0.22, t);
      warmBoost = lerp(1.0, 2.25, t);
      nightFactor = lerp(0.0, 0.72, t);
      exposureDelta = lerp(0, -0.04, t);
      sunX = lerp(5.2, 10.8, t);
      sunY = lerp(11.2, 5.2, t);
      sunZ = lerp(7.2, 3.0, t);
      tint = tmpSun.copy(DAY_TINT).lerp(DUSK_TINT, t);
    } else if (u < 0.86) {
      // 20:50 → 02:38 Deep Starry Night
      const t = Math.sin(clamp01((u - 0.62) / 0.24) * Math.PI);
      moodLabel = '星夜';
      sunScale = lerp(0.56, 0.34, t);
      hemiScale = lerp(0.5, 0.4, t);
      ambScale = lerp(0.54, 0.46, t);
      envScale = lerp(0.2, 0.14, t);
      warmBoost = lerp(2.25, 2.85, t);
      nightFactor = lerp(0.72, 1.0, t);
      exposureDelta = -0.02;
      sunX = lerp(10.8, 6.2, (u - 0.62) / 0.24);
      sunY = 10.5;
      sunZ = lerp(3.0, -6.0, (u - 0.62) / 0.24);
      tint = tmpSun.copy(DUSK_TINT).lerp(NIGHT_TINT, 0.72 + t * 0.28);
    } else {
      // 02:38 → 06:00 Pre-dawn smoothly reconnecting to 06:00 (u=0) with ZERO jump!
      const t = clamp01((u - 0.86) / 0.14);
      moodLabel = t < 0.5 ? '星夜' : '破晓';
      sunScale = lerp(0.56, 0.58, t);
      hemiScale = lerp(0.5, 0.68, t);
      ambScale = lerp(0.54, 0.68, t);
      envScale = lerp(0.2, 0.28, t);
      warmBoost = lerp(2.25, 1.55, t);
      nightFactor = lerp(0.72, 0.32, t);
      exposureDelta = lerp(-0.02, -0.04, t);
      sunX = lerp(6.2, -11.0, t);
      sunY = lerp(10.5, 5.4, t);
      sunZ = lerp(-6.0, 6.0, t);
      tint = tmpSun.copy(NIGHT_TINT).lerp(DAWN_TINT, t);
    }

    lights.sun.position.set(sunX, sunY, sunZ);
    lights.sun.color.setHex(L.sun).multiply(tint);
    lights.sun.intensity = L.sunI * sunScale;

    tmpHemiSky.setHex(L.hemiSky).lerp(NIGHT_HEMI_SKY, nightFactor * 0.78);
    tmpHemiGnd.setHex(L.hemiGround).lerp(NIGHT_HEMI_GND, nightFactor * 0.72);
    lights.hemi.color.copy(tmpHemiSky);
    lights.hemi.groundColor.copy(tmpHemiGnd);
    lights.hemi.intensity = L.hemi * hemiScale;

    tmpAmb.setHex(L.ambient).lerp(NIGHT_HEMI_SKY, nightFactor * 0.65);
    lights.ambient.color.copy(tmpAmb);
    lights.ambient.intensity = L.ambientI * ambScale;

    lights.fill.color.setHex(L.fill);
    lights.fill.intensity = L.fillI * lerp(1, 0.5, nightFactor);
    lights.rim.color.setHex(L.rim);
    lights.rim.intensity = L.rimI * lerp(1, 0.45, nightFactor);
    lights.front.color.setHex(L.front);
    lights.front.intensity = L.frontI * lerp(1, 0.35, nightFactor);

    scene.environmentIntensity = envScale;
    renderer.toneMappingExposure = L.exposure + exposureDelta;

    // Lanterns and windows glow warmer & brighter as night falls
    currentNight = nightFactor;
    currentWarmBoost = warmBoost;
    lanternMat.emissiveIntensity = baseLanternEmissive * (0.85 + nightFactor * 1.1);
    paperWinMat.emissiveIntensity = baseWinEmissive * (0.8 + nightFactor * 0.95);

    // Update sky CSS vars (subtle sky mood shift without crushing 3D lanterns!)
    const stage = document.getElementById('stage');
    const timeVeil = document.getElementById('timeVeil');
    if (stage) {
      stage.style.setProperty('--sky-brightness', lerp(1.02, 0.42, nightFactor).toFixed(3));
      stage.style.setProperty('--sky-saturation', lerp(1.0, 0.82, nightFactor).toFixed(3));
      const hue = u < 0.3 ? lerp(5, 0, u / 0.3) : u < 0.78 ? lerp(0, -8, (u - 0.3) / 0.48) : lerp(-8, -18, (u - 0.78) / 0.22);
      stage.style.setProperty('--sky-hue', `${hue.toFixed(2)}deg`);
      stage.style.setProperty('--sun-x', `${lerp(18, 86, clamp01(u / 0.8)).toFixed(1)}%`);
      stage.style.setProperty('--sun-y', `${(34 - Math.sin(clamp01(u / 0.8) * Math.PI) * 20).toFixed(1)}%`);
    }
    if (timeVeil) {
      timeVeil.style.opacity = (nightFactor * 0.66).toFixed(3);
    }
    document.documentElement.style.setProperty('--time-star-boost', (nightFactor * 0.65).toFixed(2));

    return { moodLabel, nightFactor, warmBoost: currentWarmBoost };
  }

  return {
    apply,
    getNightFactor: () => currentNight,
    getWarmBoost: () => currentWarmBoost,
    getSkyValue: () => currentSky,
  };
}
