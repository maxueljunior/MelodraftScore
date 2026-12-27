// The focus rings against what they are drawn on (docs/LANDING.md, task L30; WCAG 1.4.11 and 2.4.7).
// Expects `npm run preview` (port 4321) running in landing/, or a server that answers an unknown address with the
// 404 page (the Docker image). Run from the repository root:
//   node landing/scripts/check-focus.mjs [base url] [locale,locale,...] [out dir for crops, or -] [page,page,...]
// A whole language takes minutes: name the pages ("home", or a guide's address) to run it in parts. Each page's problems
// are printed under it, and all of them again at the end.
// On the five pages (home, open-source, privacy, cookie-policy, and the 404 at an address that does not exist) and the guides, at 1440 x 900 and
// 390 x 844, it Tabs through every focusable element and, for each one, takes the screen around it focused and again
// with the focus taken away (and given back). The pixels that differ are the ring (in as many tones as it has: the
// notch is tangerine outside and ink inside, the sticker ink with a band of paper inside it). Each ring pixel is then
// measured against the colour the same pixel had without the focus, which is what lies around and under the ring.
// Around the element, in 24 slices of the turn, at least one tone of the ring has to reach 3:1 against what it is
// drawn on: a slice fails when fewer than 15% of its ring pixels (and fewer than 3) reach it. An element that only
// appears with the focus (the skip link) is its own indicator: half of its pixels at 3:1 or more. Also fails: an element
// that shows no ring at all, and one that is focused out of view. On the home page it also pulls the app out by the
// notch (Enter) and measures the two clip buttons, and once more at 1440 with reduced motion (the buttons in the
// page's own order). With an out dir, it writes the focused crop of every element that fails and, for en, de and
// ja, of the notch, the sticker, the stamps and the clip buttons. Exits 1 if anything fails.
import { chromium } from '@playwright/test';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GUIDE_PAGES } from './guides.mjs';

const { PNG } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle');

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const out = process.argv[4] && process.argv[4] !== '-' ? resolve(process.argv[4]) : null;
const only = process.argv[5]?.split(',');
if (out) mkdirSync(out, { recursive: true });
const pre = (l) => (l === 'en' ? '/' : `/${l}/`);

const PAGES = [
  { name: 'home', path: '' },
  { name: 'open-source', path: 'open-source/' },
  { name: 'privacy', path: 'privacy/' },
  { name: 'cookie-policy', path: 'cookie-policy/' },
  { name: '404', path: 'no-such-page/' },
];
const VIEWPORTS = [
  { name: '1440', viewport: { width: 1440, height: 900 } },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];
const SLICES = 24;
const MARGIN = 14; // past the ring: outline-offset 5px + 3px wide is the farthest one draws
const KEEP = new Set(['notch', 'sticker', 'stamp', 'sound', 'play']);

// WCAG relative luminance and contrast.
const lin = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => {
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
};
const hex = (d, i) => '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

// The ring: pixels that change with the focus; each against what it was without it.
function measure(onBuf, offBuf, center, area) {
  const on = PNG.sync.read(onBuf);
  const off = PNG.sync.read(offBuf);
  if (on.width !== off.width || on.height !== off.height) return { error: 'the crop changed size' };
  const slices = Array.from({ length: SLICES }, () => ({ n: 0, good: 0, pairs: new Map() }));
  let changed = 0;
  let best = 0;
  for (let y = 0; y < on.height; y++) {
    for (let x = 0; x < on.width; x++) {
      const i = (y * on.width + x) * 4;
      const a = on.data;
      const b = off.data;
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) <= 20) continue;
      changed++;
      const c = contrast(lum(a[i], a[i + 1], a[i + 2]), lum(b[i], b[i + 1], b[i + 2]));
      best = Math.max(best, c);
      const angle = Math.atan2(y - center.y, x - center.x);
      const s = slices[Math.min(SLICES - 1, Math.floor(((angle + Math.PI) / (2 * Math.PI)) * SLICES))];
      s.n++;
      if (c >= 3) s.good++;
      const key = `${hex(a, i)} on ${hex(b, i)}`;
      s.pairs.set(key, (s.pairs.get(key) ?? 0) + 1);
    }
  }
  const failing = slices
    .map((s, k) => ({ ...s, k }))
    .filter((s) => s.n >= 6 && s.good < Math.max(3, 0.15 * s.n))
    .map((s) => {
      const top = [...s.pairs].sort((p, q) => q[1] - p[1])[0][0];
      const [ring, under] = top.split(' on ');
      const lumOf = (h) => lum(...[1, 3, 5].map((j) => parseInt(h.slice(j, j + 2), 16)));
      return { slice: s.k, ring, under, ratio: contrast(lumOf(ring), lumOf(under)).toFixed(2), share: `${s.good}/${s.n}` };
    });
  // An element that appears only when focused (the skip link) is its own indicator: the whole box, measured as one.
  const good = slices.reduce((t, s) => t + s.good, 0);
  const appears = changed >= 0.6 * area;
  return { changed, best, failing: appears ? [] : failing, appears, appearsOk: good >= 0.5 * changed, ringed: slices.filter((s) => s.n >= 6).length };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
let measured = 0;

