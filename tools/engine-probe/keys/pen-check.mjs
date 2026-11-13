// Item 7c (a pen on a tablet: Apple Pencil, S Pen): a pen works as the mouse, as in the desktop app on Windows, where
// Qt makes mouse events of a pen (the tip the left button, the side button the right one, a pen held over the screen
// moves the mouse), while a finger keeps the touch screen's ways (item 2f4: it scrolls). In real Chrome, with the iPad of
// item 6 (touch, the touch scale 1.5) and a desktop window with a mouse; the pen through DevTools (pen-input.mjs:
// pointer events with pointerType "pen", as a tablet's browser sends them).
//   - iPad, the flow of keys/editor/pen-real.txt, which the real app did with a pen (play-real.ps1's pen steps, the
//     system's pen injection): a tap selects; a tap with the side button opens the score's menu; a press and hold
//     selects and opens nothing; a drag from a note that is not selected changes its pitch; in note input a pen held
//     over the staff shows the note to be added, and a tap adds it; a drag from an empty place moves the score; a
//     finger's drag from a note still scrolls the score. The saved score against tests/fixtures/editor/real-pen.mscz,
//     the real app's, file by file (less the thumbnail).
//   - iPad, a dialog away from the page's corner (File > Project properties, by the pen): a tap on the Subtitle field
//     and the text typed, OK, and the subtitle in the saved score; the app's log ("pen: press … at <x>, <y> (Qt's place
//     <x>, <y>)") shows where Qt for WebAssembly would have put the pen (WebPenInput, appshell).
//   - desktop (1600×1000, a mouse, scale 1): a pen still selects, and nothing of WebPenInput runs.
// Keeps screenshots, the saved scores and results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/pen-check.mjs <outDir> [ipad] [dialog] [desktop]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { penInput } from './pen-input.mjs';

