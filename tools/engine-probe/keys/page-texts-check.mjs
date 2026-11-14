// Item 7f2: the page's own texts in the app's language. For each case (the browser's languages, given by a start script
// as in languages-check.mjs, or the language set in Preferences, the kept MuseScore4.ini), opens the app in Chrome and
// checks: the page's texts are in the language the app picked ("[js] page texts: <code>" is the app's "[js] language:
// <code>"); the bar's buttons, link, status and chevrons are the texts of locale/page_<code>.json (English for English);
// the <html lang>; the bar is not shown in English first (it is hidden until the texts are there); and the open and save
// pickers' file types are the app's own translations (asked of the app, _parityTranslate), as the desktop's Open and
// Save dialogs show them: the tag's translation of each, from share/locale/musescore_<code>.ts (TS_DIR, the folder of
// the tag's .ts files; without it, only that they are not English where the language has them). Takes a picture of
// the bar of each, at the desktop's width and at a tablet's.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/page-texts-check.mjs <out dir> [case ...]
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(process.argv[2] ?? '.cache/page-texts-check');
mkdirSync(out, { recursive: true });
const here = fileURLToPath(new URL('.', import.meta.url));
const LOCALE = join(here, '..', 'site', 'locale');
const { PAGE_TEXTS } = await import(new URL('../overlay/src/web/appjs/distr/pagetexts.js', import.meta.url).href);
const TS_DIR = process.env.TS_DIR ?? '';

// name: [browser languages, the language set in Preferences or null, the code the page and the app must show]
const CASES = {
  'safari-de': [['de-DE'], null, 'de'],
  'safari-ptbr': [['pt-BR'], null, 'pt_BR'],
  'safari-he': [['he-IL'], null, 'he'],
  'safari-ja': [['ja-JP'], null, 'ja'],
  'chrome-ru': [['ru-RU', 'ru', 'en-US', 'en'], null, 'ru'],
  'chrome-ptpt': [['pt-PT', 'pt', 'en-US', 'en'], null, 'pt_BR'],
  'en-us': [['en-US', 'en'], null, 'en_US'],
  'prefs-ptbr': [['en-US', 'en'], 'pt_BR', 'pt_BR'],
  'prefs-zh-tw': [['de-DE'], 'zh_TW', 'zh_TW'],
  unknown: [['xx'], null, ''],
};
const only = process.argv.slice(3);
const names = only.length ? only : Object.keys(CASES);

// The open picker's types (the page's OPEN_TYPES) and the save picker's (MuseScore file, and the folder type in Chrome)
const OPEN_NAMES = ['All supported files', 'MuseScore files', 'MusicXML files', 'MIDI files', 'MNX files (experimental)', 'MuseData files',
  'Capella files', 'BB files (experimental)', 'Overture / Score Writer files (experimental)', 'Bagpipe Music Writer files (experimental)',
  'Guitar Pro files', 'Power Tab Editor files (experimental)', 'MEI files', 'TablEdit files (experimental)',
  'Uncompressed MuseScore folders (experimental)', 'MuseScore developer files'];
const SAVE_NAMES = ['MuseScore file', 'Uncompressed MuseScore folder (experimental)'];

