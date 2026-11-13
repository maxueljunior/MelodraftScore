// Item 7b (an exception the user accepted): the bars that scroll sideways on a narrow or a touch screen show where they
// have more. In real Chrome, with the screens of item 6 (iPhone, iPad and Galaxy Tab, upright and sideways, with touch,
// at the touch scale) and a desktop window (1600×1000, and made narrow, 900 px, with a mouse). For each: the app's
// bars (the menu bar, the top row, the note input bar, the status bar; WebScrollHints.qml, which logs "scroll hints:
// <bar> more at the left: <bool>, more at the right: <bool>") and the page's bar (touchinput.js, the .bar-hint buttons):
//   - a chevron at each end where the bar has more, none where it fits;
//   - the top row's right chevron, tapped (or clicked) again and again, brings the row to its end (Undo and Redo in
//     sight), where its right chevron goes and its left one comes; the left one brings it back to its start;
//   - the note input bar's, the status bar's and the page bar's right chevrons scroll them;
//   - a swipe still scrolls a bar (item 2f3);
//   - on the desktop at 1600×1000 nothing is shown, and the bars look as before item 7b (BEFORE=<png>, a screenshot of
//     web-session.mjs with real-keys.mscz open, taken before the item's build).
// Keeps the screenshots and results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/bars-check.mjs <outDir> [device ...]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/bars-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const BEFORE = process.env.BEFORE ? resolve(process.env.BEFORE) : null;

const touch = { isMobile: true, hasTouch: true };
// The rows' middles, in CSS pixels (measured on the screenshots), and the page's width
const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 }, rows: null },
  'desktop-narrow': { viewport: { width: 900, height: 1000 }, mouse: true, rows: { menu: 55, top: 85, noteInput: 130, status: 986 } },
  phone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, ...touch, rows: { menu: 66, top: 113, noteInput: 180, status: 831 } },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, ...touch, rows: { menu: 66, top: 113, noteInput: 180, status: 1159 } },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, ...touch, rows: { menu: 66, top: 113, noteInput: 180, status: 799 } },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, ...touch, rows: { menu: 66, top: 113, noteInput: 180, status: 1003 } },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, ...touch, rows: { menu: 66, top: 113, noteInput: 180, status: 619 } },
};
const chosen = process.argv.slice(3);
const names = chosen.length ? chosen : Object.keys(DEVICES);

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

const HINT = /scroll hints: (.+?) more at the left: (true|false), more at the right: (true|false)/;
const MOVED = /scroll hints: (.+?) moved (left|right) by its button/;

