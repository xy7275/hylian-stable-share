import type { GameStore } from './state';

export interface Ingredient {
  id: string;
  label: string;
  icon: string;
  dubious?: boolean;
}

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  desc: string;
  hint: string;
  match: (ids: string[]) => boolean;
}

export const INGREDIENTS: Ingredient[] = [
  { id: 'apple', label: '海拉鲁苹果', icon: '🍎' },
  { id: 'shroom', label: '海拉鲁蘑菇', icon: '🍄' },
  { id: 'pepper', label: '暖暖草果', icon: '🌶️' },
  { id: 'rice', label: '海拉鲁米', icon: '🌾' },
  { id: 'milk', label: '鲜奶', icon: '🥛' },
  { id: 'cinnamon', label: '肉桂橙皮', icon: '🍊' },
  { id: 'wood', label: '一小块木柴', icon: '🪵', dubious: true },
];

export const RECIPES: Recipe[] = [
  {
    id: 'dubious',
    name: '微妙的菜肴',
    icon: '🟪',
    desc: '锅里飘出了一股不可言说的马赛克香气…但至少炉火很暖。',
    hint: '把木柴也丢进锅里试试？',
    match: (ids) => ids.includes('wood'),
  },
  {
    id: 'mulled-wine',
    name: '圣诞暖心热红酒',
    icon: '🍷',
    desc: '肉桂、橙皮与苹果在冬夜里慢慢融开，捧在手心像一团小太阳。',
    hint: '苹果 + 肉桂橙皮',
    match: (ids) => ids.includes('apple') && ids.includes('cinnamon'),
  },
  {
    id: 'cream-shroom',
    name: '奶油蘑菇浓汤',
    icon: '🍲',
    desc: '浓郁顺滑的蘑菇汤，是雨夜旅人推开驿站门时最想闻到的味道。',
    hint: '海拉鲁蘑菇 + 鲜奶',
    match: (ids) => ids.includes('shroom') && ids.includes('milk'),
  },
  {
    id: 'shroom-rice',
    name: '蘑菇饭团',
    icon: '🍙',
    desc: '粒粒分明的海拉鲁米裹着烤蘑菇的香气，最适合装进行囊带走。',
    hint: '海拉鲁蘑菇 + 海拉鲁米',
    match: (ids) => ids.includes('shroom') && ids.includes('rice'),
  },
  {
    id: 'spicy-saute',
    name: '暖暖炒果汤',
    icon: '🔥',
    desc: '微微辛辣的暖意顺着喉咙散开，连初雪夜的风都变得温柔起来。',
    hint: '暖暖草果 + 任意食材',
    match: (ids) => ids.includes('pepper'),
  },
  {
    id: 'honey-apple',
    name: '奶香烤苹果',
    icon: '🥧',
    desc: '表皮微焦的甜苹果浇上温热鲜奶，连旅马都忍不住凑过来闻。',
    hint: '海拉鲁苹果 + 鲜奶',
    match: (ids) => ids.includes('apple') && ids.includes('milk'),
  },
  {
    id: 'milk-porridge',
    name: '驿站暖粥',
    icon: '🥣',
    desc: '米粒熬得软糯绵密，配上一缕奶香，睡前喝一碗最踏实。',
    hint: '海拉鲁米 + 鲜奶',
    match: (ids) => ids.includes('rice') && ids.includes('milk'),
  },
  {
    id: 'traveler-stew',
    name: '旅人炖锅',
    icon: '🥘',
    desc: '把随身带着的食材统统丢进铁锅里，咕嘟出属于今晚的烟火气。',
    hint: '任意其他 2～3 样食材组合',
    match: () => true,
  },
];

export interface CookingUI {
  refresh: (visible: boolean, christmas: boolean) => void;
  reset: () => void;
  readonly phase: number;
}

