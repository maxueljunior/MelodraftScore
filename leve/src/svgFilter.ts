// An SVG image's filter on the screen, the PNG and the video as the desktop draws it (item L4w4 of docs/LEVE.md). Qt
// (QSvgNode::draw, QSvgFilterContainer::applyFilter, qsvgfilter.cpp of Qt 6.10) draws the element into an image of
// whole pixels of the drawing (the filter's region, QRectF::toRect), runs each primitive on those pixels and paints
// the result at its whole pixels: feOffset moves by whole pixels (the offset cut to whole units, then each end
// rounded), feGaussianBlur is three box blurs of d pixels on the pixels moved by whole pixels, and each result is
// cleared outside the region. The browser blurs with a Gaussian and draws the filtered element resampled, so the
// page does it here: the engine worker (svgImage.ts's drawnAsQt) marks each element with a filter Qt applies and
// describes it (FilterAt); loadImages (draw.ts) has the browser draw the element alone at the drawing's pixels, runs
// Qt's primitives on them, and puts the result in the file as an image on whole pixels. Item L4w5 added the other
// primitives Qt has (feColorMatrix, feComposite, feFlood and feBlend, with their quirks: feBlend's multiply and screen
// on 0 to 255, a hueRotate in floats, a flood with no colour transparent), a primitive's own subregion and
// primitiveUnits="objectBoundingBox". Item L4w6 added the mask after a filter, a turned or flipped drawing, the
// filtered element drawn through a <use> or with markers, patterns or a textArea inside, and a flood of currentColor.
// Downloaded only for an SVG image with such a filter.
import { multiply, type Matrix } from './draw.ts';

type Rect = [number, number, number, number];

/** A primitive's subregion as QSvgHandler's parseFilterBounds reads it: x, y, width and height, and how each is
 *  resolved (0: the filter region's, its unit unknown; 1: in user space; 2: a fraction of the element's bounds). */
export interface SubRegion {
  v: Rect;
  u: [number, number, number, number];
}

export type FilterPrimitive = { in: string; result: string; sub?: SubRegion } & (
  | { type: 'offset'; dx: number; dy: number }
  | { type: 'blur'; sx: number; sy: number }
  | { type: 'merge'; inputs: string[] }
  /** values: the numbers read (up to 20), or null without any (the identity, and data[0] = 1). */
  | { type: 'matrix'; kind: 'matrix' | 'saturate' | 'hueRotate' | 'luminanceToAlpha'; values: number[] | null }
  | { type: 'composite'; in2: string; op: 'over' | 'in' | 'out' | 'atop' | 'xor' | 'lighter' | 'arithmetic'; k: Rect }
  /** The colour as QColor::rgba() gives it (not premultiplied). */
  | { type: 'flood'; color: [number, number, number, number] }
  | { type: 'blend'; in2: string; mode: 'normal' | 'multiply' | 'screen' | 'darken' | 'lighten' }
);

/** An element with a filter in an SVG image, for the page to draw as Qt (made by svgImage.ts's drawnAsQt). */
export interface FilterAt {
  /** The comments around the element in the file: <!--id--> and <!--/id-->. */
  id: string;
  /** The element alone without its filter, in its user space (as SvgLayer's svg). */
  svg: string;
  /** The filter's region in that space (x0, y0, x1, y1). */
  region: [number, number, number, number];
  /** The element's bounds in that space (Qt's internalBounds), for a subregion or primitiveUnits="objectBoundingBox". */
  bounds?: Rect;
  /** primitiveUnits="objectBoundingBox". */
  boxUnits?: boolean;
  /** That space to the image's pixels at 360 dpi (draw.ts's pmSize), and the space of the element's parent to them. */
  m: Matrix;
  parent: Matrix;
  /** The element's own opacity (the painter's, but for those of the groups around it, which the browser applies). */
  opacity: number;
  primitives: FilterPrimitive[];
  /** The element's mask, which Qt applies to the filter's result (item L4w6). */
  mask?: FilterMask;
  /** A <use> the page does not draw refers to the element: it stays in the file, in a <defs> (item L4w6). */
  keep?: boolean;
}

/** A mask as QSvgHandler's createMaskNode reads it (item L4w6). */
export interface FilterMask {
  /** Its content with the style of the mask and those around it (applyStyleRecursive), not their transforms. */
  svg: string;
  /** Its rectangle (x, y, width, height), and which of them are fractions of the element's bounds. */
  v: Rect;
  box: [boolean, boolean, boolean, boolean];
  /** maskContentUnits="objectBoundingBox". */
  content: boolean;
}

