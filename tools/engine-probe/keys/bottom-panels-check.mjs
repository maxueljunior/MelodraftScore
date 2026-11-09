// Item 2f7c: View > Timeline (F12), Piano keyboard (P) and Percussion (O), the desktop's horizontal panels, which
// share the mixer's frame at the bottom as tabs, as the real app shows them (play-real.ps1 with -workspaces empty,
// docs/EVIDENCE.md, "View > Timeline, Piano keyboard and Percussion"): a panel opened goes to the end of the tabs
// and is made current; closing another tab keeps the current one; closing the current one makes the first tab
// current (KDDockWidgets' TabWidgetQuick); the check marks in the View menu; the tabs kept in the workspace and
// back after a reload (item 2f6), and Restore the default layout closing them. On a drum staff the Percussion
// panel opens by itself when a note is selected and closes when nothing is (autoClosePercussionPanel), but not
// while the piano keyboard is open. Then the iPad of item 6 by touch: upright (narrow at 1.4) the piano keyboard
// stays under the score (no scrim, a tap on the score doesn't close it), while the mixer over it is a drawer that
// a tap outside closes. The flows that edit the score (keys/editor/pianokeyboard-web.txt, timeline-web.txt) run
// with web-session.mjs and are compared with compare.mjs. Keeps screenshots and results.json in <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/bottom-panels-check.mjs <outDir> [explore [device] [score]]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/bottom-panels-check');
mkdirSync(outDir, { recursive: true });
const KEYS_SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const DRUMS_SCORE = resolve('tests/fixtures/playback/drums.mscz');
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
  return {
    page, errors, name: deviceName,
    log: () => log,
    async open(score = KEYS_SCORE) {
      log = [];
      // Item 4a raised the tablet's scale to 1.5; the iPad's places here were read at 1.4, which ?scale=1.4 keeps
      const atScale = [query, deviceName.startsWith('tablet') && !/scale=/.test(query) ? 'scale=1.4' : ''].filter(Boolean).join('&');
      await page.goto(`${BASE}${atScale ? `?${atScale}` : ''}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(score);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score), { timeout: 60_000 });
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
    async key(k, wait = 900) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 1200) {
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
    // The web's layout of the notation page in the Default workspace the page keeps ('empty' or 'none' if none)
    async layout() {
      const value = await page.evaluate((k) => localStorage.getItem(k), `${KEPT}Default.mws`);
      if (!value) return 'none';
      const bytes = value.startsWith(MARK) ? Buffer.from(value.slice(MARK.length), 'base64') : Buffer.from(value);
      const states = JSON.parse(strFromU8(unzipSync(new Uint8Array(bytes)).ui_states ?? new Uint8Array()) || '{}');
      if (states.Notation === '') return 'empty';
      return states.Notation ? (JSON.parse(states.Notation).webPanels ?? 'not the web form') : 'none';
    },
    shownLayout() {
      const line = [...log].reverse().find((l) => l.includes("the workspace's layout: "));
      return line ? JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)).webPanels : null;
    },
    close: () => context.close(),
  };
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
// How many pixels differ between two screenshots in a box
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
// The pixels darker than the page's background in a box (text, check marks)
const dark = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (px(img, x, y).reduce((t, v) => t + v, 0) / 3 < 110) n++;
  return n;
};
// The top of the bottom frame: the first row, going up from the status bar at x, that is the tab bar's color
// for a run of 30 rows (the frame's tab bar is 35 px, backgroundSecondaryColor)
function frameTop(img, x = 1500, from = 960) {
  const tabColor = px(img, x, from - 1);
  let top = null;
  for (let y = from; y > 100; y--) {
    const p = px(img, x, y);
    if (Math.abs(p[0] - 229) + Math.abs(p[1] - 232) + Math.abs(p[2] - 237) < 12) top = y;
    else if (top !== null && top - y > 2) break;
  }
  return { top, tabColor };
}

if (process.argv[3] === 'explore') {
  const p = await profile(process.argv[4] ?? 'desktop');
  await p.open(process.argv[5] ? resolve(process.argv[5]) : KEYS_SCORE);
  await p.shot('start');
  for (const code of ['toggle-mixer', 'toggle-timeline', 'toggle-piano-keyboard', 'toggle-percussion-panel']) {
    await p.dispatch(code, 1500);
    await p.shot(code);
  }
  await p.click([97, 55]);
  await p.shot('view');
  await p.key('Escape');
  console.log(JSON.stringify(await p.layout()));
  console.log(p.errors);
  await p.close();
  await browser.close();
  process.exit(0);
}

const MIXER = 'mixerPanel';
const PIANO = 'pianoKeyboardPanel';
const TIMELINE = 'timelinePanel';
const PERCUSSION = 'percussionPanel';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tabs = (l) => `${JSON.stringify(l?.bottomTabs ?? [])} current ${l?.bottomCurrent ?? ''}`;

// The web's places in 1600×1000 (from the explore screenshots)
const POS = {
  view: [97, 55],
  viewTimeline: [170, 377],
  viewMixer: [170, 409],
  viewPiano: [170, 441],
  viewPercussion: [170, 473],
  restore: [221, 636],
  drumNote: [701, 397], // the first bass drum note of drums.mscz
};

try {
  // 1. The desktop, with a mouse and the keys of the real app (F10, F12, P, O), as keys/editor r2 in the real app
  const a = await profile('desktop');
  await a.open();
  const start = await a.shot('start');
  await a.click([97, 55]);
  const viewBefore = await a.shot('view');
  await a.key('Escape');
  await a.key('Escape');
  await a.click([1000, 610], 500); // the page, so the keys go to the score
  await a.key('F10', 1500);
  const mixer = await a.shot('mixer');
  let layout = await a.layout();
  check('F10: the mixer alone in the bottom frame, as a single tab', same(layout?.bottomTabs, [MIXER]) && layout?.bottomCurrent === MIXER, tabs(layout));
  const mixerTop = frameTop(mixer).top;

  await a.key('F12', 1500);
  const timeline = await a.shot('timeline');
  layout = await a.layout();
  check('F12: the Timeline added at the end of the tabs and made current (real r1 03, r2 02)', same(layout?.bottomTabs, [MIXER, TIMELINE]) && layout?.bottomCurrent === TIMELINE, tabs(layout));
  const tlTop = frameTop(timeline).top;
  check('the frame keeps the mixer\'s height when the Timeline is added (real r1 03)', mixerTop !== null && tlTop === mixerTop, `mixer frame top ${mixerTop}, with the Timeline ${tlTop}`);
  const tlPixels = differs(mixer, timeline, [10, (tlTop ?? 600) + 50, 1590, 940]);
  check('the Timeline is drawn in the frame (its rows instead of the mixer)', tlPixels > 5000, `${tlPixels} pixels changed`);

  await a.key('p', 1500);
  const piano = await a.shot('piano-keyboard');
  layout = await a.layout();
  check('P: the Piano keyboard added at the end and made current (real r1 04, r2 03)', same(layout?.bottomTabs, [MIXER, TIMELINE, PIANO]) && layout?.bottomCurrent === PIANO, tabs(layout));
  const keys = differs(timeline, piano, [10, (tlTop ?? 600) + 50, 1590, 940]);
  check('the piano keyboard is drawn in the frame', keys > 5000, `${keys} pixels changed`);

  await a.key('o', 1500);
  const perc = await a.shot('percussion');
  layout = await a.layout();
  check('O: the Percussion panel added at the end and made current (real r1 05, r2 04)', same(layout?.bottomTabs, [MIXER, TIMELINE, PIANO, PERCUSSION]) && layout?.bottomCurrent === PERCUSSION, tabs(layout));
  const percTop = frameTop(perc).top;
  check('the Percussion panel resizes the frame to its content, lower than the mixer\'s (real r1 05)', percTop !== null && mixerTop !== null && percTop > mixerTop + 100, `frame top ${percTop}, the mixer's ${mixerTop}`);

  await a.click(POS.view);
  const viewAfter = await a.shot('view-checked');
  const markBox = (y) => [84, y - 10, 106, y + 10];
  const marks = ['viewTimeline', 'viewMixer', 'viewPiano', 'viewPercussion'].map((k) => dark(viewAfter, markBox(POS[k][1])) - dark(viewBefore, markBox(POS[k][1])));
  check('the View menu checks Timeline, Mixer, Piano keyboard and Percussion (real r1 06)', marks.every((m) => m > 10), marks.join(', '));

  // View > Mixer closes the mixer, which isn't the current tab: the current one stays (real r2 05)
  await a.click(POS.viewMixer, 1500);
  await a.shot('mixer-closed');
  layout = await a.layout();
  check('View > Mixer (not the current tab) closes it and keeps Percussion current (real r2 05)', same(layout?.bottomTabs, [TIMELINE, PIANO, PERCUSSION]) && layout?.bottomCurrent === PERCUSSION, tabs(layout));

  // O closes the current tab: the first tab becomes current (real r2 06, r3 02)
  await a.key('o', 1500);
  await a.shot('percussion-closed');
  layout = await a.layout();
  check('O (the current tab) closes it and makes the first tab current, the Timeline (real r2 06)', same(layout?.bottomTabs, [TIMELINE, PIANO]) && layout?.bottomCurrent === TIMELINE, tabs(layout));

  await a.key('F12', 1500);
  await a.shot('timeline-closed');
  layout = await a.layout();
  check('F12 closes the Timeline: the Piano keyboard alone (real r2 07)', same(layout?.bottomTabs, [PIANO]) && layout?.bottomCurrent === PIANO, tabs(layout));

  await a.key('F10', 1500);
  const mixer2 = await a.shot('mixer-again');
  layout = await a.layout();
  check('F10: the mixer after the Piano keyboard, current (real r2 08)', same(layout?.bottomTabs, [PIANO, MIXER]) && layout?.bottomCurrent === MIXER, tabs(layout));
  const mixer2Top = frameTop(mixer2).top;
  check('the mixer, shown, resizes the frame to its content again (real r2 08)', mixer2Top === mixerTop, `frame top ${mixer2Top}, the first mixer's ${mixerTop}`);

  // A click on the Piano keyboard tab (the first tab, at the frame's left)
  await a.click([60, (mixer2Top ?? 500) + 18], 1500);
  const pianoTab = await a.shot('piano-tab');
  layout = await a.layout();
  check('a click on the Piano keyboard tab makes it current, and the frame keeps the mixer\'s height (real r2 09)',
    layout?.bottomCurrent === PIANO && frameTop(pianoTab).top === mixer2Top, `${tabs(layout)}, frame top ${frameTop(pianoTab).top}`);

  // Kept in the workspace: a reload shows the same tabs
  const kept = layout;
  await a.open();
  await a.shot('reloaded');
  check('reload: the bottom tabs come back from the workspace, in their order, with the current one', same(a.shownLayout()?.bottomTabs, kept?.bottomTabs)
    && a.shownLayout()?.bottomCurrent === kept?.bottomCurrent, JSON.stringify(a.shownLayout()));

  // The tab's menu: Close (and, for the piano keyboard, its own items)
  // View > Restore the default layout closes them
  await a.click(POS.view);
  await a.click(POS.restore, 1500);
  await a.shot('restored');
  layout = await a.layout();
  check('View > Restore the default layout: no bottom panel', layout === 'empty', JSON.stringify(layout));
  check('desktop: no page error', a.errors.length === 0, a.errors.join('; '));
  await a.close();

  // 2. A drum staff: the Percussion panel opens by itself on a selected note and closes with Esc (real r4)
  const d = await profile('desktop');
  await d.open(DRUMS_SCORE);
  await d.shot('drums');
  await d.click(POS.drumNote, 1500);
  await d.shot('drum-note');
  layout = await d.layout();
  check('drums: a note selected opens the Percussion panel by itself (real r4 01)', same(layout?.bottomTabs, [PERCUSSION]), tabs(layout));
  await d.key('Escape', 1500);
  await d.shot('drum-esc');
  layout = await d.layout();
  check('drums: Esc (nothing selected) closes it again (real r4 02)', !(layout?.bottomTabs ?? []).includes(PERCUSSION), tabs(layout));
  await d.key('o', 1500);
  layout = await d.layout();
  check('drums: O opens it by hand (real r4 03)', same(layout?.bottomTabs, [PERCUSSION]), tabs(layout));
  await d.key('o', 1500);
  await d.key('p', 1500);
  await d.click(POS.drumNote, 1500);
  await d.shot('drum-piano');
  layout = await d.layout();
  check('drums: with the piano keyboard open, a note selected doesn\'t open it (real r4 06)', same(layout?.bottomTabs, [PIANO]), tabs(layout));
  check('drums: no page error', d.errors.length === 0, d.errors.join('; '));
  await d.close();

  // 3. The iPad by touch, upright (narrow at 1.4): the piano keyboard stays under the score, no scrim; the mixer
  // over it is a drawer that a tap outside closes, and the piano keyboard is current again
  const t = await profile('tablet');
  await t.open();
  const before = await t.shot('start');
  await t.dispatch('toggle-piano-keyboard', 1500);
  const tPiano = await t.shot('piano-keyboard');
  const w = DEVICES.tablet.viewport.width;
  const scoreDark = differs(before, tPiano, [20, 330, w - 20, 420]);
  check('tablet: the piano keyboard opens under the score, with no scrim over the score', scoreDark < 1500, `${scoreDark} pixels of the score's top changed`);
  await t.click([Math.round(w / 2), 380], 1000);
  layout = await t.layout();
  check('tablet: a tap on the score doesn\'t close the piano keyboard', same(layout?.bottomTabs, [PIANO]), tabs(layout));
  await t.dispatch('toggle-mixer', 1500);
  const tMixer = await t.shot('mixer');
  const scrim = differs(before, tMixer, [20, 330, w - 20, 360]);
  check('tablet: the mixer, added and current, is a drawer over the score (the scrim over the score)', scrim > 3000, `${scrim} pixels changed`);
  await t.click([Math.round(w / 2), 340], 1000);
  const tAfter = await t.shot('tap-outside');
  layout = await t.layout();
  check('tablet: a tap outside closes the mixer, and the piano keyboard is current again', same(layout?.bottomTabs, [PIANO]) && layout?.bottomCurrent === PIANO, tabs(layout));
  const pianoTop = frameTop(tPiano, 700, 1120).top;
  const afterTop = frameTop(tAfter, 700, 1120).top;
  check('tablet: the piano keyboard keeps its height after the mixer drawer (the mixer\'s height is the drawer\'s own)',
    pianoTop !== null && afterTop === pianoTop, `frame top ${pianoTop} before the mixer, ${afterTop} after`);
  check('tablet: no page error', t.errors.length === 0, t.errors.join('; '));
  await t.close();
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
