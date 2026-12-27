// The pictures of the guide pages (task L40 in docs/LANDING.md): captures of the real app, the light version, each one
// showing what its page is about, with the landing's own score ("Ode to Joy", make-score.mjs).
//   guide-mscz.png        a .mscz file open and playing (the file saved by the app itself from the MusicXML)
//   guide-chromebook.png  the New score wizard on its templates
//   guide-tablet.png      the app at an iPad's size on its side (1180 x 820, with touch), writing notes: a browser
//                         window of that size, not a recording of a device
//   guide-export.png      the Export dialog over the score
//   guide-musicxml.png    the MusicXML file open, a bar selected, the Properties panel beside it
//   guide-scan.png        a photo converted: the score, the original beside it, one bar marked in both (task L69)
//   guide-audio.png       the Convert audio to score window, a recording chosen (nothing is converted)
//   guide-online.png      a new score from the wizard, with the first notes of "Ode to Joy" typed in it
// The scan is a real conversion in the published app (https://app.melodraft.com), so it counts there: it is left out unless
// asked for by name. Its photo is the simulated one of scripts/proof/convert-real.mjs, and analytics is blocked.
// Expects the light version's build in dist-leve/ (npm run build:leve), which this serves itself.
// Usage, from the repository root: node landing/scripts/proof/guides.mjs [only: mscz,chromebook,...]
import { chromium } from '@playwright/test';
import { execSync, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../tools/leve/serve.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
const SCORE = join(here, 'ode-to-joy.musicxml');
const OUT = resolve(here, '../../src/assets/proof');
const only = new Set((process.argv[2] ?? 'mscz,chromebook,tablet,export,musicxml,audio,online').split(','));

const server = await serve(join(root, 'dist-leve'), { compress: false });
const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function openApp({ width = 1200, height = 800, touch = false, downloads = false, url = server.url } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    hasTouch: touch,
    isMobile: touch,
    locale: 'en-US',
    acceptDownloads: true,
  });
  // Without the save dialog the app writes its files as downloads (only to make the .mscz)
  if (downloads) await context.addInitScript(() => delete window.showSaveFilePicker);
  await context.addInitScript(() => delete window.showOpenFilePicker);
  await context.route(/googletagmanager|google-analytics|clarity\.ms/, (route) => route.abort());
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
  await page.goto(url);
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
  const decline = page.getByRole('button', { name: /^decline$/i });
  if (await decline.count()) await decline.first().click();
  return page;
}
async function load(page, file) {
  await page.locator('#file').setInputFiles(file);
  await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.activeElement?.blur());
}
async function shoot(page, name, settle = 700) {
  await page.waitForTimeout(settle);
  const file = join(OUT, `guide-${name}.png`);
  await page.screenshot({ path: file });
  // Provenance (impeccable: every shipping raster carries its origin)
  const { width, height } = page.viewportSize();
  const origin =
    `Origin: a screenshot of the real Melodraft app (the light version) in a ${width}x${height} browser window, ` +
    'captured by landing/scripts/proof/guides.mjs. Nothing generated.';
  const cli = join(root, '.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
  if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${file}" --prompt "${origin}"`, { stdio: 'inherit' });
  else execFileSync(cli, ['embed-prompt', file, '--prompt', origin], { stdio: 'inherit' });
  await page.context().close();
}

if (only.has('mscz')) {
  const page = await openApp({ downloads: true });
  await load(page, SCORE);
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const bytes = readFileSync(await download.path());
  await page.reload();
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
  await load(page, { name: 'ode-to-joy.mscz', mimeType: 'application/octet-stream', buffer: bytes });
  await page.locator('#play').click();
  await page.waitForFunction(() => document.body.dataset.play === 'running', null, { timeout: 60_000 });
  await page.waitForFunction(() => /:02/.test(document.querySelector('#play-time').textContent), null, { timeout: 30_000, polling: 'raf' });
  await shoot(page, 'mscz', 0);
}
if (only.has('chromebook')) {
  const page = await openApp();
  await page.getByRole('button', { name: 'New score', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.waitForTimeout(800);
  await dialog.getByRole('tab', { name: /template/i }).or(dialog.getByRole('button', { name: /template/i })).first().click();
  await shoot(page, 'chromebook');
}
if (only.has('tablet')) {
  const page = await openApp({ width: 1180, height: 820, touch: true });
  await load(page, SCORE);
  await page.keyboard.press('n');
  // The message that names the input mode goes by itself
  await page.waitForTimeout(8000);
  await shoot(page, 'tablet');
}
if (only.has('export')) {
  const page = await openApp();
  await load(page, SCORE);
  await page.locator('.tool').getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('dialog', { name: 'Export' }).waitFor();
  await shoot(page, 'export');
}
if (only.has('musicxml')) {
  const page = await openApp();
  await load(page, SCORE);
  await page.getByRole('button', { name: 'Properties', exact: true }).first().click();
  await page.waitForTimeout(800);
  const box = await page.locator('canvas.page').first().boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + 203);
  await shoot(page, 'musicxml');
}
/** The Convert a file window of the published app, with a file in it. */
async function convertWindow(file) {
  const page = await openApp({ url: 'https://app.melodraft.com/' });
  await page.evaluate(() => window.leveCommand('file-convert-to-score'));
  const dialog = page.locator('#convert-dlg');
  const chooser = page.waitForEvent('filechooser');
  await dialog.locator('.cv-select').click();
  await (await chooser).setFiles(file);
  return { page, dialog };
}
if (only.has('scan')) {
  const { page, dialog } = await convertWindow(join(root, 'videos/converter/.work/photos/Fur_Elise-good.jpg'));
  await dialog.locator('.dlg-foot .btn.primary').click();
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown' && !document.querySelector('#convert-dlg[open]'), null, { timeout: 110_000 });
  await page.locator('[data-drawn]').first().waitFor();
  await page.waitForTimeout(2000);
  // The question about the tempo, closed as anyone would
  await page.mouse.click(1179, 745);
  // And the one about how it came out, which comes a little later
  const asked = page.getByText('How does your score look?');
  await asked.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.mouse.click(787, 639);
  await asked.waitFor({ state: 'hidden', timeout: 5_000 });
  await page.mouse.click(1072, 412);
  await shoot(page, 'scan', 1500);
}
if (only.has('audio')) {
  const { page, dialog } = await convertWindow(join(root, '.cache/landing-guides/minuet.mp3'));
  await dialog.getByRole('radio', { name: /piano/i }).check({ force: true });
  await shoot(page, 'audio');
}
if (only.has('online')) {
  const page = await openApp();
  await page.getByRole('button', { name: 'New score', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.waitForTimeout(800);
  await dialog.getByRole('tab', { name: /template/i }).or(dialog.getByRole('button', { name: /template/i })).first().click();
  await page.waitForTimeout(500);
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('n');
  await page.keyboard.press('5');
  let first = true;
  for (const key of 'eefggfed') {
    await page.keyboard.press(key);
    await page.waitForTimeout(250);
    // The first one an octave down, as on the page's own staff; the others follow it
    if (first) await page.keyboard.press('Control+ArrowDown');
    first = false;
    await page.waitForTimeout(150);
  }
  // The message that names the input mode goes by itself
  await shoot(page, 'online', 8000);
}
await browser.close();
await server.close();
process.exit(0);
