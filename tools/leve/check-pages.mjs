// Checks File > Export as PDF, PNG and SVG (item L6b) against the page's own drawing: each page of each score is
// drawn by draw.ts on a canvas, as the screen and render.mjs draw it, and every export is compared with it pixel by
// pixel at the same resolution.
//   node tools/leve/check-pages.mjs [score ...] [--dpi N] [--out dir] [--pages N]
// PNG: png.ts (the app's own code) in headless Chromium. SVG: exportPages.ts in Node, drawn by Chromium as an image.
// PDF: exportPages.ts in Node, drawn by poppler's pdftocairo (cairo smooths edges as Chromium's Skia does); its fonts are listed by pdffonts and its text read
// by pdftotext, which also say whether every font is embedded and the text can be copied.
// Prints, per score and format, the largest difference of a channel, how many pixels differ by more than 64 of 255,
// how many of them are not explained by an edge smoothed otherwise ("moved"), and the box where those are.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { browserScript, cacheDir, startEngine } from './engine.mjs';
import { fontStylesOf, segoeKerningFileOf, segoePairs } from '../../leve/src/draw.ts';
import { HarfBuzz } from '../../leve/src/hb.ts';
import { exportPages } from '../../leve/src/exportPages.ts';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const dpi = Number(flag('--dpi', '120'));
const outDir = flag('--out', join(cacheDir, 'check-pages'));
const maxPages = Number(flag('--pages', '0'));
const scores = args.filter((a) => !a.startsWith('--'));
if (!scores.length) scores.push(join(root, 'tests/fixtures/canvas/triumph.mscz'));
mkdirSync(outDir, { recursive: true });

const resDir = join(cacheDir, 'res');
const leve = await startEngine({ quiet: true });
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);

const { chromium } = await import('playwright');
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('[page error]', e.message));
await page.setContent('<!doctype html><body></body>');
for (const file of ['draw.ts', 'fonts.ts', 'png.ts']) await page.addScriptTag({ content: browserScript(file, { classic: true }) });
await page.addScriptTag({
  content: `
    // An image of w×h pixels, or of \`factor\` times that, averaged down by boxes of factor×factor pixels.
    async function pixelsOf(url, w, h, factor = 1) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w * factor; c.height = h * factor;
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const big = x.getImageData(0, 0, c.width, c.height).data;
      if (factor === 1) return big;
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let u = 0; u < w; u++)
          for (let k = 0; k < 4; k++) {
            let sum = 0;
            for (let j = 0; j < factor; j++) for (let i = 0; i < factor; i++) sum += big[((y * factor + j) * c.width + u * factor + i) * 4 + k];
            out[(y * w + u) * 4 + k] = Math.round(sum / factor / factor);
          }
      return out;
    }
    function compare(a, b, w, h) {
      // over64: pixels more than 64 of 255 apart; moved: of those, the ones no pixel of the reference within one
      // pixel matches either (a drawing in another place, not the edge of the same drawing smoothed otherwise).
      let max = 0, count = 0, moved = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
      const diff = (i, j) => Math.max(Math.abs(a[j] - b[i]), Math.abs(a[j + 1] - b[i + 1]), Math.abs(a[j + 2] - b[i + 2]));
      for (let i = 0; i < a.length; i += 4) {
        const d = diff(i, i);
        if (d > max) max = d;
        if (d > 64) {
          count++;
          const p = i / 4, x = p % w, y = (p - x) / w;
          let near = 255;
          for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++)
            for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) near = Math.min(near, diff(i, (v * w + u) * 4));
          if (near > 64) {
            moved++;
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
          }
        }
      }
      return { max, over64: count, moved, movedBox: moved ? [x0, y0, x1, y1] : null };
    }
    window.reference = {};
  `,
});

