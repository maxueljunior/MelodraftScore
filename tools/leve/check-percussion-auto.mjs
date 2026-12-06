// Checks item L9r22 of docs/LEVE.md in the page built (`npm run build:leve`), in Chromium, on drum-base.mscz (item
// L9r5), against what the desktop's code does (the prototype's Percussion panel does not answer its clicks, decision 1
// of L9r17, and its popups are windows the recorder does not reach):
// - the Percussion panel opened and closed by itself (NotationPageModel::doUpdatePercussionPanelVisibility) for each of
//   Preferences > Percussion's modes: "When an unpitched percussion staff is selected" (the default: a measure of the
//   drum staff selected opens it, the selection cleared closes it and gives the panel it took the place of back), "When
//   inputting notation…" (selected, nothing; N opens it; Esc closes it), "Never" (nothing), and "Close the panel
//   automatically" off (it stays). The modes are chosen in the Preferences dialog's Percussion page, and OK keeps them.
//   On a tablet or a phone (--viewport narrower than 1101) it does not open by itself (decision 2 of L9r22).
// - the shadow note's popup (ShadowNotePopup, PercussionNotePopupContentModel): in note input, Shift held with the
//   mouse on a line of the drum staff with two drums or more shows the drum's name and key and the two buttons; the
//   next button chooses the next drum of the line (nextDrumNote, the drumset's pitches upwards, wrapping around), the
//   previous one the one before; Shift let go hides it; a click there then writes that drum (its pitch in the file).
// Usage: node tools/leve/check-percussion-auto.mjs [dist-leve] [--viewport=1600x1000] [--shot=file.png]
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
const wide = width > 1100;

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

