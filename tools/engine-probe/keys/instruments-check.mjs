// Item 7e (docs/PARIDADE.md; an exception the user accepted): adding an instrument, made clearer on a tablet. In real
// Chrome, with real-keys.mscz open, on the screens of item 6 (iPhone, iPad and Galaxy Tab, upright and on their side,
// with touch, at the touch scale) and on a computer with a mouse (1600×1000, and a narrow window of 900 px):
//   - on a narrow screen, where the left frame is a drawer (item 2f3), a button for each of the drawer's tabs
//     (Palettes, Layout, Properties) at the score's left edge, as the desktop shows the frame's tabs; the current one
//     (Palettes) where the one button was before the item, with its arrow; on a touch screen "Add/remove
//     instruments" after them; all of them inside the page and, on a touch screen, at least 44 px high
//     (NotationFrame.qml logs "drawer buttons: [...]" in the window's logical pixels);
//   - a tap on Layout opens the drawer on Layout (it logs "left panels: …, current: instrumentsPanel, drawer open:
//     true"), where Add is; a tap outside closes it, and the buttons come back with Layout current;
//   - a tap on "Add/remove instruments" opens the dialog the desktop's I key opens, "Add or remove instruments";
//   - on the desktop at 1600×1000 nothing is shown, the page looks as before the item (BEFORE=<folder of a run
//     with "before", on the build before the item: 0 pixels differ), and I opens the same dialog.
// Tablet layout (2026-11-14) and lote A of docs/TABLET.md: on a touch screen the buttons are tabs in a strip at the
// score's left edge (written upwards, "Add/remove instruments" a + at its bottom), logged in the same line; the
// current one is the tab the drawer opens on, and the line is logged again when it changes. A narrow window with a
// mouse keeps the buttons of item 7e (and BEFORE compares them only there).
// Keeps the screenshots and results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/instruments-check.mjs <outDir> [before] [device ...]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outDir = resolve(args[0] ?? '.cache/instruments-check');
mkdirSync(outDir, { recursive: true });
const beforeRun = args[1] === 'before';
const chosen = args.slice(beforeRun ? 2 : 1);
const BEFORE = process.env.BEFORE ? resolve(process.env.BEFORE) : null;
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');

const touch = { isMobile: true, hasTouch: true };
const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  'desktop-narrow': { viewport: { width: 900, height: 1000 } },
  phone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, ...touch },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, ...touch },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, ...touch },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, ...touch },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, ...touch },
};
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

const BUTTONS = /drawer buttons: (\[.*\])/;
const PANELS = /left panels: (.*), current: (.*), drawer open: (true|false)/;

async function session(name) {
  const device = DEVICES[name];
  const context = await browser.newContext({ viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor ?? 1,
    isMobile: Boolean(device.isMobile), hasTouch: Boolean(device.hasTouch), locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  const state = { buttons: null, panels: null, added: 0 };
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const text = m.text();
    log.push(text);
    const b = text.match(BUTTONS);
    if (b) state.buttons = JSON.parse(b[1]);
    const p = text.match(PANELS);
    if (p) state.panels = { tabs: p[1], current: p[2], open: p[3] === 'true' };
    if (text.includes('drawer buttons: Add/remove instruments')) state.added++;
  });
  const cdp = device.hasTouch ? await context.newCDPSession(page) : null;
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const s = {
    page, errors, log, state, device,
    async open() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(3000);
    },
    async tap([x, y], wait = 1200) {
      if (cdp) {
        await send('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await send('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    scale: () => page.evaluate(() => Number(window.muapi?.Module?.ENV?.QT_SCALE_FACTOR ?? 1) || 1),
    screenTop: () => page.evaluate(() => Math.round(document.querySelector('#screen').getBoundingClientRect().top)),
    // Qt's windows on the page (the dialogs), with their titles
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              found.push({ title: e.querySelector('.window-name')?.textContent ?? '', x: Math.round(r.x), y: Math.round(r.y),
                w: Math.round(r.width), h: Math.round(r.height) });
            }
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    shot: (shot) => page.screenshot({ path: join(outDir, `${name}-${shot}.png`) }),
    close: () => context.close(),
  };
  return s;
}

// The two screenshots' pixels in a region (CSS pixels at a scale of 1), compared in the page
async function differing(page, a, b, [x, y, w, h]) {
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
    let n = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) n++;
    }
    return n;
  }, { a: `data:image/png;base64,${a.toString('base64')}`, b: `data:image/png;base64,${b.toString('base64')}`, x, y, w, h });
}