const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const results = [];
for (const scorePath of scores) {
  const name = basename(scorePath).replace(/\.[^.]+$/, '');
  leve.open(scorePath);
  const count = maxPages > 0 ? Math.min(maxPages, leve.pageCount()) : leve.pageCount();
  const pages = Array.from({ length: count }, (_, i) => JSON.parse(leve.pageJson(i)));
  // The fonts, as the page registers them (render.mjs).
  const sent = new Set();
  const faces = [];
  for (const p of pages) {
    for (const style of fontStylesOf(p)) {
      const used = leve.fontFile(style);
      const key = `${style.family}|${used.file}`;
      if (sent.has(key)) continue;
      sent.add(key);
      // Item L2k2: a file of Selawik with Segoe UI's kerning
      const table = segoeKerningFileOf(used.file);
      const kerning = table ? [...segoePairs(readFileSync(join(resDir, table), 'utf8'), used.file)] : undefined;
      faces.push({ family: style.family, bold: used.bold, italic: used.italic, kerning, base64: b64(readFileSync(join(resDir, used.file))) });
    }
  }
  await page.evaluate(async (faces) => {
    for (const face of faces) {
      const bytes = Uint8Array.from(atob(face.base64), (c) => c.charCodeAt(0));
      await registerFont({ ...face, kerning: face.kerning && new Map(face.kerning) }, bytes).catch(() => {});
    }
  }, faces);

  const source = {
    pageCount: count,
    page: (i) => pages[i],
    svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (file) => readFileSync(join(resDir, file)),
  };
  const [pdf] = await exportPages('pdf', source, hb, { name, title: leve.metaTag('workTitle') });
  const pdfPath = join(outDir, `${name}.pdf`);
  writeFileSync(pdfPath, pdf.bytes);
  const svgs = await exportPages('svg', source, hb, { name });
  for (const svg of svgs) writeFileSync(join(outDir, svg.path), svg.bytes);
  // At four times the resolution, averaged down: poppler draws a line thinner than a pixel one pixel wide.
  execFileSync('pdftocairo', ['-r', String(dpi * 4), '-png', pdfPath, join(outDir, `${name}-pdf4x`)]);
  const fontsList = execFileSync('pdffonts', [pdfPath]).toString();
  const pdfText = execFileSync('pdftotext', ['-layout', pdfPath, '-']).toString();
  const pdfInfo = execFileSync('pdfinfo', [pdfPath]).toString();

  for (let i = 0; i < count; i += 1) {
    const pdfPng = join(outDir, `${name}-pdf4x-${String(i + 1).padStart(String(count).length, '0')}.png`);
    const row = await page.evaluate(
      async ({ json, dpi, svg, pdfPng, i, name }) => {
        const data = JSON.parse(json);
        const [w, h] = pngSize(data, dpi);
        // The reference: the page's canvas code at this resolution (render.mjs at 120 dpi), with the texts as the PNG
        // draws them (item L2h).
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff';
        x.fillRect(0, 0, w, h);
        drawPage(x, data, dpi / 360, 0, 0, dpi / 360, true);
        const ref = x.getImageData(0, 0, w, h).data;
        const reference = c.toDataURL('image/png');
        const png = await writePng(data, { dpi });
        const pngUrl = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
        const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        const out = { page: i + 1, size: [w, h], reference };
        const asPng = (pixels) => {
          const c2 = document.createElement('canvas');
          c2.width = w;
          c2.height = h;
          c2.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
          return c2.toDataURL('image/png');
        };
        const svgPixels = await pixelsOf(svgUrl, w, h);
        const pdfPixels = await pixelsOf(pdfPng, w, h, 4);
        out.png = compare(ref, await pixelsOf(pngUrl, w, h), w, h);
        out.svg = compare(ref, svgPixels, w, h);
        out.pdf = compare(ref, pdfPixels, w, h);
        out.images = { svg: asPng(svgPixels), pdf: asPng(pdfPixels) };
        return out;
      },
      { json: JSON.stringify(pages[i]), dpi, svg: Buffer.from(svgs[i].bytes).toString('utf8'), pdfPng: `data:image/png;base64,${b64(readFileSync(pdfPng))}`, i, name },
    );
    writeFileSync(join(outDir, `${name}-ref-${i + 1}.png`), Buffer.from(row.reference.split(',')[1], 'base64'));
    delete row.reference;
    for (const [kind, url] of Object.entries(row.images)) writeFileSync(join(outDir, `${name}-${kind}-${i + 1}.png`), Buffer.from(url.split(',')[1], 'base64'));
    delete row.images;
    results.push({ score: name, ...row });
    console.log(JSON.stringify({ score: name, ...row }));
  }
  console.log(`${name}: PDF ${pdf.bytes.length} bytes, SVG ${svgs.map((s) => s.bytes.length).join('+')} bytes`);
  console.log(pdfInfo.split('\n').filter((l) => /^(Title|Creator|Producer|Pages|Page size)/.test(l)).join('\n'));
  console.log(fontsList.trim());
  console.log(`text (first line): ${pdfText.split('\n').find((l) => l.trim())?.trim()}`);
  writeFileSync(join(outDir, `${name}.txt`), pdfText);
}
await browser.close();
