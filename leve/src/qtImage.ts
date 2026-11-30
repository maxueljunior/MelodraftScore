// The images a browser does not read, or reads otherwise, decoded as the desktop app's Qt 6.10.2 decodes them (item
// L4t of docs/LEVE.md): PBM, PGM and PPM (src/gui/image/qppmhandler.cpp), XBM (qxbmhandler.cpp), XPM
// (qxpmhandler.cpp), and ICO (the qico plugin, src/plugins/imageformats/ico/qicohandler.cpp), of which Qt reads the
// first icon where a browser takes the largest. The engine reads only their size (leveimages.cpp); the engine worker
// gives the page a PNG of each (engine.worker.ts), and the PDF and the SVG exports decode them here. Downloaded only
// for a page with such an image, and the XPM colour names (qtXpmColors.ts) only for an XPM image with one.
//
// Qt's files are LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only; here under GPL-3.0.
// Also imported by the Node tools (Node strips the types): only erasable TypeScript here.
import { pngBytes } from './pngBytes.ts';

/** An image's pixels, 8-bit RGBA, not premultiplied. */
export interface QtPixels {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

/** What Qt decodes of `bytes`: its pixels, or for an ICO whose first icon is a PNG that PNG (Qt's PNG reader, as the
 *  browser's, reads it); null where Qt gives no image (nothing is drawn). */
export async function decodeQtImage(bytes: Uint8Array): Promise<QtPixels | { png: Uint8Array } | null> {
  if (bytes.length >= 2 && bytes[0] === 0 && bytes[1] === 0) return readIco(bytes);
  if (latin1(bytes, 0, 6) === '/* XPM') return readXpm(bytes);
  if (bytes[0] === 0x50 && bytes[1] >= 0x31 && bytes[1] <= 0x36) return readPnm(bytes);
  return readXbm(bytes);
}

/** A PNG of what Qt decodes of `bytes` (an ICO's own PNG icon as it is); null where Qt gives no image. */
export async function qtImagePng(bytes: Uint8Array): Promise<Uint8Array | null> {
  const image = await decodeQtImage(bytes);
  if (!image) return null;
  return 'png' in image ? image.png : pngBytes(image.rgba, image.width, image.height);
}

const latin1 = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
/** ascii_isspace: space, and tab to carriage return. */
const isSpace = (c: number) => c === 0x20 || (c >= 0x09 && c <= 0x0d);

/** An image of `width` × `height`, each pixel from `pixel(x, y)` as Qt's QRgb (0xAARRGGBB). */
function pixels(width: number, height: number, pixel: (x: number, y: number) => number): QtPixels {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const v = pixel(x, y);
      const at = (y * width + x) * 4;
      rgba[at] = (v >>> 16) & 0xff;
      rgba[at + 1] = (v >>> 8) & 0xff;
      rgba[at + 2] = v & 0xff;
      rgba[at + 3] = v >>> 24;
    }
  }
  return { width, height, rgba };
}

