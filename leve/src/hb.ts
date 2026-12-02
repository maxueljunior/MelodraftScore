// HarfBuzz for File > Export (item L6b): tools/leve/hb/levehb.cc, built by tools/leve/setup.sh into its own small
// WebAssembly module, downloaded only when a score is exported as PDF or SVG. It shapes text as the page's canvas
// does, gives glyph outlines, and cuts fonts down to the glyphs a PDF uses. Positions are in font units, y up.
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.
import { segoeKerningFileOf, segoePairs, segoePartFace, type DrawFont, type FaceFile } from './draw.ts';
import type { FreeType, FtFace } from './ft.ts';

export interface FontInfo {
  upem: number;
  glyphs: number;
  /** The PostScript name (may be empty). */
  name: string;
  ascent: number;
  descent: number;
  capHeight: number;
  italicAngle: number;
  bbox: [number, number, number, number];
  /** The outlines are CFF (an .otf), else TrueType. */
  cff: boolean;
}

/** One shaped glyph: its number in the font, the UTF-16 index of the text it comes from, its advance and offsets. */
export interface Glyph {
  id: number;
  cluster: number;
  advance: number;
  dx: number;
  dy: number;
}

interface HbModule {
  _lh_open(data: number, length: number): number;
  _lh_close(font: number): void;
  _lh_info(font: number): number;
  _lh_shape(font: number, text: number, length: number, out: number, capacity: number, direction: number): number;
  _lh_advances(font: number, glyphs: number, count: number, out: number): void;
  _lh_outline(font: number, glyph: number, length: number): number;
  _lh_subset(font: number, glyphs: number, count: number, length: number): number;
  _lh_unicodes(font: number, glyphs: number, count: number, out: number): void;
  _lh_free(pointer: number): void;
  _malloc(size: number): number;
  _free(pointer: number): void;
  HEAPU8: Uint8Array;
  HEAP32: Int32Array;
  HEAPU32: Uint32Array;
  HEAPF32: Float32Array;
  UTF8ToString(pointer: number): string;
}
export type CreateHarfBuzz = (options?: { locateFile?(path: string): string }) => Promise<unknown>;

export class HbFont {
  readonly info: FontInfo;
  private readonly hb: HbModule;
  private readonly ptr: number;
  private readonly shaped = new Map<string, Glyph[]>();
  private readonly outlines = new Map<number, Float32Array>();

  constructor(hb: HbModule, ptr: number) {
    this.hb = hb;
    this.ptr = ptr;
    const info = hb._lh_info(ptr);
    this.info = JSON.parse(hb.UTF8ToString(info)) as FontInfo;
    hb._lh_free(info);
  }

  /** The glyphs of `text` with HarfBuzz's default features (kerning and standard ligatures), as the canvas, from the
   *  left. In the direction HarfBuzz guesses from the text's script, or, for a piece of a text (item L2u3), in its
   *  bidi level's: 'rtl' or 'ltr', as Qt shapes each item of a text. */
  shape(text: string, direction?: 'ltr' | 'rtl'): Glyph[] {
    const key = direction ? `${direction}\u0000${text}` : text;
    const known = this.shaped.get(key);
    if (known) return known;
    const hb = this.hb;
    // hb_direction_t: HB_DIRECTION_LTR 4, HB_DIRECTION_RTL 5; 0 to guess
    const dir = direction === 'rtl' ? 5 : direction === 'ltr' ? 4 : 0;
    const input = hb._malloc(text.length * 2 + 2);
    const view = new Uint16Array(hb.HEAPU8.buffer, input, text.length);
    for (let i = 0; i < text.length; i += 1) view[i] = text.charCodeAt(i);
    let capacity = text.length + 8;
    let out = hb._malloc(capacity * 20);
    let count = hb._lh_shape(this.ptr, input, text.length, out, capacity, dir);
    if (count > capacity) {
      hb._free(out);
      capacity = count;
      out = hb._malloc(capacity * 20);
      count = hb._lh_shape(this.ptr, input, text.length, out, capacity, dir);
    }
    const glyphs: Glyph[] = [];
    const h = hb.HEAP32;
    for (let i = 0; i < count; i += 1) {
      const at = out / 4 + 5 * i;
      glyphs.push({ id: h[at], cluster: h[at + 1], advance: h[at + 2], dx: h[at + 3], dy: h[at + 4] });
    }
    hb._free(out);
    hb._free(input);
    this.shaped.set(key, glyphs);
    return glyphs;
  }

