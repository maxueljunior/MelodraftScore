// Item L16: the icon an iPhone or iPad puts on the home screen (apple-touch-icon), a 180×180 PNG of the app's icon
// (leve/public/icon.svg). iOS rounds the corners itself and fills a transparent one with black, so the square is drawn
// whole, without the icon's own rounded corners.
//   node tools/leve/touch-icon.mjs      writes leve/public/apple-touch-icon.png
//   node tools/leve/touch-icon.mjs --check   fails when that file is not the icon's picture any more
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const SIZE = 180;
const OUT = 'leve/public/apple-touch-icon.png';
const svg = readFileSync('leve/public/icon.svg', 'utf8').replace(/<rect([^>]*?) rx="[^"]*"/, '<rect$1');
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${SIZE}" height="${SIZE}" style="display:block" `)}</body></html>`);
  const png = await page.screenshot({ type: 'png', omitBackground: false });
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT) || !readFileSync(OUT).equals(png)) {
      console.error(`${OUT} is not the picture of leve/public/icon.svg: run node tools/leve/touch-icon.mjs`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(OUT, png);
    console.log(`${OUT}: ${png.length} bytes`);
  }
} finally {
  await browser.close();
}
