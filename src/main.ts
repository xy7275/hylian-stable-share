import './styles/tokens.css';
import './styles/stage.css';
import './styles/hud.css';
import './styles/panels.css';
import './styles/modals.css';
import './styles/guestbook.css';
import './styles/christmas.css';
import './styles/responsive.css';

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import {
  CAM_DIR,
  frameViewport,
  VIEW_WORLD_H,
  VIEW_WORLD_W,
  WORLD_PIVOT,
  buildCameraPresets,
  type CameraPreset,
  orbitFlight,
  computeOrthoTargetForView,
  createDioramaCamera,
  screenToWorld,
} from './config/camera';
import {
  ACTION_TOASTS,
  CHRISTMAS_IDLE_QUOTES,
  IDLE_QUOTES,
  TOUR_STOPS,
  type HotspotDef,
} from './config/hotspots';
import { SEASON_THEMES, type SeasonId } from './config/seasons';
import { createAmbientAudio, type MusicStatus } from './audio/ambientAudio';
import { createGameStore } from './game/state';
import { initCookingMiniGame } from './game/cooking';
import { createKorokSystem } from './game/korok';
import { initHorseBondUI } from './game/horseBond';
import { initJournalModal } from './ui/journalModal';
import { createLightingSystem, formatGameClock, getRealWorldSkyValue } from './scene/lighting';
import { setupProceduralEnvironment } from './scene/environment';
import { addGlowSprite, createRng, type DioramaState } from './scene/mathHelpers';
import { createMaterials } from './scene/materials';
import { createWaterMaterial } from './scene/effects/waterShader';
import { buildDawnMotes, buildKoiSchool, buildMoon } from './scene/models/horsesAndPond';
import { buildRectangularTerrace } from './scene/models/plinthAndTerrace';
import { buildSnowGlobe } from './scene/models/snowGlobe';
import { buildChristmasScene } from './scene/models/christmas';
import { createSeasonSystem } from './scene/seasonSystem';
import { buildStableScene } from './scene/models/stable';
import { buildTentInterior } from './scene/models/tentInterior';
import { initGuestbook } from './ui/guestbook';
import { createMistCanvas } from './scene/effects/mistCanvas';
import { createPhotoWallController } from './ui/photoWall';
import { initPostcardModal } from './ui/postcard';

const query = new URLSearchParams(location.search);
const isShot = query.has('shot');
const initialView = query.get('view') || 'reference';
if (isShot) document.body.classList.add('shot');

const loadingEl = document.getElementById('loading')!;
const errorEl = document.getElementById('errorPanel')!;

function reportError(err: unknown) {
  console.error(err);
  errorEl.style.display = 'block';
  errorEl.textContent = `场景初始化出错：${err instanceof Error ? err.stack || err.message : String(err)}`;
  document.body.classList.remove('shot');
  document.body.style.overflow = 'auto';
  loadingEl.classList.add('done');
}

window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

// Toast helper
const toastEl = document.createElement('div');
toastEl.id = 'toast';
document.body.appendChild(toastEl);
Object.assign(toastEl.style, {
  position: 'fixed',
  left: '50%',
  bottom: '104px',
  transform: 'translate(-50%, 10px)',
  zIndex: '60',
  padding: '8px 14px',
  borderRadius: '999px',
  background: 'rgba(34, 34, 35, .86)',
  color: '#ffe9ce',
  fontSize: '11.5px',
  letterSpacing: '.04em',
  opacity: '0',
  transition: 'opacity .25s, transform .25s',
  pointerEvents: 'none',
  maxWidth: 'min(420px, calc(100vw - 32px))',
  textAlign: 'center',
  backdropFilter: 'blur(10px)',
  border: '1px solid rgba(255,224,180,.2)',
  userSelect: 'none',
});
let toastTimer = 0;
function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.style.opacity = '1';
  toastEl.style.transform = 'translate(-50%, 0)';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.style.opacity = '0';
    toastEl.style.transform = 'translate(-50%, 10px)';
  }, 2900);
}

// Floating glyph FX layer
const fxLayer = document.createElement('div');
fxLayer.id = 'fxLayer';
fxLayer.setAttribute('aria-hidden', 'true');
document.body.appendChild(fxLayer);

// Renderer, Scene, Camera, Controls
const canvas = document.getElementById('scene') as HTMLCanvasElement;
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (err) {
  reportError(err);
  throw err;
}
renderer.setClearColor(0, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
setupProceduralEnvironment(renderer, scene);

const dioramaState: DioramaState = { scene, time: 0, animated: [], water: null, mistGroup: null };
const camera = createDioramaCamera();
const viewport = { width: 0, height: 0, left: 0, top: 0, bottom: 1, shiftX: 0, shiftY: 0 };
const topActions = document.querySelector('.top-actions')!;
let moonCeiling = 0;
function measureSky() {
  moonCeiling = (topActions.getBoundingClientRect().bottom + 16) / Math.max(1, window.innerHeight);
}
new ResizeObserver(measureSky).observe(topActions);
const mistCanvasEl = document.getElementById('mistCanvas') as HTMLCanvasElement;
const mist = createMistCanvas(mistCanvasEl);

const interiorCamera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.05, 40);
let inInterior = false;

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  interiorCamera.aspect = aspect;
  interiorCamera.updateProjectionMatrix();
  const targetAspect = VIEW_WORLD_W / VIEW_WORLD_H;
  let vw: number;
  let vh: number;
  if (aspect >= targetAspect) {
    vh = VIEW_WORLD_H;
    vw = vh * aspect;
  } else {
    vw = VIEW_WORLD_W;
    vh = vw / aspect;
  }
  if (w <= 640 && aspect < 1) {
    // Keep both front corners in view on a narrow screen.
    vw *= 1.075;
    vh = vw / aspect;
  }
  measureSky();
  // Measure the actual toolbar bounds once per resize, including wrapped controls.
  const rail = document.querySelector('.left-rail')!.getBoundingClientRect();
  const seasons = document.querySelector('.season-bar')!.getBoundingClientRect();
  const dock = document.querySelector('.dock')!.getBoundingClientRect();
  const railBelow = rail.width > w / 2;
  viewport.left = isShot || railBelow ? .03 : (rail.right + 12) / w;
  viewport.top = isShot ? .07 : Math.min(.32, (seasons.bottom + 12) / h);
  viewport.bottom = isShot ? .93 : Math.max(.72, ((railBelow ? rail.top : dock.top) - 12) / h);
  viewport.shiftX = viewport.shiftY = 0;
  // The tray and its projecting rock pools span about 18 by 11.4 units
  // in the reference view. Keep them inside the usable desktop area.
  if (!isShot && w > 760) {
    vh = Math.max(vh,
      11.58 / (viewport.bottom - viewport.top),
      18.1 / (aspect * (.982 - viewport.left))
    );
    vw = vh * aspect;
    viewport.shiftX = Math.min(0, (.5 - viewport.left) * vw - 9.1);
    viewport.shiftY = (viewport.top + viewport.bottom - 1) * .5 * vh + .076;
  }
  viewport.width = vw;
  viewport.height = vh;
  frameViewport(camera, viewport);
}
handleResize();
window.addEventListener('resize', handleResize);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.56;
controls.zoomSpeed = 0.85;
controls.panSpeed = 0.8;
controls.minZoom = 0.55;
controls.maxZoom = 5.2;
// Orthographic magnification is independent of distance. Keep the camera
// clear of the glass even when orbiting from a close-up like the brass bell.
controls.minDistance = 22;
controls.minPolarAngle = 0.16;
controls.maxPolarAngle = 1.49;
controls.target.copy(WORLD_PIVOT);
controls.screenSpacePanning = true;
controls.autoRotateSpeed = 0.72;
controls.update();

const interiorControls = new OrbitControls(interiorCamera, canvas);
interiorControls.enabled = false;
interiorControls.enableDamping = true;
interiorControls.dampingFactor = 0.08;
interiorControls.enablePan = false;
interiorControls.enableZoom = true;
interiorControls.minDistance = 0.65;
interiorControls.maxDistance = 1.78;
interiorControls.minPolarAngle = 0.85;
interiorControls.maxPolarAngle = 1.98;
interiorControls.rotateSpeed = 0.52;

// Lights
const hemiLight = new THREE.HemisphereLight(0xffe9d3, 0x4b3328, 1.62);
scene.add(hemiLight);
const ambLight = new THREE.AmbientLight(0xffd7c2, 0.33);
scene.add(ambLight);
const sunLight = new THREE.DirectionalLight(0xffe098, 2.45);
sunLight.position.set(-5.5, 12.5, 8.5);
sunLight.target.position.set(0, 0.7, -1.2);
scene.add(sunLight.target);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -10.5;
sunLight.shadow.camera.right = 10.5;
sunLight.shadow.camera.top = 10.5;
sunLight.shadow.camera.bottom = -10.5;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 34;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.025;
sunLight.shadow.radius = 3;
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x9adcd1, 0.52);
fillLight.position.set(7, 4.5, -6.5);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0xffb58f, 0.72);
rimLight.position.set(-8, 4, -5);
scene.add(rimLight);
const frontLight = new THREE.DirectionalLight(0xffdfab, 0.42);
frontLight.position.set(4, 3.5, 11);
scene.add(frontLight);

const warmLights: THREE.PointLight[] = [];
const addWarmLight = (pos: THREE.Vector3, intensity: number, distance = 3.3, color = 0xffae5e) => {
  const pl = new THREE.PointLight(color, intensity, distance, 2);
  pl.position.copy(pos);
  pl.userData.baseIntensity = intensity;
  scene.add(pl);
  warmLights.push(pl);
  return pl;
};

// Build scene content (cleanly no ./assets/ external 404 requests!)
const M = createMaterials();
const waterMat = createWaterMaterial();
const { bundle: rt, groundY } = buildStableScene(scene, M, dioramaState);
const tentInterior = buildTentInterior(rt.group, M);
const terrace = buildRectangularTerrace(scene, M, rt.group, waterMat);
dioramaState.water = terrace.water;
scene.updateMatrixWorld(true);

const moon = buildMoon(scene, camera);
buildDawnMotes(scene, dioramaState);

const mistGroup = new THREE.Group();
mistGroup.name = 'Soft dawn mist';
scene.add(mistGroup);
dioramaState.mistGroup = mistGroup;
for (const [px, py, y, sc, col, op] of [
  [300, 360, 2.3, 4.6, 0xffdace, 0.075],
  [1030, 372, 2.5, 4, 0xffd9b1, 0.06],
  [520, 455, 1.2, 3.4, 0xffe2d2, 0.055],
  [1060, 610, 1, 3.2, 0xffd0bd, 0.055],
]) {
  addGlowSprite(mistGroup, screenToWorld(px, py, y), sc, col, op);
}

