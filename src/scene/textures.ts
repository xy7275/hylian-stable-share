import * as THREE from 'three';
import { createRng, hexToRgb, rgba } from './mathHelpers';

export function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { srgb?: boolean; repeat?: boolean; aniso?: number } = {}
): THREE.CanvasTexture {
  const { srgb = true, repeat = false, aniso = 8 } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

export function cloneRepeatTex(tex: THREE.Texture, rx = 1, ry = 1, rotation = 0): THREE.Texture {
  const c = tex.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.rotation = rotation;
  c.needsUpdate = true;
  return c;
}

export function makeWoodTex(baseHex = 0x4a2a12, seed = 3, grain = 0.22): THREE.CanvasTexture {
  const [r, g, b] = hexToRgb(baseHex);
  const rng = createRng(seed);
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, rgba(r * 1.1, g * 1.08, b * 1.06));
    grad.addColorStop(0.5, rgba(r, g, b));
    grad.addColorStop(1, rgba(r * 0.82, g * 0.8, b * 0.78));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 75; i++) {
      const y0 = rng() * h;
      const amp = 1 + rng() * 3;
      const ph = rng() * 6;
      ctx.strokeStyle = rgba(255, 225, 190, (0.025 + rng() * 0.06) * grain * 4);
      ctx.lineWidth = 0.5 + rng() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin(x * 0.018 + ph) * amp + Math.sin(x * 0.052 + ph * 2) * 0.8;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = rgba(20, 8, 5, 0.09 + rng() * 0.1);
      ctx.lineWidth = 0.6 + rng() * 1.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + 2 + Math.sin(x * 0.021 + ph) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const kx = rng() * w;
      const ky = rng() * h;
      for (let j = 0; j < 5; j++) {
        ctx.strokeStyle = rgba(25, 9, 6, 0.15);
        ctx.beginPath();
        ctx.ellipse(kx, ky, 8 + j * 5, 2 + j * 1.3, 0.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, { repeat: true });
}

// A continuous strip for turned and moulded wood. Periodic warping keeps
// the fibres aligned where the UVs wrap, even across the rounded corners.
export function makeWalnutTex(): THREE.CanvasTexture {
  const rng = createRng(448);
  return makeCanvasTex(1024, 192, (ctx, w, h) => {
    const data = ctx.createImageData(w, h);
    for (let x = 0; x < w; x++) {
      const a = x * Math.PI * 2 / w;
      const wave = Math.sin(a) * 4 + Math.sin(3 * a + 0.6) * 1.8 + Math.cos(8 * a) * 0.44;
      for (let y = 0; y < h; y++) {
        const grain = y + wave * Math.sin(y * 0.05 + a) + 1.7 * Math.sin(4 * a + y * 0.06);
        const streak = Math.sin(grain * 0.24 + Math.cos(a * 2)) * 0.7 + Math.sin(grain * 0.11) * 0.47;
        const fibre = Math.pow(Math.max(0, Math.sin(grain * 1.2 + streak * 3)), 4);
        const value = 1 + 0.092 * streak - 0.12 * fibre + (rng() - 0.5) * 0.13;
        const k = (y * w + x) * 4;
        data.data[k] = 126 * value;
        data.data[k + 1] = 70 * value;
        data.data[k + 2] = 42 * value;
        data.data[k + 3] = 255;
      }
    }
    ctx.putImageData(data, 0, 0);
  }, { repeat: true });
}

export function makeStoneTex(seed = 12): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6f6151';
    ctx.fillRect(0, 0, w, h);
    const rows = 7;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4 + (r % 2);
      const cw = w / cols;
      const off = r % 2 ? cw * 0.45 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off + 3;
        const y = r * rh + 3;
        const bw = cw - 6;
        const bh = rh - 6;
        const v = 0.82 + rng() * 0.3;
        const br = 156 * v;
        const bg = 139 * v;
        const bb = 112 * v;
        const grad = ctx.createLinearGradient(x, y, x + bw, y + bh);
        grad.addColorStop(0, rgba(br * 1.12, bg * 1.1, bb * 1.08));
        grad.addColorStop(0.55, rgba(br, bg, bb));
        grad.addColorStop(1, rgba(br * 0.8, bg * 0.8, bb * 0.78));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(55,45,35,.38)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,230,190,.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 7, y + 2);
        ctx.lineTo(x + bw - 7, y + 2);
        ctx.stroke();
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = rng() > 0.55 ? 'rgba(60,45,32,.22)' : 'rgba(255,235,200,.12)';
          ctx.beginPath();
          ctx.ellipse(x + rng() * bw, y + rng() * bh, 1 + rng() * 4, 0.7 + rng() * 2.5, rng() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        if (rng() < 0.35) {
          ctx.strokeStyle = 'rgba(60,45,32,.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          let cx = x + rng() * bw;
          let cy = y + 2;
          ctx.moveTo(cx, cy);
          for (let j = 0; j < 4; j++) {
            cx += (rng() - 0.5) * 20;
            cy += (rng() * bh) / 4;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(${60 + rng() * 30},${75 + rng() * 35},${30 + rng() * 20},${0.04 + rng() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 10 + rng() * 30, 4 + rng() * 12, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makeRoofTileTex(seed = 4): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#35433f';
    ctx.fillRect(0, 0, w, h);
    const tw = 24;
    const th = 26;
    for (let y = -th; y < h + th; y += th) {
      for (let x = -tw; x < w + tw; x += tw) {
        const v = 0.86 + rng() * 0.26;
        const grad = ctx.createLinearGradient(x, y, x + tw, y);
        grad.addColorStop(0, rgba(31 * v, 43 * v, 41 * v));
        grad.addColorStop(0.28, rgba(70 * v, 88 * v, 82 * v));
        grad.addColorStop(0.52, rgba(91 * v, 108 * v, 101 * v));
        grad.addColorStop(0.74, rgba(54 * v, 69 * v, 64 * v));
        grad.addColorStop(1, rgba(25 * v, 33 * v, 32 * v));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x + 2, y - 4, tw - 3, th + 10, [1, 1, 8, 8]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,14,15,.48)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + th + 4);
        ctx.quadraticCurveTo(x + tw * 0.5, y + th + 13, x + tw - 1, y + th + 4);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(180,195,175,.11)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 7, y + 4);
        ctx.lineTo(x + 7, y + th - 1);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 50; i++) {
      ctx.fillStyle = `rgba(${80 + rng() * 40},${90 + rng() * 30},${40 + rng() * 20},${0.04 + rng() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 30, 3 + rng() * 12, rng() * 3, 0, 7);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makePlasterTex(seed = 8): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ddc39b');
    grad.addColorStop(0.55, '#c8a67a');
    grad.addColorStop(1, '#a9825b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,238,205,.08)' : 'rgba(73,45,24,.08)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 0.6 + rng() * 4, 0.4 + rng() * 2.4, rng() * 3, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const x = rng() * w;
      const y = rng() * h * 0.7;
      const len = 25 + rng() * 120;
      const sg = ctx.createLinearGradient(x, y, x, y + len);
      sg.addColorStop(0, 'rgba(70,48,35,.20)');
      sg.addColorStop(1, 'rgba(70,48,35,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x, y, 2 + rng() * 7, len);
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(93,102,45,.09)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, h * (0.6 + rng() * 0.4), 16 + rng() * 45, 10 + rng() * 30, rng() * 3, 0, 7);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makePlankTex(seed = 9): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#573622';
    ctx.fillRect(0, 0, w, h);
    const rows = 7;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const v = 0.8 + rng() * 0.35;
      const grad = ctx.createLinearGradient(0, y, 0, y + rh);
      grad.addColorStop(0, rgba(130 * v, 86 * v, 55 * v));
      grad.addColorStop(0.5, rgba(114 * v, 72 * v, 43 * v));
      grad.addColorStop(1, rgba(68 * v, 41 * v, 26 * v));
      ctx.fillStyle = grad;
      ctx.fillRect(0, y + 2, w, rh - 4);
      ctx.fillStyle = 'rgba(22,10,6,.65)';
      ctx.fillRect(0, y - 1, w, 3);
      for (let i = 0; i < 16; i++) {
        const sx = rng() * w;
        ctx.strokeStyle = 'rgba(25,12,7,.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, y + 4);
        ctx.bezierCurveTo(sx + 24, y + rh * 0.3, sx - 18, y + rh * 0.6, sx + 12, y + rh - 4);
        ctx.stroke();
      }
      for (const nx of [20, w - 20]) {
        ctx.fillStyle = 'rgba(20,12,9,.6)';
        ctx.beginPath();
        ctx.arc(nx, y + rh * 0.5, 2.5, 0, 7);
        ctx.fill();
      }
    }
  }, { repeat: true });
}

export function makeStrawTex(seed = 14): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b48b54';
    ctx.fillRect(0, 0, w, h);
    const cols = 26;
    const cw = w / cols;
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const v = 0.82 + rng() * 0.32;
      ctx.fillStyle = rgba(180 * v, 142 * v, 88 * v);
      ctx.fillRect(x, 0, cw - 1, h);
      ctx.fillStyle = 'rgba(55,35,18,.38)';
      ctx.fillRect(x + cw - 2, 0, 2, h);
      ctx.fillStyle = 'rgba(255,230,170,.22)';
      ctx.fillRect(x + 1, 0, 1.4, h);
    }
    for (let y = 0; y < h; y += 20) {
      ctx.fillStyle = 'rgba(70,43,22,.38)';
      ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = 'rgba(245,210,150,.22)';
      ctx.fillRect(0, y + 3, w, 1.2);
      for (let i = 0; i < 25; i++) {
        ctx.fillStyle = 'rgba(70,44,22,.21)';
        ctx.fillRect(rng() * w, y + 3, 1.2, 16);
      }
    }
  }, { repeat: true });
}

export function makeWaterRimTex(seed = 21): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3d9f91');
    grad.addColorStop(0.45, '#278a82');
    grad.addColorStop(1, '#0e5d5a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 25; i++) {
      ctx.strokeStyle = `rgba(${180 + rng() * 50},${230 + rng() * 20},${210 + rng() * 25},${0.09 + rng() * 0.2})`;
      ctx.lineWidth = 1 + rng() * 4;
      ctx.beginPath();
      const y = rng() * h;
      ctx.moveTo(0, y);
      for (let x = 0; x < w; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.028 + i) * (4 + rng() * 10) + Math.sin(x * 0.07) * 4);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(217,248,234,${0.05 + rng() * 0.15})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 2 + rng() * 15, 0.7 + rng() * 2.5, 0, 0, 7);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makePaperWindowTex(seed = 4): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f9dc9a');
    grad.addColorStop(0.5, '#f0bd67');
    grad.addColorStop(1, '#b97937');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,205,.12)' : 'rgba(112,61,21,.08)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 8, 1 + rng() * 2);
    }
    for (let i = 0; i < 10; i++) {
      const x = 20 + rng() * (w - 40);
      const y = 30 + rng() * (h - 80);
      ctx.strokeStyle = 'rgba(106,60,30,.25)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 12, y - 18, x - 15, y - 32, x + 6, y - 48);
      ctx.stroke();
    }
  }, { repeat: true });
}

export function makeBotanicalTuftTex(
  seed = 91,
  palette: string[] = ['#2a4e26', '#3d6e32', '#5b9242', '#7db356', '#a8cf74']
): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.52;

    // 1. Tight dark under-foliage core so the tuft reads as a cohesive painted botanical cluster
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 138;
      const x = cx + Math.cos(a) * r * 1.08;
      const y = cy + Math.sin(a) * r * 0.94;
      const rx = 38 + rng() * 34;
      const ry = 28 + rng() * 24;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + (rng() - 0.5) * 0.8);
      ctx.fillStyle = palette[0];
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Layered scalloped broad leaves / cherry blossom clusters radiating outward cleanly
    const drawLeaf = (x: number, y: number, ang: number, len: number, wid: number, col: string, outline: string, highlight: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.bezierCurveTo(-len * 0.15, -wid * 1.25, len * 0.55, -wid * 1.05, len, 0);
      ctx.bezierCurveTo(len * 0.55, wid * 1.05, -len * 0.15, wid * 1.25, -len * 0.45, 0);
      ctx.closePath();

      const g = ctx.createLinearGradient(-len * 0.35, 0, len, 0);
      g.addColorStop(0, col);
      g.addColorStop(0.68, col);
      g.addColorStop(1, highlight);
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.98;
      ctx.fill();

      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.38;
      ctx.stroke();

      // Delicate central mid-rib highlight
      ctx.strokeStyle = highlight;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.32;
      ctx.beginPath();
      ctx.moveTo(-len * 0.25, 0);
      ctx.lineTo(len * 0.72, 0);
      ctx.stroke();
      ctx.restore();
    };

    const outlineCol = palette[0];
    // Mid ring (full body)
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      const dist = 42 + Math.pow(rng(), 0.78) * 102;
      const x = cx + Math.cos(a) * dist * 1.08;
      const y = cy + Math.sin(a) * dist * 0.92;
      const idx = 1 + Math.floor(rng() * Math.max(1, palette.length - 2));
      const len = 46 + rng() * 34;
      const wid = 24 + rng() * 14;
      drawLeaf(x, y, a + (rng() - 0.5) * 0.65, len, wid, palette[idx], outlineCol, palette[palette.length - 1]);
    }

    // Outer sunlit crown silhouette petals / leaf tips
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      const dist = 104 + rng() * 54;
      const x = cx + Math.cos(a) * dist * 1.08;
      const y = cy + Math.sin(a) * dist * 0.9;
      const idx = Math.min(palette.length - 1, Math.floor((0.45 + rng() * 0.55) * palette.length));
      const len = 40 + rng() * 28;
      const wid = 20 + rng() * 12;
      drawLeaf(x, y, a + (rng() - 0.5) * 0.5, len, wid, palette[idx], outlineCol, palette[palette.length - 1]);
    }

    // Bright inner crown highlights (painterly top-lit brush dots)
    for (let i = 0; i < 28; i++) {
      const a = -Math.PI * 0.95 + rng() * Math.PI * 0.9;
      const dist = rng() * 98;
      const x = cx + Math.cos(a) * dist;
      const y = cy - 18 + Math.sin(a) * dist * 0.72;
      drawLeaf(x, y, a + (rng() - 0.5) * 0.8, 30 + rng() * 20, 15 + rng() * 9, palette[palette.length - 1], palette[Math.max(0, palette.length - 2)], '#ffffff');
    }
  });
}

export function makeCliffStrataTex(seed = 55): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    // Rich warm Hyrule sedimentary shale base
    const baseG = ctx.createLinearGradient(0, 0, 0, h);
    baseG.addColorStop(0, '#5a4431');
    baseG.addColorStop(0.14, '#7d624a');
    baseG.addColorStop(0.45, '#6b533e');
    baseG.addColorStop(0.76, '#4d3d30');
    baseG.addColorStop(1, '#362c24');
    ctx.fillStyle = baseG;
    ctx.fillRect(0, 0, w, h);

    // Horizontal sedimentary strata bands (undulating organic geological layers)
    let y = 0;
    const bandCols = ['#8c7258', '#6f5843', '#9d8263', '#564536', '#7b6147', '#4a3c31'];
    while (y < h) {
      const bh = 18 + rng() * 38;
      const col = bandCols[Math.floor(rng() * bandCols.length)];
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.62 + rng() * 0.3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      const waveFreq = 1 + Math.floor(rng() * 3);
      const waveAmp = 3 + rng() * 8;
      const ph = rng() * Math.PI * 2;
      for (let x = 0; x <= w; x += 16) {
        const wy = y + Math.sin((x / w) * Math.PI * 2 * waveFreq + ph) * waveAmp;
        ctx.lineTo(x, wy);
      }
      for (let x = w; x >= 0; x -= 16) {
        const wy = y + bh + Math.sin((x / w) * Math.PI * 2 * waveFreq + ph + 0.6) * waveAmp;
        ctx.lineTo(x, wy);
      }
      ctx.closePath();
      ctx.fill();

      // Sunlit upper mineral lip
      ctx.strokeStyle = 'rgba(242, 218, 182, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y + Math.sin((x / w) * Math.PI * 2 * waveFreq + ph) * waveAmp + 1.5;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      // Deep horizontal weathering fissure
      ctx.strokeStyle = 'rgba(28, 19, 14, 0.56)';
      ctx.lineWidth = 2.2 + rng() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y + bh + Math.sin((x / w) * Math.PI * 2 * waveFreq + ph + 0.6) * waveAmp;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      y += bh * (0.78 + rng() * 0.26);
    }

    ctx.globalAlpha = 1;
    // Vertical cleavage cracks breaking bands into natural blocky rock facets
    for (let i = 0; i < 34; i++) {
      let cx = rng() * w;
      let cy = rng() * h * 0.85;
      const segs = 3 + Math.floor(rng() * 5);
      ctx.strokeStyle = 'rgba(30, 21, 16, 0.42)';
      ctx.lineWidth = 1.4 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < segs; s++) {
        cx += (rng() - 0.5) * 18;
        cy += 16 + rng() * 28;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Subtle mineral speckles & warm dust
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,232,196,0.08)' : 'rgba(28,18,12,0.12)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 4, 1 + rng() * 2.5);
    }

    // Top soil & soft overhanging moss strip
    for (let i = 0; i < 48; i++) {
      const mx = (i / 48) * w + (rng() - 0.5) * 14;
      const mw = 14 + rng() * 22;
      const mh = 10 + rng() * 34;
      const mg = ctx.createLinearGradient(mx, 0, mx, mh);
      mg.addColorStop(0, 'rgba(90, 122, 54, 0.92)');
      mg.addColorStop(0.7, 'rgba(78, 102, 46, 0.55)');
      mg.addColorStop(1, 'rgba(65, 86, 40, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, mh * 0.35, mw * 0.65, mh * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makeEarthySoilStrataTex(seed = 67): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    // Natural cross-section of living Hyrule meadow soil
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3a2b1c'); // dark moist topsoil under grass
    g.addColorStop(0.18, '#543a24');
    g.addColorStop(0.45, '#6e4c30'); // warm terracotta loam/clay
    g.addColorStop(0.72, '#5a3d27'); // compacted subsoil
    g.addColorStop(1, '#3b291b'); // deep damp earth base
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle undulating earth horizons
    const soilCols = ['#62432a', '#7c5737', '#4e3521', '#855f3c', '#452f1e'];
    for (let i = 0; i < 16; i++) {
      const y0 = 36 + (i / 16) * (h - 50);
      const bh = 24 + rng() * 34;
      const ph = rng() * Math.PI * 2;
      const freq = 1 + Math.floor(rng() * 3);
      ctx.fillStyle = soilCols[i % soilCols.length];
      ctx.globalAlpha = 0.28 + rng() * 0.24;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, y0 + Math.sin((x / w) * Math.PI * 2 * freq + ph) * (5 + rng() * 8));
      }
      ctx.lineTo(w, y0 + bh);
      ctx.lineTo(0, y0 + bh);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Fine organic loam granules & dark soil pores
    for (let i = 0; i < 4200; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 0.7 + rng() * 2.4;
      const light = rng();
      if (light > 0.72) ctx.fillStyle = `rgba(176, 134, 88, ${0.14 + rng() * 0.16})`;
      else if (light > 0.35) ctx.fillStyle = `rgba(54, 34, 20, ${0.22 + rng() * 0.22})`;
      else ctx.fillStyle = `rgba(28, 18, 11, ${0.26 + rng() * 0.28})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small embedded pebbles & grit scattered sparsely in the soil
    for (let i = 0; i < 110; i++) {
      const x = rng() * w;
      const y = 58 + rng() * (h - 76);
      const rx = 2.5 + rng() * 7.5;
      const ry = rx * (0.55 + rng() * 0.32);
      const shade = 112 + Math.floor(rng() * 58);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rng() - 0.5) * 0.8);
      ctx.fillStyle = rgba(shade * 1.06, shade * 0.98, shade * 0.86, 0.82);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,18,12,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Top dark humus fringe + hanging grass rootlets & moss tendrils
    for (let i = 0; i < 64; i++) {
      const rx = (i / 64) * w + (rng() - 0.5) * 10;
      const rLen = 22 + rng() * 68;
      ctx.strokeStyle = rng() > 0.4 ? 'rgba(130, 98, 62, 0.42)' : 'rgba(64, 46, 26, 0.55)';
      ctx.lineWidth = 1 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.quadraticCurveTo(rx + (rng() - 0.5) * 18, rLen * 0.5, rx + (rng() - 0.5) * 14, rLen);
      ctx.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const mx = (i / 48) * w + (rng() - 0.5) * 14;
      const mw = 16 + rng() * 26;
      const mh = 12 + rng() * 32;
      const mg = ctx.createLinearGradient(mx, 0, mx, mh);
      mg.addColorStop(0, 'rgba(84, 118, 48, 0.94)');
      mg.addColorStop(0.65, 'rgba(72, 98, 42, 0.52)');
      mg.addColorStop(1, 'rgba(56, 78, 34, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, mh * 0.34, mw * 0.65, mh * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
}

/** Grayscale albedo for the lunar disc. Distorted basin outlines keep
 * the larger maria legible even when the moon is only a few pixels wide. */
export function makeMoonSurfaceTex(seed = 197): THREE.CanvasTexture {
  const rng = createRng(seed);
  const field = Float32Array.from({ length: 256 * 256 }, () => rng() - 0.5);
  function noise(x: number, y: number) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = x - ix, v = y - iy;
    const a = (iy & 255) * 256, b = ((iy + 1) & 255) * 256;
    const i = ix & 255, j = (ix + 1) & 255;
    return (field[a + i] * (1 - u) + field[a + j] * u) * (1 - v)
      + (field[b + i] * (1 - u) + field[b + j] * u) * v;
  }
  const basins = [
    [-0.29, -0.36, 0.29, 0.24], [-0.55, -0.12, 0.22, 0.34],
    [-0.38, 0.13, 0.25, 0.16], [-0.19, 0.27, 0.15, 0.14],
    [0.16, -0.32, 0.18, 0.17], [0.33, -0.10, 0.205, 0.16],
    [0.55, 0.085, 0.145, 0.17], [0.66, -0.31, 0.115, 0.10],
    [0.28, 0.21, 0.108, 0.09],
  ];
  return makeCanvasTex(384, 384, (ctx, w, h) => {
    const data = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x * 2 / w - 1, v = y * 2 / h - 1;
        const fine = noise(u * 106, v * 106) * 0.5 + noise(u * 39, v * 39);
        const rough = noise(u * 14, v * 14) + 0.48 * fine;
        const dx = u + 0.18 * noise(u * 6, v * 7) + 0.045 * rough;
        const dy = v + 0.15 * noise(v * 5, u * 4) + 0.055 * rough;
        let distance = 2;
        for (const [cx, cy, rx, ry] of basins) {
          distance = Math.min(distance, ((dx - cx) / rx) ** 2 + ((dy - cy) / ry) ** 2);
        }
        const sea = 1 - THREE.MathUtils.smoothstep(distance + 0.22 * rough, 0.56, 1.4);
        const light = 229 - sea * 76 + 29 * rough + 27 * fine + 15 * (rng() - 0.5);
        const k = (y * w + x) * 4;
        data.data[k] = data.data[k + 1] = data.data[k + 2] = light;
        data.data[k + 3] = 255;
      }
    }
    ctx.putImageData(data, 0, 0);
    for (const [x, y, r] of [[0.46, 0.78, 0.022], [0.3, 0.47, 0.026], [0.22, 0.39, 0.016]]) {
      ctx.save();
      ctx.translate(w * x, h * y);
      for (let i = 0; i < 21; i++) {
        ctx.rotate(rng() * Math.PI);
        const len = r * w * (2 + rng() * 11);
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, 'rgba(255,255,255,.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, len, 0.6 + rng() * 2);
      }
      ctx.restore();
    }
    for (let i = 0; i < 360; i++) {
      const x = rng() * w, y = rng() * h, r = 0.45 + rng() ** 4 * 5;
      ctx.fillStyle = 'rgba(90,90,90,.17)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.54)';
      ctx.beginPath();
      ctx.arc(x, y, r, -0.1, 2.8);
      ctx.stroke();
    }
  }, { srgb: false });
}

export function makeCanopyCoreTex(seed = 83): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#969696';
    ctx.fillRect(0, 0, w, h);

    // Subtle shadowed dappled pockets so the inner canopy core reads like textured foliage, never smooth plastic
    for (let i = 0; i < 90; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 10 + rng() * 24;
      const v = 90 + Math.floor(rng() * 58);
      ctx.fillStyle = rgba(v, v, v, 0.34);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 240 soft painterly brush leaves tiled across edges
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const rot = rng() * Math.PI * 2;
      const lw = 9 + rng() * 14;
      const lh = 4 + rng() * 6;
      const shade = 112 + Math.floor(rng() * 120);
      const drawAt = (ox: number, oy: number) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.fillStyle = rgba(shade, shade, shade, 0.72 + rng() * 0.22);
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(0, -lh, lw, 0);
        ctx.quadraticCurveTo(0, lh, -lw, 0);
        ctx.fill();
        ctx.restore();
      };
      drawAt(0, 0);
      if (x < 24) drawAt(w, 0);
      if (x > w - 24) drawAt(-w, 0);
      if (y < 24) drawAt(0, h);
      if (y > h - 24) drawAt(0, -h);
    }

    // Tiny crisp dark crevices between brush clusters
    for (let i = 0; i < 65; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.fillStyle = rgba(46, 46, 46, 0.32);
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + rng() * 5, 1.5 + rng() * 3.5, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makeLeafClusterTex(
  seed = 5,
  palette = ['#49521f', '#6f7c2d', '#9a9d48', '#c2b567', '#e1cb82']
): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Fine painted inner twigs radiating softly from cluster core
    for (let i = 0; i < 11; i++) {
      const a = rng() * Math.PI * 2;
      const len = 95 + rng() * 115;
      ctx.strokeStyle = 'rgba(58,42,22,.82)';
      ctx.lineWidth = 3.2 + rng() * 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(
        cx + Math.cos(a - 0.35) * len * 0.48,
        cy + Math.sin(a - 0.35) * len * 0.48,
        cx + Math.cos(a) * len,
        cy + Math.sin(a) * len
      );
      ctx.stroke();
    }

    // Fuller shaded under-cluster backing leaves for lush painterly silhouette
    for (let i = 0; i < 90; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 176;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.9;
      const rot = a + (rng() - 0.5) * 1.6;
      const lw = 28 + rng() * 32;
      const lh = 12 + rng() * 13;
      const col = palette[Math.floor(rng() * Math.max(1, palette.length - 1))];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.86;
      ctx.beginPath();
      ctx.moveTo(-lw, 0);
      ctx.quadraticCurveTo(0, -lh, lw, 0);
      ctx.quadraticCurveTo(0, lh, -lw, 0);
      ctx.fill();
      ctx.restore();
    }

    // Rich crisp hand-painted leaf strokes (260 fuller leaves with mid-ribs & sunlit tips)
    for (let i = 0; i < 260; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * 212;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.92;
      const rot = a + (rng() - 0.5) * 1.45;
      const lw = 20 + rng() * 34;
      const lh = 8 + rng() * 11.5;
      const idx = Math.floor(rng() * palette.length);
      const col = palette[idx];
      const tip = palette[Math.min(palette.length - 1, idx + 1)];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const grad = ctx.createLinearGradient(-lw, 0, lw, 0);
      grad.addColorStop(0, col);
      grad.addColorStop(0.55, col);
      grad.addColorStop(1, tip);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.9 + rng() * 0.1;
      ctx.beginPath();
      ctx.moveTo(-lw, 0);
      ctx.quadraticCurveTo(-lw * 0.15, -lh * 1.15, lw, 0);
      ctx.quadraticCurveTo(-lw * 0.15, lh * 1.15, -lw, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,204,.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-lw * 0.85, 0);
      ctx.lineTo(lw * 0.85, 0);
      ctx.stroke();
      ctx.restore();
    }
  });
}

