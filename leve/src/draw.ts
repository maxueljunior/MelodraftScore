// Draws one page of the engine's draw commands on a canvas.
// The format is MuseScore's own "draw data" (src/framework/draw/utils/drawdatajson.cpp):
// a tree of items, each with batches of paths, polygons and texts that share a numbered state
// (pen, brush, font, transform). Coordinates are multiplied by 1000 and are in units of 1/360 inch.
//
// This file is also imported by the Node tools in tools/leve/ (Node strips the types), so it only uses
// TypeScript that can be erased: no enums, no namespaces, no imports (but types, and svgLayer.ts's tiles and
// svgFilter.ts's filters, downloaded only for an SVG image with a pattern or a filter).
import type { PatternTileAt } from './svgLayer.ts';
import type { FilterAt } from './svgFilter.ts';

export const CANVAS_DPI = 360;
const UNIT = 1 / 1000;
const PX_PER_POINT = CANVAS_DPI / 72;
/** What Qt hides in a text (QTextEngine's applyVisibilityRules) and the engine measures as nothing (item L4n): line
 *  feed, form feed, carriage return, line and paragraph separators, soft hyphen. The canvas would draw a space. */
export const HIDDEN_BY_QT = /[\n\f\r\u2028\u2029\u00ad]/g;
const HIDDEN_CHARACTER = /^[\n\f\r\u2028\u2029\u00ad]$/;
/** What the canvas leaves out of a text: HIDDEN_BY_QT's characters and the emoji variation selector, U+FE0F (item
 *  L2u4). With it the browser draws the character before from its color emoji font ("\u2600\ufe0f", "1\ufe0f\u20e3"), wider than the
 *  engine measures; Qt (the web prototype) and the engine shape it with the text's own font, where it is a glyph of
 *  no width (HarfBuzz, with a font that has no variant for it), as the PDF and the SVG draw it. */
const HIDDEN_ON_CANVAS = /[\n\f\r\u2028\u2029\u00ad\ufe0f]/g;
const shownOnCanvas = (text: string): string => text.replace(HIDDEN_ON_CANVAS, '');

/** The glyphs of a shaped text that Qt draws, for the PDF and the SVG (item L6p). Qt shapes the whole text and then
 *  hides the first glyph of each cluster that starts with one of HIDDEN_BY_QT's characters (QTextEngine's
 *  shapeTextWithHarfbuzzNG, dontPrint): it is not drawn and does not move the pen (QFontEngine::getGlyphPositions).
 *  The engine measures it the same way (levefontprovider.cpp). `cluster` is the UTF-16 index in `text`. */
export function shownGlyphs<G extends { cluster: number }>(text: string, glyphs: G[]): G[] {
  let last = -1;
  return glyphs.filter((g) => {
    if (g.cluster === last) return true;
    last = g.cluster;
    return !HIDDEN_CHARACTER.test(text.charAt(g.cluster));
  });
}

/** Item L2k2: Segoe UI's kerning for Selawik, the engine's font for Segoe UI (item L2k), which has Segoe UI's advances
 *  and no kerning: a table of numbers made from Segoe UI (tools/leve/segoe-kerning.mjs), next to Selawik's files. The
 *  engine reads it with a file of Selawik and kerns the texts it measures (levefontprovider.cpp's kernAsSegoe); the page
 *  draws them with the same file's pairs. Its values are in Selawik's and Segoe UI's units of the em. */
export const SEGOE_KERNING_FILE = 'fonts/selawik/segoe-kerning.txt';
export const SEGOE_UPEM = 2048;

/** The table of Segoe UI's kerning a font file reads with it (a file of Selawik), or null. */
export const segoeKerningFileOf = (file: string): string | null => (/^fonts\/selawik\/[^/]+\.ttf$/.test(file) ? SEGOE_KERNING_FILE : null);

/** Item L2f: the whole font of a copy cut to some characters (tools/leve/text-subsets.mjs, the engine's cutCopyOf: a
 *  "cut" folder next to the font, "fonts/cut/FreeSerif.ttf" → "fonts/FreeSerif.ttf"; item L10m3, also
 *  "fonts/musescoreicon/cut/MusescoreIcon.ttf"); the file itself when it is not such a copy. */
export const wholeFontOf = (file: string): string => file.replace(/\/cut\/([^/|]+)$/, '/$1');

/** Item L2k5: what segoePairs puts before a character Selawik has not nor composes, as the key of its advance in Segoe
 *  UI (a pair's key is two characters from U+0020, a composed character's one). */
const SEGOE_OTHER = '\u0000';

/** Item L2k5: Segoe UI's advance of a character Selawik has not nor composes ("ĸ", "ơ", "ạ"), in units of the em, from
 *  segoePairs's pairs; undefined for any other. */
export const segoeAdvance = (pairs: Map<string, number> | null | undefined, ch: string): number | undefined => pairs?.get(SEGOE_OTHER + ch);

/** Item L2k7: what segoePairs puts before a character whose drawing it has the parts of (segoeParts), as the key of
 *  their first number, and after it "\u0000" and each other number's place. */
const SEGOE_PLACE = '\u0001';

/** Item L2k7: a part of Selawik's drawing of a character Segoe UI has (a glyph HarfBuzz shapes it in, or a component
 *  of one: the hook of "ľ", the circumflex of "ô" in "ố"): its glyph of Selawik and where it is drawn from the
 *  character's start, in units of the em, where Segoe UI's glyph has that ink (tools/leve/segoe-kerning.mjs). */
export interface SegoePart {
  id: number;
  x: number;
  y: number;
  /** Item L2k14: the font file whose glyph `id` is, when not Selawik's ("fonts/dejavu/DejaVuSans.ttf": the hook above
   *  of "ả", which no glyph of Selawik draws). */
  file?: string;
  /** Item L2k17: the scale of its glyph's points, [a, b, c, d]: each point x, y at a x + c y, b x + d y before it is
   *  moved to `x`, `y` (turned, mirrored or scaled: "ǝ" a turned "e", "Ǝ" a mirrored "E", "ª" a smaller "a", the "/" of
   *  "Ⱥ" Selawik's mirrored "\"); none for no scale. */
  m?: [number, number, number, number];
}

/** Item L2k17: in segoePairs's numbers, what is added to a part's glyph when four numbers after its place are its scale
 *  (SegoePart's `m`). */
const SEGOE_PART_SCALED = 1 << 24;

/** Item L2k17: a part's scale (SegoePart's `m`) on a glyph's outline in font units (hb.ts's or trueTypeOutlines's
 *  commands, whose numbers after each command are points): a new outline. */
export function scaledOutline<T>(outline: ArrayLike<number>, m: [number, number, number, number], make: (values: number[]) => T): T {
  const out: number[] = [];
  for (let i = 0; i < outline.length; ) {
    const op = outline[i++];
    out.push(op);
    const n = [2, 2, 4, 6, 0][op] ?? 0;
    for (let k = 0; k < n; k += 2) {
      const [x, y] = [outline[i + k], outline[i + k + 1]];
      out.push(m[0] * x + m[2] * y, m[1] * x + m[3] * y);
    }
    i += n;
  }
  // (item L2k19: a mirrored part, its contours turned back to their own direction: in a path of the text's glyphs filled
  // nonzero, as the SVG and the printing draw it, a mirrored stroke over the letter would cancel its ink)
  return make(m[0] * m[3] - m[1] * m[2] < 0 ? reversedContours(out) : out);
}

/** Item L2k19: an outline (scaledOutline's commands) with each contour drawn the other way, from the same point. */
export function reversedContours(outline: number[]): number[] {
  const out: number[] = [];
  let start: [number, number] | null = null;
  let segments: { op: number; points: number[] }[] = [];
  const flush = (close: boolean) => {
    if (!start) return;
    // each segment [from, controls, to] becomes [to, controls reversed, from]; the contour then starts at its last point
    const froms: [number, number][] = [];
    let at = start;
    for (const s of segments) {
      froms.push(at);
      at = [s.points[s.points.length - 2], s.points[s.points.length - 1]];
    }
    out.push(0, at[0], at[1]);
    for (let k = segments.length - 1; k >= 0; k -= 1) {
      const p = segments[k].points;
      const controls: number[] = [];
      for (let j = p.length - 4; j >= 0; j -= 2) controls.push(p[j], p[j + 1]);
      out.push(segments[k].op, ...controls, froms[k][0], froms[k][1]);
    }
    if (close) out.push(4);
    start = null;
    segments = [];
  };
  for (let i = 0; i < outline.length; ) {
    const op = outline[i++];
    const n = [2, 2, 4, 6, 0][op] ?? 0;
    const points = Array.from({ length: n }, (_, k) => outline[i + k]);
    i += n;
    if (op === 0) {
      flush(false);
      start = [points[0], points[1]];
    } else if (op === 4) flush(true);
    else segments.push({ op, points });
  }
  flush(false);
  return out;
}

/** Item L2k30: the files of Noto Sans, Inter and Fira Sans, regular, bold and light, cut to a script ("GreekCyrillic",
 *  "IPA" or "Signs": segoe-kerning.mjs's SCRIPT_CUTS), by their letters in that order. */
function segoeScriptCuts(script: string, letters: string): Record<string, string> {
  const files = ['NotoSans', 'Inter', 'FiraSans'].flatMap((family) => ['Regular', 'Bold', 'Light'].map((weight) => `fonts/segoe-parts/${family}-${script}-${weight}.ttf`));
  return Object.fromEntries([...letters].map((letter, k) => [letter, files[k]]));
}

/** Item L2k14: the files a part can be a glyph of besides Selawik, by the letter before its glyph in a "place" line
 *  ("d706"): DejaVu Sans, the font the engine draws those characters with (fonts/fallback.txt). In segoePairs's
 *  numbers, a part's glyph plus 65536 times the file's place here (from 1). Item L2k18: and the free fonts whose one
 *  glyph draws a character no piece of Selawik draws nearer ("Ʒ", "ĸ", "Ỽ"), each cut to those glyphs (segoe-kerning.mjs's
 *  PART_FONTS): Noto Sans and Inter, regular, bold and light; the engine knows them not, and the page downloads one
 *  only for a text with such a character (segoePartFilesOf). Item L2k20: and Fira Sans, regular, bold and light ("ẞ",
 *  "Ƽ"; a glyph of these files also scaled to Segoe UI's box, or a composite's glyphs each placed on its own). Item
 *  L2k25: and DejaVu Sans cut to the glyphs of the characters the engine draws in another font ("♯" from Bravura, "ﬅ"
 *  from Bravura Text, in a Latin text), downloaded as those files: "d" draws only where the page has the whole file.
 *  Item L2k26: and Noto Sans Armenian and Noto Sans Georgian, regular, bold and light, for those scripts. Item L2k30:
 *  and Noto Sans, Inter and Fira Sans each cut apart by the script of the characters their glyphs draw (segoeScriptCuts),
 *  so that a Greek text does not download the IPA's: the Latin blocks', "♯" and the ligatures' keep "n" to "h". */
const SEGOE_PART_FILES: Record<string, string> = {
  d: 'fonts/dejavu/DejaVuSans.ttf',
  n: 'fonts/segoe-parts/NotoSans-Regular.ttf',
  b: 'fonts/segoe-parts/NotoSans-Bold.ttf',
  l: 'fonts/segoe-parts/NotoSans-Light.ttf',
  i: 'fonts/segoe-parts/Inter-Regular.ttf',
  j: 'fonts/segoe-parts/Inter-Bold.ttf',
  k: 'fonts/segoe-parts/Inter-Light.ttf',
  f: 'fonts/segoe-parts/FiraSans-Regular.ttf',
  g: 'fonts/segoe-parts/FiraSans-Bold.ttf',
  h: 'fonts/segoe-parts/FiraSans-Light.ttf',
  e: 'fonts/segoe-parts/DejaVuSans.ttf',
  a: 'fonts/segoe-parts/NotoSansArmenian-Regular.ttf',
  c: 'fonts/segoe-parts/NotoSansArmenian-Bold.ttf',
  m: 'fonts/segoe-parts/NotoSansArmenian-Light.ttf',
  o: 'fonts/segoe-parts/NotoSansGeorgian-Regular.ttf',
  p: 'fonts/segoe-parts/NotoSansGeorgian-Bold.ttf',
  q: 'fonts/segoe-parts/NotoSansGeorgian-Light.ttf',
  ...segoeScriptCuts('GreekCyrillic', 'NBLIJKFGH'),
  ...segoeScriptCuts('IPA', 'rstuvwxyz'),
  ...segoeScriptCuts('Signs', 'RSTUVWXYZ'),
  // (item L2k31: Noto Sans Symbols, regular, bold and light, and Noto Sans Symbols 2, for the three: "ↇ", "♣")
  A: 'fonts/segoe-parts/NotoSansSymbols-Regular.ttf',
  C: 'fonts/segoe-parts/NotoSansSymbols-Bold.ttf',
  D: 'fonts/segoe-parts/NotoSansSymbols-Light.ttf',
  E: 'fonts/segoe-parts/NotoSansSymbols2-Regular.ttf',
  // (item L2k32: Noto Sans Coptic, for the three: the light "Ϣ", "Ϫ")
  O: 'fonts/segoe-parts/NotoSansCoptic-Regular.ttf',
};
const SEGOE_PART_LETTERS = Object.keys(SEGOE_PART_FILES);

/** Item L2k18: a file of SEGOE_PART_FILES the engine knows not (all but DejaVu Sans), as leve_font_file would give it:
 *  itself, bold when it is the bold one; null for any other family. */
export function segoePartFace(family: string): FaceFile | null {
  if (!family.startsWith('fonts/segoe-parts/') || !Object.values(SEGOE_PART_FILES).includes(family)) return null;
  return { file: family, bold: family.endsWith('-Bold.ttf'), italic: false };
}

/** Item L2k18: from the table's pairs of a file of Selawik (segoePairs), each character the engine measures as Segoe
 *  UI's glyph whose parts are glyphs of a file the engine knows not (segoePartFace), with those files: a small map the
 *  engine worker keeps in place of the pairs. */
export function segoePartFilesByChar(pairs: Map<string, number> | null | undefined): Map<string, string[]> {
  const byChar = new Map<string, string[]>();
  for (const key of pairs?.keys() ?? []) {
    if (key[0] !== SEGOE_PLACE || key.length !== 1 + (key.codePointAt(1)! > 0xffff ? 2 : 1)) continue;
    const ch = key.slice(1);
    if (segoeAdvance(pairs, ch) === undefined) continue;
    const files = [...new Set(segoeParts(pairs, ch)!.parts.flatMap((p) => (p.file && segoePartFace(p.file) ? [p.file] : [])))];
    if (files.length) byChar.set(ch, files);
  }
  return byChar;
}

/** Item L2k18: the files of other fonts the engine knows not that the parts of a page's texts' characters are glyphs
 *  of, with `byCharOf` (segoePartFilesByChar) of a text's own font, none for a font that is not Selawik: what the page
 *  downloads with the page's fonts, only for a text with such a character. */