for (const wa of rt.warmAnchors) {
  addWarmLight(rt.group.localToWorld(wa.local.clone()), wa.intensity, wa.distance, wa.color || 0xffae5e);
}

const lighting = createLightingSystem(
  scene,
  { hemi: hemiLight, ambient: ambLight, sun: sunLight, fill: fillLight, rim: rimLight, front: frontLight, warmLights },
  renderer,
  M.lanternPaper,
  M.paperWindow
);

let fireLit = false;
let currentWeather: 'clear' | 'rain' | 'snow' = 'clear';
let christmasOn = false;

const globe = buildSnowGlobe(scene, rt.group, M, terrace.cutaway);
const seasons = createSeasonSystem({
  globeBounds: globe.bounds,
  scene,
  M,
  flowers: rt.flowers,
  stableGroup: rt.group,
  terrace,
  water: terrace.water,
  oakHandles: rt.oakHandles,
  onSeasonChange: (s) => {
    lighting.apply(lighting.getSkyValue(), s);
    renderer.shadowMap.needsUpdate = true;
  },
});

const christmas = buildChristmasScene({
  scene,
  stableGroup: rt.group,
  horse: rt.horse,
  horse2: rt.horse2,
  trees: rt.trees,
  groundY,
  M,
});

const { group: koiGroup, koi } = buildKoiSchool(scene, terrace.koiCurves);

// Presets (with distinct reference & traveler views!)
const presets = buildCameraPresets(rt.group, terrace.grottoFocus);
let camAnim: ReturnType<typeof orbitFlight> | null = null;
let buttonZoom: number | null = null;
controls.addEventListener('start', () => {
  camAnim = buttonZoom = null;
});

function snapCamera(p: CameraPreset) {
  camera.position.copy(p.pos);
  controls.target.copy(p.target);
  camera.zoom = p.zoom;
  camera.updateProjectionMatrix();
  controls.update();
}
snapCamera(presets[initialView] || presets.reference);

// World anchors
const toStableWorld = (v: THREE.Vector3) => rt.group.localToWorld(v.clone());
const anchorHead = toStableWorld(rt.anchors.head);
const anchorTent = toStableWorld(rt.anchors.tent);
const anchorEntrance = toStableWorld(rt.anchors.entrance);
const anchorCamp = toStableWorld(rt.anchors.camp);
const anchorWagon = toStableWorld(rt.anchors.wagon);
const anchorHorse = rt.horse.localToWorld(new THREE.Vector3(0, 0.92, 0));
const anchorPond = terrace.lotusAnchor;

const bellPos = rt.bellGroup
  ? rt.bellGroup.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.075, 0))
  : anchorEntrance.clone();
// Low-angle slightly right-offset view directly beneath the STABLE sign so the brass bell is completely unobstructed
const bellViewDir = rt.frontDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.31);
bellViewDir.y = 0.13;
bellViewDir.normalize();
const bellZoom = 3.45;
const bellCloseView = {
  target: computeOrthoTargetForView(bellPos, bellViewDir, 0.35, -0.05, bellZoom),
  dir: bellViewDir,
  dist: 12,
  zoom: bellZoom,
};

// Lantern celebration ring
const ringGroup = new THREE.Group();
ringGroup.name = 'Tent lantern ring';
ringGroup.visible = false;
rt.group.add(ringGroup);
const ringSprites: Array<{ sprite: THREE.Sprite; angle: number; phase: number }> = [];
const ringColors = [0xffcf8d, 0x7ed8c8, 0xffb178, 0xffe2aa];
for (let i = 0; i < 22; i++) {
  const a = (i / 22) * Math.PI * 2;
  const sp = addGlowSprite(ringGroup, new THREE.Vector3(Math.cos(a) * 2.83, 2.16 + Math.sin(a * 3) * 0.19, Math.sin(a) * 2.83), 0.86, ringColors[i % 4], 0);
  ringSprites.push({ sprite: sp, angle: a, phase: i * 0.71 });
}

// Rest poses (hero oak trees handle gentle canopy & lantern sway internally)
// Explicitly select ONLY tagged spoked wagon wheels (fixes bug where the hanging lantern spun like a wheel!)
const wagonWheels: THREE.Object3D[] = [];
let wagonLantern: THREE.Object3D | null = null;
for (const c of rt.wagonGroup.children) {
  if (c.userData.isWagonWheel) wagonWheels.push(c);
  if (c.userData.isWagonLantern) wagonLantern = c;
}
const wheelRestZ = wagonWheels.map((w) => w.rotation.z);
const bellDomeGroup = (rt.bellGroup?.userData.bellDomeGroup as THREE.Object3D | undefined) || null;
const bellPlunger = (rt.bellGroup?.userData.bellPlunger as THREE.Object3D | undefined) || null;
const rest = {
  head: rt.head.rotation.clone(),
  horse: rt.horse.rotation.clone(),
  horsePos: rt.horse.position.clone(),
  horse2: rt.horse2.rotation.clone(),
  horse2Pos: rt.horse2.position.clone(),
  bell: rt.bellGroup?.rotation.clone(),
  pot: rt.potGroup.rotation.clone(),
  wagon: rt.wagonGroup.rotation.clone(),
  wagonPos: rt.wagonGroup.position.clone(),
};

