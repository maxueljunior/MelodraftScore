// The engravings of the three live plates (task L69 in docs/LANDING.md), drawn by the app's own Export > SVG:
//   scan    the score the Converter wrote from the photo of "Für Elise"     (.cache/landing-guides/elise-converted.mscz)
//   audio   the score the Converter wrote from the recording of the minuet  (.cache/landing-guides/minuet-converted.mscz)
// (both made by convert-real.mjs), each in two widths: "wide" for a computer, "narrow" for a phone. Only the page is
// changed (its size, its margins, where the lines break): the notes, the rests and the texts are what the Converter wrote.
// The pen plate has no score to engrave: only its glyphs are taken here (clef, time signature, notehead, sharp).
//
// Writes src/assets/plates/: <name>-<width>.svg, with the elements grouped by bar (data-bar) and by moment (data-at, in
// beats from the start), each glyph once (<use>); photo.json, where each bar is in the photo; glyphs.json; peaks.json and
// the sounds.
// Usage, from the repository root, after convert-real.mjs: node landing/scripts/proof/plates.mjs [scan,audio,pen]
import { chromium } from '@playwright/test';
import { strToU8, strFromU8, unzipSync, zipSync } from 'fflate';
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../tools/leve/serve.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const cache = join(root, '.cache/landing-guides');
const out = join(root, 'landing/src/assets/plates');
mkdirSync(out, { recursive: true });
const only = new Set((process.argv[2] ?? 'scan,audio,pen').split(','));
const SP = 82.677; // one staff space (1.75 mm) in the SVG's units (1200 to the inch)

// (the program ffmpeg, on the PATH)
const ff = (args, options = {}) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28, ...options });

// ---------- The page: the converted file with another size, no margins and its own line breaks ----------
function relayout(file, { spaces, breaks, distance }) {
  const files = unzipSync(readFileSync(file));
  const width = (spaces * 1.75) / 25.4;
  const set = {
    pageWidth: width + 0.4, pageHeight: 14, pagePrintableWidth: width,
    pageEvenLeftMargin: 0.2, pageOddLeftMargin: 0.2, pageEvenTopMargin: 0.2, pageOddTopMargin: 0.2,
    enableVerticalSpread: 0, minSystemDistance: distance, maxSystemDistance: distance, lastSystemFillLimit: 0,
  };
  let style = strFromU8(files['score_style.mss']);
  for (const [key, value] of Object.entries(set)) {
    const was = new RegExp(`<${key}>[^<]*</${key}>`);
    if (!was.test(style)) throw new Error(`no ${key} in the style`);
    style = style.replace(was, `<${key}>${value}</${key}>`);
  }
  let score = strFromU8(files['dump.mscx']).replace(/\s*<LayoutBreak>[\s\S]*?<\/LayoutBreak>/g, '');
  const head = score.indexOf('</Part>');
  let n = 0;
  const end = score.indexOf('</Staff>', head);
  score = score.slice(0, head) + score.slice(head, end).replace(/<Measure\b[^>]*>/g, (tag) =>
    (++n && breaks.includes(n) ? `${tag}<LayoutBreak><subtype>line</subtype></LayoutBreak>` : tag)) + score.slice(end);
  return Buffer.from(zipSync({ ...files, 'score_style.mss': strToU8(style), 'dump.mscx': strToU8(score) }));
}

/** Every moment of a score as [bar][beat, …] (rests included), read from the .mscx, whole notes = 4 beats. */
function moments(file) {
  const mscx = strFromU8(unzipSync(readFileSync(file))['dump.mscx']);
  const LEN = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };
  const bars = [];
  for (const [, staff] of mscx.slice(mscx.indexOf('</Part>')).matchAll(/<Staff id="\d+">([\s\S]*?)<\/Staff>/g)) {
    [...staff.matchAll(/<Measure\b[^>]*>([\s\S]*?)<\/Measure>/g)].forEach(([, measure], i) => {
      bars[i] ??= { at: new Set(), length: 0 };
      for (const [, voice] of measure.matchAll(/<voice>([\s\S]*?)<\/voice>/g)) {
        let at = 0;
        for (const [, , body] of voice.matchAll(/<(Chord|Rest)>([\s\S]*?)<\/\1>/g)) {
          const type = body.match(/<durationType>(\w+)/)[1];
          bars[i].at.add(at);
          at += type === 'measure' ? 0 : LEN[type] * (/<dots>1/.test(body) ? 1.5 : 1);
        }
        bars[i].length = Math.max(bars[i].length, at);
      }
    });
  }
  let start = 0;
  return bars.map(({ at, length }) => {
    const bar = { start, length, at: [...at].sort((a, b) => a - b) };
    start += length;
    return bar;
  });
}

