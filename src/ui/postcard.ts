import { SEASON_THEMES, type SeasonId } from '../config/seasons';
import { createRng } from '../scene/mathHelpers';
import { formatTime, type GuestbookEntry } from './guestbook';

/** Word-wraps text cleanly using canvas pixel measurement (fixes mixed CJK/Latin ragged lines). */
function wrapTextByWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = cur + ch;
    if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
      lines.push(cur);
      if (lines.length >= maxLines) {
        lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(0, lines[maxLines - 1].length - 1))}…`;
        return lines;
      }
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function initPostcardModal(opts: {
  getSeason: () => SeasonId;
  getWeather: () => string;
  getNightFactor: () => number;
  isChristmas: () => boolean;
  isMistEnabled: () => boolean;
  isFireLit: () => boolean;
  getLatestNote: () => GuestbookEntry;
  getLastDish: () => string | null;
  renderScene: () => HTMLCanvasElement;
  mistCanvas: HTMLCanvasElement;
  toast: (msg: string) => void;
}) {
  const modal = document.getElementById('postcardModal')!;
  const canvas = document.getElementById('postcardCanvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const openBtn = document.getElementById('openPostcard')!;
  const closeBtn = document.getElementById('closePostcard')!;
  const dlBtn = document.getElementById('downloadPostcard')!;
  const includeDish = document.getElementById('postcardIncludeDish') as HTMLInputElement;

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    const season = SEASON_THEMES[opts.getSeason()] || SEASON_THEMES.spring;
    const sky = season.sky;
    const night = opts.getNightFactor();
    const rng = createRng(9921);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Sky gradient
    const sg = ctx.createLinearGradient(0, 0, 0, H * 0.92);
    sg.addColorStop(0, sky.top);
    sg.addColorStop(0.34, sky.mid);
    sg.addColorStop(0.7, sky.low);
    sg.addColorStop(1, sky.bottom);
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);

    // Subtle night darkening on sky (no ctx.filter dependency for Safari compatibility!)
    if (night > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = night * 0.6;
      ctx.fillStyle = '#182442';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // Sun / moon glow aura
    const glow = ctx.createRadialGradient(W * 0.72, H * 0.24, 16, W * 0.72, H * 0.24, W * 0.32);
    glow.addColorStop(0, night > 0.5 ? 'rgba(214,234,255,.35)' : 'rgba(255,232,190,.42)');
    glow.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.7);

    // Stars
    const starAlpha = (parseFloat(sky.star) || 0.2) + night * 0.65;
    ctx.fillStyle = '#fff7df';
    for (let i = 0; i < 110; i++) {
      ctx.globalAlpha = Math.min(1, starAlpha * (0.2 + rng() * 0.65));
      ctx.beginPath();
      ctx.arc(30 + rng() * (W - 60), 24 + rng() * H * 0.58, 0.7 + rng() * 1.9, 0, 6.283);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Distant ridges
    ctx.save();
    ctx.scale(W / 1440, H / 900);
    for (const pathEl of document.querySelectorAll('.dueling-ridge .ridge')) {
      ctx.fillStyle = getComputedStyle(pathEl).fill;
      ctx.fill(new Path2D(pathEl.getAttribute('d') || ''));
    }
    ctx.restore();

    // Soft clouds
    ctx.save();
    ctx.globalAlpha = (parseFloat(sky.cloud) || 0.35) * (1 - night * 0.55);
    const cloud = ctx.createRadialGradient(W * 0.24, H * 0.2, 20, W * 0.24, H * 0.2, W * 0.28);
    cloud.addColorStop(0, 'rgba(255,244,232,.5)');
    cloud.addColorStop(1, 'rgba(255,244,232,0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(0, 0, W, H * 0.6);
    ctx.restore();

    // Live 3D WebGL scene
    const gl = opts.renderScene();
    const scale = Math.max(W / gl.width, H / gl.height);
    ctx.drawImage(gl, (W - gl.width * scale) / 2, (H - gl.height * scale) / 2, gl.width * scale, gl.height * scale);

    // Optional mist overlay composite
    if (opts.isMistEnabled() && opts.mistCanvas.width > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(opts.mistCanvas, 0, 0, W, H);
      ctx.restore();
    }

    // Subtle warm fire wash
    if (opts.isFireLit()) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const fg = ctx.createRadialGradient(W * 0.64, H * 0.64, 20, W * 0.64, H * 0.64, W * 0.26);
      fg.addColorStop(0, 'rgba(255,176,84,.28)');
      fg.addColorStop(1, 'rgba(255,138,63,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // Weather layer
    const weather = opts.getWeather();
    if (weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(209,231,255,.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 120; i++) {
        const rx = rng() * W * 1.15 - 60;
        const ry = rng() * H;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 22, ry + 80 + rng() * 70);
        ctx.stroke();
      }
      ctx.restore();
    } else if (weather === 'snow') {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.86)';
      for (let i = 0; i < 150; i++) {
        ctx.globalAlpha = 0.32 + rng() * 0.55;
        ctx.beginPath();
        ctx.arc(rng() * W, rng() * H, 1.2 + rng() * 3.6, 0, 6.283);
        ctx.fill();
      }
      ctx.restore();
    }

    // Bottom caption scrim
    const scrim = ctx.createLinearGradient(0, H * 0.55, 0, H);
    scrim.addColorStop(0, 'rgba(11,14,25,0)');
    scrim.addColorStop(0.45, 'rgba(11,14,25,.45)');
    scrim.addColorStop(1, 'rgba(10,11,20,.9)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);

    // Frame & masthead
    ctx.strokeStyle = 'rgba(255,229,186,.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, W - 52, H - 52);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff1d8';
    ctx.textAlign = 'left';
    ctx.font = '700 52px "Songti SC", "Noto Serif SC", "STKaiti", serif';
    ctx.fillText('海拉鲁 · 双子驿站', 76, 122);
    ctx.fillStyle = 'rgba(255,233,203,.68)';
    ctx.font = '500 20px Georgia, "Times New Roman", serif';
    ctx.fillText('D U E L I N G   P E A K S   S T A B L E   ·   H Y R U L E', 80, 158);

    // Stamp
    ctx.save();
    ctx.translate(W - 190, 90);
    ctx.rotate(0.055);
    ctx.fillStyle = 'rgba(255,239,209,.12)';
    ctx.strokeStyle = 'rgba(255,231,185,.75)';
    ctx.lineWidth = 3;
    ctx.fillRect(0, 0, 134, 144);
    ctx.strokeRect(0, 0, 134, 144);
    ctx.strokeStyle = 'rgba(255,231,185,.32)';
    ctx.lineWidth = 1;
    ctx.strokeRect(9, 9, 116, 126);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe5b1';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText('HYRULE', 67, 72);
    ctx.font = '500 18px "Songti SC", serif';
    ctx.fillText('驿站邮局', 67, 104);
    ctx.font = '500 14px Georgia, serif';
    ctx.fillText('STABLE POST', 67, 126);
    ctx.restore();

    // Message wrapped by pixel width
    const note = opts.getLatestNote();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff2dc';
    ctx.font = '600 37px "Songti SC", "Noto Serif SC", "STKaiti", serif';
    const lines = wrapTextByWidth(ctx, note.text, W - 200, 2);
    lines.forEach((line, i) => {
      const openQ = i === 0 ? '“' : '';
      const closeQ = i === lines.length - 1 ? '”' : '';
      ctx.fillText(`${openQ}${line}${closeQ}`, 82, H - 238 + i * 58);
    });

    const dish = includeDish.checked ? opts.getLastDish() : null;
    const footerLeft = `${season.title}${opts.isChristmas() ? ' · 圣诞夜' : ''}${dish ? ` · 今日料理：${dish}` : ''}　·　${formatTime(note.time)}`;
    ctx.fillStyle = 'rgba(255,229,193,.76)';
    ctx.font = '500 21px "Songti SC", Georgia, serif';
    ctx.fillText(footerLeft, 84, H - 82);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,229,193,.55)';
    ctx.font = '500 18px Georgia, serif';
    ctx.fillText('A MOMENT KEPT AT THE STABLE', W - 82, H - 82);
    ctx.restore();
  }

  openBtn.addEventListener('click', () => {
    draw();
    modal.classList.add('open');
  });
  includeDish.addEventListener('change', draw);
  closeBtn.addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
  dlBtn.addEventListener('click', () => {
    try {
      const a = document.createElement('a');
      a.download = `hylian-stable-postcard-${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      opts.toast('明信片已经做好了，收好这一晚。');
    } catch {
      opts.toast('明信片暂时没能保存，再试一次吧。');
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') modal.classList.remove('open');
  });
}
