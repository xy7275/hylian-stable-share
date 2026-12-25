import { explainError, readPage, watchBook, writeBook, type BookPage, type SharedEntry } from './sharedBook';

const byId = (id: string) => document.getElementById(id)!;
const button = (id: string) => byId(id) as HTMLButtonElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, value?: string) {
  const node = document.createElement(tag);
  node.className = css;
  if (value != null) node.textContent = value;
  return node;
}

// Author names, comments and replies are always rendered as literal text.
function action(label: string, css: string, handler: () => void) {
  const b = el('button', css, label);
  b.type = 'button';
  b.addEventListener('click', handler);
  return b;
}

export function initSharedJournal(opts: {
  turn: (forward: boolean, change: () => void, done: () => void) => void;
  finish: () => void;
  localPage: () => void;
  updateCount: () => void;
  getStamp: () => string;
  formatTime: (time: number) => string;
  onWrite: () => void;
  toast: (text: string) => void;
}) {
  const list = byId('boardMessages');
  const input = byId('boardInput') as HTMLTextAreaElement;
  const name = byId('guestName') as HTMLInputElement;
  const publish = button('bookSubmit');
  const online = button('bookPublic'), local = button('bookLocal');
  const sync = button('bookSync'), latest = button('bookLatest'), back = button('cancelReply');
  const modal = byId('boardModal');
  const nicknameKey = 'hylian-stable-pen-name';
  try { name.value = localStorage.getItem(nicknameKey) ?? ''; } catch { /* private window */ }

  let active = true;
  let data: BookPage | undefined;
  let parent: SharedEntry | null = null;
  let savedRoot: BookPage | undefined;
  let release: (() => void) | undefined;
  let connected = false, failed = false, loading = false, writing = false, posting = false, flipping = false;
  let pendingRevision = 0, sequence = 0;
  let lastRequest: { fingerprint: string; id: string } | undefined;
  const drafts = new Map<number, string>();
  const draftId = () => active ? parent?.id ?? 0 : -1;
  const visible = () => active && modal.classList.contains('open') && !document.hidden;
  const busy = () => loading || writing || flipping;
  function draft(change: () => void) {
    drafts.set(draftId(), input.value);
    change();
    input.value = drafts.get(draftId()) ?? '';
    opts.updateCount();
  }

  function controls() {
    const shared = active;
    online.setAttribute('aria-pressed', String(shared));
    local.setAttribute('aria-pressed', String(!shared));
    online.disabled = local.disabled = writing;
    sync.hidden = byId('guestNameLabel').hidden = !shared;
    byId('bookQuote').hidden = shared;
    byId('bookEditor').textContent = !shared ? '落笔留念 · NEW NOTE' : parent ? '旅人回信 · REPLY' : '寄给旅人 · NEW LETTER';
    byId('bookArchive').textContent = !shared ? '旅途往事 · ARCHIVE' : parent ? '来信与回音' : '旅人足迹 · LETTERS';
    byId('boardPrompt').textContent = !shared ? '写下今日的一句话' : parent ? '回复 ' + parent.name : '留句话给下一位旅人';
    byId('bookPrivacy').textContent = shared
      ? '所有人都能看到你的署名和内容，请勿填写个人隐私。'
      : '手记与纸张风格仅保存在本机浏览器。';
    back.hidden = !shared || !parent;
    back.disabled = sync.disabled = latest.disabled = writing;
    latest.hidden = !shared || !!parent || !data?.page || data.head === data.anchor;
    publish.textContent = !shared ? '封存入册' : posting ? '寄送中…' : parent ? '公开回复' : '公开留言';
    publish.disabled = shared && writing;
    input.readOnly = name.readOnly = posting;
    input.placeholder = shared ? '在驿站歇歇脚，写点什么吧…' : '可以是一件小事、一阵风、或一句没说出口的话…';
    if (!shared) return;
    list.querySelectorAll('button').forEach(b => { b.disabled = writing; });
    sync.textContent = failed ? '连接失败 · 重试' : connected ? '实时同步' : loading ? '同步中…' : '定时同步';
    sync.dataset.state = failed ? 'error' : connected ? 'live' : 'pending';
    const page = data?.page ?? 0;
    const total = Math.max(1, Math.ceil((data?.total ?? 0) / 3));
    byId('bookPageNum').textContent = '第 ' + (page + 1) + ' / ' + total + ' 页';
    button('bookPrevBtn').disabled = page === 0 || writing;
    button('bookNextBtn').disabled = button('pageCornerPeel').disabled = page >= total - 1 || writing;
  }

  function card(note: SharedEntry, original: boolean) {
    const node = el('article', 'book-entry-card public-note' + (original ? ' thread-root' : ''));
    node.dataset.note = String(note.id);
    const header = el('div', 'book-entry-head');
    const meta = el('div', 'book-entry-meta');
    const stamp = el('span', 'book-stamp', note.stamp);
    const author = el('strong', 'note-author', note.name);
    meta.append(el('time', '', opts.formatTime(note.time)));
    header.append(stamp, author);
    if (note.mine) {
      header.append(el('span', 'note-own', '我'));
      const del = action('×', 'board-del-btn', () => {
        if (writing || flipping) return;
        const prompt = !parent || original ? '删除这条留言及其下的所有回复？' : '确定删除这条回复吗？';
        if (window.confirm(prompt)) void change({ p_action: 'remove', p_id: note.id });
      });
      del.setAttribute('aria-label', '删除我的留言');
      meta.append(del);
    }
    header.append(meta);
    const row = el('div', 'note-actions');
    const heart = action('', 'book-link heart', () => {
      if (writing || flipping) return;
      showHeart(!note.liked, note.likes + (note.liked ? -1 : 1));
      heart.classList.add('sending');
      void change({ p_action: 'heart', p_id: note.id, p_liked: !note.liked }).then(ok => {
        heart.classList.remove('sending');
        if (!ok) showHeart(note.liked, note.likes);
      });
    });
    function showHeart(liked: boolean, count: number) {
      heart.textContent = (liked ? '♥ ' : '♡ ') + count;
      heart.setAttribute('aria-label', liked ? '取消点赞' : '点赞');
      heart.setAttribute('aria-pressed', String(liked));
    }
    showHeart(note.liked, note.likes);
    row.append(heart);
    if (!parent) row.append(action(note.replies ? note.replies + ' 条回复' : '回复', 'book-link read-thread', () => {
      if (writing || flipping) return;
      savedRoot = data;
      draft(() => { parent = note; });
      data = undefined;
      draw();
      input.focus({ preventScroll: true });
      void load();
    }));
    node.append(header, el('p', 'book-entry-text', note.text), row);
    return node;
  }

  function draw(keepPosition = false) {
    const top = keepPosition ? list.scrollTop : 0;
    const focus = document.activeElement;
    const focusId = focus?.closest<HTMLElement>('[data-note]')?.dataset.note;
    list.replaceChildren();
    if (parent) list.append(card(parent, true));
    if (!data || !data.items.length) {
      const empty = el('div', 'journal-empty');
      empty.append(el('span', '', failed ? '☁' : '✉'));
      empty.append(el('strong', '', !data ? failed ? '暂时无法读取' : '正在翻开留言簿…'
        : parent ? '还没有回信' : '这里还没有留言'));
      empty.append(el('p', '', !data ? failed ? '点上方重试，或切换到私人手记。' : ''
        : parent ? '在右页写下第一封回信吧。' : '把旅途中的一件小事，分享给下一位旅人。'));
      list.append(empty);
    } else {
      for (const note of data.items) list.append(card(note, false));
    }
    if (focusId && keepPosition && focus?.matches('.heart, .read-thread')) {
      const link = focus.matches('.heart') ? '.heart' : '.read-thread';
      list.querySelector<HTMLElement>('[data-note="' + focusId + '"] ' + link)?.focus({ preventScroll: true });
    }
    list.scrollTop = top;
    controls();
  }

  function refresh(revision?: number) {
    if (!visible() || (revision !== undefined && data && revision <= data.revision)) return;
    if (busy()) pendingRevision = Math.max(pendingRevision, revision ?? Infinity);
    else void load();
  }

  function settle() {
    controls();
    if (pendingRevision && !busy()) {
      const revision = pendingRevision;
      pendingRevision = 0;
      refresh(revision);
    }
  }

  async function load(page = data?.page ?? 0, turn = false) {
    if (!visible()) return;
    const seq = ++sequence;
    const prior = data;
    loading = true;
    controls();
    try {
      const next = await readPage(parent?.id ?? null, page, page ? prior?.anchor ?? null : null);
      if (seq !== sequence) return;
      failed = false;
      if (parent && !next.parent) {
        opts.toast('原留言已经被移除。');
        leaveThread();
        return;
      }
      const apply = () => {
        data = next;
        parent = next.parent;
        draw(!turn && prior?.page === next.page);
      };
      if (turn && prior && prior.page !== next.page) {
        flipping = true;
        opts.turn(next.page > prior.page, apply, () => { flipping = false; settle(); });
      } else if (!prior || prior.page !== next.page || prior.revision !== next.revision) apply();
    } catch {
      if (seq !== sequence) return;
      failed = true;
      if (!data) draw();
    } finally {
      if (sequence === seq) {
        loading = false;
        settle();
      }
    }
  }

  async function change(payload: Parameters<typeof writeBook>[0]) {
    if (writing || flipping) return;
    // A click takes precedence over an in-flight background refresh. Discard
    // the older result so it cannot undo a newer write or swallow the click.
    if (loading) {
      sequence++;
      loading = false;
    }
    const original = draftId();
    writing = true;
    posting = payload.p_action === 'post';
    controls();
    try {
      await writeBook(payload);
      if (payload.p_action === 'post') {
        if (draftId() === original) input.value = '';
        drafts.delete(original);
        opts.updateCount();
        lastRequest = undefined;
        opts.onWrite();
        opts.toast(parent ? '回信已寄出。' : '已写入公开留言簿。');
      }
      if (payload.p_action === 'remove' && payload.p_id === parent?.id) {
        leaveThread();
      } else if (visible()) {
        await load(payload.p_action === 'post' ? 0 : data?.page);
      }
      return true;
    } catch (err) {
      opts.toast(explainError(err));
      if (!navigator.onLine) failed = true;
      if (err instanceof Error && /missing_note|not_owner/.test(err.message)) pendingRevision = Infinity;
      return false;
    } finally {
      writing = posting = false;
      settle();
    }
  }

  function submit(body: string) {
    if (writing || flipping || !active) return;
    if (!navigator.onLine) {
      opts.toast('现在没有网络。草稿已保留，联网后请重新发送。');
      return;
    }
    const nickname = name.value.trim() || '匿名旅人';
    const stamp = opts.getStamp();
    try { localStorage.setItem(nicknameKey, name.value.trim()); } catch { /* optional */ }
    // A retry after a lost response must not duplicate the same letter.
    const fingerprint = JSON.stringify([draftId(), nickname, body, stamp]);
    if (lastRequest?.fingerprint !== fingerprint) lastRequest = { fingerprint, id: crypto.randomUUID() };
    void change({ p_action: 'post', p_id: parent?.id ?? null, p_request: lastRequest.id,
      p_body: body, p_name: nickname, p_stamp: stamp });
  }

  function leaveThread() {
    draft(() => { parent = null; });
    data = savedRoot;
    savedRoot = undefined;
    if (visible()) {
      draw();
      void load();
    }
  }

  function stop() {
    release?.();
    release = undefined;
    sequence++;
    pendingRevision = 0;
    loading = connected = false;
  }

  function start() {
    if (!visible() || release) return;
    if (!navigator.onLine) {
      failed = true;
      draw(true);
      return;
    }
    void load();
    release = watchBook(refresh, live => {
      connected = live;
      controls();
    });
  }

  function select(shared: boolean) {
    if (shared !== active) {
      opts.finish();
      stop();
      draft(() => { active = shared; });
    }
    controls();
    if (!active) opts.localPage();
    else {
      draw();
      start();
    }
  }

  byId('bookSwitch').hidden = false;
  online.onclick = () => select(true);
  local.onclick = () => select(false);
  back.onclick = () => { opts.finish(); leaveThread(); };
  latest.onclick = () => { if (!writing && !flipping) void load(0, true); };
  sync.onclick = () => { if (!writing) { opts.finish(); stop(); start(); } };
  window.addEventListener('online', start);
  window.addEventListener('offline', () => {
    stop();
    failed = true;
    if (visible() && !data) draw();
    else controls();
  });
  document.addEventListener('visibilitychange', () => visible() ? start() : stop());
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', start);

  return {
    get active() { return active; },
    open: () => select(active),
    close: stop,
    submit,
    step(direction: number) {
      if (!data || writing || flipping) return;
      const page = data.page + direction;
      if (page >= 0 && page * 3 < data.total) void load(page, true);
    },
  };
}