export function initCookingMiniGame(opts: {
  store: GameStore;
  onCookStart: () => void;
  onCookDone: (dishName: string, great: boolean, dubious: boolean) => void;
  toast: (msg: string) => void;
}): CookingUI {
  const { store, onCookStart, onCookDone, toast } = opts;
  const panel = document.getElementById('campGame')!;
  const titleEl = document.getElementById('campGameTitle')!;
  const copyEl = document.getElementById('campGameCopy')!;
  const ingGrid = document.getElementById('ingredientGrid')!;
  const selectedPot = document.getElementById('selectedPot')!;
  const actionBtn = document.getElementById('campAction') as HTMLButtonElement;
  const clearBtn = document.getElementById('campClear') as HTMLButtonElement;
  const timingBar = document.getElementById('timingBar')!;
  const timingCursor = document.getElementById('timingCursor')!;
  const dishResult = document.getElementById('dishResult')!;
  const steps = Array.from(document.querySelectorAll('.camp-steps i'));

  let selected: string[] = [];
  let phase = 0; // 0: pick, 1: simmering timing bar, 2: result
  let cursorPos = 0;
  let cursorDir = 1;
  let rafId = 0;
  let isChristmas = false;

  const stopTimer = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  function renderSelected() {
    if (!selected.length) {
      selectedPot.textContent = '锅里还是空的（点上方食材加入，2～3 样）';
    } else {
      selectedPot.replaceChildren();
      selected.forEach((id) => {
        const ing = INGREDIENTS.find((x) => x.id === id);
        if (!ing) return;
        const pill = document.createElement('span');
        pill.className = 'pot-pill';
        pill.textContent = `${ing.icon} ${ing.label}`;
        selectedPot.appendChild(pill);
      });
    }
    ingGrid.querySelectorAll<HTMLButtonElement>('.ing-btn').forEach((btn) => {
      btn.classList.toggle('selected', selected.includes(btn.dataset.id || ''));
    });
    if (phase === 0) {
      actionBtn.disabled = selected.length < 2;
      actionBtn.textContent = selected.length < 2 ? `再选 ${2 - selected.length} 样` : '点火开煮';
    }
  }

  function renderIngredients() {
    ingGrid.replaceChildren();
    for (const ing of INGREDIENTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ing-btn${ing.dubious ? ' dubious' : ''}`;
      btn.dataset.id = ing.id;
      btn.textContent = `${ing.icon} ${ing.label}`;
      btn.addEventListener('click', () => {
        if (phase !== 0) return;
        if (selected.includes(ing.id)) {
          selected = selected.filter((x) => x !== ing.id);
        } else if (selected.length >= 3) {
          toast('一口锅最多放 3 样食材哦。');
          return;
        } else {
          selected.push(ing.id);
        }
        renderSelected();
      });
      ingGrid.appendChild(btn);
    }
  }

  function updateSteps() {
    steps.forEach((el, i) => el.classList.toggle('done', i <= phase));
  }

  function tickCursor() {
    if (phase !== 1) return;
    cursorPos += cursorDir * 1.65;
    if (cursorPos >= 98) { cursorPos = 98; cursorDir = -1; }
    if (cursorPos <= 0) { cursorPos = 0; cursorDir = 1; }
    timingCursor.style.left = `${cursorPos}%`;
    rafId = requestAnimationFrame(tickCursor);
  }

  function finishCook() {
    stopTimer();
    phase = 2;
    timingBar.hidden = true;
    const recipe = RECIPES.find((r) => r.match(selected)) || RECIPES[RECIPES.length - 1];
    const dubious = recipe.id === 'dubious';
    const great = !dubious && cursorPos >= 60 && cursorPos <= 86;
    const displayName = dubious ? recipe.name : great ? `✨大成功 · ${recipe.name}` : recipe.name;
    const isNew = store.unlockRecipe(recipe.id, displayName);
    if (great) store.addPoints(8);

    titleEl.textContent = dubious ? '哎呀…出锅了' : great ? '香得连风都停下来了！' : '料理出锅啦';
    copyEl.textContent = isNew ? '新料理已收录进「驿站手账 · 料理图鉴」!' : '已为你更新为今日明信片招牌菜。';
    dishResult.hidden = false;
    dishResult.className = `dish-result${great ? ' great' : dubious ? ' dubious' : ''}`;
    dishResult.textContent = `${recipe.icon} ${displayName} —— ${recipe.desc}${isNew ? '（新解锁 +15 点）' : great ? '（火候绝佳 +13 点）' : '（+5 点）'}`;
    actionBtn.textContent = '再煮一锅';
    actionBtn.disabled = false;
    clearBtn.hidden = true;
    updateSteps();
    onCookDone(displayName, great, dubious);
  }

  function reset() {
    stopTimer();
    phase = 0;
    selected = isChristmas ? ['apple', 'cinnamon'] : [];
    timingBar.hidden = true;
    dishResult.hidden = true;
    clearBtn.hidden = false;
    titleEl.textContent = isChristmas ? '冬夜小锅 · 试试煮杯热红酒' : '挑 2～3 样食材下锅吧';
    copyEl.textContent = '不同搭配会解锁不同料理；把木柴也扔进去可能会有惊喜。';
    renderSelected();
    updateSteps();
  }

  actionBtn.addEventListener('click', () => {
    if (phase === 0) {
      if (selected.length < 2) return;
      phase = 1;
      cursorPos = 0;
      cursorDir = 1;
      timingBar.hidden = false;
      dishResult.hidden = true;
      titleEl.textContent = '汤正在锅里咕嘟作响…';
      copyEl.textContent = '看准金区，按下「正好出锅」吧！';
      actionBtn.textContent = '正好出锅！';
      actionBtn.disabled = false;
      clearBtn.hidden = true;
      updateSteps();
      onCookStart();
      rafId = requestAnimationFrame(tickCursor);
    } else if (phase === 1) {
      finishCook();
    } else {
      reset();
    }
  });

  clearBtn.addEventListener('click', () => {
    selected = [];
    renderSelected();
  });

  renderIngredients();
  reset();

  return {
    refresh(visible: boolean, christmas: boolean) {
      isChristmas = christmas;
      panel.hidden = !visible;
      if (!visible) stopTimer();
      else if (phase === 0 && !selected.length && christmas) {
        selected = ['apple', 'cinnamon'];
        renderSelected();
      }
    },
    reset,
    get phase() { return phase; },
  };
}
