// Opens a score with the light engine and writes each page's draw commands, and optionally a PNG of each page.
//   node tools/leve/render.mjs <score.mscz> <out dir> [--png] [--pages N] [--engine <build dir>] [--res <res dir>]
// The PNG is drawn by tools/leve/web/draw.js in headless Chromium, with the engine's own font files.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const cache = resolve(here, '../../.cache/leve');
const engineDir = flag('--engine', join(cache, 'engine'));
const resDir = flag('--res', join(cache, 'res'));
const maxPages = Number(flag('--pages', '0'));
const png = args.includes('--png');
const [scorePath, outDir] = args.filter((a) => !a.startsWith('--'));
if (!scorePath || !outDir) {
  console.error('usage: node render.mjs <score.mscz> <out dir> [--png] [--pages N]');
  process.exit(1);
}

const { default: createLeveEngine } = await import(pathToFileURL(join(engineDir, 'leve_engine.js')).href);

const started = performance.now();
const engine = await createLeveEngine({ print: (t) => console.log(t), printErr: (t) => console.error(t) });

/** Copies the data folder into the engine's in-memory file system, as a web page would after downloading it. */
function copyTree(from, to) {
  engine.FS.mkdirTree(to);
  for (const name of readdirSync(from)) {
    const source = join(from, name);
    if (statSync(source).isDirectory()) copyTree(source, `${to}/${name}`);
    else engine.FS.writeFile(`${to}/${name}`, readFileSync(source));
  }
}
copyTree(resDir, '/res');

const call = (name, ret, types = [], values = []) => engine.ccall(name, ret, types, values);
if (call('leve_init', 'number') !== 1) throw new Error('the engine did not start');
const ready = performance.now();

const file = `/work/${basename(scorePath)}`;
engine.FS.mkdirTree('/work');
engine.FS.writeFile(file, readFileSync(scorePath));
if (call('leve_open', 'number', ['string'], [file]) !== 1) throw new Error(`could not open ${scorePath}`);
const opened = performance.now();

const pageCount = call('leve_page_count', 'number');
const wanted = maxPages > 0 ? Math.min(maxPages, pageCount) : pageCount;
mkdirSync(outDir, { recursive: true });
const pages = [];
for (let i = 0; i < wanted; i += 1) {
  const pointer = call('leve_page_json', 'number', ['number'], [i]);
  const json = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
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
    wasmHeapMB: Math.round(engine.HEAPU8.length / 1e6),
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
  const drawSource = readFileSync(join(here, 'web/draw.js'), 'utf8').replace(/^export /gm, '');
  await page.addScriptTag({ content: drawSource });

  const fontFiles = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(otf|ttf)$/.test(name)) fontFiles[name] = readFileSync(full).toString('base64');
    }
  };
  walk(join(resDir, 'fonts'));
  const faces = JSON.parse(readFileSync(join(here, 'web/fonts.json'), 'utf8'));

  for (let i = 0; i < pages.length; i += 1) {
    const dataUrl = await page.evaluate(
      async ({ json, faces, fontFiles }) => {
        const data = JSON.parse(json);
        // document.fonts.check() is true for a family the page has never heard of, so keep our own list.
        window.loadedFaces ??= new Set();
        // Only the families this page uses, as the app will do to keep the download small.
        const used = new Set(fontsOf(data));
        for (const face of faces) {
          if (!used.has(face.family) || window.loadedFaces.has(face.file)) continue;
          window.loadedFaces.add(face.file);
          const bytes = Uint8Array.from(atob(fontFiles[face.file]), (c) => c.charCodeAt(0));
          try {
            const loaded = await new FontFace(face.family, bytes, {
              weight: String(face.weight),
              style: face.italic ? 'italic' : 'normal',
            }).load();
            document.fonts.add(loaded);
          } catch (error) {
            console.log(`the browser refused the font ${face.file}: ${error.message}`);
          }
        }
        const known = new Set(faces.map((face) => face.family));
        for (const family of used) if (!known.has(family)) console.log(`no font file for the family "${family}"`);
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
      { json: pages[i], faces, fontFiles },
    );
    writeFileSync(join(outDir, `page-${i + 1}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  await browser.close();
  console.log(`${pages.length} PNG in ${outDir}`);
}
