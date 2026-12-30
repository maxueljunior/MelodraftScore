// File > Export > PDF (item L6b of docs/LEVE.md): a PDF written from the engine's draw commands, the same ones the
// page draws on its canvas, with each font the score uses embedded, cut to the glyphs the PDF uses.
//
// The desktop app paints the pages on Qt's QPdfWriter (PdfWriter, NotationPainting::paintPdf): one PDF page per
// score page, the page's size, white behind it unless "Transparent background", the score's title as the
// document's. Without Qt, this writes the PDF itself. Text is shaped with HarfBuzz as the canvas shapes it (hb.ts),
// placed glyph by glyph, and each font goes in as a CID font with its own glyph numbers (TrueType outlines as
// FontFile2, CFF ones as FontFile3/CIDFontType0C), with a ToUnicode table so the text can be selected and copied:
// what Chromium's own PDF writer does with HarfBuzz's subsetter. The ToUnicode is Qt's (item L6o): each glyph the
// character the font's cmap gives it, and not the text it was shaped from.
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.
import {
  boxMatrix,
  imageBytes,
  imagesOf,
  imageType,
  isQtImage,
  isSvg,
  kernedAsSegoe,
  multiply,
  penDashes,
  penWidth,
  qtGlyphPlaces,
  SEGOE_UPEM,
  segoeDrawnAsParts,
  segoeOther,
  scaledOutline,
  shownGlyphs,
  synthesized,
  syntheticBoldStroke,
  SYNTHETIC_SLANT,
  textPieces,
  type DrawBrush,
  type DrawData,
  type DrawFont,
  type DrawItem,
  type DrawPage,
  type DrawPen,
  type DrawState,
  type Matrix,
  type TextPiece,
} from './draw.ts';
import { fontTable, type Face, type HbFont } from './hb.ts';
import { MUSESCORE_VERSION } from './engineVersion.ts';
import type { SvgFaceOf, SvgGlyphRun, SvgGradient, SvgImage, SvgPathElement, SvgShape } from './svgImage.ts';
import { layerFile, layerRect, patternTile } from './svgLayer.ts';

/** A text's font: the file the engine measured it with, open in HarfBuzz (hb.ts's faces). */
export type ExportFace = Face;
export { faceMetrics, type FaceMetrics } from './hb.ts';

export interface PdfOptions {
  /** The document's title (the desktop: the score's work title, or its name). */
  title: string;
  /** No white page behind the score (the desktop's "Transparent background"). */
  transparent?: boolean;
  /** Every colour in grey (the desktop's "Grayscale"). */
  grayscale?: boolean;
  date?: Date;
}

/** zlib's deflate (PDF's FlateDecode), by the browser's own compressor. */
export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** An SVG image's shapes (item L4s), by its base64, for the page's SVG images not yet in `known`: null for one that
 *  svgImage.ts does not read (a pattern, a text without `faceOf`…). svgImage.ts is downloaded only for a page that has
 *  an SVG image. `faceOf` gives a text's font (item L4v). */
export async function svgImagesOf(page: DrawPage, known = new Map<string, SvgImage | null>(), faceOf?: SvgFaceOf): Promise<Map<string, SvgImage | null>> {
  for (const data of imagesOf(page)) {
    if (known.has(data) || !isSvg(imageBytes(data.slice(0, 16)))) continue;
    const { readSvgImage, loadLineBreaks } = await import('./svgImage.ts');
    const text = new TextDecoder().decode(imageBytes(data));
    await loadLineBreaks(text);
    known.set(data, readSvgImage(text, faceOf));
  }
  return known;
}

/** How a PDF gets the pixels of an SVG image that svgImage.ts does not read (item L4r). The engine worker sets it: a
 *  worker has no SVG decoder, so it asks the page (RasterizeEvent). None in Node. */
let svgRasterizer: ((bytes: Uint8Array, width: number, height: number) => Promise<Uint8ClampedArray | null>) | null = null;
export function setSvgRasterizer(rasterize: typeof svgRasterizer): void {
  svgRasterizer = rasterize;
}
/** The rasterizer setSvgRasterizer set, for the SVG's layers (item L4w, exportPages.ts); null in Node. */
export function svgRasterizerOf(): typeof svgRasterizer {
  return svgRasterizer;
}


const SVG_RASTER_MAX = 4096;
/** The pixels an SVG image that svgImage.ts does not read gets in a PDF, from its largest size on the page in the
 *  engine's units (1/1200 inch): 600 dpi, at most 4096 a side. The desktop writes the SVG's own paths there. */
export function svgRasterSize([w, h]: [number, number]): [number, number] {
  const scale = Math.min(0.5, SVG_RASTER_MAX / Math.max(w, h, 1));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

/** An image's pixels, 8-bit RGBA not premultiplied, by the browser's decoder; null where there is none (Node) or the
 *  file does not decode. An SVG is drawn at svgRasterSize of `size`. An image only Qt reads (item L4t) is decoded by
 *  qtImage.ts, downloaded only then. */
export async function imagePixels(data: string, size?: [number, number]): Promise<{ width: number; height: number; rgba: Uint8ClampedArray } | null> {
  const head = imageBytes(data.slice(0, 16));
  if (isSvg(head)) {
    if (!svgRasterizer || !size) return null;
    const [width, height] = svgRasterSize(size);
    const rgba = await svgRasterizer(imageBytes(data), width, height).catch(() => null);
    return rgba ? { width, height, rgba } : null;
  }
  let bytes = imageBytes(data);
  if (isQtImage(head)) {
    const qt = await (await import('./qtImage.ts')).decodeQtImage(bytes);
    if (!qt || !('png' in qt)) return qt;
    bytes = qt.png;
  }
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') return null;
  try {
    const bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: imageType(bytes) }), { premultiplyAlpha: 'none' });
    const { width, height } = bitmap;
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return { width, height, rgba: ctx.getImageData(0, 0, width, height).data };
  } catch {
    return null;
  }
}

const UNIT = 1 / 1000;
const POINTS_PER_UNIT = 72 / 360;
// draw.ts: path elements, path modes, polygon modes.
const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const FILL = 1;
const STROKE = 0;
const POLYLINE = 3;
const ODD_EVEN = 0;
const CAP = new Map([[0, 0], [16, 2], [32, 1]]);
const JOIN = new Map([[0, 0], [64, 2], [128, 1]]);
const SVG_CAP = { butt: 0, round: 1, square: 2 };
const SVG_JOIN = { miter: 0, round: 1, bevel: 2 };

/** Qt's standard page sizes in points (QPageSize), which a page within 3 points of one of them gets (FuzzyMatch). */
const STANDARD_SIZES: [number, number][] = [
  [595, 842], [842, 1191], [420, 595], [298, 420], [709, 1001], [499, 709],
  [612, 792], [612, 1008], [522, 756], [792, 1224], [612, 936],
];
/** The PDF page's size in points, as QPdfWriter makes it from the score's page size: whole points. */
export function pageSizePoints(width: number, height: number): [number, number] {
  for (const [w, h] of STANDARD_SIZES) {
    if (Math.abs(w - width) <= 3 && Math.abs(h - height) <= 3) return [w, h];
    if (Math.abs(h - width) <= 3 && Math.abs(w - height) <= 3) return [h, w];
  }
  return [Math.round(width), Math.round(height)];
}