export function segoePartFilesOfPage(page: DrawPage, byCharOf: (font: DrawFont) => Map<string, string[]> | null): string[] {
  const files = new Set<string>();
  const walk = (item: DrawItem) => {
    for (const d of item.datas ?? []) {
      const state = page.states[d.state];
      for (const text of d.texts ?? []) {
        // (only a text with a character of the Latin blocks, the only ones drawn so; item L2k11: or in Greek or Cyrillic,
        // or "♯" or a Latin ligature; item L2k26: or any other character from "ª" on, as Armenian, Georgian, IPA and the
        // signs are drawn so too)
        if (!state || !/[^\u0000-©]/u.test(text.text)) continue;
        const byChar = byCharOf(state.font);
        if (byChar?.size) for (const ch of text.text) for (const file of byChar.get(ch) ?? []) files.add(file);
      }
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  return [...files];
}

/** Item L2k7: the parts of Selawik's drawing of `ch`, moved where Segoe UI's glyph has their ink, and the glyphs HarfBuzz
 *  shapes it in alone (`ids`), from segoePairs's pairs; undefined for a character whose drawing is not moved. */
export function segoeParts(pairs: Map<string, number> | null | undefined, ch: string): { ids: number[]; parts: SegoePart[] } | undefined {
  const key = SEGOE_PLACE + ch;
  const count = pairs?.get(key);
  if (count === undefined) return undefined;
  const at = (k: number) => pairs!.get(`${key}\u0000${k}`) ?? 0;
  const ids = Array.from({ length: count }, (_, k) => at(1 + k));
  let next = 2 + count;
  const parts = Array.from({ length: at(1 + count) }, (): SegoePart => {
    const glyph = at(next);
    const part: SegoePart = { id: glyph % 65536, x: at(next + 1), y: at(next + 2) };
    next += 3;
    // (item L2k14: a glyph of another file)
    const place = Math.floor((glyph % SEGOE_PART_SCALED) / 65536);
    const file = place ? SEGOE_PART_FILES[SEGOE_PART_LETTERS[place - 1]] : undefined;
    if (file) part.file = file;
    // (item L2k17: with its scale)
    if (glyph >= SEGOE_PART_SCALED) {
      part.m = [at(next), at(next + 1), at(next + 2), at(next + 3)];
      next += 4;
    }
    return part;
  });
  return { ids, parts };
}

/** The pairs of the file of Selawik `file` ("fonts/selawik/selawkb.ttf") in the table's text, by their two characters:
 *  its "font <file>" part, a line per right class (each character's code in hexadecimal) and a line per left class
 *  (its codes, then after ":" each right class it kerns, by its number from 0: "13=-140"), as the engine reads it.
 *  Item L2k4: and, by itself, each character Segoe UI has and Selawik composes from its base and marks whose advance in
 *  Segoe UI is not its composition's (a "char" line: its code, Segoe UI's advance and that less the composition's),
 *  with that difference ("ǎ" -8: Segoe UI's 1034, Selawik's "a" 1042); the engine measures such a character as Segoe
 *  UI's glyph (levefontprovider.cpp's hbSegoeGlyph), and the page draws Selawik's composition, moved to that advance.
 *  Item L2k6: so too the 3 characters Selawik has with another advance ("ľ" -156, and "ö" 1 and "ď" 100 in bold).
 *  Item L2k5: and each character Selawik has not nor composes ("other" line: its code and Segoe UI's advance), with that
 *  advance (segoeAdvance): the engine measures it as Segoe UI's glyph too, and the page draws it in another font.
 *  Item L2k7: and, for a "char" line's character whose drawing is moved where Segoe UI's glyph has its ink ("place"
 *  line), the glyphs HarfBuzz shapes it in and each part's glyph and place, as numbers (segoeParts). Item L2k14: a
 *  part's glyph of another file than Selawik ("d706": SEGOE_PART_FILES) as that glyph plus 65536 times the file's place.
 *  Item L2k17: a part with its scale after its place (SegoePart's `m`) plus SEGOE_PART_SCALED, the scale after it. */
export function segoePairs(table: string, file: string): Map<string, number> {
  const name = file.slice(file.lastIndexOf('/') + 1);
  const pairs = new Map<string, number>();
  const rights: string[][] = [];
  const chars = (codes: string) => codes.trim().split(/\s+/).filter(Boolean).map((c) => String.fromCodePoint(parseInt(c, 16)));
  let mine = false;
  for (const line of table.split('\n')) {
    if (line.startsWith('font ')) mine = line.slice(5).trim() === name;
    else if (mine && line.startsWith('char ')) {
      const [code, , difference] = line.slice(5).split(':')[0].trim().split(/\s+/);
      const value = Number(difference);
      if (value) pairs.set(String.fromCodePoint(parseInt(code, 16)), value);
    } else if (mine && line.startsWith('other ')) {
      const [code, advance] = line.slice(6).split(':')[0].trim().split(/\s+/);
      pairs.set(SEGOE_OTHER + String.fromCodePoint(parseInt(code, 16)), Number(advance));
    } else if (mine && line.startsWith('place ')) {
      const [head, places = ''] = line.slice(6).split(':');
      const [code, ...ids] = head.trim().split(/\s+/);
      // (item L2k14: a part's glyph of another file, "d706", as 706 plus 65536 times that file's place)
      const glyph = (id: string) => (/^\d/.test(id) ? Number(id) : Number(id.slice(1)) + 65536 * (1 + SEGOE_PART_LETTERS.indexOf(id[0])));
      // (item L2k17: a part with its scale, four numbers more, as its glyph plus SEGOE_PART_SCALED)
      const parts = places.split(';').map((p) => {
        const [id, ...at] = p.trim().split(/\s+/);
        return [glyph(id) + (at.length > 2 ? SEGOE_PART_SCALED : 0), ...at.map(Number)];
      });
      const numbers = [ids.length, ...ids.map((id) => parseInt(id, 10)), parts.length, ...parts.flat()];
      const key = SEGOE_PLACE + String.fromCodePoint(parseInt(code, 16));
      numbers.forEach((n, k) => pairs.set(k ? `${key}\u0000${k}` : key, n));
    } else if (mine && line.startsWith('right ')) rights.push(chars(line.slice(6)));
    else if (mine && line.startsWith('left ')) {
      const [codes, row = ''] = line.slice(5).split(':');
      const lefts = chars(codes);
      for (const entry of row.trim().split(/\s+/).filter(Boolean)) {
        const [j, value] = entry.split('=').map(Number);
        for (const a of lefts) for (const b of rights[j] ?? []) pairs.set(a + b, value);
      }
    }
  }
  return pairs;
}

/** Shaped glyphs of `text` (left to right, `cluster` its UTF-16 index) with Segoe UI's kerning added to `advance`, in
 *  font units, as the engine kerns them (levefontprovider.cpp's kernAsSegoe): the pair of each cluster's first character
 *  and the next cluster's, a soft hyphen between them skipped, on the last glyph of the first cluster. The glyphs as
 *  they are where none is kerned, or where they are not left to right. Item L2k8: the last with `next` (textPieces's). */
export function segoeKerned<G extends { cluster: number; advance: number }>(pairs: Map<string, number>, text: string, glyphs: G[], next = ''): G[] {
  if (glyphs.some((g, i) => i > 0 && g.cluster < glyphs[i - 1].cluster)) return glyphs;
  let kerned: G[] | null = null;
  for (let i = 0; i < glyphs.length; i += 1) {
    const g = glyphs[i];
    if ((i + 1 < glyphs.length && glyphs[i + 1].cluster === g.cluster) || text[g.cluster] === '­') continue;
    let j = i + 1;
    while (j < glyphs.length && text[glyphs[j].cluster] === '­') j += 1;
    const after = j < glyphs.length ? text.charAt(glyphs[j].cluster) : next;
    const value = after ? pairs.get(text.charAt(g.cluster) + after) : undefined;
    if (!value) continue;
    kerned ??= glyphs.slice();
    kerned[i] = { ...g, advance: g.advance + value };
  }
  return kerned ?? glyphs;
}

/** Item L2k4: shaped glyphs of `text` in Selawik (left to right, `cluster` its UTF-16 index) where each character Segoe
 *  UI has and Selawik composes with another advance (segoePairs: "ǎ" -8) has Segoe UI's, as the engine measures it:
 *  the composition's first glyph (the base, with Selawik's own advance; its marks have none) takes the difference, and
 *  its `raw` (the advance qtGlyphPlaces rounds, Segoe UI's glyph's) with it; the marks after it keep their place on it.
 *  Item L2k7: where the table moves the character's drawing where Segoe UI's glyph has its ink (segoeParts), and the
 *  cluster is that character alone in the glyphs HarfBuzz shapes it in, the cluster's glyphs are the parts instead,
 *  each at its place (the first with the advance and its `raw`, the others with none and a `raw` of 0, as a mark).
 *  The glyphs as they are where there is none, or where they are not left to right. */
export function segoeComposed<G extends { id?: number; cluster: number; advance: number; dx: number; dy?: number }>(
  pairs: Map<string, number>,
  text: string,
  glyphs: G[],
): (G & { raw?: number })[] {
  if (glyphs.some((g, i) => i > 0 && g.cluster < glyphs[i - 1].cluster)) return glyphs;
  let moved: (G & { raw?: number })[] | null = null;
  for (let i = 0; i < glyphs.length; ) {
    const g = glyphs[i];
    let j = i + 1;
    while (j < glyphs.length && glyphs[j].cluster === g.cluster) j += 1;
    const ch = text.charAt(g.cluster);
    const difference = pairs.get(ch) ?? 0;
    const placed = segoeParts(pairs, ch);
    const alone = (j < glyphs.length ? glyphs[j].cluster : text.length) === g.cluster + 1;
    if (placed && alone && placed.ids.length === j - i && placed.ids.every((id, k) => glyphs[i + k].id === id)) {
      moved ??= glyphs.slice(0, i);
      const advance = g.advance + difference;
      placed.parts.forEach((p, k) =>
        moved!.push({ ...g, id: p.id, advance: k ? 0 : advance, raw: k ? 0 : advance, dx: k ? p.x - advance : p.x, dy: p.y }),
      );
    } else if (difference) {
      moved ??= glyphs.slice(0, i);
      moved.push({ ...g, advance: g.advance + difference, raw: g.advance + difference });
      for (let k = i + 1; k < j; k += 1) moved.push({ ...glyphs[k], dx: glyphs[k].dx - difference });
    } else if (moved) {
      moved.push(...glyphs.slice(i, j));
    }
    i = j;
  }
  return moved ?? glyphs;
}

/** Item L2k2: a score's text shaped in a face of the PDF and SVG exports (hb.ts's Face: `glyphs` in font units), with
 *  Segoe UI's kerning where the face's file is Selawik standing for Segoe UI, as the engine measures it: not right to
 *  left, nor in an italic the file has not (the engine imitates it from the upright file, without kerning). Item L2k4:
 *  and with Segoe UI's advance for a character Selawik composes (segoeComposed). Item L2k8: the last kerned with `next`
 *  (textPieces's), the next piece's first. */
export function kernedAsSegoe<G extends { cluster: number; advance: number; dx: number }>(
  face: { face: FaceFile; kerning?: Map<string, number> | null },
  font: DrawFont,
  text: string,
  glyphs: G[],
  direction?: 'ltr' | 'rtl',
  next?: string,
): (G & { raw?: number })[] {
  if (direction === 'rtl' || (font.italic && !face.face.italic)) return glyphs;
  const pairs = face.kerning;
  return pairs?.size ? segoeKerned(pairs, text, segoeComposed(pairs, text, glyphs), next) : glyphs;
}

/** Item L2k5: shaped glyphs of a piece of a text in Segoe UI whose characters the engine measures as Segoe UI's glyphs
 *  and another font draws (textPieces's `segoe`: `glyphs` shaped in that font, in its units `upem`, left to right),
 *  in Segoe UI's units (SEGOE_UPEM), for qtGlyphPlaces: each cluster at Segoe UI's advance (segoeAdvance), on its
 *  first glyph, with its `raw`, the cluster's other glyphs where they were on it; and Segoe UI's kerning with the next
 *  cluster, on the cluster's last glyph, the piece's last with `next` (the next piece's first character), as the engine
 *  kerns them (kernAsSegoe). Null when the table has not a character's advance (it did not come). Item L2k9: a piece
 *  shaped in Selawik (textPieces's cut drawn as parts): where the cluster is that character alone in the glyphs the
 *  table says Selawik shapes it in (its .notdef), its parts instead (segoeParts), each at its place, the first with
 *  the advance and the others with none, as segoeComposed, the kerning on the last. Item L2k14: a part of another file
 *  with its `file` (SegoePart's), which the PDF and the SVG draw from that file. Item L2k17: and a part with a scale
 *  with its `m` (SegoePart's), which they draw so. */
export function segoeOther<G extends { id?: number; cluster: number; advance: number; dx: number; dy: number }>(
  pairs: Map<string, number> | null | undefined,
  text: string,
  next: string,
  glyphs: G[],
  upem: number,
): (G & { raw: number; parts?: number; file?: string; m?: SegoePart['m'] })[] | null {
  if (!pairs || glyphs.some((g, i) => i > 0 && g.cluster < glyphs[i - 1].cluster)) return null;
  const k = SEGOE_UPEM / upem;
  const charAt = (at: number) => String.fromCodePoint(text.codePointAt(at)!);
  const placed: (G & { raw: number; parts?: number; file?: string; m?: SegoePart['m'] })[] = [];
  for (let i = 0; i < glyphs.length; ) {
    let j = i + 1;
    while (j < glyphs.length && glyphs[j].cluster === glyphs[i].cluster) j += 1;
    const ch = charAt(glyphs[i].cluster);
    const advance = segoeAdvance(pairs, ch);
    if (advance === undefined) return null;
    const after = j < glyphs.length ? charAt(glyphs[j].cluster) : next;
    const pair = after ? (pairs.get(ch + after) ?? 0) : 0;
    const parts = segoeParts(pairs, ch);
    if (parts && k === 1 && parts.ids.length === j - i && parts.ids.every((id, n) => glyphs[i + n].id === id)) {
      const last = parts.parts.length - 1;
      parts.parts.forEach((p, n) => {
        const own = n ? 0 : advance;
        const glyph = {
          ...glyphs[i],
          id: p.id,
          advance: own + (n === last ? pair : 0),
          dx: n ? p.x - advance : p.x,
          dy: p.y,
          raw: own,
          ...(p.file ? { file: p.file } : {}),
          ...(p.m ? { m: p.m } : {}),
        };
        // (the first says how many parts the character has: the PDF gives them its text)
        placed.push(n ? glyph : { ...glyph, parts: last + 1 });
      });
      i = j;
      continue;
    }
    // the cluster's first glyph has what its other glyphs have not of Segoe UI's advance (all of it, as one glyph)
    let rest = 0;
    for (let g = i + 1; g < j; g += 1) rest += glyphs[g].advance * k;
    const own = advance - rest;
    const moved = own - glyphs[i].advance * k;
    for (let g = i; g < j; g += 1) {
      const glyph = glyphs[g];
      const first = g === i;
      const raw = first ? own : glyph.advance * k;
      placed.push({ ...glyph, advance: raw + (g === j - 1 ? pair : 0), dx: glyph.dx * k - (first ? 0 : moved), dy: glyph.dy * k, raw });
    }
    i = j;
  }
  return placed;
}

export interface DrawPen {
  style: number;
  color: string;
  width: number;
  capStyle: number;
  joinStyle: number;
  dashPattern?: number[];
}
export interface DrawBrush {
  style: number;
  color: string;
}
export interface DrawFont {
  family: string;
  pointSize: number;
  weight: number;
  italic: boolean;
  type?: number;
  /** QFont::HintingPreference: 0 default, 1 none, 2 vertical, 3 full. */
  hinting?: number;
}
export interface DrawState {
  pen: DrawPen;
  brush: DrawBrush;
  font: DrawFont;
  /** A 3×3 matrix by rows, times 1000; the scale and rotation keep their decimals (299.969761 on an A4 page). */
  transform: number[];
}
/** [type, x, y]: 0 move, 1 line, 2 curve (followed by two more points). */
type PathElement = [number, number, number];
export interface DrawData {
  state: number;
  paths?: { mode: number; pen: DrawPen; brush: DrawBrush; path: { fillRule: number; elements: PathElement[] } }[];
  polygons?: { mode: number; polygon: [number, number][] }[];
  texts?: DrawText[];
  pixmaps?: DrawPixmap[];
}
/** A piece of a text drawn with another font (item L2d): UTF-16 units of the text from `start`, drawn with the font file
 *  `file` ("fonts/dejavu/DejaVuSans.ttf"), or with the text's own font when "", and, with a fourth 1, as that font's
 *  .notdef glyph (no font has its characters). The web prototype draws a character the text's font has not got with
 *  the first font of Qt's list that has it (QFontEngineMulti): the engine measures it so and says which. Item L2u3:
 *  with a fifth 1, shaped right to left (an item at an odd bidi level); the pieces come in the order they are drawn
 *  from the left (QPainter::drawText's visual order). Item L2k5: with a sixth, 1 for characters of a text in Segoe UI
 *  that the engine measures as Segoe UI's glyphs and Selawik has not nor composes ("ĸ", "ơ", "ạ"), drawn with `file`
 *  (or as the .notdef glyph) at those glyphs' advances, plus 2 for a piece of the same run of the text's own font as
 *  the piece before it (kerned with it, and one path with it in the SVG). */
export type TextRun = [start: number, length: number, file: string, notdef?: number, rtl?: number, segoe?: number];
export interface DrawText {
  text: string;
  point?: [number, number];
  /** The SVG's commands only (patch 0033, item L6l4): where QPainter::drawText starts a text drawn at `point`, the x in
   *  1/64 cut from the engine's whole number (QFixed::fromReal), which `point`'s decimals may have rounded. */
  x64?: number;
  rect?: [number, number, number, number];
  /** Only when a character comes from another font, or is drawn as the .notdef glyph (item L2d), or the text has more
   *  than one script ("Ωmega": Qt draws "Ω" and "mega" each by itself, without kerning across, item L2u2), bidi level
   *  ("שלום 123": "123" is drawn left to right, on the left of "שלום ") or an emoji sequence (item L2u3). */
  runs?: TextRun[];
}

/** A piece of a text (textPieces). */
export interface TextPiece {
  font: DrawFont;
  text: string;
  notdef: boolean;
  direction?: 'ltr' | 'rtl';
  /** Item L2k5: characters the engine measured as Segoe UI's glyphs, drawn with `font` (another font, or the .notdef
   *  glyph) at their advances: the text's own font (Selawik standing for Segoe UI), whose table has them (segoeAdvance,
   *  from its pairs), and the next piece's first character when that piece is `joined` (else ""), for Segoe UI's
   *  kerning after the piece's last. */
  segoe?: { font: DrawFont; next: string };
  /** Item L2k5: of the same run of the text's own font as the piece before, drawn with it as one. */
  joined?: boolean;
  /** Item L2k9: a `segoe` piece in the text's own font whose characters are drawn as Selawik's parts (textPieces's
   *  `partsOf`): no glyph of the font draws them (Selawik's .notdef). */
  parts?: boolean;
  /** Item L2k8: for a piece of the text's own font (not `segoe`) whose next piece is `joined`, drawn in another font,
   *  that piece's first character, for Segoe UI's kerning after the piece's last ("«Т", "Tﬀ" in bold). */
  next?: string;
}

/** Item L2k9: whether a character the engine measures as Segoe UI's glyph and Selawik has not nor composes ("ạ", "ơ",
 *  "ǆ": segoeAdvance) is drawn as parts of Selawik (its base and marks, or its glyphs) placed where Segoe UI's glyph has
 *  their ink (segoeParts), from the table's pairs of the text's own font; else another font draws it (item L2k5). Item
 *  L2k14: with `has`, only where it has each file of another font a part is a glyph of (the hook above of "ả"). */
export function segoeDrawnAsParts(pairs: Map<string, number> | null | undefined, ch: string, has?: (file: string) => boolean): boolean {
  const parts = segoeAdvance(pairs, ch) !== undefined ? segoeParts(pairs, ch) : undefined;
  return !!parts && (!has || parts.parts.every((p) => !p.file || has(p.file)));
}

/** A text's pieces, each with its font (a font file as the family, item L2d), its text and, when it is a piece of
 *  the engine's, its direction (item L2u3): the whole text with its own font when the engine gave no pieces. HarfBuzz
 *  shapes a .notdef piece's characters as the .notdef glyph by itself; the canvas draws NOTDEF in their place. Item
 *  L2k5: and a piece's `segoe` and `joined`. Item L2k9: with `partsOf` (whether the table of a text's own font draws a
 *  character as Selawik's parts: segoeDrawnAsParts), the characters of a `segoe` piece it draws so are pieces of their
 *  own in the text's own font (Selawik), still `segoe` (at Segoe UI's advances) and of the same run. */
export function textPieces(item: DrawText, font: DrawFont, partsOf?: (font: DrawFont, ch: string) => boolean): TextPiece[] {
  const pieces = enginePieces(item, font);
  return partsOf ? pieces.flatMap((p) => asParts(p, partsOf)) : pieces;
}

/** Item L2k9: a `segoe` piece (not .notdef, left to right) cut where its characters are drawn as Selawik's parts or in
 *  the engine's other font (textPieces's `partsOf`): each cut a `segoe` piece in its font, the next one's first character
 *  its `next`, joined to the one before; the piece as it is where none is drawn as parts. */
function asParts(piece: TextPiece, partsOf: (font: DrawFont, ch: string) => boolean): TextPiece[] {
  const segoe = piece.segoe;
  // (item L2k18: a .notdef piece too, "Ỽ" in bold, which no font of the engine's has: the others stay .notdef)
  if (!segoe || piece.direction === 'rtl') return [piece];
  const chars = [...piece.text];
  const drawn = chars.map((ch) => partsOf(segoe.font, ch));
  if (!drawn.some(Boolean)) return [piece];
  const cuts: { text: string; parts: boolean }[] = [];
  chars.forEach((ch, i) => {
    if (i && drawn[i] === drawn[i - 1]) cuts[cuts.length - 1].text += ch;
    else cuts.push({ text: ch, parts: drawn[i] });
  });
  return cuts.map((cut, i): TextPiece => {
    const after = cuts[i + 1];
    const cutPiece: TextPiece = {
      font: cut.parts ? segoe.font : piece.font,
      text: cut.text,
      notdef: !cut.parts && piece.notdef,
      direction: piece.direction,
      segoe: { font: segoe.font, next: after ? String.fromCodePoint(after.text.codePointAt(0)!) : segoe.next },
    };
    if (i || piece.joined) cutPiece.joined = true;
    if (cut.parts) cutPiece.parts = true;
    return cutPiece;
  });
}

function enginePieces(item: DrawText, font: DrawFont): TextPiece[] {
  const runs = item.runs;
  if (!runs?.length) return [{ font, text: item.text, notdef: false }];
  return runs.map(([start, length, file, notdef, rtl, segoe = 0], i): TextPiece => {
    const piece: TextPiece = {
      font: file ? { ...font, family: file } : font,
      text: item.text.slice(start, start + length),
      notdef: Boolean(notdef),
      direction: rtl ? 'rtl' : 'ltr',
    };
    // (a soft hyphen between a pair skipped, as HarfBuzz kerns: segoeKerned)
    const following = runs[i + 1];
    const after = following && (following[5] ?? 0) & 2 ? item.text.slice(following[0]).replace(/^­+/, '') : '';
    const next = after ? String.fromCodePoint(after.codePointAt(0)!) : '';
    if (segoe & 1) piece.segoe = { font, next };
    // (item L2k8: and a piece of the text's own font before one drawn in another font)
    else if (next && !rtl && !notdef) piece.next = next;
    if (segoe & 2) piece.joined = true;
    return piece;
  });
}

/** Draws with the canvas in `direction` (item L2u3): a piece right to left in a paragraph right to left, so its
 *  spaces and brackets are where Qt puts them, from the left all the same. */
function withDirection<T>(ctx: Context, direction: 'ltr' | 'rtl' | undefined, draw: () => T): T {
  if (direction !== 'rtl') return draw();
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  try {
    return draw();
  } finally {
    ctx.direction = 'inherit';
    ctx.textAlign = 'start';
  }
}

/** A character no font has (plane 16's last private one): the browser draws it as the font's .notdef glyph, and looks
 *  for it in no font of the system (it does not for a private character, item L2b), as Qt draws a character no font
 *  of its list has (item L2d). */
export const NOTDEF = '\u{10FFFD}';
/** An image (item L4g): `pmSize` pixels from `point`, in the state's transform; `data` is the image file's own bytes
 *  in base64 (PNG, JPEG, GIF, BMP or WebP, or an SVG's text, item L4r), none for a file the engine could not read. ("rect" and "offset" are a
 *  tiled pixmap's, which the engraving never draws.) */
export interface DrawPixmap {
  point?: [number, number];
  rect?: [number, number, number, number];
  offset?: [number, number];
  pmSize: [number, number];
  data?: string;
  /** An SVG image's pattern tiles, made in `data` at 1200 dpi, which the desktop makes at the drawing's resolution
   *  (item L4w3: the engine worker's drawnAsQt): loadImages makes the file again for the scale it is given. */
  tiles?: PatternTileAt[];
  /** An SVG image's filters that Qt draws in the drawing's whole pixels (item L4w4: the engine worker's drawnAsQt),
   *  drawn by the browser in `data`: loadImages draws them as Qt for the scale and the place it is given. */
  filters?: FilterAt[];
  /** How far an SVG image's drawing passes its box (item L4w9: the engine worker's unclipped), on the left, top,
   *  right and bottom, in the box's width or height: `data` is then that bigger image, drawn over pmSize and that. */
  overflow?: [number, number, number, number];
}
/** The rectangle an image is drawn in (x, y, width, height): its pmSize from `x`, `y`, and its overflow (item L4w9). */
export function pixmapRect(p: DrawPixmap, x: number, y: number): [number, number, number, number] {
  const [w, h] = p.pmSize;
  const [l, t, r, b] = p.overflow ?? [0, 0, 0, 0];
  return [x - l * w, y - t * h, w * (1 + l + r), h * (1 + t + b)];
}
export interface DrawItem {
  a_name?: string;
  datas?: DrawData[];
  children?: DrawItem[];
}
export interface DrawPage {
  a_name?: string;
  /** [x, y, width, height] in engine units times 1000. */
  a_viewport: [number, number, number, number];
  item: DrawItem;
  states: Record<number, DrawState>;
}

const PEN_NONE = 0;
const DASHES: Record<number, number[]> = { 2: [4, 2], 3: [1, 2], 4: [4, 2, 1, 2], 5: [4, 2, 1, 2, 1, 2] };
const CAPS: Record<number, CanvasLineCap> = { 0: 'butt', 16: 'square', 32: 'round' };
const JOINS: Record<number, CanvasLineJoin> = { 0: 'miter', 64: 'bevel', 128: 'round' };
const WEIGHTS: Record<number, number> = { 0: 100, 12: 200, 25: 300, 50: 400, 57: 500, 63: 600, 75: 700, 81: 800, 87: 900 };

const MOVE = 0;
const LINE = 1;
const CURVE = 2;

const FILL = 1;
const STROKE = 0;

const POLYLINE = 3;

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The engine writes colours as #RRGGBB or #RRGGBBAA, which the canvas reads as they are. */
// Qt draws a pen of width 0 one device pixel wide; here one unit.
export const penWidth = (pen: DrawPen): number => (pen.width > 0 ? pen.width : 1);
/** The pen's dashes in the units it is drawn in (Qt gives them in pen widths), or [] for a solid line. */
export function penDashes(pen: DrawPen): number[] {
  const pattern = pen.dashPattern?.length ? pen.dashPattern.map((v) => v * UNIT) : DASHES[pen.style];
  return pattern ? pattern.map((v) => v * penWidth(pen)) : [];
}
export const capOf = (pen: DrawPen): CanvasLineCap => CAPS[pen.capStyle] ?? 'butt';
export const joinOf = (pen: DrawPen): CanvasLineJoin => JOINS[pen.joinStyle] ?? 'miter';

function applyPen(ctx: Context, pen: DrawPen): boolean {
  if (pen.style === PEN_NONE) return false;
  ctx.strokeStyle = pen.color;
  ctx.lineWidth = penWidth(pen);
  ctx.lineCap = capOf(pen);
  ctx.lineJoin = joinOf(pen);
  ctx.setLineDash(penDashes(pen));
  return true;
}

function applyBrush(ctx: Context, brush: DrawBrush): boolean {
  if (brush.style === 0) return false;
  ctx.fillStyle = brush.color;
  return true;
}

function tracePath(ctx: Context, elements: PathElement[]): void {
  ctx.beginPath();
  for (let i = 0; i < elements.length; i += 1) {
    const [type, x, y] = elements[i];
    if (type === MOVE) {
      ctx.moveTo(x * UNIT, y * UNIT);
    } else if (type === LINE) {
      ctx.lineTo(x * UNIT, y * UNIT);
    } else if (type === CURVE) {
      const [, x2, y2] = elements[i + 1];
      const [, x3, y3] = elements[i + 2];
      ctx.bezierCurveTo(x * UNIT, y * UNIT, x2 * UNIT, y2 * UNIT, x3 * UNIT, y3 * UNIT);
      i += 2;
    }
  }
}

/** The CSS weight the canvas asks for (Qt's weight scale to CSS's). */
export const cssWeight = (font: DrawFont): number => WEIGHTS[font.weight] ?? 400;
/** The font's size in the units its text is drawn in (the canvas's pixels before the state's transform). */
export const fontSizeOf = (font: DrawFont): number => font.pointSize * PX_PER_POINT;

/** The font's size as the desktop's PDF and SVG have it (item L6q): Qt turns the point size into whole pixels at the
 *  device's 360 dpi (QFontDatabasePrivate::load: to 1/100, then qRound), in the same units as fontSizeOf. */
export const qtPixelSize = (font: DrawFont): number => Math.round(Math.floor(fontSizeOf(font) * 100 + 0.5) / 100);

const fixed = (v: number): number => Math.round(v * 64) / 64; // QFixed, 26.6

/** Where Qt puts each glyph of a shaped text, in the units of qtPixelSize, for the PDF and the SVG (item L6q). The
 *  font engine (DirectWrite) gives the advances at the rounded size, HarfBuzz adds the kerning, and QTextEngine rounds
 *  each advance and x offset to whole pixels when the engine has no subpixel positions: with full hinting, which a
 *  font with the default hinting has on a screen at 100% (determineHinting), as the desktop's exports were made. A
 *  font that asks for no or vertical hinting (the music fonts) keeps the fractions. `raw` is each glyph's own
 *  advance in font units (hmtx), or the glyph's `raw` (Segoe UI's glyph's for a character Selawik composes, item L2k4),
 *  `advance` the shaped one with the kerning. */
export function qtGlyphPlaces(
  font: DrawFont,
  upem: number,
  glyphs: { advance: number; dx: number; dy: number; raw?: number }[],
  raw: number[],
): { size: number; x: number[]; y: number[]; advance: number } {
  const size = qtPixelSize(font);
  const s = size / upem;
  const whole = !font.hinting || font.hinting === 3;
  const x: number[] = [];
  const y: number[] = [];
  let pen = 0;
  glyphs.forEach((g, i) => {
    const dx = fixed(g.dx * s);
    x.push(pen + (whole ? Math.round(dx) : dx));
    y.push(fixed(g.dy * s));
    if (g.advance === 0) return;
    const own = g.raw ?? raw[i];
    const kerning = fixed((g.advance - own) * s);
    // (FreeType scales the advance to 1/64 of a pixel first, and QFontEngineFT rounds that: a half pixel rounds up,
    // 1073 units at 167 pixels a 2048 being 87.5 and so 88; item L2k2, as textGlyphs and the engine)
    pen += whole ? Math.round(Math.round(fixed(own * s)) + kerning) : fixed(own * s) + kerning;
  });
  // where the next piece of the text starts (item L2d)
  return { size, x, y, advance: pen };
}

/** What the canvas draws with needs to know of each font file it was given (fonts.ts's addFont tells it, item L2h). */
interface FaceInfo {
  /** CFF outlines ("OTTO"): Qt's FreeType engine darkens their stems and blends them in linear light. */
  cff: boolean;
  /** OS/2's weight class 700 or more, or fixed pitch (post): Qt does not imitate a bold with these. */
  noFakeBold: boolean;
  /** Item L2k2: Segoe UI's kerning, for a file of Selawik (segoePairs). */
  kerning?: Map<string, number>;
  /** Item L2k7: each character whose drawing the table moves where Segoe UI's glyph has its ink (segoeParts), with its
   *  parts' outlines from the file, which the canvas fills in their places (fillAsSegoe). Item L2k30: made per
   *  character when first asked for (CanvasPlaces). */
  places?: CanvasPlaces;
}

/** Item L2k7: a part of a character's drawing (SegoePart) as the canvas fills it: its place and its glyph's outline
 *  (trueTypeOutlines), in units of the em, y up, with the outline's box (its points'). Item L2k17: the outline with
 *  the part's scale (SegoePart's `m`). */
interface CanvasPart {
  x: number;
  y: number;
  outline: number[];
  box: [number, number, number, number] | null;
  path?: Path2D;
}

/** Item L2k18: a TrueType file's units per em (its head table's), 0 where it has none. */
function unitsPerEm(file: Uint8Array): number {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  try {
    for (let i = 0, count = view.getUint16(4); i < count; i += 1) {
      if (view.getUint32(12 + 16 * i) === 0x68656164) return view.getUint16(view.getUint32(12 + 16 * i + 8) + 18);
    }
  } catch {
    // a table out of the file
  }
  return 0;
}

/** Item L2k7: the outlines of simple glyphs of a TrueType file, each as its commands in font units, y up: 0 move to x,
 *  y; 1 line to x, y; 2 quadratic curve by x1, y1 to x, y; 4 close (as hb.ts's outline). A glyph the file has not, or
 *  a composite one (the table's parts are simple glyphs), is left out. */
export function trueTypeOutlines(file: Uint8Array, ids: number[]): Map<number, number[]> {
  const outlines = new Map<number, number[]>();
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const tables = new Map<number, number>();
  try {
    for (let i = 0, count = view.getUint16(4); i < count; i += 1) tables.set(view.getUint32(12 + 16 * i), view.getUint32(12 + 16 * i + 8));
    const [head, loca, glyf, maxp] = [0x68656164, 0x6c6f6361, 0x676c7966, 0x6d617870].map((tag) => tables.get(tag));
    if (head === undefined || loca === undefined || glyf === undefined || maxp === undefined) return outlines;
    const long = view.getInt16(head + 50) === 1;
    const offset = (g: number) => glyf + (long ? view.getUint32(loca + 4 * g) : view.getUint16(loca + 2 * g) * 2);
    for (const id of ids) {
      if (outlines.has(id) || id >= view.getUint16(maxp + 4)) continue;
      const [start, end] = [offset(id), offset(id + 1)];
      const commands: number[] = [];
      if (end > start) {
        const contours = view.getInt16(start);
        if (contours < 0) continue;
        let p = start + 10;
        const ends = Array.from({ length: contours }, (_, k) => view.getUint16(p + 2 * k));
        p += 2 * contours;
        p += 2 + view.getUint16(p);
        const count = contours ? ends[contours - 1] + 1 : 0;
        const flags: number[] = [];
        while (flags.length < count) {
          const f = view.getUint8(p++);
          flags.push(f);
          for (let r = f & 8 ? view.getUint8(p++) : 0; r > 0; r -= 1) flags.push(f);
        }
        const coordinates = (short: number, same: number) => {
          let v = 0;
          return flags.map((f) => {
            if (f & short) v += f & same ? view.getUint8(p++) : -view.getUint8(p++);
            else if (!(f & same)) {
              v += view.getInt16(p);
              p += 2;
            }
            return v;
          });
        };
        const xs = coordinates(2, 16);
        const ys = coordinates(4, 32);
        let first = 0;
        for (const last of ends) {
          const points = Array.from({ length: last - first + 1 }, (_, k) => ({ x: xs[first + k], y: ys[first + k], on: (flags[first + k] & 1) === 1 }));
          first = last + 1;
          if (!points.length) continue;
          const [a, z] = [points[0], points[points.length - 1]];
          // where the contour starts: a point on it, else between the first and the last
          const from = a.on ? a : z.on ? z : { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2, on: true };
          const rest = a.on ? points.slice(1) : z.on ? points.slice(0, -1) : points;
          commands.push(0, from.x, from.y);
          let control: { x: number; y: number } | null = null;
          for (const q of [...rest, from]) {
            if (q.on) {
              if (control) commands.push(2, control.x, control.y, q.x, q.y);
              else commands.push(1, q.x, q.y);
              control = null;
            } else {
              if (control) commands.push(2, control.x, control.y, (control.x + q.x) / 2, (control.y + q.y) / 2);
              control = q;
            }
          }
          commands.push(4);
        }
      }
      outlines.set(id, commands);
    }
  } catch {
    // a table out of the file: the glyphs read so far
  }
  return outlines;
}

/** Item L2k7: the box of an outline's points (trueTypeOutlines), or null with none. */
function outlineBox(outline: number[]): [number, number, number, number] | null {
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < outline.length; ) {
    const n = [2, 2, 4, 0, 0][outline[i++]];
    for (let k = 0; k < n; k += 2) {
      box[0] = Math.min(box[0], outline[i + k]);
      box[1] = Math.min(box[1], outline[i + k + 1]);
      box[2] = Math.max(box[2], outline[i + k]);
      box[3] = Math.max(box[3], outline[i + k + 1]);
    }
    i += n;
  }
  return box[2] >= box[0] ? box : null;
}

/** Item L2k7: each character whose drawing a file's table moves (segoeParts), with its parts' outlines from the file;
 *  none where the file lacks a part's glyph. Item L2k14: a part of another file (SegoePart's `file`) from that file
 *  as noted (partFiles); a character waiting for that file is left out until it is noted. Item L2k30: made per
 *  character the first time it is asked for, and kept: before, every character of the table at once (some 3000 by
 *  weight), and all again each time a file of another font came (`segoe-scripts` opened with 297 MB, 215 before). */
class CanvasPlaces {
  private readonly made = new Map<string, CanvasPart[] | null>();
  private readonly file: Uint8Array;
  private readonly kerning: Map<string, number>;
  constructor(file: Uint8Array, kerning: Map<string, number>) {
    this.file = file;
    this.kerning = kerning;
  }

  has(ch: string): boolean {
    return this.get(ch) !== undefined;
  }

  get(ch: string): CanvasPart[] | undefined {
    const kept = this.made.get(ch);
    if (kept !== undefined) return kept ?? undefined;
    // (a key of one character only, as segoePairs writes them)
    const parts = ch.length === (ch.codePointAt(0)! > 0xffff ? 2 : 1) ? segoeParts(this.kerning, ch)?.parts : undefined;
    const outlines = parts?.map((p) => this.outlineOf(p));
    if (!parts || !outlines!.every((o) => o)) {
      // (not kept while it waits for a file not noted yet)
      if (!parts?.some((p) => p.file && !partFiles.has(p.file))) this.made.set(ch, null);
      return undefined;
    }
    const made = parts.map((p, k) => {
      // (item L2k17: a part with a scale, its outline scaled)
      const outline = p.m ? scaledOutline(outlines![k]!, p.m, (v) => v) : outlines![k]!;
      return { x: p.x, y: p.y, outline, box: outlineBox(outline) };
    });
    this.made.set(ch, made);
    return made;
  }

  private outlineOf(p: SegoePart): number[] | undefined {
    const bytes = p.file ? partFiles.get(p.file) : this.file;
    if (!bytes) return undefined;
    const outline = fileOutlines(bytes, p.id);
    // (item L2k18: in units of 2048, the places', from a file of another em: Noto Sans's 1000)
    const k = SEGOE_UPEM / (unitsPerEm(bytes) || SEGOE_UPEM);
    return outline && k !== 1 ? scaledOutline(outline, [k, 0, 0, k], (v) => v) : outline;
  }
}

/** Item L2k30: a glyph's outline of a file (trueTypeOutlines), read once per file and glyph. */
const outlinesOfFile = new WeakMap<Uint8Array, Map<number, number[] | undefined>>();
function fileOutlines(bytes: Uint8Array, id: number): number[] | undefined {
  let byId = outlinesOfFile.get(bytes);
  if (!byId) outlinesOfFile.set(bytes, (byId = new Map()));
  if (!byId.has(id)) byId.set(id, trueTypeOutlines(bytes, [id]).get(id));
  return byId.get(id);
}

/** Item L2k30: whether a file's table moves any character's drawing (a "place" line for it). */
function anyPlace(kerning: Map<string, number>): boolean {
  for (const key of kerning.keys()) if (key[0] === SEGOE_PLACE && key.length === 1 + (key.codePointAt(1)! > 0xffff ? 2 : 1)) return true;
  return false;
}

/** Item L2k14: the files of other fonts that parts of a character's drawing are glyphs of (SEGOE_PART_FILES), as the
 *  canvas was given them (noteFace, the regular upright file): the characters that wait for one (CanvasPlaces) take
 *  their outlines from it once it comes. Kept only for these files (DejaVu Sans, when a score uses it). */
const partFiles = new Map<string, Uint8Array>();
const faces = new Map<string, FaceInfo>();
const faceKey = (family: string, bold: boolean, italic: boolean): string => `${bold ? 'b' : ''}${italic ? 'i' : ''}|${family}`;

/** Notes a font file the canvas is given, under the family and style it is registered as; with `kerning`, the pairs of
 *  Segoe UI's kerning the engine measures its texts with (a file of Selawik, item L2k2). */
export function noteFace(family: string, bold: boolean, italic: boolean, file: Uint8Array, kerning?: Map<string, number>): void {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let weightClass = 400;
  let fixedPitch = false;
  try {
    for (let i = 0, count = view.getUint16(4); i < count; i += 1) {
      const tag = view.getUint32(12 + 16 * i);
      const at = view.getUint32(12 + 16 * i + 8);
      if (tag === 0x4f532f32) weightClass = view.getUint16(at + 4); // OS/2
      if (tag === 0x706f7374) fixedPitch = view.getUint32(at + 12) !== 0; // post
    }
  } catch {
    // a table out of the file: as a usual font
  }
  const info: FaceInfo = {
    cff: view.byteLength >= 4 && view.getUint32(0) === 0x4f54544f,
    noFakeBold: weightClass >= 700 || fixedPitch,
    ...(kerning?.size ? { kerning } : {}),
    ...(kerning?.size && anyPlace(kerning) ? { places: new CanvasPlaces(file, kerning) } : {}),
  };
  faces.set(faceKey(family, bold, italic), info);
  // Item L2k14: characters with a part of a file not noted yet are drawn as they were until it is (CanvasPlaces)
  if (!bold && !italic && Object.values(SEGOE_PART_FILES).includes(family)) partFiles.set(family, file);
  // A family may now be drawn from another file (a whole font after its cut copy, item L2f): the screen's masks again.
  forgetTextMasks();
}

/** The file a text is drawn with, as the browser picks it: the style asked for, else the regular one. */
function faceFor(font: DrawFont): FaceInfo | undefined {
  const bold = cssWeight(font) >= 600;
  return (
    faces.get(faceKey(font.family, bold, font.italic)) ??
    faces.get(faceKey(font.family, bold, false)) ??
    faces.get(faceKey(font.family, false, font.italic)) ??
    faces.get(faceKey(font.family, false, false))
  );
}

/** The weight the canvas is asked for (item L2h). For a bold the file has not, the browser imitates one from 600 at
 *  any size; Qt's FreeType engine from 700 only, under 64 pixels, and not with a file fixed-pitch or already heavy
 *  (QFontEngineFT, as svg.ts): so a title in a font without a bold file is not made bold. A family not noted (not given
 *  through fonts.ts) as before. */
function drawnWeight(font: DrawFont): number {
  const weight = cssWeight(font);
  if (weight < 600 || faces.has(faceKey(font.family, true, false)) || faces.has(faceKey(font.family, true, true))) return weight;
  const regular = faces.get(faceKey(font.family, false, font.italic)) ?? faces.get(faceKey(font.family, false, false));
  if (!regular) return weight;
  return weight >= 700 && qtPixelSize(font) < 64 && !regular.noFakeBold ? weight : 400;
}

function fontOf(font: DrawFont): string {
  const style = font.italic ? 'italic ' : '';
  return `${style}${drawnWeight(font)} ${fontSizeOf(font)}px "${font.family}"`;
}

// --- Images (item L4g)

/** a, b, c, d, e, f: x' = a·x + c·y + e, y' = b·x + d·y + f (SVG's and QTransform's order). For an SVG image's shapes
 *  in the PDF and the SVG (item L4s, svgImage.ts). */
export type Matrix = [number, number, number, number, number, number];
/** m after n: n first, then m. */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
/** From an SVG image's viewBox to a box of w × h from (x, y), stretched: QSvgTinyDocument::draw with the engine's
 *  preserveAspectRatio="none" (leveimages.cpp). */
export function boxMatrix([bx, by, bw, bh]: [number, number, number, number], x: number, y: number, w: number, h: number): Matrix {
  const sx = w / bw;
  const sy = h / bh;
  return [sx, 0, 0, sy, x - bx * sx, y - by * sy];
}

/** An image's file, from its base64 in the draw commands. */
export function imageBytes(data: string): Uint8Array {
  const text = atob(data);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

/** Whether an image file is an SVG (item L4r): the engine gives one as its text (an .svgz unzipped), so it starts
 *  with "<", after a byte order mark or spaces. */
export function isSvg(bytes: Uint8Array): boolean {
  let at = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (at < bytes.length && (bytes[at] === 0x20 || bytes[at] === 0x09 || bytes[at] === 0x0a || bytes[at] === 0x0d)) at += 1;
  return bytes[at] === 0x3c;
}

/** An SVG file's root start tag: from its "<" to its ">" (after the XML declaration, comments, processing
 *  instructions and the document type); null where there is none, or the root is empty ("/>"). */
export function svgRootTag(file: string): [number, number] | null {
  let at = 0;
  for (;;) {
    at = file.indexOf('<', at);
    if (at < 0) return null;
    if (file.startsWith('<!--', at)) at = file.indexOf('-->', at) + 3;
    else if (file.startsWith('<?', at)) at = file.indexOf('?>', at) + 2;
    else if (file.startsWith('<!', at)) {
      const bracket = file.indexOf('[', at);
      const close = file.indexOf('>', at);
      at = bracket >= 0 && bracket < close ? file.indexOf('>', file.indexOf(']', bracket)) + 1 : close + 1;
    } else break;
    if (at <= 0) return null;
  }
  let end = at;
  let quote = '';
  for (; end < file.length; end += 1) {
    const c = file[end];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') break;
  }
  if (end >= file.length || file[end - 1] === '/') return null;
  return [at, end];
}

/** The logical dpi Qt gives a QImage of `dpi` dots per inch (PngWriter, the video's frames: setDotsPerMeterX of
 *  lrint(dpi / 25.4 mm), and QImage::metric's qRound of it in inches). */
export const qimageDpi = (dpi: number): number => Math.round(Math.round((dpi * 1000) / 25.4) * 0.0254);

/** Item L4t6: an SVG image's file with the font of the painter it is drawn with, where the file says nothing. The
 *  desktop's QSvgRenderer draws a text in the painter's font (QSvgFontStyle sets only what the file gives), which is
 *  the score's last font (`font`, the image's state's): Painter::applyFontSizeScaling has made its point size the
 *  engraving size times 1200 over the device's logical dpi (`dpi`), where the engine's is over 360 (CANVAS_DPI). So
 *  the root gets that family, size (QSvgText makes it the pixel size), bold and italic as its own attributes, each
 *  one the root has not; its style sheet and style attribute still win, as over the painter's. Null where nothing
 *  changes. */
export function withPainterFont(file: string, font: DrawFont, dpi: number): string | null {
  const tag = svgRootTag(file);
  if (!tag || !font.family || !(font.pointSize > 0) || !(dpi > 0)) return null;
  const head = file.slice(tag[0], tag[1]);
  const has = (name: string) => new RegExp(`\\s${name}\\s*=`).test(head);
  // The engraving size to a millionth, as the engine writes the point size: 33.333333 is 10, not 9.9999999 (which
  // QSvgText would cut to 9 pixels, and to 99 at 120 dpi).
  const engraving = Math.round(((font.pointSize * CANVAS_DPI) / 1200) * 1e6) / 1e6;
  const size = Math.round(((engraving * 1200) / dpi) * 1e9) / 1e9;
  const escaped = font.family.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  let add = '';
  if (!has('font-family')) add += ` font-family="${escaped}"`;
  if (!has('font-size')) add += ` font-size="${size}"`;
  // QFont::setBold, from Font::toQFont: Bold (700) or Normal.
  if (!has('font-weight') && font.weight >= 75) add += ' font-weight="700"';
  if (!has('font-style') && font.italic) add += ' font-style="italic"';
  return add ? file.slice(0, tag[1]) + add + file.slice(tag[1]) : null;
}

/** The type imageType gives an image only Qt reads (item L4t). */
const QT_IMAGE = 'image/x-qt';

/** An image file's type, by its first bytes (the engine only gives the four a browser draws as the desktop does, SVG,
 *  and those only the desktop's Qt reads as it does, QT_IMAGE). */
export function imageType(bytes: Uint8Array): string {
  if (isSvg(bytes)) return 'image/svg+xml';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return 'image/gif';
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return QT_IMAGE;
}

/** Whether an image file is one the browser does not read, or reads otherwise than the desktop's Qt (item L4t): an
 *  ICO (its first icon), XPM, PBM, PGM, PPM or XBM file, which qtImage.ts decodes. */
export function isQtImage(bytes: Uint8Array): boolean {
  return imageType(bytes) === QT_IMAGE;
}

/** The images a page draws (each file once), as their base64. */
export function imagesOf(page: DrawPage): string[] {
  const found = new Set<string>();
  const walk = (item: DrawItem) => {
    for (const d of item.datas ?? []) for (const p of d.pixmaps ?? []) if (p.data) found.add(p.data);
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  return [...found];
}

/** A decoded image: a bitmap, or for an SVG an <img>, which the canvas draws as vectors at any zoom (item L4r). */
type Decoded = ImageBitmap | HTMLImageElement;
/** Each page's images, decoded by loadImages before the page is drawn (decoding is asynchronous, drawing is not). */
const decodedImages = new WeakMap<DrawPage, Map<string, Decoded>>();
/** The last images decoded, so the pages that show the same image decode it once. */
const recentImages = new Map<string, Promise<Decoded | null>>();
const RECENT_IMAGES = 16;

/** An image file decoded by the browser, or null where it can't (an SVG has no decoder in a worker, nor in
 *  createImageBitmap: Chrome refuses it there). */
async function decodeImage(bytes: Uint8Array): Promise<Decoded | null> {
  if (isSvg(bytes)) {
    if (typeof Image === 'undefined') return null;
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/svg+xml' }));
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return image;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (typeof createImageBitmap !== 'function') return null;
  return createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: imageType(bytes) })).catch(() => null);
}

/** An SVG image drawn at `width` × `height` pixels, 8-bit RGBA not premultiplied (item L4r): what the engine worker
 *  asks of the page for a PDF (RasterizeEvent), for an SVG that svgImage.ts does not read as paths (item L4s). Null
 *  where the file does not decode. */
export async function svgPixels(bytes: Uint8Array, width: number, height: number): Promise<Uint8ClampedArray | null> {
  const image = await decodeImage(bytes);
  if (!image || typeof OffscreenCanvas === 'undefined') return null;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

/** An SVG image with pattern tiles made for one drawing's resolution (item L4w3), or filters drawn for it (item L4w4),
 *  by its pixmap: the last one only. `image` null where that file does not decode (the 1200 dpi one is drawn). */
const tiledImages = new WeakMap<DrawPixmap, { key: string; image: Decoded | null }>();

/** The drawing's pixels per pixel of an image at 360 dpi (pmSize), drawn in `state` at `sx` × `sy` canvas pixels per
 *  engine unit: the painter's transform without its translation, where Qt makes a pattern's tile. */
function pixmapLinear(state: DrawState, sx: number, sy: number): Matrix {
  const t = state.transform;
  return [sx * t[0] * UNIT, sy * t[1] * UNIT, sx * t[3] * UNIT, sy * t[4] * UNIT, 0, 0];
}

/** Where an image's file made for a drawing (`left`, `top` its first pixel) is drawn: the painter's transform without
 *  its translation for the tiles, and for the filters (which Qt makes on the drawing's whole pixels) also the
 *  translation's fraction of a pixel (the file is the same a whole pixel away). `device` the image's pixels at 360 dpi
 *  to the drawing's, with that fraction. */
function madeFor(p: DrawPixmap, state: DrawState, sx: number, sy: number, left: number, top: number): { key: string; linear: Matrix; device: Matrix } {
  const linear = pixmapLinear(state, sx, sy);
  if (!p.filters?.length) return { key: linear.join(' '), linear, device: linear };
  const t = state.transform.map((v) => v * UNIT);
  const [x, y] = p.point ?? [0, 0];
  const m = multiply([sx, 0, 0, sy, -left, -top], multiply([t[0], t[1], t[3], t[4], t[6], t[7]], [1, 0, 0, 1, x * UNIT, y * UNIT]));
  const fraction = (v: number) => (Math.round((v - Math.floor(v)) * 1e6) / 1e6) % 1;
  const device: Matrix = [m[0], m[1], m[2], m[3], fraction(m[4]), fraction(m[5])];
  return { key: device.join(' '), linear, device };
}

/** Decodes the page's images, for drawPage. A file the browser can't decode is left out, as Qt draws nothing for one.
 *  With `scale` (and `scaleY`, `left` and `top`), what drawPage is given: an SVG image with a pattern is also made with
 *  its tiles at that resolution, as the desktop makes them (item L4w3), and one with a filter with the filter drawn as
 *  Qt draws it there (item L4w4). */
export async function loadImages(page: DrawPage, scale?: number, scaleY = scale, left = 0, top = 0): Promise<void> {
  if (!decodedImages.has(page)) {
    const images = new Map<string, Decoded>();
    for (const data of imagesOf(page)) {
      let decoding = recentImages.get(data);
      if (decoding) recentImages.delete(data);
      else decoding = decodeImage(imageBytes(data));
      recentImages.set(data, decoding);
      if (recentImages.size > RECENT_IMAGES) recentImages.delete(recentImages.keys().next().value!);
      const image = await decoding;
      if (image) images.set(data, image);
    }
    decodedImages.set(page, images);
  }
  if (scale === undefined || scaleY === undefined) return;
  // Each file once for each resolution (the same image drawn again on the page).
  const made = new Map<string, Map<string, Promise<Decoded | null>>>();
  const walk = async (item: DrawItem): Promise<void> => {
    for (const d of item.datas ?? []) {
      const state = page.states[d.state];
      for (const p of d.pixmaps ?? []) {
        if (!state || !p.data || !(p.tiles?.length || p.filters?.length)) continue;
        const { key, linear, device } = madeFor(p, state, scale, scaleY, left, top);
        if (tiledImages.get(p)?.key === key) continue;
        const data = p.data;
        const tiles = p.tiles;
        const filters = p.filters;
        let byKey = made.get(data);
        if (!byKey) made.set(data, (byKey = new Map()));
        let making = byKey.get(key);
        if (!making) {
          making = (async () => {
            let text = new TextDecoder().decode(imageBytes(data));
            const tiledAt = tiles?.length ? (await import('./svgLayer.ts')).tiledAt : null;
            if (tiledAt) text = tiledAt(text, tiles!, linear);
            // A filtered element's own copy has its tiles too (item L4w6).
            const retile = tiledAt ? (svg: string) => tiledAt(svg, tiles!, linear) : undefined;
            if (filters?.length) text = await (await import('./svgFilter.ts')).filteredAt(text, filters, device, retile);
            return decodeImage(new TextEncoder().encode(text));
          })();
          byKey.set(key, making);
        }
        tiledImages.set(p, { key, image: await making.catch(() => null) });
      }
    }
    for (const child of item.children ?? []) await walk(child);
  };
  await walk(page.item);
}

/** What drawData needs of drawPage: its scale and first pixel, whether an image was drawn without its tiles or
 *  filters made for it, and whether the texts are blended as Qt blends them (item L2h). */
interface View {
  sx: number;
  sy: number;
  left: number;
  top: number;
  untiled: boolean;
  qtText: boolean;
  /** The milliseconds the screen's drawing may spend making text masks, and has spent (item L2h2). */
  maskBudget: number;
  maskMs: number;
  /** Some text was drawn by the canvas until its mask is made (makeTextMasks). */
  textsLeft: boolean;
}

/** Item L2k2: the pairs of Segoe UI's kerning a text in `font` is drawn with (its file is Selawik, noteFace), or null.
 *  None for an italic, which Selawik has not: the engine imitates it from the upright file, without kerning. */
function kerningOf(font: DrawFont): Map<string, number> | null {
  return font.italic ? null : (faceFor(font)?.kerning ?? null);
}

/** Item L2k7: the characters a text in `font` is drawn with moved where Segoe UI's glyph has their ink (FaceInfo's
 *  `places`), or null: only from the very file the browser draws it with (not a bold it imitates from the regular),
 *  and not in an italic (imitated: the engine measures those characters in another font). */
function placesOf(font: DrawFont): CanvasPlaces | null {
  return font.italic ? null : (faces.get(faceKey(font.family, cssWeight(font) >= 600, false))?.places ?? null);
}

/** Item L2k7: where `text` (a piece drawn from `x`, as the canvas draws it in `font`, set on `ctx`) has characters whose
 *  drawing is moved (placesOf): each one's parts and where it starts; null for none. */
function placedIn(ctx: Context, text: string, font: DrawFont): { parts: CanvasPart[]; at: number; start: number; end: number }[] | null {
  const places = placesOf(font);
  if (!places) return null;
  let found: { parts: CanvasPart[]; at: number; start: number; end: number }[] | null = null;
  let start = 0;
  for (const unit of graphemesOf(text)) {
    const parts = places.get(unit);
    if (parts) (found ??= []).push({ parts, at: start ? ctx.measureText(text.slice(0, start)).width : 0, start, end: start + unit.length });
    start += unit.length;
  }
  return found;
}

/** Item L2k9: textPieces's `partsOf` for the canvas (and printing, which measures on it): a character the table of the
 *  text's own font draws as Selawik's parts (segoeDrawnAsParts), whose parts' outlines the canvas has (placesOf). */
export const canvasPartsOf = (font: DrawFont, ch: string): boolean => segoeDrawnAsParts(kerningOf(font), ch) && !!placesOf(font)?.has(ch);

/** Item L2k7: `text` drawn from `x`, `y` in `font` (set on `ctx`) as ctx.fillText draws it, but for each character
 *  whose drawing is moved (placedIn): its parts, each its glyph's outline filled where Segoe UI's glyph has that ink,
 *  as the PDF and the SVG draw them (segoeComposed). */
function fillAsSegoe(ctx: Context, text: string, x: number, y: number, font: DrawFont): void {
  const placed = placedIn(ctx, text, font);
  if (!placed) {
    ctx.fillText(text, x, y);
    return;
  }
  const s = fontSizeOf(font) / SEGOE_UPEM;
  let from = 0;
  for (const { parts, at, start, end } of placed) {
    if (start > from) ctx.fillText(text.slice(from, start), x + (from ? ctx.measureText(text.slice(0, from)).width : 0), y);
    for (const part of parts) {
      if (!part.box) continue;
      part.path ??= outlinePath(part.outline);
      ctx.save();
      ctx.translate(x + at + part.x * s, y - part.y * s);
      ctx.scale(s, -s);
      ctx.fill(part.path);
      ctx.restore();
    }
    from = end;
  }
  if (from < text.length) ctx.fillText(text.slice(from), x + ctx.measureText(text.slice(0, from)).width, y);
}

/** Item L2k7: an outline (trueTypeOutlines) as a path for the canvas. */
function outlinePath(outline: number[]): Path2D {
  const path = new Path2D();
  for (let i = 0; i < outline.length; ) {
    const op = outline[i++];
    if (op === 0) path.moveTo(outline[i++], outline[i++]);
    else if (op === 1) path.lineTo(outline[i++], outline[i++]);
    else if (op === 2) path.quadraticCurveTo(outline[i++], outline[i++], outline[i++], outline[i++]);
    else path.closePath();
  }
  return path;
}

/** Item L2k7: the box of the moved parts of `text` (placedIn) drawn from 0 in `font`, in the units it is drawn in, y
 *  down: [left, top, right, bottom], or null with none. */
function placedBox(ctx: Context, text: string, font: DrawFont): [number, number, number, number] | null {
  const placed = placedIn(ctx, text, font);
  if (!placed) return null;
  const s = fontSizeOf(font) / SEGOE_UPEM;
  let box: [number, number, number, number] | null = null;
  for (const { parts, at } of placed) {
    for (const { box: b, x, y } of parts) {
      if (!b) continue;
      const [l, t, r, d] = [at + (x + b[0]) * s, -(y + b[3]) * s, at + (x + b[2]) * s, -(y + b[1]) * s];
      box = box ? [Math.min(box[0], l), Math.min(box[1], t), Math.max(box[2], r), Math.max(box[3], d)] : [l, t, r, d];
    }
  }
  return box;
}

/** Item L2k5: a piece the engine measured as Segoe UI's glyphs (textPieces's `segoe`): for each of its characters, Segoe
 *  UI's advance and its kerning with the next one (the next piece's first after the last), in units of the em, from
 *  the table of the text's own font; null for any other piece, or where the page has not the table. */
function segoeWidths(piece: TextPiece): [number, number][] | null {
  if (!piece.segoe || piece.direction === 'rtl') return null;
  const pairs = kerningOf(piece.segoe.font);
  const chars = [...piece.text];
  const widths: [number, number][] = [];
  for (let i = 0; i < chars.length; i += 1) {
    const advance = segoeAdvance(pairs, chars[i]);
    if (advance === undefined) return null;
    const after = i + 1 < chars.length ? chars[i + 1] : piece.segoe.next;
    widths.push([advance, after ? (pairs!.get(chars[i] + after) ?? 0) : 0]);
  }
  return widths;
}

/** Item L2k5: a piece of segoeWidths's drawn by the canvas (each character at its advance and kerning, in the units the
 *  text is drawn in, as segoeCuts kerns): each character and where it starts from the piece's start, and where the
 *  piece ends; null for any other piece. Sets the font on `ctx`. */
function segoeSegments(ctx: Context, shown: string, piece: TextPiece): { segments: { text: string; x: number }[]; width: number } | null {
  const widths = segoeWidths(piece);
  const chars = [...shown];
  if (!widths || widths.length !== chars.length) return null;
  ctx.font = fontOf(piece.font);
  const segments: { text: string; x: number }[] = [];
  let x = 0;
  chars.forEach((text, i) => {
    segments.push({ text, x });
    x += (widths[i][0] * fontSizeOf(piece.font)) / SEGOE_UPEM + kerningUnits(piece.font, widths[i][1]);
  });
  return { segments, width: x };
}

/** A canvas that measures text in the page's fonts, made when first asked; null where there is none (Node). */
let measureContext: Context | null | undefined;
function measuring(): Context | null {
  if (measureContext === undefined) {
    if (typeof document !== 'undefined') measureContext = document.createElement('canvas').getContext('2d');
    else measureContext = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1).getContext('2d') : null;
  }
  return measureContext;
}

/** Item L2k5: for printing (svg.ts's text elements, which the browser lays out in the page's fonts), a piece the engine
 *  measured as Segoe UI's glyphs (`shown`, its characters as drawn): how far each character's next one moves from where
 *  the browser puts it after its advance in the font that draws it (measured on a canvas), so that each is where
 *  segoeSegments draws it, at Segoe UI's advance and kerning; the last one's for the next piece. Null for any other
 *  piece, or where nothing measures. */
export function segoePrintMoves(piece: TextPiece, shown: string): number[] | null {
  const ctx = piece.segoe ? measuring() : null;
  const placed = ctx ? segoeSegments(ctx, shown, piece) : null;
  if (!ctx || !placed) return null;
  const { segments, width } = placed;
  return segments.map((s, i) => (i + 1 < segments.length ? segments[i + 1].x : width) - s.x - ctx.measureText(s.text).width);
}

/** Item L2k11: for printing, a piece of segoePrintMoves's: each character's advance at Segoe UI's advance and kerning
 *  (segoeSegments), where the next one starts; null for any other piece. */
export function segoePrintAdvances(piece: TextPiece, shown: string): number[] | null {
  const ctx = piece.segoe ? measuring() : null;
  const placed = ctx ? segoeSegments(ctx, shown, piece) : null;
  if (!placed) return null;
  const { segments, width } = placed;
  return segments.map((s, i) => (i + 1 < segments.length ? segments[i + 1].x : width) - s.x);
}

/** Item L2k34: for printing, a piece of segoePrintAdvances's: each character's advance as the desktop's PDF has it
 *  (qtGlyphPlaces: Segoe UI's advance at Qt's whole pixel size, rounded to a whole pixel with its kerning), in the units
 *  the text is drawn in; null for any other piece. */
export function segoePrintQtAdvances(piece: TextPiece, shown: string): number[] | null {
  const widths = segoeWidths(piece);
  if (!widths || widths.length !== [...shown].length) return null;
  const font = piece.segoe!.font;
  const s = qtPixelSize(font) / SEGOE_UPEM;
  const whole = !font.hinting || font.hinting === 3;
  return widths.map(([advance, kerning]) => {
    if (advance + kerning === 0) return 0;
    const k = fixed(kerning * s);
    return whole ? Math.round(Math.round(fixed(advance * s)) + k) : fixed(advance * s) + k;
  });
}

/** Item L2k34: for printing, a piece of only spaces that is not segoePrintMoves's: where the next piece starts as the
 *  canvas draws it (segoePrintWidth) and as the desktop's PDF has it (each character's advance in its font at Qt's
 *  whole pixel size, rounded as qtGlyphPlaces); null for any other piece, or where nothing measures. */
export function segoePrintBlankWidths(piece: TextPiece, shown: string): { drawn: number; qt: number } | null {
  if (!shown || !/^\s+$/u.test(shown) || piece.notdef) return null;
  const ctx = measuring();
  const drawn = ctx ? segoePrintWidth(piece, shown) : null;
  if (!ctx || drawn === null) return null;
  ctx.font = fontOf(piece.font);
  const s = qtPixelSize(piece.font) / fontSizeOf(piece.font);
  const whole = !piece.font.hinting || piece.font.hinting === 3;
  let qt = 0;
  for (const ch of shown) {
    const w = fixed(ctx.measureText(ch).width * s);
    qt += whole ? Math.round(w) : w;
  }
  return { drawn, qt };
}

/** Item L2k8: for printing (svg.ts's text elements), a piece of the text's own font before one drawn in another font
 *  (textPieces's `next`, `shown` its characters as drawn): Segoe UI's kerning of its last with that one's first, in the
 *  units the text is drawn in, which moves the next piece; 0 for any other piece. */
export function segoePrintKerningAfter(piece: TextPiece, shown: string): number {
  const pairs = piece.next ? kerningOf(piece.font) : null;
  const units = pairs ? graphemesOf(shown) : [];
  const value = units.length ? (pairs!.get(units[units.length - 1][0] + piece.next) ?? 0) : 0;
  return value ? kerningUnits(piece.font, value) : 0;
}

/** Item L2k10: for printing (svg.ts's text elements), where a piece of a text (`shown`, its characters as drawn) has
 *  characters whose drawing is moved where Segoe UI's glyph has their ink (placedIn): each one's UTF-16 start and end
 *  in `shown` (the browser lays them out there, without ink), and their parts' outlines as the canvas fills them
 *  (fillAsSegoe), in the units the text is drawn in, y down, from the piece's start on the baseline (trueTypeOutlines's
 *  commands); and where the next piece starts, as fillText's pen. Null for any other piece, or where nothing measures. */
export function segoePrintParts(piece: TextPiece, shown: string): { ranges: [number, number][]; outline: number[]; width: number } | null {
  if (piece.notdef || piece.direction === 'rtl' || (piece.segoe && !piece.parts) || !placesOf(piece.font)) return null;
  const ctx = measuring();
  if (!ctx) return null;
  // (item L2k9: a piece drawn as Selawik's parts, each character at Segoe UI's advance)
  const kerned = piece.parts ? segoeSegments(ctx, shown, piece) : kernedSegments(ctx, shown, piece.font, piece.next);
  ctx.font = fontOf(piece.font);
  const s = fontSizeOf(piece.font) / SEGOE_UPEM;
  const ranges: [number, number][] = [];
  const outline: number[] = [];
  let from = 0;
  for (const segment of kerned?.segments ?? [{ text: shown, x: 0 }]) {
    for (const { parts, at, start, end } of placedIn(ctx, segment.text, piece.font) ?? []) {
      ranges.push([from + start, from + end]);
      for (const part of parts) {
        const [dx, dy] = [segment.x + at + part.x * s, -part.y * s];
        for (let i = 0; i < part.outline.length; ) {
          const op = part.outline[i++];
          const n = [2, 2, 4, 0, 0][op];
          outline.push(op);
          for (let k = 0; k < n; k += 2) outline.push(dx + part.outline[i + k] * s, dy - part.outline[i + k + 1] * s);
          i += n;
        }
      }
    }
    from += segment.text.length;
  }
  if (!ranges.length) return null;
  return { ranges, outline, width: kerned?.width ?? ctx.measureText(shown).width };
}

/** Item L2k10: where the next piece of a text starts from where `piece` (`shown`) starts, as the canvas draws it
 *  (fillText's pen), for printing; null where nothing measures. */
export function segoePrintWidth(piece: TextPiece, shown: string): number | null {
  const ctx = measuring();
  if (!ctx) return null;
  const placed = segoeSegments(ctx, shown, piece) ?? (piece.notdef || piece.direction === 'rtl' ? null : kernedSegments(ctx, shown, piece.font, piece.next));
  ctx.font = fontOf(piece.font);
  return placed ? placed.width : ctx.measureText(shown).width;
}

/** Item L2k2: a pair's kerning of `value` units of the em in `font`, in the units the text is drawn in (Qt's pixels at
 *  the font's whole pixel size, qtPixelSize): as Qt adds it to the glyph's advance, in 1/64 of a pixel (HarfBuzz's
 *  em_scale_x), rounded with the advance to a whole pixel with the default hinting (qtGlyphPlaces, and the engine). */
function kerningUnits(font: DrawFont, value: number): number {
  const k = fixed((value * qtPixelSize(font)) / SEGOE_UPEM);
  return !font.hinting || font.hinting === 3 ? Math.round(k) : k;
}

/** A text's graphemes (HarfBuzz's clusters, near enough), or its characters where there is no Intl.Segmenter. */
function graphemesOf(text: string): string[] {
  graphemes ??= typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  return graphemes ? Array.from(graphemes.segment(text), (s) => s.segment) : [...text];
}

/** Item L2k2: where a text drawn in a font with Segoe UI's kerning (kerningOf, the fonts the page registered) is kerned:
 *  each UTF-16 index where a pair's second grapheme starts (a grapheme's first character and the next one's, as the
 *  engine pairs HarfBuzz's clusters) and the kerning before it, in the units the text is drawn in (kerningUnits); null
 *  where no pair is kerned. `shown` is the text as the canvas draws it (shownOnCanvas: a soft hyphen out). Item L2k4:
 *  also after a character Selawik composes with another advance than Segoe UI's (segoePairs), the difference, at the
 *  text's end too. Item L2k8: and at the end the pair with `next` (textPieces's), the next piece's first. */
export function segoeCuts(shown: string, font: DrawFont, next = ''): [number, number][] | null {
  const pairs = kerningOf(font);
  if (!pairs || !shown) return null;
  const units = graphemesOf(shown);
  const cuts: [number, number][] = [];
  let at = 0;
  for (let i = 0; i < units.length; i += 1) {
    at += units[i].length;
    const after = i + 1 < units.length ? units[i + 1][0] : next;
    const value = (pairs.get(units[i][0]) ?? 0) + (after ? (pairs.get(units[i][0] + after) ?? 0) : 0);
    if (value) cuts.push([at, kerningUnits(font, value)]);
  }
  return cuts.length ? cuts : null;
}

/** Item L2k2: a text the canvas draws in a font with Segoe UI's kerning, cut where it is kerned (segoeCuts): each piece
 *  and where it starts from the text's start, and where the text ends; null where no pair is kerned (the text drawn
 *  whole). Sets the font on `ctx`. Item L2k8: `next`, segoeCuts's. */
function kernedSegments(ctx: Context, shown: string, font: DrawFont, next?: string): { segments: { text: string; x: number }[]; width: number } | null {
  const cuts = segoeCuts(shown, font, next);
  if (!cuts) return null;
  ctx.font = fontOf(font);
  const segments: { text: string; x: number }[] = [];
  let start = 0;
  let shift = 0;
  for (const [cut, k] of [...cuts, [shown.length, 0]]) {
    // (a cut at the end, item L2k4, moves only where the next piece starts)
    if (cut > start) segments.push({ text: shown.slice(start, cut), x: (start ? ctx.measureText(shown.slice(0, start)).width : 0) + shift });
    start = cut;
    shift += k;
  }
  return { segments, width: ctx.measureText(shown).width + shift };
}

/** A text with its font at `x`, `y` (the canvas's own way). */
function fillText(ctx: Context, item: DrawText, font: DrawFont): void {
  ctx.textBaseline = 'alphabetic';
  const [x, y] = item.point ?? item.rect ?? [0, 0];
  if (!item.runs && !kerningOf(font)) {
    ctx.font = fontOf(font);
    ctx.fillText(shownOnCanvas(item.text), x * UNIT, y * UNIT);
    return;
  }
  // Item L2d: each piece with its font, one after the other, as Qt draws a text whose pieces come from several fonts
  // (QPainter's drawTextItem for QFontEngineMulti). Item L2k2: a piece with Segoe UI's kerning, cut where it kerns.
  let pen = x * UNIT;
  for (const piece of textPieces(item, font, canvasPartsOf)) {
    const shown = piece.notdef ? NOTDEF.repeat([...piece.text].length) : shownOnCanvas(piece.text);
    // (item L2k5: a piece measured as Segoe UI's glyphs, each at its advance)
    const kerned = segoeSegments(ctx, shown, piece) ?? (piece.notdef || piece.direction === 'rtl' ? null : kernedSegments(ctx, shown, piece.font, piece.next));
    ctx.font = fontOf(piece.font);
    // (item L2k7: a character whose drawing is moved where Segoe UI's glyph has its ink, as its parts)
    if (kerned) {
      for (const segment of kerned.segments) fillAsSegoe(ctx, segment.text, pen + segment.x, y * UNIT, piece.font);
      pen += kerned.width;
      continue;
    }
    if (piece.direction === 'rtl') withDirection(ctx, piece.direction, () => ctx.fillText(shown, pen, y * UNIT));
    else fillAsSegoe(ctx, shown, pen, y * UNIT, piece.font);
    pen += ctx.measureText(shown).width;
  }
}

/** A piece of a text that the canvas draws alone with the same glyphs the whole text has (item L2h4): its letters, its
 *  font, where its first glyph starts from the text's start (in the text's units, kerning included), and whether it
 *  is a glyph Qt places on its own (qtGlyphOrigin's `across`). */
interface Piece {
  font: DrawFont;
  text: string;
  pen: number;
  across: boolean;
  /** A piece of the engine's right to left (item L2u3), drawn whole. */
  direction?: 'ltr' | 'rtl';
}
/** textGlyphs's pieces, by font and text; dropped with the screen's masks (a font registered again). */
const textGlyphCache = new Map<string, Piece[]>();
const TEXT_GLYPH_CACHE = 4096;
/** Right to left, where the pieces' places would not follow the text's start. */
const RIGHT_TO_LEFT = /[֐-ࣿיִ-﷿ﹰ-﻿\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
let graphemes: { segment(text: string): Iterable<{ segment: string }> } | null = null;
const textGlyphKey = (item: DrawText, font: DrawFont): string => `${fontOf(font)}\n${item.runs ? JSON.stringify(item.runs) : ''}\n${item.text}`;

/** A text's glyphs, as far as the canvas can tell them apart, each with where it starts (item L2h4): Qt's raster
 *  engine puts each glyph from its cache on its own pixel (QRasterPaintEngine::drawCachedGlyphs), so the canvas has
 *  to draw each one alone. The pieces are the text's graphemes; two of them the font shapes together (a ligature,
 *  Leland's "pp") are one piece: measured without kerning, the pair is not as wide as its two halves. Where a piece
 *  starts is the width of the text up to its end, less its own: the kerning before it included, as HarfBuzz gives it
 *  to the glyph before. A text right to left is one piece. */
function textGlyphs(ctx: Context, item: DrawText, font: DrawFont): Piece[] {
  const key = textGlyphKey(item, font);
  const known = textGlyphCache.get(key);
  if (known) return known;
  const pieces: Piece[] = [];
  let start = 0;
  for (const run of textPieces(item, font, canvasPartsOf)) {
    const shown = run.notdef ? NOTDEF.repeat([...run.text].length) : shownOnCanvas(run.text);
    if (!shown) continue;
    // Item L2k5: each of its characters alone, at Segoe UI's advance and kerning (segoeWidths), as the engine measured
    // them and the desktop places them (qtGlyphPlaces)
    const segoe = segoeWidths(run);
    const graphemes = segoe ? graphemesOf(shown) : [];
    if (segoe && graphemes.length === segoe.length) {
      const q = qtPixelSize(run.font);
      const whole = !run.font.hinting || run.font.hinting === 3;
      let pen = 0;
      graphemes.forEach((text, i) => {
        pieces.push({ font: run.font, text, pen: start + pen, across: true });
        const advance = fixed((segoe[i][0] * q) / SEGOE_UPEM);
        const kerning = fixed((segoe[i][1] * q) / SEGOE_UPEM);
        pen += whole ? Math.round(Math.round(advance) + kerning) : advance + kerning;
      });
      start += pen;
      continue;
    }
    ctx.font = fontOf(run.font);
    const units = run.direction === 'rtl' || RIGHT_TO_LEFT.test(shown) ? [shown] : graphemesOf(shown);
    const groups = [units[0]];
    // Item L2k2: Segoe UI's kerning before each group (units of the em), in a font with it: the pair of the group
    // before's first character (a ligature is one cluster) and the group's.
    const pairs = run.notdef || run.direction === 'rtl' ? null : kerningOf(run.font);
    const kerns = [0];
    // Item L2k4: each group's characters Selawik composes with another advance than Segoe UI's: the differences (units)
    const differences = [pairs?.get(units[0][0]) ?? 0];
    if (units.length > 1) {
      ctx.fontKerning = 'none';
      const alone = units.map((u) => ctx.measureText(u));
      for (let i = 1; i < units.length; i += 1) {
        const [a, b] = [alone[i - 1], alone[i]];
        const pair = ctx.measureText(units[i - 1] + units[i]);
        // The pair's width and ink box are its two halves side by side (a ligature as wide as them, Leland's "mf",
        // has another box). A space has no ink.
        const boxes = [inkBox(a, 0), inkBox(b, a.width)].filter((box) => box !== null);
        const box = inkBox(pair, 0);
        const apart =
          Math.abs(pair.width - a.width - b.width) <= 0.01 &&
          (boxes.length
            ? !!box && [0, 1, 2, 3].every((k) => Math.abs(box[k] - (k < 2 ? Math.min : Math.max)(...boxes.map((v) => v[k]))) <= 0.01)
            : !box);
        const difference = pairs?.get(units[i][0]) ?? 0;
        if (apart) {
          kerns.push(pairs?.get(groups[groups.length - 1][0] + units[i][0]) ?? 0);
          groups.push(units[i]);
          differences.push(difference);
        } else {
          groups[groups.length - 1] += units[i];
          differences[differences.length - 1] += difference;
        }
      }
      ctx.fontKerning = 'auto';
    }
    // One piece of several letters is the whole run, as before (item L2h3): only a glyph alone is placed across.
    const across = groups.length > 1 || units.length === 1;
    // The canvas's advances are the font's at fontSizeOf; Qt's are at its whole pixel size (qtPixelSize), each one
    // rounded to a whole pixel with the default hinting, kerning apart, as qtGlyphPlaces (the desktop's SVG, item L6q).
    // FreeType has them in 1/64 first, so a half pixel is rounded up (500 units at 133 pixels a 1000: 67).
    const ratio = qtPixelSize(run.font) / fontSizeOf(run.font) || 1;
    const whole = !run.font.hinting || run.font.hinting === 3;
    const alone = groups.map((text) => ctx.measureText(text).width);
    // (a group's own advance, item L2k4: Segoe UI's for a character Selawik composes, its difference in the canvas's units)
    const own = alone.map((width, i) => width + (differences[i] * fontSizeOf(run.font)) / SEGOE_UPEM);
    const advance = (i: number) => (whole ? Math.round(fixed(own[i] * ratio)) : fixed(own[i] * ratio));
    let prefix = '';
    let before = 0;
    let pen = 0;
    groups.forEach((text, i) => {
      prefix += text;
      const at = i ? ctx.measureText(prefix).width - alone[i] : 0;
      if (i) {
        // (and Segoe UI's, item L2k2, as HarfBuzz scales it: hb_font_t::em_scale_x)
        const kerning = fixed((at - before - alone[i - 1]) * ratio) + fixed((kerns[i] * qtPixelSize(run.font)) / SEGOE_UPEM);
        pen += whole ? Math.round(advance(i - 1) + kerning) : advance(i - 1) + kerning;
      }
      before = at;
      pieces.push(run.direction === 'rtl' ? { font: run.font, text, pen: start + pen, across, direction: 'rtl' } : { font: run.font, text, pen: start + pen, across });
    });
    // (item L2k8: the last group's kerning with the next piece's first, drawn in another font)
    const last = alone.length - 1;
    const end = pairs && run.next ? fixed(((pairs.get(groups[last][0] + run.next) ?? 0) * qtPixelSize(run.font)) / SEGOE_UPEM) : 0;
    start += pen + (end ? (whole ? Math.round(advance(last) + end) : advance(last) + end) : advance(last));
  }
  if (textGlyphCache.size >= TEXT_GLYPH_CACHE) textGlyphCache.clear();
  textGlyphCache.set(key, pieces);
  return pieces;
}

/** A measured text's ink box from `x`: [left, top, right, bottom], or null with no ink (a space). */
function inkBox(m: TextMetrics, x: number): [number, number, number, number] | null {
  const box: [number, number, number, number] = [x - m.actualBoundingBoxLeft, -m.actualBoundingBoxAscent, x + m.actualBoundingBoxRight, m.actualBoundingBoxDescent];
  return box[2] > box[0] && box[3] > box[1] ? box : null;
}

/** A text's pieces (textGlyphs), each drawn from `x` plus its pen, at `y`, moved by its shift (in the text's units). */
function fillPieces(ctx: Context, pieces: Piece[], x: number, y: number, shifts: [number, number][]): void {
  ctx.textBaseline = 'alphabetic';
  pieces.forEach((piece, i) => {
    ctx.font = fontOf(piece.font);
    // (item L2k7: a character whose drawing is moved, as its parts)
    if (piece.direction === 'rtl') withDirection(ctx, piece.direction, () => ctx.fillText(piece.text, x + piece.pen + shifts[i][0], y + shifts[i][1]));
    else fillAsSegoe(ctx, piece.text, x + piece.pen + shifts[i][0], y + shifts[i][1], piece.font);
  });
}

/** The box a text's ink is in, in the units it is drawn in: [left, top, right, bottom]. */
function textBox(ctx: Context, item: DrawText, font: DrawFont): [number, number, number, number] {
  const [x, y] = item.point ?? item.rect ?? [0, 0];
  let pen = x * UNIT;
  let box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const piece of textPieces(item, font, canvasPartsOf)) {
    const shown = piece.notdef ? NOTDEF.repeat([...piece.text].length) : shownOnCanvas(piece.text);
    // Item L2k2: a piece with Segoe UI's kerning, each of its kerned segments where it is drawn (item L2k5: and one
    // measured as Segoe UI's glyphs, each character)
    const kerned = segoeSegments(ctx, shown, piece) ?? (piece.notdef || piece.direction === 'rtl' ? null : kernedSegments(ctx, shown, piece.font, piece.next));
    ctx.font = fontOf(piece.font);
    let width = 0;
    for (const segment of kerned?.segments ?? [{ text: shown, x: 0 }]) {
      const m = withDirection(ctx, piece.direction, () => ctx.measureText(segment.text));
      // (item L2k9: a piece drawn as Selawik's parts has only their ink: the font has not its characters)
      if (!piece.parts) {
        box = [
          Math.min(box[0], pen + segment.x - m.actualBoundingBoxLeft),
          Math.min(box[1], y * UNIT - m.actualBoundingBoxAscent),
          Math.max(box[2], pen + segment.x + m.actualBoundingBoxRight),
          Math.max(box[3], y * UNIT + m.actualBoundingBoxDescent),
        ];
      }
      // (item L2k7: and the moved parts of its characters drawn so)
      const moved = piece.direction === 'rtl' ? null : placedBox(ctx, segment.text, piece.font);
      if (moved) {
        const [l, t, r, d] = moved;
        box = [Math.min(box[0], pen + segment.x + l), Math.min(box[1], y * UNIT + t), Math.max(box[2], pen + segment.x + r), Math.max(box[3], y * UNIT + d)];
      }
      width = m.width;
    }
    pen += kerned ? kerned.width : width;
  }
  return box;
}

/** Qt draws a glyph up to 64 pixels from its glyph cache, and a bigger one as a path (QPaintEngineEx's
 *  shouldDrawCachedGlyphs, QT_MAX_CACHED_GLYPH_SIZE). The desktop's fonts are in Qt's FreeType engine (svg.ts). */
const QT_MAX_CACHED_GLYPH = 64;
/** The gamma Qt blends a glyph from its cache with on Windows (colorProfileForA8Text: "hard-coded for Windows text
 *  rendering"), for a font whose FreeType driver darkens its stems (CFF: QFontEngineFT::expectsGammaCorrectedBlending,
 *  with the darkening Qt turns on in qt_getFreetype). The darkening itself adds nothing above about 2 points (item
 *  L2h3): FreeType works it out at the font's own pixel size, which the desktop's painter makes the point size at 1200
 *  dpi (Painter::applyFontSizeScaling), not at the size it lands on the page (the painter's scale, FT_Set_Transform). */
const QT_TEXT_GAMMA = 2.31;

/** Where Qt's raster engine puts a glyph from its cache (QRasterPaintEngine::drawCachedGlyphs, item L2h3), from where
 *  it would start on the page, in pixels: down to the nearest whole pixel (no vertical subpixel positions), and across
 *  down to a whole pixel plus, for a font with no or vertical hinting (QFontEngineFT::supportsHorizontalSubPixelPositions:
 *  the music fonts), the quarter of a pixel it is in (QFontEngine::subPixelPositionFor). Qt places each glyph so: the
 *  height holds for a whole text on one line; across only for a text of one glyph (`across`), as the rest of a text's
 *  glyphs follow its first here (item L2h4). */
function qtGlyphOrigin(x: number, y: number, font: DrawFont, across: boolean): [number, number] {
  const fx = Math.round(x * 64) / 64; // QFixed, 26.6
  let sx = fx;
  if (across) {
    sx = Math.floor(fx);
    if ((font.hinting === 1 || font.hinting === 2) && fx !== 0) sx += Math.floor((fx - Math.floor(fx) + 1 / 64) * 4) / 4;
  }
  return [sx, Math.floor(Math.round(y * 64) / 64 + 0.5)];
}

/** Whether a text is drawn as one glyph from one font (a symbol, a single letter): then qtGlyphOrigin also holds across. */
const oneGlyph = (item: DrawText): boolean => !item.runs && [...shownOnCanvas(item.text)].length === 1;
/** Above this many pixels Chromium's Skia draws a glyph as a path (kSkSideTooBigForAtlas); up to it, from a mask it
 *  darkens at the edges (its text contrast and gamma), which Qt does not. */
const SKIA_MAX_MASK_GLYPH = 256;
/** The most pixels glyphsAsQt draws one text in, made bigger (64 MB). */
const MAX_GLYPH_PIXELS = 16_000_000;
let toLinear: Float32Array | null = null;
/** A canvas for one text at a time (glyphsAsQt), of the same kind as the one drawn on, so it has the same fonts. */
let glyphCanvas: Context | null = null;

/** #RRGGBB or #RRGGBBAA as [r, g, b, a] from 0 to 255. */
function rgba(color: string): [number, number, number, number] | null {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [v >> 16, (v >> 8) & 255, v & 255, m[2] ? parseInt(m[2], 16) : 255];
}

/** Each 8-bit value in linear light, with Qt's text gamma. */
function linearTable(): Float32Array {
  if (!toLinear) {
    toLinear = new Float32Array(256);
    for (let i = 0; i < 256; i += 1) toLinear[i] = Math.pow(i / 255, QT_TEXT_GAMMA);
  }
  return toLinear;
}

/** The canvas glyphsAsQt draws one text in, of the same kind as `ctx`'s (so it has the same fonts), and at least
 *  `w` × `h`. */
function glyphCanvasFor(ctx: Context, w: number, h: number): Context {
  if (!glyphCanvas || glyphCanvas.canvas.width < w || glyphCanvas.canvas.height < h) {
    const cw = Math.max(w, glyphCanvas?.canvas.width ?? 0, 512);
    const ch = Math.max(h, glyphCanvas?.canvas.height ?? 0, 512);
    const onPage = typeof HTMLCanvasElement !== 'undefined' && ctx.canvas instanceof HTMLCanvasElement;
    const canvas = onPage ? Object.assign(document.createElement('canvas'), { width: cw, height: ch }) : new OffscreenCanvas(cw, ch);
    glyphCanvas = canvas.getContext('2d', { willReadFrequently: true }) as Context;
  }
  return glyphCanvas;
}

/** The pixels of a text drawn (`draw`) in black on glyphCanvas (glyphCanvasFor first) with that transform, `w` × `h`
 *  of them. */
function bigText(draw: (g: Context) => void, a: number, b: number, c: number, d: number, e: number, f: number, w: number, h: number): Uint8ClampedArray {
  const g = glyphCanvas!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(a, b, c, d, e, f);
  g.fillStyle = '#000';
  draw(g);
  return g.getImageData(0, 0, w, h).data;
}

/** A text drawn as Qt's raster engine draws it in the desktop app's PNG and video (item L2h). Qt fills each glyph's
 *  outline: the canvas draws the text `k` times bigger, where Skia fills the outlines too, and each pixel's coverage
 *  is the mean of its k×k. A glyph of a CFF font up to 64 pixels comes from Qt's glyph cache and is blended into an
 *  opaque pixel in linear light (qt_alphamapblit_argb32's grayBlendPixel, with the 2.31 gamma), so its edges are
 *  lighter; any other, a pixel not opaque, or a whole coverage the usual way (blend_pixel). A glyph from the cache
 *  starts where Qt puts it (qtGlyphOrigin), which shifts the light edges. False where the canvas's own text is
 *  already that (a glyph above 256 pixels) or the colour is not one the engine writes: then the canvas draws it. */
function glyphsAsQt(ctx: Context, item: DrawText, state: DrawState): boolean {
  const m = ctx.getTransform();
  const em = fontSizeOf(state.font) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  if (!(em > 0) || em > SKIA_MAX_MASK_GLYPH) return false;
  const color = rgba(state.pen.color);
  if (!color) return false;
  if (color[3] === 0) return true;
  const [x0, y0, x1, y1] = textBox(ctx, item, state.font);
  if (!(x1 > x0 && y1 > y0)) return true;
  const xs = [x0, x1, x1, x0].map((x, i) => m.a * x + m.c * [y0, y0, y1, y1][i] + m.e);
  const ys = [x0, x1, x1, x0].map((x, i) => m.b * x + m.d * [y0, y0, y1, y1][i] + m.f);
  const left = Math.max(0, Math.floor(Math.min(...xs)) - 1);
  const top = Math.max(0, Math.floor(Math.min(...ys)) - 1);
  const right = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xs)) + 1);
  const bottom = Math.min(ctx.canvas.height, Math.ceil(Math.max(...ys)) + 1);
  const w = right - left;
  const h = bottom - top;
  if (w <= 0 || h <= 0) return true;
  // How much bigger, so the glyphs are above Skia's masks; less for a text too long for that (then a little darker).
  let k = Math.floor(SKIA_MAX_MASK_GLYPH / em) + 1;
  while (k > 1 && w * h * k * k > MAX_GLYPH_PIXELS) k -= 1;
  const kw = w * k;
  const kh = h * k;
  // From the glyph cache: each glyph moved to where Qt puts it (less than a pixel, inside the box's margin), item
  // L2h4, also in a turned text (Qt maps each glyph's place, QFontEngine::getGlyphPositions).
  let dx = 0;
  let dy = 0;
  let draw = (g: Context) => fillText(g, item, state.font);
  const det = m.a * m.d - m.b * m.c;
  if (em <= QT_MAX_CACHED_GLYPH && det !== 0) {
    const [x, y] = item.point ?? item.rect ?? [0, 0];
    const ox = (m.a * x + m.c * y) * UNIT + m.e;
    const oy = (m.b * x + m.d * y) * UNIT + m.f;
    const pieces = textGlyphs(ctx, item, state.font);
    if (pieces.length > 1) {
      // Each piece's move on the page, back in the text's own units.
      const shifts = pieces.map((p): [number, number] => {
        const [gx, gy] = [ox + m.a * p.pen, oy + m.b * p.pen];
        const [sx, sy] = qtGlyphOrigin(gx, gy, state.font, p.across);
        return [(m.d * (sx - gx) - m.c * (sy - gy)) / det, (m.a * (sy - gy) - m.b * (sx - gx)) / det];
      });
      draw = (g) => fillPieces(g, pieces, x * UNIT, y * UNIT, shifts);
    } else if ((m.b === 0 && m.c === 0) || oneGlyph(item)) {
      const [sx, sy] = qtGlyphOrigin(ox, oy, state.font, oneGlyph(item));
      dx = sx - ox;
      dy = sy - oy;
    }
  }

  glyphCanvasFor(ctx, kw, kh);
  const big = bigText(draw, k * m.a, k * m.b, k * m.c, k * m.d, k * (m.e - left + dx), k * (m.f - top + dy), kw, kh);
  // Each pixel's coverage, from 0 to 1.
  const coverage = new Float32Array(w * h);
  for (let y = 0; y < kh; y += 1) {
    const row = Math.floor(y / k) * w;
    for (let x = 0, at = y * kw * 4 + 3; x < kw; x += 1, at += 4) if (big[at]) coverage[row + Math.floor(x / k)] += big[at];
  }
  const whole = 255 * k * k;

  const image = ctx.getImageData(left, top, w, h);
  const d = image.data;
  const lin = linearTable();
  const back = (v: number) => Math.round(255 * Math.pow(v, 1 / QT_TEXT_GAMMA));
  const linear = em <= QT_MAX_CACHED_GLYPH && !!faceFor(state.font)?.cff;
  const [r, gr, b, a] = color;
  const sa = a / 255;
  for (let p = 0, i = 0; p < coverage.length; p += 1, i += 4) {
    // Qt's coverage is 8 bits (an alpha map, or the rasterizer's spans).
    const c = Math.round((coverage[p] / whole) * 255);
    if (c === 0) continue;
    const da = d[i + 3];
    if (!linear || c === 255 || da < 255) {
      // blend_pixel: source over, with the coverage as the alpha
      const s = (c / 255) * sa;
      const outA = s + (da / 255) * (1 - s);
      const rest = ((da / 255) * (1 - s)) / outA;
      d[i] = Math.round(r * (s / outA) + d[i] * rest);
      d[i + 1] = Math.round(gr * (s / outA) + d[i + 1] * rest);
      d[i + 2] = Math.round(b * (s / outA) + d[i + 2] * rest);
      d[i + 3] = Math.round(outA * 255);
      continue;
    }
    // A colour not opaque: first over the pixel whole, then that blended with the coverage (as Qt).
    const sr = a === 255 ? r : r * sa + d[i] * (1 - sa);
    const sg = a === 255 ? gr : gr * sa + d[i + 1] * (1 - sa);
    const sb = a === 255 ? b : b * sa + d[i + 2] * (1 - sa);
    const f = c / 255;
    d[i] = back(lin[Math.round(sr)] * f + lin[d[i]] * (1 - f));
    d[i + 1] = back(lin[Math.round(sg)] * f + lin[d[i + 1]] * (1 - f));
    d[i + 2] = back(lin[Math.round(sb)] * f + lin[d[i + 2]] * (1 - f));
  }
  ctx.putImageData(image, left, top);
  return true;
}