/** A QImage of Format_ARGB32_Premultiplied, as premultiplied RGBA, at (x, y) of the drawing's pixels. */
export interface Pixels {
  x: number;
  y: number;
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/** QImageIOHandler::allocateImage's limit (256 MB): Qt draws no bigger image. */
const IMAGE_LIMIT = 256 * 1024 * 1024;

/** qRound (x86: a half rounds up). */
const qRound = (v: number) => Math.floor(v + 0.5);

/** QRectF::toRect of (l, t)–(r, b). */
function toRect(l: number, t: number, r: number, b: number): [number, number, number, number] {
  const x = qRound(l);
  const y = qRound(t);
  return [x, y, qRound(r - l + (l - x) / 2), qRound(b - t + (t - y) / 2)];
}

/** A rectangle's corners (l, t, r, b) mapped by `m`, in order. */
function corners(m: Matrix, [x0, y0, x1, y1]: Rect): [number, number][] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
}

/** Whether `m` turns or shears (item L4w6): Qt's TxRotate and TxShear. */
const turns = (m: Matrix) => m[1] !== 0 || m[2] !== 0;

/** QTransform::mapRect: the bounds of the mapped rectangle, (l, t, r, b). */
function mapRect(m: Matrix, r: Rect): Rect {
  if (!turns(m)) {
    const xs = [m[0] * r[0] + m[4], m[0] * r[2] + m[4]];
    const ys = [m[3] * r[1] + m[5], m[3] * r[3] + m[5]];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const ps = corners(m, r);
  const xs = ps.map((p) => p[0]);
  const ys = ps.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** The part of the pixel at (x, y) inside the convex polygon `poly`: the polygon clipped to the pixel, its area. */
function coverage(poly: [number, number][], x: number, y: number): number {
  let pts = poly;
  const clip = (inside: (p: [number, number]) => boolean, cut: (a: [number, number], b: [number, number]) => [number, number]) => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (inside(a)) {
        out.push(a);
        if (!inside(b)) out.push(cut(a, b));
      } else if (inside(b)) out.push(cut(a, b));
    }
    pts = out;
  };
  const atX = (v: number) => (a: [number, number], b: [number, number]): [number, number] => [v, a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0])];
  const atY = (v: number) => (a: [number, number], b: [number, number]): [number, number] => [a[0] + ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]), v];
  clip((p) => p[0] >= x, atX(x));
  if (pts.length) clip((p) => p[0] <= x + 1, atX(x + 1));
  if (pts.length) clip((p) => p[1] >= y, atY(y));
  if (pts.length) clip((p) => p[1] <= y + 1, atY(y + 1));
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.min(1, Math.abs(area) / 2);
}

function blank([x, y, w, h]: [number, number, number, number]): Pixels | null {
  if (!(w > 0 && h > 0) || w * h * 4 > IMAGE_LIMIT) return null;
  return { x, y, w, h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Qt's BYTE_MUL of one channel (and qPremultiply's, and INTERPOLATE_PIXEL_255's of a sum): qt_div_255. */
function byteMul(c: number, a: number): number {
  return div255(c * a);
}
const div255 = (t: number) => (t + (t >> 8) + 0x80) >> 8;

/** QPainter::drawImage of `src` with its pixel (0, 0) at `dst`'s (dx, dy), source over (whole pixels). */
function drawOver(dst: Pixels, src: Pixels, dx: number, dy: number): void {
  const x0 = Math.max(0, dx);
  const y0 = Math.max(0, dy);
  const x1 = Math.min(dst.w, dx + src.w);
  const y1 = Math.min(dst.h, dy + src.h);
  const s = src.data;
  const d = dst.data;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = ((y - dy) * src.w + (x - dx)) * 4;
      const j = (y * dst.w + x) * 4;
      const a = s[i + 3];
      if (a === 255) for (let k = 0; k < 4; k += 1) d[j + k] = s[i + k];
      else if (a !== 0 || s[i] || s[i + 1] || s[i + 2]) for (let k = 0; k < 4; k += 1) d[j + k] = s[i + k] + byteMul(d[j + k], 255 - a);
    }
  }
}

/** QPainter::drawImage of `src` at `dst`'s (dx, dy) in a composition mode of feComposite (QSvgFeComposite::apply:
 *  `dst` holds its first input), as qcompositionfunctions.cpp's 32-bit functions at full opacity. Only the pixels
 *  under `src` change. */
