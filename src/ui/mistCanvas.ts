import { createRng } from '../scene/mathHelpers';

export interface MistController {
  update: (nowMs: number) => void;
  setEnabled: (on: boolean) => void;
  readonly enabled: boolean;
}

export function createMistCanvas(canvas: HTMLCanvasElement): MistController {
  const ctx = canvas.getContext('2d')!;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let enabled = true;
  let dirtyClear = false;
  let layers: Array<{
    n: number;
    rgb: string;
    y: number;
    spread: number;
    r: number;
    a: number;
    speed: number;
    stretch: number;
    sway: number;
    image: HTMLCanvasElement;
    puffs: Array<{ x: number; y: number; r: number; speed: number; phase: number; alpha: number }>;
  }> = [];
  const cursor = { x: 0, y: 0, active: false };
  const trail: Array<{ x: number; y: number; at: number }> = [];

  function makePuff(rgb: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const gctx = c.getContext('2d')!;
    const grad = gctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    grad.addColorStop(0, `rgba(${rgb},.88)`);
    grad.addColorStop(0.27, `rgba(${rgb},.58)`);
    grad.addColorStop(0.58, `rgba(${rgb},.23)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 256);
    return c;
  }

  function rebuildLayers() {
    const s = Math.min(w, h);
    const rng = createRng(9031);
    const defs = [
      { n: 5, rgb: '214,230,245', y: 0.39, spread: 0.17, r: 0.34, a: 0.095, speed: 5, stretch: 1.75, sway: 16 },
      { n: 7, rgb: '247,230,214', y: 0.54, spread: 0.14, r: 0.23, a: 0.115, speed: 9, stretch: 1.5, sway: 14 },
      { n: 8, rgb: '230,240,232', y: 0.67, spread: 0.18, r: 0.17, a: 0.14, speed: 14, stretch: 1.42, sway: 12 },
      { n: 6, rgb: '255,244,232', y: 0.82, spread: 0.13, r: 0.12, a: 0.16, speed: 20, stretch: 1.35, sway: 10 },
    ];
    layers = defs.map((d) => ({
      ...d,
      image: makePuff(d.rgb),
      puffs: Array.from({ length: d.n }, () => ({
        x: rng() * w,
        y: (d.y + (rng() - 0.5) * d.spread) * h,
        r: s * d.r * (0.82 + rng() * 0.42),
        speed: d.speed * (0.65 + rng() * 0.7),
        phase: rng() * 6.28,
        alpha: 0.72 + rng() * 0.35,
      })),
    }));
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildLayers();
  }

  function punch(x: number, y: number, r: number, alpha: number) {
    const grad = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.42, 'rgba(0,0,0,.94)');
    grad.addColorStop(0.77, 'rgba(0,0,0,.35)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', (e) => {
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.active = true;
    if (enabled) {
      trail.push({ x: e.clientX, y: e.clientY, at: performance.now() });
      if (trail.length > 38) trail.shift();
    }
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    cursor.x = e.clientX;
    cursor.y = e.clientY;
    cursor.active = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { cursor.active = false; });
  window.addEventListener('blur', () => { cursor.active = false; });

  resize();

  return {
    update(nowMs: number) {
      // Optimization: when disabled, clear once and skip per-frame full-screen canvas clearing
      if (!enabled) {
        if (dirtyClear) {
          ctx.clearRect(0, 0, w, h);
          dirtyClear = false;
        }
        return;
      }
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const t = nowMs / 1000;
      for (const layer of layers) {
        for (const p of layer.puffs) {
          const span = w + p.r * layer.stretch * 2;
          const x = (((p.x + t * p.speed + p.r * layer.stretch) % span) + span) % span - p.r * layer.stretch;
          const y = p.y + Math.sin(t * 0.12 + p.phase) * layer.sway;
          const rad = p.r * (1 + 0.045 * Math.sin(t * 0.33 + p.phase));
          ctx.save();
          ctx.globalAlpha = layer.a * p.alpha * (0.78 + 0.22 * Math.sin(t * 0.24 + p.phase));
          ctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(layer.image, x - rad * layer.stretch, y - rad, rad * 2 * layer.stretch, rad * 2);
          ctx.restore();
        }
      }
      const now = performance.now();
      for (let i = trail.length - 1; i >= 0; i--) {
        if (now - trail[i].at > 1150) trail.splice(i, 1);
      }
      for (const pt of trail) {
        const age = now - pt.at;
        const k = 1 - age / 1150;
        punch(pt.x, pt.y, Math.min(w, h) * (0.105 + 0.055 * k), k * k * 0.95);
      }
      if (cursor.active) punch(cursor.x, cursor.y, Math.min(w, h) * 0.145, 0.78);
    },
    setEnabled(on: boolean) {
      enabled = !!on;
      canvas.style.opacity = enabled ? '1' : '0';
      if (!enabled) dirtyClear = true;
    },
    get enabled() { return enabled; },
  };
}
