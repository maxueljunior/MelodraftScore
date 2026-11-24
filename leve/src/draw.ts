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
 *  the first font of Qt's list that has it (QFontEngineMulti): the engine measures it so and says which. */
export type TextRun = [start: number, length: number, file: string, notdef?: number];
export interface DrawText {
  text: string;
  point?: [number, number];
  /** The SVG's commands only (patch 0033, item L6l4): where QPainter::drawText starts a text drawn at `point`, the x in
   *  1/64 cut from the engine's whole number (QFixed::fromReal), which `point`'s decimals may have rounded. */
  x64?: number;
  rect?: [number, number, number, number];
  /** Only when a character comes from another font, or is drawn as the .notdef glyph (item L2d). */
  runs?: TextRun[];
}

/** A text's pieces, each with its font (a font file as the family, item L2d) and its text: the whole text with its own
 *  font when the engine gave no pieces. HarfBuzz shapes a .notdef piece's characters as the .notdef glyph by itself; the
 *  canvas draws NOTDEF in their place. */
export function textPieces(item: DrawText, font: DrawFont): { font: DrawFont; text: string; notdef: boolean }[] {
  if (!item.runs?.length) return [{ font, text: item.text, notdef: false }];
  return item.runs.map(([start, length, file, notdef]) => ({
    font: file ? { ...font, family: file } : font,
    text: item.text.slice(start, start + length),
    notdef: Boolean(notdef),
  }));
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
 *  advance in font units (hmtx), `advance` the shaped one with the kerning. */
export function qtGlyphPlaces(
  font: DrawFont,
  upem: number,
  glyphs: { advance: number; dx: number; dy: number }[],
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
    const kerning = fixed((g.advance - raw[i]) * s);
    pen += whole ? Math.round(Math.round(raw[i] * s) + kerning) : fixed(raw[i] * s) + kerning;
  });
  // where the next piece of the text starts (item L2d)
  return { size, x, y, advance: pen };
}

function fontOf(font: DrawFont): string {
  const style = font.italic ? 'italic ' : '';
  return `${style}${cssWeight(font)} ${fontSizeOf(font)}px "${font.family}"`;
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

/** An image file's type, by its first bytes (the engine only gives the five a browser draws, and SVG). */
export function imageType(bytes: Uint8Array): string {
  if (isSvg(bytes)) return 'image/svg+xml';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return 'image/gif';
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return 'image/webp';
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

/** What drawData needs of drawPage: its scale and first pixel, and whether an image was drawn without its tiles or
 *  filters made for it. */
interface View {
  sx: number;
  sy: number;
  left: number;
  top: number;
  untiled: boolean;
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
    ctx.fillStyle = state.pen.color;
    ctx.textBaseline = 'alphabetic';
    const [x, y] = item.point ?? item.rect ?? [0, 0];
    if (!item.runs) {
      ctx.font = fontOf(state.font);
      ctx.fillText(item.text.replace(HIDDEN_BY_QT, ''), x * UNIT, y * UNIT);
      continue;
    }
    // Item L2d: each piece with its font, one after the other, as Qt draws a text whose pieces come from several fonts
    // (QPainter's drawTextItem for QFontEngineMulti)
    let pen = x * UNIT;
    for (const piece of textPieces(item, state.font)) {
      const shown = piece.notdef ? NOTDEF.repeat([...piece.text].length) : piece.text.replace(HIDDEN_BY_QT, '');
      ctx.font = fontOf(piece.font);
      ctx.fillText(shown, pen, y * UNIT);
      pen += ctx.measureText(shown).width;
    }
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
    ctx.drawImage(image, x * UNIT, y * UNIT, item.pmSize[0], item.pmSize[1]);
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
 *  for this scale and place (loadImages with them, then draw again); they are drawn at 1200 dpi and by the browser. */
export function drawPage(ctx: Context, page: DrawPage, scale = 1, left = 0, top = 0, scaleY = scale): boolean {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scaleY, -left, -top);
  const base = ctx.getTransform();
  const view: View = { sx: scale, sy: scaleY, left, top, untiled: false };
  drawItem(ctx, page.item, page.states, base, view, decodedImages.get(page));
  ctx.restore();
  return !view.untiled;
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

