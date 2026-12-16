// The back of the jacket as built (docs/LANDING.md, task L44): what moves by itself stops, what follows the scroll
// follows it, and the printed letters keep their room. The dev server does not show these: the build's minifier once
// wrote the scroll timelines into the `animation` shorthand, which the browser drops with the whole rule.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-motion.mjs [base url] [locale,locale,...]
// 1. WCAG 2.2.2: no endless CSS animation on the home page, and the obi starts when it comes into view and lies still
//    5 seconds later, with a mouse and on a touch screen; with reduced motion it never moves.
// 2. The liner notes go from cobalt to ink, and the record slides out and turns, with the scroll (English; with reduced
//    motion the notes are plain ink).
// 3. From 320 to 1920 px wide, in every language: the letters A, B and C clear of their lists.
// Exits 1 if anything fails.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let total = 0;
const report = (stem, found) => {
  total += found.length;
  console.log(`${stem}: ${found.length ? `${found.length} problem(s)` : 'ok'}`);
  for (const f of found) console.log(`  ${f}`);
};
const open = async (path, options) => {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return page;
};
// Puts an element's top at a share of the screen's height.
const bring = (page, selector, at) =>
  page.evaluate(
    ([s, a]) => {
      const top = document.querySelector(s).getBoundingClientRect().top + scrollY;
      scrollTo({ top: top - innerHeight * a, behavior: 'instant' });
    },
    [selector, at],
  );

const SCREENS = [
  { name: '1440', viewport: { width: 1440, height: 900 } },
  { name: '390 touch', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

for (const { name, ...screen } of SCREENS) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const still = reducedMotion === 'reduce';
    const page = await open('/', { ...screen, reducedMotion });
    const found = [];
    const x = () => page.evaluate(() => document.querySelector('.obi__track').getBoundingClientRect().left);

    // 1. The obi.
    const before = await x();
    await page.waitForTimeout(600);
    if (Math.abs((await x()) - before) > 0.5) found.push('the obi moves before it is in view');
    await bring(page, '.obi', 0.5);
    await page.waitForTimeout(900);
    const early = await x();
    if (still ? Math.abs(early - before) > 0.5 : before - early < 20) found.push(`the obi ${still ? 'moves with reduced motion' : 'does not start'} (${Math.round(before - early)}px)`);
    await page.waitForTimeout(4100);
    const rest = await x();
    await page.waitForTimeout(1500);
    if (Math.abs((await x()) - rest) > 0.1) found.push('the obi still moves 5 seconds after it comes into view');
    const covered = await page.evaluate(() => document.querySelector('.obi__track').getBoundingClientRect().right >= innerWidth);
    if (!covered) found.push('the obi at rest does not reach the right edge');
    const endless = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.timeline instanceof DocumentTimeline && a.effect.getComputedTiming().activeDuration > 5000)
        .map((a) => `${a.animationName ?? 'animation'} on .${a.effect.target?.classList[0]}`),
    );
    for (const e of endless) found.push(`runs for more than 5 seconds: ${e}`);

    // 2. The ink and the record.
    const ink = () => page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.notes__body .ink'));
      return { sweep: parseFloat(s.backgroundPositionX), clip: s.backgroundClip, color: s.color };
    });
    await bring(page, '.notes__body .ink', 0.97);
    await page.waitForTimeout(500);
    const low = await ink();
    await bring(page, '.notes__body .ink', 0.1);
    await page.waitForTimeout(500);
    const high = await ink();
    if (still) {
      if (high.clip === 'text' || high.color === 'rgba(0, 0, 0, 0)') found.push('reduced motion: the notes are not in plain ink');
    } else if (!(low.sweep > 90) || high.sweep !== 0) {
      found.push(`the notes' ink does not follow the scroll (${low.sweep}% low on the screen, ${high.sweep}% at the top; about 100% to 0% expected)`);
    }
    const disc = () => page.evaluate(() => {
      const y = getComputedStyle(document.querySelector('.disc')).translate.split(' ')[1];
      return { y: parseFloat(y), turn: parseFloat(getComputedStyle(document.querySelector('.disc__label')).rotate) };
    });
    await bring(page, '.jacket-back', 0.99);
    await page.waitForTimeout(500);
    const hidden = await disc();
    await bring(page, '.jacket-back', 0.2);
    await page.waitForTimeout(500);
    const shown = await disc();
    const moved = hidden.y - shown.y > 20 && shown.turn > hidden.turn;
    if (moved === still) found.push(`the record ${still ? 'moves with reduced motion' : 'neither slides out nor turns'} (${JSON.stringify([hidden, shown])})`);

    report(`en ${name}${still ? ' reduced' : ''}`, found);
    await page.context().close();
  }
}

// 3. The letters: the glyph against the top of its list. Its foot is below the baseline by what the font says
// (measured on a canvas), not at the foot of the line box.
const letters = () => {
  const found = [];
  const ctx = document.createElement('canvas').getContext('2d');
  for (const side of document.querySelectorAll('.side')) {
    const el = side.querySelector('.side__letter');
    const list = side.querySelector('.tracks').getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const m = ctx.measureText(el.textContent);
    // The baseline, from the line box: the font's ascent and descent centred in it.
    const baseline = box.top + (box.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    const bottom = baseline + m.actualBoundingBoxDescent;
    if (bottom + 2 > list.top && box.left < list.right) {
      found.push(`the letter ${el.textContent} runs ${Math.round(bottom - list.top)}px into its list`);
    }
  }
  return found;
};
for (const l of locales) {
  const page = await open(l === 'en' ? '/' : `/${l}/`, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  for (const width of [1920, 1440, 1366, 1280, 1180, 1024, 912, 861, 860, 820, 768, 680, 561, 430, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    const found = await page.evaluate(letters);
    if (found.length) report(`${l} ${width}`, found);
  }
  console.log(`${l}: letters measured`);
  await page.context().close();
}
await browser.close();
console.log(total ? `${total} problem(s)` : 'all ok');
process.exit(total ? 1 : 0);
