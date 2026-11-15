// Item 2f5 (touch): the touch bar under the score (the note letters, the arrows, Esc, Undo and, since item 5h,
// Redo), for writing
// without a physical keyboard. In real Chrome: a desktop window with a mouse (no bar; with ?touchbar=1, the
// bar clicked with the mouse), the iPhone and the iPad of item 6 (touch events through DevTools). The same
// flow as keys/editor/touchbar-real.txt, whose file the real app saved with the same keys from its keyboard
// (tests/fixtures/editor/real-touchbar.mscz), is done with the bar's keys, and the saved scores are compared
// with it. Item 5h: a second flow with Undo and Redo on the bar (keys/editor/touchbar-redo-real.txt, where the
// real app got Ctrl+Z and Ctrl+Y from its keyboard; tests/fixtures/editor/real-touchbar-redo.mscz), on the desktop
// and on the iPhone. Keeps screenshots and saved scores in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/touchbar-check.mjs <outDir> [explore <device> [query]]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/touchbar-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-wizard.mscz');
const REAL = resolve('tests/fixtures/editor/real-touchbar.mscz');
const REAL_REDO = resolve('tests/fixtures/editor/real-touchbar-redo.mscz');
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
  'phone-land': { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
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
  const s = {
    page, errors, log, name,
    async open() {
      // Item 4a raised the tablet's scale to 1.5; the iPad's places here were read at 1.4, which ?scale=1.4 keeps
      // Item 4e raised the phone's to 1.5 too; the iPhone's places here were read at 1.2
      const kept = deviceName.startsWith('tablet') ? 'scale=1.4' : deviceName.startsWith('phone') ? 'scale=1.2' : '';
      const atScale = [query, kept && !/scale=/.test(query) ? kept : ''].filter(Boolean).join('&');
      await page.goto(`${BASE}${atScale ? `?${atScale}` : ''}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-wizard.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    // A finger on a touch screen, the mouse on the desktop
    async press([x, y], wait = 500) {
      if (DEVICES[deviceName].hasTouch) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 400) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    env: () => page.evaluate(() => window.muapi.Module.ENV?.NOTAVIA_TOUCH_BAR ?? null),
    barKeys: (from = 0) => log.slice(from).map((l) => (l.match(/touch bar key: "([^"]+)"/) ?? [])[1]).filter(Boolean),
    async save(file) {
      const download = page.waitForEvent('download', { timeout: 15_000 });
      await page.keyboard.press('Control+s');
      const d = await download;
      const path = join(outDir, `${name}-${file}.mscz`);
      copyFileSync(await d.path(), path);
      await page.waitForTimeout(800);
      return path;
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
  return s;
}

// The score and the other files of a saved .mscz, as compare.mjs compares them: element ids are random in
// both apps, and the thumbnail is drawn differently
function contents(path) {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.startsWith('Thumbnails/')) continue;
    if (file.endsWith('.mscx')) {
      out['score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    } else if (file === 'META-INF/container.xml') {
      out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    } else {
      out[file] = Buffer.from(data).toString('base64');
    }
  }
  return out;
}
function sameAsReal(path, realPath = REAL) {
  const real = contents(realPath);
  const web = contents(path);
  const differ = [...new Set([...Object.keys(real), ...Object.keys(web)])].filter((f) => real[f] !== web[f]);
  return { same: differ.length === 0, differ };
}
const pitches = (path) => [...contents(path)['score.mscx'].matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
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
// Dark pixels (the letters and icons of the keys) in an area
const dark = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (px(img, x, y).reduce((t, v) => t + v, 0) / 3 < 110) n++;
  return n;
};

if (process.argv[3] === 'explore') {
  const s = await session(process.argv[4] ?? 'phone', process.argv[5] ?? '');
  await s.open();
  await s.shot('explore');
  console.log(s.log.filter((l) => l.startsWith('[js]')).join('\n'), await s.env());
  await s.close();
  await browser.close();
  process.exit(0);
}

// The places of the bar's keys, in CSS pixels. The bar lies under the score, above the status bar, across the
// score's width; its keys are 36 x 30 in the app's units, 4 apart, the three groups 12 apart; one row, centred,
// when they fit, else the letters on a first row and the rest on a second (WebTouchBar.qml; since item 5h, on two
// rows Esc is not wider and the groups are 6 apart).
// Desktop 1600×1000 with ?touchbar=1, scale 1: the score from x 300 (the left panels), the bar from y 932.
const DESKTOP_KEYS = {
  C: [668, 952], D: [708, 952], E: [748, 952], F: [788, 952], G: [828, 952], A: [868, 952], B: [908, 952],
  Left: [956, 952], Up: [996, 952], Down: [1036, 952], Right: [1076, 952], Esc: [1130, 952], Undo: [1176, 952], Redo: [1216, 952],
};
// iPhone 393×852 at 1.2: two rows, at y 744 and 794, from x 8 (in the app's units). Since the tablet layout
// (2026-11-14) the page's bar is two buttons in the menu bar's row on a touch screen: the bar, which hangs from the
// bottom, is where it was.
const PHONE_KEYS = {
  C: [31, 744], D: [79, 744], E: [127, 744], F: [175, 744], G: [223, 744], A: [271, 744], B: [319, 744],
  Left: [31, 794], Up: [79, 794], Down: [127, 794], Right: [175, 794], Esc: [226, 794], Undo: [274, 794], Redo: [322, 794],
};
// iPhone: the first rest of the Flute, the note input button and the quarter of the note input bar. Lote A of
// docs/TABLET.md: the score opens at the page's width (40 % here) and with no tab row, the bars 44 px higher; the
// quarter is the last button before the bar's "More" (NoteInputBar.qml)
const PHONE = { rest: [127, 284], noteInput: [25, 108], quarter: [290, 108] };
// Desktop with ?touchbar=1: a touch bar makes it a touch screen for the app (WebTouchTargets::isTouchScreen), so the
// score opens at the page's width (148 %) and with no tab row: the first rest of the Flute
const DESKTOP_REST = [611, 443];
// iPad 820×1180 at 1.4: one row at y 1113, from x 18 (C) to about 795 (Redo)
const TABLET_ROW = [1100, 1126];
const TABLET = {
  left: (img) => dark(img, [20, TABLET_ROW[0], 330, TABLET_ROW[1]]),
  right: (img) => dark(img, [560, TABLET_ROW[0], 790, TABLET_ROW[1]]),
  oneRow: (img) => TABLET.left(img) > 150 && TABLET.right(img) > 80,
  detail: (img) => `${TABLET.left(img)} dark pixels at the letters, ${TABLET.right(img)} at the arrows, Esc, Undo and Redo, on one row`,
};
// The flow of keys/editor/touchbar-real.txt after N and 5, key for key: C D E F G A B, Up, Left, Left, Down,
// Esc, Ctrl+Z, Right, Up, A, Esc, Esc
const FLOW = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Up', 'Left', 'Left', 'Down', 'Esc', 'Undo', 'Right', 'Up', 'A', 'Esc', 'Esc'];
const LOGGED = { Esc: 'Esc', Undo: 'Ctrl+Z', Redo: 'Ctrl+Shift+Z' };
const FLOW_LOGGED = FLOW.map((k) => LOGGED[k] ?? k);
// Item 5h, the flow of keys/editor/touchbar-redo-real.txt after N and 5: C D E F G A B, Undo, Undo, Redo, Esc,
// Undo, Undo, Undo, Redo, Redo, Up, Esc, Esc (the real app: Ctrl+Z and Ctrl+Y; the bar's Redo is Ctrl+Shift+Z)
const REDO_FLOW = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Undo', 'Undo', 'Redo', 'Esc', 'Undo', 'Undo', 'Undo', 'Redo', 'Redo', 'Up', 'Esc', 'Esc'];
const REDO_FLOW_LOGGED = REDO_FLOW.map((k) => LOGGED[k] ?? k);

async function runFlow(s, keys, flow = FLOW) {
  const from = s.log.length;
  for (const k of flow) await s.press(keys[k], k === 'Esc' || k === 'Undo' || k === 'Redo' ? 700 : 400);
  return s.barKeys(from);
}

try {
  // 1. A desktop with a mouse: no bar
  let plain;
  {
    const s = await session('desktop');
    await s.open();
    check('desktop: no touch bar ([js] log, no NOTAVIA_TOUCH_BAR)', s.log.includes('[js] touch bar: not shown') && (await s.env()) === null, String(await s.env()));
    plain = await s.shot('01-start');
    check('desktop: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 2. The desktop with ?touchbar=1: the bar under the score, clicked with the mouse
  {
    const s = await session('desktop', 'touchbar=1');
    await s.open();
    check('desktop ?touchbar=1: the app is told (NOTAVIA_TOUCH_BAR=1)', s.log.includes('[js] touch bar: shown') && (await s.env()) === '1');
    const start = await s.shot('01-start');
    check('desktop ?touchbar=1: the keys under the score, where the score was', dark(start, [670, 937, 1220, 967]) > 300 && dark(plain, [670, 937, 1220, 967]) < 50 && differs(start, plain, [300, 932, 1600, 971]) > 2000,
      `${dark(start, [670, 937, 1220, 967])} dark pixels against ${dark(plain, [670, 937, 1220, 967])}`);

    await s.press(DESKTOP_REST); // the first rest of the Flute
    await s.key('n');
    await s.key('5');
    const logged = await runFlow(s, DESKTOP_KEYS);
    await s.shot('02-flow');
    check('desktop ?touchbar=1: each click on a key pressed that key once', logged.join(' ') === FLOW_LOGGED.join(' '), logged.join(' '));
    const saved = await s.save('flow');
    const cmp = sameAsReal(saved);
    check("desktop ?touchbar=1: the saved score is the real app's, which got the same keys from its keyboard", cmp.same, cmp.differ.join(', ') || pitches(saved).join(','));

    // A text being edited takes the letters, as it takes the keyboard's: a staff text on the first note
    await s.press(DESKTOP_REST);
    await s.key('Control+t', 800);
    for (const k of ['C', 'A', 'B', 'Left', 'Left', 'E']) await s.press(DESKTOP_KEYS[k], 300);
    await s.press(DESKTOP_KEYS.Esc, 800);
    await s.shot('03-text');
    const text = contents(await s.save('text'))['score.mscx'];
    check('desktop ?touchbar=1: in a text being edited the letters are typed and the arrows move the cursor', text.includes('<text>ceab</text>'), (text.match(/<StaffText>[\s\S]*?<\/StaffText>/) ?? ['no staff text'])[0].replace(/\s+/g, ' '));
    check('desktop ?touchbar=1: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 2b. Item 5h: Undo and Redo on the bar, clicked with the mouse, against the real app's Ctrl+Z and Ctrl+Y
  {
    const s = await session('desktop', 'touchbar=1');
    await s.open();
    await s.press(DESKTOP_REST);
    await s.key('n');
    await s.key('5');
    const logged = await runFlow(s, DESKTOP_KEYS, REDO_FLOW);
    await s.shot('04-redo-flow');
    check('desktop ?touchbar=1: Redo on the bar is Ctrl+Shift+Z, each click pressed its key once', logged.join(' ') === REDO_FLOW_LOGGED.join(' '), logged.join(' '));
    const saved = await s.save('redo-flow');
    const cmp = sameAsReal(saved, REAL_REDO);
    check("desktop ?touchbar=1: after Undo and Redo on the bar the saved score is the real app's (Ctrl+Z, Ctrl+Y)", cmp.same, cmp.differ.join(', ') || pitches(saved).join(','));
    check('desktop ?touchbar=1 (Redo): no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 3. iPhone in portrait: scale 1.2, the bar on two rows, every step by a finger (no keyboard but Ctrl+S)
  {
    const s = await session('phone');
    await s.open();
    check('phone: the touch bar is shown (NOTAVIA_TOUCH_BAR=1)', s.log.includes('[js] touch bar: shown') && (await s.env()) === '1');
    const start = await s.shot('01-start');
    check('phone: the bar on two rows: the letters, then the arrows, Esc, Undo and Redo', dark(start, [10, 730, 340, 758]) > 150 && dark(start, [10, 780, 320, 808]) > 150 && dark(start, [306, 780, 338, 808]) > 20,
      `${dark(start, [10, 730, 340, 758])} and ${dark(start, [10, 780, 320, 808])} dark pixels, ${dark(start, [306, 780, 338, 808])} at Redo`);
    await s.press(PHONE.rest, 900);
    await s.press(PHONE.noteInput, 900);
    await s.press(PHONE.quarter, 900);
    const logged = await runFlow(s, PHONE_KEYS);
    await s.shot('02-flow');
    check('phone: each tap on a key pressed that key once', logged.join(' ') === FLOW_LOGGED.join(' '), logged.join(' '));
    const saved = await s.save('flow');
    const cmp = sameAsReal(saved);
    check("phone: the score written by taps alone is the real app's, written with its keyboard", cmp.same, cmp.differ.join(', ') || pitches(saved).join(','));
    check('phone: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 3b. Item 5h: the Undo and Redo flow on the iPhone, every step by a finger
  {
    const s = await session('phone');
    await s.open();
    await s.press(PHONE.rest, 900);
    await s.press(PHONE.noteInput, 900);
    await s.press(PHONE.quarter, 900);
    const logged = await runFlow(s, PHONE_KEYS, REDO_FLOW);
    await s.shot('04-redo-flow');
    check('phone: each tap on Undo and Redo pressed its key once', logged.join(' ') === REDO_FLOW_LOGGED.join(' '), logged.join(' '));
    const saved = await s.save('redo-flow');
    const cmp = sameAsReal(saved, REAL_REDO);
    check("phone: after Undo and Redo by taps the saved score is the real app's (Ctrl+Z, Ctrl+Y)", cmp.same, cmp.differ.join(', ') || pitches(saved).join(','));
    check('phone (Redo): no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 4. iPad in portrait (1.4): one row
  {
    const s = await session('tablet');
    await s.open();
    const start = await s.shot('01-start');
    check('iPad: the touch bar is shown, on one row', (await s.env()) === '1' && TABLET.oneRow(start), TABLET.detail(start));
    check('iPad: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 5. ?touchbar=0 on a touch screen: no bar
  {
    const s = await session('phone', 'touchbar=0');
    await s.open();
    check('phone ?touchbar=0: no touch bar', s.log.includes('[js] touch bar: not shown') && (await s.env()) === null);
    await s.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
