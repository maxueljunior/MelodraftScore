// Compares the files the web version exported (export-formats.mjs) with the real app's (real-export-formats.ps1,
// and the real Export dialog for Braille), file by file, by format (item 2c):
//   .mid .brf .lrc              byte for byte
//   .musicxml .xml .mxl         line by line, without <encoding-date> (the day of the export); .mxl unzipped
//   .mei                        line by line, without the export's date and time (<date isodate=...>)
//   .mnx                        line by line, with the random "id" values replaced by their order
//   .svg                        as sets of lines (as svg-diff.mjs), and byte for byte
//   .png                        pixel by pixel, in Chrome
//   .pdf                        page count, page sizes, fonts and size; not the drawing
// Usage: node tools/engine-probe/keys/compare-exports.mjs <realDir> <webDir> [report.json]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const [realDir, webDir, reportFile] = process.argv.slice(2);

const lines = (text) => text.replace(/\r\n/g, '\n').split('\n');
function lineDiff(a, b) {
  const [x, y] = [lines(a), lines(b)];
  let differ = 0;
  const first = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) {
      differ++;
      if (first.length < 3) first.push({ line: i + 1, real: x[i] ?? null, web: y[i] ?? null });
    }
  }
  return { lines: x.length, webLines: y.length, differ, first };
}
function setDiff(a, b) {
  const counts = new Map();
  for (const line of lines(b)) counts.set(line, (counts.get(line) ?? 0) + 1);
  let onlyReal = 0;
  for (const line of lines(a)) {
    const n = counts.get(line) ?? 0;
    if (n > 0) counts.set(line, n - 1);
    else onlyReal++;
  }
  const onlyWeb = [...counts.values()].reduce((s, n) => s + n, 0);
  return { lines: lines(a).length, onlyReal, onlyWeb };
}

const withoutEncodingDate = (t) => t.replace(/<encoding-date>[^<]*<\/encoding-date>/g, '<encoding-date/>');
// The MEI writer makes random xml:id values, and the MNX writer random ids ("Md4N/NVai4I_KgNp6VAJSBL"):
// each is replaced by its order of appearance, so the references between elements still count.
function meiIds(t) {
  const ids = new Map();
  const name = (v) => {
    if (!ids.has(v)) ids.set(v, `id${ids.size}`);
    return ids.get(v);
  };
  return t.replace(/<date isodate="[^"]*"/g, '<date isodate=""')
    .replace(/xml:id="([^"]+)"/g, (all, v) => `xml:id="${name(v)}"`)
    .replace(/="#([^"\s]+)"/g, (all, v) => `="#${name(v)}"`);
}
function mnxIds(t) {
  const ids = new Map();
  return t.replace(/"([A-Za-z0-9+/]{6,}_[A-Za-z0-9+/]{4,})"/g, (all, value) => {
    if (!ids.has(value)) ids.set(value, `id${ids.size}`);
    return `"${ids.get(value)}"`;
  });
}
function unzipText(bytes) {
  const files = unzipSync(new Uint8Array(bytes));
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strFromU8(v)]));
}
function pdfInfo(bytes) {
  const text = Buffer.from(bytes).toString('latin1');
  return {
    pages: (text.match(/\/Type\s*\/Page\b/g) ?? []).length,
    mediaBoxes: [...new Set(text.match(/\/MediaBox\s*\[[^\]]*\]/g) ?? [])],
    fonts: [...new Set((text.match(/\/BaseFont\s*\/[^\s/]+/g) ?? []).map((f) => f.replace(/\/BaseFont\s*\/[A-Z]{6}\+/, '/BaseFont /')))].sort(),
    bytes: bytes.length,
  };
}

