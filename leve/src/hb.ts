// HarfBuzz for File > Export (item L6b): tools/leve/hb/levehb.cc, built by tools/leve/setup.sh into its own small
// WebAssembly module, downloaded only when a score is exported as PDF or SVG. It shapes text as the page's canvas
// does, gives glyph outlines, and cuts fonts down to the glyphs a PDF uses. Positions are in font units, y up.
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.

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
  _lh_shape(font: number, text: number, length: number, out: number, capacity: number): number;
  _lh_advances(font: number, glyphs: number, count: number, out: number): void;
  _lh_outline(font: number, glyph: number, length: number): number;
  _lh_subset(font: number, glyphs: number, count: number, length: number): number;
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

  /** The glyphs of `text` with HarfBuzz's default features (kerning and standard ligatures), as the canvas. */
  shape(text: string): Glyph[] {
    const known = this.shaped.get(text);
    if (known) return known;
    const hb = this.hb;
    const input = hb._malloc(text.length * 2 + 2);
    const view = new Uint16Array(hb.HEAPU8.buffer, input, text.length);
    for (let i = 0; i < text.length; i += 1) view[i] = text.charCodeAt(i);
    let capacity = text.length + 8;
    let out = hb._malloc(capacity * 20);
    let count = hb._lh_shape(this.ptr, input, text.length, out, capacity);
    if (count > capacity) {
      hb._free(out);
      capacity = count;
      out = hb._malloc(capacity * 20);
      count = hb._lh_shape(this.ptr, input, text.length, out, capacity);
    }
    const glyphs: Glyph[] = [];
    const h = hb.HEAP32;
    for (let i = 0; i < count; i += 1) {
      const at = out / 4 + 5 * i;
      glyphs.push({ id: h[at], cluster: h[at + 1], advance: h[at + 2], dx: h[at + 3], dy: h[at + 4] });
    }
    hb._free(out);
    hb._free(input);
    this.shaped.set(text, glyphs);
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
