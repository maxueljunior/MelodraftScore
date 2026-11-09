// Item 2f6: View > Workspaces, View > Restore the default layout, the status bar's Workspace button, and the
// open panels kept in the workspace between visits, as the real app keeps them (keys/editor/workspaces-*-real.txt
// with play-real.ps1 -workspaces, on real-keys.mscz). In real Chrome, 1600×1000 with a mouse, then the iPad of
// item 6 (touch): the same layout comes back after a reload, in the same browser profile, from the workspace
// file the page keeps in localStorage (distr/keptfiles.js). Keeps screenshots, the kept .mws files and
// results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/workspaces-check.mjs <outDir> [explore]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/workspaces-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const BASE = 'http://localhost:8091/';
const KEPT = 'kept-file:/files/data/workspaces/';
const MARK = '\u0000base64:';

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
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// One browser profile (a context): its localStorage lasts across the page's reloads, as a user's does
async function profile(deviceName, query = '') {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  let log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const size = DEVICES[deviceName].viewport;
  let shots = 0;
  const p = {
    page, errors, name: deviceName,
    log: () => log,
    async open() {
      log = [];
      // Item 4a raised the tablet's scale to 1.5; the iPad's places here were read at 1.4, which ?scale=1.4 keeps
      const atScale = [query, deviceName.startsWith('tablet') && !/scale=/.test(query) ? 'scale=1.4' : ''].filter(Boolean).join('&');
      await page.goto(`${BASE}${atScale ? `?${atScale}` : ''}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async click([x, y], wait = 700) {
      if (DEVICES[deviceName].hasTouch) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async move([x, y], wait = 700) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 700) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async type(text, wait = 500) {
      await page.keyboard.type(text, { delay: 60 });
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 900) {
      await page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
      await page.waitForTimeout(wait);
    },
    async shot(file) {
      const png = await page.screenshot({ path: join(outDir, `${deviceName}-${String(++shots).padStart(2, '0')}-${file}.png`), scale: 'css' });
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
    // The workspaces the page keeps: their names, and the web's layout of the notation page in each
    async kept(tag) {
      const entries = await page.evaluate((prefix) => Object.keys(localStorage).filter((k) => k.startsWith(prefix))
        .map((k) => [k.slice(prefix.length), localStorage.getItem(k)]), KEPT);
      const out = {};
      for (const [file, value] of entries) {
        const bytes = value.startsWith(MARK) ? Buffer.from(value.slice(MARK.length), 'base64') : Buffer.from(value);
        if (tag) writeFileSync(join(outDir, `${deviceName}-${tag}-${file}`), bytes);
        const zip = unzipSync(new Uint8Array(bytes));
        const states = zip.ui_states ? JSON.parse(strFromU8(zip.ui_states)) : {};
        out[file.replace(/\.mws$/, '')] = {
          files: Object.keys(zip).sort(),
          notation: states.Notation ? (JSON.parse(states.Notation).webPanels ?? 'not the web form') : (states.Notation === '' ? 'empty' : 'none'),
          meta: strFromU8(zip['META-INF/metadata.xml'] ?? new Uint8Array()),
        };
      }
      return out;
    },
    settings: () => page.evaluate(() => localStorage.getItem('kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini') ?? ''),
    // The layout the app showed from the workspace at the start (WebWorkspaceLayout's log)
    shownLayout() {
      const line = [...log].reverse().find((l) => l.includes("the workspace's layout: "));
      return line ? JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)).webPanels : null;
    },
    close: () => context.close(),
  };
  return p;
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const dark = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (px(img, x, y).reduce((t, v) => t + v, 0) / 3 < 110) n++;
  return n;
};
// Equal as data (the app writes the keys of a JSON object sorted)
const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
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
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

if (process.argv[3] === 'explore') {
  const p = await profile(process.argv[4] ?? 'desktop');
  await p.open();
  await p.shot('start');
  await p.click([97, 55]);
  await p.shot('view');
  await p.move([168, 571]);
  await p.shot('workspaces');
  await p.key('Escape');
  await p.key('Escape');
  console.log(p.log().filter((l) => /workspace|\[js\] kept/i.test(l)).join('\n'));
  console.log(JSON.stringify(await p.kept('explore'), null, 1));
  console.log(p.errors);
  await p.close();
  await browser.close();
  process.exit(0);
}

// Panel names (appshelltypes.h)
const PALETTES = 'palettesPanel';
const LAYOUT = 'instrumentsPanel';
const PROPERTIES = 'inspectorPanel';
const NOTE_INPUT = 'noteInputBar';
const PLAYBACK = 'playbackToolBar';
const MIXER = 'mixerPanel';
const STATUS = 'notationStatusBar';

// The web's places in 1600×1000 (from the explore screenshots): the View menu, its Workspaces submenu and the
// last item; in the submenu, the workspaces from y 570 (32 apart), then a separator, Edit workspaces… and
// Create new workspace; the status bar's Workspace button
const VIEW = [97, 55];
const VIEW_WORKSPACES = [168, 571];
const VIEW_RESTORE = [221, 636];
const submenu = (count) => ({ first: [450, 570], second: [450, 602], edit: [482, 570 + 32 * count + 1], create: [496, 570 + 32 * count + 33] });
const STATUS_WORKSPACE = [1100, 986];
// The Create button of the "Create new workspace" dialog (over the mixer, open by then)
const CREATE_BUTTON = [877, 594];
// The Edit workspaces… dialog: the second row of the list, the delete button and Select
const EDIT_DIALOG = { tablet: [542, 452], remove: [1093, 300], select: [897, 786] };

async function openWorkspacesMenu(p) {
  await p.click(VIEW);
  await p.move([140, 571], 300);
  await p.move(VIEW_WORKSPACES, 900);
}

try {
  // 1. A first visit: the built-in Default workspace, and nothing written for the default layout
  const a = await profile('desktop');
  await a.open();
  let kept = await a.kept();
  check('first visit: no page error, and no workspace written for the default layout', a.errors.length === 0 && !kept.Default?.notation?.leftTabs, JSON.stringify(kept));
  await openWorkspacesMenu(a);
  await a.shot('view-workspaces');
  await a.key('Escape');
  await a.key('Escape');
  await a.click(STATUS_WORKSPACE, 1000);
  const statusMenu = await a.shot('status-menu');
  check('the status bar\'s Workspace button opens the workspaces menu (Default, Edit workspaces…, Create new workspace)',
    dark(statusMenu, [1000, 860, 1300, 960]) > 300, `${dark(statusMenu, [1000, 860, 1300, 960])} dark pixels over the button`);
  await a.key('Escape');

  // 2. F9 and F10, as in the real app (keys/editor/workspaces-r1-real.txt, 03): Palettes closed, the mixer open;
  // the workspace is written
  await a.key('F9');
  await a.key('F10', 1200);
  await a.shot('f9-f10');
  kept = await a.kept('after-f9-f10');
  // Item 2f7c: the bottom frame's tabs are kept too (the mixer, alone)
  const afterKeys = { open: [NOTE_INPUT, PLAYBACK, MIXER, STATUS], leftTabs: [LAYOUT, PROPERTIES], leftCurrent: LAYOUT, bottomTabs: [MIXER], bottomCurrent: MIXER };
  check('F9, F10: the Default workspace keeps Layout and Properties (Layout shown), the mixer and the bars', same(kept.Default?.notation, afterKeys), JSON.stringify(kept.Default));
  check('the workspace file is the desktop\'s: a zip with META-INF/container.xml, metadata.xml (app_version 4.7.6) and ui_states',
    same(kept.Default?.files, ['META-INF/container.xml', 'META-INF/metadata.xml', 'ui_states']) && /app_version">4\.7\.6</.test(kept.Default?.meta ?? ''),
    `${kept.Default?.files} ${kept.Default?.meta?.replace(/\s+/g, ' ')}`);

  // 3. The next visit (a reload): the same layout comes back, as at the real app's second start (workspaces-r2, 00)
  await a.open();
  await a.shot('reloaded');
  check('reload: the layout shown at the start is the one kept', same(a.shownLayout(), afterKeys), JSON.stringify(a.shownLayout()));
  check('reload: no page error', a.errors.length === 0, a.errors.join('; '));

  // 4. View > Restore the default layout (workspaces-r1, 04): Palettes, Layout, Properties with Palettes shown; no mixer
  await a.click(VIEW);
  await a.click(VIEW_RESTORE, 1500);
  await a.shot('restored');
  kept = await a.kept('restored');
  check('View > Restore the default layout: the workspace\'s layout is emptied, as on the desktop', kept.Default?.notation === 'empty', JSON.stringify(kept.Default));
  await a.open();
  check('restored, then reload: the default layout (nothing to show from the workspace)', a.shownLayout() === null && a.errors.length === 0, JSON.stringify(a.shownLayout()));

  // 5. As workspaces-r2: View > Workspaces > Create new workspace, "Tablet", then F10 and F9 in it, then Default again
  await a.key('F9');
  await a.key('F10', 1200);
  await openWorkspacesMenu(a);
  await a.click(submenu(1).create, 1500);
  await a.shot('create-dialog');
  await a.key('Control+a', 200);
  await a.type('Tablet');
  await a.shot('create-named');
  await a.click(CREATE_BUTTON, 1500);
  await a.shot('created');
  check('Create new workspace: Tablet becomes the current one ([General] workspace=Tablet, as the real app writes it)', /workspace=Tablet/.test(await a.settings()), (await a.settings()).match(/workspace=.*/)?.[0] ?? 'no workspace setting');
  await a.key('F10');
  await a.key('F9', 1200);
  await a.shot('tablet-changed');
  kept = await a.kept('tablet');
  const tablet = { open: [NOTE_INPUT, PLAYBACK, STATUS], leftTabs: [LAYOUT, PROPERTIES, PALETTES], leftCurrent: PALETTES };
  check('in Tablet, F10 and F9: Tablet keeps Layout, Properties, Palettes (Palettes shown, at the end) and no mixer', same(kept.Tablet?.notation, tablet), JSON.stringify(kept.Tablet));
  check('Default keeps what it had when Tablet was made from it', same(kept.Default?.notation, afterKeys), JSON.stringify(kept.Default));

  await openWorkspacesMenu(a);
  await a.shot('menu-two');
  await a.click(submenu(2).first, 1500);
  await a.shot('default-again');
  check('View > Workspaces > Default: Default\'s layout is shown again (Layout and Properties, the mixer)', same(a.shownLayout(), afterKeys) && /workspace=Default/.test(await a.settings()), JSON.stringify(a.shownLayout()));

  await openWorkspacesMenu(a);
  await a.click(submenu(2).edit, 1500);
  await a.shot('edit-dialog');
  await a.key('Escape', 1000);
  await a.shot('edit-cancelled');

  await a.open();
  check('reload: Default, with its layout', same(a.shownLayout(), afterKeys), JSON.stringify(a.shownLayout()));

  // Edit workspaces…: Tablet chosen in the list, the delete button, Select: its file is gone
  await openWorkspacesMenu(a);
  await a.click(submenu(2).edit, 1500);
  await a.click(EDIT_DIALOG.tablet, 800);
  await a.click(EDIT_DIALOG.remove, 800);
  await a.shot('edit-removed');
  await a.click(EDIT_DIALOG.select, 1500);
  kept = await a.kept();
  check('Edit workspaces…, Tablet, delete, Select: Tablet\'s file is removed, Default stays the current one',
    Object.keys(kept).join() === 'Default' && /workspace=Default/.test(await a.settings()), Object.keys(kept).join());
  check('no page error', a.errors.length === 0, a.errors.join('; '));
  await a.close();

  // 6. The iPad upright and on its side, by touch: at 1.4 both are narrower than the desktop's smallest window
  // (item 2f3), so the left panels are a drawer and the mixer opens over the score. F9 and F10 are kept in the
  // workspace; after a reload the mixer the workspace keeps open is not opened over the score (it would leave a
  // strip of 48 px), but the workspace still keeps it, for a wide screen.
  for (const device of ['tablet', 'tablet-land']) {
    const t = await profile(device);
    await t.open();
    const start = await t.shot('start');
    await t.key('F9');
    await t.key('F10', 1200);
    await t.shot('f9-f10');
    const k1 = (await t.kept()).Default?.notation;
    check(`${device}: F10 opens the mixer, and the workspace keeps it`, k1?.open?.includes(MIXER), JSON.stringify(k1));
    await t.open();
    const reloaded = await t.shot('reloaded');
    const k2 = (await t.kept()).Default?.notation;
    const changed = differs(start, reloaded, [0, 260, start.width, start.height - 60]);
    check(`${device}: after a reload the score is not covered by the mixer, and the workspace still keeps it open`,
      changed < 2000 && same(k2, k1) && same(t.shownLayout(), k1), `${changed} pixels differ from the first start; ${JSON.stringify(k2)}`);
    await t.dispatch('dock-restore-default-layout', 1500);
    await t.shot('restored');
    check(`${device}: Restore the default layout empties it; no page error`, (await t.kept()).Default?.notation === 'empty' && t.errors.length === 0, t.errors.join('; '));
    await t.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
