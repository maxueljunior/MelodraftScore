// Checks item L10m5 of docs/LEVE.md: the one page of a continuous view is asked for by the part of it near the view
// (leve_page_region_json), drawn as the whole page draws that part; and its size, without its draw commands
// (leve_page_size). In Node, with the engine:
//   1. sizes: leve_page_size gives each page's "a_viewport", and a region over the whole page gives leve_page_json's
//      bytes, in the page view and in the two continuous views, of triumph.mscz, recorded.mscz and lines.mscz; and
//      (item L10m6) with everything selected, a region over the whole page gives leve_selection_page_json's bytes, and
//      (item L10n) drawn as printing (the Navigator's), leve_page_json's bytes drawn as printing;
//   2. pixels: in the continuous views of triumph, pieces of the page side by side (as ScoreView draws them, at 100%
//      and at 200%: canvas pixels from the page's corner) drawn in headless Chromium by the page's own code (draw.ts),
//      once from the whole page's draw commands and once from the region of exactly that piece: the same pixels;
//   3. edits: 30 sixteenth notes typed in the horizontal view (leve_action), each answered with the one page laid out
//      ("pages": [0], not "all") and its new size; Undo (leve_undo) the same; another view, "all"; then the pixels of 2.
//      again; and what a note costs in the worker before the item (the engine and the whole page's JSON, which
//      shown() made for the pages' sizes and the page asked again) and after it (the engine, leve_page_size and the
//      region around a view of 1600, 820 and 390 pixels at 100%, as ScoreView asks for it), with their sizes;
//   4. the selection (item L10m6): everything selected (Ctrl+A) and one measure, in the continuous views of triumph,
//      the pieces of 2. drawn with the selection over them (as ScoreView draws it), once from the whole page and its
//      whole selection (leve_selection_page_json) and once from the region of the piece and its selection there
//      (leve_selection_region_json): the same pixels; and what the selection costs, whole and by the region of a view.
// With `app [<dist>]`, the same notes typed in the app built (`npm run build:leve`) in Chromium, in the horizontal view
// of triumph: from the letter's keydown to the page drawn again, and the bytes of the draw commands the worker sent.
// With `app [<dist>] --select`, Ctrl+A there instead: from its keydown to the page drawn with the selection, then the
// view scrolled by a quarter of it 40 times with everything selected; and the bytes of the selection the worker sent.
//   node tools/leve/check-regions.mjs [sizes] [pixels] [edits] [selection]
//   node tools/leve/check-regions.mjs app [<dist>] [--viewport=1600x1000] [--select]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fontStylesOf, segoeKerningFileOf, segoePairs } from '../../leve/src/draw.ts';
import { browserScript, cacheDir, startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const runs = args.filter((a) => !a.startsWith('--'));
const triumph = join(root, 'tests/fixtures/canvas/triumph.mscz');
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? sorted[sorted.length >> 1] : 0;
};

if (runs[0] === 'app') {
  await app(runs[1] ? resolve(runs[1]) : join(root, 'dist-leve'));
  process.exit(failures ? 1 : 0);
}
const run = (name) => !runs.length || runs.includes(name);

const resDir = join(cacheDir, 'res');
const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
const json = (pointer) => JSON.parse(text(pointer) ?? 'null');
const act = (code) => json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', '', '-']));
const pageJson = (index, canvas = 1) => text(call('leve_page_json', 'number', ['number', 'number'], [index, canvas]));
// (item L10n: `canvas` 0, as the Navigator draws the score: as printing)
const regionJson = (index, [x, y, w, h], canvas = 1) =>
  text(call('leve_page_region_json', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [index, x, y, w, h, canvas]));
const pageSize = (index) => json(call('leve_page_size', 'number', ['number'], [index]));
const selectionJson = (index) => text(call('leve_selection_page_json', 'number', ['number'], [index]));
const selectionRegionJson = (index, [x, y, w, h]) =>
  text(call('leve_selection_region_json', 'number', ['number', 'number', 'number', 'number', 'number'], [index, x, y, w, h]));
