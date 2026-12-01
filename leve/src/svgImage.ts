// An SVG image's own drawing as paths (item L4s of docs/LEVE.md), for File > Export as PDF and SVG. The desktop
// draws an SVG image there with QSvgRenderer on the PDF's and the SVG's painter, which write the image's shapes as
// paths; the screen and the PNG draw it with the browser (draw.ts), as pixels are pixels.
//
// This reads the file the engine gives (leveimages.cpp: the root already with the viewBox Qt maps to the image's box)
// as QSvgHandler does, for what SVG Tiny draws with shapes: <g>, <use>, <rect>, <circle>, <ellipse>, <line>,
// <polyline>, <polygon> and <path>, with their transforms, colours, opacities and strokes, inherited down the tree;
// linear and radial gradients (item L4u), and <style> sheets with type, class and id selectors. A clip path is not
// applied, as the desktop app (Qt 6.10) draws the clipped shapes whole in its PDF, SVG and PNG. <text> and <tspan>
// (item L4v) and <textArea> (item L4y) in the fonts the engine has, laid out as QSvgText: their outlines, and their
// glyphs for the PDF; a textArea's lines broken where QUnicodeTools allows (item L4z, qtLineBreak.ts). The browser
// draws no textArea: for the screen, the PNG and the video, textAreasAsPaths gives the file with each one (and each
// <use> of one) as paths, and drawnAsQt (item L4w2) also the markers, symbols, <image>s, patterns and filters that
// the browser draws otherwise than Qt. Each <text> goes as paths too, in the app's font, not the browser's (L4z3, L4z5).
// Each shape becomes Qt's paths, in Qt's order (QT_SVG_DRAW_SHAPE: the fill without a pen, then the stroke without a
// brush). Item L4w: markers (QSvgMarker: paths under a clip, in the fill's pass and again in the stroke's), symbols
// through <use> (clipped to their viewBox), <image>s, and what the desktop draws as an image at the page's 1200 dpi
// (a mask, a filter, an opacity over more than one shape): a layer, which the browser draws from the element alone.
// A file with something else to draw (a pattern, a text in a font the app leve has not…) is not read: the export
// keeps the pixels (PDF) or the file (SVG) of item L4r.
//
// Downloaded only when a page with an SVG image is exported (a dynamic import in pdf.ts), or a page with a textArea
// or a <text> is drawn (engine.worker.ts). Also imported by the Node
// tools in tools/leve/ (Node strips the types): only erasable TypeScript here.

import { multiply, shownGlyphs, svgRootTag, type DrawFont, type Matrix } from './draw.ts';
import type { ExportFace } from './pdf.ts';
import { mulFix, qtGlyphOutline, qtGlyphOutlineFt } from './qtOutline.ts';
import { patternHead, patternTile, type PatternTileAt } from './svgLayer.ts';
import type { FilterAt, FilterMask, FilterPrimitive, SubRegion } from './svgFilter.ts';

/** The font file of a text's family and style, open in HarfBuzz (exportPages.ts's faces); with `text`, the whole font
 *  in place of a copy cut to some scripts that does not cover it (item L4z2, as the engine reads it, L2f). */
export type SvgFaceOf = (font: DrawFont, text?: string) => ExportFace | null;

/** [type, x, y], as the engine's paths (draw.ts): 0 move, 1 line, 2 curve (followed by two more points); and 3, a
 *  polygon's close (Z), which a QPainterPath has not: its closeSubpath is a line back to the start. */
export type SvgPathElement = [number, number, number];
export const SVG_CLOSE = 3;

export interface SvgPaint {
  /** #rrggbb; black for a gradient, as the desktop's SVG writes one. */
  color: string;
  /** 0 to 1: the colour's own, times fill-opacity or stroke-opacity, times each opacity around it (Qt's painter
   *  opacity, per shape). For a gradient, only the opacities (the desktop's PDF does not use them there). */
  alpha: number;
  /** The part of `alpha` that is the painter's opacity (the opacities and fill-opacity or stroke-opacity: Qt's
   *  QPainter::setOpacity), which the desktop's SVG writes as `opacity` and the colour's own alpha as fill-opacity or
   *  stroke-opacity (item L4w8). Absent: all of `alpha` is the colour's. */
  opacity?: number;
  /** A gradient (item L4u): the desktop's PDF paints it as a shading; its SVG writes it as black. */
  gradient?: SvgGradient;
  /** A pattern (item L4w), only a fill's: the desktop's PDF tiles an image of it (QSvgPattern::patternImage); its
   *  SVG writes a transparent pixel (QPainter's emulation of a texture brush). */
  pattern?: SvgPattern;
}
/** A pattern as QSvgPattern makes its tile, with what depends on the page's pixels left to the writer (pdf.ts). */
export interface SvgPattern {
  /** The tile's content for the browser, as a layer's (SvgLayer's svg): the pattern's children in its style. */
  svg: string;
  /** The pattern's rectangle against the element's bounds (m_rect.resolveRelativeLengths), and its translation
   *  (translationRelativeToBoundingBox, which leaves out the bounds' corner). */
  rect: [number, number, number, number];
  translation: [number, number];
  /** patternTransform. */
  transform: Matrix;
  /** The content's viewBox (then patternContentUnits does not count), or null. */
  viewBox: [number, number, number, number] | null;
  /** For patternContentUnits="objectBoundingBox", the element's bounds (the content is scaled by their size in
   *  pixels); null for userSpaceOnUse (scaled by the painter's). */
  bounds: [number, number, number, number] | null;
  /** The element's own transform: Qt makes the tile with the painter's transform before it (the fill is applied
   *  before the transform). */
  own: Matrix;
}
export interface SvgGradient {
  radial: boolean;
  /** Linear: x1, y1, x2, y2. Radial: fx, fy, cx, cy, r (the focal radius is 0). */
  coords: number[];
  /** Offset (0 to 1, increasing), #rrggbb and alpha (0 to 255, QColor's), as QGradient keeps them; [] for none. */
  stops: [number, string, number][];
  spread: 'pad' | 'reflect' | 'repeat';
  /** The gradient's space to the shape's user space, as the desktop's PDF has it: gradientTransform for
   *  userSpaceOnUse; for objectBoundingBox the path's bounding box alone (that PDF loses the gradientTransform). */
  matrix: Matrix;
}
export interface SvgStroke extends SvgPaint {
  width: number;
  cap: 'butt' | 'round' | 'square';
  join: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  /** In user units, an even count; [] for a solid line. */
  dashes: number[];
  dashOffset: number;
}
/** One shape painted once: filled (`fill`) or stroked (`stroke`). */
export interface SvgShape {
  elements: SvgPathElement[];
  /** The shape's user space to the viewBox's. */
  matrix: Matrix;
  /** QPainterPath's fill rule: odd-even for a rect, circle or ellipse (drawRect, drawEllipse), else fill-rule's. */
  evenOdd: boolean;
  fill?: SvgPaint;
  stroke?: SvgStroke;
  /** A text's glyphs (item L4v), filled: the PDF writes them as text in their font, the SVG writes `elements` (their
   *  outlines). The baseline's start is the shape's (0, 0). */
  text?: SvgGlyphRun;
  /** A text's outline, stroked (QTextLayout's text outline): the desktop's SVG writes it with fill-opacity="0". */
  outline?: boolean;
  /** A clip (item L4w): the viewport of the marker or the symbol the shape is drawn in (QPainter::setClipRect), as a
   *  path in the shape's own space. */
  clip?: SvgPathElement[];
  /** An <image> of the file (item L4w): its file (base64) drawn over `rect` (x, y, width, height) in the shape's
   *  space, with the painter's opacity `alpha`, brush and pen (`state`, item L4w8). No `elements`, `fill` nor
   *  `stroke`. */
  image?: { data: string; rect: [number, number, number, number]; alpha: number; state?: SvgPainterState };
  /** How QPainter gives the shape to the desktop's SVG writer (item L4w8): a polygon's points (QSvgPolygon, and a
   *  polyline's fill), which SvgPaintEngine::drawPolygon makes an odd-even path whatever the fill rule, or a line's or
   *  a polyline's stroke (drawLine, drawPolyline), which it writes as a <polyline>. */
  drawn?: 'polygon' | 'polyline';
  /** What the desktop draws into an image of its own (item L4w). No `elements`, `fill` nor `stroke`. */
  layer?: SvgLayer;
}
/** An element the desktop draws into an image at the page's resolution (1200 dpi) and then paints: one with a mask
 *  (QSvgNode::drawWithMask) or a filter (applyFilter), or a group with an opacity and more than one shape, a symbol
 *  with more than one, a shape with markers (requiresGroupRendering, a layer). Here the browser draws that image. */
export interface SvgLayer {
  /** The element alone, in the shape's user space: the file's definitions, then the element with the style it
   *  inherits, its own transform and opacity left out (they are the shape's matrix and `alpha`). */
  svg: string;
  /** Its bounds in that space (x0, y0, x1, y1): Qt's internalBounds, or the filter's region, or the bounds with the
   *  markers and strokes (decoratedInternalBounds) for a layer. */
  bounds: [number, number, number, number];
  /** The element's own bounds (internalBounds), for a filter's primitives (item L4w5). */
  item?: [number, number, number, number];
  /** How Qt makes the image's rectangle in pixels from them: a mask's QRectF::toAlignedRect, a filter's toRect, or a
   *  layer's tenth more on each side (as ints) and toAlignedRect. */
  kind: 'mask' | 'filter' | 'group';
  /** The painter's opacity the image is painted with (the element's and those around it). */
  alpha: number;
  /** The painter's brush and pen the image is painted with: the element's (item L4w8). */
  state?: SvgPainterState;
  /** The shapes drawn without the image, where nothing can draw it (Node): a layer's, with their opacities. */
  fallback: SvgShape[];
}

/** The brush and pen of QSvgRenderer's painter where it paints an image (QSvgImage, a layer), which the desktop's
 *  SVG writes in the <image> (SvgPaintEngine::updateState, item L4w8): the element's style over QSvgTinyDocument's
 *  initPainter (a black brush; QPen(Qt::NoBrush, 1, SolidLine, FlatCap, SvgMiterJoin), miter limit 4). */
export interface SvgPainterState {
  /** A colour (#rrggbb and its own alpha, 0 to 1), none (null), or a gradient or pattern ('other': nothing written). */
  brush: { color: string; alpha: number } | null | 'other';
  /** The pen, always a solid or dashed line: its colour black for none or a gradient (QPen::color, QBrush's). */
  pen: { color: string; alpha: number; width: number; cap: SvgStroke['cap']; join: SvgStroke['join']; miterLimit: number; dashes: number[]; dashOffset: number };
}

export interface SvgGlyphRun {
  face: ExportFace;
  size: number;
  /** Each glyph's number, place from the baseline's start (y down) and the text it stands for. */
  glyphs: { id: number; x: number; y: number; text: string }[];
  /** A bold or italic the font file has not, imitated as QPdfEngine does (item L4x): slanted by .3, and for bold the
   *  glyphs drawn again `bold` units to the left (half the font engine's line thickness). */
  synthetic?: { bold: number; italic: boolean };
}
export interface SvgImage {
  /** The root's viewBox: x, y, width, height. */
  box: [number, number, number, number];
  shapes: SvgShape[];
}

class Unsupported extends Error {}
const SVG_NS = 'http://www.w3.org/2000/svg';
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** The file's shapes, or null when it is not an SVG this reads (see the top of the file). A text needs `faceOf`. */
export function readSvgImage(text: string, faceOf?: SvgFaceOf): SvgImage | null {
  try {
    const read = readTree(text, faceOf);
    if (!read) return null;
    const { root, box, drawing } = read;
    drawChildren(root, styleOf(root, ROOT_STYLE, drawing), IDENTITY, drawing);
    return { box, shapes: drawing.shapes };
  } catch {
    return null;
  }
}

/** Item L4w9: the box around what QSvgRenderer draws of the file (x0, y0, x1, y1, in the viewBox's units), which the
 *  desktop draws without a clip (QSvgTinyDocument::draw sets none), so what passes the viewBox shows around the image.
 *  Each shape's path, a stroke's half width with room for its joins and caps (a miter's limit, a square cap's
 *  corner), an image's rectangle, a layer's bounds (a filter's region). Null where this does not read the file, or
 *  nothing is drawn. A text needs `faceOf`. */
export function drawnBounds(text: string, faceOf?: SvgFaceOf): [number, number, number, number] | null {
  const image = readSvgImage(text, faceOf);
  if (!image) return null;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of image.shapes) {
    let b = shapeBounds(s, s.matrix);
    if (s.stroke && !s.outline && b[0] <= b[2]) {
      const m = s.matrix;
      const room = (s.stroke.width / 2) * (Math.max(s.stroke.join === 'miter' ? s.stroke.miterLimit : 1, Math.SQRT2) - 1) * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
      b = [b[0] - room, b[1] - room, b[2] + room, b[3] + room];
    }
    if (!(b[0] <= b[2] && b[1] <= b[3]) || !b.every(Number.isFinite)) continue;
    [x0, y0, x1, y1] = [Math.min(x0, b[0]), Math.min(y0, b[1]), Math.max(x1, b[2]), Math.max(y1, b[3])];
  }
  return x0 <= x1 && y0 <= y1 ? [x0, y0, x1, y1] : null;
}

/** How far an image may be drawn past its box, each side, in the box's width or height (item L4w9): a drawing further
 *  away is cut there, or at the page's edge if that is further (item L4t6), so a stray shape does not make the browser
 *  draw an image larger than the page. */
const OVERFLOW_LIMIT = 4;
/** Room around the drawing past the box, in the box's larger side: its antialiased edge, a glyph past its line. */
const OVERFLOW_ROOM = 0.02;

/** Item L4w9: the file the browser draws (`file`, the one svgImage gives or the engine's) without the clip at its
 *  viewBox the browser puts on an image, where the drawing (`bounds`, drawnBounds) passes it: a root of its own around
 *  the drawing, with the file's root inside, in its place and not clipped (overflow="visible"; its own viewport stays,
 *  for its percentages). `overflow` is what the image is drawn past its box on each side (left, top, right, bottom),
 *  in the box's width or height. `limit`, on each side in the box's width or height, is where the drawing is cut
 *  (OVERFLOW_LIMIT, or up to the page's edge, item L4t6); `cut` says it was. Null where the drawing stays in the box. */
