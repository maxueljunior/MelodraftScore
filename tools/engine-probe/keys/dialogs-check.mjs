// Item 7a (docs/PARIDADE.md): the app's dialogs on a tablet, upright and on its side. Opens each dialog the app
// has (by its action, as a menu item or a key would, with a score open and, for the ones that need it, a note
// selected), on the desktop of the other checks (1600×1000, the size each dialog asks for, in logical px) and on
// the four tablets of items 4a and 4b (iPad and Galaxy Tab S9, upright and on their side, at the touch scale 1.5),
// and records, for each: whether it opened, its window (Qt's .qt-decorated-window in the shadow root) against the
// page, the size it got against the size it asked for (narrowed: a QML dialog then moves under a finger, item 4a;
// a widget dialog is cut, topleveldialog.cpp), and its title bar and close button (Qt's own, in the DOM).
// Keeps a screenshot of each in <outDir> and everything in <outDir>/dialogs.json; the survey's table is
// <outDir>/survey.md, and the checks of item 7a1 (the title bars at a finger's size on a tablet, Qt's own on the
// desktop) are in <outDir>/results.json. CLOSE=tap closes each dialog by a finger on its close button (when the
// button is on the page) and checks that it closed; WANTED=<dialogs.json> takes the desktop's sizes from an earlier
// run. BASE=<address> and SCORE=<file> change the site and the score.
// Items 7a2 and 7a3: on a tablet every dialog has to be inside the page, its close button too; a widget dialog the
// app moved into a scroll area (it logs "a dialog larger than the page") has its content moved by a finger, and a
// screenshot of it at the end of its content (<device>-<case>-end.png; FINGER=0 skips this). BASELINE=<dialogs.json
// of a run before a change>: each dialog on the desktop where it was, as large as it was.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/dialogs-check.mjs <outDir> [device ...] [--only=<case,case>]
//   devices: desktop ipad ipad-land tab tab-land (all by default), and desktop-small (only when named)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith('--')) ?? '.cache/dialogs-check');
mkdirSync(outDir, { recursive: true });
const only = (args.find((a) => a.startsWith('--only='))?.slice(7).split(',')) ?? null;
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SCORE = resolve(process.env.SCORE ?? 'tests/fixtures/editor/real-wizard.mscz');

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  // item 7a2: a computer with a mouse in a small browser window (lower than Style), not a touch screen
  'desktop-small': { viewport: { width: 1024, height: 640 } },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const deviceNames = args.filter((a) => !a.startsWith('--')).slice(1);
const devices = deviceNames.length ? deviceNames : Object.keys(DEVICES).filter((n) => n !== 'desktop-small');

