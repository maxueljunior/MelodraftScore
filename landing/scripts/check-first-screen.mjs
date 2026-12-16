// The first screen of the home page on the screens where its drawing runs short (docs/LANDING.md, tasks L18 and L19):
// low phones held upright, wide and low landscape windows, tablets, and WCAG 1.4.12 text spacing.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-first-screen.mjs [base url] [out dir] [locale,locale,... or ""] [screens|spacing]
// 1. Screens: every language, at rest, pulled out (where the app slides) and with reduced motion, with the checks of
//    inspect-page.mjs (strict: the origin note whole inside the jacket, every sticker line inside its disc; fold: the
//    compatibility notice whole on the first screen) and the clip check below; pulled out, the notice whole on screen
//    and the jacket's spine clear of the sticker (L20); a phone on its side (844 x 390, 740 x 360, 667 x 375), the
//    sticker and the phone notice's two lines whole on the first screen (L23).
// 2. Spacing: WCAG 1.4.12 text spacing (line height 1.5, letters 0.12em, words 0.16em, paragraphs 2em) on the four
//    pages, at rest and, on the home page, pulled out: no text cut by an ancestor that clips (overflow other than
//    visible), nothing wider than the screen, every sticker and stamp line inside its disc, and on a phone on its side
//    the sticker still on the first screen (L23).
// Writes <case>.png (the first screen) and exits 1 if anything was found.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inspect, stickerInDisc } from './inspect-page.mjs';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review/l19/checks');
const only = process.argv[4] ? process.argv[4].split(',') : undefined;
const part = process.argv[5];
mkdirSync(out, { recursive: true });

const ALL = only ?? ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn'];
const pre = (l) => (l === 'en' ? '/' : `/${l}/`);
const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

// The page's own queries (index.astro): the narrow drawing, and the still layout of a short screen.
const NARROW = '(max-aspect-ratio: 1/1), (max-width: 760px), (orientation: landscape) and (max-height: 500px)';
const STILL = '(orientation: landscape) and (max-height: 500px), (max-width: 760px) and (max-height: 600px), (max-width: 320px)';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function open(vp, url, extra = {}) {
  const c = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    isMobile: vp.isMobile ?? false,
    hasTouch: vp.hasTouch ?? false,
    ...extra,
  });
  const p = await c.newPage();
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  return { c, p };
}

// Scroll to the end of the pull and let the spring settle.
async function pullOut(p) {
  await p.evaluate(() => {
    const pull = document.querySelector('[data-pull]');
    window.scrollTo(0, pull.offsetHeight - window.innerHeight);
  });
  await p.waitForTimeout(2200);
}

let total = 0;
const report = (stem, found) => {
  total += found.length;
  console.log(`${stem}: ${found.length ? found.length + ' problem(s)' : 'ok'}`);
  for (const f of found) console.log(`  ${f}`);
};

// Text glyphs that fall outside an ancestor that clips (overflow other than visible). Passed to page.evaluate: it must
// stay self-contained. Pulled out, the jacket slides off the top of the screen (narrow) or fades as it slides aside
// (wide) on purpose: text faded out, and text the stage cuts at its top edge, are not counted then.
function clipped(pulled = false) {
  const found = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  const faded = (el) => {
    for (let a = el; a; a = a.parentElement) if (Number(getComputedStyle(a).opacity) < 0.05) return true;
    return false;
  };
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || el.closest('.sr-only, [aria-hidden="true"], svg, [hidden], details:not([open]) > :not(summary)')) continue;
    const s0 = getComputedStyle(el);
    if (s0.visibility === 'hidden' || s0.display === 'none' || faded(el)) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    const rects = [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
    if (!rects.length) continue;
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = a.getBoundingClientRect();
      const top = pulled && a.classList.contains('stage') ? -Infinity : b.top - 1;
      const outside = rects.filter((x) => x.bottom > b.bottom + 1 || x.right > b.right + 1 || x.top < top || x.left < b.left - 1);
      if (outside.length) {
        const key = `${a.className}|${el.className}`;
        if (!seen.has(key)) {
          seen.add(key);
          const worst = Math.max(...outside.map((x) => Math.max(x.bottom - b.bottom, x.right - b.right, b.top - x.top, b.left - x.left)));
          found.push(
            `clipped by ${a.tagName.toLowerCase()}.${[...a.classList].join('.')}: ${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${n.textContent.trim().slice(0, 40)}" ${Math.round(worst)}px`,
          );
        }
      }
    }
  }
  return found;
}