const selectAll = () => text(call('leve_select_action', 'number', ['string'], ['notation-select-all']));
const VIEWS = [
  ['page', 'view-mode-page'],
  ['horizontal', 'view-mode-continuous'],
  ['vertical', 'view-mode-single'],
];

if (run('sizes')) {
  console.log('1. the sizes, and a region over the whole page');
  for (const file of [triumph, join(root, 'tests/fixtures/note-input/recorded.mscz'), join(root, 'tests/fixtures/properties/lines/lines.mscz')]) {
    leve.open(file);
    for (const [name, code] of VIEWS) {
      act(code);
      const count = leve.pageCount();
      for (let i = 0; i < Math.min(count, 3); i += 1) {
        const whole = pageJson(i);
        const viewport = JSON.parse(whole).a_viewport.map((v) => v / 1000);
        const size = pageSize(i);
        if (size[0] !== viewport[2] || size[1] !== viewport[3]) fail(`${file} ${name} page ${i + 1}: size ${size}, a_viewport ${viewport}`);
        if (regionJson(i, [0, 0, size[0], size[1]]) !== whole) fail(`${file} ${name} page ${i + 1}: the region over the whole page is not the page`);
      }
      selectAll();
      for (let i = 0; i < Math.min(count, 3); i += 1) {
        const size = pageSize(i);
        if (selectionRegionJson(i, [0, 0, size[0], size[1]]) !== selectionJson(i)) fail(`${file} ${name} page ${i + 1}: the selection of a region over the whole page is not the page's`);
        // (item L10n: the Navigator's, as printing, with the selection there is)
        if (regionJson(i, [0, 0, size[0], size[1]], 0) !== pageJson(i, 0)) fail(`${file} ${name} page ${i + 1}: the printed region over the whole page is not the printed page`);
      }
      text(call('leve_select_clear', 'number'));
      console.log(`  ${file.split(/[\\/]/).pop()}, ${name} view: ${count} page(s), the first ${pageSize(0).join(' × ')}`);
    }
  }
}

// --- 2. The pixels, in Chromium by draw.ts

let browser = null;
let drawer = null;
const sentFonts = new Set();
async function startDrawer() {
  if (drawer) return drawer;
  const { chromium } = await import('playwright');
  browser = await chromium.launch();
  drawer = await browser.newPage();
  drawer.on('pageerror', (e) => fail(`page error: ${e.message}`));
  await drawer.setContent('<!doctype html><canvas id="a"></canvas><canvas id="b"></canvas>');
  for (const file of ['draw.ts', 'fonts.ts']) await drawer.addScriptTag({ content: browserScript(file, { classic: true }) });
  return drawer;
}

/** The fonts the page's draw commands use that the drawing page has not had (as render.mjs sends them). */
function facesOf(page) {
  const faces = [];
  for (const style of fontStylesOf(page)) {
    const used = leve.fontFile(style);
    const key = `${style.family}|${used.file}|${used.bold}|${used.italic}`;
    if (sentFonts.has(key)) continue;
    sentFonts.add(key);
    const table = segoeKerningFileOf(used.file);
    const kerning = table ? [...segoePairs(readFileSync(join(resDir, table), 'utf8'), used.file)] : undefined;
    faces.push({ family: style.family, bold: used.bold, italic: used.italic, kerning, base64: readFileSync(join(resDir, used.file)).toString('base64') });
  }
  return faces;
}

/** Pieces of the page's width (or height, for a page higher than wide) side by side, at `scale` canvas pixels per
 *  unit, each `step` pixels long: their pixels drawn from the whole page and from the region of exactly the piece. */