// Each dialog: the action that opens it, the text its title bar has, the kind (QML: StyledDialogView, which
// item 4a lets a finger move inside a narrowed dialog; widget: a QDialog, fitted into the page since item 7a2,
// its content in a scroll area where it is larger, webdialogfit.cpp),
// and what has to be selected first ('note': the first note or rest; 'all': everything; 'text': a staff text being
// typed; 'edit': a change made, so that File > Close asks), or 'home': opened from the Home page, before the score
const CASES = [
  { id: 'newscore', action: 'file-new', title: 'New score', kind: 'qml', home: true },
  { id: 'preferences', action: 'preference-dialog', title: 'Preferences', kind: 'qml' },
  { id: 'style', action: 'edit-style', title: 'Style', kind: 'widget' },
  { id: 'pagesettings', action: 'page-settings', title: 'Page settings', kind: 'widget' },
  { id: 'parts', action: 'parts', title: 'Parts', kind: 'qml' },
  { id: 'export', action: 'file-export', title: 'Export', kind: 'qml' },
  { id: 'properties', action: 'project-properties', title: 'Project properties', kind: 'qml' },
  { id: 'instruments', action: 'instruments', title: 'Instruments', kind: 'qml' },
  { id: 'masterpalette', action: 'masterpalette', title: 'Master palette', kind: 'widget' },
  { id: 'specialchars', action: 'show-keys', title: 'Special characters', kind: 'widget', select: 'text' },
  { id: 'workspaces', action: 'configure-workspaces', title: '', kind: 'qml' },
  { id: 'newworkspace', action: 'create-workspace', title: '', kind: 'qml' },
  { id: 'playbacksetup', action: 'playback-setup', title: '', kind: 'qml' },
  { id: 'grid', action: 'config-raster', title: '', kind: 'qml' },
  { id: 'transpose', action: 'transpose', title: 'Transpose', kind: 'widget', select: 'note' },
  { id: 'breaks', action: 'measures-per-system', title: 'breaks', kind: 'widget', select: 'all' },
  { id: 'insertmeasures', action: 'insert-measures', title: '', kind: 'qml', select: 'note' },
  { id: 'staffproperties', action: 'staff-properties', title: 'Staff/Part properties', kind: 'widget', select: 'note' },
  { id: 'measureproperties', action: 'measure-properties', title: 'Measure properties', kind: 'widget', select: 'note' },
  { id: 'tuplet', action: 'tuplet-dialog', title: 'Tuplet', kind: 'widget', select: 'note' },
  { id: 'selectmore', action: 'select-dialog', title: 'Select', kind: 'widget', select: 'note' },
  { id: 'question', action: 'file-close', title: '', kind: 'qml', select: 'edit', layout: { buttons: 3 } },
  // lote K of docs/TABLET.md: a message of one button ("No note or rest selected": Add > Lyrics with the first
  // element, the start barline, selected)
  { id: 'message', action: 'lyrics', title: '', kind: 'qml', select: 'first', layout: { buttons: 1 } },
];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

async function session(name) {
  const d = DEVICES[name];
  const context = await browser.newContext({ ...d, locale: process.env.LOCALE ?? 'en-US' }); // LOCALE=de-DE: the app in German (item 7f1), longer buttons
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const cdp = d.hasTouch ? await context.newCDPSession(page) : null;
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const s = {
    page, errors, log, d, name,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
    },
    async open() {
      await s.load();
      await s.score();
    },
    async score() {
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(SCORE), { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 800) {
      if (cdp) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    // A finger drawn from one point to another in steps, held still before it lifts (no fling: the content stops
    // where the finger stopped), or flung (lifted while moving)
    async swipe([x0, y0], [x1, y1], { steps = 12, hold = 400, wait = 700 } = {}) {
      await touch('touchStart', [[x0, y0]]);
      for (let i = 1; i <= steps; i++) {
        await page.waitForTimeout(25);
        await touch('touchMove', [[Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps)]]);
      }
      if (hold) await page.waitForTimeout(hold);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 700) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 2500) {
      await page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
      await page.waitForTimeout(wait);
    },
    scale: () => page.evaluate(() => Number(window.muapi?.Module?.ENV?.QT_SCALE_FACTOR ?? 1) || 1),
    // Where Qt's screen starts, under the page's bar: above it a window is cut (the screen hides what overflows it)
    screenTop: () => page.evaluate(() => Math.round(document.querySelector('#screen').getBoundingClientRect().top)),
    // Qt's windows on the page, shown ones: the decorated window (frame and title bar), the window itself, the
    // title bar and its buttons, with the stacking order Qt gives (z-index) and the title
    windows: () => page.evaluate(() => {
      const found = [];
      const rect = (e) => {
        const r = e.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      };
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              const bar = e.querySelector(':scope > .title-bar');
              const win = e.querySelector(':scope > .qt-window');
              const buttons = bar ? [...bar.querySelectorAll('.image-button')].filter((b) => getComputedStyle(b).display !== 'none').map(rect) : [];
              found.push({
                ...rect(e),
                z: Number(e.style.zIndex) || 0,
                classes: e.className,
                title: e.querySelector('.window-name')?.textContent ?? '',
                bar: bar && getComputedStyle(bar).display !== 'none' ? rect(bar) : null,
                window: win ? rect(win) : null,
                buttons,
              });
            }
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    async shot(file) {
      await page.screenshot({ path: join(outDir, `${name}-${file}.png`), scale: 'css' });
    },
    close: () => context.close(),
  };
  return s;
}