export function makeWillowTex(seed = 6): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const colors = ['#7b792d', '#9e963e', '#bdb158', '#d4c470', '#6c7228'];
    for (let i = 0; i < 28; i++) {
      const x = 18 + rng() * (w - 36);
      const y = rng() * 80;
      const len = 190 + rng() * (h - y - 200);
      const c1 = (rng() - 0.5) * 50;
      const c2 = (rng() - 0.5) * 22;
      ctx.strokeStyle = 'rgba(107,102,45,.88)';
      ctx.lineWidth = 1.1 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + c1 * 0.4, y + len * 0.3, x - c1 * 0.3, y + len * 0.65, x + c2, y + len);
      ctx.stroke();
      const steps = Math.floor(len / 7);
      for (let j = 0; j < steps; j++) {
        const t = (j + rng() * 0.7) / steps;
        const lx = x + c1 * 0.35 * Math.sin(t * 5) + c2 * t * t;
        const ly = y + len * t;
        const side = j % 2 ? 1 : -1;
        const ang = side * (0.45 + rng() * 0.75);
        const lw = 6 + rng() * 8;
        const lh = 1.3 + rng() * 1.5;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(lw * 0.5, -lh, lw, 0);
        ctx.quadraticCurveTo(lw * 0.5, lh, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

export function makeBambooTex(seed = 7): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const colors = ['#677a2e', '#89963e', '#a9aa51', '#c5bc67', '#d7cb78'];
    for (let i = 0; i < 7; i++) {
      const a = rng() * Math.PI * 2;
      const len = 45 + rng() * 62;
      ctx.strokeStyle = 'rgba(90,104,44,.92)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.quadraticCurveTo(w / 2 + Math.cos(a - 0.3) * len * 0.5, h / 2 + Math.sin(a - 0.3) * len * 0.5, w / 2 + Math.cos(a) * len, h / 2 + Math.sin(a) * len);
      ctx.stroke();
      for (let j = 0; j < 7; j++) {
        const t = 0.22 + j / 8 + rng() * 0.05;
        const x = w / 2 + Math.cos(a) * len * t;
        const y = h / 2 + Math.sin(a) * len * t;
        for (const side of [-1, 1]) {
          const ang = a + side * (0.55 + rng() * 0.5);
          const lw = 18 + rng() * 24;
          const lh = 2.1 + rng() * 2;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(lw * 0.4, -lh * 2, lw, 0);
          ctx.quadraticCurveTo(lw * 0.45, lh * 2, 0, 0);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  });
}

/** Groups of five notched petals, with darker buds deep in each spray. */
export function makeBlossomTex(seed: number, palette: string[]): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(384, 384, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2);
    const tau = Math.PI * 2;
    for (let cluster = 0; cluster < 11; cluster++) {
      const a = cluster * 2.4;
      const d = 122 * Math.sqrt(cluster / 11);
      const cx = Math.cos(a) * d;
      const cy = Math.sin(a) * d * 0.9;
      ctx.fillStyle = palette[0];
      ctx.beginPath();
      ctx.ellipse(cx, cy, 45, 38, a, 0, tau);
      ctx.fill();
      for (let i = 0; i < 10; i++) {
        const angle = i * 2.4 + a;
        const r = Math.sqrt(1 - i / 10) * 48;
        ctx.save();
        ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
        ctx.rotate(angle + rng());
        const size = 17 + rng() * 15;
        ctx.scale(size, size * (0.62 + rng() * 0.38));
        const tone = Math.min(4, 1 + Math.floor(rng() * 2.4 + i * 0.16));
        const petal = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        petal.addColorStop(0, palette[0]);
        petal.addColorStop(0.42, palette[tone - 1]);
        petal.addColorStop(1, palette[tone]);
        ctx.fillStyle = petal;
        for (let p = 0; p < 5; p++) {
          ctx.rotate(tau / 5);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(-0.4, -0.24, -0.59, -1, -0.12, -1);
          ctx.lineTo(0, -0.89);
          ctx.lineTo(0.12, -1);
          ctx.bezierCurveTo(0.59, -1, 0.4, -0.24, 0, 0);
          ctx.fill();
          ctx.fillStyle = '#ffda98';
          ctx.beginPath();
          ctx.arc(0, -0.18, 0.047, 0, tau);
          ctx.fill();
          ctx.fillStyle = petal;
        }
        ctx.restore();
      }
    }
  });
}