/** Where the screen puts a text's mask: in quarters of a pixel across and down (a glyph from Qt's cache: in quarters
 *  across, or whole pixels, and whole pixels down, qtGlyphOrigin). */
const SUBPIXEL = 4;
/** The most pixels the screen's text masks keep (8 MB; `triumph` at 100% takes 0.2 MB a page), the least used
 *  dropped first. */
const MASK_PIXELS = 2_000_000;
/** A text's mask (textMask): its pixels from its whole pixel `x`, `y` from the text's start, or none with no ink. */
interface TextMask {
  /** An ImageBitmap, or a canvas where there is no OffscreenCanvas (WebKit before 16.4). */
  image: ImageBitmap | HTMLCanvasElement | null;
  x: number;
  y: number;
  pixels: number;
  /** Too big to make: drawn as the canvas draws it. */
  canvas?: boolean;
}
const textMasks = new Map<string, TextMask>();
let textMaskPixels = 0;
/** maskPixels's tables, by colour and blending. */
const maskTables = new Map<string, Uint32Array>();

/** The masks a drawing left to be made after it (glyphsFromMask), and the scale they are for. */
const maskQueue = new Map<string, () => void>();
let maskQueueScale = '';
let makingMasks: Promise<void> | null = null;
/** How long makeTextMasks works at a time before it lets the page take input and draw a frame. */
const MASK_SLICE_MS = 4;