/** A number as the PDF writes it: at most three decimals. */
function num(x: number): string {
  const r = Math.round(x * 1000) / 1000;
  return r === 0 ? '0' : String(r);
}

/** A scale or rotation of a matrix, with six decimals: in three, an A4 page's 0.29997 would be 0.3. */
function factor(x: number): string {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? '0' : String(r);
}

/** Nine decimals, as QPdf writes a number: a gradient's bounds and matrix. */
function fine(x: number): string {
  const s = x.toFixed(9).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
}

const invert = ([a, b, c, d, e, f]: number[]): number[] => {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
};
const apply = ([a, b, c, d, e, f]: number[], x: number, y: number): [number, number] => [a * x + c * y + e, b * x + d * y + f];

/** QPdfEngine's resolution: a page in its pixels (QPageLayout::fullRectPixels). */
const QT_PDF_DPI = 1200;

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}
function rgba(color: string): Rgba {
  const hex = color.replace('#', '');
  const at = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return { r: at(0), g: at(2), b: at(4), a: hex.length >= 8 ? at(6) : 255 };
}
/** Qt's qGray, which the desktop's grayscale PDF and PNG use. */
export const qGray = (r: number, g: number, b: number): number => Math.floor((r * 11 + g * 16 + b * 5) / 32);

const hex4 = (n: number) => n.toString(16).padStart(4, '0');
function utf16Hex(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) out += hex4(text.charCodeAt(i));
  return out;
}
const pdfName = (name: string) => name.replace(/[^A-Za-z0-9_.-]/g, '') || 'Font';

/** One embedded font: its resource name and the glyphs used. */
interface UsedFont {
  name: string;
  face: ExportFace;
  /** Glyph → its advance in font units (hmtx), what the PDF reader advances by. */
  widths: Map<number, number>;
  objects: { type0: number };
}

/** A font's ToUnicode CMap as QFontSubset::createToUnicodeMap gives the text (item L6o): each glyph the character
 *  `unicodes` found for it in the font's cmap (QFontSubset::getReverseMap: the first of the Basic Multilingual Plane),
 *  so a ligature with a character of its own copies as that character (the pp of Leland as U+E52B, ffi as U+FB03),
 *  an Arabic letter as its presentation form, and a glyph without one (a half form of Devanagari, a character beyond
 *  U+FFFF) as nothing; the .notdef as U+0000, as Qt's first range. Qt writes no entry for a glyph without one, but
 *  its codes are the glyph's place in the subset (1, 2…), which a reader without an entry reads as a control
 *  character, that is, nothing; these codes are the font's glyph numbers, which poppler would read as the character
 *  of that number (the Bravura note of "𝅘𝅥 = 100", glyph 3395, as U+0D43), so they get U+0000 too. */
export function toUnicodeCmap(ids: number[], unicodes: number[]): string {
  const pairs = ids.map((g, i): [number, number] => [g, g === 0 ? 0 : unicodes[i]]);
  let cmap =
    '/CIDInit/ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def\n' +
    '/CMapName/Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000><FFFF>\nendcodespacerange\n';
  for (let i = 0; i < pairs.length; i += 100) {
    const chunk = pairs.slice(i, i + 100);
    cmap += `${chunk.length} beginbfchar\n${chunk.map(([g, u]) => `<${hex4(g)}><${hex4(u)}>`).join('\n')}\nendbfchar\n`;
  }
  return `${cmap}endcmap\nCMapName currentdict/CMap defineresource pop\nend\nend\n`;
}

class Writer {
  private readonly parts: Uint8Array[] = [];
  private length = 0;
  private readonly offsets: number[] = [];
  private nextId = 1;
  private readonly encoder = new TextEncoder();

  allocate(): number {
    return this.nextId++;
  }

  write(text: string | Uint8Array): void {
    const bytes = typeof text === 'string' ? this.encoder.encode(text) : text;
    this.parts.push(bytes);
    this.length += bytes.length;
  }

  object(id: number, body: string, stream?: Uint8Array): void {
    this.offsets[id] = this.length;
    if (stream) {
      this.write(`${id} 0 obj\n${body.replace(/>>$/, `/Length ${stream.length}>>`)}\nstream\n`);
      this.write(stream);
      this.write('\nendstream\nendobj\n');
    } else {
      this.write(`${id} 0 obj\n${body}\nendobj\n`);
    }
  }