async function comparePieces(label, step, scales, selected = false) {
  const page = await startDrawer();
  const whole = pageJson(0);
  const parsed = JSON.parse(whole);
  // (item L10m6: with the selection drawn over the page, from the whole page's and from the piece's region)
  const wholeSelection = selected ? selectionJson(0) : null;
  if (selected && !wholeSelection) fail(`${label}: nothing selected`);
  const [W, H] = pageSize(0);
  const wide = W >= H;
  let pieces = 0;
  let bytes = 0;
  for (const scale of scales) {
    const length = Math.ceil((wide ? W : H) * scale);
    const across = Math.ceil((wide ? H : W) * scale);
    for (let at = 0; at < length; at += step) {
      const size = Math.min(step, length - at);
      const rect = wide ? [at, 0, size, across] : [0, at, across, size];
      const region = rect.map((v) => v / scale);
      const part = regionJson(0, region);
      const partSelection = selected ? selectionRegionJson(0, region) : null;
      bytes = Math.max(bytes, part.length + (partSelection?.length ?? 0));
      const faces = [part, wholeSelection, partSelection].filter(Boolean).flatMap((j) => facesOf(JSON.parse(j)));
      faces.unshift(...facesOf(parsed));
      const differ = await page.evaluate(
        async ({ whole, part, wholeSelection, partSelection, faces, rect, scale }) => {
          for (const face of faces) {
            const bytes = Uint8Array.from(atob(face.base64), (c) => c.charCodeAt(0));
            await registerFont({ ...face, kerning: face.kerning && new Map(face.kerning) }, bytes);
          }
          const draw = (id, json, over) => {
            const data = JSON.parse(json);
            const overlay = over ? JSON.parse(over) : null;
            const canvas = document.getElementById(id);
            canvas.width = rect[2];
            canvas.height = rect[3];
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const images = [loadImages(data, scale, scale, rect[0], rect[1]), ...(overlay ? [loadImages(overlay, scale, scale, rect[0], rect[1])] : [])];
            return Promise.all(images).then(() => {
              drawPage(ctx, data, scale, rect[0], rect[1], scale, false, Infinity);
              if (overlay) drawPage(ctx, overlay, scale, rect[0], rect[1], scale, false, Infinity);
              return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            });
          };
          const [a, b] = await Promise.all([draw('a', whole, wholeSelection), draw('b', part, partSelection)]);
          let differ = 0;
          for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) differ += 1;
          return differ;
        },
        { whole, part, wholeSelection, partSelection, faces, rect, scale },
      );
      pieces += 1;
      if (differ) fail(`${label}: ${differ} pixels differ in the piece ${rect.join(' ')} at ${scale.toFixed(4)}`);
    }
  }
  const what = selected ? `, its selection ${wholeSelection?.length ?? 0} bytes; a piece's region and its selection at most` : `; a piece's region at most`;
  console.log(`  ${label}: ${pieces} pieces compared (page ${W} × ${H}, ${whole.length} bytes${what} ${bytes})`);
}

const CSS = 96 / 360;
if (run('pixels')) {
  console.log('2. the pixels of the pieces, from the whole page and from their regions');
  leve.open(triumph);
  act('view-mode-continuous');
  await comparePieces('triumph, horizontal', 1600, [CSS, 2 * CSS]);
  act('view-mode-single');
  await comparePieces('triumph, vertical', 1000, [CSS, 2 * CSS]);
}

