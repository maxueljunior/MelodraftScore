// An SVG image's layer (item L4w of docs/LEVE.md): what the desktop app draws into an image of its own at the page's
// resolution (1200 dpi, QSvgNode::draw) and then paints, an element with a mask or a filter or a group with an
// opacity. svgImage.ts finds them; here, the image's rectangle in the page's pixels as Qt makes it, and the file the
// browser draws in it, for the PDF (pdf.ts) and the SVG (svg.ts). Small, apart from svgImage.ts, which only an export
// of a page with an SVG image downloads. Also a pattern's tile at the drawing's resolution, for the screen, the PNG
// and the video (tiledAt, which draw.ts downloads only for an SVG image with a pattern).
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.
import { multiply, type Matrix } from './draw.ts';
import type { SvgLayer, SvgPattern } from './svgImage.ts';

/** QImageIOHandler::allocateImage's limit (QImageReader::allocationLimit, 256 MB): a bigger image is not drawn. */
const IMAGE_LIMIT = 256 * 1024 * 1024;

/** qRound. */
const qRound = (v: number) => (v >= 0 ? Math.floor(v + 0.5) : Math.ceil(v - 0.5));

/** A layer's image rectangle in pixels (x, y, width, height), from `m`, its user space to the page's pixels at the
 *  desktop's 1200 dpi; null where Qt draws no image (empty, or too big to allocate). */
export function layerRect(layer: SvgLayer, m: Matrix): [number, number, number, number] | null {
  const [x0, y0, x1, y1] = layer.bounds;
  if (!(x1 >= x0 && y1 >= y0)) return null;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    xs.push(m[0] * x + m[2] * y + m[4]);
    ys.push(m[1] * x + m[3] * y + m[5]);
  }
  let l = Math.min(...xs);
  let t = Math.min(...ys);
  let r = Math.max(...xs);
  let b = Math.max(...ys);
  if (layer.kind === 'group') {
    // QSvgNode::draw: "adding safety border needed because of the antialiazing effects", in whole pixels.
    const dx = Math.trunc((r - l) * 0.1);
    const dy = Math.trunc((b - t) * 0.1);
    l -= dx;
    r += dx;
    t -= dy;
    b += dy;
  }
  let rect: [number, number, number, number];
  if (layer.kind === 'filter') {
    // QRectF::toRect.
    const x = qRound(l);
    const y = qRound(t);
    rect = [x, y, qRound(r - l + (l - x) / 2), qRound(b - t + (t - y) / 2)];
  } else {
    // QRectF::toAlignedRect.
    const x = Math.floor(l);
    const y = Math.floor(t);
    rect = [x, y, Math.ceil(r) - x, Math.ceil(b) - y];
  }
  if (!(rect[2] > 0 && rect[3] > 0) || rect[2] * rect[3] * 4 > IMAGE_LIMIT) return null;
  return rect;
}

/** QSvgPattern's tile (patternImage) and the brush's transform (calculateAppliedTransform), from `t`, the painter's
 *  transform where the brush is made (the element's parent's, to the device's pixels): the tile's size in pixels, the
 *  content's matrix in the tile, and the tile's pixels to the element's user space. Null where Qt draws no tile. */