// Floating glyphs helper
const tmpProj = new THREE.Vector3();
function spawnGlyphs(
  worldPos: THREE.Vector3,
  glyphs: string[],
  opts: { count?: number; spread?: number; rise?: number; color?: string[] } = {}
) {
  const { count = 8, spread = 36, rise = 90, color = ['#ffe3a2'] } = opts;
  tmpProj.copy(worldPos).project(camera);
  if (tmpProj.z < -1 || tmpProj.z > 1) return;
  const cx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
  const cy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    el.className = 'floating-glyph';
    el.textContent = glyphs[i % glyphs.length];
    el.style.left = `${cx + (Math.random() - 0.5) * spread * 2}px`;
    el.style.top = `${cy + (Math.random() - 0.5) * spread}px`;
    el.style.color = color[i % color.length];
    el.style.fontSize = `${13 + Math.random() * 14}px`;
    el.style.setProperty('--rise', `${-rise * (0.7 + Math.random() * 0.65)}px`);
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 58}px`);
    el.style.animationDelay = `${i * 55}ms`;
    fxLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 2200 + i * 55);
  }
}

// Audio system (multi-track looping playlist + dropdown + exclusive campfire ambience mode)
const musicBtn = document.getElementById('toggleMusic')!;
const musicLabel = document.getElementById('musicLabel')!;
const bgmArrowBtn = document.getElementById('toggleBgmMenu')!;
const bgmMenuEl = document.getElementById('bgmMenu')!;
const bgmListEl = document.getElementById('bgmList')!;
const bgmLoopBtn = document.getElementById('bgmLoopBtn')!;

let currentMusicStatus: MusicStatus = 'idle';

function renderBgmMenu() {
  const activeId = audio.getTrackId();
  bgmListEl.replaceChildren();
  for (const track of audio.getTracks()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bgm-item${track.id === activeId ? ' active' : ''}`;
    btn.innerHTML = `<strong><span>${track.title}</span><span>${track.id === activeId ? '♫' : ''}</span></strong><small>${track.subtitle}</small>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (christmasOn && track.id !== 'christmas-eve') xmasMusicTouched = true;
      autoMusicWanted = true;
      audio.setTrack(track.id, true);
      if (audio.isCampfireActive) {
        audio.setCampfireNoise(false);
      }
      renderBgmMenu();
      showToast(`切换曲目：《${track.title}》`);
      bgmMenuEl.hidden = true;
      bgmArrowBtn.classList.remove('open');
      bgmArrowBtn.setAttribute('aria-expanded', 'false');
    });
    bgmListEl.appendChild(btn);
  }
  bgmLoopBtn.textContent = audio.getLoopMode() === 'playlist' ? '🔁 列表循环' : '🔂 单曲循环';
}

function updateMusicButtonUI(st: MusicStatus) {
  currentMusicStatus = st;
  musicBtn.classList.toggle('playing', st === 'playing');
  musicBtn.classList.toggle('campfire', st === 'campfire');
  musicBtn.classList.toggle('waiting', st === 'idle' || st === 'blocked');
  musicBtn.classList.toggle('off', st === 'muted' || st === 'unavailable');
  musicBtn.setAttribute('aria-pressed', st === 'playing' || st === 'campfire' ? 'true' : 'false');
  const shortTitle = audio.getCurrentTrack().title.split('·')[0].trim();
  musicLabel.textContent =
    st === 'campfire' ? '🔥 柴火声' :
    st === 'playing' ? `♪ ${shortTitle}` :
    st === 'muted' ? 'BGM · 已静' :
    st === 'unavailable' ? 'BGM · 暂歇' :
    st === 'blocked' ? 'BGM · 轻触开启' : 'BGM · 待奏';
}

const audio = createAmbientAudio(
  (st) => {
    updateMusicButtonUI(st);
  },
  () => {
    updateMusicButtonUI(currentMusicStatus);
    renderBgmMenu();
  }
);
let autoMusicWanted = true;
updateMusicButtonUI('idle');
renderBgmMenu();

bgmArrowBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const nextOpen = bgmMenuEl.hidden;
  bgmMenuEl.hidden = !nextOpen;
  bgmArrowBtn.classList.toggle('open', nextOpen);
  bgmArrowBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  if (nextOpen) renderBgmMenu();
});
bgmLoopBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const next = audio.getLoopMode() === 'playlist' ? 'single' : 'playlist';
  audio.setLoopMode(next);
  renderBgmMenu();
  showToast(next === 'playlist' ? '已切换为多首列表循环' : '已切换为单曲循环');
});
window.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement | null;
  if (!bgmMenuEl.hidden && !target?.closest?.('#musicGroup')) {
    bgmMenuEl.hidden = true;
    bgmArrowBtn.classList.remove('open');
    bgmArrowBtn.setAttribute('aria-expanded', 'false');
  }
}, { capture: true, passive: true });

musicBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (audio.isCampfireActive) {
    leaveFireSound();
    return;
  }
  if (christmasOn) xmasMusicTouched = true;
  if (audio.playing) { autoMusicWanted = false; audio.disable(); }
  else { autoMusicWanted = true; audio.enable(); }
});
const tryUnlockMusic = () => {
  if (autoMusicWanted && !audio.playing && !audio.isCampfireActive) audio.enable();
};
window.addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement | null;
  if (t?.closest?.('#musicGroup')) return;
  tryUnlockMusic();
}, { capture: true, passive: true });
window.addEventListener('keydown', (e) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey) tryUnlockMusic();
}, { capture: true });

function leaveFireSound() {
  if (!audio.isCampfireActive) return;
  audio.setCampfireNoise(false);
  showToast(audio.playing ? '离开篝火边 · 背景音乐已恢复' : '离开篝火边 · 柴火声渐渐远去');
}

// A drag on the scene is a camera gesture. Only a tap away leaves the fire.
window.addEventListener('pointerdown', (e) => {
  if (!audio.isCampfireActive) return;
  const target = e.target as HTMLElement | null;
  if (
    target?.closest?.('#infoCard') ||
    target?.closest?.('[data-id="camp"]') ||
    target?.closest?.('#musicGroup, #skyPanel, #toggleSkyPanel, #zoomIn, #zoomOut')
  ) {
    return;
  }
  if (target !== canvas) leaveFireSound();
}, { capture: true, passive: true });

// Game store & subsystems
const store = createGameStore();
initJournalModal(store, showToast);

const koroks = createKorokSystem({
  scene,
  stableGroup: rt.group,
  groundY,
  store,
  onDiscover(def, wp) {
    audio.playSfx('korok');
    spawnGlyphs(wp, ['✦', '🌿', '✧'], { count: 14, spread: 44, rise: 105, color: ['#b9ff6e', '#ffe48f', '#8effdf'] });
    showToast(`${def.foundMsg}（+20 驿站点数）`);
  },
});

const cooking = initCookingMiniGame({
  store,
  onCookStart() {
    audio.playSfx('fire-on');
    spawnGlyphs(anchorCamp, ['♨', '✦'], { count: 8, spread: 28, rise: 72, color: ['#ffe6b4', '#ffb86e'] });
  },
  onCookDone(dishName, great, dubious) {
    audio.playSfx(dubious ? 'cook-dubious' : great ? 'cook-great' : 'season');
    spawnGlyphs(anchorCamp, dubious ? ['✦', '?'] : ['♨', '♥', '✦'], {
      count: great ? 14 : 9,
      spread: 34,
      rise: 86,
      color: dubious ? ['#cf99ff', '#9c68d6'] : ['#ffe4ad', '#ffb98a'],
    });
    showToast(dubious ? '虽然是「微妙的菜肴」…但今晚依然很暖。' : `出锅啦：${dishName}`);
  },
  toast: showToast,
});

const horseBond = initHorseBondUI({
  store,
  M,
  onFeed() {
    actionTimers.horse = performance.now();
    audio.playSfx('horse-feed');
    spawnGlyphs(anchorHorse, ['♥', '🍎', '✦'], { count: 10, spread: 36, rise: 90, color: ['#ffb6c8', '#ffe4ad'] });
    koroks.discover('horse-apple', anchorHorse);
  },
  onPet() {
    actionTimers.horse = performance.now();
    audio.playSfx('horse');
    spawnGlyphs(anchorHorse, ['♥', '♡', '✦'], { count: 8, spread: 34, rise: 84, color: ['#ffb6c8', '#ffe4ad'] });
  },
  toast: showToast,
});

// Hotspots
const hotspots: HotspotDef[] = [
  {
    id: 'head',
    label: '巨型马头雕塑',
    anchor: anchorHead,
    kicker: '01 · 拼布马头雕塑',
    title: '隔着山风也能认出的路标',
    body: '圆形木架托起一颗比人还大的拼布马头：奶油色鬃毛向后飞扬，赤红小帽像一簇不灭的火，脸颊缝着青绿、赭金与奶白的布片。旅人隔着山丘望见它，就知道——可以歇一歇了。',
    tags: ['拼布马头', '草束鬃毛', '赤红布帽', '高塔木架'],
    view: { target: anchorHead.clone().add(new THREE.Vector3(0, -0.18, -0.2)), dir: CAM_DIR.clone(), dist: 20, zoom: 2.22 },
    tagsAnchor: [anchorHead, toStableWorld(new THREE.Vector3(0, 4.45, 0.4))],
  },
  {
    id: 'tent',
    label: '布幔圆帐',
    anchor: anchorTent,
    kicker: '02 · 圆形布幔帐篷',
    title: '十二根木柱撑起的拼布屋顶',
    body: '十二根木柱撑起一顶圆帐，拼布锥顶像一朵慢慢绽开的花。檐边垂着流苏和细密织纹，风经过时，十二个布幔开间便各自轻轻摆动。左侧那朵粉紫花结，是留给旅人的一句无声问候。',
    tags: ['十二开间', '拼布锥顶', '木肋与流苏', '粉紫花结帘'],
    view: { target: anchorTent.clone().add(new THREE.Vector3(0.45, -0.15, 0)), dir: CAM_DIR.clone(), dist: 22, zoom: 1.72 },
    tagsAnchor: [anchorTent, toStableWorld(rt.anchors.rosette)],
  },
  {
    id: 'entrance',
    label: 'STABLE 门头',
    anchor: anchorEntrance,
    kicker: '03 · STABLE 门头与柜台',
    title: '在暖黄吊灯下，把风尘暂放',
    body: '门楣上悬着手写的 STABLE 木招牌。拱形门框、红帐幔与接待柜台边，摊着登记簿、羽毛笔和一只黄铜小铃。试着连敲三下铜铃，也许会唤醒藏在檐下的小家伙。',
    tags: ['STABLE 木招牌', '接待柜台', '登记簿与铜铃', '铁笼吊灯'],
    view: { target: anchorEntrance.clone().add(new THREE.Vector3(0, -0.35, 0)), dir: CAM_DIR.clone(), dist: 18, zoom: 2.55 },
    tagsAnchor: [anchorEntrance, toStableWorld(rt.anchors.counter)],
  },
  {
    id: 'camp',
    label: '篝火与料理锅',
    anchor: anchorCamp,
    kicker: '04 · 篝火与料理锅',
    title: '在草坪上生一炉暖火',
    body: '点燃石圈里的木柴，听火星噼啪作响。挑 2～3 样食材下锅，等指针进入金区时出锅，就有机会做出「大成功」料理。',
    tags: ['一炉暖火', '三脚汤锅', '食材图鉴', '火候节奏'],
    view: { target: anchorCamp.clone().add(new THREE.Vector3(0, -.45, 0)), dir: CAM_DIR.clone().add(new THREE.Vector3(.21, -.17, .1)).normalize(), dist: 16.5, zoom: 3.35 },
    tagsAnchor: [anchorCamp, toStableWorld(rt.anchors.wagon)],
  },
  {
    id: 'wagon',
    label: '旅行货车',
    anchor: anchorWagon,
    kicker: '05 · 旅行货车与行囊',
    title: '篷布下，装着下一段旅途',
    body: '四轮木板车静停在草地边，奶油色篷布下收着木箱、铺盖卷与油布。车辕上搭着风灯，轮子也像在等下一声出发的轻唤——不过此刻，它只想陪驿站多坐一会儿。',
    tags: ['四轮木板车', '半圆篷布', '行囊木箱', '车灯'],
    view: { target: anchorWagon.clone(), dir: CAM_DIR.clone().add(new THREE.Vector3(0.25, 0.06, 0)).normalize(), dist: 15, zoom: 2.55 },
    tagsAnchor: [anchorWagon, toStableWorld(rt.anchors.horse2)],
  },
  {
    id: 'horse',
    label: '旅马',
    anchor: anchorHorse,
    kicker: '06 · 旅马伙伴',
    title: '驿站最重要的客人',
    body: '旅人的脚步会慢下来，马也是。你可以给这位伙伴起个名字、喂它一颗脆苹果、顺顺鬃毛，随着驿站点数增加还能换上皇家金蓝或圣诞节庆鞍毯。',
    tags: ['马匹起名', '喂苹果互动', '亲密度', '鞍毯换装'],
    view: { target: anchorHorse.clone().add(new THREE.Vector3(0.1, -0.05, 0)), dir: CAM_DIR.clone().add(new THREE.Vector3(-0.15, 0.03, 0)).normalize(), dist: 16, zoom: 2.62 },
    tagsAnchor: [anchorHorse, toStableWorld(rt.anchors.horse2)],
  },
  {
    id: 'pond',
    label: '莲池小径',
    anchor: anchorPond,
    kicker: '07 · 莲池小径与月影',
    title: '让水光收好一路风尘',
    body: '浅青色的水环着一方草坪，睡莲在水光里亮成小小的灯。轻点水面会荡开涟漪，锦鲤也将摆尾游出——转转镜头，你会看见水色随你的视角闪动微光。',
    tags: ['莲池水光', '动态涟漪', '锦鲤', '暮色小径'],
    view: { target: anchorPond.clone().add(new THREE.Vector3(0.15, 0.15, 0)), dir: CAM_DIR.clone().add(new THREE.Vector3(-0.25, 0.08, 0)).normalize(), dist: 18, zoom: 2.05 },
    tagsAnchor: [anchorPond, terrace.lotusAnchor.clone().add(new THREE.Vector3(1.15, 0, -0.75))],
  },
];

const hotspotsEl = document.getElementById('hotspots')!;
const dockChipsEl = document.getElementById('dockChips')!;
const infoCardEl = document.getElementById('infoCard')!;
const cardKicker = document.getElementById('cardKicker')!;
const cardTitle = document.getElementById('cardTitle')!;
const cardBody = document.getElementById('cardBody')!;
const cardTags = document.getElementById('cardTags')!;
const cardQuickActions = document.getElementById('cardQuickActions')!;
const hoverTipEl = document.getElementById('hoverTip')!;
const interiorBarEl = document.getElementById('interiorBar')!;
const compactHotspots: Array<{ el: HTMLButtonElement; anchor: THREE.Vector3 }> = [];

for (const h of hotspots) {
  const el = document.createElement('button');
  el.className = 'hotspot';
  el.dataset.id = h.id;
  el.setAttribute('aria-label', h.label);
  el.type = 'button';
  el.innerHTML = `<span class="ring"></span><span class="name">${h.label}</span>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    openHotspot(h.id, true);
  });
  hotspotsEl.appendChild(el);
  h.el = el;

  const chip = document.createElement('button');
  chip.className = 'chip';
  chip.dataset.id = h.id;
  chip.type = 'button';
  chip.textContent = h.label;
  chip.addEventListener('click', () => openHotspot(h.id, true));
  dockChipsEl.appendChild(chip);
  h.chip = chip;

  if (h.tagsAnchor) {
    const el2 = document.createElement('button');
    el2.className = 'hotspot compact';
    el2.type = 'button';
    el2.dataset.id = h.id;
    el2.setAttribute('aria-label', h.label);
    el2.innerHTML = '<span class="ring"></span><span class="name"></span>';
    el2.addEventListener('click', (e) => {
      e.stopPropagation();
      openHotspot(h.id, true);
    });
    hotspotsEl.appendChild(el2);
    h.el2 = el2;
    compactHotspots.push({ el: el2, anchor: h.tagsAnchor[1] });
  }
}