const dialogTitle = 'Add or remove instruments';
const hasDialog = (wins) => wins.some((w) => w.title === dialogTitle);

try {
  for (const name of names) {
    const s = await session(name);
    const { width, height } = s.device.viewport;
    const dpr = s.device.deviceScaleFactor ?? 1;
    await s.open();
    const start = await s.shot('01-start');

    if (beforeRun) {
      // Only the screenshot of the start, and on the desktop the dialog of the I key
      if (name === 'desktop') {
        await s.page.keyboard.press('i');
        await s.page.waitForTimeout(3000);
        const wins = await s.windows();
        await s.shot('02-key-i');
        writeFileSync(join(outDir, 'desktop-key-i.json'), JSON.stringify(wins, null, 2));
      }
      writeFileSync(join(outDir, `${name}-console.log`), s.log.join('\n'));
      await s.close();
      continue;
    }

    const before = BEFORE && existsSync(join(BEFORE, `${name}-01-start.png`)) ? readFileSync(join(BEFORE, `${name}-01-start.png`)) : null;
    const scale = await s.scale();
    const top = await s.screenTop();
    // A button in the window's logical pixels, on the page (CSS pixels)
    const onPage = (b) => ({ x: b.x * scale, y: top + b.y * scale, width: b.width * scale, height: b.height * scale });
    const middle = (b) => { const r = onPage(b); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; };

    if (name === 'desktop') {
      check(`${name}: no drawer buttons`, s.state.buttons === null, JSON.stringify(s.state.buttons));
      if (before) {
        const n = await differing(s.page, before, start, [0, 0, width, height]);
        check(`${name}: the page looks as before item 7e`, n === 0, `${n} pixels differ`);
      }
      await s.page.keyboard.press('i');
      await s.page.waitForTimeout(3000);
      const wins = await s.windows();
      await s.shot('02-key-i');
      check(`${name}: I opens "${dialogTitle}"`, hasDialog(wins), JSON.stringify(wins));
      check(`${name}: no page error`, s.errors.length === 0, s.errors.join('; '));
      writeFileSync(join(outDir, `${name}-console.log`), s.log.join('\n'));
      await s.close();
      continue;
    }

    const buttons = s.state.buttons ?? [];
    const touchScreen = Boolean(s.device.hasTouch);
    const expected = ['palettesPanel', 'instrumentsPanel', 'inspectorPanel', ...(touchScreen ? ['addInstruments'] : [])];
    check(`${name}: the drawer's buttons are ${expected.join(', ')}`, JSON.stringify(buttons.map((b) => b.name)) === JSON.stringify(expected),
      buttons.map((b) => `${b.name} "${b.text}"`).join(', '));
    check(`${name}: Palettes is current, first, at the score's left edge`, buttons[0]?.current === true && buttons[0]?.x === 0
      && buttons.slice(1).every((b) => !b.current), JSON.stringify(buttons[0]));
    const outside = buttons.filter((b) => { const r = onPage(b); return r.x < 0 || r.x + r.width > width + 0.5 || r.y + r.height > height; });
    check(`${name}: every button inside the page`, outside.length === 0, buttons.map((b) => JSON.stringify(onPage(b))).join(' '));
    if (touchScreen) {
      const small = buttons.filter((b) => onPage(b).height < 44 || onPage(b).width < 44);
      check(`${name}: every tab at least 44 × 44 px`, small.length === 0, buttons.map((b) => `${b.name} ${onPage(b).width}×${onPage(b).height}`).join(', '));
    }
    if (before && buttons[0] && !touchScreen) {
      // The Palettes button (the current one) where and as the one button was
      const r = onPage(buttons[0]);
      const n = await differing(s.page, before, start, [Math.floor(r.x * dpr), Math.floor(r.y * dpr), Math.ceil(r.width * dpr), Math.ceil(r.height * dpr)]);
      check(`${name}: the Palettes button looks and sits as the one button before item 7e`, n === 0, `${n} pixels differ`);
    }

    // Layout: the drawer on Layout, then closed by a tap outside it
    const layout = buttons.find((b) => b.name === 'instrumentsPanel');
    if (layout) {
      await s.tap(middle(layout));
      await s.shot('02-layout');
      check(`${name}: a tap on Layout opens the drawer on Layout`, s.state.panels?.current === 'instrumentsPanel' && s.state.panels?.open,
        JSON.stringify(s.state.panels));
      await s.tap([width - 20, Math.round(height / 2)]);
      check(`${name}: a tap outside closes it`, s.state.panels?.open === false, JSON.stringify(s.state.panels));
      const again = s.state.buttons ?? [];
      check(`${name}: the buttons come back, Layout current`, again.find((b) => b.current)?.name === 'instrumentsPanel'
        && again.length === buttons.length, again.map((b) => `${b.name}${b.current ? '*' : ''}`).join(', '));
      await s.shot('03-closed');
    }

    const add = (s.state.buttons ?? []).find((b) => b.name === 'addInstruments');
    if (add) {
      await s.tap(middle(add), 3500);
      const wins = await s.windows();
      await s.shot('04-add-instruments');
      check(`${name}: a tap on "Add/remove instruments" opens "${dialogTitle}"`, s.state.added === 1 && hasDialog(wins), JSON.stringify(wins));
      // Lote L of docs/TABLET.md: upright on a tablet the dialog takes the page's height, the list of instruments shows
      // at least seven rows (30 logical px each; it showed 3½), "Your score" two to four with its up and down buttons,
      // and OK and Cancel are inside the dialog and the page (InstrumentsDialog.qml logs "instruments dialog layout:")
      const logged = s.log.filter((t) => t.includes('instruments dialog layout: ')).at(-1);
      const L = logged ? JSON.parse(logged.slice(logged.indexOf('{'), logged.lastIndexOf('}') + 1)) : null;
      writeFileSync(join(outDir, `${name}-dialog-layout.json`), JSON.stringify(L, null, 2));
      if (L && L.stacked && name !== 'phone') {
        const rows = L.instrumentsList ? L.instrumentsList[3] / 30 : 0;
        const [, dy, , dh] = L.dialog ?? [0, 0, 0, 0];
        const ys = L.yourScore;
        check(`${name}: upright, the list of instruments shows at least seven rows, "Your score" two to four, with its arrows`,
          rows >= 7 && L.onScoreRows >= 2 && L.onScoreRows <= 4 && Boolean(L.up && L.down && ys)
            && L.up[1] >= ys[1] && L.down[1] + L.down[3] <= ys[1] + ys[3],
          `${rows.toFixed(2)} rows; your score ${L.onScoreRows} rows ${JSON.stringify(ys)}, add ${JSON.stringify(L.add)} beside the title: ${L.addBesideTitle}`);
        check(`${name}: upright, OK and Cancel inside the dialog, the dialog inside the page`,
          Boolean(L.buttons) && L.buttons[1] + L.buttons[3] <= dy + dh && top + (dy + dh) * scale <= height + 1,
          `buttons ${JSON.stringify(L.buttons)}, dialog ${JSON.stringify(L.dialog)}`);
      }
      await s.page.keyboard.press('Escape');
      await s.page.waitForTimeout(1500);
      check(`${name}: Esc closes it`, !hasDialog(await s.windows()));
    }

    check(`${name}: no page error`, s.errors.length === 0, s.errors.join('; '));
    writeFileSync(join(outDir, `${name}-console.log`), s.log.join('\n'));
    await s.close();
  }
} finally {
  await browser.close();
}

if (!beforeRun) {
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