/** Drops the screen's text masks (glyphsFromMask). */
export function forgetTextMasks(): void {
  for (const mask of textMasks.values()) dropImage(mask.image);
  textMasks.clear();
  textMaskPixels = 0;
  maskQueue.clear();
  textGlyphCache.clear();
}

/** Gives a mask's pixels back. */
function dropImage(image: TextMask['image'] | undefined): void {
  if (image && 'close' in image) image.close();
}

/** Keeps a mask just made, dropping the least used ones past MASK_PIXELS. */
function keepMask(key: string, mask: TextMask): TextMask {
  const before = textMasks.get(key);
  if (before) {
    dropImage(before.image);
    textMaskPixels -= before.pixels;
    textMasks.delete(key);
  }
  textMasks.set(key, mask);
  textMaskPixels += mask.pixels;
  for (const [old, kept] of textMasks) {
    if (textMaskPixels <= MASK_PIXELS || old === key) break;
    dropImage(kept.image);
    textMaskPixels -= kept.pixels;
    textMasks.delete(old);
  }
  return mask;
}

/** Makes the text masks the screen's drawings left (drawPage gave false), a few milliseconds at a time; then the page
 *  drawn again has its texts as the PNG's. A drawing at another scale drops the ones not made yet. */
export function makeTextMasks(): Promise<void> {
  makingMasks ??= (async () => {
    while (maskQueue.size) {
      await new Promise((done) => setTimeout(done, 0));
      const until = performance.now() + MASK_SLICE_MS;
      for (const [key, make] of maskQueue) {
        maskQueue.delete(key);
        if (!textMasks.has(key)) make();
        if (performance.now() > until) break;
      }
    }
  })().finally(() => (makingMasks = null));
  return makingMasks;
}

