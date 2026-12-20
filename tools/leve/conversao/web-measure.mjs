// Item L23a: opens the measuring page (web-prepare.mjs) in this computer's Chrome, once per test and way of running, and
// writes what the page measured to .cache/conversao/web-results.json (and one line per run here).
//   node tools/leve/conversao/web-measure.mjs [--tests=homr-piano,homr-coral] [--eps=wasm-1,wasm-4,webgpu] [--cpu=1,4,6] [--extra=segments=2] [--headed]
// "A simulated phone" is --cpu=4 or 6 with wasm-1: Chrome's CPU throttling (Emulation.setCPUThrottlingRate) slows only
// the page's main thread, never a worker (measured in item L5h), so it means something only when everything runs on the
// main thread, which is what wasm-1 does. An estimate, not a phone: the real one is item L23a2, on an iPhone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const web = join(repo, '.cache/conversao/web');
const args = process.argv.slice(2);
const list = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1].split(',') ?? fallback);
const tests = list('tests', JSON.parse(readFileSync(join(web, 'tests.json'), 'utf8')).map((t) => t.id));
const eps = list('eps', ['wasm-1', 'wasm-4']);
const cpus = list('cpu', ['1']).map(Number);
const extra = args.find((a) => a.startsWith('--extra='))?.slice('--extra='.length) ?? '';
const resultsFile = join(repo, '.cache/conversao/web-results.json');
const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [];

const server = await serve(web);
const { chromium } = await import('playwright');
const browser = await chromium.launch({
  channel: 'chrome',
  headless: !args.includes('--headed'),
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--enable-precise-memory-info'],
});
try {
  for (const test of tests) {
    for (const ep of eps) {
      for (const cpu of cpus) {
        if (cpu > 1 && ep !== 'wasm-1') continue; // see above: only the main thread slows down
        const page = await browser.newPage();
        page.on('pageerror', (e) => console.error('[page error]', e.message));
        const cdp = await page.context().newCDPSession(page);
        if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        await page.goto(`${server.url}?test=${test}&ep=${ep}&run=1${extra ? `&${extra}` : ''}`);
        await page.waitForFunction(() => window.measured, null, { timeout: 0, polling: 1000 });
        const measured = await page.evaluate(() => window.measured);
        measured.cpu_throttling = cpu;
        measured.extra = extra || undefined;
        measured.when = new Date().toISOString();
        results.push(measured);
        writeFileSync(resultsFile, JSON.stringify(results, null, 1));
        const brief = measured.error ? measured.error.split('\n')[0] : JSON.stringify({
          same: measured.same_as_python, load_s: measured.load_ms / 1000, models_s: measured.models_ms_total / 1000,
          model_ms: measured.model_ms, segnet_diff: measured.segnet_pixels_different, symbols_diff: measured.symbols_different,
          transfer_mb: +(measured.downloaded.transfer_bytes / 1e6).toFixed(1), mem_mb: measured.memory_bytes ? Math.round(measured.memory_bytes / 1e6) : null,
          isolated: measured.cross_origin_isolated,
        });
        console.log(`${test} ${ep} cpu×${cpu}: ${brief}`);
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
