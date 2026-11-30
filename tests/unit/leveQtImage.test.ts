// The images only the desktop's Qt reads (item L4t of docs/LEVE.md): qtImage.ts decodes PBM, PGM, PPM, XBM, XPM and
// the first icon of an ICO as Qt 6.10.2's handlers do. tests/fixtures/canvas/qt-images.mscz has one of each, checked
// against the desktop app's own decoding (its SVG export), pixel by pixel; these are the handlers' corners.
import { describe, expect, it } from 'vitest';
import { imageType, isQtImage } from '../../leve/src/draw';
import { decodeQtImage, qtImagePng, type QtPixels } from '../../leve/src/qtImage';

const enc = (...parts: (string | number[])[]) => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const u16 = (v: number) => [v & 255, v >> 8];
const u32 = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];

async function pixelsOf(bytes: Uint8Array): Promise<QtPixels> {
  const image = await decodeQtImage(bytes);
  if (!image || 'png' in image) throw new Error('no pixels');
  return image;
}
/** Each pixel as #rrggbbaa. */
const hex = (image: QtPixels) =>
  Array.from({ length: image.width * image.height }, (_, i) => '#' + [...image.rgba.subarray(i * 4, i * 4 + 4)].map((v) => v.toString(16).padStart(2, '0')).join(''));

/** An ICO whose first icon is `first`, a BMP icon with a 40-byte header, and a 32 x 32 second icon. */
function ico(w: number, h: number, bits: number, body: number[], colors = 0): Uint8Array {
  const header = [...u32(40), ...u32(w), ...u32(h * 2), ...u16(1), ...u16(bits), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(colors), ...u32(0)];
  const first = [...header, ...body];
  const second = [...u32(40), ...u32(32), ...u32(64), ...u16(1), ...u16(32), ...new Array(24).fill(0), ...new Array(32 * 32 * 4).fill(255)];
  const dir = [...u16(0), ...u16(1), ...u16(2)];
  dir.push(w, h, 0, 0, ...u16(1), ...u16(bits), ...u32(first.length), ...u32(6 + 32));
  dir.push(32, 32, 0, 0, ...u16(1), ...u16(32), ...u32(second.length), ...u32(6 + 32 + first.length));
  return new Uint8Array([...dir, ...first, ...second]);
}