export function drawHorseSilhouettePath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.1, 0);
  ctx.bezierCurveTo(-0.25, 0.3, -0.24, 0.67, -0.12, 0.93);
  ctx.bezierCurveTo(-0.17, 1.05, -0.22, 1.2, -0.22, 1.34);
  ctx.bezierCurveTo(-0.08, 1.35, 0, 1.2, 0.04, 1.08);
  ctx.bezierCurveTo(0.14, 1.14, 0.28, 1.15, 0.38, 1.08);
  ctx.bezierCurveTo(0.32, 1.22, 0.27, 1.34, 0.24, 1.45);
  ctx.bezierCurveTo(0.38, 1.38, 0.48, 1.22, 0.55, 1.08);
  ctx.bezierCurveTo(0.71, 1, 0.83, 0.88, 0.91, 0.71);
  ctx.bezierCurveTo(0.97, 0.58, 0.93, 0.46, 0.82, 0.45);
  ctx.bezierCurveTo(0.73, 0.44, 0.63, 0.49, 0.56, 0.55);
  ctx.bezierCurveTo(0.46, 0.51, 0.34, 0.45, 0.27, 0.35);
  ctx.bezierCurveTo(0.24, 0.26, 0.22, 0.15, 0.28, 0);
  ctx.closePath();
}