// ---------- The app's Export > SVG ----------
let server;
let browser;
async function exportSvg(name, buffer) {
  server ??= serve(join(root, 'dist-leve'), { compress: false });
  browser ??= chromium.launch({ channel: 'chrome', headless: true });
  const context = await (await browser).newContext({ viewport: { width: 1200, height: 800 }, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(() => delete window.showSaveFilePicker);
  const page = await context.newPage();
  await page.goto((await server).url);
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
  await page.locator('#file').setInputFiles(typeof buffer === 'string' ? buffer : { name: `${name}.mscz`, mimeType: 'application/octet-stream', buffer });
  await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.leveCommand('file-export'));
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.waitFor();
  await dialog.locator('select').filter({ has: page.locator('option[value="svg"]') }).first().selectOption('svg');
  await page.waitForTimeout(300);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), dialog.getByRole('button', { name: 'Export…' }).click()]);
  const svg = readFileSync(await download.path(), 'utf8');
  await context.close();
  return svg;
}

// ---------- Reading the SVG ----------
/** The elements of the engraving, with their boxes: { kind, tag, attrs, points | d, box }. */
function elements(svg) {
  const list = [];
  for (const [, tag, kind, rest] of svg.matchAll(/<(path|polyline|polygon)\s+class="([A-Za-z]*)"([\s\S]*?)\/>/g)) {
    if (!kind) continue;
    const attr = (name) => rest.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const m = attr('transform')?.match(/matrix\(([^)]*)\)/)?.[1].split(',').map(Number) ?? [1, 0, 0, 1, 0, 0];
    if (attr('transform') && !attr('transform').startsWith('matrix')) throw new Error(`a transform not read: ${attr('transform')}`);
    const point = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    // The path as [letter, [x, y], …], in the page's own units.
    const path = tag === 'path'
      ? [...attr('d').matchAll(/([MLCZ])([^MLCZ]*)/gi)].map(([, letter, numbers]) => {
          if (!'MLCZ'.includes(letter)) throw new Error(`a path command not read: ${letter}`);
          const v = (numbers.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
          return [letter, ...Array.from({ length: v.length / 2 }, (_, i) => point(v[2 * i], v[2 * i + 1]))];
        })
      : null;
    const points = tag === 'path' ? path.flatMap((c) => c.slice(1)) : attr('points').trim().split(/\s+/).map((p) => point(...p.split(',').map(Number)));
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    list.push({ kind, tag, path, points, width: Number(attr('stroke-width') ?? 0), box: { x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) } });
  }
  return list;
}
const n = (v) => String(Math.round(v));
const relative = ({ path, box }) => path.map(([letter, ...p]) => letter + p.map(([x, y]) => `${n(x - box.x)} ${n(y - box.y)}`).join(' ')).join('');

/** The systems, from the staff lines: { x, r, top, bottom, bars: [x of each barline] }. */
function systemsOf(list, staves = 2) {
  const lines = list.filter((e) => e.kind === 'StaffLines').sort((a, b) => a.box.y - b.box.y);
  const systems = [];
  for (let i = 0; i < lines.length; i += 5 * staves) {
    const five = lines.slice(i, i + 5 * staves);
    const top = five[0].box.y;
    const bottom = five.at(-1).box.y;
    const x = Math.min(...five.map((l) => l.box.x));
    const r = Math.max(...five.map((l) => l.box.r));
    // Barlines from top to bottom of the system; a final barline is two strokes, close together: one bar's end.
    const bars = [];
    for (const e of list.filter((e) => e.kind === 'BarLine' && e.box.y < bottom && e.box.b > top).sort((a, b) => a.box.x - b.box.x)) {
      if (e.box.x < x + SP) continue;
      if (!bars.length || e.box.x - bars.at(-1) > 2 * SP) bars.push(e.box.x);
      else bars[bars.length - 1] = e.box.x;
    }
    systems.push({ x, r, top, bottom, bars });
  }
  return systems;
}

