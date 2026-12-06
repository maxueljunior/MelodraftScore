// Checks the Percussion panel's notation preview and sound title (item L9r20 of docs/LEVE.md) in the page built
// (`npm run build:leve`), in Chromium, on drum-base.mscz (item L9r5), its drum staff's second measure selected: the
// sound title above the pads ("MS Basic", PercussionPanelModel::updateSoundTitle for a track with MS Basic's
// automatic sound); Layout > Notation preview, then each pad's preview by its draw commands, against what the desktop's
// code gives (PercussionUtilities::getDrumNoteForPreview painted by EngravingItemPreviewPainter::paintPreview with the
// spatium 6.25 in a pad of 92 by 67 pixels: the staff's five lines 3 pixels in from the sides, the middle one in the
// middle, half transparent; the drum's notehead on its line, centred across; a stem), its canvas drawn, the drum's
// name as its tooltip; the setting kept after the page is loaded again; Pad names back. (The prototype's Percussion
// panel does not stay drawn in the WebAssembly window: decision 1 of L9r17.)
// Usage: node tools/leve/check-percussion-preview.mjs [dist-leve] [--viewport=1600x1000] [--shot=file.png]
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/note-input');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const shot = option('--shot', '');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

/** The desktop's preview, in the pad's pixels (EngravingItemPreviewPainter, PaintedEngravingItem) */
const W = 92;
const H = 67;
const SPATIUM = 6.25;
const TOP_LINE = H / 2 - (SPATIUM * 4) / 2;
/** The SMuFL quarter noteheads of the notehead groups (XML tags) drum-base's kit uses (Note::noteHead's table) */
const QUARTER_HEADS = {
  '': 0xe0a4,
  normal: 0xe0a4,
  cross: 0xe0a9,
  'circle-x': 0xe0b3,
  xcircle: 0xe0b3,
  'triangle-up': 0xe0be,
  'triangle-down': 0xe0c7,
  slashed1: 0xe0cf,
  diamond: 0xe0db,
  slash: 0xe101,
};
/** A drum's own noteheads (<noteheads>, Drumset::noteHeads), by their SMuFL names */
const SYMBOLS = { noteheadHeavyXHat: 0xe0f9, noteheadBlack: 0xe0a4, noteheadXBlack: 0xe0a9 };

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const context = await browser.newContext({ locale: 'en-US', viewport: { width, height } });
const page = await context.newPage();
// (item L9r22: the panel opened and closed by hand here, not by itself: Preferences > Percussion's "Never")
await page.addInitScript(() => localStorage.getItem('leve.prefs.app') || localStorage.setItem('leve.prefs.app', JSON.stringify({ percussionPanelAutoShowMode: 2 })));
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') console.log(`  (console: ${message.text()})`);
});

const open = async () => {
  await page.goto(server.url);
  await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await page.locator('#file').setInputFiles(join(fixtures, 'drum-base.mscz'));
  await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await page.locator('#score').focus();
  await page.keyboard.press('Control+Home');
  await page.evaluate(() => window.leveIdle());
  await page.keyboard.press('Control+ArrowRight');
  await page.evaluate(() => window.leveIdle());
  if (!(await page.evaluate(() => window.leveCommand('toggle-percussion-panel')))) fail('View > Percussion was not enabled');
  await page.waitForSelector('.perc-pad[data-pitch]', { timeout: 30000 });
};
const menuItem = (name) => page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: name });
const layoutMenu = async () => {
  await page.locator('.perc-tool', { hasText: 'Layout' }).click();
  await page.waitForSelector('.pop[role="menu"]');
};
const pitches = () => page.$$eval('.perc-pad[data-pitch]', (list) => list.map((el) => Number(el.dataset.pitch)));
const waitPreviews = async () => {
  const count = (await pitches()).length;
  await page.waitForFunction((n) => window.levePercussionPreviews().length === n, count, { timeout: 30000 });
  // (drawn in the next frame)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
};

await open();