export function makePlaqueTex(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 236, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 236);
    bg.addColorStop(0, '#3c1d14');
    bg.addColorStop(0.55, '#2d140e');
    bg.addColorStop(1, '#1f0d09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 236);
    ctx.strokeStyle = 'rgba(242,201,136,.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(13, 13, 998, 210);
    ctx.strokeStyle = 'rgba(242,201,136,.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(23, 23, 978, 190);
    for (const [cx, cy, sx, sy] of [[32, 32, 1, 1], [992, 32, -1, 1], [32, 204, 1, -1], [992, 204, -1, -1]]) {
      ctx.strokeStyle = 'rgba(242,201,136,.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx + sx * 10, cy + sy * 10, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    const gold = ctx.createLinearGradient(0, 45, 0, 190);
    gold.addColorStop(0, '#fff0c6');
    gold.addColorStop(0.36, '#edc987');
    gold.addColorStop(0.7, '#c79654');
    gold.addColorStop(1, '#f1d193');
    ctx.save();
    ctx.translate(58, 195);
    ctx.scale(95, -95);
    drawHorseSilhouettePath(ctx);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(242,201,136,.55)';
    ctx.fillRect(251, 57, 2, 120);
    ctx.save();
    ctx.font = '700 108px "STKaiti", "KaiTi", "Kaiti SC", "Noto Serif CJK SC", "SimSun", serif';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = gold;
    ctx.fillText('双子驿站', 318, 116);
    ctx.restore();
    ctx.font = '600 21px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(245,215,165,.9)';
    ctx.fillText('D U E L I N G   P E A K S   S T A B L E   ·   H Y R U L E', 320, 194);
    ctx.fillStyle = '#9d3d31';
    ctx.beginPath();
    ctx.roundRect(887, 66, 62, 78, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,219,172,.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(893, 72, 50, 66);
    ctx.fillStyle = '#ffe1b3';
    ctx.font = '700 38px "STKaiti", "KaiTi", "SimSun", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('驿', 918, 106);
    ctx.font = '600 16px Georgia, serif';
    ctx.fillText('WAY', 918, 134);
  });
}

