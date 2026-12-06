// Checks the Percussion panel's Layout menu, Edit layout and each pad's menu (item L9r17 of docs/LEVE.md) in the
// page built (`npm run build:leve`), in Chromium, on drum-base.mscz (item L9r5), its drum staff's second measure
// selected: Layout > 6 columns; Edit layout, where Bass Drum 1 is dragged to the empty place at the end, Acoustic Snare
// swapped with Closed Hi-Hat by the keyboard (Enter, Right, Enter), a row added, Ride Cymbal 2 dragged into it and the
// third row deleted, then Finish editing; Open Hi-Hat's menu > Delete pad; Crash Cymbal 1's menu > Define keyboard
// shortcut…, A (Bass Drum 1's: the warning, OK) and Save. The drumset saved (the instrument's <Drum>s and
// <percussionPanelColumns>: each drum's row, column and shortcut) is compared with what the desktop's code gives for
// those steps, worked out below; with --reset, Layout > Reset layout after them gives drum-base's own layout back
// (its template's) with the deleted drums, the new shortcuts kept. (The prototype's Percussion panel does not stay
// drawn in the WebAssembly window, so its clicks cannot be recorded: decision 1 of L9r17.) Also: Undo takes each step back ("Edit drumset"), and Preview plays a pad
// (drumsHeard) without writing. Usage: node tools/leve/check-percussion-layout.mjs [dist-leve] [--viewport=1600x1000]
// [--reset] [--shot=file.png] [--save=out.mscz]
import { readFileSync, writeFileSync } from 'node:fs';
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
const reset = args.includes('--reset');
const shot = option('--shot', '');
const saveTo = option('--save', '');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
// (item L9r22: the panel opened and closed by hand here, not by itself: Preferences > Percussion's "Never")
await page.addInitScript(() => localStorage.getItem('leve.prefs.app') || localStorage.setItem('leve.prefs.app', JSON.stringify({ percussionPanelAutoShowMode: 2 })));
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: true })));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(join(fixtures, 'drum-base.mscz'));
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
await page.locator('#score').focus();
const idle = () => page.evaluate(() => window.leveIdle());
const undoTitle = () => page.locator('.undo [data-a="action://notation/undo"]').getAttribute('title');
await page.keyboard.press('Control+Home');
await idle();
await page.keyboard.press('Control+ArrowRight');
await idle();
if (!(await page.evaluate(() => window.leveCommand('toggle-percussion-panel')))) fail('View > Percussion was not enabled');
await page.waitForSelector('.perc-pad[data-pitch]', { timeout: 30000 });
const grid = () =>
  page.$$eval('.perc-grid > *', (list) => list.map((el) => (el.dataset.pitch ? Number(el.dataset.pitch) : -1)));
const columns = () => page.$eval('.perc-grid', (g) => Number(g.style.getPropertyValue('--perc-columns')));
const pad = (pitch) => page.locator(`.perc-pad[data-pitch="${pitch}"]`);
const place = (index) => page.locator(`.perc-grid > :nth-child(${index + 1})`);
const menuItem = (name) => page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: name });
const layoutMenu = async () => {
  await page.locator('.perc-tool', { hasText: 'Layout' }).click();
  await page.waitForSelector('.pop[role="menu"]');
};
const drag = async (from, to) => {
  // (on a tablet and a phone the panel scrolls: both places shown first)
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 3);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 3 + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
};

// Preview: a pad heard, nothing written
const before = await undoTitle();
const heard = (await page.evaluate(() => window.leveStats())).drumsHeard;
await page.locator('.perc-tool', { hasText: 'Preview' }).click();
await pad(38).click();
await idle();
await page.waitForTimeout(1500);
await idle();
const heardAfter = (await page.evaluate(() => window.leveStats())).drumsHeard;
if (heardAfter <= heard) fail(`Preview did not play the pad (drumsHeard ${heard} -> ${heardAfter})`);
if ((await undoTitle()) !== before) fail('Preview wrote something');
await page.locator('.perc-tool', { hasText: 'Write' }).click();

// Layout > 6 columns
await layoutMenu();
await menuItem('8 columns').click();
await menuItem(/^6$/).first().click();
await idle();
if ((await columns()) !== 6) fail(`6 columns: the grid has ${await columns()}`);
if (!/Edit drumset/.test((await undoTitle()) ?? '')) fail(`after 6 columns the undo title is ${await undoTitle()}`);
console.log(`6 columns: ${JSON.stringify(await grid())}`);

// Edit layout
await layoutMenu();
await menuItem('Edit layout').click();
await page.waitForSelector('.perc.editing');
let list = await grid();
await drag(pad(36), place(list.length - 1));
list = await grid();
if (list.at(-1) !== 36 || list[0] !== -1) fail(`the drag left ${JSON.stringify(list)}`);
await pad(38).focus();
await page.keyboard.press('Enter');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('Enter');
list = await grid();
if (list[1] !== 42 || list[2] !== 38) fail(`the keyboard swap left ${JSON.stringify(list)}`);
await page.locator('.perc-add-row').click();
list = await grid();
await drag(pad(59), place(list.length - 4));
await page.locator('.perc-row-delete').nth(2).click();
list = await grid();
console.log(`edited: ${JSON.stringify(list)}`);
await page.locator('.perc-finish').click();
await idle();
console.log(`finished: ${JSON.stringify(await grid())}`);

