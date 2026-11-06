// Typing lyrics and chord symbols from the keyboard of the system, in Chrome with a window (item 5c).
// Playwright's keys go straight to the page; here each key goes through Windows (os-keys.ps1), as a
// user's keyboard does, so the browser makes the key events itself, with the layout of the window:
//   - US layout: letters, "-" and Space; Shift+- (melisma) and accented letters typed as characters
//     (SendInput with KEYEVENTF_UNICODE, as an input method or the on-screen keyboard sends them);
//   - Brazilian ABNT2 layout, switched on for the Chrome window only (and back to US at the end): ç from its
//     own key, ã from the tilde dead key and a, é from the acute dead key and e;
//   - chord symbols: Space, ";" (next beat) and Shift+; (previous beat);
//   - Shift+, and Shift+. (crescendo and diminuendo).
// The score is then saved, and the lyrics, chord symbols and hairpins in its .mscx are checked against
// what was typed. Takes the keyboard for about a minute: don't type meanwhile.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/os-typing.mjs <outDir>
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/os-typing');
const score = resolve('tests/fixtures/editor/real-wizard.mscz');
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
const osKeys = fileURLToPath(new URL('./os-keys.ps1', import.meta.url));

// The six notes of keys-web.txt, at 1600x1000
const NOTE = [null, [710, 387], [735, 383], [759, 379], [793, 376], [818, 372], [842, 369]];

const os = (keys) => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', osKeys, 'Google Chrome', 'none', keys], { encoding: 'utf8' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}${e.message}`;
  }
};

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome', headless: false, viewport: { width: 1600, height: 1000 }, acceptDownloads: true,
});
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
const page = context.pages()[0] ?? await context.newPage();
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
const steps = [];
const results = [];
let saved = null;
try {
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(score);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score));
  await page.waitForTimeout(3000);
  await page.bringToFront();
  await page.mouse.click(721, 375);
  for (const k of ['n', '5', 'g', 'a', 'b', 'c', 'd', 'e', 'Escape']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);

  const run = async (label, note, keys) => {
    await page.bringToFront();
    if (note) {
      await page.mouse.click(...NOTE[note]);
      await page.waitForTimeout(400);
    }
    const out = os(keys);
    steps.push({ label, note, keys, out: out.trim() });
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(outDir, `${label}.png`) });
  };

  // Verse 1, US layout: Can-ção de (melisma) fim; the accented letters as characters
  await run('us-verse1', 1, 'ctrl+l shift+c a n minus char:ç char:ã o space d e shift+minus f i m esc esc');
  // Verse 2, ABNT2: ma-çã é, from the ç key and the dead keys
  await run('abnt2-verse2', 1, 'ctrl+l down layout:00000416 m a minus oem1 oem7 a space oem4 e layout:00000409 esc esc');
  // Verse 3, characters only: Ção
  await run('chars-verse3', 1, 'ctrl+l down down char:Ç char:ã char:o esc esc');
  // Chord symbols: G, D then ; to the next beat, E, Shift+; back, 7 (D7)
  await run('chords', 4, 'ctrl+k shift+g space shift+d semicolon shift+e shift+semicolon 7 esc esc');
  // Hairpins
  await run('crescendo', 2, 'shift+comma esc');
  await run('diminuendo', 5, 'shift+period esc');

  await page.bringToFront();
  const dl = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await page.keyboard.press('Control+s');
  const d = await dl;
  if (d) {
    saved = join(outDir, 'os-typing.mscz');
    copyFileSync(await d.path(), saved);
  }
} finally {
  // Back to US for the window, whatever happened
  await page.bringToFront().catch(() => {});
  os('layout:00000409');
  await context.close();
}

if (!saved) {
  console.log('the score was not saved');
  process.exit(1);
}
const files = unzipSync(readFileSync(saved));
const mscx = strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))]);
const lyrics = [...mscx.matchAll(/<Lyrics>([\s\S]*?)<\/Lyrics>/g)].map((m) => ({
  verse: Number(/<no>(\d+)<\/no>/.exec(m[1])?.[1] ?? 0) + 1,
  syllabic: /<syllabic>(\w+)<\/syllabic>/.exec(m[1])?.[1] ?? 'single',
  text: /<text>([^<]*)<\/text>/.exec(m[1])?.[1],
  melisma: /<ticks_f>/.test(m[1]),
}));
const harmony = [...mscx.matchAll(/<Harmony>([\s\S]*?)<\/Harmony>/g)].map((m) => {
  const root = /<root>(\d+)<\/root>/.exec(m[1])?.[1];
  const name = /<name>([^<]*)<\/name>/.exec(m[1])?.[1] ?? '';
  return `${root}:${name}`;
});
const hairpins = [...mscx.matchAll(/<HairPin>([\s\S]*?)<\/HairPin>/g)].map((m) => /<subtype>(\d+)<\/subtype>/.exec(m[1])?.[1] ?? '0');

const verse = (n) => lyrics.filter((l) => l.verse === n).map((l) => `${l.text}${l.syllabic === 'begin' || l.syllabic === 'middle' ? '-' : ''}${l.melisma ? '_' : ''}`).join(' ');
const check = (what, got, expected) => {
  results.push({ what, got, expected, ok: got === expected });
  console.log(`${got === expected ? 'OK  ' : 'FAIL'}  ${what}: ${JSON.stringify(got)}${got === expected ? '' : ` (expected ${JSON.stringify(expected)})`}`);
};
check('verse 1, US layout, accents as characters, Shift+- melisma', verse(1), 'Can- ção de_ fim');
check('verse 2, ABNT2 layout, ç key and dead keys', verse(2), 'ma- çã é');
check('verse 3, characters', verse(3), 'Ção');
// Root numbers are tonal pitch classes: G 15, D 16, E 18
check('chord symbols with Space, ";" and Shift+;', harmony.join(' '), '15: 16:7 18:');
check('Shift+, and Shift+. (subtype 0 crescendo, 1 diminuendo)', hairpins.join(' '), '0 1');
writeFileSync(join(outDir, 'results.json'), JSON.stringify({ steps, lyrics, harmony, hairpins, results }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} as typed`);
process.exit(failed ? 1 : 0);