function composeOnto(dst: Pixels, src: Pixels, dx: number, dy: number, op: 'over' | 'in' | 'out' | 'atop' | 'xor' | 'lighter'): void {
  const x0 = Math.max(0, dx);
  const y0 = Math.max(0, dy);
  const x1 = Math.min(dst.w, dx + src.w);
  const y1 = Math.min(dst.h, dy + src.h);
  const s = src.data;
  const d = dst.data;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = ((y - dy) * src.w + (x - dx)) * 4;
      const j = (y * dst.w + x) * 4;
      const sa = s[i + 3];
      const da = d[j + 3];
      if (op === 'lighter') {
        // CompositionMode_Lighten: lighten_op on each colour, mix_alpha on the alpha.
        for (let k = 0; k < 3; k += 1) {
          const sc = s[i + k];
          const dc = d[j + k];
          const temp = sc * (255 - da) + dc * (255 - sa);
          d[j + k] = div255(Math.max(sc * da, dc * sa) + temp);
        }
        d[j + 3] = 255 - div255((255 - sa) * (255 - da));
        continue;
      }
      for (let k = 0; k < 4; k += 1) {
        const sc = s[i + k];
        const dc = d[j + k];
        if (op === 'over') d[j + k] = dc + byteMul(sc, 255 - da); // DestinationOver
        else if (op === 'in') d[j + k] = byteMul(dc, sa); // DestinationIn
        else if (op === 'out') d[j + k] = byteMul(dc, 255 - sa); // DestinationOut
        else if (op === 'atop') d[j + k] = div255(dc * sa + sc * (255 - da)) & 0xff; // DestinationAtop
        else d[j + k] = div255(sc * (255 - da) + dc * (255 - sa)) & 0xff; // Xor
      }
    }
  }
}

/** Each pixel of `out` from the pixels of `a` and `b` at the same place of the drawing (transparent outside them). */
function perPixel(out: Pixels, a: Pixels, b: Pixels | null, f: (p: number[], q: number[]) => number[]): void {
  const pixel = (p: Pixels | null, x: number, y: number): number[] => {
    if (!p) return [0, 0, 0, 0];
    const u = x - p.x;
    const v = y - p.y;
    if (u < 0 || v < 0 || u >= p.w || v >= p.h) return [0, 0, 0, 0];
    const i = (v * p.w + u) * 4;
    return [p.data[i], p.data[i + 1], p.data[i + 2], p.data[i + 3]];
  };
  for (let y = 0; y < out.h; y += 1) {
    for (let x = 0; x < out.w; x += 1) {
      const r = f(pixel(a, out.x + x, out.y + y), pixel(b, out.x + x, out.y + y));
      out.data.set(r, (y * out.w + x) * 4);
    }
  }
}

/** qPremultiply and qUnpremultiply (qt_inv_premul_factor, rounded to even with 0x8000). */
function premultiply(c: number[]): number[] {
  const a = c[3];
  return [byteMul(c[0], a), byteMul(c[1], a), byteMul(c[2], a), a];
}
function unpremultiply(c: number[]): number[] {
  const a = c[3];
  if (a === 255) return c;
  if (a === 0) return [0, 0, 0, 0];
  const inv = Math.round(16711680 / a);
  return [Math.floor((c[0] * inv + 0x8000) / 65536), Math.floor((c[1] * inv + 0x8000) / 65536), Math.floor((c[2] * inv + 0x8000) / 65536), a];
}

/** QSvgFeColorMatrix's matrix (row by row, 20 numbers), from QSvgHandler's values and the type, as Qt makes it:
 *  saturate with float constants, hueRotate summed in floats (QMatrix3x3), luminanceToAlpha in doubles. */
