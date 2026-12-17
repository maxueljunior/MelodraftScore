// The images of the social profiles (YouTube, TikTok, Instagram), drawn with the landing's font, colors and engraving.
// Run from the repository root: node landing/brand/social/render.mjs
// avatar.png is full bleed, because the three sites crop it to a circle: the mark is centred by the circle that holds it.
// In youtube-banner.png (2560 x 1440) the mark, the sticker and every word stay inside the 1546 x 423 in the middle, the
// only part that all devices show. Drawn with the installed Chrome, or with Playwright's Chromium where there is none.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const font = readFileSync('landing/node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2').toString('base64');
const icon = readFileSync('landing/brand/melodraft-icon.svg', 'utf8');
// The shapes without the card: all that follows its <rect>.
const mark = icon.slice(icon.indexOf('/>', icon.indexOf('<rect')) + 2, icon.lastIndexOf('</svg>'));
const engraving = readFileSync('landing/src/assets/proof/engraving-system.svg', 'utf8').replace(/<\?xml.*?\?>|<!--[\s\S]*?-->/g, '');

const head = `<style>
@font-face { font-family: A; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
* { margin: 0; box-sizing: border-box; } body { font-family: A; background: #1f3e9e; overflow: hidden; position: relative; }
.e { position: absolute; color: #19338a; } .e svg { display: block; width: 100%; height: auto; }
</style>`;

const avatar = `${head}<svg style="display:block" width="1080" height="1080" viewBox="-73 -63 650 650">${mark}</svg>`;

const banner = `${head}
<div class="e" style="left:-40px;top:395px;width:2660px">${engraving}</div>
<div style="position:absolute;left:507px;top:509px;width:1546px;height:423px;padding:0 44px;display:flex;align-items:center">
  <svg style="flex:none;width:300px;height:300px;margin-right:44px" viewBox="57 53 400 400">${mark}</svg>
  <div style="flex:none">
    <div style="font-weight:900;font-stretch:62%;font-size:212px;line-height:.86;letter-spacing:-.01em;color:#fff">Melodraft</div>
    <div style="font-weight:700;font-stretch:80%;font-size:52px;line-height:1.2;margin-top:30px;color:#fff">A full score editor, in a browser tab.</div>
  </div>
  <div style="flex:none;margin-left:auto;width:330px;height:330px;border-radius:50%;background:#ff7a33;border:8px solid #ec6420;color:#0d1120;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-8deg);text-align:center">
    <div style="font-weight:900;font-stretch:75%;font-size:98px;line-height:.95">FREE</div>
    <div style="font-weight:800;font-stretch:90%;font-size:38px;line-height:1.2">melodraft.com</div>
    <div style="font-weight:600;font-stretch:90%;font-size:30px;line-height:1.4">no sign-up</div>
  </div>
</div>`;

const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(() => chromium.launch({ headless: true }));
for (const [name, html, width, height] of [['avatar', avatar, 1080, 1080], ['youtube-banner', banner, 2560, 1440]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `landing/brand/social/${name}.png` });
}
await browser.close();
