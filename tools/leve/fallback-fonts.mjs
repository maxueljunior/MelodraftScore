// The fonts the web prototype falls back to for a character the text's font has not got (item L2d of docs/LEVE.md),
// and what the engine needs to know of them without reading them: res/fonts/fallback.txt.
//   node tools/leve/fallback-fonts.mjs [res dir]
//
// The prototype (MuseScore in WebAssembly, with Qt 6.10.2) draws a text with Qt's font merging: a character the font
// lacks comes from the first font of a list that has it (QFontEngineMulti::stringToCMap). The list is every family of
// Qt's font database that supports the writing system of the text's script, in the database's order (by name, case
// apart), the families with the text's style (upright or italic) first (QPlatformFontDatabase::fallbacksForFamily),
// and then "DejaVu Sans" when it was left out (QWasmFontDatabase::fallbacksForFamily). A Latin or Common text takes
// every family. Qt's database there has the fonts MuseScore registers (FontsDatabase::addFont with
// MUSE_MODULE_DRAW_USE_QTFONTMETRICS, EngravingFont::ensureLoad), the icon font of the interface (UiModule), the video
// title's font (VideoExportModule) and Qt's own two (QWasmFontDatabase::populateFontDatabase): FACES below.
//
// One line per font file, in the order Qt registers them (the order of a family's styles), tab-separated:
// its path in res/; its family as FreeType names it (Qt's family); "b" and "i" when FreeType finds it bold and italic;
// its weight (OS/2 usWeightClass, as Qt takes it); the writing systems Qt finds in its OS/2 table
// (QPlatformFontDatabase::writingSystemsFromTrueTypeBits) as a hexadecimal mask by QFontDatabase's order; the scripts of
// its GSUB table, comma-separated (QFontEngine::supportsScript); and the characters it has a glyph for (the character map
// HarfBuzz picks, hb-ot-cmap-table.hh find_best_subtable), each range in hexadecimal as how far it starts after the one
// before and how many more characters it has ("0+7e 21" is 0-7e and a0), as coverage.txt of the cut fonts (item L2t).
// The engine reads it the first time a text has a character its font has not got (levefontprovider.cpp), and the
// guess (leve_wanted_files) for a text with a character beyond Latin Extended-B; so the page downloads it with what
// every score reads (leve/src/engine.worker.ts, OPEN_FILES). tools/leve/setup.sh writes it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The fonts of the prototype's font database, by their path in res/, in the order Qt registers them: Qt's own first
 *  (QWasmFontDatabase::populateFontDatabase, at start), then the engraving module's (EngravingModule::onInit), the
 *  interface's icons (UiModule::onInit) and the video's title (VideoExportModule::onInit). Petaluma Script is in
 *  MuseScore's resources but not registered. */
export const FACES = [
  'fonts/dejavu/DejaVuSansMono.ttf',
  'fonts/dejavu/DejaVuSans.ttf',
  'fonts/edwin/Edwin-Roman.otf',
  'fonts/edwin/Edwin-Italic.otf',
  'fonts/edwin/Edwin-Bold.otf',
  'fonts/edwin/Edwin-BdIta.otf',
  'fonts/bravura/Bravura.otf',
  'fonts/bravura/BravuraText.otf',
  'fonts/leland/Leland.otf',
  'fonts/leland/LelandText.otf',
  'fonts/mscore/MScore.otf',
  'fonts/mscore/MScoreText.otf',
  'fonts/gootville/Gootville.otf',
  'fonts/gootville/GootvilleText.otf',
  'fonts/musejazz/MuseJazz.otf',
  'fonts/musejazz/MuseJazzText.otf',
  'fonts/petaluma/Petaluma.otf',
  'fonts/petaluma/PetalumaText.otf',
  'fonts/finalemaestro/FinaleMaestro.otf',
  'fonts/finalemaestro/FinaleMaestroText.otf',
  'fonts/finalebroadway/FinaleBroadway.otf',
  'fonts/finalebroadway/FinaleBroadwayText.otf',
  'fonts/FreeSerif.ttf',
  'fonts/FreeSerifBold.ttf',
  'fonts/FreeSerifItalic.ttf',
  'fonts/FreeSerifBoldItalic.ttf',
  'fonts/FreeSans.ttf',
  'fonts/mscoreTab.ttf',
  'fonts/mscore-BC.ttf',
  'fonts/campania/Campania.otf',
  'fonts/musescoreicon/MusescoreIcon.ttf',
  'fonts/musesans/MuseSans-Medium.ttf',
];

/** A font file's table directory. */
function tablesOf(v) {
  const tables = new Map();
  for (let i = 0; i < v.getUint16(4); i += 1) {
    const r = 12 + 16 * i;
    const tag = String.fromCharCode(v.getUint8(r), v.getUint8(r + 1), v.getUint8(r + 2), v.getUint8(r + 3));
    tables.set(tag, { offset: v.getUint32(r + 8), length: v.getUint32(r + 12) });
  }
  return tables;
}

