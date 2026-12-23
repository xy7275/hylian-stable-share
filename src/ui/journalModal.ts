import { RECIPES } from '../game/cooking';
import { KOROK_DEFS } from '../game/korok';
import { getBondLevel, type GameStore } from '../game/state';

export function initJournalModal(store: GameStore, toast: (msg: string) => void): { open: () => void; close: () => void } {
  const modal = document.getElementById('journalModal')!;
  const openBtn = document.getElementById('openJournal')!;
  const closeBtn = document.getElementById('closeJournal')!;
  const pointsBadge = document.getElementById('journalPoints')!;
  const summaryEl = document.getElementById('journalSummary')!;
  const bodyEl = document.getElementById('journalBody')!;
  const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.journal-tab'));

  let activeTab = 'korok';

  function renderSummary() {
    const s = store.state;
    pointsBadge.textContent = String(s.points);
    summaryEl.innerHTML = `
      <div class="j-stat"><small>驿站点数</small><strong>${s.points}</strong></div>
      <div class="j-stat"><small>呀哈哈种子</small><strong>${s.foundKoroks.length} / ${KOROK_DEFS.length}</strong></div>
      <div class="j-stat"><small>料理图鉴</small><strong>${s.discoveredRecipes.length} / ${RECIPES.length}</strong></div>
      <div class="j-stat"><small>${s.horseName}</small><strong>Lv.${getBondLevel(s.horseBond)}</strong></div>
    `;
  }

  function renderBody() {
    const s = store.state;
    bodyEl.replaceChildren();

    if (activeTab === 'korok') {
      const grid = document.createElement('div');
      grid.className = 'journal-grid';
      for (const k of KOROK_DEFS) {
        const done = s.foundKoroks.includes(k.id);
        const card = document.createElement('div');
        card.className = `j-item${done ? ' done' : ''}`;
        card.innerHTML = `<h4>${k.title}<span class="j-pill">${done ? '已发现' : '待寻找'}</span></h4><p>${done ? k.foundMsg : k.clue}</p>`;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else if (activeTab === 'recipes') {
      const grid = document.createElement('div');
      grid.className = 'journal-grid';
      for (const r of RECIPES) {
        const done = s.discoveredRecipes.includes(r.id);
        const card = document.createElement('div');
        card.className = `j-item${done ? ' done' : ''}`;
        card.innerHTML = `<h4>${done ? `${r.icon} ${r.name}` : '？？？'}<span class="j-pill">${done ? '已收录' : '未解锁'}</span></h4><p>${done ? r.desc : `提示：${r.hint}`}</p>`;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else if (activeTab === 'horse') {
      const card = document.createElement('div');
      card.className = 'j-item done';
      card.innerHTML = `
        <h4>${s.horseName} · 亲密度 Lv.${getBondLevel(s.horseBond)} <span class="j-pill">${s.horseBond} / 125</span></h4>
        <p>当前马鞍：${s.saddleTheme === 'teal' ? '旅人青绿鞍' : s.saddleTheme === 'royal' ? '皇家金蓝鞍' : '赤金节庆鞍'}。点击 3D 沙盘里的旅马，可以给它改名、喂苹果或换上新马鞍。</p>
      `;
      bodyEl.appendChild(card);
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'save-box';
      const tip = document.createElement('p');
      tip.style.cssText = 'margin:0;font-size:12px;color:#e7cfbc;';
      tip.textContent = '单文件离线版存档存在浏览器本地。你可以复制下面的存档码备份，或粘贴朋友/旧设备的存档码恢复进度。';
      const ta = document.createElement('textarea');
      ta.value = store.exportCode();
      const row = document.createElement('div');
      row.className = 'save-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'camp-action';
      copyBtn.textContent = '复制存档码';
      copyBtn.addEventListener('click', () => {
        ta.value = store.exportCode();
        navigator.clipboard?.writeText(ta.value).then(() => toast('存档码已复制！')).catch(() => {
          ta.select();
          toast('请按 Ctrl+C 复制选中内容');
        });
      });
      const impBtn = document.createElement('button');
      impBtn.type = 'button';
      impBtn.className = 'camp-secondary';
      impBtn.textContent = '导入文本框中的存档码';
      impBtn.addEventListener('click', () => {
        if (store.importCode(ta.value)) {
          toast('存档已恢复！');
          renderSummary();
          renderBody();
        } else {
          toast('存档码格式不太对，检查一下再试吧。');
        }
      });
      row.append(copyBtn, impBtn);
      wrap.append(tip, ta, row);
      bodyEl.appendChild(wrap);
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab || 'korok';
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderBody();
    });
  });

  const open = () => {
    renderSummary();
    renderBody();
    modal.classList.add('open');
  };
  const close = () => modal.classList.remove('open');

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  store.subscribe(() => {
    renderSummary();
    if (modal.classList.contains('open')) renderBody();
  });
  renderSummary();

  return { open, close };
}
