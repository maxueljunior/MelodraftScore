// Item 7f: the language the web app shows, from the browser's languages, as the desktop app picks it from the system's.
// For each list of browser languages (navigator.languages, given by a start script; Playwright's locale gives only one,
// as Safari does), opens the app in Chrome and checks, in its log, that the page downloaded the translation of the
// language the app picked: the page's "[js] language: <code>", the app's "System languages: (...)" (QLocale::system()
// .uiLanguages(), the list the app picks from), and no "Could not find resource" (the app picked a language whose files
// the page did not download, and shows its source texts). Takes a picture of the Home page of each.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/languages-check.mjs <out dir> [case ...]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? '.cache/languages-check');
mkdirSync(out, { recursive: true });

// name: [browser languages, the language code the app must show]
const CASES = {
  'safari-de': [['de-DE'], 'de'],
  'safari-fr': [['fr-FR'], 'fr'],
  'safari-ja': [['ja-JP'], 'ja'],
  'safari-ptbr': [['pt-BR'], 'pt_BR'],
  'safari-he': [['he-IL'], 'he'],
  'chrome-ptpt': [['pt-PT', 'pt', 'en-US', 'en'], 'pt_BR'],
  'chrome-de-at': [['de-AT', 'en-US'], 'de'],
  'legacy-no': [['no'], 'nb'],
  'zh-hant': [['zh-Hant-TW'], 'zh_TW'],
  'en-us': [['en-US', 'en'], 'en_US'],
  unknown: [['xx'], ''],
};
const only = process.argv.slice(3);
const names = only.length ? only : Object.keys(CASES);

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const results = [];
for (const name of names) {
  const [languages, expected] = CASES[name];
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: languages[0] });
  await context.addInitScript((list) => {
    Object.defineProperty(Navigator.prototype, 'languages', { get: () => list.slice(), configurable: true });
    Object.defineProperty(Navigator.prototype, 'language', { get: () => list[0], configurable: true });
  }, languages);
  const page = await context.newPage();
  const log = [];
  page.on('console', (m) => log.push(m.text()));
  await page.goto('http://localhost:8091/?firstlaunch=0', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, `${name}.png`) });
  writeFileSync(join(out, `${name}-console.txt`), log.join('\n'));
  await context.close();

  // eslint-disable-next-line no-control-regex
  const plain = log.map((l) => l.replace(/\u001b\[[0-9;]*m/g, ''));
  const picked = plain.map((l) => /\[js\] language: (\S+)/.exec(l)).find(Boolean)?.[1];
  const system = plain.find((l) => l.includes('System languages:'))?.replace(/.*System languages: /, '').trim();
  const missing = plain.filter((l) => /Could not find resource|Unsupported language code/.test(l));
  const ok = (picked === (expected || 'none')) && missing.length === (expected ? 0 : 1);
  results.push({ name, languages, expected: expected || 'none', picked, system, missing, ok });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: browser ${languages.join(',')} -> page ${picked}, app's list ${system}${missing.length ? `, ${missing.join('; ')}` : ''}`);
}
await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 1));
const passed = results.filter((r) => r.ok).length;
console.log(`${passed} of ${results.length}`);
process.exitCode = passed === results.length ? 0 : 1;
