// Item 7f3 of docs/PARIDADE.md: Edit > Preferences > General > "Check for language updates" on the web, against the real
// app (keys/play-real.ps1 with the button clicked, docs/EVIDENCE.md): the button is back where the tag has it; a click
// downloads, through the site (languages/<name>, languagesproxy.mjs), the list of the newest translations and, when the
// language's files differ from it, the language's zip, with "Downloading…" and the progress on the button, then "Restart
// required"; a second click in the same visit downloads again (the app still compares the files it started with, as the
// real app does); at the next visit the downloaded files are put back and loaded, and a click says "Your version of …
// is up to date.". In real Chrome at 1600×1000, a persistent profile per case, the next visit a reload:
//   update   en-US: the above, the kept files' SHA-1 against the list's, and the files the app loads at the next visit
//   ptbr     pt-BR: a text the tag doesn't translate and the newer files do ("View online", "Ver online") before and after
//   other    en-US, a language picked in the list (whose files this visit didn't download): Afrikaans (the page fetches
//            the site's copies to compare, and the zip is downloaded), then العربية (الجزائر), whose site files are the
//            server's (up to date)
//   offline  the site's languages/ answers 502: nothing is shown, as the real app shows nothing on an error
//   explore  only opens Preferences and keeps a screenshot
// Keeps screenshots, console.log and results.json in <outDir>/<case>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/langupdate-check.mjs <outDir> [case ...]
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/langupdate-check');
const ALL = ['update', 'ptbr', 'other', 'offline'];
const cases = process.argv.length > 3 ? process.argv.slice(3) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const UPSTREAM = 'http://extensions.musescore.org/4.7/languages/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (Edit and Preferences… differ by language: the menu bar's words)
const PLACES = {
  'en-US': { edit: [60, 55], preferences: [117, 509] },
  'pt-BR': { edit: JSON.parse(process.env.PT_EDIT ?? '[87,55]'), preferences: JSON.parse(process.env.PT_PREFERENCES ?? '[145,509]') },
};
// In the dialog (General): the language list, the button, the row under them ("Restart required"), Cancel
const LIST = [715, 297];
const BUTTON = [931, 297];
const BUTTON_RECT = [831, 282, 202, 30];
const UNDER_ROW = [605, 321, 200, 13];
const CANCEL = [1153, 824];
// The language list's popup: the items from the top, one every ITEM_STEP px (System default first, then by code: af, ar,
// ar_DZ...)
const FIRST_ITEM = JSON.parse(process.env.FIRST_ITEM ?? '[715,297]');
const ITEM_STEP = Number(process.env.ITEM_STEP ?? 30);