export function unclipped(
  file: string,
  bounds: [number, number, number, number],
  limit: [number, number, number, number] = [OVERFLOW_LIMIT, OVERFLOW_LIMIT, OVERFLOW_LIMIT, OVERFLOW_LIMIT],
): { svg: string; overflow: [number, number, number, number]; cut: boolean } | null {
  // The root's start tag: after the XML declaration, comments, processing instructions and the document type.
  const root = svgRootTag(file);
  if (!root) return null;
  const [at, end] = root;
  const tag = file.slice(at, end);
  const viewBox = /\sviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(tag);
  const box = numbers(viewBox?.[1] ?? viewBox?.[2] ?? '');
  if (box.length !== 4 || !(box[2] > 0) || !(box[3] > 0)) return null;
  const [bx, by, bw, bh] = box;
  const room = OVERFLOW_ROOM * Math.max(bw, bh);
  let cut = false;
  const past = (v: number, most: number) => {
    if (v > 0 && v + room > most) cut = true;
    return v > 0 ? Math.min(v + room, most) : 0;
  };
  const left = past(bx - bounds[0], limit[0] * bw);
  const top = past(by - bounds[1], limit[1] * bh);
  const right = past(bounds[2] - bx - bw, limit[2] * bw);
  const bottom = past(bounds[3] - by - bh, limit[3] * bh);
  if (!(left || top || right || bottom)) return null;
  const n = (v: number) => String(v);
  const [x, y, w, h] = [bx - left, by - top, bw + left + right, bh + top + bottom];
  const inner =
    tag.replace(/\s(?:x|y|width|height|overflow)\s*=\s*(?:"[^"]*"|'[^']*')/g, '') + ` x="${n(bx)}" y="${n(by)}" width="${n(bw)}" height="${n(bh)}" overflow="visible"`;
  const outer = `<svg xmlns="${SVG_NS}" width="${n(w)}" height="${n(h)}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" preserveAspectRatio="none">`;
  return {
    svg: file.slice(0, at) + outer + inner + file.slice(end) + '</svg>',
    overflow: [left / bw, top / bh, right / bw, bottom / bh],
    cut,
  };
}

/** The file's tree, its ids and each element's style sheet declarations, or null when it is not an SVG with a box. */
function readTree(text: string, faceOf?: SvgFaceOf, noBox = false): { root: XmlNode; box: SvgImage['box']; drawing: Drawing } | null {
  const root = parseXml(text);
  if (!root || root.name !== 'svg') return null;
  const box = noBox ? [0, 0, 0, 0] : numbers(root.attrs.viewBox ?? '');
  if (!noBox && (box.length !== 4 || !(box[2] > 0) || !(box[3] > 0))) return null;
  const ids = new Map<string, XmlNode>();
  // QSvgHandler applies each style sheet to the elements that come after it, as it reads them.
  const rules: CssRule[] = [];
  const index = (node: XmlNode): void => {
    if (node.attrs.id && !ids.has(node.attrs.id)) ids.set(node.attrs.id, node);
    if (node.name === 'style') {
      const type = node.attrs.type?.trim();
      if (!type || type === 'text/css') rules.push(...parseCss(node.text ?? '', rules.length));
    } else if (rules.length) node.css = cssOf(node, rules);
    node.children.forEach(index);
  };
  index(root);
  return { root, box: box as SvgImage['box'], drawing: { ids, shapes: [], depth: 0, faceOf, root, chain: [], inUse: false, cache: {} } };
}

/** The file with each textArea that this lays out (item L4y) in its place as paths, for the browser, which does not
 *  draw a textArea: the screen, the PNG and the video draw the image so, and the desktop app draws it there with
 *  QSvgRenderer. Each path in the textArea's place, with its own paint (the opacities around it are the browser's);
 *  so too each <text> (and each <use> of one), which the browser would draw in fonts of its own (items L4z3, L4z5):
 *  one this does not read stays the browser's. The rest of the file as it is. Null when nothing is laid out. */
export function textAreasAsPaths(text: string, faceOf: SvgFaceOf): string | null {
  return forTheBrowser(text, faceOf, null);
}

/** What the browser draws otherwise than the desktop's QSvgRenderer (item L4w2), for the screen, the PNG and the
 *  video: the file with each element that has markers, each <use> of a symbol (or of what has one of these), each
 *  <image> and each element filled with a pattern in its place as Qt draws it (paths, clips, images, the pattern's
 *  tile as Qt makes it), each filter Qt does not apply taken out (the browser then draws the element without it, as
 *  the CSS filter of a missing element), and each textArea as paths (textAreasAsPaths). `size` is the image's size
 *  in the engine's units (draw.ts's pmSize): a pattern's tile is made at the PDF's 1200 dpi, and each one goes in
 *  `tiles`, for the page to make it at the resolution it draws at (item L4w3, svgLayer.ts's tiledAt). An element
 *  with a filter Qt applies stays, between two comments, and goes in `filters`, for the page to draw it as Qt at its
 *  pixels (items L4w4 and L4w5, svgFilter.ts's filteredAt). Each mask's content goes through a filter that swaps
 *  red and blue, as Qt reads it (item L4w7, maskPieces). The rest stays the browser's. Null
 *  when nothing changes. */
export function drawnAsQt(text: string, faceOf: SvgFaceOf | undefined, size: [number, number], tiles?: PatternTileAt[], filters?: FilterAt[]): string | null {
  return forTheBrowser(text, faceOf, size, tiles, filters);
}

function forTheBrowser(text: string, faceOf: SvgFaceOf | undefined, size: [number, number] | null, tiles?: PatternTileAt[], filters?: FilterAt[]): string | null {
  try {
    const read = readTree(text, faceOf);
    if (!read) return null;
    const { root, box, drawing } = read;
    const pieces: Piece[] = [];
    // A filter Qt does not apply goes, and its id from the copies of the file in the layers and the tiles too.
    const ignored = size ? [...drawing.ids.values()].filter((node) => node.name === 'filter' && node.span && filterIgnored(node)) : [];
    for (const node of ignored) {
      pieces.push([...node.span!, '']);
      delete node.attrs.id;
    }
    const toPm: Matrix = size ? [size[0] / box[2], 0, 0, size[1] / box[3], 0, 0] : IDENTITY;
    const writer: BrowserWriter = { count: 0, toPm, prefix: uniquePrefix(text), tiles: [], filters: [] };
    // `out` takes the pieces; in a filtered element (`within`), what is inside it (item L4w6), no filter is the
    // page's; in a <use>'s copy (`copies`, its depth), the element is not kept for others.
    const visit = (child: XmlNode, parent: Style, around: Matrix, out: Piece[], within: boolean, copies: number): void => {
      if (SILENT.has(child.name)) return;
      // A nested <svg>: QSvgHandler skips it and all in it, and the browser would draw it (item L4t3).
      if (child.name === 'svg') {
        if (child.span) out.push([...child.span, '']);
        return;
      }
      try {
        const props = propertiesOf(child);
        if (props.get('display') === 'none') return;
        const inside = (node: XmlNode, style: Style, at: Matrix): Piece[] => {
          const sub: Piece[] = [];
          drawing.chain.push(node);
          try {
            for (const c of node.children) visit(c, style, at, sub, true, copies);
          } finally {
            drawing.chain.pop();
          }
          return sub;
        };
        const filter = size && child.span && !within ? qtFilterOf(child, props, parent, around, drawing, writer, text, inside, copies === 0) : null;
        if (filter) {
          writer.filters.push(filter);
          out.push([...child.span!, `<!--${filter.id}-->${text.slice(...child.span!)}<!--/${filter.id}-->`]);
          return;
        }
        const style = styleOf(child, parent, drawing);
        if (child.name === 'g' || child.name === 'a') {
          drawing.chain.push(child);
          try {
            for (const c of child.children) visit(c, style, multiply(around, transformOf(props.get('transform'))), out, within, copies);
          } finally {
            drawing.chain.pop();
          }
        } else if ((child.name === 'textArea' || child.name === 'text') && child.span) {
          const shapes: SvgShape[] = [];
          (child.name === 'text' ? drawText : drawTextArea)(child, style, transformOf(props.get('transform')), { ...drawing, shapes });
          out.push([...child.span, shapes.map((s) => browserPath(s, parent.opacity)).join('')]);
        } else if (child.name === 'use' && child.span && usesTextArea(child, drawing.ids, 0)) {
          // A <use> of a textArea (in <defs>, say), or of a group with one (item L4z): all it draws as paths, in the
          // style it gives, as QSvgUse draws it.
          const shapes: SvgShape[] = [];
          drawNode(child, parent, IDENTITY, { ...drawing, shapes });
          if (size) out.push([...child.span, browserShapes(shapes, parent.opacity, around, writer)]);
          else {
            // An image, a layer or a clip (item L4w) stays the browser's, with what it draws.
            if (shapes.some((s) => s.image || s.layer || s.clip)) throw new Unsupported('use');
            out.push([...child.span, shapes.map((s) => browserPath(s, parent.opacity)).join('')]);
          }
        } else if (size && child.name === 'use' && child.span && !within && copies < 8) {
          // A <use> of what has a filter the page draws (item L4w6): a copy of it in the <use>'s place, as QSvgUse
          // draws it there (its translation, then the element), each filter in it drawn as Qt.
          const href = child.attrs.href ?? '';
          const target = href.startsWith('#') ? drawing.ids.get(href.slice(1)) : undefined;
          const count = writer.filters.length;
          const sub: Piece[] = [];
          const own = multiply(transformOf(props.get('transform')), [1, 0, 0, 1, length(child, 'x'), length(child, 'y')]);
          if (target?.span && target.name !== 'svg' && target.name !== 'symbol' && hasFilter(target)) {
            drawing.chain.push(child);
            try {
              visit(target, style, multiply(around, own), sub, false, copies + 1);
            } finally {
              drawing.chain.pop();
            }
          }
          if (writer.filters.length > count) {
            const copy = withoutId(serialized(target!, sub));
            out.push([...child.span, `<g transform="matrix(${own.join(' ')})">${xmlOf(child, 'g', 'transform:none', copy)}</g>`]);
          } else if (drawnOtherwise(child, props, drawing.ids, 0)) drawnAsShapes(child, parent, around, out);
        } else if (size && child.span && drawnOtherwise(child, props, drawing.ids, 0)) drawnAsShapes(child, parent, around, out);
      } catch (error) {
        // What this does not read stays for the browser.
        if (!(error instanceof Unsupported)) throw error;
      }
    };
    const drawnAsShapes = (child: XmlNode, parent: Style, around: Matrix, out: Piece[]): void => {
      const shapes: SvgShape[] = [];
      drawNode(child, parent, IDENTITY, { ...drawing, shapes });
      const drawn = browserShapes(shapes, parent.opacity, around, writer);
      // Its id kept, for a <use> of it that stays the browser's.
      out.push([...child.span!, child.attrs.id ? `<g id="${xmlEscape(child.attrs.id)}">${drawn}</g>` : drawn]);
    };
    const rootStyle = styleOf(root, ROOT_STYLE, drawing);
    for (const child of root.children) visit(child, rootStyle, IDENTITY, pieces, false, 0);
    // Each mask's red and blue as Qt reads them (item L4w7).
    if (size) pieces.push(...maskPieces(text, drawing));
    if (!pieces.length) return null;
    tiles?.push(...writer.tiles);
    filters?.push(...writer.filters);
    pieces.sort((a, b) => a[0] - b[0]);
    let out = '';
    let at = 0;
    for (const [start, end, paths] of pieces) {
      if (start < at) continue;
      out += text.slice(at, start) + paths;
      at = end;
    }
    return out + text.slice(at);
  } catch {
    return null;
  }
}

/** Whether Qt draws the element otherwise than the browser (item L4w2): an <image> (stretched), an element with
 *  markers (QSvgMarker), one filled with a pattern of its own (its tile from the user space's origin), a <use> of a
 *  symbol or of something that is one of these. */
function drawnOtherwise(node: XmlNode, props: Map<string, string>, ids: Map<string, XmlNode>, depth: number): boolean {
  if (depth > 32) return false;
  // A symbol is drawn only through a <use>.
  if (node.name === 'image' || (node.name === 'symbol' && depth > 0)) return true;
  if (node.name === 'use') {
    const href = node.attrs.href ?? '';
    const target = href.startsWith('#') ? ids.get(href.slice(1)) : undefined;
    return !!target && target.name !== 'svg' && drawnOtherwise(target, propertiesOf(target), ids, depth + 1);
  }
  if ((node.name === 'path' || node.name === 'line' || node.name === 'polyline' || node.name === 'polygon') && requiresGroup(node, props)) return true;
  const fill = urlId(props.get('fill'));
  if (fill && ids.get(fill)?.name === 'pattern') return true;
  if (depth === 0) return false;
  return node.children.some((c) => !SILENT.has(c.name) && drawnOtherwise(c, propertiesOf(c), ids, depth + 1));
}

/** A filter with a primitive Qt 6.10 has not, which it does not apply (QSvgFilterContainer::supported). */
function filterIgnored(filter: XmlNode): boolean {
  return filter.children.some((c) => c.name.startsWith('fe') && !FILTER_PRIMITIVES.has(c.name));
}

/** A piece of the file for the browser: from, to, and the text in their place. */
type Piece = [number, number, string];

/** Whether the element, or one in it, has a filter. */
function hasFilter(node: XmlNode): boolean {
  return !!urlId(propertiesOf(node).get('filter')) || node.children.some((c) => !SILENT.has(c.name) && hasFilter(c));
}

/** The element as XML again, with `pieces` in the place of the elements in it they replace. */
function serialized(node: XmlNode, pieces: Piece[]): string {
  const byStart = new Map(pieces.map((p) => [p[0], p[2]]));
  const write = (n: XmlNode): string => {
    const piece = n.span ? byStart.get(n.span[0]) : undefined;
    if (piece !== undefined) return piece;
    if (n.parts || n.name === 'style') return xmlOf(n);
    return xmlOf(n, n.name, '', n.children.map(write).join(''));
  };
  return write(node);
}

/** The element's text without the id of its first tag (a copy of it, item L4w6), after a comment before it. */
function withoutId(xml: string): string {
  const at = xml.startsWith('<!--') ? xml.indexOf('-->') + 3 : 0;
  const tag = /^<[^\s/>]+(?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>/.exec(xml.slice(at))?.[0];
  if (!tag) return xml;
  return xml.slice(0, at) + tag.replace(/\s+id\s*=\s*(?:"[^"]*"|'[^']*')/, '') + xml.slice(at + tag.length);
}

/** An element with a filter the page draws as Qt (items L4w4 to L4w6, svgFilter.ts): one Qt draws through
 *  applyFilter, with a filter Qt applies. What is in it that the browser draws otherwise (drawnOtherwise, a textArea)
 *  goes as Qt draws it in the copy the browser draws (`inside` for a group's elements); its mask goes with it, which
 *  the page applies after the filter, as Qt; and where a <use> the page does not copy may refer to it, it is `keep`.
 *  Null for one that stays the browser's. */
function qtFilterOf(
  node: XmlNode,
  props: Map<string, string>,
  parent: Style,
  around: Matrix,
  drawing: Drawing,
  writer: BrowserWriter,
  text: string,
  inside: (node: XmlNode, style: Style, around: Matrix) => Piece[],
  keepable: boolean,
): FilterAt | null {
  if (!LAYERED.has(node.name)) return null;
  const filter = drawing.ids.get(urlId(props.get('filter')) ?? '');
  if (filter?.name !== 'filter' || filterIgnored(filter)) return null;
  const primitives = primitivesOf(filter);
  if (!primitives) return null;
  if (!drawing.faceOf && /<(?:[\w.-]+:)?textArea[\s/>]/.test(text.slice(...node.span!))) return null;
  const maskNode = drawing.ids.get(urlId(props.get('mask')) ?? '');
  let mask: FilterMask | undefined;
  const shapes: SvgShape[] = [];
  try {
    if (maskNode?.name === 'mask' && maskMade(maskNode, drawing)) mask = filterMaskOf(maskNode, drawing);
    drawNode(node, parent, IDENTITY, { ...drawing, shapes });
  } catch (error) {
    if (error instanceof Unsupported) return null;
    throw error;
  }
  const layer = shapes.length === 1 ? shapes[0].layer : undefined;
  if (!layer || layer.kind !== 'filter' || !(layer.bounds[2] >= layer.bounds[0]) || !(parent.opacity > 0)) return null;
  const own = transformOf(props.get('transform'));
  let svg: string;
  try {
    if (node.name === 'g') {
      // The group's elements as Qt draws them, with the opacities in it (its own and those around are the image's).
      svg = layerSvg(node, drawing, true, inside(node, { ...styleOf(node, parent, drawing), opacity: 1 }, multiply(around, own)));
    } else if (drawnOtherwise(node, props, drawing.ids, 0)) {
      // The element drawn as Qt draws it, in its own space, without its opacities (the image's).
      const drawn: SvgShape[] = [];
      drawNode(node, parent, invert(own), { ...drawing, shapes: drawn, layering: node });
      svg = layerSvg(node, drawing, true, `<g>${browserShapes(drawn, styleOf(node, parent, drawing).opacity, multiply(around, own), writer)}</g>`);
    } else svg = layerSvg(node, drawing, true);
  } catch (error) {
    if (error instanceof Unsupported) return null;
    throw error;
  }
  const toParent = multiply(writer.toPm, around);
  return {
    id: `${writer.prefix}${(writer.count += 1)}`,
    svg,
    region: layer.bounds,
    ...(layer.item ? { bounds: layer.item } : {}),
    ...((filter.attrs.primitiveUnits ?? '').includes('objectBoundingBox') ? { boxUnits: true } : {}),
    m: multiply(toParent, shapes[0].matrix),
    parent: toParent,
    opacity: Math.min(1, layer.alpha / parent.opacity),
    primitives,
    ...(mask ? { mask } : {}),
    ...(keepable && node.attrs.id && text.includes(`#${node.attrs.id}`) ? { keep: true } : {}),
  };
}

/** QSvgHandler's createMaskNode, for the page to apply the mask after a filter (item L4w6): its rectangle (from
 *  -10%, -10%, 120%, 120%; a percentage in user space is of the viewBox), its content units and its content with the
 *  style around it. Undefined for a mask with a mask of its own, which QSvgMask::createMask makes no image of. */
function filterMaskOf(mask: XmlNode, drawing: Drawing): FilterMask | undefined {
  const other = drawing.ids.get(urlId(propertiesOf(mask).get('mask')) ?? '');
  if (other) {
    if (other.name === 'mask' && maskMade(other, drawing)) return undefined;
    throw new Unsupported('a mask with a mask');
  }
  const a = mask.attrs;
  const user = (a.maskUnits ?? '').includes('userSpaceOnUse');
  const [, , vw, vh] = numbers(drawing.root.attrs.viewBox ?? '');
  const v: [number, number, number, number] = [-0.1, -0.1, 1.2, 1.2];
  const box: [boolean, boolean, boolean, boolean] = [true, true, true, true];
  ['x', 'y', 'width', 'height'].forEach((name, i) => {
    const s = a[name];
    if (!s) return;
    const l = qtLength(s);
    v[i] = l[1] === '%' ? (user ? (l[0] / 100) * (i % 2 ? vh : vw) : l[0] / 100) : qtPixels(l);
    box[i] = !user;
  });
  // QSvgMask::createMask: the styles of the mask and those around it (applyStyleRecursive), not their transforms.
  let out = mask.children.map((c) => xmlOf(c)).join('');
  for (let around: XmlNode | undefined = mask; around; around = around.parent) out = xmlOf(around, 'g', 'transform:none;mask:none;filter:none;clip-path:none', out);
  return { svg: defsOf(drawing) + out, v, box, content: (a.maskContentUnits ?? '').includes('objectBoundingBox') };
}

/** QSvgUtils::toDouble(str, &ok): the number at its start, and whether it is the whole string (an empty one is 0
 *  and whole). */
function qtDouble(s: string): [number, boolean] {
  const m = /^[+-]?\d*\.?\d*(?:[eE][+-]?\d*)?/.exec(s)![0];
  const n = parseFloat(m);
  const v = Number.isFinite(n) ? n : 0;
  return [/[eE]/.test(m) && !(Math.abs(Math.fround(v)) >= 1.1754943508222875e-38 && Math.abs(Math.fround(v)) < Infinity) ? 0 : v, m.length === s.length];
}

/** QSvgHandler's parseFilterBounds of a primitive (x, y, width and height, from 0, 0, 1 and 1 with no unit): a length
 *  in user space, a percentage a fraction (which marks x as one, as Qt), a point left without one. */
function subRegionOf(a: Record<string, string>): SubRegion | undefined {
  const v: SubRegion['v'] = [0, 0, 1, 1];
  const u: SubRegion['u'] = [0, 0, 0, 0];
  let any = false;
  ['x', 'y', 'width', 'height'].forEach((name, i) => {
    const s = (a[name] ?? '').trim();
    if (!s) return;
    any = true;
    const l = qtLength(s);
    v[i] = l[0];
    if (l[1] !== 'pt') {
      v[i] = qtPixels(l);
      u[i] = 1;
    }
    if (l[1] === '%') {
      v[i] /= 100;
      u[0] = 2;
    }
  });
  return any ? { v, u } : undefined;
}

/** A filter's primitives as QSvgHandler reads them (createFeOffsetNode, createFeGaussianBlurNode, createFeMergeNode,
 *  createFeColorMatrixNode, createFeCompositeNode, createFeFloodNode and createFeBlendNode); a flood of currentColor
 *  takes the handler's colour at that point of the reading (handlerColor, item L4w6). */
function primitivesOf(filter: XmlNode): FilterPrimitive[] {
  const number = (s: string) => {
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s);
    return m ? Number(m[0]) : 0;
  };
  const out: FilterPrimitive[] = [];
  for (const c of filter.children) {
    if (!c.name.startsWith('fe')) continue;
    const a = c.attrs;
    const sub = subRegionOf(a);
    const io = { in: a.in ?? '', result: a.result ?? '', ...(sub ? { sub } : {}) };
    if (c.name === 'feOffset') out.push({ type: 'offset', ...io, dx: a.dx ? symbolLength(a.dx) : 0, dy: a.dy ? symbolLength(a.dy) : 0 });
    else if (c.name === 'feGaussianBlur') {
      const s = a.stdDeviation ?? '';
      const parts = s.split(' ');
      const sx = Math.max(0, number(parts[0]));
      const sy = s.includes(' ') ? Math.max(0, number(parts[parts.length - 1])) : sx;
      out.push({ type: 'blur', ...io, sx, sy });
    } else if (c.name === 'feMerge') out.push({ type: 'merge', ...io, inputs: c.children.filter((n) => n.name === 'feMergeNode').map((n) => n.attrs.in ?? '') });
    else if (c.name === 'feColorMatrix') {
      const t = a.type ?? '';
      const kind = t.startsWith('saturate') ? 'saturate' : t.startsWith('hueRotate') ? 'hueRotate' : t.startsWith('luminanceToAlpha') ? 'luminanceToAlpha' : 'matrix';
      const values = a.values
        ? a.values
            .split(/[,\s]+/)
            .filter(Boolean)
            .slice(0, 20)
            .map(qtDouble)
            .filter(([, ok]) => ok)
            .map(([n]) => n)
        : null;
      out.push({ type: 'matrix', ...io, kind, values });
    } else if (c.name === 'feComposite') {
      const o = a.operator ?? '';
      const op = (['in', 'out', 'atop', 'xor', 'lighter', 'arithmetic'] as const).find((name) => o.startsWith(name)) ?? 'over';
      const k = (['k1', 'k2', 'k3', 'k4'] as const).map((name) => {
        const [n, ok] = qtDouble(a[name] ?? '');
        return op === 'arithmetic' && ok ? n : 0;
      }) as [number, number, number, number];
      out.push({ type: 'composite', ...io, in2: a.in2 ?? '', op, k });
    } else if (c.name === 'feFlood') {
      out.push({ type: 'flood', ...io, color: floodColor(a['flood-color'], a['flood-opacity'], () => handlerColor(filter)) });
    } else if (c.name === 'feBlend') {
      const m = a.mode ?? '';
      const mode = (['multiply', 'screen', 'darken', 'lighten'] as const).find((name) => m.startsWith(name)) ?? 'normal';
      out.push({ type: 'blend', ...io, in2: a.in2 ?? '', mode });
    }
  }
  return out;
}

/** QColor::setAlphaF (a float, to 16 bits with qRound) and alpha() (qt_div_257). */
function qtAlpha(op: number): number {
  const a16 = Math.trunc(Math.fround(Math.fround(Math.fround(op) * 65535) + 0.5));
  return (a16 - (a16 >> 8) + 0x80) >> 8;
}

/** constructColor: resolveColor of the colour (currentColor the handler's, `current`), then setAlphaF of the opacity
 *  (1 where it is not a number). Null where the colour does not resolve. */
function constructColor(color: string | undefined, opacity: string | undefined, current: () => [number, number, number, number]): [number, number, number, number] | null {
  const v = (color ?? '').trim();
  const c = v && !/^rgba/i.test(v) && v !== 'inherit' ? colorOf(v, null) : null;
  if (!c) return null;
  const out: [number, number, number, number] = c === 'currentColor' ? current() : [c.r, c.g, c.b, Math.round(c.a * 255)];
  if (opacity) {
    const [n, ok] = qtDouble(opacity);
    out[3] = qtAlpha(ok ? Math.min(1, Math.max(0, n)) : 1);
  }
  return out;
}

/** createFeFloodNode's colour as QColor::rgba() gives it: constructColor, or black with the opacity as a number (0
 *  for none: a flood with neither is transparent, as Qt). */
function floodColor(color: string | undefined, opacity: string | undefined, current: () => [number, number, number, number]): [number, number, number, number] {
  const c = constructColor(color, opacity, current);
  if (c) return c;
  const [n, ok] = qtDouble(opacity ?? '');
  return [0, 0, 0, ok ? qtAlpha(Math.min(1, Math.max(0, n))) : 255];
}

/** QSvgHandler::currentColor where it reads the element's children (item L4w6): each element around them pushes
 *  its `color` (and `color-opacity`) as parseColor reads it, one that does not resolve keeps the one before; black
 *  at the start. A filter's primitives are read with the filter's. */
function handlerColor(node: XmlNode | undefined): [number, number, number, number] {
  if (!node) return [0, 0, 0, 255];
  const props = propertiesOf(node);
  return constructColor(props.get('color'), props.get('color-opacity'), () => handlerColor(node.parent)) ?? handlerColor(node.parent);
}

/** What browserShapes needs across the file: the ids written so far, their prefix (none of the file's starts with it),
 *  the image's viewBox to its pixels at 360 dpi (pmSize; a pattern's tile is made at 1200 dpi), the tiles made and the
 *  filters the page draws. */
interface BrowserWriter {
  count: number;
  prefix: string;
  toPm: Matrix;
  tiles: PatternTileAt[];
  filters: FilterAt[];
}

/** The PDF's 1200 dpi, in pixels per pixel at 360 dpi. */
const AT_1200_DPI: Matrix = [1200 / 360, 0, 0, 1200 / 360, 0, 0];

function uniquePrefix(text: string): string {
  let prefix = 'qt-';
  while (text.includes(prefix)) prefix += 'x';
  return prefix;
}

/** Shapes as SVG elements for the browser, as Qt draws them (item L4w2): each path in its own paint (browserPath), a
 *  clip as a clipPath, an <image> stretched over its rectangle, a pattern's fill with the tile Qt makes, a layer's
 *  shapes in a group with its opacity (a mask's or a filter's: the browser draws the element). `opacity` is the
 *  opacities around them, which the browser applies itself; `around` their space to the image's viewBox. */
function browserShapes(shapes: SvgShape[], opacity: number, around: Matrix, writer: BrowserWriter): string {
  const n = (v: number) => String(Math.round(v * 1e6) / 1e6);
  const matrix = (m: Matrix) => `matrix(${m.map(n).join(' ')})`;
  const alphaOf = (a: number) => n(Math.min(1, a / opacity));
  let out = '';
  for (const s of shapes) {
    if (!(opacity > 0)) break;
    if (s.fill?.gradient || s.stroke?.gradient) throw new Unsupported('a gradient for the browser');
    let clip = '';
    if (s.clip) {
      if (s.layer) throw new Unsupported('a clipped layer');
      const id = `${writer.prefix}${(writer.count += 1)}`;
      out += `<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${browserD(s.clip)}" clip-rule="evenodd"/></clipPath>`;
      clip = ` clip-path="url(#${id})"`;
    }
    if (s.layer) {
      const layer = s.layer;
      if (layer.kind === 'group') out += `<g opacity="${alphaOf(layer.alpha)}">${browserShapes(layer.fallback, layer.alpha, around, writer)}</g>`;
      else out += `<g transform="${matrix(s.matrix)}" opacity="${alphaOf(layer.alpha)}">${layer.svg}</g>`;
      continue;
    }
    if (s.image) {
      const [x, y, w, h] = s.image.rect;
      const type = s.image.data.startsWith('/9j/') ? 'jpeg' : s.image.data.startsWith('R0lG') ? 'gif' : s.image.data.startsWith('Qk') ? 'bmp' : 'png';
      out +=
        `<image transform="${matrix(s.matrix)}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none"` +
        ` opacity="${alphaOf(s.image.alpha)}"${clip} href="data:image/${type};base64,${s.image.data}"/>`;
      continue;
    }
    const pattern = s.fill?.pattern;
    if (pattern) {
      const m = multiply(writer.toPm, multiply(around, multiply(s.matrix, invert(pattern.own))));
      const tile = patternTile(pattern, multiply(AT_1200_DPI, m));
      if (!tile || !s.elements.length) continue;
      const id = `${writer.prefix}${(writer.count += 1)}`;
      const head = patternHead(id, tile);
      const { rect, translation, transform, viewBox, bounds } = pattern;
      writer.tiles.push({ head, id, m, pattern: { rect, translation, transform, viewBox, bounds } });
      out += `<pattern ${head}${pattern.svg}</g></pattern>` +
        `<path transform="${matrix(s.matrix)}" d="${browserD(s.elements)}" fill="url(#${id})" fill-opacity="${alphaOf(s.fill!.alpha)}" fill-rule="${s.evenOdd ? 'evenodd' : 'nonzero'}" stroke="none"${clip}/>`;
      continue;
    }
    const path = browserPath(s, opacity);
    out += clip && path ? `${path.slice(0, -2)}${clip}/>` : path;
  }
  return out;
}

/** A path's d for the browser. */
function browserD(elements: SvgPathElement[]): string {
  const n = (v: number) => String(Math.round(v * 1e4) / 1e4);
  let d = '';
  for (let i = 0; i < elements.length; i += 1) {
    const [t, x, y] = elements[i];
    if (t === 2) {
      d += `C${elements
        .slice(i, i + 3)
        .map(([, a, b]) => `${n(a)} ${n(b)}`)
        .join(' ')}`;
      i += 2;
    } else d += `${t === 0 ? 'M' : 'L'}${n(x)} ${n(y)}${t === SVG_CLOSE ? 'Z' : ''}`;
  }
  return d;
}

/** Whether what a <use> refers to has a textArea or a <text> (item L4z5), itself or through another <use>. */
function usesTextArea(use: XmlNode, ids: Map<string, XmlNode>, depth: number): boolean {
  const href = use.attrs.href ?? '';
  const target = href.startsWith('#') ? ids.get(href.slice(1)) : undefined;
  if (!target || depth > 32) return false;
  const holds = (node: XmlNode): boolean => node.name === 'textArea' || node.name === 'text' || (node.name === 'use' ? usesTextArea(node, ids, depth + 1) : node.children.some(holds));
  return holds(target);
}

/** A shape as an SVG path for the browser, every property its own (none inherited from around it); `opacity` the
 *  opacities around it, which the browser applies itself. */
function browserPath(s: SvgShape, opacity: number): string {
  const n = (v: number) => String(Math.round(v * 1e4) / 1e4);
  const d = browserD(s.elements);
  if (!d || !(opacity > 0)) return '';
  const alpha = (paint: SvgPaint) => n(Math.min(1, paint.alpha / opacity));
  const head = `<path transform="matrix(${s.matrix.map(n).join(' ')})" d="${d}"`;
  if (s.fill) return `${head} fill="${s.fill.color}" fill-opacity="${alpha(s.fill)}" fill-rule="${s.evenOdd ? 'evenodd' : 'nonzero'}" stroke="none"/>`;
  const k = s.stroke!;
  return (
    `${head} fill="none" stroke="${k.color}" stroke-opacity="${alpha(k)}" stroke-width="${n(k.width)}" stroke-linecap="${k.cap}" ` +
    `stroke-linejoin="${k.join}" stroke-miterlimit="${n(k.miterLimit)}" stroke-dasharray="${k.dashes.length ? k.dashes.map(n).join(' ') : 'none'}" stroke-dashoffset="${n(k.dashOffset)}"/>`
  );
}

// --- XML: elements and attributes, enough for an SVG file (no DTD: an entity it would define is not known)

interface XmlNode {
  /** The local name, for an element in SVG's namespace (or none); other elements are not kept. */
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  parent?: XmlNode;
  /** A <style>'s text. */
  text?: string;
  /** A <text>'s or <tspan>'s content, its character data and elements in their order (item L4v). */
  parts?: (string | XmlNode)[];
  /** The declarations of the style sheets before it that select it, in their order (item L4u). */
  css?: Map<string, string>;
  /** Its place in the file: from its "<" to the end of its end tag (items L4y, L4z, L4w2). */
  span?: [number, number];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][\w.-]*);/g, (_, name: string) => {
    if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
    const known = ENTITIES[name];
    if (known === undefined) throw new Unsupported(`entity ${name}`);
    return known;
  });
}