// Pulled out: the compatibility notice whole on the screen (the stage is the screen, and it clips).
function noticeOnScreen() {
  const el = document.querySelector('.compat');
  const rects = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    rects.push(...[...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1));
  }
  if (!rects.length) return [];
  const bottom = Math.max(...rects.map((x) => x.bottom));
  return bottom > window.innerHeight ? [`pulled out: .compat runs ${Math.round(bottom - window.innerHeight)}px past the fold`] : [];
}

// Pulled out on a wide screen: the spine the jacket's edge prints clear of the sticker (L20: on an iPad on its side
// "MLD 4.7.6" ran under it). Measured on the glyphs against the sticker's circle.
function spineClear() {
  const spine = document.querySelector('.cover__spine');
  const sticker = document.querySelector('.sticker');
  if (!spine || !sticker || Number(getComputedStyle(spine).opacity) < 0.5 || getComputedStyle(spine).display === 'none') return [];
  const r = sticker.getBoundingClientRect();
  const c = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: sticker.offsetWidth / 2 };
  const rects = [];
  const walker = document.createTreeWalker(spine, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(n);
    rects.push(...[...range.getClientRects()].filter((x) => x.width > 1 && x.height > 1));
  }
  const under = rects.filter((t) => {
    const x = Math.max(t.left, Math.min(c.x, t.right));
    const y = Math.max(t.top, Math.min(c.y, t.bottom));
    return (x - c.x) ** 2 + (y - c.y) ** 2 < c.r ** 2;
  });
  return under.length ? [`pulled out: the spine runs under the sticker`] : [];
}

