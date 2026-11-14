// Cuts the cover's engraving out of the app's own SVG export (engraving.svg, page 1 of the score): the first
// system, bars 1 to 4, with its staves, clefs, notes, beams, slur, brace and dynamic, and without the texts
// (title, tempo, instrument name). The shapes are the app's, untouched; only the page around them goes, and
// black becomes currentColor, so the page can print it in any ink.
// Usage: node landing/scripts/proof/derive-engraving.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../src/assets/proof/', import.meta.url));
const svg = readFileSync(`${dir}engraving.svg`, 'utf8');
const SKIP = new Set(['', 'Text', 'Tempo', 'InstrumentName', 'MeasureNumber']);

const elements = [...svg.matchAll(/^<(path|polyline) class="(\w*)"[^\n]*\/>$/gm)].map(([line, , cls]) => {
  const nums = (line.match(/(?:d|points)="([^"]*)"/)[1].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const m = line.match(/transform="matrix\(([^)]*)\)"/)?.[1].split(',').map(Number) ?? [1, 0, 0, 1, 0, 0];
  const xs = [];
  const ys = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    xs.push(m[0] * nums[i] + m[2] * nums[i + 1] + m[4]);
    ys.push(m[1] * nums[i] + m[3] * nums[i + 1] + m[5]);
  }
  return { line, cls, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
});

// The first system: from its top staff line to its bottom one (two staves of five lines), with room for what
// sits above and below them (the slur, the beams)
const staffYs = elements.filter((e) => e.cls === 'StaffLines').map((e) => e.box[1]).sort((a, b) => a - b);
const top = staffYs[0];
const bottom = staffYs[9];
const kept = elements.filter((e) => !SKIP.has(e.cls) && (e.box[1] + e.box[3]) / 2 > top - 500 && (e.box[1] + e.box[3]) / 2 < bottom + 500);

const pad = 40;
const x0 = Math.min(...kept.map((e) => e.box[0])) - pad;
const y0 = Math.min(...kept.map((e) => e.box[1])) - pad;
const x1 = Math.max(...kept.map((e) => e.box[2])) + pad;
const y1 = Math.max(...kept.map((e) => e.box[3])) + pad;
const r = (n) => Math.round(n * 100) / 100;
const body = kept.map((e) => e.line.replaceAll('#000000', 'currentColor')).join('\n');
const out = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Bars 1 to 4 of "Ode to Joy" (Beethoven, public domain), as engraved by the app (MuseScore Studio 4.7.6 in WebAssembly) and exported to SVG by its File > Export. Cut from engraving.svg by landing/scripts/proof/derive-engraving.mjs. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(x0)} ${r(y0)} ${r(x1 - x0)} ${r(y1 - y0)}" fill="currentColor">
${body}
</svg>
`;
writeFileSync(`${dir}engraving-system.svg`, out);
console.log(`engraving-system.svg: ${kept.length} of ${elements.length} shapes, ${Math.round(x1 - x0)} x ${Math.round(y1 - y0)} units, ${out.length} bytes`);
