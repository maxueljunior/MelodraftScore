// Item L23f: the sound of a tab, recorded for real in this computer's Chrome (or Edge), against the same WAV as a file.
//   node tools/leve/conversao/tabrecord-measure.mjs [--names=cordas,metais] [--channel=chrome|msedge]
// (after npm run build:leve, with the WAV files of the demos in .cache/conversao/ref/, item L23a)
// A second tab ("Melodraft tab demo") plays the WAV; the browser picks it by its title
// (--auto-select-tab-capture-source-by-title), and the app records it through File > Convert file… > Record a tab, as a
// person does, then converts it as "Other instruments" (until L23k2, "Another instrument or voice"). The same WAV is then chosen as a file and converted
// the same way. For each, the WAV the app made, the MIDI file the converter gave back (taken from its worker's answer)
// and the time go to .cache/conversao/tabrec/ (tabrec/msedge/ for Edge); then tabrec_align.py puts the recording on
// the WAV's time and gives both their notes against the desktop's MIDI, and the one against the other.
import { execFileSync } from 'node:child_process';
import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const channelName = process.argv.find((a) => a.startsWith('--channel='))?.split('=')[1] ?? 'chrome';
const out = join(cache, 'tabrec', channelName === 'chrome' ? '' : channelName);
mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const names = args.find((a) => a.startsWith('--names='))?.split('=')[1].split(',') ?? ['cordas'];
const TITLE = 'Melodraft tab demo';
const python = join(cache, 'pyt', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

// The demo tab: a page that plays /<name>.wav
const demo = createServer((request, response) => {
  const name = /^\/([a-z]+)\.wav$/.exec(request.url ?? '')?.[1];
  if (name) {
    const file = join(cache, 'ref', `${name}.wav`);
    response.writeHead(200, { 'content-type': 'audio/wav', 'content-length': statSync(file).size });
    createReadStream(file).pipe(response);
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(`<!doctype html><title>${TITLE}</title><audio id="a" preload="auto"></audio>`);
});
await new Promise((done) => demo.listen(0, '127.0.0.1', done));
const demoUrl = `http://127.0.0.1:${demo.address().port}`;

const { chromium } = await import('playwright');
const browser = await chromium.launch({
  channel: args.find((a) => a.startsWith('--channel='))?.split('=')[1] ?? 'chrome',
  // (a window: headless Chrome records silence from the tab)
  headless: false,
  args: [`--auto-select-tab-capture-source-by-title=${TITLE}`, '--autoplay-policy=no-user-gesture-required'],
});
const app = await serve(join(repo, 'dist-leve'));
const results = [];
try {
  for (const name of names) {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1600, height: 1000 } });
    // (the WAV the app makes, and the MIDI file its converter gives back)
    await context.addInitScript(() => {
      const Real = window.File;
      window.File = class extends Real {
        constructor(bits, fileName, options) {
          super(bits, fileName, options);
          if (/\.wav$/.test(fileName)) window.recordedWav = this;
        }
      };
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        constructor(url, options) {
          super(url, options);
          this.addEventListener('message', (event) => {
            if (event.data?.type === 'done' && event.data.midi) window.convertedMidi = event.data.midi;
          });
        }
      };
    });
    const tab = await context.newPage();
    await tab.goto(`${demoUrl}/`);
    // (the whole file in the tab first: a stream that waits for the network would make gaps of its own)
    await tab.evaluate(async (src) => {
      const audio = document.getElementById('a');
      audio.src = URL.createObjectURL(await (await fetch(src)).blob());
      await new Promise((done) => audio.addEventListener('canplaythrough', done, { once: true }));
    }, `${demoUrl}/${name}.wav`);
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error('[page error]', e.message));
    page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
    await page.goto(app.url);
    await page.locator('body[data-engine="ready"]').waitFor({ timeout: 120_000 });
    const dialog = page.locator('#convert-dlg');
    const convert = async () => {
      await page.evaluate(() => (window.convertedMidi = null));
      await dialog.locator('input[name="cv-source"][value="other"]').check();
      const began = Date.now();
      await dialog.locator('.dlg-foot .btn.primary').click();
      await page.waitForFunction(() => window.convertedMidi, null, { timeout: 0, polling: 500 });
      const seconds = (Date.now() - began) / 1000;
      const midi = Buffer.from(await page.evaluate(() => [...window.convertedMidi]));
      await page.locator('#score[data-pages]').waitFor({ timeout: 120_000 });
      return { midi, seconds };
    };

    // Recorded from the tab
    await page.evaluate(() => window.leveCommand('file-convert-to-score'));
    await dialog.locator('.cv-tab-go').click();
    await dialog.locator('.cv-rec-go').click();
    await page.locator('#convert-dlg .cv-status', { hasText: 'Esperando o som da aba' }).waitFor({ timeout: 30_000 });
    const playing = await tab.evaluate(() => {
      const audio = document.getElementById('a');
      return audio.play().then(() => audio.duration);
    });
    await page.waitForTimeout(500);
    const status = await dialog.locator('.cv-status').textContent();
    console.log(name, 'playing', playing, 's; status:', status);
    await tab.evaluate(() => new Promise((done) => document.getElementById('a').addEventListener('ended', done, { once: true })));
    await page.waitForTimeout(1000);
    const shown = await dialog.locator('.cv-time').textContent();
    await dialog.locator('.cv-rec-go').click();
    await dialog.locator('.cv-list').waitFor();
    const wav = Buffer.from(await page.evaluate(async () => [...new Uint8Array(await window.recordedWav.arrayBuffer())]));
    writeFileSync(join(out, `${name}-recorded.wav`), wav);
    const recorded = await convert();
    writeFileSync(join(out, `${name}-recorded.mid`), recorded.midi);

    // The same WAV, as a file
    await page.evaluate(() => window.leveCommand('file-convert-to-score'));
    const chooser = page.waitForEvent('filechooser');
    await dialog.locator('.cv-select').click();
    await (await chooser).setFiles(join(cache, 'ref', `${name}.wav`));
    const file = await convert();
    writeFileSync(join(out, `${name}-file.mid`), file.midi);

    const notes = JSON.parse(
      execFileSync(
        python,
        ['-I', join(repo, 'tools/leve/conversao/tabrec_align.py'), ...[join(cache, 'ref', `${name}.wav`), join(out, `${name}-recorded.wav`), join(cache, 'ref', `${name}.mid`), join(out, `${name}-recorded.mid`), join(out, `${name}-file.mid`)]],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ),
    );
    const r = {
      name,
      played_s: playing,
      shown,
      wav_bytes: wav.length,
      wav_rate: wav.readUInt32LE(24),
      wav_s: (wav.length - 44) / 2 / wav.readUInt32LE(24),
      convert_s: { recorded: recorded.seconds, file: file.seconds },
      ...notes,
    };
    console.log(JSON.stringify(r));
    results.push(r);
    await context.close();
  }
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify(results.map((r) => ({ ...r, browser: channelName })), null, 1));
  await app.close();
  await browser.close();
  demo.close();
}
