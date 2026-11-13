// Compares the screenshots of the same name in two folders (a run before a change and one after), pixel by pixel,
// and prints how many pixels differ in each (a pixel differs when its colour moved by more than 48 in all, as
// keys/dialogs-check.mjs counts). Item 7a4: the desktop's dialogs as before the change.
// Usage: node tools/engine-probe/keys/compare-shots.mjs <before dir> <after dir> [name prefix]
import { chromium } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [beforeDir, afterDir, prefix = ''] = process.argv.slice(2);
const names = readdirSync(afterDir).filter((n) => n.endsWith('.png') && n.startsWith(prefix) && existsSync(join(beforeDir, n)));
const browser = await chromium.launch();
const page = await browser.newPage();
let worst = 0;
for (const name of names) {
  const url = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`;
  const [n, total] = await page.evaluate(async ([a, b]) => {
    const load = async (u) => {
      const bmp = await createImageBitmap(await (await fetch(u)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      return g.getImageData(0, 0, bmp.width, bmp.height).data;
    };
    const [da, db] = [await load(a), await load(b)];
    if (da.length !== db.length) return [-1, da.length / 4];
    let count = 0;
    for (let i = 0; i < da.length; i += 4) {
      if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 48) count++;
    }
    return [count, da.length / 4];
  }, [url(join(beforeDir, name)), url(join(afterDir, name))]);
  worst = Math.max(worst, n < 0 ? Infinity : n);
  console.log(`${name}: ${n < 0 ? 'different sizes' : `${n} of ${total} pixels differ`}`);
}
console.log(`${names.length} compared, at most ${worst} pixels differ`);
await browser.close();