async function open(name, locale) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `--lang=${locale}`],
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/languages/') || /\/locale\/(musescore|instruments)_/.test(path)) asked.push(path);
  });
  const places = PLACES[locale];
  let shots = 0;
  const t = {
    page, errors, log, asked,
    async load() {
      log.length = 0;
      asked.length = 0;
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(5000);
    },
    shot: (file, clip) => page.screenshot({ path: join(outDir, name, `${String(++shots).padStart(2, '0')}-${file}.png`), scale: 'css', clip }),
    async click([x, y], wait = 800) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async preferences() {
      await t.click(places.edit, 800);
      await t.click(places.preferences, 3500);
    },
    // Qt's windows in the page, with their titles
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            found.push({ title: e.querySelector('.window-name')?.textContent ?? '', rect: [r.x, r.y, r.width, r.height].map(Math.round) });
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    // Pixels of a region that differ from its first pixel (the background)
    async marked([x, y, w, h]) {
      const png = await page.screenshot({ clip: { x, y, width: w, height: h }, scale: 'css' });
      return page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 24) n++;
        return n;
      }, `data:image/png;base64,${png.toString('base64')}`);
    },
    // The button's region while the app works: a picture every 80 ms, and how many of them show the progress bar (the
    // accent color filling it from the left: blue pixels)
    async watchButton(ms) {
      const frames = [];
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const [x, y, w, h] = BUTTON_RECT;
        const png = await page.screenshot({ clip: { x, y, width: w, height: h }, scale: 'css' });
        frames.push(png);
        await page.waitForTimeout(80);
      }
      let bars = 0;
      for (const png of frames) {
        const blue = await page.evaluate(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext('2d');
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 180 && d[i] < 150 && d[i + 2] - d[i] > 60) n++;
          return n;
        }, `data:image/png;base64,${png.toString('base64')}`);
        if (blue > 20) {
          bars++;
          if (bars === 1) writeFileSync(join(outDir, name, 'progress.png'), png);
        }
      }
      return { frames: frames.length, bars };
    },
    // The files kept in IndexedDB, with their SHA-1
    kept: () => page.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('kept-language-files', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'path' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const records = await new Promise((res, rej) => {
        const r = db.transaction('files').objectStore('files').getAll();
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      db.close();
      const out = [];
      for (const r of records) {
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', r.data));
        out.push({ path: r.path, bytes: r.data.length, modified: r.modified, sha1: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') });
      }
      return out.sort((a, b) => a.path.localeCompare(b.path));
    }),
    details: () => page.evaluate(async () => (await fetch('languages/details.json', { cache: 'no-cache' })).json()),
    translate: (context, text) => page.evaluate(([c, s]) => window.muapi.Module.ccall('parityTranslate', 'string', ['string', 'string'], [c, s]), [context, text]),
    // The app's log quotes its strings ("musescore"  of "en_US" : ...): compared without the quotes and double spaces
    has: (text) => log.some((l) => l.replace(/"/g, '').replace(/\s+/g, ' ').includes(text)),
    async until(text, ms = 30_000) {
      const end = Date.now() + ms;
      while (Date.now() < end && !t.has(text)) await page.waitForTimeout(200);
      return t.has(text);
    },
    close: async () => {
      writeFileSync(join(outDir, name, 'console.log'), log.join('\n'));
      await context.close();
    },
  };
  return t;
}


async function caseUpdate(name, locale, code) {
  const t = await open(name, locale);
  await t.load();
  await t.preferences();
  await t.shot('general');
  check(`${name}: the button is drawn right of the language list`, (await t.marked(BUTTON_RECT)) > 200, `${await t.marked(BUTTON_RECT)} pixels`);
  check(`${name}: no "Restart required" before`, (await t.marked(UNDER_ROW)) === 0);
  const windowsBefore = (await t.windows()).length;
  // The site's answers at the speed of a slow line (400 KB/s), as from a published site, not at localhost's: the zip
  // then takes about three seconds, and the progress can be seen
  const cdp = await t.page.context().newCDPSession(t.page);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 50, downloadThroughput: 400 * 1024, uploadThroughput: 400 * 1024 });
  t.asked.length = 0;
  await t.page.mouse.click(...BUTTON);
  const watched = await t.watchButton(6000);
  const done = await t.until('[js] downloaded language files kept', 60_000);
  await t.page.waitForTimeout(1000);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await t.shot('after');
  check(`${name}: the list and the zip asked of the site, nothing else`,
    JSON.stringify(t.asked) === JSON.stringify(['/languages/details.json', `/languages/locale_${code}.zip`]), t.asked.join(', '));
  check(`${name}: the progress bar shown on the button while the zip came`, watched.bars > 0, `${watched.bars} of ${watched.frames} pictures`);
  check(`${name}: the files written into the user folder and kept`, done && t.has(`[languages] written: /files/data/locale/musescore_${code}.qm`)
    && t.has(`[languages] written: /files/data/locale/instruments_${code}.qm`));
  check(`${name}: "Restart required" under the list`, (await t.marked(UNDER_ROW)) > 50, `${await t.marked(UNDER_ROW)} pixels`);
  check(`${name}: no dialog`, (await t.windows()).length === windowsBefore);
  const kept = await t.kept();
  const details = await t.details();
  writeFileSync(join(outDir, name, 'kept.json'), JSON.stringify(kept, null, 1));
  const want = details[code];
  check(`${name}: the kept files are the list's (SHA-1)`, kept.length === 2
    && kept.find((k) => k.path.endsWith(`/musescore_${code}.qm`))?.sha1 === want.musescore.hash
    && kept.find((k) => k.path.endsWith(`/instruments_${code}.qm`))?.sha1 === want.instruments.hash,
  kept.map((k) => `${k.path} ${k.sha1}`).join('; ') + ` / list ${want.musescore.hash} ${want.instruments.hash}`);

  // Again in the same visit: the app compares the files it started with, so it downloads again (as the real app does)
  t.asked.length = 0;
  await t.page.mouse.click(...BUTTON);
  await t.until('[js] downloaded language files kept', 60_000);
  await t.page.waitForTimeout(800);
  check(`${name}: a second click in the same visit downloads again, as the real app`, t.asked.includes(`/languages/locale_${code}.zip`), t.asked.join(', '));
  await t.click(CANCEL, 1500);

  // The next visit
  await t.load();
  check(`${name}: the next visit puts the kept files back`, t.has(`[js] downloaded language files put back: /files/data/locale/instruments_${code}.qm, /files/data/locale/musescore_${code}.qm`));
  check(`${name}: and the app loads them, newer than its own`, t.has(`musescore of ${code} : the downloaded file /files/data/locale/musescore_${code}.qm`)
    && t.has(`instruments of ${code} : the downloaded file /files/data/locale/instruments_${code}.qm`));
  let translated = null;
  if (code === 'pt_BR') {
    translated = await t.translate('project', 'View online');
    check(`${name}: a text the newer file translates is translated ("View online")`, translated === 'Ver online', translated);
  }
  await t.preferences();
  t.asked.length = 0;
  const before = (await t.windows()).map((w) => w.title);
  await t.click(BUTTON, 4000);
  const after = await t.windows();
  await t.shot('up-to-date');
  writeFileSync(join(outDir, name, 'windows.json'), JSON.stringify({ before, after }, null, 1));
  check(`${name}: a click then asks only for the list, and a dialog opens ("up to date")`,
    JSON.stringify(t.asked) === JSON.stringify(['/languages/details.json']) && after.length === before.length + 1
    && after.some((w) => w.title === 'Notavia'),
    `${t.asked.join(', ')}; windows ${after.map((w) => w.title).join(' | ')}`);
  check(`${name}: no "Restart required"`, (await t.marked(UNDER_ROW)) === 0);
  await t.page.keyboard.press('Enter');
  await t.page.waitForTimeout(1000);
  check(`${name}: Enter closes the dialog`, (await t.windows()).length === before.length);
  await t.click(CANCEL, 1500);
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
  return translated;
}

for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'explore') {
    const t = await open(name, process.env.LOCALE ?? 'en-US');
    await t.load();
    await t.shot('home');
    await t.click(PLACES[process.env.LOCALE ?? 'en-US'].edit, 800);
    await t.shot('edit-menu');
    await t.click(PLACES[process.env.LOCALE ?? 'en-US'].preferences, 3500);
    await t.shot('general');
    await t.click(LIST, 1200);
    await t.shot('list');
    await t.close();
  } else if (name === 'update') {
    await caseUpdate(name, 'en-US', 'en_US');
  } else if (name === 'ptbr') {
    // Before any download, the tag's translation: the text stays in English
    const t = await open(`${name}-before`, 'pt-BR');
    await t.load();
    const was = await t.translate('project', 'View online');
    check('ptbr: before, the tag\'s files leave "View online" untranslated', was === 'View online', was);
    await t.close();
    await caseUpdate(name, 'pt-BR', 'pt_BR');
  } else if (name === 'other') {
    const t = await open(name, 'en-US');
    await t.load();
    await t.preferences();
    // The popup opens with the current item at the list's place: System default first, then by code (af, ar, ar_DZ...)
    // Afrikaans, af: one below System default
    await t.click(LIST, 1200);
    await t.shot('list');
    await t.click([FIRST_ITEM[0], FIRST_ITEM[1] + 1 * ITEM_STEP], 1200);
    await t.shot('af');
    t.asked.length = 0;
    await t.click(BUTTON, 500);
    const done = await t.until('[js] downloaded language files kept', 60_000);
    await t.page.waitForTimeout(800);
    await t.shot('af-checked');
    check('other: Afrikaans (no files of it in this visit): the site\'s copies fetched to compare, then the list and its zip',
      JSON.stringify([...t.asked].sort()) === JSON.stringify(['/languages/details.json', '/languages/locale_af.zip', '/locale/instruments_af.qm', '/locale/musescore_af.qm']),
      t.asked.join(', '));
    check('other: Afrikaans, whose files differ from the server\'s: written and kept', done && t.has('[languages] written: /files/data/locale/musescore_af.qm'));
    // العربية (الجزائر), ar_DZ: two below Afrikaans
    await t.click(LIST, 1200);
    await t.click([FIRST_ITEM[0], FIRST_ITEM[1] + 2 * ITEM_STEP], 1200);
    await t.shot('ar_DZ');
    t.asked.length = 0;
    const before = (await t.windows()).length;
    await t.click(BUTTON, 6000);
    await t.shot('ar_DZ-checked');
    check('other: العربية (الجزائر): the site\'s copies fetched to compare, then only the list',
      JSON.stringify([...t.asked].sort()) === JSON.stringify(['/languages/details.json', '/locale/instruments_ar_DZ.qm', '/locale/musescore_ar_DZ.qm']),
      t.asked.join(', '));
    const windows = await t.windows();
    check('other: whose site files are the server\'s: a dialog ("up to date")', windows.length === before + 1 && windows.some((w) => w.title === 'Notavia'),
      windows.map((w) => w.title).join(' | '));
    await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(1000);
    await t.click(CANCEL, 1500);
    check('other: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
  } else if (name === 'offline') {
    const t = await open(name, 'en-US');
    await t.page.route('**/languages/**', (route) => route.fulfill({ status: 502, body: '' }));
    await t.load();
    await t.preferences();
    const before = (await t.windows()).length;
    await t.click(BUTTON, 4000);
    await t.shot('after');
    check('offline: the site can\'t give the list: nothing shown (no dialog, no "Restart required"), the button as before',
      (await t.windows()).length === before && (await t.marked(UNDER_ROW)) === 0 && (await t.marked(BUTTON_RECT)) > 200);
    check('offline: the page told the app', t.has('[js] language file ' + UPSTREAM + 'details.json: not loaded'));
    // And again: the app is not stuck on the failed request
    t.log.length = 0;
    await t.click(BUTTON, 3000);
    check('offline: a second click asks again', t.has('[js] language file ' + UPSTREAM + 'details.json: not loaded'));
    await t.click(CANCEL, 1500);
    check('offline: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
  }
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