/** The drums of drum-base's instrument: pitch -> { line, name, shortcut }. */
const mscx = (entries) => Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
const original = mscx(unzipSync(readFileSync(join(fixtures, 'drum-base.mscz'))));
const drums = {};
for (const m of original.matchAll(/<Drum pitch="(\d+)">([\s\S]*?)<\/Drum>/g)) {
  const field = (tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(m[2])?.[1] ?? '';
  drums[m[1]] = { line: Number(field('line')), name: field('name'), shortcut: field('shortcut') };
}
const pitchOf = (name) => Number(Object.keys(drums).find((p) => drums[p].name === name) ?? -1);
/** prevDrumNote and nextDrumNote of the desktop: the drums of the line, from `pitch` down or up, wrapping around */
const stepFrom = (pitch, up) => {
  for (let step = 1; step < 128; step += 1) {
    const p = (pitch + (up ? step : -step) + 128) % 128;
    if (drums[p] && drums[p].line === drums[pitch].line) return p;
  }
  return -1;
};

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(join(fixtures, 'drum-base.mscz'));
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
const idle = () => page.evaluate(() => window.leveIdle());
const panelOf = () => page.evaluate(() => document.querySelector('.app')?.dataset.panel ?? null);
const key = async (k) => {
  await page.locator('#score').focus();
  await page.keyboard.press(k);
  await idle();
  await page.waitForTimeout(150);
};
const expectPanel = async (want, what) => {
  const got = await panelOf();
  if (got !== want) fail(`${what}: the panel is ${got}, not ${want}`);
};
/** Edit > Preferences > Percussion: the mode (its radio's text) and "Close the panel automatically", then OK. */
const choose = async (mode, close) => {
  await page.evaluate(() => window.leveCommand('preference-dialog'));
  await page.waitForSelector('#prefs-dlg');
  await page.locator('#prefs-tab-percussion').click();
  await page.locator('#prefs-dlg label', { hasText: mode }).click();
  const box = page.locator('#prefs-dlg label', { hasText: 'Close the panel automatically' }).locator('input');
  if (mode === 'Never') {
    if (!(await box.isDisabled()) || (await box.isChecked())) fail('under Never, "Close the panel automatically" is not off and unchecked');
  } else if ((await box.isChecked()) !== close) await box.click();
  await page.locator('#prefs-dlg .btn.primary').click();
  await page.waitForSelector('#prefs-dlg', { state: 'detached' });
};
const results = {};

// 1. When an unpitched percussion staff is selected (the default)
const start = await panelOf();
await key('Control+Home');
await expectPanel(wide ? 'percussion' : start, 'a drum measure selected');
results.selected = await panelOf();
await key('Escape');
await expectPanel(start, 'the selection cleared');
results.cleared = await panelOf();

// 2. When inputting notation on an unpitched percussion staff
await choose('When inputting notation on an unpitched percussion staff', true);
await key('Control+Home');
await expectPanel(start, 'mode 1, a drum measure selected');
await key('n');
await expectPanel(wide ? 'percussion' : start, 'mode 1, note input');
results.input = await panelOf();
await key('Escape');
await expectPanel(start, 'mode 1, note input left');

// 3. Never
await choose('Never', true);
await key('n');
await expectPanel(start, 'Never, note input');
await key('Escape');
await key('Escape');

// 4. Close the panel automatically off: opened, it stays
await choose('When an unpitched percussion staff is selected', false);
await key('Control+Home');
await expectPanel(wide ? 'percussion' : start, 'no auto close, selected');
await key('Escape');
await expectPanel(wide ? 'percussion' : start, 'no auto close, cleared');
results.stays = await panelOf();
await choose('Never', true);

// 5. The shadow note's popup
await key('Control+Home');
await key('n');
const cursor = await page.locator('.input-cursor').boundingBox();
if (!cursor) fail('no note input cursor');
const popup = page.locator('.drum-popup');
let found = null;
await page.keyboard.down('Shift');
for (let dy = -cursor.height * 0.6; dy <= cursor.height * 1.6 && !found; dy += 2) {
  // (over the notehead: the popup at its right takes the mouse's moves where it is, as the desktop's window does)
  const at = { x: cursor.x + cursor.width / 2, y: cursor.y + dy };
  await page.mouse.move(at.x, at.y);
  await idle();
  await page.waitForTimeout(40);
  if (!(await popup.isVisible())) continue;
  if (!(await popup.locator('.dp-buttons').isVisible())) continue;
  found = at;
}
if (!found) fail('no popup with buttons on the drum staff');
else {
  const name = async () => (await popup.locator('b').textContent()) ?? '';
  const first = pitchOf(await name());
  if (first < 0) fail(`the popup names "${await name()}", not a drum of the kit`);
  const keyText = await popup.locator('.dp-key').textContent();
  if (drums[first] && keyText !== (drums[first].shortcut ? `(${drums[first].shortcut})` : '')) fail(`the key shown is "${keyText}"`);
  const next = stepFrom(first, true);
  await popup.locator('.dp-button').nth(1).click();
  await idle();
  await page.waitForTimeout(200);
  if (pitchOf(await name()) !== next) fail(`next: "${await name()}", not ${drums[next]?.name}`);
  const back = stepFrom(next, false);
  await popup.locator('.dp-button').nth(0).click();
  await idle();
  await page.waitForTimeout(200);
  if (pitchOf(await name()) !== back) fail(`previous: "${await name()}", not ${drums[back]?.name}`);
  await popup.locator('.dp-button').nth(1).click();
  await idle();
  await page.waitForTimeout(200);
  results.popup = { line: drums[first]?.line, first: drums[first]?.name, chosen: drums[next]?.name };
  if (shot) await page.screenshot({ path: shot });
  await page.keyboard.up('Shift');
  await page.waitForTimeout(100);
  if (await popup.isVisible()) fail('Shift let go: the popup is still shown');
  // A click there writes the drum chosen
  await page.mouse.move(found.x, found.y);
  await idle();
  await page.mouse.down();
  await page.mouse.up();
  await idle();
  const dump = await page.evaluate(() => window.leveDump());
  const saved = mscx(unzipSync(Buffer.from(dump.mscz, 'base64')));
  const count = (text, p) => (text.match(new RegExp(`<pitch>${p}</pitch>`, 'g')) ?? []).length;
  if (count(saved, next) !== count(original, next) + 1) fail(`the note written is not ${drums[next]?.name} (${next})`);
  results.written = drums[next]?.name;
}
console.log(JSON.stringify({ viewport: `${width}x${height}`, start, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'the panel and the popup did what the desktop does');
process.exitCode = failures ? 1 : 0;
