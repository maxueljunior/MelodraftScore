// Opens a score with the light engine and writes each page's draw commands, and optionally a PNG of each page.
//   node tools/leve/render.mjs <score.mscz> <out dir> [--png] [--pages N] [--engine <build dir>] [--res <res dir>] [--canvas]
// The PNG is drawn by the page's own code (leve/src/draw.ts) in headless Chromium, with the engine's own font files.
// Item L10m3: `--canvas`, the pages as the app's canvas shows them (leve_page_json's canvas: with what View > Show shows,
// such as the layout breaks' icons), and not as they are printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { browserScript, cacheDir, startEngine } from './engine.mjs';
import { fontStylesOf, segoeKerningFileOf, segoePairs } from '../../leve/src/draw.ts';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const engineDir = flag('--engine', undefined);
const resDir = flag('--res', join(cacheDir, 'res'));
const maxPages = Number(flag('--pages', '0'));
const png = args.includes('--png');
const canvas = args.includes('--canvas');
const [scorePath, outDir] = args.filter((a) => !a.startsWith('--'));
if (!scorePath || !outDir) {
  console.error('usage: node render.mjs <score.mscz> <out dir> [--png] [--pages N]');
  process.exit(1);
}

const started = performance.now();
const leve = await startEngine({ engineDir, resDir });
const ready = performance.now();

leve.open(scorePath);
const opened = performance.now();

const canvasJson = (index) => {
  const pointer = leve.call('leve_page_json', 'number', ['number', 'number'], [index, 1]);
  const json = leve.engine.UTF8ToString(pointer);
  leve.call('leve_free', null, ['number'], [pointer]);
  return json;
};
const pageCount = leve.pageCount();
const wanted = maxPages > 0 ? Math.min(maxPages, pageCount) : pageCount;
mkdirSync(outDir, { recursive: true });
const pages = [];
for (let i = 0; i < wanted; i += 1) {
  const json = canvas ? canvasJson(i) : leve.pageJson(i);
  writeFileSync(join(outDir, `page-${i + 1}.json`), json);
  pages.push(json);
}
const drawn = performance.now();

console.log(
  JSON.stringify({
    score: basename(scorePath),
    pages: pageCount,
    startMs: Math.round(ready - started),
    openAndLayoutMs: Math.round(opened - ready),
    drawCommandsMs: Math.round(drawn - opened),
    wasmHeapMB: leve.heapMB(),
  }),
);

if (png) {
  const { chromium } = await import('playwright');
  // CHROMIUM_PATH: a browser already on the machine, when Playwright's own download is not there.
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  // A file:// page can't import modules or fetch fonts, so everything is handed to it.
  await page.setContent('<!doctype html><canvas id="c"></canvas>');
  for (const file of ['draw.ts', 'fonts.ts']) {
    await page.addScriptTag({ content: browserScript(file, { classic: true }) });
  }

  // Only the font files this score uses, each one the file the engine itself measured with.
  const sent = new Set();
  for (let i = 0; i < pages.length; i += 1) {
    const faces = [];
    for (const style of fontStylesOf(JSON.parse(pages[i]))) {
      const used = leve.fontFile(style);
      const key = `${style.family}|${used.file}`;
      if (sent.has(key)) continue;
      sent.add(key);
      if (used.substituted) console.log(`no font "${style.family}": drawn with ${basename(used.file)}, as the engine measured it`);
      // Item L2k2: a file of Selawik with Segoe UI's kerning, as the page's worker sends it
      const table = segoeKerningFileOf(used.file);
      const kerning = table ? [...segoePairs(readFileSync(join(resDir, table), 'utf8'), used.file)] : undefined;
      faces.push({ family: style.family, bold: used.bold, italic: used.italic, kerning, base64: readFileSync(join(resDir, used.file)).toString('base64') });
    }
    const dataUrl = await page.evaluate(
      async ({ json, faces }) => {
        for (const face of faces) {
          const bytes = Uint8Array.from(atob(face.base64), (c) => c.charCodeAt(0));
          try {
            await registerFont({ ...face, kerning: face.kerning && new Map(face.kerning) }, bytes);
          } catch (error) {
            console.log(`the browser refused a font for "${face.family}": ${error.message}`);
          }
        }
        const data = JSON.parse(json);
        await loadImages(data);
        const canvas = document.getElementById('c');
        // The engine's unit is 1/360 inch; 1/3 of that gives a 120 dpi image.
        const scale = 1 / 3;
        const [, , w, h] = data.a_viewport;
        canvas.width = Math.round((w / 1000) * scale);
        canvas.height = Math.round((h / 1000) * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawPage(ctx, data, scale);
        return canvas.toDataURL('image/png');
      },
      { json: pages[i], faces },
    );
    writeFileSync(join(outDir, `page-${i + 1}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  await browser.close();
  console.log(`${pages.length} PNG in ${outDir}`);
}
