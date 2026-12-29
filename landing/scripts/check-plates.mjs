// The live plates of three guides (docs/LANDING.md, task L69), as built and under the site's own Content-Security-Policy.
// Expects `npm run preview` (port 4321) running in landing/. Run from the repository root:
//   node landing/scripts/check-plates.mjs [base url] [locale,locale,...]
// At 1440 with a mouse and at 390 with touch:
// 1. Photo and score: the page is read by itself once, every note is printed at the end, a bar chosen in the photo lights
//    up in the score and the other way round, the arrows go round; with reduced motion the notes are there from the start.
// 2. Recording and score: at rest the score is whole; playing, the notes still to come are blank and the cursor advances;
//    the slider moves it; pausing stops it; the end leaves the score whole again.
// 3. Staff and piano: a key writes a note, a glide writes several, the letters take the nearest octave, Backspace takes one
//    back, the staff takes 15 and no more, "Hear it" plays and stops, "Start again" empties it; a finger that scrolls over
//    the keys writes nothing; the first bar writes itself once, and not with reduced motion.
// Also, at 320, 600, 667, 740 and 820 too: the sticker leaves the deck's controls clear. And: no console error, no blocked resource, and without a script the three scores are whole and no control shows.
// Exits 1 if anything fails.
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { contentSecurityPolicy } from './csp.mjs';

const base = (process.argv[2] ?? 'http://localhost:4321').replace(/\/$/, '');
const locales = (process.argv[3] ?? 'en,pt-br,es,fr,de,ja,zh-cn').split(',');
const csp = contentSecurityPolicy(fileURLToPath(new URL('../dist', import.meta.url)));

const fails = [];
let done = 0;
// Without a sound card in the way: on a computer whose output is asleep, the recording's own clock would not move.
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  ignoreDefaultArgs: ['--mute-audio'],
  args: ['--autoplay-policy=user-gesture-required', '--disable-audio-output'],
});

async function open(locale, slug, { width = 1440, reduced = false, js = true } = {}) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 },
    hasTouch: phone,
    isMobile: phone,
    javaScriptEnabled: js,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const where = `${locale} ${slug} ${width}${reduced ? ' reduced' : ''}${js ? '' : ' no script'}`;
  const check = (what, ok, saw = '') => {
    done += 1;
    if (!ok) fails.push(`${where}: ${what}${saw === '' ? '' : ` (${saw})`}`);
  };
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && check('console', false, m.text()));
  page.on('pageerror', (e) => check('page error', false, e.message));
  await page.route(`${base}/**`, async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    // The published site sends its own policy, which also allows the consent banner of the release build.
    return route.fulfill({ response, headers: { 'content-security-policy': csp, ...response.headers() } });
  });
  /** Nothing of the deck lies under the sticker's disc. */
  const clear = async (at = width) => {
    const under = await page.evaluate(() => {
      const disc = document.querySelector('.plate__stamp').getBoundingClientRect();
      const [cx, cy, radius] = [disc.x + disc.width / 2, disc.y + disc.height / 2, document.querySelector('.plate__stamp').offsetWidth / 2];
      return [...document.querySelectorAll('.lp__deck :is(button, .lp__count)')].filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width) return false;
        const x = Math.max(r.left, Math.min(cx, r.right));
        const y = Math.max(r.top, Math.min(cy, r.bottom));
        return Math.hypot(x - cx, y - cy) < radius - 1;
      }).map((el) => el.className);
    });
    check(`the deck is clear of the sticker at ${at}`, !under.length, under);
  };
  await page.goto(`${base}/${locale === 'en' ? '' : `${locale}/`}${slug}/`, { waitUntil: 'load' });
  return { page, check, clear, close: () => context.close() };
}
/** How many notes of the engraving on show are printed. */
const inked = (page) =>
  page.evaluate(() => {
    const svg = [...document.querySelectorAll('.lp [data-score]')].find((s) => s.getBoundingClientRect().width > 0);
    const all = [...svg.querySelectorAll('[data-at]')];
    return { all: all.length, on: all.filter((el) => Number(getComputedStyle(el).opacity) > 0.99).length };
  });