export function colorMatrixOf(kind: 'matrix' | 'saturate' | 'hueRotate' | 'luminanceToAlpha', values: number[] | null): number[] {
  const m = new Array<number>(25).fill(0);
  if (values) values.slice(0, 20).forEach((v, i) => (m[i] = v));
  else for (let i = 0; i < 5; i += 1) m[i * 6] = 1;
  const f = Math.fround;
  if (kind === 'saturate') {
    const s = Math.min(1, Math.max(0, m[0]));
    m.fill(0);
    [m[0], m[1], m[2]] = [f(0.213) + f(0.787) * s, f(0.715) - f(0.715) * s, f(0.072) - f(0.072) * s];
    [m[5], m[6], m[7]] = [f(0.213) - f(0.213) * s, f(0.715) + f(0.285) * s, f(0.072) - f(0.072) * s];
    [m[10], m[11], m[12]] = [f(0.213) - f(0.213) * s, f(0.715) - f(0.715) * s, f(0.072) + f(0.928) * s];
    m[18] = 1;
  } else if (kind === 'hueRotate') {
    const angle = (m[0] / 180) * Math.PI;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const m1 = [0.213, 0.715, 0.072, 0.213, 0.715, 0.072, 0.213, 0.715, 0.072].map(f);
    const m2 = [0.787 * c, -0.715 * c, -0.072 * c, -0.213 * c, 0.285 * c, -0.072 * c, -0.213 * c, -0.715 * c, 0.928 * c].map(f);
    const m3 = [-0.213 * s, -0.715 * s, 0.928 * s, 0.143 * s, 0.14 * s, -0.283 * s, -0.787 * s, 0.715 * s, 0.072 * s].map(f);
    m.fill(0);
    for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) m[col + row * 5] = f(f(m1[col + row * 3] + m2[col + row * 3]) + m3[col + row * 3]);
    m[18] = 1;
  } else if (kind === 'luminanceToAlpha') {
    m.fill(0);
    [m[15], m[16], m[17]] = [0.2125, 0.7154, 0.0721];
  }
  return m.slice(0, 20);
}

/** QSvgFeFilterPrimitive::clipToTransformedBounds: what lies outside the region (l, t, r, b) cleared, its edge's
 *  pixels by the part of them outside it (an antialiased fill in CompositionMode_SourceIn). With `poly`, the region
 *  turned (item L4w6): the part of each pixel inside that polygon. */
function clipTo(p: Pixels, [l, t, r, b]: [number, number, number, number], poly?: [number, number][]): void {
  const part = (a: number, lo: number, hi: number) => Math.max(0, Math.min(a + 1, hi) - Math.max(a, lo));
  for (let y = 0; y < p.h; y += 1) {
    const cy = part(p.y + y, t, b);
    for (let x = 0; x < p.w; x += 1) {
      const inside = poly ? (cy > 0 && part(p.x + x, l, r) > 0 ? coverage(poly, p.x + x, p.y + y) : 0) : cy * part(p.x + x, l, r);
      if (inside >= 1) continue;
      const keep = 255 - Math.round((1 - inside) * 255);
      const j = (y * p.w + x) * 4;
      for (let k = 0; k < 4; k += 1) p.data[j + k] = byteMul(p.data[j + k], keep);
    }
  }
}

/** SourceAlpha: the image to Format_Alpha8 and back (black, with its alpha). */
function alphaOf(p: Pixels): Pixels {
  const data = new Uint8ClampedArray(p.data.length);
  for (let i = 3; i < data.length; i += 4) data[i] = p.data[i];
  return { ...p, data };
}

/** QSvgFeGaussianBlur::apply's three box blurs of d pixels, on the image in place: each with the sums from the top
 *  left corner, its box clamped to the image (the first column or row then left out, as Qt) and divided by the whole
 *  box, rounded down. */
function boxBlur(p: Pixels, dx: number, dy: number): void {
  const { w, h, data } = p;
  const sums = new Float64Array(w * h);
  // An odd d: three boxes of d centred on the pixel; an even one: d with one more on the left, d, and d + 1.
  const sides = (d: number, m: number): [number, number] => {
    d = Math.max(1, d);
    if (d % 2 === 1) return [(d >> 1) + 1, d >> 1];
    if (m === 0) return [(d >> 1) + 1, (d >> 1) - 1];
    if (m === 1) return [d >> 1, d >> 1];
    return [(d >> 1) + 1, d >> 1];
  };
  for (let m = 0; m < 3; m += 1) {
    const [left, right] = sides(dx, m);
    const [top, bottom] = sides(dy, m);
    const area = (left + right) * (top + bottom);
    for (let k = 0; k < 4; k += 1) {
      for (let i = 0; i < w; i += 1) {
        for (let j = 0; j < h; j += 1) {
          let v = data[(i + j * w) * 4 + k];
          if (i > 0) v += sums[i - 1 + j * w];
          if (j > 0) v += sums[i + (j - 1) * w];
          if (i > 0 && j > 0) v -= sums[i - 1 + (j - 1) * w];
          sums[i + j * w] = v;
        }
      }
      for (let i = 0; i < w; i += 1) {
        for (let j = 0; j < h; j += 1) {
          const i1 = Math.max(0, i - left);
          const i2 = Math.min(w - 1, i + right);
          const j1 = Math.max(0, j - top);
          const j2 = Math.min(h - 1, j + bottom);
          const v = sums[i2 + j2 * w] - sums[i1 + j2 * w] - sums[i2 + j1 * w] + sums[i1 + j1 * w];
          data[(i + j * w) * 4 + k] = Math.floor(v / area);
        }
      }
    }
  }
}

