// Measures the light version's real page (dist-leve/, from `npm run build:leve`): what it downloads to show a
// score, and how much memory it uses with the score open.
//   node tools/leve/measure-app.mjs [score.mscz ...] [--no-brotli]
// The page is served by serve.mjs with Brotli, as a web host would, and opened in headless Chromium, which
// opens the score through the page's own "Abrir" file input. Prints one JSON line per score.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const compress = !args.includes('--no-brotli');
const scores = args.filter((a) => !a.startsWith('--'));
if (!scores.length) scores.push(join(root, 'tests/fixtures/canvas/triumph.mscz'));
const dist = join(root, 'dist-leve');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('no dist-leve/: run npm run build:leve first');
  process.exit(1);
}

/** Memory only this process holds, as Windows' "private bytes" (the same measure as measure.mjs). */
const privateMB = (pid) => {
  const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
  const kb = [...rollup.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+) kB/gm)].reduce((sum, m) => sum + Number(m[1]), 0);
  return Math.round(kb / 1024);
};
const pageProcessMB = async (browser) => {
  if (process.platform !== 'linux') return null;
  const system = await browser.newBrowserCDPSession();
  const { processInfo } = await system.send('SystemInfo.getProcessInfo');
  return Math.max(...processInfo.filter((p) => p.type === 'renderer').map((p) => privateMB(p.id)));
};
const MB = (bytes) => Number((bytes / 1e6).toFixed(2));

const server = await serve(dist, { compress });
const { chromium } = await import('playwright');
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
for (const score of scores) {
  server.sent.length = 0;
  const browser = await chromium.launch({ executablePath, args: ['--enable-precise-memory-info'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  const started = Date.now();
  await page.goto(server.url);
  await page.getByRole('status').filter({ hasText: 'Pronto' }).waitFor({ timeout: 120000 });
  const readyMs = Date.now() - started;
  const beforeScore = server.sent.length;
  const opened = Date.now();
  await page.locator('#file').setInputFiles(score);
  await page.locator('canvas.page[data-drawn]').first().waitFor({ timeout: 300000 });
  const firstPageMs = Date.now() - opened;
  await page.waitForTimeout(1500); // the neighbouring pages
  const stats = await page.evaluate(() => window.leveStats());
  const jsHeapMB = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null));
  const processMB = await pageProcessMB(browser);
  const session = await page.context().newCDPSession(page);
  await session.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(1000);
  const settledMB = await pageProcessMB(browser);

  const sum = (list) => list.reduce((total, s) => total + s.bytes, 0);
  const sent = server.sent;
  const app = sent.filter((s) => !s.path.startsWith('/engine/') && !s.path.startsWith('/res/'));
  const engine = sent.filter((s) => s.path.startsWith('/engine/'));
  const atStart = sent.slice(0, beforeScore).filter((s) => s.path.startsWith('/res/'));
  const forScore = sent.slice(beforeScore).filter((s) => s.path.startsWith('/res/'));
  console.log(
    JSON.stringify({
      score: basename(score),
      encoding: compress ? 'br' : 'identity',
      pages: Number(await page.locator('#score').getAttribute('data-pages')),
      downloadedMB: MB(sum(sent)),
      appKB: Number((sum(app) / 1e3).toFixed(1)),
      engineMB: MB(sum(engine)),
      dataAtStartMB: MB(sum(atStart)),
      dataForScoreMB: MB(sum(forScore)),
      dataFilesForScore: forScore.map((s) => basename(s.path)),
      readyS: Number((readyMs / 1000).toFixed(2)),
      firstPageAfterOpeningS: Number((firstPageMs / 1000).toFixed(2)),
      pagesDrawn: await page.locator('canvas.page[data-drawn]').count(),
      wasmHeapMB: Math.round(stats.wasmHeapBytes / 1e6),
      jsHeapMB,
      pageProcessPrivateMB: processMB,
      afterGarbageCollectionMB: settledMB,
    }),
  );
  await browser.close();
}
await server.close();
