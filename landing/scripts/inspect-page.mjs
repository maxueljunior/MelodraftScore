// Every glyph box of every sticker and stamp inside its disc, measured with the disc unrotated (the strict part of
// `inspect` below, alone: check-first-screen.mjs runs it with WCAG 1.4.12 text spacing, L23). Self-contained.
export function stickerInDisc() {
  const found = [];
  for (const sticker of document.querySelectorAll('.sticker, .stamp')) {
    const s = getComputedStyle(sticker);
    if (s.display === 'none' || s.visibility === 'hidden' || !sticker.offsetWidth) continue;
    const saved = [sticker.style.transform, sticker.style.rotate, sticker.style.scale, sticker.style.transition];
    sticker.style.transition = 'none';
    sticker.style.transform = 'none';
    sticker.style.rotate = 'none';
    sticker.style.scale = 'none';
    const r = sticker.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const radius = r.width / 2;
    const out = [];
    const walker = document.createTreeWalker(sticker, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const t of range.getClientRects()) {
        if (t.width <= 1 || t.height <= 1) continue;
        const worst = Math.max(...[[t.left, t.top], [t.right, t.top], [t.left, t.bottom], [t.right, t.bottom]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
        if (worst > radius + 1) out.push(`"${n.textContent.trim()}" ${Math.round(worst - radius)}px`);
      }
    }
    [sticker.style.transform, sticker.style.rotate, sticker.style.scale, sticker.style.transition] = saved;
    if (out.length) found.push(`${[...sticker.classList].join('.')} (fit ${sticker.style.getPropertyValue('--fit') || 1}): outside the disc: ${out.join(', ')}`);
  }
  return found;
}

// The checks that run in the page for shots-i18n.mjs and shots-zoom.mjs: they read the rendered result, not the CSS.
// `inspect` is passed to page.evaluate, so it must stay self-contained (no imports, no outer variables).
//   fold:   the compatibility notice must be whole on the first screen (off for zoomed and short screens, where the
//           page is laid out in its flow and the notice comes after the jacket).
//   strict: also every line of the origin note inside the jacket, and every line of the sticker inside its disc.
//   within: the text-wider-than-its-box check only inside this selector (default: the whole page).
export function inspect({ fold = true, strict = false, within = 'body' } = {}) {
  const found = [];
  const name = (el) =>
    el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + [...el.classList].map((c) => `.${c}`).join('');
  // An element that is only a wrapper (display: contents, as .compat on a short screen) has no box: it is visible
  // when its text is.
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'contents') return [...el.children].some(visible);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const over = document.documentElement.scrollWidth - window.innerWidth;
  if (over > 0) found.push(`page is ${over}px wider than the screen`);

  // A box whose own text is wider than the box (a word that does not fit its column).
  for (const el of document.querySelector(within).querySelectorAll('*')) {
    if (el.closest('.sr-only, [aria-hidden="true"], svg, .slip, [hidden]')) continue;
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!ownText || !visible(el)) continue;
    const s = getComputedStyle(el);
    if (s.display.startsWith('inline') && s.display !== 'inline-block' && s.display !== 'inline-flex') continue;
    if (el.scrollWidth > el.clientWidth + 1) found.push(`text wider than its box: ${name(el)} (${el.scrollWidth} > ${el.clientWidth}): "${el.textContent.trim().slice(0, 50)}"`);
  }

  // Text on the first screen that overlaps other text: measured on the glyphs (Range rects), not the boxes.
  // Text inside a closed drop-down is laid out but not shown: skip it.
  const textRects = (el) => {
    const rects = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.textContent.trim() || parent.closest('.sr-only')) continue;
      const closed = parent.closest('details:not([open])');
      if (closed && !parent.closest('summary')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1));
    }
    return rects;
  };
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  // [text, other, how the other is measured]: 'text' by its glyphs, 'box' by its border box. The sticker is
  // measured by its circle's box; the wordmark by its box, since its 0.78 line height lets the glyph boxes overlap.
  const PAIRS = [
    ['.cover__tag', '.cover__origin', 'text'],
    ['.cover__tag', '.sticker', 'box'],
    ['.cover__origin', '.sticker', 'box'],
    ['.cover__origin', '.notch', 'box'],
    ['.cover__cat', '.cover__menu summary', 'text'],
    ['.cover__name', '.cover__cat', 'text'],
    ['.compat__plays', '.sticker', 'box'],
    ['.compat', '.record', 'box'],
    ['.sleeve__nav .site-nav__list', '.record', 'box'],
    ['.cover__tag', '.cover__wordmark', 'box'],
  ];
  // The sticker and the notch are circles: a rotated circle's box is bigger than the circle, so test the circle.
  const circle = (el) => {
    const r = el.getBoundingClientRect();
    const d = el.offsetWidth;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: d / 2 };
  };
  const hitsCircle = (rect, c) => {
    const x = Math.max(rect.left, Math.min(c.x, rect.right));
    const y = Math.max(rect.top, Math.min(c.y, rect.bottom));
    return (x - c.x) ** 2 + (y - c.y) ** 2 < (c.r - 1) ** 2;
  };
  for (const [a, b, how] of PAIRS) {
    const ea = document.querySelector(a);
    const eb = document.querySelector(b);
    if (!ea || !eb || !visible(ea) || !visible(eb)) continue;
    const ra = textRects(ea);
    let clash;
    if (b === '.sticker' || b === '.notch') clash = ra.some((x) => hitsCircle(x, circle(eb)));
    else {
      const rb = how === 'box' ? [eb.getBoundingClientRect()] : textRects(eb);
      clash = ra.some((x) => rb.some((y) => hit(x, y)));
    }
    if (clash) found.push(`overlap on the cover: ${a} and ${b}`);
  }

  // The menu on the sleeve prints on the paper, clear of the jacket's edge, never over its cobalt (L14). Measured at the
  // top of the page, with the jacket home.
  const sleeveNav = document.querySelector('.sleeve__nav');
  const jacket = document.querySelector('.cover');
  if (sleeveNav && jacket && visible(sleeveNav) && window.scrollY === 0) {
    const edge = jacket.getBoundingClientRect().right + 8;
    const onJacket = textRects(sleeveNav).filter((r) => r.left < edge);
    if (onJacket.length) found.push(`menu on the jacket: ${onJacket.length} text box(es) less than 8px past its edge`);
  }

  // The first screen ends at the fold: the compatibility notice and the origin note must be on it whole.
  for (const sel of ['.compat', '.cover__origin']) {
    const el = document.querySelector(sel);
    if (!el || !visible(el) || window.scrollY > 0) continue;
    if (sel === '.compat' && !fold) continue;
    const rects = textRects(el);
    if (!rects.length) continue;
    const bottom = Math.max(...rects.map((r) => r.bottom));
    const edge = sel === '.cover__origin' ? document.querySelector('.cover').getBoundingClientRect().bottom : window.innerHeight;
    if (bottom > edge) found.push(`${sel} runs ${Math.round(bottom - edge)}px past the edge`);
  }

  // The sticker is round: each line must sit well inside its width.
  for (const sticker of document.querySelectorAll('.sticker, .stamp')) {
    if (!visible(sticker)) continue;
    const d = sticker.getBoundingClientRect().width;
    for (const line of sticker.children) {
      const w = line.getBoundingClientRect().width;
      if (w > d * 0.84) found.push(`sticker line too wide: ${name(line)} ${Math.round(w)} of ${Math.round(d)}: "${line.textContent.trim()}"`);
    }
  }

  if (strict) {
    // Every line of the origin note inside the jacket, on all four sides.
    const cover = document.querySelector('.cover');
    const origin = document.querySelector('.cover__origin');
    if (cover && origin && visible(origin)) {
      const c = cover.getBoundingClientRect();
      const out = textRects(origin).filter((r) => r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1);
      if (out.length) found.push(`origin note: ${out.length} line(s) outside the jacket`);
    }
    // Every glyph box of the sticker inside its disc, measured with the sticker unrotated.
    for (const sticker of document.querySelectorAll('.sticker, .stamp')) {
      if (!visible(sticker)) continue;
      const saved = [sticker.style.transform, sticker.style.rotate, sticker.style.scale, sticker.style.transition];
      sticker.style.transition = 'none';
      sticker.style.transform = 'none';
      sticker.style.rotate = 'none';
      sticker.style.scale = 'none';
      const r = sticker.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const radius = r.width / 2;
      const outside = textRects(sticker).filter((t) =>
        [
          [t.left, t.top],
          [t.right, t.top],
          [t.left, t.bottom],
          [t.right, t.bottom],
        ].some(([x, y]) => Math.hypot(x - cx, y - cy) > radius + 1),
      );
      [sticker.style.transform, sticker.style.rotate, sticker.style.scale, sticker.style.transition] = saved;
      if (outside.length) found.push(`${name(sticker)}: ${outside.length} line(s) outside the disc`);
    }
  }
  return found;
}
