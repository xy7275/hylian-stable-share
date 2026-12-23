import * as THREE from 'three';
import type { MaterialBank } from '../scene/materials';
import { getBondLevel, type GameStore, type SaddleThemeId } from './state';

export interface SaddleTheme {
  id: SaddleThemeId;
  label: string;
  cost: number;
  clothHex: number;
  darkHex: number;
}

export const SADDLE_THEMES: SaddleTheme[] = [
  { id: 'teal', label: '旅人青绿鞍', cost: 0, clothHex: 0x1e656f, darkHex: 0x133e3d },
  { id: 'royal', label: '皇家金蓝鞍', cost: 30, clothHex: 0x1e3f7a, darkHex: 0x14264f },
  { id: 'christmas', label: '赤金节庆鞍', cost: 45, clothHex: 0x9b2226, darkHex: 0x5c1115 },
];

export interface HorseBondUI {
  refresh: (visible: boolean) => void;
  applySaddleToScene: () => void;
}

export function initHorseBondUI(opts: {
  store: GameStore;
  M: MaterialBank;
  onFeed: () => void;
  onPet: () => void;
  toast: (msg: string) => void;
}): HorseBondUI {
  const { store, M, onFeed, onPet, toast } = opts;
  const panel = document.getElementById('horseBondPanel')!;
  const label = document.getElementById('horseBondLabel')!;
  const nameInput = document.getElementById('horseNameInput') as HTMLInputElement;
  const saveBtn = document.getElementById('horseNameSave')!;
  const fill = document.getElementById('horseBondFill')!;
  const feedBtn = document.getElementById('horseFeedBtn')!;
  const petBtn = document.getElementById('horsePetBtn')!;
  const saddleRow = document.getElementById('saddleRow')!;

  function applySaddleToScene() {
    const theme = SADDLE_THEMES.find((t) => t.id === store.state.saddleTheme) || SADDLE_THEMES[0];
    M.saddleCloth.color.setHex(theme.clothHex);
    M.saddleClothDark.color.setHex(theme.darkHex);
  }

  function render() {
    const s = store.state;
    const lv = getBondLevel(s.horseBond);
    label.textContent = `${s.horseName} · 亲密度 Lv.${lv}`;
    if (document.activeElement !== nameInput) nameInput.value = s.horseName;
    fill.style.width = `${Math.min(100, (s.horseBond / 125) * 100)}%`;

    saddleRow.replaceChildren();
    for (const theme of SADDLE_THEMES) {
      const unlocked = s.unlockedSaddles.includes(theme.id);
      const active = s.saddleTheme === theme.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `saddle-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
      btn.textContent = unlocked ? theme.label : `🔒 ${theme.label} (${theme.cost}点)`;
      btn.addEventListener('click', () => {
        const res = store.selectOrUnlockSaddle(theme.id, theme.cost);
        if (!res.ok) {
          toast(res.reason || '点数还不够哦');
          return;
        }
        applySaddleToScene();
        toast(unlocked ? `已为 ${s.horseName} 换上${theme.label}` : `解锁并换上「${theme.label}」！`);
      });
      saddleRow.appendChild(btn);
    }
  }

  saveBtn.addEventListener('click', () => {
    store.setHorseName(nameInput.value);
    toast(`记住啦，它现在叫「${store.state.horseName}」`);
    render();
  });

  feedBtn.addEventListener('click', () => {
    const res = store.addHorseBond(10);
    onFeed();
    toast(res.leveledUp
      ? `${store.state.horseName} 吃得超开心！亲密度升到 Lv.${res.level} 啦！`
      : `${store.state.horseName} 咔嚓吃掉了一颗海拉鲁苹果（亲密度 +10）`);
    render();
  });

  petBtn.addEventListener('click', () => {
    const res = store.addHorseBond(5);
    onPet();
    toast(res.leveledUp
      ? `${store.state.horseName} 蹭了蹭你，亲密度升到 Lv.${res.level}！`
      : `轻轻顺了顺 ${store.state.horseName} 的鬃毛，它舒服地打了个响鼻。`);
    render();
  });

  store.subscribe(() => {
    applySaddleToScene();
    render();
  });
  applySaddleToScene();
  render();

  return {
    refresh(visible: boolean) {
      panel.hidden = !visible;
      if (visible) render();
    },
    applySaddleToScene,
  };
}
