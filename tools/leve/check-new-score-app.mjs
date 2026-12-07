// Checks item L10a of docs/LEVE.md in the page built (`npm run build:leve`), in Chromium: File > New makes the three
// scores of tools/leve/new-score-real.ps1 through the New score dialog, by the same choices the real app was given (the
// instrument its search gave for each word, then the second page's options and texts), each opened another way: the
// home's New score, the tabs' "+" (on a phone, where the tabs are not shown, File > New of the menu) and Ctrl+N. Each
// score's .mscx and style, saved, equal the real MuseScore Studio 4.7.6's (tests/fixtures/new-score/real-<case>.mscz,
// without the <eid>s, the creation date and the platform, as check-new-score.mjs). Then the first tab, made again by
// the engine from its options (after the engine let it go), still saves the same.
// Usage: node tools/leve/check-new-score-app.mjs [dist-leve] [--viewport=1600x1000] [--shots=folder]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const shots = option('--shots', '');
if (shots) mkdirSync(shots, { recursive: true });

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const clean = (xml) =>
  xml
    .replace(/<eid>[^<]*<\/eid>/g, '')
    .replace(/<metaTag name="creationDate">[^<]*<\/metaTag>/, '')
    .replace(/<metaTag name="platform">[^<]*<\/metaTag>/, '');
const files = (entries) => ({
  mscx: clean(strFromU8(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))])),
  style: strFromU8(entries['score_style.mss']),
});
const exactly = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

/** The choices of new-score-real.ps1. Each word searched, and the instrument the real app added (its first result by a
 *  double click; among results at the same place with the same sequence order the desktop's first is its QHash's,
 *  which changes from run to run, so the one it took is named here). */
const CASES = [
  {
    name: 'flute',
    by: 'home',
    search: [['flute', 'Flute']],
    texts: { Title: 'Minha flauta', Composer: 'Ana Souza' },
  },
  {
    name: 'choir',
    by: 'plus',
    search: [
      ['soprano', 'Soprano'],
      ['alto', 'Alto Guitar'],
      ['tenor', 'Tenor'],
      ['bass', 'Bass Synthesizer'],
      ['piano', 'Piano'],
    ],
    key: 1,
    timesig: [3, 4],
    tempo: 100,
    pickup: true,
    measures: 16,
    texts: { Title: 'Coro', Subtitle: 'Para quatro vozes', Lyricist: 'Joana Lima' },
  },
  {
    name: 'band',
    by: 'ctrl+n',
    search: [
      ['trumpet', 'Trumpet'],
      ['electric guitar', 'Electric Guitar (tablature)'],
      ['electric bass', 'Electric Bass (tablature)'],
      ['drumset', null],
    ],
    key: 9,
    cut: true,
    measures: 8,
    texts: {},
  },
];

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const context = await browser.newContext({ locale: 'en-US', viewport: { width, height }, hasTouch: width < 1100, isMobile: false });
const page = await context.newPage();
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
const idle = async () => {
  await page.evaluate(() => window.leveIdle());
  await page.waitForTimeout(150);
  await page.evaluate(() => window.leveIdle());
};
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}-${width}x${height}.png`) });
};
const saved = async () => files(unzipSync(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64')));

for (const c of CASES) {
  const dialog = page.getByRole('dialog', { name: 'New score' });
  const plus = page.locator('#tabs [data-a="file-new"]');
  if (c.by === 'home') await page.locator('#new-score').click();
  else if (c.by === 'plus' && (await plus.isVisible())) await plus.click();
  else if (c.by === 'plus') await page.evaluate(() => window.leveCommand('file-new'));
  else {
    await page.locator('#score').focus();
    await page.keyboard.press('Control+N');
  }
  await dialog.waitFor();
  const search = dialog.getByRole('searchbox');
  const instruments = dialog.getByRole('listbox', { name: 'Instruments' });
  for (const [word, name] of c.search) {
    await search.fill(word);
    if (name === null) {
      if (await instruments.locator('.inst-row').count()) fail(`${c.name}: "${word}" finds instruments`);
      continue;
    }
    await instruments.locator('.inst-row', { has: page.locator('.inst-name', { hasText: exactly(name) }) }).dblclick();
  }
  const next = dialog.getByRole('button', { name: 'Next' });
  if (await next.isDisabled()) fail(`${c.name}: Next is off with instruments chosen`);
  await shot(`${c.name}-1-instruments`);
  await next.click();
  // Page 2: the score options
  if (c.key !== undefined) await dialog.locator('.ns-key').selectOption({ index: c.key });
  if (c.timesig) {
    const n = dialog.locator('.ns-group').nth(1).locator('.ns-fraction input');
    await n.fill(String(c.timesig[0]));
    await n.press('Tab');
  }
  if (c.cut) await dialog.getByText('Cut time').click();
  if (c.tempo) {
    await dialog.getByText('Show tempo marking on my score').click();
    const bpm = dialog.locator('.ns-bpm input');
    await bpm.fill(String(c.tempo));
    await bpm.press('Tab');
  }
  if (c.pickup) await dialog.getByText('Create pickup measure').click();
  if (c.measures) {
    const count = dialog.getByRole('spinbutton', { name: 'Initial number of measures' });
    await count.fill(String(c.measures));
    await count.press('Tab');
  }
  for (const [label, value] of Object.entries(c.texts)) await dialog.getByLabel(label, { exact: true }).fill(value);
  await shot(`${c.name}-2-options`);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await idle();
  await shot(`${c.name}-3-score`);
  const ours = await saved();
  const real = files(unzipSync(readFileSync(join(root, 'tests/fixtures/new-score', `real-${c.name}.mscz`))));
  const same = ours.mscx === real.mscx && ours.style === real.style;
  if (!same) {
    fail(`${c.name}: ${ours.mscx === real.mscx ? '' : 'the .mscx '}${ours.style === real.style ? '' : 'the style '}differ from the real app's`);
    const x = ours.mscx.split('\n');
    const y = real.mscx.split('\n');
    const at = x.findIndex((line, i) => line !== y[i]);
    console.log(`    first difference, line ${at + 1}:\n    ours: ${x[at]?.trim()}\n    real: ${y[at]?.trim()}`);
  }
  console.log(`${c.name} (by ${c.by}): ${same ? "the real app's .mscx and style" : 'DIFFERENT'}; window "${await page.title()}"`);
  c.saved = ours;
}

// The first tab again: the engine made it again from its options, after it let it go
await page.evaluate(() => window.leveDropKept());
const tab = page.getByRole('tab', { name: /Minha flauta/ });
if (await tab.isVisible()) await tab.click();
else {
  // (on a tablet and a phone the open scores are the title's menu)
  await page.locator('[data-title-sel]:visible').first().click();
  await page.locator('[role^="menuitem"]:visible', { hasText: 'Minha flauta' }).first().click();
}
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
await idle();
const again = await saved();
if (again.mscx !== CASES[0].saved.mscx) fail('the first tab, shown again, is not the score made');
else console.log('flute, shown again: the same score');

await browser.close();
await server.close();
console.log(failures ? `${failures} failure(s)` : 'all passed');
process.exit(failures ? 1 : 0);