/** A name of the name table, as FreeType reads it for the family (tt_face_get_name): a Windows Unicode English name
 *  first, then any Windows Unicode one, then an Apple Roman English one. */
function nameOf(v, table, id) {
  const at = table.offset;
  const count = v.getUint16(at + 2);
  const strings = at + v.getUint16(at + 4);
  const found = [];
  for (let i = 0; i < count; i += 1) {
    const r = at + 6 + 12 * i;
    const [platform, encoding, language, nameId, length, offset] = [0, 2, 4, 6, 8, 10].map((k) => v.getUint16(r + k));
    if (nameId !== id) continue;
    let text = '';
    if (platform === 3 && (encoding === 1 || encoding === 10)) {
      for (let k = 0; k < length; k += 2) text += String.fromCharCode(v.getUint16(strings + offset + k));
      found.push({ rank: language === 0x409 ? 0 : 1, text });
    } else if (platform === 1 && encoding === 0) {
      for (let k = 0; k < length; k += 1) text += String.fromCharCode(v.getUint8(strings + offset + k));
      found.push({ rank: language === 0 ? 2 : 3, text });
    }
  }
  found.sort((a, b) => a.rank - b.rank);
  return found[0]?.text;
}

// QPlatformFontDatabase::writingSystemsFromTrueTypeBits: each writing system's Unicode range bit (126: none), by
// QFontDatabase::WritingSystem's order (Any, Latin, Greek, … Nko).
const REQUIRED_BITS = [127, 0, 7, 9, 10, 11, 13, 71, 72, 15, 16, 17, 18, 19, 20, 21, 22, 23, 73, 24, 25, 70, 74, 26, 80, 126, 126, 126, 56, 0, 126, 78, 79, 14];
const WS = { Latin: 1, Greek: 2, Cyrillic: 3, Hebrew: 5, Arabic: 6, Thai: 19, SimplifiedChinese: 25, TraditionalChinese: 26, Japanese: 27, Korean: 28, Vietnamese: 29, Symbol: 30 };

/** The writing systems Qt finds in an OS/2 table, as a mask (bit n: QFontDatabase::WritingSystem n). */
export function writingSystems(unicodeRange, codePageRange) {
  let mask = 0n;
  let hasScript = false;
  const set = (ws) => {
    mask |= 1n << BigInt(ws);
    hasScript = true;
  };
  const bit = (n) => n !== 126 && n !== 127 && ((unicodeRange[n >> 5] >>> (n & 31)) & 1) === 1;
  for (let ws = 0; ws < REQUIRED_BITS.length; ws += 1) if (bit(REQUIRED_BITS[ws])) set(ws);
  const cp = codePageRange[0];
  const on = (n) => ((cp >>> n) & 1) === 1;
  if (on(0) || on(1) || on(4) || on(7)) set(WS.Latin);
  if (on(2)) set(WS.Cyrillic);
  if (on(3)) set(WS.Greek);
  if (on(5)) set(WS.Hebrew);
  if (on(6)) set(WS.Arabic);
  if (on(16)) set(WS.Thai);
  if (on(8)) set(WS.Vietnamese);
  if (on(18)) set(WS.SimplifiedChinese);
  if (on(20)) set(WS.TraditionalChinese);
  if (on(17)) set(WS.Japanese);
  if (on(19) || on(21)) set(WS.Korean);
  if (on(31)) {
    mask = 0n;
    hasScript = false;
  }
  if (!hasScript) mask |= 1n << BigInt(WS.Symbol);
  return mask;
}

/** The characters → glyphs of the subtable HarfBuzz reads (hb-ot-cmap-table.hh, find_best_subtable): (3,10), (0,6),
 *  (0,4), (3,1), (0,3), (0,2), (0,1), (0,0), and else the symbol one (3,0). Only the characters with a glyph. */
