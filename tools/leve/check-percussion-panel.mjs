// Checks the Percussion panel (item L9r10 of docs/LEVE.md) in the page built (`npm run build:leve`), in Chromium:
// drum-input.json's scenarios on drum-base.mscz (item L9r5), with every key of a drum (the drumset's shortcuts, alone,
// with Shift and with Ctrl+Shift) done instead by a click on its pad in the panel, with the same modifiers, and the
// other keys pressed as before. A pad does what the drum's key does (PercussionPanelModel::writePitch and
// NotationViewInputController::tryPercussionShortcut both dispatch "note-action" with the drum's pitch and the adding
// mode), so the score saved is the one the prototype saved for the keys (drum-input.prototype.mscz, the <eid>s and
// <linkedTo>s apart). Also: the panel's pads are the drumset's (names, shortcuts, MIDI notes) and it says what to do
// on a pitched staff. Usage: node tools/leve/check-percussion-panel.mjs [dist-leve] [--viewport=1600x1000] [--shot=file.png]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/note-input');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const shot = option('--shot', '');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const KEYS = { n: 'n', m: 'm', esc: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft' };
const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
// (item L9r22: the panel opened and closed by hand here, not by itself: Preferences > Percussion's "Never")
await page.addInitScript(() => localStorage.getItem('leve.prefs.app') || localStorage.setItem('leve.prefs.app', JSON.stringify({ percussionPanelAutoShowMode: 2 })));
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(join(fixtures, 'drum-base.mscz'));
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
await page.locator('#score').focus();
const idle = () => page.evaluate(() => window.leveIdle());
const panelOpen = () => page.evaluate(() => !document.querySelector('#panel').hidden);
const press = async (key) => {
  // On a tablet or a phone Esc first closes the panel over the score (the app's own, not the score's): then it is
  // pressed again for the score, and the panel opened again
  const reopen = key === 'Escape' && (await panelOpen());
  await page.keyboard.press(key);
  await idle();
  if (reopen && !(await panelOpen())) {
    await page.keyboard.press(key);
    await idle();
    await page.evaluate(() => window.leveCommand('toggle-percussion-panel'));
    await page.locator('#score').focus();
    await idle();
  }
};

// The panel, by View > Percussion's command, before anything is selected: no drumset yet
if (!(await page.evaluate(() => window.leveCommand('toggle-percussion-panel')))) fail('View > Percussion was not enabled');
await page.waitForSelector('.perc', { timeout: 30000 });
await page.waitForTimeout(300);
if (!(await page.locator('.perc-empty').isVisible())) fail('without a selection the panel does not say to select a percussion staff');
await page.locator('#score').focus();
await press('Control+Home');
await press('Control+ArrowRight');
await page.waitForSelector('.perc-pad[data-pitch]', { timeout: 30000 });
const pads = await page.$$eval('.perc-pad[data-pitch]', (list) =>
  list.map((b) => ({ pitch: Number(b.dataset.pitch), name: b.querySelector('.perc-name').textContent, key: b.querySelector('.perc-key').textContent })),
);
const columns = await page.$eval('.perc-grid', (g) => g.style.getPropertyValue('--perc-columns'));
console.log(`${pads.length} pads in ${columns} columns: ${pads.map((p) => `${p.name} (${p.pitch}${p.key ? `, ${p.key}` : ''})`).join('; ')}`);
const byKey = new Map(pads.filter((p) => p.key).map((p) => [p.key.toLowerCase(), p.pitch]));
if (byKey.size < 5) fail(`only ${byKey.size} pads with a key`);
if (shot) {
  await page.screenshot({ path: shot });
  console.log(`screenshot: ${shot}`);
}

let clicks = 0;
for (const step of JSON.parse(readFileSync(join(fixtures, 'drum-input.json'), 'utf8'))) {
  for (const key of step.keys.split(' ')) {
    if (key.startsWith('bar:')) {
      await press('Escape');
      await press('Escape');
      await press('Control+Home');
      for (let k = 1; k < Number(key.slice(4)); k += 1) await press('Control+ArrowRight');
      continue;
    }
    const drum = /^(?:(ctrl\+shift|shift)\+)?([a-z])$/.exec(key);
    const pitch = drum && byKey.get(drum[2]);
    if (pitch !== undefined && pitch !== null) {
      const modifiers = drum[1] === 'shift' ? ['Shift'] : drum[1] === 'ctrl+shift' ? ['Control', 'Shift'] : [];
      const pad = page.locator(`.perc-pad[data-pitch="${pitch}"]`);
      await pad.scrollIntoViewIfNeeded();
      await pad.click({ modifiers });
      await idle();
      clicks += 1;
      continue;
    }
    if (/^\d$/.test(key)) await press(key);
    else if (KEYS[key]) await press(KEYS[key]);
    else throw new Error(`no key for ${key}`);
  }
  console.log(`  ${step.name}  [${step.keys}]`);
}

const dump = await page.evaluate(() => window.leveDump());
const mainMscx = (entries) => {
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
};
const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'drum-input.prototype.mscz')))).split('\n');
const got = mainMscx(unzipSync(Buffer.from(dump.mscz, 'base64'))).split('\n');
const same = want.join('\n') === got.join('\n');
if (!same) {
  const at = want.findIndex((line, i) => line !== got[i]);
  fail(`the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
}
const undoTitle = await page.locator('.undo [data-a="action://notation/undo"]').getAttribute('title');
console.log(JSON.stringify({ viewport: `${width}x${height}`, pads: pads.length, padClicks: clicks, mscxLines: got.length, mscxAsThePrototype: same, undoTitle }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'the pads wrote the score the prototype saved for the drums\' keys');
process.exitCode = failures ? 1 : 0;
