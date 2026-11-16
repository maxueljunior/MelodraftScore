// The home page zoomed in and on short screens (docs/LANDING.md, task L13). Browser zoom is simulated as the
// browser does it: a screen of W x H at 200% is a CSS viewport of W/2 x H/2 drawn at a device pixel ratio of 2.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots-zoom.mjs [base url] [out dir] [locale,locale,...]
// For each language and case: the checks of inspect-page.mjs (no text over other text, the origin note whole inside
// the jacket, every sticker line inside its disc, no box on the first screen narrower than its text, nothing wider
// than the screen), and, for a zoomed case, the size
// on screen of the cover line and of the compatibility notice, which must not be smaller than at 100%. In the still
// layout on its side (every case but 400%, where 180px of height cannot hold the jacket's words and the sticker), the
// sticker whole on the first screen (L20); that it clears the cover line and the origin note is inspect-page.mjs's.
// Writes <locale>-<case>-top.png and -full.png. Exits 1 if anything was found.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inspect } from './inspect-page.mjs';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review/l13');
const only = process.argv[4]?.split(',');
mkdirSync(out, { recursive: true });

const LOCALES = (only ?? ['en', 'de', 'ja', 'fr']).map((l) => ({ l, prefix: l === 'en' ? '/' : `/${l}/` }));
const PHONE = { isMobile: true, hasTouch: true };
const CASES = [
  { name: '1440x900-z200', width: 1440, height: 900, zoom: 2, sticker: true },
  { name: '1280x720-z200', width: 1280, height: 720, zoom: 2, sticker: true },
  { name: '1280x720-z400', width: 1280, height: 720, zoom: 4 },
  { name: '740x360', width: 740, height: 360, zoom: 1, sticker: true, ...PHONE },
  { name: '844x390', width: 844, height: 390, zoom: 1, sticker: true, ...PHONE },
  { name: '390x844-z200', width: 390, height: 844, zoom: 2, ...PHONE },
];

// The sticker's disc (its box is the rotated square's, so measured from its centre) whole on the first screen.
const stickerOnScreen = () => {
  const s = document.querySelector('.sticker');
  const r = s.getBoundingClientRect();
  const d = s.offsetWidth;
  const top = r.top + r.height / 2 - d / 2;
  const bottom = top + d;
  return bottom > innerHeight + 0.5 || top < -0.5 ? [`sticker off the first screen: ${Math.round(top)} to ${Math.round(bottom)} of ${innerHeight}px`] : [];
};
// What must not shrink as the visitor zooms in.
const SIZED = ['.cover__tag', '.compat__plays', '.compat__note'];

const sizes = (selectors) =>
  Object.fromEntries(selectors.map((s) => [s, parseFloat(getComputedStyle(document.querySelector(s)).fontSize)]));

async function open(browser, { width, height, isMobile = false, hasTouch = false }, scale, url) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile, hasTouch });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return { context, page };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
let total = 0;
for (const c of CASES) {
  for (const { l, prefix } of LOCALES) {
    const url = base + prefix;
    const found = [];
    let at100;
    if (c.zoom > 1) {
      const { context, page } = await open(browser, c, 1, url);
      at100 = await page.evaluate(sizes, SIZED);
      await context.close();
    }
    const view = { ...c, width: Math.round(c.width / c.zoom), height: Math.round(c.height / c.zoom) };
    const { context, page } = await open(browser, view, c.zoom * (c.isMobile && c.zoom === 1 ? 2 : 1), url);
    const stem = `${l}-${c.name}`;
    await page.screenshot({ path: join(out, `${stem}-top.png`) });
    found.push(...(await page.evaluate(inspect, { fold: false, strict: true, within: '.pull' })));
    if (c.sticker) found.push(...(await page.evaluate(stickerOnScreen)));
    if (at100) {
      const zoomed = await page.evaluate(sizes, SIZED);
      for (const s of SIZED) {
        const before = at100[s];
        const after = zoomed[s] * c.zoom;
        if (after + 0.01 < before) found.push(`${s} is smaller on screen zoomed in: ${after.toFixed(1)} px, ${before.toFixed(1)} px at 100%`);
      }
      console.log(`  ${stem} on screen (100% -> ${c.zoom * 100}%): ${SIZED.map((s) => `${s} ${at100[s].toFixed(1)} -> ${(zoomed[s] * c.zoom).toFixed(1)}`).join(', ')}`);
    }
    await page.screenshot({ path: join(out, `${stem}-full.png`), fullPage: true });
    await context.close();
    total += found.length;
    console.log(`${stem}: ${found.length ? found.length + ' problem(s)' : 'ok'}`);
    for (const f of found) console.log(`  ${f}`);
  }
}
await browser.close();
console.log(total ? `${total} problem(s)` : 'every case fits');
process.exit(total ? 1 : 0);
