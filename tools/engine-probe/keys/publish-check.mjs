// Item 2i2 of docs/PARIDADE.md: the Publish tab and its page, against the real app (keys/publish-real.ps1).
//
// On the web, in real Chrome at 1600×1000, a fresh profile per case:
//   none     no score: the main toolbar has Home, Score and Publish; the Publish tab shows an empty page (no score, no
//            panels), where Print… and Export… do nothing; the Score tab the score's page again
//   page     triumph.mscz: the first note selected on the score's page, then the Publish tab: the publish toolbar, the
//            score as printed (no selection drawn, no layout break marks, no frames), no panels; a click on measure 2
//            and Up change nothing in the score; the Score tab: the selection and the marks drawn again
//   cont     the score's page in continuous view, then Publish (page view), then Score (continuous view again)
//   buttons  Print… asks the page to print the score (the app's PDF, recorded, not printed); Export… opens the Export
//            dialog; nothing more in the toolbar (the two of MuseScore.com and Audio.com wait for the user)
//   tablet   the iPad upright (touch): a tap on the Publish tab shows the page, a tap on Export… opens the dialog
//   narrow   a window of 1000×800 (the top row scrolls, item 2f3): a click on the lower half of each tab reaches it (the
//            row's scroll bar, over its lower 16 px, took those clicks before)
// With the real app's screenshots (publish-real.ps1), the same checks of drawn things on them, at their positions.
// Usage: node tools/engine-probe/keys/publish-check.mjs <outDir> [real screenshots dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/publish-check');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['none', 'page', 'cont', 'buttons', 'tablet', 'narrow'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore). The main toolbar's tabs; the publish toolbar's buttons
// (the row under the main toolbar, 110 to 142); the first note of triumph on the score's page and measure 2 on the
// Publish page; the score's area on each page, and a place low in it (white in page view, the canvas in continuous view)
const DESKTOP = JSON.parse(process.env.PUBLISH_PLACES ?? 'null') ?? {
  homeTab: [48, 86],
  scoreTab: [112, 86],
  publishTab: [181, 86],
  print: [45, 126],
  export: [148, 126],
  toolbarRest: [200, 112, 1300, 28], // the toolbar's row after Export…: empty (the score's page has the note input bar there)
  firstNote: [418, 413],
  measure2: [300, 375],
  scoreArea: [300, 176, 1300, 790],  // the score's page: right of the panels, under the tab bar, above the status bar
  publishArea: [0, 176, 1600, 790],
  publishInside: [6, 180, 1588, 780], // inside the focus frame the view draws once the keyboard reaches it (the real app too)
  panelPoint: [150, 400],            // the left panels on the score's page; the score on the Publish page
  lowArea: [830, 600, 25, 100],      // the first page's right margin in page view; the canvas in continuous view
};
// The iPad upright (820×1180, the touch scale 1.5)
const TABLET = { publishTab: [272, 113], print: [68, 175], export: [222, 175], toolbarRest: [300, 152, 500, 40] };
// A window of 1000×800: the same places, the toolbar's row narrower
const NARROW = { toolbarRest: [200, 112, 780, 28] };
let P = DESKTOP;
// The real app (maximized, 125 %): the score's area of each page, and a place low in the Publish page's score
const R = { scoreArea: [386, 182, 1543, 810], publishArea: [12, 170, 1900, 822], lowArea: [1190, 600, 30, 100] };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();

// Pixels of a rectangle of a screenshot, as [r, g, b] each
async function region(png, [x, y, w, h]) {
  return decoder.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(x, y, w, h).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]);
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h });
}
// The selection's blue (#0065BF and its tints: blue well above red and green)
const blue = (px) => px.filter(([r, g, b]) => b > 150 && b - r > 80 && b - g > 30).length;
// The layout break marks' magenta (red and blue well above green)
const magenta = (px) => px.filter(([r, g, b]) => r > 150 && b > 90 && r - g > 80 && b - g > 40).length;
const ink = (px) => px.filter(([r, g, b]) => r + g + b < 300).length;
const pixel = async (png, [x, y]) => (await region(png, [x, y, 1, 1]))[0];
const isWhite = ([r, g, b]) => r > 240 && g > 240 && b > 240;
// Mostly white: a page there (page view), not the canvas (continuous view)
const whiteArea = async (png, rect) => {
  const px = await region(png, rect);
  return px.filter(isWhite).length > px.length * 0.6;
};
const same = (a, b) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1] && p[2] === b[i][2]);