const rgb = (r: number, g: number, b: number) => (0xff000000 | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0;
const GRAY = (v: number) => rgb(v, v, v);
/** QRgba64::toArgb32's rounding of a 16-bit channel to 8 bits. */
const to8 = (v: number) => ((v + 128 - ((v + 128) >>> 8)) >>> 8) & 0xff;
/** QRgba64::fromRgba64(r, g, b, 0xffff).toArgb32(), the channels cut to 16 bits as quint16 cuts them. */
const rgb64 = (r: number, g: number, b: number) => rgb(to8(r & 0xffff), to8(g & 0xffff), to8(b & 0xffff));

// --- PBM, PGM, PPM (qppmhandler.cpp)

/** read_pbm_int: the next number, after spaces and comments; -1 on overflow; `ok` false where none was read. */
function pnmInt(b: Uint8Array, r: { at: number; ok: boolean }, maxDigits = -1): number {
  let val = -1;
  let overflow = false;
  const discardLine = () => {
    while (r.at < b.length && b[r.at++] !== 0x0a);
  };
  while (r.at < b.length) {
    const c = b[r.at++];
    const digit = c >= 0x30 && c <= 0x39;
    if (val !== -1) {
      if (digit) {
        const v = c - 0x30;
        if (val <= Math.floor((0x7fffffff - v) / 10)) val = 10 * val + v;
        else overflow = true;
        if (maxDigits > 0 && --maxDigits === 0) break;
        continue;
      }
      if (c === 0x23) discardLine();
      break;
    }
    if (digit) val = c - 0x30;
    else if (isSpace(c)) continue;
    else if (c === 0x23) discardLine();
    else break;
    if (maxDigits > 0 && --maxDigits === 0) break;
  }
  if (val < 0) r.ok = false;
  return overflow ? -1 : val;
}

/** scale_pbm_color: each channel to 16 bits of `mx`, then to 8. */
const scaled = (mx: number, rv: number, gv: number, bv: number) =>
  rgb64(Math.floor(((rv & 0xffff) * 0xffff) / mx), Math.floor(((gv & 0xffff) * 0xffff) / mx), Math.floor(((bv & 0xffff) * 0xffff) / mx));

/** read_pbm_header and read_pbm_body. PBM is Format_Mono (1 black, 0 white), PGM Grayscale8, PPM RGB32. */
function readPnm(b: Uint8Array): QtPixels | null {
  if (b.length < 3 || !isSpace(b[2])) return null;
  const type = b[1] - 0x30;
  const r = { at: 3, ok: true };
  const w = pnmInt(b, r);
  const h = pnmInt(b, r);
  const mcc = type === 1 || type === 4 ? 1 : pnmInt(b, r);
  if (!r.ok || w <= 0 || w > 32767 || h <= 0 || h > 32767 || mcc <= 0 || mcc > 0xffff) return null;
  const out = new Uint32Array(w * h);
  if (type === 1 || type === 4) {
    // One bit a pixel, the first the highest, each row in whole bytes.
    const bpl = Math.floor((w + 7) / 8);
    for (let y = 0; y < h && r.ok; y += 1) {
      let bitsLeft = w;
      for (let n = 0; n < bpl && r.ok; n += 1) {
        let byte = 0;
        if (type === 4) {
          if (r.at >= b.length) return null;
          byte = b[r.at++];
        } else {
          for (let i = 0; i < 8; i += 1) byte = (byte << 1) | (i < bitsLeft ? pnmInt(b, r, 1) & 1 : 0);
        }
        bitsLeft -= 8;
        for (let i = 0; i < 8 && n * 8 + i < w; i += 1) out[y * w + n * 8 + i] = byte & (0x80 >> i) ? rgb(0, 0, 0) : rgb(255, 255, 255);
      }
    }
  } else if (type === 2 || type === 5) {
    const wide = type === 5 && mcc > 255;
    if (type === 5 && b.length - r.at < w * h * (wide ? 2 : 1)) return null;
    for (let i = 0; i < w * h && r.ok; i += 1) {
      let v: number;
      if (type === 5) {
        v = wide ? Math.floor(((b[r.at] << 8) | b[r.at + 1]) * 255 / mcc) : mcc < 255 ? Math.floor((b[r.at] * 255) / mcc) : b[r.at];
        r.at += wide ? 2 : 1;
      } else {
        const read = pnmInt(b, r);
        v = mcc === 255 ? read : Math.floor(((read & 0xffff) * 255) / mcc);
      }
      out[i] = GRAY(v & 0xff);
    }
  } else {
    const wide = mcc >= 256;
    if (type === 6 && b.length - r.at < w * h * (wide ? 6 : 3)) return null;
    for (let i = 0; i < w * h && r.ok; i += 1) {
      if (type === 6) {
        if (!wide) {
          const [rv, gv, bv] = [b[r.at], b[r.at + 1], b[r.at + 2]];
          out[i] = mcc === 255 ? rgb(rv, gv, bv) : scaled(mcc, rv, gv, bv);
          r.at += 3;
        } else {
          const [rv, gv, bv] = [0, 2, 4].map((k) => (b[r.at + k] << 8) | b[r.at + k + 1]);
          out[i] = mcc === 0xffff ? rgb64(rv, gv, bv) : scaled(mcc, rv, gv, bv);
          r.at += 6;
        }
      } else {
        const rv = pnmInt(b, r);
        const gv = pnmInt(b, r);
        const bv = pnmInt(b, r);
        out[i] = mcc === 255 ? rgb(rv, gv, bv) : scaled(mcc, rv, gv, bv);
      }
    }
  }
  if (!r.ok) return null;
  return pixels(w, h, (x, y) => out[y * w + x]);
}

// --- XBM (qxbmhandler.cpp)

/** read_xbm_header and read_xbm_body, each line as QIODevice::readLine reads it into 300 bytes. Format_MonoLSB: the
 *  lowest bit the first pixel, 1 black, 0 white, and white where the data ends early. */
function readXbm(b: Uint8Array): QtPixels | null {
  const buflen = 300;
  let at = 0;
  let line = '';
  const readLine = (): number => {
    if (at >= b.length) return -1;
    const from = at;
    while (at < b.length && at - from < buflen - 1) if (b[at++] === 0x0a) break;
    line = latin1(b, from, at);
    return at - from;
  };
  let total = 0;
  let read = 0;
  do {
    read = readLine();
    if (read <= 0 || read >= buflen - 1) return null;
    total += read;
    if (total >= 4096) return null;
  } while (line[0] !== '#');
  // "#define <name> <number>": the number as QByteArray::toInt reads it, spaces around it allowed.
  const define = (len: number): number => {
    const s = line.slice(0, Math.max(0, len));
    if (!s.startsWith('#define')) return 0;
    let i = 7;
    while (s[i] === ' ' || s[i] === '\t') i += 1;
    while (i < s.length && /[A-Za-z0-9_.]/.test(s[i])) i += 1;
    while (s[i] === ' ' || s[i] === '\t') i += 1;
    const m = /^[\t\n\v\f\r ]*([+-]?\d+)[\t\n\v\f\r ]*(?:\0|$)/.exec(s.slice(i));
    const v = m ? Number(m[1]) : 0;
    return v > 0x7fffffff || v < -0x80000000 ? 0 : v;
  };
  const w = define(read - 1);
  read = readLine();
  if (read <= 0) return null;
  const h = define(read - 1);
  if (w <= 0 || w > 32767 || h <= 0 || h > 32767) return null;
  let hex = -1;
  do {
    if (readLine() <= 0) return null;
    hex = line.indexOf('0x');
  } while (hex < 0);
  const bpl = Math.floor((w + 7) / 8);
  const data = new Uint8Array(bpl * h);
  const fromHex = (c: string) => (/[0-9a-fA-F]/.test(c) ? parseInt(c, 16) : -1);
  for (let done = 0; done < data.length; ) {
    if (hex >= 0 && hex + 3 < line.length) {
      const hi = fromHex(line[hex + 2]);
      const lo = fromHex(line[hex + 3]);
      if (hi < 0 || lo < 0) return null;
      data[done++] = hi * 16 + lo;
      hex = line.indexOf('0x', hex + 2);
    } else {
      if (readLine() <= 0) break;
      hex = line.indexOf('0x');
    }
  }
  return pixels(w, h, (x, y) => (data[y * bpl + (x >> 3)] & (1 << (x & 7)) ? rgb(0, 0, 0) : rgb(255, 255, 255)));
}

// --- XPM (qxpmhandler.cpp)

let namedColors: Map<string, number> | null = null;

/** qt_get_hex_rgb: #RGB, #RRGGBB, #AARRGGBB, #RRRGGGBBB or #RRRRGGGGBBBB, through QRgba64; null for another. */
function hexColor(name: string): number | null {
  const s = name.slice(1);
  const hex = (from: number, n: number) => (/^[0-9a-fA-F]+$/.test(s.slice(from, from + n)) && n > 0 ? parseInt(s.slice(from, from + n), 16) : -1);
  let a = 65535;
  let r: number, g: number, b: number;
  if (s.length === 12) [r, g, b] = [hex(0, 4), hex(4, 4), hex(8, 4)];
  else if (s.length === 9) {
    [r, g, b] = [hex(0, 3), hex(3, 3), hex(6, 3)];
    if (r === -1 || g === -1 || b === -1) return null;
    [r, g, b] = [r, g, b].map((v) => (v << 4) | (v >> 8));
  } else if (s.length === 8) [a, r, g, b] = [hex(0, 2) * 0x101, hex(2, 2) * 0x101, hex(4, 2) * 0x101, hex(6, 2) * 0x101];
  else if (s.length === 6) [r, g, b] = [hex(0, 2) * 0x101, hex(2, 2) * 0x101, hex(4, 2) * 0x101];
  else if (s.length === 3) [r, g, b] = [hex(0, 1) * 0x1111, hex(1, 1) * 0x1111, hex(2, 1) * 0x1111];
  else return null;
  if ([r, g, b, a].some((v) => v < 0 || v > 65535)) return null;
  return ((to8(a) << 24) | (to8(r) << 16) | (to8(g) << 8) | to8(b)) >>> 0;
}

/** xpmHash: each character a byte up, in 32 bits; `signed` as the pixels' char* (a byte from 0x80 a negative char). */
function xpmHash(key: Uint8Array, signed: boolean): number {
  let h = 0;
  for (const c of key) {
    if (c === 0) break;
    h = ((h << 8) + (signed && c >= 0x80 ? 0xffffff00 | c : c)) >>> 0;
  }
  return h;
}

/** QXpmHandler::read: read_xpm_header and read_xpm_body. Up to 256 colours, Format_Indexed8 (None transparent);
 *  more, RGB32 or ARGB32 with a None. A pixel whose characters no colour has is colour 0. */
async function readXpm(b: Uint8Array): Promise<QtPixels | null> {
  let at = 0;
  // read_xpm_string: skip to a quote, read to the next.
  const next = (): Uint8Array | null => {
    const open = b.indexOf(0x22, at);
    if (open < 0) return null;
    const close = b.indexOf(0x22, open + 1);
    if (close < 0) return null;
    at = close + 1;
    return b.subarray(open + 1, close);
  };
  const header = next();
  if (!header) return null;
  // sscanf "%d %d %d %d": each number with all its digits, spaces (C's isspace) before it.
  const n = '[\\t\\n\\v\\f\\r ]*([+-]?\\d+)(?!\\d)';
  const numbers = new RegExp(`^${n}${n}${n}${n}`).exec(latin1(header, 0, header.length));
  if (!numbers) return null;
  const [w, h, ncols, cpp] = numbers.slice(1).map(Number);
  if (w <= 0 || w > 32767 || h <= 0 || h > 32767 || ncols <= 0 || ncols > 64 * 64 * 64 * 64 || cpp <= 0 || cpp > 15) return null;
  const indexed = ncols <= 256;
  const table: number[] = [];
  const colorMap = new Map<number, number>();
  let transparency = false;
  for (let current = 0; current < ncols; current += 1) {
    const spec = next();
    if (!spec) return null;
    const key = xpmHash(spec.subarray(0, cpp), false);
    // buf.mid(cpp).simplified().trimmed().toLower().split(' ')
    const tokens = latin1(spec, Math.min(cpp, spec.length), spec.length).replace(/[A-Z]/g, (c) => c.toLowerCase()).split(/[\t\n\v\f\r ]+/).filter(Boolean);
    let i = ['c', 'g', 'g4', 'm'].map((k) => tokens.indexOf(k)).find((k) => k >= 0) ?? -1;
    if (i < 0) return null;
    let color = '';
    while (++i < tokens.length && !['c', 'g', 'g4', 'm', 's'].includes(tokens[i])) color += tokens[i];
    if (!color) return null;
    if (color === 'none') {
      transparency = true;
      if (indexed) table[current] = 0;
      colorMap.set(key, indexed ? current : 0);
      continue;
    }
    // ImageMagick's alpha left out: #RRGGBBAA (or so) to its first three quarters.
    if ((color.length - 1) % 3 && color[0] === '#') color = color.slice(0, Math.floor((color.length - 1) / 4) * 3 + 1);
    let value: number | null;
    if (color[0] === '#') value = hexColor(color);
    else {
      if (!namedColors) {
        const { XPM_COLORS } = await import('./qtXpmColors.ts');
        const words = XPM_COLORS.split(' ');
        namedColors = new Map();
        for (let k = 0; k < words.length; k += 2) namedColors.set(words[k], parseInt(words[k + 1], 16));
      }
      value = namedColors.get(color) ?? null;
    }
    const argb = (0xff000000 | (value ?? 0)) >>> 0;
    if (indexed) table[current] = argb;
    colorMap.set(key, indexed ? current : argb);
  }
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const row = next();
    if (!row) return null;
    let x = 0;
    for (let d = 0; x < w && (cpp === 1 ? d < row.length : d + cpp <= row.length); x += 1, d += cpp) {
      const v = colorMap.get(xpmHash(row.subarray(d, d + cpp), true)) ?? 0;
      // An Indexed8 image takes the index's last byte; colour 0 for a pixel past the table.
      out[y * w + x] = indexed ? (table[v & 0xff] ?? 0) : v;
    }
    for (; x < w; x += 1) out[y * w + x] = indexed ? (table[0] ?? 0) : 0;
  }
  // RGB32 (more than 256 colours, none of them None) is opaque.
  const opaque = !indexed && !transparency;
  return pixels(w, h, (x, y) => (opaque ? (out[y * w + x] | 0xff000000) >>> 0 : out[y * w + x]));
}

