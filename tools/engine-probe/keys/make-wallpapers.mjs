// Item 2e2b2: two test images for the page and the background (Preferences > Appearance > Image), with vertical
// stripes of 16 px in four colors, so a strip of the screen across many tiles has the mean of the four colors whatever
// its height, and the stripes show how wide one pixel of the image is drawn. Written to tests/fixtures/wallpapers.
// Usage: node tools/engine-probe/keys/make-wallpapers.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
function png(width, height, colorAt) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colorAt(x, y);
      const i = y * (1 + width * 3) + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export const PAGE_STRIPES = [[0xf0, 0xd0, 0xd0], [0xd0, 0xf0, 0xd0], [0xd0, 0xd0, 0xf0], [0xf0, 0xf0, 0xc0]];
export const BACKGROUND_STRIPES = [[0x80, 0x30, 0x30], [0x30, 0x80, 0x30], [0x30, 0x30, 0x80], [0x80, 0x80, 0x30]];
const stripes = (colors) => (x) => colors[Math.floor(x / 16) % colors.length];

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/').replace(/^\//, '')}`) {
  mkdirSync('tests/fixtures/wallpapers', { recursive: true });
  writeFileSync('tests/fixtures/wallpapers/page-stripes.png', png(64, 16, stripes(PAGE_STRIPES)));
  writeFileSync('tests/fixtures/wallpapers/background-stripes.png', png(64, 16, stripes(BACKGROUND_STRIPES)));
  console.log('written tests/fixtures/wallpapers/page-stripes.png and background-stripes.png');
}