function cmapOf(v, table) {
  const at = table.offset;
  const subtables = new Map();
  for (let i = 0; i < v.getUint16(at + 2); i += 1) {
    const key = `${v.getUint16(at + 4 + 8 * i)},${v.getUint16(at + 6 + 8 * i)}`;
    if (!subtables.has(key)) subtables.set(key, at + v.getUint32(at + 8 + 8 * i));
  }
  const best = ['3,10', '0,6', '0,4', '3,1', '0,3', '0,2', '0,1', '0,0', '3,0'].find((k) => subtables.has(k));
  if (!best) return { chars: [], symbol: false };
  const t = subtables.get(best);
  const chars = [];
  const format = v.getUint16(t);
  if (format === 4) {
    const segments = v.getUint16(t + 6) / 2;
    for (let s = 0; s < segments; s += 1) {
      const end = v.getUint16(t + 14 + 2 * s);
      const start = v.getUint16(t + 16 + 2 * segments + 2 * s);
      const delta = v.getInt16(t + 16 + 4 * segments + 2 * s);
      const rangeAt = t + 16 + 6 * segments + 2 * s;
      const rangeOffset = v.getUint16(rangeAt);
      for (let u = start; u <= end && u !== 0xffff; u += 1) {
        let g;
        if (rangeOffset === 0) g = (u + delta) & 0xffff;
        else {
          g = v.getUint16(rangeAt + rangeOffset + 2 * (u - start));
          if (g) g = (g + delta) & 0xffff;
        }
        if (g) chars.push(u);
      }
    }
  } else if (format === 12 || format === 13) {
    for (let s = 0; s < v.getUint32(t + 12); s += 1) {
      const first = v.getUint32(t + 16 + 12 * s);
      const last = v.getUint32(t + 20 + 12 * s);
      const glyph = v.getUint32(t + 24 + 12 * s);
      for (let u = first; u <= last; u += 1) if ((format === 12 ? glyph + u - first : glyph) !== 0) chars.push(u);
    }
  } else if (format === 0) {
    for (let u = 0; u < 256; u += 1) if (v.getUint8(t + 6 + u)) chars.push(u);
  } else {
    throw new Error(`cmap format ${format} not read`);
  }
  return { chars: [...new Set(chars)].sort((a, b) => a - b), symbol: best === '3,0' };
}

/** The scripts of a GSUB table's script list, which QFontEngine::supportsScript looks in (by HarfBuzz). */
function gsubScripts(v, table) {
  if (!table) return [];
  const list = table.offset + v.getUint16(table.offset + 4);
  const tags = [];
  for (let i = 0; i < v.getUint16(list); i += 1) {
    const r = list + 2 + 6 * i;
    tags.push(String.fromCharCode(v.getUint8(r), v.getUint8(r + 1), v.getUint8(r + 2), v.getUint8(r + 3)));
  }
  return tags;
}

/** What Qt and the engine need of one font file. */
export function factsOf(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = tablesOf(v);
  const name = tables.get('name');
  // FreeType's family_name: the typographic family (name 16) when there is one, else the family (name 1)
  const family = (name && (nameOf(v, name, 16) ?? nameOf(v, name, 1))) ?? '';
  const os2 = tables.get('OS/2');
  let italic = false;
  let bold = false;
  let weight = 400;
  let mask = 0n;
  const { chars, symbol } = cmapOf(v, tables.get('cmap'));
  if (os2 && v.getUint16(os2.offset) !== 0xffff) {
    // FreeType's style flags (sfnt_load_face) and Qt's weight (QFreeTypeFontDatabase::addTTFile: usWeightClass)
    const o = os2.offset;
    const version = v.getUint16(o);
    const fsSelection = v.getUint16(o + 62);
    italic = (fsSelection & (1 | 512)) !== 0;
    bold = (fsSelection & 32) !== 0;
    weight = v.getUint16(o + 4) || (bold ? 700 : 400);
    const unicodeRange = [42, 46, 50, 54].map((k) => v.getUint32(o + k));
    const codePageRange = version >= 1 ? [78, 82].map((k) => v.getUint32(o + k)) : [0, 0];
    mask = writingSystems(unicodeRange, codePageRange);
  } else {
    const macStyle = v.getUint16(tables.get('head').offset + 44);
    bold = (macStyle & 1) !== 0;
    italic = (macStyle & 2) !== 0;
    weight = bold ? 700 : 400;
    if (symbol) mask = 1n << BigInt(WS.Symbol);
  }
  return { family, bold, italic, weight, mask, scripts: gsubScripts(v, tables.get('GSUB')), chars };
}

/** Ranges as coverage.txt writes them: each as how far it starts after the one before and how many more it has. */
export function rangesText(chars) {
  const parts = [];
  let after = 0;
  for (let i = 0; i < chars.length; ) {
    let j = i;
    while (j + 1 < chars.length && chars[j + 1] === chars[j] + 1) j += 1;
    const gap = (chars[i] - after).toString(16);
    parts.push(j > i ? `${gap}+${(chars[j] - chars[i]).toString(16)}` : gap);
    after = chars[j] + 1;
    i = j + 1;
  }
  return parts.join(' ');
}

if (process.argv[1]?.endsWith('fallback-fonts.mjs')) {
  const res = process.argv[2] ?? join(import.meta.dirname, '../../.cache/leve/res');
  const lines = [];
  for (const path of FACES) {
    const file = join(res, path);
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    const f = factsOf(new Uint8Array(readFileSync(file)));
    const style = `${f.bold ? 'b' : ''}${f.italic ? 'i' : ''}`;
    lines.push([path, f.family, style, f.weight, f.mask.toString(16), f.scripts.join(','), rangesText(f.chars)].join('\t'));
  }
  const out = join(res, 'fonts/fallback.txt');
  writeFileSync(out, `${lines.join('\n')}\n`);
  console.log(`${out}: ${lines.length} fonts, ${(lines.join('\n').length / 1024).toFixed(1)} KB`);
}
