// Draws leve/public/apple-touch-icon.png (item L16 of docs/LEVE.md) from icon.svg, with the browser the tests use. iOS
// takes no SVG for the Home Screen, rounds the corners itself and paints black what is transparent: so the ground
// goes to the edges. Run again when icon.svg changes: node tools/leve/touch-icon.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('leve/public/icon.svg', 'utf8').replace(/ rx="112"/, '');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
await page.setContent(`<style>body{margin:0}svg{display:block;width:180px;height:180px}</style>${svg}`);
await page.screenshot({ path: 'leve/public/apple-touch-icon.png' });
await browser.close();
