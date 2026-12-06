// Checks item L9r23 of docs/LEVE.md in the page built (`npm run build:leve`), in Chromium, on drum-base.mscz (item
// L9r5), against what the desktop's code does (the prototype's percussion panels do not answer their clicks, decision 1
// of L9r17):
// - Preferences > Percussion > "Use legacy percussion panel" on: the section above it off, the Percussion panel's
//   action off (ApplicationUiActions::actionEnabled) and that panel no longer opened by itself;
// - Drumset tools open only in note input on the drum staff (NotationPageModel::doUpdateDrumsetPanelVisibility), with a
//   cell for each drum of the kit in the order of the pitches (DrumsetPalette::updateDrumset), each drawn, its tag the
//   drum's shortcut;
// - a press on a cell chooses its drum and voice (drumNoteClicked) and shows its name; a double click writes it
//   (applyPaletteElement's drum staff branch): Bass Drum 1, of voice 2, goes into voice 2 of the first measure; with
//   Shift the Acoustic Snare is added to that chord; End and Enter write the last drum; each is undone by Ctrl+Z.
// Usage: node tools/leve/check-drumset-panel.mjs [dist-leve] [--viewport=1600x1000] [--shot=file.png]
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

const mscx = (entries) => Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
const original = mscx(unzipSync(readFileSync(join(fixtures, 'drum-base.mscz'))));
const drums = {};
for (const m of original.matchAll(/<Drum pitch="(\d+)">([\s\S]*?)<\/Drum>/g)) {
  const field = (tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(m[2])?.[1] ?? '';
  if (field('name')) drums[m[1]] = { name: field('name'), voice: Number(field('voice')), shortcut: field('shortcut') };
}
const pitches = Object.keys(drums).map(Number).sort((a, b) => a - b);

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(join(fixtures, 'drum-base.mscz'));
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
const idle = async () => {
  await page.evaluate(() => window.leveIdle());
  await page.waitForTimeout(150);
  await page.evaluate(() => window.leveIdle());
};
const panelOf = () => page.evaluate(() => document.querySelector('.app')?.dataset.panel ?? null);
const key = async (k) => {
  await page.locator('#score').focus();
  await page.keyboard.press(k);
  await idle();
};
const saved = async () => mscx(unzipSync(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64')));
const count = (text, p) => (text.match(new RegExp(`<pitch>${p}</pitch>`, 'g')) ?? []).length;
const strip = page.locator('.drumset');
const cells = page.locator('.drumset-cell');
const cellOf = (pitch) => page.locator(`.drumset-cell[data-pitch="${pitch}"]`);
const results = {};

// 1. Preferences > Percussion > Use legacy percussion panel
const start = await panelOf();
await page.evaluate(() => window.leveCommand('preference-dialog'));
await page.waitForSelector('#prefs-dlg');
await page.locator('#prefs-tab-percussion').click();
const legacyBox = page.locator('#prefs-dlg label', { hasText: 'Use legacy percussion panel' }).locator('input');
if ((await legacyBox.isChecked()) || (await legacyBox.isDisabled())) fail('the legacy switch is not on offer, off');
await legacyBox.click();
const radio = page.locator('#prefs-dlg label', { hasText: 'When an unpitched percussion staff is selected' }).locator('input');
if (!(await radio.isDisabled())) fail('with the legacy panel on, "Triggering the percussion panel" is still on');
await page.locator('#prefs-dlg .btn.primary').click();
await page.waitForSelector('#prefs-dlg', { state: 'detached' });
if (!(await page.locator('#rail [data-panel="percussion"]').isDisabled())) fail('the Percussion panel button is still on');

// 2. A drum measure selected: no Percussion panel, no Drumset tools
await key('Control+Home');
if ((await panelOf()) !== start) fail(`the selection opened the panel ${await panelOf()}`);
if (await strip.isVisible()) fail('Drumset tools open outside note input');

// 3. Note input: Drumset tools, the cells in the order of the pitches
await key('n');
await page.waitForSelector('.drumset-cell', { timeout: 20000 }).catch(() => {});
if (!(await strip.isVisible())) fail('Drumset tools not open in note input');
const shown = await cells.evaluateAll((list) => list.map((c) => Number(c.dataset.pitch)));
if (JSON.stringify(shown) !== JSON.stringify(pitches)) fail(`the cells are ${shown}, not ${pitches}`);
results.cells = shown.length;
const drawn = await page.evaluate(() =>
  [...document.querySelectorAll('.drumset-cell canvas')].map((canvas) => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let inked = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) inked += 1;
    return inked;
  }),
);
if (drawn.some((n) => n === 0)) fail(`cells with nothing drawn: ${drawn.filter((n) => n === 0).length}`);
results.inked = Math.min(...drawn);
const tags = await cells.evaluateAll((list) => list.map((c) => c.querySelector('.drumset-tag')?.textContent ?? ''));
if (JSON.stringify(tags) !== JSON.stringify(pitches.map((p) => drums[p].shortcut))) fail(`the tags are ${tags}`);

// 4. Bass Drum 1 (voice 2) pressed, then double-clicked: it goes into voice 2 of the first measure
const bass = pitches.find((p) => drums[p].name === 'Bass Drum 1');
const snare = pitches.find((p) => drums[p].name === 'Acoustic Snare');
const last = pitches[pitches.length - 1];
await cellOf(bass).click();
await idle();
if ((await page.locator('.drumset-name').textContent()) !== 'Bass Drum 1') fail(`the name shown is "${await page.locator('.drumset-name').textContent()}"`);
if ((await cellOf(bass).getAttribute('aria-selected')) !== 'true') fail('the cell pressed is not selected');
const before = await saved();
await cellOf(bass).dblclick();
await idle();
let now = await saved();
const firstMeasure = (text) => /<Staff id="1">[\s\S]*?<Measure>([\s\S]*?)<\/Measure>/.exec(text)?.[1] ?? '';
const voices = firstMeasure(now).split('<voice>').slice(1);
if (count(now, bass) !== count(before, bass) + 1) fail('the double click did not write Bass Drum 1');
else if (!voices[drums[bass].voice]?.includes(`<pitch>${bass}</pitch>`)) fail(`Bass Drum 1 is not in voice ${drums[bass].voice + 1} of the first measure`);
results.bass = `voice ${drums[bass].voice + 1}`;
if (shot) await page.screenshot({ path: shot });

// 5. Shift+double click on the Acoustic Snare: added to the chord
await cellOf(snare).click();
await idle();
await cellOf(snare).dblclick({ modifiers: ['Shift'] });
await idle();
now = await saved();
const chords = [...now.matchAll(/<Chord>([\s\S]*?)<\/Chord>/g)].map((m) => m[1]);
if (count(now, snare) !== count(before, snare) + 1) fail('Shift+double click did not write the Acoustic Snare');
else if (!chords.some((c) => c.includes(`<pitch>${bass}</pitch>`) && c.includes(`<pitch>${snare}</pitch>`))) fail('the Acoustic Snare is not in the chord of Bass Drum 1');
results.chord = 'Bass Drum 1 + Acoustic Snare';

// 6. The keyboard: End chooses the last drum, Enter writes it
await cellOf(snare).focus();
await page.keyboard.press('End');
await idle();
if ((await page.locator('.drumset-name').textContent()) !== drums[last].name) fail(`End chose "${await page.locator('.drumset-name').textContent()}"`);
await page.keyboard.press('Enter');
await idle();
now = await saved();
if (count(now, last) !== count(before, last) + 1) fail(`Enter did not write ${drums[last].name}`);

// 7. Undone, step by step
for (let i = 0; i < 3; i += 1) await key('Control+z');
now = await saved();
for (const p of [bass, snare, last]) if (count(now, p) !== count(before, p)) fail(`after three undos the pitch ${p} is there ${count(now, p)} times`);

// 8. Note input left: closed; the legacy panel off: not opened again
await key('Escape');
if (await strip.isVisible()) fail('Drumset tools still open out of note input');
await page.evaluate(() => window.leveCommand('preference-dialog'));
await page.waitForSelector('#prefs-dlg');
await page.locator('#prefs-tab-percussion').click();
await legacyBox.click();
await page.locator('#prefs-dlg .btn.primary').click();
await page.waitForSelector('#prefs-dlg', { state: 'detached' });
await key('Control+Home');
await key('n');
if (await strip.isVisible()) fail('Drumset tools open with the legacy panel off');
if (await page.locator('#rail [data-panel="percussion"]').isDisabled()) fail('the Percussion panel button is still off');

console.log(JSON.stringify({ viewport: `${width}x${height}`, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'Drumset tools did what the desktop does');
process.exitCode = failures ? 1 : 0;
