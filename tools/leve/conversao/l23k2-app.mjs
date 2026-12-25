// Item L23k2: the "Voice" choice of File > Convert file…, as a person sees and uses it.
//   node tools/leve/conversao/l23k2-app.mjs shots            the choice at 1600×1000, 820×1180 and 390×844
//   node tools/leve/conversao/l23k2-app.mjs convert <wav>... each WAV converted as "Voice" through the real service
//       (on the VPS; GAME since L40b): the time from Convert to the open tab, the staves and their instruments, and a capture.
// Needs dist-leve/ (npm run build:leve) served at http://127.0.0.1:4174 (npm run preview:leve), an origin the service
// takes. With a container of the service on this computer, and not the VPS's (L40b): node tools/leve/serve.mjs dist-leve
// --port 4190 --converter=http://127.0.0.1:8140, and APP=http://127.0.0.1:4190/ here. Writes .cache/conversao/l23k2/app/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const out = join(repo, '.cache/conversao/l23k2/app');
mkdirSync(out, { recursive: true });
const [what, ...files] = process.argv.slice(2);
const APP = process.env.APP || 'http://127.0.0.1:4174/';
const SIZES = [[1600, 1000], [820, 1180], [390, 844]];

const { chromium } = await import('playwright');
const browser = await chromium.launch({ channel: 'chrome' });

async function open(viewport) {
  const context = await browser.newContext({ viewport, locale: 'pt-BR', hasTouch: viewport.width < 1000 });
  const page = await context.newPage();
  await page.addInitScript(() => delete window.showOpenFilePicker);
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  await page.goto(APP);
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 120_000 });
  await page.evaluate(() => window.leveCommand('file-convert-to-score'));
  return { context, page, dialog: page.locator('#convert-dlg') };
}

async function choose(dialog, page, file) {
  const chooser = page.waitForEvent('filechooser');
  await dialog.locator('.cv-select').click();
  await (await chooser).setFiles(file);
  await dialog.locator('input[name="cv-source"][value="voice"]').check();
  await dialog.locator('.cv-where').filter({ hasText: /\d|menos/ }).waitFor({ timeout: 10_000 }).catch(() => {});
}

try {
  if (what === 'shots') {
    const wav = join(repo, '.cache/conversao/l23k/vocadito-dl/Audio/vocadito_1.wav');
    for (const [width, height] of SIZES) {
      const { context, page, dialog } = await open({ width, height });
      await choose(dialog, page, wav);
      await dialog.locator('.cv-source').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(out, `voz-${width}x${height}.png`) });
      await context.close();
    }
  } else if (what === 'convert') {
    const rows = [];
    for (const file of files) {
      const name = basename(file).replace(/\.[^.]+$/, '');
      const { context, page, dialog } = await open({ width: 1600, height: 1000 });
      await choose(dialog, page, file);
      const said = await dialog.locator('.cv-where').textContent();
      const began = Date.now();
      await dialog.locator('.dlg-foot .btn.primary').click();
      await page.getByRole('tab', { name: new RegExp(`${name}\\.mid`) }).waitFor({ timeout: 0 });
      const toTab = (Date.now() - began) / 1000;
      await page.getByRole('img', { name: /^(Página|Page) 1 / }).and(page.locator('[data-drawn]')).first().waitFor({ timeout: 120_000 });
      const dump = await page.evaluate(() => window.leveDump());
      const unzipped = unzipSync(new Uint8Array(Buffer.from(dump.mscz, 'base64')));
      const mscx = Buffer.from(Object.entries(unzipped).find(([n]) => n.endsWith('.mscx'))[1]).toString('utf8');
      await page.screenshot({ path: join(out, `app-${name}.png`) });
      const r = { name, said, to_tab_s: toTab, parts: (mscx.match(/<Part[ >]/g) ?? []).length,
        instruments: [...mscx.matchAll(/<instrumentId>([^<]+)</g)].map((m) => m[1]),
        tuplets: (mscx.match(/<Tuplet[ >]/g) ?? []).length, when: new Date().toISOString() };
      console.log(JSON.stringify(r));
      rows.push(r);
      writeFileSync(join(out, 'convert.json'), JSON.stringify(rows, null, 1));
      await context.close();
    }
  } else {
    console.error('l23k2-app.mjs shots | convert <wav>...');
    process.exitCode = 2;
  }
} finally {
  await browser.close();
}
