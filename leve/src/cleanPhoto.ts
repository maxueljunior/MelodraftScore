// Item L30 of docs/LEVE.md: a photo without what the camera wrote next to it (the place, the day, the phone, a small copy,
// a second picture or a video after the end), before it is sent to help find what a conversion got wrong. The picture's own
// bytes are not touched: only what a decoder needs to draw it the same goes on, copied as it is, with the way the photo is
// turned written anew. What cannot be followed to its end gives null, and is then not sent: a list of what may stay, never
// of what must go.

/** The pieces of the photo that may go, in order; null when it is not a JPEG or a PNG that can be followed. */
export function cleanPhoto(bytes: Uint8Array): Uint8Array[] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return cleanJpeg(bytes);
  if (PNG.every((b, i) => bytes[i] === b)) return cleanPng(bytes);
  return null;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const text = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));

/** The way a photo is turned (Exif's Orientation, 1 to 8), from the TIFF block of its Exif; 1 when it says none. */
function orientation(tiff: Uint8Array): number {
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const little = text(tiff, 0, 2) === 'II';
  if (tiff.length < 14 || (!little && text(tiff, 0, 2) !== 'MM')) return 1;
  const at = view.getUint32(4, little);
  if (at + 2 > tiff.length) return 1;
  const count = view.getUint16(at, little);
  for (let i = 0; i < count; i++) {
    const entry = at + 2 + i * 12;
    if (entry + 12 > tiff.length) return 1;
    if (view.getUint16(entry, little) !== 0x0112) continue;
    const value = view.getUint16(entry + 8, little);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}

/** An Exif block with the orientation and nothing else. */
const turned = (value: number): number[] => [
  0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, // big-endian, the only directory at 8
  0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, // one entry: Orientation, a SHORT
  0, 0, 0, 0, // no other directory
];

const EXIF = [0x45, 0x78, 0x69, 0x66, 0, 0];

function cleanJpeg(bytes: Uint8Array): Uint8Array[] | null {
  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  let turn = false;
  let drawn = false;
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { // (a filler before a marker)
      at += 1;
      continue;
    }
    if (marker === 0xd9) {
      out.push(bytes.subarray(at, at + 2));
      return drawn ? out : null; // (what comes after the end of the picture stays behind)
    }
    if (at + 4 > bytes.length) return null;
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (end < at + 4 || end > bytes.length) return null;
    const segment = bytes.subarray(at, end);
    const head = text(segment, 4, 16);
    if (marker === 0xe1 && head.startsWith('Exif\0')) {
      const value = orientation(segment.subarray(10));
      if (value !== 1 && !turn) {
        const body = [...EXIF, ...turned(value)];
        out.push(new Uint8Array([0xff, 0xe1, 0, body.length + 2, ...body]));
        turn = true;
      }
    } else if (marker >= 0xe0 && marker <= 0xef) {
      // JFIF, the color profile, and Adobe's note of how the colors are kept: the picture would change without them
      if ((marker === 0xe0 && head.startsWith('JFIF\0')) || (marker === 0xe2 && head.startsWith('ICC_PROFILE\0')) || (marker === 0xee && head.startsWith('Adobe'))) out.push(segment);
    } else if (marker !== 0xfe) out.push(segment); // (a comment stays behind)
    at = end;
    if (marker !== 0xda) continue;
    // A scan: its coded lines, up to the next marker that is not one of their own
    drawn = true;
    while (at + 1 < bytes.length && !(bytes[at] === 0xff && bytes[at + 1] !== 0 && bytes[at + 1] !== 0xff && !(bytes[at + 1] >= 0xd0 && bytes[at + 1] <= 0xd7))) at += 1;
    // (a photo cut short: decoders draw what there is)
    if (at + 1 >= bytes.length) at = bytes.length;
    out.push(bytes.subarray(end, at));
  }
  return drawn ? out : null;
}

/** What a PNG needs to be drawn the same: its header, colors and picture. The texts, the date and a second image do not go. */
const PNG_STAYS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'bKGD', 'pHYs']);

function cleanPng(bytes: Uint8Array): Uint8Array[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Uint8Array[] = [bytes.subarray(0, 8)];
  let turn = false;
  let drawn = false;
  for (let at = 8; at + 12 <= bytes.length;) {
    const end = at + 12 + view.getUint32(at);
    if (end > bytes.length) return null;
    const kind = text(bytes, at + 4, at + 8);
    if (kind === 'eXIf' && !turn) {
      const value = orientation(bytes.subarray(at + 8, end - 4));
      if (value !== 1) out.push(pngChunk('eXIf', turned(value)));
      turn = true;
    }
    if (PNG_STAYS.has(kind)) out.push(bytes.subarray(at, end));
    if (kind === 'IDAT') drawn = true;
    if (kind === 'IEND') return drawn ? out : null;
    at = end;
  }
  return null;
}

function pngChunk(kind: string, data: number[]): Uint8Array {
  const body = [...kind].map((c) => c.charCodeAt(0)).concat(data);
  let crc = ~0;
  for (const b of body) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(body, 4);
  view.setUint32(8 + data.length, ~crc >>> 0);
  return chunk;
}