/** A text as glyphsAsQt draws it, for the screen (item L2h2): the same coverage, k times bigger and averaged, and the
 *  same blending over white, made once per text, font, scale, colour and quarter pixel of its start (a note head is
 *  the same mask wherever it is) and then only copied onto the page. Over anything not white, an ordinary blend of
 *  that mask (glyphsAsQt reads the page back, which the screen's canvas makes slow). False where glyphsAsQt draws the
 *  canvas's own text, or the text is turned. */
function glyphsFromMask(ctx: Context, item: DrawText, state: DrawState, view: View): boolean {
  const m = ctx.getTransform();
  if (m.b !== 0 || m.c !== 0 || !(m.a > 0) || !(m.d > 0)) return false;
  const em = fontSizeOf(state.font) * Math.sqrt(m.a * m.d);
  if (!(em > 0) || em > SKIA_MAX_MASK_GLYPH) return false;
  const color = rgba(state.pen.color);
  if (!color) return false;
  if (color[3] === 0) return true;
  if (em <= QT_MAX_CACHED_GLYPH && !textGlyphCache.has(textGlyphKey(item, state.font)) && view.maskMs >= view.maskBudget) {
    // Measuring the glyphs (textGlyphs) is part of making the mask: after the drawing, with the mask.
    maskQueue.set(`${m.a} ${m.d} ${m.e} ${m.f} ${item.point ?? item.rect} ${state.pen.color}\n${textGlyphKey(item, state.font)}`, () => {
      const { key, make } = maskPlace(ctx, item, state, m, em, color);
      if (!textMasks.has(key)) make();
    });
    view.textsLeft = true;
    return false;
  }
  const started = performance.now();
  const { key, ix, iy, make } = maskPlace(ctx, item, state, m, em, color);
  view.maskMs += performance.now() - started;
  let mask = textMasks.get(key);
  if (mask) {
    textMasks.delete(key);
    textMasks.set(key, mask);
  } else {
    if (view.maskMs >= view.maskBudget) {
      // Made after the drawing (makeTextMasks); until then, the canvas's own text.
      maskQueue.set(key, make);
      view.textsLeft = true;
      return false;
    }
    const making = performance.now();
    mask = make();
    view.maskMs += performance.now() - making;
  }
  if (mask.canvas) return false;
  if (mask.image) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(mask.image, ix + mask.x, iy + mask.y);
    ctx.setTransform(m);
  }
  return true;
}

