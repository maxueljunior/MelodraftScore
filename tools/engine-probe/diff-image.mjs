// Writes a small image of one page, with every pixel that differs from the real app in red.
// Usage: node tools/engine-probe/diff-image.mjs <real.png> <web.png> <out.png>
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const [realPath, webPath, outPath] = process.argv.slice(2);
const toUrl = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
const browser = await chromium.launch();
const page = await browser.newPage();
const png = await page.evaluate(async ([a, b]) => {
  const load = async (u) => {
    const bmp = await createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data };
  };
  const [p, q] = [await load(a), await load(b)];
  const scale = 4;
  const [W, H] = [Math.ceil(p.w / scale), Math.ceil(p.h / scale)];
  const out = new OffscreenCanvas(W, H);
  const g = out.getContext('2d');
  const img = g.createImageData(W, H);
  img.data.fill(255);
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const i = (y * p.w + x) * 4;
      const o = (Math.floor(y / scale) * W + Math.floor(x / scale)) * 4;
      const differs = Math.max(Math.abs(p.d[i] - q.d[i]), Math.abs(p.d[i + 3] - q.d[i + 3])) > 16;
      if (differs) {
        img.data[o] = 230; img.data[o + 1] = 0; img.data[o + 2] = 0;
      } else if (p.d[i + 3] > 128 && p.d[i] < 128 && img.data[o + 1] !== 0) {
        img.data[o] = 170; img.data[o + 1] = 170; img.data[o + 2] = 170;
      }
    }
  }
  g.putImageData(img, 0, 0);
  const blob = await out.convertToBlob({ type: 'image/png' });
  let bin = '';
  const bytes = new Uint8Array(await blob.arrayBuffer());
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}, [toUrl(realPath), toUrl(webPath)]);
writeFileSync(outPath, Buffer.from(png, 'base64'));
await browser.close();
