// Item L23e: Basic Pitch in the browser, measured in this computer's Chrome.
//   node tools/leve/conversao/basicpitch-measure.mjs page [--names=cordas,metais] [--inputs=python,decode] [--where=main,worker] [--cpu=1,4]
//     builds the measuring page (bp-web/, with the app's own modules) and runs it: for each run, the MIDI file and the
//     notes go to .cache/conversao/bp-web-results/, and one line to .cache/conversao/bp-web-results.json; then
//     `python -I basicpitch_compare.py` says if the notes are the same as outside the browser (basicpitch_run.py first).
//   node tools/leve/conversao/basicpitch-measure.mjs app [--names=cordas] [--cpu=1,4]
//     the app itself (dist-leve/, npm run build:leve), as a person uses it: File > Convert file…, the WAV, "Another
//     instrument or voice", Convert, until the score is open in its tab; what it downloaded (Brotli) and the time.
// Chrome's CPU throttling slows only the page's thread, never a worker (item L5h): the simulated phone is --cpu=4 with
// where=main. The memory is the page process's private bytes at their peak, less before (Windows, Get-Process).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const args = process.argv.slice(2);
const mode = args[0];
const list = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1].split(',') ?? fallback);
const names = list('names', mode === 'app' ? ['cordas'] : ['cordas', 'metais']);
const cpus = list('cpu', ['1']).map(Number);
const outDir = join(cache, 'bp-web-results');
mkdirSync(outDir, { recursive: true });
const resultsFile = join(cache, 'bp-web-results.json');
const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [];
const save = (r) => {
  results.push({ ...r, when: new Date().toISOString() });
  writeFileSync(resultsFile, JSON.stringify(results, null, 1));
};

const privateMB = (pids) => {
  if (process.platform !== 'win32' || !pids.length) return 0;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | Measure-Object PrivateMemorySize64 -Maximum).Maximum`], { encoding: 'utf8' });
  return Math.round(Number(out) / 1048576);
};
/** Polls the renderers' private memory until `stop()`; gives the peak. */
async function watchMemory(browser) {
  const system = await browser.newBrowserCDPSession();
  const { processInfo } = await system.send('SystemInfo.getProcessInfo');
  const pids = processInfo.filter((p) => p.type === 'renderer').map((p) => p.id);
  const before = privateMB(pids);
  let peak = before;
  let going = true;
  const loop = (async () => {
    while (going) {
      peak = Math.max(peak, privateMB(pids));
      await new Promise((r) => setTimeout(r, 500));
    }
  })();
  return async () => {
    going = false;
    await loop;
    return { before_mb: before, peak_mb: peak, added_mb: peak - before };
  };
}

const { chromium } = await import('playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed') });
try {
  if (mode === 'page') {
    const web = join(cache, 'bp-web');
    execFileSync(process.execPath, [join(repo, 'node_modules/vite/bin/vite.js'), 'build', '--config', join(repo, 'tools/leve/conversao/bp-web/vite.config.mjs')], { stdio: 'inherit' });
    mkdirSync(join(web, 'data'), { recursive: true });
    for (const name of names) {
      copyFileSync(join(cache, 'bp', `${name}.f32`), join(web, 'data', `${name}.f32`));
      copyFileSync(join(cache, 'ref', `${name}.wav`), join(web, 'data', `${name}.wav`));
    }
    const server = await serve(web);
    try {
      for (const name of names) {
        for (const input of list('inputs', ['python', 'decode'])) {
          for (const where of list('where', ['main', 'worker'])) {
            for (const cpu of cpus) {
              if (cpu > 1 && where !== 'main') continue;
              const page = await browser.newPage();
              page.on('pageerror', (e) => console.error('[page error]', e.message));
              const cdp = await page.context().newCDPSession(page);
              if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
              const sentBefore = server.sent.length;
              const memory = await watchMemory(browser);
              await page.goto(`${server.url}?name=${name}&input=${input}&where=${where}`);
              await page.waitForFunction(() => window.measured, null, { timeout: 0, polling: 500 });
              const measured = await page.evaluate(() => window.measured);
              const mem = await memory();
              const id = `${name}-${input}-${where}-cpu${cpu}`;
              if (measured.error) {
                console.log(id, measured.error.split('\n')[0]);
                save({ id, error: measured.error });
              } else {
                writeFileSync(join(outDir, `${id}.mid`), Buffer.from(measured.midi));
                if (measured.notes) writeFileSync(join(outDir, `${id}.notes.json`), JSON.stringify({ notes: measured.notes }));
                const sent = server.sent.slice(sentBefore).filter((s) => !s.path.startsWith('/data/'));
                const r = { id, name, input, where, cpu, notes: measured.count, audio_s: +measured.audio_seconds.toFixed(1), decode_s: +(measured.decode_ms / 1000).toFixed(2),
                  total_s: +(measured.total_ms / 1000).toFixed(2), ms: measured.ms, per_audio_s: +(measured.total_ms / 1000 / measured.audio_seconds).toFixed(3), ...mem,
                  sent_bytes: sent.reduce((n, s) => n + s.bytes, 0) };
                console.log(JSON.stringify(r));
                save(r);
              }
              await page.close();
            }
          }
        }
      }
    } finally {
      await server.close();
    }
  } else if (mode === 'app') {
    const server = await serve(join(repo, 'dist-leve'));
    try {
      for (const name of names) {
        for (const cpu of cpus) {
          const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
          const page = await context.newPage();
          await page.addInitScript(() => delete window.showOpenFilePicker);
          page.on('pageerror', (e) => console.error('[page error]', e.message));
          await page.goto(server.url);
          await page.locator('body[data-engine="ready"]').waitFor({ timeout: 120_000 });
          const cdp = await context.newCDPSession(page);
          if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
          const sentBefore = server.sent.length;
          await page.getByRole('menuitem', { name: /^(Arquivo|File)$/ }).click();
          await page.getByRole('menuitem', { name: 'Convert file…' }).click();
          const dialog = page.locator('#convert-dlg');
          const chooser = page.waitForEvent('filechooser');
          await dialog.locator('.cv-select').click();
          await (await chooser).setFiles(join(cache, 'ref', `${name}.wav`));
          await dialog.locator('input[name="cv-source"][value="other"]').check();
          const memory = await watchMemory(browser);
          const began = Date.now();
          await dialog.locator('.dlg-foot .btn.primary').click();
          await page.getByRole('tab', { name: new RegExp(`${name}\\.mid`) }).waitFor({ timeout: 0 });
          const toTab = (Date.now() - began) / 1000;
          await page.locator('#score[data-pages]').waitFor({ timeout: 120_000 });
          const pages = await page.locator('#score').getAttribute('data-pages');
          const mem = await memory();
          const sent = server.sent.slice(sentBefore);
          const files = Object.fromEntries(sent.map((s) => [s.path.replace(/^.*\//, ''), s.bytes]));
          const r = { id: `app-${name}-cpu${cpu}`, name, cpu, to_tab_s: toTab, pages: Number(pages), sent_bytes: sent.reduce((n, s) => n + s.bytes, 0), files, ...mem };
          console.log(JSON.stringify(r));
          save(r);
          await context.close();
        }
      }
    } finally {
      await server.close();
    }
  } else {
    console.error('usage: basicpitch-measure.mjs page|app [...]');
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