/** Where glyphsFromMask puts a text's mask (its whole pixel `ix`, `iy`), the mask's key, and how to make it. From the
 *  glyph cache: where Qt starts it, in quarters across and whole pixels down (as glyphsAsQt); a text of several
 *  glyphs, each glyph where Qt puts it, in quarters of a pixel from the text's first pixel (item L2h4). */
function maskPlace(ctx: Context, item: DrawText, state: DrawState, m: DOMMatrix, em: number, color: number[]): { key: string; ix: number; iy: number; make: () => TextMask } {
  const [x, y] = item.point ?? item.rect ?? [0, 0];
  let ox = m.a * x * UNIT + m.e;
  let oy = m.d * y * UNIT + m.f;
  let pieces: Piece[] | null = null;
  let places: number[] = [];
  if (em <= QT_MAX_CACHED_GLYPH) {
    pieces = textGlyphs(ctx, item, state.font);
    if (pieces.length > 1) {
      const start = Math.floor(ox);
      places = pieces.map((p) => {
        const at = ox + m.a * p.pen;
        return Math.round((qtGlyphOrigin(at, oy, state.font, p.across)[0] - start) * SUBPIXEL) / SUBPIXEL;
      });
      ox = start;
      oy = qtGlyphOrigin(ox, oy, state.font, false)[1];
    } else {
      pieces = null;
      [ox, oy] = qtGlyphOrigin(ox, oy, state.font, oneGlyph(item));
    }
  }
  let ix = Math.floor(ox);
  let iy = Math.floor(oy);
  let qx = Math.round((ox - ix) * SUBPIXEL);
  let qy = Math.round((oy - iy) * SUBPIXEL);
  if (qx === SUBPIXEL) [ix, qx] = [ix + 1, 0];
  if (qy === SUBPIXEL) [iy, qy] = [iy + 1, 0];
  const key = `${m.a} ${m.d} ${qx} ${qy} ${places.join(' ')} ${state.pen.color} ${fontOf(state.font)} ${item.runs ? JSON.stringify(item.runs) : ''}\n${item.text}`;
  const make = () => keepMask(key, textMask(ctx, item, state, m.a, m.d, qx / SUBPIXEL, qy / SUBPIXEL, em, color, pieces, places));
  return { key, ix, iy, make };
}

