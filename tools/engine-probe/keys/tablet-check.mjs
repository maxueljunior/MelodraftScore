// Item 4a: the tablet's criterion (docs/PARIDADE.md, item 4). The musician's flow of item 5 done with a finger
// only (taps, and text as an on-screen keyboard sends it; no physical keyboard, no mouse) on the iPad of item 6
// (820×1180 at 2×, Chrome's touch emulation, touch events through DevTools), upright and on its side: the New
// score dialog (an instrument, a key signature, title, composer, the tempo marking), notes by the touch bar,
// a dynamic from the palette drawer, a lyric by Add > Text > Lyrics (a submenu, by a tap), playback, and
// File > Save; the saved score must have all of it. Also the sizes of the touch targets (at least 44 px), what
// a finger can't reach (a submenu or a popup past the page's edge, a dialog narrower than its content), the
// part of the screen left to the score, and the on-screen keyboard (a focused text field when typing).
// Keeps screenshots and the saved scores in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/tablet-check.mjs <outDir> [device ...]
//        node tools/engine-probe/keys/tablet-check.mjs <outDir> explore <device>   (screenshots only)
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/tablet-check');
mkdirSync(outDir, { recursive: true });
const BASE = 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places in CSS pixels, read from the screenshots of each screen at the tablet's scale (1.5). The New score
// dialog wants 1024 px and is narrower on both (item 4a: its content moves sideways under a finger), so its
// places depend on how far it was moved: "start" (all the way right) or "end" (all the way left).
const DEVICES = {
  // iPad (10th generation) upright: 547 × 757 for the app at 1.5
  ipad: {
    viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2,
    file: [25, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    // The dialog: a free strip to move it by (under the lists and fields, over the buttons)
    panY: 1010, panFrom: 700, panTo: 100,
    flute: [426, 456], addArrowAtEnd: [84, 639], chosenAtEnd: [150, 395, 320, 428], nextAtEnd: [451, 1044], doneAtEnd: [667, 1044],
    // Page 2 opens moved as page 1 was (the end)
    page2AtEnd: [['tap', 399, 626], ['ime', 'Notavia'], ['tap', 210, 418], ['check', 'tempo popup'], ['tap', 81, 581], ['tap', 600, 240]],
    page2AtStart: [['tap', 233, 418], ['check', 'key popup'], ['tap', 367, 700], ['tap', 300, 240], ['tap', 420, 626], ['focus', 'title'], ['ime', 'Tablet test']],
    firstRest: [205, 448], pencil: [31, 180], quarter: [364, 180],
    barY: 1107, barKeys: { C: 39, D: 97, E: 155, F: 213, Esc: 714, Undo: 783 },
    firstNote: [186, 451], drawer: [80, 291], dynamics: [104, 635], mf: [395, 680], outside: [650, 700],
    lyrics: [['tap', 44, 1006]],
    // The top row (Parts, Mixer, playback) scrolls sideways upright (item 2f3): the play button is past the edge
    play: [['swipe', 700, 112, 200, 112], ['tap', 404, 112]], playButton: [404, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [20, 1107],
  },
  // iPad on its side: 787 × 503
  'ipad-land': {
    viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2,
    file: [25, 66], fileNew: [90, 119], fileSave: [90, 312], add: [208, 66], addText: [218, 361],
    panY: 705, panFrom: 900, panTo: 200,
    flute: [426, 375], addArrowAtEnd: [444, 449], chosenAtEnd: [510, 315, 700, 348], nextAtEnd: [811, 743], doneAtEnd: [1028, 743],
    page2AtEnd: [],
    page2AtStart: [['tap', 233, 337], ['check', 'key popup'], ['tap', 426, 540], ['tap', 300, 152], ['tap', 420, 539], ['focus', 'title'], ['ime', 'Tablet test'],
      ['tap', 980, 539], ['ime', 'Notavia'], ['tap', 980, 337], ['check', 'tempo popup'], ['tap', 596, 506], ['tap', 300, 152]],
    firstRest: [356, 448], pencil: [31, 180], quarter: [364, 180],
    barY: 747, barKeys: { C: 209, D: 268, E: 328, F: 388, Esc: 901, Undo: 970 },
    firstNote: [337, 451], drawer: [80, 291], dynamics: [104, 635], mf: [395, 579], outside: [900, 500],
    // On its side the Text submenu is taller than the screen: a finger scrolls it to Lyrics
    lyrics: [['swipe', 770, 600, 770, 250], ['tap', 611, 646]],
    play: [['tap', 861, 112]], playButton: [861, 112],
    menuItem: [480, 361], durationButton: [345, 165], barKey: [190, 747],
  },
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

async function session(name) {
  const d = DEVICES[name];
  const context = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const size = d.viewport;
  const s = {
    page, errors, log, d,
    async open() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 900) {
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(60);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async dtap([x, y], wait = 900) {
      for (let i = 0; i < 2; i++) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(50);
        await touch('touchEnd', []);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(wait);
    },
    async swipe([x1, y1], [x2, y2], wait = 900) {
      await touch('touchStart', [[x1, y1]]);
      for (let i = 1; i <= 16; i++) {
        await touch('touchMove', [[x1 + ((x2 - x1) * i) / 16, y1 + ((y2 - y1) * i) / 16]]);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    // Text as an on-screen keyboard sends it: input events on the focused element, no key presses
    async ime(text, wait = 500) {
      await cdp.send('Input.insertText', { text });
      await page.waitForTimeout(wait);
    },
    // What has the focus inside Qt's shadow root: a text field (inputmode "text") brings up the on-screen keyboard
    focus: () => page.evaluate(() => {
      let e = document.activeElement;
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      return e ? `${e.tagName}.${e.className} inputmode=${e.inputMode ?? ''}` : 'none';
    }),
    // Qt's windows on the page: [x, y, width, height, title]
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            const title = e.parentElement?.querySelector(':scope > .title-bar .window-name')?.textContent ?? '';
            found.push([Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), title]);
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    async shot(file) {
      const png = await page.screenshot({ path: join(outDir, `${name}-${file}.png`), scale: 'css' });
      const data = await page.evaluate(async ({ src, width, height }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return Array.from(g.getImageData(0, 0, width, height).data);
      }, { src: `data:image/png;base64,${png.toString('base64')}`, ...size });
      return { width: size.width, height: size.height, data };
    },
    close: () => context.close(),
  };
  return s;
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const isDark = ([r, g, b]) => (r + g + b) / 3 < 110;
function dark(img, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (isDark(px(img, x, y))) n++;
  return n;
}
// The run of pixels of the same colour as (x, y), along a row or a column: a button's size
function runLength(img, [x, y], vertical) {
  const c = px(img, x, y);
  const same = (p) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 12;
  let a = 0;
  let b = 0;
  while (same(vertical ? px(img, x, y - a - 1) : px(img, x - a - 1, y))) a++;
  while (same(vertical ? px(img, x, y + b + 1) : px(img, x + b + 1, y))) b++;
  return a + b + 1;
}

function scoreFiles(path) {
  const files = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) if (file.endsWith('.mscx')) files[file] = strFromU8(data);
  return files;
}

async function explore(name) {
  const s = await session(name);
  await s.open();
  await s.shot('explore-start');
  console.log(JSON.stringify(await s.windows()));
  await s.close();
}

if (process.argv[3] === 'explore') {
  await explore(process.argv[4] ?? 'ipad');
  await browser.close();
  process.exit(0);
}

const blue = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
    const [r, g, b] = px(img, x, y);
    if (b > r + 50 && b > 150) n++;
  }
  return n;
};
// A popup's window has a margin of up to 16 px around its content (the shadow, the arrow), which may be past the edge
const offPage = (windows, width) => windows.filter(([x, , w]) => x < -16 || x + w > width + 16);
// A popup wider than the page (the key signatures upright, item 4a) starts at the page's left edge; what doesn't fit is at the right
const startsInside = (windows) => windows.every(([x]) => x >= -16);

async function flow(name) {
  const s = await session(name);
  const { d } = s;
  const W = d.viewport.width;
  const label = (text) => `${name}: ${text}`;
  const run = async (steps) => {
    for (const [kind, ...a] of steps) {
      if (kind === 'tap') await s.tap(a);
      else if (kind === 'ime') await s.ime(a[0]);
      else if (kind === 'swipe') await s.swipe([a[0], a[1]], [a[2], a[3]]);
      else if (kind === 'focus') {
        const f = await s.focus();
        check(label(`typing the ${a[0]}, the focus is on a text field (what brings up the on-screen keyboard)`), /^INPUT\..*inputmode=text/.test(f), f);
      } else if (kind === 'check') {
        const w = await s.windows();
        const wide = w.length >= 3 && w.at(-1)[2] > W;
        check(label(wide ? `the ${a[0]}, wider than the page, starts at its left edge (cut at the right)` : `the ${a[0]} is inside the page`),
          w.length >= 3 && (wide ? startsInside(w) : offPage(w, W).length === 0), JSON.stringify(w));
      }
    }
  };
  // The dialog moved all the way to one side: two swipes, as one may stop short
  const pan = async (toEnd) => {
    for (let i = 0; i < 2; i++) {
      await s.swipe(toEnd ? [d.panFrom, d.panY] : [d.panTo, d.panY], toEnd ? [d.panTo, d.panY] : [d.panFrom, d.panY], 600);
    }
  };

  await s.open();
  check(label('the interface is drawn at 1.5'), s.log.includes('[js] interface scale: 1.5'));
  const bar = await s.page.evaluate(() => [...document.querySelectorAll('#bar button')].filter((b) => b.offsetParent).map((b) => b.offsetHeight));
  check(label("the page bar's buttons are 44 px high"), bar.length > 0 && bar.every((h) => h >= 44), bar.join(', '));
  const start = await s.shot('01-start');
  const keyH = runLength(start, d.barKey, true);
  check(label('the touch bar is on one row, its keys 44 px or more high'), dark(start, [0, d.barY - 10, W / 3, d.barY + 10]) > 100 && dark(start, [d.barKeys.Undo - 20, d.barY - 10, d.barKeys.Undo + 20, d.barY + 10]) > 20 && keyH >= 44,
    `key ${keyH} px`);

  // 1. File > New: the New score dialog
  await s.tap(d.file);
  const menu = await s.shot('02-file-menu');
  await s.tap(d.fileNew, 2500);
  let w = await s.windows();
  check(label('File > New, by taps, opens the New score dialog'), w.some((x) => x[4] === 'New score'), JSON.stringify(w));
  await s.tap(d.flute, 600);
  await pan(true);
  await s.tap(d.addArrowAtEnd, 900);
  const chosen = await s.shot('03-instrument-added');
  check(label('the dialog, narrower than its content, moves sideways under a finger: the Add button and "Your score" with the Flute'),
    dark(chosen, d.chosenAtEnd) > 40, `${dark(chosen, d.chosenAtEnd)} dark pixels where the Flute is listed`);
  await s.tap(d.nextAtEnd, 1500);
  await run(d.page2AtEnd);
  await pan(false);
  await run(d.page2AtStart);
  await s.shot('04-page2');
  await pan(true);
  await s.tap(d.doneAtEnd, 4000);
  w = await s.windows();
  const status = await s.page.locator('#status').textContent();
  check(label('Done creates the score'), w.length === 1 && status === 'Tablet test', `${status}, ${w.length} windows`);
  await s.shot('05-score');

  // 2. Notes: the first measure, note input, a quarter, C D E F on the touch bar, Esc
  await s.tap(d.firstRest, 800);
  await s.tap(d.pencil, 800);
  await s.tap(d.quarter, 600);
  const noteInput = await s.shot('06-note-input');
  const durH = runLength(noteInput, d.durationButton, true);
  check(label("a toolbar button (the chosen duration) is 44 px or more high"), durH >= 44, `${durH} px`);
  for (const k of ['C', 'D', 'E', 'F']) await s.tap([d.barKeys[k], d.barY], 400);
  await s.tap([d.barKeys.Esc, d.barY], 600);

  // 3. A dynamic from the palette drawer
  await s.tap(d.firstNote, 800);
  await s.tap(d.drawer, 1200);
  await s.tap(d.dynamics, 1000);
  await s.shot('07-dynamics');
  await s.tap(d.mf, 1000);
  await s.tap(d.outside, 1000);

  // 4. A lyric: Add > Text > Lyrics, a submenu opened by a tap
  await s.tap(d.firstNote, 800);
  await s.tap(d.add, 800);
  await s.tap(d.addText, 1200);
  const sub = await s.shot('08-add-text');
  const menuH = runLength(sub, d.menuItem, true);
  w = await s.windows();
  check(label('a tap on Add > Text opens its submenu, inside the page'), w.length === 3 && offPage(w, W).length === 0, JSON.stringify(w));
  check(label('a menu item is 44 px or more high'), menuH >= 44, `${menuH} px`);
  await run(d.lyrics);
  await s.page.waitForTimeout(600);
  await run([['focus', 'lyric']]);
  await s.ime('la');
  await s.tap([d.barKeys.Esc, d.barY], 800);
  await s.tap([d.barKeys.Esc, d.barY], 800);
  await s.shot('09-lyric');

  // 5. Playback
  const before = await s.shot('10-before-play');
  await run(d.play.slice(0, -1));
  await s.tap(d.play.at(-1).slice(1), 3000);
  const playing = await s.shot('11-playing');
  const audio = s.log.find((l) => l.startsWith('[js] audio started'));
  check(label('playback: audio started on the lifting of the finger'), audio === '[js] audio started on pointerup (touch), user activation: true', audio);
  check(label('playback: the cursor moves over the score'), blue(playing, [0, 380, W, 520]) > blue(before, [0, 380, W, 520]) + 50,
    `${blue(before, [0, 380, W, 520])} -> ${blue(playing, [0, 380, W, 520])} blue pixels`);
  await s.tap(d.playButton, 1000);

  // 6. File > Save: a download (no save picker, as on an iPad or an Android tablet)
  await s.tap(d.file);
  const download = s.page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await s.tap(d.fileSave, 500);
  const saved = await download;
  check(label('File > Save, by taps, saves the score (a download)'), Boolean(saved));
  if (saved) {
    const path = join(outDir, `${name}-saved.mscz`);
    copyFileSync(await saved.path(), path);
    const text = Object.values(scoreFiles(path)).join('\n');
    const pitches = [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));
    const wanted = {
      'a Flute': /<instrumentId>wind\.flutes\.flute<\/instrumentId>/.test(text),
      'D major': /<concertKey>2<\/concertKey>/.test(text),
      'the title': /<metaTag name="workTitle">Tablet test<\/metaTag>/.test(text),
      'the composer': /<metaTag name="composer">Notavia<\/metaTag>/.test(text),
      'the tempo marking': /<Tempo>/.test(text),
      'the notes C♯ D E F♯': pitches.join() === '73,74,76,78',
      'mf': /<Dynamic>[\s\S]*?<subtype>mf<\/subtype>/.test(text),
      'the lyric': /<Lyrics>[\s\S]*?<text>la<\/text>/.test(text),
    };
    const missing = Object.entries(wanted).filter(([, ok]) => !ok).map(([k]) => k);
    check(label('the saved score has the instrument, key, title, composer, tempo, notes, dynamic and lyric'), missing.length === 0,
      missing.length ? `missing: ${missing.join(', ')}; pitches ${pitches.join(',')}` : `pitches ${pitches.join(',')}`);
  }
  check(label('no page error'), s.errors.length === 0, s.errors.join('; '));
  void menu;
  await s.close();
}

try {
  const names = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(DEVICES);
  for (const name of names) await flow(name);
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