// The sound title
const sound = page.locator('.perc-sound');
if (!(await sound.isVisible())) fail('the sound title is not shown');
const soundText = (await sound.textContent())?.trim();
if (soundText !== 'MS Basic') fail(`the sound title is "${soundText}", not "MS Basic"`);
console.log(`sound title: ${soundText}`);

// Layout > Notation preview
await layoutMenu();
if ((await menuItem('Pad names').getAttribute('aria-checked')) !== 'true') fail('Pad names is not checked at first');
await menuItem('Notation preview').click();
await waitPreviews();
if (shot) {
  await page.locator('.perc-grid').scrollIntoViewIfNeeded();
  await page.screenshot({ path: shot });
}
await layoutMenu();
if ((await menuItem('Notation preview').getAttribute('aria-checked')) !== 'true') fail('Notation preview is not checked');
await menuItem('Notation preview').click();

const previews = await page.evaluate(() => window.levePercussionPreviews().map((p) => ({ pitch: p.pitch, size: p.size, page: p.page })));
const looks = await page.evaluate(() =>
  [...document.querySelectorAll('.perc-pad[data-pitch]')].map((el) => ({ pitch: Number(el.dataset.pitch), title: el.title, label: el.getAttribute('aria-label') })),
);
console.log(`previews: ${previews.length} of ${looks.length} pads`);
if (option('--dump', '')) (await import('node:fs')).writeFileSync(option('--dump', ''), JSON.stringify(previews, null, 1));
if (!previews.length || previews.length !== looks.length) fail('not every pad has its preview');

