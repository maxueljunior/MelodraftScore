// FreeType for File > Export > SVG (item L6l2): tools/leve/ft/leveft.c, built by tools/leve/setup.sh into its own
// small WebAssembly module, downloaded only when a score is exported as SVG. It gives each glyph's points as the
// desktop's Qt takes them for its SVG (QFontEngineFT::addGlyphsToPath: hinted at the size of the em, with an
// imitated bold or italic), which qtOutline.ts scales and turns into a path.
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.

interface FtModule {
  _lf_open(data: number, length: number, index: number): number;
  _lf_close(face: number): void;
  _lf_glyph(face: number, glyph: number, flags: number): number;
  _malloc(size: number): number;
  _free(pointer: number): void;
  HEAPU8: Uint8Array;
  HEAP32: Int32Array;
}
export type CreateFreeType = (options?: { locateFile?(path: string): string }) => Promise<unknown>;

/** A glyph's outline as FreeType has it: in 26.6 at the size of the em, y up; each contour's last point, and each
 *  point's tag (1 on the curve, 0 a conic control, 2 a cubic one). */
export interface FtGlyph {
  ends: Int32Array;
  x: Int32Array;
  y: Int32Array;
  tags: Int32Array;
}

export class FtFace {
  private readonly ft: FtModule;
  private readonly ptr: number;
  private readonly data: number;
  private readonly glyphs = new Map<number, FtGlyph | null>();

  constructor(ft: FtModule, ptr: number, data: number) {
    this.ft = ft;
    this.ptr = ptr;
    this.data = data;
  }

  /** A glyph's points, emboldened (FT_GlyphSlot_Embolden) or slanted (FT_GlyphSlot_Oblique) as asked; null when it
   *  has no outline. */
  glyph(id: number, bold = false, italic = false): FtGlyph | null {
    const key = id * 4 + (bold ? 1 : 0) + (italic ? 2 : 0);
    const known = this.glyphs.get(key);
    if (known !== undefined) return known;
    const ft = this.ft;
    const at = ft._lf_glyph(this.ptr, id, (bold ? 1 : 0) | (italic ? 2 : 0)) / 4;
    let glyph: FtGlyph | null = null;
    if (at) {
      const h = ft.HEAP32;
      const contours = h[at];
      const points = h[at + 1];
      const xy = h.subarray(at + 2 + contours, at + 2 + contours + 2 * points);
      glyph = {
        ends: h.slice(at + 2, at + 2 + contours),
        x: Int32Array.from({ length: points }, (_, i) => xy[2 * i]),
        y: Int32Array.from({ length: points }, (_, i) => xy[2 * i + 1]),
        tags: h.slice(at + 2 + contours + 2 * points, at + 2 + contours + 3 * points),
      };
    }
    this.glyphs.set(key, glyph);
    return glyph;
  }

  close(): void {
    this.ft._lf_close(this.ptr);
    this.ft._free(this.data);
  }
}

export class FreeType {
  private readonly ft: FtModule;

  private constructor(ft: FtModule) {
    this.ft = ft;
  }

  static async load(create: CreateFreeType, locateFile?: (path: string) => string): Promise<FreeType> {
    return new FreeType((await create(locateFile ? { locateFile } : {})) as FtModule);
  }

  /** Opens a font file (its bytes are copied); null when FreeType cannot read it as a scalable font. */
  open(bytes: Uint8Array, index = 0): FtFace | null {
    const data = this.ft._malloc(bytes.length);
    this.ft.HEAPU8.set(bytes, data);
    const face = this.ft._lf_open(data, bytes.length, index);
    if (!face) {
      this.ft._free(data);
      return null;
    }
    return new FtFace(this.ft, face, data);
  }
}