/** glyphsFromMask's mask of a text that starts `fx`, `fy` of a pixel into its pixel, `sx` and `sy` pixels per unit:
 *  each pixel the colour and alpha that give glyphsAsQt's pixel over white. With `pieces`, each drawn alone from
 *  its place in `places`, in pixels from the text's pixel (item L2h4). */
function textMask(
  ctx: Context,
  item: DrawText,
  state: DrawState,
  sx: number,
  sy: number,
  fx: number,
  fy: number,
  em: number,
  color: number[],
  pieces: Piece[] | null,
  places: number[],
): TextMask {
  const g = glyphCanvasFor(ctx, 1, 1);
  const [x, y] = item.point ?? item.rect ?? [0, 0];
  const [x0, y0, x1, y1] = textBox(g, item, state.font);
  const none = { image: null, x: 0, y: 0, pixels: 0 };
  if (!(x1 > x0 && y1 > y0)) return none;
  // A piece is moved less than a pixel either way from where the text puts it.
  const margin = pieces ? 2 : 1;
  const left = Math.floor(sx * (x0 - x * UNIT) + fx) - margin;
  const top = Math.floor(sy * (y0 - y * UNIT) + fy) - 1;
  const w = Math.ceil(sx * (x1 - x * UNIT) + fx) + margin - left;
  const h = Math.ceil(sy * (y1 - y * UNIT) + fy) + 1 - top;
  // Only k times taller: Skia fills the outline when either side of a glyph is above 256 pixels
  // (SkStrikeSpec::ShouldDrawAsPath), so across it already gives the coverage, and k times fewer pixels to average.
  const k = Math.floor(SKIA_MAX_MASK_GLYPH / em) + 1;
  if (w * h * k > MAX_GLYPH_PIXELS) return { ...none, canvas: true };
  const kh = h * k;
  glyphCanvasFor(ctx, w, kh);
  const draw = pieces
    ? (c: Context) => fillPieces(c, pieces, x * UNIT, y * UNIT, pieces.map((p, i): [number, number] => [(places[i] - fx) / sx - p.pen, 0]))
    : (c: Context) => fillText(c, item, state.font);
  const big = bigText(draw, sx, 0, 0, k * sy, fx - left - sx * x * UNIT, k * (fy - top - sy * y * UNIT), w, kh);

  const pixel = maskPixels(color, em <= QT_MAX_CACHED_GLYPH && !!faceFor(state.font)?.cff);
  const out = new ImageData(w, h);
  const d = new Uint32Array(out.data.buffer);
  const whole = 255 * k;
  let ink = false;
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      let sum = 0;
      for (let v = row * k, at = (v * w + col) * 4 + 3; v < row * k + k; v += 1, at += w * 4) sum += big[at];
      if (sum === 0) continue;
      ink = true;
      d[row * w + col] = pixel[Math.round((sum / whole) * 255)];
    }
  }
  if (!ink) return none;
  if (typeof OffscreenCanvas === 'undefined') {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvas.getContext('2d')!.putImageData(out, 0, 0);
    return { image: canvas, x: left, y: top, pixels: w * h };
  }
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  return { image: canvas.transferToImageBitmap(), x: left, y: top, pixels: w * h };
}

