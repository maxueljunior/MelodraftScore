// The Converter's own output for the two guides about it (task L69 in docs/LANDING.md): a file goes into the published app,
// through its own Convert file window, and the score that comes back is kept as it is, wrong notes and all.
//   photo   the simulated photo of a printed "Für Elise" (videos/converter/capture/photo.py, "good"), sent once
//   audio   the first bars of "Minuet in G" (Petzold), played by the app's own piano (Export > MP3, from dist-leve) and
//           sent once as "Piano"
// Then each score is exported as SVG by the app itself (dist-leve), for the plates (scripts/proof/plates.mjs).
// Analytics is blocked, so it doesn't count as a visit. Writes .cache/landing-guides/ and skips what is already there, so
// nothing is converted twice.
// Usage, from the repository root: node landing/scripts/proof/convert-real.mjs
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../tools/leve/serve.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const out = join(root, '.cache/landing-guides');
mkdirSync(out, { recursive: true });
const BARS = 8;
const TEMPO = 104;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function open(url) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    delete window.showOpenFilePicker;
  });
  await context.route(/googletagmanager|google-analytics|clarity\.ms/, (route) => route.abort());
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
  await page.goto(url);
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
  const decline = page.getByRole('button', { name: /^decline$/i });
  if (await decline.count()) await decline.first().click();
  return page;
}

// ---------- The recording: the first eight bars, played by the app ----------
const mp3 = join(out, 'minuet.mp3');
if (!existsSync(mp3)) {
  const whole = readFileSync(join(root, 'videos/converter/assets/score/Minuet_in_G.musicxml'), 'utf8');
  const measures = [...whole.matchAll(/<measure\b[\s\S]*?<\/measure>/g)];
  let xml = whole.slice(0, measures[BARS].index) + whole.slice(measures.at(-1).index + measures.at(-1)[0].length);
  const beat = `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${TEMPO}</per-minute></metronome></direction-type><sound tempo="${TEMPO}"/></direction>`;
  xml = xml.replace(/(<\/attributes>)/, `$1${beat}`);
  writeFileSync(join(out, 'minuet.musicxml'), xml);
  const server = await serve(join(root, 'dist-leve'), { compress: false });
  const page = await open(server.url);
  await page.locator('#file').setInputFiles(join(out, 'minuet.musicxml'));
  await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.leveCommand('file-export'));
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.waitFor();
  await dialog.locator('select').filter({ has: page.locator('option[value="mp3"]') }).first().selectOption('mp3');
  await page.waitForTimeout(400);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), dialog.getByRole('button', { name: 'Export…' }).click()]);
  await download.saveAs(mp3);
  await page.context().close();
  await server.close();
  console.log('recording made');
}

// ---------- The conversion, once ----------
const mscz = join(out, 'minuet-converted.mscz');
if (!existsSync(mscz)) {
  const page = await open('https://app.melodraft.com/');
  await page.evaluate(() => window.leveCommand('file-convert-to-score'));
  const dialog = page.locator('#convert-dlg');
  const chooser = page.waitForEvent('filechooser');
  await dialog.locator('.cv-select').click();
  await (await chooser).setFiles(mp3);
  await dialog.getByRole('radio', { name: /piano/i }).check({ force: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, 'audio-window.png') });
  const began = Date.now();
  await dialog.locator('.dlg-foot .btn.primary').click();
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown' && !document.querySelector('#convert-dlg[open]'), null, { timeout: 110_000 });
  await page.locator('[data-drawn]').first().waitFor();
  console.log(`converted in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(out, 'audio-score.png') });
  const dump = await page.evaluate(() => window.leveDump());
  writeFileSync(mscz, Buffer.from(dump.mscz, 'base64'));
}
// ---------- The photo, once, with the original beside the score and one bar selected in both ----------
const elise = join(out, 'elise-converted.mscz');
if (!existsSync(elise)) {
  const page = await open('https://app.melodraft.com/');
  await page.evaluate(() => window.leveCommand('file-convert-to-score'));
  const dialog = page.locator('#convert-dlg');
  const chooser = page.waitForEvent('filechooser');
  await dialog.locator('.cv-select').click();
  await (await chooser).setFiles(join(root, 'videos/converter/.work/photos/Fur_Elise-good.jpg'));
  await dialog.locator('.dlg-foot .btn.primary').click();
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown' && !document.querySelector('#convert-dlg[open]'), null, { timeout: 110_000 });
  await page.locator('[data-drawn]').first().waitFor();
  await page.waitForTimeout(1500);
  const dump = await page.evaluate(() => window.leveDump());
  writeFileSync(elise, Buffer.from(dump.mscz, 'base64'));
  await page.screenshot({ path: join(out, 'photo-score.png') });
}

// ---------- Each score as SVG, by the app's Export ----------
const wanted = ['elise', 'minuet'].filter((name) => !existsSync(join(out, `${name}.svg`)));
if (wanted.length) {
  const server = await serve(join(root, 'dist-leve'), { compress: false });
  await Promise.all(wanted.map(async (name) => {
    const page = await open(server.url);
    await page.locator('#file').setInputFiles(join(out, `${name}-converted.mscz`));
    await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.leveCommand('file-export'));
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.waitFor();
    await dialog.locator('select').filter({ has: page.locator('option[value="svg"]') }).first().selectOption('svg');
    await page.waitForTimeout(400);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), dialog.getByRole('button', { name: 'Export…' }).click()]);
    await download.saveAs(join(out, `${name}.svg`));
    console.log(`${name}.svg from ${download.suggestedFilename()}`);
  }));
  await server.close();
}
await browser.close();
process.exit(0);