/** One engraving as our SVG: what never changes, then each bar's notes by moment. */
function compose(svg, score, { only: count = Infinity, pad = 1.2 } = {}) {
  const list = elements(svg);
  const systems = systemsOf(list).slice(0, count);
  const boxes = []; // each bar's box, in order
  for (const system of systems) {
    let from = system.x;
    for (const to of system.bars) {
      boxes.push({ x: from, r: to, top: system.top, bottom: system.bottom });
      from = to;
    }
  }
  const last = systems.at(-1);
  const kept = list.filter((e) => e.box.y < last.bottom + 4 * SP && !(e.kind === 'MeasureNumber' && e.box.y > last.bottom));
  const INK = new Set(['Note', 'Stem', 'Hook', 'Beam', 'Rest', 'Accidental', 'NoteDot', 'LedgerLine', 'Articulation']);
  const glyphs = new Map();
  const draw = (e) => {
    if (e.tag !== 'path') return `<path class="l" stroke-width="${n(e.width)}" d="M${e.points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}"/>`;
    const d = relative(e);
    const was = glyphs.get(d);
    if (was) was.uses += 1;
    else glyphs.set(d, { id: glyphs.size, uses: 1 });
    return { d, x: n(e.box.x), y: n(e.box.y) };
  };
  const still = [];
  const bars = boxes.map((box, i) => ({ box, moments: score[i].at.map((at) => ({ at: score[i].start + at, items: [], x: NaN })) }));
  const barAt = (e) => {
    const cx = (e.box.x + e.box.r) / 2;
    const cy = (e.box.y + e.box.b) / 2;
    const row = systems.reduce((best, s) => {
      const d = Math.max(s.top - cy, cy - s.bottom, 0);
      return d < best.d ? { s, d } : best;
    }, { d: Infinity }).s;
    return bars.find(({ box }) => box.top === row.top && cx > box.x && cx <= box.r + SP * 0.4);
  };
  const byBar = new Map(bars.map((b) => [b, []]));
  for (const e of kept) {
    const bar = INK.has(e.kind) ? barAt(e) : null;
    if (bar) byBar.get(bar).push(e);
    else still.push(draw(e));
  }
  for (const [bar, own] of byBar) {
    // The moments' places: the columns of heads and rests, from left to right, one for each moment of the .mscx.
    const heads = own.filter((e) => e.kind === 'Note' || e.kind === 'Rest').sort((a, b) => a.box.x - b.box.x);
    const columns = [];
    for (const h of heads) {
      const c = columns.at(-1);
      if (c && h.box.x - c.x < 1.0 * SP) c.r = Math.max(c.r, h.box.r);
      else columns.push({ x: h.box.x, r: h.box.r });
    }
    // A whole bar's rest stands in the middle of the bar, not at its first moment.
    if (columns.length !== bar.moments.length) {
      throw new Error(`bar ${bars.indexOf(bar) + 1}: ${columns.length} columns for ${bar.moments.length} moments`);
    }
    bar.moments.forEach((m, i) => { m.x = columns[i].x; m.r = columns[i].r; });
    const nearest = (x) => bar.moments.reduce((a, b) => (Math.abs((b.x + b.r) / 2 - x) < Math.abs((a.x + a.r) / 2 - x) ? b : a));
    for (const e of own) {
      let m;
      if (e.kind === 'Beam') m = nearest(e.box.r); // drawn once its last note is there
      else if (e.kind === 'Accidental') m = bar.moments.find((c) => c.x > e.box.x) ?? bar.moments.at(-1);
      else if (e.kind === 'NoteDot') m = [...bar.moments].reverse().find((c) => c.x < e.box.x) ?? bar.moments[0];
      else m = nearest((e.box.x + e.box.r) / 2);
      m.items.push(draw(e));
    }
  }
  const mark = (item) => {
    if (typeof item === 'string') return item;
    const g = glyphs.get(item.d);
    return g.uses > 1 ? `<use href="#PREFIX${g.id}" x="${item.x}" y="${item.y}"/>` : `<path transform="translate(${item.x} ${item.y})" d="${item.d}"/>`;
  };
  const defs = [...glyphs].filter(([, g]) => g.uses > 1).map(([d, g]) => `<path id="PREFIX${g.id}" d="${d}"/>`).join('');
  const x = Math.min(...kept.map((e) => e.box.x)) - 0.4 * SP;
  const y = Math.min(...kept.map((e) => e.box.y)) - pad * SP;
  const r = Math.max(...kept.map((e) => e.box.r)) + 0.4 * SP;
  const b = Math.max(...kept.map((e) => e.box.b)) + pad * SP;
  const view = [x, y, r - x, b - y].map(n).join(' ');
  const body = `<defs>${defs}</defs><g class="still">${still.map(mark).join('')}</g>` + bars.map(({ box, moments: ms }, i) =>
    `<g class="bar" data-bar="${i + 1}" data-box="${[box.x, box.top, box.r, box.bottom].map(n).join(' ')}">${ms.map((m) => `<g data-at="${+m.at.toFixed(3)}" data-x="${n(m.x)}">${m.items.map(mark).join('')}</g>`).join('')}</g>`).join('');
  return { view, body };
}
const write = (name, { view, body }) => {
  const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${body.replaceAll('PREFIX', `${name.replace(/[^a-z]/g, '')}-`)}</svg>\n`;
  writeFileSync(join(out, `${name}.svg`), text);
  console.log(`${name}.svg: ${(text.length / 1024).toFixed(1)} KB, viewBox ${view}`);
};

// ---------- Where each bar is in the photo ----------
/** The homography of photo.py's "good" shot: from the page (0 to 1 in both directions) to the photo's pixels. */
function photoOf(page) {
  const [W, H] = [3024, 4032];
  const w = 2600;
  const h = (w * page.h) / page.w;
  const [persp, turn] = [0.012, 1.0];
  const s = Math.min((W * 0.9) / w, (H * 0.92) / h);
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [x * s, y * s]);
  c[0][0] += w * s * persp;
  c[1][0] -= w * s * persp * 0.6;
  c[1][1] += h * s * persp * 0.4;
  const a = (turn * Math.PI) / 180;
  const q = c.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a) + W / 2, x * Math.sin(a) + y * Math.cos(a) + H / 2]);
  // The square to the quadrilateral (Heckbert).
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const M = [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0];
  return (u, v) => {
    const z = g * u + k * v + 1;
    return [(M[0] * u + M[1] * v + M[2]) / z, (M[3] * u + M[4] * v + M[5]) / z];
  };
}

const jobs = [];
if (only.has('scan')) {
  const file = join(cache, 'elise-converted.mscz');
  const score = moments(file);
  jobs.push((async () => write('scan-wide', compose(await exportSvg('elise-wide', relayout(file, { spaces: 82, breaks: [3, 5, 7], distance: 5.5 })), score)))());
  jobs.push((async () => write('scan-narrow', compose(await exportSvg('elise-narrow', relayout(file, { spaces: 62, breaks: [3, 5, 7], distance: 5.5 })), score, { only: 2 })))());
  jobs.push((async () => {
    // The printed page itself, as photographed: its bars, through the photo's perspective.
    const svg = await exportSvg('elise-page', join(root, 'videos/converter/assets/score/Fur_Elise.musicxml'));
    const [, , w, h] = svg.match(/viewBox="([^"]*)"/)[1].split(' ').map(Number);
    const at = photoOf({ w, h });
    const bars = systemsOf(elements(svg)).flatMap(({ x, top, bottom, bars: ends }) => {
      let from = x;
      return ends.map((to) => {
        const [l, r, t, b] = [from / w, to / w, (top - 1.5 * SP) / h, (bottom + 1.5 * SP) / h];
        from = to;
        return [at(l, t), at(r, t), at(r, b), at(l, b)].map((p) => p.map((v) => Math.round(v)));
      });
    });
    // The photo, as sent, lighter for the page.
    const jpg = join(out, 'photo.jpg');
    ff(['-i', join(root, 'videos/converter/.work/photos/Fur_Elise-good.jpg'), '-vf', 'scale=1512:-2:flags=lanczos', '-q:v', '3', jpg]);
    const cli = join(root, '.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
    const origin = 'Not generated: a simulated phone photo of a printed page of Fuer Elise (public domain), engraved by the Melodraft app and put in perspective, light and grain by videos/converter/capture/photo.py. It is the very picture sent to the Converter.';
    if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${jpg}" --prompt "${origin}"`, { stdio: 'inherit' });
    else execFileSync(cli, ['embed-prompt', jpg, '--prompt', origin], { stdio: 'inherit' });
    writeFileSync(join(out, 'photo.json'), JSON.stringify({ width: 3024, height: 4032, bars }) + '\n');
    console.log(`photo.json: ${bars.length} bars, page ${w} x ${h}`);
  })());
}
if (only.has('audio')) {
  const file = join(cache, 'minuet-converted.mscz');
  const score = moments(file);
  jobs.push((async () => write('audio-wide', compose(await exportSvg('minuet-wide', relayout(file, { spaces: 112, breaks: [4], distance: 6 })), score)))());
  jobs.push((async () => write('audio-narrow', compose(await exportSvg('minuet-narrow', relayout(file, { spaces: 52, breaks: [2, 4, 6], distance: 5 })), score)))());
}

