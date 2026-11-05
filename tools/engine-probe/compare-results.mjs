// Compares the web build's exports with the real app's: positions number by number, images pixel by pixel.
// Usage: node tools/engine-probe/compare-results.mjs <realDir> <webDir> <outFile> [scores,to,skip]
import { chromium } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [realDir, webDir, outFile, skipList = ''] = process.argv.slice(2);
const skip = new Set(skipList.split(',').filter(Boolean));

function positions(xml) {
  const elements = [...xml.matchAll(/<element id="(\d+)" x="([-\d.]+)" y="([-\d.]+)" sx="([-\d.]+)" sy="([-\d.]+)" page="(\d+)"/g)]
    .map((m) => ({ id: +m[1], x: +m[2], y: +m[3], sx: +m[4], sy: +m[5], page: +m[6] }));
  const events = [...xml.matchAll(/<event elid="(\d+)" position="(-?\d+)"/g)].map((m) => [+m[1], +m[2]]);
  return { elements, events };
}

function comparePositions(a, b) {
  const out = { real: a.elements.length, web: b.elements.length, identical: 0, maxDelta: 0, maxPageDiff: 0, eventsEqual: JSON.stringify(a.events) === JSON.stringify(b.events) };
  const worst = [];
  const n = Math.min(a.elements.length, b.elements.length);
  for (let i = 0; i < n; i++) {
    const p = a.elements[i];
    const q = b.elements[i];
    const d = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.sx - q.sx), Math.abs(p.sy - q.sy));
    if (d === 0 && p.page === q.page) out.identical++;
    out.maxDelta = Math.max(out.maxDelta, d);
    out.maxPageDiff = Math.max(out.maxPageDiff, Math.abs(p.page - q.page));
    if (d > 0 && worst.length < 3) worst.push({ i, real: p, web: q });
  }
  out.firstDifferences = worst;
  return out;
}

// Line by line, after dropping line-ending differences. Reports the first difference.
function compareText(a, b) {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  let different = Math.abs(x.length - y.length);
  let first = null;
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) {
      different++;
      first ??= { line: i + 1, real: x[i].slice(0, 200), web: y[i].slice(0, 200) };
    }
  }
  return { lines: x.length, webLines: y.length, different, first };
}

const browser = await chromium.launch();
const page = await browser.newPage();

async function comparePng(realPath, webPath) {
  const toUrl = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
  return page.evaluate(async ([a, b]) => {
    const load = async (u) => {
      const bmp = await createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      const out = { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data };
      bmp.close();
      return out;
    };
    const [p, q] = [await load(a), await load(b)];
    if (p.w !== q.w || p.h !== q.h) return { sameSize: false, real: [p.w, p.h], web: [q.w, q.h] };
    let changed = 0;
    let over16 = 0;
    let over64 = 0;
    let inked = 0;
    let maxDelta = 0;
    for (let i = 0; i < p.d.length; i += 4) {
      const delta = Math.max(Math.abs(p.d[i] - q.d[i]), Math.abs(p.d[i + 1] - q.d[i + 1]), Math.abs(p.d[i + 2] - q.d[i + 2]), Math.abs(p.d[i + 3] - q.d[i + 3]));
      if (p.d[i + 3] > 0 || q.d[i + 3] > 0) inked++;
      if (delta) changed++;
      if (delta > 16) over16++;
      if (delta > 64) over64++;
      maxDelta = Math.max(maxDelta, delta);
    }
    return { sameSize: true, size: [p.w, p.h], pixels: p.w * p.h, inked, changed, over16, over64, maxDelta };
  }, [toUrl(realPath), toUrl(webPath)]);
}

const report = {};
const scores = readdirSync(webDir).filter((f) => f.endsWith('.mpos')).map((f) => f.replace('.mpos', '')).filter((n) => !skip.has(n));
for (const name of scores) {
  const entry = {};
  for (const ext of ['mpos', 'spos']) {
    const r = join(realDir, `${name}.${ext}`);
    const w = join(webDir, `${name}.${ext}`);
    entry[ext] = existsSync(r) && existsSync(w)
      ? comparePositions(positions(readFileSync(r, 'latin1')), positions(readFileSync(w, 'latin1')))
      : { missing: [existsSync(r), existsSync(w)] };
  }
  entry.pages = [];
  for (let p = 1; !process.env.POSITIONS_ONLY && existsSync(join(realDir, `${name}-${p}.png`)); p++) {
    const w = join(webDir, `${name}-${p}.png`);
    if (!existsSync(w)) { entry.pages.push({ missing: true }); continue; }
    if (statSync(w).size === 0) { entry.pages.push({ empty: true, page: p }); continue; }
    entry.pages.push(await comparePng(join(realDir, `${name}-${p}.png`), w));
  }
  entry.svg = { identical: 0, different: 0, differentLines: 0, totalLines: 0, firstDifferences: [] };
  for (let p = 1; !process.env.POSITIONS_ONLY && existsSync(join(realDir, `${name}-${p}.svg`)); p++) {
    const w = join(webDir, `${name}-${p}.svg`);
    const d = compareText(readFileSync(join(realDir, `${name}-${p}.svg`), 'utf8'), existsSync(w) ? readFileSync(w, 'utf8') : '');
    if (d.different === 0) entry.svg.identical++; else entry.svg.different++;
    entry.svg.differentLines += d.different;
    entry.svg.totalLines += d.lines;
    if (d.first && entry.svg.firstDifferences.length < 3) entry.svg.firstDifferences.push({ page: p, ...d.first });
  }
  const xmlReal = join(realDir, `${name}.musicxml`);
  const xmlWeb = join(webDir, `${name}.musicxml`);
  entry.musicxml = existsSync(xmlReal) && existsSync(xmlWeb) ? compareText(readFileSync(xmlReal, 'utf8'), readFileSync(xmlWeb, 'utf8')) : { missing: true };
  report[name] = entry;
}
await browser.close();
writeFileSync(outFile, JSON.stringify(report, null, 2));

for (const [name, e] of Object.entries(report)) {
  const f = (c) => (c.missing ? `missing ${c.missing}` : `${c.identical}/${c.real} identical (web ${c.web}), maxDelta ${c.maxDelta}, events ${c.eventsEqual}`);
  console.log(`${name}\n  mpos: ${f(e.mpos)}\n  spos: ${f(e.spos)}`);
  console.log(`  musicxml: ${e.musicxml.missing ? 'missing' : `${e.musicxml.different} of ${e.musicxml.lines} lines differ`}`);
  console.log(`  svg: ${e.svg.identical} pages identical, ${e.svg.different} differ, ${e.svg.differentLines} of ${e.svg.totalLines} lines`);
  for (const [i, p] of e.pages.entries()) {
    console.log(p.sameSize
      ? `  page ${i + 1}: ${p.changed} of ${p.inked} inked px differ, ${p.over16} by >16, ${p.over64} by >64, max ${p.maxDelta}`
      : `  page ${i + 1}: ${JSON.stringify(p)}`);
  }
}