async function open(name, { device = null } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    ...(device === 'ipad' ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: device === 'narrow' ? { width: 1000, height: 800 } : { width: 1600, height: 1000 } }),
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const dir = join(outDir, name);
  const t = {
    page, errors, log, context, dir, device,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
      // Each PDF the app gives the page to print, recorded and not printed (File > Print, item 2d)
      await page.evaluate(() => {
        window.__prints = [];
        window.muapi.Module.printScorePdf = (data, docName, pageCount) => {
          window.__prints.push({ size: data.length, docName, pageCount });
        };
      });
    },
    async openScore(path = SCORE) {
      await page.locator('#file').setInputFiles(path);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(path), { timeout: 60_000 });
      await page.waitForTimeout(3000);
    },
    action: (code) => page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code),
    async shot(shot) {
      const file = join(dir, `${shot}.png`);
      await page.screenshot({ path: file, scale: 'css' });
      return readFileSync(file);
    },
    async click([x, y], wait = 700) {
      if (device === 'ipad') {
        await page.touchscreen.tap(x, y);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async move([x, y], wait = 700) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(wait);
    },
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) found.push(e.querySelector('.window-name')?.textContent ?? '');
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    prints: () => page.evaluate(() => window.__prints),
    close: () => context.close(),
  };
  return t;
}

const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f)) : null);

// The Publish page shows: its toolbar's row has Print… (ink at its icon), and the left panels are gone
async function publishShown(png) {
  const icon = await region(png, [P.print[0] - 35, P.print[1] - 10, 30, 20]);
  return ink(icon) > 0 && ink(await region(png, P.toolbarRest)) === 0;
}
// The Home page shows: the blue "New" button at the bottom right (as home-check.mjs)
async function homeShown(png) {
  const px = await region(png, [1303, 942, 80, 16]);
  return px.filter(([r, g, b]) => b > 200 && b - r > 40).length > px.length / 2;
}