if (run('edits')) {
  console.log('3. notes typed in the horizontal view');
  leve.open(triumph);
  act('view-mode-continuous');
  text(call('leve_pages_laid_out', 'number'));
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [4, 0, 0]));
  act('note-input-by-note-name');
  act('pad-note-16');
  const timed = (fn) => {
    const start = performance.now();
    const value = fn();
    return [value, performance.now() - start];
  };
  const widths = new Set();
  const engineMs = [];
  const before = [];
  const beforeBytes = [];
  const after = { 1600: [], 820: [], 390: [] };
  const afterBytes = { 1600: [], 820: [], 390: [] };
  for (let i = 0; i < 30; i += 1) {
    const [reply, ms] = timed(() => act(i % 2 ? 'note-d' : 'note-c'));
    engineMs.push(ms);
    if (JSON.stringify(reply.pages) !== '[0]') fail(`note ${i + 1}: pages ${JSON.stringify(reply.pages)}`);
    const [whole, wholeMs] = timed(() => pageJson(0));
    // (before the item: "all", so shown() made the page's JSON for its size, and the page asked for it again)
    before.push(ms + 2 * wholeMs);
    beforeBytes.push(whole.length);
    const [size, sizeMs] = timed(() => pageSize(0));
    widths.add(size[0]);
    if (size[0] !== JSON.parse(whole).a_viewport[2] / 1000) fail(`note ${i + 1}: size ${size}`);
    // The note input's cursor, in the middle of the view; the region REGION_MARGIN of the view past each side
    const cursor = json(call('leve_selection', 'number'))?.input;
    const x = cursor ? cursor[1] : 0;
    for (const view of [1600, 820, 390]) {
      const width = view / CSS;
      const from = Math.max(0, Math.floor(x - width));
      const region = [from, 0, Math.min(size[0], Math.ceil(x + width)) - from, size[1]];
      const [part, partMs] = timed(() => regionJson(0, region));
      after[view].push(ms + sizeMs + partMs);
      afterBytes[view].push(part.length);
    }
  }
  console.log(`  the engine: median ${median(engineMs).toFixed(1)} ms; the page's width took ${widths.size} sizes (${Math.min(...widths)} to ${Math.max(...widths)})`);
  console.log(`  before the item (the engine and the whole page's JSON twice): median ${median(before).toFixed(1)} ms, ${Math.round(median(beforeBytes) / 1000)} KB sent`);
  for (const view of [1600, 820, 390]) {
    console.log(`  after, a view of ${view} pixels (the engine, the size and the region): median ${median(after[view]).toFixed(1)} ms, ${Math.round(median(afterBytes[view]) / 1000)} KB sent`);
  }
  // Undo: the one page, and its size
  call('leve_undo', 'number', ['number'], [1]);
  const undone = text(call('leve_pages_laid_out', 'number'));
  if (undone !== '[0]') fail(`undo: pages ${undone}`);
  act('action://notation/cancel');
  // Another view: all of them
  const other = act('view-mode-single');
  if (other.pages !== 'all') fail(`another view: pages ${JSON.stringify(other.pages)}`);
  act('view-mode-continuous');
  await comparePieces('triumph, horizontal, after the notes', 1600, [CSS]);
}

if (run('selection')) {
  console.log('4. the selection drawn over the pieces, from the whole page and from their regions');
  leve.open(triumph);
  const timed = (fn) => {
    const times = [];
    let value;
    for (let i = 0; i < 5; i += 1) {
      const start = performance.now();
      value = fn();
      times.push(performance.now() - start);
    }
    return [value, median(times)];
  };
  for (const [name, code, step, views] of [
    ['horizontal', 'view-mode-continuous', 1600, [1600, 820, 390]],
    ['vertical', 'view-mode-single', 1000, [1000, 1180, 844]],
  ]) {
    act(code);
    selectAll();
    await comparePieces(`triumph, ${name}, everything selected`, step, [CSS, 2 * CSS], true);
    // What the selection costs: whole, and the region the page asks for around the view of a computer, a tablet and
    // a phone at 100% (REGION_MARGIN of the view past each side: 1600, 820 and 390 pixels wide in the horizontal view,
    // 1000, 1180 and 844 high in the vertical), from the middle of the page
    const [whole, wholeMs] = timed(() => selectionJson(0));
    const size = pageSize(0);
    const costs = [`whole ${Math.round(whole.length / 1000)} KB, ${wholeMs.toFixed(1)} ms`];
    for (const view of views) {
      const length = view / CSS;
      const wide = name === 'horizontal';
      const middle = (wide ? size[0] : size[1]) / 2;
      const region = wide ? [middle - length, 0, 2 * length, size[1]] : [0, middle - length, size[0], 2 * length];
      const [part, partMs] = timed(() => selectionRegionJson(0, region));
      costs.push(`a view of ${view} px ${Math.round(part.length / 1000)} KB, ${partMs.toFixed(1)} ms`);
    }
    console.log(`  the selection of everything, ${name}: ${costs.join('; ')}`);
    text(call('leve_select_clear', 'number'));
  }
  act('view-mode-continuous');
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [4, 0, 0]));
  await comparePieces('triumph, horizontal, the fifth measure selected', 1600, [CSS], true);
}