// Actions & Korok trigger tracking
const actionTimers: Record<string, number> = Object.create(null);
let bellClicks: number[] = [];

function triggerAction(id: string, ripplePoint?: THREE.Vector3) {
  const now = performance.now();
  actionTimers[id] = now;

  if (id === 'camp') {
    const nextLit = !fireLit;
    fireLit = nextLit;
    document.body.classList.toggle('firelit', fireLit);
    cooking.reset();
    if (!nextLit) audio.playSfx('fire-off');
    audio.setCampfireNoise(nextLit);
    if (nextLit) showToast('🔥 篝火点燃 · 静听柴火声，点击别处退出');
    else showToast(audio.playing ? '篝火熄灭 · 背景音乐已恢复' : '篝火熄灭，余烬慢慢暗了下来。');
    return;
  }
  if (id === 'entrance') {
    spawnGlyphs(bellPos, ['♪', '♫', '♩'], { count: 6, spread: 30, rise: 76, color: ['#ffe8a5', '#ffd27a'] });
    bellClicks.push(now);
    bellClicks = bellClicks.filter((t) => now - t < 4500);
    if (bellClicks.length >= 3) {
      bellClicks = [];
      koroks.discover('bell-triple', bellPos);
    }
  }
  if (id === 'horse') {
    spawnGlyphs(anchorHorse, ['♥', '♡', '✦'], { count: 10, spread: 38, rise: 92, color: ['#ffb6c8', '#ffe4ad'] });
  }
  if (id === 'wagon') {
    spawnGlyphs(anchorWagon, ['✦', '✧', '⋆'], { count: 12, spread: 45, rise: 84, color: ['#ffe4a5', '#f8c373'] });
  }
  if (id === 'pond') {
    for (const k of koi) k.yaw = null;
    const rp = ripplePoint || anchorPond;
    waterMat.uniforms.uRippleOrigin.value.set(rp.x, rp.z);
    waterMat.uniforms.uRippleTime.value = dioramaState.time;
    koroks.discover('lotus-ripple', rp);
  }
  audio.playSfx(id);
  if (ACTION_TOASTS[id]) showToast(ACTION_TOASTS[id]);
}

function getActionElapsed(id: string, now: number): number {
  const t0 = actionTimers[id];
  if (t0 === undefined) return -1;
  const dt = (now - t0) / 1000;
  if (dt > 3.4) {
    delete actionTimers[id];
    return -1;
  }
  return dt;
}

// Active hotspot & view helpers
let activeHotspot: HotspotDef['id'] | null = null;
let projDirty = true;
let autoRotateUser = false;
let mistOn = false;
let labelsVisible = true;

function setViewButtonActive(view: string | null) {
  document.querySelectorAll<HTMLButtonElement>('.view-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
}

function setToggle(kind: 'photo' | 'rotate' | 'labels', val: boolean) {
  if (kind === 'photo') {
    mistOn = val;
    document.getElementById('togglePhoto')!.classList.toggle('off', !val);
  } else if (kind === 'rotate') {
    autoRotateUser = val;
    controls.autoRotate = val;
    const btn = document.getElementById('toggleRotate')!;
    btn.classList.toggle('on', val);
    btn.classList.toggle('off', !val);
  } else {
    labelsVisible = val;
    hotspotsEl.style.display = val ? '' : 'none';
  }
}

function flyTo(p: CameraPreset, dur: number) {
  buttonZoom = null;
  if (controls.autoRotate) setToggle('rotate', false);
  camAnim = isShot || dur <= 0 ? null : orbitFlight(camera, controls.target, p, dur);
  // Drain any remaining mouse inertia before the first interpolated frame.
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  if (camAnim) camAnim(performance.now());
  else snapCamera(p);
}

function flyToPreset(view: string, dur = 950) {
  if (!presets[view]) return;
  flyTo(presets[view], dur);
  setViewButtonActive(view);
}

function refreshSubPanels() {
  cooking.refresh(activeHotspot === 'camp' && fireLit, christmasOn);
  horseBond.refresh(activeHotspot === 'horse');
  cardQuickActions.innerHTML = '';
  if (activeHotspot === 'entrance') {
    const ringBtn = document.createElement('button');
    ringBtn.className = 'camp-action';
    ringBtn.type = 'button';
    ringBtn.textContent = '🔔 再敲一次铜铃';
    ringBtn.addEventListener('click', () => triggerAction('entrance'));
    const backBtn = document.createElement('button');
    backBtn.className = 'camp-secondary';
    backBtn.type = 'button';
    backBtn.textContent = '退回驿站全景';
    backBtn.addEventListener('click', () => {
      closeInfoCard();
      flyToPreset('reference', 900);
    });
    cardQuickActions.append(ringBtn, backBtn);
    cardQuickActions.hidden = false;
  } else if (activeHotspot === 'tent') {
    const enterBtn = document.createElement('button');
    enterBtn.className = 'camp-action';
    enterBtn.type = 'button';
    enterBtn.textContent = '⛺ 步入圆帐 · 浏览照片墙';
    enterBtn.addEventListener('click', () => enterInterior());
    cardQuickActions.append(enterBtn);
    cardQuickActions.hidden = false;
  } else {
    cardQuickActions.hidden = true;
  }
}

function openHotspot(id: HotspotDef['id'], fly = false, ripplePoint?: THREE.Vector3) {
  const h = hotspots.find((x) => x.id === id);
  if (!h) return;
  triggerAction(id, ripplePoint);
  activeHotspot = id;
  projDirty = true;
  document.body.classList.toggle('camp-focus', id === 'camp');
  infoCardEl.scrollTop = 0;
  cardKicker.textContent = h.kicker;
  cardTitle.textContent = h.title;
  cardBody.textContent = h.body;
  cardTags.innerHTML = h.tags.map((t) => `<span>${t}</span>`).join('');
  infoCardEl.classList.remove('hidden');
  refreshSubPanels();
  for (const item of hotspots) {
    item.el?.classList.toggle('active', item.id === id);
    item.el2?.classList.toggle('active', item.id === id);
    item.chip?.classList.toggle('active', item.id === id);
  }
  if ((fly || id === 'camp' || document.body.classList.contains('globe-view')) && h.view) {
    buttonZoom = null;
    let dest;
    if (id === 'entrance') {
      // Hold steady on the unobstructed brass bell close-up instead of snapping away after 3.3s
      dest = { target: bellCloseView.target, pos: bellCloseView.target.clone().addScaledVector(bellCloseView.dir, bellCloseView.dist), zoom: bellCloseView.zoom };
    } else if (id === 'camp') {
      // Centre the pot in the free space beside (or above) the cooking panel.
      const { target, dir, dist } = h.view;
      const portraitPanel = window.innerWidth <= 640;
      const right = !isShot && !portraitPanel ? infoCardEl.offsetLeft / window.innerWidth : 1;
      const bottom = !isShot && portraitPanel ? infoCardEl.offsetTop / window.innerHeight : viewport.bottom;
      const width = viewport.width * (right - viewport.left);
      const height = viewport.height * Math.max(.1, bottom - viewport.top);
      const zoom = THREE.MathUtils.clamp(Math.min(width / 2.8, height / 2.05), 1.4, portraitPanel ? 4.3 : h.view.zoom);
      const shiftX = (right + viewport.left - 1) * .5 * viewport.width / zoom;
      const shiftY = (1 - bottom - viewport.top) * .5 * viewport.height / zoom;
      const focus = computeOrthoTargetForView(target, dir, shiftX, shiftY);
      dest = { target: focus, pos: focus.clone().addScaledVector(dir, dist), zoom };
    } else {
      const targetShifted = computeOrthoTargetForView(h.view.target, h.view.dir, 0, 0, h.view.zoom);
      dest = { target: targetShifted, pos: targetShifted.clone().addScaledVector(h.view.dir, h.view.dist), zoom: h.view.zoom };
    }
    flyTo(dest, 1050);
    setViewButtonActive(null);
  }
}

function closeInfoCard() {
  infoCardEl.classList.add('hidden');
  activeHotspot = null;
  projDirty = true;
  document.body.classList.remove('camp-focus');
  refreshSubPanels();
  for (const h of hotspots) {
    h.el?.classList.remove('active');
    h.el2?.classList.remove('active');
    h.chip?.classList.remove('active');
  }
}
document.getElementById('closeCard')!.addEventListener('click', closeInfoCard);
document.querySelectorAll<HTMLButtonElement>('.view-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => flyToPreset(btn.dataset.view!));
});
setViewButtonActive(initialView);

// Sky / Weather / Volume panel + automatic 24h day-night flow!
type TimeSpeedMode = 'pause' | 'normal' | 'fast' | 'real';
const skyPanel = document.getElementById('skyPanel')!;
const skyTimeInput = document.getElementById('skyTime') as HTMLInputElement;
const skyMoodEl = document.getElementById('skyMood')!;
const skyClockEl = document.getElementById('skyClock')!;
const railClockEl = document.getElementById('railClock')!;
const skyToggleBtn = document.getElementById('toggleSkyPanel')!;
const weatherLayer = document.getElementById('weatherLayer')!;
const volInput = document.getElementById('audioVolume') as HTMLInputElement;
const volVal = document.getElementById('audioVolumeVal')!;

let skyValueFloat = 33;
let timeSpeedMode: TimeSpeedMode = 'normal'; // default: 1 real minute = 1 game hour!
let prevTimeSpeedBeforeXmas: TimeSpeedMode | null = null;
let skyDragging = false;
let lastClockText = '';
let lastSkyApplyAt = 0;

function setSkyTime(val: number, force = true) {
  skyValueFloat = ((val % 100) + 100) % 100;
  const res = lighting.apply(skyValueFloat, seasons.current);
  if (force || !skyDragging) {
    skyTimeInput.value = skyValueFloat.toFixed(1);
  }
  const clk = formatGameClock(skyValueFloat);
  if (clk.text !== lastClockText || force) {
    lastClockText = clk.text;
    skyClockEl.textContent = clk.text;
    railClockEl.textContent = clk.text;
  }
  skyMoodEl.textContent = res.moodLabel;
}