/** QSvgFeFilterPrimitive::localSubRegion: the primitive's subregion (x0, y0, x1, y1) in the element's space, within
 *  the filter's region; null where it is empty (QRectF::intersected). */
function subRegion(p: FilterPrimitive, f: Pick<FilterAt, 'region' | 'bounds' | 'boxUnits'>): Rect | null {
  const [fx, fy, fr, fb] = f.region;
  const filter = [fx, fy, fr - fx, fb - fy];
  if (!p.sub) return f.region;
  const b = f.bounds ?? f.region;
  const item = [b[0], b[1], b[2] - b[0], b[3] - b[1]];
  const { v, u } = p.sub;
  // resolveRelativeLengths(itemBounds, primitiveUnits), then an unknown unit's from the filter's region.
  const resolved = [0, 1, 2, 3].map((i) => {
    if (u[i] === 0) return filter[i];
    if (!f.boxUnits && u[i] !== 2) return v[i];
    return i < 2 ? item[i] + v[i] * item[i + 2] : item[i] * v[i];
  });
  const span = (a: number, w: number) => (w < 0 ? [a + w, a] : [a, a + w]);
  const [l1, r1] = span(resolved[0], resolved[2]);
  const [t1, b1] = span(resolved[1], resolved[3]);
  const [l2, r2] = span(filter[0], filter[2]);
  const [t2, b2] = span(filter[1], filter[3]);
  if (l1 === r1 || t1 === b1 || l2 === r2 || t2 === b2 || l1 >= r2 || l2 >= r1 || t1 >= b2 || t2 >= b1) return null;
  const l = Math.max(l1, l2);
  const t = Math.max(t1, t2);
  return [l, t, l + (Math.min(r1, r2) - l), t + (Math.min(b1, b2) - t)];
}

/** QSvgFilterContainer::applyFilter with the primitives Qt 6.10 has (feOffset, feGaussianBlur, feMerge,
 *  feColorMatrix, feComposite, feFlood and feBlend), each over its subregion: `source` is the element drawn alone in
 *  the filter region's whole pixels (drawIntoBuffer), `d` the element's space to the drawing's pixels (no rotation).
 *  Null where Qt paints nothing. */
export function qtFilter(source: Pixels, f: Pick<FilterAt, 'region' | 'primitives' | 'bounds' | 'boxUnits'>, d: Matrix): Pixels | null {
  const buffers = new Map<string, Pixels>([
    ['', source],
    ['SourceGraphic', source],
  ]);
  const alpha = (p: FilterPrimitive) => p.in === 'SourceAlpha' || ((p.type === 'composite' || p.type === 'blend') && p.in2 === 'SourceAlpha') || (p.type === 'merge' && p.inputs.includes('SourceAlpha'));
  if (f.primitives.some(alpha)) buffers.set('SourceAlpha', alphaOf(source));
  let result: Pixels | null = null;
  for (const p of f.primitives) {
    const local = subRegion(p, f);
    result = local ? primitive(p, buffers, d, local, f) : null;
    if (result) {
      buffers.set('', result);
      buffers.set(p.result, result);
    }
  }
  return result;
}

