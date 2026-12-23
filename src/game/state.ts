export type SaddleThemeId = 'teal' | 'royal' | 'christmas';

export interface GameSaveState {
  version: number;
  points: number;
  foundKoroks: string[];
  discoveredRecipes: string[];
  lastDish: string | null;
  horseName: string;
  horseBond: number;
  saddleTheme: SaddleThemeId;
  unlockedSaddles: SaddleThemeId[];
}

const SAVE_KEY = 'hylian-stable-game-save-v1';

export const DEFAULT_SAVE: GameSaveState = {
  version: 1,
  points: 0,
  foundKoroks: [],
  discoveredRecipes: [],
  lastDish: null,
  horseName: '艾波娜',
  horseBond: 10,
  saddleTheme: 'teal',
  unlockedSaddles: ['teal'],
};

type Listener = (s: GameSaveState) => void;

export interface GameStore {
  readonly state: GameSaveState;
  addPoints: (delta: number) => void;
  markKorok: (id: string) => boolean;
  unlockRecipe: (id: string, displayName: string) => boolean;
  setLastDish: (name: string) => void;
  setHorseName: (name: string) => void;
  addHorseBond: (delta: number) => { leveledUp: boolean; level: number };
  selectOrUnlockSaddle: (id: SaddleThemeId, cost: number) => { ok: boolean; reason?: string };
  exportCode: () => string;
  importCode: (raw: string) => boolean;
  subscribe: (fn: Listener) => () => void;
}

export function getBondLevel(bond: number): number {
  return Math.min(5, Math.floor(bond / 25) + 1);
}

function loadSave(): GameSaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, foundKoroks: [], discoveredRecipes: [], unlockedSaddles: ['teal'] };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      foundKoroks: Array.isArray(parsed.foundKoroks) ? parsed.foundKoroks : [],
      discoveredRecipes: Array.isArray(parsed.discoveredRecipes) ? parsed.discoveredRecipes : [],
      unlockedSaddles: Array.isArray(parsed.unlockedSaddles) && parsed.unlockedSaddles.length ? parsed.unlockedSaddles : ['teal'],
    };
  } catch {
    return { ...DEFAULT_SAVE, foundKoroks: [], discoveredRecipes: [], unlockedSaddles: ['teal'] };
  }
}

export function createGameStore(): GameStore {
  let state: GameSaveState = loadSave();
  const listeners = new Set<Listener>();

  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch { /* ignore storage quota errors */ }
    for (const fn of listeners) fn(state);
  };

  return {
    get state() { return state; },
    addPoints(delta: number) {
      state = { ...state, points: Math.max(0, state.points + delta) };
      persist();
    },
    markKorok(id: string) {
      if (state.foundKoroks.includes(id)) return false;
      state = { ...state, foundKoroks: [...state.foundKoroks, id], points: state.points + 20 };
      persist();
      return true;
    },
    unlockRecipe(id: string, displayName: string) {
      const isNew = !state.discoveredRecipes.includes(id);
      state = {
        ...state,
        discoveredRecipes: isNew ? [...state.discoveredRecipes, id] : state.discoveredRecipes,
        lastDish: displayName,
        points: state.points + (isNew ? 15 : 5),
      };
      persist();
      return isNew;
    },
    setLastDish(name: string) {
      state = { ...state, lastDish: name };
      persist();
    },
    setHorseName(name: string) {
      const clean = name.trim().slice(0, 12) || '艾波娜';
      state = { ...state, horseName: clean };
      persist();
    },
    addHorseBond(delta: number) {
      const prevLevel = getBondLevel(state.horseBond);
      const nextBond = Math.min(125, state.horseBond + delta);
      const nextLevel = getBondLevel(nextBond);
      state = { ...state, horseBond: nextBond, points: state.points + 2 };
      persist();
      return { leveledUp: nextLevel > prevLevel, level: nextLevel };
    },
    selectOrUnlockSaddle(id: SaddleThemeId, cost: number) {
      if (state.unlockedSaddles.includes(id)) {
        state = { ...state, saddleTheme: id };
        persist();
        return { ok: true };
      }
      if (state.points < cost) {
        return { ok: false, reason: `还需要 ${cost - state.points} 驿站点数` };
      }
      state = {
        ...state,
        points: state.points - cost,
        unlockedSaddles: [...state.unlockedSaddles, id],
        saddleTheme: id,
      };
      persist();
      return { ok: true };
    },
    exportCode() {
      const json = JSON.stringify(state);
      const bytes = new TextEncoder().encode(json);
      let bin = '';
      bytes.forEach((b) => { bin += String.fromCharCode(b); });
      return `HYL-${btoa(bin)}`;
    },
    importCode(raw: string) {
      try {
        const clean = raw.trim().replace(/^HYL-/, '');
        const bin = atob(clean);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const parsed = JSON.parse(new TextDecoder().decode(bytes));
        if (!parsed || typeof parsed.points !== 'number') return false;
        state = {
          ...DEFAULT_SAVE,
          ...parsed,
          foundKoroks: Array.isArray(parsed.foundKoroks) ? parsed.foundKoroks : [],
          discoveredRecipes: Array.isArray(parsed.discoveredRecipes) ? parsed.discoveredRecipes : [],
          unlockedSaddles: Array.isArray(parsed.unlockedSaddles) && parsed.unlockedSaddles.length ? parsed.unlockedSaddles : ['teal'],
        };
        persist();
        return true;
      } catch {
        return false;
      }
    },
    subscribe(fn: Listener) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
  };
}