// The tag's translations of context "project" (the .ts the app's .qm is made from), finished ones only
function tagTranslations(code) {
  const file = join(TS_DIR, `musescore_${code}.ts`);
  if (!TS_DIR || !existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const found = {};
  for (const ctx of text.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
    if (ctx[1] !== 'project') continue;
    for (const m of ctx[2].matchAll(/<message>([\s\S]*?)<\/message>/g)) {
      const src = m[1].match(/<source>([\s\S]*?)<\/source>/);
      const tr = m[1].match(/<translation(?: type="(\w+)")?>([\s\S]*?)<\/translation>/);
      if (!src || !tr || tr[1] || m[1].includes('<comment>')) continue;
      found[decode(src[1])] = decode(tr[2]);
    }
  }
  return found;
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const results = [];
for (const name of names) {
  const [languages, setting, expected] = CASES[name];
  const texts = expected && existsSync(join(LOCALE, `page_${expected}.json`)) ? JSON.parse(readFileSync(join(LOCALE, `page_${expected}.json`), 'utf8')) : {};
  const t = (id) => texts[id] || PAGE_TEXTS[id];
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: languages[0] });
  await context.addInitScript(([list, language]) => {
    Object.defineProperty(Navigator.prototype, 'languages', { get: () => list.slice(), configurable: true });
    Object.defineProperty(Navigator.prototype, 'language', { get: () => list[0], configurable: true });
    if (language) localStorage.setItem('kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini', `[General]\nlanguage=${language}\n`);
    // The pickers: what the page asks for, then a cancel, as the user's Esc
    window.__pickers = [];
    const record = (kind) => async (options) => {
      window.__pickers.push({ kind, types: (options?.types ?? []).map((type) => type.description) });
      throw new DOMException('The user aborted a request.', 'AbortError');
    };
    window.showOpenFilePicker = record('open');
    window.showSaveFilePicker = record('save');
    // The bar as the page first draws it: hidden while the texts load, never English first
    window.__firstBar = null;
    const seen = new MutationObserver(() => {
      const status = document.querySelector('#status');
      if (!status || window.__firstBar) return;
      window.__firstBar = { pending: document.documentElement.classList.contains('texts-pending'), visibility: getComputedStyle(status).visibility, text: status.textContent };
      seen.disconnect();
    });
    seen.observe(document, { childList: true, subtree: true });
  }, [languages, setting]);
  const page = await context.newPage();
  const log = [];
  page.on('console', (m) => log.push(m.text()));
  await page.goto('http://localhost:8091/?firstlaunch=0', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  const bar = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    pending: document.documentElement.classList.contains('texts-pending'),
    open: document.querySelector('#open').textContent,
    addSoundFont: document.querySelector('#add-sound-font').textContent,
    source: document.querySelector('#source').textContent,
    status: document.querySelector('#status').textContent,
    statusDir: document.querySelector('#status').dir,
    turnUpright: document.querySelector('#turn-upright').textContent,
    graphicsGone: document.querySelector('#rescue-text').textContent,
    scrollLeft: document.querySelector('.bar-hint-left')?.getAttribute('aria-label'),
    scrollRight: document.querySelector('.bar-hint-right')?.getAttribute('aria-label'),
    first: window.__firstBar,
  }));
  await page.screenshot({ path: join(out, `${name}-bar.png`), clip: { x: 0, y: 0, width: 1600, height: 40 } });
  // The open picker, by the bar's Open score; and the app's names of the save picker's types
  await page.locator('#open').click();
  await page.waitForTimeout(500);
  const app = await page.evaluate((list) => list.map((text) => window.muapi.Module.ccall('parityTranslate', 'string', ['string', 'string'], ['project', text])), [...OPEN_NAMES, ...SAVE_NAMES]);
  const pickers = await page.evaluate(() => window.__pickers);
  // A tablet's width: the bar scrolls sideways, with its chevron
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, `${name}-bar-narrow.png`), clip: { x: 0, y: 0, width: 820, height: 40 } });
  writeFileSync(join(out, `${name}-console.txt`), log.join('\n'));
  await context.close();

  // eslint-disable-next-line no-control-regex
  const plain = log.map((l) => l.replace(/\u001b\[[0-9;]*m/g, ''));
  const appLanguage = plain.map((l) => /\[js\] language: (\S+)/.exec(l)).find(Boolean)?.[1];
  const pageLanguage = plain.map((l) => /\[js\] page texts: (\S+)/.exec(l)).find(Boolean)?.[1];
  const tag = tagTranslations(expected);
  const wantedApp = [...OPEN_NAMES, ...SAVE_NAMES].map((text) => (tag && tag[text]) || (tag ? text : null));
  const openTypes = pickers.find((p) => p.kind === 'open')?.types ?? [];
  const checks = {
    'the page and the app in the same language': pageLanguage === (expected || 'none') && appLanguage === (expected || 'none'),
    'html lang': bar.lang === (expected ? expected.replace('@', '-').replace(/_/g, '-') : 'en'),
    'the bar was hidden until its texts were there': bar.first?.pending === true && bar.first?.visibility === 'hidden' && !bar.pending,
    'Open score': bar.open === t('openScore'),
    'Add SoundFont': bar.addSoundFont === t('addSoundFont'),
    'the source link': bar.source === t('sourceLink'),
    'Ready': bar.status === t('ready'),
    'the notices': bar.turnUpright === t('turnUpright') && bar.graphicsGone === t('graphicsGone'),
    'the chevrons': bar.scrollLeft === t('scrollLeft') && bar.scrollRight === t('scrollRight'),
    'right to left': bar.statusDir === (['he', 'ar', 'fa'].includes(expected) ? 'rtl' : ''),
    'the open picker shows the app\'s names': openTypes.length === OPEN_NAMES.length && openTypes.every((type, i) => type === app[i]),
    'the app\'s names are the tag\'s translations': wantedApp.every((want, i) => want === null || app[i] === want),
  };
  const ok = Object.values(checks).every(Boolean);
  results.push({ name, languages, setting, expected: expected || 'none', appLanguage, pageLanguage, bar, openTypes, app, checks, ok });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: page ${pageLanguage}, app ${appLanguage}; "${bar.open}", "${bar.status}"; open picker: ${openTypes.slice(0, 2).join(' | ')}`);
  for (const [check, passed] of Object.entries(checks)) if (!passed) console.log(`     not: ${check}`);
}
await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 1));
const passed = results.filter((r) => r.ok).length;
console.log(`${passed} of ${results.length}`);
process.exitCode = passed === results.length ? 0 : 1;
