// Checks Customize kit (item L9r18 of docs/LEVE.md) in the page built (`npm run build:leve`), in Chromium, on
// drum-base.mscz (item L9r5), its drum staff's second measure selected, the dialog opened by the Percussion panel's
// Customize kit. The steps: Acoustic Snare selected in the list, its notehead group Cross, staff line 5, voice 2, stem
// Down (each applied at once, the desktop's valueChanged); the empty pitch 60 selected, "Hi Bongo" typed (the first
// letter applies it, with the first notehead group) and staff line 2 (its line was -1: what Drumset::clear left of the standard drumset); Closed Hi-Hat renamed "Hat" (not applied) and its
// shortcut A (Bass Drum 1's: the warning, OK), applied with the name; OK. The drumset saved (each drum's head, line,
// voice, stem, shortcut and name) is compared with what the desktop's code gives for those steps, worked out below,
// and so is the number of "Edit drumset" in the undo stack (one each time the desktop calls replaceDrumset). Then Undo
// takes them all back; Cancel after a change puts the drumset back (cancel: one more "Edit drumset"); Esc after a
// change keeps it (reject). The prototype's Percussion panel does not answer clicks in the WebAssembly window (decision
// 1 of L9r17), so the steps are checked against the desktop's code. Usage: node tools/leve/check-customize-kit.mjs
// [dist-leve] [--viewport=1600x1000] [--shot=file.png] [--save=out.mscz]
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
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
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

const dlg = '#kit-dlg';
const row = (pitch) => page.locator(`${dlg} tr[data-pitch="${pitch}"]`);
const open = async () => {
  await page.locator('.perc-tool', { hasText: 'Customize kit' }).click();
  await page.waitForSelector(`${dlg} tr[aria-selected="true"]`, { timeout: 30000 });
};
const pick = async (pitch) => {
  await row(pitch).scrollIntoViewIfNeeded();
  await row(pitch).click();
};

