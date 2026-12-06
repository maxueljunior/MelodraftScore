// Presses the steps of a scenario file (as tests/fixtures/note-input/slurs.json, item L9e of docs/LEVE.md) one after
// another into the prototype (the whole MuseScore Studio 4.7.6 in WebAssembly, with Qt), on one score, in a real
// browser, and keeps what Ctrl+S saves: the score the light version's tools/leve/check-note-input.mjs compares its own
// with. As tools/engine-probe/keys/run-web.mjs (which takes its own scenarios), by the keyboard only: `bar:N` is Esc,
// Esc, Ctrl+Home and Ctrl+Right N-1 times. Item L9f2: `other:<actual>:<normal>:<number>:<bracket>` is the note input
// toolbar's tuplet menu > Other... and the "Create tuplet" dialog filled by the mouse (the menu and the dialog have no
// key for it; the spin boxes by typing; <number> 0 Number, 1 Ratio, 2 None; <bracket> 0 Auto, 1 Bracket, 2 None) and
// OK, at 1600x1000. Item L9r2: `do:<code>` dispatches the action <code> (the app's dispatcher, as its toolbar button
// does: for the note input methods without a key, whose buttons the toolbar hides), and `numenter` is Enter on the
// number pad. Item L9r13: `--ini=<section>/<key>=<value>` (as many as wanted) is a line of the app's settings
// (MuseScore4.ini, which the prototype keeps in the browser) before it starts, as Preferences would have kept it: for
// example --ini=score/addAccidentalDotsArticulationsToNextNoteEntered=false. Item L9r9: `image` puts
// tests/fixtures/note-input/paste-image.png on the system's clipboard, as another program's copy. Item L9r11:
// `click:<x>:<y>` and `dblclick:<x>:<y>` the mouse at a place of the 1600x1000 window, `type:<text>` typed, and
// `shot:<name>` a screenshot next to <out.mscz>. Item L9r17: `drag:<x1>:<y1>:<x2>:<y2>` the mouse pressed at one place, moved
// to the other in steps and let go (the Percussion panel's Edit layout), and `wait:<ms>` a pause. Expects
// `npm run dev:wasm` on port 8091.
//   node tools/leve/run-prototype-keys.mjs <scenarios.json> <base.mscz> <out.mscz> [--ini=…]
import { chromium } from '@playwright/test';
import { copyFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [scenarioFile, base, out] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
/** The settings' lines by section, as QSettings writes them ("[score]", "key=value") */
const iniSections = new Map();
for (const arg of process.argv.slice(2).filter((a) => a.startsWith('--ini='))) {
  const [path, value] = arg.slice(6).split('=');
  const slash = path.indexOf('/');
  const section = path.slice(0, slash);
  if (!iniSections.has(section)) iniSections.set(section, []);
  iniSections.get(section).push(`${path.slice(slash + 1).replaceAll('/', '\\')}=${value}`);
}
const iniText = [...iniSections].map(([section, lines]) => `[${section}]\n${lines.join('\n')}\n`).join('');
const steps = JSON.parse(readFileSync(scenarioFile, 'utf8'));

const KEY_NAMES = { ctrl: 'Control', shift: 'Shift', alt: 'Alt', esc: 'Escape', delete: 'Delete', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', home: 'Home', end: 'End', numenter: 'NumpadEnter', backspace: 'Backspace', enter: 'Enter', tab: 'Tab' };
const toPlaywright = (token) => token.split('+').map((part) => KEY_NAMES[part] ?? part).join('+');

// Real Chrome, as run-web.mjs
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
// Item L9r4: copy and paste through the system's clipboard, as run-web.mjs
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
// (item L9r13: as tools/engine-probe/keys/canvas-check.mjs gives the app its settings)
if (iniText) {
  await context.addInitScript((text) => {
    const key = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
    if (!localStorage.getItem(key)) localStorage.setItem(key, text);
  }, iniText);
}
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1000);
await page.locator('#file').setInputFiles(base);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(base));
await page.waitForTimeout(3000);