describe('the formats only Qt reads (L4t)', () => {
  it('are told apart from those a browser reads', () => {
    expect(isQtImage(enc('P1 1 1 1'))).toBe(true);
    expect(isQtImage(enc('/* XPM */'))).toBe(true);
    expect(isQtImage(enc('#define a_width 1'))).toBe(true);
    expect(isQtImage(enc([0, 0, 1, 0]))).toBe(true);
    expect(isQtImage(enc([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isQtImage(enc('<svg'))).toBe(false);
    expect(imageType(enc('BM'))).toBe('image/bmp');
  });

  it('reads PBM in ASCII and raw, with comments, 1 black', async () => {
    expect(hex(await pixelsOf(enc('P1\n# a comment\n3 2\n1 0 1\n0 1 0\n')))).toEqual(['#000000ff', '#ffffffff', '#000000ff', '#ffffffff', '#000000ff', '#ffffffff']);
    // ASCII bits one digit each, read as their lowest bit (a 3 is 1); raw bits from the highest.
    expect(hex(await pixelsOf(enc('P1 3 1 031')))).toEqual(['#ffffffff', '#000000ff', '#000000ff']);
    expect(hex(await pixelsOf(enc('P4 9 1\n', [0b10000000, 0b10000000])))).toEqual(['#000000ff', ...Array(7).fill('#ffffffff'), '#000000ff']);
    expect(await decodeQtImage(enc('P4 9 2\n', [0, 0, 0]))).toBeNull();
  });

  it('scales PGM and PPM to their maximum value as Qt does', async () => {
    // (v * 255) / max, cut; 16 bits to 8 by QRgba64's rounding.
    expect(hex(await pixelsOf(enc('P2 3 1 15 0 7 15')))).toEqual(['#000000ff', '#777777ff', '#ffffffff']);
    expect(hex(await pixelsOf(enc('P5 2 1 1000\n', [0x01, 0xf4, 0x03, 0xe8])))).toEqual(['#7f7f7fff', '#ffffffff']);
    expect(hex(await pixelsOf(enc('P3 1 1 100 50 100 0')))).toEqual(['#7fff00ff']);
    expect(hex(await pixelsOf(enc('P6 1 1 65535\n', [0x80, 0x80, 0x00, 0x7f, 0xff, 0xff])))).toEqual(['#8000ffff']);
    expect(await decodeQtImage(enc('P3 2 1 255 1 2 3 4 5'))).toBeNull();
    expect(await decodeQtImage(enc('P7 1 1 255'))).toBeNull();
  });

  it('reads XBM bits from the lowest, white where the data ends', async () => {
    const xbm = enc('/* a comment */\n#define t_width 9\n#define t_height 2\nstatic char t_bits[] = {\n 0x01, 0x01,\n 0x80 };\n');
    expect(hex(await pixelsOf(xbm))).toEqual([
      '#000000ff', ...Array(7).fill('#ffffffff'), '#000000ff',
      ...Array(7).fill('#ffffffff'), '#000000ff', '#ffffffff',
    ]);
    expect(await decodeQtImage(enc('#define t_width 8\n#define t_height 1\n{ 0xg1 };\n'))).toBeNull();
    expect(await decodeQtImage(enc('#define t_width 8\n#define t_height 1\n'))).toBeNull();
  });

  it('reads XPM colours by key, name and number, None transparent', async () => {
    const xpm = enc(
      '/* XPM */\nstatic char *x[] = {\n"6 1 5 1",\n',
      '"  c None",\n". c #12345678",\n"+ s sym c Light Sky Blue m black",\n"@ c no such colour",\n"# g4 #fff",\n',
      '". +@#?"};\n',
    );
    // #12345678 loses its last quarter (ImageMagick's alpha); a key no colour has is colour 0, here None.
    expect(hex(await pixelsOf(xpm))).toEqual(['#123456ff', '#00000000', '#87cefaff', '#000000ff', '#ffffffff', '#00000000']);
    // A key byte from 0x80 is a negative char where the pixels are looked up: never found, colour 0.
    expect(hex(await pixelsOf(enc('/* XPM */ "2 1 2 1" "a c red" "', [0xe9], ' c blue" "', [0xe9], 'a"')))).toEqual(['#ff0000ff', '#ff0000ff']);
    expect(await decodeQtImage(enc('/* XPM */ "1 1 1 1" ". x red" "."'))).toBeNull();
    expect(await decodeQtImage(enc('/* XPM */ "1 2 1 1" ". c red" "."'))).toBeNull();
  });

  it('reads an ICO\'s first icon, with its mask', async () => {
    // 2 x 2, 4 bits, 2 colours: rows bottom up, then the mask (the top left pixel transparent).
    const palette = [0, 0, 255, 0, 0, 255, 0, 0];
    const rows = [0x10, 0, 0, 0, 0x01, 0, 0, 0];
    const mask = [0, 0, 0, 0, 0x80, 0, 0, 0];
    const image = await pixelsOf(ico(2, 2, 4, [...palette, ...rows, ...mask], 2));
    expect(hex(image)).toEqual(['#00000000', '#00ff00ff', '#00ff00ff', '#ff0000ff']);
    // 32 bits: its own alpha, no mask.
    const alpha = await pixelsOf(ico(1, 1, 32, [10, 20, 30, 40]));
    expect(hex(alpha)).toEqual(['#1e140a28']);
    // 16 bits: no image.
    expect(await decodeQtImage(ico(1, 1, 16, [0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });

  it('keeps an ICO\'s PNG icon as it is', async () => {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(7)];
    const file = new Uint8Array([...u16(0), ...u16(1), ...u16(1), 0, 0, 0, 0, ...u16(1), ...u16(32), ...u32(png.length), ...u32(22), ...png]);
    expect(await qtImagePng(file)).toEqual(new Uint8Array(png));
  });
});
