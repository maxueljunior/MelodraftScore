// Item 2i3 of docs/PARIDADE.md: the Home page's Learn section, against the real app (keys/learn-real.ps1).
//
// On the web, in real Chrome at 1600×1000, a fresh profile per case:
//   learn    Learn in the Home menu: "Get started", the videos of the playlist the app downloads (through the site:
//            learn/started_playlist.json, which serve.mjs fetches from Muse Group's bucket, as the real app does), each
//            with its thumbnail from YouTube (the first compared with the real app's, scaled to the same size); the
//            pointer on the first video; a search ("fret") leaves one video, as in the real app; the search cleared
//            brings the others back; the Classes tab: the instructor's picture (compared with the real app's) and the
//            button; the Scores section again
//   open     a click on a video opens its YouTube address in a new tab, and the Classes button the course's address
//            (both are asked for and not loaded: the test stops them)
//   offline  the playlist can't be had (the site's answer stopped): "Sorry, we are unable to load these videos right
//            now" and no video, as the tag's Playlist.qml shows it; the Classes tab works
//   tablet   the iPad upright (touch): Learn in the menu (icons only), the videos, a tap on one opens it
// Usage: node tools/engine-probe/keys/learn-check.mjs <outDir> [real screenshots dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091 (with its learn/ answer, learnproxy.mjs).
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/learn-check');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['learn', 'open', 'offline', 'tablet'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore): the Home menu's items (Learn is the third on the web since item 2i4:
// MuseSounds is not there), the search, the Classes tab, the first four thumbnails (256×144, one row), the
// instructor's picture (inside its round frame), the Classes button, and where Playlist.qml writes its error
const DESKTOP = JSON.parse(process.env.LEARN_PLACES ?? 'null') ?? {
  scoresMenu: [95, 211],
  learnMenu: [95, 299],
  search: [1443, 174],
  classesTab: [448, 255],
  thumbs: [[307, 308, 256, 144], [613, 308, 256, 144], [919, 308, 256, 144], [1225, 308, 256, 144]],
  avatar: [351, 352, 104, 104],
  classesButton: [449, 760],
  errorText: [700, 505, 460, 70],
};
const TABLET = JSON.parse(process.env.LEARN_TABLET_PLACES ?? 'null') ?? { learnMenu: [57, 435], thumb: [184, 446, 384, 216] };
// The real app (maximized, 125 %), from learn-real.ps1's screenshots: the first four thumbnails (320×180), the picture
const R = JSON.parse(process.env.LEARN_REAL_PLACES ?? 'null') ?? {
  thumbs: [[393, 349, 320, 180], [775, 349, 320, 180], [1158, 349, 320, 180], [1540, 349, 320, 180]],
  avatar: [448, 404, 130, 130],
};
let P = DESKTOP;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();

// Pixels of a rectangle of a screenshot, as [r, g, b] each
async function region(png, [x, y, w, h]) {
  return decoder.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(x, y, w, h).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]);
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h });
}
// A rectangle scaled to 64×36 (a thumbnail's 16:9) and to gray, to compare the two apps (the real one at 125 %)
async function gray(png, [x, y, w, h]) {
  return decoder.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]));
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h });
}
const meanDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
// Colour (a picture), not the page's grays and the text's ink: a channel well apart from the others
const colourful = (px) => px.filter(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) > 40).length;
const ink = (px) => px.filter(([r, g, b]) => r + g + b < 300).length;
const hasPicture = async (png, rect) => {
  const px = await region(png, rect);
  return colourful(px) > px.length * 0.05 || ink(px) > px.length * 0.2;
};

async function open(name, { device = null } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    ...(device === 'ipad' ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1600, height: 1000 } }),
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  // A new tab the app opens (a video, the course) is recorded and not loaded
  const opened = [];
  await context.route(/youtube\.com|masteringmusescore\.com/, (route) => {
    opened.push(route.request().url());
    return route.abort();
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    log.push(`[pageerror] ${e.message}\n${e.stack ?? ''}`);
  });
  page.on('console', (m) => log.push(m.text()));
  const dir = join(outDir, name);
  const t = {
    page, errors, log, context, dir, device, opened,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async shot(shot) {
      const file = join(dir, `${shot}.png`);
      await page.screenshot({ path: file, scale: 'css' });
      return readFileSync(file);
    },
    async click([x, y], wait = 700) {
      if (device === 'ipad') {
        await page.touchscreen.tap(x, y);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async move([x, y], wait = 700) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(wait);
    },
    playlistLog: () => log.filter((l) => l.startsWith('[js] learn playlist')),
    close: () => {
      writeFileSync(join(dir, 'console.txt'), log.join('\n'));
      return context.close();
    },
  };
  return t;
}