/** textMask's pixel for each coverage from 0 to 255 (as RGBA bytes in one number, the machine's order): the colour
 *  and alpha that give glyphsAsQt's pixel over white, in linear light (`linear`) or as an ordinary blend. */
function maskPixels(color: number[], linear: boolean): Uint32Array {
  const key = `${color.join(' ')} ${linear}`;
  let table = maskTables.get(key);
  if (table) return table;
  if (maskTables.size > 64) maskTables.clear();
  table = new Uint32Array(256);
  maskTables.set(key, table);
  const bytes = new Uint8ClampedArray(table.buffer);
  const lin = linearTable();
  const back = (v: number) => Math.round(255 * Math.pow(v, 1 / QT_TEXT_GAMMA));
  const [r, g, b, a] = color;
  const sa = a / 255;
  // The colour over white, as glyphsAsQt blends a colour not opaque before the coverage.
  const over = [r, g, b].map((v) => Math.round(v * sa + 255 * (1 - sa)));
  for (let c = 1; c < 256; c += 1) {
    const i = c * 4;
    if (!linear || c === 255) {
      bytes.set([r, g, b, Math.round(c * sa)], i);
      continue;
    }
    const f = c / 255;
    const want = over.map((v) => back(lin[v] * f + (1 - f)));
    const alpha = Math.max(...want.map((v) => 255 - v));
    if (alpha > 0) bytes.set([...want.map((v) => Math.round(255 - ((255 - v) * 255) / alpha)), alpha], i);
  }
  return table;
}

function drawData(ctx: Context, data: DrawData, states: Record<number, DrawState>, base: DOMMatrix, view: View, images?: Map<string, Decoded>): void {
  const state = states[data.state];
  if (!state) return;
  const t = state.transform.map((v) => v * UNIT);
  ctx.setTransform(base);
  ctx.transform(t[0], t[1], t[3], t[4], t[6], t[7]);

  for (const item of data.paths ?? []) {
    tracePath(ctx, item.path.elements);
    const rule: CanvasFillRule = item.path.fillRule === 0 ? 'evenodd' : 'nonzero';
    if (item.mode !== STROKE && applyBrush(ctx, item.brush)) ctx.fill(rule);
    if (item.mode !== FILL && applyPen(ctx, item.pen)) ctx.stroke();
  }

  for (const item of data.polygons ?? []) {
    ctx.beginPath();
    item.polygon.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * UNIT, y * UNIT) : ctx.lineTo(x * UNIT, y * UNIT)));
    if (item.mode !== POLYLINE) {
      ctx.closePath();
      if (applyBrush(ctx, state.brush)) ctx.fill(item.mode === 0 ? 'evenodd' : 'nonzero');
    }
    if (applyPen(ctx, state.pen)) ctx.stroke();
  }

  for (const item of data.texts ?? []) {
    if (view.qtText ? glyphsAsQt(ctx, item, state) : glyphsFromMask(ctx, item, state, view)) continue;
    ctx.fillStyle = state.pen.color;
    fillText(ctx, item, state.font);
  }

  // An image: its pixels stretched over pmSize, as Qt's drawPixmap draws it (TDraw::draw(Image) gives the scale).
  for (const item of data.pixmaps ?? []) {
    let image = item.data && item.point ? images?.get(item.data) : undefined;
    if (!image) continue;
    if (item.tiles?.length || item.filters?.length) {
      // Its tiles at this resolution (item L4w3) and its filters drawn as Qt here (item L4w4), or the 1200 dpi tiles and
      // the browser's filters until loadImages makes them.
      const tiled = tiledImages.get(item);
      if (tiled?.key === madeFor(item, state, view.sx, view.sy, view.left, view.top).key) image = tiled.image ?? image;
      else view.untiled = true;
    }
    const [x, y] = item.point!;
    // A raster image to the nearest pixel (item L4t), as the desktop draws it: QPixmap::scaled's FastTransformation on
    // the screen (QImageProvider::scaled), and no SmoothPixmapTransform when printing. An SVG image stays vectors.
    const raster = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;
    if (raster) ctx.imageSmoothingEnabled = false;
    // An SVG image's drawing past its box too, as Qt draws it without a clip (item L4w9).
    ctx.drawImage(image, ...pixmapRect(item, x * UNIT, y * UNIT));
    if (raster) ctx.imageSmoothingEnabled = true;
  }
}

function drawItem(ctx: Context, item: DrawItem, states: Record<number, DrawState>, base: DOMMatrix, view: View, images?: Map<string, Decoded>): void {
  for (const data of item.datas ?? []) drawData(ctx, data, states, base, view, images);
  for (const child of item.children ?? []) drawItem(ctx, child, states, base, view, images);
}

/** Draws the page with `scale` canvas pixels per engine unit (1 gives 360 dpi). With `left` and `top`, the canvas
 *  holds only the piece of the page from that pixel on (a tile of an image too big for one canvas). With `scaleY`,
 *  another scale down than across (a video frame, whose painter rounds the page's width and height apart). The page's
 *  images are drawn when loadImages has decoded them. False when an SVG image's pattern tiles or filters were not made
 *  for this scale and place (loadImages with them, then draw again); they are drawn at 1200 dpi and by the browser. *  With `qtText`, the texts are blended as the desktop's PNG and video blend them (item L2h, glyphsAsQt): it reads
 *  the canvas back, so a canvas made with willReadFrequently. Without it, as the screen draws them (item L2h2,
 *  glyphsFromMask), spending at most `maskBudget` milliseconds making masks: the texts left are drawn by the canvas
 *  and drawPage gives false too (makeTextMasks, then draw again). */
export function drawPage(ctx: Context, page: DrawPage, scale = 1, left = 0, top = 0, scaleY = scale, qtText = false, maskBudget = Infinity): boolean {
  if (!qtText && maskQueueScale !== `${scale} ${scaleY}`) {
    maskQueue.clear();
    maskQueueScale = `${scale} ${scaleY}`;
  }
  ctx.save();
  ctx.setTransform(scale, 0, 0, scaleY, -left, -top);
  const base = ctx.getTransform();
  const view: View = { sx: scale, sy: scaleY, left, top, untiled: false, qtText, maskBudget, maskMs: 0, textsLeft: false };
  drawItem(ctx, page.item, page.states, base, view, decodedImages.get(page));
  ctx.restore();
  return !view.untiled && !view.textsLeft;
}

const BOLD = 75;

export interface FontStyle {
  family: string;
  bold: boolean;
  italic: boolean;
  type: number;
}

/** Family and style of every font a page uses, for loading them before drawing: also, as a family, the font file a
 *  piece of a text is drawn with (item L2d). */
export function fontStylesOf(page: DrawPage): FontStyle[] {
  const styles = new Map<string, FontStyle>();
  const add = (font: DrawFont) => {
    const style = { family: font.family, bold: font.weight >= BOLD, italic: Boolean(font.italic), type: font.type ?? 0 };
    styles.set(JSON.stringify(style), style);
  };
  for (const { font } of Object.values(page.states)) add(font);
  const walk = (item: DrawItem) => {
    for (const d of item.datas ?? []) {
      const state = page.states[d.state];
      for (const text of d.texts ?? []) {
        if (state && text.runs) for (const [, , file] of text.runs) if (file) add({ ...state.font, family: file });
      }
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  return [...styles.values()];
}

/** A font file as the engine resolved it (leve_font_file): whether the file itself is bold or italic. */
export interface FaceFile {
  file: string;
  bold: boolean;
  italic: boolean;
  /** The family is not known: this is the default font (item L4v). */
  substituted?: boolean;
}

/** What the browser imitates when a text asks for a style its font file has not (Chromium's synthetic bold and
 *  italic, measured on its canvas): the outline grows by a stroke of 1/32 of the size, and slants by 1/4. */
export const SYNTHETIC_SLANT = 0.25;
export const syntheticBoldStroke = (size: number): number => size / 32;
export function synthesized(font: DrawFont, face: FaceFile): { bold: boolean; italic: boolean } {
  return { bold: cssWeight(font) >= 600 && !face.bold, italic: Boolean(font.italic) && !face.italic };
}