export function makeBannerTex(): THREE.CanvasTexture {
  return makeCanvasTex(384, 720, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 384, 720);
    grad.addColorStop(0, '#1f746b');
    grad.addColorStop(0.45, '#124e49');
    grad.addColorStop(1, '#0a3333');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 384, 720);
    const rng = createRng(107);
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,231,181,.035)' : 'rgba(0,0,0,.06)';
      ctx.fillRect(rng() * 384, rng() * 720, 1 + rng() * 12, 1);
    }
    ctx.strokeStyle = '#e4bd7d';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, 348, 684);
    ctx.strokeStyle = 'rgba(231,189,126,.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, 320, 656);
    const gold = ctx.createLinearGradient(0, 170, 0, 530);
    gold.addColorStop(0, '#fff0c9');
    gold.addColorStop(0.5, '#eac281');
    gold.addColorStop(1, '#b9874f');
    ctx.save();
    ctx.translate(119, 520);
    ctx.scale(190, -190);
    drawHorseSilhouettePath(ctx);
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,225,171,.72)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(117 - i * 16, 349 - i * 16);
      ctx.quadraticCurveTo(77 - i * 13, 390 - i * 11, 74 - i * 12, 463 - i * 7);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,224,170,.86)';
    for (const [x, y, r] of [[192, 96, 5], [154, 125, 3], [229, 128, 3], [192, 150, 2], [72, 556, 3], [308, 565, 3], [88, 600, 2], [292, 607, 3]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,221,165,.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(154, 125);
    ctx.lineTo(192, 96);
    ctx.lineTo(229, 128);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,221,165,.72)';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.moveTo(106, 590 + i * 25);
      ctx.lineTo(192, 640 + i * 25);
      ctx.lineTo(278, 590 + i * 25);
      ctx.stroke();
    }
  });
}

