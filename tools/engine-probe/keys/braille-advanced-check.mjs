// Item 2e3e of docs/PARIDADE.md: Preferences > Braille (the lyrics tables) and Advanced, on the web, against the real
// app (keys/braille-advanced-real.ps1).
//
// In real Chrome at 1600×1000, one browser context per case; settings go into the kept MuseScore4.ini before the app
// starts, through a plain page of the same site (as import-check.mjs does).
//   panel-<n>   keys/braille-cases.json's case <n>: the Braille panel on and that lyrics table; lyrics-tables.mscz opened,
//               the flute's first note clicked (the panel shows the first measure, with its lyrics) and its fourth (the
//               second measure). The app says which table it uses ("[braille] the table for lyrics: …", after the page
//               downloaded it when it isn't in the build) and gives its panel's text (globalThis.parityBraille, web
//               only). Checked: the table; the text read dot by dot from the web's screenshot is the text the app gave
//               (so the reading works); the real app's screenshot, read the same way, has the same words; and the
//               lyrics differ from the default table's (the table took effect)
//   change      the default table at the start; Preferences > Braille, another table picked in the list, OK: the page
//               downloads it, the app uses it at once, and the panel's lyrics are those of panel-<that table>
//   advanced    Preferences > Advanced: screenshots of the list from the top to the end (compared by eye with the real
//               app's: the same rows in the same order, with the same values, but "Show occasional MuseHub promotions")
//   advanced-change, advanced-reset  the clicks of the real app's cases of the same names; the kept MuseScore4.ini has
//               the keys and values the real app wrote (its settings.after.ini)
//   tables      every file of braille-tables/tables.json is served (HTTP 200, and the bytes of the build's copy)
//   explore     screenshots of the score with the panel, and of Preferences > Braille with the table's list opened
// Usage: node tools/engine-probe/keys/braille-advanced-check.mjs <outDir> [<real dir> | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBox } from './braille-read-png.mjs';