const mainWindow = (wins) => wins.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), wins[0]);
const describe = (w) => (w ? `${w.x},${w.y} ${w.w}x${w.h}` : 'none');

const results = [];

async function select(s, how) {
  if (!how || how === 'none') return;
  // The first note or rest: Escape, then Right from nothing selected picks the first chord or rest (as in the real app)
  await s.key('Escape', 300);
  if (how === 'all') {
    await s.dispatch('notation-select-all', 800);
    return;
  }
  await s.dispatch('first-element', 500);
  if (how === 'first') return; // the first element (the clef)
  await s.dispatch('notation-move-right', 800);
  if (how === 'text') {
    // a staff text being typed: Special characters is for text editing
    await s.dispatch('staff-text', 1200);
  }
  if (how === 'edit') {
    // a change, so that File > Close asks "Do you want to save changes…"
    await s.dispatch('pad-note-8', 800);
  }
}

// CLOSE=tap: the dialog is closed by a finger on its close button (the last button of its title bar), when the
// button is on the page; the result says whether it closed. Then Escape, for what is left.
async function closeDialog(s, baseline, r = null) {
  if (process.env.CLOSE === 'tap' && r?.buttons?.length) {
    const [x, y, w, h] = r.buttons[r.buttons.length - 1];
    const [W, H] = r.page;
    const cx = Math.round(x + w / 2);
    const cy = Math.round(y + h / 2);
    if (cx > 0 && cx < W && cy > 0 && cy < H) {
      await s.tap([cx, cy], 1500);
      const left = await s.windows();
      r.closedByTap = left.length <= baseline;
      if (!r.closedByTap) {
        console.log(`    windows left: ${left.map((w) => `${describe(w)} "${w.title}" z ${w.z}`).join('; ')}`);
        await s.shot(`${r.id}-after-tap`);
      }
    } else {
      r.closedByTap = 'off the page';
    }
    console.log(`    close button tapped: ${r.closedByTap}`);
  }
  for (let i = 0; i < 3; i++) {
    const wins = await s.windows();
    if (wins.length <= baseline) return true;
    await s.key('Escape', 900);
  }
  return (await s.windows()).length <= baseline;
}

