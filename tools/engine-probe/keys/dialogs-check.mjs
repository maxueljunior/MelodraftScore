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
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/dialogs-check.mjs <outDir> [device ...] [--only=<case,case>]
//   devices: desktop ipad ipad-land tab tab-land (all by default)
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
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'ipad-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const deviceNames = args.filter((a) => !a.startsWith('--')).slice(1);
const devices = deviceNames.length ? deviceNames : Object.keys(DEVICES);

// Each dialog: the action that opens it, the text its title bar has, the kind (QML: StyledDialogView, which
// item 4a lets a finger move inside a narrowed dialog; widget: a QDialog, topleveldialog.cpp, cut when narrowed),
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
  { id: 'question', action: 'file-close', title: '', kind: 'qml', select: 'edit' },
];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

async function session(name) {
  const d = DEVICES[name];
  const context = await browser.newContext({ ...d, locale: 'en-US' });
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
      r.closedByTap = (await s.windows()).length <= baseline;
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

async function measure(s, c, scale) {
  const { width: W, height: H } = s.d.viewport;
  await select(s, c.select);
  const before = await s.windows();
  await s.dispatch(c.action, 3000);
  const after = await s.windows();
  const added = after.filter((w) => !before.some((b) => b.x === w.x && b.y === w.y && b.w === w.w && b.h === w.h && b.z === w.z));
  const dlg = added.sort((a, b) => b.z - a.z)[0] ?? null;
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
    });
  }
  results.push(r);
  console.log(`  ${c.id}: ${dlg ? `${describe(dlg)} "${dlg.title}" window ${describe(dlg.window)} bar ${describe(dlg.bar)} buttons ${dlg.buttons.map(describe).join(' ')}${r.inside ? '' : ' OUTSIDE'}` : 'did not open'}`);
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
  if (r.device === 'desktop') {
    check(`${label}: Qt's own title bar on the desktop (22 px, close button 18×18)`, r.bar?.[3] === 22 && close?.[2] === 18 && close?.[3] === 18, `bar ${r.bar?.[3]}, close ${close?.slice(2).join('×')}`);
  } else {
    check(`${label}: title bar of 44 px and a close button of at least 44×40`, r.bar?.[3] === 44 && close?.[2] >= 44 && close?.[3] >= 40, `bar ${r.bar?.[3]}, close ${close?.slice(2).join('×')}`);
    if (process.env.CLOSE === 'tap' && r.closedByTap !== 'off the page') check(`${label}: closes by a finger on its close button`, r.closedByTap === true, String(r.closedByTap));
  }
}
const outside = results.filter((r) => r.opened && !r.inside).map((r) => `${r.device} ${r.id}`);
console.log(`not inside the page (items 7a2 and 7a3): ${outside.join(', ') || 'none'}`);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(checks, null, 1));
const failed = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - failed} of ${checks.length} passed`);
process.exitCode = failed ? 1 : 0;