// Open Hi-Hat's menu > Delete pad
await pad(46).click({ button: 'right' });
await menuItem('Delete pad').click();
await idle();
if (await pad(46).count()) fail('Open Hi-Hat is still there');

// Crash Cymbal 1's menu (by its foot) > Define keyboard shortcut…, A, Save, and OK to the warning
await pad(49).locator('.perc-foot').click();
await menuItem('Define keyboard shortcut').click();
await page.waitForSelector('#perc-shortcut-dlg');
await page.keyboard.press('a');
const info = await page.locator('.perc-sc-info').textContent();
if (!/Bass Drum 1/.test(info)) fail(`the dialog says "${info}"`);
await page.locator('#perc-shortcut-dlg .btn.primary').click();
await page.waitForSelector('#ask-dlg');
await page.locator('#ask-dlg .btn.primary').click();
await page.waitForFunction(() => document.querySelector('.perc-pad[data-pitch="49"] .perc-key')?.textContent === 'A', null, { timeout: 5000 }).catch(() => {});
await idle();
const keys = await page.$$eval('.perc-pad[data-pitch]', (l) => Object.fromEntries(l.map((b) => [b.dataset.pitch, b.querySelector('.perc-key').textContent])));
if (keys[49] !== 'A' || keys[36] !== '') fail(`shortcuts: Crash ${keys[49]}, Bass Drum 1 "${keys[36]}"`);

if (reset) {
  await layoutMenu();
  await menuItem('Reset layout').click();
  await idle();
  console.log(`reset: ${JSON.stringify(await grid())}`);
}
if (shot) {
  await page.screenshot({ path: shot });
  console.log(`screenshot: ${shot}`);
}

const dump = await page.evaluate(() => window.leveDump());
if (saveTo) writeFileSync(saveTo, Buffer.from(dump.mscz, 'base64'));
/** The drumset saved for the score's instrument: { columns, drums: { pitch: [row, column, shortcut] } } */
const drumset = (entries) => {
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  const text = Buffer.from(entries[name]).toString('utf8');
  const instrument = /<Instrument[^>]*>[\s\S]*?<\/Instrument>/.exec(text)?.[0] ?? '';
  const drums = {};
  for (const m of instrument.matchAll(/<Drum pitch="(\d+)">([\s\S]*?)<\/Drum>/g)) {
    const field = (tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(m[2])?.[1] ?? '';
    drums[m[1]] = [Number(field('panelRow')), Number(field('panelColumn')), field('shortcut')];
  }
  return { columns: Number(/<percussionPanelColumns>(\d+)</.exec(instrument)?.[1] ?? 8), drums };
};
const before8 = [36, 38, 42, 46, 49, 51, 48, 43, 35, 37, 44, 57, 50, 47, 45, 41, 40, 54, 56, 52, 55, 53, 59, -1];
const original = drumset(unzipSync(readFileSync(join(fixtures, 'drum-base.mscz'))));
const got = drumset(unzipSync(Buffer.from(dump.mscz, 'base64')));
// What the desktop's code gives for the steps (PercussionPanelModel::setColumns, PercussionPanelPadListModel::movePad,
// addEmptyRow and deleteRow, finishEditing, onDeletePadRequested, editPercussionShortcut; for --reset,
// constructDefaultLayout from the instrument's template, which is drum-base's own layout): the place of each drum, and
// the shortcuts
const grid6 = reset ? before8 : [-1, 42, 38, -1, 49, 51, 48, 43, 35, 37, 44, 57, 56, 52, 55, 53, -1, 36, -1, -1, 59, -1, -1, -1];
const wantColumns = reset ? 8 : 6;
const want = {};
grid6.forEach((pitch, i) => {
  if (pitch < 0) return;
  const shortcut = pitch === 49 ? 'A' : pitch === 36 ? '' : original.drums[pitch][2];
  want[pitch] = [Math.floor(i / wantColumns), i % wantColumns, shortcut];
});
const same = got.columns === wantColumns && JSON.stringify(Object.entries(got.drums).sort()) === JSON.stringify(Object.entries(want).sort());
if (!same) fail(`the drumset saved is ${JSON.stringify(got)}, not ${JSON.stringify({ columns: wantColumns, drums: want })}`);
const lines = Object.keys(got.drums).length;

// Undo takes the steps back, one each
const steps = reset ? 6 : 5;
for (let i = 0; i < steps; i += 1) {
  await page.keyboard.press('Control+z');
  await idle();
}
await page.waitForTimeout(300);
if ((await columns()) !== 8) fail(`after ${steps} undos the grid has ${await columns()} columns`);
console.log(JSON.stringify({ viewport: `${width}x${height}`, reset, drums: lines, drumsetAsTheCode: same, undone: await grid() }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : "the panel saved the drumset the desktop's code gives");
process.exitCode = failures ? 1 : 0;