const realFiles = readdirSync(realDir).filter((f) => /\.(mid|brf|lrc|musicxml|xml|mxl|mei|mnx|svg|png|pdf)$/.test(f));
const report = [];
const pngPairs = [];
// A one-page score: -o names its image <name>-1.png, as the Export dialog does the first time in a
// visit; later in the same visit the dialog suggests <name>.png (ExportDialogModel keeps the last path,
// and askExportPath adds "-1" only when it makes the name itself). Both apps do the same.
const webNameFor = (name) => {
  const m = /^(.*)-1\.(png|svg)$/.exec(name);
  if (m && !existsSync(join(webDir, name)) && !existsSync(join(realDir, `${m[1]}-2.${m[2]}`)) && existsSync(join(webDir, `${m[1]}.${m[2]}`))) {
    return `${m[1]}.${m[2]}`;
  }
  return name;
};
const matchedWeb = new Set();
for (const name of realFiles) {
  const webName = webNameFor(name);
  matchedWeb.add(webName);
  const webPath = join(webDir, webName);
  if (!existsSync(webPath)) {
    report.push({ file: name, result: 'missing on the web' });
    continue;
  }
  const real = readFileSync(join(realDir, name));
  const web = readFileSync(webPath);
  const entry = { file: name, ...(webName !== name ? { webFile: webName } : {}), identical: Buffer.compare(real, web) === 0 };
  switch (extname(name)) {
    case '.musicxml':
    case '.xml':
      Object.assign(entry, lineDiff(withoutEncodingDate(real.toString('utf8')), withoutEncodingDate(web.toString('utf8'))));
      break;
    case '.mxl': {
      const [a, b] = [unzipText(real), unzipText(web)];
      entry.entries = Object.keys(a).sort().join(' ') === Object.keys(b).sort().join(' ') ? Object.keys(a).sort() : { real: Object.keys(a), web: Object.keys(b) };
      entry.parts = Object.keys(a).map((k) => ({ entry: k, ...lineDiff(withoutEncodingDate(a[k]), withoutEncodingDate(b[k] ?? '')) }));
      entry.differ = entry.parts.reduce((s, p) => s + p.differ, 0);
      entry.lines = entry.parts.reduce((s, p) => s + p.lines, 0);
      break;
    }
    case '.mei':
      Object.assign(entry, lineDiff(meiIds(real.toString('utf8')), meiIds(web.toString('utf8'))));
      break;
    case '.mnx':
      Object.assign(entry, lineDiff(mnxIds(real.toString('utf8')), mnxIds(web.toString('utf8'))));
      break;
    case '.svg':
      Object.assign(entry, setDiff(real.toString('utf8'), web.toString('utf8')));
      break;
    case '.pdf': {
      const [a, b] = [pdfInfo(real), pdfInfo(web)];
      entry.real = a;
      entry.web = b;
      entry.samePages = a.pages === b.pages && JSON.stringify(a.mediaBoxes) === JSON.stringify(b.mediaBoxes);
      entry.sameFonts = JSON.stringify(a.fonts) === JSON.stringify(b.fonts);
      break;
    }
    case '.png':
      pngPairs.push([entry, real, web]);
      break;
    default:
      if (!entry.identical) Object.assign(entry, lineDiff(real.toString('latin1'), web.toString('latin1')));
  }
  report.push(entry);
}
const webOnly = readdirSync(webDir).filter((f) => /\.(mid|brf|lrc|musicxml|xml|mxl|mei|mnx|svg|png|pdf)$/.test(f) && !matchedWeb.has(f));
for (const f of webOnly) report.push({ file: f, result: 'only on the web' });

if (pngPairs.length) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [entry, real, web] of pngPairs) {
    Object.assign(entry, await page.evaluate(async ([a, b]) => {
      const load = async (u) => {
        const bmp = await createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bmp, 0, 0);
        return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data };
      };
      const [p, q] = [await load(a), await load(b)];
      if (p.w !== q.w || p.h !== q.h) return { size: [p.w, p.h], webSize: [q.w, q.h] };
      let changed = 0;
      for (let i = 0; i < p.d.length; i += 4) {
        if (p.d[i] !== q.d[i] || p.d[i + 1] !== q.d[i + 1] || p.d[i + 2] !== q.d[i + 2] || p.d[i + 3] !== q.d[i + 3]) changed++;
      }
      return { size: [p.w, p.h], pixels: p.w * p.h, changed };
    }, [`data:image/png;base64,${real.toString('base64')}`, `data:image/png;base64,${web.toString('base64')}`]));
  }
  await browser.close();
}

for (const e of report) {
  let summary;
  if (e.result) summary = e.result;
  else if (e.identical) summary = 'identical';
  else if (e.file.endsWith('.png')) summary = e.changed === undefined ? `size ${e.size} vs ${e.webSize}` : `${e.changed} of ${e.pixels} pixels differ`;
  else if (e.file.endsWith('.pdf')) summary = `pages ${e.real.pages}/${e.web.pages}, same page sizes ${e.samePages}, same fonts ${e.sameFonts}, ${e.real.bytes}/${e.web.bytes} bytes`;
  else if (e.file.endsWith('.svg')) summary = `${e.onlyReal} of ${e.lines} lines only in the real app, ${e.onlyWeb} only on the web`;
  else summary = `${e.differ} of ${e.lines} lines differ${e.differ ? '' : ' (after the date)'}`;
  console.log(`${e.file}: ${summary}`);
}
if (reportFile) writeFileSync(reportFile, JSON.stringify(report, null, 2));
