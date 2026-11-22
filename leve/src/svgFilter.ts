// An SVG image's filter on the screen, the PNG and the video as the desktop draws it (item L4w4 of docs/LEVE.md). Qt
// (QSvgNode::draw, QSvgFilterContainer::applyFilter, qsvgfilter.cpp of Qt 6.10) draws the element into an image of
// whole pixels of the drawing (the filter's region, QRectF::toRect), runs each primitive on those pixels and paints
// the result at its whole pixels: feOffset moves by whole pixels (the offset cut to whole units, then each end
// rounded), feGaussianBlur is three box blurs of d pixels on the pixels moved by whole pixels, and each result is
// cleared outside the region. The browser blurs with a Gaussian and draws the filtered element resampled, so the
// page does it here: the engine worker (svgImage.ts's drawnAsQt) marks each element with a filter of feOffset,
// feGaussianBlur and feMerge and describes it (FilterAt); loadImages (draw.ts) has the browser draw the element alone
// at the drawing's pixels, runs Qt's primitives on them, and puts the result in the file as an image on whole pixels.
// Downloaded only for an SVG image with such a filter.
import { multiply, type Matrix } from './draw.ts';

export type FilterPrimitive =
  | { type: 'offset'; in: string; result: string; dx: number; dy: number }
  | { type: 'blur'; in: string; result: string; sx: number; sy: number }
  | { type: 'merge'; in: string; result: string; inputs: string[] };