export function makeShrineGlowTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 320, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 320);
    bg.addColorStop(0, '#0b3739');
    bg.addColorStop(0.55, '#0d5554');
    bg.addColorStop(1, '#061f22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 320);
    const rg = ctx.createRadialGradient(128, 160, 4, 128, 160, 120);
    rg.addColorStop(0, 'rgba(163,255,236,.8)');
    rg.addColorStop(0.35, 'rgba(64,213,194,.36)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = 'rgba(156,255,237,.85)';
    ctx.lineWidth = 5;
    for (const r of [67, 48]) {
      ctx.beginPath();
      ctx.arc(128, 160, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180,255,239,.95)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(73, 139);
    ctx.quadraticCurveTo(128, 102, 183, 139);
    ctx.quadraticCurveTo(128, 208, 73, 139);
    ctx.stroke();
    ctx.fillStyle = 'rgba(174,255,240,.9)';
    ctx.beginPath();
    ctx.ellipse(128, 155, 16, 24, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(211,255,246,.67)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 78, 160 + Math.sin(a) * 78);
      ctx.lineTo(128 + Math.cos(a) * 93, 160 + Math.sin(a) * 86);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(157,255,236,.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(102 + i * 26, 244);
      ctx.lineTo(128 + i * 14 - 14, 230);
      ctx.lineTo(142 + i * 12 - 14, 242);
      ctx.stroke();
    }
  });
}

