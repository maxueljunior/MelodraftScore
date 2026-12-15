// Items L10q11 and L10q12: the image writers of a user's plugin's Canvas.toDataURL, in a part of the worker loaded
// only for a plugin whose QML calls toDataURL (engine.worker.ts), as the first screen does not need them.
import type { PixelData } from './qmlCanvas';

// --- Item L10q11: Canvas.toDataURL(mimeType) (QQuickCanvasItem::toDataURL): the canvas's picture as Qt's image
// writers save it, in base64 after "data:<mime>;base64,"; "data:," for a type Qt has no writer for. The canvas's
// QImage (premultiplied ARGB) is turned into plain ARGB first, as the pixels read here already are.
// - PNG (QPNGImageWriter): 8 bits RGBA, the rows unfiltered, in stored deflate blocks (the same pixels; Qt compresses);
// - BMP (qbmphandler.cpp's QBmpHandler::write and qt_write_dib): 24 bits, BGR, the rows from the bottom, each padded to
//   4 bytes, 96 dpi (a QImage's own dots per meter, 3780);
// - PPM (qppmhandler.cpp's write_pbm_image, a 32-bit image): "P6\n<w> <h>\n255\n" and the RGB bytes.
// Item L10q12: JPEG and XPM read the premultiplied pixels, as Qt's writers do:
// - JPEG (qjpeghandler.cpp's write_jpeg_image, libjpeg-turbo 3.1.3): quality 75, JFIF 1.01 at 96 dpi, 4:2:0, the
//   standard tables, baseline (jpegOf);
// - XPM (qxpmhandler.cpp's write_xpm_image): "dummy", the colours in the order of their ARGB value (xpmOf).
// TIFF: the app has no TIFF writer (no qtiff in MuseScore Studio 4.7.6's imageformats), so Qt's save fails and the URL
// is "data:image/tiff;base64," with nothing after it.

let crcTable: Uint32Array | null = null;
const crc32 = (bytes: Uint8Array, crc = 0xffffffff): number => {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc >>> 0;
};

/** A PNG of RGBA pixels, its image data in stored (not compressed) deflate blocks */
export function pngOf(image: PixelData): Uint8Array {
  const { width, height, data } = image;
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const zlib = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  zlib.set([0x78, 0x01]);
  let at = 2;
  for (let b = 0; b < blocks; b++) {
    const part = raw.subarray(b * 65535, Math.min(raw.length, (b + 1) * 65535));
    zlib.set([b === blocks - 1 ? 1 : 0, part.length & 0xff, part.length >>> 8, ~part.length & 0xff, (~part.length >>> 8) & 0xff], at);
    zlib.set(part, at + 5);
    at += 5 + part.length;
  }
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i++) {
    s1 = (s1 + raw[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  new DataView(zlib.buffer).setUint32(at, ((s2 << 16) | s1) >>> 0);
  const chunk = (type: string, body: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + body.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, body.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(body, 8);
    view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)) ^ 0xffffffff);
    return out;
  };
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** A 24-bit BMP of the pixels, as Qt's writes one */
export function bmpOf(image: PixelData): Uint8Array {
  const { width, height, data } = image;
  const line = Math.floor((width * 24 + 31) / 32) * 4;
  const out = new Uint8Array(54 + line * height);
  const view = new DataView(out.buffer);
  out.set([0x42, 0x4d]);
  view.setUint32(2, out.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, line * height, true);
  view.setInt32(38, 3780, true);
  view.setInt32(42, 3780, true);
  for (let y = 0; y < height; y++) {
    const row = 54 + (height - 1 - y) * line;
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      out[row + x * 3] = data[p + 2];
      out[row + x * 3 + 1] = data[p + 1];
      out[row + x * 3 + 2] = data[p];
    }
  }
  return out;
}