const press = async (token) => {
  await page.keyboard.press(toPlaywright(token));
  await page.waitForTimeout(300);
};
/** Item L9f2: the tuplet menu of the toolbar > Other..., the dialog filled and OK (places in a 1600x1000 window) */
const customTuplet = async (token) => {
  const [, actual, normal, number, bracket] = token.split(':');
  await page.mouse.click(843, 130);
  await page.waitForTimeout(800);
  await page.mouse.click(862, 421);
  await page.waitForTimeout(1500);
  for (const [x, value] of [[738, actual], [830, normal]]) {
    await page.mouse.click(x, 393, { clickCount: 3 });
    await page.keyboard.press('Control+a');
    await page.keyboard.type(value);
    await page.waitForTimeout(150);
  }
  await page.mouse.click(683, 493 + 27 * Number(number));
  await page.mouse.click(814, 493 + 27 * Number(bracket));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}.dialog-${actual}-${normal}-${number}-${bracket}.png` });
  await page.mouse.click(721, 595);
  await page.waitForTimeout(800);
};
for (const step of steps) {
  for (const token of step.keys.split(' ').filter(Boolean)) {
    if (token.startsWith('other:')) {
      await customTuplet(token);
    } else if (token.startsWith('do:')) {
      await page.evaluate((code) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [code]), token.slice(3));
      await page.waitForTimeout(300);
    } else if (token.startsWith('click:')) {
      // Item L9r11: a click at x:y of the 1600x1000 window (what the keys can't do: a string tunings selected by the
      // mouse, which the desktop's Edit strings needs, NotationSelection::lastElementHit; the dialog's buttons), with
      // `dblclick:` a double click
      const [, x, y] = token.split(':');
      await page.mouse.click(Number(x), Number(y));
      await page.waitForTimeout(600);
    } else if (token.startsWith('dblclick:')) {
      const [, x, y] = token.split(':');
      await page.mouse.dblclick(Number(x), Number(y));
      await page.waitForTimeout(600);
    } else if (token.startsWith('wait:')) {
      await page.waitForTimeout(Number(token.slice(5)));
    } else if (token.startsWith('drag:')) {
      const [, x1, y1, x2, y2] = token.split(':').map(Number);
      await page.mouse.move(x1, y1);
      await page.mouse.down();
      await page.mouse.move(x1 + 10, y1 + 10, { steps: 3 });
      await page.mouse.move(x2, y2, { steps: 12 });
      await page.waitForTimeout(200);
      await page.mouse.up();
      await page.waitForTimeout(600);
    } else if (token.startsWith('type:')) {
      await page.keyboard.type(token.slice(5));
      await page.waitForTimeout(300);
    } else if (token.startsWith('shot:')) {
      await page.screenshot({ path: `${out}.${token.slice(5)}.png` });
    } else if (token === 'image') {
      // Item L9r9: an image copied in another program: tests/fixtures/note-input/paste-image.png on the system's clipboard
      await page.evaluate(async (bytes) => {
        const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }, [...readFileSync(new URL('../../tests/fixtures/note-input/paste-image.png', import.meta.url))]);
      await page.waitForTimeout(300);
    } else if (token.startsWith('bar:')) {
      await press('esc');
      await press('esc');
      await press('ctrl+home');
      for (let k = 1; k < Number(token.slice(4)); k += 1) await press('ctrl+right');
    } else {
      await press(token);
    }
  }
  console.log(step.name);
}
await page.screenshot({ path: `${out}.png` });
const downloadPromise = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
await page.keyboard.press('Control+s');
const download = await downloadPromise;
if (download) {
  copyFileSync(await download.path(), out);
  console.log(`saved ${out}`);
} else {
  console.log('nothing saved');
}
if (errors.length) console.log(`page errors: ${errors.join(' | ')}`);
await browser.close();
process.exit(download ? 0 : 1);
