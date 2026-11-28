// How long a tab takes to come back (items L7e and L7g), after `--notes=N` notes written with the Braille panel's
// six-key input in `--score=<file>` (mixer.mscz by default): the score the engine keeps, and the one it lets go
// (window.leveDropKept), which opens again from its file with the changes done again. After `npm run build:leve`.
//   node tools/leve/measure-switch.mjs [<dist>] [--score=<file>] [--notes=N] [--cdp=<address>] [--port=N]
// Each time: the other tab (tempo.mscz) shown, 0.5 s, then the first tab clicked, timed until its first page is drawn,
// three times kept and three times let go. Also the engine's WebAssembly memory with the two scores (leveStats).
// `--cdp=<address>` measures in a browser already open, as a phone's Chrome reached through USB, as measure-app.mjs
// does (`adb forward tcp:9222 localabstract:chrome_devtools_remote` and `--cdp=http://localhost:9222`; the page is
// served on `--port=N`, 4174 by default, which the phone reaches with `adb reverse tcp:4174 tcp:4174`).
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const notes = Number(option('--notes', 200));
const score = resolve(option('--score', 'tests/fixtures/playback/mixer.mscz'));
const other = resolve('tests/fixtures/playback/tempo.mscz');
const cdp = option('--cdp', '');

const server = await serve(dist, { compress: true, port: Number(option('--port', cdp ? 4174 : 0)) });
const browser = cdp ? await chromium.connectOverCDP(cdp) : await chromium.launch();
const page = cdp
  ? await (browser.contexts()[0] ?? (await browser.newContext())).newPage()
  : await browser.newPage({ locale: 'pt-BR', viewport: { width: 1600, height: 1000 } });
page.on('pageerror', (error) => console.error('[page error]', error.message));
// (a browser elsewhere gets the file's bytes: a path would be looked for on its own disk)
const fileOf = (path) => (cdp ? { name: basename(path), mimeType: 'application/octet-stream', buffer: readFileSync(path) } : path);
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
const shown = () => page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 600000 });
await page.locator('#file').setInputFiles(fileOf(score));
await shown();
await page.locator('#score').focus();
await page.keyboard.press('Control+Home');
await page.keyboard.press('ArrowRight');
await page.locator('#rail [data-panel="braille"]').click();
await page.waitForFunction(() => /^[⠀-⣿ ]+$/.test(document.querySelector('.br-text')?.value ?? ''), null, { timeout: 60000 });
await page.locator('.br-text').focus();
await page.keyboard.press('n');
await page.waitForFunction(() => document.querySelector('.br')?.classList.contains('br-input'));
const cell = async (...keys) => {
  for (const key of keys) await page.keyboard.down(key);
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
};
const started = Date.now();
await cell('k');
for (let i = 0; i < notes; i += 1) {
  // C and D quarters in turn: a second each time, so no octave mark (the status bar names the note, in any language)
  await cell(...(i % 2 ? ['f', 'k', 'l'] : ['f', 'j', 'k', 'l']));
  const want = i % 2 ? 'D4' : 'C4';
  await page.waitForFunction((w) => new RegExp(`\\b${w}\\b`).test(document.querySelector('#status')?.textContent ?? ''), want, { timeout: 60000 });
}
await page.keyboard.press('n');
const writingMs = Date.now() - started;
await page.locator('#file').setInputFiles(fileOf(other));
await page.waitForFunction(() => document.querySelectorAll('.tablist [role="tab"]').length === 2 && document.querySelector('#score')?.dataset.state === 'shown');
const tab = page.locator('.tablist [role="tab"]').first();

/** The other tab, then the first, timed until its first page is drawn; `drop`: the engine lets the first go before. */
async function comeBack(drop) {
  await page.locator('.tablist [role="tab"]').nth(1).click();
  await shown();
  if (drop) await page.evaluate(() => window.leveDropKept());
  await page.waitForTimeout(500);
  const t0 = Date.now();
  await tab.click();
  await page.waitForFunction(() => document.querySelector('.tablist [role="tab"]')?.getAttribute('aria-selected') === 'true');
  await shown();
  return Date.now() - t0;
}
const keptMs = [await comeBack(false), await comeBack(false), await comeBack(false)];
const stats = await page.evaluate(() => window.leveStats());
const droppedMs = [await comeBack(true), await comeBack(true), await comeBack(true)];
console.log(
  JSON.stringify({
    score: basename(score),
    notes,
    writingMs,
    keptMs,
    droppedMs,
    scoresRead: (await page.evaluate(() => window.leveStats())).scoresRead,
    engineMB: Math.round(stats.wasmHeapBytes / 1048576),
    browser: cdp ? 'connected' : 'headless',
  }),
);
if (cdp) await page.close();
else await browser.close();
await server.close();
