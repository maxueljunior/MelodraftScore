// A zip whose files are stored as they are (a .mscz is compressed already), written and read back: the file of
// keptData.ts. Reading checks each file's size and CRC-32, so a file cut short or changed on the way is refused whole.
import { zipEntries } from './scoreVersion';

let table: Uint32Array | null = null;
export function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const LOCAL = 30;
const CENTRAL = 46;

export function writeZip(files: { name: string; bytes: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const list = files.map(({ name, bytes }) => ({ name: new TextEncoder().encode(name), bytes, crc: crc32(bytes), at: 0 }));
  const size = list.reduce((sum, f) => sum + LOCAL + CENTRAL + 2 * f.name.length + f.bytes.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  // What the two headers of a file have in common: version 2.0, names in UTF-8, stored, 1980-01-01, the CRC and sizes
  const common = (at: number, f: (typeof list)[number]) => {
    view.setUint16(at, 20, true);
    view.setUint16(at + 2, 0x0800, true);
    view.setUint16(at + 8, 0x21, true);
    view.setUint32(at + 10, f.crc, true);
    view.setUint32(at + 14, f.bytes.length, true);
    view.setUint32(at + 18, f.bytes.length, true);
    view.setUint16(at + 22, f.name.length, true);
  };
  let at = 0;
  for (const f of list) {
    f.at = at;
    view.setUint32(at, 0x04034b50, true);
    common(at + 4, f);
    out.set(f.name, at + LOCAL);
    out.set(f.bytes, at + LOCAL + f.name.length);
    at += LOCAL + f.name.length + f.bytes.length;
  }
  const start = at;
  for (const f of list) {
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, 20, true);
    common(at + 6, f);
    view.setUint32(at + 42, f.at, true);
    out.set(f.name, at + CENTRAL);
    at += CENTRAL + f.name.length;
  }
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, list.length, true);
  view.setUint16(at + 10, list.length, true);
  view.setUint32(at + 12, at - start, true);
  view.setUint32(at + 16, start, true);
  return out;
}

/** The files of a zip written by writeZip, by name, each a view of `zip`; throws when anything does not match. */
export function readZip(zip: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const files = new Map<string, Uint8Array>();
  for (const { name, method, size, local } of zipEntries(zip)) {
    if (method !== 0 || files.has(name) || view.getUint32(local, true) !== 0x04034b50) throw new Error(`not a stored file: ${name}`);
    const start = local + LOCAL + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const bytes = zip.subarray(start, start + size);
    if (bytes.length !== size || crc32(bytes) !== view.getUint32(local + 14, true)) throw new Error(`damaged: ${name}`);
    files.set(name, bytes);
  }
  return files;
}