const outDir = resolve(process.argv[2] ?? '.cache/braille-advanced-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const CASES = JSON.parse(readFileSync(fileURLToPath(new URL('./braille-cases.json', import.meta.url)), 'utf8')).cases;
const ALL = [...Object.keys(CASES).map((c) => `panel-${c}`), 'change', 'advanced', 'advanced-change', 'advanced-reset', 'tables'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/braille/lyrics-tables.mscz');
const BUILD = resolve('.cache/phase0/out/web');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const ADVANCED_PAGE = [440, 717]; // since item 2e4c (MIDI mappings, after Audio & MIDI), 36 px lower
const BRAILLE_PAGE = [440, 753];
const OK = [1009, 824];
const CANCEL = [1153, 824];
// On the Advanced page: Palette scale's up arrow, Smooth panning, "Export invisible elements to MusicXML", Reset to default
const SCALE_UP = [1167, 352];
const SMOOTH_PANNING = [1062, 392];
const EXPORT_INVISIBLE = [1062, 733];
const RESET_TO_DEFAULT = [677, 264];
// On the Braille page: the table's list
const TABLE_LIST = [934, 397];
// The score (lyrics-tables.mscz): the flute's first and fourth notes, set by explore
const NOTE1 = JSON.parse(process.env.NOTE1 ?? '[709,386]');
const NOTE4 = JSON.parse(process.env.NOTE4 ?? '[794,376]');
// The Braille panel's text, in the screenshots: the web's and the real app's (maximized; two full lines)
const WEB_PANEL = JSON.parse(process.env.WEB_PANEL ?? '[305,922,1290,46]');
const REAL_PANEL = [395, 935, 1500, 44];
const DPR = Number(process.env.WEB_DPR ?? 2);

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const reader = await chromium.launch();

async function session(name, iniText = '') {
  const dir = join(outDir, name);
  mkdirSync(dir, { recursive: true });
  // At twice the pixels (Qt for WebAssembly draws at the page's device pixel ratio): the panel's braille dots are one
  // pixel wide at 1×, too small to read; the layout and the places are the same
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: DPR, locale: 'en-US' });
  const first = await context.newPage();
  await first.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
  await first.evaluate(({ key, text }) => { if (text) localStorage.setItem(key, text); }, { key: INI_KEY, text: iniText });
  await first.close();
  const t = {
    dir, log: [], errors: [],
    async open() {
      const page = await context.newPage();
      page.on('pageerror', (e) => t.errors.push(e.message));
      page.on('console', (m) => t.log.push(m.text()));
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      t.page = page;
      return page;
    },
    async openScore() {
      await t.page.locator('#file').setInputFiles(SCORE);
      await t.page.waitForTimeout(6000);
    },
    shot: (shot) => t.page.screenshot({ path: join(dir, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await t.page.mouse.click(x, y);
      await t.page.waitForTimeout(wait);
    },
    async wheel([x, y], notches) {
      await t.page.mouse.move(x, y);
      for (let i = 0; i < Math.abs(notches); i++) {
        await t.page.mouse.wheel(0, notches > 0 ? -100 : 100);
        await t.page.waitForTimeout(800);
      }
    },
    async preferences(pageAt) {
      await t.click(EDIT, 800);
      await t.click(PREFERENCES, 3000);
      await t.click(pageAt, 1500);
    },
    braille: () => t.page.evaluate(() => globalThis.parityBraille?.info ?? null),
    async waitTable(file, ms = 20_000) {
      const end = Date.now() + ms;
      const said = () => t.log.some((l) => l.includes(`[braille] the table for lyrics: ${file}`));
      while (!said() && Date.now() < end) await t.page.waitForTimeout(250);
      return said();
    },
    keptIni: () => t.page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    close: () => context.close(),
  };
  return t;
}

const iniOf = (lines) => lines.join('\n') + '\n';
const brailleIni = (table) => iniOf(['[score]', 'braille\\status=true', `braille\\table=${table}`]);

// The text the app gave for each case's measures, for the other cases
const panelTexts = {};

// The panel's first two lines (the measure and the first verse's lyrics; the real app's panel shows two whole lines),
// in the web's screenshot (to show the check works) and in the real app's (verifyBrailleDots)
const PANEL_LINES = 2;
async function comparePanel(name, measure, dir, text) {
  const shown = (text ?? '').split('\n').slice(0, PANEL_LINES).join(' / ');
  const web = await verifyBox(reader, join(dir, `${measure}-panel.png`), [0, 0, WEB_PANEL[2] * DPR, WEB_PANEL[3] * DPR], text ?? '', PANEL_LINES);
  check(`panel-${name} ${measure}: the web's panel shows the app's text`, web.ok,
    `${shown}${web.ok ? '' : `; ${web.lines.map((l) => l.why ?? 'ok').join(' | ')}`}`);
  const realPng = realDir && join(realDir, `panel-${name}`, `${measure}.png`);
  if (realPng && existsSync(realPng)) {
    const real = await verifyBox(reader, realPng, REAL_PANEL, text ?? '', PANEL_LINES);
    check(`panel-${name} ${measure}: the real app's panel shows the same text`, real.ok,
      real.ok ? '' : real.lines.map((l) => l.why ?? 'ok').join(' | '));
    // A control: when the default table gives other lyrics here, the real panel must not pass as showing them
    const other = panelTexts.default?.[measure];
    if (name !== 'default' && other && other.split('\n').slice(0, PANEL_LINES).join('\n') !== (text ?? '').split('\n').slice(0, PANEL_LINES).join('\n')) {
      const wrong = await verifyBox(reader, realPng, REAL_PANEL, other, PANEL_LINES);
      check(`panel-${name} ${measure}: (control) the real app's panel doesn't pass for the default table's text`, !wrong.ok);
    }
  }
}

async function panelCase(name) {
  const entry = CASES[name];
  // REUSE=1: the web's screenshots and texts of an earlier run, compared again (no app started)
  const kept = join(outDir, `panel-${name}`);
  if (process.env.REUSE === '1' && existsSync(join(kept, 'measure2.txt'))) {
    const texts = {};
    for (const measure of ['measure1', 'measure2']) {
      texts[measure] = readFileSync(join(kept, `${measure}.txt`), 'utf8');
      await comparePanel(name, measure, kept, texts[measure]);
    }
    panelTexts[name] = texts;
    if (name !== 'default' && panelTexts.default) {
      check(`panel-${name}: the lyrics differ from the default table's`, texts.measure1 !== panelTexts.default.measure1);
    }
    return;
  }
  const file = /\[([^\]]+)\]/.exec(entry.table)[1];
  const t = await session(`panel-${name}`, brailleIni(entry.table));
  await t.open();
  check(`panel-${name}: the app uses ${file}`, await t.waitTable(file));
  await t.openScore();
  const texts = {};
  for (const [measure, note] of [['measure1', NOTE1], ['measure2', NOTE4]]) {
    await t.click(note, 1500);
    await t.shot(measure);
    await t.page.screenshot({ path: join(t.dir, `${measure}-panel.png`), scale: 'device',
      clip: { x: WEB_PANEL[0], y: WEB_PANEL[1], width: WEB_PANEL[2], height: WEB_PANEL[3] } });
    texts[measure] = await t.braille();
    writeFileSync(join(t.dir, `${measure}.txt`), texts[measure] ?? '');
    await comparePanel(name, measure, t.dir, texts[measure]);
  }
  panelTexts[name] = texts;
  if (name !== 'default' && panelTexts.default) {
    check(`panel-${name}: the lyrics differ from the default table's`, texts.measure1 !== panelTexts.default.measure1);
  }
  check(`panel-${name}: no error in the page`, !t.errors.length, t.errors.join('; '));
  writeFileSync(join(t.dir, 'console.log'), t.log.join('\n'));
  await t.close();
}

for (const c of cases) {
  if (c.startsWith('panel-')) {
    await panelCase(c.slice(6));
  } else if (c === 'explore') {
    const t = await session('explore', brailleIni(CASES.default.table));
    await t.open();
    await t.openScore();
    await t.shot('score');
    if (NOTE1[0]) { await t.click(NOTE1, 1500); await t.shot('note1'); console.log(await t.braille()); }
    await t.preferences(BRAILLE_PAGE);
    await t.shot('braille');
    await t.click(TABLE_LIST, 1500);
    await t.shot('tables');
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(500);
    await t.click(CANCEL, 1000);
    writeFileSync(join(t.dir, 'console.log'), t.log.join('\n'));
    await t.close();
  } else if (c === 'advanced') {
    const t = await session('advanced');
    await t.open();
    await t.preferences(ADVANCED_PAGE);
    await t.shot('advanced-0');
    await t.wheel([900, 600], -3);
    await t.shot('advanced-1');
    await t.wheel([900, 600], -12);
    await t.shot('advanced-end');
    await t.click(CANCEL, 1000);
    check('advanced: no error in the page', !t.errors.length, t.errors.join('; '));
    await t.close();
  } else if (c === 'advanced-change' || c === 'advanced-reset') {
    const reset = c === 'advanced-reset';
    const t = await session(c, reset ? iniOf(['[application]', 'paletteScale=2', 'playback\\smoothPan=true', '[project]', 'createBackupBeforeSaving=false']) : '');
    await t.open();
    await t.preferences(ADVANCED_PAGE);
    if (reset) {
      await t.shot('before');
      await t.click(RESET_TO_DEFAULT, 800);
    } else {
      await t.click(SCALE_UP, 400);
      await t.click(SCALE_UP, 400);
      await t.click(SMOOTH_PANNING, 400);
      await t.click(EXPORT_INVISIBLE, 600);
    }
    await t.shot(reset ? 'reset' : 'changed');
    await t.click(OK, 1500);
    const kept = await t.keptIni();
    writeFileSync(join(t.dir, 'kept.ini'), kept);
    const wanted = reset
      ? ['paletteScale=1', 'playback\\smoothPan=false', 'createBackupBeforeSaving=true']
      : ['paletteScale=3', 'playback\\smoothPan=true', 'musicXml\\exportInvisibleElements=true'];
    const realIni = realDir && existsSync(join(realDir, c, 'settings.after.ini')) ? readFileSync(join(realDir, c, 'settings.after.ini'), 'utf8') : null;
    for (const line of wanted) {
      check(`${c}: the kept MuseScore4.ini has ${line}`, kept.split(/\r?\n/).includes(line));
      if (realIni) check(`${c}: the real app wrote ${line} too`, realIni.split(/\r?\n/).includes(line));
    }
    check(`${c}: no error in the page`, !t.errors.length, t.errors.join('; '));
    await t.close();
  } else if (c === 'change') {
    const target = CASES[process.env.CHANGE_TO ?? 'de2'];
    const file = /\[([^\]]+)\]/.exec(target.table)[1];
    const t = await session('change', iniOf(['[score]', 'braille\\status=true']));
    await t.open();
    await t.openScore();
    await t.preferences(BRAILLE_PAGE);
    // The list opened, and an entry clicked (German contracted braille [de-g2.ctb] is in view when it opens)
    await t.click(TABLE_LIST, 1200);
    await t.shot('list');
    await t.click(JSON.parse(process.env.CHANGE_AT ?? '[940,187]'), 800);
    await t.page.waitForTimeout(800);
    await t.shot('picked');
    await t.click(OK, 1500);
    check(`change: the app asked the page for ${file}`, t.log.some((l) => l.includes(`[braille] asking the page for the table ${file}`)));
    check(`change: the app uses ${file}`, await t.waitTable(file));
    check(`change: the kept MuseScore4.ini has the table`, (await t.keptIni()).includes(`braille\\table=${target.table}`));
    await t.click(NOTE1, 1500);
    const text = await t.braille();
    writeFileSync(join(t.dir, 'measure1.txt'), text ?? '');
    const other = existsSync(join(outDir, `panel-${process.env.CHANGE_TO ?? 'de2'}`, 'measure1.txt'))
      ? readFileSync(join(outDir, `panel-${process.env.CHANGE_TO ?? 'de2'}`, 'measure1.txt'), 'utf8') : null;
    if (other !== null) check('change: the panel shows what it shows with that table from the start', text === other);
    check('change: no error in the page', !t.errors.length, t.errors.join('; '));
    writeFileSync(join(t.dir, 'console.log'), t.log.join('\n'));
    await t.close();
  } else if (c === 'tables') {
    const manifest = JSON.parse(readFileSync(join(BUILD, 'braille-tables', 'tables.json'), 'utf8'));
    const t = await session('tables');
    const page = await t.open();
    const bad = await page.evaluate(async (files) => {
      const out = [];
      for (const f of files) {
        const r = await fetch(`braille-tables/${encodeURIComponent(f)}`);
        if (!r.ok) { out.push(`${f}: ${r.status}`); continue; }
        out.push(`${f}=${(await r.arrayBuffer()).byteLength}`);
      }
      return out;
    }, manifest.files);
    const wrong = bad.filter((s) => {
      const [f, size] = s.split('=');
      return size === undefined || Number(size) !== readFileSync(join(BUILD, 'braille-tables', f)).length;
    });
    check(`tables: all ${manifest.files.length} files served with their size`, wrong.length === 0, wrong.slice(0, 5).join(', '));
    await t.close();
  }
}

await reader.close();
await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
