// Item 2j of docs/PARIDADE.md: the score templates (File > New > Create from template, and My_First_Score.mscx, the
// default of Preferences > General > "Start with score"), on the web against the real app (keys/templates-real.ps1).
//
//   files        templates/templates.json of the site, decoded as the page decodes it, against the real app's
//                templates folder (C:\Program Files\MuseScore 4\templates): the same files, byte for byte
//   list         File > New, "Create from template": the page downloads the templates once (the app asks when the dialog
//                opens), the lists fill; a screenshot of each of the eight categories, of a search ("quartet") and of
//                the preview of Orchestral > String Orchestra, as the real app's run took them
//   satbpiano, jazzlead, guitartab, bigband
//                a score created from Choral > SATB + Piano, Jazz > Jazz Lead Sheet, Solo > Guitar + Tablature and
//                Jazz > Big Band (Done at once), saved with Ctrl+S into <outDir>/scores/<case>.mscz, for compare.mjs
//                against the real app's
//   firstscore   Start with score with the default path: My_First_Score.mscx opens at the start (the page downloads the
//                templates first); saved with Save as (Ctrl+Shift+S) into <outDir>/scores/firstscore.mscz, as the real run did
//   slow         the templates file takes 5 s: the template page shows its lists empty, then filled when it arrives
//                (the selected first category, blue, appears without a click)
//   offline      the templates file can't be downloaded: the lists stay empty, no error, and the next New score tries again
// Usage: node tools/engine-probe/keys/templates-check.mjs <outDir> [real dir | -] [case ...]
// Expects `npm run dev:wasm` on port 8091 (.cache/phase0/out/web).
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/templates-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['files', 'list', 'satbpiano', 'jazzlead', 'guitartab', 'bigband', 'firstscore', 'offline', 'slow'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(join(outDir, 'scores'), { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const WEB = resolve(process.env.WEB ?? '.cache/phase0/out/web');
const REAL_TEMPLATES = process.env.REAL_TEMPLATES ?? 'C:/Program Files/MuseScore 4/templates';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (the New score dialog of File > New): the tab "Create from template", the categories
// (x, the first y, the step), the templates (the same), the template search, Done
const pos = (name, fallback) => (process.env[name] ?? fallback).split(',').map(Number);
const FILE_MENU = [18, 55];
const FILE_NEW = [70, 90];
const TEMPLATE_TAB = pos('TEMPLATE_TAB', '887,267');
const CATEGORIES = pos('CATEGORIES', '400,348,30');
const TEMPLATES = pos('TEMPLATES', '660,394,30');
const SEARCH = pos('SEARCH', '660,348');
const DONE = pos('DONE', '1229,808');
const CANCEL = pos('CANCEL', '941,808');
const categoryAt = (i) => [CATEGORIES[0], CATEGORIES[1] + CATEGORIES[2] * i];
const templateAt = (i) => [TEMPLATES[0], TEMPLATES[1] + TEMPLATES[2] * i];
const CREATE = { satbpiano: [1, 2], jazzlead: [4, 0], guitartab: [3, 1], bigband: [4, 1] };

function walk(root, dir = '', out = []) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(root, rel, out);
    else out.push(rel);
  }
  return out;
}

if (cases.includes('files')) {
  console.log('--- files');
  const { entryBytes } = await import('../overlay/src/web/appjs/distr/apptemplates.js');
  const pack = JSON.parse(readFileSync(join(WEB, 'templates/templates.json'), 'utf8'));
  const web = new Map(pack.files.map((e) => [e.path, entryBytes(e)]));
  const real = walk(REAL_TEMPLATES).sort();
  const missing = real.filter((p) => !web.has(p));
  const extra = [...web.keys()].filter((p) => !real.includes(p));
  // The Windows app's text files have CRLF line ends (its build checks the tag out with Git's autocrlf); the site has
  // the tag's own bytes, LF, as the Linux and macOS apps install them. Text is compared with CRLF taken to LF.
  const lf = (b) => Buffer.from(Buffer.from(b).toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  const same = real.filter((p) => web.has(p) && Buffer.from(web.get(p)).equals(readFileSync(join(REAL_TEMPLATES, p))));
  const differ = real.filter((p) => web.has(p) && !lf(web.get(p)).equals(lf(readFileSync(join(REAL_TEMPLATES, p)))));
  check(`files: the site has the real app's ${real.length} template files, the same bytes but for CRLF line ends`, !missing.length && !extra.length && !differ.length,
    `missing ${missing.join(',') || 'none'}; extra ${extra.join(',') || 'none'}; differ ${differ.join(',') || 'none'}; ` +
    `byte for byte ${same.length}, the others only by CRLF`);
  const sizes = ['templates.json', 'templates.json.br', 'templates.json.gz'].map((f) => {
    const p = join(WEB, 'templates', f);
    return existsSync(p) ? `${f} ${statSync(p).size}` : `${f} missing`;
  });
  console.log(`      ${sizes.join(', ')}`);
}

const browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });

async function open(name, { offline = false, delay = 0 } = {}) {
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, locale: 'en-US' });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  const asked = [];
  let failing = offline;
  await context.route('**/templates/templates.json', async (route) => {
    asked.push(Date.now());
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (failing) await route.fulfill({ status: 503, body: '' });
    else await route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  return {
    page, errors, log, context, asked,
    setFailing(v) { failing = v; },
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async setIni(lines) {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await page.evaluate(({ key, text }) => localStorage.setItem(key, `${localStorage.getItem(key) ?? ''}\n${text}\n`), { key: INI_KEY, text: lines.join('\n') });
    },
    // The color of one pixel of the page (CSS pixels), decoded by the page from a screenshot
    async pixel(x, y) {
      const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' });
      return page.evaluate(async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
      }, png.toString('base64'));
    },
    shot: (shot) => page.screenshot({ path: join(outDir, name, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async newScore() {
      await this.click(FILE_MENU, 800);
      await this.click(FILE_NEW, 3000);
    },
    async save(file, key = 'Control+s') {
      const dl = page.waitForEvent('download', { timeout: 20_000 }).catch(() => null);
      await page.keyboard.press(key);
      const d = await dl;
      if (d) copyFileSync(await d.path(), file);
      return Boolean(d);
    },
    templatesLog: () => log.filter((l) => l.includes('app templates') || l.includes('[templates]')),
    state: () => page.evaluate(() => ({ status: document.querySelector('#status').textContent, title: document.title })),
  };
}

for (const name of cases.filter((c) => c !== 'files')) {
  console.log(`--- ${name}`);
  const t = await open(name, { offline: name === 'offline', delay: name === 'slow' ? 5000 : 0 });
  await t.load();
  check(`${name}: nothing downloaded before the app needs a template`, t.asked.length === 0, `${t.asked.length} requests`);

  if (name === 'list' || CREATE[name] || name === 'offline') {
    const before = Date.now();
    await t.newScore();
    await t.click(TEMPLATE_TAB, 2500);
    await t.shot('00-tab');
    const ready = t.log.find((l) => l.startsWith('[js] app templates:')) ?? '';
    if (name === 'offline') {
      // Asked when the dialog opens, and again by the template page (a failure lets the next need ask again)
      check('offline: the download fails, the page says so, the lists stay empty, no error', /not loaded/.test(ready) && !t.errors.length, `${ready} ${t.errors.join(' | ')}`);
      await t.click(CANCEL, 300);
      await t.page.waitForTimeout(1500);
      t.setFailing(false);
      await t.newScore();
      await t.click(TEMPLATE_TAB, 3000);
      await t.shot('01-again');
      const logs = t.log.filter((l) => l.startsWith('[js] app templates:'));
      check('offline: the next New score tries again, and the lists fill', t.asked.length === 3 && /ready/.test(logs.at(-1) ?? ''), `${t.asked.length} requests; ${logs.join(' | ')}`);
    } else {
      check(`${name}: the page downloads the templates once, when New score opens, and writes the 254 files`,
        t.asked.length === 1 && /ready \(254 files written\)/.test(ready) && t.asked[0] - before < 3000, `${ready}; asked after ${t.asked[0] - before} ms`);
    }
    if (name === 'list') {
      for (let i = 0; i < 8; i++) {
        await t.click(categoryAt(i), 1800);
        await t.shot(`cat-${i}`);
      }
      await t.click(SEARCH, 500);
      await t.page.keyboard.type('quartet');
      await t.page.waitForTimeout(1500);
      await t.shot('search-quartet');
      await t.page.keyboard.press('Control+a');
      await t.page.keyboard.press('Backspace');
      await t.page.waitForTimeout(800);
      await t.click(categoryAt(7), 1500);
      await t.click(templateAt(2), 2500);
      await t.shot('preview-string-orchestra');
      // The New score dialog opened again in the same visit: nothing downloaded again
      await t.click(CANCEL, 300);
      await t.page.waitForTimeout(1500);
      await t.newScore();
      await t.click(TEMPLATE_TAB, 2000);
      await t.shot('again');
      check('list: the dialog opened again in the same visit downloads nothing again', t.asked.length === 1, `${t.asked.length} requests`);
    }
    if (CREATE[name]) {
      const [c, i] = CREATE[name];
      await t.click(categoryAt(c), 1500);
      await t.click(templateAt(i), 2500);
      await t.shot('01-chosen');
      await t.click(DONE, 6000);
      await t.shot('02-score');
      const saved = await t.save(join(outDir, 'scores', `${name}.mscz`));
      check(`${name}: the score created from the template is saved`, saved);
    }
  }

  if (name === 'slow') {
    await t.newScore();
    await t.click(TEMPLATE_TAB, 800);
    await t.shot('01-waiting');
    const before = await t.pixel(categoryAt(0)[0] - 60, categoryAt(0)[1]);
    await t.page.waitForTimeout(7000);
    await t.shot('02-arrived');
    const after = await t.pixel(categoryAt(0)[0] - 60, categoryAt(0)[1]);
    const blue = (p) => p[2] > p[0] + 40;
    check('slow: the lists are empty while the templates download, and fill by themselves when they arrive (General selected)',
      !blue(before) && blue(after) && t.log.some((l) => /app templates: ready/.test(l)), `before ${before}, after ${after}`);
  }

  if (name === 'firstscore') {
    await t.setIni(['[application]', 'startup\\modeStart=3']);
    await t.load();
    await t.page.waitForTimeout(6000);
    await t.shot('01-start');
    const s = await t.state();
    const opened = t.log.some((l) => /\[templates\] the page wrote the app's templates: yes/.test(l));
    check('firstscore: My_First_Score.mscx opens by itself at the start, after the page downloads the templates',
      opened && /My_First_Score/.test(s.title) && t.asked.length === 1, `${JSON.stringify(s)}; ${t.templatesLog().join(' | ')}`);
    // A click on the canvas first, outside the page: the web's audio (and the tracks of audiosettings.json) starts on the
    // first press (item 1e), while the real app's runs from the start
    await t.click([1500, 900], 6000);
    const saved = await t.save(join(outDir, 'scores', 'firstscore.mscz'), 'Control+Shift+s');
    await t.shot('02-saved');
    check('firstscore: Save as (Ctrl+Shift+S) saves it', saved, JSON.stringify(await t.state()));
  }
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  writeFileSync(join(outDir, name, 'console.log'), t.log.join('\n'));
  await t.context.close();
}

await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
if (realDir) console.log(`real app: ${realDir}`);
process.exit(failed ? 1 : 0);
