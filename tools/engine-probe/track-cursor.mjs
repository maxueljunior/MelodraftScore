// Follows the playback cursor through a series of screenshots, from either app, and puts its position
// in measure units, so the real app and the web version can be compared although their windows
// differ in size and zoom. Barlines are found in the staff of a reference screenshot; the cursor's
// left edge between two barlines becomes measure number + fraction (2.5 is halfway through bar 2).
// Time is from the step named by <from> (for example key:space), in seconds.
//
// The cursor is the selection colour of voice 1 (#0065BF) at alpha 178
// (NotationConfiguration::playbackCursorColor): about (77, 147, 210) over the white page. A column
// counts when at least <min> of its pixels in the staff band have that colour.
//
// Loop markers are drawn in nearly the same blue. With [background.png], a screenshot of the same
// view without the cursor (the loop markers on, before playing), a pixel counts only where the
// background doesn't have that colour, so the markers drop out.
//
// Usage: node tools/engine-probe/track-cursor.mjs <dir> <steps.json|report.json> <series prefix>
//          <from step> <reference.png> <staff top y> <staff bottom y>
//          <number of the bar that the first barline found starts> [min pixels] [background.png]
// Example: ... .cache/playback/web-interact report.json c-play key:Space b-right5.png 375 395 1
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, stepsFile, prefix, fromStep, reference, top, bottom, firstBar, minArg, background] = process.argv.slice(2);
const min = Number(minArg ?? 20);
const raw = JSON.parse(readFileSync(join(dir, stepsFile), 'utf8').replace(/^﻿/, ''));
const steps = Array.isArray(raw) ? raw : raw.steps;
// Web steps are in milliseconds (performance.now); the real app's are QPC in 100 ns units.
const unit = steps[0].t > 1e9 ? 1e4 : 1;
const prefixStep = `shot:${prefix}-`;
const shots = steps.filter((s) => s.step.startsWith(prefixStep));
const firstShot = steps.indexOf(shots[0]);
let start = null;
for (let i = firstShot; i >= 0; i--) {
  if (steps[i].step.toLowerCase() === fromStep.toLowerCase()) {
    start = steps[i].t;
    break;
  }
}
if (start === null) throw new Error(`no ${fromStep} before ${prefix}`);

const browser = await chromium.launch();
const page = await browser.newPage();
const load = (file) => readFileSync(join(dir, file)).toString('base64');

// Barlines: columns where nearly every pixel between the staff's top and bottom lines is dark, and
// that are light a few pixels above and below the staff (a stem goes past one end, a border past both).
// A system of one staff has no barline at its start, so the first line found is the end of a bar.
const barlines = await page.evaluate(async ([data, top, bottom]) => {
  const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
  const xs = [];
  for (let x = 0; x < bmp.width; x++) {
    let dark = 0;
    for (let y = top; y <= bottom; y++) {
      const i = (y * bmp.width + x) * 4;
      if (px[i] + px[i + 1] + px[i + 2] < 300) dark++;
    }
    const light = (y) => { const i = (y * bmp.width + x) * 4; return px[i] + px[i + 1] + px[i + 2] > 600; };
    if (dark >= (bottom - top + 1) * 0.95 && light(top - 6) && light(bottom + 6)) xs.push(x);
  }
  // Merge neighbouring columns into one line: a thick barline is a few pixels wide, and a double or
  // repeat barline is two lines close together.
  const lines = [];
  for (const x of xs) {
    if (lines.length && x - lines.at(-1).to <= 10) lines.at(-1).to = x;
    else lines.push({ from: x, to: x });
  }
  return lines.map((l) => (l.from + l.to) / 2);
}, [load(reference), Number(top), Number(bottom)]);

const measureAt = (x) => {
  for (let i = 0; i + 1 < barlines.length; i++) {
    if (x >= barlines[i] && x < barlines[i + 1]) return Number(firstBar) + i + (x - barlines[i]) / (barlines[i + 1] - barlines[i]);
  }
  return null;
};

const rows = [];
const backgroundData = background ? load(background) : null;
for (const s of shots) {
  const cursor = await page.evaluate(async ([data, top, bottom, min, backgroundData]) => {
    const pixels = async (d) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      return { width: bmp.width, px: g.getImageData(0, 0, bmp.width, bmp.height).data };
    };
    const { width, px } = await pixels(data);
    const bg = backgroundData ? (await pixels(backgroundData)).px : null;
    const blue = (p, i) => Math.abs(p[i] - 77) < 30 && Math.abs(p[i + 1] - 147) < 30 && Math.abs(p[i + 2] - 210) < 30;
    const cols = [];
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (let y = top - 10; y <= bottom + 10; y++) {
        const i = (y * width + x) * 4;
        if (blue(px, i) && !(bg && blue(bg, i))) n++;
      }
      if (n >= min) cols.push(x);
    }
    return cols.length ? { left: cols[0], right: cols.at(-1) } : null;
  }, [load(s.file), Number(top), Number(bottom), min, backgroundData]);
  rows.push({ seconds: +((s.t - start) / unit / 1000).toFixed(3), cursorLeft: cursor?.left ?? null, measure: cursor ? +measureAt(cursor.left)?.toFixed(3) : null });
}
await browser.close();
console.log(JSON.stringify({ barlines, rows }, null, 1));