// ---------- Sounds ----------
const RATE = 16000;
const pcm = (file) => {
  const raw = ff(['-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
};
if (only.has('audio')) {
  // The recording that was converted, lighter (mono), and its waveform: the loudest sample of each of 120 slices.
  const mp3 = join(cache, 'minuet.mp3');
  const small = join(out, 'minuet.mp3');
  ff(['-i', mp3, '-ac', '1', '-ar', '32000', '-b:a', '56k', '-map_metadata', '-1', small]);
  const wave = pcm(small);
  const onset = wave.findIndex((v) => Math.abs(v) > 0.01) / RATE;
  const slices = 120;
  const peaks = Array.from({ length: slices }, (_, i) => {
    let top = 0;
    for (let j = Math.floor((i * wave.length) / slices); j < ((i + 1) * wave.length) / slices; j += 1) top = Math.max(top, Math.abs(wave[j]));
    return top;
  });
  const loudest = Math.max(...peaks);
  const score = moments(join(cache, 'minuet-converted.mscz'));
  writeFileSync(join(out, 'peaks.json'), JSON.stringify({
    seconds: +(wave.length / RATE).toFixed(3), onset: +onset.toFixed(3), tempo: 104, beats: score.at(-1).start + score.at(-1).length,
    peaks: peaks.map((p) => +(p / loudest).toFixed(3)),
  }) + '\n');
  console.log(`minuet.mp3: ${(readFileSync(small).length / 1024).toFixed(0)} KB, ${(wave.length / RATE).toFixed(2)} s, first note at ${onset.toFixed(3)} s`);
}
if (only.has('pen')) {
  // The app's piano, every other semitone from C4 to C6 (the keys between play the one below, a semitone faster): a score of
  // single notes, exported by the app as MP3, two seconds a note.
  const keep = join(cache, 'keys.mp3');
  if (!existsSync(keep)) {
    const NAMES = [['C', 0], ['D', 0], ['E', 0], ['F', 1], ['G', 1], ['A', 1]];
    const bar = (i) => {
      const [step, alter] = NAMES[i % 6];
      const octave = 4 + Math.floor(i / 6);
      return `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>'}<note><pitch><step>${step}</step>${alter ? '<alter>1</alter>' : ''}<octave>${octave}</octave></pitch><duration>3</duration><type>half</type><dot/></note><note><rest/><duration>1</duration><type>quarter</type></note></measure>`;
    };
    const xml = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: 13 }, (_, i) => bar(i)).join('')}</part></score-partwise>`;
    server ??= serve(join(root, 'dist-leve'), { compress: false });
    browser ??= chromium.launch({ channel: 'chrome', headless: true });
    const context = await (await browser).newContext({ viewport: { width: 1200, height: 800 }, locale: 'en-US', acceptDownloads: true });
    await context.addInitScript(() => delete window.showSaveFilePicker);
    const page = await context.newPage();
    await page.goto((await server).url);
    await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
    await page.locator('#file').setInputFiles({ name: 'keys.musicxml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await page.locator('canvas.page').first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.leveCommand('file-export'));
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.waitFor();
    await dialog.locator('select').filter({ has: page.locator('option[value="mp3"]') }).first().selectOption('mp3');
    await page.waitForTimeout(300);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), dialog.getByRole('button', { name: 'Export…' }).click()]);
    await download.saveAs(keep);
    await context.close();
  }
  const small = join(out, 'keys.mp3');
  ff(['-i', keep, '-t', '26', '-ac', '1', '-ar', '32000', '-b:a', '48k', '-af', 'volume=6dB,alimiter=limit=0.9', '-map_metadata', '-1', small]);
  const wave = pcm(small);
  const onsets = Array.from({ length: 13 }, (_, i) => {
    const from = Math.round((i * 2 - (i ? 0.1 : 0)) * RATE);
    let at = from;
    while (at < wave.length && Math.abs(wave[at]) < 0.02) at += 1;
    return +(at / RATE).toFixed(3);
  });
  console.log(`keys.mp3: ${(readFileSync(small).length / 1024).toFixed(0)} KB, notes at ${onsets.join(' ')}`);

  // The glyphs of the pen plate, from an engraving of the app's (the landing's own melody, and the page of "Für Elise" for
  // the sharp), each from its own top left corner, with the baseline it hangs from.
  const list = elements(await exportSvg('melody', join(root, 'landing/scripts/proof/convert-melody.musicxml')));
  const sharps = elements(await exportSvg('sharp', join(root, 'videos/converter/assets/score/Fur_Elise.musicxml')));
  const [first] = systemsOf(list, 1);
  // The melody is engraved larger than the other scores: its glyphs come down to the same staff space.
  const shrink = SP / ((first.bottom - first.top) / 4);
  for (const e of list) {
    const by = ([x, y]) => [x * shrink, y * shrink];
    if (e.path) e.path = e.path.map(([letter, ...points]) => [letter, ...points.map(by)]);
    e.points = e.points.map(by);
    e.width *= shrink;
    for (const side of ['x', 'y', 'r', 'b']) e.box[side] *= shrink;
  }
  first.top *= shrink;
  first.bottom *= shrink;
  const from = (e, y) => ({ d: relative(e), dx: Math.round(e.box.x), dy: Math.round(e.box.y - y), w: Math.round(e.box.r - e.box.x), h: Math.round(e.box.b - e.box.y) });
  const inFirst = (kind) => list.filter((e) => e.kind === kind && e.box.b > first.top - 4 * SP && e.box.y < first.bottom + 4 * SP).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y);
  const head = (e) => (e.box.y + e.box.b) / 2;
  const notes = inFirst('Note');
  const [pageOne] = systemsOf(sharps);
  const sharp = sharps.filter((e) => e.kind === 'Accidental' && e.box.y < pageOne.bottom).sort((a, b) => a.box.x - b.box.x)[0];
  const dSharp = sharps.filter((e) => e.kind === 'Note' && e.box.y < pageOne.top + 5 * SP && e.box.x > sharp.box.x).sort((a, b) => a.box.x - b.box.x)[0];
  // The half note's head: the first head of the minuet's left hand (its bass starts with a half note).
  const minuet = elements(readFileSync(join(cache, 'minuet.svg'), 'utf8'));
  const [row] = systemsOf(minuet);
  const half = minuet.filter((e) => e.kind === 'Note' && e.box.y > row.top + 6 * SP && e.box.y < row.bottom).sort((a, b) => a.box.x - b.box.x)[0];
  const glyphs = {
    space: SP,
    clef: from(inFirst('Clef')[0], first.top),
    time: inFirst('TimeSig').map((e) => from(e, first.top)),
    head: from(notes[0], head(notes[0])),
    half: from(half, head(half)),
    sharp: { ...from(sharp, head(dSharp)), gap: Math.round(dSharp.box.x - sharp.box.r) },
    lines: inFirst('StaffLines')[0]?.width,
    stem: inFirst('Stem')[0].width,
    bar: inFirst('BarLine')[0].width,
  };
  writeFileSync(join(out, 'glyphs.json'), JSON.stringify(glyphs) + '\n');
  console.log('glyphs:', JSON.stringify({ ...glyphs, clef: { ...glyphs.clef, d: glyphs.clef.d.length }, time: glyphs.time.map((t) => [t.dx, t.dy, t.w, t.h]) }).slice(0, 400), '... sharp', glyphs.sharp.dy, glyphs.sharp.gap, 'half', glyphs.half.w, glyphs.half.dy, glyphs.half.d.length);
}
const results = await Promise.allSettled(jobs);
for (const r of results) if (r.status === 'rejected') console.error(r.reason);
if (browser) await (await browser).close();
if (server) await (await server).close();
process.exit(results.some((r) => r.status === 'rejected') ? 1 : 0);