export function makeClothWeaveTex(seed = 7): THREE.CanvasTexture {
  const rng = createRng(seed);
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e7e0d3';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(62,45,30,.05)' : 'rgba(255,248,230,.10)';
      ctx.fillRect(0, rng() * h, w, 0.6 + rng() * 1.5);
    }
    for (let i = 0; i < 170; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(62,45,30,.04)' : 'rgba(255,248,230,.08)';
      ctx.fillRect(rng() * w, 0, 0.6 + rng() * 1.5, h);
    }
    for (let i = 0; i < 30; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 10 + rng() * 48;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(84,54,34,.12)');
      g.addColorStop(1, 'rgba(84,54,34,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = 25 + rng() * (w - 60);
      const y = 25 + rng() * (h - 60);
      const len = 22 + rng() * 24;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * 3);
      ctx.strokeStyle = 'rgba(70,48,32,.23)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.restore();
    }
  }, { repeat: true });
}

export function makeRosetteTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 244, 0, Math.PI * 2);
    ctx.clip();
    const bg = ctx.createRadialGradient(220, 180, 20, 256, 256, 256);
    bg.addColorStop(0, '#e8b7c6');
    bg.addColorStop(0.55, '#c98ea8');
    bg.addColorStop(1, '#845b83');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const layers = [
      { n: 14, r: 226, l: 116, wd: 70, c: ['#a16a92', '#bd83a4', '#754f78'] },
      { n: 12, r: 178, l: 94, wd: 58, c: ['#d49ab1', '#ebbdca', '#a47195'] },
      { n: 10, r: 122, l: 70, wd: 46, c: ['#efc3cb', '#f5d6d5', '#c18eaa'] },
      { n: 8, r: 66, l: 42, wd: 32, c: ['#f3cfce', '#fbe6df', '#ca9db8'] },
    ];
    for (const layer of layers) {
      for (let i = 0; i < layer.n; i++) {
        const a = (i / layer.n) * Math.PI * 2 + layer.r * 0.003;
        ctx.save();
        ctx.translate(256, 256);
        ctx.rotate(a);
        const pg = ctx.createLinearGradient(layer.r - layer.l, 0, layer.r, 0);
        pg.addColorStop(0, layer.c[2]);
        pg.addColorStop(0.5, layer.c[0]);
        pg.addColorStop(1, layer.c[1]);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(layer.r - layer.l * 0.48, 0, layer.l * 0.55, layer.wd * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(74,45,72,.34)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,226,226,.37)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(layer.r - layer.l * 0.8, 0);
        ctx.lineTo(layer.r - 7, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.fillStyle = '#f7d7c8';
    ctx.beginPath();
    ctx.arc(256, 256, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#6d8e83';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(256, 256, 240, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(239,205,145,.8)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(256, 256, 230, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(65,42,40,.5)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(256, 256, 250, 0, Math.PI * 2);
    ctx.stroke();
  });
}

export function makeStableSignTex(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 320, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#e2c998');
    grad.addColorStop(0.52, '#cfb17b');
    grad.addColorStop(1, '#b49562');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const rng = createRng(33);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(70,42,22,.05)' : 'rgba(255,244,214,.08)';
      ctx.fillRect(rng() * w, rng() * h, 8 + rng() * 60, 0.7 + rng() * 2);
    }
    ctx.strokeStyle = '#503521';
    ctx.lineWidth = 20;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = 'rgba(246,211,150,.48)';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.fillStyle = '#40291a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 162px Georgia, "Times New Roman", serif';
    ctx.fillText('S T A B L E', w / 2, 160);
    for (const x of [56, w - 56]) {
      for (const y of [56, h - 56]) {
        ctx.fillStyle = '#523622';
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,229,170,.4)';
        ctx.beginPath();
        ctx.arc(x - 3, y - 3, 4, 0, 7);
        ctx.fill();
      }
    }
  });
}

