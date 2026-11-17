// The first screen on a tablet held upright and on a phone (docs/LANDING.md, task L15): at rest, pulled out and with
// reduced motion. Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots-portrait.mjs [base url] [out dir] [locale,locale,...]
// Writes <locale>-<viewport>-<state>.png and prints, per shot: the left edge of the cover's words, the app and the
// notice (one margin: the three within 2px), how much of the app shows under the jacket, where the notice ends
// against the fold, and whether the clip's controls cover the app; pulled out on a tablet (L20), the app's width
// against the two margins and its distance to the jacket's foot, and the sticker clear of the app (L23). Exits 1 if a
// check fails.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review/l15');
const only = process.argv[4]?.split(',');
mkdirSync(out, { recursive: true });

const LOCALES = (only ?? ['en', 'de', 'ja']).map((l) => ({ l, prefix: l === 'en' ? '/' : `/${l}/` }));
const VIEWPORTS = [
  { name: '820x1180', width: 820, height: 1180, hasTouch: true },
  { name: '1024x1366', width: 1024, height: 1366, hasTouch: true },
  { name: '768x1024', width: 768, height: 1024, hasTouch: true },
  { name: '390x844', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

const measure = () => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect() : null;
  };
  // The notice's text, by its glyphs (the box of .compat is display: contents on a short screen).
  const textBottom = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    return rects.length ? Math.max(...rects.map((r) => r.bottom)) : null;
  };
  const textLeft = (sel) => {
    const el = document.querySelector(sel);
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    return Math.min(...rects.map((r) => r.left));
  };
  const cover = box('.cover');
  const screen = box('.record__screen') ?? box('.record');
  const controls = document.querySelector('[data-controls]');
  const shown = controls && !controls.hidden && Number(getComputedStyle(controls).opacity) > 0;
  const buttons = shown ? [...controls.querySelectorAll('button')].map((b) => b.getBoundingClientRect()) : [];
  const overScreen = buttons.some((b) => b.top < screen.bottom - 1 && b.bottom > screen.top + 1 && b.left < screen.right - 1 && b.right > screen.left + 1);
  const plays = box('.compat__plays');
  const buttonsBottom = buttons.length ? Math.max(...buttons.map((b) => b.bottom)) : null;
  // The sticker's disc against the app's picture: how far it reaches into it (L23: pulled out on a tablet it covered
  // the app's top bar, where the app prints its source code and license line).
  const sticker = document.querySelector('.sticker');
  const sr = sticker.getBoundingClientRect();
  const disc = { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2, r: sticker.offsetWidth / 2 };
  const nx = Math.max(screen.left, Math.min(disc.x, screen.right));
  const ny = Math.max(screen.top, Math.min(disc.y, screen.bottom));
  const stickerIntoApp = Math.round(Math.max(0, disc.r - Math.hypot(nx - disc.x, ny - disc.y)));
  return {
    left: { words: Math.round(textLeft('.cover__tag')), app: Math.round(screen.left), notice: Math.round(textLeft('.compat__plays')) },
    appShows: Math.round(Math.max(0, Math.min(screen.bottom, innerHeight) - Math.max(screen.top, cover.bottom))),
    appHeight: Math.round(screen.height),
    // The app's width against the width between the two margins, and how far its top is from the jacket's foot.
    appWidth: Math.round(screen.width),
    marginsWidth: Math.round(innerWidth - 2 * screen.left),
    belowFoot: Math.round(screen.top - cover.bottom),
    noticeEnd: Math.round(Math.max(textBottom('.compat__plays'), textBottom('.compat__note'))),
    playsEnd: Math.round(textBottom('.compat__plays')),
    fold: innerHeight,
    controlsOverApp: overScreen,
    stickerIntoApp,
    controlsClearOfNotice: buttonsBottom === null || buttonsBottom <= plays.top || buttonsBottom <= box('.compat__note').top || Math.min(...buttons.map((b) => b.top)) >= textBottom('.compat__note'),
    buttons: buttons.map((b) => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]),
  };
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
for (const vp of VIEWPORTS) {
  for (const reduced of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.deviceScaleFactor ?? 1,
      isMobile: vp.isMobile ?? false,
      hasTouch: vp.hasTouch ?? false,
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(`${vp.name}: ${e.message}`));
    for (const { l, prefix } of LOCALES) {
      await page.goto(base + prefix, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      const states = reduced ? ['reduced'] : ['rest', 'pulled'];
      for (const state of states) {
        if (state === 'pulled') {
          await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.7));
          await page.waitForTimeout(1800);
        }
        const m = await page.evaluate(measure);
        const stem = `${l}-${vp.name}-${state}`;
        await page.screenshot({ path: join(out, `${stem}.png`) });
        const fails = [];
        const lefts = Object.values(m.left);
        if (Math.max(...lefts) - Math.min(...lefts) > 2) fails.push(`two margins ${JSON.stringify(m.left)}`);
        // At rest the whole notice is on the first screen; with reduced motion its first line is (the download note
        // goes under the app there, by design).
        if (state === 'rest' && m.noticeEnd > m.fold) fails.push(`notice runs ${m.noticeEnd - m.fold}px past the fold`);
        if (state === 'reduced' && m.playsEnd > m.fold) fails.push(`notice runs ${m.playsEnd - m.fold}px past the fold`);
        if (state !== 'pulled' && vp.width >= 700 && (m.appShows < 0.3 * m.appHeight || m.appShows > 0.42 * m.appHeight))
          fails.push(`app shows ${m.appShows} of ${m.appHeight}px`);
        // Pulled out on a tablet (L20): the app spans both margins and comes up to the jacket's foot (12 design pixels
        // under it, 15 to 20px on these screens); the notice whole on the screen.
        if (state === 'pulled' && vp.width >= 700) {
          if (m.appWidth < m.marginsWidth - 2) fails.push(`pulled app ${m.appWidth}px wide, ${m.marginsWidth}px between the margins`);
          if (m.belowFoot < 0 || m.belowFoot > 24) fails.push(`pulled app ${m.belowFoot}px below the jacket's foot`);
          if (m.noticeEnd > m.fold) fails.push(`pulled notice runs ${m.noticeEnd - m.fold}px past the fold`);
          // L23: the sticker crosses the jacket's foot without covering the app's top bar.
          if (m.stickerIntoApp > 0) fails.push(`the sticker covers ${m.stickerIntoApp}px of the app`);
        }
        if (m.controlsOverApp) fails.push('the clip controls cover the app');
        if (!m.controlsClearOfNotice) fails.push('the clip controls touch the notice');
        console.log(`${stem}: ${fails.length ? fails.join('; ') : 'ok'} ${JSON.stringify(m)}`);
        problems.push(...fails.map((f) => `${stem}: ${f}`));
      }
    }
    await context.close();
  }
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'one margin, the notice on the first screen, the app in view');
process.exit(problems.length ? 1 : 0);
