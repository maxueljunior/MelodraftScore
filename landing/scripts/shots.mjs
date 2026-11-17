// Screenshots of the built landing page, for the design review (docs/LANDING.md, tasks L5, L8 and L9).
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/shots.mjs [base url] [out dir] [locale path, e.g. "/" or "/pt-br/"]
// Writes, per viewport: <name>.png (full page from the top), <name>-rest.png (the first screen, the app in the
// sleeve), <name>-out.png (the first screen with the app pulled out), <name>-sound.png (the same with the sound
// turned on), and <name>-reduced.png (prefers-reduced-motion). It also presses the sound button and checks that the
// clip then plays with its sound (not muted, volume above 0, time running), and that with reduced motion the
// button turns the sound on without starting the clip. Pulled out and with reduced motion, the clip's controls off the
// app's picture and clear of the notice (L23); on a wide screen, the controls and the notice on one left edge, at
// least 28 design pixels apart, and the notice above the foot of the screen (L25; the measures are printed); pulled out,
// the stage not held left with a band of empty paper on its right (L27).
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
  // An iPad on its side.
  { name: 'tablet-landscape', width: 1024, height: 768, hasTouch: true },
  // A 1920 x 1080 screen: the height holds the drawing back, so the pulled-out stage has paper to spare (L27).
  { name: 'wide', width: 1920, height: 1080 },
];

const settle = (page) => page.waitForTimeout(1600);

// The clip's controls off the app's picture (L23: on a wide screen they sat over the score and the app's status bar),
// and clear of the compatibility notice's text.
const controlsClear = () => {
  const controls = document.querySelector('[data-controls]');
  if (!controls || controls.hidden) return ['the clip controls are not shown'];
  const screen = document.querySelector('.record__screen').getBoundingClientRect();
  const buttons = [...controls.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const found = [];
  if (buttons.some((b) => hit(b, screen))) found.push('the clip controls cover the app');
  const range = document.createRange();
  range.selectNodeContents(document.querySelector('.compat'));
  const text = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  if (buttons.some((b) => text.some((t) => hit(b, t)))) found.push('the clip controls touch the notice');
  if (buttons.some((b) => b.right > innerWidth || b.bottom > innerHeight)) found.push('the clip controls run off the screen');
  // On a wide screen (L25): the controls and the notice on one left edge, and 28 design pixels or more between the
  // controls and the notice (L24 measured ~8). The notice's box is its first line's top.
  const narrow = matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px), (orientation: landscape) and (max-height: 500px)').matches;
  if (!narrow) {
    const u = Math.min(innerWidth, 1.6 * innerHeight) / 1440;
    const notice = document.querySelector('.compat').getBoundingClientRect();
    const left = Math.min(...buttons.map((b) => b.left));
    const gap = (notice.top - Math.max(...buttons.map((b) => b.bottom))) / u;
    found.push(`info: controls left ${left.toFixed(1)}, notice left ${notice.left.toFixed(1)}, gap ${gap.toFixed(1)} design px`);
    if (Math.abs(left - notice.left) > 1.5) found.push(`the controls (x ${left.toFixed(1)}) and the notice (x ${notice.left.toFixed(1)}) on two edges`);
    if (gap < 28) found.push(`only ${gap.toFixed(1)} design px between the controls and the notice`);
    if (notice.bottom > innerHeight + 1) found.push('the notice runs past the foot of the screen');
    // Pulled out (L27): the stage (app, controls, notice) not held to the left with empty paper on its right, as it
    // was in a laptop's 1366 x 657. The paper right of it at most 10% (and 4px) wider than the paper left of it, from
    // the jacket's edge; where the drawing fills the paper (1440 x 900, 1024 x 768) the right is the narrower.
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const paper = document.querySelector('.cover-wrap').getBoundingClientRect().right;
      const app = screen;
      const right = Math.max(app.right, notice.right, ...buttons.map((b) => b.right));
      const gapL = app.left - paper;
      const gapR = innerWidth - right;
      found.push(`info: paper left of the stage ${gapL.toFixed(0)}, right of it ${gapR.toFixed(0)}`);
      if (gapR > gapL * 1.1 + 4) found.push(`the stage is held left: ${gapL.toFixed(0)}px of paper on its left, ${gapR.toFixed(0)}px on its right`);
    }
  }
  return found;
};

// No --disable-accelerated-video-decode: forcing software decoding here is what hid the WebM that hardware decoding
// could not play (docs/LANDING.md, the fix after L10b).
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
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
  for (const f of await page.evaluate(controlsClear))
    if (f.startsWith('info: ')) console.log(vp.name, 'pulled out', f.slice(6));
    else problems.push(`${vp.name} pulled out: ${f}`);

  // The sound: off at first; one press turns it on while the clip keeps playing; a second press turns it off.
  const soundState = () =>
    page.evaluate(() => {
      const v = document.querySelector('[data-video]');
      const b = document.querySelector('[data-sound]');
      return { muted: v.muted, volume: v.volume, time: v.currentTime, duration: v.duration, paused: v.paused, aria: b.getAttribute('aria-pressed'), on: b.classList.contains('is-on'), label: b.textContent.trim() };
    });
  const before = await soundState();
  await page.click('[data-sound]');
  const pressed = await soundState();
  // (Chrome starts the clip's audio output on the press, which holds the picture a moment, ~0.4 s here)
  await page.waitForTimeout(2500);
  const later = await soundState();
  const ran = (later.time - pressed.time + later.duration) % later.duration;
  await page.screenshot({ path: join(out, `${vp.name}-sound.png`) });
  await page.click('[data-sound]');
  const off = await soundState();
  console.log(vp.name, 'sound', JSON.stringify({ before, pressed, later, off }));
  // One model for the button: the label says what it will do; no aria-pressed beside it (L16).
  if ([before, pressed, off].some((s) => s.aria !== null)) problems.push(`${vp.name}: the sound button has aria-pressed`);
  if (!before.muted || before.on) problems.push(`${vp.name}: the clip did not start muted`);
  if (pressed.muted || !(pressed.volume > 0) || !pressed.on || pressed.label === before.label)
    problems.push(`${vp.name}: the sound button did not turn the sound on`);
  if (later.paused || !(ran > 0.8) || later.muted) problems.push(`${vp.name}: the clip did not play on with its sound`);
  if (!off.muted || off.on || off.label !== before.label) problems.push(`${vp.name}: the second press did not turn the sound off`);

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
  // (On a narrow screen with reduced motion the app and its controls come below the first screen, by design.)
  for (const f of await rpage.evaluate(controlsClear))
    if (f.startsWith('info: ')) console.log(vp.name, 'reduced', f.slice(6));
    else if (!f.includes('off the screen') || vp.width > 1000) problems.push(`${vp.name} reduced: ${f}`);
  // With reduced motion nothing plays by itself, and turning the sound on does not start the clip either
  await rpage.click('[data-sound]');
  await rpage.waitForTimeout(600);
  const still = await rpage.evaluate(() => {
    const v = document.querySelector('[data-video]');
    return { paused: v.paused, time: v.currentTime, muted: v.muted };
  });
  if (!still.paused || still.time > 0 || still.muted) problems.push(`${vp.name}: with reduced motion, ${JSON.stringify(still)}`);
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