await browser?.close();
console.log(failures ? `${failures} failures` : 'every region drawn as the whole page draws it');
process.exit(failures ? 1 : 0);

/** The notes typed in the app, in the horizontal view of triumph (or with --select, everything selected there). */
async function app(dist) {
  const { chromium } = await import('playwright');
  const { serve } = await import('./serve.mjs');
  const viewport = (args.find((a) => a.startsWith('--viewport='))?.slice(11) ?? '1600x1000').split('x').map(Number);
  const server = await serve(dist, { compress: false, port: 0 });
  const chrome = await chromium.launch();
  const page = await chrome.newPage({ locale: 'en-US', viewport: { width: viewport[0], height: viewport[1] } });
  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await page.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  // The bytes of the draw commands the worker sends (the pages' JSON), counted as JSON; those of the selection drawn
  // over them (item L10m6) apart
  await page.addInitScript(() => {
    const w = window;
    w.levePageBytes = 0;
    w.leveSelectionBytes = 0;
    const Original = Worker;
    w.Worker = class extends Original {
      constructor(...rest) {
        super(...rest);
        const types = new Map();
        this.addEventListener('message', (event) => {
          const page = event.data?.result?.page;
          const type = types.get(event.data?.id);
          types.delete(event.data?.id);
          if (!page || typeof page !== 'object' || !page.a_viewport) return;
          if (type === 'selectionPage') w.leveSelectionBytes += JSON.stringify(page).length;
          else w.levePageBytes += JSON.stringify(page).length;
        });
        const post = this.postMessage.bind(this);
        this.postMessage = (message, ...more) => {
          if (message && typeof message === 'object' && 'id' in message) types.set(message.id, message.type);
          return post(message, ...more);
        };
      }
    };
  });
  await page.goto(server.url);
  await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await page.locator('#file').setInputFiles(triumph);
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  // (on a phone, with no status bar: in the menu)
  if (await page.locator('#view-mode').isVisible()) await page.locator('#view-mode').click();
  else {
    await page.locator('#menu1').click();
    await page.getByRole('menuitem', { name: 'Page view' }).click();
  }
  await page.getByRole('menuitemcheckbox', { name: 'Continuous view (horizontal)', exact: true }).click();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#score canvas.page');
    return canvas && canvas.getBoundingClientRect().width > canvas.getBoundingClientRect().height * 3;
  });
  await page.waitForTimeout(1500);
  if (args.includes('--select')) {
    await selectAndScroll(page, viewport);
  } else {
    await typeNotes(page, viewport, dist);
  }
  await chrome.close();
  await server.close?.();
}

/** Item L10m6: Ctrl+A in the horizontal view of triumph, from its keydown to the page drawn with the selection; then
 *  the view scrolled by a quarter of it, 40 times, from each scroll to the piece drawn again (when it is). */