/** A PPM (P6) of the pixels, as Qt's writes a 32-bit image */
export function ppmOf(image: PixelData): Uint8Array {
  const { width, height, data } = image;
  const head = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`);
  const out = new Uint8Array(head.length + width * height * 3);
  out.set(head);
  for (let i = 0, o = head.length; i < width * height; i++, o += 3) out.set(data.subarray(i * 4, i * 4 + 3), o);
  return out;
}

/** A pixel's colour premultiplied by its alpha, as qPremultiply rounds it: [r, g, b, a] */
const premultiplied = (data: Uint8ClampedArray | Uint8Array, p: number): [number, number, number, number] => {
  const a = data[p + 3];
  const pm = (c: number) => {
    const t = c * a;
    return (t + (t >> 8) + 0x80) >> 8;
  };
  return [pm(data[p]), pm(data[p + 1]), pm(data[p + 2]), a];
};

// (libjpeg-turbo's jcparam.c and jstdhuff.c: the standard tables; jutils.c's jpeg_natural_order)
const LUMA_QUANT = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];
const CHROMA_QUANT = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, ...Array<number>(38).fill(99)];
const NATURAL = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50,
  43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];
/** The bytes from `from` to `to`, both in */
const span = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** The rows of the AC tables after their first symbols: each from 0x?<first> to 0x?a */
const acRows = (firsts: number[]): number[] => firsts.flatMap((first) => span(first, (first & 0xf0) | 0x0a));
const AC_LUMA_VALUES = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
  0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, ...acRows([0x34, 0x43, 0x53, 0x63, 0x73, 0x83, 0x92, 0xa2, 0xb2, 0xc2, 0xd2, 0xe1, 0xf1]),
];
const AC_CHROMA_VALUES = [
  0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91,
  0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26,
  0x27, 0x28, 0x29, 0x2a, ...acRows([0x35, 0x43, 0x53, 0x63, 0x73, 0x82, 0x92, 0xa2, 0xb2, 0xc2, 0xd2, 0xe2, 0xf2]),
];
/** A Huffman table: the counts of codes of each length (1 to 16) and the symbols */
interface Huffman {
  bits: number[];
  values: number[];
}
const HUFFMAN: { dc: Huffman[]; ac: Huffman[] } = {
  dc: [
    { bits: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    { bits: [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  ],
  ac: [
    { bits: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], values: AC_LUMA_VALUES },
    { bits: [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], values: AC_CHROMA_VALUES },
  ],
};
/** A table's codes by symbol (jchuff.c's jpeg_make_c_derived_tbl): [code, length] */
const codesOf = (table: Huffman): Map<number, [number, number]> => {
  const out = new Map<number, [number, number]>();
  let code = 0;
  let k = 0;
  for (let length = 1; length <= 16; length++) {
    for (let i = 0; i < table.bits[length - 1]; i++) out.set(table.values[k++], [code++, length]);
    code <<= 1;
  }
  return out;
};

/** The image as Qt's JPEG writer saves it (qjpeghandler.cpp with libjpeg-turbo 3.1.3, quality 75): the premultiplied
 *  RGB in YCbCr (jccolor.c), Cb and Cr halved both ways (jcsample.c's h2v2_downsample), the edges repeated to whole
 *  blocks (jcprepct.c, jcsample.c), the integer DCT (jfdctint.c), the quantizing of jcdctmgr.c, the dummy blocks of
 *  jccoefct.c, and the standard Huffman tables (jchuff.c) */
export function jpegOf(image: PixelData): Uint8Array {
  const { width, height, data } = image;
  // (jcparam.c: jpeg_set_quality(75, baseline): the tables scaled by 50%)
  const quant = [LUMA_QUANT, CHROMA_QUANT].map((table) => table.map((v) => Math.min(255, Math.max(1, Math.floor((v * 50 + 50) / 100)))));
  // (jccolor.c: rgb_ycc_convert with its fixed-point tables)
  const fix = (x: number) => Math.floor(x * 65536 + 0.5);
  const half = 1 << 15;
  const offset = 128 << 16;
  const mcuCols = Math.ceil(width / 16);
  const mcuRows = Math.ceil(height / 16);
  const fullW = mcuCols * 16;
  const fullH = mcuRows * 16;
  const planes = [new Int32Array(fullW * fullH), new Int32Array(fullW * fullH), new Int32Array(fullW * fullH)];
  for (let y = 0; y < fullH; y++) {
    for (let x = 0; x < fullW; x++) {
      // (the right and bottom edges: the last column and row repeated)
      const [r, g, b] = premultiplied(data, (Math.min(y, height - 1) * width + Math.min(x, width - 1)) * 4);
      const at = y * fullW + x;
      planes[0][at] = (fix(0.299) * r + fix(0.587) * g + fix(0.114) * b + half) >> 16;
      planes[1][at] = (-fix(0.16874) * r - fix(0.33126) * g + fix(0.5) * b + offset + half - 1) >> 16;
      planes[2][at] = (fix(0.5) * r - fix(0.41869) * g - fix(0.08131) * b + offset + half - 1) >> 16;
    }
  }
  // (jcsample.c: h2v2_downsample, the bias 1, 2, 1, 2… along each row)
  const halfW = fullW / 2;
  const halfH = fullH / 2;
  const chroma = [planes[1], planes[2]].map((plane) => {
    const out = new Int32Array(halfW * halfH);
    for (let y = 0; y < halfH; y++) {
      let bias = 1;
      for (let x = 0; x < halfW; x++) {
        const a = 2 * y * fullW + 2 * x;
        out[y * halfW + x] = (plane[a] + plane[a + 1] + plane[a + fullW] + plane[a + fullW + 1] + bias) >> 2;
        bias ^= 3;
      }
    }
    return out;
  });
  // (jfdctint.c's jpeg_fdct_islow, then jcdctmgr.c's quantize: the divisor is the table's value × 8, rounded half up)
  const descale = (x: number, n: number) => (x + (1 << (n - 1))) >> n;
  const fdct = (block: Int32Array): void => {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 8; i++) {
        const at = (k: number) => (pass === 0 ? i * 8 + k : k * 8 + i);
        const d = Array.from({ length: 8 }, (_, k) => block[at(k)]);
        const tmp0 = d[0] + d[7];
        let tmp7 = d[0] - d[7];
        const tmp1 = d[1] + d[6];
        let tmp6 = d[1] - d[6];
        const tmp2 = d[2] + d[5];
        let tmp5 = d[2] - d[5];
        const tmp3 = d[3] + d[4];
        let tmp4 = d[3] - d[4];
        const tmp10 = tmp0 + tmp3;
        const tmp13 = tmp0 - tmp3;
        const tmp11 = tmp1 + tmp2;
        const tmp12 = tmp1 - tmp2;
        const shift = pass === 0 ? 13 - 2 : 13 + 2;
        block[at(0)] = pass === 0 ? (tmp10 + tmp11) << 2 : descale(tmp10 + tmp11, 2);
        block[at(4)] = pass === 0 ? (tmp10 - tmp11) << 2 : descale(tmp10 - tmp11, 2);
        let z1 = (tmp12 + tmp13) * 4433;
        block[at(2)] = descale(z1 + tmp13 * 6270, shift);
        block[at(6)] = descale(z1 + tmp12 * -15137, shift);
        z1 = tmp4 + tmp7;
        let z2 = tmp5 + tmp6;
        let z3 = tmp4 + tmp6;
        let z4 = tmp5 + tmp7;
        const z5 = (z3 + z4) * 9633;
        tmp4 *= 2446;
        tmp5 *= 16819;
        tmp6 *= 25172;
        tmp7 *= 12299;
        z1 *= -7373;
        z2 *= -20995;
        z3 = z3 * -16069 + z5;
        z4 = z4 * -3196 + z5;
        block[at(7)] = descale(tmp4 + z1 + z3, shift);
        block[at(5)] = descale(tmp5 + z2 + z4, shift);
        block[at(3)] = descale(tmp6 + z2 + z3, shift);
        block[at(1)] = descale(tmp7 + z1 + z4, shift);
      }
    }
  };
  const blockOf = (plane: Int32Array, planeW: number, bx: number, by: number, table: number[]): Int32Array => {
    const block = new Int32Array(64);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) block[y * 8 + x] = plane[(by * 8 + y) * planeW + bx * 8 + x] - 128;
    fdct(block);
    for (let i = 0; i < 64; i++) {
      const divisor = table[i] * 8;
      const q = Math.floor((Math.abs(block[i]) + (divisor >> 1)) / divisor);
      block[i] = block[i] < 0 ? -q : q;
    }
    return block;
  };
  // (jchuff.c: the bits, a 0 after each 0xFF byte, and the last byte filled with 1s)
  const out: number[] = [];
  let buffer = 0;
  let count = 0;
  const put = (code: number, length: number): void => {
    for (let i = length - 1; i >= 0; i--) {
      buffer = (buffer << 1) | ((code >> i) & 1);
      if (++count === 8) {
        out.push(buffer);
        if (buffer === 0xff) out.push(0);
        buffer = 0;
        count = 0;
      }
    }
  };
  const codes = { dc: HUFFMAN.dc.map(codesOf), ac: HUFFMAN.ac.map(codesOf) };
  const bitsOf = (v: number) => (v === 0 ? 0 : 32 - Math.clz32(Math.abs(v)));
  const lastDc = [0, 0, 0];
  const encode = (block: Int32Array, component: number): void => {
    const table = component === 0 ? 0 : 1;
    const diff = block[0] - lastDc[component];
    lastDc[component] = block[0];
    const dcBits = bitsOf(diff);
    put(...codes.dc[table].get(dcBits)!);
    if (dcBits) put(diff < 0 ? diff - 1 : diff, dcBits);
    let run = 0;
    for (let k = 1; k < 64; k++) {
      const v = block[NATURAL[k]];
      if (v === 0) {
        run++;
        continue;
      }
      for (; run > 15; run -= 16) put(...codes.ac[table].get(0xf0)!);
      const n = bitsOf(v);
      put(...codes.ac[table].get((run << 4) + n)!);
      put(v < 0 ? v - 1 : v, n);
      run = 0;
    }
    if (run > 0) put(...codes.ac[table].get(0)!);
  };
  // (jccoefct.c: the blocks of each MCU, four of Y, one of Cb and one of Cr; a block past the image's blocks is a
  // dummy one: no AC, the DC of the block before it)
  const lumaBlocksW = Math.ceil(width / 8);
  const lumaBlocksH = Math.ceil(height / 8);
  const dummy = (dc: number): Int32Array => {
    const block = new Int32Array(64);
    block[0] = dc;
    return block;
  };
  for (let my = 0; my < mcuRows; my++) {
    for (let mx = 0; mx < mcuCols; mx++) {
      const luma: Int32Array[] = [];
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          const bx = mx * 2 + x;
          const by = my * 2 + y;
          if (by >= lumaBlocksH) luma.push(dummy(luma[luma.length - 1][0]));
          else if (bx >= lumaBlocksW) luma.push(dummy(luma[luma.length - 1][0]));
          else luma.push(blockOf(planes[0], fullW, bx, by, quant[0]));
        }
      }
      for (const block of luma) encode(block, 0);
      encode(blockOf(chroma[0], halfW, mx, my, quant[1]), 1);
      encode(blockOf(chroma[1], halfW, mx, my, quant[1]), 2);
    }
  }
  if (count > 0) put(0x7f, 8 - count);
  // (jcmarker.c: SOI, JFIF, the two DQT, SOF0, the four DHT, SOS, the data and EOI)
  const word = (v: number) => [v >> 8, v & 0xff];
  const head: number[] = [0xff, 0xd8, 0xff, 0xe0, ...word(16), 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, ...word(96), ...word(96), 0, 0];
  quant.forEach((table, i) => head.push(0xff, 0xdb, ...word(67), i, ...NATURAL.map((n) => table[n])));
  head.push(0xff, 0xc0, ...word(17), 8, ...word(height), ...word(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  for (const [table, ac] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
    const t = (ac ? HUFFMAN.ac : HUFFMAN.dc)[table];
    head.push(0xff, 0xc4, ...word(2 + 1 + 16 + t.values.length), (ac << 4) | table, ...t.bits, ...t.values);
  }
  head.push(0xff, 0xda, ...word(12), 3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0);
  return Uint8Array.from([...head, ...out, 0xff, 0xd9]);
}

/** The image as Qt's XPM writer saves it (qxpmhandler.cpp's write_xpm_image, a premultiplied ARGB image): its colours
 *  named in the order they are first met, listed in the order of their ARGB value, "None" for a transparent one */
export function xpmOf(image: PixelData): Uint8Array {
  const { width, height, data } = image;
  const colors = new Map<number, number>();
  const pixels: number[] = [];
  for (let i = 0; i < width * height; i++) {
    const [r, g, b, a] = premultiplied(data, i * 4);
    const argb = ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
    if (!colors.has(argb)) colors.set(argb, colors.size);
    pixels.push(colors.get(argb)!);
  }
  let cpp = 1;
  for (let k = 64; colors.size > k; k *= 64) cpp++;
  const CODE = '.#abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const name = (index: number): string => {
    let out = '';
    let i = index;
    for (let place = cpp; place > 1; place--) {
      if (place === 2) {
        // ("the following 4 lines are a joke!": 0 and 64*44+21 swap)
        if (i === 0) i = 64 * 44 + 21;
        else if (i === 64 * 44 + 21) i = 0;
      }
      out = CODE[i % 64] + out;
      i = Math.floor(i / 64);
    }
    return CODE[i] + out;
  };
  const hex = (v: number) => v.toString(16).padStart(2, '0');
  const lines = [`"${width} ${height} ${colors.size} ${cpp}"`];
  for (const [argb, index] of [...colors].sort((a, b) => a[0] - b[0])) {
    lines.push(argb >>> 24 ? `"${name(index)} c #${hex((argb >> 16) & 0xff)}${hex((argb >> 8) & 0xff)}${hex(argb & 0xff)}"` : `"${name(index)} c None"`);
  }
  for (let y = 0; y < height; y++) lines.push(`"${pixels.slice(y * width, (y + 1) * width).map(name).join('')}"`);
  return new TextEncoder().encode(`/* XPM */\nstatic char *dummy[]={\n${lines.join(',\n')}};\n`);
}

/** Canvas.toDataURL's text for the canvas's pixels, in the type asked for ("image/png" when none) */
export function imageDataUrl(image: PixelData | null, mimeType: unknown = 'image/png'): string {
  const mime = String(mimeType ?? 'image/png').toLowerCase();
  const writers: Record<string, ((image: PixelData) => Uint8Array) | null> = {
    'image/png': pngOf,
    'image/bmp': bmpOf,
    'image/x-portable-pixmap': ppmOf,
    'image/jpeg': jpegOf,
    'image/xpm': xpmOf,
    // (a type Qt knows, but whose writer the app does not have: the save fails, and nothing follows the comma)
    'image/tiff': null,
  };
  if (!image || !image.width || !image.height || !(mime in writers)) return 'data:,';
  const write = writers[mime];
  if (!write) return `data:${mime};base64,`;
  const bytes = write(image);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(text)}`;
}
