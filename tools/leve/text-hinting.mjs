// Item L2u: why a text's frame in the web prototype is 0 to 3 units (1/1200 inch) off the desktop app's. Qt measures
// text with its FreeType engine in both, at 1200 dpi, but with another hint style by default (QFontEngineFT's
// ftInitialDefaultHintStyle): full hinting on Windows, whose advances are whole pixels, and none elsewhere (the web),
// whose advances keep their 1/64 pixels. This works out each framed staff text of a score in Edwin both ways,
// outside the engine (HarfBuzz from leve_hb for the glyphs, advances, kerning and outlines; the box as
// levefontprovider.cpp's textBox and Qt's QFontEngine::tightBoundingBox make it), and puts the frames of the SVGs
// given beside them.
//   node tools/leve/text-hinting.mjs [tests/fixtures/text-fonts/edwin-frames.mscx] [label=page.svg ...]
// The SVGs are page 1 of that score: the app's (`MuseScore4.exe -o x.svg`), the prototype's, the light version's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cacheDir } from './engine.mjs';
import { HarfBuzz } from '../../leve/src/hb.ts';

const args = process.argv.slice(2);
const scorePath = args.find((a) => !a.includes('=')) ?? 'tests/fixtures/text-fonts/edwin-frames.mscx';
const svgs = args.filter((a) => a.includes('=')).map((a) => a.split('='));

const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const fonts = {};
const fontOf = (style) => (fonts[style] ??= hb.open(readFileSync(join(cacheDir, 'res/fonts/edwin', `Edwin-${style}.otf`))));

// The score's staff texts, in order: the text, Edwin's style and the size in points
const score = readFileSync(scorePath, 'utf8');
const spatium = Number(/<spatium>([0-9.]+)</.exec(score)?.[1] ?? 1.74978);
const texts = [...score.matchAll(/<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map(([, xml]) => {
  const size = Number(/<font size="([0-9.]+)"\/>/.exec(xml)?.[1] ?? 10);
  const style = xml.startsWith('<b>') ? 'Bold' : xml.startsWith('<i>') ? 'Italic' : 'Roman';
  return { text: xml.replace(/<[^>]*>/g, ''), style, size };
});

// The frame's padding and half its line on each side (TextBase::layoutFrame, staff text: 0.2 and 0.1 spaces)
const PAD = 2 * (0.2 + 0.05) * (spatium / 25.4) * 1200;
const fxRound = (v) => Math.floor((v + 32) / 64) * 64;
const fxCeil = (v) => Math.ceil(v / 64) * 64;

//! QFontMetricsF::tightBoundingRect's width, in pixels at 1200 dpi (units), with full hinting or with none
function tightWidth({ text, style, size }, full) {
  const font = fontOf(style);
  const upem = font.info.unitsPerEm ?? 1000;
  const px = Math.round(Math.floor(((size * 1200) / 72) * 100 + 0.5) / 100); // QFontDatabasePrivate::load
  const to26 = (u) => Math.round((u * px * 64) / upem);
  const glyphs = font.shape(text);
  const own = font.advances(glyphs.map((g) => g.id));
  let xoff = 0;
  let left = Infinity;
  let right = -Infinity;
  glyphs.forEach((g, i) => {
    // QFontEngineFT::recalcAdvances: the glyph's advance in whole pixels with full hinting, else linearHoriAdvance
    // (16.16, >> 10); then HarfBuzz's kerning, rounded to a pixel with full hinting (shapeTextWithHarfbuzzNG)
    const base = full ? fxRound(to26(own[i])) : Math.floor((own[i] * px * 65536) / upem / 1024);
    let advance = base + to26(g.advance - own[i]);
    let dx = to26(g.dx);
    if (full) {
      advance = fxRound(advance);
      dx = fxRound(dx);
    }
    if (advance === 0) return;
    // The glyph's box: FreeType's control box of the unhinted outline (above 64 pixels Qt never hints the outline)
    const o = font.outline(g.id);
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < o.length; ) {
      const op = o[k++];
      const points = op === 0 || op === 1 ? 1 : op === 2 ? 2 : op === 3 ? 3 : 0;
      for (let p = 0; p < points; p++, k += 2) {
        lo = Math.min(lo, o[k]);
        hi = Math.max(hi, o[k]);
      }
    }
    if (lo === Infinity) lo = hi = 0;
    const l = Math.floor(to26(lo) / 64);
    const r = Math.ceil(to26(hi) / 64);
    const x = xoff + dx + l * 64;
    left = Math.min(left, x);
    right = Math.max(right, fxCeil(x) + (r - l) * 64);
    xoff += advance;
  });
  return (right - left) / 64;
}

// Each SVG's staff text frames, in the score's order (by line, then left to right)
function frames(file) {
  const svg = readFileSync(file, 'utf8');
  const found = [];
  const re = /<path class="StaffText"[^>]*fill-rule="evenodd" d="M([-0-9.]+),([-0-9.]+) L([-0-9.]+),[-0-9.]+ L[-0-9.]+,([-0-9.]+)/g;
  for (const m of svg.matchAll(re)) {
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    found.push({ x: x1, bottom: y2, width: x2 - x1 });
  }
  found.sort((a, b) => a.bottom - b.bottom);
  let line = 0;
  found.forEach((f, i) => {
    if (i > 0 && f.bottom - found[i - 1].bottom > 500) line += 1;
    f.line = line;
  });
  return found.sort((a, b) => a.line - b.line || a.x - b.x).map((f) => f.width);
}

const columns = svgs.map(([label, file]) => [label, frames(file)]);
console.log(['text', 'full hinting', 'no hinting', ...columns.map(([label]) => label)].join('\t'));
texts.forEach((t, i) => {
  const scripts = new Set([...t.text].map((c) => (/\p{Script=Greek}/u.test(c) ? 'Greek' : /\p{Script=Cyrillic}/u.test(c) ? 'Cyrillic' : /\p{Script=Latin}/u.test(c) ? 'Latin' : '')).filter(Boolean));
  const note = scripts.size > 1 ? ' (two scripts: Qt joins the items\' boxes, item L2u2)' : '';
  const row = [t.text + note, (tightWidth(t, true) + PAD).toFixed(2), (tightWidth(t, false) + PAD).toFixed(2)];
  for (const [, widths] of columns) row.push(widths[i] === undefined ? '-' : widths[i].toFixed(2));
  console.log(row.join('\t'));
});
