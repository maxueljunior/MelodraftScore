// Draws one page of the engine's draw commands on a canvas.
// The format is MuseScore's own "draw data" (src/framework/draw/utils/drawdatajson.cpp):
// a tree of items, each with batches of paths, polygons and texts that share a numbered state
// (pen, brush, font, transform). Coordinates are multiplied by 1000 and are in units of 1/360 inch.
//
// This file is also imported by the Node tools in tools/leve/ (Node strips the types), so it only uses
// TypeScript that can be erased: no enums, no namespaces, no imports.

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
  texts?: { text: string; point?: [number, number]; rect?: [number, number, number, number] }[];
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
): { size: number; x: number[]; y: number[] } {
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
  return { size, x, y };
}

function fontOf(font: DrawFont): string {
  const style = font.italic ? 'italic ' : '';
  return `${style}${cssWeight(font)} ${fontSizeOf(font)}px "${font.family}"`;
}

function drawData(ctx: Context, data: DrawData, states: Record<number, DrawState>, base: DOMMatrix): void {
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
    ctx.font = fontOf(state.font);
    ctx.fillStyle = state.pen.color;
    ctx.textBaseline = 'alphabetic';
    const [x, y] = item.point ?? item.rect ?? [0, 0];
    ctx.fillText(item.text.replace(HIDDEN_BY_QT, ''), x * UNIT, y * UNIT);
  }
}

function drawItem(ctx: Context, item: DrawItem, states: Record<number, DrawState>, base: DOMMatrix): void {
  for (const data of item.datas ?? []) drawData(ctx, data, states, base);
  for (const child of item.children ?? []) drawItem(ctx, child, states, base);
}

/** Draws the page with `scale` canvas pixels per engine unit (1 gives 360 dpi). With `left` and `top`, the canvas
 *  holds only the piece of the page from that pixel on (a tile of an image too big for one canvas). With `scaleY`,
 *  another scale down than across (a video frame, whose painter rounds the page's width and height apart). */
export function drawPage(ctx: Context, page: DrawPage, scale = 1, left = 0, top = 0, scaleY = scale): void {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scaleY, -left, -top);
  const base = ctx.getTransform();
  drawItem(ctx, page.item, page.states, base);
  ctx.restore();
}

const BOLD = 75;

export interface FontStyle {
  family: string;
  bold: boolean;
  italic: boolean;
  type: number;
}

/** Family and style of every font a page uses, for loading them before drawing. */
export function fontStylesOf(page: DrawPage): FontStyle[] {
  const styles = new Map<string, FontStyle>();
  for (const { font } of Object.values(page.states)) {
    const style = { family: font.family, bold: font.weight >= BOLD, italic: Boolean(font.italic), type: font.type ?? 0 };
    styles.set(JSON.stringify(style), style);
  }
  return [...styles.values()];
}

/** A font file as the engine resolved it (leve_font_file): whether the file itself is bold or italic. */
export interface FaceFile {
  file: string;
  bold: boolean;
  italic: boolean;
}

/** What the browser imitates when a text asks for a style its font file has not (Chromium's synthetic bold and
 *  italic, measured on its canvas): the outline grows by a stroke of 1/32 of the size, and slants by 1/4. */
export const SYNTHETIC_SLANT = 0.25;
export const syntheticBoldStroke = (size: number): number => size / 32;
export function synthesized(font: DrawFont, face: FaceFile): { bold: boolean; italic: boolean } {
  return { bold: cssWeight(font) >= 600 && !face.bold, italic: Boolean(font.italic) && !face.italic };
}

