// Treat the paper as a row of connected strips. Each strip starts at the
// preceding edge, so a curled leaf keeps its length and stays on the spine.
function turnFrames(width: number, count: number, single: boolean) {
  const steps = 40;
  const stride = width / count;
  const strips = Array.from({ length: count }, () => ({
    motion: [] as Keyframe[], shade: [] as Keyframe[],
  }));
  const shadow: Keyframe[] = [];
  for (let frame = 0; frame <= steps; frame++) {
    const t = frame / steps;
    const p = t * t * (3 - 2 * t) * (single ? .8 : 1);
    const lift = Math.sin(Math.PI * p);
    const curl = lift * (1.52 - 3.15 * Math.exp(-p * 7));
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count;
      // The free corner lifts first. The spine leads through the middle,
      // then the curled edge rolls out as the sheet lands.
      const angle = Math.PI * p + curl * (.53 - u) + Math.sin(2 * Math.PI * p) * u ** 3 * .22;
      const slope = lift * (.009 + .065 * u ** 2) * Math.cos(3.6 * p - .7);
      const skew = Math.atan(slope);
      const brightness = 1 - lift * (.23 * Math.sin(angle) + .09 * (1 - u))
        + .17 * lift * Math.exp(-(((u - p) * 4) ** 2));
      strips[i].motion.push({
        transform: `translate3d(${x}px,${y}px,${z}px) rotateY(${angle}rad) skewY(${skew}rad)`,
      });
      strips[i].shade.push({ filter: `brightness(${brightness})` });
      x -= stride * Math.cos(angle);
      y -= stride * slope;
      z += stride * Math.sin(angle);
    }
    shadow.push({
      transform: `translateX(${x * .84}px) scaleX(${.24 + .86 * lift})`,
      opacity: .52 * lift * (single ? Math.max(0, Math.min(1, -x / stride)) : 1),
    });
  }
  return { strips, shadow };
}

// Passive visual copies must not participate in forms, focus or live updates.
function copyPage(source: HTMLElement) {
  const copy = source.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.removeAttribute('aria-label');
  // Never multiply hidden controls or live form fields across the paper strips.
  copy.querySelectorAll('[hidden]').forEach(node => node.remove());
  for (const field of copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea')) {
    const preview = document.createElement('div');
    preview.className = field.className + ' paper-field';
    preview.textContent = field.value || field.placeholder;
    if (!field.value) preview.style.color = 'var(--page-muted)';
    field.replaceWith(preview);
  }
  for (const picker of copy.querySelectorAll('.stamp-picker')) {
    picker.textContent = [...picker.children].map(node => node.textContent).join('');
    picker.classList.add('paper-stamps');
  }
  for (const row of copy.querySelectorAll('.note-actions, .book-entry-meta')) {
    row.textContent = [...row.children].map(node => node.textContent).join('　');
    row.classList.add('paper-meta');
  }
  for (const el of copy.querySelectorAll('[id], [for], [aria-live]')) {
    el.removeAttribute('id');
    el.removeAttribute('for');
    el.removeAttribute('aria-live');
  }
  return copy;
}

export function createPageTurn(book: HTMLElement) {
  const archive = book.querySelector<HTMLElement>('.book-page-left')!;
  const editor = book.querySelector<HTMLElement>('.book-page-right')!;
  const sheet = book.querySelector<HTMLElement>('.book-flip-sheet')!;
  const shadow = book.querySelector<HTMLElement>('.book-page-shadow')!;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animations: Animation[] = [];
  let complete: (() => void) | null = null;
  let cached: { width: number; single: boolean; frames: ReturnType<typeof turnFrames> } | undefined;

  function finish() {
    if (!complete) return;
    const callback = complete;
    complete = null;
    for (const a of animations) {
      a.onfinish = null;
      a.cancel();
    }
    animations = [];
    sheet.replaceChildren();
    book.querySelector('.page-under')?.remove();
    book.classList.remove('turning');
    callback();
  }

  function turn(forward: boolean, change: () => void, done: () => void) {
    if (reduce.matches || !sheet.animate || !archive.offsetWidth) {
      change();
      done();
      return;
    }
    const width = archive.getBoundingClientRect().width;
    const height = archive.offsetHeight;
    const single = editor.offsetTop !== archive.offsetTop;
    const count = single ? 9 : 10;
    const stride = width / count;
    const previous = copyPage(archive);
    const scroll = archive.querySelector('.book-entries')!.scrollTop;
    const draftScroll = editor.querySelector('textarea')!.scrollTop;
    change();
    const front = forward ? previous : copyPage(archive);
    const back = single ? null : copyPage(editor);
    complete = done;
    book.classList.add('turning');
    sheet.style.width = width + 'px';
    sheet.style.height = height + 'px';
    shadow.style.height = height + 'px';
    shadow.style.left = (archive.offsetLeft + width) + 'px';
    if (!forward) {
      previous.classList.add('page-under');
      previous.style.width = width + 'px';
      previous.style.height = height + 'px';
      book.insertBefore(previous, shadow);
    }

    if (!cached || cached.width !== width || cached.single !== single) {
      cached = { width, single, frames: turnFrames(width, count, single) };
    }
    const { strips, shadow: sweep } = cached.frames;
    const timing: KeyframeAnimationOptions = {
      duration: single ? 540 : 780,
      direction: forward ? 'normal' : 'reverse',
      fill: 'both',
    };
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const strip = document.createElement('div');
      strip.className = 'paper-strip';
      strip.style.width = (stride + (i === count - 1 ? 0 : .6)) + 'px';
      const addFace = (page: HTMLElement, verso: boolean) => {
        const face = document.createElement('div');
        face.className = verso ? 'paper-face verso' : 'paper-face';
        const content = page.cloneNode(true) as HTMLElement;
        content.style.width = width + 'px';
        content.style[verso ? 'left' : 'right'] = -i * stride + 'px';
        face.append(content);
        strip.append(face);
        return face;
      };
      addFace(front, false);
      if (back) addFace(back, true);
      fragment.append(strip);
    }
    sheet.append(fragment);
    if (scroll) {
      const copies = book.querySelectorAll(forward ? '.paper-face .book-entries' : '.page-under .book-entries');
      for (const copy of copies) copy.scrollTop = scroll;
    }
    if (draftScroll) {
      for (const copy of sheet.querySelectorAll('.board-input')) copy.scrollTop = draftScroll;
    }
    sheet.querySelectorAll<HTMLElement>('.paper-strip').forEach((strip, i) => {
      animations.push(strip.animate(strips[i].motion, timing));
      for (const face of strip.children) animations.push(face.animate(strips[i].shade, timing));
    });
    const sweepAnim = shadow.animate(sweep, timing);
    animations.push(sweepAnim);
    sweepAnim.onfinish = finish;
  }

  window.addEventListener('resize', finish);
  reduce.addEventListener('change', finish);
  return { turn, finish };
}
