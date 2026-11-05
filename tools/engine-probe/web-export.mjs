// Opens each score in the WebAssembly build and exports the same files the real app's -o produces.
// Each score gets a fresh page, as the real app gets a fresh process.
// Usage: node tools/engine-probe/web-export.mjs <url> <scoresDir> <outDir>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [url, scoresDir, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const timings = {};
for (const file of readdirSync(scoresDir).filter((f) => f.endsWith('.mscz'))) {
  const name = basename(file, '.mscz');
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));

  // The real app's -o keeps a pre-4.0 score's old style. The web build migrates it unless told not to.
  if (process.env.NO_MIGRATION) await page.addInitScript(() => { globalThis.__parityNoMigration = true; });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.muapi !== undefined, null, { timeout: 120_000 });

  const bytes = [...readFileSync(join(scoresDir, file))];
  const openMs = await page.evaluate((data) => {
    const t = performance.now();
    window.muapi.loadScoreData(new Uint8Array(data), 'score.mscz');
    return performance.now() - t;
  }, bytes);
  await page.waitForTimeout(1500);

  const exportOne = (suffix, pageNo) => page.evaluate(([s, n]) => new Promise((resolve) => {
    const m = window.muapi.Module;
    m.onExported = (data) => {
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < data.length; i += chunk) bin += String.fromCharCode.apply(null, data.subarray(i, i + chunk));
      resolve(btoa(bin));
    };
    m.ccall('exportCurrent', '', ['string', 'number'], [s, n]);
  }), [suffix, pageNo]);

  const save = (target, b64) => { writeFileSync(join(outDir, target), Buffer.from(b64, 'base64')); return Buffer.from(b64, 'base64').length; };

  const result = { openMs: Math.round(openMs) };
  for (const suffix of ['mpos', 'spos', 'musicxml']) {
    const t = Date.now();
    result[suffix] = save(`${name}.${suffix}`, await exportOne(suffix, 0));
    result[`${suffix}Ms`] = Date.now() - t;
  }
  // The real app numbers pages from 1 in file names; the writer counts from 0.
  // An out-of-range page comes back as an empty or blank result, so stop by the real app's page count.
  // POSITIONS_ONLY skips the page images, which take most of the time on a long score.
  const realPages = process.env.POSITIONS_ONLY ? 0 : readdirSync(join(outDir, '..', 'real')).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.png')).length;
  result.pages = realPages;
  for (let p = 0; p < realPages; p++) {
    save(`${name}-${p + 1}.png`, await exportOne('png', p));
    save(`${name}-${p + 1}.svg`, await exportOne('svg', p));
  }
  timings[name] = result;
  console.log(name, JSON.stringify(result));
  await page.close();
}
writeFileSync(join(outDir, 'timings.json'), JSON.stringify(timings, null, 2));
await browser.close();