function primitive(p: FilterPrimitive, buffers: Map<string, Pixels>, d: Matrix, local: Rect, f: Pick<FilterAt, 'region' | 'bounds' | 'boxUnits'>): Pixels | null {
  const region = mapRect(d, local);
  const rect = toRect(...region);
  const poly = turns(d) ? corners(d, local) : undefined;
  const b = f.bounds ?? f.region;
  const [itemW, itemH] = [b[2] - b[0], b[3] - b[1]];
  if (p.type === 'flood') {
    const out = blank(rect);
    if (!out) return null;
    const c = premultiply(p.color);
    for (let i = 0; i < out.data.length; i += 4) out.data.set(c, i);
    clipTo(out, region, poly);
    return out;
  }
  if (p.type === 'merge') {
    const images = p.inputs.map((name) => buffers.get(name));
    const out = blank(rect);
    if (!out) return null;
    for (const image of images) if (image) drawOver(out, image, image.x - out.x, image.y - out.y);
    clipTo(out, region, poly);
    return out;
  }
  const source = buffers.get(p.in);
  if (!source) return null;
  if (p.type === 'offset') {
    // QPoint(m_dx, m_dy): whole units (with objectBoundingBox, of the element's size); then mapped, each end rounded.
    const ix = Math.trunc(f.boxUnits ? p.dx * itemW : p.dx);
    const iy = Math.trunc(f.boxUnits ? p.dy * itemH : p.dy);
    const ox = qRound(d[0] * ix + d[2] * iy + d[4]) - qRound(d[4]);
    const oy = qRound(d[1] * ix + d[3] * iy + d[5]) - qRound(d[5]);
    const out = blank(rect);
    if (!out) return null;
    drawOver(out, source, source.x - out.x + ox, source.y - out.y + oy);
    clipTo(out, region, poly);
    return out;
  }
  if (p.type === 'matrix') {
    const out = blank(rect);
    if (!out) return null;
    const m = colorMatrixOf(p.kind, p.values);
    const channel = (r: number, g: number, b: number, a: number, row: number) =>
      Math.min(255, Math.max(0, Math.trunc(m[row * 5] * r + m[row * 5 + 1] * g + m[row * 5 + 2] * b + m[row * 5 + 3] * a + m[row * 5 + 4] * 255)));
    for (let y = 0; y < out.h; y += 1) {
      const sy = y + out.y - source.y;
      if (sy < 0 || sy >= source.h) continue;
      for (let x = 0; x < out.w; x += 1) {
        const sx = x + out.x - source.x;
        if (sx < 0 || sx >= source.w) continue;
        const i = (sy * source.w + sx) * 4;
        const [r, g, b, a] = unpremultiply([source.data[i], source.data[i + 1], source.data[i + 2], source.data[i + 3]]);
        out.data.set(premultiply([0, 1, 2, 3].map((row) => channel(r, g, b, a, row))), (y * out.w + x) * 4);
      }
    }
    clipTo(out, region, poly);
    return out;
  }
  if (p.type === 'composite' || p.type === 'blend') {
    const second = buffers.get(p.in2);
    if (!second) return null;
    const out = blank(rect);
    if (!out) return null;
    if (p.type === 'composite' && p.op !== 'arithmetic') {
      drawOver(out, source, source.x - out.x, source.y - out.y);
      composeOnto(out, second, second.x - out.x, second.y - out.y, p.op);
    } else if (p.type === 'composite') {
      // QVector4D: the k in floats; each channel cut to an int, the alpha to 0–255 and the colours to 0–alpha.
      const [k1, k2, k3, k4] = p.k.map(Math.fround);
      perPixel(out, source, second, (s1, s2) => {
        const v = [0, 1, 2, 3].map((c) => Math.trunc((k1 * s1[c] * s2[c]) / 255 + k2 * s1[c] + k3 * s2[c] + k4 * 255));
        const a = Math.min(255, Math.max(0, v[3]));
        return [Math.min(a, Math.max(0, v[0])), Math.min(a, Math.max(0, v[1])), Math.min(a, Math.max(0, v[2])), a];
      });
    } else {
      // QSvgFeBlend::apply on the premultiplied channels (0 to 255, so multiply and screen as Qt has them).
      const mode = p.mode;
      perPixel(out, source, second, (s1, s2) => {
        const a1 = s1[3] / 255;
        const a2 = s2[3] / 255;
        const a = Math.min(255, Math.max(0, 255 - (1 - a1) * (1 - a2) * 255));
        const colour = (c1: number, c2: number) => {
          if (mode === 'multiply') return (1 - a1) * c2 + (1 - a2) * c1 + c1 * c2;
          if (mode === 'screen') return c2 + c1 - c1 * c2;
          if (mode === 'darken') return Math.min((1 - a1) * c2 + c1, (1 - a2) * c1 + c2);
          if (mode === 'lighten') return Math.max((1 - a1) * c2 + c1, (1 - a2) * c1 + c2);
          return (1 - a1) * c2 + c1;
        };
        return [...[0, 1, 2].map((c) => Math.trunc(Math.min(a, Math.max(0, colour(s1[c], s2[c]))))), Math.trunc(a)];
      });
    }
    clipTo(out, region, poly);
    return out;
  }
  if (p.sx === 0 && p.sy === 0) return source;
  const scaleX = Math.hypot(d[0], d[2]);
  const scaleY = Math.hypot(d[1], d[3]);
  const sd = (3 * Math.SQRT1_2) / (2 / Math.sqrt(Math.PI));
  const dx = Math.floor(scaleX * p.sx * (f.boxUnits ? itemW : 1) * sd + 0.5);
  const dy = Math.floor(scaleY * p.sy * (f.boxUnits ? itemH : 1) * sd + 0.5);
  // The pixels at the scale alone (the region's whole pixels without the translation), moved there by whole pixels.
  const temp = blank(toRect(...mapRect([scaleX, 0, 0, scaleY, 0, 0], local)));
  if (!temp) return null;
  // restXr: the scale's inverse, then the painter's transform; a translation alone unless the drawing turns or flips.
  const rest: Matrix = [d[0] / scaleX, d[1] / scaleX, d[2] / scaleY, d[3] / scaleY, d[4], d[5]];
  const moves = !turns(rest) && rest[0] === 1 && rest[3] === 1;
  if (moves) drawOver(temp, source, qRound(source.x - d[4] - temp.x), qRound(source.y - d[5] - temp.y));
  else drawTransformed(temp, source, invert(rest), false);
  boxBlur(temp, dx, dy);
  const out = blank(rect);
  if (!out) return null;
  if (moves) drawOver(out, temp, qRound(temp.x + d[4] - out.x), qRound(temp.y + d[5] - out.y));
  else drawTransformed(out, temp, rest, true);
  clipTo(out, region, poly);
  return out;
}

