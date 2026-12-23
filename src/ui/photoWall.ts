import { PHOTO_SLOT_DEFAULTS, type TentInteriorHandle } from '../scene/models/tentInterior';

export interface PhotoEntryData {
  title: string;
  caption: string;
  dataUrl?: string;
}

const STORAGE_KEY = 'hylian-stable-photo-wall-v1';

export interface PhotoWallController {
  openSlot: (slotIdx: number) => void;
  closeModal: () => void;
  isModalOpen: () => boolean;
}

export function createPhotoWallController(opts: {
  interior: TentInteriorHandle;
  captureDioramaCanvas: () => HTMLCanvasElement;
  showToast: (msg: string) => void;
}): PhotoWallController {
  const { interior, captureDioramaCanvas, showToast } = opts;
  let saved: Record<string, PhotoEntryData> = {};
  let activeSlot = 0;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw) as Record<string, PhotoEntryData>;
  } catch {
    saved = {};
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      showToast('浏览器存储空间已满，图片仅在本次会话保留');
    }
  }

  function loadImageOntoSlot(slotIdx: number, dataUrl: string) {
    const img = new Image();
    img.onload = () => {
      interior.setSlotImage(slotIdx, img);
      if (activeSlot === slotIdx && isModalOpen()) {
        refreshPreview();
      }
    };
    img.src = dataUrl;
  }

  // Hydrate persisted custom photos at boot
  for (let i = 0; i < PHOTO_SLOT_DEFAULTS.length; i++) {
    const item = saved[String(i)];
    if (item?.dataUrl) loadImageOntoSlot(i, item.dataUrl);
  }

  const modal = document.getElementById('photoModal');
  const previewImg = document.getElementById('photoPreviewImg') as HTMLImageElement | null;
  const titleInput = document.getElementById('photoTitleInput') as HTMLInputElement | null;
  const captionInput = document.getElementById('photoCaptionInput') as HTMLTextAreaElement | null;
  const fileInput = document.getElementById('photoFileInput') as HTMLInputElement | null;
  const slotBadge = document.getElementById('photoSlotBadge');
  const btnCapture = document.getElementById('photoCaptureBtn');
  const btnUpload = document.getElementById('photoUploadBtn');
  const btnSave = document.getElementById('photoSaveBtn');
  const btnDownload = document.getElementById('photoDownloadBtn');
  const btnReset = document.getElementById('photoResetBtn');
  const btnClose = document.getElementById('photoCloseBtn');

  function getMeta(slotIdx: number): PhotoEntryData {
    const def = PHOTO_SLOT_DEFAULTS[slotIdx];
    const s = saved[String(slotIdx)];
    return {
      title: s?.title ?? def.defaultTitle,
      caption: s?.caption ?? def.defaultCaption,
      dataUrl: s?.dataUrl,
    };
  }

  function refreshPreview() {
    if (!previewImg) return;
    try {
      previewImg.src = interior.getSlotCanvas(activeSlot).toDataURL('image/jpeg', 0.9);
    } catch {
      // ignore tainted canvas edge case
    }
  }

  function compressToDataUrl(source: CanvasImageSource, maxW = 768, maxH = 540): string {
    const c = document.createElement('canvas');
    c.width = maxW;
    c.height = maxH;
    const ctx = c.getContext('2d')!;
    const sw = (source as HTMLImageElement | HTMLCanvasElement).width || maxW;
    const sh = (source as HTMLImageElement | HTMLCanvasElement).height || maxH;
    const tAsp = maxW / maxH;
    const sAsp = sw / sh;
    let sx = 0;
    let sy = 0;
    let cw = sw;
    let ch = sh;
    if (sAsp > tAsp) {
      cw = sh * tAsp;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / tAsp;
      sy = (sh - ch) * 0.5;
    }
    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, maxW, maxH);
    return c.toDataURL('image/jpeg', 0.82);
  }

  function openSlot(slotIdx: number) {
    activeSlot = Math.max(0, Math.min(PHOTO_SLOT_DEFAULTS.length - 1, slotIdx));
    const meta = getMeta(activeSlot);
    if (slotBadge) slotBadge.textContent = `画框 ${activeSlot + 1} / ${PHOTO_SLOT_DEFAULTS.length}`;
    if (titleInput) titleInput.value = meta.title;
    if (captionInput) captionInput.value = meta.caption;
    refreshPreview();
    modal?.classList.add('open');
    modal?.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    modal?.classList.remove('open');
    modal?.setAttribute('aria-hidden', 'true');
  }

  function isModalOpen(): boolean {
    return Boolean(modal?.classList.contains('open'));
  }

  btnClose?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  btnSave?.addEventListener('click', () => {
    const prev = saved[String(activeSlot)] ?? {};
    const title = (titleInput?.value || '').trim() || PHOTO_SLOT_DEFAULTS[activeSlot].defaultTitle;
    const caption = (captionInput?.value || '').trim() || PHOTO_SLOT_DEFAULTS[activeSlot].defaultCaption;
    saved[String(activeSlot)] = { ...prev, title, caption };
    persist();
    showToast(`已保存画作说明：《${title}》`);
    closeModal();
  });

  btnCapture?.addEventListener('click', () => {
    try {
      const snap = captureDioramaCanvas();
      const dataUrl = compressToDataUrl(snap);
      interior.setSlotImage(activeSlot, snap);
      const prev = saved[String(activeSlot)] ?? {};
      const title = (titleInput?.value || '').trim() || '驿站沙盘留影';
      const caption = (captionInput?.value || '').trim() || '摄于双子驿站旅人圆帐。';
      saved[String(activeSlot)] = { ...prev, title, caption, dataUrl };
      if (titleInput) titleInput.value = title;
      if (captionInput) captionInput.value = caption;
      persist();
      refreshPreview();
      showToast('已拍下当前沙盘风景并挂入此画框！');
    } catch {
      showToast('沙盘截图失败，请稍后重试');
    }
  });

  btnUpload?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = compressToDataUrl(img);
        interior.setSlotImage(activeSlot, img);
        const prev = saved[String(activeSlot)] ?? {};
        const title = (titleInput?.value || '').trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 18) || '旅人留影';
        const caption = (captionInput?.value || '').trim() || PHOTO_SLOT_DEFAULTS[activeSlot].defaultCaption;
        saved[String(activeSlot)] = { ...prev, title, caption, dataUrl };
        if (titleInput) titleInput.value = title;
        persist();
        refreshPreview();
        showToast('照片已裱入木框并挂上照片墙！');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    fileInput.value = '';
  });

  btnDownload?.addEventListener('click', () => {
    const canvas = interior.getSlotCanvas(activeSlot);
    const meta = getMeta(activeSlot);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${meta.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]/g, '') || 'hylian-photo'}.png`;
    a.click();
    showToast('已下载当前画框图片');
  });

  btnReset?.addEventListener('click', () => {
    delete saved[String(activeSlot)];
    persist();
    interior.resetSlotDefault(activeSlot);
    const def = PHOTO_SLOT_DEFAULTS[activeSlot];
    if (titleInput) titleInput.value = def.defaultTitle;
    if (captionInput) captionInput.value = def.defaultCaption;
    refreshPreview();
    showToast('已恢复默认画作');
  });

  return { openSlot, closeModal, isModalOpen };
}