// --- ICO (qicohandler.cpp)

const le16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const le32 = (b: Uint8Array, at: number) => (le16(b, at) | (le16(b, at + 2) << 16)) >>> 0;

/** ICOReader::canRead and iconAt(0): a PNG icon as it is; a BMP icon with 1, 4, 8, 24 or 32 bits, its rows bottom up,
 *  then (but for 32 bits, which have their alpha) the 1-bit mask that makes a pixel transparent. */
function readIco(b: Uint8Array): QtPixels | { png: Uint8Array } | null {
  if (b.length < 22) return null;
  const type = le16(b, 2);
  if (type !== 1 && type !== 2) return null;
  const cursor = type === 2;
  const e = 6;
  if (b[e + 3] !== 0 || (le16(b, e + 4) > 1 && !cursor) || (le16(b, e + 6) > 32 && !cursor) || le32(b, e + 8) < 40) return null;
  if (le16(b, 4) === 0) return null;
  const bytes = le32(b, e + 8);
  const offset = le32(b, e + 12);
  if (offset > b.length || bytes > b.length - offset) return null;
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (PNG.every((v, i) => b[offset + i] === v)) return { png: b.subarray(offset, offset + bytes) };
  const nbits = le16(b, offset + 14) || le16(b, e + 6);
  const depth = nbits === 32 || nbits === 24 || nbits === 16 ? 32 : nbits === 8 || nbits === 4 ? 8 : nbits === 1 ? 1 : 0;
  if (!depth || nbits === 16) return null;
  const ncolors = depth === 32 ? 0 : le32(b, offset + 32) || 1 << nbits;
  if (ncolors > 256) return null;
  const w = b[e] || le32(b, offset + 4) | 0;
  const h = b[e + 1] || Math.floor(le32(b, offset + 8) / 2) | 0;
  if (w <= 0 || h <= 0 || w > 256 || h > 256) return null;
  let at = offset + 40;
  const read = (n: number): Uint8Array | null => {
    if (at + n > b.length) return null;
    const out = b.subarray(at, at + n);
    at += n;
    return out;
  };
  const palette: number[] = [];
  for (let i = 0; i < ncolors; i += 1) {
    const c = read(4);
    if (!c) return null;
    palette.push(rgb(c[2], c[1], c[0]));
  }
  // An index past the colour table takes its last colour (Qt's conversion from Indexed8).
  const color = (i: number) => palette[Math.min(i, palette.length - 1)];
  const mono = nbits === 1 && ncolors === 2;
  const out = new Uint32Array(w * h);
  for (let y = h - 1; y >= 0; y -= 1) {
    if (nbits === 1) {
      // Format_Mono reads bits (its rows 32-bit aligned); with another number of colours, Format_Indexed8 reads bytes.
      const row = read(mono ? Math.floor((w + 31) / 32) * 4 : (w + 3) & ~3);
      if (!row) return null;
      for (let x = 0; x < w; x += 1) out[y * w + x] = color(mono ? (row[x >> 3] >> (7 - (x & 7))) & 1 : row[x]);
    } else if (nbits === 4) {
      const row = read(Math.floor((w + 7) / 8) * 4);
      if (!row) return null;
      for (let x = 0; x < w; x += 1) out[y * w + x] = color(x & 1 ? row[x >> 1] & 0x0f : row[x >> 1] >> 4);
    } else if (nbits === 8) {
      const row = read((w + 3) & ~3);
      if (!row) return null;
      for (let x = 0; x < w; x += 1) out[y * w + x] = color(row[x]);
    } else {
      const row = read(Math.floor((w * nbits + 31) / 32) * 4);
      if (!row) return null;
      const step = nbits / 8;
      for (let x = 0; x < w; x += 1) {
        const p = x * step;
        out[y * w + x] = nbits === 24 ? rgb(row[p + 2], row[p + 1], row[p]) : (((row[p + 3] << 24) | (row[p + 2] << 16) | (row[p + 1] << 8) | row[p]) >>> 0);
      }
    }
  }
  if (nbits !== 32) {
    // setAlphaChannel with the mask: a set bit transparent.
    const bpl = Math.floor((w + 31) / 32) * 4;
    for (let y = h - 1; y >= 0; y -= 1) {
      const row = read(bpl);
      if (!row) return null;
      for (let x = 0; x < w; x += 1) if ((row[x >> 3] >> (7 - (x & 7))) & 1) out[y * w + x] = 0;
    }
  }
  return pixels(w, h, (x, y) => out[y * w + x]);
}