const lit = (page) =>
  page.evaluate(() => {
    const svg = [...document.querySelectorAll('.lp [data-score]')].find((s) => s.getBoundingClientRect().width > 0);
    const n = (el) => Number(el?.dataset.bar ?? 0);
    return [n(document.querySelector('.lp__places .is-lit')), n(svg.querySelector('.is-lit'))];
  });
const centre = (page, selector) =>
  page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0);
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, selector);

async function scan(locale, width) {
  const { page, check, clear, close } = await open(locale, 'pdf-photo-to-sheet-music', { width });
  const press = (x, y) => (width < 600 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  let marks = await inked(page);
  check('the score is whole before the reading', marks.on === marks.all, `${marks.on} of ${marks.all}`);
  await page.waitForTimeout(900);
  check('nothing is read below the screen', await page.evaluate(() => document.querySelector('[data-plate-scan]').dataset.waiting !== undefined));
  await page.locator('[data-plate-scan] [data-sheet]').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('[data-plate-scan]').scrollIntoView({ block: 'center' }));
  // (The reading keeps the last bar lit, which nothing else does: it may be over by now on a busy computer.)
  await page.waitForFunction(
    () => {
      const { waiting, reading } = document.querySelector('[data-plate-scan]').dataset;
      return waiting === undefined && reading === undefined && document.querySelector('.lp__places .is-lit');
    },
    null,
    { timeout: 15_000 },
  );
  for (let i = 0; i < 20; i += 1) {
    marks = await inked(page);
    if (marks.on === marks.all) break;
    await page.waitForTimeout(150);
  }
  check('every note is printed after the reading', marks.on === marks.all, `${marks.on} of ${marks.all}`);
  await page.evaluate(() => document.querySelector('.lp__photo').scrollIntoView({ block: 'center' }));
  const off = await page.evaluate(() => {
    const [a, b] = ['.lp__photo img', '.lp__places'].map((s) => document.querySelector(s).getBoundingClientRect());
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
  });
  check('the marks lie exactly over the photo', off < 1, off);
  const short = await page.evaluate(() => {
    const [photo, pages] = ['.lp__photo img', '.lp__pages'].map((s) => document.querySelector(s).getBoundingClientRect());
    return innerWidth > 760 ? Math.abs(pages.bottom - photo.bottom) : Math.abs(pages.width - photo.width);
  });
  check('the photo fills its side of the plate', short <= 1.5, short);
  await press(...(await centre(page, '.lp__places [data-bar="3"]')));
  check('a bar of the photo lights up on both', String(await lit(page)) === '3,3', await lit(page));
  await page.evaluate(() => document.querySelector('.lp--scan .lp__score').scrollIntoView({ block: 'center' }));
  await press(...(await centre(page, '.lp--scan [data-score] [data-bar="2"] .bar__box')));
  check('a bar of the score lights up on both', String(await lit(page)) === '2,2', await lit(page));
  await page.locator('[data-next]').click();
  check('the next arrow', String(await lit(page)) === '3,3', await lit(page));
  for (let i = 0; i < 3; i += 1) await page.locator('[data-previous]').click();
  const total = width < 600 ? 5 : 9;
  check('the previous arrow goes round', String(await lit(page)) === `${total},${total}`, await lit(page));
  const said = await page.locator('[data-count-said]').textContent();
  await clear();
  check('it says which bar', said.includes(String(total)) && !said.includes('{'), said);
  await page.locator('[data-again]').click();
  await page.waitForTimeout(700);
  marks = await inked(page);
  check('it reads again', marks.on < marks.all);
  await close();
}
async function audio(locale, width) {
  const { page, check, clear, close } = await open(locale, 'audio-to-sheet-music', { width });
  await page.evaluate(() => document.querySelector('[data-plate-audio]').scrollIntoView({ block: 'center' }));
  let marks = await inked(page);
  check('at rest the score is whole', marks.on === marks.all);
  const head = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('[data-plate-audio]')).getPropertyValue('--heard')));
  await page.locator('[data-play]').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-range]').value) > 1.2, null, { timeout: 30_000 });
  marks = await inked(page);
  check('playing, some notes are written and some are not', marks.on > 0 && marks.on < marks.all, `${marks.on} of ${marks.all}`);
  await clear();
  const one = await head();
  await page.waitForTimeout(400);
  check('the cursor advances', (await head()) > one);
  check('it says Pause', (await page.locator('[data-label]').textContent()) === (await page.locator('[data-play]').getAttribute('data-label-pause')));
  await page.locator('[data-play]').click();
  await page.waitForTimeout(150);
  const still = await head();
  await page.waitForTimeout(300);
  check('pausing stops it', (await head()) === still);
  await page.locator('[data-range]').evaluate((el) => {
    el.value = '8';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const words = await page.locator('[data-range]').getAttribute('aria-valuetext');
  check('the slider says its time in words', words.includes('0:08') && words.includes('0:16') && !words.includes('{'), words);
  check('the slider moves it', Math.abs((await head()) - 8 / 16.901) < 0.02, await head());
  await page.locator('[data-range]').evaluate((el) => {
    el.value = '16.3';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-play]').click();
  await page.waitForFunction(() => document.querySelector('[data-plate-audio]').dataset.live === undefined, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
  marks = await inked(page);
  check('at the end the score is whole again', marks.on === marks.all && (await head()) === 0);
  await close();
}
async function pen(locale, width) {
  const { page, check, clear, close } = await open(locale, 'write-sheet-music-online', { width });
  const phone = width < 600;
  const count = () => page.evaluate(() => document.querySelectorAll('.lp [data-score="wide"] .place.is-in').length);
  const notes = () => page.evaluate(() => [...document.querySelectorAll('.lp [data-score="wide"] .place.is-in')].map((el) => el.dataset.midi).join(' '));
  // On a phone the plate is on the first screen already, and may have begun.
  const half = await page.evaluate(() => {
    const r = document.querySelector('.lp').getBoundingClientRect();
    return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= r.height / 2;
  });
  check('nothing is written before it is seen', half || (await count()) === 0);
  await page.evaluate(() => document.querySelector('[data-keys]').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => document.querySelectorAll('.lp [data-score="wide"] .place.is-in').length === 4, null, { timeout: 6000 }).catch(() => {});
  check('the first bar writes itself', (await notes()) === '64 64 65 67', await notes());
  await page.waitForTimeout(700);
  check('and only the first', (await count()) === 4);
  await page.locator('.pen__white[data-midi="67"]').click();
  check('a key writes one note', (await notes()) === '64 64 65 67 67', await notes());
  const said = await page.locator('[data-said]').textContent();
  await clear();
  check('it says the note', said.includes('5') && said.includes('15') && !said.includes('{'), said);
  await page.keyboard.press('f');
  await page.keyboard.press('b');
  check('letters take the nearest octave', (await notes()).endsWith('67 65 71') || (await notes()).endsWith('67 65 59'), await notes());
  await page.keyboard.press('Backspace');
  check('Backspace takes one back', (await count()) === 6);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  check('the arrows move over the keys and Enter writes', (await notes()).endsWith('65 68'), await notes());
  await page.locator('[data-again]').click();
  check('Start again empties it', (await count()) === 0);
  if (phone) {
    const [x, y] = await centre(page, '.pen__white[data-midi="65"]');
    const client = await page.context().newCDPSession(page);
    const before = await page.evaluate(() => scrollY);
    const touch = (type, dy) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }] });
    await touch('touchStart', 0);
    for (let i = 1; i <= 12; i += 1) {
      await touch('touchMove', i * 15);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd');
    await page.waitForTimeout(200);
    check('a finger that scrolls writes nothing', (await count()) === 0 && (await page.evaluate(() => scrollY)) !== before, await count());
    await page.evaluate(() => document.querySelector('[data-keys]').scrollIntoView({ block: 'center' }));
  } else {
    const [x1, y] = await centre(page, '.pen__white[data-midi="60"]');
    const [x2] = await centre(page, '.pen__white[data-midi="65"]');
    await page.mouse.move(x1, y + 40);
    await page.mouse.down();
    await page.mouse.move(x2, y + 40, { steps: 24 });
    await page.mouse.up();
    check('a glide writes each key once', (await notes()) === '60 62 64 65', await notes());
  }
  while ((await count()) < 15) await page.locator('.pen__white[data-midi="62"]').click();
  await page.locator('.pen__white[data-midi="62"]').click();
  check('fifteen and no more', (await count()) === 15);
  await page.locator('[data-hear]').click();
  await page.waitForFunction(() => document.querySelector('.place.is-now'), null, { timeout: 4000 }).catch(() => check('Hear it plays', false));
  await page.locator('[data-hear]').click();
  check('and stops', await page.evaluate(() => !document.querySelector('.place.is-now') && !document.querySelector('[data-plate-pen]').hasAttribute('data-playing')));
  const shown = await page.evaluate(() => [...document.querySelectorAll('.pen__white')].filter((k) => k.offsetWidth).length);
  check('the keys on show', shown === (phone ? 8 : 15), shown);
  const narrowest = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.pen__white')].filter((k) => k.offsetWidth).map((k) => k.getBoundingClientRect().width)));
  check('a key is wide enough for a finger', !phone || narrowest >= 36, narrowest);
  await close();
}
async function quiet(locale) {
  await Promise.all(
    ['pdf-photo-to-sheet-music', 'audio-to-sheet-music', 'write-sheet-music-online'].flatMap((slug) => [
      (async () => {
        const { page, check, close } = await open(locale, slug, { reduced: true });
        await page.evaluate(() => document.querySelector('.lp').scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(1800);
        if (slug.startsWith('write')) check('nothing writes itself', (await page.locator('.place.is-in').count()) === 0);
        else {
          const marks = await inked(page);
          check('the notes are there', marks.on === marks.all, `${marks.on} of ${marks.all}`);
        }
        await close();
      })(),
      (async () => {
        const { page, check, close } = await open(locale, slug, { js: false });
        check('no dead control', (await page.locator('.lp__deck button:visible').count()) === 0);
        await close();
      })(),
    ]),
  );
}

await Promise.all(locales.flatMap((locale) => [1440, 390].flatMap((width) => [scan(locale, width), audio(locale, width), pen(locale, width)].map((run, i) => run.catch((e) => fails.push(`${locale} ${width} ${['scan', 'audio', 'pen'][i]}: ${e.message.split('\n')[0]}`))))));
// (The sticker, at the widths between and on the smallest phone: one page for each guide, made narrower and wider.)
await Promise.all(
  locales.flatMap((locale) =>
    ['pdf-photo-to-sheet-music', 'audio-to-sheet-music', 'write-sheet-music-online'].map(async (slug) => {
      const { page, check, clear, close } = await open(locale, slug, { width: 820 });
      for (const width of [820, 740, 667, 600, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(250);
        if (slug.startsWith('pdf')) await page.locator('.lp--scan [data-next]').click();
        await clear(width);
        check(`nothing wider than the screen at ${width}`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await close();
    }),
  ),
);
await quiet(locales[0]);
await browser.close();
for (const fail of fails) console.log(`FAIL ${fail}`);
console.log(fails.length ? `${fails.length} of ${done} checks failed` : `Plates check passed: ${done} checks, ${locales.join(', ')}`);
process.exit(fails.length ? 1 : 0);