// The still layout on its side (a phone held sideways, a laptop at 200%): the action and the phone notice on the first
// screen, "Abrir com aviso" (L23): the sticker's disc whole, and the two short lines of the notice (.compat__plays).
// With WCAG 1.4.12 text spacing a taller band must not carry the sticker off the screen either.
const SIDEWAYS = '(orientation: landscape) and (max-height: 500px) and (min-width: 620px)';
function actionOnScreen() {
  const found = [];
  const s = document.querySelector('.sticker');
  const r = s.getBoundingClientRect();
  const top = r.top + r.height / 2 - s.offsetWidth / 2;
  const bottom = top + s.offsetWidth;
  if (bottom > innerHeight + 0.5 || top < -0.5) found.push(`sticker off the first screen: ${Math.round(top)} to ${Math.round(bottom)} of ${innerHeight}px`);
  const plays = document.querySelector('.compat__plays');
  const range = document.createRange();
  range.selectNodeContents(plays);
  const rects = [...range.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
  const end = Math.max(...rects.map((x) => x.bottom));
  if (!(end <= innerHeight)) found.push(`phone notice ends ${Math.round(end - innerHeight)}px past the fold`);
  return found;
}

const layout = (p) =>
  p.evaluate(([n, s, w]) => ({ narrow: matchMedia(n).matches, still: matchMedia(s).matches, sideways: matchMedia(w).matches }), [NARROW, STILL, SIDEWAYS]);

// 1. Low phones held upright, wide and low landscape windows, tablets: every language, strict, with the fold.
const CASES = [
  { name: '360x640', width: 360, height: 640, ...PHONE },
  { name: '375x667', width: 375, height: 667, ...PHONE },
  { name: '360x740', width: 360, height: 740, ...PHONE },
  { name: '390x844', width: 390, height: 844, ...PHONE },
  { name: '960x600', width: 960, height: 600 },
  { name: '1093x614', width: 1093, height: 614 },
  { name: '911x512-z150', width: 911, height: 512, deviceScaleFactor: 1.5 },
  { name: '800x600', width: 800, height: 600 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1366x657', width: 1366, height: 657 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1024x768', width: 1024, height: 768, hasTouch: true },
  { name: '1180x820', width: 1180, height: 820, hasTouch: true },
  { name: '820x1180', width: 820, height: 1180, hasTouch: true },
  // Phones on their side (L23): the still layout with the sticker and the phone notice on the first screen.
  { name: '844x390', width: 844, height: 390, ...PHONE },
  { name: '740x360', width: 740, height: 360, ...PHONE },
  { name: '667x375', width: 667, height: 375, ...PHONE },
];
if (part !== 'spacing') {
  for (const vp of CASES) {
    for (const l of ALL) {
      const stem = `${l}-${vp.name}`;
      // At rest.
      let { c, p } = await open(vp, base + pre(l));
      const { narrow, still, sideways } = await layout(p);
      await p.screenshot({ path: join(out, `${stem}-rest.png`) });
      report(`${stem} rest`, [
        ...(await p.evaluate(inspect, { fold: !still, strict: true })),
        ...(await p.evaluate(clipped)),
        ...(sideways ? await p.evaluate(actionOnScreen) : []),
      ]);
      // Pulled out (nothing slides in the still layout).
      if (!still) {
        await pullOut(p);
        await p.screenshot({ path: join(out, `${stem}-pulled.png`) });
        report(`${stem} pulled`, [
          ...(await p.evaluate(noticeOnScreen)),
          ...(await p.evaluate(clipped, true)),
          ...(await p.evaluate(spineClear)),
        ]);
      }
      await c.close();
      // Reduced motion: on a narrow screen the notice comes after the app, below the first screen.
      ({ c, p } = await open(vp, base + pre(l), { reducedMotion: 'reduce' }));
      await p.screenshot({ path: join(out, `${stem}-reduced.png`) });
      report(`${stem} reduced`, [
        ...(await p.evaluate(inspect, { fold: !narrow && !still, strict: true })),
        ...(await p.evaluate(clipped)),
        ...(sideways ? await p.evaluate(actionOnScreen) : []),
      ]);
      await c.close();
    }
  }
}

// 2. WCAG 1.4.12 text spacing on the four pages (the home page also pulled out).
const SPACING = `*{line-height:1.5!important;letter-spacing:0.12em!important;word-spacing:0.16em!important}p{margin-bottom:2em!important}`;
const SVP = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1366', width: 1366, height: 657 },
  { name: '820', width: 820, height: 1180, hasTouch: true },
  { name: '390', width: 390, height: 844, ...PHONE },
  { name: '360x640', width: 360, height: 640, ...PHONE },
  // The narrowest a page is asked to hold (WCAG 1.4.10), in every language (L44: the foot of the back was cut there).
  { name: '320x568', width: 320, height: 568, ...PHONE },
  // L23: a phone on its side, and a laptop at 200% (its CSS viewport, drawn at 2x).
  { name: '667x375', width: 667, height: 375, ...PHONE },
  { name: '1440x900-z200', width: 720, height: 450, deviceScaleFactor: 2 },
];
const widerThanScreen = () => {
  const over = document.documentElement.scrollWidth - innerWidth;
  return over > 0 ? [`page ${over}px wider than the screen`] : [];
};
if (part !== 'screens') {
  for (const vp of SVP) {
    for (const l of ALL) {
      for (const page of ['', 'open-source/', 'privacy/', 'cookie-policy/', '404/']) {
        const { c, p } = await open(vp, base + pre(l) + page);
        await p.addStyleTag({ content: SPACING });
        await p.waitForTimeout(500);
        const stem = `spacing-${l}-${page.replace('/', '') || 'home'}-${vp.name}`;
        if (!page) await p.screenshot({ path: join(out, `${stem}.png`) });
        // The sticker and the stamps: every line inside the disc (strict, L23); on the home page on its side, the
        // sticker still on the first screen.
        const sideways = !page && (await layout(p)).sideways;
        report(stem, [
          ...(await p.evaluate(clipped)),
          ...(await p.evaluate(widerThanScreen)),
          ...(await p.evaluate(stickerInDisc)),
          ...(sideways ? (await p.evaluate(actionOnScreen)).filter((f) => f.startsWith('sticker')) : []),
        ]);
        if (!page && !(await layout(p)).still) {
          await pullOut(p);
          await p.screenshot({ path: join(out, `${stem}-pulled.png`) });
          report(`${stem} pulled`, [...(await p.evaluate(noticeOnScreen)), ...(await p.evaluate(clipped, true))]);
        }
        await c.close();
      }
    }
  }
}
await browser.close();
console.log(total ? `${total} problem(s)` : 'all ok');
process.exit(total ? 1 : 0);