const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f)) : null);

for (const name of cases) {
  console.log(`--- ${name}`);
  const device = name === 'tablet' ? 'ipad' : null;
  P = device === 'ipad' ? { ...DESKTOP, ...TABLET } : DESKTOP;
  const t = await open(name, { device });
  if (name === 'offline') {
    await t.page.route('**/learn/*.json', (route) => route.abort());
  }
  await t.load();

  if (explore) {
    await t.shot('00-home');
    await t.click(P.learnMenu, 6000);
    await t.shot('01-learn');
    await t.move([300, 400], 900);
    await t.shot('02-hover');
    await t.click(P.classesTab, 1500);
    await t.shot('03-classes');
    await t.page.mouse.wheel(0, 1200);
    await t.page.waitForTimeout(1200);
    await t.shot('04-classes-end');
    console.log(t.playlistLog().join('\n'));
    await t.close();
    continue;
  }

  // Learn in the Home menu, and the videos once the playlist has come (the log of the page says when)
  const showLearn = async () => {
    await t.click(P.learnMenu, 1000);
    for (let i = 0; i < 40 && !t.playlistLog().some((l) => /started_playlist/.test(l)); i++) await t.page.waitForTimeout(500);
    await t.page.waitForTimeout(3000); // the thumbnails, from YouTube
  };

  if (name === 'learn') {
    const home = await t.shot('00-home');
    check('learn: the app starts on the Home page, Scores (no video there)', !(await hasPicture(home, P.thumbs[0])));
    await showLearn();
    const learn = await t.shot('01-learn');
    const loaded = t.playlistLog();
    check('learn: the app asks for the playlists of learn.cfg, and the page gets them through the site',
      loaded.some((l) => /started_playlist\.json: \d+ bytes/.test(l)) && loaded.some((l) => /advanced_playlist\.json: \d+ bytes/.test(l)), loaded.join(' | '));
    const shown = [];
    for (const rect of P.thumbs) shown.push(await hasPicture(learn, rect));
    check('learn: "Get started" shows the videos, each with its thumbnail (from YouTube)', shown.every(Boolean), JSON.stringify(shown));
    const real = realShot('learn', '01-learn.png');
    if (real) {
      const diffs = [];
      for (let i = 0; i < P.thumbs.length; i++) diffs.push(meanDiff(await gray(learn, P.thumbs[i]), await gray(real, R.thumbs[i])).toFixed(1));
      check('learn: the first videos are the real app\'s, in its order (each thumbnail compared, in gray)', diffs.every((d) => Number(d) < 14), `mean gray difference ${diffs.join(', ')} of 255`);
    }
    await t.move([P.thumbs[0][0] + 100, P.thumbs[0][1] + 60], 900);
    const hover = await t.shot('02-hover');
    const before = await gray(learn, P.thumbs[0]);
    const after = await gray(hover, P.thumbs[0]);
    check('learn: the pointer on a video makes its thumbnail clearer (opacity 0.9 to 1, as the tag\'s PlaylistItem)', meanDiff(before, after) > 0.3, `mean change ${meanDiff(before, after).toFixed(2)}`);
    await t.click(P.search, 500);
    await t.page.keyboard.type('fret');
    await t.page.waitForTimeout(1500);
    const search = await t.shot('03-search');
    const left = [];
    for (const rect of P.thumbs) left.push(await hasPicture(search, rect));
    check('learn: the search "fret" leaves one video (Fretboard diagrams), as in the real app', left[0] && !left.slice(1).some(Boolean), JSON.stringify(left));
    const realSearch = realShot('learn', '03-search.png');
    if (realSearch) {
      const d = meanDiff(await gray(search, P.thumbs[0]), await gray(realSearch, R.thumbs[0]));
      const realLeft = [];
      for (const rect of R.thumbs) realLeft.push(await hasPicture(realSearch, rect));
      check('learn: (the real app leaves the same one)', d < 14 && realLeft[0] && !realLeft.slice(1).some(Boolean), `${d.toFixed(1)}, ${JSON.stringify(realLeft)}`);
    }
    await t.page.keyboard.press('Control+A');
    await t.page.keyboard.press('Backspace');
    await t.page.waitForTimeout(1500);
    const cleared = await t.shot('04-cleared');
    const back = [];
    for (const rect of P.thumbs) back.push(await hasPicture(cleared, rect));
    check('learn: the search cleared brings the videos back', back.every(Boolean), JSON.stringify(back));
    // The list changing while thumbnails are on the way (with Qt Network's own downloads, the app broke here about one
    // time in two: "memory access out of bounds"; the thumbnails now come through the page, learnpagemodel.cpp)
    for (const [i, word] of ['f', 'm', '4', 'fret', 's', 'x', 'g', 'fr', 'o', 'e', 'a', 'mu'].entries()) {
      await t.page.keyboard.type(word);
      await t.page.waitForTimeout(80 + (i * 37) % 300);
      await t.page.keyboard.press('Control+A');
      await t.page.keyboard.press('Backspace');
      await t.page.waitForTimeout((i * 53) % 400);
    }
    await t.page.waitForTimeout(4000);
    const again = await t.shot('04b-again');
    const backAgain = [];
    for (const rect of P.thumbs) backAgain.push(await hasPicture(again, rect));
    check('learn: twelve quick searches and their clearing leave the page working, with the videos', !t.errors.length && backAgain.every(Boolean), `${t.errors.length} errors, ${JSON.stringify(backAgain)}`);
    await t.click(P.classesTab, 1500);
    const classes = await t.shot('05-classes');
    check('learn: the Classes tab shows the instructor\'s picture, and no video', (await hasPicture(classes, P.avatar)) && !(await hasPicture(classes, P.thumbs[1])));
    const realClasses = realShot('learn', '05-classes.png');
    if (realClasses) {
      const d = meanDiff(await gray(classes, P.avatar), await gray(realClasses, R.avatar));
      check('learn: the picture is the real app\'s', d < 14, `mean gray difference ${d.toFixed(1)} of 255`);
    }
    const button = await region(classes, [P.classesButton[0] - 60, P.classesButton[1] - 8, 120, 16]);
    check('learn: the button "Open Mastering MuseScore" (the accent colour)', button.filter(([r, g, b]) => b > 200 && b - r > 40).length > button.length / 3);
    await t.click(P.scoresMenu, 1500);
    const scores = await t.shot('06-scores');
    check('learn: Scores in the menu shows the Scores section again', !(await hasPicture(scores, P.thumbs[0])) && !(await hasPicture(scores, P.avatar)));
  }

  if (name === 'open') {
    await showLearn();
    await t.shot('01-learn');
    await t.click([P.thumbs[2][0] + 100, P.thumbs[2][1] + 60], 3000);
    check('open: a click on a video opens its YouTube address (in a new tab)', t.opened.some((u) => /^https:\/\/www\.youtube\.com\/watch\?v=/.test(u)), JSON.stringify(t.opened));
    const pages = t.context.pages().length;
    check('open: the app stays in its own tab', pages >= 2 && /Notavia/.test(await t.page.title()), `${pages} tabs, ${await t.page.title()}`);
    await t.page.bringToFront();
    await t.click(P.classesTab, 1500);
    await t.click(P.classesButton, 3000);
    check('open: the Classes button opens the course\'s address', t.opened.some((u) => u.startsWith('https://www.masteringmusescore.com/musescore4')), JSON.stringify(t.opened));
  }

  if (name === 'offline') {
    await showLearn();
    const learn = await t.shot('01-learn');
    check('offline: the page could not get the playlist', t.playlistLog().some((l) => /started_playlist\.json: not loaded/.test(l)), t.playlistLog().join(' | '));
    check('offline: no video', !(await hasPicture(learn, P.thumbs[0])));
    check('offline: the message "Sorry, we are unable to load these videos right now" (its text where the tag puts it)', ink(await region(learn, P.errorText)) > 200, `${ink(await region(learn, P.errorText))} dark`);
    await t.click(P.classesTab, 1500);
    check('offline: the Classes tab still works (its picture is part of the app)', await hasPicture(await t.shot('02-classes'), P.avatar));
  }

  if (name === 'tablet') {
    await showLearn();
    const learn = await t.shot('01-learn');
    check('tablet: a tap on Learn (icons only) shows the videos', await hasPicture(learn, P.thumb), t.playlistLog().join(' | '));
    await t.click([P.thumb[0] + 100, P.thumb[1] + 60], 3000);
    check('tablet: a tap on a video opens its YouTube address', t.opened.some((u) => /^https:\/\/www\.youtube\.com\/watch\?v=/.test(u)), JSON.stringify(t.opened));
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
