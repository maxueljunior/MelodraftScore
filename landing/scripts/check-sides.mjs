// Every track of Side A and Side B can be read (docs/LANDING.md, task L42): while the page scrolls, each one is at some
// point whole on the screen with nothing over it. The sides stack (each stops near the top and the next slides over
// it), and on a tablet on its side they were taller than the screen: the last tracks went from under the fold to under
// the next side. Also checks that the stacking is still there where both sides do fit (2560 x 1440).
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-sides.mjs [base url] [locale,locale,...]
// Exits 1 with the tracks that never show.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4321';
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const SIZES = [
  [861, 760],
  [1024, 768],
  [1093, 800],
  [1112, 834],
  [1180, 820],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [1024, 1366],
  [2560, 1440],
  [820, 1180],
  [390, 844],
];

// Scrolls the sides through the screen and returns the tracks never whole and uncovered, and whether the sides stack.
const sweep = async () => {
  const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const tracks = [...document.querySelectorAll('.side--a .track, .side--b .track')];
  const seen = new Set();
  const sides = document.querySelector('.sides').getBoundingClientRect();
  const from = Math.max(0, sides.top + scrollY - innerHeight);
  const to = sides.bottom + scrollY;
  const shown = (track) => {
    // Its words, by their glyphs, inside the screen; and at both ends of every line, the track itself on top.
    for (const part of track.querySelectorAll('.track__title, .track__detail')) {
      const range = document.createRange();
      range.selectNodeContents(part);
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        if (r.top < 0 || r.bottom > innerHeight) return false;
        for (const x of [r.left + 2, r.right - 2])
          for (const y of [r.top + 2, r.bottom - 2]) {
            const hit = document.elementFromPoint(x, y);
            if (!hit || !track.contains(hit)) return false;
          }
      }
    }
    return true;
  };
  for (let y = from; y <= to && seen.size < tracks.length; y += 24) {
    scrollTo({ top: y, behavior: 'instant' });
    await frame();
    for (const track of tracks) if (!seen.has(track) && shown(track)) seen.add(track);
  }
  return {
    count: tracks.length,
    missing: tracks.filter((track) => !seen.has(track)).map((track) => track.querySelector('.track__no').textContent.replace(/\s+/g, '')),
    stacks: getComputedStyle(document.querySelector('.side--a')).position === 'sticky',
    heights: ['a', 'b'].map((s) => document.querySelector(`.side--${s}`).offsetHeight),
  };
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
for (const [width, height] of SIZES) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  for (const l of locales) {
    await page.goto(base + (l === 'en' ? '/' : `/${l}/`), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const { count, missing, stacks, heights } = await page.evaluate(sweep);
    const stem = `${l} ${width} x ${height}`;
    console.log(`${stem}: ${count} tracks, sides ${heights.join(' and ')} px, ${stacks ? 'stacked' : 'in the flow'}, ${missing.length ? `never whole: ${missing.join(' ')}` : 'ok'}`);
    if (count < 14) problems.push(`${stem}: only ${count} tracks found`);
    if (missing.length) problems.push(`${stem}: never whole on the screen: ${missing.join(' ')}`);
    if (width === 2560 && !stacks) problems.push(`${stem}: the sides do not stack, though they fit`);
  }
  await context.close();
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'every track of Sides A and B can be read');
process.exit(problems.length ? 1 : 0);