/** The drumset saved for the score's instrument: { pitch: [head, line, voice, stem, shortcut, name] } */
const drumset = (mscz) => {
  const entries = unzipSync(mscz);
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  const text = Buffer.from(entries[name]).toString('utf8');
  const instrument = /<Instrument[^>]*>[\s\S]*?<\/Instrument>/.exec(text)?.[0] ?? '';
  const drums = {};
  for (const m of instrument.matchAll(/<Drum pitch="(\d+)">([\s\S]*?)<\/Drum>/g)) {
    const field = (tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(m[2])?.[1] ?? '';
    drums[m[1]] = [field('head'), Number(field('line')), Number(field('voice')), Number(field('stem')), field('shortcut'), field('name')];
  }
  return drums;
};
const saved = async () => drumset(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'));
const original = drumset(readFileSync(join(fixtures, 'drum-base.mscz')));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const differences = (got, want) =>
  [...new Set([...Object.keys(got), ...Object.keys(want)])]
    .filter((p) => JSON.stringify(got[p]) !== JSON.stringify(want[p]))
    .map((p) => `${p}: ${JSON.stringify(got[p])} (want ${JSON.stringify(want[p])})`)
    .join('; ');

const before = await undoTitle();
await open();
// No note selected (a range): the first row, by the name from Z (loadPitchesList, sortItems(3, Descending))
const first = await page.$eval(`${dlg} tr[aria-selected="true"]`, (tr) => Number(tr.dataset.pitch));
if (first !== 54) fail(`the dialog opened on ${first}, not Tambourine (54)`);
const names = await page.$$eval(`${dlg} tbody tr`, (list) => list.slice(0, 4).map((tr) => tr.cells[3].textContent));
if (names.join() !== 'Tambourine,Splash Cymbal,Side Stick,Ride Cymbal 2') fail(`the list starts ${names.join()}`);

// Acoustic Snare: Cross, staff line 5, voice 2, stem Down: four "Edit drumset"
await pick(38);
await page.locator('#kit-head').selectOption({ value: 'cross' });
await idle();
await page.locator('#kit-line').fill('5');
await idle();
await page.locator('#kit-voice').selectOption({ value: '1' });
await idle();
await page.locator('#kit-stem').selectOption({ value: '2' });
await idle();
if (!/Edit drumset/.test((await undoTitle()) ?? '')) fail(`after the changes the undo title is ${await undoTitle()}`);

// The pitch 60, empty: its fields off until a name is typed; "H" applies it with the first notehead group, the rest is
// kept; then staff line -1 applies the whole name
await pick(60);
if (!(await page.locator('#kit-head').isDisabled())) fail('the notehead group is on for a pitch without a name');
await page.locator('#kit-name').focus();
await page.keyboard.type('Hi Bongo');
await idle();
await page.locator('#kit-line').fill('2');
await idle();

// Closed Hi-Hat: "Hat" (kept, not applied) and the shortcut A, which Bass Drum 1 had
await pick(42);
await page.locator('#kit-name').fill('Hat');
await page.locator('#kit-shortcut').click();
await page.waitForSelector('#perc-shortcut-dlg');
await page.keyboard.press('a');
await page.locator('#perc-shortcut-dlg .btn.primary').click();
await page.waitForSelector('#ask-dlg');
await page.locator('#ask-dlg .btn.primary').click();
await idle();
await page.waitForFunction(() => document.querySelector('#kit-shortcut')?.textContent === 'A', null, { timeout: 5000 }).catch(() => {});
if ((await page.locator('#kit-shortcut').textContent()) !== 'A') fail(`the shortcut button says ${await page.locator('#kit-shortcut').textContent()}`);
if ((await row(36).locator('td').nth(2).textContent()) !== '') fail('Bass Drum 1 kept its shortcut in the list');
if (shot) {
  await page.screenshot({ path: shot });
  console.log(`screenshot: ${shot}`);
}
await page.locator(`${dlg} .btn.primary`).click();
await idle();
await page.waitForTimeout(300);
await idle();

// What the desktop's code gives: replaceDrumset 4 times for the snare, once for "H", once for -1, once for the
// shortcut, once for OK
const want = structuredClone(original);
want[38] = ['cross', 5, 1, 2, 'B', 'Acoustic Snare'];
// (the pitch 60 keeps what the instrument read from the file kept of the standard drumset, Drumset::clear: line -1,
// voice 1, stem up)
want[60] = ['normal', 2, 0, 1, '', 'Hi Bongo'];
want[42] = [original[42][0], original[42][1], original[42][2], original[42][3], 'A', 'Hat'];
want[36] = [...original[36].slice(0, 4), '', original[36][5]];
const got = await saved();
if (saveTo) writeFileSync(saveTo, Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'));
const asTheCode = same(got, want);
if (!asTheCode) fail(`the drumset saved differs: ${differences(got, want)}`);

// Undo: 8 "Edit drumset", then the drumset opened
let undone = 0;
while ((await undoTitle()) !== before && undone < 20) {
  if (!/Edit drumset/.test((await undoTitle()) ?? '')) break;
  await page.keyboard.press('Control+z');
  await idle();
  undone += 1;
}
if (undone !== 8) fail(`${undone} "Edit drumset" undone, not 8`);
if (!same(await saved(), original)) fail(`after the undos the drumset differs: ${differences(await saved(), original)}`);

// Cancel after a change: the drumset as it was (two "Edit drumset")
await page.locator('#score').focus();
await open();
await pick(38);
await page.locator('#kit-head').selectOption({ value: 'diamond' });
await idle();
if ((await saved())[38][0] !== 'diamond') fail('the notehead group was not applied at once');
await page.locator(`${dlg} .dlg-foot .btn`, { hasText: 'Cancel' }).click();
await idle();
await page.waitForTimeout(200);
await idle();
if (!same(await saved(), original)) fail(`after Cancel the drumset differs: ${differences(await saved(), original)}`);

// Esc after a change: kept
await open();
await pick(38);
await page.locator('#kit-stem').selectOption({ value: '2' });
await idle();
await page.keyboard.press('Escape');
await idle();
await page.waitForTimeout(200);
const afterEsc = await saved();
if (afterEsc[38][3] !== 2) fail(`after Esc the snare's stem is ${afterEsc[38][3]}`);
if (await page.locator(dlg).count()) fail('Esc did not close the dialog');
let more = 0;
while (/Edit drumset/.test((await undoTitle()) ?? '') && more < 10) {
  await page.keyboard.press('Control+z');
  await idle();
  more += 1;
}
if (more !== 3) fail(`${more} "Edit drumset" after Cancel and Esc, not 3`);

console.log(JSON.stringify({ viewport: `${width}x${height}`, drums: Object.keys(got).length, drumsetAsTheCode: asTheCode, undone, afterCancelAndEsc: more }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : "Customize kit saved the drumset the desktop's code gives");
process.exitCode = failures ? 1 : 0;