function parseXml(text: string): XmlNode | null {
  let at = 0;
  let root: XmlNode | null = null;
  // Each open element: its node (null for one outside SVG's namespace) and its prefixes.
  const stack: { name: string; node: XmlNode | null; prefixes: Map<string, string>; start: number }[] = [];
  const end = (s: string, from: number): number => {
    const i = text.indexOf(s, from);
    if (i < 0) throw new Unsupported('unclosed markup');
    return i + s.length;
  };
  // A <style>'s or a text's character data, and CDATA sections.
  const isText = (node: XmlNode | null | undefined): node is XmlNode => node?.name === 'text' || node?.name === 'tspan' || node?.name === 'textArea';
  const styleText = (s: string): void => {
    const open = stack[stack.length - 1]?.node;
    if (open?.name === 'style') open.text = (open.text ?? '') + s;
    else if (isText(open)) (open.parts ??= []).push(s);
  };
  while (at < text.length) {
    const lt = text.indexOf('<', at);
    if (lt < 0) break;
    if (lt > at && (stack[stack.length - 1]?.node?.name === 'style' || isText(stack[stack.length - 1]?.node))) styleText(decode(text.slice(at, lt)));
    at = lt;
    if (text.startsWith('<!--', at)) at = end('-->', at + 4);
    else if (text.startsWith('<![CDATA[', at)) {
      const close = end(']]>', at);
      styleText(text.slice(at + 9, close - 3));
      at = close;
    } else if (text.startsWith('<?', at)) at = end('?>', at);
    else if (text.startsWith('<!', at)) {
      // <!DOCTYPE …>, with an internal subset in brackets.
      const bracket = text.indexOf('[', at);
      const close = text.indexOf('>', at);
      at = bracket >= 0 && bracket < close ? end('>', end(']', bracket)) : end('>', at);
    } else if (text[at + 1] === '/') {
      const close = end('>', at);
      const name = text.slice(at + 2, close - 1).trim();
      const open = stack.pop();
      if (!open || open.name !== name) throw new Unsupported('mismatched tag');
      if (open.node) open.node.span = [open.start, close];
      at = close;
    } else {
      at += 1;
      const nameStart = at;
      while (at < text.length && !/[\s/>]/.test(text[at])) at += 1;
      const qname = text.slice(nameStart, at);
      const raw: [string, string][] = [];
      let selfClosing = false;
      for (;;) {
        while (at < text.length && /\s/.test(text[at])) at += 1;
        if (at >= text.length) throw new Unsupported('unclosed tag');
        if (text[at] === '>') {
          at += 1;
          break;
        }
        if (text.startsWith('/>', at)) {
          at += 2;
          selfClosing = true;
          break;
        }
        const attrStart = at;
        while (at < text.length && !/[\s=/>]/.test(text[at])) at += 1;
        const attr = text.slice(attrStart, at);
        while (/\s/.test(text[at] ?? '')) at += 1;
        if (text[at] !== '=') throw new Unsupported('attribute without a value');
        at += 1;
        while (/\s/.test(text[at] ?? '')) at += 1;
        const quote = text[at];
        if (quote !== '"' && quote !== "'") throw new Unsupported('unquoted attribute');
        const close = text.indexOf(quote, at + 1);
        if (close < 0) throw new Unsupported('unclosed attribute');
        raw.push([attr, decode(text.slice(at + 1, close))]);
        at = close + 1;
      }
      const parent = stack[stack.length - 1];
      const prefixes = new Map(parent?.prefixes ?? [['', ''], ['xml', 'xml']]);
      for (const [attr, value] of raw) {
        if (attr === 'xmlns') prefixes.set('', value);
        else if (attr.startsWith('xmlns:')) prefixes.set(attr.slice(6), value);
      }
      const colon = qname.indexOf(':');
      const space = prefixes.get(colon < 0 ? '' : qname.slice(0, colon));
      const inSvg = (space === SVG_NS || space === '') && (!parent || parent.node !== null);
      let node: XmlNode | null = null;
      if (inSvg) {
        const attrs: Record<string, string> = {};
        for (const [attr, value] of raw) {
          if (attr === 'xmlns' || attr.startsWith('xmlns:')) continue;
          const c = attr.indexOf(':');
          // href in XLink's namespace or none; other prefixed attributes (inkscape:…, sodipodi:…) are not SVG's.
          if (c < 0) attrs[attr] = value;
          else if (attr.slice(c + 1) === 'href') attrs.href ??= value;
          else if (attr.startsWith('xml:')) attrs[attr] = value;
        }
        node = { name: colon < 0 ? qname : qname.slice(colon + 1), attrs, children: [], parent: parent?.node ?? undefined };
        if (parent) {
          parent.node!.children.push(node);
          if (isText(parent.node)) (parent.node.parts ??= []).push(node);
        } else if (!root) root = node;
        if (selfClosing) node.span = [lt, at];
      }
      if (!selfClosing) stack.push({ name: qname, node, prefixes, start: lt });
      else if (!parent && !root) return null;
    }
  }
  return root;
}

// --- Style: SVG's properties, inherited as QSvgHandler applies them

/** A paint: a colour, none (null), the current colour or a gradient element. */
type Paint = { r: number; g: number; b: number; a: number } | null | 'currentColor' | { server: XmlNode };
interface Style {
  fill: Paint;
  fillOpacity: number;
  evenOdd: boolean;
  stroke: Paint;
  strokeOpacity: number;
  strokeWidth: number;
  cap: SvgStroke['cap'];
  join: SvgStroke['join'];
  miterLimit: number;
  dashes: number[];
  dashOffset: number;
  color: { r: number; g: number; b: number; a: number };
  /** The opacities around, multiplied (Qt's painter opacity). */
  opacity: number;
  visible: boolean;
  /** QSvgFontStyle's, for a text (item L4v): none where the file says nothing (the painter's font, not known here);
   *  NaN for a size or weight Qt reads otherwise. */
  family: string | null;
  size: number | null;
  weight: number;
  italic: boolean;
  anchor: 'start' | 'middle' | 'end';
  /** xml:space="preserve". */
  preserve: boolean;
  /** Where a pattern fill was set (item L4w): QSvgFillStyle makes the brush there, with that element's bounds, the
   *  painter's pen of its parent (half its width around the bounds) and the transform before its own. */
  patternAt?: { node: XmlNode; own: Matrix; half: number };
}
/** QSvgTinyDocument's start: a black brush, no pen, and QSvgStrokeStyle's pen when one is set. */
const ROOT_STYLE: Style = {
  fill: { r: 0, g: 0, b: 0, a: 1 },
  fillOpacity: 1,
  evenOdd: false,
  stroke: null,
  strokeOpacity: 1,
  strokeWidth: 1,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dashes: [],
  dashOffset: 0,
  color: { r: 0, g: 0, b: 0, a: 1 },
  opacity: 1,
  visible: true,
  family: null,
  size: null,
  weight: 400,
  italic: false,
  anchor: 'start',
  preserve: false,
};

/** Properties that draw what this does not: the whole file is left to the pixels. (clip-path is not one: the desktop
 *  app does not clip; nor are mask, filter and the markers, item L4w, and the `marker` shorthand, which Qt does not
 *  read.) */
const UNSUPPORTED_PROPERTIES = ['vector-effect'];

/** The element's properties: its attributes, then the style sheets' declarations over them, then its style
 *  attribute's (the order the desktop app follows). */
function propertiesOf(node: XmlNode): Map<string, string> {
  const props = new Map<string, string>();
  for (const [name, value] of Object.entries(node.attrs)) props.set(name, value.trim());
  for (const [name, value] of node.css ?? []) props.set(name, value);
  for (const declaration of (node.attrs.style ?? '').split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    props.set(declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).replace(/!important/i, '').trim());
  }
  return props;
}

// --- CSS: the style sheets of <style> elements, as QCss selects (item L4u)

/** One compound selector: a type (or none, or *), ids and classes, and how it joins the one to its left. */
interface CssCompound {
  type: string | null;
  ids: string[];
  classes: string[];
  /** To the compound on the left: ' ' (an ancestor) or '>' (the parent). */
  joint: ' ' | '>';
}
interface CssRule {
  /** Left to right. */
  compounds: CssCompound[];
  specificity: number;
  order: number;
  declarations: [string, string][];
}

/** The rules of a style sheet. Selectors of types, classes and ids, joined by spaces or ">"; anything else (an
 *  attribute or a pseudo-class, @media…, !important) leaves the file to the pixels. */
function parseCss(text: string, order: number): CssRule[] {
  const rules: CssRule[] = [];
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--|-->/g, ' ');
  const re = /([^{}]*)\{([^{}]*)\}/g;
  let found: RegExpExecArray | null;
  let last = 0;
  while ((found = re.exec(css))) {
    if (css.slice(last, found.index).trim()) throw new Unsupported('css');
    last = re.lastIndex;
    const head = found[1].trim();
    if (head.startsWith('@') || /!important/i.test(found[2])) throw new Unsupported(`css ${head}`);
    const declarations: [string, string][] = [];
    for (const declaration of found[2].split(';')) {
      const colon = declaration.indexOf(':');
      if (colon < 0) {
        if (declaration.trim()) throw new Unsupported('css declaration');
        continue;
      }
      declarations.push([declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim()]);
    }
    for (const selector of head.split(',')) {
      const compounds: CssCompound[] = [];
      let joint: ' ' | '>' = ' ';
      for (const token of selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/)) {
        if (token === '>') {
          if (!compounds.length) throw new Unsupported('css selector');
          joint = '>';
          continue;
        }
        const m = /^(\*|[A-Za-z_][\w-]*)?((?:[.#][A-Za-z_-][\w-]*)*)$/.exec(token);
        if (!m || (!m[1] && !m[2])) throw new Unsupported(`css selector ${token}`);
        const parts = m[2].match(/[.#][\w-]+/g) ?? [];
        compounds.push({
          type: m[1] && m[1] !== '*' ? m[1] : null,
          ids: parts.filter((p) => p[0] === '#').map((p) => p.slice(1)),
          classes: parts.filter((p) => p[0] === '.').map((p) => p.slice(1)),
          joint,
        });
        joint = ' ';
      }
      if (!compounds.length || joint === '>') throw new Unsupported('css selector');
      const count = (f: (c: CssCompound) => number) => compounds.reduce((sum, c) => sum + f(c), 0);
      const specificity = count((c) => c.ids.length) * 0x10000 + count((c) => c.classes.length) * 0x100 + count((c) => (c.type ? 1 : 0));
      rules.push({ compounds, specificity, order: order + rules.length, declarations });
    }
  }
  if (css.slice(last).trim()) throw new Unsupported('css');
  return rules;
}

function compoundMatches(c: CssCompound, node: XmlNode): boolean {
  // A gradient's stop is matched only by its id and class (QSvgHandler's parseStopNode).
  if (c.type !== null && (c.type !== node.name || node.name === 'stop')) return false;
  if (c.ids.some((id) => node.attrs.id !== id)) return false;
  const classes = (node.attrs.class ?? '').split(/\s+/);
  return c.classes.every((cls) => classes.includes(cls));
}

function selectorMatches(compounds: CssCompound[], at: number, node: XmlNode): boolean {
  if (!compoundMatches(compounds[at], node)) return false;
  if (at === 0) return true;
  if (compounds[at].joint === '>') return !!node.parent && selectorMatches(compounds, at - 1, node.parent);
  for (let up = node.parent; up; up = up.parent) if (selectorMatches(compounds, at - 1, up)) return true;
  return false;
}

/** The declarations that select the element, the less specific first, then in the sheets' order. */
function cssOf(node: XmlNode, rules: CssRule[]): Map<string, string> | undefined {
  const matching = rules.filter((rule) => selectorMatches(rule.compounds, rule.compounds.length - 1, node));
  if (!matching.length) return undefined;
  matching.sort((a, b) => a.specificity - b.specificity || a.order - b.order);
  return new Map(matching.flatMap((rule) => rule.declarations));
}

function styleOf(node: XmlNode, parent: Style, drawing: Drawing): Style {
  const props = propertiesOf(node);
  const s: Style = { ...parent };
  for (const name of UNSUPPORTED_PROPERTIES) {
    const value = props.get(name);
    if (value && value !== 'none') throw new Unsupported(name);
  }
  const get = (name: string): string | undefined => {
    const value = props.get(name);
    return value === undefined || value === '' || value === 'inherit' ? undefined : value;
  };
  let v: string | undefined;
  if ((v = get('color')) !== undefined) {
    const c = colorOf(v, parent.color);
    if (c && c !== 'currentColor') s.color = c;
  }
  if ((v = get('fill')) !== undefined) {
    const p = paintOf(v, drawing);
    if (p !== undefined) s.fill = p;
  }
  if ((v = get('stroke')) !== undefined) {
    const p = paintOf(v, drawing);
    if (p !== undefined) s.stroke = p;
  }
  if ((v = get('fill-opacity')) !== undefined) s.fillOpacity = opacityOf(v, s.fillOpacity);
  if ((v = get('stroke-opacity')) !== undefined) s.strokeOpacity = opacityOf(v, s.strokeOpacity);
  if ((v = get('opacity')) !== undefined) s.opacity = parent.opacity * opacityOf(v, 1);
  if ((v = get('fill-rule')) !== undefined) s.evenOdd = v === 'evenodd';
  if ((v = get('stroke-width')) !== undefined) {
    const w = lengthOf(v);
    if (w !== null && w >= 0) s.strokeWidth = w;
  }
  if ((v = get('stroke-linecap')) !== undefined && (v === 'butt' || v === 'round' || v === 'square')) s.cap = v;
  if ((v = get('stroke-linejoin')) !== undefined && (v === 'miter' || v === 'round' || v === 'bevel')) s.join = v;
  if ((v = get('stroke-miterlimit')) !== undefined) {
    const m = Number(v);
    if (m >= 1) s.miterLimit = m;
  }
  if ((v = get('stroke-dasharray')) !== undefined) {
    if (v === 'none') s.dashes = [];
    else {
      const list = v.split(/[\s,]+/).filter(Boolean).map(lengthOf);
      if (list.every((d) => d !== null && d >= 0)) {
        const dashes = list as number[];
        s.dashes = dashes.reduce((a, b) => a + b, 0) > 0 ? (dashes.length % 2 ? [...dashes, ...dashes] : dashes) : [];
      }
    }
  }
  if ((v = get('stroke-dashoffset')) !== undefined) s.dashOffset = lengthOf(v) ?? s.dashOffset;
  if ((v = get('visibility')) !== undefined) s.visible = v !== 'hidden' && v !== 'collapse';
  // QSvgHandler's parseFont (item L4v). The size is parseLength's number, its unit not applied.
  if ((v = get('font-family')) !== undefined) s.family = v[0] === "'" || v[0] === '"' ? v.slice(1, -1) : v;
  if ((v = get('font-size')) !== undefined) s.size = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.test(v) ? parseFloat(v) : NaN;
  if ((v = get('font-weight')) !== undefined) s.weight = v === 'normal' ? 400 : v === 'bold' ? 700 : /^\d+$/.test(v) ? Number(v) : NaN;
  if ((v = get('font-style')) !== undefined) s.italic = v === 'italic' || v === 'oblique';
  if ((v = get('text-anchor')) !== undefined && (v === 'start' || v === 'middle' || v === 'end')) s.anchor = v;
  // The `font` shorthand is not read: Qt 6.10 has no such attribute, and its CSS handler turns the declaration into one.
  if (node.attrs['xml:space'] !== undefined) s.preserve = node.attrs['xml:space'] === 'preserve';
  return s;
}

function opacityOf(value: string, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

/** A fill or stroke: undefined where Qt does not read it (the inherited one stays). A gradient by its id, anywhere
 *  in the file (QSvgHandler resolves them after reading it); any other paint server leaves the file to the pixels. */
function paintOf(value: string, drawing: Drawing): Paint | undefined {
  if (value === 'none') return null;
  if (value.startsWith('url(')) {
    const m = /^url\(\s*['"]?#([^'")\s]+)['"]?\s*\)$/.exec(value);
    const server = m ? drawing.ids.get(m[1]) : undefined;
    if (!server || (server.name !== 'linearGradient' && server.name !== 'radialGradient' && server.name !== 'pattern')) throw new Unsupported('paint server');
    return { server };
  }
  const c = colorOf(value, null);
  return c ?? undefined;
}

/** QColor's names: SVG's 147 keywords. */
const NAMED =
  'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,' +
  'blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,' +
  'chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,' +
  'darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,' +
  'darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,' +
  'darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,' +
  'darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,' +
  'firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,' +
  'goldenrod:daa520,gray:808080,grey:808080,green:008000,greenyellow:adff2f,honeydew:f0fff0,hotpink:ff69b4,' +
  'indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,' +
  'lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,' +
  'lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,' +
  'lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,' +
  'linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,' +
  'mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,' +
  'mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,' +
  'navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,' +
  'palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,' +
  'peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,' +
  'saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,' +
  'skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,' +
  'tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,' +
  'whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32';
let named: Map<string, string> | null = null;

/** QSvgHandler's resolveColor: #rgb, #rrggbb, rgb() (numbers or percentages), currentColor, a name, transparent. */
export function colorOf(value: string, current: Style['color'] | null): Style['color'] | 'currentColor' | null {
  const v = value.trim();
  const hex = (h: string) => ({ r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 });
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return hex(v.slice(1));
  if (/^#[0-9a-fA-F]{3}$/.test(v)) return hex(v.slice(1).replace(/./g, (c) => c + c));
  const rgb = /^rgba?\(([^)]*)\)$/i.exec(v);
  if (rgb) {
    const parts = rgb[1].split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const channel = (p: string) => {
      const n = parseFloat(p);
      return Math.min(255, Math.max(0, Math.round(p.endsWith('%') ? n * 2.55 : n)));
    };
    const a = parts.length > 3 ? Math.min(1, Math.max(0, parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]))) : 1;
    return { r: channel(parts[0]), g: channel(parts[1]), b: channel(parts[2]), a: Number.isFinite(a) ? a : 1 };
  }
  const lower = v.toLowerCase();
  if (lower === 'currentcolor') return current ?? 'currentColor';
  if (lower === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  named ??= new Map(NAMED.split(',').map((pair) => pair.split(':') as [string, string]));
  const found = named.get(lower);
  return found ? hex(found) : null;
}

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;
function numbers(value: string): number[] {
  return (value.match(NUMBER) ?? []).map(Number);
}

/** QSvgHandler's parseLength and convertToPixels, at its 90 dpi; null for what this does not read (a percentage, em). */
function lengthOf(value: string): number | null {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(value);
  if (!m) return null;
  const n = Number(m[1]);
  switch (m[2].toLowerCase()) {
    case '':
    case 'px':
    case 'pc':
      return n;
    case 'pt':
      return n * 1.25;
    case 'mm':
      return n * 3.543307;
    case 'cm':
      return n * 35.43307;
    case 'in':
      return n * 90;
    default:
      throw new Unsupported(`length ${value}`);
  }
}
const length = (node: XmlNode, name: string): number => (node.attrs[name] === undefined ? 0 : lengthOf(node.attrs[name]) ?? 0);

/** QSvgHandler's parseTransformationMatrix: the list, the first one outermost. */
function transformOf(value: string | undefined): Matrix {
  let m: Matrix = IDENTITY;
  if (!value) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let found: RegExpExecArray | null;
  while ((found = re.exec(value))) {
    const a = numbers(found[2]);
    let t: Matrix | null = null;
    const rad = ((a[0] ?? 0) * Math.PI) / 180;
    if (found[1] === 'matrix' && a.length === 6) t = a as Matrix;
    else if (found[1] === 'translate' && a.length >= 1) t = [1, 0, 0, 1, a[0], a[1] ?? 0];
    else if (found[1] === 'scale' && a.length >= 1) t = [a[0], 0, 0, a[1] ?? a[0], 0, 0];
    else if (found[1] === 'rotate' && a.length >= 1) {
      t = [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];
      if (a.length === 3) t = multiply(multiply([1, 0, 0, 1, a[1], a[2]], t), [1, 0, 0, 1, -a[1], -a[2]]);
    } else if (found[1] === 'skewX' && a.length === 1) t = [1, 0, Math.tan(rad), 1, 0, 0];
    else if (found[1] === 'skewY' && a.length === 1) t = [1, Math.tan(rad), 0, 1, 0, 0];
    if (!t) return IDENTITY;
    m = multiply(m, t);
  }
  return m;
}

// --- The tree, drawn as QSvgTinyDocument draws its nodes

interface Drawing {
  ids: Map<string, XmlNode>;
  shapes: SvgShape[];
  depth: number;
  faceOf?: SvgFaceOf;
  root: XmlNode;
  /** The elements being drawn, outermost first (item L4w): the style a layer's element inherits. */
  chain: XmlNode[];
  /** Within a <use> or a marker (QSvgExtraStates::inUse), where a symbol is drawn. */
  inUse: boolean;
  /** The element a layer is being drawn for, which is not a layer again. */
  layering?: XmlNode;
  /** The markers being drawn (QSvgMarker's m_recursing). */
  markers?: Set<XmlNode>;
  /** The style of the <use> being drawn: a symbol's layer is the <use>'s (item L4w8). */
  useStyle?: Style;
  /** The file's definitions, as a layer's file has them, written once. */
  cache?: { defs?: string };
}

/** Elements that only matter where something refers to them (a gradient's stops, a definition), or not at all. */
const SILENT = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'linearGradient', 'radialGradient', 'stop', 'animate', 'animateColor', 'animateMotion', 'animateTransform', 'set', 'font', 'font-face', 'missing-glyph', 'glyph', 'audio', 'video', 'handler', 'prefetch', 'discard', 'tbreak']);

function drawChildren(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing): void {
  for (const child of node.children) drawNode(child, style, matrix, drawing);
}

function drawNode(node: XmlNode, parentStyle: Style, parentMatrix: Matrix, drawing: Drawing): void {
  // (QSvgHandler skips a nested <svg> and all in it, item L4t3)
  if (SILENT.has(node.name) || node.name === 'svg') return;
  const props = propertiesOf(node);
  if (props.get('display') === 'none') return;
  const style = styleOf(node, parentStyle, drawing);
  const own = transformOf(props.get('transform'));
  const matrix = multiply(parentMatrix, own);
  if (style.fill !== parentStyle.fill && style.fill && typeof style.fill === 'object' && 'server' in style.fill && style.fill.server.name === 'pattern') {
    style.patternAt = { node, own, half: parentStyle.stroke !== null && parentStyle.strokeWidth > 0 ? parentStyle.strokeWidth / 2 : 0 };
  }
  if (drawing.layering !== node) {
    const layer = layerOf(node, props, style, matrix, drawing);
    if (layer) {
      drawing.shapes.push(layer);
      return;
    }
  }
  drawing.chain.push(node);
  try {
    drawElement(node, style, matrix, drawing);
  } finally {
    drawing.chain.pop();
  }
}

/** An element, after its style and transform (QSvgNode::drawCommand, or fillThenStroke). */
function drawElement(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing): void {
  const a = node.attrs;
  switch (node.name) {
    case 'g':
      drawChildren(node, style, matrix, drawing);
      return;
    case 'use': {
      const id = (a.href ?? '').startsWith('#') ? a.href.slice(1) : null;
      const target = id ? drawing.ids.get(id) : undefined;
      if (!target || drawing.depth > 32) return;
      if (target.name === 'svg') throw new Unsupported('use of a viewport');
      const moved = multiply(matrix, [1, 0, 0, 1, length(node, 'x'), length(node, 'y')]);
      drawNode(target, style, moved, { ...drawing, depth: drawing.depth + 1, inUse: true, useStyle: style });
      return;
    }
    case 'symbol': {
      // QSvgSymbol: drawn only through a <use> (item L4w), in its viewport, clipped to its viewBox.
      if (!drawing.inUse) return;
      const viewport = viewportOf(node, false, drawing);
      if (!viewport) return;
      const props = propertiesOf(node);
      if (urlId(props.get('mask')) || urlId(props.get('filter'))) throw new Unsupported('a symbol with a mask or a filter');
      const use = drawing.chain[drawing.chain.length - 2];
      if (fuzzyOne(style.opacity) || !requiresGroup(node, props)) {
        drawViewport(node, style, matrix, viewport, drawing);
        return;
      }
      // A layer (QSvgNode::draw): the browser draws it from the <use>, in the <use>'s space.
      if (use?.name !== 'use') throw new Unsupported('a symbol drawn as an image');
      const useMatrix = multiply(matrix, invert(multiply([1, 0, 0, 1, length(use, 'x'), length(use, 'y')], transformOf(props.get('transform')))));
      const sub: Drawing = { ...drawing, shapes: [] };
      drawViewport(node, style, matrix, viewport, sub);
      const chain = drawing.chain.slice(0, -2);
      const svg = layerSvg(use, { ...drawing, chain });
      // Qt measures and paints it from the <use>, in the <use>'s style (item L4w8).
      const useStyle = drawing.useStyle ?? style;
      const bounds = layerBounds(use, useStyle, { ...drawing, chain }) ?? boundsOf(sub.shapes, useMatrix);
      drawing.shapes.push({
        elements: [],
        matrix: useMatrix,
        evenOdd: false,
        layer: { svg, bounds, kind: 'group', alpha: style.opacity, state: painterStateOf(useStyle), fallback: sub.shapes },
      });
      return;
    }
    case 'image':
      drawImage(node, style, matrix, drawing);
      return;
    case 'rect': {
      const x = length(node, 'x');
      const y = length(node, 'y');
      const w = length(node, 'width');
      const h = length(node, 'height');
      if (!(w > 0) || !(h > 0)) return;
      let rx = a.rx === undefined ? 0 : length(node, 'rx');
      let ry = a.ry === undefined ? 0 : length(node, 'ry');
      if (rx && !ry) ry = rx;
      else if (ry && !rx) rx = ry;
      rx = Math.min(Math.abs(rx), w / 2);
      ry = Math.min(Math.abs(ry), h / 2);
      shape(rx > 0 && ry > 0 ? roundedRect(x, y, w, h, rx, ry) : rectPath(x, y, w, h), true, style, matrix, drawing);
      return;
    }
    case 'circle': {
      const r = length(node, 'r');
      if (r > 0) shape(ellipsePath(length(node, 'cx'), length(node, 'cy'), r, r), true, style, matrix, drawing);
      return;
    }
    case 'ellipse': {
      const rx = length(node, 'rx');
      const ry = length(node, 'ry');
      if (rx > 0 && ry > 0) shape(ellipsePath(length(node, 'cx'), length(node, 'cy'), rx, ry), true, style, matrix, drawing);
      return;
    }
    case 'line': {
      // QSvgLine: only a stroke, then the markers once, at the pen's width (none or not).
      const els: SvgPathElement[] = [[0, length(node, 'x1'), length(node, 'y1')], [1, length(node, 'x2'), length(node, 'y2')]];
      shape(els, false, { ...style, fill: null }, matrix, drawing, 'polyline');
      const marks = markersOf(node, els);
      if (marks.length && style.visible) drawMarkers(marks, style, matrix, style.strokeWidth, 1, drawing);
      return;
    }
    case 'polyline':
    case 'polygon': {
      const p = numbers(a.points ?? '');
      if (p.length < 4) return;
      const open: SvgPathElement[] = [];
      for (let i = 0; i + 1 < p.length; i += 2) open.push([i === 0 ? 0 : 1, p[i], p[i + 1]]);
      const closed: SvgPathElement[] = [...open, [SVG_CLOSE, p[0], p[1]]];
      const marks = markersOf(node, open);
      if (node.name === 'polygon') shapeWithMarkers(closed, style.evenOdd, style, matrix, drawing, marks, 'polygon');
      else {
        // QSvgPolyline: the polygon filled, then the line stroked, not closed; the markers only with the stroke.
        shape(closed, style.evenOdd, { ...style, stroke: null }, matrix, drawing, 'polygon');
        shape(open, style.evenOdd, { ...style, fill: null }, matrix, drawing, 'polyline');
        if (marks.length && style.visible && style.stroke !== null && style.strokeWidth > 0) {
          drawMarkers(marks, style, matrix, style.strokeWidth, style.strokeOpacity, drawing);
        }
      }
      return;
    }
    case 'path': {
      const els = pathData(a.d ?? '');
      shapeWithMarkers(els, style.evenOdd, style, matrix, drawing, els.length ? markersOf(node, els) : []);
      return;
    }
    case 'text':
      drawText(node, style, matrix, drawing);
      return;
    case 'textArea':
      drawTextArea(node, style, matrix, drawing);
      return;
    case 'tspan':
      // Outside a text: not drawn.
      return;
    default:
      // switch, a, svg, foreignObject…
      if (node.name === 'pattern' || node.name === 'clipPath' || node.name === 'mask' || node.name === 'marker' || node.name === 'filter') {
        // Not drawn where they are.
        return;
      }
      throw new Unsupported(`<${node.name}>`);
  }
}

/** QT_SVG_DRAW_SHAPE with markers (item L4w): with a brush, the fill and the markers (the pen is Qt::NoPen then,
 *  whose width is 1), then with a pen the stroke and the markers again at its width. */
function shapeWithMarkers(elements: SvgPathElement[], evenOdd: boolean, style: Style, matrix: Matrix, drawing: Drawing, marks: Mark[], drawn?: SvgShape['drawn']): void {
  if (!marks.length || !style.visible) {
    shape(elements, evenOdd, style, matrix, drawing, drawn);
    return;
  }
  if (style.fill !== null) {
    shape(elements, evenOdd, { ...style, stroke: null }, matrix, drawing, drawn);
    drawMarkers(marks, style, matrix, 1, style.fillOpacity, drawing);
  }
  if (style.stroke !== null && style.strokeWidth > 0) {
    shape(elements, evenOdd, { ...style, fill: null }, matrix, drawing, drawn);
    drawMarkers(marks, style, matrix, style.strokeWidth, style.strokeOpacity, drawing);
  }
}

// --- Markers, symbols, images and layers (item L4w), as QSvgMarker, QSvgSymbol, QSvgImage and QSvgNode::draw

/** A marker's place on a shape (QSvgMarker's PositionMarkerPair). */
interface Mark {
  x: number;
  y: number;
  /** QLineF::angle's degrees, counter-clockwise. */
  angle: number;
  id: string;
  start?: boolean;
}

/** The id of url(#id), as QSvgHandler's getAttributeId reads it; null for none. */
function urlId(value: string | undefined): string | null {
  if (!value) return null;
  let v = value.trim();
  if (v.startsWith('url')) v = v.slice(3);
  v = v.trim();
  if (!v.startsWith('(')) return null;
  v = v.slice(1).trim();
  if (!v.startsWith('#')) return null;
  const close = v.indexOf(')');
  if (close < 0) return null;
  return v.slice(1, close).trim() || null;
}

/** QLineF::angle. */
function lineAngle(dx: number, dy: number): number {
  const theta = (Math.atan2(-dy, dx) * 180) / Math.PI;
  const normalized = theta < 0 ? theta + 360 : theta;
  return Math.abs(normalized - 360) * 1e12 <= Math.min(Math.abs(normalized), 360) ? 0 : normalized;
}

/** QSvgMarker's markersForNode: where the markers of a <line>, <polyline>, <polygon> or <path> go, from its points
 *  (a polygon's without its close). As Qt: a polyline's or polygon's middle markers are marker-start's, and its end
 *  marker's angle is that of a line from the last point to itself (0). */
function markersOf(node: XmlNode, els: SvgPathElement[]): Mark[] {
  const props = propertiesOf(node);
  const start = urlId(props.get('marker-start'));
  const mid = urlId(props.get('marker-mid'));
  const end = urlId(props.get('marker-end'));
  if (!start && !mid && !end) return [];
  const marks: Mark[] = [];
  const meanAngle = (p0: number[], p1: number[], p2: number[]): number => {
    let t1x = p1[0] - p0[0];
    let t1y = p1[1] - p0[1];
    let t2x = p2[0] - p1[0];
    let t2y = p2[1] - p1[1];
    const h1 = Math.hypot(t1x, t1y);
    if (!(h1 > 0)) return 0;
    t1x /= h1;
    t1y /= h1;
    const h2 = Math.hypot(t2x, t2y);
    if (!(h2 > 0)) return 0;
    t2x /= h2;
    t2y /= h2;
    return (-Math.atan2(t1y + t2y, t1x + t2x) / Math.PI) * 180;
  };
  if (node.name === 'line') {
    const [[, x1, y1], [, x2, y2]] = els;
    const angle = lineAngle(x2 - x1, y2 - y1);
    if (start) marks.push({ x: x1, y: y1, angle, id: start, start: true });
    if (end) marks.push({ x: x2, y: y2, angle, id: end });
  } else if (node.name === 'polyline' || node.name === 'polygon') {
    const p = els.map(([, x, y]) => [x, y]);
    if (start && p.length > 1) marks.push({ x: p[0][0], y: p[0][1], angle: lineAngle(p[1][0] - p[0][0], p[1][1] - p[0][1]), id: start, start: true });
    if (mid) for (let i = 1; i < p.length - 1; i += 1) if (start) marks.push({ x: p[i][0], y: p[i][1], angle: meanAngle(p[i - 1], p[i], p[i + 1]), id: start });
    if (end && p.length > 1) marks.push({ x: p[p.length - 1][0], y: p[p.length - 1][1], angle: 0, id: end });
  } else {
    // QPainterPath's elements: a curve is CurveToElement then two CurveToDataElements.
    const type: string[] = [];
    for (let i = 0; i < els.length; i += 1) {
      if (els[i][0] === 2) {
        type.push('C', 'D', 'D');
        i += 2;
      } else type.push(els[i][0] === 0 ? 'M' : 'L');
    }
    const ends = pathEnds(els, type);
    if (start && ends) marks.push({ x: ends[0][0], y: ends[0][1], angle: ends[0][2], id: start, start: true });
    if (mid) {
      for (let i = 1; i < els.length - 1; i += 1) {
        if (type[i] === 'M' || type[i] === 'C') continue;
        if ((type[i] === 'D' && type[i + 1] !== 'D') || type[i] === 'L') {
          marks.push({ x: els[i][1], y: els[i][2], angle: meanAngle(els[i - 1].slice(1), els[i].slice(1), els[i + 1].slice(1)), id: mid });
        }
      }
    }
    if (end && ends) marks.push({ x: ends[1][0], y: ends[1][1], angle: ends[1][2], id: end });
  }
  return marks;
}

/** QPainterPath's pointAtPercent and angleAtPercent at 0 and 1 (uncached_bezierAtT): the first segment's start and
 *  the last one's end that the length reaches, a line as a cubic of thirds. [x, y, angle] twice, or null. */
function pathEnds(els: SvgPathElement[], type: string[]): [number[], number[]] | null {
  const segments: { b: number[][]; length: number }[] = [];
  for (let i = 1; i < els.length; i += 1) {
    const a = els[i - 1];
    if (type[i] === 'L') {
      const dx = els[i][1] - a[1];
      const dy = els[i][2] - a[2];
      segments.push({ b: [[a[1], a[2]], [a[1] + dx / 3, a[2] + dy / 3], [a[1] + (2 * dx) / 3, a[2] + (2 * dy) / 3], [els[i][1], els[i][2]]], length: Math.hypot(dx, dy) });
    } else if (type[i] === 'C' && i + 2 < els.length) {
      const b = [[a[1], a[2]], [els[i][1], els[i][2]], [els[i + 1][1], els[i + 1][2]], [els[i + 2][1], els[i + 2][2]]];
      const length = b.every((p) => p[0] === b[0][0] && p[1] === b[0][1]) ? 0 : 1;
      segments.push({ b, length });
      i += 2;
    }
  }
  if (!segments.length) return null;
  const slope = (t: number, a: number, b: number, c: number, d: number) => 3 * t * t * (d - 3 * c + 3 * b - a) + 6 * t * (c - 2 * b + a) + 3 * (b - a);
  const at = (b: number[][], t: number): number[] => [
    ...(t === 0 ? b[0] : b[3]),
    lineAngle(slope(t, b[0][0], b[1][0], b[2][0], b[3][0]), slope(t, b[0][1], b[1][1], b[2][1], b[3][1])),
  ];
  const first = segments[0];
  let last = segments[segments.length - 1];
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    if (segments[i].length > 0) {
      last = segments[i];
      break;
    }
  }
  return [first.length > 0 ? at(first.b, 0) : [...first.b[0], NaN], at(last.b, 1)];
}