function setTimeSpeedMode(mode: TimeSpeedMode) {
  timeSpeedMode = mode;
  document.querySelectorAll<HTMLButtonElement>('#timeSpeedRow .speed-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.speed === mode);
  });
  if (mode === 'real') {
    setSkyTime(getRealWorldSkyValue(), true);
  }
}

document.querySelectorAll<HTMLButtonElement>('#timeSpeedRow .speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = (btn.dataset.speed || 'normal') as TimeSpeedMode;
    setTimeSpeedMode(mode);
    const msgs: Record<TimeSpeedMode, string> = {
      pause: '时间已暂停，可手动拖拽天色',
      normal: '时间流速：1 分钟 = 1 游戏小时',
      fast: '时间流速：10 秒 = 1 游戏小时（昼夜快览）',
      real: '已同步至你当前的现实时间',
    };
    showToast(msgs[mode]);
  });
});

function setWeather(w: string) {
  currentWeather = w === 'rain' || w === 'snow' ? w : 'clear';
  document.body.classList.remove('weather-rain', 'weather-snow');
  if (currentWeather !== 'clear') document.body.classList.add(`weather-${currentWeather}`);
  document.querySelectorAll<HTMLButtonElement>('.weather-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.weather === currentWeather);
  });
  waterMat.uniforms.uRain.value = currentWeather === 'rain' ? 1.0 : 0.0;
}

{
  const rng = createRng(7611);
  let rainHtml = '';
  for (let i = 0; i < 88; i++) {
    rainHtml += `<i class="rain-drop" style="left:${(rng() * 118 - 8).toFixed(2)}vw;--len:${(38 + rng() * 55).toFixed(0)}px;--dur:${(0.72 + rng() * 0.65).toFixed(2)}s;--delay:${(-rng() * 2).toFixed(2)}s;--op:${(0.22 + rng() * 0.45).toFixed(2)}"></i>`;
  }
  weatherLayer.innerHTML = rainHtml;
}

skyTimeInput.addEventListener('pointerdown', () => { skyDragging = true; });
skyTimeInput.addEventListener('pointerup', () => { skyDragging = false; });
skyTimeInput.addEventListener('pointercancel', () => { skyDragging = false; });
skyTimeInput.addEventListener('input', () => setSkyTime(Number(skyTimeInput.value), true));
skyToggleBtn.addEventListener('click', () => {
  const open = !skyPanel.classList.contains('open');
  skyPanel.classList.toggle('open', open);
  skyToggleBtn.classList.toggle('on', open);
  skyToggleBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
});
document.querySelectorAll<HTMLButtonElement>('.weather-btn').forEach((b) => {
  b.addEventListener('click', () => setWeather(b.dataset.weather || 'clear'));
});
volInput.addEventListener('input', () => {
  const v = Number(volInput.value);
  audio.setVolume(v / 100);
  volVal.textContent = `${v}%`;
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && skyPanel.classList.contains('open')) {
    skyPanel.classList.remove('open');
    skyToggleBtn.classList.remove('on');
    skyToggleBtn.setAttribute('aria-pressed', 'false');
  }
});
setSkyTime(33, true);
setWeather('clear');

// Mist & rotate & zoom buttons
setToggle('photo', false);
if (dioramaState.mistGroup) dioramaState.mistGroup.visible = false;
mist.setEnabled(false);
setToggle('rotate', false);

document.getElementById('togglePhoto')!.addEventListener('click', () => {
  setToggle('photo', !mistOn);
  if (dioramaState.mistGroup) dioramaState.mistGroup.visible = mistOn;
  mist.setEnabled(mistOn);
  showToast(mistOn ? '晨雾漫上来了。' : '晨雾散开了，山色重新清晰。');
});
document.getElementById('toggleRotate')!.addEventListener('click', () => {
  setToggle('rotate', !autoRotateUser);
  if (autoRotateUser) closeInfoCard();
});
const zoomBy = (factor: number) => {
  camAnim = null;
  buttonZoom = THREE.MathUtils.clamp((buttonZoom ?? camera.zoom) * factor, controls.minZoom, controls.maxZoom);
};
document.getElementById('zoomIn')!.addEventListener('click', () => zoomBy(1.16));
document.getElementById('zoomOut')!.addEventListener('click', () => zoomBy(1 / 1.16));
let shakeSign = 1;
document.getElementById('shakeGlobe')!.addEventListener('click', () => {
  globe.shake(camera, .67 * shakeSign, -.23, 1);
  shakeSign *= -1;
});

// Guestbook + ticker + Christmas tree notes
const guestbook = initGuestbook({
  dockChips: dockChipsEl,
  onWrite: () => audio.playSfx('paper'),
  onFlip: () => audio.playSfx('page-flip'),
  toast: showToast,
});

const treeAnchorBase = rt.group.localToWorld(new THREE.Vector3(-4.1, 0, -0.58));
treeAnchorBase.y = groundY;
const baseYaw = Math.atan2(CAM_DIR.x, CAM_DIR.z);
const treeNoteAnchors = [
  { y: 1.55, r: 0.9, a: -0.62 },
  { y: 1.98, r: 0.79, a: 0.4 },
  { y: 2.42, r: 0.62, a: -0.32 },
  { y: 2.86, r: 0.43, a: 0.32 },
].map((it) => treeAnchorBase.clone().add(new THREE.Vector3(Math.cos(baseYaw + it.a) * it.r, it.y, Math.sin(baseYaw + it.a) * it.r)));

// Postcard
initPostcardModal({
  getSeason: () => seasons.current,
  getWeather: () => currentWeather,
  getNightFactor: () => lighting.getNightFactor(),
  isChristmas: () => christmasOn,
  isMistEnabled: () => mistOn,
  isFireLit: () => fireLit,
  getLatestNote: () => guestbook.getFeed()[0],
  getLastDish: () => store.state.lastDish,
  renderScene: () => {
    renderer.render(scene, camera);
    return renderer.domElement;
  },
  mistCanvas: mistCanvasEl,
  toast: showToast,
});

// Seasons & Christmas mode
let prevSeason: SeasonId | null = null;
let prevSkyTime: number | null = null;
let prevMusicPlaying = false;
let prevMusicWanted = true;
let xmasMusicTouched = false;
let xmasTimers: number[] = [];
const xmasBtn = document.getElementById('toggleChristmas')!;
const unwrapEl = document.getElementById('christmasUnwrap')!;

const clearXmasTimers = () => {
  for (const id of xmasTimers) clearTimeout(id);
  xmasTimers = [];
  unwrapEl.classList.remove('show');
};

function enterChristmas(direct = false) {
  if (christmasOn) return;
  christmasOn = true;
  prevSeason = seasons.current;
  prevSkyTime = lighting.getSkyValue();
  prevTimeSpeedBeforeXmas = timeSpeedMode;
  prevMusicPlaying = audio.playing;
  prevMusicWanted = autoMusicWanted;
  xmasMusicTouched = false;
  clearXmasTimers();
  seasons.apply('winter');
  setTimeSpeedMode('pause');
  setSkyTime(75, true); // Deep starry midnight (00:00)
  christmas.setEnabled(true);
  document.body.classList.add('christmas');
  xmasBtn.classList.add('on');
  xmasBtn.textContent = '退出圣诞';
  audio.setChristmas(true);
  resetIdleQuotes();
  guestbook.rebuildTreeNotes(true);
  projDirty = true;
  refreshSubPanels();
  if (direct) return;
  if (!audio.playing) { autoMusicWanted = true; audio.enable(); }
  audio.playSfx('unwrap');
  unwrapEl.classList.add('show');
  xmasTimers.push(window.setTimeout(() => showToast('圣诞夜 · 缩小视角，把驿站收进水晶球'), 900));
  xmasTimers.push(window.setTimeout(() => unwrapEl.classList.remove('show'), 2400));
}

function exitChristmas(restore = true) {
  if (!christmasOn) return;
  christmasOn = false;
  clearXmasTimers();
  christmas.setEnabled(false);
  document.body.classList.remove('christmas');
  xmasBtn.classList.remove('on');
  xmasBtn.textContent = '🎄 圣诞';
  audio.setChristmas(false);
  if (!prevMusicPlaying && !xmasMusicTouched) {
    audio.disable();
    autoMusicWanted = prevMusicWanted;
  }
  if (restore && prevSeason) seasons.apply(prevSeason);
  if (prevSkyTime !== null) setSkyTime(prevSkyTime, true);
  if (prevTimeSpeedBeforeXmas) setTimeSpeedMode(prevTimeSpeedBeforeXmas);
  prevSkyTime = null;
  prevTimeSpeedBeforeXmas = null;
  resetIdleQuotes();
  guestbook.rebuildTreeNotes(false);
  projDirty = true;
  refreshSubPanels();
  showToast(restore ? '圣诞的灯先收起来了。驿站的炉火还暖着。' : '圣诞的灯收起来了。');
}

xmasBtn.addEventListener('click', () => (christmasOn ? exitChristmas() : enterChristmas()));
document.querySelectorAll<HTMLButtonElement>('.season-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = btn.dataset.season as SeasonId;
    if (christmasOn) exitChristmas(false);
    seasons.apply(s);
    audio.playSfx('season');
    showToast(SEASON_THEMES[s].toast);
  });
});

// Tour mode
let tourActive = false;
let tourIdx = 0;
let tourTimer = 0;
let tourPrevRotate = false;
const tourBtn = document.getElementById('toggleTour')!;
const tourLabel = document.getElementById('tourLabel')!;

function stepTour() {
  if (!tourActive) return;
  const stop = TOUR_STOPS[tourIdx];
  tourLabel.textContent = stop.label;
  if (stop.final && stop.view) {
    closeInfoCard();
    flyToPreset(stop.view, 1500);
    tourTimer = window.setTimeout(stopTour, stop.ms);
    return;
  }
  if (stop.id) {
    openHotspot(stop.id, true);
  }
  tourTimer = window.setTimeout(() => {
    tourIdx += 1;
    stepTour();
  }, stop.ms);
}

function startTour() {
  if (tourActive) return;
  tourActive = true;
  tourIdx = 0;
  tourPrevRotate = autoRotateUser;
  clearTimeout(idleTimer);
  if (idleActive) leaveIdleCinema();
  if (autoRotateUser) setToggle('rotate', false);
  controls.autoRotate = false;
  document.body.classList.add('tour-mode');
  tourBtn.classList.add('on');
  tourBtn.setAttribute('aria-pressed', 'true');
  showToast('旅人巡游开始了。点击画面，随时把镜头接回来。');
  stepTour();
}

