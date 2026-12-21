// Item L23h2: audio that is not piano converted by the app itself through the real service (MT3 on the VPS), as a person
// does it: File > Convert file…, the WAV, "Other instruments" (until L23k2, "Another instrument or voice"), Convert, until the score is open in its tab.
//   node tools/leve/conversao/mt3-app-measure.mjs [cordas coral ...]
// Needs dist-leve/ (npm run build:leve) served at http://127.0.0.1:4174 (npm run preview:leve), an origin the service
// takes. Gives the time from Convert to the open tab, the staves (parts) of the score with their instruments, and a
// capture, in .cache/conversao/mt3/l23h2/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const out = join(cache, 'mt3/l23h2');
mkdirSync(out, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['cordas', 'coral'];
const APP = 'http://127.0.0.1:4174/';

const { chromium } = await import('playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const rows = [];
try {
  for (const name of names) {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'pt-BR' });
    const page = await context.newPage();
    await page.addInitScript(() => delete window.showOpenFilePicker);
    page.on('pageerror', (e) => console.error('[page error]', e.message));
    const asked = [];
    page.on('request', (r) => { if (r.url().startsWith('https://converter.melodraft.com/')) asked.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await page.goto(APP);
    await page.locator('body[data-engine="ready"]').waitFor({ timeout: 120_000 });
    await page.evaluate(() => window.leveCommand('file-convert-to-score'));
    const dialog = page.locator('#convert-dlg');
    const chooser = page.waitForEvent('filechooser');
    await dialog.locator('.cv-select').click();
    await (await chooser).setFiles(join(cache, 'ref', `${name}.wav`));
    await dialog.locator('input[name="cv-source"][value="other"]').check();
    await dialog.locator('.cv-where').filter({ hasText: /\d/ }).waitFor({ timeout: 10_000 }).catch(() => {});
    const said = await dialog.locator('.cv-where').textContent();
    const began = Date.now();
    await dialog.locator('.dlg-foot .btn.primary').click();
    const seen = new Set();
    const watch = setInterval(() => {
      void dialog.locator('.cv-status').textContent({ timeout: 500 }).then((t) => {
        if (t && !seen.has(t.replace(/\d+/g, '#'))) { seen.add(t.replace(/\d+/g, '#')); console.log(`  ${name} ${((Date.now() - began) / 1000).toFixed(0)} s: ${t}`); }
      }).catch(() => {});
    }, 2000);
    await page.getByRole('tab', { name: new RegExp(`${name}\\.mid`) }).waitFor({ timeout: 0 });
    clearInterval(watch);
    const toTab = (Date.now() - began) / 1000;
    await page.getByRole('img', { name: /^(Página|Page) 1 / }).and(page.locator('[data-drawn]')).first().waitFor({ timeout: 120_000 });
    const dump = await page.evaluate(() => window.leveDump());
    const files = unzipSync(new Uint8Array(Buffer.from(dump.mscz, 'base64')));
    const mscx = Buffer.from(Object.entries(files).find(([n]) => n.endsWith('.mscx'))[1]).toString('utf8');
    const instruments = [...mscx.matchAll(/<instrumentId>([^<]+)</g)].map((m) => m[1]);
    await page.screenshot({ path: join(out, `app-${name}.png`) });
    const r = { name, said, to_tab_s: toTab, parts: (mscx.match(/<Part[ >]/g) ?? []).length, instruments,
      pages: Number(await page.locator('#score').getAttribute('data-pages')), asked: [...new Set(asked)], when: new Date().toISOString() };
    console.log(JSON.stringify(r));
    rows.push(r);
    writeFileSync(join(out, 'app.json'), JSON.stringify(rows, null, 1));
    await context.close();
  }
} finally {
  await browser.close();
}
