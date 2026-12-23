import * as THREE from 'three';
import { addBox, addGlowSprite, makeCyl, makeEllipsoid } from '../mathHelpers';
import type { MaterialBank } from '../materials';

export interface PhotoSlotMeta {
  id: number;
  defaultTitle: string;
  defaultCaption: string;
  isDefaultArt: boolean;
}

export const PHOTO_SLOT_DEFAULTS: PhotoSlotMeta[] = [
  { id: 0, defaultTitle: '双子山晨曦', defaultCaption: '破晓时分，驿站望见的双峰与河谷薄雾。', isDefaultArt: true },
  { id: 1, defaultTitle: '克洛格森林夜萤', defaultCaption: '夏夜迷林深处，点点流萤照亮苔痕与树根。', isDefaultArt: true },
  { id: 2, defaultTitle: '拉聂尔初雪', defaultCaption: '雪线染白松梢，新月与微光静静悬在山脊。', isDefaultArt: true },
  { id: 3, defaultTitle: '海拉鲁平原落日', defaultCaption: '金风吹过原野，远方灯塔与驿站遥相呼应。', isDefaultArt: true },
  { id: 4, defaultTitle: '旅人留影 · 壹', defaultCaption: '可拍下当前沙盘风景，或上传旅途照片挂入此框。', isDefaultArt: false },
  { id: 5, defaultTitle: '旅人留影 · 贰', defaultCaption: '留给下一位途经此地的旅人的空白相框。', isDefaultArt: false },
];

export interface TentInteriorHandle {
  group: THREE.Group;
  frameMeshes: THREE.Mesh[];
  getSlotCanvas: (slotIdx: number) => HTMLCanvasElement;
  setSlotImage: (slotIdx: number, source: CanvasImageSource | null) => void;
  resetSlotDefault: (slotIdx: number) => void;
  setVisible: (visible: boolean) => void;
  update: (elapsed: number) => void;
  getInteriorCameraTarget: () => { pos: THREE.Vector3; target: THREE.Vector3 };
}

function makeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  // Deep teal/indigo woven base
  const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, 252);
  g.addColorStop(0, '#2a6266');
  g.addColorStop(0.58, '#1d464b');
  g.addColorStop(1, '#143036');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  // Concentric stitched cream & crimson borders
  const rings: Array<[number, number, string]> = [
    [232, 16, '#8f2924'],
    [214, 5, '#e8c477'],
    [194, 10, '#c89b4b'],
    [172, 3, '#f2e0b8'],
    [118, 4, '#e0b868'],
  ];
  for (const [r, lw, col] of rings) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Geometric Hylian diamond border
  ctx.fillStyle = '#e8c67a';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 145, cy + Math.sin(a) * 145);
    ctx.rotate(a + Math.PI / 4);
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  }

  // Central golden Triforce emblem
  const drawTri = (tx: number, ty: number, size: number) => {
    const h = (size * Math.sqrt(3)) / 2;
    ctx.beginPath();
    ctx.moveTo(tx, ty - h * 0.55);
    ctx.lineTo(tx - size * 0.5, ty + h * 0.45);
    ctx.lineTo(tx + size * 0.5, ty + h * 0.45);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#f0c75e';
  drawTri(cx, cy - 30, 56);
  drawTri(cx - 29, cy + 20, 56);
  drawTri(cx + 29, cy + 20, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawDefaultPainting(ctx: CanvasRenderingContext2D, slotIdx: number, w = 512, h = 360): void {
  ctx.clearRect(0, 0, w, h);

  if (slotIdx === 0) {
    // 双子山晨曦
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#446894');
    sky.addColorStop(0.42, '#b993a8');
    sky.addColorStop(0.75, '#f2b88a');
    sky.addColorStop(1, '#ffe5b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Rising sun
    const sun = ctx.createRadialGradient(w * 0.5, h * 0.58, 4, w * 0.5, h * 0.58, 95);
    sun.addColorStop(0, 'rgba(255,250,224,0.95)');
    sun.addColorStop(0.45, 'rgba(255,212,148,0.45)');
    sun.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Distant hazy ridge
    ctx.fillStyle = '#8b7e96';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.65);
    ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.5, h * 0.62);
    ctx.quadraticCurveTo(w * 0.78, h * 0.46, w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    // Twin split peaks
    ctx.fillStyle = '#47556b';
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.76);
    ctx.lineTo(w * 0.34, h * 0.2);
    ctx.lineTo(w * 0.46, h * 0.66);
    ctx.lineTo(w * 0.54, h * 0.66);
    ctx.lineTo(w * 0.68, h * 0.16);
    ctx.lineTo(w * 0.94, h * 0.76);
    ctx.closePath();
    ctx.fill();

    // Warm dawn rim on inner split cliff
    ctx.fillStyle = 'rgba(255,205,155,0.45)';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.2);
    ctx.lineTo(w * 0.42, h * 0.45);
    ctx.lineTo(w * 0.46, h * 0.66);
    ctx.lineTo(w * 0.39, h * 0.66);
    ctx.closePath();
    ctx.fill();

    // River & meadow foreground
    ctx.fillStyle = '#3b6446';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.fillStyle = '#6aa7a2';
    ctx.beginPath();
    ctx.moveTo(w * 0.47, h * 0.72);
    ctx.quadraticCurveTo(w * 0.42, h * 0.86, w * 0.62, h);
    ctx.lineTo(w * 0.78, h);
    ctx.quadraticCurveTo(w * 0.56, h * 0.86, w * 0.53, h * 0.72);
    ctx.closePath();
    ctx.fill();
  } else if (slotIdx === 1) {
    // 克洛格森林夜萤
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f2d2c');
    bg.addColorStop(0.55, '#1d4d44');
    bg.addColorStop(1, '#123128');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Misty glow shafts
    const mist = ctx.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.44, 210);
    mist.addColorStop(0, 'rgba(130,235,190,0.34)');
    mist.addColorStop(1, 'rgba(20,60,50,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    // Ancient tree trunks
    const trunks = [50, 125, 220, 310, 395, 465];
    for (let i = 0; i < trunks.length; i++) {
      const tx = trunks[i];
      const tw = 24 + (i % 3) * 14;
      ctx.fillStyle = i % 2 ? '#122923' : '#18382e';
      ctx.fillRect(tx - tw / 2, 0, tw, h * 0.88);
    }

    // Mossy forest floor
    ctx.fillStyle = '#1b3f2b';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.94, w * 0.6, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing fireflies
    const pts = [
      [110, 120, 7], [175, 210, 10], [250, 150, 12], [285, 250, 8],
      [340, 130, 9], [410, 220, 7], [195, 95, 6], [320, 200, 11],
      [140, 260, 6], [260, 210, 8], [385, 110, 5], [220, 180, 6],
    ];
    for (const [x, y, r] of pts) {
      const fg = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
      fg.addColorStop(0, 'rgba(255,252,190,1)');
      fg.addColorStop(0.35, 'rgba(180,248,145,0.65)');
      fg.addColorStop(1, 'rgba(120,220,140,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (slotIdx === 2) {
    // 拉聂尔初雪
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#10213d');
    sky.addColorStop(0.55, '#2b4a70');
    sky.addColorStop(1, '#8fb0cc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle aurora band
    ctx.strokeStyle = 'rgba(125,240,210,0.28)';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.bezierCurveTo(w * 0.3, h * 0.08, w * 0.7, h * 0.36, w, h * 0.16);
    ctx.stroke();

    // Crescent moon
    ctx.fillStyle = '#fff5d4';
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.2, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c3354';
    ctx.beginPath();
    ctx.arc(w * 0.785, h * 0.185, 22, 0, Math.PI * 2);
    ctx.fill();

    // Snowy mountain peaks
    ctx.fillStyle = '#d8e7f4';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.8);
    ctx.lineTo(w * 0.24, h * 0.34);
    ctx.lineTo(w * 0.52, h * 0.68);
    ctx.lineTo(w * 0.74, h * 0.3);
    ctx.lineTo(w, h * 0.78);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    // Shaded slopes
    ctx.fillStyle = 'rgba(65,92,130,0.45)';
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.34);
    ctx.lineTo(w * 0.34, h * 0.76);
    ctx.lineTo(w * 0.52, h * 0.68);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.74, h * 0.3);
    ctx.lineTo(w * 0.85, h * 0.78);
    ctx.lineTo(w, h * 0.78);
    ctx.fill();

    // Snowflakes
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 42; i++) {
      const sx = (i * 97 + 33) % w;
      const sy = (i * 61 + 19) % (h * 0.86);
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 + (i % 3) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (slotIdx === 3) {
    // 海拉鲁平原落日
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.74);
    sky.addColorStop(0, '#5a3a66');
    sky.addColorStop(0.4, '#c46358');
    sky.addColorStop(0.75, '#f0a65a');
    sky.addColorStop(1, '#ffe09c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Setting sun
    ctx.fillStyle = '#fff0bc';
    ctx.beginPath();
    ctx.arc(w * 0.54, h * 0.58, 42, 0, Math.PI * 2);
    ctx.fill();

    // Rolling plains
    ctx.fillStyle = '#755336';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.quadraticCurveTo(w * 0.3, h * 0.6, w * 0.6, h * 0.7);
    ctx.quadraticCurveTo(w * 0.85, h * 0.62, w, h * 0.68);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    // Distant stable silhouette
    ctx.fillStyle = '#2d1c17';
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.7);
    ctx.lineTo(w * 0.29, h * 0.54);
    ctx.lineTo(w * 0.36, h * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(w * 0.28, h * 0.44, 14, 24);
    // Warm tiny lantern dot
    ctx.fillStyle = '#ffd573';
    ctx.beginPath();
    ctx.arc(w * 0.29, h * 0.67, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Empty Zelda parchment slot placeholder
    const pg = ctx.createLinearGradient(0, 0, w, h);
    pg.addColorStop(0, '#f0e2c3');
    pg.addColorStop(1, '#d8c298');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(122,86,44,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(32, 32, w - 64, h - 64);
    ctx.setLineDash([]);

    // Small Triforce crest icon
    ctx.fillStyle = 'rgba(156,112,48,0.42)';
    const tri = (x: number, y: number, s: number) => {
      const hh = (s * Math.sqrt(3)) / 2;
      ctx.beginPath();
      ctx.moveTo(x, y - hh * 0.55);
      ctx.lineTo(x - s * 0.5, y + hh * 0.45);
      ctx.lineTo(x + s * 0.5, y + hh * 0.45);
      ctx.closePath();
      ctx.fill();
    };
    tri(w / 2, h / 2 - 28, 34);
    tri(w / 2 - 18, h / 2 + 2, 34);
    tri(w / 2 + 18, h / 2 + 2, 34);

    ctx.fillStyle = 'rgba(92,62,32,0.72)';
    ctx.font = 'bold 20px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(slotIdx === 4 ? '旅人留影 · 壹' : '旅人留影 · 贰', w / 2, h * 0.72);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = 'rgba(102,72,40,0.65)';
    ctx.fillText('点击画框上传或拍下当前沙盘', w / 2, h * 0.8);
  }

  // Subtle painterly vignette on all frames
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.34, w / 2, h / 2, w * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(26,18,12,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

export function buildTentInterior(parent: THREE.Group, M: MaterialBank): TentInteriorHandle {
  const root = new THREE.Group();
  root.name = 'Hylian stable tent interior';
  root.visible = false;
  parent.add(root);

  const floorY = 0.285;
  const wallR = 1.88;
  const eaveY = 2.28;
  const apexY = 3.5;

  // 1. Cozy plank floor disc
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x6b472d,
    map: M.woodPlankWarm.map,
    roughness: 0.72,
    metalness: 0.02,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(wallR + 0.03, 36), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  root.add(floor);

  // 2. Central Hylian woven rug with Triforce crest
  const rugMat = new THREE.MeshStandardMaterial({
    map: makeRugTexture(),
    roughness: 0.94,
    metalness: 0,
  });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.16, 40), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, floorY + 0.008, 0.05);
  rug.receiveShadow = true;
  root.add(rug);

  // 3. Soft warm inner tent canvas walls & pitched canopy ceiling (inside faces visible!)
  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0xd9be93,
    roughness: 0.94,
    side: THREE.BackSide,
  });
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(wallR, wallR, eaveY - floorY, 32, 1, true), innerWallMat);
  innerWall.position.y = (floorY + eaveY) * 0.5;
  root.add(innerWall);

  const innerRoofMat = new THREE.MeshStandardMaterial({
    color: 0xbfa072,
    roughness: 0.94,
    side: THREE.BackSide,
  });
  const innerRoof = new THREE.Mesh(new THREE.ConeGeometry(wallR + 0.02, apexY - eaveY, 32, 1, true), innerRoofMat);
  innerRoof.position.y = (eaveY + apexY) * 0.5;
  root.add(innerRoof);

  // Wooden wainscoting trim ring around lower wall
  const wainscot = new THREE.Mesh(new THREE.CylinderGeometry(wallR - 0.015, wallR - 0.015, 0.56, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8, side: THREE.BackSide }));
  wainscot.position.y = floorY + 0.28;
  root.add(wainscot);

  // 4. 12 timber rafters + vertical posts converging at ceiling hub
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.sin(a) * (wallR - 0.04);
    const pz = Math.cos(a) * (wallR - 0.04);
    const post = makeCyl(0.045, 0.052, eaveY - floorY, M.woodDark, 7, px, (floorY + eaveY) * 0.5, pz);
    root.add(post);

    const rafterStart = new THREE.Vector3(px, eaveY, pz);
    const rafterEnd = new THREE.Vector3(0, apexY - 0.06, 0);
    const dir = new THREE.Vector3().subVectors(rafterEnd, rafterStart);
    const rafter = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, dir.length(), 6), M.woodDark);
    rafter.position.copy(rafterStart).addScaledVector(dir, 0.5);
    rafter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(rafter);
  }
  root.add(makeCyl(0.24, 0.24, 0.08, M.brass, 12, 0, apexY - 0.06, 0));

  // 5. Warm hanging wheel chandelier with 6 glowing candle bulbs
  const chandelier = new THREE.Group();
  chandelier.position.set(0, 2.38, 0);
  root.add(chandelier);
  chandelier.add(makeCyl(0.012, 0.012, 1.05, M.iron, 6, 0, 0.54, 0));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.034, 8, 28), M.woodDark);
  wheel.rotation.x = Math.PI / 2;
  chandelier.add(wheel);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bx = Math.cos(a) * 0.56;
    const bz = Math.sin(a) * 0.56;
    chandelier.add(makeCyl(0.025, 0.025, 0.055, M.brass, 8, bx, 0.045, bz));
    chandelier.add(makeEllipsoid(M.lanternPaper, new THREE.Vector3(bx, 0.11, bz), 0.038, 0.055, 0.038, 8));
    addGlowSprite(chandelier, new THREE.Vector3(bx, 0.11, bz), 0.42, 0xffd288, 0.36);
  }
  const chandLight = new THREE.PointLight(0xffcb80, 12.5, 7.5, 1.6);
  chandLight.position.set(0, -0.05, 0);
  chandelier.add(chandLight);

  // Subtle fill light aimed at the rear photo wall so every painting reads clearly
  const galleryFill = new THREE.PointLight(0xffe7c2, 6.2, 5.5, 1.5);
  galleryFill.position.set(0, 1.8, -0.35);
  root.add(galleryFill);

  // Cozy front doorway glow curtain facing +Z (where the traveler walked in)
  const doorGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4b8, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
  const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.62), doorGlowMat);
  doorGlow.position.set(0, floorY + 0.82, wallR - 0.05);
  root.add(doorGlow);

  // 6. Two cozy traveler beds on left & right flanks
  const buildBed = (side: -1 | 1, quiltColor: number) => {
    const bed = new THREE.Group();
    bed.position.set(side * 1.18, floorY, 0.48);
    bed.rotation.y = side * -0.32;
    root.add(bed);

    const quiltMat = new THREE.MeshStandardMaterial({ color: quiltColor, roughness: 0.9 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd4, roughness: 0.92 });
    // Frame
    addBox(bed, 0.66, 0.24, 1.02, M.woodDark, 0, 0.14, 0);
    // Mattress & quilt
    addBox(bed, 0.6, 0.11, 0.94, pillowMat, 0, 0.29, 0);
    addBox(bed, 0.61, 0.075, 0.68, quiltMat, 0, 0.34, 0.12);
    // Pillow
    const pil = makeEllipsoid(pillowMat, new THREE.Vector3(0, 0.37, -0.32), 0.22, 0.065, 0.13, 10);
    bed.add(pil);
    // Headboard posts
    addBox(bed, 0.66, 0.34, 0.055, M.woodWarm, 0, 0.36, -0.49);
  };
  buildBed(-1, 0x266b68);
  buildBed(1, 0x99352b);

  // 7. Central low round tea table, two stools, ceramic tea set & traveler journal
  const table = new THREE.Group();
  table.position.set(0, floorY, 0.12);
  root.add(table);
  table.add(makeCyl(0.38, 0.36, 0.045, M.woodWarm, 20, 0, 0.36, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    table.add(makeCyl(0.025, 0.02, 0.35, M.woodDark, 6, Math.cos(a) * 0.25, 0.175, Math.sin(a) * 0.25));
  }
  // Ceramic teapot & cups
  table.add(makeEllipsoid(M.terracotta, new THREE.Vector3(-0.08, 0.44, -0.05), 0.075, 0.065, 0.075, 10));
  table.add(makeCyl(0.028, 0.022, 0.05, M.clothCream, 8, 0.09, 0.41, 0.06));
  table.add(makeCyl(0.028, 0.022, 0.05, M.clothCream, 8, 0.14, 0.41, -0.06));
  // Open journal on table
  addBox(table, 0.22, 0.018, 0.16, M.leather, -0.05, 0.39, 0.14).rotation.y = 0.25;
  addBox(table, 0.19, 0.012, 0.14, M.paperNote, -0.05, 0.402, 0.14).rotation.y = 0.25;

  for (const s of [-1, 1]) {
    const stool = new THREE.Group();
    stool.position.set(s * 0.56, floorY, 0.15);
    stool.add(makeCyl(0.145, 0.14, 0.04, M.woodWarm, 12, 0, 0.24, 0));
    stool.add(makeCyl(0.085, 0.11, 0.22, M.woodDark, 8, 0, 0.11, 0));
    root.add(stool);
  }

  // 8. Rear arc photo wall: 6 carved wood-and-brass picture frames!
  const frameMeshes: THREE.Mesh[] = [];
  const slotCanvases: HTMLCanvasElement[] = [];
  const slotTextures: THREE.CanvasTexture[] = [];

  const frameWoodMat = new THREE.MeshStandardMaterial({ color: 0x52311b, roughness: 0.58, metalness: 0.08 });
  const frameBrassMat = new THREE.MeshStandardMaterial({ color: 0xe6be63, roughness: 0.28, metalness: 0.82 });

  const frameCount = 6;
  const arcRadius = wallR - 0.11;
  for (let i = 0; i < frameCount; i++) {
    // Centered on the back wall (angle PI = -Z axis), spaced evenly so all 6 are visible in one sweep
    const angle = Math.PI + (i - (frameCount - 1) * 0.5) * 0.42;
    const fx = Math.sin(angle) * arcRadius;
    const fz = Math.cos(angle) * arcRadius;
    const fy = floorY + 1.24 + (i % 2 === 0 ? 0.04 : -0.04);

    const frameGroup = new THREE.Group();
    frameGroup.name = `Photo frame ${i + 1}`;
    frameGroup.position.set(fx, fy, fz);
    frameGroup.lookAt(0, fy, 0);
    root.add(frameGroup);

    const pw = 0.58;
    const ph = 0.41;
    // Outer carved walnut frame + inner brass bezel
    addBox(frameGroup, pw + 0.09, ph + 0.09, 0.045, frameWoodMat, 0, 0, -0.02);
    addBox(frameGroup, pw + 0.032, ph + 0.032, 0.036, frameBrassMat, 0, 0, -0.008);

    // Corner brass bosses
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        frameGroup.add(makeCyl(0.014, 0.014, 0.018, frameBrassMat, 6, sx * (pw * 0.5 + 0.028), sy * (ph * 0.5 + 0.028), 0.008));
      }
    }

    // Small brass hanging plaque underneath
    addBox(frameGroup, 0.19, 0.042, 0.012, frameBrassMat, 0, -(ph * 0.5 + 0.075), 0.006);

    // Painting canvas texture
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 360;
    const ctx = canvas.getContext('2d')!;
    drawDefaultPainting(ctx, i, 512, 360);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const picMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.02,
      emissive: 0x221a10,
      emissiveIntensity: 0.22,
    });
    const picMesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), picMat);
    picMesh.position.z = 0.014;
    picMesh.userData.photoSlot = i;
    picMesh.userData.interactive = 'photoFrame';
    frameGroup.add(picMesh);

    frameMeshes.push(picMesh);
    slotCanvases.push(canvas);
    slotTextures.push(tex);
  }

  function setSlotImage(slotIdx: number, source: CanvasImageSource | null): void {
    const canvas = slotCanvases[slotIdx];
    const tex = slotTextures[slotIdx];
    if (!canvas || !tex) return;
    const ctx = canvas.getContext('2d')!;
    if (!source) {
      drawDefaultPainting(ctx, slotIdx, canvas.width, canvas.height);
    } else {
      const sw = (source as HTMLImageElement | HTMLCanvasElement).width || 512;
      const sh = (source as HTMLImageElement | HTMLCanvasElement).height || 360;
      const targetAspect = canvas.width / canvas.height;
      const srcAspect = sw / sh;
      let sx = 0;
      let sy = 0;
      let cw = sw;
      let ch = sh;
      if (srcAspect > targetAspect) {
        cw = sh * targetAspect;
        sx = (sw - cw) * 0.5;
      } else {
        ch = sw / targetAspect;
        sy = (sh - ch) * 0.5;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
    }
    tex.needsUpdate = true;
  }

  return {
    group: root,
    frameMeshes,
    getSlotCanvas: (slotIdx: number) => slotCanvases[slotIdx],
    setSlotImage,
    resetSlotDefault: (slotIdx: number) => setSlotImage(slotIdx, null),
    setVisible(visible: boolean) {
      root.visible = visible;
    },
    update(elapsed: number) {
      if (!root.visible) return;
      chandelier.rotation.z = Math.sin(elapsed * 0.7) * 0.012;
      chandLight.intensity = 11.8 + Math.sin(elapsed * 5.2) * 0.65;
    },
    getInteriorCameraTarget() {
      // Return local-space cozy entrance view tilted gently down so all 6 frames, Hylian rug, tea table & both beds read together
      return {
        pos: new THREE.Vector3(0, floorY + 1.42, 1.46),
        target: new THREE.Vector3(0, floorY + 0.98, -0.25),
      };
    },
  };
}