/** QTransform::rotate, with its exact quarter turns. */
function qtRotate(a: number): Matrix {
  if (a === 0) return IDENTITY;
  let sin: number;
  let cos: number;
  if (a === 90 || a === -270) [sin, cos] = [1, 0];
  else if (a === 270 || a === -90) [sin, cos] = [-1, 0];
  else if (a === 180) [sin, cos] = [0, -1];
  else {
    const r = (a * Math.PI) / 180;
    sin = Math.sin(r);
    cos = Math.cos(r);
  }
  return [cos, sin, -sin, cos, 0, 0];
}

/** A length as QSvgUtils::parseLength reads it: its number (as far as it goes) and its unit. */
function qtLength(value: string | undefined): [number, string] {
  const s = (value ?? '').trim();
  if (!s) return [0, ''];
  const unit = /(%|px|pc|pt|mm|cm|in)$/.exec(s)?.[1] ?? '';
  const m = /^[+-]?\d*\.?\d*(?:[eE][+-]?\d+)?/.exec(s.slice(0, s.length - unit.length));
  const n = m && m[0] && m[0] !== '-' && m[0] !== '+' && m[0] !== '.' ? parseFloat(m[0]) : 0;
  return [Number.isFinite(n) ? n : 0, unit];
}
/** QSvgUtils::convertToPixels, at 90 dpi. */
function qtPixels([n, unit]: [number, string]): number {
  return unit === 'pt' ? n * 1.25 : unit === 'mm' ? n * 3.543307 : unit === 'cm' ? n * 35.43307 : unit === 'in' ? n * 90 : n;
}
/** A symbol's or marker's length: a point's not converted (parseSymbolLikeAttributes). */
const symbolLength = (value: string | undefined) => {
  const l = qtLength(value);
  return l[1] === 'pt' ? l[0] : qtPixels(l);
};

interface Viewport {
  rect: [number, number, number, number];
  viewBox: [number, number, number, number];
  ref: [number, number];
  /** preserveAspectRatio's alignment ('min', 'mid' or 'max' in x and y), null for none. */
  align: [string, string] | null;
  slice: boolean;
  hidden: boolean;
  /** A marker's: markerUnits="strokeWidth". */
  strokeUnits: boolean;
}

/** QSvgHandler's parseSymbolLikeAttributes: a symbol's or marker's viewport, or null where Qt makes no node. */
function viewportOf(node: XmlNode, marker: boolean, drawing: Drawing): Viewport | null {
  const a = node.attrs;
  const w = symbolLength(marker ? a.markerWidth : a.width);
  const h = symbolLength(marker ? a.markerHeight : a.height);
  const rect: Viewport['rect'] = [symbolLength(a.x), symbolLength(a.y), w, h];
  const ref: Viewport['ref'] = marker ? [symbolLength(a.refX), symbolLength(a.refY)] : [0, 0];
  const parts = (a.viewBox ?? '').trim() ? a.viewBox.trim().split(/[\s,]+/) : [];
  let viewBox: Viewport['viewBox'];
  if (parts.length === 4) viewBox = parts.map((p) => qtLength(p)[0]) as Viewport['viewBox'];
  else if (w > 0 && h > 0) viewBox = [0, 0, w, h];
  else viewBox = numbers(drawing.root.attrs.viewBox ?? '') as Viewport['viewBox'];
  if (viewBox[2] === 0 && viewBox[3] === 0) return null;
  let align: Viewport['align'] = ['mid', 'mid'];
  let slice = false;
  for (const p of (a.preserveAspectRatio ?? '').split(' ')) {
    if (p.startsWith('none')) align = null;
    else if (align) {
      if (p.startsWith('xMin')) align[0] = 'min';
      else if (p.startsWith('xMax')) align[0] = 'max';
      if (p.endsWith('YMin')) align[1] = 'min';
      else if (p.endsWith('YMax')) align[1] = 'max';
    }
    if (p.endsWith('slice')) slice = true;
  }
  const overflow = a.overflow ?? '';
  const hidden = !(overflow.endsWith('auto') || overflow.endsWith('visible') || overflow.endsWith('scroll'));
  return { rect, viewBox, ref, align, slice, hidden, strokeUnits: marker && !(a.markerUnits ?? '').startsWith('userSpaceOnUse') };
}

/** QSvgSymbolLike::setPainterToRectAndAdjustment, then the children: each shape clipped to the viewBox (Qt replaces a
 *  clip there, so a shape keeps an inner one). */
function drawViewport(node: XmlNode, style: Style, matrix: Matrix, v: Viewport, drawing: Drawing): void {
  const [rx, ry, rw, rh] = v.rect;
  const [vx, vy, vw, vh] = v.viewBox;
  const sx = rw > 0 && vw > 0 ? rw / vw : 1;
  const sy = rh > 0 && vh > 0 ? rh / vh : 1;
  let clip: SvgPathElement[] | null = null;
  if (v.hidden && vw > 0 && vh > 0) {
    const tx = -v.ref[0] * sx - rx - vx * sx;
    const ty = -v.ref[1] * sy - ry - vy * sy;
    clip = mapElements(rectPath(vx * sx + tx, vy * sy + ty, vw * sx, vh * sy), matrix);
  }
  const inner = multiply(matrix, viewportMatrix(v));
  const sub: Drawing = { ...drawing, shapes: [] };
  drawChildren(node, style, inner, sub);
  for (const s of sub.shapes) {
    if (clip && !s.clip) s.clip = mapElements(clip, invert(s.matrix));
    drawing.shapes.push(s);
  }
}

/** The viewport's scale and move of setPainterToRectAndAdjustment (its clip left out). */
function viewportMatrix(v: Viewport): Matrix {
  const [, , rw, rh] = v.rect;
  const [, , vw, vh] = v.viewBox;
  let sx = rw > 0 && vw > 0 ? rw / vw : 1;
  let sy = rh > 0 && vh > 0 ? rh / vh : 1;
  let ox = 0;
  let oy = 0;
  if (Math.abs(sx - sy) * 1e12 > Math.min(Math.abs(sx), Math.abs(sy)) && v.align) {
    sx = sy = v.slice ? Math.max(sx, sy) : Math.min(sx, sy);
    const xo = sx * vw - rw;
    const yo = sy * vh - rh;
    if (v.align[0] === 'mid') ox -= xo / 2;
    else if (v.align[0] === 'max') ox -= xo;
    if (v.align[1] === 'mid') oy -= yo / 2;
    else if (v.align[1] === 'max') oy -= yo;
  }
  return [sx, 0, 0, sy, ox - v.ref[0] * sx, oy - v.ref[1] * sy];
}

/** A marker's place and turn on its shape (QSvgMarker::drawHelper's translate, rotate and scale). */
function markMatrix(node: XmlNode, mark: Mark): Matrix {
  let m: Matrix = [1, 0, 0, 1, mark.x, mark.y];
  const orient = (node.attrs.orient ?? '').trim();
  if (orient.startsWith('auto')) {
    m = multiply(m, qtRotate(-mark.angle));
    if (mark.start && orient.startsWith('auto-start-reverse')) m = multiply(m, [-1, 0, 0, -1, 0, 0]);
  } else {
    const unit = /(turn|grad|rad)$/.exec(orient)?.[1];
    const n = Number(unit ? orient.slice(0, -unit.length) : orient);
    const value = Number.isFinite(n) && orient !== '' ? n : 0;
    m = multiply(m, qtRotate(unit === 'turn' ? 360 * value : unit === 'rad' ? (180 / Math.PI) * value : value));
  }
  return m;
}

const BLACK = { r: 0, g: 0, b: 0, a: 1 };

/** QSvgMarker::drawHelper: each marker at its place, turned by its orient, its viewport scaled by the pen's width
 *  for markerUnits="strokeWidth", in the marker's own style over the painter's (a black fill, no stroke). `factor` is
 *  the pass's opacity (fill-opacity or stroke-opacity, QT_SVG_DRAW_SHAPE's). */
function drawMarkers(marks: Mark[], style: Style, matrix: Matrix, penWidth: number, factor: number, drawing: Drawing): void {
  for (const mark of marks) {
    const node = drawing.ids.get(mark.id);
    if (!node || node.name !== 'marker' || drawing.markers?.has(node) || !Number.isFinite(mark.angle)) continue;
    const props = propertiesOf(node);
    if (props.get('display') === 'none') continue;
    const viewport = viewportOf(node, true, drawing);
    if (!viewport) continue;
    if (viewport.strokeUnits) {
      viewport.rect[2] *= penWidth;
      viewport.rect[3] *= penWidth;
    }
    let m = multiply(matrix, [1, 0, 0, 1, mark.x, mark.y]);
    const orient = (node.attrs.orient ?? '').trim();
    if (orient.startsWith('auto')) {
      m = multiply(m, qtRotate(-mark.angle));
      if (mark.start && orient.startsWith('auto-start-reverse')) m = multiply(m, [-1, 0, 0, -1, 0, 0]);
    } else {
      const unit = /(turn|grad|rad)$/.exec(orient)?.[1];
      const n = Number(unit ? orient.slice(0, -unit.length) : orient);
      const value = Number.isFinite(n) && orient !== '' ? n : 0;
      m = multiply(m, qtRotate(unit === 'turn' ? 360 * value : unit === 'rad' ? (180 / Math.PI) * value : value));
    }
    const base: Style = { ...style, fill: BLACK, stroke: null, strokeWidth: 1, cap: 'butt', join: 'miter', miterLimit: 4, opacity: style.opacity * factor };
    const own = styleOf(node, base, drawing);
    m = multiply(m, transformOf(props.get('transform')));
    if (urlId(props.get('mask')) || urlId(props.get('filter')) || (!fuzzyOne(own.opacity) && requiresGroup(node, props))) {
      throw new Unsupported('a marker drawn as an image');
    }
    drawing.chain.push(node);
    try {
      drawViewport(node, own, m, viewport, { ...drawing, inUse: true, markers: new Set([...(drawing.markers ?? []), node]) });
    } finally {
      drawing.chain.pop();
    }
  }
}

/** QSvgHandler's createImageNode and QSvgImage: a data URL's image over x, y, width, height, with the painter's
 *  opacity. The app reads PNG, JPEG, GIF and BMP as the browser does; another file Qt does not draw, or draws as the
 *  browser may not (an SVG, an icon, PBM…), leaves the file to the pixels. */
function drawImage(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing): void {
  const a = node.attrs;
  const w = qtPixels(qtLength(a.width));
  const h = qtPixels(qtLength(a.height));
  const href = (a.href ?? '').trim();
  if (!href || !(w > 0) || !(h > 0)) return;
  const data = dataImage(href);
  if (data === undefined) throw new Unsupported('an image the browser may draw otherwise');
  if (data === null || !style.visible) return;
  drawing.shapes.push({ elements: [], matrix, evenOdd: false, image: { data, rect: [qtLength(a.x)[0], qtLength(a.y)[0], w, h], alpha: style.opacity, state: painterStateOf(style) } });
}

/** A data URL's file in base64, for the formats both read; null for what Qt does not draw (a file elsewhere, no
 *  image), undefined for one Qt reads and the browser may not draw the same. */
