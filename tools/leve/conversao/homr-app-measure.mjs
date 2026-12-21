// Item L23a4: the tests of L23d3 converted by File > Convert file… of the app (dist-leve/, after npm run build:leve) on
// this computer, as a person does it: Select, Convert, and the score opened in a new tab. The service is made to have a
// line (GET /health answers 9 waiting and 1 running), so the app converts in the browser; nothing may be sent to it.
// For each test, the MusicXML (taken from the File the app makes of it) goes to
// .cache/conversao/homr-app-results/<test>.app.musicxml, and one line here: the time, what the page showed while it
// converted, what it downloaded (with Brotli, as Cloudflare sends it) and the peak memory of the whole Chrome (its
// private bytes, sampled every 0.7 s, less what they were before). The first test runs with nothing kept (the first
// visit); the others in the same profile, as a person who converts again.
//   node tools/leve/conversao/homr-app-measure.mjs [--tests=photo_own-...,demo_coral] [--channel=chrome|msedge] [--shots]
//     [--from=<folder of the tests' inputs>] [--out=<folder of the results>]
// Then:  py/Scripts/python -I tools/leve/conversao/homr_web_compare.py .cache/conversao/homr-app-results
// --shots keeps a picture of the progress (downloading, a page) in .cache/conversao/homr-app-results/.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
// (--from=<folder>: the tests' inputs from another folder of <test>/in0.jpg..., as L23m's photos turned and seen from
// the side; --out=<folder>: the results elsewhere)
const finals = option('from') ?? join(cache, 'l23d3/outfinal');
const out = option('out') ?? join(cache, 'homr-app-results');
mkdirSync(out, { recursive: true });
const ALL = ['photo_own-mister-gallagher-and-mister-shean-p1', 'demo_coral', 'demo_cordas', 'demo_metais', 'demo_piano', 'sim_piano',
  ...['p2', 'p3'].map((p) => `photo_own-mister-gallagher-and-mister-shean-${p}`), ...['p1', 'p2', 'p3', 'p4'].map((p) => `photo_own-taint-so-honey-taint-so-${p}`),
  ...['p1', 'p2', 'p3'].map((p) => `scan_own-mister-gallagher-and-mister-shean-${p}`), ...['p1', 'p2', 'p3', 'p4'].map((p) => `scan_own-taint-so-honey-taint-so-${p}`)];
const tests = option('tests')?.split(',') ?? ALL;
const channel = option('channel') ?? 'chrome';

/** What the app is given for a test: the PDF when there is one (the demos and the scans), or the images. */
function inputs(test) {
  const dir = join(finals, test);
  if (existsSync(join(dir, 'in0.pdf'))) return [{ name: `${test}.pdf`, mimeType: 'application/pdf', buffer: readFileSync(join(dir, 'in0.pdf')) }];
  const images = [];
  for (let k = 0; ; k += 1) {
    const file = ['jpg', 'png'].map((e) => join(dir, `in${k}.${e}`)).find(existsSync);
    if (!file) break;
    images.push({ name: `${test}-${k}.${file.endsWith('png') ? 'png' : 'jpg'}`, mimeType: file.endsWith('png') ? 'image/png' : 'image/jpeg', buffer: readFileSync(file) });
  }
  return images;
}