function stopTour() {
  if (!tourActive) return;
  tourActive = false;
  clearTimeout(tourTimer);
  document.body.classList.remove('tour-mode');
  tourBtn.classList.remove('on');
  tourBtn.setAttribute('aria-pressed', 'false');
  tourLabel.textContent = '旅人巡游';
  setToggle('rotate', tourPrevRotate);
  scheduleIdle();
}
tourBtn.addEventListener('click', () => (tourActive ? stopTour() : startTour()));
window.addEventListener('pointerdown', (e) => {
  if (tourActive && !(e.target as HTMLElement)?.closest?.('#toggleTour')) stopTour();
}, { capture: true, passive: true });
window.addEventListener('wheel', () => { if (tourActive) stopTour(); }, { passive: true });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tourActive) stopTour(); });

// Idle cinema (relaxed 22s delay so players can comfortably read cards & cook!) & immersive mode
const IDLE_DELAY_MS = 22000;
const idleQuoteEl = document.getElementById('idleQuote')!;
const idleKickerEl = document.getElementById('idleKicker')!;
let idleActive = false;
let immersiveActive = false;
let idleTimer = 0;
let quoteTimer = 0;
let quoteIdx = 0;
let pointerDownFlag = false;

const getQuotes = () => (christmasOn ? CHRISTMAS_IDLE_QUOTES : IDLE_QUOTES);
function resetIdleQuotes() {
  quoteIdx = 0;
  idleQuoteEl.textContent = getQuotes()[0];
  idleKickerEl.textContent = christmasOn ? 'MERRY CHRISTMAS · 驿站圣诞夜' : 'STABLE STILLNESS · 驿站静时';
}
function nextQuote() {
  const qs = getQuotes();
  quoteIdx = (quoteIdx + 1) % qs.length;
  idleQuoteEl.textContent = qs[quoteIdx];
  idleQuoteEl.style.animation = 'none';
  void idleQuoteEl.offsetWidth;
  idleQuoteEl.style.animation = '';
}
function enterIdleCinema() {
  if (idleActive || immersiveActive || tourActive || isShot) return;
  if (document.querySelector('.modal.open') || pointerDownFlag || document.activeElement?.matches('input, textarea')) {
    scheduleIdle();
    return;
  }
  idleActive = true;
  document.body.classList.add('idle-cinema');
  controls.autoRotate = true;
  quoteIdx %= getQuotes().length;
  idleQuoteEl.textContent = getQuotes()[quoteIdx];
  quoteTimer = window.setInterval(nextQuote, 6800);
}
function leaveIdleCinema() {
  if (!idleActive) return;
  idleActive = false;
  document.body.classList.remove('idle-cinema');
  clearInterval(quoteTimer);
  quoteTimer = 0;
  controls.autoRotate = autoRotateUser;
  setToggle('rotate', autoRotateUser);
}
function scheduleIdle() {
  clearTimeout(idleTimer);
  if (!idleActive && !immersiveActive && !tourActive && !isShot) {
    idleTimer = window.setTimeout(enterIdleCinema, IDLE_DELAY_MS);
  }
}
const bumpIdle = () => { if (idleActive) leaveIdleCinema(); scheduleIdle(); };
window.addEventListener('pointermove', bumpIdle, { passive: true });
window.addEventListener('pointerdown', () => { pointerDownFlag = true; bumpIdle(); }, { capture: true, passive: true });
window.addEventListener('pointerup', () => { pointerDownFlag = false; bumpIdle(); }, { capture: true, passive: true });
window.addEventListener('pointercancel', () => { pointerDownFlag = false; bumpIdle(); }, { capture: true, passive: true });
window.addEventListener('keydown', bumpIdle, { capture: true });
window.addEventListener('wheel', bumpIdle, { passive: true });
window.addEventListener('touchstart', bumpIdle, { passive: true });
window.addEventListener('input', bumpIdle);
document.addEventListener('visibilitychange', () => { if (!document.hidden) bumpIdle(); });

function enterImmersive() {
  if (immersiveActive) return;
  clearTimeout(idleTimer);
  if (idleActive) leaveIdleCinema();
  immersiveActive = true;
  document.body.classList.add('immersive');
  controls.autoRotate = true;
  idleQuoteEl.textContent = getQuotes()[quoteIdx % getQuotes().length];
  quoteTimer = window.setInterval(nextQuote, 6800);
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}
function exitImmersive() {
  if (!immersiveActive) return;
  immersiveActive = false;
  document.body.classList.remove('immersive');
  clearInterval(quoteTimer);
  quoteTimer = 0;
  controls.autoRotate = autoRotateUser;
  setToggle('rotate', autoRotateUser);
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  scheduleIdle();
}
document.getElementById('toggleImmersive')!.addEventListener('click', () => (immersiveActive ? exitImmersive() : enterImmersive()));
document.getElementById('immersiveExit')!.addEventListener('click', exitImmersive);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && immersiveActive) exitImmersive(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && immersiveActive) exitImmersive(); });
scheduleIdle();

// Tent Interior Preview & Zelda-style Photo Wall
const photoWall = createPhotoWallController({
  interior: tentInterior,
  captureDioramaCanvas: () => {
    const wasInterior = inInterior;
    if (wasInterior) {
      tentInterior.setVisible(false);
      for (const item of hiddenForInterior) item.obj.visible = item.prev;
    }
    renderer.render(scene, camera);
    const snap = document.createElement('canvas');
    snap.width = renderer.domElement.width;
    snap.height = renderer.domElement.height;
    const sCtx = snap.getContext('2d')!;
    const theme = SEASON_THEMES[seasons.current];
    const g = sCtx.createLinearGradient(0, 0, 0, snap.height);
    g.addColorStop(0, theme.sky.top);
    g.addColorStop(0.55, theme.sky.mid);
    g.addColorStop(1, theme.sky.bottom);
    sCtx.fillStyle = g;
    sCtx.fillRect(0, 0, snap.width, snap.height);
    sCtx.drawImage(renderer.domElement, 0, 0);
    if (wasInterior) {
      for (const item of hiddenForInterior) item.obj.visible = false;
      tentInterior.setVisible(true);
    }
    return snap;
  },
  showToast,
});

let hiddenForInterior: Array<{ obj: THREE.Object3D; prev: boolean }> = [];

function enterInterior() {
  if (inInterior) return;
  if (tourActive) stopTour();
  if (idleActive) leaveIdleCinema();
  closeInfoCard();
  hoverTipEl.classList.remove('visible');
  inInterior = true;
  renderer.shadowMap.needsUpdate = true;
  moon.group.visible = false;
  globe.frame(camera, viewport, false, 0);

  // Hide exterior stable children (especially the entrance back-wall shelf & rolled cloth at z=0.95)
  // so nothing clips into the tent interior camera!
  hiddenForInterior = [];
  for (const child of rt.group.children) {
    if (child === tentInterior.group) continue;
    hiddenForInterior.push({ obj: child, prev: child.visible });
    child.visible = false;
  }
  tentInterior.setVisible(true);

  document.body.classList.add('interior-mode');
  interiorBarEl.hidden = false;
  controls.enabled = false;
  controls.autoRotate = false;
  interiorControls.enabled = true;

  rt.group.updateMatrixWorld(true);
  const { pos, target } = tentInterior.getInteriorCameraTarget();
  interiorCamera.position.copy(rt.group.localToWorld(pos.clone()));
  interiorControls.target.copy(rt.group.localToWorld(target.clone()));
  interiorCamera.updateProjectionMatrix();
  interiorControls.update();
  audio.playSfx('paper');
  showToast('欢迎来到圆帐内景！拖拽环顾，点击木框编辑照片墙');
}

function exitInterior() {
  if (!inInterior) return;
  photoWall.closeModal();
  inInterior = false;
  renderer.shadowMap.needsUpdate = true;
  moon.group.visible = true;
  tentInterior.setVisible(false);
  for (const item of hiddenForInterior) {
    item.obj.visible = item.prev;
  }
  hiddenForInterior = [];
  document.body.classList.remove('interior-mode');
  interiorBarEl.hidden = true;
  interiorControls.enabled = false;
  controls.enabled = true;
  controls.autoRotate = autoRotateUser;
  hoverTipEl.classList.remove('visible');
  audio.playSfx('paper');
  showToast('已走出圆帐，回到双子驿站');
}

document.getElementById('exitInteriorBtn')?.addEventListener('click', exitInterior);
document.getElementById('interiorOpenGallery')?.addEventListener('click', () => photoWall.openSlot(0));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (photoWall.isModalOpen()) {
      photoWall.closeModal();
      return;
    }
    if (inInterior) {
      exitInterior();
      return;
    }
  }
});

// 3D Raycaster direct clicking (works in exterior, immersive, AND interior photo wall!)
const raycaster = new THREE.Raycaster();
// Keep each moving mesh's world transform, but skip the scenery, foliage
// and all non-interactive triangles when the pointer crosses the model.
const pickTargets: THREE.Object3D[] = [terrace.water];
rt.group.traverse(obj => {
  if (obj.userData.interactiveId && (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite)) {
    pickTargets.push(obj);
  }
});
const hitBuffer: THREE.Intersection[] = [];
const ndc = new THREE.Vector2();
let downX = 0;
let downY = 0;
let dragged = false;
let stroke: { x: number; y: number; time: number } | undefined;
let hoverTimer = 0;

function resetHover() {
  clearTimeout(hoverTimer);
  hoverTipEl.classList.remove('visible');
  canvas.classList.remove('interactive-hover');
}

const HOVER_LABELS: Record<string, string> = {
  bell: '🔔 点击敲响铜铃',
  entrance: '🚪 查看门头与铜铃',
  tent: '⛺ 点击查看圆帐 / 进入照片墙',
  head: '🐴 点击查看巨型马头雕塑',
  camp: '🔥 点击点燃 / 料理篝火',
  wagon: '🛒 点击查看旅行货车',
  horse: '🐎 点击互动旅马伙伴',
  pond: '💧 点击轻点莲池激起涟漪',
  grotto: '近看地下暗河 · 双击返回',
  photoFrame: '🖼 点击查看 / 更换画作',
};