// How many pixels differ between two screenshots of the same size (PNG buffers), decoded by the page
async function differing(page, a, b) {
  return page.evaluate(async ([pa, pb]) => {
    const decode = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height).data;
    };
    const [da, db] = [await decode(pa), await decode(pb)];
    if (da.length !== db.length) return -1;
    let n = 0;
    for (let i = 0; i < da.length; i += 4) {
      if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 48) n++;
    }
    return n;
  }, [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`]);
}

// Item 7a2: a widget dialog larger than the page is as large as the page, and its content scrolls under a finger.
// Its window on the screen, then a finger drawn up and to the left from the middle and held (the content follows
// it and stops there), and a few flings the same way, to the end of the content (OK and Cancel, at its bottom right).
// Only where the app says its content scrolls ("a dialog's content scrolls by <x> sideways and <y> up and down"; a
// content that squeezes into the dialog doesn't). Where the first drag moved nothing, a second one from the upper
// left part (a drag that starts on a text box of several lines doesn't scroll the dialog: see EVIDENCE.md).
async function fingerScroll(s, c, r) {
  const { width: W, height: H } = s.d.viewport;
  const [wx, wy, ww, wh] = r.window;
  const x0 = Math.max(0, wx);
  const y0 = Math.max(r.screenTop, wy);
  const clip = { x: x0, y: y0, width: Math.min(W, wx + ww) - x0, height: Math.min(H, wy + wh) - y0 };
  if (clip.width < 40 || clip.height < 40) return;
  const shoot = () => s.page.screenshot({ clip, scale: 'css' });
  if (!r.scrollRange || (r.scrollRange[0] === 0 && r.scrollRange[1] === 0)) {
    console.log('    finger: nothing to scroll (the content fits)');
    return;
  }
  let cx = Math.round(clip.x + clip.width / 2);
  let cy = Math.round(clip.y + clip.height / 2);
  // along the way the content scrolls: Qt's scroller drops a drag that goes as much the way the content can't
  // scroll (a drag at 45° over a content that scrolls only sideways moved nothing), as a finger would mostly not do
  const dx = r.scrollRange[0] > 0 ? Math.round(Math.min(200, clip.width / 3)) : 0;
  const dy = r.scrollRange[1] > 0 ? Math.round(Math.min(200, clip.height / 3)) : 0;
  r.scrolledPixels = [];
  for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.3]]) {
    cx = Math.round(clip.x + clip.width * fx);
    cy = Math.round(clip.y + clip.height * fy);
    const before = await shoot();
    await s.swipe([cx + dx / 2, cy + dy / 2], [cx - dx / 2, cy - dy / 2], { wait: 900 });
    const after = await shoot();
    r.scrolledPixels.push(await differing(s.page, before, after));
    r.scrolled = r.scrolledPixels[r.scrolledPixels.length - 1] > 400;
    if (r.scrolled) break;
  }
  // the windows after the finger: the dialog still open (the finger pressed nothing in it)
  r.stillOpen = (await s.windows()).some((w) => w.x === r.frame[0] && w.y === r.frame[1] && w.w === r.frame[2] && w.h === r.frame[3]);
  // the flings from the middle (not from near the window's edge, where a finger resizes the window)
  cx = Math.round(clip.x + clip.width / 2);
  cy = Math.round(clip.y + clip.height / 2);
  for (let i = 0; i < Number(process.env.FLINGS ?? 6); i++) {
    await s.swipe([cx + dx, cy + dy], [cx - dx, cy - dy], { steps: 6, hold: 0, wait: 300 });
    // SHOTS=1: a screenshot and the windows after each fling
    if (process.env.SHOTS) {
      await s.shot(`${c.id}-fling${i}`);
      console.log(`    after fling ${i}: ${(await s.windows()).map((w) => `${describe(w)} "${w.title}"`).join('; ')}`);
    }
  }
  await s.page.waitForTimeout(Number(process.env.SETTLE ?? 1500));
  await s.shot(`${c.id}-end`);
  console.log(`    finger: ${r.scrolledPixels.join(', then ')} pixels changed${r.stillOpen ? '' : ', the dialog CLOSED'}`);
}

async function measure(s, c, scale) {
  const { width: W, height: H } = s.d.viewport;
  await select(s, c.select);
  const before = await s.windows();
  const logBefore = s.log.length;
  await s.dispatch(c.action, 3000);
  const after = await s.windows();
  const added = after.filter((w) => !before.some((b) => b.x === w.x && b.y === w.y && b.w === w.w && b.h === w.h && b.z === w.z));
  // lote O of docs/TABLET.md: the dialog, not a frameless native window made inside it (since lote G the Style page's
  // Qt Quick parts are such windows, made when it opens, above it); a frameless window only when nothing else opened
  const framed = added.filter((w) => !w.classes.split(' ').includes('frameless'));
  const dlg = (framed.length ? framed : added).sort((a, b) => b.z - a.z)[0] ?? null;
  await s.shot(c.id);
  const top = await s.screenTop();
  const r = { device: s.name, id: c.id, action: c.action, kind: c.kind, scale, page: [W, H], screenTop: top, opened: Boolean(dlg) };
  if (dlg) {
    Object.assign(r, {
      title: dlg.title,
      frame: [dlg.x, dlg.y, dlg.w, dlg.h],
      window: dlg.window && [dlg.window.x, dlg.window.y, dlg.window.w, dlg.window.h],
      bar: dlg.bar && [dlg.bar.x, dlg.bar.y, dlg.bar.w, dlg.bar.h],
      buttons: dlg.buttons.map((b) => [b.x, b.y, b.w, b.h]),
      // Inside Qt's screen, the page under its bar (Qt's element has a 4 px border outside the window and a resize
      // outline around it)
      inside: dlg.x >= -4 && dlg.y >= top - 4 && dlg.x + dlg.w <= W + 4 && dlg.y + dlg.h <= H + 4,
      // its title bar wholly on the screen (not under the page's bar)
      barShown: Boolean(dlg.bar) && dlg.bar.y >= top,
      classes: dlg.classes,
      // item 7a2: the app wrote that it fitted this dialog into the page with its content in a scroll area
      scrollArea: s.log.slice(logBefore).some((l) => l.includes('a dialog larger than the page')),
    });
    const ranges = s.log.slice(logBefore).map((l) => l.match(/a dialog's content scrolls by (\d+) sideways and (\d+) up and down/)).filter(Boolean);
    if (ranges.length) r.scrollRange = ranges[ranges.length - 1].slice(1, 3).map(Number);
    const close = r.buttons[r.buttons.length - 1];
    r.closeOnPage = Boolean(close) && close[0] >= 0 && close[1] >= top && close[0] + close[2] <= W && close[1] + close[3] <= H;
    // lote K: a question's places, as the app logs them on a touch screen (StandardDialog.qml, "question layout:")
    if (c.layout) {
      const logged = s.log.slice(logBefore).map((l) => l.match(/question layout: (\{.*\})/)).filter(Boolean);
      if (logged.length) r.layout = JSON.parse(logged[logged.length - 1][1]);
      if (r.layout) console.log(`    layout: ${JSON.stringify(r.layout)}`);
    }
  }
  results.push(r);
  console.log(`  ${c.id}: ${dlg ? `${describe(dlg)} "${dlg.title}" window ${describe(dlg.window)} bar ${describe(dlg.bar)} buttons ${dlg.buttons.map(describe).join(' ')}${r.inside ? '' : ' OUTSIDE'}${r.scrollArea ? ` (in a scroll area, range ${r.scrollRange?.join(',')})` : ''}` : 'did not open'}`);
  if (dlg && r.scrollArea && s.d.hasTouch && process.env.FINGER !== '0') await fingerScroll(s, c, r);
  return r;
}

for (const name of devices) {
  const s = await session(name);
  await s.load();
  const scale = await s.scale();
  const { width: W, height: H } = s.d.viewport;
  console.log(`${name}: ${W}x${H}, scale ${scale}`);
  // The Home page's dialogs first (File > New with a score open opens a new tab on the web, item 2b)
  let baseline = (await s.windows()).length;
  for (const c of CASES.filter((x) => x.home && (!only || only.includes(x.id)))) {
    const r = await measure(s, c, scale);
    await closeDialog(s, baseline, r);
  }
  await s.score();
  baseline = (await s.windows()).length;
  const cases = CASES.filter((x) => !x.home && (!only || only.includes(x.id)));
  for (const c of cases) {
    const r = await measure(s, c, scale);
    const closed = await closeDialog(s, baseline, r);
    if ((!closed || c.id === 'question') && c !== cases[cases.length - 1]) {
      // a dialog Escape doesn't close (or File > Close went on to the Home page): the page again
      console.log(`  (${c.id}: page loaded again)`);
      await s.open();
      baseline = (await s.windows()).length;
    }
  }
  if (s.errors.length) console.log(`  page errors: ${s.errors.join('; ')}`);
  writeFileSync(join(outDir, `${name}-console.txt`), s.log.join('\n'));
  await s.close();
}
await browser.close();

// What each dialog asks for (the desktop at scale 1: logical px) against what it got on each tablet
// (WANTED=<dialogs.json of an earlier run with the desktop>, when this run has no desktop)
const desktopRuns = [...results, ...(process.env.WANTED ? JSON.parse(readFileSync(resolve(process.env.WANTED), 'utf8')) : [])];
const wanted = Object.fromEntries(desktopRuns.filter((r) => r.device === 'desktop' && r.window).map((r) => [r.id, r.window]));
for (const r of results) {
  if (r.device === 'desktop' || !r.window || !wanted[r.id]) continue;
  const [, , ww, wh] = wanted[r.id];
  r.wantedCss = [Math.round(ww * r.scale), Math.round(wh * r.scale)];
  r.narrowed = [r.window[2] < r.wantedCss[0] - 4, r.window[3] < r.wantedCss[1] * 0.9];
}
writeFileSync(join(outDir, 'dialogs.json'), JSON.stringify(results, null, 1));

const lines = ['| dialog | kind | device | opened | frame (CSS px) | asks for (CSS px) | narrowed | inside | title bar h | buttons | closed by a tap |', '|---|---|---|---|---|---|---|---|---|---|---|'];
for (const r of results) {
  lines.push(`| ${r.id} | ${r.kind} | ${r.device} | ${r.opened ? 'yes' : 'no'} | ${r.frame ? r.frame.join(',') : ''} | ${r.wantedCss ? r.wantedCss.join('×') : ''} | ${r.narrowed ? `${r.narrowed[0] ? 'width' : ''}${r.narrowed[1] ? ' height' : ''}` : ''} | ${r.opened ? (r.inside ? 'yes' : 'NO') : ''} | ${r.bar ? r.bar[3] : ''} | ${r.buttons ? r.buttons.map((b) => `${b[2]}×${b[3]}`).join(' ') : ''} | ${r.closedByTap ?? ''} |`);
}
writeFileSync(join(outDir, 'survey.md'), `${lines.join('\n')}\n`);
console.log(`${results.length} records, ${results.filter((r) => r.opened).length} opened`);

// The checks of item 7a1 (the title bars): every dialog opens; on a tablet its title bar is 44 px high and its close
// button at least 44 by 40; with CLOSE=tap, a dialog whose close button is on the page closes by a finger on it;
// on the desktop, Qt's own bar (22 px, buttons of 18), as before. A dialog that doesn't fit the page (7a2, 7a3) is
// listed, not failed.
const baseline = process.env.BASELINE
  ? Object.fromEntries(JSON.parse(readFileSync(resolve(process.env.BASELINE), 'utf8')).filter((r) => r.device === 'desktop' && r.frame).map((r) => [r.id, r.frame]))
  : {};
const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
for (const r of results) {
  const label = `${r.device} ${r.id}`;
  check(`${label}: opens`, r.opened);
  if (!r.opened) continue;
  const close = r.buttons[r.buttons.length - 1];
  if (!DEVICES[r.device].hasTouch) {
    check(`${label}: Qt's own title bar on the desktop (22 px, close button 18×18)`, r.bar?.[3] === 22 && close?.[2] === 18 && close?.[3] === 18, `bar ${r.bar?.[3]}, close ${close?.slice(2).join('×')}`);
    // BASELINE=<dialogs.json of a run before a change>: on the desktop each dialog where it was, at its size
    if (r.device === 'desktop' && baseline[r.id]) check(`${label}: where and as large as before (${baseline[r.id].join(',')})`, r.frame.join(',') === baseline[r.id].join(','), r.frame.join(','));
    if (r.device === 'desktop') check(`${label}: content not moved into a scroll area on the desktop`, !r.scrollArea);
    // item 7a2: a browser window smaller than a dialog: the dialog inside it, its content in a scroll area (wheel and bars)
    else check(`${label}: inside the page, the close button too`, r.inside && r.barShown && r.closeOnPage, `frame ${r.frame.join(',')}${r.scrollArea ? `, in a scroll area, range ${r.scrollRange?.join(',')}` : ''}`);
  } else {
    check(`${label}: title bar of 44 px and a close button of at least 44×40`, r.bar?.[3] === 44 && close?.[2] >= 44 && close?.[3] >= 40, `bar ${r.bar?.[3]}, close ${close?.slice(2).join('×')}`);
    // items 7a2 and 7a3: inside the page under its bar, the close button too
    check(`${label}: inside the page`, r.inside && r.barShown, `frame ${r.frame.join(',')}, screen from y ${r.screenTop}`);
    check(`${label}: close button on the page`, r.closeOnPage, close?.join(','));
    if (process.env.CLOSE === 'tap') check(`${label}: closes by a finger on its close button`, r.closedByTap === true, String(r.closedByTap));
    if (r.scrollArea && r.scrolled !== undefined) {
      check(`${label}: its content moves under a finger, and the dialog stays open`, r.scrolled && r.stillOpen, `${r.scrolledPixels.join(', then ')} pixels changed${r.stillOpen ? '' : ', closed'}`);
    }
    // lote K: a question (or a message) laid out inside the page: no sideways scrolling, its texts whole, its buttons
    // inside the dialog and the page, at a finger's size; narrowed (laid out at the width it got) only where it is
    // wider than the page (the question on the Android tablet upright), as the tag where it fits
    const c = CASES.find((x) => x.id === r.id);
    if (c?.layout) {
      const L = r.layout;
      check(`${label}: its places logged`, Boolean(L));
      if (!L) continue;
      const [dx, , dw] = L.dialog;
      const [sw] = L.screen;
      const within = (q) => Boolean(q) && q[0] >= Math.max(0, dx) - 1 && q[0] + q[2] <= Math.min(sw, dx + dw) + 1;
      check(`${label}: no scrolling sideways`, !L.sideways, `dialog ${L.dialog.join(',')}, screen ${L.screen.join('×')}`);
      const expectCompact = r.id === 'question' && r.device === 'tab';
      check(`${label}: ${expectCompact ? 'laid out at the width it got' : 'as in the tag (not narrowed)'}`, L.compact === expectCompact, `compact ${L.compact}`);
      check(`${label}: its texts whole, inside the dialog`, !L.titleTruncated && !L.textTruncated && (!L.title || within(L.title)) && (!L.text || within(L.text)),
        `title ${L.title?.join(',')} (${L.titleLines} lines), text ${L.text?.join(',')} (${L.textLines} lines)`);
      check(`${label}: ${c.layout.buttons} button(s) inside the dialog and the page`, L.buttons.length === c.layout.buttons && L.buttons.every((b) => within(b.rect)),
        L.buttons.map((b) => `${b.text} ${b.rect?.join(',')}`).join('; '));
      check(`${label}: buttons at a finger's size (44 CSS px)`, L.buttons.every((b) => b.rect && Math.min(b.rect[2], b.rect[3]) * r.scale >= 44),
        L.buttons.map((b) => `${b.rect?.slice(2).map((v) => Math.round(v * r.scale)).join('×')}`).join(' '));
    }
  }
}
const outside = results.filter((r) => r.opened && !r.inside).map((r) => `${r.device} ${r.id}`);
console.log(`not inside the page: ${outside.join(', ') || 'none'}`);
console.log(`content in a scroll area (item 7a2): ${results.filter((r) => r.scrollArea).map((r) => `${r.device} ${r.id}`).join(', ') || 'none'}`);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(checks, null, 1));
const failed = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - failed} of ${checks.length} passed`);
process.exitCode = failed ? 1 : 0;
