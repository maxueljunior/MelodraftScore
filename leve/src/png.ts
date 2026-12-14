// File > Export > PNG (item L6b of docs/LEVE.md): one image per page, drawn by the page's own canvas code
// (draw.ts) with the fonts the screen uses, so it is the screen's drawing at another size, but with the texts as the
// desktop's raster engine blends them (item L2h: draw.ts's glyphsAsQt).
//
// As the desktop's PngWriter: the page's size at the chosen resolution (its default is 1200 dpi), white behind it
// unless "Transparent background", the resolution written in the file (pHYs), colours to grey with Qt's qGray for
// "Grayscale", 8-bit RGBA. A page at 1200 dpi is 134 million pixels, more than a phone's canvas holds, so the image
// is drawn in tiles and written row by row, compressed by the browser's own zlib as it goes.
//
// Also imported by the Node tools in tools/leve/ (in Chromium, as draw.ts): only erasable TypeScript here.
import { drawPage, loadImages, type DrawPage } from './draw.ts';

export interface PngOptions {
  dpi: number;
  transparent?: boolean;
  grayscale?: boolean;
}

/** The most pixels one tile has (16 MB): what any browser's canvas allows. */
const TILE_PIXELS = 4_000_000;
const TILE_SIDE = 4096;

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array, crc = 0xffffffff): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, (crc32(out.subarray(4, 8 + data.length)) ^ 0xffffffff) >>> 0);
  return out;
}

/** The image's size in pixels, as the desktop computes it: the page's size in inches times the resolution. */
export function pngSize(page: DrawPage, dpi: number): [number, number] {
  const [, , w, h] = page.a_viewport;
  return [Math.max(1, Math.round((w / 1000 / 360) * dpi)), Math.max(1, Math.round((h / 1000 / 360) * dpi))];
}

type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const newCanvas = (w: number, h: number): Canvas2D => {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext('2d', { willReadFrequently: true })!;
  }
  return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
};

/** One page as a PNG file. */
export function writePng(page: DrawPage, options: PngOptions): Promise<Uint8Array> {
  const [width, height] = pngSize(page, options.dpi);
  return encodePng(page, width, height, options.dpi / 360, options);
}

/** Item L10u2: the thumbnail a saved .mscz (and .mscx folder) gets, as the desktop's Score::createThumbnail draws it:
 *  the page (page 1, printed) scaled to 512 pixels on its longer side, the other side cut to whole pixels, on white,
 *  with the dots per meter of engraving::DPMM (1200 dpi); Qt saves that opaque image as RGB, without alpha. */
export function writeThumbnail(page: DrawPage): Promise<Uint8Array> {
  const [, , w, h] = page.a_viewport;
  const mag = 512 / Math.max(w, h);
  const width = Math.max(1, Math.trunc(w * mag));
  const height = Math.max(1, Math.trunc(h * mag));
  return encodePng(page, width, height, mag * 1000, { dpi: 1200, rgb: true });
}

/** `scale`: the image's pixels per 1/360 inch, the unit of the page's commands. `rgb`: written without alpha. */
async function encodePng(page: DrawPage, width: number, height: number, scale: number, options: PngOptions & { rgb?: boolean }): Promise<Uint8Array> {
  await loadImages(page, scale);
  const tileWidth = Math.min(width, TILE_SIDE);
  const band = Math.max(1, Math.min(height, Math.floor(TILE_PIXELS / tileWidth)));

  const zlib = new CompressionStream('deflate');
  const writer = zlib.writable.getWriter();
  const compressed: Uint8Array[] = [];
  const reading = (async () => {
    const reader = zlib.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      compressed.push(value);
    }
  })();

  const stride = width * 4;
  const channels = options.rgb ? 3 : 4;
  const outStride = width * channels;
  const rows = new Uint8Array(stride * band);
  let previous = new Uint8Array(outStride);
  let ctx: Canvas2D | null = null;
  for (let top = 0; top < height; top += band) {
    const bandHeight = Math.min(band, height - top);
    for (let left = 0; left < width; left += tileWidth) {
      const w = Math.min(tileWidth, width - left);
      if (!ctx || ctx.canvas.width !== w || ctx.canvas.height !== bandHeight) ctx = newCanvas(w, bandHeight);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, bandHeight);
      if (!options.transparent) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, bandHeight);
      }
      drawPage(ctx, page, scale, left, top, scale, true);
      const pixels = ctx.getImageData(0, 0, w, bandHeight).data;
      for (let y = 0; y < bandHeight; y += 1) rows.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), y * stride + left * 4);
    }
    // Each row with PNG's "Up" filter: a white page becomes rows of zeros, which compress to almost nothing.
    const filtered = new Uint8Array((outStride + 1) * bandHeight);
    for (let y = 0; y < bandHeight; y += 1) {
      let row = rows.subarray(y * stride, (y + 1) * stride);
      if (options.grayscale) {
        for (let i = 0; i < stride; i += 4) {
          const g = Math.floor((row[i] * 11 + row[i + 1] * 16 + row[i + 2] * 5) / 32);
          row[i] = row[i + 1] = row[i + 2] = g;
        }
      }
      if (channels === 3) {
        const rgb = new Uint8Array(outStride);
        for (let i = 0, j = 0; i < stride; i += 4, j += 3) rgb.set(row.subarray(i, i + 3), j);
        row = rgb;
      }
      const at = y * (outStride + 1);
      filtered[at] = 2;
      for (let i = 0; i < outStride; i += 1) filtered[at + 1 + i] = (row[i] - previous[i]) & 0xff;
      previous = row.slice();
    }
    await writer.write(filtered);
  }
  await writer.close();
  await reading;

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, channels === 3 ? 2 : 6, 0, 0, 0], 8); // 8 bits, RGB or RGBA, deflate, filters per row, not interlaced
  const phys = new Uint8Array(9);
  const dotsPerMeter = Math.round((options.dpi * 1000) / 25.4);
  new DataView(phys.buffer).setUint32(0, dotsPerMeter);
  new DataView(phys.buffer).setUint32(4, dotsPerMeter);
  phys[8] = 1;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('pHYs', phys)];
  for (const piece of compressed) parts.push(chunk('IDAT', piece));
  parts.push(chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
