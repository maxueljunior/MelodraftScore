// Compares prints as PDFs (item 2d): the real app's print to "Microsoft Print to PDF" (real-print.ps1)
// against what Chrome printed from the web (print.mjs). For each pair: the page count, each page's size,
// and the drawing: both rendered by pdf.js at the same resolution, then the pixels that differ, where the
// ink is on the page, and a picture of the differences (<outDir>/<name>-p<n>-diff.png: black where both
// have ink, red only in the real app's, blue only in the web's).
// pdf.js is not a dependency of the project: install it once with
//   npm install --prefix .cache/pdfjs pdfjs-dist@4.10.38
// or set PDFJS_DIR to a folder with its build/ files.
// Usage: node tools/engine-probe/keys/compare-print.mjs <outDir> <real.pdf> <web.pdf> [<real.pdf> <web.pdf> ...]
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [outArg, ...pairArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/print/compare');
mkdirSync(outDir, { recursive: true });
const pdfjs = resolve(process.env.PDFJS_DIR ?? '.cache/pdfjs/node_modules/pdfjs-dist');
const DPI = Number(process.env.DPI ?? 100);
const pairs = [];
for (let i = 0; i + 1 < pairArgs.length; i += 2) pairs.push([resolve(pairArgs[i]), resolve(pairArgs[i + 1])]);

const files = new Map();
pairs.flat().forEach((f, i) => files.set(`/pdf/${i}.pdf`, f));
const server = createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/') {
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><body></body>');
  } else if (url.startsWith('/pdfjs/')) {
    res.setHeader('content-type', 'text/javascript');
    res.end(readFileSync(join(pdfjs, 'build', url.slice('/pdfjs/'.length))));
  } else if (files.has(url)) {
    res.setHeader('content-type', 'application/pdf');
    res.end(readFileSync(files.get(url)));
  } else {
    res.statusCode = 404;
    res.end();
  }
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto(`http://localhost:${port}/`);

const report = [];
for (const [index, [real, web]] of pairs.entries()) {
  const name = basename(web).replace(/\.(printed|app)\.pdf$|\.pdf$/, '');
  const result = await page.evaluate(async ([realUrl, webUrl, dpi]) => {
    const lib = await import('/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    const load = async (url) => lib.getDocument({ data: new Uint8Array(await (await fetch(url)).arrayBuffer()) }).promise;
    const [a, b] = [await load(realUrl), await load(webUrl)];
    const render = async (doc, n) => {
      const p = await doc.getPage(n);
      const viewport = p.getViewport({ scale: dpi / 72 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await p.render({ canvasContext: ctx, viewport }).promise;
      const size = p.getViewport({ scale: 1 });
      return { canvas, ctx, pt: [Math.round(size.width * 100) / 100, Math.round(size.height * 100) / 100] };
    };
    const inkBox = (data, w, h) => {
      let [x0, y0, x1, y1, ink] = [w, h, -1, -1, 0];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4] < 128) {
            ink++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      return { box: [x0, y0, x1, y1], ink };
    };
    const pages = [];
    const count = Math.min(a.numPages, b.numPages);
    for (let n = 1; n <= count; n++) {
      const [ra, rb] = [await render(a, n), await render(b, n)];
      const w = Math.min(ra.canvas.width, rb.canvas.width);
      const h = Math.min(ra.canvas.height, rb.canvas.height);
      const da = ra.ctx.getImageData(0, 0, w, h).data;
      const db = rb.ctx.getImageData(0, 0, w, h).data;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const octx = out.getContext('2d');
      const img = octx.createImageData(w, h);
      let differ = 0;
      for (let i = 0; i < w * h; i++) {
        const inkA = da[i * 4] < 128;
        const inkB = db[i * 4] < 128;
        const [r, g, bl] = inkA && inkB ? [0, 0, 0] : inkA ? [230, 0, 0] : inkB ? [0, 60, 230] : [255, 255, 255];
        if (inkA !== inkB) differ++;
        img.data.set([r, g, bl, 255], i * 4);
      }
      octx.putImageData(img, 0, 0);
      pages.push({
        page: n,
        realPt: ra.pt,
        webPt: rb.pt,
        pixels: w * h,
        differ,
        real: inkBox(da, w, h),
        web: inkBox(db, w, h),
        diffPng: out.toDataURL('image/png'),
      });
    }
    return { realPages: a.numPages, webPages: b.numPages, pages };
  }, [`/pdf/${index * 2}.pdf`, `/pdf/${index * 2 + 1}.pdf`, DPI]);

  for (const p of result.pages) {
    writeFileSync(join(outDir, `${name}-p${p.page}-diff.png`), Buffer.from(p.diffPng.split(',')[1], 'base64'));
    delete p.diffPng;
  }
  const entry = { name, real, web, ...result };
  report.push(entry);
  console.log(`${name}: pages ${result.realPages} / ${result.webPages}`);
  for (const p of result.pages) {
    const shift = [p.web.box[0] - p.real.box[0], p.web.box[1] - p.real.box[1], p.web.box[2] - p.real.box[2], p.web.box[3] - p.real.box[3]];
    console.log(`  page ${p.page}: ${p.realPt.join('x')} pt / ${p.webPt.join('x')} pt; ink ${p.real.ink} / ${p.web.ink} px; ink box moved ${shift.join(',')} px; ${p.differ} of ${p.pixels} px differ (${(100 * p.differ / p.pixels).toFixed(2)}%)`);
  }
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