export function makeNoticeBoardTex(): THREE.CanvasTexture {
  return makeCanvasTex(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7a593c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b69366';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#4e3625';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    const rng = createRng(504);
    const notes: Array<[number, number, number, number, number, string]> = [
      [28, 36, 140, 170, -0.06, '#ead9ad'],
      [184, 44, 166, 132, 0.045, '#d8c28e'],
      [32, 228, 162, 128, 0.035, '#dfcba0'],
      [210, 198, 146, 184, -0.04, '#f0dfba'],
      [70, 376, 230, 100, 0.02, '#d6bd86'],
    ];
    for (const [x, y, nw, nh, rot, col] of notes) {
      ctx.save();
      ctx.translate(x + nw / 2, y + nh / 2);
      ctx.rotate(rot);
      ctx.translate(-nw / 2, -nh / 2);
      ctx.fillStyle = 'rgba(30,17,10,.3)';
      ctx.fillRect(4, 5, nw, nh);
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, nw, nh);
      ctx.fillStyle = 'rgba(56,38,23,.72)';
      const lines = Math.floor(nh / 14) - 2;
      for (let i = 0; i < lines; i++) {
        ctx.fillRect(12, 16 + i * 12, (nw - 24) * (0.35 + rng() * 0.55), 3.5);
      }
      if (nw > 120) {
        for (let i = 0; i < lines; i++) {
          ctx.fillRect(12, nh - 46 + i * 9, (nw - 24) * (0.3 + rng() * 0.55), 3);
        }
      }
      ctx.fillStyle = '#4b2f1d';
      ctx.beginPath();
      ctx.arc(nw / 2, 7, 5, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(226, 158);
    ctx.scale(0.12, 0.12);
    ctx.fillStyle = 'rgba(79,48,28,.82)';
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-20, -90);
    ctx.lineTo(0, -150);
    ctx.lineTo(20, -90);
    ctx.lineTo(64, -68);
    ctx.lineTo(86, -28);
    ctx.lineTo(40, -18);
    ctx.lineTo(16, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

export function makeValanceTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#ead7b0';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(93,63,37,.14)');
    g.addColorStop(0.3, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(80,47,29,.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const colors = ['#bd5e4f', '#3e7a72', '#d09d57', '#8e5668', '#f1e3c4', '#b9584a'];
    for (let i = 0; i < 22; i++) {
      const x = i * 25 + 5;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(x, h * 0.78);
      ctx.lineTo(x + 10, h * 0.6);
      ctx.lineTo(x + 20, h * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i % 2 ? '#4c796f' : '#b9584a';
      ctx.beginPath();
      ctx.moveTo(x + 10, h * 0.36);
      ctx.lineTo(x + 18, h * 0.5);
      ctx.lineTo(x + 10, h * 0.62);
      ctx.lineTo(x + 2, h * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#7e4c42';
    ctx.fillRect(0, h * 0.855, w, 8);
    ctx.fillStyle = '#c99a5e';
    ctx.fillRect(0, h * 0.885, w, 4);
    ctx.fillStyle = '#ead7b0';
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    for (let i = 0; i < 27; i++) {
      ctx.strokeStyle = 'rgba(102,66,42,.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(10 + i * 19.2, h * 0.83, 10, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }
  }, { repeat: true });
}

export function makeAwningTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#a67c52';
    ctx.fillRect(0, 0, w, h);
    const sw = 54;
    for (let i = 0; i < Math.ceil(w / sw); i++) {
      ctx.fillStyle = i % 2 ? '#b64f42' : '#d1b48a';
      ctx.globalAlpha = 0.64;
      ctx.fillRect(i * sw, 0, sw - 8, h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,226,183,.45)';
      ctx.fillRect(i * sw + 3, 0, 3, h);
      ctx.fillStyle = 'rgba(48,28,20,.45)';
      ctx.fillRect(i * sw + sw - 9, 0, 3, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(48,27,18,.2)');
    g.addColorStop(0.3, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(41,23,17,.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: true });
}

export function makeMeadowTex(): THREE.CanvasTexture {
  const rng = createRng(814);
  return makeCanvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#758c49';
    ctx.fillRect(0, 0, w, h);
    const washes = [
      'rgba(142,151,82,.24)', 'rgba(80,108,49,.26)', 'rgba(160,142,83,.22)',
      'rgba(96,112,58,.22)', 'rgba(129,105,72,.22)',
    ];
    for (let i = 0; i < 260; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 24 + rng() * 120;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, washes[i % washes.length]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 6000; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(46,69,31,.24)' : 'rgba(193,181,102,.19)';
      ctx.lineWidth = 1 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 7, y - 3 - rng() * 10);
      ctx.stroke();
    }
    for (let i = 0; i < 75; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(162,128,91,.34)' : 'rgba(195,161,112,.22)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 6 + rng() * 22, 3 + rng() * 11, rng() * 3, 0, 7);
      ctx.fill();
    }
  });
}

export function makeDirtPathTex(): THREE.CanvasTexture {
  const rng = createRng(201);
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b7926c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 12 + rng() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 2 ? 'rgba(91,61,40,.24)' : 'rgba(223,200,155,.25)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(83,59,42,.24)' : 'rgba(228,208,166,.32)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 1.5 + rng() * 4, 1 + rng() * 2.6, rng() * 3, 0, 7);
      ctx.fill();
    }
  }, { repeat: true });
}

export function makeSeasonParticleTex(kind: 'petal' | 'firefly' | 'leaf' | 'snow'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  if (kind === 'petal') {
    const g = ctx.createRadialGradient(25, 24, 2, 33, 31, 26);
    g.addColorStop(0, '#fff8fa');
    g.addColorStop(0.55, '#ffd2de');
    g.addColorStop(1, '#ee94ae');
    ctx.save();
    ctx.translate(32, 32);
    ctx.rotate(-0.55);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.ellipse(24, 25, 8, 3, -0.55, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'leaf') {
    ctx.save();
    ctx.translate(32, 32);
    ctx.rotate(0.35);
    const g = ctx.createLinearGradient(-24, 0, 25, 0);
    g.addColorStop(0, '#b94d26');
    g.addColorStop(0.55, '#f3b24a');
    g.addColorStop(1, '#f9d985');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-25, 0);
    ctx.quadraticCurveTo(-3, -21, 26, 0);
    ctx.quadraticCurveTo(-2, 19, -25, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(112,57,27,.58)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'snow') {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 29);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.34, 'rgba(232,247,255,.96)');
    g.addColorStop(1, 'rgba(190,224,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.lineTo(15, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,219,1)');
    g.addColorStop(0.2, 'rgba(255,239,145,.92)');
    g.addColorStop(0.56, 'rgba(176,244,144,.35)');
    g.addColorStop(1, 'rgba(120,230,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeStarGlowTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,246,210,1)');
  g.addColorStop(0.22, 'rgba(255,222,144,.72)');
  g.addColorStop(0.55, 'rgba(255,183,90,.20)');
  g.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
