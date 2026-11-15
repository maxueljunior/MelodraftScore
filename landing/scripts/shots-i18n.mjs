// Screenshots of every language at 1440, 1366 (a laptop window), 820 and 390 px, with checks for text that does not fit (docs/LANDING.md, tasks
// L8 and L9). Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots-i18n.mjs [base url] [out dir] [locale,locale,...]
// Writes <locale>-<page>-<viewport>-top.png (the first screen) and -full.png (the whole page), and prints, per
// page: horizontal overflow of the page, boxes whose text runs out of them, text on the cover that overlaps other
// text, and sticker lines wider than the sticker. Exits 1 if anything was found.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review/l8');
const only = process.argv[4]?.split(',');
mkdirSync(out, { recursive: true });

const LOCALES = (only ?? ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn']).map((l) => ({ l, prefix: l === 'en' ? '/' : `/${l}/` }));
const PAGES = [
  { name: 'home', path: '' },
  { name: 'open-source', path: 'open-source/' },
  { name: 'privacy', path: 'privacy/' },
  // An address that does not exist: the 404 page, as the server sends it (L10b). `astro preview` has no such
  // page; run against the image (docker run -p 18080:8080 …, base http://localhost:18080) to see it.
  { name: '404', path: 'no-such-page/' },
];
const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  // A laptop browser window, wider than the drawing (L9), and a tablet held upright.
  { name: '1366', width: 1366, height: 657 },
  { name: '820', width: 820, height: 1180, hasTouch: true },
  { name: '390', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

// Runs in the page. Reads the rendered result, not the CSS.
function inspect() {
  const found = [];
  const name = (el) =>
    el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + [...el.classList].map((c) => `.${c}`).join('');
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const over = document.documentElement.scrollWidth - window.innerWidth;
  if (over > 0) found.push(`page is ${over}px wider than the screen`);

  // A box whose own text is wider than the box (a word that does not fit its column).
  for (const el of document.body.querySelectorAll('*')) {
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

  // The first screen ends at the fold: the compatibility notice and the origin note must be on it whole.
  for (const sel of ['.compat', '.cover__origin']) {
    const el = document.querySelector(sel);
    if (!el || !visible(el) || window.scrollY > 0) continue;
    const bottom = Math.max(...textRects(el).map((r) => r.bottom));
    const fold = sel === '.cover__origin' ? document.querySelector('.cover').getBoundingClientRect().bottom : window.innerHeight;
    if (bottom > fold) found.push(`${sel} runs ${Math.round(bottom - fold)}px past the edge`);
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
  return found;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
let total = 0;
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    isMobile: vp.isMobile ?? false,
    hasTouch: vp.hasTouch ?? false,
  });
  const page = await context.newPage();
  for (const { l, prefix } of LOCALES) {
    for (const p of PAGES) {
      await page.goto(base + prefix + p.path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      const stem = `${l}-${p.name}-${vp.name}`;
      await page.screenshot({ path: join(out, `${stem}-top.png`) });
      const found = await page.evaluate(inspect);
      await page.screenshot({ path: join(out, `${stem}-full.png`), fullPage: true });
      total += found.length;
      console.log(`${stem}: ${found.length ? found.length + ' problem(s)' : 'ok'}`);
      for (const f of found) console.log(`  ${f}`);
    }
  }
  await context.close();
}
await browser.close();
console.log(total ? `${total} problem(s)` : 'every language fits');
process.exit(total ? 1 : 0);
