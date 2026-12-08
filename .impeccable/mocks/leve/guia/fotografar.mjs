// L11a: the PNG of each mockup at the three sizes (png/<mockup>-<tela>.png), for the index and the user.
// Run after capturar.mjs: node .impeccable/mocks/leve/guia/fotografar.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'png');
mkdirSync(out, { recursive: true });
const SCREENS = { pc: [1600, 1000, false], tablet: [820, 1180, true], celular: [390, 844, true] };
const mocks = readdirSync(here).filter((f) => /^\d-.*\.html$/.test(f));
const browser = await chromium.launch();
for (const [tela, [width, height, touch]] of Object.entries(SCREENS)) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch && width < 500 });
  const page = await ctx.newPage();
  for (const f of mocks) {
    await page.goto(pathToFileURL(join(here, f)).href);
    await page.waitForFunction(() => document.fonts.status === 'loaded' && document.querySelector('.bg').complete);
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(out, `${f.replace('.html', '')}-${tela}.png`) });
  }
  await ctx.close();
}
await browser.close();
console.log(`${mocks.length * 3} PNGs`);
