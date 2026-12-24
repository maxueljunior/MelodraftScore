// Screenshots of every language at 1440, 1366 (a laptop window), 1024 x 768 (a tablet on its side), 820 and 390 px, with checks for text that does not fit (docs/LANDING.md, tasks
// L8 and L9). Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots-i18n.mjs [base url] [out dir] [locale,locale,... or ""] [width,width,...]
// Writes <locale>-<page>-<viewport>-top.png (the first screen) and -full.png (the whole page), and prints, per
// page: horizontal overflow of the page, boxes whose text runs out of them, text on the cover that overlaps other
// text, and sticker lines wider than the sticker. Exits 1 if anything was found.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GUIDE_PAGES } from './guides.mjs';
import { inspect } from './inspect-page.mjs';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review/l8');
const only = process.argv[4] ? process.argv[4].split(',') : undefined;
const widths = process.argv[5]?.split(',');
mkdirSync(out, { recursive: true });

const LOCALES = (only ?? ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn']).map((l) => ({ l, prefix: l === 'en' ? '/' : `/${l}/` }));
const PAGES = [
  { name: 'home', path: '' },
  { name: 'open-source', path: 'open-source/' },
  { name: 'privacy', path: 'privacy/' },
  { name: 'cookie-policy', path: 'cookie-policy/' },
  // An address that does not exist: the 404 page, as the server sends it (L10b). `astro preview` has no such
  // page; run against the image (docker run -p 18080:8080 …, base http://localhost:18080) to see it.
  { name: '404', path: 'no-such-page/' },
];
const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  // A laptop browser window, wider than the drawing (L9), and a tablet held upright.
  { name: '1366', width: 1366, height: 657 },
  // A tablet on its side (an iPad, 1024 x 768): the jacket leaves the menu too little paper (L14).
  { name: '1024', width: 1024, height: 768, hasTouch: true },
  { name: '820', width: 820, height: 1180, hasTouch: true },
  { name: '390', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
].filter((viewport) => !widths || widths.includes(viewport.name));

// The checks run in the page (inspect-page.mjs, shared with shots-zoom.mjs).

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
    for (const p of [...PAGES, ...GUIDE_PAGES]) {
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
