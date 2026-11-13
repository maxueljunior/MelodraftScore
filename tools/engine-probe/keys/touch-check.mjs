// Item 2f4 (touch): larger targets on touch screens only, press and hold for the right-click menu, a finger
// dragged off a selected element scrolls the score, and audio starting when the finger is lifted. In real
// Chrome with the screens and touch of item 6 (touch events through DevTools, as a touch screen sends them),
// and a desktop window with a mouse, which must not change. Keeps screenshots and saved scores in <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/touch-check.mjs <outDir> [explore]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/touch-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const BASE = 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  phone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function session(deviceName, query = '') {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US', acceptDownloads: true });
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
  const size = DEVICES[deviceName].viewport;
  const name = `${deviceName}${query ? `-${query.replace(/[^a-z0-9]+/gi, '')}` : ''}`;
  return {
    page, errors, log,
    async open() {
      await page.goto(`${BASE}${query ? `?${query}` : ''}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 900) {
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(60);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async hold([x, y], ms = 900, wait = 1200) {
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(ms);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async swipe([x1, y1], [x2, y2], wait = 900) {
      await touch('touchStart', [[x1, y1]]);
      for (let i = 1; i <= 12; i++) {
        await touch('touchMove', [[x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12]]);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 1200) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    // The windows Qt shows: the main one, and one more for each open menu or popup
    qtWindows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            found.push([Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]);
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    // Ctrl+S: with no save picker, a download
    async save(file) {
      const download = page.waitForEvent('download', { timeout: 15_000 });
      await page.keyboard.press('Control+s');
      const d = await download;
      copyFileSync(await d.path(), join(outDir, `${name}-${file}.mscz`));
      await page.waitForTimeout(800);
      return mscx(join(outDir, `${name}-${file}.mscz`));
    },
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
}

function mscx(path) {
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.endsWith('.mscx')) return strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>');
  }
  return '';
}
const pitches = (text) => [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));
const chords = (text) => (text.match(/<Chord>/g) ?? []).length;

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
function count(img, [x1, y1, x2, y2], test) {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < (x2 || img.width); x++) if (test(px(img, x, y))) n++;
  return n;
}
const blue = (img, area) => count(img, area, ([r, g, b]) => b > r + 50 && b > 150);
function differs(a, b, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < (x2 || a.width); x++) {
      const p = px(a, x, y);
      const q = px(b, x, y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 60) n++;
    }
  }
  return n;
}
// The rows with dark text or icons in a band: where the menu bar's titles end, for the scale
function lastDarkColumn(img, [y1, y2]) {
  for (let x = img.width - 1; x >= 0; x--) {
    for (let y = y1; y < y2; y++) if (px(img, x, y).reduce((s, v) => s + v, 0) / 3 < 110) return x;
  }
  return -1;
}

if (process.argv[3] === 'explore') {
  const s = await session(process.argv[4] ?? 'phone', process.argv[5] ?? '');
  await s.open();
  await s.shot('explore');
  console.log(JSON.stringify(await s.qtWindows()), s.log.filter((l) => l.startsWith('[js]')).join('\n'));
  await s.close();
  await browser.close();
  process.exit(0);
}

const original = mscx(SCORE);
const windowsCount = async (s) => (await s.qtWindows()).length;
// What the app logged for the last press and hold since a point of the log (TouchLongPress::onHeld)
const holdResult = (s, from) => (s.log.slice(from).join('\n').match(/press and hold at [^:]*: ([^\x1b\n]*)/) ?? [])[1] ?? 'none';
// The desktop window at 1600×1000: the flute's notes of real-keys.mscz (A4, B4 in measure 1, E5 in measure 2)
const DESKTOP = { A: [734, 381], B: [758, 379], E: [842, 370] };

try {
  // 1. iPhone in portrait. Places in CSS pixels, read from the screenshots of this screen at 1.2, the phone's
  // scale until item 4e (1.5 since, checked at the end): ?scale=1.2 keeps the places.
  // Without the touch bar of item 2f5, which takes the bottom of the score (touchbar-check.mjs checks it).
  {
    const s = await session('phone', 'scale=1.2&touchbar=0');
    await s.open();
    const env = await s.page.evaluate(() => window.muapi.Module.ENV?.QT_SCALE_FACTOR ?? null);
    const bar = await s.page.evaluate(() => document.querySelector('#bar').offsetHeight);
    check('phone, with ?scale=1.2: the interface is drawn at 1.2 (QT_SCALE_FACTOR), the page bar 44 px', s.log.includes('[js] interface scale: 1.2') && env === '1.2' && bar === 44, `env ${env}, bar ${bar}`);
    const start = await s.shot('01-start');

    // A tap selects, and starts audio on the finger's lifting
    await s.tap([330, 398]); // E5, flute, measure 2
    const tapped = await s.shot('02-tap-E');
    check('phone: a tap on a note selects it', blue(tapped, [120, 370, 393, 430]) > 20 && blue(start, [120, 370, 393, 430]) === 0, `${blue(tapped, [120, 370, 393, 430])} blue pixels`);
    const audio = s.log.find((l) => l.startsWith('[js] audio started'));
    check('phone: audio starts when the finger is lifted, during a user gesture', audio === '[js] audio started on pointerup (touch), user activation: true', audio);

    // A finger dragged from a note that is not selected scrolls the score, and back
    await s.swipe([246, 404], [246, 254]); // from B4, up
    const scrolled = await s.shot('03-swipe-from-B');
    check('phone: a drag from a note that is not selected scrolls the score', differs(tapped, scrolled, [20, 220, 370, 800]) > 2000 && blue(scrolled, [120, 220, 393, 280]) > 20);
    // Since item 7e the drawer's buttons (Palettes, Layout, Properties) lie over 246,254: back from under them
    await s.swipe([350, 300], [350, 450]);
    const back = await s.shot('04-swipe-back');
    check('phone: dragged back, the score is where it was', differs(tapped, back, [20, 220, 370, 800]) < 200, `${differs(tapped, back, [20, 220, 370, 800])} pixels differ`);

    // A finger dragged from the selected note moves it, as a mouse does on the desktop
    await s.swipe([330, 398], [330, 370]);
    await s.shot('05-drag-selected-E');

    // Press and hold: the right-click menu of the score
    let from = s.log.length;
    await s.hold([222, 410]); // A4
    await s.shot('06-hold-A');
    let windows = await windowsCount(s);
    check("phone: press and hold on a note opens the score's right-click menu", windows === 2 && holdResult(s, from) === 'a right click', `${windows} windows, ${holdResult(s, from)}`);
    await s.key('Escape');
    check('phone: Esc closes it', (await windowsCount(s)) === 1);

    // Note input: a tap adds a note, a drag scrolls and adds none
    await s.key('Escape');
    await s.tap([306, 404]); // D5
    await s.key('n');
    await s.tap([185, 733]); // measure 11 of the flute, its middle line
    const added = await s.shot('07-note-input-tap');
    await s.swipe([250, 600], [250, 450]);
    const niScrolled = await s.shot('08-note-input-swipe');
    check('phone: in note input a drag scrolls the score', differs(added, niScrolled, [20, 220, 370, 800]) > 2000);
    await s.key('Escape');
    await s.key('Escape');
    const saved = await s.save('09-saved');
    const before = pitches(original);
    const after = pitches(saved);
    check('phone: the drags from B4 left every other pitch as it was, and the drag of the selected E5 raised it',
      before.length === 6 && after.slice(0, 5).join() === before.slice(0, 5).join() && after[5] > before[5], `${before.join(',')} -> ${after.join(',')}`);
    check('phone: in note input, the tap added one note and the drag none', chords(saved) === chords(original) + 1, `${chords(original)} -> ${chords(saved)} chords`);

    // The drawer: press and hold on a palette's title and on a palette cell
    await s.tap([60, 242]);
    from = s.log.length;
    await s.hold([80, 517]); // Dynamics
    await s.shot('10-hold-palette-title');
    windows = await windowsCount(s);
    check("phone: press and hold on a palette title opens its menu, and only that one (not the score's, under the drawer)",
      windows === 2 && holdResult(s, from) === 'a right click', `${windows} windows, ${holdResult(s, from)}`);
    await s.key('Escape');
    await s.tap([80, 517]); // opens Dynamics
    from = s.log.length;
    await s.hold([40, 560]); // its first cell
    await s.shot('11-hold-palette-cell');
    windows = await windowsCount(s);
    check('phone: press and hold on a palette cell opens its menu (Delete, Properties…)', windows === 2 && holdResult(s, from) === 'a right click', `${windows} windows, ${holdResult(s, from)}`);
    await s.key('Escape');
    await s.tap([370, 400]); // a tap outside closes the drawer

    // A toolbar button: holding it is a press, not a right click
    from = s.log.length;
    await s.hold([25, 152]);
    check('phone: press and hold on a toolbar button gives no right click', holdResult(s, from) !== 'a right click', holdResult(s, from));
    await s.key('Escape');

    check('phone: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 2. iPad: 1.5 since item 4a (1.4 before), against the same screen with ?scale=1
  {
    const t = await session('tablet');
    await t.open();
    const big = await t.shot('01-start');
    const u = await session('tablet', 'scale=1');
    await u.open();
    const plain = await u.shot('01-start');
    const ratio = lastDarkColumn(big, [50, 80]) / lastDarkColumn(plain, [46, 66]);
    check('iPad: the interface is drawn at 1.5: the menu bar 1.5 times as long as with ?scale=1', t.log.includes('[js] interface scale: 1.5') && ratio > 1.4 && ratio < 1.6,
      `${lastDarkColumn(big, [50, 80])} / ${lastDarkColumn(plain, [46, 66])} = ${ratio.toFixed(2)}`);
    check('iPad: no page error', t.errors.length === 0 && u.errors.length === 0, [...t.errors, ...u.errors].join('; '));
    await t.close();
    await u.close();
  }

  // Item 4e: a phone gets the tablet's 1.5 by itself
  {
    const p = await session('phone');
    await p.open();
    const env = await p.page.evaluate(() => window.muapi.Module.ENV?.QT_SCALE_FACTOR ?? null);
    check('phone: the interface is drawn at 1.5 by itself (item 4e)', p.log.includes('[js] interface scale: 1.5') && env === '1.5', `env ${env}`);
    await p.close();
  }

  // 3. A desktop with a mouse: nothing changes
  {
    const s = await session('desktop');
    await s.open();
    const env = await s.page.evaluate(() => window.muapi.Module.ENV?.QT_SCALE_FACTOR ?? null);
    const bar = await s.page.evaluate(() => document.querySelector('#bar').offsetHeight);
    check('desktop: scale 1, no QT_SCALE_FACTOR, the page bar 40 px', s.log.includes('[js] interface scale: 1') && env === null && bar === 40, `env ${env}, bar ${bar}`);
    await s.page.mouse.click(...DESKTOP.E);
    await s.page.waitForTimeout(800);
    const audio = s.log.find((l) => l.startsWith('[js] audio started'));
    check('desktop: audio starts on the mouse press', audio === '[js] audio started on pointerdown (mouse), user activation: true', audio);
    await s.page.mouse.click(...DESKTOP.A, { button: 'right' });
    await s.page.waitForTimeout(1000);
    await s.shot('01-right-click');
    check('desktop: a right click on a note opens the menu', (await windowsCount(s)) === 2);
    await s.key('Escape');
    await s.key('Escape');
    // A mouse drag from a note that is not selected moves it, as in the desktop app
    await s.page.mouse.move(...DESKTOP.B);
    await s.page.mouse.down();
    await s.page.mouse.move(DESKTOP.B[0], DESKTOP.B[1] - 20, { steps: 10 });
    await s.page.mouse.up();
    await s.page.waitForTimeout(800);
    await s.shot('02-mouse-drag-B');
    const saved = await s.save('03-saved');
    const before = pitches(original);
    const after = pitches(saved);
    check('desktop: a mouse drag from a note that is not selected still changes its pitch', after[2] > before[2] && after.filter((p, i) => p !== before[i]).length === 1, `${before.join(',')} -> ${after.join(',')}`);
    check('desktop: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
