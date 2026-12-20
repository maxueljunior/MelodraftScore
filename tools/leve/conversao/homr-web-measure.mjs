// Item L23a3: opens the page of the whole homr in the browser (homr-web-prepare.mjs) in this computer's Chrome, once
// per test, number of threads and set of models, and writes what it measured to .cache/conversao/homr-web-results.json
// and each MusicXML to .cache/conversao/homr-web-results/<test>.<models>.t<threads>.musicxml (and one line per run
// here). "sent" is what the server sent, by part, with Brotli as serve.mjs (and Cloudflare) does.
//   node tools/leve/conversao/homr-web-measure.mjs [--tests=demo_coral,...] [--threads=4,1] [--models=fp32,int8] [--headed]
// A new browser profile for each run: every run downloads everything, as a first visit.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const web = join(repo, '.cache/conversao/homr-web');
const args = process.argv.slice(2);
const list = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1].split(',') ?? fallback);
const tests = list('tests', JSON.parse(readFileSync(join(web, 'tests.json'), 'utf8')).map((t) => t.id));
const threadsList = list('threads', ['4']).map(Number);
const modelsList = list('models', ['fp32']);
const resultsFile = join(repo, '.cache/conversao/homr-web-results.json');
const xmlDir = join(repo, '.cache/conversao/homr-web-results');
mkdirSync(xmlDir, { recursive: true });
const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [];

const part = (path) => path.startsWith('/models/') ? `models/${path.split('/')[2]}`
  : path.startsWith('/pyodide/') ? 'pyodide' : path.startsWith('/ort/') ? 'onnxruntime-web'
    : path.startsWith('/tests/') ? 'test images' : path === '/homr.zip' ? 'homr.zip' : 'page';

// The memory: the page's own measure (measureUserAgentSpecificMemory) leaves the worker out, so on Windows the private
// memory of every process of this Chrome (its profile is playwright_chromiumdev_profile-*), summed, every second; the
// peak during a run, less what it was before the page opened.
function sampleMemory() {
  if (process.platform !== 'win32') return null;
  const script = `$max = 0; while ($true) { $s = (Get-CimInstance Win32_Process -Filter "name='chrome.exe'" | Where-Object { $_.CommandLine -like '*playwright_chromiumdev_profile*' } | Measure-Object -Property PrivatePageCount -Sum).Sum; if ($s -gt $max) { $max = $s }; [Console]::Out.WriteLine("$s $max"); Start-Sleep -Milliseconds 700 }`;
  const child = spawn('powershell.exe', ['-NoProfile', '-Command', script], { stdio: ['ignore', 'pipe', 'ignore'] });
  const state = { last: 0, peak: 0 };
  child.stdout.on('data', (chunk) => {
    for (const line of String(chunk).trim().split(/\r?\n/)) {
      const [now, peak] = line.split(' ').map(Number);
      if (Number.isFinite(now)) { state.last = now; state.peak = Math.max(state.peak, peak); }
    }
  });
  return { state, stop: () => child.kill() };
}

const server = await serve(web);
const { chromium } = await import('playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed') });
try {
  for (const test of tests) {
    for (const models of modelsList) {
      for (const threads of threadsList) {
        const context = await browser.newContext();
        const page = await context.newPage();
        page.on('pageerror', (e) => console.error('[page error]', e.message));
        page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
        const from = server.sent.length;
        const memory = sampleMemory();
        await new Promise((done) => setTimeout(done, 3000));
        const before = memory?.state.last ?? 0;
        await page.goto(`${server.url}?test=${test}&threads=${threads}&models=${models}&run=1`);
        await page.waitForFunction(() => window.measured, null, { timeout: 0, polling: 1000 });
        const measured = await page.evaluate(() => window.measured);
        memory?.stop();
        await context.close();
        if (memory) measured.chrome_private_peak_bytes = memory.state.peak - before;
        const sent = {};
        for (const { path, bytes } of server.sent.slice(from)) sent[part(path)] = (sent[part(path)] ?? 0) + bytes;
        measured.sent_bytes = sent;
        measured.sent_bytes_total = Object.entries(sent).filter(([k]) => k !== 'test images').reduce((a, [, b]) => a + b, 0);
        measured.when = new Date().toISOString();
        if (measured.xml) writeFileSync(join(xmlDir, `${test}.${models}.t${threads}.musicxml`), measured.xml);
        delete measured.xml;
        results.push(measured);
        writeFileSync(resultsFile, JSON.stringify(results, null, 1));
        const brief = measured.error ? measured.error.split('\n').slice(0, 3).join(' | ') : JSON.stringify({
          same: measured.same_as_python, wall_s: measured.wall_ms / 1000, homr_s: measured.times.homr_ms / 1000,
          models_s: measured.times.models_ms_total / 1000, python_s: measured.times.python_ms / 1000,
          setup_s: (measured.times.pyodide_ms + measured.times.packages_ms) / 1000,
          sent_mb: +(measured.sent_bytes_total / 1e6).toFixed(1),
          mem_mb: measured.chrome_private_peak_bytes ? Math.round(measured.chrome_private_peak_bytes / 1e6) : null,
          isolated: measured.cross_origin_isolated,
        });
        console.log(`${test} ${models} t${threads}: ${brief}`);
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