function pickInteractive(clientX: number, clientY: number): { korokId?: string; interactiveId?: string; photoSlot?: number; point?: THREE.Vector3 } | null {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  if (inInterior) {
    raycaster.setFromCamera(ndc, interiorCamera);
    const fHits = raycaster.intersectObjects(tentInterior.frameMeshes, false);
    if (fHits.length) {
      const slot = fHits[0].object.userData.photoSlot;
      if (typeof slot === 'number') return { interactiveId: 'photoFrame', photoSlot: slot, point: fHits[0].point };
    }
    return null;
  }

  raycaster.setFromCamera(ndc, camera);
  if (terrace.cutaway.visible && !document.body.classList.contains('globe-view') && terrace.hitsGrotto(raycaster.ray)) {
    return { interactiveId: 'grotto' };
  }

  // Check visible Korok props first
  const kObjs = koroks.getInteractiveObjects().filter((o) => o.visible);
  if (kObjs.length) {
    const kHits = raycaster.intersectObjects(kObjs, true);
    if (kHits.length) {
      const id = kHits[0].object.userData.korokId;
      if (id) return { korokId: id, point: kHits[0].point };
    }
  }

  // Check main stable & terrace interactive meshes
  hitBuffer.length = 0;
  const hit = raycaster.intersectObjects(pickTargets, false, hitBuffer)[0];
  return hit ? { interactiveId: hit.object.userData.interactiveId, point: hit.point } : null;
}

canvas.addEventListener('pointerdown', (e) => {
  resetHover();
  downX = e.clientX;
  downY = e.clientY;
  dragged = false;
  stroke = !inInterior && e.isPrimary && e.button === 0 && document.body.classList.contains('globe-view')
    ? { x: downX, y: downY, time: e.timeStamp } : undefined;
  if (!inInterior && controls.autoRotate) {
    controls.autoRotate = false;
    autoRotateUser = false;
    setToggle('rotate', false);
  }
});

canvas.addEventListener('pointerup', (e) => {
  stroke = undefined;
  const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (dragged || dist > 6) return;
  const hit = pickInteractive(e.clientX, e.clientY);
  if (hit?.interactiveId !== 'camp') leaveFireSound();
  if (!hit) {
    if (!inInterior && skyPanel.classList.contains('open')) {
      skyPanel.classList.remove('open');
      skyToggleBtn.classList.remove('on');
      skyToggleBtn.setAttribute('aria-pressed', 'false');
    }
    return;
  }
  if (typeof hit.photoSlot === 'number') {
    photoWall.openSlot(hit.photoSlot);
    return;
  }
  if (hit.korokId) {
    koroks.discover(hit.korokId, hit.point);
    return;
  }
  if (hit.interactiveId === 'grotto') {
    closeInfoCard();
    flyToPreset('grotto');
    return;
  }
  if (hit.interactiveId) {
    const id = hit.interactiveId === 'bell' ? 'entrance' : hit.interactiveId;
    if (immersiveActive) triggerAction(id, hit.point);
    else openHotspot(id as HotspotDef['id'], hit.interactiveId === 'bell', hit.point);
  }
});

canvas.addEventListener('pointercancel', () => { stroke = undefined; });
canvas.addEventListener('pointermove', (e) => {
  // Sample a stroke, not each mouse event. A slow orbit just turns the scene;
  // a flick stirs the water even if the pointer ends back where it started.
  if (e.buttons && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragged = true;
  if (stroke && e.isPrimary && (e.buttons & 1)) {
    const dx = e.clientX - stroke.x, dy = e.clientY - stroke.y;
    const distance = Math.hypot(dx, dy);
    const ms = Math.max(16, e.timeStamp - stroke.time);
    if (distance >= 48 || ms >= 100) {
      const speed = distance / ms;
      if (distance >= 48 && speed > .55) {
        globe.shake(camera, dx / distance, dy / distance, Math.min(1, .22 + speed * .48));
      }
      stroke = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    }
  }
  if (e.buttons !== 0 || camAnim) return resetHover();
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => {
    if (camAnim) return resetHover();
    const hit = pickInteractive(e.clientX, e.clientY);
    canvas.classList.toggle('interactive-hover', !!hit);
    if (hit) {
      const label = hit.korokId
        ? '🌿 似乎藏着什么小家伙…点击看看'
        : HOVER_LABELS[hit.interactiveId || ''] || '';
      if (label) {
        hoverTipEl.textContent = label;
        hoverTipEl.style.left = `${e.clientX}px`;
        hoverTipEl.style.top = `${e.clientY}px`;
        hoverTipEl.classList.add('visible');
      } else {
        hoverTipEl.classList.remove('visible');
      }
    } else {
      hoverTipEl.classList.remove('visible');
    }
  }, 35);
}, { passive: true });
canvas.addEventListener('pointerleave', resetHover);
canvas.addEventListener('wheel', resetHover, { passive: true });

canvas.addEventListener('dblclick', () => {
  if (!inInterior && !dragged) flyToPreset('reference');
});

// Reusable scratch objects for zero-GC animation loop
const tmpVec = new THREE.Vector3();
const prevCamMat = new THREE.Matrix4();
const prevCamProj = new THREE.Matrix4();
const rootEl = document.documentElement;
let lastParallax = NaN;

