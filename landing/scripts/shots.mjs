// Screenshots of the built landing page, for the design review (docs/LANDING.md, tasks L5, L8 and L9).
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots.mjs [base url] [out dir] [locale path, e.g. "/" or "/pt-br/"]
// Writes, per viewport: <name>.png (full page from the top), <name>-rest.png (the first screen, the app in the
// sleeve), <name>-out.png (the first screen with the app pulled out), and <name>-reduced.png (prefers-reduced-motion).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4321';
const out = resolve(process.argv[3] ?? '.impeccable/review');
const path = process.argv[4] ?? '/';
mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'tablet', width: 820, height: 1180, hasTouch: true },
  // A laptop browser window: wider than the 1440 x 900 drawing, so the jacket grows with the width.
  { name: 'laptop', width: 1366, height: 657 },
];

const settle = (page) => page.waitForTimeout(1600);

// Headless Chrome on this machine fails hardware video decode (PIPELINE_ERROR_DECODE); software decode plays.
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-accelerated-video-decode', '--disable-gpu'],
});
const problems = [];
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    isMobile: vp.isMobile ?? false,
    hasTouch: vp.hasTouch ?? false,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${vp.name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${vp.name}: ${m.text()}`));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
  await page.screenshot({ path: join(out, `${vp.name}-rest.png`) });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push(`${vp.name}: page is ${overflow}px wider than the screen`);

  // Scroll through the pull: the app comes out and starts playing.
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.7));
  await settle(page);
  const state = await page.evaluate(() => {
    const v = document.querySelector('[data-video]');
    return {
      p: getComputedStyle(document.querySelector('[data-pull]')).getPropertyValue('--p'),
      out: document.querySelector('[data-record]').classList.contains('is-out'),
      playing: v ? !v.paused : null,
      time: v ? Number(v.currentTime.toFixed(2)) : null,
      ready: v ? v.readyState : null,
      source: v ? v.currentSrc.split('/').pop() : null,
    };
  });
  console.log(vp.name, JSON.stringify(state));
  await page.screenshot({ path: join(out, `${vp.name}-out.png`) });

  // Full page from the top, with the app back in the sleeve.
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  await page.screenshot({ path: join(out, `${vp.name}.png`), fullPage: true });
  await context.close();

  const reduced = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    isMobile: vp.isMobile ?? false,
    hasTouch: vp.hasTouch ?? false,
    reducedMotion: 'reduce',
  });
  const rpage = await reduced.newPage();
  await rpage.goto(base + path, { waitUntil: 'networkidle' });
  await rpage.evaluate(() => document.fonts.ready);
  await rpage.waitForTimeout(500);
  await rpage.screenshot({ path: join(out, `${vp.name}-reduced.png`) });
  await reduced.close();
}

// The notch: pointing at it pulls the app out without scrolling.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.hover('[data-notch]');
  await settle(page);
  const pressed = await page.getAttribute('[data-notch]', 'aria-pressed');
  console.log('notch hover', JSON.stringify({ pressed, scrollY: await page.evaluate(() => window.scrollY) }));
  await page.mouse.move(1300, 120);
  await settle(page);
  await page.screenshot({ path: join(out, 'desktop-notch.png') });
  await page.hover('[data-sticker]');
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(out, 'desktop-sticker-hover.png'), clip: { x: 0, y: 450, width: 900, height: 450 } });
  await context.close();
}

// The menu on a phone: one control in the jacket's top band, holding the links and the languages.
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.cover__menu summary').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, 'mobile-menu.png') });
  await context.close();
}

await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'no page errors, no horizontal overflow');