function dataImage(href: string): string | null | undefined {
  const m = /^data:([^,]*),([\s\S]*)$/.exec(href);
  if (!m) return null;
  let binary: string;
  try {
    binary = /;base64$/i.test(m[1].trim()) ? atob(m[2].replace(/\s+/g, '')) : m[2].replace(/%([0-9a-fA-F]{2})/g, (_, x: string) => String.fromCharCode(parseInt(x, 16)));
  } catch {
    return null;
  }
  if (/[^\x00-\xff]/.test(binary)) return null;
  if (binary.startsWith('\x89PNG') || binary.startsWith('\xff\xd8\xff') || binary.startsWith('GIF8') || binary.startsWith('BM')) return btoa(binary);
  if (/^\s*</.test(binary) || binary.startsWith('\x1f\x8b') || binary.startsWith('\0\0\x01\0') || /^P[1-6]\s/.test(binary) || /^#define|^\/\* XPM/.test(binary)) return undefined;
  return null;
}

/** qFuzzyCompare(opacity, 1). */
const fuzzyOne = (v: number) => Math.abs(v - 1) * 1e12 <= Math.min(Math.abs(v), 1);

/** Elements QSvgHandler makes no node of: not counted in a group's children. */
const NOT_NODES = new Set(['style', 'title', 'desc', 'metadata', 'linearGradient', 'radialGradient', 'stop', 'solidColor', 'font', 'font-face', 'missing-glyph', 'glyph', 'hkern', 'clipPath']);

/** QSvgNode::requiresGroupRendering: a group or a symbol with more than one child, a shape with a marker. */
function requiresGroup(node: XmlNode, props: Map<string, string>): boolean {
  if (node.name === 'g' || node.name === 'symbol' || node.name === 'marker') return node.children.filter((c) => !NOT_NODES.has(c.name)).length > 1;
  if (node.name === 'path' || node.name === 'line' || node.name === 'polyline' || node.name === 'polygon') {
    return !!(urlId(props.get('marker-start')) || urlId(props.get('marker-mid')) || urlId(props.get('marker-end')));
  }
  return false;
}

/** The filter primitives Qt 6.10 draws: a filter with another one is not applied (QSvgFilterContainer::supported). */
const FILTER_PRIMITIVES = new Set(['feMerge', 'feColorMatrix', 'feGaussianBlur', 'feOffset', 'feComposite', 'feFlood', 'feBlend']);

/** Elements that draw as layers (QSvgNode::draw): not a symbol or a marker, read otherwise. */
const LAYERED = new Set(['g', 'use', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text', 'textArea', 'image']);

/** QSvgNode::draw's images: a filter's (applyFilter, a mask after it), a mask's (drawWithMask), or a layer for an
 *  opacity (requiresGroupRendering); null for an element drawn as shapes. */
function layerOf(node: XmlNode, props: Map<string, string>, style: Style, matrix: Matrix, drawing: Drawing): SvgShape | null {
  if (!LAYERED.has(node.name)) return null;
  const target = (property: string): XmlNode | undefined => {
    const id = urlId(props.get(property));
    const found = id ? drawing.ids.get(id) : undefined;
    return found?.name === property ? found : undefined;
  };
  const filter = target('filter');
  const mask = target('mask');
  let kind: SvgLayer['kind'];
  if (filter && filter.children.every((c) => !c.name.startsWith('fe') || FILTER_PRIMITIVES.has(c.name))) kind = 'filter';
  else if (mask && maskMade(mask, drawing)) kind = 'mask';
  else if (!fuzzyOne(style.opacity) && requiresGroup(node, props)) kind = 'group';
  else return null;
  // The element drawn alone, for its bounds and (a layer's) the shapes where nothing draws the image.
  const svg = layerSvg(node, drawing);
  const sub: Drawing = { ...drawing, shapes: [], layering: node };
  drawing.chain.push(node);
  try {
    drawElement(node, style, matrix, sub);
  } finally {
    drawing.chain.pop();
  }
  const item = boundsOf(sub.shapes, matrix);
  // A group's image: Qt's decoratedInternalBounds (item L4w8), the pen's joins and markers and a text's lines.
  const bounds = kind === 'filter' && item[2] >= item[0] ? filterRegion(filter!, item, drawing) : kind === 'group' ? (layerBounds(node, style, drawing) ?? item) : item;
  return {
    elements: [],
    matrix,
    evenOdd: false,
    layer: { svg, bounds, item, kind, alpha: style.opacity, state: painterStateOf(style), fallback: kind === 'group' ? sub.shapes : [] },
  };
}

/** Whether QSvgHandler makes a mask node of it: its rectangle not empty (createMaskNode). */
function maskMade(mask: XmlNode, drawing: Drawing): boolean {
  const user = (mask.attrs.maskUnits ?? '').includes('userSpaceOnUse');
  const [, , vw, vh] = numbers(drawing.root.attrs.viewBox ?? '');
  const size = (value: string | undefined, whole: number): number => {
    const l = qtLength(value);
    if (!(value ?? '').trim()) return 1.2;
    if (l[1] === '%') return user ? (l[0] / 100) * whole : l[0] / 100;
    return qtPixels(l);
  };
  return size(mask.attrs.width, vw) > 0 && size(mask.attrs.height, vh) > 0;
}

/** QSvgFilterContainer::filterRegion of an element's bounds, with QSvgHandler's parseFilterBounds (as Qt: a
 *  percentage of y, width or height marks x as a fraction; with filterUnits="objectBoundingBox", all are). */
function filterRegion(filter: XmlNode, b: SvgLayer['bounds'], drawing: Drawing): SvgLayer['bounds'] {
  const user = (filter.attrs.filterUnits ?? '').includes('userSpaceOnUse');
  const [, , vw, vh] = numbers(drawing.root.attrs.viewBox ?? '');
  const value = user ? [-0.1 * vw, -0.1 * vh, 1.2 * vw, 1.2 * vh] : [-0.1, -0.1, 1.2, 1.2];
  const fraction = [!user, !user, !user, !user];
  ['x', 'y', 'width', 'height'].forEach((name, i) => {
    const s = (filter.attrs[name] ?? '').trim();
    if (!s) return;
    const l = qtLength(s);
    let v = l[0];
    if (l[1] !== 'pt') {
      v = qtPixels(l);
      fraction[i] = false;
    }
    if (l[1] === '%') {
      v /= 100;
      fraction[0] = true;
    }
    value[i] = v;
  });
  const [bx, by, bw, bh] = [b[0], b[1], b[2] - b[0], b[3] - b[1]];
  const r = !user || fraction[0] ? bx + value[0] * bw : value[0];
  const t = !user || fraction[1] ? by + value[1] * bh : value[1];
  const w = !user || fraction[2] ? bw * value[2] : value[2];
  const h = !user || fraction[3] ? bh * value[3] : value[3];
  return [r, t, r + w, t + h];
}

/** The shapes' bounds in the space `matrix` maps to the viewBox's. */
function boundsOf(shapes: SvgShape[], matrix: Matrix): SvgLayer['bounds'] {
  const inverse = invert(matrix);
  let bounds: SvgLayer['bounds'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    const b = shapeBounds(s, multiply(inverse, s.matrix));
    bounds = [Math.min(bounds[0], b[0]), Math.min(bounds[1], b[1]), Math.max(bounds[2], b[2]), Math.max(bounds[3], b[3])];
  }
  return bounds;
}

/** A shape's bounds in the space `m` maps it to: its path's (a stroke's half width more), an image's rectangle, a
 *  layer's bounds. */
function shapeBounds(s: SvgShape, m: Matrix): SvgLayer['bounds'] {
  if (s.layer || s.image) {
    const [x0, y0, x1, y1] = s.layer ? s.layer.bounds : [s.image!.rect[0], s.image!.rect[1], s.image!.rect[0] + s.image!.rect[2], s.image!.rect[1] + s.image!.rect[3]];
    if (!(x1 >= x0)) return [Infinity, Infinity, -Infinity, -Infinity];
    return pathBounds(mapElements([[0, x0, y0], [1, x1, y0], [1, x1, y1], [1, x0, y1]], m));
  }
  if (!s.elements.length) return [Infinity, Infinity, -Infinity, -Infinity];
  const b = pathBounds(mapElements(s.elements, m));
  const half = s.stroke && !s.outline ? (s.stroke.width / 2) * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) : 0;
  return [b[0] - half, b[1] - half, b[2] + half, b[3] + half];
}

function mapElements(els: SvgPathElement[], m: Matrix): SvgPathElement[] {
  return els.map(([t, x, y]) => [t, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
}

function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** An element as XML again: as `name`, its `style` attribute with `extra` after it, and `inner` for its content. */
function xmlOf(node: XmlNode, name = node.name, extra = '', inner?: string): string {
  let attrs = '';
  for (const [k, v] of Object.entries(node.attrs)) if (!(extra && k === 'style')) attrs += ` ${k}="${xmlEscape(v)}"`;
  if (extra) attrs += ` style="${xmlEscape(`${node.attrs.style ?? ''};${extra}`)}"`;
  const body =
    inner ??
    (node.name === 'style'
      ? xmlEscape(node.text ?? '')
      : node.parts
        ? node.parts.map((p) => (typeof p === 'string' ? xmlEscape(p) : xmlOf(p))).join('')
        : node.children.map((c) => xmlOf(c)).join(''));
  return `<${name}${attrs}>${body}</${name}>`;
}

/** QSvgHandler's createPatternNode and what QSvgPattern::patternImage takes from the element (its bounds, its
 *  parent's transform), for the writer to make the tile at the page's pixels. */
function patternOf(node: XmlNode, elements: SvgPathElement[], at: NonNullable<Style['patternAt']>, drawing: Drawing): SvgPattern {
  const a = node.attrs;
  const user = (a.patternUnits ?? '').includes('userSpaceOnUse');
  const [, , vw, vh] = numbers(drawing.root.attrs.viewBox ?? '');
  const length = (value: string | undefined, whole: number): number => {
    if (!(value ?? '').trim()) return 0;
    const l = qtLength(value);
    if (l[1] === '%') return user ? (l[0] / 100) * whole : l[0] / 100;
    return qtPixels(l);
  };
  const x = length(a.x, vw);
  const y = length(a.y, vh);
  const w = length(a.width, vw);
  const h = length(a.height, vh);
  // An empty rectangle makes no node: the fill is not resolved.
  if (!(w > 0 && h > 0)) throw new Unsupported('an empty pattern');
  const b = pathBounds(elements);
  const [bx, by, bw, bh] = [b[0] - at.half, b[1] - at.half, b[2] - b[0] + 2 * at.half, b[3] - b[1] + 2 * at.half];
  const box = (a.viewBox ?? '').trim() ? a.viewBox.trim().split(/[\s,]+/).map((v) => qtLength(v)[0]) : [];
  let out = node.children.map((c) => xmlOf(c)).join('');
  // QSvgPattern::renderPattern: the styles of the pattern and those around it (applyStyleRecursive), not their
  // transforms (resetTransform).
  for (let around: XmlNode | undefined = node; around; around = around.parent) out = xmlOf(around, 'g', 'transform:none;mask:none;filter:none;clip-path:none', out);
  return {
    svg: defsOf(drawing) + out,
    rect: user ? [x, y, w, h] : [bx + x * bw, by + y * bh, w * bw, h * bh],
    translation: user ? [x, y] : [x * bw, y * bh],
    transform: transformOf(a.patternTransform),
    viewBox: box.length === 4 && box[2] > 0 && box[3] > 0 ? (box as [number, number, number, number]) : null,
    bounds: (a.patternContentUnits ?? '').includes('objectBoundingBox') ? [bx, by, bw, bh] : null,
    own: at.own,
  };
}

/** The file's elements as definitions, for what a layer or a tile refers to, each mask's content through the filter
 *  that swaps red and blue (item L4w7, maskPieces); written once. */
function defsOf(drawing: Drawing): string {
  drawing.cache ??= {};
  if (drawing.cache.defs !== undefined) return drawing.cache.defs;
  const id = swapId(drawing);
  let masks = false;
  const write = (n: XmlNode): string => {
    if (n.parts || n.name === 'style') return xmlOf(n);
    const inner = n.children.map(write).join('');
    if (n.name !== 'mask') return xmlOf(n, n.name, '', inner);
    masks = true;
    return xmlOf(n, 'mask', '', `<g filter="url(#${id})">${inner}</g>`);
  };
  const body = drawing.root.children.map(write).join('');
  return (drawing.cache.defs = `<defs>${body}${masks ? swapFilter(id) : ''}</defs>`);
}

/** The id of the filter that swaps a mask's red and blue: one the file has not. */
function swapId(drawing: Drawing): string {
  let id = 'qt-rb';
  while (drawing.ids.has(id)) id += 'x';
  return id;
}

/** A filter that swaps red and blue, exactly (in sRGB), over any region (`p` the prefix of SVG's namespace). */
function swapFilter(id: string, p = ''): string {
  return (
    `<${p}filter id="${id}" filterUnits="userSpaceOnUse" x="-1e6" y="-1e6" width="2e6" height="2e6" color-interpolation-filters="sRGB">` +
    `<${p}feColorMatrix type="matrix" values="0 0 1 0 0 0 1 0 0 0 1 0 0 0 0 0 0 0 1 0"/></${p}filter>`
  );
}

/** QSvgMask::createMask draws the mask's content into an image of Format_RGBA8888 and applyMaskToBuffer reads its
 *  pixels as QRgb, so Qt takes red for blue and blue for red in the luminance (0.2125 of blue, 0.0721 of red; the
 *  app confirmed it, item L4w7): the pieces that put each mask's content through a filter that swaps them, for the
 *  browser. A self-closing mask has no content. */
function maskPieces(text: string, drawing: Drawing): Piece[] {
  const out: Piece[] = [];
  const id = swapId(drawing);
  let first = true;
  for (const node of new Set(drawing.ids.values())) {
    if (node.name !== 'mask' || !node.span) continue;
    const [start, end] = node.span;
    const tag = /^<([\w.-]+:)?mask(?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*>/.exec(text.slice(start, end));
    if (!tag) continue;
    const open = start + tag[0].length;
    const close = text.lastIndexOf('</', end - 1);
    if (close < open) continue;
    const p = tag[1] ?? '';
    out.push([open, open, `<${p}g filter="url(#${id})">`], [close, close, `</${p}g>${first ? swapFilter(id, p) : ''}`]);
    first = false;
  }
  return out;
}

/** A layer's element for the browser (SvgLayer's svg): the file's elements as definitions (what it refers to), then
 *  the element inside a group for each element around it, which gives it their style and no more. With `element`,
 *  the element in its place (its text), or the pieces that replace elements in it (item L4w6). */
function layerSvg(node: XmlNode, drawing: Drawing, noFilter = false, element?: string | Piece[]): string {
  // QSvgNode::draw paints the image with the painter's opacity: the element's and those around it are the image's.
  // A filter Qt does not apply (item L4w2) is not the browser's either, nor one the page applies (item L4w4), nor
  // the mask after it (item L4w6).
  const filter = drawing.ids.get(urlId(propertiesOf(node).get('filter')) ?? '');
  const extra = `opacity:1;transform:none${noFilter ? ';filter:none;mask:none' : filter?.name === 'filter' && filterIgnored(filter) ? ';filter:none' : ''}`;
  let out =
    typeof element === 'string' ? element : element ? xmlOf(node, node.name, extra, node.children.map((c) => serialized(c, element)).join('')) : xmlOf(node, node.name, extra);
  for (const around of [drawing.root, ...drawing.chain].reverse()) {
    out = xmlOf(around, 'g', 'opacity:1;transform:none;mask:none;filter:none;clip-path:none', out);
  }
  out = defsOf(drawing) + out;
  // The browser draws no textArea, and a <text> in fonts of its own: as for the screen, as paths (item L4z5).
  if (drawing.faceOf && /<text/.test(out)) {
    const head = `<svg xmlns="${SVG_NS}" viewBox="${drawing.root.attrs.viewBox}">`;
    const paths = textAreasAsPaths(`${head}${out}</svg>`, drawing.faceOf);
    if (paths) out = paths.slice(head.length, -'</svg>'.length);
  }
  return out;
}

/** QT_SVG_DRAW_SHAPE: the fill with no pen, then, with a pen of some width, the stroke with no brush. */
function shape(elements: SvgPathElement[], evenOdd: boolean, style: Style, matrix: Matrix, drawing: Drawing, drawn?: SvgShape['drawn']): void {
  if (!style.visible || elements.length < 2) return;
  const paint = (p: Paint, opacity: number): SvgPaint | null => {
    if (p && typeof p === 'object' && 'server' in p) {
      if (p.server.name === 'pattern') {
        // Only a fill's, set on the element drawn (a group's is made with the group's bounds).
        const at = style.patternAt;
        if (p !== style.fill || !at || at.node !== drawing.chain[drawing.chain.length - 1]) throw new Unsupported('pattern');
        return { color: '#000000', alpha: opacity * style.opacity, opacity: opacity * style.opacity, pattern: patternOf(p.server, elements, at, drawing) };
      }
      const gradient = gradientOf(p.server, elements, drawing.ids);
      return gradient ? { color: '#000000', alpha: opacity * style.opacity, opacity: opacity * style.opacity, gradient } : null;
    }
    const c = p === 'currentColor' ? style.color : p;
    if (!c) return null;
    const alpha = c.a * opacity * style.opacity;
    if (alpha <= 0) return null;
    const h = (n: number) => n.toString(16).padStart(2, '0');
    return { color: `#${h(c.r)}${h(c.g)}${h(c.b)}`, alpha, opacity: opacity * style.opacity };
  };
  const fill = paint(style.fill, style.fillOpacity);
  if (fill) drawing.shapes.push({ elements, matrix, evenOdd, fill, ...(drawn ? { drawn } : {}) });
  const stroke = paint(style.stroke, style.strokeOpacity);
  if (stroke && style.strokeWidth > 0) {
    drawing.shapes.push({
      elements,
      matrix,
      evenOdd,
      stroke: { ...stroke, width: style.strokeWidth, cap: style.cap, join: style.join, miterLimit: style.miterLimit, dashes: style.dashes, dashOffset: style.dashOffset },
      ...(drawn ? { drawn } : {}),
    });
  }
}

// --- Text, as QSvgText lays it out and draws it (item L4v)

/** QChar::isSpace's characters, for QString::simplified. */
const QT_SPACES = /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;

/** A text's own paint, or null for none; a gradient leaves the file to the pixels. */
function textPaint(p: Paint, opacity: number, style: Style): SvgPaint | null {
  if (p && typeof p === 'object' && 'server' in p) throw new Unsupported('a text painted with a gradient');
  const c = p === 'currentColor' ? style.color : p;
  if (!c) return null;
  const alpha = c.a * opacity * style.opacity;
  if (alpha <= 0) return null;
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return { color: `#${h(c.r)}${h(c.g)}${h(c.b)}`, alpha, opacity: opacity * style.opacity };
}

/** QSvgRenderer's painter brush and pen after the element's style (SvgPainterState, item L4w8). */
function painterStateOf(style: Style): SvgPainterState {
  const h = (n: number) => n.toString(16).padStart(2, '0');
  const colour = (p: Paint): { color: string; alpha: number } | null | 'other' => {
    if (p && typeof p === 'object' && 'server' in p) return 'other';
    const c = p === 'currentColor' ? style.color : p;
    return c ? { color: `#${h(c.r)}${h(c.g)}${h(c.b)}`, alpha: c.a } : null;
  };
  const brush = colour(style.fill);
  const stroke = colour(style.stroke);
  const pen = stroke && stroke !== 'other' ? stroke : { color: '#000000', alpha: 1 };
  return {
    brush,
    pen: { ...pen, width: style.strokeWidth, cap: style.cap, join: style.join, miterLimit: style.miterLimit, dashes: style.dashes, dashOffset: style.dashOffset },
  };
}

/** QSvgText::draw for a <text> (not a textArea): its character data and <tspan>s as one line from (x, y), each piece
 *  its own format range (QSvgHandler's whitespace handling), laid out by QTextLayout: each glyph's advance in 1/64 of
 *  the size, its own (hmtx) as FreeType scales it and Qt cuts it, plus HarfBuzz's kerning, rounded; the line moved by
 *  text-anchor. Measured against the desktop app's exports (Qt 6.10.2): every advance the same. Each range is a filled path of its glyphs and, with a pen, a stroked one. A bold or italic
 *  the file has not is imitated (item L4x); a font the app leve has not got, or a character it has not, leaves the
 *  file to the pixels. */
function drawText(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing): void {
  if (!drawing.faceOf) throw new Unsupported('text');
  if (!style.visible) return;
  // (an empty line draws nothing, whatever its font: item L4t3)
  if (!paragraphsOf(node, style, drawing)[0].text) return;
  const { laid, x0, y } = layText(node, style, drawing);
  for (const { style: s, run, start, glyphs } of laid) {
    const places = glyphs.map((g) => ({ ...g, x: (g.x - start) / 64, y: g.y / 64 }));
    pushRun(drawing, matrix, s, run, places, x0 + start / 64, y);
  }
}

/** A <text>'s one line as QTextLayout lays it out (drawText): each range's glyphs (in 1/64 of the units from the line's
 *  start), the line's natural width, its start after text-anchor (x0) and its baseline (y). */
function layText(node: XmlNode, style: Style, drawing: Drawing) {
  const faceOf = drawing.faceOf;
  if (!faceOf) throw new Unsupported('text');
  const x = firstNumber(node.attrs.x);
  const y = firstNumber(node.attrs.y);
  const [{ text: paragraph, ranges }] = paragraphsOf(node, style, drawing);
  // Each range's glyphs, in 1/64 of the units from the line's start.
  let pen = 0;
  let trailing = 0;
  const laid = itemsOf(paragraph, ranges).map((range) => {
    const run = shapeRun(paragraph.slice(range.start, range.start + range.length), range.style, faceOf);
    const start = pen;
    const placed = run.glyphs.map((g) => {
      const place = { id: g.id, x: pen + g.dx, y: g.dy, text: g.text };
      pen += g.advance;
      // QTextLine::naturalTextWidth leaves out the spaces at the end.
      trailing = /^\s+$/.test(place.text) ? trailing + g.advance : 0;
      return place;
    });
    return { style: range.style, run, start, glyphs: placed };
  });
  // naturalTextWidth also takes the last glyph's negative right bearing (QFontEngineFT's, in whole pixels) when the
  // line does not end in white space (layout_helper's whiteSpaceOrObject), as a textArea's lines (item L4t5).
  let bearing = 0;
  const last = laid[laid.length - 1];
  const end = paragraph.charCodeAt(paragraph.length - 1);
  const white = /^[\s\u0085]$/.test(paragraph.charAt(paragraph.length - 1)) && end !== 0xfeff && !NO_BREAK.has(end);
  if (last && paragraph && !white) {
    // the glyph of the last character's cluster (logClusters), the first of its cluster
    let at = -1;
    last.run.glyphs.forEach((g, i) => {
      if (at < 0 || g.cluster > last.run.glyphs[at].cluster) at = i;
    });
    if (at >= 0) bearing = -runRightBearing(last.run, at);
  }
  const width = (pen - trailing + bearing) / 64;
  // QTextLine::setPosition keeps the line's x in 1/64, cut (QFixed::fromReal): half an odd width loses 1/128 (item L4w8).
  const x0 = x + Math.trunc((style.anchor === 'middle' ? -0.5 * width : style.anchor === 'end' ? -width : 0) * 64) / 64;
  return { laid, width, x, x0, y };
}

/** One format range's glyphs as QTextLayout shapes them: each glyph's advance in 1/64 of the size, its own (hmtx) as
 *  FreeType scales it and Qt cuts it, plus HarfBuzz's kerning, rounded; `dx` and `dy` its offset (1/64). */
interface Run {
  face: ExportFace;
  size: number;
  /** `dontPrint`: what Qt hides (applyVisibilityRules), kept only in a textArea's runs: a soft hyphen as the font's
   *  hyphen, shown at a line's end, and a line or paragraph separator. */
  glyphs: { id: number; cluster: number; dx: number; dy: number; advance: number; raw: number; text: string; dontPrint: boolean }[];
  /** FreeType's scale of the size (FT_DivFix, 16.16). */
  scale: number;
  embolden: boolean;
  italic: boolean;
  synthetic?: SvgGlyphRun['synthetic'];
}

/** What QTextEngine's applyVisibilityRules hides, as draw.ts's HIDDEN_BY_QT. */
const QT_HIDDEN = /^[\n\f\r\u2028\u2029\u00ad]$/;

/** `area`: a textArea's run, which keeps the glyphs Qt hides (dontPrint), as QTextLayout lays them out (item L4z2). */
/** A run's font, as faceOf takes it (bold above 550), or null without a family or a size. */
function fontOf(s: Style): DrawFont | null {
  if (s.family === null || s.size === null || !(s.size > 0) || !Number.isFinite(s.weight)) return null;
  return { family: s.family, pointSize: s.size, weight: s.weight > 550 ? 75 : 50, italic: s.italic, type: 0 };
}

function shapeRun(text: string, s: Style, faceOf: SvgFaceOf, area = false): Run {
  const font = fontOf(s);
  if (!font || s.size === null) throw new Unsupported('a text without its font');
  // QSvgText::draw sets the font's pixel size from its point size, an int: 14.7 is 14 (item L4y, measured).
  const size = Math.trunc(s.size);
  if (size < 1) throw new Unsupported('a text under a pixel');
  const bold = s.weight > 550;
  const face = faceOf(font, text);
  if (!face || face.face.substituted || (face.face.bold && !bold) || (face.face.italic && !s.italic)) throw new Unsupported(`the font ${s.family}`);
  // Selawik for Segoe UI only where it has Segoe UI's advances (item L4t5).
  if (!selawikAsSegoe(face.face.file, s, text)) throw new Unsupported(`${s.family} where Selawik is not it`);
  const shaped = text ? face.font.shape(text) : [];
  const glyphs = (area ? shaped : shownGlyphs(text, shaped)).map((g, i, all) => {
    const hidden = (i === 0 || all[i - 1].cluster !== g.cluster) && QT_HIDDEN.test(text.charAt(g.cluster));
    if (!hidden || text.charCodeAt(g.cluster) !== 0xad) return { ...g, dontPrint: hidden, soft: false };
    // A soft hyphen is the font's U+002D, or U+2010, with that glyph's own advance (recalcAdvances, no kerning).
    const hyphen = ['-', '\u2010'].map((c) => face.font.shape(c)[0]?.id ?? 0).find((id) => id !== 0);
    if (!hyphen) throw new Unsupported('a soft hyphen without a hyphen');
    return { ...g, id: hyphen, dontPrint: true, soft: true };
  });
  const raw = face.font.advances(glyphs.map((g) => g.id));
  const upem = face.font.info.upem;
  const k = (size * 64) / upem;
  // Segoe UI's kerning, which Selawik has not (item L4t7), rounded as HarfBuzz's.
  const pairs = segoePairsOf(face.face.file);
  const kerns = pairs ? segoeKerns(pairs, text, glyphs) : null;
  // FreeType's scale (FT_DivFix) and linearHoriAdvance (FT_MulDiv, in 16.16), which Qt cuts to 26.6.
  const scale = Math.floor((size * 64 * 65536 + Math.floor(upem / 2)) / upem);
  // A bold or italic the file has not: QFontEngineFT imitates it (item L4x). Bold only from 700, under 64 pixels,
  // for a file not fixed-pitch and not already heavy (calculateActualWeight); the advances stay the file's.
  const m = face.metrics;
  const italic = s.italic && !face.face.italic;
  const synthBold = s.weight >= 700 && !face.face.bold;
  if ((italic || synthBold) && !m) throw new Unsupported('an imitated style');
  const embolden = synthBold && !m!.fixedPitch && m!.weightClass < 700 && size < 64;
  // QPdfEngine draws a synthesized bold twice, whether the outline grows or not.
  const synthetic = synthBold || italic ? { bold: synthBold ? Math.max(64, mulFix(m!.underlineThickness, scale)) / 128 : 0, italic } : undefined;
  const own = (advance: number) => Math.floor(Math.floor((advance * scale + 32) / 64) / 1024);
  const clusters = [...new Set(glyphs.map((g) => g.cluster)), text.length].sort((a, b) => a - b);
  return {
    face,
    size,
    scale,
    embolden,
    italic,
    synthetic,
    glyphs: glyphs.map((g, i) => {
      // (a separator the font has not is never drawn: Qt keeps no glyph for it either)
      if (g.id === 0 && !(g.dontPrint && !g.soft)) throw new Unsupported('a character the font has not');
      return {
        id: g.id,
        cluster: g.cluster,
        dx: Math.round(g.dx * k),
        dy: 0 - Math.round(g.dy * k),
        advance: (g.soft ? own(raw[i]) : g.advance ? own(raw[i]) + Math.round((g.advance - raw[i]) * k) : 0) + (kerns?.[i] ? Math.round((kerns[i] * size * 64) / 2048) : 0),
        raw: raw[i],
        text: text.slice(g.cluster, clusters[clusters.indexOf(g.cluster) + 1]),
        dontPrint: g.dontPrint,
      };
    }),
  };
}

/** A run's glyphs (`places`: from the run's start, in units) drawn from (rx, y): a filled path of their outlines and,
 *  with a pen, a stroked one (QTextLayout's text outline), as QTextLine::draw paints a format range. */
function pushRun(drawing: Drawing, matrix: Matrix, s: Style, run: Run, places: SvgGlyphRun['glyphs'], rx: number, y: number): void {
  const { face, size, embolden, italic, synthetic } = run;
  const upem = face.font.info.upem;
  const elements: SvgPathElement[] = [];
  // The SVG export's faces are also open in FreeType (item L6l2): the points as the desktop loads them.
  const ft = face.ft;
  for (const g of places) {
    if (ft) qtGlyphOutlineFt(elements, ft.glyph(g.id, embolden, italic), upem, size, g.x, g.y);
    else qtGlyphOutline(elements, face.font.outline(g.id), upem, size, g.x, g.y, embolden, italic);
  }
  const fill = textPaint(s.fill, s.fillOpacity, s);
  if (fill) drawing.shapes.push({ elements, matrix: multiply(matrix, [1, 0, 0, 1, rx, y]), evenOdd: false, fill, text: { face, size, glyphs: places, synthetic } });
  const stroke = textPaint(s.stroke, s.strokeOpacity * s.fillOpacity, s);
  if (stroke && s.strokeWidth > 0 && elements.length) {
    drawing.shapes.push({
      elements: elements.map(([t, ex, ey]) => [t, ex + rx, ey + y]),
      matrix,
      evenOdd: false,
      outline: true,
      stroke: { ...stroke, width: s.strokeWidth, cap: s.cap, join: s.join, miterLimit: s.miterLimit, dashes: s.dashes, dashOffset: s.dashOffset },
    });
  }
}

const firstNumber = (value: string | undefined): number => numbers(value ?? '')[0] ?? 0;

interface Paragraph {
  text: string;
  /** Its format ranges, one after the other: QTextLayout's items. */
  ranges: { start: number; length: number; style: Style }[];
}

/** A text's or a textArea's paragraphs and format ranges, as QSvgText::draw builds them from its pieces (its
 *  character data and <tspan>s; for a textArea, a new paragraph at each <tbreak>, item L4y). */
function paragraphsOf(node: XmlNode, style: Style, drawing: Drawing, area = false): Paragraph[] {
  // A tspan in a tspan is no node to QSvgHandler: its characters go to the outer tspan, in the outer one's style. A
  // tbreak there is not a textArea's: Qt leaves it out.
  const spanText = (span: XmlNode): string =>
    (span.parts ?? [])
      .map((p) => {
        if (typeof p === 'string') return p;
        if (p.name === 'tbreak') return '';
        if (p.name !== 'tspan') throw new Unsupported('an element in a tspan');
        return spanText(p);
      })
      .join('');
  const paragraphs: Paragraph[] = [{ text: '', ranges: [] }];
  // The font of the last piece (QSvgText::draw's `font`), for the space of an empty paragraph.
  let font = style;
  let appendSpace = false;
  for (const part of node.parts ?? []) {
    const paragraph = paragraphs[paragraphs.length - 1];
    if (typeof part !== 'string' && part.name === 'tbreak') {
      if (!area) continue;
      if (paragraph.text === '') {
        paragraph.ranges.push({ start: 0, length: 1, style: { ...font, fill: null, stroke: null } });
        paragraph.text = ' ';
      }
      appendSpace = false;
      paragraphs.push({ text: '', ranges: [] });
      continue;
    }
    if (typeof part !== 'string' && part.name !== 'tspan') {
      if (SILENT.has(part.name)) continue;
      throw new Unsupported(`<${part.name}> in a text`);
    }
    const tspan = typeof part !== 'string';
    const chunk = tspan ? { text: spanText(part), style: styleOf(part, style, drawing) } : { text: part, style };
    font = chunk.style;
    const plain = !chunk.style.preserve;
    let text = chunk.text.replace(/[\t\n]/g, ' ');
    const prependSpace = !appendSpace && !tspan && plain && paragraph.text !== '' && text.startsWith(' ');
    if (appendSpace || prependSpace) paragraph.text += ' ';
    let appendNext = !tspan && plain && text.endsWith(' ');
    if (plain) {
      text = text.replace(QT_SPACES, ' ').trim();
      if (!text) appendNext = false;
    }
    const range = { start: paragraph.text.length, length: text.length, style: chunk.style };
    if (appendSpace) paragraph.ranges[paragraph.ranges.length - 1].length += 1;
    else if (prependSpace) {
      range.start -= 1;
      range.length += 1;
    }
    paragraph.ranges.push(range);
    appendSpace = appendNext;
    paragraph.text += text;
  }
  return paragraphs;
}

// --- textArea, as QSvgText lays one out with QTextLayout (item L4y)

/** QUnicodeTools as QTextEngine::attributes runs it (item L4z, qtLineBreak.ts with Qt's Unicode tables): downloaded
 *  only for a file with a textArea, by loadLineBreaks; without it a textArea is left to the pixels. */
let lineBreaks: typeof import('./qtLineBreak.ts') | null = null;
/** Tailored::indicForms (qtIndicData.ts, item L4z4): downloaded only for a file with a textArea and a character from
 *  U+0900 to U+0DFF (Devanagari to Sinhala), written or by number. */
let indicForms: string | null = null;
const TEXT_AREA = /<(?:[\w.-]+:)?textArea[\s/>]/;
const INDIC_RANGE = /[\u0900-\u0dff]/;
const hasIndic = (text: string): boolean =>
  INDIC_RANGE.test(text) ||
  [...text.matchAll(/&#(x[0-9a-f]+|\d+);/gi)].some((m) => {
    const c = m[1][0] === 'x' || m[1][0] === 'X' ? parseInt(m[1].slice(1), 16) : parseInt(m[1], 10);
    return c >= 0x900 && c <= 0xdff;
  });
/** Gets what a textArea in the file needs before readSvgImage or textAreasAsPaths read it, and Segoe UI's kerning
 *  (item L4t7) for a file that names Segoe UI or, with `measuring` (qtBounds, whose root is Segoe UI), any text. */
export async function loadLineBreaks(text: string, measuring = false): Promise<void> {
  if (!segoeKerning && (measuring || /segoe/i.test(text))) segoeKerning = (await import('./segoeKerning.ts')).SEGOE_KERNING;
  if (!TEXT_AREA.test(text)) return;
  if (!lineBreaks) lineBreaks = await import('./qtLineBreak.ts');
  if (!indicForms && hasIndic(text)) indicForms = (await import('./qtIndicData.ts')).INDIC_FORMS;
}
/** The characters breakable white space is not (a decomposition tag NoBreak: QTextLine::layout_helper). */
const NO_BREAK = new Set([0xa0, 0xf0c, 0x2007, 0x2011, 0x202f]);
/** A paragraph's QCharAttributes as QTextEngine::attributes gives them for its items, with whiteSpace only where
 *  layout_helper breaks (not a NoBreak one) in `breakable`, and whether an item has a script whose tailoring is not
 *  here (`tailored`). QUnicodeTools tailors an item by its script (Tailored::charAttributeFunction): the Indic one
 *  (Devanagari to Sinhala) puts the grapheme boundaries at the syllables (indicAttributes, item L4z4); the Tibetan
 *  and Khmer ones also move only them, which a line broken anywhere reads (areaLine leaves that to the pixels); the
 *  Myanmar one also the line breaks, so Myanmar is left to them (and no font of the app leve has it). Thai is not
 *  tailored without libthai, which the desktop app has not (item L4z2). */
function attributesOf(text: string, items: Paragraph['ranges']): import('./qtLineBreak.ts').CharAttributes & { breakable: Uint8Array; tailored: boolean } {
  if (!lineBreaks) throw new Unsupported('a textArea before loadLineBreaks');
  if (/\p{Script=Myanmar}/u.test(text)) throw new Unsupported('Myanmar in a textArea');
  const a = lineBreaks.charAttributes(text);
  let tailored = false;
  const runs = scriptRuns(text);
  for (const item of items) {
    let run = 0;
    while (run + 1 < runs.length && runs[run + 1].at <= item.start) run += 1;
    const script = runs[run].script;
    if (script === 'Tibetan' || script === 'Khmer') tailored = true;
    if (!lineBreaks.INDIC_SCRIPTS.has(script)) continue;
    if (!indicForms) throw new Unsupported('Indic text before loadLineBreaks');
    lineBreaks.indicAttributes(indicForms, script, text, item.start, item.length, a);
  }
  const breakable = a.whiteSpace.map((w, i) => (w && !NO_BREAK.has(text.charCodeAt(i)) ? 1 : 0));
  return { ...a, breakable, tailored };
}

/** The scripts QTextEngine's items split at (QUnicodeTools::initScripts), as far as a font of the app leve can have
 *  them; a character of another (not Common or Inherited) leaves the textArea to the pixels. */
const SCRIPT_NAMES = [
  'Latin', 'Greek', 'Cyrillic', 'Armenian', 'Hebrew', 'Arabic', 'Syriac', 'Thaana', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil',
  'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Thai', 'Lao', 'Tibetan', 'Georgian', 'Hangul', 'Ethiopic', 'Cherokee', 'Canadian_Aboriginal', 'Ogham',
  'Runic', 'Khmer', 'Mongolian', 'Hiragana', 'Katakana', 'Bopomofo', 'Han', 'Yi', 'Coptic', 'Braille', 'Tifinagh', 'Nko', 'Vai',
];
const SCRIPT_OF = new RegExp(SCRIPT_NAMES.map((s) => `(\\p{Script=${s}})`).join('|'), 'u');
const NO_SCRIPT = /^[\p{Script=Common}\p{Script=Inherited}\p{Script=Unknown}]/u;
const MARK = /^\p{M}/u;
/** Where each script run of a paragraph starts, and its script (QUnicodeTools::initScripts): a Common, Inherited or
 *  unknown character takes the script before it (the first ones, the next script; all of them, 'Common'), and a mark
 *  stays with its base, whatever its own script. */
function scriptRuns(text: string): { at: number; script: string }[] {
  const starts = [0];
  const scripts: number[] = [];
  let script = -1;
  for (let i = 0; i < text.length; ) {
    const ch = String.fromCodePoint(text.codePointAt(i)!);
    if (!NO_SCRIPT.test(ch)) {
      const m = SCRIPT_OF.exec(ch);
      if (!m) throw new Unsupported(`the script of ${ch}`);
      const s = m.findIndex((g, k) => k > 0 && g !== undefined);
      if (script === -1) script = s;
      else if (s !== script && !MARK.test(ch)) {
        starts.push(i);
        scripts.push(script);
        script = s;
      }
    }
    i += ch.length;
  }
  scripts.push(script);
  // A script is its group in SCRIPT_OF, from 1.
  return starts.map((at, k) => ({ at, script: scripts[k] === -1 ? 'Common' : SCRIPT_NAMES[scripts[k] - 1] }));
}

/** A paragraph's format ranges cut into QTextEngine's items (QTextEngine::itemize): where the script changes, and at
 *  `cuts`. Qt shapes and draws each item on its own (item L4z2). */
function itemsOf(text: string, ranges: Paragraph['ranges'], cuts = new Set<number>()): Paragraph['ranges'] {
  for (const { at } of scriptRuns(text)) cuts.add(at);
  const sorted = [...cuts].sort((a, b) => a - b);
  return ranges.flatMap((r) => {
    const at = [r.start, ...sorted.filter((c) => c > r.start && c < r.start + r.length), r.start + r.length];
    return at.slice(1).map((end, k) => ({ start: at[k], length: end - at[k], style: r.style }));
  });
}

/** A format range of a paragraph, shaped: QTextEngine's item. Widths and heights in 1/64 (QFixed). */
interface AreaItem {
  start: number;
  end: number;
  style: Style;
  run: Run;
  /** Whether each glyph starts a cluster. */
  clusterStart: boolean[];
  /** The font engine's ascent and descent, and its smallest right bearing (0 or less). */
  ascent: number;
  descent: number;
  minRightBearing: number;
  /** A run of line separators (U+2028): QScriptAnalysis::LineOrParagraphSeparator, an item of its own. */
  separator: boolean;
}
interface AreaLine {
  from: number;
  length: number;
  trailingSpaces: number;
  /** naturalTextWidth: without the spaces at the end, with the last glyph's negative right bearing. */
  textWidth: number;
  ascent: number;
  descent: number;
  x: number;
  y: number;
}

const RIGHT_BEARING_NOT_CALCULATED = 1;

/** QFontEngineFT's right bearing of a glyph, in whole pixels as its bounding box has them (boundingBox, glyph metrics
 *  only): the advance rounded less the outline's right edge rounded up, at the size, without hinting; with an imitated
 *  bold or italic as FT_GlyphSlot_Embolden and the shear of its box (0x6000) change them. In 1/64, 0 or less. */
function rightBearingOf(item: AreaItem, glyph: number): number {
  return runRightBearing(item.run, glyph);
}
function runRightBearing(run: Run, glyph: number): number {
  const g = run.glyphs[glyph];
  if (!g) return 0;
  const o = run.face.font.outline(g.id);
  let xMax = -Infinity;
  let yMax = -Infinity;
  let yMin = Infinity;
  for (let i = 0; i < o.length; ) {
    const n = o[i] === 4 ? 0 : o[i] === 3 ? 3 : o[i] === 2 ? 2 : 1;
    for (let j = 0; j < n; j += 1) {
      xMax = Math.max(xMax, o[i + 1 + 2 * j]);
      yMax = Math.max(yMax, o[i + 2 + 2 * j]);
      yMin = Math.min(yMin, o[i + 2 + 2 * j]);
    }
    i += 1 + 2 * n;
  }
  let advance = mulFix(g.raw, run.scale);
  let right = xMax === -Infinity ? 0 : mulFix(xMax, run.scale);
  if (run.embolden) {
    const strength = Math.trunc(mulFix(run.face.font.info.upem, run.scale) / 24);
    advance += strength;
    right += strength;
  }
  if (run.italic && xMax !== -Infinity) {
    const top = mulFix(yMax, run.scale) + (run.embolden ? Math.trunc(mulFix(run.face.font.info.upem, run.scale) / 24) : 0);
    right = Math.max(right + mulFix(top, 0x6000), right + mulFix(mulFix(yMin, run.scale), 0x6000));
  }
  const bearing = ((advance + 32) >> 6) - ((right + 63) >> 6);
  return Math.min(0, bearing * 64);
}

/** QTextLine::layout_helper for one line from `from`, in a width of `width` (1/64; Infinity for none), wrapping at
 *  word boundaries or, when a word is wider than the line, anywhere (QTextOption::WrapAtWordBoundaryOrAnywhere). */
function areaLine(text: string, items: AreaItem[], logClusters: number[], attrs: ReturnType<typeof attributesOf>, from: number, width: number, anywhere: boolean): AreaLine {
  // Broken anywhere, Tibetan and Khmer break at their syllables (QUnicodeTools' tibetanAttributes, khmerAttributes),
  // not here.
  if (anywhere && attrs.tailored) throw new Unsupported('a tailored script broken anywhere');
  // Breakable white space (not a NoBreak one), and any white space (QCharAttributes::whiteSpace).
  const white = (i: number) => attrs.breakable[i] === 1;
  const space = (i: number) => attrs.whiteSpace[i] === 1;
  const line: AreaLine = { from, length: 0, trailingSpaces: 0, textWidth: 0, ascent: 0, descent: 0, x: 0, y: 0 };
  const tmp = { length: 0, textWidth: 0, ascent: 0, descent: 0 };
  const spaceData = { length: 0, textWidth: 0 };
  let rightBearing = RIGHT_BEARING_NOT_CALCULATED;
  let previous = null as { item: AreaItem; glyph: number } | null;
  let minimumRightBearing = 0;
  let engine: Run | null = null;
  let whiteSpaceOrObject = true;
  let pos = from;
  let end = 0;
  let item = -1;
  let newItem = items.findIndex((it) => it.start <= from && from < it.end);
  // A soft hyphen's width where the line may end after it (item L4z2): taken into the width once its word is in.
  let currentSoftHyphenWidth = 0;
  let commitedSoftHyphenWidth = 0;
  const negativeRightBearing = () => (rightBearing === RIGHT_BEARING_NOT_CALCULATED ? 0 : -rightBearing);
  const newWidth = () => line.textWidth + tmp.textWidth + spaceData.textWidth + (line.textWidth > 0 ? currentSoftHyphenWidth : 0) + negativeRightBearing();
  const checkFullOtherwiseExtend = (): boolean => {
    if (line.length && newWidth() > width) return true;
    const oldTextWidth = line.textWidth;
    line.ascent = Math.max(line.ascent, tmp.ascent);
    line.descent = Math.max(line.descent, tmp.descent);
    line.textWidth += tmp.textWidth + spaceData.textWidth;
    line.length += tmp.length + spaceData.length;
    tmp.textWidth = tmp.length = spaceData.textWidth = spaceData.length = 0;
    if (oldTextWidth !== line.textWidth || currentSoftHyphenWidth > 0) {
      commitedSoftHyphenWidth = currentSoftHyphenWidth;
      currentSoftHyphenWidth = 0;
    }
    return false;
  };
  const current = () => items[item];
  const saveCurrentGlyph = () => {
    previous = pos > 0 && logClusters[pos - 1] < current().run.glyphs.length ? { item: current(), glyph: logClusters[pos - 1] } : null;
  };
  const calculateRightBearing = () => {
    if (pos > 0) rightBearing = rightBearingOf(current(), logClusters[pos - 1]);
  };
  const addNextCluster = (data: { length: number; textWidth: number }) => {
    const it = current();
    let glyph = logClusters[pos];
    do {
      pos += 1;
      data.length += 1;
    } while (pos < end && logClusters[pos] === glyph);
    do {
      if (!it.run.glyphs[glyph].dontPrint) data.textWidth += it.run.glyphs[glyph].advance;
      glyph += 1;
    } while (glyph < it.run.glyphs.length && !it.clusterStart[glyph]);
  };
  let found = false;
  while (newItem >= 0 && newItem < items.length) {
    rightBearing = RIGHT_BEARING_NOT_CALCULATED;
    if (newItem !== item) {
      item = newItem;
      pos = Math.max(from, current().start);
      end = current().end;
      if (engine?.face !== current().run.face || engine.size !== current().run.size) {
        engine = current().run;
        minimumRightBearing = current().minRightBearing;
      }
    }
    tmp.ascent = Math.max(tmp.ascent, current().ascent);
    tmp.descent = Math.max(tmp.descent, current().descent);
    if (current().separator) {
      // A line separator ends the line: the word before it goes in unmeasured, then the separator (item L4z2).
      whiteSpaceOrObject = true;
      // A line of nothing but the separator takes the height of the layout's own font (setDefaultHeight): the
      // desktop app's, which this does not know.
      if (!line.length && !tmp.length) throw new Unsupported('a line of only a line separator');
      tmp.length += 1;
      if (previous && previous.item.run.glyphs[previous.glyph].id > 0) rightBearing = rightBearingOf(previous.item, previous.glyph);
      line.ascent = Math.max(line.ascent, tmp.ascent);
      line.descent = Math.max(line.descent, tmp.descent);
      line.textWidth += tmp.textWidth;
      line.length += tmp.length;
      found = true;
      break;
    }
    if (white(pos)) {
      if (pos > 0 && !space(pos - 1)) saveCurrentGlyph();
      whiteSpaceOrObject = true;
      while (pos < end && white(pos)) addNextCluster(spaceData);
    } else {
      if (spaceData.textWidth > width) {
        found = true;
        break;
      }
      whiteSpaceOrObject = false;
      let wordEnd = false;
      if (pos === 0 || !previous || !space(pos - 1)) saveCurrentGlyph();
      do {
        addNextCluster(tmp);
        if (pos >= text.length || white(pos) || attrs.lineBreak[pos]) {
          wordEnd = true;
          break;
        }
        if (anywhere && attrs.graphemeBoundary[pos]) break;
      } while (pos < end);
      // A word that ends at a soft hyphen: the line may end there, with the hyphen shown.
      if (pos > 0 && pos <= end && (pos === end || attrs.lineBreak[pos]) && text.charCodeAt(pos - 1) === 0xad) {
        currentSoftHyphenWidth = current().run.glyphs[logClusters[pos - 1]].advance;
      }
      if (wordEnd || anywhere) {
        if (newWidth() - minimumRightBearing > width) calculateRightBearing();
        if (checkFullOtherwiseExtend()) {
          // The bearing of the glyph before the word that did not fit (the one just computed when there is none).
          if (previous) rightBearing = rightBearingOf(previous.item, previous.glyph);
          line.textWidth += commitedSoftHyphenWidth;
          found = true;
          break;
        }
      }
      saveCurrentGlyph();
    }
    if (pos === end) newItem = item + 1;
  }
  if (!found) {
    checkFullOtherwiseExtend();
    line.textWidth += commitedSoftHyphenWidth;
  }
  if (rightBearing === RIGHT_BEARING_NOT_CALCULATED && !whiteSpaceOrObject) calculateRightBearing();
  line.textWidth += negativeRightBearing();
  if (line.length === 0) {
    line.ascent = Math.max(line.ascent, tmp.ascent);
    line.descent = Math.max(line.descent, tmp.descent);
    line.textWidth += tmp.textWidth;
    line.length += tmp.length;
  }
  if (!anywhere && line.textWidth > width) return areaLine(text, items, logClusters, attrs, from, width, true);
  line.trailingSpaces = spaceData.length;
  return line;
}

/** QSvgText::draw for a textArea (item L4y): each paragraph (its pieces, up to a <tbreak>) laid out by QTextLayout in
 *  lines of the area's width, a line 1.1 lines below the one before (the line's ascent and descent as the FreeType
 *  engine has them, rounded up), the first with its top at y; text-anchor aligns each line in the width. The first
 *  line that is wider than the area, or whose bottom passes its height, ends the drawing, with Qt's clip: the lines
 *  above it in its paragraph are drawn, and, when that clip is empty (the first line of a paragraph, or no height),
 *  every line of the paragraph, the ones never placed at its start. Measured against the desktop app's exports. */
function drawTextArea(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing, measure?: AreaMeasure): void {
  const faceOf = drawing.faceOf;
  if (!faceOf) throw new Unsupported('text');
  if (!style.visible && !measure) return;
  const fixed = (v: number) => Math.trunc(v * 64);
  const qtLength = (value: string | undefined) => {
    const m = /^[+-]?\d*\.?\d*(?:[eE][+-]?\d+)?/.exec((value ?? '').trim().replace(/(%|px|pc|pt|mm|cm|in)$/, ''));
    const n = m ? parseFloat(m[0]) : NaN;
    return Number.isFinite(n) ? n : 0;
  };
  const w = qtLength(node.attrs.width);
  const h = qtLength(node.attrs.height);
  const x = firstNumber(node.attrs.x);
  const py = firstNumber(node.attrs.y);
  const px = x + (style.anchor === 'middle' ? w / 2 : style.anchor === 'end' ? w : 0);
  const width = w !== 0 ? fixed(Math.max(0, w)) : Infinity;
  let y = 0;
  // QSvgText::draw's clip (`bounds`), for the bounding rectangle (item L4t2): its top and height.
  if (measure) measure.clip = h !== 0 ? [py, h] : [0, 0];
  const paragraphs = paragraphsOf(node, style, drawing, true);
  for (const [index, paragraph] of paragraphs.entries()) {
    const text = paragraph.text;
    // An empty paragraph (only after the last tbreak, or an empty textArea) draws nothing, and nothing comes after it.
    // Its one line has no width, in the layout's own font (item L4t3): in the bounds, and cut as the others.
    if (!text && measure) {
      const height = Math.ceil(EMPTY_LINE.ascent + EMPTY_LINE.descent);
      measure.rects.push([0, fixed(y) / 64, 0, EMPTY_LINE.ascent + EMPTY_LINE.descent]);
      if (h !== 0 && y + height > h) measure.clip = [measure.clip[0], y - 1];
      break;
    }
    if (!text) continue;
    // A paragraph that ends with a line separator has one more line, empty, in the height of the layout's own font
    // (QTextLayout::createLine, setDefaultHeight): unknown here, so the paragraphs after it would be misplaced.
    if (text.endsWith('\u2028') && paragraphs.slice(index + 1).some((p) => p.text)) throw new Unsupported('a line separator before a tbreak');
    const logClusters: number[] = [];
    // The items, also cut around each run of line separators.
    const cuts = new Set<number>();
    for (let i = 1; i < text.length; i += 1) if ((text.charCodeAt(i) === 0x2028) !== (text.charCodeAt(i - 1) === 0x2028)) cuts.add(i);
    const pieces = itemsOf(text, paragraph.ranges.filter((r) => r.length > 0), cuts);
    const attrs = attributesOf(text, pieces);
    const items: AreaItem[] = pieces.map((r) => {
      const run = shapeRun(text.slice(r.start, r.start + r.length), r.style, faceOf, true);
      const m = run.face.metrics;
      if (m?.ascent === undefined || m.descent === undefined) throw new Unsupported('a font without its line metrics');
      const px = run.size;
      const upem = run.face.font.info.upem;
      // (for the bounds, the font's metrics as QSvgNode::bounds has them, item L4t2)
      const [ascent, descent] = measure && !measure.painter ? boundsMetrics(run) : [fixed((m.ascent * px) / upem), fixed((m.descent * px) / upem)];
      // Each character's cluster: the first glyph of the cluster it is in.
      let glyph = 0;
      for (let i = 0; i < r.length; i += 1) {
        while (glyph + 1 < run.glyphs.length && run.glyphs[glyph + 1].cluster <= i) glyph += 1;
        let first = glyph;
        while (first > 0 && run.glyphs[first - 1].cluster === run.glyphs[glyph].cluster) first -= 1;
        logClusters[r.start + i] = first;
      }
      return {
        start: r.start,
        end: r.start + r.length,
        style: r.style,
        run,
        clusterStart: run.glyphs.map((g, i) => i === 0 || g.cluster !== run.glyphs[i - 1].cluster),
        ascent,
        descent,
        minRightBearing: Math.min(0, fixed((m.minRightBearing ?? 0) * (px / upem))),
        separator: text.charCodeAt(r.start) === 0x2028,
      };
    });
    const lines: AreaLine[] = [];
    for (let from = 0; from < text.length; ) {
      const line = areaLine(text, items, logClusters, attrs, from, width, false);
      lines.push(line);
      const next = line.from + line.length + line.trailingSpaces;
      if (next <= from) throw new Unsupported('a line that does not move on');
      from = next;
    }
    // The lines placed, until one is wider than the area or passes its bottom.
    let cut = false;
    let clip = h !== 0 ? h : 0;
    for (const line of lines) {
      const natural = line.textWidth / 64;
      line.x = fixed(style.anchor === 'middle' ? -0.5 * natural : style.anchor === 'end' ? -natural : 0);
      line.y = fixed(y);
      const height = ((line.ascent + line.descent + 63) & -64) / 64;
      // QTextLine::naturalTextRect, in the bounding rectangle (item L4t2), the line that does not fit too.
      measure?.rects.push([line.x / 64, line.y / 64, natural, (line.ascent + line.descent) / 64]);
      if ((w !== 0 && natural > w) || (h !== 0 && y + height > h)) {
        clip = h !== 0 ? y - 1 : 0;
        if (measure) measure.clip = [measure.clip[0], y - 1];
        cut = true;
        break;
      }
      y += 1.1 * height;
    }
    // QTextLayout::draw with that clip: from the first line, up to the first one below it.
    for (const line of lines) {
      if (clip > 0 && line.y > fixed(clip)) break;
      let pen = fixed(px) + line.x;
      const baseline = (fixed(py) + line.y + line.ascent) / 64;
      const lineEnd = line.from + line.length;
      for (const it of items) {
        const start = Math.max(line.from, it.start);
        const stop = Math.min(lineEnd, it.end);
        if (start >= stop || it.separator) continue;
        const first = logClusters[start];
        const last = stop < it.end ? logClusters[stop] : it.run.glyphs.length;
        // What Qt hides is not drawn and does not move the pen, but a soft hyphen that ends the line is shown
        // (QTextLineItemIterator::next: the last glyph of the line's last item).
        const softEnd = it.end >= lineEnd && text.charCodeAt(lineEnd - 1) === 0xad;
        let at = 0;
        const places: SvgGlyphRun['glyphs'] = [];
        it.run.glyphs.slice(first, last).forEach((g, k, all) => {
          if (g.dontPrint && !(softEnd && k === all.length - 1)) return;
          places.push({ id: g.id, x: (at + g.dx) / 64, y: g.dy / 64, text: g.text });
          at += g.advance;
        });
        if (places.length) pushRun(drawing, matrix, it.style, it.run, places, pen / 64, baseline);
        pen += at;
      }
    }
    if (cut) break;
  }
}

// --- The drawing's bounds, as QSvgNode::bounds measures them (item L4t2)

/** What drawTextArea measures for the bounds: each line's QTextLine::naturalTextRect (x, y, width, height) from the
 *  area's place, and the top and height of QSvgText::draw's clip. */
interface AreaMeasure {
  rects: [number, number, number, number][];
  clip: [number, number];
  /** Measured on the desktop's own painter, as for a layer (item L4w8): the fonts' metrics as it draws them. */
  painter?: boolean;
}

/** A QRectF: x, y, width, height. */
type QRect = [number, number, number, number];
const NULL_RECT: QRect = [0, 0, 0, 0];
const isNullRect = (r: QRect) => r[2] === 0 && r[3] === 0;

/** QRectF::operator|: a null rectangle (no width and no height) adds nothing. */
function unite(a: QRect, b: QRect): QRect {
  if (isNullRect(a)) return b;
  if (isNullRect(b)) return a;
  const left = Math.min(a[0], a[0] + a[2], b[0], b[0] + b[2]);
  const right = Math.max(a[0], a[0] + a[2], b[0], b[0] + b[2]);
  const top = Math.min(a[1], a[1] + a[3], b[1], b[1] + b[3]);
  const bottom = Math.max(a[1], a[1] + a[3], b[1], b[1] + b[3]);
  return [left, top, right - left, bottom - top];
}

/** QTransform::mapRect, and QPainterPath::boundingRect of points: the box around them. */
function pointsRect(points: number[]): QRect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]);
    x1 = Math.max(x1, points[i]);
    y0 = Math.min(y0, points[i + 1]);
    y1 = Math.max(y1, points[i + 1]);
  }
  return x0 <= x1 ? [x0, y0, x1 - x0, y1 - y0] : NULL_RECT;
}

const mapPoint = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** QTransform::mapRect of a rectangle given as x, y, width, height. */
function mapRect(m: Matrix, [x, y, w, h]: QRect): QRect {
  return pointsRect([...mapPoint(m, x, y), ...mapPoint(m, x + w, y), ...mapPoint(m, x + w, y + h), ...mapPoint(m, x, y + h)]);
}

/** The bounds of the drawing of a file without a viewBox, width or height, which are its size and the rectangle the
 *  desktop's QSvgRenderer stretches to the image (QSvgTinyDocument::viewBox and size): x, y, width and height. As
 *  QSvgNode::bounds: every node the file makes, shown or not (display, visibility), the ones in <defs>, <symbol>,
 *  <marker>, <mask> and <pattern> too, in its own transform; a shape's path (with the pen's width, Qt's
 *  QPainterPathStroker: square ends and bevelled joins), a text's lines (QTextLine::naturalTextRect), an image's
 *  rectangle, a <use> the element it uses. A text needs `faceOf`. Null when it does not read the file (then the image
 *  stays without a size, as before). */
export function qtBounds(text: string, faceOf?: SvgFaceOf): QRect | null {
  try {
    const read = readTree(text, faceOf, true);
    if (!read) return null;
    const { root, drawing } = read;
    return childrenBounds(root, styleOf(root, BOUNDS_ROOT_STYLE, drawing), IDENTITY, drawing, new Set());
  } catch {
    return null;
  }
}

/** The elements that are a node to QSvgHandler (its group and graphics factories, not tspan, video nor a nested svg). */
const STRUCTURE_NODES = new Set(['g', 'defs', 'switch', 'symbol', 'marker', 'mask', 'pattern', 'filter']);
const SHAPE_NODES = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'image', 'text', 'textArea', 'use']);