async function selectAndScroll(page, viewport) {
  await page.evaluate(() => {
    const w = window;
    w.leveDraws = [];
    new MutationObserver(() => w.leveDraws.push(performance.now())).observe(document.querySelector('.pages'), {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-drawn'],
    });
  });
  const desk = page.locator('#score');
  await desk.focus();
  const selectMs = [];
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    const t0 = await page.evaluate(() => {
      window.leveDraws = [];
      return performance.now();
    });
    const bytes0 = await page.evaluate(() => window.leveSelectionBytes);
    await page.keyboard.press('Control+a');
    await page.waitForFunction(() => window.leveDraws.length > 0, null, { timeout: 10000 }).catch(() => fail(`Ctrl+A ${i + 1}: not drawn`));
    await page.waitForTimeout(800);
    const [drawn, bytes] = await page.evaluate(() => [window.leveDraws[0], window.leveSelectionBytes]);
    selectMs.push({ ms: drawn - t0, kb: (bytes - bytes0) / 1000 });
  }
  // Scrolled right with everything selected
  const scrolls = [];
  const bytes0 = await page.evaluate(() => [window.levePageBytes, window.leveSelectionBytes]);
  for (let i = 0; i < 40; i += 1) {
    const t0 = await page.evaluate(() => {
      window.leveDraws = [];
      const s = document.querySelector('#score');
      s.scrollLeft += s.clientWidth / 4;
      return performance.now();
    });
    await page.waitForTimeout(400);
    const first = await page.evaluate(() => window.leveDraws[0]);
    if (first !== undefined) scrolls.push(first - t0);
  }
  const bytes1 = await page.evaluate(() => [window.levePageBytes, window.leveSelectionBytes]);
  console.log(
    JSON.stringify({
      viewport: viewport.join('x'),
      selectAllMs: median(selectMs.map((x) => x.ms)).toFixed(1),
      selectAllSelectionKB: median(selectMs.map((x) => x.kb)).toFixed(1),
      scrollRedraws: scrolls.length,
      scrollRedrawMs: { median: median(scrolls).toFixed(1), max: Math.max(...scrolls).toFixed(1) },
      scrollPageKB: Math.round((bytes1[0] - bytes0[0]) / 1000),
      scrollSelectionKB: Math.round((bytes1[1] - bytes0[1]) / 1000),
    }),
  );
}

/** The notes typed in the horizontal view of triumph. */
async function typeNotes(page, viewport, dist) {
  await page.evaluate(() => {
    const w = window;
    w.leveNoteTimes = [];
    let pressed = null;
    addEventListener('keydown', (event) => {
      if (/^[a-g]$/.test(event.key) && !event.ctrlKey && !event.shiftKey && !event.altKey) pressed = performance.now();
    }, true);
    new MutationObserver(() => {
      if (pressed === null) return;
      w.leveNoteTimes.push(performance.now() - pressed);
      pressed = null;
    }).observe(document.querySelector('.pages'), { subtree: true, attributes: true, attributeFilter: ['data-drawn'] });
  });
  const desk = page.locator('#score');
  await desk.focus();
  // The fifth bar of the first staff: Ctrl+Home, then Ctrl+Right to it; note input of sixteenths there
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('n');
  await page.keyboard.press('3');
  await page.waitForTimeout(500);
  const bytes0 = await page.evaluate(() => window.levePageBytes);
  for (let i = 0; i < 30; i += 1) {
    await page.keyboard.press(i % 2 ? 'd' : 'c');
    await page.waitForFunction((n) => window.leveNoteTimes.length >= n, i + 1, { timeout: 10000 }).catch(() => fail(`note ${i + 1} not drawn`));
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(500);
  const [times, bytes, pixels] = await page.evaluate(() => [window.leveNoteTimes, window.levePageBytes, document.querySelectorAll('#score canvas.piece').length]);
  console.log(
    JSON.stringify({
      dist,
      viewport: viewport.join('x'),
      notes: times.length,
      noteMs: { median: Math.round(median(times) * 10) / 10, max: Math.round(Math.max(...times) * 10) / 10 },
      pageKBPerNote: Math.round((bytes - bytes0) / Math.max(1, times.length) / 100) / 10,
      pieces: pixels,
    }),
  );
}