async function run(page, stem, { pulled = false } = {}) {
  // Still pixels: no clip playing, no transition half way.
  const still = () => page.evaluate(() => document.querySelectorAll('video').forEach((v) => v.pause()));
  await still();
  const seen = new Set();
  for (let step = 0; step < 160; step++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const info = await page.evaluate((MARGIN) => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      if (!el.dataset.focusId) el.dataset.focusId = String(document.querySelectorAll('[data-focus-id]').length + 1);
      const kind =
        el.dataset.notch !== undefined ? 'notch'
        : el.dataset.sound !== undefined ? 'sound'
        : el.dataset.toggle !== undefined ? 'play'
        : el.dataset.sticker !== undefined || el.classList.contains('sticker') ? 'sticker'
        : el.classList.contains('stamp') ? 'stamp'
        : el.tagName.toLowerCase();
      // The ring may be drawn by an ancestor (the 404's lines outline the whole line).
      let rect = el.getBoundingClientRect();
      let box = { l: rect.left, t: rect.top, r: rect.right, b: rect.bottom };
      for (let a = el.parentElement, k = 0; a && k < 3; a = a.parentElement, k++) {
        const cs = getComputedStyle(a);
        if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) {
          const r = a.getBoundingClientRect();
          box = { l: Math.min(box.l, r.left), t: Math.min(box.t, r.top), r: Math.max(box.r, r.right), b: Math.max(box.b, r.bottom) };
        }
      }
      const vw = innerWidth;
      const vh = innerHeight;
      const inView = rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw && rect.width > 0;
      const x = Math.max(0, Math.floor(box.l - MARGIN));
      const y = Math.max(0, Math.floor(box.t - MARGIN));
      const clip = { x, y, width: Math.min(vw, Math.ceil(box.r + MARGIN)) - x, height: Math.min(vh, Math.ceil(box.b + MARGIN)) - y };
      const label = (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 36);
      return { id: el.dataset.focusId, kind, label, inView, clip, center: { x: (rect.left + rect.right) / 2 - x, y: (rect.top + rect.bottom) / 2 - y }, area: rect.width * rect.height, scroll: scrollY };
    }, MARGIN);
    if (!info) break;
    if (seen.has(info.id)) break;
    seen.add(info.id);
    const name = `${stem} ${info.kind} "${info.label}"`;
    if (!info.inView || info.clip.width <= 0 || info.clip.height <= 0) {
      problems.push(`${name}: focused out of view`);
      continue;
    }
    const shot = () => page.screenshot({ clip: info.clip, animations: 'disabled', caret: 'hide' });
    await page.waitForTimeout(150);
    const onBuf = await shot();
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(150);
    const offBuf = await shot();
    // The focus back where it was, still shown as the keyboard's (Chrome keeps the last modality).
    await page.evaluate((id) => document.querySelector(`[data-focus-id="${id}"]`).focus({ preventScroll: true }), info.id);
    const moved = await page.evaluate((y) => Math.abs(scrollY - y) > 1, info.scroll);
    if (moved) {
      problems.push(`${name}: the page moved when the focus left`);
      continue;
    }
    const m = measure(onBuf, offBuf, info.center, info.area);
    measured++;
    const fails = [];
    if (m.error) fails.push(m.error);
    else if (!m.changed) fails.push('no visible focus ring');
    else if (m.appears && !m.appearsOk) fails.push('appears on focus, but under 3:1 against what it covers');
    else if (m.failing.length) {
      const w = m.failing.sort((p, q) => p.ratio - q.ratio)[0];
      fails.push(`${m.failing.length} of ${m.ringed} slices under 3:1 (worst: ${w.ring} on ${w.under}, ${w.ratio}:1; ${w.share} ring pixels reach 3:1)`);
    }
    if (fails.length) problems.push(...fails.map((f) => `${name}: ${f}`));
    const keep = out && (fails.length || (KEEP.has(info.kind) && ['en', 'de', 'ja'].some((l) => stem.includes(` ${l} `))));
    if (keep) writeFileSync(join(out, `${stem.replace(/[^\w-]+/g, '-')}-${info.kind}-${info.id}${fails.length ? '-FAIL' : ''}.png`), onBuf);
    if (pulled && info.kind === 'play') break;
  }
  return seen.size;
}

for (const vp of VIEWPORTS) {
  for (const l of locales) {
    for (const p of [...PAGES, ...GUIDE_PAGES].filter((p) => !only || only.includes(p.name))) {
      const before = problems.length;
      const context = await browser.newContext({ ...vp, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.on('pageerror', (e) => problems.push(`${vp.name} ${l} ${p.name}: page error ${e.message}`));
      await page.route(/melodraft\.com/, (route) => route.abort());
      await page.goto(base + pre(l) + p.path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const stem = `${vp.name} ${l} ${p.name}`;
      const count = await run(page, stem);
      let extra = '';
      if (p.name === 'home') {
        // The app pulled out by the notch, then the two clip buttons (the order of L16: notch, sound, play).
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.locator('[data-notch]').focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(1800);
        await run(page, `${stem} pulled`, { pulled: true });
        extra = ' + pulled';
      }
      console.log(`${stem}: ${count} focusable${extra}${problems.length > before ? `\n  ${problems.slice(before).join('\n  ')}` : ', ok'}`);
      await context.close();
    }
  }
}
// Reduced motion: the app already out, the clip buttons in the page's own order.
for (const l of locales.filter((l) => ['en', 'de', 'ja'].includes(l) && (!only || only.includes('home')))) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.route(/melodraft\.com/, (route) => route.abort());
  await page.goto(base + pre(l), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  console.log(`1440 ${l} home reduced: ${await run(page, `1440 ${l} home reduced`)} focusable`);
  await context.close();
}
await browser.close();
console.log(`${measured} rings measured`);
console.log(problems.length ? `PROBLEMS (${problems.length})\n${problems.join('\n')}` : 'every focus ring reaches 3:1 against what it is drawn on');
process.exit(problems.length ? 1 : 0);