/** QPainter::drawImage of `src` (at its place) into `dst` (empty) through `m`, which turns or flips (item L4w6): as
 *  Qt's raster engine without SmoothPixmapTransform, each pixel takes the source pixel under its centre (the nearest);
 *  without antialiasing only the pixels whose centre falls in the image, with it each pixel by the part of it the
 *  image covers. */
function drawTransformed(dst: Pixels, src: Pixels, m: Matrix, antialiased: boolean): void {
  const back = invert(m);
  const poly = corners(m, [src.x, src.y, src.x + src.w, src.y + src.h]);
  const [l, t, r, b] = mapRect(m, [src.x, src.y, src.x + src.w, src.y + src.h]);
  for (let y = Math.max(0, Math.floor(t) - dst.y); y < Math.min(dst.h, Math.ceil(b) - dst.y); y += 1) {
    for (let x = Math.max(0, Math.floor(l) - dst.x); x < Math.min(dst.w, Math.ceil(r) - dst.x); x += 1) {
      const cx = dst.x + x + 0.5;
      const cy = dst.y + y + 0.5;
      const sx = Math.floor(back[0] * cx + back[2] * cy + back[4]) - src.x;
      const sy = Math.floor(back[1] * cx + back[3] * cy + back[5]) - src.y;
      let cover = 255;
      if (antialiased) cover = Math.round(coverage(poly, dst.x + x, dst.y + y) * 255);
      else if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      if (cover === 0) continue;
      const i = (Math.min(src.h - 1, Math.max(0, sy)) * src.w + Math.min(src.w - 1, Math.max(0, sx))) * 4;
      const j = (y * dst.w + x) * 4;
      for (let k = 0; k < 4; k += 1) dst.data[j + k] = cover === 255 ? src.data[i + k] : byteMul(src.data[i + k], cover);
    }
  }
}

function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/** The file with each element of `filters` drawn as Qt draws it at `device`, the image's pixels at 360 dpi to the
 *  drawing's (the translation only to a fraction of a pixel: the result is the same a whole pixel away): its filter's
 *  result (masked after it, item L4w6) as an image on the drawing's whole pixels, in the element's place. `retile`
 *  writes the pattern tiles inside an element for the drawing (svgLayer.ts's tiledAt). An element the browser does
 *  not draw alone stays the browser's. */
export async function filteredAt(text: string, filters: FilterAt[], device: Matrix, retile?: (svg: string) => string): Promise<string> {
  for (const f of filters) {
    const open = `<!--${f.id}-->`;
    const close = `<!--/${f.id}-->`;
    const start = text.indexOf(open);
    const end = start < 0 ? -1 : text.indexOf(close, start);
    if (end < 0) continue;
    const d = multiply(device, f.m);
    if (!(Math.abs(d[0] * d[3] - d[1] * d[2]) > 0)) continue;
    const rect = toRect(...mapRect(d, f.region));
    const source = await drawnAlone(retile ? retile(f.svg) : f.svg, d, rect);
    if (!source) continue;
    const out = qtFilter(source, f, d);
    if (out && f.mask && !(await masked(out, f.mask, d))) continue;
    let image = '';
    if (out) {
      const png = await pngOf(out);
      if (png === null) continue;
      const n = (v: number) => String(v);
      image =
        `<image transform="matrix(${invert(multiply(device, f.parent)).map(n).join(' ')})" x="${out.x}" y="${out.y}" width="${out.w}" height="${out.h}"` +
        ` preserveAspectRatio="none" opacity="${n(f.opacity)}" style="image-rendering:pixelated" href="data:image/png;base64,${png}"/>`;
    }
    // An element a <use> the page does not draw refers to stays in the file for it, not drawn (item L4w6).
    const kept = f.keep ? `<defs>${text.slice(start + open.length, end)}</defs>` : '';
    text = text.slice(0, start) + image + kept + text.slice(end + close.length);
  }
  return text;
}