export function patternTile(p: SvgPattern, t: Matrix): { w: number; h: number; content: Matrix; applied: Matrix } | null {
  const [t11, t22] = [t[0], t[3]];
  const T = p.transform;
  const w = Math.ceil(p.rect[2] * t11 * T[0]);
  const h = Math.ceil(p.rect[3] * t22 * T[3]);
  if (!(w > 0 && h > 0) || w * h * 4 > IMAGE_LIMIT) return null;
  let content: Matrix;
  if (p.viewBox) {
    // QPainter::setWindow(m_viewBox.toRect()).
    const [vx, vy, vw, vh] = p.viewBox;
    const x = Math.round(vx);
    const y = Math.round(vy);
    const ww = Math.round(vw + (vx - x) / 2);
    const wh = Math.round(vh + (vy - y) / 2);
    content = [w / ww, 0, 0, h / wh, (-x * w) / ww, (-y * h) / wh];
  } else if (p.bounds) {
    const [bx, by, bw, bh] = p.bounds;
    const xs = [bx, bx + bw].flatMap((x) => [by, by + bh].map((y) => t[0] * x + t[2] * y + t[4]));
    const ys = [bx, bx + bw].flatMap((x) => [by, by + bh].map((y) => t[1] * x + t[3] * y + t[5]));
    content = [T[0] * (Math.max(...xs) - Math.min(...xs)), 0, 0, T[3] * (Math.max(...ys) - Math.min(...ys)), 0, 0];
  } else content = [T[0] * t11, 0, 0, T[3] * t22, 0, 0];
  if (!content.every(Number.isFinite)) return null;
  // QSvgPattern::calculateAppliedTransform, as QTransform's operations: each one before what comes after it.
  const finite = (v: number) => (Number.isFinite(v) ? v : 1);
  let applied: Matrix = [finite(1 / t11), 0, 0, finite(1 / t22), 0, 0];
  applied = multiply(applied, [(p.rect[2] * t11 * T[0]) / w, 0, 0, (p.rect[3] * t22 * T[3]) / h, 0, 0]);
  applied = multiply(applied, [1, 0, 0, 1, p.translation[0] * t11, p.translation[1] * t22]);
  applied = multiply(multiply(T, [1 / T[0], 0, 0, 1 / T[3], 0, 0]), applied);
  return { w, h, content, applied };
}

/** A pattern's tile in an SVG image for the browser (svgImage.ts's drawnAsQt, item L4w3): the desktop makes it at
 *  the resolution of the drawing (QSvgPattern::patternImage with the painter's transform), so the file is written
 *  for the PDF's 1200 dpi and the page writes the tile again for the resolution it draws at (draw.ts's loadImages,
 *  tiledAt). `head` is the text written for 1200 dpi; `m` the pattern's space to the image's pixels at 360 dpi
 *  (draw.ts's pmSize); `pattern` what patternTile reads. */
export interface PatternTileAt {
  head: string;
  id: string;
  m: Matrix;
  pattern: Pick<SvgPattern, 'rect' | 'translation' | 'transform' | 'viewBox' | 'bounds'>;
}

/** The <pattern>'s attributes and its content's group, from its id to the group's tag: the tile `tile` (none draws
 *  nothing: SVG's pattern of width 0). */
export function patternHead(id: string, tile: ReturnType<typeof patternTile>): string {
  if (!tile) return `id="${id}" width="0" height="0"><g>`;
  const n = (v: number) => String(Math.round(v * 1e6) / 1e6);
  const matrix = (m: Matrix) => `matrix(${m.map(n).join(' ')})`;
  return `id="${id}" patternUnits="userSpaceOnUse" x="0" y="0" width="${tile.w}" height="${tile.h}" patternTransform="${matrix(tile.applied)}"><g transform="${matrix(tile.content)}">`;
}

/** The file with each pattern's tile made for `linear`, the drawing's pixels per pixel of the image at 360 dpi
 *  (the painter's transform without its translation). */
export function tiledAt(text: string, tiles: PatternTileAt[], linear: Matrix): string {
  for (const t of tiles) {
    const at = text.indexOf(t.head);
    if (at < 0) continue;
    const head = patternHead(t.id, patternTile(t.pattern as SvgPattern, multiply(linear, t.m)));
    text = text.slice(0, at) + head + text.slice(at + t.head.length);
  }
  return text;
}

/** The file the browser draws for a layer's image: `rect` of the page's pixels, `m` the layer's space to them. */
export function layerFile(layer: SvgLayer, m: Matrix, rect: [number, number, number, number]): string {
  const [x, y, w, h] = rect;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none">` +
    `<g transform="matrix(${m.join(' ')})">${layer.svg}</g></svg>`
  );
}