  /** The advance widths (hmtx) of these glyphs. */
  advances(ids: number[]): number[] {
    const hb = this.hb;
    const input = hb._malloc(ids.length * 4 + 4);
    const out = hb._malloc(ids.length * 4 + 4);
    hb.HEAPU32.set(ids, input / 4);
    hb._lh_advances(this.ptr, input, ids.length, out);
    const result = Array.from(hb.HEAP32.subarray(out / 4, out / 4 + ids.length));
    hb._free(input);
    hb._free(out);
    return result;
  }

  /** A glyph's outline: an op (0 move, 1 line, 2 quadratic, 3 cubic, 4 close) and then its points. */
  outline(id: number): Float32Array {
    const known = this.outlines.get(id);
    if (known) return known;
    const hb = this.hb;
    const length = hb._malloc(4);
    const data = hb._lh_outline(this.ptr, id, length);
    const n = hb.HEAP32[length / 4];
    const outline = hb.HEAPF32.slice(data / 4, data / 4 + n);
    hb._lh_free(data);
    hb._free(length);
    this.outlines.set(id, outline);
    return outline;
  }

  /** The font with only these glyphs (and .notdef), keeping their numbers; null when HarfBuzz could not cut it. */
  subset(ids: number[]): Uint8Array | null {
    const hb = this.hb;
    const input = hb._malloc(ids.length * 4 + 4);
    const length = hb._malloc(4);
    hb.HEAPU32.set(ids, input / 4);
    const data = hb._lh_subset(this.ptr, input, ids.length, length);
    const n = hb.HEAPU32[length / 4];
    const result = n ? hb.HEAPU8.slice(data, data + n) : null;
    if (data) hb._lh_free(data);
    hb._free(input);
    hb._free(length);
    return result;
  }

  /** The character of each glyph in a PDF's ToUnicode, as Qt writes it (item L6o): the first one of the Basic
   *  Multilingual Plane the font's cmap gives it, 0 for none (and for the .notdef). */
  unicodes(ids: number[]): number[] {
    const hb = this.hb;
    const input = hb._malloc(ids.length * 4 + 4);
    const out = hb._malloc(ids.length * 4 + 4);
    hb.HEAPU32.set(ids, input / 4);
    hb._lh_unicodes(this.ptr, input, ids.length, out);
    const result = Array.from(hb.HEAPU32.subarray(out / 4, out / 4 + ids.length));
    hb._free(input);
    hb._free(out);
    return result;
  }

  close(): void {
    this.hb._lh_close(this.ptr);
  }
}

export class HarfBuzz {
  private readonly hb: HbModule;

  private constructor(hb: HbModule) {
    this.hb = hb;
  }

  static async load(create: CreateHarfBuzz, locateFile?: (path: string) => string): Promise<HarfBuzz> {
    return new HarfBuzz((await create(locateFile ? { locateFile } : {})) as HbModule);
  }

  /** Opens a font file (its bytes are copied). */
  open(bytes: Uint8Array): HbFont {
    const data = this.hb._malloc(bytes.length);
    this.hb.HEAPU8.set(bytes, data);
    return new HbFont(this.hb, this.hb._lh_open(data, bytes.length));
  }
}

/** One table of an OpenType file ('CFF ', 'head'…), or null. */
export function fontTable(font: Uint8Array, tag: string): Uint8Array | null {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const count = view.getUint16(4);
  for (let i = 0; i < count; i += 1) {
    const record = 12 + 16 * i;
    const name = String.fromCharCode(font[record], font[record + 1], font[record + 2], font[record + 3]);
    if (name === tag) return font.subarray(view.getUint32(record + 8), view.getUint32(record + 8) + view.getUint32(record + 12));
  }
  return null;
}

