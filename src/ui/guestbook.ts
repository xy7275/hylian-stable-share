import { createPageTurn } from './pageTurn';
import { sharedEnabled } from './sharedBook';
import { initSharedJournal } from './sharedJournal';

export interface GuestbookEntry {
  text: string;
  time: number;
  stamp?: string;
}

export interface JournalStyle {
  paper: 'parchment' | 'kraft' | 'sakura' | 'starry';
  pattern: 'lined' | 'dotted' | 'grid';
  tape: 'gold' | 'floral' | 'plaid' | 'star';
  ink: 'walnut' | 'pine' | 'madder' | 'cobalt';
}

export function formatTime(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yr = d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}年`;
  return `${yr}${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface GuestbookController {
  readonly isOpen: boolean;
  getFeed: () => GuestbookEntry[];
  rebuildTreeNotes: (christmas: boolean) => void;
  getTreeNoteItems: () => Array<{ el: HTMLButtonElement; idx: number }>;
  openTickerAt: (idx: number) => void;
}

const STORAGE_KEY = 'hylian-stable-guestbook-v1';
const STYLE_KEY = 'hylian-stable-journal-style-v1';
const PAGE_SIZE = 3;

export function initGuestbook(opts: {
  dockChips: HTMLElement;
  onWrite: () => void;
  onFlip?: () => void;
  toast: (msg: string) => void;
}): GuestbookController {
  const { dockChips, onWrite, onFlip, toast } = opts;

  const modal = document.getElementById('boardModal')!;
  const book = document.getElementById('journalBook')!;
  const pageTurn = createPageTurn(book);
  const cornerPeel = document.getElementById('pageCornerPeel') as HTMLButtonElement | null;
  const pageNumEl = document.getElementById('bookPageNum')!;
  const todayEl = document.getElementById('bookToday')!;
  const prevBtn = document.getElementById('bookPrevBtn') as HTMLButtonElement;
  const nextBtn = document.getElementById('bookNextBtn') as HTMLButtonElement;
  const input = document.getElementById('boardInput') as HTMLTextAreaElement;
  const listEl = document.getElementById('boardMessages')!;
  const countEl = document.getElementById('boardCount')!;
  const form = document.getElementById('boardForm') as HTMLFormElement;

  const ticker = document.getElementById('boardTicker')!;
  const slide = document.getElementById('tickerSlide')!;
  const textEl = document.getElementById('tickerText')!;
  const timeEl = document.getElementById('tickerTime') as HTMLTimeElement;
  const tickerCount = document.getElementById('tickerCount')!;
  const progress = document.getElementById('tickerProgress')!;
  const closeTickerBtn = document.getElementById('closeTicker')!;
  const treeNotesEl = document.getElementById('treeNotes')!;

  const tickerChip = document.createElement('button');
  tickerChip.className = 'chip ticker-chip';
  tickerChip.id = 'toggleTicker';
  tickerChip.type = 'button';
  tickerChip.textContent = '驿站夜话';
  tickerChip.title = '一键播放驿站留言';
  tickerChip.setAttribute('aria-pressed', 'false');
  dockChips.appendChild(tickerChip);

  // Set friendly today label
  const nowDate = new Date();
  todayEl.textContent = `${nowDate.getMonth() + 1}月${nowDate.getDate()}日`;

  // Load persisted messages
  let messages: GuestbookEntry[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(parsed)) {
      messages = parsed.filter((m) => m && typeof m.text === 'string').slice(0, 30);
    }
  } catch { /* ignore */ }

  // Load DIY style preferences
  let style: JournalStyle = { paper: 'parchment', pattern: 'lined', tape: 'gold', ink: 'walnut' };
  try {
    const rawS = localStorage.getItem(STYLE_KEY);
    if (rawS) style = { ...style, ...(JSON.parse(rawS) as Partial<JournalStyle>) };
  } catch { /* ignore */ }

  function applyStyle() {
    book.dataset.paper = style.paper;
    book.dataset.pattern = style.pattern;
    book.dataset.tape = style.tape;
    book.dataset.ink = style.ink;
    document.querySelectorAll<HTMLButtonElement>('#diyToolbar [data-paper]').forEach((b) => b.classList.toggle('active', b.dataset.paper === style.paper));
    document.querySelectorAll<HTMLButtonElement>('#diyToolbar [data-pattern]').forEach((b) => b.classList.toggle('active', b.dataset.pattern === style.pattern));
    document.querySelectorAll<HTMLButtonElement>('#diyToolbar [data-tape]').forEach((b) => b.classList.toggle('active', b.dataset.tape === style.tape));
    document.querySelectorAll<HTMLButtonElement>('#diyToolbar [data-ink]').forEach((b) => b.classList.toggle('active', b.dataset.ink === style.ink));
    try { localStorage.setItem(STYLE_KEY, JSON.stringify(style)); } catch { /* ignore */ }
  }

  document.getElementById('diyToolbar')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn) return;
    finishTurn();
    if (btn.dataset.paper) style.paper = btn.dataset.paper as JournalStyle['paper'];
    if (btn.dataset.pattern) style.pattern = btn.dataset.pattern as JournalStyle['pattern'];
    if (btn.dataset.tape) style.tape = btn.dataset.tape as JournalStyle['tape'];
    if (btn.dataset.ink) style.ink = btn.dataset.ink as JournalStyle['ink'];
    applyStyle();
    onFlip?.();
  });
  applyStyle();

  // Sticker stamp selector
  let selectedStamp = '🔥';
  document.getElementById('stampPicker')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.stamp-btn');
    if (!btn || !btn.dataset.stamp) return;
    selectedStamp = btn.dataset.stamp;
    document.querySelectorAll<HTMLButtonElement>('.stamp-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages)); } catch { /* ignore */ }
  };

  const seedA: GuestbookEntry = { text: '林克，欢迎回到驿站。把行囊放一放，和我说说你的一天。', time: Date.now(), stamp: '🔥' };
  const seedB: GuestbookEntry = { text: '这里还没有新的留言。写下一句，让它也被驿站的灯照着。', time: Date.now(), stamp: '✉' };
  const getFeed = () => (messages.length ? [...messages.slice(0, 30), seedA] : [seedA, seedB]);

  let currentPage = 0;
  let flipping = false;
  let pendingPage: number | null = null;
  let tickerOpen = false;
  let tickerIdx = 0;
  let tickerTimer = 0;
  let animTimer = 0;
  let christmasOn = false;
  let treeNoteItems: Array<{ el: HTMLButtonElement; idx: number }> = [];

  const getTotalPages = () => Math.max(1, Math.ceil(Math.max(1, messages.length) / PAGE_SIZE));

  function buildPageCard(m: GuestbookEntry, globalIdx: number, includeDelete: boolean): HTMLElement {
    const card = document.createElement('article');
    card.className = 'book-entry-card';
    const head = document.createElement('div');
    head.className = 'book-entry-head';
    const stamp = document.createElement('span');
    stamp.className = 'book-stamp';
    stamp.textContent = m.stamp || '🔥';
    const meta = document.createElement('div');
    meta.className = 'book-entry-meta';
    const time = document.createElement('time');
    time.textContent = formatTime(m.time);
    meta.append(time);
    if (includeDelete) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'board-del-btn';
      del.title = '揭下这条手记';
      del.setAttribute('aria-label', '删除这条留言');
      del.textContent = '×';
      del.addEventListener('click', () => {
        if (flipping) return;
        messages.splice(globalIdx, 1);
        save();
        currentPage = Math.min(currentPage, getTotalPages() - 1);
        renderCurrentPage();
        if (tickerOpen) renderTickerSlide(true);
        if (christmasOn) rebuildTreeNotes(true);
        toast('已轻轻揭下这条手记。');
      });
      meta.append(del);
    }
    head.append(stamp, meta);
    const body = document.createElement('p');
    body.className = 'book-entry-text';
    body.textContent = m.text;
    card.append(head, body);
    return card;
  }

  function populateContainer(container: HTMLElement, pageIdx: number) {
    container.replaceChildren();
    if (!messages.length) {
      container.append(buildPageCard(seedA, -1, false));
      const hint = document.createElement('p');
      hint.className = 'book-empty-page';
      hint.textContent = '右页已摊开，写下属于你的第一页手帐吧 ✦';
      container.append(hint);
      return;
    }
    const start = pageIdx * PAGE_SIZE;
    messages.slice(start, start + PAGE_SIZE).forEach((m, offset) => {
      container.append(buildPageCard(m, start + offset, true));
    });
  }

  function renderCurrentPage() {
    const total = getTotalPages();
    currentPage = Math.max(0, Math.min(total - 1, currentPage));
    populateContainer(listEl, currentPage);
    listEl.scrollTop = 0;
    pageNumEl.textContent = `第 ${currentPage + 1} / ${total} 页`;
    prevBtn.disabled = currentPage <= 0;
    nextBtn.disabled = currentPage >= total - 1;
    if (cornerPeel) cornerPeel.disabled = currentPage >= total - 1;
  }

  function finishTurn() {
    pendingPage = null;
    pageTurn.finish();
  }

  function turnPage(targetPage: number) {
    if (targetPage < 0 || targetPage >= getTotalPages()) return;
    if (flipping) {
      pendingPage = targetPage;
      return;
    }
    if (targetPage === currentPage) return;
    flipping = true;
    onFlip?.();
    pageTurn.turn(targetPage > currentPage, () => {
      currentPage = targetPage;
      renderCurrentPage();
    }, () => {
      flipping = false;
      const queued = pendingPage;
      pendingPage = null;
      if (queued !== null) turnPage(queued);
    });
  }

  const shared = sharedEnabled ? initSharedJournal({
    turn: (forward, apply, done) => {
      onFlip?.();
      pageTurn.turn(forward, apply, done);
    },
    finish: finishTurn, localPage: renderCurrentPage, updateCount,
    getStamp: () => selectedStamp, formatTime, onWrite, toast,
  }) : null;
  const stepPage = (step: number) => {
    if (shared?.active) shared.step(step);
    else turnPage((pendingPage ?? currentPage) + step);
  };
  prevBtn.addEventListener('click', () => stepPage(-1));
  nextBtn.addEventListener('click', () => stepPage(1));
  cornerPeel?.addEventListener('click', () => stepPage(1));

  // Only horizontal swipes turn the page. Long entries still scroll vertically.
  let swipe: Touch | null = null;
  listEl.addEventListener('touchstart', (e) => {
    swipe = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  listEl.addEventListener('touchcancel', () => { swipe = null; });
  listEl.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const end = e.changedTouches[0];
    const dx = end.clientX - swipe.clientX;
    const dy = end.clientY - swipe.clientY;
    swipe = null;
    if (Math.abs(dx) > Math.max(52, Math.abs(dy) * 1.6)) stepPage(dx < 0 ? 1 : -1);
  }, { passive: true });

  function updateCount() {
    countEl.textContent = `${input.value.length} / 240`;
  }

  function scheduleNext() {
    clearTimeout(tickerTimer);
    if (tickerOpen) tickerTimer = window.setTimeout(advanceTicker, 5600);
  }

  function renderTickerSlide(animate = true) {
    const feed = getFeed();
    tickerIdx = ((tickerIdx % feed.length) + feed.length) % feed.length;
    const item = feed[tickerIdx];
    textEl.textContent = item.text;
    timeEl.textContent = formatTime(item.time);
    timeEl.dateTime = item.time ? new Date(item.time).toISOString() : '';
    tickerCount.textContent = `${String(tickerIdx + 1).padStart(2, '0')} / ${String(feed.length).padStart(2, '0')}`;
    slide.classList.remove('is-exit', 'is-enter');
    if (animate) {
      void slide.offsetWidth;
      slide.classList.add('is-enter');
    }
    progress.classList.remove('run');
    void progress.offsetWidth;
    progress.classList.add('run');
  }

  function advanceTicker() {
    if (!tickerOpen) return;
    tickerIdx += 1;
    slide.classList.remove('is-enter');
    slide.classList.add('is-exit');
    clearTimeout(animTimer);
    animTimer = window.setTimeout(() => {
      slide.classList.remove('is-exit');
      renderTickerSlide(true);
      scheduleNext();
    }, 240);
  }

  function openTickerAt(idx: number) {
    tickerOpen = true;
    ticker.classList.add('open');
    tickerChip.classList.add('on');
    tickerChip.setAttribute('aria-pressed', 'true');
    clearTimeout(tickerTimer);
    clearTimeout(animTimer);
    tickerIdx = idx;
    slide.classList.remove('is-exit');
    renderTickerSlide(true);
    scheduleNext();
  }

  function closeTicker() {
    if (!tickerOpen) return;
    tickerOpen = false;
    ticker.classList.remove('open');
    tickerChip.classList.remove('on');
    tickerChip.setAttribute('aria-pressed', 'false');
    clearTimeout(tickerTimer);
    clearTimeout(animTimer);
    slide.classList.remove('is-enter', 'is-exit');
    progress.classList.remove('run');
  }

  function rebuildTreeNotes(christmas: boolean) {
    christmasOn = christmas;
    treeNotesEl.replaceChildren();
    treeNoteItems = [];
    treeNotesEl.hidden = !christmas;
    if (!christmas) return;
    getFeed().slice(0, 4).forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tree-note';
      btn.textContent = entry.text.length > 12 ? `${entry.text.slice(0, 12)}…` : entry.text;
      btn.title = `${entry.text}\n${formatTime(entry.time)}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openTickerAt(idx);
      });
      treeNotesEl.appendChild(btn);
      treeNoteItems.push({ el: btn, idx });
    });
  }

  input.addEventListener('input', updateCount);
  const openButton = document.getElementById('openBoard')!;
  const closeButton = document.getElementById('closeBoard')!;
  function closeBoard() {
    finishTurn();
    shared?.close();
    modal.classList.remove('open');
    document.body.classList.remove('reading');
    openButton.focus({ preventScroll: true });
  }
  openButton.addEventListener('click', () => {
    modal.classList.add('open');
    document.body.classList.add('reading');
    if (shared) shared.open();
    else renderCurrentPage();
    const reading = shared?.active || messages.length > 0 || window.matchMedia('(max-width: 780px)').matches;
    (reading ? closeButton : input).focus({ preventScroll: true });
  });
  closeButton.addEventListener('click', closeBoard);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeBoard();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) {
      input.focus();
      return;
    }
    finishTurn();
    if (shared?.active) {
      shared.submit(val);
      return;
    }
    messages.unshift({ text: val, time: Date.now(), stamp: selectedStamp });
    messages = messages.slice(0, 30);
    save();
    input.value = '';
    updateCount();
    if (currentPage !== 0) turnPage(0);
    else renderCurrentPage();
    if (tickerOpen) openTickerAt(0);
    if (christmasOn) rebuildTreeNotes(true);
    onWrite();
    toast('已封存入册，炉火会替你记着这一页。');
  });

  tickerChip.addEventListener('click', () => (tickerOpen ? closeTicker() : openTickerAt(0)));
  closeTickerBtn.addEventListener('click', closeTicker);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && modal.classList.contains('open')) {
      const fields = [...modal.querySelectorAll<HTMLElement>('button:enabled, textarea, input')]
        .filter(node => node.getClientRects().length && !node.closest('[inert]'));
      const from = e.shiftKey ? fields[0] : fields.at(-1);
      const to = e.shiftKey ? fields.at(-1) : fields[0];
      if (document.activeElement === from || !modal.contains(document.activeElement)) {
        e.preventDefault();
        to?.focus();
      }
    }
    if (e.key === 'Escape') {
      if (modal.classList.contains('open')) closeBoard();
      else if (tickerOpen) closeTicker();
    }
    if (modal.classList.contains('open') && !document.activeElement?.matches('input,textarea')) {
      if (e.key === 'ArrowRight') stepPage(1);
      else if (e.key === 'ArrowLeft') stepPage(-1);
    }
    if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey) && modal.classList.contains('open')) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  renderCurrentPage();
  updateCount();

  return {
    get isOpen() { return modal.classList.contains('open'); },
    getFeed,
    rebuildTreeNotes,
    getTreeNoteItems: () => treeNoteItems,
    openTickerAt,
  };
}