  finish(root: number, info: number): Uint8Array {
    const xref = this.length;
    let table = `xref\n0 ${this.nextId}\n0000000000 65535 f \n`;
    for (let id = 1; id < this.nextId; id += 1) table += `${String(this.offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
    this.write(`${table}trailer\n<</Size ${this.nextId}/Root ${root} 0 R/Info ${info} 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(this.length);
    let at = 0;
    for (const part of this.parts) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}

/** Item L2k22 (from items L2k9 and L2k17): which parts of a character drawn as Segoe UI's parts carry its text in the
 *  PDF, by their index (0, the first, its letter): `first`, where the text starts, then `rest`, the other parts without
 *  a scale; `scaled`, the parts drawn as paths; `copy`, whether `first` is an invisible copy of the first scaled part at
 *  the character's start (where every part has a scale, or the first one has). The text starts at the part on the line
 *  (its origin nearest the baseline), then at the one nearest the character's start (a part's dx, the first's from the
 *  character's start, the others' from its advance). */
export function segoeTextParts(parts: readonly { dx: number; dy: number; m?: unknown }[], advance: number): { first: number; rest: number[]; scaled: number[]; copy: boolean } {
  const plain = parts.map((_, k) => k).filter((k) => !parts[k].m);
  const scaled = parts.map((_, k) => k).filter((k) => parts[k].m);
  const copy = !plain.length || !!parts[0].m;
  const carried = (k: number) => copy && k === scaled[0];
  const at = (k: number) => (carried(k) ? 0 : parts[k].dx + (k === 0 ? 0 : advance));
  const off = (k: number) => (carried(k) ? 0 : Math.abs(parts[k].dy));
  const carrying = copy ? [scaled[0], ...plain] : plain;
  const first = carrying.reduce((a, b) => (off(b) < off(a) || (off(b) === off(a) && Math.abs(at(b)) < Math.abs(at(a))) ? b : a));
  return { first, rest: carrying.filter((k) => k !== first), scaled, copy };
}

/**
 * Writes a PDF of `pageCount` pages, asking each page's draw commands from `pageAt` one after the other.
 * `faceOf` gives each text's font (null leaves the text out: the engine had no file for it).
 */
export async function writePdf(
  pageCount: number,
  pageAt: (index: number) => DrawPage | Promise<DrawPage>,
  faceOf: (font: DrawFont) => ExportFace | null,
  options: PdfOptions,
  compress: (bytes: Uint8Array) => Promise<Uint8Array> = deflate,
): Promise<Uint8Array> {
  const out = new Writer();
  out.write('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const catalog = out.allocate();
  const pagesId = out.allocate();
  const infoId = out.allocate();
  const resourcesId = out.allocate();
  const fonts = new Map<HbFont, UsedFont>();
  const alphas = new Map<string, string>();
  /** Each image (item L4g), by its base64: its resource name and object, or null when it does not decode. */
  const images = new Map<string, { name: string; id: number } | null>();
  /** Each SVG image (item L4s), by its base64: its shapes, or null for one written as pixels. */
  const svgImages = new Map<string, SvgImage | null>();
  /** The SVG images' gradients (item L4u): each one's pattern, by its resource name. */
  const patterns: [string, number][] = [];
  /** The page being written: its base matrix (the engine's units to points) and its size in Qt's PDF pixels. */
  let pageBase: Matrix = [1, 0, 0, 1, 0, 0];
  let pagePixels: [number, number] = [0, 0];
  const kids: number[] = [];

  /** An image as an image XObject, its alpha (when not all opaque) as its soft mask: what QPdfEngine writes. */
  const addImage = async (data: string, size: [number, number], given?: { width: number; height: number; rgba: Uint8ClampedArray } | null): Promise<void> => {
    const pixels = given !== undefined ? given : await imagePixels(data, size);
    if (!pixels) {
      images.set(data, null);
      return;
    }
    const { width, height, rgba } = pixels;
    const count = width * height;
    const channels = options.grayscale ? 1 : 3;
    const colour = new Uint8Array(count * channels);
    const alpha = new Uint8Array(count);
    let opaque = true;
    for (let i = 0; i < count; i += 1) {
      const r = rgba[i * 4];
      const g = rgba[i * 4 + 1];
      const b = rgba[i * 4 + 2];
      if (options.grayscale) colour[i] = qGray(r, g, b);
      else colour.set([r, g, b], i * 3);
      alpha[i] = rgba[i * 4 + 3];
      if (alpha[i] !== 255) opaque = false;
    }
    const head = `/Type/XObject/Subtype/Image/Width ${width}/Height ${height}/BitsPerComponent 8/Filter/FlateDecode`;
    let mask = '';
    if (!opaque) {
      const maskId = out.allocate();
      out.object(maskId, `<<${head}/ColorSpace/DeviceGray>>`, await compress(alpha));
      mask = `/SMask ${maskId} 0 R`;
    }
    const id = out.allocate();
    out.object(id, `<<${head}/ColorSpace/${options.grayscale ? 'DeviceGray' : 'DeviceRGB'}${mask}>>`, await compress(colour));
    images.set(data, { name: `Im${images.size + 1}`, id });
  };

  const colour = (color: string, fill: boolean): string => {
    const c = rgba(color);
    let ops: string;
    if (options.grayscale) {
      ops = `${num(qGray(c.r, c.g, c.b) / 255)} ${fill ? 'g' : 'G'}`;
    } else {
      ops = `${num(c.r / 255)} ${num(c.g / 255)} ${num(c.b / 255)} ${fill ? 'rg' : 'RG'}`;
    }
    if (c.a < 255) ops += ` ${alphaState(c.a, fill)}`;
    return ops;
  };
  /** An alpha (0 to 255) for filling or stroking, as a graphics state. */
  const alphaState = (alpha: number, fill: boolean): string => {
    const key = `${fill ? 'ca' : 'CA'} ${num(alpha / 255)}`;
    let name = alphas.get(key);
    if (!name) alphas.set(key, (name = `A${alphas.size + 1}`));
    return `/${name} gs`;
  };

  /** A gradient as QPdfEngine paints one (item L4u): a shading pattern, its matrix the gradient's space to the page's
   *  default one (`matrix`), its function a type 2 function for each pair of stops, stitched. The colour operators,
   *  or null where it paints nothing. QPdfEngine's alpha: the stops' own when they all have the same, else none (its
   *  soft mask then is the alpha of an opaque shading, which masks nothing); the opacities are not used. */
  const gradientPaint = (g: SvgGradient, matrix: Matrix, stroke: boolean): string | null => {
    // QSvgGradientStyle::brush: no stops is one of transparent black.
    const stops = g.stops.length ? [...g.stops] : [[0, '#000000', 0] as [number, string, number]];
    const alpha = stops[0][2];
    const constant = stops.every((s) => s[2] === alpha);
    if ((constant && alpha === 0) || matrix[0] * matrix[3] - matrix[1] * matrix[2] === 0) return null;
    // createShadingFunction: the first colour from 0, the last up to 1.
    if (stops[0][0] > 0) stops.unshift([0, stops[0][1], stops[0][2]]);
    if (stops[stops.length - 1][0] < 1) stops.push([1, stops[stops.length - 1][1], stops[stops.length - 1][2]]);
    // A spread over the periods that cover the page, as generateLinearGradientShader and
    // generateRadialGradientShader find them: the page in pixels, mapped back by the matrix in points.
    let from = 0;
    let to = 1;
    const coords = [...g.coords];
    if (g.spread !== 'pad') {
      const inv = invert(matrix);
      const [pw, ph] = pagePixels;
      const corners = [apply(inv, 0, 0), apply(inv, pw, 0), apply(inv, 0, ph), apply(inv, pw, ph)];
      if (!g.radial) {
        const [sx, sy, ex, ey] = g.coords;
        const ox = ex - sx;
        const oy = ey - sy;
        const length = ox * ox + oy * oy;
        if (length > 0) {
          from = Infinity;
          to = -Infinity;
          for (const [x, y] of corners) {
            const off = ((x - sx) * ox + (y - sy) * oy) / length;
            from = Math.min(from, Math.floor(off));
            to = Math.max(to, Math.ceil(off));
          }
          coords.splice(0, 4, sx + from * ox, sy + from * oy, sx + to * ox, sy + to * oy);
        }
      } else {
        const [fx, fy, cx, cy, r] = g.coords;
        const covers = (n: number) => corners.every(([x, y]) => (x - fx - n * (cx - fx)) ** 2 + (y - fy - n * (cy - fy)) ** 2 <= (n * r) ** 2);
        while (!covers(to) && to < 1e6) to += 1;
        coords.splice(2, 3, fx + to * (cx - fx), fy + to * (cy - fy), to * r);
      }
      if (!(to - from <= 1e5)) return null;
    }
    const colorOf = (hex: string) => {
      const c = rgba(hex);
      return options.grayscale ? fine(qGray(c.r, c.g, c.b) / 255) : `${fine(c.r / 255)} ${fine(c.g / 255)} ${fine(c.b / 255)}`;
    };
    const pairs: number[] = [];
    for (let i = 0; i + 1 < stops.length; i += 1) {
      const id = out.allocate();
      out.object(id, `<</FunctionType 2/Domain[0 1]/N 1/C0[${colorOf(stops[i][1])}]/C1[${colorOf(stops[i + 1][1])}]>>`);
      pairs.push(id);
    }
    let fn = pairs[0];
    if (pairs.length > 1 || to - from > 1) {
      // Each period's functions, the odd periods of a reflection backwards.
      const functions: number[] = [];
      const ends: number[] = [];
      const encode: string[] = [];
      const periods = to - from;
      for (let k = from; k < to; k += 1) {
        const back = g.spread === 'reflect' && k % 2 !== 0;
        for (let j = 0; j < pairs.length; j += 1) {
          const i = back ? pairs.length - 1 - j : j;
          functions.push(pairs[i]);
          ends.push((k - from + (back ? 1 - stops[i][0] : stops[i + 1][0])) / periods);
          encode.push(back ? '1 0' : '0 1');
        }
      }
      fn = out.allocate();
      out.object(
        fn,
        `<</FunctionType 3/Domain[0 1]/Functions[${functions.map((f) => `${f} 0 R`).join(' ')}]` +
          `/Bounds[${ends.slice(0, -1).map(fine).join(' ')}]/Encode[${encode.join(' ')}]>>`,
      );
    }
    const shading = out.allocate();
    out.object(
      shading,
      `<</ShadingType ${g.radial ? 3 : 2}/ColorSpace/${options.grayscale ? 'DeviceGray' : 'DeviceRGB'}/AntiAlias true` +
        `${g.radial ? '/Domain[0 1]' : ''}/Coords[${(g.radial ? [coords[0], coords[1], 0, ...coords.slice(2)] : coords).map(fine).join(' ')}]` +
        `/Extend[true true]/Function ${fn} 0 R>>`,
    );
    const pattern = out.allocate();
    out.object(pattern, `<</Type/Pattern/PatternType 2/Shading ${shading} 0 R/Matrix[${matrix.map(fine).join(' ')}]>>`);
    const name = `P${patterns.length + 1}`;
    patterns.push([name, pattern]);
    return `/Pattern ${stroke ? 'CS' : 'cs'} /${name} ${stroke ? 'SCN' : 'scn'}${constant && alpha < 255 ? ` ${alphaState(alpha, !stroke)}` : ''}`;
  };
  const pen = (p: DrawPen): string => {
    const dashes = penDashes(p);
    return `${colour(p.color, false)} ${num(penWidth(p))} w ${CAP.get(p.capStyle) ?? 0} J ${JOIN.get(p.joinStyle) ?? 0} j [${dashes.map(num).join(' ')}] 0 d`;
  };
  const brushOn = (b: DrawBrush) => b.style !== 0;
  const penOn = (p: DrawPen) => p.style !== 0;

  /** What waits for pixels (item L4w): a layer's or an <image>'s place in a page's operators, filled in after the
   *  page is walked. */
  let pending: { at: number; c: string[]; ops: () => Promise<string> }[] = [];
  const defer = (c: string[], ops: () => Promise<string>): void => {
    pending.push({ at: c.length, c, ops });
    c.push('');
  };
  /** An image of its own pixels (a layer's, item L4w), as addImage writes one; its name, or null. */
  const pixelImage = async (key: string, width: number, height: number, rgba: Uint8ClampedArray | null): Promise<string | null> => {
    if (!images.has(key)) await addImage(key, [width, height], rgba ? { width, height, rgba } : null);
    return images.get(key)?.name ?? null;
  };

  /** A fill with a pattern (item L4w), as QPdfEngine paints a texture brush: a tiling pattern of an image, QSvgPattern's
   *  tile (patternImage) at the page's pixels, drawn by the browser; its matrix the brush's transform (Qt's
   *  appliedTransform) on the painter's. `m` is the shape's space to the state's, `ctm` the state's to the page's
   *  points, `device` to the desktop's 1200 dpi pixels. */
  const patternFill = (
    c: string[],
    shape: SvgShape,
    paint: NonNullable<SvgShape['fill']>,
    m: Matrix,
    ctm: Matrix,
    device: Matrix,
    clip: string,
    rasterize: NonNullable<typeof svgRasterizer>,
  ): void => {
    const p = paint.pattern!;
    // The painter's transform where the brush is made: the element's parent's.
    const tile = patternTile(p, multiply(device, multiply(m, invert(p.own) as Matrix)));
    if (!tile) return;
    const { w, h, content, applied } = tile;
    const file =
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">` +
      `<g transform="matrix(${content.join(' ')})">${p.svg}</g></svg>`;
    const matrix = multiply(ctm, multiply(m, applied));
    defer(c, async () => {
      const rgba = images.has(file) ? null : await rasterize(new TextEncoder().encode(file), w, h).catch(() => null);
      const name = await pixelImage(file, w, h, rgba);
      const image = images.get(file);
      if (!name || !image) return '';
      const id = out.allocate();
      out.object(
        id,
        `<</Type/Pattern/PatternType 1/PaintType 1/TilingType 1/BBox[0 0 ${w} ${h}]/XStep ${w}/YStep ${h}` +
          `/Matrix[${matrix.map(fine).join(' ')}]/Resources<</XObject<</${name} ${image.id} 0 R>>>>>>`,
        new TextEncoder().encode(`${w} 0 0 ${-h} 0 ${h} cm /${name} Do`),
      );
      const pattern = `P${patterns.length + 1}`;
      patterns.push([pattern, id]);
      const alpha = paint.alpha < 1 ? ` ${alphaState(Math.round(paint.alpha * 255), true)}` : '';
      return `q ${m.map(factor).join(' ')} cm${clip} /Pattern cs /${pattern} scn${alpha} ${svgPathOps(shape.elements)} ${shape.evenOdd ? 'f*' : 'f'} Q`;
    });
  };

  /** An SVG image as its shapes (item L4s), as QSvgRenderer paints them on QPdfEngine: each in its own transform,
   *  the fill and then the stroke, its pen as QSvgStrokeStyle sets it. `box` is the image's viewBox to the state's
   *  space, `state` the state's to the engine's units. A clip (item L4w) before the paint; an <image> and a layer are
   *  images, the layer's drawn by the browser at the desktop's 1200 dpi (in Node, a layer's shapes as they are). */
  const svgImage = (c: string[], shapes: SvgShape[], box: Matrix, state: Matrix): void => {
    const ctm = multiply(pageBase, state);
    // The state's space to the desktop's PDF pixels (1200 dpi, from the page's top).
    const device = multiply([QT_PDF_DPI / 360, 0, 0, QT_PDF_DPI / 360, 0, 0], state);
    for (const shape of shapes) {
      const m = multiply(box, shape.matrix);
      if (m[0] * m[3] - m[1] * m[2] === 0) continue;
      const clip = shape.clip ? ` ${svgPathOps(shape.clip)} W* n` : '';
      if (shape.layer) {
        const layer = shape.layer;
        const dm = multiply(device, m);
        const rect = layerRect(layer, dm);
        if (!rect) continue;
        if (!svgRasterizer) {
          if (layer.kind === 'group') svgImage(c, layer.fallback, box, state);
          continue;
        }
        const file = layerFile(layer, dm, rect);
        const rasterize = svgRasterizer;
        defer(c, async () => {
          const [x, y, w, h] = rect;
          const rgba = images.has(file) ? null : await rasterize(new TextEncoder().encode(file), w, h).catch(() => null);
          const name = await pixelImage(file, w, h, rgba);
          if (!name) return '';
          // The image over its pixels, from the shape's space: QPdfEngine::drawImage after resetTransform.
          const place = multiply(invert(dm) as Matrix, [w, 0, 0, -h, x, y + h]);
          const alpha = layer.alpha < 1 ? ` ${alphaState(Math.round(layer.alpha * 255), true)}` : '';
          return `q ${m.map(factor).join(' ')} cm${clip}${alpha} ${place.map(factor).join(' ')} cm /${name} Do Q`;
        });
        continue;
      }
      if (shape.image) {
        const { data, rect, alpha } = shape.image;
        defer(c, async () => {
          if (!images.has(data)) await addImage(data, [rect[2], rect[3]]);
          const image = images.get(data);
          if (!image) return '';
          const a = alpha < 1 ? ` ${alphaState(Math.round(alpha * 255), true)}` : '';
          return `q ${m.map(factor).join(' ')} cm${clip}${a} ${factor(rect[2])} 0 0 ${factor(-rect[3])} ${factor(rect[0])} ${factor(rect[1] + rect[3])} cm /${image.name} Do Q`;
        });
        continue;
      }
      if (!shape.elements.length) continue;
      const paint = shape.fill ?? shape.stroke!;
      if (paint.pattern) {
        if (svgRasterizer) patternFill(c, shape, paint, m, ctm, device, clip, svgRasterizer);
        continue;
      }
      let ops: string | null;
      if (paint.gradient) ops = gradientPaint(paint.gradient, multiply(multiply(ctm, m), paint.gradient.matrix), !shape.fill);
      else ops = colour(paint.alpha < 1 ? `${paint.color}${Math.round(paint.alpha * 255).toString(16).padStart(2, '0')}` : paint.color, !!shape.fill);
      if (ops === null) continue;
      if (shape.text) {
        if (shape.text.glyphs.length) c.push(`q ${m.map(factor).join(' ')} cm${clip}`, ops, svgText(shape.text), 'Q');
        continue;
      }
      if (!shape.fill) {
        const k = shape.stroke!;
        ops +=
          ` ${factor(k.width)} w ${SVG_CAP[k.cap]} J ${SVG_JOIN[k.join]} j ${factor(k.miterLimit)} M` +
          ` [${k.dashes.map(factor).join(' ')}] ${factor(k.dashOffset)} d`;
      }
      c.push(`q ${m.map(factor).join(' ')} cm${clip}`, ops);
      c.push(svgPathOps(shape.elements), shape.fill ? (shape.evenOdd ? 'f*' : 'f') : 'S', 'Q');
    }
  };

  /** An SVG image's text (item L4v), as QPdfEngine writes a QTextItem: its font at the text's size, flipped, and each
   *  glyph moved to its place from the one before. */
  const svgText = (run: SvgGlyphRun): string => {
    const used = usedFont(run.face);
    const missing = [...new Set(run.glyphs.map((g) => g.id))].filter((id) => !used.widths.has(id));
    if (missing.length) run.face.font.advances(missing).forEach((w, i) => used.widths.set(missing[i], w));
    // An imitated italic (item L4x): the text matrix slanted by .3, each place moved back along it; an imitated
    // bold: the glyphs again, half a line's thickness to the left, with no text of their own.
    const k = run.synthetic?.italic ? 0.3 : 0;
    const tm = `1 0 ${k ? '.3' : '0'} -1 0 0 Tm`;
    let ops = `0 Tr BT /${used.name} ${factor(run.size)} Tf ${tm}`;
    const glyphs = (from: number): void => {
      let px = from;
      let py = 0;
      for (const g of run.glyphs) {
        const x = g.x + k * g.y;
        ops += ` ${factor(x - px)} ${factor(py - g.y)} Td <${hex4(g.id)}> Tj`;
        px = x;
        py = g.y;
      }
    };
    glyphs(0);
    if (run.synthetic?.bold) {
      ops += ` ${tm} /Span << /ActualText <> >> BDC`;
      glyphs(run.synthetic.bold);
      ops += ' EMC';
    }
    return `${ops} ET`;
  };

  const usedFont = (face: ExportFace): UsedFont => {
    let used = fonts.get(face.font);
    if (!used) {
      used = { name: `F${fonts.size + 1}`, face, widths: new Map(), objects: { type0: out.allocate() } };
      fonts.set(face.font, used);
    }
    return used;
  };

  /** Item L2k14: the face of the file of another font a part of a character's drawing is a glyph of (SegoePart's `file`),
   *  in the text's style, as the engine's piece in that file was drawn; null where it does not open. */
  const otherFace = (font: DrawFont, file: string): ExportFace | null => {
    try {
      return faceOf({ ...font, family: file });
    } catch {
      return null;
    }
  };

  /** Writes a text (or a piece of one, item L2d, shaped in its direction, item L2u3) and gives its advance, where the
   *  next piece starts. */
  const text = (c: string[], state: DrawState, value: string, x: number, y: number, direction?: 'ltr' | 'rtl', segoe?: TextPiece['segoe'], next?: string): number => {
    const face = faceOf(state.font);
    if (!face || !value) return 0;
    // (with Segoe UI's kerning where the file is Selawik, item L2k2; item L2k5: segoeOther's below for a piece the
    // engine measured as Segoe UI's glyphs; item L2k8: the last with the next piece's first, `next`)
    const shaped = segoe ? face.font.shape(value, direction) : kernedAsSegoe(face, state.font, value, face.font.shape(value, direction), direction, next);
    const shown = shownGlyphs(value, shaped);
    if (!shown.length) return 0;
    // Sized and placed as Qt does (item L6q): in whole pixels, the units of the glyph positions below. Item L2k5: a
    // piece the engine measured as Segoe UI's glyphs, at their advances, in Segoe UI's units (item L2k9: a character
    // drawn as Selawik's parts, its parts).
    const upem = face.font.info.upem;
    const other = segoe && direction !== 'rtl' ? segoeOther(faceOf(segoe.font)?.kerning, value, segoe.next, shown, upem) : null;
    const glyphs = other ?? shown;
    const used = usedFont(face);
    // Item L2k14: a part of another font's file (the hook above of "ả", DejaVu Sans's) in that font
    const usedBy = new Map<string, UsedFont>();
    for (const g of other ?? []) {
      if (!g.file || usedBy.has(g.file)) continue;
      const of = otherFace(state.font, g.file);
      if (of) usedBy.set(g.file, usedFont(of));
    }
    const usedOf = (i: number): UsedFont => (other?.[i].file ? (usedBy.get(other[i].file!) ?? used) : used);
    for (const u of new Set([used, ...usedBy.values()])) {
      const missing = [...new Set(glyphs.filter((_, i) => usedOf(i) === u && !u.widths.has(glyphs[i].id)).map((g) => g.id))];
      if (missing.length) u.face.font.advances(missing).forEach((w, i) => u.widths.set(missing[i], w));
    }
    const place = other
      ? qtGlyphPlaces(state.font, SEGOE_UPEM, other, other.map((g) => g.raw))
      : qtGlyphPlaces(state.font, upem, glyphs, glyphs.map((g) => used.widths.get(g.id)!));
    const size = place.size;
    if (!size) return 0;
    const style = synthesized(state.font, face.face);
    const k = style.italic ? SYNTHETIC_SLANT : 0;
    c.push(colour(state.pen.color, true));
    if (style.bold) c.push(`${colour(state.pen.color, false)} ${num(syntheticBoldStroke(size))} w 0 j [] 0 d 2 Tr`);
    else c.push('0 Tr');
    c.push(`BT /${used.name} 1 Tf`);
    let run: string[] | null = null;
    let runY = 0;
    let natural = 0; // where the reader puts the next glyph of the run
    let hex = '';
    const flush = () => {
      if (hex) run!.push(`<${hex}>`);
      hex = '';
    };
    const endRun = () => {
      if (!run) return;
      flush();
      c.push(`[${run.join('')}] TJ`);
      run = null;
    };
    /** a glyph's advance in its font, in units of the text's font's em */
    const widthOf = (i: number) => (usedOf(i).widths.get(glyphs[i].id)! * upem) / usedOf(i).face.font.info.upem;
    // Item L2u3: a piece right to left in the text's order, from the right, as Qt writes it (QFontEngine::
    // getGlyphPositions with QTextItem::RightToLeft), each glyph in its place from the left
    const order = glyphs.map((_, i) => (direction === 'rtl' ? glyphs.length - 1 - i : i));
    // Item L2k9: a character drawn as Selawik's parts has its own text (ActualText: the parts' glyphs are other
    // characters' in ToUnicode), its parts from the one nearest the character's start, and the last one's end at the
    // character's advance by the character spacing (Tc): a reader takes the text's place from the first glyph's start
    // to the last one's end ("Hợp" a word, not "Hợ p").
    // Item L2k17: a part with a scale (`m`: turned, mirrored or scaled) is drawn after the character's text as its
    // glyph's outline, a path between two texts (ET, BT), with no text of its own: a reader takes a glyph's place from
    // its start to its end, which a turned glyph has the other way, and pdftotext (xpdf's) reads a glyph in an empty
    // ActualText. The character's text is its other parts', or where every part has a scale, an invisible copy of the
    // first one (3 Tr) unscaled at the character's start (`carriers`, with that start), its end at the advance.
    // Item L2k22: and so where the first part (the letter) has a scale and a mark has none ("Ƃ", the "b" scaled and
    // the macron), and the text starts at the part on the line (its origin nearest the baseline), then the one nearest
    // the character's start: a reader takes a glyph's line from its origin, and the raised apostrophe of "ŉ", nearer
    // the start than the "n", took the character to a line of its own (Poppler's pdftotext), and a mark carrying the
    // text, a space before the character.
    const spans = new Map<number, number>();
    const spacings = new Map<number, number>();
    const carriers = new Map<number, [number, number]>();
    const scaledSpans = new Map<number, number>();
    for (let n = 0; other && n < order.length; n += 1) {
      const count = other[order[n]].parts;
      if (!count) continue;
      const ids = order.slice(n, n + count);
      // Item L2k26: where no part is on the line (each a quarter of the em or more off it: "₂", a subscript glyph moved
      // down where Segoe UI has its ink), or the one part starts 64 units or more from the character's start ("−",
      // Noto Sans's moved 108 on), the parts as paths and the text on the invisible copy at the character's start, as
      // where every part has a scale: a reader took "₂" to a line of its own ("H ₂ O"), and Poppler's pdftotext put a
      // space before "−" ("―′″ −", the glyph before it of another font)
      const away = (i: number) => Math.abs(other[i].dy) >= SEGOE_UPEM / 4 || (ids.length === 1 && Math.abs(other[i].dx) >= 64);
      if (ids.every((i) => other[i].m || away(i))) for (const i of ids) other[i].m ??= [1, 0, 0, 1];
      const advance = other[ids[0]].raw;
      let text = segoeTextParts(ids.map((i) => other[i]), advance);
      // Item L2k31: and so where the part the text would start at starts 64 units or more from the character's start
      // ("‖", Noto Sans's "|" 319 units before it, over the character before): a reader takes a character's place from
      // its first glyph's start, and Poppler's pdftotext read "ԱԲაბ ‖№■♯" where the app's PDF gives "ԱԲაბ‖№■♯"
      const from = ids[text.first];
      if (!text.copy && Math.abs(other[from].dx + (from === ids[0] ? 0 : advance)) >= 64) {
        for (const i of ids) other[i].m ??= [1, 0, 0, 1];
        text = segoeTextParts(ids.map((i) => other[i]), advance);
      }
      const [first, rest, scaled] = [ids[text.first], text.rest.map((k) => ids[k]), text.scaled.map((k) => ids[k])];
      if (text.copy) carriers.set(scaled[0], [place.x[ids[0]] - Math.round((other[ids[0]].dx * place.size) / SEGOE_UPEM), 0]);
      const at = (i: number) => (carriers.has(i) ? 0 : other[i].dx + (i === ids[0] ? 0 : advance));
      const items = [first, ...rest, ...scaled];
      order.splice(n, count, ...items);
      spans.set(first, 1 + rest.length);
      if (scaled.length) scaledSpans.set(scaled[0], scaled.length);
      const last = rest[rest.length - 1] ?? first;
      spacings.set(last, (advance - at(last) - widthOf(last)) / upem);
      n += items.length - 1;
    }
    let partsLeft = 0;
    let scaledLeft = 0;
    let current = used;
    const carried = new Set<number>();
    const render = style.bold ? 2 : 0;
    order.forEach((i) => {
      const g = glyphs[i];
      // (item L2k14: a part of another font's file in its font)
      const u = usedOf(i);
      if (u !== current) {
        endRun();
        c.push(`/${u.name} 1 Tf`);
        current = u;
      }
      // (item L2k17: a character's invisible copy of its first part, the first time; a part with a scale)
      const carrier = carriers.has(i) && !carried.has(i);
      if (carrier) carried.add(i);
      const m = carrier ? undefined : other?.[i].m;
      const [gx, gy] = carrier ? carriers.get(i)! : [place.x[i], place.y[i]];
      if (m) {
        endRun();
        if (scaledSpans.has(i)) c.push('ET');
        // its glyph's outline (HarfBuzz's, quadratic curves as cubic ones), each point as the text matrix puts it
        const s = size / u.face.font.info.upem;
        const o = scaledOutline(u.face.font.outline(g.id), m, (v) => v);
        const at = (px: number, py: number) => `${num(x + gx + k * gy + s * (px + k * py))} ${num(y - gy - s * py)}`;
        const path: string[] = [];
        let [cx, cy] = [0, 0];
        for (let n = 0; n < o.length; ) {
          const op = o[n++];
          if (op === 0 || op === 1) {
            [cx, cy] = [o[n], o[n + 1]];
            path.push(`${at(cx, cy)} ${op ? 'l' : 'm'}`);
            n += 2;
          } else if (op === 2) {
            const [qx, qy, ex, ey] = [o[n], o[n + 1], o[n + 2], o[n + 3]];
            path.push(`${at(cx + ((qx - cx) * 2) / 3, cy + ((qy - cy) * 2) / 3)} ${at(ex + ((qx - ex) * 2) / 3, ey + ((qy - ey) * 2) / 3)} ${at(ex, ey)} c`);
            [cx, cy] = [ex, ey];
            n += 4;
          } else if (op === 3) {
            path.push(`${at(o[n], o[n + 1])} ${at(o[n + 2], o[n + 3])} ${at(o[n + 4], o[n + 5])} c`);
            [cx, cy] = [o[n + 4], o[n + 5]];
            n += 6;
          } else path.push('h');
        }
        // (an imitated bold, as its text: filled and stroked)
        if (path.length) c.push(path.join(' '), style.bold ? 'B' : 'f');
        scaledLeft = scaledSpans.get(i) ?? scaledLeft;
        if ((scaledLeft -= 1) === 0) c.push(`BT /${current.name} 1 Tf`);
        return;
      }
      const parts = spans.get(i);
      if (parts) {
        endRun();
        c.push(`/Span << /ActualText <FEFF${utf16Hex(String.fromCodePoint(value.codePointAt(g.cluster)!))}> >> BDC`);
        partsLeft = parts;
      }
      const spacing = spacings.get(i);
      if (spacing) {
        endRun();
        c.push(`${num(spacing)} Tc`);
      }
      if (carrier) {
        endRun();
        c.push('3 Tr');
      }
      if (!run || gy !== runY) {
        endRun();
        run = [];
        runY = gy;
        c.push(`${num(size)} 0 ${num(k * size)} ${num(-size)} ${num(x + gx + k * gy)} ${num(y - gy)} Tm`);
      } else if (Math.abs(gx - natural) > 1e-6) {
        flush();
        run.push(num(((natural - gx) * 1000) / size));
      }
      hex += hex4(g.id);
      natural = gx + (widthOf(i) * size) / upem;
      if (partsLeft && (partsLeft -= 1) === 0) {
        endRun();
        c.push(`${spacing ? '0 Tc ' : ''}${carrier ? `${render} Tr ` : ''}EMC`);
      } else if (carrier) {
        // (item L2k22: the invisible copy before the character's parts without a scale, drawn)
        endRun();
        c.push(`${render} Tr`);
      }
    });
    endRun();
    c.push('ET');
    return place.advance;
  };

  const data = (c: string[], d: DrawData, states: Record<number, DrawState>): void => {
    const state = states[d.state];
    if (!state) return;
    const t = state.transform.map((v) => v * UNIT);
    // A scale of 0 draws nothing (the engine's scale to an image it could not decode, item L4r): a PDF reader warns of it.
    if (t[0] * t[4] - t[1] * t[3] === 0) return;
    c.push(`q ${factor(t[0])} ${factor(t[1])} ${factor(t[3])} ${factor(t[4])} ${num(t[6])} ${num(t[7])} cm`);
    for (const item of d.paths ?? []) {
      const ops: string[] = [];
      const els = item.path.elements;
      for (let i = 0; i < els.length; i += 1) {
        const [type, ex, ey] = els[i];
        if (type === MOVE) ops.push(`${num(ex * UNIT)} ${num(ey * UNIT)} m`);
        else if (type === LINE) ops.push(`${num(ex * UNIT)} ${num(ey * UNIT)} l`);
        else if (type === CURVE) {
          const [, x2, y2] = els[i + 1];
          const [, x3, y3] = els[i + 2];
          ops.push(`${num(ex * UNIT)} ${num(ey * UNIT)} ${num(x2 * UNIT)} ${num(y2 * UNIT)} ${num(x3 * UNIT)} ${num(y3 * UNIT)} c`);
          i += 2;
        }
      }
      const fill = item.mode !== STROKE && brushOn(item.brush);
      const stroke = item.mode !== FILL && penOn(item.pen);
      if (!fill && !stroke) continue;
      const odd = item.path.fillRule === 0 ? '*' : '';
      if (fill) c.push(colour(item.brush.color, true));
      if (stroke) c.push(pen(item.pen));
      c.push(ops.join(' '), fill && stroke ? `B${odd}` : fill ? `f${odd}` : 'S');
    }
    for (const item of d.polygons ?? []) {
      if (!item.polygon.length) continue;
      const ops = item.polygon.map(([px, py], i) => `${num(px * UNIT)} ${num(py * UNIT)} ${i === 0 ? 'm' : 'l'}`);
      const closed = item.mode !== POLYLINE;
      const fill = closed && brushOn(state.brush);
      const stroke = penOn(state.pen);
      if (!fill && !stroke) continue;
      if (closed) ops.push('h');
      const odd = item.mode === ODD_EVEN ? '*' : '';
      if (fill) c.push(colour(state.brush.color, true));
      if (stroke) c.push(pen(state.pen));
      c.push(ops.join(' '), fill && stroke ? `B${odd}` : fill ? `f${odd}` : 'S');
    }
    for (const item of d.texts ?? []) {
      const [x, y] = item.point ?? item.rect ?? [0, 0];
      // Item L2d: the pieces of a text from other fonts, one after the other (item L2u3: in the order they are drawn)
      let pen = x * UNIT;
      for (const piece of textPieces(item, state.font, (f, ch) => segoeDrawnAsParts(faceOf(f)?.kerning, ch, (file) => !!otherFace(f, file)))) {
        pen += text(c, { ...state, font: piece.font }, piece.text, pen, y * UNIT, piece.direction, piece.segoe, piece.next);
      }
    }
    // An image over pmSize from its point; the PDF draws one over the unit square, its first row at the top.
    for (const item of d.pixmaps ?? []) {
      const vector = item.data && item.point ? svgImages.get(item.data) : null;
      if (vector) {
        const [w, h] = item.pmSize;
        svgImage(c, vector.shapes, boxMatrix(vector.box, item.point![0] * UNIT, item.point![1] * UNIT, w, h), [t[0], t[1], t[3], t[4], t[6], t[7]]);
        continue;
      }
      const image = item.data && item.point ? images.get(item.data) : null;
      if (!image) continue;
      const [w, h] = item.pmSize;
      c.push(`q ${num(w)} 0 0 ${num(-h)} ${num(item.point![0] * UNIT)} ${num(item.point![1] * UNIT + h)} cm /${image.name} Do Q`);
    }
    c.push('Q');
  };

  const walk = (c: string[], item: DrawItem, states: Record<number, DrawState>): void => {
    for (const d of item.datas ?? []) data(c, d, states);
    for (const child of item.children ?? []) walk(c, child, states);
  };

  for (let index = 0; index < pageCount; index += 1) {
    const page = await pageAt(index);
    await svgImagesOf(page, svgImages, faceOf);
    for (const [image, size] of largestImages(page)) if (!images.has(image) && !svgImages.get(image)) await addImage(image, size);
    const [, , vw, vh] = page.a_viewport.map((v) => v * UNIT);
    const [w, h] = pageSizePoints(vw * POINTS_PER_UNIT, vh * POINTS_PER_UNIT);
    // The engine's units (1/360 inch, y down) to the PDF's points (y up), from the page's top.
    const c: string[] = [`${num(POINTS_PER_UNIT)} 0 0 ${num(-POINTS_PER_UNIT)} 0 ${h} cm`];
    pageBase = [POINTS_PER_UNIT, 0, 0, -POINTS_PER_UNIT, 0, h];
    pagePixels = [Math.round((w * QT_PDF_DPI) / 72), Math.round((h * QT_PDF_DPI) / 72)];
    if (!options.transparent) c.push(`1 g 0 0 ${num(vw)} ${num(vh)} re f`);
    walk(c, page.item, page.states);
    for (const p of pending) p.c[p.at] = await p.ops();
    pending = [];
    const content = out.allocate();
    out.object(content, '<</Filter/FlateDecode>>', await compress(new TextEncoder().encode(c.join('\n'))));
    const id = out.allocate();
    out.object(id, `<</Type/Page/Parent ${pagesId} 0 R/MediaBox[0 0 ${w} ${h}]/Resources ${resourcesId} 0 R/Contents ${content} 0 R>>`);
    kids.push(id);
  }

  // The fonts, now that every glyph they draw is known.
  let tagSeed = 0;
  for (const used of fonts.values()) {
    const { font } = used.face;
    const info = font.info;
    const ids = [...used.widths.keys()].sort((a, b) => a - b);
    const subset = font.subset(ids);
    if (!subset) throw new Error(`could not embed the font ${used.face.face.file}`);
    const unit = 1000 / info.upem;
    // A subset's name starts with six capital letters of its own (PDF 32000, 9.6.4).
    let tag = '';
    let seed = (tagSeed += 1) * 7919 + ids.reduce((a, g) => (a * 31 + g) % 1000003, 17);
    for (let i = 0; i < 6; i += 1) {
      tag += String.fromCharCode(65 + (seed % 26));
      seed = Math.floor(seed / 26) + i * 13;
    }
    const baseName = `${tag}+${pdfName(info.name || used.face.face.file.split('/').pop()!.replace(/\.[^.]+$/, ''))}`;
    const fileId = out.allocate();
    const descriptorId = out.allocate();
    const cidId = out.allocate();
    const unicodeId = out.allocate();
    if (info.cff) {
      const cff = fontTable(subset, 'CFF ');
      if (!cff) throw new Error(`no CFF table in ${used.face.face.file}`);
      out.object(fileId, '<</Subtype/CIDFontType0C/Filter/FlateDecode>>', await compress(cff));
    } else {
      out.object(fileId, `<</Length1 ${subset.length}/Filter/FlateDecode>>`, await compress(subset));
    }
    const bbox = info.bbox.map((v) => num(v * unit)).join(' ');
    out.object(
      descriptorId,
      `<</Type/FontDescriptor/FontName/${baseName}/Flags 4/FontBBox[${bbox}]/ItalicAngle ${num(info.italicAngle)}` +
        `/Ascent ${num(info.ascent * unit)}/Descent ${num(info.descent * unit)}/CapHeight ${num(info.capHeight * unit)}/StemV 80` +
        `/${info.cff ? 'FontFile3' : 'FontFile2'} ${fileId} 0 R>>`,
    );
    const widths = ids.map((g) => `${g}[${num(used.widths.get(g)! * unit)}]`).join(' ');
    out.object(
      cidId,
      `<</Type/Font/Subtype/${info.cff ? 'CIDFontType0' : 'CIDFontType2'}/BaseFont/${baseName}` +
        `/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${descriptorId} 0 R/W[${widths}]` +
        `${info.cff ? '' : '/CIDToGIDMap/Identity'}>>`,
    );
    const cmap = toUnicodeCmap(ids, font.unicodes(ids));
    out.object(unicodeId, '<</Filter/FlateDecode>>', await compress(new TextEncoder().encode(cmap)));
    out.object(
      used.objects.type0,
      `<</Type/Font/Subtype/Type0/BaseFont/${baseName}/Encoding/Identity-H/DescendantFonts[${cidId} 0 R]/ToUnicode ${unicodeId} 0 R>>`,
    );
  }

  const fontEntries = [...fonts.values()].map((f) => `/${f.name} ${f.objects.type0} 0 R`).join('');
  const alphaEntries = [...alphas].map(([key, name]) => `/${name}<</${key.replace(' ', ' ')}>>`).join('');
  const imageEntries = [...images.values()].map((image) => (image ? `/${image.name} ${image.id} 0 R` : '')).join('');
  const patternEntries = patterns.map(([name, id]) => `/${name} ${id} 0 R`).join('');
  out.object(
    resourcesId,
    `<</Font<<${fontEntries}>>/ExtGState<<${alphaEntries}>>${imageEntries ? `/XObject<<${imageEntries}>>` : ''}` +
      `${patternEntries ? `/Pattern<<${patternEntries}>>` : ''}>>`,
  );
  out.object(pagesId, `<</Type/Pages/Kids[${kids.map((k) => `${k} 0 R`).join(' ')}]/Count ${kids.length}>>`);
  out.object(catalog, `<</Type/Catalog/Pages ${pagesId} 0 R>>`);
  const date = options.date ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const zone = `${offset >= 0 ? '+' : '-'}${pad(Math.floor(Math.abs(offset) / 60))}'${pad(Math.abs(offset) % 60)}'`;
  const stamp = `D:${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}${zone}`;
  out.object(
    infoId,
    `<</Title<FEFF${utf16Hex(options.title)}>/Creator(MuseScore Studio Version: ${MUSESCORE_VERSION})/Producer(Melodraft)/CreationDate(${stamp})>>`,
  );
  return out.finish(catalog, infoId);
}

/** The images a page draws, each file once with the largest size it is drawn at (pmSize, for an SVG's pixels). */
function largestImages(page: DrawPage): Map<string, [number, number]> {
  const found = new Map<string, [number, number]>();
  const walk = (item: DrawItem): void => {
    for (const d of item.datas ?? []) {
      for (const p of d.pixmaps ?? []) {
        if (!p.data) continue;
        const old = found.get(p.data);
        if (!old || p.pmSize[0] * p.pmSize[1] > old[0] * old[1]) found.set(p.data, p.pmSize);
      }
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  return found;
}

/** An SVG image's path in PDF operators, with QPdf::generatePath's close: "h" where a subpath ends where it began
 *  (QPainterPath's closeSubpath is a line back to the start), and at a polygon's close. */
function svgPathOps(elements: SvgPathElement[]): string {
  const ops: string[] = [];
  const p = (x: number, y: number) => `${factor(x)} ${factor(y)}`;
  let open = false;
  let sx = 0;
  let sy = 0;
  let lx = 0;
  let ly = 0;
  const closeIfBack = () => {
    if (open && lx === sx && ly === sy) ops.push('h');
    open = false;
  };
  for (let i = 0; i < elements.length; i += 1) {
    const [type, x, y] = elements[i];
    if (type === MOVE) {
      closeIfBack();
      ops.push(`${p(x, y)} m`);
      sx = lx = x;
      sy = ly = y;
      open = true;
    } else if (type === LINE) {
      ops.push(`${p(x, y)} l`);
      lx = x;
      ly = y;
    } else if (type === CURVE) {
      const [, x2, y2] = elements[i + 1];
      const [, x3, y3] = elements[i + 2];
      ops.push(`${p(x, y)} ${p(x2, y2)} ${p(x3, y3)} c`);
      lx = x3;
      ly = y3;
      i += 2;
    } else if (open) {
      ops.push('h');
      open = false;
    }
  }
  closeIfBack();
  return ops.join(' ');
}