for (const name of cases) {
  console.log(`--- ${name}`);
  const device = name === 'tablet' ? 'ipad' : name === 'narrow' ? 'narrow' : null;
  P = device === 'ipad' ? { ...DESKTOP, ...TABLET } : device === 'narrow' ? { ...DESKTOP, ...NARROW } : DESKTOP;
  const t = await open(name, { device });
  await t.load();

  if (explore) {
    await t.shot('00-start');
    await t.click(P.publishTab, 2500);
    await t.shot('01-publish-none');
    await t.click(P.scoreTab, 2000);
    await t.openScore();
    await t.shot('02-score');
    await t.click(P.publishTab, 3000);
    await t.shot('03-publish');
    await t.close();
    continue;
  }

  if (name === 'none') {
    const home = await t.shot('01-home');
    check('none: the app starts on the Home page', await homeShown(home));
    await t.click(P.publishTab, 2500);
    const pub = await t.shot('02-publish');
    check('none: the Publish tab leaves the Home page', !(await homeShown(pub)));
    const area = await region(pub, P.publishArea);
    check('none: no score on the Publish page (no white page, no ink)', !area.some(isWhite) && ink(area) === 0, `${area.filter(isWhite).length} white, ${ink(area)} dark`);
    await t.click(P.print, 1000);
    await t.click(P.export, 1500);
    check('none: Print… and Export… do nothing without a score', !(await t.prints()).length && !(await t.windows()).some((w) => /Export/.test(w)), JSON.stringify(await t.windows()));
    const real = realShot('none', '02-publish.png');
    if (real) {
      const r = await region(real, R.publishArea);
      check('none: the real app\'s Publish page has no score either', !r.some(isWhite) && ink(r) === 0, `${r.filter(isWhite).length} white, ${ink(r)} dark`);
    }
    await t.click(P.scoreTab, 2000);
    const score = await t.shot('03-score');
    check('none: the Score tab shows the score\'s page (no publish toolbar)', !(await homeShown(score)) && !(await publishShown(score)));
  }

  if (name === 'page' || name === 'cont' || name === 'buttons' || name === 'tablet' || name === 'narrow') {
    await t.openScore();
  }

  if (name === 'page') {
    await t.click(P.firstNote, 1000);
    const selected = await t.shot('01-selected');
    const selBlue = blue(await region(selected, P.scoreArea));
    const selMagenta = magenta(await region(selected, P.scoreArea));
    check('page: the score\'s page draws the selection and the layout break marks', selBlue > 20 && selMagenta > 20, `${selBlue} blue, ${selMagenta} magenta`);
    await t.click(P.publishTab, 3000);
    const pub = await t.shot('02-publish');
    check('page: the Publish tab shows the publish toolbar', await publishShown(pub));
    const area = await region(pub, P.publishArea);
    check('page: the score on the Publish page is drawn as printed (no selection, no layout break marks)', blue(area) === 0 && magenta(area) === 0 && ink(area) > 2000, `${blue(area)} blue, ${magenta(area)} magenta, ${ink(area)} dark`);
    check('page: no panels at the left on the Publish page (the score is there)', isWhite(await pixel(pub, P.panelPoint)) || ink(await region(pub, [P.panelPoint[0] - 50, P.panelPoint[1] - 50, 100, 100])) > 0,
      JSON.stringify(await pixel(pub, P.panelPoint)));
    const real = realShot('page', '02-publish.png');
    if (real) {
      const r = await region(real, R.publishArea);
      check('page: the real app\'s Publish page draws no selection and no layout break marks either', blue(r) === 0 && magenta(r) === 0, `${blue(r)} blue, ${magenta(r)} magenta`);
      const rs = await region(realShot('page', '01-selected.png'), R.scoreArea);
      check('page: (the real app\'s score page draws them)', blue(rs) > 20 && magenta(rs) > 20, `${blue(rs)} blue, ${magenta(rs)} magenta`);
    }
    await t.click(P.measure2, 1000);
    const measure = await t.shot('03-measure');
    await t.page.keyboard.press('ArrowUp');
    await t.page.waitForTimeout(800);
    const up = await t.shot('04-up');
    const before = await region(measure, P.publishInside);
    const after = await region(up, P.publishInside);
    check('page: a click and Up change nothing in the score on the Publish page', same(before, after) && blue(before) === 0, `${before.filter((p, i) => p.join() !== after[i].join()).length} pixels changed`);
    await t.click(P.scoreTab, 3000);
    const back = await t.shot('05-score');
    const b = await region(back, P.scoreArea);
    check('page: the Score tab draws the selection (measure 2) and the marks again', blue(b) > 20 && magenta(b) > 20, `${blue(b)} blue, ${magenta(b)} magenta`);
    check('page: the score is not changed (no undo)', !(await t.page.title()).startsWith('*'), await t.page.title());
  }

  if (name === 'cont') {
    await t.click([900, 600], 500);
    await t.action('view-mode-continuous');
    await t.page.waitForTimeout(2000);
    const cont = await t.shot('01-continuous');
    check('cont: the score\'s page in continuous view (the canvas low in the view)', !(await whiteArea(cont, P.lowArea)));
    await t.click(P.publishTab, 3000);
    const pub = await t.shot('02-publish');
    check('cont: the Publish page shows the score in page view (a white page low in the view)', await whiteArea(pub, P.lowArea));
    await t.click(P.scoreTab, 3000);
    const score = await t.shot('03-score');
    check('cont: the Score tab shows continuous view again', !(await whiteArea(score, P.lowArea)));
    const r1 = realShot('cont', '01-continuous.png');
    const r2 = realShot('cont', '02-publish.png');
    const r3 = realShot('cont', '03-score.png');
    if (r1 && r2 && r3) {
      check('cont: the same in the real app (continuous on Score, page view on Publish, continuous on Score again)',
        !(await whiteArea(r1, R.lowArea)) && (await whiteArea(r2, R.lowArea)) && !(await whiteArea(r3, R.lowArea)));
    }
  }

  if (name === 'buttons') {
    await t.click(P.publishTab, 3000);
    const pub = await t.shot('01-publish');
    const rest = await region(pub, P.toolbarRest);
    check('buttons: the toolbar has Print… and Export… only (the two of MuseScore.com and Audio.com wait for the user)', ink(rest) === 0, `${ink(rest)} dark pixels after Export…`);
    await t.click(P.print, 2500);
    const prints = await t.prints();
    check('buttons: Print… prints the score (the app gives the page its PDF)', prints.length === 1 && prints[0].pageCount >= 2, JSON.stringify(prints));
    await t.click(P.export, 2000);
    await t.shot('02-export');
    check('buttons: Export… opens the Export dialog', (await t.windows()).some((w) => /Export/.test(w)), JSON.stringify(await t.windows()));
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(1000);
    check('buttons: Esc closes it, the Publish page stays', !(await t.windows()).some((w) => /Export/.test(w)) && (await publishShown(await t.shot('03-after'))));
  }

  if (name === 'tablet') {
    await t.click(P.publishTab, 3000);
    const pub = await t.shot('01-publish');
    check('tablet: a tap on the Publish tab shows the page', await publishShown(pub));
    await t.click(P.export, 2000);
    await t.shot('02-export');
    check('tablet: a tap on Export… opens the Export dialog', (await t.windows()).some((w) => /Export/.test(w)), JSON.stringify(await t.windows()));
  }

  if (name === 'narrow') {
    // The top row scrolls on a window narrower than 1050 (item 2f3), with its scroll bar over the row's lower 16 px:
    // a click there, on the tabs' lower half, reaches the tab
    await t.click([P.publishTab[0], P.publishTab[1] + 8], 3000);
    check('narrow: a click on the lower half of the Publish tab shows the page', await publishShown(await t.shot('01-publish')));
    await t.click([P.homeTab[0], P.homeTab[1] + 8], 3000);
    const home = await t.shot('02-home');
    check('narrow: and one on the Home tab the Home page', !(await publishShown(home)) && ink(await region(home, [60, 400, 100, 100])) === 0);
    await t.click([P.scoreTab[0], P.scoreTab[1] + 8], 3000);
    const score = await t.shot('03-score');
    check('narrow: and one on the Score tab the score\'s page', ink(await region(score, P.toolbarRest)) > 0);
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
