// Item 2e3e: reads the braille text in a box of screenshots (braille-dots.mjs); the pixels come from Chrome's canvas.
// readBox(browser, png, [x, y, w, h]) -> decodeBrailleDots's result; verifyBox(…, text, lineCount) -> verifyBrailleDots's. As a command, prints each picture's lines:
// Usage: node tools/engine-probe/keys/braille-read-png.mjs <x,y,w,h> <png> [png ...]
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeBrailleDots, verifyBrailleDots } from './braille-dots.mjs';

export async function readPixels(browser, png, [x, y, w, h]) {
  const page = await browser.newPage();
  const src = `data:image/png;base64,${readFileSync(png).toString('base64')}`;
  const data = await page.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, x, y, w, h, 0, 0, w, h);
    return Array.from(g.getImageData(0, 0, w, h).data);
  }, { src, x, y, w, h });
  await page.close();
  return { width: w, height: h, data: Uint8ClampedArray.from(data) };
}

export async function readBox(browser, png, box) {
  return decodeBrailleDots(await readPixels(browser, png, box));
}

// Whether the box shows the first lineCount lines of text (verifyBrailleDots)
export async function verifyBox(browser, png, box, text, lineCount) {
  return verifyBrailleDots(await readPixels(browser, png, box), text, lineCount);
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const [box, ...files] = process.argv.slice(2);
  const browser = await chromium.launch();
  for (const f of files) {
    const r = await readBox(browser, f, box.split(',').map(Number));
    console.log(`${f}: ${r.dots} dots, ${r.onGrid} on the grid, cell ${r.cell?.toFixed(2)} px, column ${r.column?.toFixed(1)} px, rows ${r.rowGap?.toFixed(1)} px, lines ${r.lineGap?.toFixed(1)} px`);
    for (const w of r.words) console.log(`  ${w.join(" ")}`);
  }
  await browser.close();
}