/** QSvgStructureNode::internalBounds: its children's. An element that is no node is not there, but QSvgHandler puts the
 *  nodes in it in its place (an <a>, a <clipPath>...); nothing in a nested <svg> is read. */
function childrenBounds(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing, using: Set<XmlNode>, decorated = false): QRect {
  let bounds = NULL_RECT;
  for (const child of node.children) {
    if (child.name === 'svg' || child.name === 'tspan' || child.name === 'tbreak' || child.name === 'video') continue;
    if (STRUCTURE_NODES.has(child.name) || SHAPE_NODES.has(child.name)) bounds = unite(bounds, nodeBounds(child, style, matrix, drawing, using, decorated));
    else if (child.name !== 'style' && !/^fe[A-Z]/.test(child.name)) bounds = unite(bounds, childrenBounds(child, style, matrix, drawing, using, decorated));
  }
  return bounds;
}

/** QSvgNode::bounds(painter, states): the node's own style and transform, then its internalBounds, in the space of the
 *  file's root; `decorated`, decoratedBounds (item L4w8): decoratedInternalBounds, a pen's joins and the markers. */
function nodeBounds(node: XmlNode, parentStyle: Style, parentMatrix: Matrix, drawing: Drawing, using: Set<XmlNode>, decorated = false): QRect {
  const props = propertiesOf(node);
  const style = styleOf(node, parentStyle, drawing);
  const matrix = multiply(parentMatrix, transformOf(props.get('transform')));
  return ownBounds(node, style, matrix, drawing, using, decorated);
}