/** What Qt's FreeType engine reads from a font file besides the glyphs: to imitate a bold or an italic (item L4x),
 *  'post' and 'OS/2'; for a textArea's lines (item L4y), the ascent and descent QFontEngine::initializeHeightMetrics
 *  takes ('hhea', overridden by OS/2's typographic metrics), in font units, and hhea's smallest right side bearing (QFontEngine::minRightBearing). */
export interface FaceMetrics {
  underlineThickness: number;
  fixedPitch: boolean;
  weightClass: number;
  ascent?: number;
  descent?: number;
  minRightBearing?: number;
  /** Item L4t2: the ascent and descent without QFont::PreferTypoLineMetrics, as QSvgNode::bounds measures a text in
   *  its own painter's font: 'hhea', overridden by OS/2's typographic metrics with USE_TYPO_METRICS, else by its
   *  Windows ones (QFontEngine::processOS2Table). */
  plainAscent?: number;
  plainDescent?: number;
}

/** A font file's FaceMetrics. */
export function faceMetrics(bytes: Uint8Array): FaceMetrics {
  const post = fontTable(bytes, 'post');
  const os2 = fontTable(bytes, 'OS/2');
  const hhea = fontTable(bytes, 'hhea');
  const view = (t: Uint8Array) => new DataView(t.buffer, t.byteOffset, t.byteLength);
  const metrics: FaceMetrics = {
    underlineThickness: post && post.length >= 16 ? view(post).getInt16(10) : 0,
    fixedPitch: !!post && post.length >= 16 && view(post).getUint32(12) !== 0,
    weightClass: os2 && os2.length >= 6 ? view(os2).getUint16(4) : 400,
  };
  if (hhea && hhea.length >= 16) {
    const v = view(hhea);
    if (v.getInt16(4) !== 0 || v.getInt16(6) !== 0) [metrics.ascent, metrics.descent] = [v.getInt16(4), -v.getInt16(6)];
    metrics.minRightBearing = v.getInt16(14);
  }
  [metrics.plainAscent, metrics.plainDescent] = [metrics.ascent, metrics.descent];
  if (os2 && os2.length >= 78) {
    const v = view(os2);
    if (v.getUint16(62) & 0x80) {
      if (v.getInt16(68) !== 0 || v.getInt16(70) !== 0) [metrics.plainAscent, metrics.plainDescent] = [v.getInt16(68), -v.getInt16(70)];
    } else if (v.getUint16(74) !== 0 || v.getUint16(76) !== 0) [metrics.plainAscent, metrics.plainDescent] = [v.getUint16(74), v.getUint16(76)];
  }
  // The typographic ones, as with QFont::PreferTypoLineMetrics: the desktop app's lines measure so in Edwin, FreeSerif,
  // FreeSans, MuseJazz Text and Liberation Sans (item L4y), none of which sets USE_TYPO_METRICS.
  if (os2 && os2.length >= 78) {
    const v = view(os2);
    if (v.getInt16(68) !== 0 || v.getInt16(70) !== 0) [metrics.ascent, metrics.descent] = [v.getInt16(68), -v.getInt16(70)];
  }
  return metrics;
}

/** A text's font: the file the engine measured it with (leve_font_file's answer), open in HarfBuzz. */
export interface Face {
  face: FaceFile;
  font: HbFont;
  metrics?: FaceMetrics;
  /** The same file open in FreeType (ft.ts), for the SVG export's outlines (item L6l2); null when FreeType could not
   *  read it, missing when not asked for. */
  ft?: FtFace | null;
  /** Item L2k2: Segoe UI's kerning, for a file of Selawik (draw.ts's segoePairs, from the table the engine read with
   *  it; see kernedAsSegoe). */
  kerning?: Map<string, number> | null;
}

/** Item L2f: the characters a copy cut to some scripts covers (its 'LEVE' table: a version, the number of ranges, and
 *  each range's first and last character), or null for a whole font. */
export function cutCoverage(bytes: Uint8Array): [number, number][] | null {
  const table = fontTable(bytes, 'LEVE');
  if (!table || table.length < 8) return null;
  const v = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const ranges: [number, number][] = [];
  for (let i = 0, n = v.getUint32(4); i < n && 16 + 8 * i <= table.length; i += 1) ranges.push([v.getUint32(8 + 8 * i), v.getUint32(12 + 8 * i)]);
  return ranges;
}

