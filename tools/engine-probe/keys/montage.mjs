// Puts parts of several screenshots side by side in one picture, to look at many steps at once.
// Usage: node tools/engine-probe/keys/montage.mjs <out.png> <x,y,w,h> <scale> <png> [png ...]
// Each picture is cropped to the box, scaled, and drawn in a column with its file name over it.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const [out, box, scale, ...files] = process.argv.slice(2);
const [x, y, w, h] = box.split(',').map(Number);
const s = Number(scale);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Math.ceil(w * s), height: Math.ceil((h * s + 18) * files.length) } });
const srcs = files.map((f) => ({ name: `${basename(dirname(f))}/${basename(f)}`, src: `data:image/png;base64,${readFileSync(f).toString('base64')}` }));
await page.setContent('<body style="margin:0;background:#888"><canvas id="c"></canvas></body>');
await page.evaluate(async ({ srcs, x, y, w, h, s }) => {
  const c = document.getElementById('c');
  c.width = Math.ceil(w * s);
  c.height = Math.ceil((h * s + 18) * srcs.length);
  const g = c.getContext('2d');
  let top = 0;
  for (const { name, src } of srcs) {
    const img = new Image();
    img.src = src;
    await img.decode();
    g.fillStyle = '#000';
    g.font = '14px sans-serif';
    g.fillText(name, 4, top + 14);
    g.drawImage(img, x, y, w, h, 0, top + 18, w * s, h * s);
    top += h * s + 18;
  }
}, { srcs, x, y, w, h, s });
await page.locator('#c').screenshot({ path: out });
await browser.close();