async function session(name) {
  const device = DEVICES[name];
  const context = await browser.newContext({ viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor ?? 1,
    isMobile: Boolean(device.isMobile), hasTouch: Boolean(device.hasTouch), locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  const state = {};
  const moved = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const text = m.text();
    log.push(text);
    const h = text.match(HINT);
    if (h) state[h[1]] = { left: h[2] === 'true', right: h[3] === 'true' };
    const v = text.match(MOVED);
    if (v) moved.push(`${v[1]} ${v[2]}`);
  });
  const cdp = await context.newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const s = {
    page, errors, log, state, moved, device,
    async open() {
      await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(3000);
    },
    // A tap with a finger, or a click with the mouse
    async tap([x, y], wait = 700) {
      if (device.hasTouch) {
        await send('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await send('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async swipe([x1, y1], [x2, y2], wait = 900) {
      await send('touchStart', [[x1, y1]]);
      for (let i = 1; i <= 12; i++) {
        await send('touchMove', [[x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12]]);
        await page.waitForTimeout(16);
      }
      await send('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    shot: (shot) => page.screenshot({ path: join(outDir, `${name}-${shot}.png`) }),
    pageBar: () => page.evaluate(() => {
      const bar = document.querySelector('#bar');
      const hint = (side) => {
        const el = document.querySelector(`.bar-hint-${side}`);
        if (!el || el.hidden) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height };
      };
      return { scrollLeft: bar.scrollLeft, overflow: bar.scrollWidth - bar.clientWidth, left: hint('left'), right: hint('right') };
    }),
    close: () => context.close(),
  };
  return s;
}

// The two screenshots' pixels in a region (CSS pixels at a scale of 1), compared in the page
async function sameRegion(page, a, b, [x, y, w, h]) {
  return page.evaluate(async ({ a, b, x, y, w, h }) => {
    const load = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.getContext('2d').getImageData(x, y, w, h).data;
    };
    const [p, q] = [await load(a), await load(b)];
    let differing = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) differing++;
    }
    return differing;
  }, { a: `data:image/png;base64,${a.toString('base64')}`, b: `data:image/png;base64,${b.toString('base64')}`, x, y, w, h });
}

const ROWS = { menu: 'menu bar', top: 'top row', noteInput: 'note input bar', status: 'status bar' };

try {
  for (const name of names) {
    const s = await session(name);
    const { width } = s.device.viewport;
    await s.open();
    const start = await s.shot('01-start');
    const bar = await s.pageBar();

    if (!s.device.rows) {
      // The desktop: nothing shown, the bars as before
      const shown = Object.entries(s.state).filter(([, v]) => v.left || v.right).map(([k]) => k);
      check(`${name}: no chevron on any of the app's bars`, shown.length === 0, shown.join(', '));
      check(`${name}: the page bar fits, no chevron`, bar.overflow <= 0 && !bar.left && !bar.right, JSON.stringify(bar));
      if (BEFORE && existsSync(BEFORE)) {
        const differing = await sameRegion(s.page, readFileSync(BEFORE), start, [0, 0, width, 160]);
        check(`${name}: the page bar, the menu bar, the top row and the note input bar look as before item 7b`, differing === 0, `${differing} pixels differ`);
        const status = await sameRegion(s.page, readFileSync(BEFORE), start, [0, 972, width, 28]);
        check(`${name}: the status bar looks as before item 7b`, status === 0, `${status} pixels differ`);
      }
      check(`${name}: no page error`, s.errors.length === 0, s.errors.join('; '));
      await s.close();
      continue;
    }

    const rows = s.device.rows;
    const expected = Object.values(ROWS).filter((row) => s.state[row]);
    check(`${name}: the app says where its bars have more`, expected.length > 0, JSON.stringify(s.state));
    for (const row of Object.values(ROWS)) {
      const st = s.state[row];
      if (!st) continue;
      // A bar that fits (the menu bar on a tablet) has none: it said so after its menus were made
      if (!st.right) check(`${name}: the ${row} fits, no chevron`, !st.left, JSON.stringify(st));
      else check(`${name}: the ${row} starts at its start, a chevron at the right only`, !st.left, JSON.stringify(st));
    }
    if (bar.overflow > 0) {
      check(`${name}: the page bar has a chevron at the right only, the bar's height`, Boolean(bar.right) && !bar.left
        && bar.right.height === (s.device.hasTouch ? 44 : 40), JSON.stringify(bar));
    } else {
      check(`${name}: the page bar fits, no chevron`, !bar.left && !bar.right, JSON.stringify(bar));
    }

    // The top row, by its chevrons: to its end and back
    if (s.state['top row']?.right) {
      let taps = 0;
      while (s.state['top row'].right && taps < 8) {
        await s.tap([width - 22, rows.top]);
        taps++;
      }
      await s.page.waitForTimeout(500);
      await s.shot('02-top-row-at-its-end');
      check(`${name}: the top row's right chevron brings it to its end (${taps} taps), a chevron at the left only`,
        !s.state['top row'].right && s.state['top row'].left && s.moved.filter((m) => m === 'top row right').length === taps,
        `${JSON.stringify(s.state['top row'])}, moved: ${s.moved.join(', ')}`);
      let back = 0;
      while (s.state['top row'].left && back < 8) {
        await s.tap([22, rows.top]);
        back++;
      }
      await s.page.waitForTimeout(500);
      check(`${name}: the left chevron brings it back to its start (${back} taps)`, !s.state['top row'].left && s.state['top row'].right,
        JSON.stringify(s.state['top row']));
    }

    // The note input bar and the status bar, one tap each
    for (const [key, row] of [['noteInput', 'note input bar'], ['status', 'status bar']]) {
      if (!s.state[row]?.right) continue;
      const before = s.moved.length;
      await s.tap([width - 22, rows[key]]);
      await s.page.waitForTimeout(400);
      check(`${name}: the ${row}'s right chevron scrolls it, and the left one comes`, s.moved.length === before + 1 && s.state[row].left,
        `${JSON.stringify(s.state[row])}, moved: ${s.moved.slice(before).join(', ')}`);
    }
    await s.shot('03-scrolled-by-chevrons');

    // The menu bar
    if (s.state['menu bar']?.right) {
      await s.tap([width - 22, rows.menu]);
      await s.page.waitForTimeout(400);
      check(`${name}: the menu bar's right chevron scrolls it`, s.state['menu bar'].left, JSON.stringify(s.state['menu bar']));
    }

    // The page bar, by its chevron
    if (bar.right) {
      await s.tap([bar.right.x, bar.right.y]);
      await s.page.waitForTimeout(800);
      const after = await s.pageBar();
      check(`${name}: the page bar's right chevron scrolls it, and the left one comes`, after.scrollLeft > 0 && Boolean(after.left),
        JSON.stringify(after));
      check(`${name}: the page bar's chevron leaves the keyboard focus where it was`,
        await s.page.evaluate(() => !document.activeElement?.classList?.contains('bar-hint')));
    }

    // A swipe still scrolls a bar (item 2f3); the top row is at its start again
    if (s.device.hasTouch && s.state['top row']?.right) {
      await s.swipe([width - 80, rows.top], [40, rows.top]);
      check(`${name}: a swipe still scrolls the top row, and its left chevron comes`, s.state['top row'].left, JSON.stringify(s.state['top row']));
    }
    await s.shot('04-end');
    check(`${name}: no page error`, s.errors.length === 0, s.errors.join('; '));
    writeFileSync(join(outDir, `${name}-console.log`), s.log.join('\n'));
    await s.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