/** A layer's bounds (item L4w8), as QSvgNode::draw measures them for a group's image: decoratedInternalBounds with
 *  the element's style on the painter and no transform (x0, y0, x1, y1 in its own space); null where this does not
 *  measure it (then the shapes' bounds). */
function layerBounds(node: XmlNode, style: Style, drawing: Drawing): SvgLayer['bounds'] | null {
  try {
    const r = ownBounds(node, style, IDENTITY, { ...drawing, chain: [...drawing.chain] }, new Set(), true);
    return r[2] >= 0 && r[3] >= 0 && !isNullRect(r) ? [r[0], r[1], r[0] + r[2], r[1] + r[3]] : null;
  } catch {
    return null;
  }
}

/** A node's internalBounds (or decoratedInternalBounds), its style and transform already on the painter. */
function ownBounds(node: XmlNode, style: Style, matrix: Matrix, drawing: Drawing, using: Set<XmlNode>, decorated: boolean): QRect {
  // QSvgNode::strokeWidth: the pen's width when it has a brush.
  const pen = style.stroke !== null && style.strokeWidth > 0 ? style.strokeWidth : 0;
  // boundsOnStroke: IncludeMiterLimit takes the pen's join (QPainterPathStroker's own is a bevel).
  const join = decorated ? style : undefined;
  const marked = (els: SvgPathElement[], r: QRect): QRect => (decorated ? unite(r, markersBounds(node, els, style, matrix, drawing)) : r);
  const a = node.attrs;
  switch (node.name) {
    case 'filter':
      // (its primitives have no bounds)
      return NULL_RECT;
    case 'rect': {
      // createRectNode: none with an empty rectangle; the bounds are the rectangle's, its corners left square.
      const w = length(node, 'width');
      const h = length(node, 'height');
      if (!(w > 0) || !(h > 0)) return NULL_RECT;
      const r: QRect = [length(node, 'x'), length(node, 'y'), w, h];
      return pen ? strokeBounds(rectPath(r[0], r[1], w, h), pen, matrix, join) : mapRect(matrix, r);
    }
    case 'circle':
    case 'ellipse': {
      const rx = length(node, node.name === 'circle' ? 'r' : 'rx');
      const ry = node.name === 'circle' ? rx : length(node, 'ry');
      if (node.name === 'circle' && rx < 0) return NULL_RECT;
      if (rx === 0 && ry === 0) return NULL_RECT;
      if (!(rx > 0) || !(ry > 0)) throw new Unsupported('an ellipse without its size');
      const els = ellipsePath(length(node, 'cx'), length(node, 'cy'), rx, ry);
      return pen ? strokeBounds(els, pen, matrix, join) : pathRect(els, matrix);
    }
    case 'line': {
      const els: SvgPathElement[] = [[0, length(node, 'x1'), length(node, 'y1')], [1, length(node, 'x2'), length(node, 'y2')]];
      return marked(els, pen ? strokeBounds(els, pen, matrix, join) : pathRect(els, matrix));
    }
    case 'polyline':
    case 'polygon': {
      // createPolyNode: none under two points; QPainterPath::addPolygon does not close it.
      const p = numbers(a.points ?? '');
      if (p.length < 4) return NULL_RECT;
      const els: SvgPathElement[] = [];
      for (let i = 0; i + 1 < p.length; i += 2) els.push([i === 0 ? 0 : 1, p[i], p[i + 1]]);
      return marked(els, pen ? strokeBounds(els, pen, matrix, join) : pathRect(els, matrix));
    }
    case 'path': {
      const els = pathData(a.d ?? '');
      if (!els.length) return NULL_RECT;
      return marked(els, pen ? strokeBounds(els, pen, matrix, join) : pathRect(els, matrix));
    }
    case 'image': {
      // QSvgImage: its rectangle. createImageNode makes no node without a width and a height above 0 (item L4t3,
      // measured against the desktop app), nor for a file it does not read (drawImage's).
      const w = length(node, 'width');
      const h = length(node, 'height');
      const href = (a.href ?? '').trim();
      if (!href || !(w > 0) || !(h > 0) || dataImage(href) === null) return NULL_RECT;
      return mapRect(matrix, [length(node, 'x'), length(node, 'y'), w, h]);
    }
    case 'text': {
      // An empty line (no characters, or only spaces): QTextLayout's own font, a line with no width (item L4t3).
      if (!paragraphsOf(node, style, drawing)[0].text) {
        return mapRect(matrix, [firstNumber(a.x), firstNumber(a.y) - EMPTY_LINE.ascent, 0, EMPTY_LINE.ascent + EMPTY_LINE.descent]);
      }
      // QSvgText::draw's bounding rectangle: the line from its ascent above the baseline to its descent below.
      const { laid, width, x0, y } = layText(node, style, drawing);
      let ascent = 0;
      let descent = 0;
      for (const { run } of laid) {
        const [a, d] = decorated ? painterMetrics(run) : boundsMetrics(run);
        ascent = Math.max(ascent, a);
        descent = Math.max(descent, d);
      }
      if (!laid.length) throw new Unsupported('an empty text');
      return mapRect(matrix, [x0, y - ascent / 64, width, (ascent + descent) / 64]);
    }
    case 'textArea': {
      const measure: AreaMeasure = { rects: [], clip: [0, 0], painter: decorated };
      drawTextArea(node, { ...style, visible: true }, IDENTITY, { ...drawing, shapes: [] }, measure);
      let r = NULL_RECT;
      for (const line of measure.rects) r = unite(r, line);
      // translated to the area's place, and cut at the clip's bottom
      r = [r[0] + firstNumber(a.x), r[1] + firstNumber(a.y), r[2], r[3]];
      if (measure.clip[1] > 0) r[3] = Math.min(r[1] + r[3], measure.clip[0] + measure.clip[1]) - r[1];
      return mapRect(matrix, r);
    }
    case 'use': {
      // QSvgUse::internalBounds: what it uses, moved by x and y, in its style (not in what it is in).
      const href = a.href ?? '';
      const target = href.startsWith('#') ? drawing.ids.get(href.slice(1)) : undefined;
      if (!target || !(STRUCTURE_NODES.has(target.name) || SHAPE_NODES.has(target.name)) || using.has(target) || using.size > 32) return NULL_RECT;
      if (drawing.chain.includes(target)) return NULL_RECT;
      using.add(target);
      try {
        return nodeBounds(target, style, multiply(matrix, [1, 0, 0, 1, length(node, 'x'), length(node, 'y')]), drawing, using, decorated);
      } finally {
        using.delete(target);
      }
    }
    default: {
      // a group, <defs>, <switch> (all its children), <symbol>, <marker>, <mask>, <pattern> (not in their viewport);
      // decorated, a symbol or a marker in its viewport (QSvgSymbolLike::decoratedInternalBounds)
      if (decorated && (node.name === 'symbol' || node.name === 'marker')) {
        const viewport = viewportOf(node, node.name === 'marker', drawing);
        return viewport ? symbolBounds(node, style, matrix, viewport, drawing, using) : NULL_RECT;
      }
      drawing.chain.push(node);
      try {
        return childrenBounds(node, style, matrix, drawing, using, decorated);
      } finally {
        drawing.chain.pop();
      }
    }
  }
}

/** The line of a QTextLayout with no characters (an empty <text>, one of only spaces, a textArea's empty paragraph):
 *  the layout's own font, QFont(), which is the application's on the Windows desktop (Segoe UI, 9 pt: 12 px at 96 dpi),
 *  with DirectWrite's ascent and descent, OS/2's Windows ones (2210 and 514 of 2048), hinted: rounded to the pixel
 *  (12.95 and 3.01). Measured against the desktop app (item L4t3): an empty text at y 100 ends at 103, and a
 *  textArea's empty paragraph is 16 high. Only these two numbers of the font are needed. */
const EMPTY_LINE = { ascent: 13, descent: 3 };

/** The font of the painter QSvgTinyDocument measures the bounds with (item L4t5): QFont(), on the Windows desktop
 *  Segoe UI at 9 points, which QSvgText::draw takes as 9 pixels. A text with no font-family is measured in it, and
 *  one with no font-size at 9 pixels. The app leve has Selawik for Segoe UI (the engine's font for the family, SIL
 *  OFL, with Segoe UI's advances and line metrics; Segoe UI itself cannot be shipped, decision of 2026-11-20). */
const BOUNDS_ROOT_STYLE: Style = { ...ROOT_STYLE, family: 'Segoe UI', size: 9 };

/** Where Selawik is not Segoe UI (item L4t5, measured against Segoe UI 5.x of Windows 11): the characters whose
 *  advance differs in its regular and bold. It has no italic (Segoe UI has its own), no semibold or semilight in the
 *  app leve, and no kerning (Segoe UI's is segoeKerning.ts, item L4t7); a character it has not is left as any other
 *  font's. */
const SELAWIK_UNLIKE = { regular: /[ľǎǟǡǣȧ]/, bold: /[öďȪȫȬȭ]/ };

/** Whether Selawik gives Segoe UI's advances for this run: only the weights of its files (400, and 700 for Segoe UI
 *  Bold; Qt would take Segoe UI's semibold, semilight or black for another), upright, without the characters above. */