/** An element with a filter in an SVG image, for the page to draw as Qt (made by svgImage.ts's drawnAsQt). */
export interface FilterAt {
  /** The comments around the element in the file: <!--id--> and <!--/id-->. */
  id: string;
  /** The element alone without its filter, in its user space (as SvgLayer's svg). */
  svg: string;
  /** The filter's region in that space (x0, y0, x1, y1). */
  region: [number, number, number, number];
  /** That space to the image's pixels at 360 dpi (draw.ts's pmSize), and the space of the element's parent to them. */
  m: Matrix;
  parent: Matrix;
  /** The element's own opacity (the painter's, but for those of the groups around it, which the browser applies). */
  opacity: number;
  primitives: FilterPrimitive[];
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

/** QTransform::mapRect, for a matrix without rotation: (l, t, r, b). */
function mapRect(m: Matrix, [x0, y0, x1, y1]: [number, number, number, number]): [number, number, number, number] {
  const xs = [m[0] * x0 + m[4], m[0] * x1 + m[4]];
  const ys = [m[3] * y0 + m[5], m[3] * y1 + m[5]];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function blank([x, y, w, h]: [number, number, number, number]): Pixels | null {
  if (!(w > 0 && h > 0) || w * h * 4 > IMAGE_LIMIT) return null;
  return { x, y, w, h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Qt's BYTE_MUL of one channel: c · a / 255, rounded. */
function byteMul(c: number, a: number): number {
  const t = c * a + 0x80;
  return (t + (t >> 8)) >> 8;
}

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

/** QSvgFeFilterPrimitive::clipToTransformedBounds: what lies outside the region (l, t, r, b) cleared, its edge's
 *  pixels by the part of them outside it (an antialiased fill in CompositionMode_SourceIn). */
function clipTo(p: Pixels, [l, t, r, b]: [number, number, number, number]): void {
  const part = (a: number, lo: number, hi: number) => Math.max(0, Math.min(a + 1, hi) - Math.max(a, lo));
  for (let y = 0; y < p.h; y += 1) {
    const cy = part(p.y + y, t, b);
    for (let x = 0; x < p.w; x += 1) {
      const inside = cy * part(p.x + x, l, r);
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

/** QSvgFilterContainer::applyFilter with the primitives Qt 6.10 has for feOffset, feGaussianBlur and feMerge, each
 *  over the filter's region: `source` is the element drawn alone in the region's whole pixels (drawIntoBuffer), `d`
 *  the element's space to the drawing's pixels (no rotation). Null where Qt paints nothing. */
export function qtFilter(source: Pixels, f: Pick<FilterAt, 'region' | 'primitives'>, d: Matrix): Pixels | null {
  const region = mapRect(d, f.region);
  const rect = toRect(...region);
  const buffers = new Map<string, Pixels>([
    ['', source],
    ['SourceGraphic', source],
  ]);
  if (f.primitives.some((p) => p.in === 'SourceAlpha' || (p.type === 'merge' && p.inputs.includes('SourceAlpha')))) buffers.set('SourceAlpha', alphaOf(source));
  let result: Pixels | null = null;
  for (const p of f.primitives) {
    result = primitive(p, buffers, d, f.region, region, rect);
    if (result) {
      buffers.set('', result);
      buffers.set(p.result, result);
    }
  }
  return result;
}

function primitive(
  p: FilterPrimitive,
  buffers: Map<string, Pixels>,
  d: Matrix,
  local: [number, number, number, number],
  region: [number, number, number, number],
  rect: [number, number, number, number],
): Pixels | null {
  if (p.type === 'merge') {
    const images = p.inputs.map((name) => buffers.get(name));
    const out = blank(rect);
    if (!out) return null;
    for (const image of images) if (image) drawOver(out, image, image.x - out.x, image.y - out.y);
    clipTo(out, region);
    return out;
  }
  const source = buffers.get(p.in);
  if (!source) return null;
  if (p.type === 'offset') {
    // QPoint(m_dx, m_dy): whole units; then mapped, each end rounded.
    const ix = Math.trunc(p.dx);
    const iy = Math.trunc(p.dy);
    const ox = qRound(d[0] * ix + d[2] * iy + d[4]) - qRound(d[4]);
    const oy = qRound(d[1] * ix + d[3] * iy + d[5]) - qRound(d[5]);
    const out = blank(rect);
    if (!out) return null;
    drawOver(out, source, source.x - out.x + ox, source.y - out.y + oy);
    clipTo(out, region);
    return out;
  }
  if (p.sx === 0 && p.sy === 0) return source;
  const scaleX = Math.hypot(d[0], d[2]);
  const scaleY = Math.hypot(d[1], d[3]);
  const sd = (3 * Math.SQRT1_2) / (2 / Math.sqrt(Math.PI));
  const dx = Math.floor(scaleX * p.sx * sd + 0.5);
  const dy = Math.floor(scaleY * p.sy * sd + 0.5);
  // The pixels at the scale alone (the region's whole pixels without the translation), moved there by whole pixels.
  const temp = blank(toRect(...mapRect([scaleX, 0, 0, scaleY, 0, 0], local)));
  if (!temp) return null;
  drawOver(temp, source, qRound(source.x - d[4] - temp.x), qRound(source.y - d[5] - temp.y));
  boxBlur(temp, dx, dy);
  const out = blank(rect);
  if (!out) return null;
  drawOver(out, temp, qRound(temp.x + d[4] - out.x), qRound(temp.y + d[5] - out.y));
  clipTo(out, region);
  return out;
}

function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/** The file with each element of `filters` drawn as Qt draws it at `device`, the image's pixels at 360 dpi to the
 *  drawing's (the translation only to a fraction of a pixel: the result is the same a whole pixel away): its filter's
 *  result as an image on the drawing's whole pixels, in the element's place. An element in a rotated drawing, or one
 *  the browser does not draw alone, stays the browser's. */
export async function filteredAt(text: string, filters: FilterAt[], device: Matrix): Promise<string> {
  for (const f of filters) {
    const open = `<!--${f.id}-->`;
    const close = `<!--/${f.id}-->`;
    const start = text.indexOf(open);
    const end = start < 0 ? -1 : text.indexOf(close, start);
    if (end < 0) continue;
    const d = multiply(device, f.m);
    if (!(d[0] > 0 && d[3] > 0) || Math.abs(d[1]) > 1e-9 * d[3] || Math.abs(d[2]) > 1e-9 * d[0]) continue;
    const rect = toRect(...mapRect(d, f.region));
    const source = await drawnAlone(f.svg, d, rect);
    if (!source) continue;
    const out = qtFilter(source, f, d);
    let image = '';
    if (out) {
      const png = await pngOf(out);
      if (png === null) continue;
      const n = (v: number) => String(v);
      image =
        `<image transform="matrix(${invert(multiply(device, f.parent)).map(n).join(' ')})" x="${out.x}" y="${out.y}" width="${out.w}" height="${out.h}"` +
        ` preserveAspectRatio="none" opacity="${n(f.opacity)}" style="image-rendering:pixelated" href="data:image/png;base64,${png}"/>`;
    }
    text = text.slice(0, start) + image + text.slice(end + close.length);
  }
  return text;
}

/** QSvgNode::drawIntoBuffer: the element alone drawn by the browser in `rect` of the drawing's pixels, `d` its space
 *  to them; premultiplied. Null where the browser does not draw it. */
async function drawnAlone(svg: string, d: Matrix, rect: [number, number, number, number]): Promise<Pixels | null> {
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