function sampleMemory() {
  if (process.platform !== 'win32') return null;
  const script = `$max = 0; while ($true) { $s = (Get-CimInstance Win32_Process -Filter "name='${channel === 'msedge' ? 'msedge' : 'chrome'}.exe'" | Where-Object { $_.CommandLine -like '*playwright_chromiumdev_profile*' } | Measure-Object -Property PrivatePageCount -Sum).Sum; if ($s -gt $max) { $max = $s }; [Console]::Out.WriteLine("$s $max"); Start-Sleep -Milliseconds 700 }`;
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

const LIMITS = {
  pdf: { max_files: 1, max_bytes: 78643200, max_pages: { homr: 10, audiveris: 50 } },
  images: { types: ['png', 'jpg'], max_files: 10, max_bytes: 78643200, max_pixels: 60000000 },
  audio: { types: ['mp3', 'wav', 'flac'], max_files: 1, max_bytes: 52428800, max_seconds: 600 },
  per_address: { at_once: 1, jobs_per_day: 10, units_per_day: 30 },
  queue_max: 20,
  seconds: { homr_page: 20, audiveris_page: 13, transkun_per_audio_second: 1.7 },
  today: { jobs: 0, units: 0, jobs_left: 10, units_left: 30, resets_at: '2026-12-21T00:00:00.000Z' },
};

const server = await serve(join(repo, 'dist-leve'));
const { chromium } = await import('playwright');
const browser = await chromium.launch({ channel, headless: true });
const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1600, height: 1000 } });
const sent = [];
await context.route('https://converter.melodraft.com/**', (route) => {
  const request = route.request();
  const { pathname } = new URL(request.url());
  sent.push(`${request.method()} ${pathname}`);
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  if (pathname === '/health') return json({ ok: true, queued: 9, running: 1 });
  if (pathname === '/limits') return json(LIMITS);
  return route.fulfill({ status: 500, body: 'not in this measure' });
});
await context.addInitScript(() => {
  // the score the app opens: the File it makes of the MusicXML
  const Real = window.File;
  window.madeScores = [];
  window.File = class extends Real {
    constructor(bits, name, options) {
      super(bits, name, options);
      if (/\.musicxml$/.test(name)) window.madeScores.push(this);
    }
  };
  delete window.showOpenFilePicker;
});
const results = existsSync(join(out, 'results.json')) ? JSON.parse(readFileSync(join(out, 'results.json'), 'utf8')) : [];
try {
  let first = true;
  for (const test of tests) {
    const files = inputs(test);
    if (!files.length) { console.log(test, 'no input'); continue; }
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error('[page error]', e.message));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`[console ${m.type()}]`, m.text().slice(0, 300)); });
    const from = server.sent.length;
    const memory = sampleMemory();
    await new Promise((done) => setTimeout(done, 2000));
    const before = memory?.state.last ?? 0;
    await page.goto(server.url);
    await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await page.getByRole('menuitem', { name: 'Convert file…' }).click();
    const dialog = page.locator('#convert-dlg');
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Selecionar', exact: true }).click();
    await (await chooser).setFiles(files);
    await dialog.getByRole('button', { name: 'Converter', exact: true }).click();
    const started = Date.now();
    const shown = [];
    const shots = new Set();
    for (;;) {
      if (await page.evaluate(() => window.madeScores.length > 0)) break;
      const text = await page.evaluate(() => [document.querySelector('#convert-dlg .cv-status')?.textContent ?? '', document.querySelector('#convert-dlg .cv-detail')?.textContent ?? ''].join(' | '));
      const kind = text.replace(/\d+/g, '#');
      if (shown.at(-1)?.kind !== kind) {
        shown.push({ s: Math.round((Date.now() - started) / 1000), kind, text });
        console.log(`   ${shown.at(-1).s}s ${text}`);
      }
      if (args.includes('--shots')) {
        for (const [key, pattern] of [['download', /Baixando/], ['page', /página 1 de/]]) {
          if (!shots.has(key) && pattern.test(text) && (key !== 'download' || /\b[3-9]\d%/.test(text))) {
            shots.add(key);
            await page.screenshot({ path: join(out, `${test}.${key}.png`) });
          }
        }
      }
      const question = await page.locator('#ask-dlg[open]').count();
      if (question) {
        console.log(test, 'a question:', await page.locator('#ask-dlg').innerText());
        break;
      }
      if (Date.now() - started > 20 * 60_000) throw new Error(`${test}: more than 20 minutes`);
      await new Promise((done) => setTimeout(done, 500));
    }
    const wall = (Date.now() - started) / 1000;
    const xml = await page.evaluate(() => window.madeScores.at(-1)?.text() ?? null);
    memory?.stop();
    if (xml) writeFileSync(join(out, `${test}.app.musicxml`), xml);
    const homr = server.sent.slice(from).filter((s) => s.path.startsWith('/homr/'));
    const result = {
      test, channel, first, wall_s: wall, pages: shown.filter((s) => /página \d+ de/.test(s.text)).length || null,
      homr_sent_bytes: homr.reduce((a, s) => a + s.bytes, 0), homr_files: homr.length,
      chrome_private_peak_mb: memory ? Math.round((memory.state.peak - before) / 1e6) : null,
      shown: shown.map((s) => `${s.s}s ${s.text}`), service: sent.filter((s) => !/\/(health|limits)$/.test(s)), ok: !!xml, when: new Date().toISOString(),
    };
    results.push(result);
    writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 1));
    console.log(`${test}: ${xml ? 'ok' : 'NO SCORE'}, ${wall.toFixed(1)} s, sent ${(result.homr_sent_bytes / 1e6).toFixed(1)} MB in ${result.homr_files} files, peak ${result.chrome_private_peak_mb} MB, service ${result.service.join(' ') || '-'}`);
    await page.close();
    first = false;
  }
} finally {
  await browser.close();
  await server.close();
}