function selawikAsSegoe(file: string, s: Style, text: string): boolean {
  if (!/(^|\/)selawik\//.test(file)) return true;
  if (s.italic || (s.weight !== 400 && !(s.weight === 700 && /selawkb\.ttf$/.test(file)))) return false;
  return !(/selawkb\.ttf$/.test(file) ? SELAWIK_UNLIKE.bold : SELAWIK_UNLIKE.regular).test(text);
}

/** Segoe UI's kerning (segoeKerning.ts, item L4t7), downloaded by loadLineBreaks; and each weight's pairs, by their
 *  two characters, in units of 2048 (Selawik's and Segoe UI's). */
let segoeKerning: typeof import('./segoeKerning.ts').SEGOE_KERNING | null = null;
const segoePairs = new Map<string, Map<string, number>>();

/** The pairs Segoe UI kerns where this file of Selawik stands for it; null for another file. */
function segoePairsOf(file: string): Map<string, number> | null {
  if (!/(^|\/)selawik\//.test(file)) return null;
  const weight = /selawkb\.ttf$/.test(file) ? 'bold' : /selawkl\.ttf$/.test(file) ? 'light' : 'regular';
  let pairs = segoePairs.get(weight);
  if (!pairs) {
    if (!segoeKerning) throw new Unsupported('Segoe UI before loadLineBreaks');
    const { lefts, rights, rows } = segoeKerning[weight];
    pairs = new Map();
    for (const [i, row] of rows.split(';').entries()) {
      for (const entry of row ? row.split(',') : []) {
        const [j, value] = entry.split(':');
        for (const a of lefts[i]) for (const b of rights[parseInt(j, 36)]) pairs.set(a + b, Number(value));
      }
    }
    segoePairs.set(weight, pairs);
  }
  return pairs;
}

/** Item L4t7: what Segoe UI's kerning adds after each glyph of `text` (units), as HarfBuzz kerns it in Segoe UI: the
 *  pair of a cluster's character and the next cluster's, a soft hyphen skipped (a default ignorable), after the last
 *  glyph of the first cluster. Measured: on 20000 random strings of each weight, each character where Segoe UI puts
 *  it. Selawik's runs are left to right. */
function segoeKerns(pairs: Map<string, number>, text: string, glyphs: { cluster: number }[]): number[] {
  const kerns = glyphs.map(() => 0);
  const starts = [...new Set(glyphs.map((g) => g.cluster))].filter((c) => text[c] !== '­');
  glyphs.forEach((g, i) => {
    if (i + 1 < glyphs.length && glyphs[i + 1].cluster === g.cluster) return;
    const at = starts.indexOf(g.cluster);
    if (at >= 0 && at + 1 < starts.length && starts[at + 1] > g.cluster) kerns[i] = pairs.get(text[g.cluster] + text[starts[at + 1]]) ?? 0;
  });
  return kerns;
}

/** A run's font's ascent and descent in 1/64 of a unit as QSvgNode::bounds lays a text out: in its own painter's
 *  font, without the PreferTypoLineMetrics of the desktop's (hb.ts's plainAscent; QFixed::fromReal). Measured against
 *  the desktop app: Edwin's Windows ascent and descent (1116 and 302 of 1000), where it draws the lines with 737 and
 *  263. */
function boundsMetrics(run: Run): [number, number] {
  const m = run.face.metrics;
  const ascent = m?.plainAscent ?? m?.ascent;
  const descent = m?.plainDescent ?? m?.descent;
  if (ascent === undefined || descent === undefined) throw new Unsupported('a font without its line metrics');
  const upem = run.face.font.info.upem;
  return [Math.trunc(((ascent * run.size) / upem) * 64), Math.trunc(((descent * run.size) / upem) * 64)];
}

/** The same on the desktop's own painter, as a layer's bounds are measured (item L4w8): the metrics it draws the
 *  lines with (PreferTypoLineMetrics), as drawTextArea has them. */
function painterMetrics(run: Run): [number, number] {
  const m = run.face.metrics;
  if (m?.ascent === undefined || m.descent === undefined) throw new Unsupported('a font without its line metrics');
  const upem = run.face.font.info.upem;
  return [Math.trunc(((m.ascent * run.size) / upem) * 64), Math.trunc(((m.descent * run.size) / upem) * 64)];
}

/** QSvgSymbolLike::decoratedInternalBounds: the children's internalBounds in the viewport (item L4w8). */
function symbolBounds(node: XmlNode, style: Style, matrix: Matrix, v: Viewport, drawing: Drawing, using: Set<XmlNode>): QRect {
  drawing.chain.push(node);
  try {
    return childrenBounds(node, style, multiply(matrix, viewportMatrix(v)), drawing, using);
  } finally {
    drawing.chain.pop();
  }
}

/** QSvgMarker::markersBoundsForNode (item L4w8): each marker's decoratedInternalBounds at its place, its viewport
 *  scaled by the pen's width (markerUnits="strokeWidth"), measured with the shape's style on the painter (the
 *  marker's own is not applied there: its children take the shape's pen), each one's rectangle mapped. */
function markersBounds(node: XmlNode, els: SvgPathElement[], style: Style, matrix: Matrix, drawing: Drawing): QRect {
  let bounds = NULL_RECT;
  for (const mark of markersOf(node, els)) {
    const marker = drawing.ids.get(mark.id);
    if (!marker || marker.name !== 'marker' || drawing.markers?.has(marker) || !Number.isFinite(mark.angle)) continue;
    const viewport = viewportOf(marker, true, drawing);
    if (!viewport) continue;
    if (viewport.strokeUnits) {
      viewport.rect[2] *= style.strokeWidth;
      viewport.rect[3] *= style.strokeWidth;
    }
    const inner = { ...drawing, markers: new Set([...(drawing.markers ?? []), marker]) };
    bounds = unite(bounds, mapRect(multiply(matrix, markMatrix(marker, mark)), symbolBounds(marker, style, IDENTITY, viewport, inner, new Set())));
  }
  return bounds;
}

/** QPainterPath::boundingRect of the path mapped by `m`: its points and each curve's extremes. */
function pathRect(els: SvgPathElement[], m: Matrix): QRect {
  const [x0, y0, x1, y1] = pathBounds(mapElements(els, m));
  return x0 <= x1 ? [x0, y0, x1 - x0, y1 - y0] : NULL_RECT;
}

/** QSvgNode::boundsOnStroke in its simple mode: QPainterPathStroker's outline of the path at `width` (QStroker's square
 *  caps at a subpath's open ends, its flat joins), mapped by `m`, and the box around it. Each line's ends and each curve
 *  (at 64 places along it) moved half the width to each side, and the caps' corners. */
function strokeBounds(els: SvgPathElement[], width: number, m: Matrix, pen?: Pick<Style, 'join' | 'miterLimit'>): QRect {
  const half = width / 2;
  const out: number[] = [];
  const add = (x: number, y: number) => out.push(...mapPoint(m, x, y));
  // IncludeMiterLimit (item L4w8): the pen's join on the outer side where two segments meet (QStroker::joinPoints:
  // SvgMiterJoin's point within the limit, a round join's arc; a bevel adds nothing past the segments' ends).
  const joinAt = (x: number, y: number, [ax, ay]: [number, number], [bx, by]: [number, number]) => {
    if (!pen || pen.join === 'bevel') return;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (!(la > 0 && lb > 0)) return;
    const cross = (ax / la) * (by / lb) - (ay / la) * (bx / lb);
    if (Math.abs(cross) < 1e-12) return;
    const s = cross > 0 ? -1 : 1;
    const n1: [number, number] = [(-ay / la) * s, (ax / la) * s];
    const n2: [number, number] = [(-by / lb) * s, (bx / lb) * s];
    if (pen.join === 'miter') {
      const bxs = n1[0] + n2[0];
      const bys = n1[1] + n2[1];
      const lbis = Math.hypot(bxs, bys);
      if (!(lbis > 0)) return;
      const dist = half / (lbis / 2);
      if (dist <= half * pen.miterLimit) add(x + (bxs / lbis) * dist, y + (bys / lbis) * dist);
      return;
    }
    const a0 = Math.atan2(n1[1], n1[0]);
    let sweep = Math.atan2(n2[1], n2[0]) - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    for (let k = 0; k <= 64; k += 1) add(x + Math.cos(a0 + (sweep * k) / 64) * half, y + Math.sin(a0 + (sweep * k) / 64) * half);
  };
  const sides = (x: number, y: number, tx: number, ty: number) => {
    const len = Math.hypot(tx, ty);
    if (!(len > 0)) return;
    const nx = (-ty / len) * half;
    const ny = (tx / len) * half;
    add(x + nx, y + ny);
    add(x - nx, y - ny);
  };
  for (let i = 0; i < els.length; ) {
    const sx = els[i][1];
    const sy = els[i][2];
    i += 1;
    let px = sx;
    let py = sy;
    // the first and last directions drawn, for the caps
    let first: [number, number] | null = null;
    let last: [number, number] | null = null;
    while (i < els.length && els[i][0] !== 0) {
      if (els[i][0] === 2) {
        const [, x1, y1] = els[i];
        const [, x2, y2] = els[i + 1];
        const [, x3, y3] = els[i + 2];
        i += 3;
        if (px === x1 && x1 === x2 && x2 === x3 && py === y1 && y1 === y2 && y2 === y3) continue;
        for (let k = 0; k <= 64; k += 1) {
          const t = k / 64;
          const u = 1 - t;
          const x = u * u * u * px + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
          const y = u * u * u * py + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
          let dx = 3 * (u * u * (x1 - px) + 2 * u * t * (x2 - x1) + t * t * (x3 - x2));
          let dy = 3 * (u * u * (y1 - py) + 2 * u * t * (y2 - y1) + t * t * (y3 - y2));
          // (where a control point is on the end, the direction is the next control point's)
          if (dx === 0 && dy === 0) {
            dx = k === 0 ? (x2 !== px || y2 !== py ? x2 - px : x3 - px) : x3 - (x2 !== x3 || y2 !== y3 ? x2 : x1);
            dy = k === 0 ? (x2 !== px || y2 !== py ? y2 - py : y3 - py) : y3 - (x2 !== x3 || y2 !== y3 ? y2 : y1);
          }
          sides(x, y, dx, dy);
          if (k === 0 && last) joinAt(px, py, last, [dx, dy]);
          if (k === 0 && !first) first = [dx, dy];
          if (k === 64) last = [dx, dy];
        }
        px = x3;
        py = y3;
      } else {
        const [, x, y] = els[i];
        i += 1;
        if (x === px && y === py) continue;
        sides(px, py, x - px, y - py);
        sides(x, y, x - px, y - py);
        if (last) joinAt(px, py, last, [x - px, y - py]);
        first ??= [x - px, y - py];
        last = [x - px, y - py];
        px = x;
        py = y;
      }
    }
    // QStroker: a subpath that ends where it starts is closed; the ends of an open one get square caps.
    if (first && last && px === sx && py === sy) joinAt(sx, sy, last, first);
    if (first && last && !(px === sx && py === sy)) {
      const cap = (x: number, y: number, [tx, ty]: [number, number], sign: number) => {
        const len = Math.hypot(tx, ty);
        sides(x + ((sign * tx) / len) * half, y + ((sign * ty) / len) * half, tx, ty);
      };
      cap(sx, sy, first, -1);
      cap(px, py, last, 1);
    }
  }
  return pointsRect(out);
}

// --- Gradients, as QSvgHandler reads them and QPdfEngine paints them (item L4u)

const FLT_EPSILON = 1.1920929e-7;

/** QSvgHandler's convertToNumber: a percentage is a fraction, a unit is dropped, what does not read is 0. */
function fractionOf(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(%?)/.exec(value);
  if (!m) return 0;
  return m[2] ? Number(m[1]) / 100 : Number(m[1]);
}

/** The gradient a shape is painted with: its own coordinates, units and spread; the stops and the transform of the
 *  first gradient with them along its href. */
function gradientOf(node: XmlNode, elements: SvgPathElement[], ids: Map<string, XmlNode>): SvgGradient | null {
  const a = node.attrs;
  const radial = node.name === 'radialGradient';
  let coords: number[];
  if (radial) {
    const cx = fractionOf(a.cx, 0.5);
    const cy = fractionOf(a.cy, 0.5);
    const r = fractionOf(a.r, 0.5);
    // QSvgHandler makes no gradient of it: what the shape then gets is not known here.
    if (!(r > 0)) throw new Unsupported('radius');
    coords = [fractionOf(a.fx, cx), fractionOf(a.fy, cy), cx, cy, r];
  } else {
    coords = [fractionOf(a.x1, 0), fractionOf(a.y1, 0), fractionOf(a.x2, 1), fractionOf(a.y2, 0)];
  }
  let stopNodes: XmlNode[] = [];
  let transform: string | undefined;
  for (let at: XmlNode | undefined = node, depth = 0; at && depth < 32; depth += 1) {
    if (at.name !== 'linearGradient' && at.name !== 'radialGradient') break;
    if (!stopNodes.length) stopNodes = at.children.filter((child) => child.name === 'stop');
    transform ??= at.attrs.gradientTransform;
    if (stopNodes.length && transform !== undefined) break;
    const href: string = at.attrs.href ?? '';
    at = href.startsWith('#') ? ids.get(href.slice(1)) : undefined;
  }
  // QSvgHandler's parseStopNode: offsets clamped and made increasing.
  const stops: [number, string, number][] = [];
  for (const stop of stopNodes) {
    const props = propertiesOf(stop);
    const c = colorOf(props.get('stop-color') || '#000000', null);
    if (!c || c === 'currentColor') throw new Unsupported('stop-color');
    let alpha = Math.round(c.a * 255);
    const opacity = props.get('stop-opacity');
    if (opacity !== undefined && opacity !== '') {
      const o = Number(opacity);
      alpha = Math.round((Number.isFinite(o) ? Math.min(1, Math.max(0, o)) : 1) * 65535) >> 8;
    }
    let offset = Math.min(1, Math.max(0, fractionOf(props.get('offset'), 0)));
    const last = stops[stops.length - 1];
    if (last && offset <= last[0]) offset = last[0] + FLT_EPSILON;
    if (offset > 1) {
      if (stops.length === 1 || stops[stops.length - 2][0] < 1 - FLT_EPSILON) last[0] = 1 - FLT_EPSILON;
      offset = 1;
    }
    const h = (n: number) => n.toString(16).padStart(2, '0');
    const entry: [number, string, number] = [offset, `#${h(c.r)}${h(c.g)}${h(c.b)}`, alpha];
    // QGradient::setColorAt: a stop at the same place is replaced.
    if (last && last[0] === offset) stops[stops.length - 1] = entry;
    else stops.push(entry);
  }
  const spreadValue = a.spreadMethod?.trim();
  const spread = spreadValue === 'reflect' || spreadValue === 'repeat' ? spreadValue : 'pad';
  let matrix: Matrix;
  if (!a.gradientUnits || a.gradientUnits.trim() === 'objectBoundingBox') {
    // QPainter's stretchGradientToUserSpace over QPainterPath::boundingRect.
    const [x0, y0, x1, y1] = pathBounds(elements);
    matrix = [x1 - x0, 0, 0, y1 - y0, x0, y0];
  } else {
    matrix = transformOf(transform);
  }
  return { radial, coords, stops, spread, matrix };
}

/** QPainterPath::boundingRect: the points, and each curve's extremes. */
function pathBounds(elements: SvgPathElement[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  let px = 0;
  let py = 0;
  for (let i = 0; i < elements.length; i += 1) {
    const [type, x, y] = elements[i];
    if (type === 2) {
      const [, bx, by] = elements[i + 1];
      const [, ex, ey] = elements[i + 2];
      for (const t of [...cubicExtremes(px, x, bx, ex), ...cubicExtremes(py, y, by, ey)]) {
        const u = 1 - t;
        add(u * u * u * px + 3 * u * u * t * x + 3 * u * t * t * bx + t * t * t * ex, u * u * u * py + 3 * u * u * t * y + 3 * u * t * t * by + t * t * t * ey);
      }
      add(ex, ey);
      px = ex;
      py = ey;
      i += 2;
    } else {
      add(x, y);
      px = x;
      py = y;
    }
  }
  return [x0, y0, x1, y1];
}

/** Where a cubic's coordinate turns, within (0, 1). */
function cubicExtremes(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  const roots: number[] = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) roots.push(-c / b);
  } else {
    const d = b * b - 4 * a * c;
    if (d >= 0) roots.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a));
  }
  return roots.filter((t) => t > 0 && t < 1);
}

// --- Paths, as QPainterPath builds them

/** QPainterPath::addRect: the four corners and back to the first. */
function rectPath(x: number, y: number, w: number, h: number): SvgPathElement[] {
  return [[0, x, y], [1, x + w, y], [1, x + w, y + h], [1, x, y + h], [1, x, y]];
}

/** QPainterPath's quarter of an ellipse: one curve (qt_curves_for_arc with Qt's constant). */
const KAPPA = 0.5522847498;

/** QPainterPath::addEllipse: from the right, down first (y down), in four curves. */
function ellipsePath(cx: number, cy: number, rx: number, ry: number): SvgPathElement[] {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    [0, cx + rx, cy],
    [2, cx + rx, cy + ky], [2, cx + kx, cy + ry], [2, cx, cy + ry],
    [2, cx - kx, cy + ry], [2, cx - rx, cy + ky], [2, cx - rx, cy],
    [2, cx - rx, cy - ky], [2, cx - kx, cy - ry], [2, cx, cy - ry],
    [2, cx + kx, cy - ry], [2, cx + rx, cy - ky], [2, cx + rx, cy],
  ];
}

/** QPainterPath::addRoundedRect: from the top left corner's left end, clockwise, each corner a quarter ellipse. */
function roundedRect(x: number, y: number, w: number, h: number, rx: number, ry: number): SvgPathElement[] {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  const r = x + w;
  const b = y + h;
  return [
    [0, x, y + ry],
    [2, x, y + ry - ky], [2, x + rx - kx, y], [2, x + rx, y],
    [1, r - rx, y],
    [2, r - rx + kx, y], [2, r, y + ry - ky], [2, r, y + ry],
    [1, r, b - ry],
    [2, r, b - ry + ky], [2, r - rx + kx, b], [2, r - rx, b],
    [1, x + rx, b],
    [2, x + rx - kx, b], [2, x, b - ry + ky], [2, x, b - ry],
    [1, x, y + ry],
  ];
}

/** QSvgHandler's parsePathDataFast: the path's commands as a QPainterPath; at an error, what came before it. */
function pathData(d: string): SvgPathElement[] {
  const out: SvgPathElement[] = [];
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? [];
  let i = 0;
  let x = 0;
  let y = 0;
  let x0 = 0;
  let y0 = 0;
  // The last curve's second control point, for S and T (Qt's ctrlPt), and the last command.
  let cx = 0;
  let cy = 0;
  let last = '';
  // QPainterPath: a line or curve after a close starts a new subpath where the close went.
  let needMove = true;
  const moveTo = (px: number, py: number) => {
    if (out.length && out[out.length - 1][0] === 0) out.pop();
    out.push([0, px, py]);
    x0 = px;
    y0 = py;
    needMove = false;
  };
  const ensure = () => {
    if (needMove) moveTo(x, y);
  };
  const lineTo = (px: number, py: number) => {
    ensure();
    out.push([1, px, py]);
  };
  const cubicTo = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => {
    ensure();
    out.push([2, ax, ay], [2, bx, by], [2, px, py]);
  };
  const isNumber = (t: string | undefined) => t !== undefined && !/^[A-Za-z]$/.test(t);
  let command = '';
  while (i < tokens.length) {
    if (!isNumber(tokens[i])) command = tokens[i++];
    else if (!command) break;
    const rel = command === command.toLowerCase();
    const c = command.toUpperCase();
    if (c === 'Z') {
      if (!needMove && (x !== x0 || y !== y0)) out.push([1, x0, y0]);
      x = x0;
      y = y0;
      needMove = true;
      last = 'Z';
      // Numbers right after a close are an error.
      command = '';
      continue;
    }
    const take = (n: number): number[] | null => {
      if (tokens.length - i < n) return null;
      const v = tokens.slice(i, i + n);
      if (!v.every(isNumber)) return null;
      i += n;
      return v.map(Number);
    };
    let v: number[] | null;
    if (c === 'A') {
      // rx ry rotation large-arc sweep x y; the flags may be written without separators ("a1 1 0 00 1 1").
      v = take(3);
      if (!v) break;
      const flags: number[] = [];
      while (flags.length < 2 && i < tokens.length && isNumber(tokens[i])) {
        const t = tokens[i];
        if (/^[01]/.test(t) && !/^[01]\./.test(t) && t.length > 1 && !/[eE]/.test(t)) {
          flags.push(Number(t[0]));
          tokens[i] = t.slice(1);
        } else {
          flags.push(Number(t));
          i += 1;
        }
      }
      const end = take(2);
      if (flags.length < 2 || !end) break;
      const ex = rel ? x + end[0] : end[0];
      const ey = rel ? y + end[1] : end[1];
      ensure();
      arc(out, v[0], v[1], v[2], flags[0], flags[1], ex, ey, x, y);
      x = ex;
      y = ey;
      cx = x;
      cy = y;
      last = 'A';
      continue;
    }
    const counts: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 };
    v = take(counts[c] ?? 0);
    if (!v || counts[c] === undefined) break;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    // After a close, from where it went.
    if (c !== 'M') ensure();
    switch (c) {
      case 'M':
        x = v[0] + ox;
        y = v[1] + oy;
        moveTo(x, y);
        // Pairs after a move are lines.
        command = rel ? 'l' : 'L';
        cx = x;
        cy = y;
        last = 'M';
        continue;
      case 'L':
        x = v[0] + ox;
        y = v[1] + oy;
        lineTo(x, y);
        break;
      case 'H':
        x = v[0] + ox;
        lineTo(x, y);
        break;
      case 'V':
        y = v[0] + oy;
        lineTo(x, y);
        break;
      case 'C':
        cubicTo(v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy, v[4] + ox, v[5] + oy);
        cx = v[2] + ox;
        cy = v[3] + oy;
        x = v[4] + ox;
        y = v[5] + oy;
        last = 'C';
        continue;
      case 'S': {
        const [ax, ay] = last === 'C' || last === 'S' ? [2 * x - cx, 2 * y - cy] : [x, y];
        cubicTo(ax, ay, v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy);
        cx = v[0] + ox;
        cy = v[1] + oy;
        x = v[2] + ox;
        y = v[3] + oy;
        last = 'S';
        continue;
      }
      case 'Q':
      case 'T': {
        const [qx, qy] = c === 'Q' ? [v[0] + ox, v[1] + oy] : last === 'Q' || last === 'T' ? [2 * x - cx, 2 * y - cy] : [x, y];
        const ex = (c === 'Q' ? v[2] : v[0]) + ox;
        const ey = (c === 'Q' ? v[3] : v[1]) + oy;
        // QPainterPath::quadTo, as a cubic.
        cubicTo(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
        cx = qx;
        cy = qy;
        x = ex;
        y = ey;
        last = c;
        continue;
      }
    }
    cx = x;
    cy = y;
    last = c;
  }
  // A path that is only a move draws nothing.
  while (out.length && out[out.length - 1][0] === 0) out.pop();
  return out;
}

/** QSvgHandler's pathArc and pathArcSegment (from XSVG): an arc as curves of at most a quarter turn each. */
function arc(out: SvgPathElement[], rx: number, ry: number, rotation: number, large: number, sweep: number, x: number, y: number, curx: number, cury: number): void {
  if (!rx || !ry) return;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const sinTh = Math.sin((rotation * Math.PI) / 180);
  const cosTh = Math.cos((rotation * Math.PI) / 180);
  const dx = (curx - x) / 2;
  const dy = (cury - y) / 2;
  const dx1 = cosTh * dx + sinTh * dy;
  const dy1 = -sinTh * dx + cosTh * dy;
  const check = (dx1 * dx1) / (rx * rx) + (dy1 * dy1) / (ry * ry);
  if (check > 1) {
    rx *= Math.sqrt(check);
    ry *= Math.sqrt(check);
  }
  const a00 = cosTh / rx;
  const a01 = sinTh / rx;
  const a10 = -sinTh / ry;
  const a11 = cosTh / ry;
  const x0 = a00 * curx + a01 * cury;
  const y0 = a10 * curx + a11 * cury;
  const x1 = a00 * x + a01 * y;
  const y1 = a10 * x + a11 * y;
  const d = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
  if (!d) return;
  let sfactor = Math.sqrt(Math.max(0, 1 / d - 0.25));
  if (sweep === large) sfactor = -sfactor;
  const xc = 0.5 * (x0 + x1) - sfactor * (y1 - y0);
  const yc = 0.5 * (y0 + y1) + sfactor * (x1 - x0);
  const th0 = Math.atan2(y0 - yc, x0 - xc);
  const th1 = Math.atan2(y1 - yc, x1 - xc);
  let thArc = th1 - th0;
  if (thArc < 0 && sweep) thArc += 2 * Math.PI;
  else if (thArc > 0 && !sweep) thArc -= 2 * Math.PI;
  const segments = Math.ceil(Math.abs(thArc / (Math.PI * 0.5 + 0.001)));
  const b00 = cosTh * rx;
  const b01 = -sinTh * ry;
  const b10 = sinTh * rx;
  const b11 = cosTh * ry;
  for (let i = 0; i < segments; i += 1) {
    const s0 = th0 + (i * thArc) / segments;
    const s1 = th0 + ((i + 1) * thArc) / segments;
    const half = 0.5 * (s1 - s0);
    const t = ((8 / 3) * Math.sin(half * 0.5) * Math.sin(half * 0.5)) / Math.sin(half);
    const p1x = xc + Math.cos(s0) - t * Math.sin(s0);
    const p1y = yc + Math.sin(s0) + t * Math.cos(s0);
    const p3x = xc + Math.cos(s1);
    const p3y = yc + Math.sin(s1);
    const p2x = p3x + t * Math.sin(s1);
    const p2y = p3y - t * Math.cos(s1);
    out.push(
      [2, b00 * p1x + b01 * p1y, b10 * p1x + b11 * p1y],
      [2, b00 * p2x + b01 * p2y, b10 * p2x + b11 * p2y],
      [2, b00 * p3x + b01 * p3y, b10 * p3x + b11 * p3y],
    );
  }
}