const outDir = resolve(process.argv[2] ?? '.cache/pen-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const REAL = resolve('tests/fixtures/editor/real-pen.mscz');
const chosen = process.argv.slice(3);
const parts = chosen.length ? chosen : ['ipad', 'dialog', 'desktop'];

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
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function session(deviceName) {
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
  const pen = penInput(cdp, page);
  return {
    page, errors, log, pen,
    async open() {
      await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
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
    async key(k, wait = 400) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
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
    async save(file) {
      const download = page.waitForEvent('download', { timeout: 15_000 });
      await page.keyboard.press('Control+s');
      const d = await download;
      const path = join(outDir, `${deviceName}-${file}.mscz`);
      copyFileSync(await d.path(), path);
      await page.waitForTimeout(800);
      return path;
    },
    async shot(file) {
      const png = await page.screenshot({ path: join(outDir, `${deviceName}-${file}.png`), scale: 'css' });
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

// The files of a score, as compare.mjs reads them: ids out, the score's own name out
function scoreFiles(path) {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.endsWith('.mscx')) out[file.includes('/') ? file : 'score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    else if (file === 'META-INF/container.xml') out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    else if (!file.startsWith('Thumbnails/')) out[file] = Buffer.from(data).toString('base64');
  }
  return out;
}
const pitches = (text) => [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
function count(img, [x1, y1, x2, y2], test) {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (test(px(img, x, y))) n++;
  return n;
}
const blue = (img, area) => count(img, area, ([r, g, b]) => b > r + 50 && b > 150);
function differs(a, b, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const p = px(a, x, y);
      const q = px(b, x, y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 60) n++;
    }
  }
  return n;
}
// The pen's places WebPenInput logged since a point of the log: [place, Qt's place]
const PEN_LOG = /pen: press of button (\d+) at ([-\d.]+), ([-\d.]+) \(Qt's place ([-\d.]+), ([-\d.]+)\)/;
const penPresses = (s, from) => s.log.slice(from).map((l) => l.match(PEN_LOG)).filter(Boolean)
  .map((m) => ({ button: Number(m[1]), at: [Number(m[2]), Number(m[3])], qt: [Number(m[4]), Number(m[5])] }));

// The iPad (820×1180 at the touch scale), places in CSS pixels of real-keys.mscz: the flute's notes (G4 198, A4 223,
// B4 246 in measure 1; C5 283, D5 306, E5 330 in measure 2), its staff lines at y 439 (the top one, F♯5 in G major) to
// 466.5, 6.8 px apart; measure 3 from x 351 to 408. The real app's window (pen-real.txt) is at 100 % on a 125 % screen,
// with 9.5 px between lines: its drag of 22 px is 2.3 spaces, 15 px here.
const IPAD = { E: [330, 442], C: [283, 456], A: [223, 463], B: [246, 453], topLineM3: [375, 439], empty: [600, 700] };

try {
  if (parts.includes('ipad')) {
    const s = await session('ipad');
    await s.open();
    check('iPad: the touch scale (1.5)', s.log.includes('[js] interface scale: 1.5'));
    const start = await s.shot('01-start');

    let from = s.log.length;
    await s.pen.tap(IPAD.E);
    await s.page.waitForTimeout(700);
    const tapped = await s.shot('02-pen-E');
    check('iPad: a pen tap on a note selects it', blue(tapped, [318, 425, 342, 460]) > 10 && blue(start, [318, 425, 342, 460]) === 0, `${blue(tapped, [318, 425, 342, 460])} blue pixels`);
    const presses = penPresses(s, from);
    check('iPad: the pen reaches the app as a pen (WebPenInput logged the press of the tip, button 1)', presses.length === 1 && presses[0].button === 1, JSON.stringify(presses));
    check('iPad: in the main window Qt already had the pen at its place', presses.length === 1 && Math.hypot(presses[0].at[0] - presses[0].qt[0], presses[0].at[1] - presses[0].qt[1]) < 1, JSON.stringify(presses[0]));
    const audio = s.log.find((l) => l.startsWith('[js] audio started'));
    check('iPad: audio starts when the pen is lifted', audio === '[js] audio started on pointerup (pen), user activation: true', audio);

    from = s.log.length;
    await s.pen.tap(IPAD.C, 60, 'right');
    await s.page.waitForTimeout(900);
    await s.shot('03-penright-C');
    check("iPad: a tap with the pen's side button opens the score's menu, as a right click", (await s.qtWindows()).length === 2 && penPresses(s, from)[0]?.button === 2, `${(await s.qtWindows()).length} windows`);
    await s.key('Escape');

    from = s.log.length;
    await s.pen.tap(IPAD.A, 1500);
    await s.page.waitForTimeout(900);
    const held = await s.shot('04-penhold-A');
    check('iPad: a pen pressed and held selects and opens nothing (the real app: the same)',
      (await s.qtWindows()).length === 1 && blue(held, [212, 448, 234, 475]) > 10 && !s.log.slice(from).some((l) => l.includes('press and hold at')),
      `${(await s.qtWindows()).length} windows, ${blue(held, [212, 448, 234, 475])} blue pixels`);
    await s.key('Escape');
    await s.key('Escape');

    await s.pen.drag(IPAD.B, [IPAD.B[0], IPAD.B[1] - 15]);
    await s.page.waitForTimeout(700);
    await s.shot('05-pendrag-B');
    await s.key('Escape');

    await s.pen.tap(IPAD.E);
    await s.page.waitForTimeout(500);
    await s.key('n');
    const noteInput = await s.shot('06-note-input');
    await s.pen.hover(IPAD.topLineM3);
    await s.page.waitForTimeout(500);
    const hovered = await s.shot('07-hover-note-input');
    const shadow = [IPAD.topLineM3[0] - 12, IPAD.topLineM3[1] - 12, IPAD.topLineM3[0] + 12, IPAD.topLineM3[1] + 12];
    check('iPad: in note input, a pen held over the staff shows the note to be added', blue(hovered, shadow) > 10 && blue(noteInput, shadow) === 0, `${blue(noteInput, shadow)} -> ${blue(hovered, shadow)} blue pixels`);
    await s.pen.tap(IPAD.topLineM3);
    await s.page.waitForTimeout(700);
    await s.shot('08-pen-note-input');
    await s.key('Escape');
    await s.key('Escape');

    // A finger still scrolls from a note that is not selected (item 2f4), and back
    const beforeSwipe = await s.shot('09-before-finger');
    await s.swipe(IPAD.A, [IPAD.A[0], IPAD.A[1] - 150]);
    const swiped = await s.shot('10-finger-swipe-A');
    check('iPad: a finger dragged from a note that is not selected still scrolls the score', differs(beforeSwipe, swiped, [20, 300, 800, 1050]) > 2000);
    await s.swipe([IPAD.A[0], IPAD.A[1] - 150], IPAD.A);

    const beforePan = await s.shot('11-before-pen-pan');
    await s.pen.drag(IPAD.empty, [IPAD.empty[0], IPAD.empty[1] - 150]);
    await s.page.waitForTimeout(700);
    const panned = await s.shot('12-pendrag-empty');
    check('iPad: a pen dragged from an empty place moves the score, as the mouse', differs(beforePan, panned, [20, 300, 800, 1050]) > 2000);

    const saved = await s.save('pen');
    const web = scoreFiles(saved);
    const real = scoreFiles(REAL);
    const files = [...new Set([...Object.keys(web), ...Object.keys(real)])];
    const different = files.filter((f) => web[f] !== real[f]);
    check("iPad: the saved score is the real app's after the same pen flow (pen-real.txt), file by file, less the thumbnail",
      different.length === 0, different.length ? `${different.join(', ')} differ; pitches ${pitches(web['score.mscx'] ?? '').join(',')} against ${pitches(real['score.mscx']).join(',')}` : `pitches ${pitches(real['score.mscx']).join(',')}`);
    check('iPad: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  if (parts.includes('dialog')) {
    const s = await session('ipad');
    await s.open();
    await s.pen.tap([27, 66]); // File
    await s.page.waitForTimeout(800);
    await s.shot('dialog-01-file-menu');
    check('iPad: a pen tap opens the File menu', (await s.qtWindows()).length === 2);
    await s.pen.tap([148, 508]); // Project properties…
    await s.page.waitForTimeout(1500);
    const windows = await s.qtWindows();
    await s.shot('dialog-02-project-properties');
    check('iPad: a pen tap on File > Project properties… opens the dialog', windows.length === 2 && windows[1][1] > 150, JSON.stringify(windows));
    const from = s.log.length;
    await s.pen.tap([500, 363]); // the Subtitle field
    await s.page.waitForTimeout(600);
    await s.page.keyboard.type('Pen', { delay: 60 });
    await s.page.waitForTimeout(400);
    await s.shot('dialog-03-subtitle');
    const press = penPresses(s, from)[0];
    check("iPad: in the dialog, the pen's place is set right (Qt for WebAssembly had it a third of the dialog's distance from the corner lower)",
      Boolean(press) && press.qt[1] - press.at[1] > 30, JSON.stringify(press));
    await s.pen.tap([712, 1003]); // OK, above the content's sideways scroll bar (from y 1012)
    await s.page.waitForTimeout(1200);
    check('iPad: OK, by the pen, closes the dialog', (await s.qtWindows()).length === 1);
    const saved = scoreFiles(await s.save('dialog'));
    check('iPad: the subtitle typed after a pen tap on its field is in the saved score', /<metaTag name="subtitle">Pen<\/metaTag>/.test(saved['score.mscx'] ?? ''),
      (saved['score.mscx'] ?? '').match(/<metaTag name="subtitle">[^<]*<\/metaTag>/)?.[0] ?? 'no subtitle');
    check('iPad (dialog): no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  if (parts.includes('desktop')) {
    const s = await session('desktop');
    await s.open();
    check('desktop: scale 1', s.log.includes('[js] interface scale: 1'));
    const start = await s.shot('01-start');
    await s.pen.tap([842, 370]); // E5
    await s.page.waitForTimeout(800);
    const tapped = await s.shot('02-pen-E');
    check('desktop: a pen tap selects the note (Qt makes the mouse of it)', blue(tapped, [830, 355, 856, 385]) > 10 && blue(start, [830, 355, 856, 385]) === 0, `${blue(tapped, [830, 355, 856, 385])} blue pixels`);
    check('desktop: without a scale factor WebPenInput leaves the pen to Qt (nothing logged)', !s.log.some((l) => PEN_LOG.test(l)));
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