function updateOverlays() {
  if (isShot) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  document.body.classList.toggle('overview', camera.zoom <= 1.3);
  for (const hs of hotspots) {
    tmpVec.copy(hs.anchor).project(camera);
    const underToolbar = activeHotspot === 'camp' && tmpVec.y > 1 - viewport.top * 2;
    const vis = labelsVisible && !underToolbar && tmpVec.z > -1 && tmpVec.z < 1 && tmpVec.x > -1.04 && tmpVec.x < 1.04 && tmpVec.y > -1.04 && tmpVec.y < 1.04;
    hs.el?.classList.toggle('visible', vis);
    if (hs.el) hs.el.style.transform = `translate(${(tmpVec.x * 0.5 + 0.5) * w}px, ${(-tmpVec.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
  }
  for (const ch of compactHotspots) {
    tmpVec.copy(ch.anchor).project(camera);
    const vis = labelsVisible && activeHotspot !== 'camp' && w > 760 && tmpVec.z > -1 && tmpVec.z < 1 && tmpVec.x > -1.02 && tmpVec.x < 1.02 && tmpVec.y > -1.02 && tmpVec.y < 1.02;
    ch.el.classList.toggle('visible', vis);
    ch.el.style.transform = `translate(${(tmpVec.x * 0.5 + 0.5) * w}px, ${(-tmpVec.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
  }
  if (christmasOn) {
    for (const item of guestbook.getTreeNoteItems()) {
      const a = treeNoteAnchors[item.idx];
      if (!a) continue;
      tmpVec.copy(a).project(camera);
      const vis = tmpVec.z > -1 && tmpVec.z < 1 && tmpVec.x > -1.06 && tmpVec.x < 1.06 && tmpVec.y > -1.06 && tmpVec.y < 1.06;
      item.el.classList.toggle('visible', vis);
      item.el.style.transform = `translate(${(tmpVec.x * 0.5 + 0.5) * w}px, ${(-tmpVec.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
    }
  }
}

window.addEventListener('resize', () => { projDirty = true; });

const startTime = performance.now();
const fullscreenPanels = Array.from(document.querySelectorAll('.modal'));
let lastFrame = startTime;
let lastShadow = 0;

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  // Full-window panels can reuse the last frame behind their blurred backdrop.
  if (document.hidden || (!projDirty && fullscreenPanels.some(p => p.classList.contains('open')))) return;
  // The sun and the small moving shadow casters move slowly compared to
  // the camera. Reuse the depth map between updates on high-refresh screens.
  if (isShot || projDirty || now - lastShadow >= 40) {
    renderer.shadowMap.needsUpdate = true;
    lastShadow = now;
  }
  const elapsed = isShot ? 1.6 : (now - startTime) / 1000;
  dioramaState.time = elapsed;

  const tentT = getActionElapsed('tent', now);
  const tentPulse = tentT >= 0 ? Math.pow(Math.sin(Math.PI * Math.min(1, tentT / 2.9)), 1.15) : 0;

  if (buttonZoom !== null) {
    camera.zoom = THREE.MathUtils.damp(camera.zoom, buttonZoom, 17, isShot ? 1 : dt);
    if (Math.abs(camera.zoom - buttonZoom) < .001) {
      camera.zoom = buttonZoom;
      buttonZoom = null;
    }
    camera.updateProjectionMatrix();
  }
  if (camAnim?.(now)) camAnim = null;

  if (inInterior) {
    interiorControls.update();
    tentInterior.update(elapsed);
    renderer.render(scene, interiorCamera);
    projDirty = false;
    return;
  }

  controls.update();
  camera.updateMatrixWorld();
  const globeAmount = globe.frame(camera, viewport, christmasOn, isShot ? 1 : dt);
  controls.enablePan = globeAmount < .52;
  if (globeAmount > .52 && activeHotspot && !document.body.classList.contains('globe-view')) closeInfoCard();
  document.body.classList.toggle('globe-view', globeAmount > .52);
  waterMat.uniforms.uTime.value = elapsed;
  terrace.update(elapsed, lighting.getNightFactor());

  // Background ridge parallax tied to camera azimuth
  const azim = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  const pxShift = Math.round(Math.sin(azim) * -36 * 10) / 10;
  if (pxShift !== lastParallax) {
    lastParallax = pxShift;
    rootEl.style.setProperty('--ridge-shift', `${pxShift}px`);
  }

  // Animated groups
  for (const entry of dioramaState.animated) {
    if (entry.type === 'mote' && entry.mote && entry.basePos) {
      const ph = entry.phase || 0;
      const amp = entry.amp || 0.1;
      entry.mote.position.set(
        entry.basePos.x + Math.sin(elapsed * 0.36 + ph) * amp,
        entry.basePos.y + Math.sin(elapsed * 0.62 + ph * 1.7) * amp * 0.65,
        entry.basePos.z + Math.cos(elapsed * 0.29 + ph) * amp
      );
    } else if (entry.type === 'flags' && entry.flags) {
      for (let i = 0; i < entry.flags.length; i++) {
        const fl = entry.flags[i];
        fl.rotation.z = (fl.userData.flagBase || 0) + Math.sin(elapsed * 1.85 + i * 0.73) * 0.13 * (1 + tentPulse * 1.7) + Math.sin(elapsed * 7.5 + i * 1.1) * 0.11 * tentPulse;
        fl.rotation.y = Math.sin(elapsed * 1.2 + i * 0.5) * 0.12 * (1 + tentPulse * 1.4);
      }
    }
  }

  // Tent lantern celebration ring (hero oak trees sway internally inside seasons.update)
  if (tentT >= 0) {
    ringGroup.visible = true;
    const env = Math.sin(Math.PI * Math.min(1, tentT / 2.9));
    for (const r of ringSprites) {
      const a = r.angle + tentT * 1.42;
      const blink = 0.55 + 0.45 * Math.sin(tentT * 8.5 + r.phase);
      r.sprite.position.set(Math.cos(a) * 2.83, 2.16 + Math.sin(a * 3) * 0.19 + Math.sin(tentT * 4 + r.phase) * 0.06, Math.sin(a) * 2.83);
      r.sprite.material.opacity = env * blink * 0.78;
    }
  } else if (ringGroup.visible) {
    ringGroup.visible = false;
  }

  // Head nod
  const headT = getActionElapsed('head', now);
  if (headT >= 0) {
    const d = Math.exp(-headT * 3.15);
    rt.head.rotation.z = rest.head.z + Math.sin(headT * Math.PI * 4.4) * d * 0.1;
    rt.head.rotation.x = rest.head.x + Math.sin(headT * Math.PI * 2.8) * d * 0.035;
  } else rt.head.rotation.copy(rest.head);

  // Bell jingle (stationary walnut base, vibrating dome & plunger press — zero clipping!)
  const bellT = getActionElapsed('entrance', now);
  if (rt.bellGroup && rest.bell) {
    if (bellT >= 0) {
      const d = Math.exp(-bellT * 3.0);
      if (bellDomeGroup) {
        bellDomeGroup.rotation.z = Math.sin(bellT * 28) * d * 0.085;
        bellDomeGroup.position.y = 0.042 + Math.abs(Math.sin(bellT * 18)) * d * 0.008;
      }
      if (bellPlunger) {
        bellPlunger.position.y = -Math.exp(-bellT * 9.5) * Math.sin(Math.min(Math.PI, bellT * 14)) * 0.02;
      }
      if (rt.bellWaveRing) {
        const u = Math.min(1, bellT / 0.95);
        rt.bellWaveRing.visible = u < 1;
        rt.bellWaveRing.scale.setScalar(1 + u * 4.2);
        (rt.bellWaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.85;
      }
    } else {
      rt.bellGroup.rotation.copy(rest.bell);
      if (bellDomeGroup) {
        bellDomeGroup.rotation.set(0, 0, 0);
        bellDomeGroup.position.y = 0.042;
      }
      if (bellPlunger) bellPlunger.position.y = 0;
      if (rt.bellWaveRing) rt.bellWaveRing.visible = false;
    }
  }

  const simmering = fireLit && cooking.phase === 1;
  rt.campfire.update(isShot ? 2 : dt, elapsed, fireLit, simmering, lighting.getNightFactor());
  rt.potGroup.rotation.z = rest.pot.z + (simmering ? Math.sin(elapsed * 8) * 0.032 : 0);

  // Horses joyful bounce
  const horseT = getActionElapsed('horse', now);
  for (const [idx, hObj, hRest, pRest] of [[0, rt.horse, rest.horse, rest.horsePos], [1, rt.horse2, rest.horse2, rest.horse2Pos]] as const) {
    const tLocal = horseT < 0 ? -1 : horseT - idx * 0.17;
    if (tLocal >= 0) {
      const d = Math.exp(-tLocal * 3.2);
      hObj.position.y = pRest.y + Math.max(0, Math.sin(tLocal * Math.PI * 4.5)) * d * (idx === 0 ? 0.1 : 0.07);
      hObj.rotation.z = hRest.z + Math.sin(tLocal * Math.PI * 4.8) * d * (idx === 0 ? 0.055 : 0.038);
      hObj.rotation.x = hRest.x + Math.sin(tLocal * Math.PI * 3.3) * d * 0.028;
    } else {
      hObj.position.copy(pRest);
      hObj.rotation.copy(hRest);
    }
  }

  // Wagon roll (ONLY spoked wheels spin; hanging lantern swings like a natural pendulum!)
  const wagonT = getActionElapsed('wagon', now);
  if (wagonT >= 0) {
    const d = Math.exp(-wagonT * 2.7);
    rt.wagonGroup.rotation.z = rest.wagon.z + Math.sin(wagonT * 14) * d * 0.042;
    rt.wagonGroup.position.y = rest.wagonPos.y + Math.max(0, Math.sin(wagonT * 9)) * d * 0.012;
    const u = Math.min(1, wagonT / 2.5);
    const spin = Math.PI * 4 * u * u * (3 - 2 * u);
    wagonWheels.forEach((w, i) => { w.rotation.z = wheelRestZ[i] + spin; });
    if (wagonLantern) {
      wagonLantern.rotation.z = Math.sin(wagonT * 6.5) * d * 0.34;
      wagonLantern.rotation.x = Math.cos(wagonT * 5.2) * d * 0.14;
    }
  } else {
    rt.wagonGroup.rotation.copy(rest.wagon);
    rt.wagonGroup.position.copy(rest.wagonPos);
    wagonWheels.forEach((w, i) => { w.rotation.z = wheelRestZ[i]; });
    if (wagonLantern) {
      wagonLantern.rotation.z = Math.sin(elapsed * 1.45) * 0.05;
      wagonLantern.rotation.x = Math.cos(elapsed * 1.15) * 0.03;
    }
  }

  // Pond koi swimming
  const pondT = getActionElapsed('pond', now);
  if (pondT >= 0) {
    koiGroup.visible = true;
    for (const k of koi) {
      const ph = k.group.userData.phase * 18;
      const u = (((k.start + pondT * k.speed + Math.sin(pondT * 1.55 + ph) * 0.012) % 1) + 1) % 1;
      const p = k.curve.getPointAt(u);
      const tg = k.curve.getTangentAt(u);
      k.group.position.copy(p);
      k.group.position.y += Math.sin(elapsed * 2.8 + ph) * 0.009;
      const yaw = Math.atan2(tg.x, tg.z);
      if (k.yaw === null) k.yaw = yaw;
      else {
        const diff = Math.atan2(Math.sin(yaw - k.yaw), Math.cos(yaw - k.yaw));
        k.yaw += diff * Math.min(1, dt * 4.8);
      }
      k.group.rotation.y = k.yaw + Math.sin(elapsed * 2.6 + ph) * 0.12;
      k.group.rotation.z = Math.sin(elapsed * 3.8 + ph) * 0.1;
      k.group.userData.tail.rotation.y = Math.sin(elapsed * 11.5 + ph * 1.2) * 0.58;
      const fadeIn = Math.min(1, pondT * 4);
      const fadeOut = Math.min(1, Math.max(0, (3.25 - pondT) * 4));
      k.group.scale.setScalar(k.group.userData.size * fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut * fadeOut * (3 - 2 * fadeOut));
      k.group.visible = k.group.scale.x > 0.002;
    }
  } else if (koiGroup.visible) {
    koiGroup.visible = false;
    for (const k of koi) k.yaw = null;
  }

  // Smooth automatic 24h game-clock progression (throttled DOM updates for silky 60fps!)
  if (!isShot && !skyDragging && !christmasOn && timeSpeedMode !== 'pause') {
    if (timeSpeedMode === 'real') {
      if (now - lastSkyApplyAt > 1000) {
        lastSkyApplyAt = now;
        setSkyTime(getRealWorldSkyValue(), false);
      }
    } else {
      const unitsPerSec = timeSpeedMode === 'fast' ? 100 / (24 * 10) : 100 / (24 * 60);
      skyValueFloat = (skyValueFloat + unitsPerSec * dt) % 100;
      if (now - lastSkyApplyAt > 200) {
        lastSkyApplyAt = now;
        setSkyTime(skyValueFloat, false);
      }
    }
  }

  moon.update(skyValueFloat, lighting.getNightFactor(), moonCeiling);
  seasons.update(dt, elapsed, {
    globe: globeAmount,
    weatherSnow: currentWeather === 'snow',
    nightFactor: lighting.getNightFactor(),
    dpr: renderer.getPixelRatio(),
  });
  christmas.update(elapsed);
  koroks.update(elapsed, lighting.getNightFactor(), seasons.current === 'winter' || currentWeather === 'snow', fireLit);

  // Lanterns and windows breathe independently of the fire.
  const warmBoost = lighting.getWarmBoost();
  for (let i = 0; i < warmLights.length; i++) {
    const pl = warmLights[i];
    const base = pl.userData.baseIntensity ?? pl.intensity;
    const v = base * warmBoost * (0.93 + 0.07 * Math.sin(elapsed * 2.5 + i * 1.4));
    pl.intensity = v;
  }

  mist.update(now);

  // Camera dirty-check before touching DOM transforms for hotspots / tree notes
  if (projDirty || !prevCamMat.equals(camera.matrixWorldInverse) || !prevCamProj.equals(camera.projectionMatrix)) {
    prevCamMat.copy(camera.matrixWorldInverse);
    prevCamProj.copy(camera.projectionMatrix);
    projDirty = false;
    updateOverlays();
  }

  renderer.render(scene, camera);
}

// Initial draw & boot
handleResize();
controls.update();
camera.updateMatrixWorld();
if (initialView === 'globe') {
  enterChristmas(true);
  camera.zoom = 1 / 1.16;
  camera.updateProjectionMatrix();
  globe.frame(camera, viewport, true, 1);
  document.body.classList.add('globe-view');
  controls.enablePan = false;
  seasons.update(0, 0, { globe: 1, nightFactor: lighting.getNightFactor() });
}
moon.update(skyValueFloat, lighting.getNightFactor(), moonCeiling);
updateOverlays();
projDirty = false;
renderer.render(scene, camera);
requestAnimationFrame(animate);
requestAnimationFrame(() => window.setTimeout(() => {
  loadingEl.classList.add('done');
  document.body.classList.add('ready');
  if (query.has('book') && !isShot) document.getElementById('openBoard')?.click();
}, isShot ? 150 : 500));

// Debug handle
(window as any).__DIORAMA__ = {
  THREE,
  scene,
  camera,
  controls,
  renderer,
  hotspots,
  presets,
  state: dioramaState,
  flyToPreset,
  showHotspot: openHotspot,
  seasonSystem: seasons,
  ambientMusic: audio,
  triggerAction,
  store,
  koroks,
  setSkyTime,
  setWeather,
  enterChristmas,
  exitChristmas,
  enterInterior,
  exitInterior,
  openPhotoSlot: (slotIdx: number) => photoWall.openSlot(slotIdx),
  bellCloseView,
  tentInterior,
};