/** The lines, glyphs and paths of a preview, in its pixels */
function drawn(preview) {
  const lines = [];
  const glyphs = [];
  let paths = 0;
  const walk = (item) => {
    for (const data of item.datas ?? []) {
      const state = preview.page.states[data.state];
      const t = state.transform.map((v) => v / 1000);
      const map = (x, y) => [t[0] * x + t[3] * y + t[6], t[1] * x + t[4] * y + t[7]];
      // (drawLine is a two-point polyline, mode 3: across, a staff or ledger line; else the stem)
      for (const p of data.polygons ?? []) {
        const points = p.polygon.map(([x, y]) => map(x / 1000, y / 1000));
        if (points.length === 2 && Math.abs(points[0][1] - points[1][1]) < 1e-6) {
          lines.push({ y: points[0][1], x1: points[0][0], x2: points[1][0], color: state.pen.color, width: state.pen.width * Math.abs(t[4]) });
        } else paths += 1;
      }
      paths += (data.paths ?? []).length;
      for (const text of data.texts ?? []) {
        const [x, y] = map(...(text.point ?? [0, 0]).map((v) => v / 1000));
        for (const ch of text.text) glyphs.push({ code: ch.codePointAt(0), x, y, family: state.font.family });
      }
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(preview.page.item);
  return { lines, glyphs, paths };
}

const near = (a, b, d = 0.05) => Math.abs(a - b) <= d;
for (const preview of previews) {
  const { lines, glyphs, paths } = drawn(preview);
  const name = looks.find((l) => l.pitch === preview.pitch);
  if (!name || !name.title || name.title !== name.label) fail(`pitch ${preview.pitch}: the pad's tooltip is "${name?.title}"`);
  if (preview.size[0] !== W || preview.size[1] !== H) fail(`pitch ${preview.pitch}: drawn in ${preview.size}`);
  // paintStaff: five lines, 6.25 apart, the middle one in the middle, from 3 to 89, half transparent
  const staff = lines.filter((l) => near(l.x1, 3) && near(l.x2, W - 3)).sort((a, b) => a.y - b.y);
  if (staff.length !== 5) fail(`pitch ${preview.pitch}: ${staff.length} staff lines`);
  staff.forEach((l, i) => {
    if (!near(l.y, TOP_LINE + i * SPATIUM)) fail(`pitch ${preview.pitch}: staff line ${i} at ${l.y}`);
  });
  if (preview === previews[0] && staff[0]) console.log(`  (staff line color ${staff[0].color}, width ${staff[0].width})`);
  // the notehead: one SMuFL glyph, centred across (the chord's box), on the drum's line
  // (SMuFL's noteheads, E0A0 to E0FF, and the slash noteheads, E100 to E10F)
  const heads = glyphs.filter((g) => g.code >= 0xe0a0 && g.code <= 0xe10f);
  if (heads.length !== 1) {
    fail(`pitch ${preview.pitch}: ${heads.length} noteheads (${glyphs.map((g) => g.code.toString(16)).join(' ')})`);
    continue;
  }
  const head = heads[0];
  const line = Math.round((head.y - TOP_LINE) / (SPATIUM / 2));
  if (!near(head.y, TOP_LINE + (line * SPATIUM) / 2, 0.01)) fail(`pitch ${preview.pitch}: the notehead at y ${head.y}, off the lines`);
  // (a stem: at least one path besides the staff lines; ledger lines are lines too)
  const ledgers = lines.length - staff.length;
  if (paths < 1 && ledgers < 1) fail(`pitch ${preview.pitch}: no stem`);
  preview.line = line;
  preview.head = head.code;
  console.log(`  ${preview.pitch} ${name?.title}: notehead U+${head.code.toString(16).toUpperCase()} on line ${line}, x ${head.x.toFixed(2)}, ${ledgers} ledger lines`);
}

// The lines and noteheads against the kit's (leve_action_kit through the worker is not exposed: the drumset saved)
const saved = await page.evaluate(async () => {
  const dump = await window.leveDump();
  return dump.mscz;
});
const { unzipSync } = await import('fflate');
const files = unzipSync(Buffer.from(saved, 'base64'));
const mscx = new TextDecoder().decode(Object.entries(files).find(([n]) => n.endsWith('.mscx'))[1]);
const drumsXml = [...mscx.matchAll(/<Drum pitch="(\d+)">([\s\S]*?)<\/Drum>/g)];
let compared = 0;
for (const preview of previews) {
  const xml = drumsXml.find((m) => Number(m[1]) === preview.pitch)?.[2];
  if (!xml || preview.line === undefined) continue;
  compared += 1;
  const line = Number(/<line>(-?\d+)<\/line>/.exec(xml)?.[1] ?? 0);
  const headTag = /<head>([^<]*)<\/head>/.exec(xml)?.[1] ?? '';
  if (preview.line !== line) fail(`pitch ${preview.pitch}: the notehead on line ${preview.line}, the kit says ${line}`);
  // (a drum with its own noteheads is drawn with its quarter one: the drumset read keeps them as HEAD_CUSTOM)
  const own = /<quarter>([^<]*)<\/quarter>/.exec(xml)?.[1];
  const want = own ? SYMBOLS[own] : QUARTER_HEADS[headTag];
  if (want === undefined) console.log(`  (pitch ${preview.pitch}: notehead group "${headTag}" not in the table, not compared)`);
  else if (preview.head !== want) {
    fail(`pitch ${preview.pitch}: notehead U+${preview.head.toString(16)}, the group "${headTag}" gives U+${want.toString(16)} (${xml.replace(/\s+/g, ' ')})`);
  }
}
console.log(`lines and noteheads compared with the kit saved: ${compared} drums`);
if (compared !== previews.length) fail(`only ${compared} of ${previews.length} drums compared with the kit saved`);

// Every canvas drawn
const blank = await page.$$eval('canvas.perc-preview', (list) =>
  list.filter((c) => {
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return false;
    return true;
  }).map((c) => c.dataset.pitch),
);
if (blank.length) fail(`blank previews: ${blank.join(' ')}`);

// Kept after the page is loaded again
await open();
await waitPreviews();
if (!(await page.locator('.perc.notation').count())) fail('Notation preview was not kept');

// Pad names back
await layoutMenu();
await menuItem('Pad names').click();
if (await page.locator('canvas.perc-preview').count()) fail('Pad names left previews');
const firstName = await page.locator('.perc-name').first().textContent();
if (!firstName?.trim()) fail('Pad names shows no name');

await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'no failures');
process.exit(failures ? 1 : 0);