/** QSvgNode::draw's mask after a filter (QSvgMask::createMask and applyMaskToBuffer, item L4w6), on the filter's
 *  result: the mask made over the result's rectangle, its "element" that rectangle in the element's space. The browser
 *  draws the mask's content; Qt reads that image of Format_RGBA8888 as QRgb, so its red and blue change places in the
 *  luminance; outside the mask's rectangle it is black; the result keeps (255 − the mask's alpha). False where the
 *  browser does not draw the mask. */
async function masked(out: Pixels, mask: FilterMask, d: Matrix): Promise<boolean> {
  const [lx, ly, lr, lb] = mapRect(invert(d), [out.x, out.y, out.x + out.w, out.y + out.h]);
  const [lw, lh] = [lr - lx, lb - ly];
  const raw = await drawnAlone(mask.svg, mask.content ? multiply(d, [lw, 0, 0, lh, lx, ly]) : d, [out.x, out.y, out.w, out.h], false);
  if (!raw) return false;
  // QSvgRectF::resolveRelativeLengths of that rectangle.
  const { v, box } = mask;
  const x = box[0] ? lx + v[0] * lw : v[0];
  const y = box[1] ? ly + v[1] * lh : v[1];
  const clip: Rect = [x, y, x + (box[2] ? lw * v[2] : v[2]), y + (box[3] ? lh * v[3] : v[3])];
  const region = mapRect(d, clip);
  const poly = turns(d) ? corners(d, clip) : undefined;
  const part = (a: number, lo: number, hi: number) => Math.max(0, Math.min(a + 1, hi) - Math.max(a, lo));
  for (let py = 0; py < out.h; py += 1) {
    for (let px = 0; px < out.w; px += 1) {
      const j = (py * out.w + px) * 4;
      const [r, g, b, a] = [raw.data[j], raw.data[j + 1], raw.data[j + 2], raw.data[j + 3]];
      let alpha = Math.trunc(255 - ((b * 0.2125 + g * 0.7154 + r * 0.0721) * a) / 255);
      const inside = poly ? coverage(poly, out.x + px, out.y + py) : part(out.y + py, region[1], region[3]) * part(out.x + px, region[0], region[2]);
      if (inside < 1) {
        const c = Math.round((1 - inside) * 255);
        alpha = div255(255 * c + alpha * (255 - c));
      }
      for (let k = 0; k < 4; k += 1) out.data[j + k] = byteMul(out.data[j + k], 255 - alpha);
    }
  }
  return true;
}

/** QSvgNode::drawIntoBuffer: the element alone drawn by the browser in `rect` of the drawing's pixels, `d` its space
 *  to them; premultiplied (or as the canvas gives it). Null where the browser does not draw it. */
async function drawnAlone(svg: string, d: Matrix, rect: [number, number, number, number], premultiplied = true): Promise<Pixels | null> {
  const pixels = blank(rect);
  if (!pixels || typeof Image === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  const [x, y, w, h] = rect;
  const file =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none">` +
    `<g transform="matrix(${d.join(' ')})">${svg}</g></svg>`;
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    if (!premultiplied) return { ...pixels, data: rgba };
    const out = pixels.data;
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3];
      out[i] = Math.round((rgba[i] * a) / 255);
      out[i + 1] = Math.round((rgba[i + 1] * a) / 255);
      out[i + 2] = Math.round((rgba[i + 2] * a) / 255);
      out[i + 3] = a;
    }
    return pixels;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The pixels as a PNG file in base64 (not premultiplied, as the canvas takes them). */
async function pngOf(p: Pixels): Promise<string | null> {
  try {
    const rgba = new Uint8ClampedArray(p.data.length);
    for (let i = 0; i < rgba.length; i += 4) {
      const a = p.data[i + 3];
      rgba[i + 3] = a;
      if (a) for (let k = 0; k < 3; k += 1) rgba[i + k] = Math.round((p.data[i + k] * 255) / a);
    }
    const canvas = new OffscreenCanvas(p.w, p.h);
    canvas.getContext('2d')!.putImageData(new ImageData(rgba, p.w, p.h), 0, 0);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  } catch {
    return null;
  }
}