const covered = (ranges: [number, number][], text: string): boolean => {
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (!ranges.some(([first, last]) => first <= c && c <= last)) return false;
  }
  return true;
};

/** The fonts of a score, each file opened once in HarfBuzz: `faceFile` is leve_font_file (bold is Qt's weight 75 or
 *  more), `fontBytes` a file's bytes; with `ft`, also in FreeType (the SVG export, item L6l2). With a text (an SVG
 *  image's, item L4z2), a copy cut to some scripts (fonts/cut/…) that does not cover it gives the whole font in its
 *  place, as the engine reads a score's texts (L2f): the copy has the other glyphs' numbers, without their outlines. */
export function faces(
  faceFile: (family: string, bold: boolean, italic: boolean, type: number) => FaceFile | null,
  fontBytes: (file: string) => Uint8Array,
  hb: HarfBuzz,
  ft?: FreeType,
): { faceOf(font: DrawFont, text?: string): Face | null; fileOf(font: DrawFont, text?: string): FaceFile | null; close(): void } {
  const files = new Map<string, { font: HbFont; metrics: FaceMetrics; ft?: FtFace | null; coverage: [number, number][] | null; kerning?: Map<string, number> | null }>();
  const byStyle = new Map<string, Face | null>();
  const fileByStyle = new Map<string, FaceFile | null>();
  const opened = (file: string) => {
    let open = files.get(file);
    if (!open) {
      const bytes = fontBytes(file);
      open = { font: hb.open(bytes), metrics: faceMetrics(bytes), ...(ft ? { ft: ft.open(bytes) } : {}), coverage: cutCoverage(bytes) };
      files.set(file, open);
    }
    return open;
  };
  // Item L2k2: the pairs of Segoe UI's kerning of a file of Selawik, from the table the engine read with it, when first
  // asked for (an SVG image's text has its own, svgImage.ts).
  const tables = new Map<string, string | null>();
  const kerningOf = (file: string): Map<string, number> | null => {
    const open = opened(file);
    if (open.kerning !== undefined) return open.kerning;
    const table = segoeKerningFileOf(file);
    if (table && !tables.has(table)) {
      try {
        tables.set(table, new TextDecoder().decode(fontBytes(table)));
      } catch {
        tables.set(table, null);
      }
    }
    const text = table ? tables.get(table) : null;
    open.kerning = text ? segoePairs(text, file) : null;
    return open.kerning;
  };
  const fileOf = (font: DrawFont, text?: string): FaceFile | null => {
    const style = `${font.family}|${font.weight >= 75}|${Boolean(font.italic)}|${font.type ?? 0}`;
    let file = fileByStyle.get(style);
    if (file === undefined) {
      // (item L2k18: a file of another font a part of a character's drawing is a glyph of, which the engine knows not)
      file = segoePartFace(font.family) ?? faceFile(font.family, font.weight >= 75, Boolean(font.italic), font.type ?? 0);
      fileByStyle.set(style, file);
    }
    if (!file || !text || !file.file.includes('fonts/cut/')) return file;
    const coverage = opened(file.file).coverage;
    return coverage && !covered(coverage, text) ? { ...file, file: file.file.replace('fonts/cut/', 'fonts/') } : file;
  };
  return {
    fileOf,
    faceOf(font, text) {
      const file = fileOf(font, text);
      const key = `${font.family}|${font.weight >= 75}|${Boolean(font.italic)}|${font.type ?? 0}|${file?.file}`;
      let face = byStyle.get(key);
      if (face === undefined) {
        const open = file ? opened(file.file) : undefined;
        face =
          file && open
            ? {
                face: file,
                font: open.font,
                metrics: open.metrics,
                ...(ft ? { ft: open.ft } : {}),
                get kerning() {
                  return kerningOf(file.file);
                },
              }
            : null;
        byStyle.set(key, face);
      }
      return face;
    },
    close() {
      for (const { font, ft: open } of files.values()) {
        font.close();
        open?.close();
      }
    },
  };
}
