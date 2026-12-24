// Item L30 of docs/LEVE.md: a photo without what the camera wrote in it (leve/src/cleanPhoto.ts), before it is sent with
// what went wrong in a conversion. That it is drawn the same is seen in the browser (tests/e2e/leveConvert.spec.ts).
import { describe, expect, it } from 'vitest';
import { cleanPhoto } from '../../leve/src/cleanPhoto';

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
/** An Exif block with the camera's name, the orientation and a place */
const exif = (turn: number, little: boolean) => {
  const n16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const n32 = (n: number) => (little ? [...n16(n & 0xffff), 0, 0] : [0, 0, ...n16(n & 0xffff)]);
  const entry = (tag: number, type: number, count: number, value: number[]) => [...n16(tag), ...n16(type), ...n32(count), ...value];
  return [...ascii('Exif'), 0, 0, ...ascii(little ? 'II' : 'MM'), ...n16(42), ...n32(8), ...n16(3),
    ...entry(0x010f, 2, 4, ascii('Fone')), ...entry(0x0112, 3, 1, [...n16(turn), 0, 0]), ...entry(0x8825, 4, 1, n32(50)), ...n32(0), ...ascii('GPS 23.5S 46.6W')];
};
const JFIF = segment(0xe0, [...ascii('JFIF'), 0, 1, 1, 1, 0, 72, 0, 72, 0, 0]);
const ICC = segment(0xe2, [...ascii('ICC_PROFILE'), 0, 1, 1, 9, 9]);
const ADOBE = segment(0xee, [...ascii('Adobe'), 0, 100, 0, 0, 0, 0, 1]);
const TABLES = [...segment(0xdb, [0, 1, 2]), ...segment(0xc0, [8, 0, 1, 0, 1, 1]), ...segment(0xc4, [0, 5])];
const SCAN = [...segment(0xda, [1, 1, 0, 0, 63, 0]), 7, 0xff, 0, 8, 0xff, 0xd3, 9];
const END = [0xff, 0xd9];
const clean = (bytes: number[]) => cleanPhoto(Uint8Array.from(bytes))?.flatMap((p) => [...p]) ?? null;
const words = (bytes: number[] | null) => String.fromCharCode(...bytes!);

describe('a photo without what the camera wrote in it', () => {
  it.each([true, false])('a JPEG goes with its picture, colors and turn, and no place, phone, text or second picture (little-endian: %s)', (little) => {
    const second = [0xff, 0xd8, ...segment(0xe1, exif(1, little)), ...SCAN, ...END];
    const out = clean([0xff, 0xd8, ...JFIF, ...segment(0xe1, exif(6, little)), ...segment(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0<GPSLatitude>')), ...ICC,
      ...segment(0xe2, ascii('MPF\0')), ...segment(0xed, ascii('Photoshop 3.0\0Cidade')), ...ADOBE, ...segment(0xfe, ascii('Maria')), ...TABLES, ...SCAN, ...SCAN, ...END, ...second, ...ascii('ftypmp42')]);
    expect(words(out)).not.toMatch(/GPS|Fone|Maria|Cidade|MPF|ftyp/);
    const turned = segment(0xe1, [...ascii('Exif'), 0, 0, ...ascii('MM'), 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
    expect(out).toEqual([0xff, 0xd8, ...JFIF, ...turned, ...ICC, ...ADOBE, ...TABLES, ...SCAN, ...SCAN, ...END]);
    // (once clean, it stays as it is)
    expect(clean(out!)).toEqual(out);
  });

  it('a JPEG that is not turned has no Exif at all, and one cut short goes as far as it goes', () => {
    expect(clean([0xff, 0xd8, ...segment(0xe1, exif(1, true)), ...TABLES, ...SCAN, ...END])).toEqual([0xff, 0xd8, ...TABLES, ...SCAN, ...END]);
    expect(clean([0xff, 0xd8, ...TABLES, ...SCAN])).toEqual([0xff, 0xd8, ...TABLES, ...SCAN]);
  });

  it('a PNG goes with its picture and its turn, and no text, date or what comes after its end', () => {
    const chunk = (kind: string, data: number[]) => [0, 0, 0, data.length, ...ascii(kind), ...data, 1, 2, 3, 4];
    const head = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [1, 2])];
    const rest = [...chunk('IDAT', [5, 6]), ...chunk('IDAT', [7]), ...chunk('IEND', [])];
    const out = clean([...head, ...chunk('tEXt', ascii('Author\0Maria')), ...chunk('iTXt', ascii('GPS')), ...chunk('tIME', [1]), ...chunk('pHYs', [3]), ...chunk('eXIf', exif(8, false).slice(6)), ...rest, ...ascii('GPS')]);
    expect(words(out)).not.toMatch(/GPS|Maria|Fone|tIME/);
    expect(out!.slice(0, head.length + 13)).toEqual([...head, ...chunk('pHYs', [3])]);
    expect(out!.slice(-rest.length)).toEqual(rest);
    expect(out!.slice(head.length + 13, head.length + 21)).toEqual([0, 0, 0, 26, ...ascii('eXIf')]);
    expect(clean([...head, ...chunk('tEXt', ascii('a')), ...rest])).toEqual([...head, ...rest]);
  });

  it('gives nothing of what it cannot follow, rather than send it as it is', () => {
    expect(clean(ascii('%PDF-1.7'))).toBeNull();
    expect(clean([0xff, 0xd8, ...JFIF, 0, 1, 2])).toBeNull();
    expect(clean([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1])).toBeNull();
    expect(clean([0xff, 0xd8, 0xff, 0xe1, 0, 0, ...SCAN])).toBeNull();
    expect(clean([0xff, 0xd8, ...JFIF, ...END])).toBeNull();
    expect(clean([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xff, 0xff, 0xff, ...ascii('IDAT'), 1, 2, 3, 4, 5])).toBeNull();
    expect(clean([])).toBeNull();
  });
});
