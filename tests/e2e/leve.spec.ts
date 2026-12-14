// The light version (leve/, docs/LEVE.md): the engine in a page, inside the app's shell. Serves the built page
// (dist-leve/) itself, so it runs both with `npm run test:leve` and inside `npm run test:e2e`.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { chromium, expect, firefox, test, webkit, type Locator, type Page } from '@playwright/test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { preview, type PreviewServer } from 'vite';

const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const SECOND = 'tests/fixtures/playback/repeats.mscz';
const MUSICXML = 'tests/fixtures/search-fixture.musicxml';
const MUSICXML_PAGES = 4;
const MIDI = 'tests/fixtures/open-formats/human_tempo.mid';
const MIDI_PAGES = 1;
// Title, subtitle and composer in Latin-1, not UTF-8: the app keeps the valid start of each ("Can"; item L4i).
const MIDI_LATIN1 = 'tests/fixtures/open-formats/edge-latin1-title.mid';
const BB ='tests/fixtures/open-formats/chords.SGU';
const BB_PAGES = 2;
const BWW = 'tests/fixtures/open-formats/testNoTimeSig2.bww';
const BWW_PAGES = 1;
const CAP = 'tests/fixtures/open-formats/test8.cap';
const CAP_PAGES = 1;
// MuseScore's own test file: the second staff has no staff layout, so the import stops half way (item L4l).
const CAP_ERROR = 'tests/fixtures/open-formats/test1-extra-staff.cap';
const CAP_ERROR_PAGES = 1;
// Texts in Arial and in "Times New Roman, Arial" (items L4b3 and L2j).
const CAP_FONTS = 'tests/fixtures/open-formats/edge-fonts.capx';
// Texts in Segoe UI, Segoe UI Light, Courier New, Calibri and Cambria (item L2k).
const CAP_WINDOWS_FONTS = 'tests/fixtures/open-formats/edge-windows-fonts.capx';
// Texts in Arial Narrow, regular, bold, italic and bold italic (item L2l).
const CAP_ARIAL_NARROW = 'tests/fixtures/open-formats/edge-arial-narrow.capx';
const CAP_NO_LAYOUTS = 'tests/fixtures/open-formats/edge-no-layouts.capx';
// A TablEdit file: a tablature, and a tempo marking with a note (item L2e).
const TABLATURE = 'tests/fixtures/open-formats/bass.tef';
// A notehead Leland has not got, measured and drawn with the fallback music font, Bravura (item L2o).
const LACKING_SYMBOL = 'tests/fixtures/ove-import/note-head.ove.musicxml';
// A segno (D.S.), which Leland Text has not got, drawn with Bravura Text; and chord symbols with accidentals, drawn
// with Leland Text (item L2p).
const SEGNO = 'tests/fixtures/mnx-import/jumps-dal-segno.json.musicxml';
const CHORD_SYMBOLS = 'tests/fixtures/bb-import/chords.SGU.musicxml';
// One page with an accent, from Guitar Pro (item L2q)
const GUITAR_PRO_ACCENT = 'tests/fixtures/open-formats/accent.gpx';
// A hairpin alone, and two parts with long names in 7 measures (item L2r)
const HAIRPIN = 'tests/fixtures/ove-import/wedge-2.ove.musicxml';
const NAMED_PARTS = 'tests/fixtures/mnx-import/multimeasure-rests.json.musicxml';
const OVE = 'tests/fixtures/open-formats/cond-bar-number.ove';
const OVE_PAGES = 1;
// MuseScore's own MNX test file (item L4c), and one with a property the MNX schema does not have (item 2e3d)
const MNX = 'tests/fixtures/open-formats/tupletSimple.mnx';
const MNX_PAGES = 1;
const MNX_LOOSE = 'tests/fixtures/import-options/mnx-loose.mnx';
// A MuseData file of MuseScore's tests where the desktop app crashes (a division by zero in BeamLayout::layout2), and
// the engine breaks (items L4b and L4k).
const MUSEDATA_CRASH = 'tests/fixtures/open-formats/teleman.md';
// A MusicXML file MuseScore's own importer loops on forever, as the desktop app does (items L4p and L4q).
const MUSICXML_HANG = 'tests/fixtures/musedata-import/mozart-k581.md.musicxml';
// Item L2f: a score of MuseScore 2 with its texts in FreeSerif, in Cyrillic, Greek, Hebrew and Devanagari and a Latin
// letter the cut copy of FreeSerif does not cover (made from MuseScore's test compat206_data/frame_text2.mscx).
const FREESERIF_SCRIPTS = 'tests/fixtures/text-fonts/freeserif-scripts.mscx';
// Item L2d: framed staff texts with characters their font has not got (Chinese, Hebrew, Arabic, Thai, Devanagari,
// Korean, the note of a tempo, a private-use symbol), made by hand, and exported with the web prototype.
const FALLBACK_FONTS = 'tests/fixtures/text-fonts/fallback-fonts.mscx';
// Item L2u2: framed staff texts in Edwin of two scripts ("Ωmega", "Привет World", "ΓAΤo"…), two of them with a
// character Edwin has not got, made by hand.
const MIXED_SCRIPTS = 'tests/fixtures/text-fonts/mixed-scripts.mscx';
// Item L2u3: framed staff texts in FreeSerif with Hebrew, Arabic and numbers ("שלום 123", "עולם (abc) 5"…), tabs and
// emoji, made by hand.
const BIDI_ITEMS = 'tests/fixtures/text-fonts/bidi-items.mscx';
// Item L4g: MuseScore's demo with an image (Pictures/, a white PNG of 938×218 placed twice over measure 21).
const REUNION = 'tests/fixtures/canvas/reunion.mscz';
// Item L4r: made by hand from note-input/base.mscz (an SVG in mm with a viewBox, one in px without, and an .svgz; a
// TIFF), and opened and exported with the desktop app.
const SVG_IMAGES = 'tests/fixtures/canvas/svg-image.mscz';
const TIFF_IMAGE = 'tests/fixtures/canvas/tiff-image.mscz';
// Item L4u: the same way, four SVGs (gradients, a style sheet, clip paths, text), exported with the desktop app.
const SVG_FEATURES = 'tests/fixtures/canvas/svg-features.mscz';
// Item L4v: four SVGs with text (Edwin, Arial, tspans, text-anchor, a pen, a rotation; Times New Roman; Comic Sans MS).
const SVG_TEXT = 'tests/fixtures/canvas/svg-text.mscz';
const SVG_TEXT_STYLES = 'tests/fixtures/canvas/svg-text-styles.mscz';
// Item L4y: four SVGs with textAreas, made the same way.
const SVG_TEXTAREA = 'tests/fixtures/canvas/svg-textarea.mscz';
// Item L4z: three more (breaks at hyphens, slashes, % $ + | }; textAreas in <defs> drawn by <use>; one in a file with
// a pattern, which stays an <image>).
const SVG_TEXTAREA_BREAKS = 'tests/fixtures/canvas/svg-textarea-breaks.mscz';
// Item L4z2: five more (soft hyphens, line and paragraph separators, Thai and Indic scripts).
const SVG_TEXTAREA_SCRIPTS = 'tests/fixtures/canvas/svg-textarea-scripts.mscz';
const SVG_TEXTAREA_INDIC = 'tests/fixtures/canvas/svg-textarea-indic.mscz';
const SVG_EFFECTS = 'tests/fixtures/canvas/svg-effects.mscz';
const ENGINE_BUILT = existsSync('.cache/leve/engine/leve_engine.wasm');
// A browser already on the machine, when Playwright's own download is not there (as in tools/leve/render.mjs).
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

// Portuguese, so the names checked are those of MuseScore's Portuguese translation (leve/src/i18n.ts).
test.use({ launchOptions: { executablePath }, locale: 'pt-BR' });

test.describe('light version', () => {
  test.skip(!ENGINE_BUILT, 'the engine is not built (bash tools/leve/setup.sh)');

  let server: PreviewServer;
  let url = '';
  test.beforeAll(async () => {
    test.setTimeout(180_000);
    if (!existsSync('dist-leve/index.html')) execSync('npm run build:leve', { stdio: 'inherit' });
    server = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4175, strictPort: false, open: false } });
    url = server.resolvedUrls!.local[0];
  });
  test.afterAll(async () => {
    await server?.close();
  });

  async function start(page: Page, ready = 'Pronto.'): Promise<void> {
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#status')).toHaveText(ready);
  }

  /** The page's file input, as in Firefox and Safari, which Playwright answers (its file chooser does not catch
   *  Chrome's open dialog, showOpenFilePicker; that one is tested with the page's private storage). */
  const withFileInput = (page: Page) =>
    page.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showOpenFilePicker;
    });

  type Stats = { resources: { name: string; initiatorType: string }[]; engineParts: string[]; lateParts: string[] };
  const engineStats = (page: Page) => page.evaluate(() => (window as unknown as { leveStats(): Promise<Stats> }).leveStats());
  /** Item L7e: the scores the engine has read from their files, and the ones it keeps besides the one shown. */
  const heldScores = (page: Page) =>
    page.evaluate(async () => {
      const stats = await (window as unknown as { leveStats(): Promise<{ scoresRead: number; scoresKept: number }> }).leveStats();
      return { scoresRead: stats.scoresRead, scoresKept: stats.scoresKept };
    });
  /** Item L7e: the tab shown as the engine has it (window.leveDump): the draw commands of each page of the notation
   *  shown and of the score itself, and each file of the .mscz Save writes. */
  type Dump = { shown: string[]; main: string[]; files: Record<string, string> };
  const dumpOf = async (page: Page): Promise<Dump> => {
    const { shown, main, mscz } = await page.evaluate(() =>
      (window as unknown as { leveDump(): Promise<{ shown: string[]; main: string[]; mscz: string }> }).leveDump(),
    );
    const files = unzipSync(new Uint8Array(Buffer.from(mscz, 'base64')));
    return { shown, main, files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, Buffer.from(bytes).toString('latin1')])) };
  };
  /** The same once the keys pressed are all done: a machine that is busy takes more than a moment for them. */
  const settledDump = async (page: Page): Promise<Dump> => {
    let dump = await dumpOf(page);
    await expect
      .poll(
        async () => {
          const last = dump.shown.join();
          dump = await dumpOf(page);
          return dump.shown.join() === last;
        },
        { intervals: [1000], timeout: 30_000 },
      )
      .toBe(true);
    return dump;
  };
  /** The same, without the element IDs a file saved has (random for each element made: another one made again by the
   *  same change has another; item L7j: a part's <linkedTo> is one too), nor the pages of the notation shown. */
  const scoreOf = (dump: Dump) => ({
    main: dump.main,
    files: Object.fromEntries(
      Object.entries(dump.files).map(([name, text]) => [name, text.replace(/<eid>[^<]*<\/eid>/g, '').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '')]),
    ),
  });

  /** Share of the canvas's pixels that are not white. */
  const inkOf = (page: Page, index: number) =>
    page.evaluate((i) => {
      const canvas = document.querySelector<HTMLCanvasElement>(`canvas.page[data-index="${i}"]`)!;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let ink = 0;
      for (let p = 0; p < data.length; p += 4) if (data[p] < 200) ink += 1;
      return ink / (canvas.width * canvas.height);
    }, index);

  async function expectTriumph(page: Page): Promise<void> {
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 60_000 });
    await expect(page.locator('canvas.page')).toHaveCount(3);
    await expect(page.getByRole('img', { name: 'Página 1 de 3' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);
  }

  test('opens triumph.mscz with the button, draws its pages and zooms sharp', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await expect(page.locator('#page-ind')).toHaveText('Página 1 de 3');

    // The engine and its data came to the worker, not in the page's own JavaScript.
    const stats = await engineStats(page);
    expect(stats.resources.some((r) => r.name.includes('/engine/leve_engine.wasm'))).toBe(true);
    expect(stats.resources.some((r) => r.name.includes('/res/fonts/mscore/MScore.otf'))).toBe(true);
    // None of the engine's parts (importers, exporters, playback: item L4d) came for a MuseScore file.
    expect(stats.engineParts).toEqual([]);
    expect(stats.resources.filter((r) => /\/engine\/leve_engine\.[a-z]+\.wasm/.test(r.name)).map((r) => r.name)).toEqual([]);
    // The files the score needs were downloaded all at once before it opened (leve_wanted_files), none of them
    // while the engine waited.
    const waited = stats.resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest');
    expect(waited.map((r) => r.name)).toEqual([]);
    // Item L2e: no tablature, so neither tablature font came, not even with the engine; nor the fallback music font's
    // symbol table, which no symbol of triumph needs; item L2p: nor the default chord list, since triumph has its own
    const spared = /\/res\/(fonts\/((FreeSans|mscoreTab)\.ttf|bravura\/metadata\.json|dejavu\/)|engraving\/styles\/chords_std\.xml)/;
    expect(stats.resources.filter((r) => spared.test(r.name)).map((r) => r.name)).toEqual([]);
    // Item L2d: the coda sign before "Interlude" is a character FreeSerif has not got (U+E178), which the prototype draws
    // with Bravura, the first font of Qt's list that has it: Bravura comes with triumph, guessed with the list of what
    // each font has (fonts/fallback.txt).
    for (const file of ['/res/fonts/bravura/Bravura.otf', '/res/fonts/fallback.txt']) {
      expect(stats.resources.filter((r) => r.name.includes(file)).map((r) => r.initiatorType)).toEqual(['fetch']);
    }

    // Zoom redraws with more pixels; it doesn't stretch the old picture.
    const first = page.locator('canvas.page[data-index="0"]');
    const before = await first.evaluate((c: HTMLCanvasElement) => c.width);
    await page.getByRole('button', { name: 'Ampliar' }).click();
    await expect(page.locator('#zoom-level')).toHaveValue('150%');
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(before * 1.4);
    const box = await first.boundingBox();
    expect(Math.abs(box!.width - (await first.evaluate((c: HTMLCanvasElement) => c.width)) / (await page.evaluate(() => devicePixelRatio)))).toBeLessThan(2);

    // The keyboard (Ctrl+−) and the percentage box zoom too.
    await page.locator('#score').focus();
    await page.keyboard.press('Control+-');
    await expect(page.locator('#zoom-level')).toHaveValue('100%');
    await page.locator('#zoom-level').fill('50');
    await page.locator('#zoom-level').press('Enter');
    await expect(page.locator('#zoom-level')).toHaveValue('50%');
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeLessThan(before * 0.6);
  });

  // Item L14: the Play button's icon is the same drawing, size and place in every state (a press used to show a dark
  // crooked wedge, the loading ring losing its mask), at the three sizes of screen.
  test('keeps the Play and Pause icons the same size and place in every state, at three screen sizes', async ({ page }) => {
    test.setTimeout(180_000);
    await withFileInput(page);
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    const look = () =>
      page.evaluate(() => {
        const button = document.querySelector<HTMLElement>('#play')!;
        const svg = button.querySelector('svg')!;
        const b = button.getBoundingClientRect();
        const r = svg.getBoundingClientRect();
        const id = svg.querySelector('use')!.getAttribute('href')!;
        const after = getComputedStyle(button, '::after');
        return {
          id,
          path: document.querySelector(id)!.innerHTML,
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          // the icon's centre from the button's centre
          dx: Math.round((r.x + r.width / 2 - (b.x + b.width / 2)) * 10) / 10,
          dy: Math.round((r.y + r.height / 2 - (b.y + b.height / 2)) * 10) / 10,
          ring: after.content === 'none' ? null : { image: after.backgroundImage, style: after.borderTopStyle, radius: after.borderTopLeftRadius },
        };
      });
    for (const [width, height] of [
      [1600, 1000],
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      const button = page.locator('#play');
      const play = await look();
      expect(play.id, `${width}`).toBe('#i-play');
      expect([play.w, play.h], `${width}`).toEqual([22, 22]);
      expect([play.dx, play.dy], `${width}`).toEqual([0, 0]);
      expect(play.ring).toBeNull();
      // Hovered and pressed: the same size and place
      const box = (await button.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      expect(await look(), `${width} hover`).toEqual(play);
      await page.mouse.down();
      expect(await look(), `${width} pressed`).toEqual(play);
      await page.mouse.up();
      // Loading (the first press only) and playing: the ring is a plain border, with no gradient to lose a mask
      let seen = 0;
      for (let i = 0; i < 40; i++) {
        const now = await look();
        if (now.ring) {
          seen++;
          expect(now.ring.image).toBe('none');
          expect(now.ring.style).toBe('solid');
          expect(now.ring.radius).not.toBe('0px');
          expect([now.w, now.h, now.dx, now.dy], `${width} loading`).toEqual([22, 22, 0, 0]);
        }
        if (now.id === '#i-pause') break;
        await page.waitForTimeout(100);
      }
      if (width === 1600) expect(seen, 'the loading ring was seen on the first press').toBeGreaterThan(0);
      await expect(page.locator('body')).toHaveAttribute('data-play', 'running');
      const pause = await look();
      expect(pause.id).toBe('#i-pause');
      expect([pause.w, pause.h, pause.dx, pause.dy], `${width} pause`).toEqual([22, 22, 0, 0]);
      expect(pause.path).not.toBe(play.path);
      expect(pause.ring).toBeNull();
      // Pause, and back: Play is the same drawing as before the first press
      await button.click();
      await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
      const again = await look();
      expect(again).toEqual(play);
    }
  });

  test('zooms to 800% and 1600%, drawing only the piece of the page in view', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    // A region of the first system at 100%, in page pixels (the page drawn whole, one canvas pixel per CSS pixel): a
    // text over a slur. The ink's middle is the text's, its first 14 rows (item L2h2: at 100% a small text's edges
    // are lighter than at 1600%, as in Qt, and the slur's not).
    const R = { x: 90, y: 150, w: 50, h: 30 };
    const TEXT_ROWS = 14;
    const grey = (r: typeof R) =>
      page.evaluate((r) => {
        const piece = document.querySelector<HTMLCanvasElement>('canvas.piece[data-index="0"]');
        const canvas = piece ?? document.querySelector<HTMLCanvasElement>('canvas.page[data-index="0"]')!;
        const [x0, y0] = piece ? piece.dataset.rect!.split(' ').map(Number) : [0, 0];
        return [...canvas.getContext('2d')!.getImageData(r.x - x0, r.y - y0, r.w, r.h).data.filter((_, i) => i % 4 === 0)];
      }, r);
    const base = await grey(R);
    const zoom = page.locator('#zoom-level');
    await page.locator('#score').focus();
    await zoom.fill('400%');
    await zoom.press('Enter');
    // MuseScore's steps go on past 400%: 800% and 1600%, the last
    await page.locator('#score').focus();
    await page.keyboard.press('Control+=');
    await expect(zoom).toHaveValue('800%');
    await page.locator('#zoom-in').click();
    await expect(zoom).toHaveValue('1600%');
    await expect(page.locator('#zoom-in')).toBeDisabled();

    for (const k of [16, 8]) {
      if (k === 8) await page.locator('#zoom-out').click();
      await expect(zoom).toHaveValue(`${k * 100}%`);
      await page.locator('#score').evaluate((desk, { R, k }) => {
        const first = document.querySelector<HTMLCanvasElement>('canvas.page[data-index="0"]')!;
        desk.scrollLeft = first.offsetLeft + R.x * k - 40;
        desk.scrollTop = first.offsetTop + R.y * k - 40;
      }, { R, k });
      // Only a piece around the view is drawn, on a canvas over the page; the page's own canvas holds no pixels.
      const piece = page.locator('canvas.piece[data-index="0"]');
      await expect
        .poll(async () => {
          const [x, y, w, h] = (await piece.getAttribute('data-rect'))!.split(' ').map(Number);
          return x <= R.x * k && y <= R.y * k && x + w >= (R.x + R.w) * k && y + h >= (R.y + R.h) * k;
        })
        .toBe(true);
      expect(await page.locator('canvas.page[data-index="0"]').evaluate((c: HTMLCanvasElement) => c.width)).toBe(0);
      const view = await page.locator('#score').evaluate((d) => d.clientWidth * d.clientHeight);
      expect(await piece.evaluate((c: HTMLCanvasElement) => c.width * c.height)).toBeLessThanOrEqual(view * 1.5 * 1.5 + 4000);
      // The same drawing as at 100%: the piece averaged down k times matches the page drawn whole, in the same place
      // (the ink's middle within half a pixel down and a pixel across: at 100% the small text is hinted, and starts
      // where Qt's glyph cache puts it, down to a whole pixel across and the nearest one down, item L2h3; at 1600% Qt
      // draws it as a path, where it falls).
      const big = await grey({ x: R.x * k, y: R.y * k, w: R.w * k, h: R.h * k });
      let diff = 0;
      const ink = [0, 0, 0, 0, 0, 0];
      for (let y = 0; y < R.h; y += 1) {
        for (let x = 0; x < R.w; x += 1) {
          let sum = 0;
          for (let j = 0; j < k; j += 1) for (let i = 0; i < k; i += 1) sum += big[(y * k + j) * R.w * k + x * k + i];
          const small = 255 - sum / (k * k);
          const whole = 255 - base[y * R.w + x];
          diff += Math.abs(small - whole);
          if (y >= TEXT_ROWS) continue;
          ink[0] += whole * x;
          ink[1] += whole * y;
          ink[2] += whole;
          ink[3] += small * x;
          ink[4] += small * y;
          ink[5] += small;
        }
      }
      expect(diff / (R.w * R.h)).toBeLessThan(14);
      expect(Math.abs(ink[3] / ink[5] - ink[0] / ink[2])).toBeLessThan(1);
      expect(Math.abs(ink[4] / ink[5] - ink[1] / ink[2])).toBeLessThan(0.5);
    }

    // Scrolling draws the piece again where the view went, the same pixels where the two pieces meet: no jump.
    const pieceNow = () =>
      page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('canvas.piece[data-index="0"]')!;
        return { rect: c.dataset.rect!.split(' ').map(Number), grey: [...c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 4 === 0)] };
      });
    const before = await pieceNow();
    await page.locator('#score').evaluate((d) => (d.scrollTop += d.clientHeight / 2));
    await expect.poll(async () => (await page.locator('canvas.piece[data-index="0"]').getAttribute('data-rect')) !== before.rect.join(' ')).toBe(true);
    const after = await pieceNow();
    const [ax, ay, aw, ah] = before.rect;
    const [bx, by, bw, bh] = after.rect;
    let shared = 0;
    let differ = 0;
    for (let y = Math.max(ay, by); y < Math.min(ay + ah, by + bh); y += 1) {
      for (let x = Math.max(ax, bx); x < Math.min(ax + aw, bx + bw); x += 1) {
        shared += 1;
        if (before.grey[(y - ay) * aw + (x - ax)] !== after.grey[(y - by) * bw + (x - bx)]) differ += 1;
      }
    }
    expect(shared).toBeGreaterThan(100_000);
    expect(differ / shared).toBeLessThan(0.002);

    // Back to 100%, the page is drawn whole again and the piece goes.
    await zoom.fill('100%');
    await zoom.press('Enter');
    await expect(page.locator('canvas.piece')).toHaveCount(0);
    await expect.poll(() => page.locator('canvas.page[data-index="0"]').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(0);
  });

  test('opens a file dropped on the page', async ({ page }) => {
    await start(page);
    const bytes = [...readFileSync(TRIUMPH)];
    await page.evaluate((data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(data)], 'triumph.mscz'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, bytes);
    await expectTriumph(page);
  });

  test('opens a MusicXML file with MuseScore\'s importer, and says when a file is not a score', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.musicxml');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(MUSICXML);
    // The engine's page count for this file (node tools/leve/render.mjs), with its page and system breaks.
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.01);
    // The MusicXML importer is a part of the engine of its own (item L4d), downloaded for this file, before the
    // engine needed it.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['musicxml']);
    expect(stats.lateParts).toEqual([]);
    expect(stats.resources.filter((r) => /\/engine\/leve_engine\.[a-z]+\.wasm/.test(r.name)).map((r) => r.name.replace(/^.*\/engine\/|\?.*$/g, ''))).toEqual([
      'leve_engine.musicxml.wasm',
    ]);

    // A file that is not a score: the page says so (every format MuseScore opens opens here since MNX, item L4c).
    await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array([0])], 'notes.txt'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    });
    await expect(page.locator('#toast')).toContainText('notes.txt não é um arquivo de partitura que o Notavia abre.');
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES));
  });

  test('in Chromium, Firefox and WebKit, a MuseScore file asks for no part of the engine, and the MusicXML part comes once', async () => {
    // Item L4j: seen in L3p, the MusicXML part asked for while triumph opened, and again for an .mxl, in Firefox and
    // WebKit. Every request for a part is counted here, from the page and from its workers (the short-lived one
    // that compiles, item L3p, included).
    test.setTimeout(300_000);
    const drop = (page: Page, file: string) =>
      page.evaluate(
        ([data, name]) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([new Uint8Array(data)], name));
          document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
        },
        [[...readFileSync(file)], file.slice(file.lastIndexOf('/') + 1)] as const,
      );
    const browsers: { name: string; type: typeof chromium; options: { executablePath?: string } }[] = [
      { name: 'chromium', type: chromium, options: { executablePath } },
      { name: 'firefox', type: firefox, options: {} },
      { name: 'webkit', type: webkit, options: {} },
    ];
    for (const { name, type, options } of browsers) {
      if (!existsSync(options.executablePath ?? type.executablePath())) {
        test.info().annotations.push({ type: 'skipped browser', description: `${name} is not installed` });
        continue;
      }
      const browser = await type.launch(options);
      try {
        const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 } });
        const parts: string[] = [];
        context.on('request', (request) => {
          const part = /\/engine\/leve_engine\.([a-z]+)\.wasm/.exec(request.url());
          if (part) parts.push(part[1]);
        });
        const page = await context.newPage();
        await start(page);
        await drop(page, TRIUMPH);
        await expectTriumph(page);
        expect(parts, name).toEqual([]);
        expect((await engineStats(page)).engineParts, name).toEqual([]);

        await drop(page, 'tests/fixtures/open-formats/testHello.mxl');
        await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
        expect(parts, name).toEqual(['musicxml']);
        // A second MusicXML file uses the part already here.
        await drop(page, MUSICXML);
        await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
        expect(parts, name).toEqual(['musicxml']);
        const stats = await engineStats(page);
        expect(stats.engineParts, name).toEqual(['musicxml']);
        expect(stats.lateParts, name).toEqual([]);
      } finally {
        await browser.close();
      }
    }
  });

  test('opens a MIDI file with MuseScore\'s importer, which comes in the MIDI part', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.mid');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(MIDI);
    // The engine's page count for this file (node tools/leve/render.mjs), with the app's import options.
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MIDI_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MIDI_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.01);
    // The importer is in the MIDI part (item L4a), with the export, downloaded before the engine needed it.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['midi']);
    expect(stats.lateParts).toEqual([]);

    // Item L4i: a title that is not UTF-8 no longer breaks the engine (before, the window for a file it cannot read)
    await page.locator('#file').setInputFiles(MIDI_LATIN1);
    await expect(page.getByRole('tab', { name: 'edge-latin1-title' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await engineStats(page)).engineParts).toEqual(['midi']);
  });

  test('opens a Band-in-a-Box file with MuseScore\'s importer, which comes in a part of its own', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.sgu');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(BB);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(BB_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${BB_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.01);
    // Item L4b: the importer is in the bb part, and only it is downloaded.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['bb']);
    expect(stats.lateParts).toEqual([]);
  });

  test('opens a Bagpipe Music Writer file with MuseScore\'s importer, which comes in a part of its own', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.bww');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(BWW);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(BWW_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${BWW_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // A tune of three measures: less ink than a full page (0.0096).
    expect(await inkOf(page, 0)).toBeGreaterThan(0.005);
    // Item L4b2: the importer is in the bww part, and only it is downloaded.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['bww']);
    expect(stats.lateParts).toEqual([]);
  });

  test('opens a Capella file with MuseScore\'s importer, which comes in a part of its own', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.capx');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(CAP);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(CAP_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${CAP_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.005);
    // Item L4b3: the importer is in the capella part, and only it is downloaded.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['capella']);
    expect(stats.lateParts).toEqual([]);
  });

  test('measures and draws Arial and Times New Roman with Liberation Sans and Serif, downloaded only for the styles used', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(CAP_FONTS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // Item L2j: "Small light" is in Arial, "Two faces" in italic "Times New Roman, Arial" (two families, the first found;
    // the layout also measures that text's family without the italic). No bold file.
    const fonts = (await engineStats(page)).resources
      .filter((r) => r.name.includes('/res/fonts/liberation/'))
      .map((r) => r.name.replace(/^.*\/res\/fonts\/liberation\/|\?.*$/g, ''))
      .sort();
    expect(fonts).toEqual(['LiberationSans-Regular.ttf', 'LiberationSerif-Italic.ttf', 'LiberationSerif-Regular.ttf']);
    // The page draws it under the name the score asks for
    expect(await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Times New Roman, Arial') && f.style === 'italic'))).toBe(true);
  });

  test('measures and draws Segoe UI, Courier New, Calibri and Cambria with free fonts, downloaded only for the styles used', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(CAP_WINDOWS_FONTS);
    await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // Item L2k: Selawik for Segoe UI (regular, bold, Light; its italic imitated), Liberation Mono for Courier New,
    // Carlito for Calibri and Caladea for Cambria. The layout also measures some texts without their bold. Item L2k2:
    // with Selawik, the table of Segoe UI's kerning.
    const fonts = (await engineStats(page)).resources
      .map((r) => r.name.replace(/\?.*$/, ''))
      .filter((name) => /\/res\/fonts\/(selawik|crosextra|liberation)\//.test(name))
      .map((name) => name.replace(/^.*\/res\/fonts\//, ''))
      .sort();
    expect(fonts).toEqual([
      'crosextra/Caladea-Italic.ttf',
      'crosextra/Caladea-Regular.ttf',
      'crosextra/Carlito-Bold.ttf',
      'crosextra/Carlito-Regular.ttf',
      'liberation/LiberationMono-BoldItalic.ttf',
      'liberation/LiberationMono-Italic.ttf',
      'liberation/LiberationMono-Regular.ttf',
      'selawik/segoe-kerning.txt',
      'selawik/selawk.ttf',
      'selawik/selawkb.ttf',
      'selawik/selawkl.ttf',
    ]);
    // Registered under the names the score asks for, for the texts of the page drawn (Cambria's are further on)
    const families = await page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, '')));
    for (const family of ['Segoe UI', 'Segoe UI Light', 'Courier New', 'Calibri']) expect(families).toContain(family);
  });

  test('measures and draws Arial Narrow with Liberation Sans Narrow, downloaded only for the styles used', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(CAP_ARIAL_NARROW);
    await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // Item L2l: the four styles of Liberation Sans Narrow, and none of the other free fonts
    const fonts = (await engineStats(page)).resources
      .map((r) => r.name.replace(/\?.*$/, ''))
      .filter((name) => /\/res\/fonts\/(selawik|crosextra|liberation|liberation-narrow)\//.test(name))
      .map((name) => name.replace(/^.*\/res\/fonts\//, ''))
      .sort();
    expect(fonts).toEqual([
      'liberation-narrow/LiberationSansNarrow-Bold.ttf',
      'liberation-narrow/LiberationSansNarrow-BoldItalic.ttf',
      'liberation-narrow/LiberationSansNarrow-Italic.ttf',
      'liberation-narrow/LiberationSansNarrow-Regular.ttf',
    ]);
    const families = await page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, '')));
    expect(families).toContain('Arial Narrow');
  });

  test('measures FreeSerif with its copy cut to the Latin, Greek and Cyrillic scripts, and with the whole font once a text needs it', async ({ page, browser }) => {
    test.setTimeout(180_000);
    // No way to ask for a folder, as on a phone: the .mscx below opens alone, without asking for its folder (item L6e).
    const alone = (target: Page) =>
      target.addInitScript(() => {
        delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
        delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
      });
    await alone(page);
    await start(page);
    const freeSerif = async (target: Page) =>
      (await engineStats(target)).resources
        .filter((r) => /\/res\/fonts\/(cut\/)?FreeSerif\.ttf/.test(r.name))
        .map((r) => `${r.name.replace(/^.*\/res\/|\?.*$/g, '')} ${r.initiatorType}`);
    const faces = (target: Page) =>
      target.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'FreeSerif' && f.weight === '400' && f.style === 'normal').length);
    // Item L2f: triumph's texts are in FreeSerif, all of them in the cut copy (0.25 MB with Brotli, the whole font 1.42),
    // guessed and downloaded before it opened.
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    expect(await freeSerif(page)).toEqual(['fonts/cut/FreeSerif.ttf fetch']);
    expect(await faces(page)).toBe(1);
    // A score with texts in Hebrew and Devanagari, which the copy does not cover: the guess, with the copy read, asks
    // for the whole font, which comes before the score opens; the page draws with it, in place of the copy.
    await page.locator('#file').setInputFiles(FREESERIF_SCRIPTS);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '1', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await freeSerif(page)).toEqual(['fonts/cut/FreeSerif.ttf fetch', 'fonts/FreeSerif.ttf fetch']);
    await expect.poll(() => faces(page)).toBe(1);
    const ink = await inkOf(page, 0);

    // The same score first in a new page: the engine has not read the copy, but the guess knows what it covers
    // (fonts/cut/coverage.txt, item L2t), so only the whole font comes, before the score opens; it draws the same.
    const context = await browser.newContext({ locale: 'pt-BR' });
    const other = await context.newPage();
    await alone(other);
    await start(other);
    await other.locator('#file').setInputFiles(FREESERIF_SCRIPTS);
    await expect(other.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await freeSerif(other)).toEqual(['fonts/FreeSerif.ttf fetch']);
    const coverage = (await engineStats(other)).resources.filter((r) => r.name.includes('/res/fonts/cut/coverage.txt'));
    expect(coverage.map((r) => r.initiatorType)).toEqual(['fetch']);
    expect(await faces(other)).toBe(1);
    expect(await inkOf(other, 0)).toBe(ink);
    await context.close();
  });

  test('measures and draws a character its text font has not got with the fallback font of the prototype, downloaded for that score', async ({ page }) => {
    // The .mscx opens alone, without asking for its folder (item L6e).
    await page.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
    });
    await start(page);
    await page.locator('#file').setInputFiles(FALLBACK_FONTS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // Item L2d: as the prototype (Qt's font merging), Hebrew, Arabic, the star and the check from DejaVu Sans, the Thai
    // from FreeSerif, the Devanagari from FreeSans, the tempo's note and a private-use symbol from Bravura; all guessed
    // with the list of what each font has (fonts/fallback.txt) and downloaded before the score opened, none while the
    // engine waited (a synchronous request).
    const resources = (await engineStats(page)).resources;
    for (const file of ['/res/fonts/fallback.txt', '/res/fonts/dejavu/DejaVuSans.ttf', '/res/fonts/FreeSerif.ttf', '/res/fonts/FreeSans.ttf', '/res/fonts/bravura/Bravura.otf']) {
      expect(resources.filter((r) => r.name.includes(file)).map((r) => r.initiatorType)).toEqual(['fetch']);
    }
    expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    expect(resources.filter((r) => r.name.includes('DejaVuSansMono')).map((r) => r.name)).toEqual([]);
    // Each piece is drawn with the file the engine measured it with, registered under the file's name.
    const families = await page.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, '')));
    expect(families).toEqual(expect.arrayContaining(['fonts/dejavu/DejaVuSans.ttf', 'fonts/bravura/Bravura.otf', 'fonts/FreeSans.ttf']));
    expect(await inkOf(page, 0)).toBeGreaterThan(0.01);
  });

  test('downloads the tablature font with the score that needs it, and the symbol codes without the fallback music font', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(TABLATURE);
    await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // (a short score: one system on the page)
    expect(await inkOf(page, 0)).toBeGreaterThan(0.002);
    // Item L2e: the fret marks' font (FreeSans) comes with this score, not with the engine: guessed by
    // leve_wanted_files and downloaded before the engine opens the score, not while it waits (a synchronous request).
    // Item L2m: the note of the tempo marking takes its code from the table of the fallback music font's symbol codes,
    // downloaded with what every score reads, and Bravura itself does not come.
    // Item L2f: FreeSans's copy cut to the Latin, Greek and Cyrillic scripts, and not the whole font.
    const resources = (await engineStats(page)).resources;
    for (const file of ['/res/fonts/cut/FreeSans.ttf', '/res/fonts/bravura/symcodes.txt', '/res/fonts/fallbacksyms.txt']) {
      expect(resources.filter((r) => r.name.includes(file)).map((r) => r.initiatorType)).toEqual(['fetch']);
    }
    expect(resources.filter((r) => r.name.includes('/res/fonts/FreeSans.ttf'))).toEqual([]);
    const fallback = /\/res\/fonts\/bravura\/(Bravura\.otf|metadata\.json)/;
    expect(resources.filter((r) => fallback.test(r.name)).map((r) => r.name)).toEqual([]);
  });

  test('downloads the fallback music font before opening a score with a symbol its music font has not got', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(LACKING_SYMBOL);
    await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // Item L2o: guessed by leve_wanted_files from the table of the symbols each music font has not got, and downloaded
    // before the engine opens the score, not while it waits (a synchronous request).
    const resources = (await engineStats(page)).resources;
    for (const file of ['/res/fonts/bravura/Bravura.otf', '/res/fonts/bravura/metadata.json']) {
      expect(resources.filter((r) => r.name.includes(file)).map((r) => r.initiatorType)).toEqual(['fetch']);
    }
  });

  test('downloads before opening the chord list, and the music text fonts a score\'s symbols need', async ({ page }) => {
    await withFileInput(page);
    // Item L2p: the default chord list, which the guess's own reading opens, comes with what every score reads; the
    // fallback music text font (Bravura Text, 1.2 MB) for a segno, and the music text font for chord symbols' accidentals,
    // guessed by leve_wanted_files. None of the data files came while the engine waited (a synchronous request).
    for (const [file, font] of [
      [SEGNO, '/res/fonts/bravura/BravuraText.otf'],
      [CHORD_SYMBOLS, '/res/fonts/leland/LelandText.otf'],
    ]) {
      await start(page);
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Abrir outra…' }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
      const resources = (await engineStats(page)).resources;
      for (const wanted of ['/res/engraving/styles/chords_std.xml', font]) {
        expect(resources.filter((r) => r.name.includes(wanted)).map((r) => r.initiatorType)).toEqual(['fetch']);
      }
      expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    }
  });

  test('does not download the measure and page numbers\' fonts for a score of one system and one page', async ({ page }) => {
    await withFileInput(page);
    // Item L2q: the measure numbers (Edwin Italic) and the page numbers (Edwin Bold) only when the layout will show
    // them, and no Bravura Text for what Leland Text has (the Guitar Pro reading asked it while probing). Nor any data
    // file while the engine waited (a synchronous request).
    for (const [file, spared] of [
      [BWW, /\/res\/fonts\/edwin\/Edwin-(Italic|Bold)\.otf/],
      [GUITAR_PRO_ACCENT, /\/res\/fonts\/bravura\/BravuraText\.otf/],
    ] as const) {
      await start(page);
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Abrir outra…' }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
      const resources = (await engineStats(page)).resources;
      expect(resources.filter((r) => spared.test(r.name)).map((r) => r.name)).toEqual([]);
      expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    }
  });

  test('downloads ahead Edwin Italic for an empty hairpin text and for a measure number the names push to a second system', async ({ page }) => {
    await withFileInput(page);
    // Item L2r: a hairpin lays out its empty text in Edwin Italic; the long instrument names leave room for 6 of the
    // 7 measures, so measure 7 starts a system with its number. Both guessed: no data file while the engine waited.
    for (const file of [HAIRPIN, NAMED_PARTS]) {
      await start(page);
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Abrir outra…' }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
      const resources = (await engineStats(page)).resources;
      expect(resources.filter((r) => /\/res\/fonts\/edwin\/Edwin-Italic\.otf/.test(r.name)).length).toBe(1);
      expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    }
  });

  test('downloads ahead what reading a MuseScore 3 score opens, and the page number stacked texts push to a second page', async ({ page }) => {
    await withFileInput(page);
    // Item L3q2: a score from MuseScore 3 reads its version's default style, the legacy chord list and its music font
    // (Emmentaler, with its metadata), and its dynamics the fallback one: the guess's first reading notes them without
    // reading them, and they come all at once before it reads the score again. And the page number (Edwin Bold) of
    // edge-arial-narrow.capx, whose texts stacked over each system push the fourth one to a second page. Before, the
    // engine waited for each of them. No data file came while it waited (a synchronous request).
    for (const [file, wanted] of [
      [
        REUNION,
        [
          'engraving/styles/legacy-style-defaults-v3.mss',
          'engraving/styles/chords_legacy.xml',
          'fonts/mscore/MScore.otf',
          'fonts/mscore/metadata.json',
          'fonts/bravura/Bravura.otf',
          'fonts/bravura/metadata.json',
        ],
      ],
      [CAP_ARIAL_NARROW, ['fonts/edwin/Edwin-Bold.otf']],
    ] as const) {
      await start(page);
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Abrir outra…' }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
      const resources = (await engineStats(page)).resources;
      for (const one of wanted) {
        expect(resources.filter((r) => r.name.includes(`/res/${one}?`)).map((r) => r.initiatorType)).toEqual(['fetch']);
      }
      expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    }
  });

  test('says "Import failed" for a Capella file with an error, and opens what was read, as the desktop app', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(CAP_ERROR);
    // Item L4l: the desktop's warning window (importCapella's catch), in MuseScore's Portuguese, before the score shows
    const warning = page.getByRole('dialog', { name: 'Importar Capella' });
    await expect(warning).toBeVisible({ timeout: 60_000 });
    await expect(warning).toContainText('A importação falhou: bad file content');
    await expect(page.locator('#score')).not.toHaveAttribute('data-pages', /.+/);
    await warning.getByRole('button', { name: 'OK' }).click();
    await expect(warning).toHaveCount(0);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(CAP_ERROR_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${CAP_ERROR_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('tab', { name: /test1-extra-staff/ })).toBeVisible();
  });

  test('opens an Overture file with MuseScore\'s importer, its texts decoded with the character set of Preferences', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.scw');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(OVE);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(OVE_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${OVE_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // A title, a composer, a text and empty measures: little ink
    expect(await inkOf(page, 0)).toBeGreaterThan(0.001);
    // Item L4b4: the importer is in the ove part, and only it is downloaded; with GBK, the desktop's default, only the
    // table of GBK
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['ove']);
    expect(stats.lateParts).toEqual([]);
    const codecs = async () =>
      (await engineStats(page)).resources.filter((r) => r.name.includes('/res/codecs/')).map((r) => r.name.replace(/^.*\/res\/codecs\/|\?.*$/g, '')).sort();
    expect(await codecs()).toEqual(['gb18030-2.bin']);

    // Preferences > Import: the character set, kept with OK, and the next import of the file reads it with Shift_JIS.
    // Item L4m: the whole list of the desktop app, 135 names, and no line saying some are missing
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Preferências' });
    await dialog.getByRole('tab', { name: 'Importar' }).click();
    const charset = dialog.getByRole('combobox', { name: 'Conjunto de caracteres da importação de Overture' });
    await expect(charset).toHaveValue('GBK');
    await expect(charset.locator('option')).toHaveCount(135);
    await expect(dialog.getByText(/ainda não estão disponíveis/)).toHaveCount(0);
    await charset.selectOption('Shift_JIS');
    await dialog.getByRole('button', { name: 'OK' }).click();
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.import') ?? '{}'))).overtureCharset).toBe('Shift_JIS');
    await page.locator('#file').setInputFiles({ name: 'sjis.ove', mimeType: 'application/octet-stream', buffer: readFileSync(OVE) });
    await expect(page.getByRole('tab', { name: 'sjis' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${OVE_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await codecs()).toEqual(['gb18030-2.bin', 'jisx0208.bin']);
  });

  test("opens an MNX file with MuseScore's importer; one that is not valid MNX gets the desktop's window, or opens with exact validation off", async ({ page }) => {
    await withFileInput(page);
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.mnx');
    expect(await page.locator('#file').getAttribute('accept')).toContain('.json');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(MNX);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MNX_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MNX_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // One system of a few measures: little ink (0.0023)
    expect(await inkOf(page, 0)).toBeGreaterThan(0.001);
    // Item L4c: the importer, with mnxdom and the schema validator, is in the mnx part (the export's too), and only it
    // is downloaded
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['mnx']);
    expect(stats.lateParts).toEqual([]);

    // A file with a property the MNX schema does not have: the desktop's window for a file it cannot read, with the
    // reader's text (in English: MuseScore's .ts has no Portuguese for it), and the score shown stays
    await page.locator('#file').setInputFiles(MNX_LOOSE);
    const warning = page.getByRole('dialog', { name: 'Não foi possível ler o arquivo mnx-loose.mnx' });
    await expect(warning).toBeVisible({ timeout: 60_000 });
    await expect(warning).toContainText('File is not a valid MNX document.');
    await warning.getByRole('button', { name: 'OK' }).click();
    await expect(warning).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect(page.getByRole('img', { name: `Página 1 de ${MNX_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });

    // Preferences > Import: "Require exact schema validation" off, kept with OK; then the same file opens, as in the app
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Preferências' });
    await dialog.getByRole('tab', { name: 'Importar' }).click();
    const exact = dialog.getByRole('checkbox', { name: /Require exact schema validation/ });
    await expect(exact).toBeChecked();
    await exact.uncheck();
    await dialog.getByRole('button', { name: 'OK' }).click();
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.import') ?? '{}'))).mnxExactValidation).toBe(false);
    await page.locator('#file').setInputFiles(MNX_LOOSE);
    await expect(page.getByRole('tab', { name: 'mnx-loose' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
  });

  test('Edit > Preferences > Import: kept in the browser with OK, dropped with Cancel, and used by the next import', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      return page.getByRole('dialog', { name: 'Preferências' });
    };
    let dialog = await openPrefs();
    // MuseScore's pages in its order, opening on the first; a page whose functions do not exist yet says so
    const tabs = dialog.getByRole('tab');
    await expect(tabs).toHaveCount(15);
    await expect(tabs.first()).toHaveText('Geral');
    await expect(dialog.getByRole('tab', { name: 'Geral' })).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('tab', { name: 'Geral' })).toBeFocused();
    await dialog.getByRole('tab', { name: 'Aparência' }).click({ force: true });
    await expect(dialog.locator('.prefs-note')).toHaveText('Aparência: ainda não disponível');
    await expect(dialog.getByRole('tab', { name: 'Geral' })).toHaveAttribute('aria-selected', 'true');
    await dialog.getByRole('tab', { name: 'Importar' }).click();
    await expect(dialog.getByRole('tab', { name: 'Importar' })).toHaveAttribute('aria-selected', 'true');
    // The desktop's defaults
    const layout = dialog.getByRole('checkbox', { name: 'Importar layout', exact: true });
    await expect(layout).toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Inferir o tipo de texto com base no conteúdo, sempre que possível' })).not.toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Nota mais curta' })).toHaveValue('120');
    await expect(dialog.getByRole('radio', { name: 'Estilo integrado' })).toBeChecked();
    // Overture's character set is GBK (item L4b4); MNX's exact schema validation is on (item L4c)
    await expect(dialog.getByRole('combobox', { name: 'Conjunto de caracteres da importação de Overture' })).toHaveValue('GBK');
    await expect(dialog.getByRole('checkbox', { name: /Require exact schema validation/ })).toBeEnabled();
    await expect(dialog.getByRole('checkbox', { name: /Require exact schema validation/ })).toBeChecked();

    // Cancel drops a change
    await layout.uncheck();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    dialog = await openPrefs();
    await expect(dialog.getByRole('checkbox', { name: 'Importar layout', exact: true })).toBeChecked();

    // OK keeps them: the import style file (MuseJazz) and the shortest note
    await dialog.getByRole('radio', { name: 'Usar arquivo de estilo' }).check();
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Escolher…' }).click();
    await (await chooser).setFiles('tests/fixtures/import-options/MuseJazz.mss');
    await expect(dialog.getByRole('textbox', { name: 'Usar arquivo de estilo' })).toHaveValue('MuseJazz.mss');
    await dialog.getByRole('combobox', { name: 'Nota mais curta' }).selectOption({ label: 'fusa' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.import') ?? '{}'));
    expect(kept.style.name).toBe('MuseJazz.mss');
    expect(kept.midiShortestNote).toBe(60);

    // The next import takes the style: the score is drawn with the MuseJazz music font, downloaded for it
    const files = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await files).setFiles('tests/fixtures/import-options/testLayout.xml');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const stats = await engineStats(page);
    expect(stats.resources.some((r) => r.name.includes('/res/fonts/musejazz/MuseJazz.otf'))).toBe(true);

    // Reset preferences asks first, then puts the defaults back at once
    dialog = await openPrefs();
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    const question = page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' });
    await question.getByRole('button', { name: 'Redefinir' }).click();
    await expect(dialog.getByRole('radio', { name: 'Estilo integrado' })).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Nota mais curta' })).toHaveValue('120');
    expect(await page.evaluate(() => localStorage.getItem('leve.prefs.import'))).toBeNull();
  });

  test('Edit > Preferences > General, Canvas and Video: the default zoom, the mouse zoom, the pages, the language and Reset', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    const openPrefs = async (tab: string) => {
      await page.getByRole('menuitem', { name: /^(Editar|Edit)$/ }).click();
      await page.getByRole('menuitem', { name: /^(Preferências|Preferences)…$/ }).click();
      const dialog = page.getByRole('dialog', { name: /^(Preferências|Preferences)$/ });
      await dialog.getByRole('tab', { name: tab }).click();
      return dialog;
    };

    // Canvas, with the desktop's defaults: 100%, mouse precision 6, horizontal, the selection switched off
    let dialog = await openPrefs('Tela');
    const type = dialog.getByRole('combobox', { name: 'Ampliação padrão' });
    await expect(type).toHaveValue('0');
    await expect(dialog.getByRole('spinbutton', { name: 'Ampliação padrão (%)' })).toHaveValue('100');
    await expect(dialog.getByRole('spinbutton', { name: 'precisão do zoom do mouse' })).toHaveValue('6');
    await expect(dialog.getByRole('radio', { name: 'Horizontal' })).toBeChecked();
    await expect(dialog.getByRole('spinbutton', { name: 'Proximidade para selecionar elementos' })).toBeDisabled();
    // Page width: the percentage is off; the mouse's precision at 1 (each wheel notch doubles); the pages in a column
    await type.selectOption({ label: 'Largura da Página' });
    await expect(dialog.getByRole('spinbutton', { name: 'Ampliação padrão (%)' })).toBeDisabled();
    await dialog.getByRole('spinbutton', { name: 'precisão do zoom do mouse' }).fill('1');
    await dialog.getByRole('spinbutton', { name: 'precisão do zoom do mouse' }).press('Tab');
    await dialog.getByRole('radio', { name: 'Vertical' }).check();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}'))).toMatchObject({ zoomType: 1, mouseZoomPrecision: 1, vertical: true });

    // A score opens at the width of its page, its pages one under the other
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);
    const fit = await page.evaluate(() => {
      const desk = document.querySelector<HTMLElement>('#score')!;
      const [a, b] = [...document.querySelectorAll<HTMLCanvasElement>('canvas.page')].map((c) => c.getBoundingClientRect());
      return { room: desk.clientWidth - 2 * 24, width: a.width, below: b.top >= a.bottom };
    });
    expect(Math.abs(fit.width - fit.room)).toBeLessThan(2);
    expect(fit.below).toBe(true);
    // Ctrl + one wheel notch up doubles the zoom, around the pointer
    const before = parseInt(await page.locator('#zoom-level').inputValue(), 10);
    const box = (await page.locator('#score').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect.poll(async () => parseInt(await page.locator('#zoom-level').inputValue(), 10)).toBeGreaterThanOrEqual(before * 2 - 1);
    expect(parseInt(await page.locator('#zoom-level').inputValue(), 10)).toBeLessThanOrEqual(before * 2 + 1);

    // Video: the converter comes with the app, nothing to locate
    dialog = await openPrefs('Vídeo');
    await expect(dialog.getByText('FFmpeg library version: 8')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Locate existing installation' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    // Reset preferences also resets what the app keeps elsewhere, at once: here the metronome and the pages' row
    await page.locator('#metronome').click();
    await expect(page.locator('#metronome')).toHaveAttribute('aria-pressed', 'true');
    dialog = await openPrefs('Geral');
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' }).getByRole('button', { name: 'Redefinir' }).click();
    await expect(page.locator('#metronome')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.pages')).toHaveAttribute('data-orientation', 'horizontal');
    expect(await page.evaluate(() => ['leve.prefs.app', 'notavia-playback'].map((key) => localStorage.getItem(key)))).toEqual([null, null]);

    // General: another language needs the page loaded again, as the desktop needs a restart
    const language = dialog.getByRole('combobox', { name: 'Idioma' });
    await expect(language).toHaveValue('system');
    await expect(dialog.getByRole('radio', { name: 'Inciar vazio' })).toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Iniciar com partitura nova' })).toBeDisabled();
    await language.selectOption({ label: 'English (US)' });
    await expect(dialog.locator('.prefs-restart')).toHaveText('É necessário reiniciar. Recarregue a página para usar o novo idioma.');
    await language.selectOption({ value: 'system' });
    await expect(dialog.locator('.prefs-restart')).toBeHidden();
    await language.selectOption({ label: 'English (US)' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeVisible();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  // Item L3d: the other languages, each in a file of its own that only who uses it downloads: MuseScore's own titles
  // (menus, actions, Preferences) and the app's messages by hand; Japanese and Chinese labels without letter spacing.
  test('The other languages: Japanese from the browser, German from Preferences, each downloading only its own file', async ({ browser }) => {
    const localeFiles = (requests: string[]) => requests.map((r) => /\/assets\/(es|fr|de|ja|zh)-[\w-]+\.js$/.exec(r)?.[1]).filter(Boolean);
    const context = await browser.newContext({ locale: 'ja-JP' });
    const requests: string[] = [];
    context.on('request', (request) => requests.push(request.url()));
    const page = await context.newPage();
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#status')).toHaveText('準備完了。');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    expect(localeFiles(requests)).toEqual(['ja']);
    // MuseScore's Japanese titles, with the letter of the keyboard in brackets as there
    await page.getByRole('menuitem', { name: '編集(E)' }).click();
    await expect(page.getByRole('menuitem', { name: '環境設定…(P)' })).toBeVisible();
    await page.getByRole('menuitem', { name: '環境設定…(P)' }).click();
    const dialog = page.getByRole('dialog', { name: '環境設定' });
    await expect(dialog.getByRole('tab', { name: '一般' })).toBeVisible();
    // The Latin Tracking Rule: the section titles (spaced capitals in Latin) without letter spacing
    expect(await dialog.locator('.dlg-sec h3').first().evaluate((h) => getComputedStyle(h).letterSpacing)).toMatch(/^(normal|0px)$/);
    const language = dialog.getByRole('combobox', { name: '言語' });
    await expect(language.locator('option')).toHaveText(['システムデフォルト', 'Deutsch', 'English (US)', 'Español', 'Français', '日本語', 'Português brasileiro', '简体中文']);
    await language.selectOption({ label: 'Deutsch' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#status')).toHaveText('Bereit.');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.getByRole('menuitem', { name: 'Datei', exact: true })).toBeVisible();
    expect(localeFiles(requests)).toEqual(['ja', 'de']);
    await context.close();
  });

  test('English and Portuguese download no language file', async ({ browser }) => {
    for (const locale of ['pt-BR', 'en-US']) {
      const context = await browser.newContext({ locale });
      const requests: string[] = [];
      context.on('request', (request) => requests.push(request.url()));
      const page = await context.newPage();
      await page.goto(url);
      await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
      await expect(page.locator('#status')).toHaveText(locale === 'pt-BR' ? 'Pronto.' : 'Ready.');
      expect(requests.filter((r) => /\/assets\/(es|fr|de|ja|zh)-[\w-]+\.js$/.test(r)), locale).toEqual([]);
      await context.close();
    }
  });

  // Item L3i: Preferences > Audio & MIDI. The filter's sound is proven by tools/leve/check-sound.mjs; here the page,
  // the setting kept and sent while a score plays, the buffer size once the sound has started, and Reset.
  test('Edit > Preferences > Audio & MIDI: the warmer sound kept and used while playing, the rest switched off', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Áudio & MIDI' }).click();
      return dialog;
    };
    // The desktop's defaults: the filter and the mixer's option on (item L5l), the output the system's default (item
    // L3k, its own test); the buffer switched off, and MIDI until the browser gives the devices (item L5r, its own tests)
    let dialog = await openPrefs();
    const warmer = dialog.getByRole('checkbox', { name: 'Use warmer instrument sound (MS Basic/SoundFont only)' });
    await expect(warmer).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Audio device' })).toHaveValue('default');
    await expect(dialog.getByRole('combobox', { name: 'Buffer size' })).toBeDisabled();
    await expect(dialog.getByRole('combobox', { name: 'Buffer size' })).toHaveText('Escolhido pelo navegador');
    await expect(dialog.getByRole('combobox', { name: 'Entrada MIDI' })).toBeDisabled();
    await expect(dialog.getByRole('combobox', { name: 'MIDI output' })).toHaveText('Sem dispositivo');
    const mute = dialog.getByRole('checkbox', { name: /^Alternar o silenciamento da faixa/ });
    await expect(mute).toBeChecked();
    await expect(mute).toBeEnabled();
    await expect(dialog.getByText('Vale quando você oculta ou exibe um instrumento no painel Layout; uma partitura abre com o mixer como foi salvo.')).toBeVisible();
    // Cancel drops the change
    await warmer.uncheck();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    expect(await page.evaluate(() => localStorage.getItem('leve.prefs.app'))).toBeNull();

    // A score plays; the filter turned off while it plays is kept, and the sound goes on
    await page.locator('#file').setInputFiles(SECOND);
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    dialog = await openPrefs();
    // The buffer size is now the browser's block, as the prototype shows it
    expect(Number(await dialog.getByRole('combobox', { name: 'Buffer size' }).textContent())).toBeGreaterThanOrEqual(128);
    await dialog.getByRole('checkbox', { name: 'Use warmer instrument sound (MS Basic/SoundFont only)' }).uncheck();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}'))).toMatchObject({ useSoundFontLowPassFilter: false });
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running');
    await expect.poll(() => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak()), { timeout: 20_000 }).toBeGreaterThan(0.005);

    // Kept after the page loads again; Reset preferences puts it back on
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    await expect(dialog.getByRole('checkbox', { name: 'Use warmer instrument sound (MS Basic/SoundFont only)' })).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' }).getByRole('button', { name: 'Redefinir' }).click();
    await expect(dialog.getByRole('checkbox', { name: 'Use warmer instrument sound (MS Basic/SoundFont only)' })).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem('leve.prefs.app'))).toBeNull();
  });

  test('Home keeps the recent scores in the browser, and opens one again with a click', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    // Ctrl+O, MuseScore's shortcut, opens the file picker.
    const chooser = page.waitForEvent('filechooser');
    await expect(page.getByText('Nenhuma partitura recente ainda.')).toBeVisible();
    await page.keyboard.press('Control+o');
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);
    await page.getByRole('button', { name: 'Notavia: início' }).click();
    const row = page.locator('#recent tbody tr');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('3 páginas');
    // The picture of page 1 is made from the page drawn.
    await expect(row.locator('img.thumb')).toHaveCount(1, { timeout: 10_000 });

    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    await expect(page.locator('#recent tbody tr')).toHaveCount(1);
    await page.getByRole('button', { name: 'triumph', exact: true }).click();
    await expectTriumph(page);
    await expect(page.getByRole('tab', { name: 'triumph' })).toHaveAttribute('aria-selected', 'true');

    // File > Open recent lists it too.
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await page.getByRole('menuitem', { name: 'Abrir recentes' }).click();
    await expect(page.getByRole('menuitem', { name: 'triumph.mscz' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('two scores in tabs: switch, and close one', async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.locator('#file').setInputFiles(SECOND);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score')).not.toHaveAttribute('data-pages', '3');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });

    // Back to the first: the engine kept it (item L7e), and draws the same pages without reading it again.
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expect(page.getByRole('tab', { name: 'triumph' })).toHaveAttribute('aria-selected', 'true');
    await expectTriumph(page);
    expect(await heldScores(page)).toEqual({ scoresRead: 2, scoresKept: 1 });

    // The keyboard moves between tabs (arrows) and opens one (Enter).
    await page.getByRole('tab', { name: 'triumph' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'repeats' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('button', { name: 'Fechar repeats' }).click();
    await expect(tabs).toHaveCount(1);
    await expectTriumph(page);
    // The tab closed is let go
    expect(await heldScores(page)).toEqual({ scoresRead: 2, scoresKept: 0 });
    await page.getByRole('button', { name: 'Fechar triumph' }).click();
    await expect(tabs).toHaveCount(0);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
  });

  test('#medir: the measures panel shows the tabs kept and let go, the audio blocks and a reload (item L7i)', async ({ page }) => {
    await page.goto(`${url}#medir`);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    const panel = page.getByRole('complementary', { name: 'Medição' });
    const head = panel.getByRole('button', { name: /Medição/ });
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await expect(head).toContainText('0 abas, 0 no motor · sem som');
    await head.click();
    const value = (name: string) => panel.locator('dt', { hasText: new RegExp(`^${name}$`) }).locator('+ dd');

    // Three tabs, with a budget of 1 MB: before the third is read, the engine lets the first go (the second, shown
    // then, is kept), and the first comes back read again
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.evaluate(() => ((window as unknown as { leveEngineBudgetMB: number }).leveEngineBudgetMB = 1));
    await page.locator('#file').setInputFiles(SECOND);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('#file').setInputFiles('tests/fixtures/playback/drums.mscz');
    await expect(page.getByRole('tab', { name: 'drums' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(value('Abas abertas')).toHaveText('3 (no máximo 3)');
    await expect(value('Guardadas no motor')).toHaveText('2 (limite 4, a mostrada com elas)');
    await expect(value('Soltas')).toHaveText('1 aba agora; o motor soltou 1 vez');
    await expect(value('Memória do motor')).toContainText('solta as guardadas acima de 1 MB');
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expectTriumph(page);
    await expect(value('Voltar à aba solta')).toContainText('1×, a última');
    await expect(value('Blocos de áudio')).toHaveText('nenhum ainda: toque a partitura');

    // Playing: the worklet's probe counts the blocks
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    await expect(value('Blocos de áudio')).toContainText('de som)', { timeout: 20_000 });
    await expect(value('Atrasos')).toContainText(' ms atrás');
    // Item L5u: the messages that held the audio thread, and how often the cursor moved and the screen drew
    await expect(value('Áudio parado por recados')).toHaveText(/\(\d+ com o som tocando\)|nenhuma vez/);
    await expect(value('Cursor ao tocar')).toContainText(/movimentos?, um a cada \d+ ms \(o pior \d+ ms\); a tela, um quadro a cada \d+ ms/, { timeout: 10_000 });
    await page.getByRole('button', { name: 'Pausar' }).click();

    // Copiar puts the lines on the clipboard; Zerar starts the counts again
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await panel.getByRole('button', { name: 'Copiar' }).click();
    await expect(panel.getByRole('status')).toHaveText('Copiado. Cole no chat.');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/^Notavia, medição de /);
    // (the system's clipboard may end the lines with CR LF)
    expect(copied).toMatch(/\nAbas abertas: 3 \(no máximo 3\)\r?\n/);
    expect(copied).toMatch(/\nBlocos de áudio: \d+ \(/);
    await panel.getByRole('button', { name: 'Zerar' }).click();
    await expect(value('Soltas')).toHaveText('1 aba agora; o motor soltou 0 vezes');

    // After a reload (Safari reloads a page that used too much memory), the page says so, with what it had
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await head.click();
    await expect(panel.locator('.mz-reload')).toContainText('A página recarregou 1 vez nesta aba do Safari. Antes, às ');
    await expect(panel.locator('.mz-reload')).toContainText('Abas abertas: 3 (no máximo 3)');
    // Without #medir there is no panel, and its code is not downloaded
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(panel).toHaveCount(0);
    expect((await engineStats(page)).resources.some(({ name }) => /\/measure-/.test(name))).toBe(false);
  });

  test("a file that breaks the engine: the desktop's window, a clean engine, and the tabs open again", async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.locator('#file').setInputFiles(SECOND);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // The audio engine linked to the engine that is going to break
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');
    const heap = async () => (await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ wasmHeapBytes: number }> }).leveStats())).wasmHeapBytes;
    const heapBefore = await heap();

    // Item L4k: the engine breaks on the file; the desktop's window for a file it cannot read, in MuseScore's Portuguese
    await page.locator('#file').setInputFiles(MUSEDATA_CRASH);
    const warning = page.getByRole('dialog', { name: 'Não foi possível ler o arquivo teleman.md' });
    await expect(warning).toBeVisible({ timeout: 60_000 });
    await expect(warning).toContainText('Ocorreu um erro ao ler este arquivo.');
    await warning.getByRole('button', { name: 'OK' }).click();
    await expect(warning).toHaveCount(0);
    // No tab for it; the tab shown opens again in the new engine and draws
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // A new engine: what the broken one had allocated went with it
    expect(await heap()).toBeLessThanOrEqual(heapBefore);
    // It plays again, with a new audio engine linked to the new engine
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    await expect.poll(() => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak()), { timeout: 20_000 }).toBeGreaterThan(0.005);
    await page.getByRole('button', { name: 'Pausar' }).click();

    // Another file opens, and the first tab comes back whole
    await page.locator('#file').setInputFiles(BB);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(BB_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${BB_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('tab')).toHaveCount(3);
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expectTriumph(page);
  });

  test('a download that fails inside the engine: a clean engine, the tab shown opens again, and the file opens once it comes', async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    const replaced = async () => (await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ enginesReplaced: number }> }).leveStats())).enginesReplaced;
    const toast = page.locator('#toast');
    const failed = (name: string) => `Não foi possível abrir ${name}: um arquivo de que ele precisa não foi baixado. Confira a conexão e tente de novo.`;

    // Item L4o: the part that reads MusicXML does not come, neither ahead nor when the engine, in the middle of opening
    // the file, calls into it and waits for it
    const part = '**/engine/leve_engine.musicxml.wasm*';
    await page.context().route(part, (route) => route.abort());
    await page.locator('#file').setInputFiles(MUSICXML);
    await expect(toast).toHaveText(failed('search-fixture.musicxml'), { timeout: 60_000 });
    // Not the window for a file that cannot be read; a clean engine, no tab for the file, and the tab shown opens
    // again in the new engine
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await replaced()).toBe(1);
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect.poll(() => heldScores(page), { timeout: 60_000 }).toEqual({ scoresRead: 3, scoresKept: 0 });
    await expectTriumph(page);

    // The part comes now: the file opens
    await page.context().unroute(part);
    await page.locator('#file').setInputFiles(MUSICXML);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('tab')).toHaveCount(2);

    // A data file the engine opens while laying the score out (the fonts of Arial Narrow, item L2l) does not come
    const fonts = '**/res/fonts/liberation-narrow/**';
    await page.context().route(fonts, (route) => route.abort());
    await toast.evaluate((element) => (element.textContent = ''));
    await page.locator('#file').setInputFiles(CAP_ARIAL_NARROW);
    await expect(toast).toHaveText(failed('edge-arial-narrow.capx'), { timeout: 60_000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await replaced()).toBe(2);
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'search-fixture' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.context().unroute(fonts);
    await page.locator('#file').setInputFiles(CAP_ARIAL_NARROW);
    await expect(page.getByRole('tab')).toHaveCount(3);
    await expect(page.getByRole('img', { name: /^Página 1 de/ })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // and the first tab comes back whole
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expectTriumph(page);

    // What an importer says when it does not open a file (engravingerrors.h), in MuseScore's Portuguese, as the app:
    // a Guitar Pro file with no known header is "Bad format"
    await page.locator('#file').setInputFiles({ name: 'bad.gp5', mimeType: 'application/octet-stream', buffer: Buffer.from('not a Guitar Pro file') });
    const warning = page.getByRole('dialog', { name: 'Não foi possível ler o arquivo bad.gp5' });
    await expect(warning).toBeVisible({ timeout: 60_000 });
    await expect(warning.locator('.dlg-text')).toHaveText('Formato incorreto');
    await warning.getByRole('button', { name: 'OK' }).click();
    expect(await replaced()).toBe(2);
    await expectTriumph(page);
  });

  test('a file an importer says is critically corrupted: the app\'s own window, with the details and Get help', async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const forum: string[] = [];
    await page.context().route('https://musescore.org/**', (route) => {
      forum.push(route.request().url());
      return route.fulfill({ body: 'forum' });
    });

    // Item L4o2: an MEI file the importer cannot read (Err::FileCriticallyCorrupted) gives the desktop's
    // warnProjectCriticallyCorrupted, in MuseScore's Portuguese: the importer's text in the details, with the file's
    // name where it says its path
    await page.locator('#file').setInputFiles({ name: 'bad.mei', mimeType: 'application/xml', buffer: Buffer.from('not MEI') });
    const mei = page.getByRole('dialog', { name: 'O arquivo "bad.mei" está corrompido e não pode ser aberto' });
    await expect(mei).toBeVisible({ timeout: 60_000 });
    await expect(mei.locator('.dlg-text')).toHaveText('Peça ajuda com esse problema em MuseScore.org.');
    // Get help has the focus; the details are hidden until asked for
    await expect(mei.getByRole('button', { name: 'Obter ajuda' })).toBeFocused();
    const details = mei.locator('.dlg-lines');
    await expect(details).toBeHidden();
    const toggle = mei.getByRole('button', { name: 'Exibir detalhes' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(details).toBeVisible();
    await expect(details).toHaveText('O arquivo "bad.mei" está critiamente corrompido e não pode ser processado.');
    await expect(mei.getByRole('button', { name: 'Ocultar detalhes' })).toHaveAttribute('aria-expanded', 'true');
    // Copy puts them in the clipboard and says so
    await mei.getByRole('button', { name: 'Copiar' }).click();
    await expect(mei.getByRole('status')).toHaveText('Detalhes do erro foram copiados para a área de transferência.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('O arquivo "bad.mei" está critiamente corrompido e não pode ser processado.');
    await mei.getByRole('button', { name: 'Ocultar detalhes' }).click();
    await expect(details).toBeHidden();
    // Get help opens MuseScore's forum (not in English: the forum's first page) in a new page
    const opened = page.context().waitForEvent('page');
    await mei.getByRole('button', { name: 'Obter ajuda' }).click();
    await (await opened).close();
    await expect(mei).toHaveCount(0);
    expect(forum).toEqual(['https://musescore.org/forum']);

    // A Capella file with a staff and no staff layout (the desktop crashes on it, the engine refuses it as critically
    // corrupted): the same window; Cancel closes it, and nothing opens
    await page.locator('#file').setInputFiles(CAP_NO_LAYOUTS);
    const cap = page.getByRole('dialog', { name: 'O arquivo "edge-no-layouts.capx" está corrompido e não pode ser aberto' });
    await expect(cap).toBeVisible({ timeout: 60_000 });
    await cap.getByRole('button', { name: 'Exibir detalhes' }).click();
    await expect(cap.locator('.dlg-lines')).toHaveText('O arquivo "edge-no-layouts.capx" está critiamente corrompido e não pode ser processado.');
    await cap.getByRole('button', { name: 'Cancelar' }).click();
    await expect(cap).toHaveCount(0);
    expect(forum).toHaveLength(1);

    // Item L4o3: a MuseScore file whose XML does not read. The reader of .mscz files says Err::FileCriticallyCorrupted
    // with the XML's error (MscLoader::readMasterScore), which the desktop 4.7.6 also says for these files: the same
    // window, with that error, untranslated, in the details. triumph.mscz with its score file cut in half, and a .mscz
    // that is not a zip (no score file in it)
    const cut = unzipSync(readFileSync(TRIUMPH));
    cut['triumph.mscx'] = cut['triumph.mscx'].slice(0, cut['triumph.mscx'].length >> 1);
    for (const [name, buffer, said] of [
      ['cut.mscz', Buffer.from(zipSync(cut)), 'Start-end tags mismatch'],
      ['not-a-zip.mscz', Buffer.from('not a score'), 'empty document'],
    ] as const) {
      await page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
      const shown = page.getByRole('dialog', { name: `O arquivo "${name}" está corrompido e não pode ser aberto` });
      await expect(shown).toBeVisible({ timeout: 60_000 });
      await expect(shown.locator('.dlg-text')).toHaveText('Peça ajuda com esse problema em MuseScore.org.');
      await shown.getByRole('button', { name: 'Exibir detalhes' }).click();
      await expect(shown.locator('.dlg-lines')).toHaveText(said);
      await shown.getByRole('button', { name: 'Cancelar' }).click();
      await expect(shown).toHaveCount(0);
    }
    expect(forum).toHaveLength(1);
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expectTriumph(page);
  });

  test('a file that never finishes opening: "taking longer" after a few seconds, Cancel, a new worker, and the tabs open again', async ({ page }) => {
    await start(page);
    // Each time the slip shows
    await page.evaluate(() => {
      const slip = document.querySelector('#slow-open')!;
      const shown = { count: 0 };
      Object.assign(window, { slowShown: shown });
      new MutationObserver(() => (shown.count += (slip as HTMLElement).hidden ? 0 : 1)).observe(slip, { attributes: true, attributeFilter: ['hidden'] });
    });
    const slowShown = () => page.evaluate(() => (window as unknown as { slowShown: { count: number } }).slowShown.count);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.locator('#file').setInputFiles(SECOND);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    // A score that opens quickly shows nothing
    expect(await slowShown()).toBe(0);

    // Item L4q: MuseScore's importer never finishes this file. Only after a few seconds, the slip with Cancel
    const started = Date.now();
    await page.locator('#file').setInputFiles(MUSICXML_HANG);
    const slip = page.getByRole('region', { name: 'Abrir mozart-k581.md.musicxml está demorando mais que o normal.' });
    await expect(slip).toBeVisible({ timeout: 30_000 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(3_500);
    await expect(slip).toContainText('alguns arquivos nunca terminam de abrir');
    // Still held: the page does not cancel it by itself
    await page.waitForTimeout(2_000);
    await expect(slip).toBeVisible();
    await slip.getByRole('button', { name: 'Cancelar' }).click();
    await expect(slip).toBeHidden();
    await expect(page.locator('#toast')).toHaveText('A abertura de mozart-k581.md.musicxml foi cancelada.');
    // No window (nothing broke), no tab for it; the tab shown opens again in the new worker and draws
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(2);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await slowShown()).toBe(1);

    // The other tab comes back whole, and another MusicXML file opens in the new worker
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expectTriumph(page);
    await page.locator('#file').setInputFiles(MUSICXML);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('tab')).toHaveCount(3);
    expect(await slowShown()).toBe(1);
  });

  test('a menu opened with the keyboard: Alt, arrows, Enter and Esc', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    // Listening early: Playwright catches the file picker only once its listener has reached the browser.
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Alt');
    const file = page.getByRole('menuitem', { name: 'Arquivo' });
    await expect(file).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Editar' });
    await expect(menu).toBeVisible();
    // An item off says why: Undo, with no score open (and what does not exist yet says so).
    const undo = menu.getByRole('menuitem', { name: 'Desfazer' });
    await expect(undo).toBeFocused();
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await expect(undo).toHaveAttribute('aria-description', 'Abra uma partitura primeiro.');
    await expect(menu.getByRole('menuitem', { name: 'Recortar' })).toHaveAttribute('aria-description', 'Abra uma partitura primeiro.');
    // (item L9r4: Paste half duration is there now; item L10i3: and the History panel)
    await expect(menu.getByRole('menuitem', { name: /^Colar metade/ })).toHaveAttribute('aria-description', 'Abra uma partitura primeiro.');
    await expect(menu.getByRole('menuitemcheckbox', { name: /^Histórico/ })).toHaveAttribute('aria-description', 'Abra uma partitura primeiro.');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();

    // File > Open… runs from the keyboard: down to it, Enter, and the file picker opens.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menu', { name: 'Arquivo' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Abrir...' })).toBeFocused();
    await page.keyboard.press('Enter');
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);

    // A submenu: View > Toolbars, with Right, and an item that works (the status bar goes away and comes back).
    await page.keyboard.press('Alt');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Barra de ferramentas' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const statusBar = page.getByRole('menuitemcheckbox', { name: 'Barra de status' });
    await expect(statusBar).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(statusBar).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('footer.stat')).toBeHidden();
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  /** A page in a browser without the File System Access API (as Firefox and Safari): files are downloaded. */
  async function downloadingPage(browser: import('@playwright/test').Browser): Promise<Page> {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    return page;
  }
  const downloaded = async (page: Page, act: () => Promise<unknown>) => {
    const [download] = await Promise.all([page.waitForEvent('download'), act()]);
    return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
  };

  test('File > Export: the dialog, and MusicXML and MIDI downloaded where the browser cannot ask where', async ({ browser }) => {
    const page = await downloadingPage(browser);
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await expect(dialog).toBeVisible();
    // MuseScore's formats, all written; the page says the file is downloaded.
    const format = dialog.getByLabel('Formato:');
    await expect(format).toBeFocused();
    await expect(format.locator('option[disabled]')).toHaveCount(0);
    await expect(format).toHaveValue('pdf');
    await expect(format.locator('option')).toHaveCount(15);
    await expect(dialog.getByText('Este navegador não deixa a página escolher a pasta')).toBeVisible();
    // Select parts to export (item L7b): the score shown comes selected; PDF writes each part to a file of its own.
    await expect(dialog.getByRole('checkbox', { name: 'Partitura principal' })).toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Cada parte em um arquivo separado' })).toBeChecked();
    // Esc closes it, and the keyboard goes back to the button.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await format.selectOption('musicxml');
    await dialog.getByLabel('Tipo de arquivo:').selectOption('musicxml');
    await dialog.getByRole('radio', { name: 'Todos os layouts' }).check();
    const xml = await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click());
    expect(xml.name).toBe('triumph.musicxml');
    expect(xml.bytes.toString('utf8', 0, 200)).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\s*<!DOCTYPE score-partwise/);
    await expect(dialog).toBeHidden();
    await expect(page.locator('#toast')).toHaveText('triumph.musicxml foi para os downloads.');

    await button.click();
    await format.selectOption('mid');
    await expect(dialog.getByRole('checkbox', { name: 'Expandir repetições' })).toBeChecked();
    const midi = await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click());
    expect(midi.name).toBe('triumph.mid');
    expect(midi.bytes.toString('latin1', 0, 4)).toBe('MThd');
    // Each writer is in its part of the engine (item L4d), downloaded for its format, before the engine needed it.
    const stats = await engineStats(page);
    expect(stats.engineParts.sort()).toEqual(['midi', 'musicxml']);
    expect(stats.lateParts).toEqual([]);
    await page.context().close();
  });

  test('File > Export as MEI, MNX, LRC and Braille, with their options', async ({ browser }) => {
    const page = await downloadingPage(browser);
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const format = dialog.getByLabel('Formato:');
    const go = () => dialog.getByRole('button', { name: 'Exportar…' }).click();

    // MEI: the page and system breaks by default (as <pb> and <sb>), and none without them.
    await button.click();
    await format.selectOption('mei');
    const breaks = dialog.getByRole('checkbox', { name: 'Incluir quebras de página e de sistema' });
    await expect(breaks).toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Usar IDs de elementos do MuseScore' })).not.toBeChecked();
    const mei = await downloaded(page, go);
    expect(mei.name).toBe('triumph.mei');
    expect(mei.bytes.toString('utf8')).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>[\s\S]*<mei [\s\S]*<pb /);
    await button.click();
    await breaks.uncheck();
    const meiNoBreaks = await downloaded(page, go);
    expect(meiNoBreaks.bytes.toString('utf8')).not.toMatch(/<pb |<sb /);

    // MNX: indented with 4 spaces by default, and on one line with "No line breaks"; the tooltips are written out.
    await button.click();
    await format.selectOption('mnx');
    const indent = dialog.getByLabel('JSON indent:');
    await expect(indent).toHaveValue('4');
    await expect(dialog.getByRole('checkbox', { name: 'Exportar barras' })).toHaveAccessibleDescription('Disable to let the importing app choose beam groupings.');
    const mnx = await downloaded(page, go);
    expect(mnx.name).toBe('triumph.mnx');
    expect(mnx.bytes.toString('utf8')).toMatch(/^\{\n {4}"/);
    expect(JSON.parse(mnx.bytes.toString('utf8')).parts.length).toBeGreaterThan(0);
    await button.click();
    await indent.selectOption('-1');
    const mnxOneLine = await downloaded(page, go);
    expect(mnxOneLine.bytes.toString('utf8')).not.toContain('\n');

    // LRC of a score with lyrics: the enhanced format by default, and the simple one without it.
    await page.locator('#file').setInputFiles('tests/fixtures/editor/real-lyrics.mscz');
    await expect(page.getByRole('tab', { name: 'real-lyrics' })).toHaveAttribute('aria-selected', 'true');
    await button.click();
    await format.selectOption('lrc');
    const enhanced = dialog.getByRole('checkbox', { name: 'LRC enhanced format' });
    await expect(enhanced).toBeChecked();
    const lrc = await downloaded(page, go);
    expect(lrc.name).toBe('real-lyrics.lrc');
    expect(lrc.bytes.toString('utf8')).toMatch(/^\[(\d\d:\d\d\.\d\d)\] <\1> \S/m);
    await button.click();
    await enhanced.uncheck();
    const simple = await downloaded(page, go);
    expect(simple.bytes.toString('utf8')).toMatch(/^\[\d\d:\d\d\.\d\d\]\S/m);

    // Braille, with no options (as in the desktop app): the instruments, then the measures, numbered; its writer
    // is a part of the engine of its own (item L6h), downloaded before the engine needed it.
    await button.click();
    await format.selectOption('brf');
    await expect(dialog.locator('.dlg-opts:visible')).toHaveCount(0);
    const brf = await downloaded(page, go);
    expect(brf.name).toBe('real-lyrics.brf');
    expect(brf.bytes.toString('utf8')).toMatch(/^#a ,flute\n#b ,piano\n#c ,piano\n\na >\/l/m);
    const stats = await engineStats(page);
    expect(stats.engineParts).toContain('braille');
    expect(stats.lateParts).toEqual([]);
    await page.context().close();
  });

  test('File > Export as PDF, PNG and SVG from the drawn pages, and File > Print prints only the pages', async ({ browser }) => {
    const page = await downloadingPage(browser);
    // What the page and its worker ask for from now on.
    const requested: string[] = [];
    page.context().on('request', (r) => requested.push(new URL(r.url()).pathname));
    const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname));
    // Nothing of the exporters came with the page (HarfBuzz, the PDF, SVG and PNG writers, printing).
    expect((await loaded()).filter((path) => /\/export\/|exportPages|pdf|svg|png-|print-/.test(path))).toEqual([]);
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    await button.click();
    // The desktop's PDF page: resolution 1200 dpi, the background white, colours kept.
    await expect(dialog.getByLabel('Formato:')).toHaveValue('pdf');
    await expect(dialog.getByLabel('Resolução:')).toHaveValue('1200');
    await expect(dialog.getByRole('checkbox', { name: 'Plano de fundo transparente' })).not.toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Escala de cinza' })).not.toBeChecked();
    const pdf = await downloaded(page, () => go.click());
    expect(pdf.name).toBe('triumph.pdf');
    const text = pdf.bytes.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 3');
    expect(text.match(/\/MediaBox\[0 0 612 792\]/g)).toHaveLength(3);
    // Each font embedded, cut to its glyphs, with the text it stands for: also Bravura, for the coda sign FreeSerif has
    // not got (item L2d).
    expect(text.match(/\/FontFile[23] /g)?.length).toBe(6);
    expect(text.match(/\/ToUnicode /g)?.length).toBe(6);
    expect(text).toMatch(/\/BaseFont\/[A-Z]{6}\+MuseJazzText/);
    expect(text).toMatch(/\/BaseFont\/[A-Z]{6}\+Bravura/);
    expect(text).toContain('/Title<FEFF0074007200690075006d00700068>');
    expect(requested.filter((path) => path.includes('/export/')).sort()).toEqual(['/export/leve_hb.mjs', '/export/leve_hb.wasm']);
    await expect(page.locator('#toast')).toHaveText('triumph.pdf foi para os downloads.');

    // PNG: one image per page, named as the desktop names them, at the chosen resolution.
    const files: { name: string; bytes: Buffer }[] = [];
    page.on('download', async (d) => files.push({ name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }));
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await expect(dialog.getByText('Cada página das partes selecionadas será exportada como um arquivo PNG separado.')).toBeVisible();
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    await go.click();
    await expect(page.locator('#toast')).toHaveText('3 arquivos foram para os downloads.', { timeout: 60_000 });
    await expect.poll(() => files.length).toBe(3);
    expect(files.map((f) => f.name).sort()).toEqual(['triumph-1.png', 'triumph-2.png', 'triumph-3.png']);
    const png = files.find((f) => f.name === 'triumph-1.png')!.bytes;
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1020, 1320]);
    expect(png.indexOf('pHYs')).toBeGreaterThan(0);
    expect(png.readUInt32BE(png.indexOf('pHYs') + 4)).toBe(4724); // 120 dpi in dots per metre

    // SVG: one file per page, text as outlines, in the engine's units.
    files.length = 0;
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    await expect(dialog.getByLabel('Resolução:')).toBeHidden();
    await expect(dialog.getByRole('checkbox', { name: /Compatibilidade de máscara/ })).toBeVisible();
    await go.click();
    await expect.poll(() => files.length, { timeout: 60_000 }).toBe(3);
    const svg = files.find((f) => f.name === 'triumph-2.svg')!.bytes.toString('utf8');
    expect(svg).toContain('<svg width="215.9mm" height="279.4mm" viewBox="0 0 10200 13200"');
    expect(svg).toContain('<title>triumph (2)</title>\n<desc>Generated by MuseScore Studio 4.7.6</desc>\n<path class="" fill="#ffffff"');
    expect(svg).not.toContain('<text');
    // Each element's class is its type (item L6f), the staff lines first, one line per staff and system.
    expect(svg).toMatch(/^<polyline class="StaffLines" /m);
    expect(svg).toMatch(/^<path class="Note" /m);
    expect(svg.indexOf('class="StaffLines"')).toBeLessThan(svg.search(/class="(?!StaffLines|")/));
    expect(svg).not.toMatch(/^<(path|polyline)(?! class=)/m);
    // FreeType comes only now, for the glyphs' points (item L6l2): the PDF did not download it.
    expect(requested.filter((path) => path.includes('/export/')).sort()).toEqual([
      '/export/leve_ft.mjs',
      '/export/leve_ft.wasm',
      '/export/leve_hb.mjs',
      '/export/leve_hb.wasm',
    ]);

    // File > Print: the browser prints only the score's pages, at the score's page size (Chromium's print to PDF).
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await expect(page.locator('#print-root .print-page')).toHaveCount(3);
    expect(await page.title()).toBe('triumph');
    const printed = Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect(printed.match(/\/Type\s*\/Page\b/g)).toHaveLength(3);
    expect(printed.match(/\/MediaBox\s*\[0 0 612 792\]/g)).toHaveLength(3);
    await page.context().close();
  });

  // Item L4g: the engine has the services a score's images need (MD4 names, the image's size), the draw commands
  // carry the image file, and the page, the PDF, the PNG and the SVG draw it where the desktop does.
  test('a score with an image: it opens, its image is drawn and exported, and the saved file keeps it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(REUNION);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '1', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);

    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    // PDF: the image once, as the desktop's (an image XObject of 938×218; opaque, so without a soft mask).
    await button.click();
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(pdf.match(/\/Subtype\/Image\/Width 938\/Height 218\/BitsPerComponent 8\/Filter\/FlateDecode\/ColorSpace\/DeviceRGB\//g)).toHaveLength(1);
    expect(pdf).not.toContain('/SMask');
    expect(pdf).toMatch(/\/XObject<<\/Im1 \d+ 0 R>>/);

    // PNG at 120 dpi with a transparent background: the white image covers its two boxes (the desktop's SVG puts
    // the first at 4881.89, 10242.5, 2829 × 657 in 1/1200 inch), where the page would be transparent without it.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    await dialog.getByRole('checkbox', { name: 'Plano de fundo transparente' }).check();
    const png = await downloaded(page, () => go.click());
    expect(png.name).toBe('reunion-1.png');
    const covered = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const alpha = (x0: number, y0: number, x1: number, y1: number) => {
        const { data } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
        let clear = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear += 1;
        return clear / (data.length / 4);
      };
      // Inside the first box (its edges left out), and as much just under it.
      return { inside: alpha(491, 1027, 768, 1087), below: alpha(491, 1095, 768, 1155) };
    }, png.bytes.toString('base64'));
    expect(covered.inside).toBe(0);
    expect(covered.below).toBeGreaterThan(0.5);
    // The PDF's own "Transparent background" (it was taken for "Grayscale" before item L4g): no white page, colours kept.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    await dialog.getByRole('checkbox', { name: 'Plano de fundo transparente' }).check();
    const clear = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    const contents = clear.indexOf(`\n${clear.match(/\/Contents (\d+) 0 R/)![1]} 0 obj\n`);
    const from = clear.indexOf('stream\n', contents) + 7;
    const length = Number(clear.slice(contents).match(/\/Length (\d+)>>/)![1]);
    const content = inflateSync(Buffer.from(clear.slice(from, from + length), 'latin1')).toString();
    expect(content).toMatch(/^0\.2 0 0 -0\.2 0 792 cm\nq /);
    expect(clear).toContain('/ColorSpace/DeviceRGB');

    // SVG: each image an <image> with the PNG file itself, at the desktop's size.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8');
    const images = [...svg.matchAll(/<image class="Image"[^>]* x="([\d.]+)" y="([\d.]+)" width="(\d+)" height="(\d+)" preserveAspectRatio="none" xlink:href="data:image\/png;base64,iVBORw0KGgo/g)];
    expect(images.map((m) => [m[3], m[4]])).toEqual([['2829', '657'], ['1818', '429']]);
    expect(Math.abs(Number(images[0][1]) - 4881.89)).toBeLessThan(1);
    expect(Math.abs(Number(images[0][2]) - 10242.5)).toBeLessThan(1);

    // The saved score keeps the image under its MD4 name, as the desktop's.
    await page.locator('#score').focus();
    const saved = unzipSync(new Uint8Array((await downloaded(page, () => page.keyboard.press('Control+S'))).bytes));
    expect(Object.keys(saved).filter((name) => name.startsWith('Pictures/'))).toEqual(['Pictures/81b117335547a98751fd5bc61c677b86.']);
    await context.close();
  });

  // Item L4r: an SVG image (and an .svgz) has its size as Qt reads it and is drawn by the page, stretched over its box
  // as QSvgRenderer draws it; a TIFF, which the desktop app cannot decode (no TIFF plugin), is not drawn, as there.
  // The fixtures' places and colours are the desktop's (MuseScore4.exe -r 120 -o in PNG and SVG).
  test('a score with SVG images: drawn and exported where the desktop puts them; a TIFF image is not drawn, as there', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_IMAGES);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '1', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });

    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    // PNG at 120 dpi: the colours of each image at the desktop's places (the first stretched to 30 × 6 sp, the second
    // without a viewBox stretched to 10 × 10 sp, the .svgz, and the first again at its own size, 141 × 53 px).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    expect(png.name).toBe('svg-image-1.png');
    const colours = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const at = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
      return [at(133, 236), at(226, 251), at(306, 225), at(580, 230), at(640, 230), at(608, 252), at(707, 228), at(780, 240), at(372, 213)];
    }, png.bytes.toString('base64'));
    const expected = ['#ff8020', '#20a040', '#2050c0', '#d02020', '#20a040', '#202020', '#8020c0', '#20a040', '#ff8020'];
    colours.forEach((rgb, i) => {
      const want = [1, 3, 5].map((at) => parseInt(expected[i].slice(at, at + 2), 16));
      expect(Math.max(...rgb.map((v, c) => Math.abs(v - want[c]))), `point ${i}`).toBeLessThan(12);
    });

    // SVG (item L4s): each image as its paths, the fill and then the stroke, as the desktop's QSvgRenderer paints them,
    // each with the desktop's matrix (the image's box over the SVG's viewBox) and the same path.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8');
    expect(svg).not.toContain('<image');
    const paths = svg.split('\n').filter((line) => line.startsWith('<path class="Image"'));
    expect(paths).toHaveLength(14);
    expect(paths).toContain(
      '<path class="Image" fill="none" stroke="#000000" stroke-width="10.00" stroke-linejoin="miter" stroke-miterlimit="4"' +
        ' transform="matrix(0.3525,0,0,0.353333,3685.04,2114.17)" fill-rule="evenodd" d="M5,5 L395,5 L395,145 L5,145 L5,5 "/>',
    );
    const matrices = [...new Set(paths.map((line) => /matrix\(([^)]*)\)/.exec(line)![1]))].map((m) => m.split(',').map(Number));
    const desktop = [[6.20079, 0, 0, 3.30709, 708.661, 2114.17], [0.3525, 0, 0, 0.353333, 3685.04, 2114.17], [6.88976, 0, 0, 13.7795, 5669.29, 2114.17], [8.26772, 0, 0, 5.51181, 6909.45, 2114.17]];
    expect(matrices).toHaveLength(4);
    for (const want of desktop) {
      const near = matrices.some((m) => m.every((v, i) => Math.abs(v - want[i]) < (i < 4 ? 1e-5 : 0.01)));
      expect(near, `${want} in ${JSON.stringify(matrices)}`).toBe(true);
    }

    // PDF (item L4s): the paths too, as the desktop writes them; no image.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(pdf).not.toContain('/Subtype/Image');

    // The saved score keeps the three files under their names.
    await page.locator('#score').focus();
    const saved = unzipSync(new Uint8Array((await downloaded(page, () => page.keyboard.press('Control+S'))).bytes));
    expect(Object.keys(saved).filter((name) => name.startsWith('Pictures/')).sort()).toEqual([
      'Pictures/087da85bb730965900da52db80084d1f.svg',
      'Pictures/67b5683598a9cece7c2f410747057f7b.svg',
      'Pictures/e64b7982887856714212785d6a0b75ac.svgz',
    ]);

    // TIFF: the desktop draws nothing in PNG and PDF, and its SVG has the empty image's box with a cross.
    await page.locator('#file').setInputFiles(TIFF_IMAGE);
    await expect(page).toHaveTitle(/tiff[- ]image/i, { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    expect((await downloaded(page, () => go.click())).bytes.toString('latin1')).not.toContain('/Subtype/Image');
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const tiffSvg = (await downloaded(page, () => go.click())).bytes.toString('utf8');
    expect(tiffSvg).not.toContain('<image');
    expect(tiffSvg.match(/<(path|polyline) class="Image"/g)).toHaveLength(3);
    await page.locator('#score').focus();
    const tiffSaved = unzipSync(new Uint8Array((await downloaded(page, () => page.keyboard.press('Control+S'))).bytes));
    expect(Object.keys(tiffSaved).filter((name) => name.startsWith('Pictures/'))).toEqual(['Pictures/60482e6c8633014b7c3127163b4e3760.tif']);
    await context.close();
  });

  // Item L4t: the images only the desktop's Qt reads (PBM, PGM and PPM in ASCII and raw, XBM, XPM, and four ICOs, of
  // which Qt takes the first icon and a browser the largest), each at its own size and then stretched, decoded as Qt
  // decodes them (qtImage.ts, downloaded only now) and drawn to the nearest pixel as the desktop draws them. The colours
  // are the desktop's (MuseScore4.exe -r 120 -o in PNG), at the centre of a pixel of each stretched image.
  test('a score with images only Qt reads: decoded and drawn as the desktop does', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    const decoders: string[] = [];
    page.on('request', (request) => {
      if (/qtImage|qtXpmColors/.test(request.url())) decoders.push(request.url());
    });
    await start(page);
    expect(decoders).toEqual([]);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/qt-images.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(decoders).toHaveLength(2);

    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    // Three pixels of each of the 13 stretched images: the first, the middle one and one at the far corner.
    const points = [
      [73, 354], [122, 384], [167, 404], [189, 354], [236, 380], [283, 396], [305, 355], [355, 392], [398, 417], [421, 355],
      [470, 392], [514, 417], [537, 356], [587, 405], [628, 438], [653, 356], [703, 405], [744, 438], [767, 354], [817, 389],
      [862, 413], [73, 512], [123, 561], [166, 598], [189, 512], [239, 561], [282, 598], [304, 511], [354, 561], [399, 600],
      [421, 512], [470, 561], [514, 598], [537, 512], [583, 558], [629, 598], [652, 511], [701, 551], [746, 580],
    ];
    const desktop = [
      '000000', 'ffffff', 'ffffff', '000000', '000000', 'ffffff', '000000', 'aaaaaa', 'dddddd', '000000', 'c2c2c2', '5e5e5e',
      '000000', '8a8a99', 'fce50a', '000000', '757e3c', 'd6d2b8', '000000', 'ffffff', 'ffffff', 'ffffff', '7f7f7f', 'ffffff',
      'ffffff', '28d887', 'ffffff', 'd7d7d7', '93b69c', 'fa7f62', 'ffffff', '000000', 'ffffff', 'ffffff', 'bc444b', '037d96',
      'd7d7d7', '9a9f97', 'fbf6f3',
    ];
    const colours = await page.evaluate(
      async ({ base64, points }) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]);
      },
      { base64: png.bytes.toString('base64'), points },
    );
    colours.forEach((rgb, i) => {
      const want = [0, 2, 4].map((at) => parseInt(desktop[i].slice(at, at + 2), 16));
      expect(Math.max(...rgb.map((v, c) => Math.abs(v - want[c]))), `point ${i}: ${rgb} for #${desktop[i]}`).toBeLessThan(12);
    });

    // SVG: each image a PNG, where the desktop puts it, at the desktop's size (the first at its own, 20 × 12 px).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8');
    const images = svg.match(/<image [^>]*>/g) ?? [];
    expect(images).toHaveLength(26);
    expect(images.every((image) => image.includes('xlink:href="data:image/png;base64,'))).toBe(true);
    expect(svg).toContain('x="708.661" y="2114.17" width="20" height="12"');
    expect(svg).toContain('x="5338.58" y="5090.55" width="992" height="992"');
    // PDF: the pictures.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    expect((await downloaded(page, () => go.click())).bytes.toString('latin1').match(/\/Subtype\/Image/g)?.length).toBeGreaterThanOrEqual(13);
    await context.close();
  });

  // Item L4t2: six SVG images without a viewBox, width or height (shapes with pens, transforms and curves, texts in
  // Edwin and FreeSans, a group with defs and uses, a textArea), each at its own size and then stretched. Their size is
  // the bounds of their drawing, which the page measures (svgImage.ts's qtBounds, downloaded only now) before the score
  // opens again; before, they had none and were not drawn. The matrices are the desktop's (MuseScore4.exe -r 120 -o).
  test('SVG images without a viewBox, width or height: the size of their drawing, as the desktop measures it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    const readers: string[] = [];
    page.on('request', (request) => {
      if (/svgImage/.test(request.url())) readers.push(request.url());
    });
    await start(page);
    expect(readers).toEqual([]);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/svg-bounds.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(readers.length).toBeGreaterThan(0);

    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const matrices = [...svg.matchAll(/class="Image"[^>]*?transform="matrix\(([^)]*)\)"/g)].map((m) => m[1].split(',').map(Number));
    expect(matrices.length).toBeGreaterThan(40);
    // shapes with pens, the stars of the group, the FreeSans text (its Windows descent), each at its own size and
    // stretched; the Edwin texts and the textArea (Edwin's Windows ascent and descent), stretched
    const desktop = [
      [0.999061, 0, 0, 0.998563, 713.074, 2100.19],
      [1.86035, 0, 0, 1.7081, 716.879, 3495.77],
      [1.49909, 0, 0, 1.50204, 2725.99, 2277.02],
      [2.68851, 0, 0, 2.70948, 3941.16, 3813.44],
      [6.51322, 0, 0, 5.16732, 4346.46, 3891.73],
      [1.99892, 0, 0, 1.61518, 2567.54, 3692.71],
      [2.31599, 0, 0, 1.4446, 5255.91, 3579.3],
    ];
    for (const want of desktop) {
      const near = matrices.some((m) => m.every((v, i) => Math.abs(v - want[i]) <= 1e-4 * Math.max(1, Math.abs(want[i]))));
      expect(near, `matrix(${want.join(',')})`).toBe(true);
    }
    await context.close();
  });

  // Item L4t3: the rest of L4t2's. An empty text and one of a space (a line of no width in QFont(): 12 px Segoe UI on
  // the Windows desktop, its ascent and descent rounded), a textArea's empty last paragraph and an empty textArea, an
  // <image> without a size and a nested <svg> (no node for Qt: the browser does not draw it either), stretched; and an
  // image only in a part not open, read when the part opens. The matrices are the desktop's (MuseScore4.exe -r 120 -o).
  test('SVG images without a viewBox: empty lines, what Qt makes no node of, and an image only in a part', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const exportSvg = async () => {
      await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Exportar' });
      await dialog.getByLabel('Formato:').selectOption('svg');
      return (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    };
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/svg-bounds-rest.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const svg = await exportSvg();
    const matrices = [...svg.matchAll(/class="Image"[^>]*?transform="matrix\(([^)]*)\)"/g)].map((m) => m[1].split(',').map(Number));
    const desktop = [
      [16.5354, 0, 0, 9.35968, 3271.65, 1646.19],
      [16.5354, 0, 0, 9.35968, 4181.1, 1646.19],
      [11.9443, 0, 0, 7.21055, 5255.91, 2344.91],
      [82.6772, 0, 0, 49.6063, 2031.5, -366.142],
      [82.6772, 0, 0, 49.6063, 2940.94, -366.142],
      [16.5354, 0, 0, 9.92126, 1452.76, 3420.47],
    ];
    for (const want of desktop) {
      const near = matrices.some((m) => m.every((v, i) => Math.abs(v - want[i]) <= 1e-4 * Math.max(1, Math.abs(want[i]))));
      expect(near, `matrix(${want.join(',')})`).toBe(true);
    }
    // the nested svg's red square is drawn nowhere
    expect(svg).not.toContain('#c03030');
    // Item L4t5: a text without a font-family, measured in the bounds painter's Segoe UI (Selawik here), and item L4t6:
    // drawn in the painter's font, the score's last (the instrument name's Edwin at 10 points, which the SVG's 1200 dpi
    // keeps). The desktop's paths, its matrix and the start of its d: stretched images 1, 2, 9 (its tspan in FreeSans)
    // and 10, and at their own size images 1, 2, 9 and 10 (the scales of 91 × 53, 21 × 12, 88 × 55 and 137 × 53).
    const paths = [...svg.matchAll(/class="Image"[^>]*?transform="matrix\(([^)]*)\)"[^>]*? d="([^"]{0,40})/g)].map((m) => ({ m: m[1].split(',').map(Number), d: m[2] }));
    for (const [want, d] of [
      [[9.12142, 0, 0, 9.32668, 1618.11, 2516.68], 'M23.3594,-13.875 L23.3594,-4.92188'],
      [[39.1082, 0, 0, 41.5007, 2527.56, 2516.86], 'M5.84375,-3.46875 L5.84375,-1.23438'],
      [[9.41184, 0, 0, 8.99378, 3043.15, 3907.82], 'M9.84375,0.921875 C7.38542,0.921875'],
      [[6.04794, 0, 0, 9.32668, 3437.01, 3794.53], 'M15.125,-29.4375 L13.4375,-29.4375'],
      [[1.00396, 0, 0, 0.996475, 708.661, 4968.2], 'M23.3594,-13.875 L23.3594,-4.92188'],
      [[0.993348, 0, 0, 1.00392, 1452.76, 4934.94], 'M5.84375,-3.46875 L5.84375,-1.23438'],
      [[1.00178, 0, 0, 0.997167, 6661.42, 4968.23], 'M23.3594,-13.875 L23.3594,-4.92188'],
      [[1.00217, 0, 0, 0.996475, 7405.51, 4954.56], 'M15.125,-29.4375 L13.4375,-29.4375'],
    ] as [number[], string][]) {
      const near = paths.some((p) => p.d.startsWith(d) && p.m.every((v, i) => Math.abs(v - want[i]) <= 1e-4 * Math.max(1, Math.abs(want[i]))));
      expect(near, `${d} at matrix(${want.join(',')})`).toBe(true);
    }
    // In a PNG at 120 dpi the painter's font is 100 pixels (its point size times 1200 over the image's 120 dpi): image
    // 2's "Hxgy" far past its box, up to the page's edge, as in the desktop's PNG.
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const pngDialog = page.getByRole('dialog', { name: 'Exportar' });
    await pngDialog.getByLabel('Formato:').selectOption('png');
    await pngDialog.getByLabel('Resolução:').fill('120');
    await pngDialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => pngDialog.getByRole('button', { name: 'Exportar…' }).click());
    const pixels = await page.evaluate(
      async ({ base64, points }) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return points.map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[0]);
      },
      { base64: png.bytes.toString('base64'), points: [[327, 20], [415, 20], [502, 20], [815, 300], [955, 300], [300, 150]] },
    );
    // the H's stems and the space between them, the g and the y near the page's edge, and white before the H
    expect(pixels).toEqual([0, 255, 0, 0, 0, 255]);

    // The image in the part's title frame: before, without a size and not drawn
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/svg-part-image.mscz');
    await expect(page.getByRole('tab', { selected: true })).toHaveText('svg-part-image', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Partes…' }).click();
    await page.getByRole('dialog', { name: 'Partes' }).getByRole('button', { name: 'Abrir todas' }).click();
    await expect(page.getByRole('tab', { selected: true })).toContainText('Piano');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    const part = await exportSvg();
    // the textArea's glyphs, stretched as in the score above (the same file and size: the same width over height,
    // whatever the part's spatium)
    const glyphs = [...part.matchAll(/class="Image"[^>]*?transform="matrix\(([^)]*)\)"/g)].map((m) => m[1].split(',').map(Number));
    expect(glyphs.length).toBeGreaterThan(0);
    for (const m of glyphs) expect(m[0] / m[3]).toBeCloseTo(11.9443 / 7.21055, 3);
    await context.close();
  });

  // Item L4t7: SVG images without a viewBox whose texts have pairs Segoe UI kerns ("AVATAR To We" without a
  // font-family, in regular and bold, at 40 and 9 pixels; Latin-1 and Latin Extended-A pairs; Segoe UI Light and Segoe
  // UI bold by name; a textArea; pairs over a soft hyphen): measured with Selawik and Segoe UI's kerning table, each
  // image's matrix the desktop's (MuseScore4.exe -r 120 -o), stretched to 10 by 6 spatium and at its own size.
  test('SVG images without a viewBox: a text measured with Segoe UI\'s kerning', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const kerning: string[] = [];
    page.on('request', (r) => {
      if (/segoeKerning/.test(r.url())) kerning.push(r.url());
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/svg-kerning.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const matrices = [...svg.matchAll(/class="Image"[^>]*?transform="matrix\(([^)]*)\)"/g)].map((m) => m[1].split(',').map(Number));
    for (const want of [
      [3.45252, 0, 0, 9.32668, 5255.91, 2516.68],
      [0.992745, 0, 0, 1.00392, 6661.42, 4934.94],
      [3.2357, 0, 0, 9.32668, 1618.11, 2516.68],
      [2.97567, 0, 0, 9.32668, 2527.56, 2516.68],
      [1.00165, 0, 0, 0.996475, 5917.32, 4968.2],
      [14.3982, 0, 0, 41.5007, 3437.01, 2516.86],
      [3.44802, 0, 0, 9.32668, 4346.46, 2516.68],
      [5.55404, 0, 0, 9.32668, 6165.35, 2516.68],
      [3.2357, 0, 0, 9.32668, 7074.8, 2389.02],
      [1.00094, 0, 0, 0.996475, 4429.13, 4968.2],
      [6.73284, 0, 0, 9.32668, 1618.11, 3922.19],
      [13.2383, 0, 0, 41.5007, 2527.56, 3922.37],
      [1.0019, 0, 0, 0.996475, 708.661, 4968.2],
      [1.00056, 0, 0, 0.996475, 1452.76, 4968.2],
      [1.00091, 0, 0, 0.996475, 2940.94, 4968.2],
      [0.992653, 0, 0, 1.00392, 2196.85, 4934.94],
      [1.0019, 0, 0, 0.996475, 5173.23, 4954.56],
      [0.998043, 0, 0, 0.996475, 3685.04, 4968.2],
    ]) {
      const near = matrices.some((m) => m.every((v, i) => Math.abs(v - want[i]) <= 1e-4 * Math.max(1, Math.abs(want[i]))));
      expect(near, `matrix(${want.join(',')})`).toBe(true);
    }
    // the table, downloaded only for a text in Segoe UI
    expect(kerning.length).toBeGreaterThan(0);
    await context.close();
  });

  // Item L2k2: a score's texts in Segoe UI (title, bold subtitle, composer, instrument names, staff texts in regular,
  // bold and Segoe UI Light, lyrics) with Segoe UI's kerning pairs: the engine measures them and the page draws them
  // with the table next to Selawik's files, downloaded with them. Against the desktop's SVG (MuseScore4.exe -r 120 -o):
  // the systems start where its do (without the kerning, 41 and 26 pixels further), and the notes follow. Item L2k3:
  // with Segoe UI's ink from the same table (the instrument names end in Segoe UI's "R" and "o", 3 and 1 pixels wider
  // than Selawik's), to the hundredth.
  test("a score's texts in Segoe UI, with Segoe UI's kerning", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const files: string[] = [];
    page.on('request', (r) => {
      if (/segoe/i.test(r.url())) files.push(r.url().split('/').pop()!.split('?')[0]);
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-kerning.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const staves = [...new Set([...svg.matchAll(/class="StaffLines"[^>]*points="(-?[\d.]+),/g)].map((m) => Number(m[1])))];
    expect(staves.length).toBe(2);
    expect(Math.abs(staves[0] - 1362.34)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(staves[1] - 1200.34)).toBeLessThanOrEqual(0.01);
    const notes = [...svg.matchAll(/<path class="Note"[^>]*? d="M(-?[\d.]+),/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const app = [2025.62, 2469.13, 2912.64, 3356.15, 3917.89, 4361.4, 4804.91, 5248.42, 5810.15, 6253.66, 6697.17, 7140.68, 7702.42, 8145.93, 8589.44, 9032.95];
    expect(notes.length).toBe(app.length);
    notes.forEach((x, i) => expect(Math.abs(x - app[i]), `note ${i + 1}`).toBeLessThanOrEqual(0.01));
    // the engine's table, with Selawik; not the SVG images' (segoeKerning.ts)
    expect(files).toContain('segoe-kerning.txt');
    expect(files.some((f) => /segoeKerning/.test(f))).toBe(false);
    await context.close();
  });

  // Item L2k4: a score's texts in Segoe UI with characters Segoe UI has and Selawik composes from its base and marks
  // ("ĉ ŝ ǎ ǔ", Vietnamese "ễ ố ồ"), in the instrument names (the systems' indent), lyrics (the notes' spacing), title,
  // subtitle, composer and staff texts: measured as Segoe UI's glyphs (the table's "char" lines) and drawn as Selawik's
  // compositions, and not from another font. Against the desktop's SVG (MuseScore4.exe -r 120 -o): the systems start
  // where its do (before, 62 and 30 pixels further), and the notes follow, to the hundredth; each text one path.
  test("a score's texts in Segoe UI, with the characters Selawik composes", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const files: string[] = [];
    page.on('request', (r) => {
      if (/\/fonts\//.test(r.url())) files.push(r.url().split('/fonts/').pop()!.split('?')[0]);
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-composed.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const staves = [...new Set([...svg.matchAll(/class="StaffLines"[^>]*points="(-?[\d.]+),/g)].map((m) => Number(m[1])))];
    expect(staves.length).toBe(2);
    expect(Math.abs(staves[0] - 1279.34)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(staves[1] - 944.338)).toBeLessThanOrEqual(0.01);
    const notes = [...svg.matchAll(/<path class="Note"[^>]*? d="M(-?[\d.]+),/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const app = [1942.62, 2391.32, 2840.01, 3288.71, 3855.64, 4304.33, 4753.03, 5201.73, 5768.65, 6217.35, 6666.05, 7114.75, 7681.67, 8130.37, 8579.07, 9027.76];
    expect(notes.length).toBe(app.length);
    notes.forEach((x, i) => expect(Math.abs(x - app[i]), `note ${i + 1}`).toBeLessThanOrEqual(0.01));
    // each text one path, as the desktop's: no piece from another font for these characters (before, 23 paths for the
    // 3 texts of the title frame, 22 for the 5 staff texts)
    const paths = (cls: string) => svg.split(`<path class="${cls}"`).length - 1;
    expect([paths('Text'), paths('InstrumentName'), paths('Lyrics'), paths('StaffText')]).toEqual([3, 2, 16, 5]);
    // Item L2k7: the accents of Selawik's compositions where Segoe UI has them: the top of the title, the subtitle
    // ("Ố": the acute on the circumflex's right) and the composer (Vietnamese "ố", "ễ") within 6 units of the app's
    // (before, 5, 56 and 29 higher)
    const tops = [...svg.matchAll(/<path class="Text"[^>]*? d="([^"]+)"/g)].map((m) => Math.min(...[...m[1].matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((p) => Number(p[1]))));
    [709.2, 1181.5, 1351.6].forEach((y, i) => expect(Math.abs(tops[i] - y), `text ${i + 1}`).toBeLessThanOrEqual(6));
    expect([...new Set(files.filter((f) => /^selawik\//.test(f)))].sort()).toEqual(['selawik/segoe-kerning.txt', 'selawik/selawk.ttf', 'selawik/selawkb.ttf', 'selawik/selawkl.ttf']);
    // Item L2k10: printing draws the same parts where the page does: each such character laid out by the browser
    // without ink (it stays in the printed text), its parts in a path after the text; the tops of the title frame's
    // texts' moved accents within 6 units of the app's tops, as in the export (before, the browser composed them in Selawik)
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() =>
      [...document.querySelectorAll('#print-root text')].map((t) => {
        const path = t.nextElementSibling;
        const hidden = [...t.querySelectorAll('tspan[fill-opacity="0"]')].map((s) => s.textContent).join('');
        if (!(path instanceof SVGPathElement)) return { text: t.textContent, hidden, top: NaN };
        const m = path.transform.baseVal.consolidate()!.matrix;
        return { text: t.textContent, hidden, top: ((m.d * path.getBBox().y + m.f) * 1200) / 360 };
      }),
    );
    await page.emulateMedia({ media: null });
    const frame = ['Ĉiu ŝatas', 'ĈŜ ', 'Nguyễn'].map((start) => printed.find((t) => t.text?.startsWith(start))!);
    expect(frame.map((t) => t.text)).toEqual(['Ĉiu ŝatas ǎ ǔ AVĈ', 'ĈŜ ǍǓ ȫ Ố Tǎ', 'Nguyễn Hồ Tiếng ỗ ỹ']);
    expect(frame.map((t) => t.hidden)).toEqual(['ĈǎĈ', 'ĈŜǍǓȫỐǎ', 'ễồếỗỹ']);
    [709.2, 1181.5, 1351.6].forEach((y, i) => expect(Math.abs(frame[i].top - y), `printed text ${i + 1}`).toBeLessThanOrEqual(6));
    await context.close();
  });

  // Item L2k5: a score's texts in Segoe UI with characters Segoe UI has and Selawik has not nor composes ("ĸ ŉ ơ ư ǝ ſ",
  // Vietnamese "ạ ả ợ"), next to ones it has and composes, kerned in bold and light ("ĸe", "ſt"): measured as Segoe
  // UI's glyphs (the table's "other" lines) and drawn in the font the web prototype takes them from (DejaVu Sans, and
  // FreeSerif for "ỽ"), at those advances. Against the desktop's SVG (MuseScore4.exe -r 120 -o): the systems start
  // where its do (before, 65 and 24 pixels further), and the notes follow, to the hundredth; each text one path.
  test("a score's texts in Segoe UI, with the characters Selawik has not nor composes", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const files: string[] = [];
    page.on('request', (r) => {
      if (/\/fonts\//.test(r.url())) files.push(r.url().split('/fonts/').pop()!.split('?')[0]);
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-other.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const staves = [...new Set([...svg.matchAll(/class="StaffLines"[^>]*points="(-?[\d.]+),/g)].map((m) => Number(m[1])))];
    expect(staves.length).toBe(2);
    expect(Math.abs(staves[0] - 1344.34)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(staves[1] - 924.338)).toBeLessThanOrEqual(0.01);
    const notes = [...svg.matchAll(/<path class="Note"[^>]*? d="M(-?[\d.]+),/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const app = [2007.62, 2452.25, 2896.89, 3341.52, 3904.39, 4349.02, 4793.66, 5238.29, 5801.15, 6245.79, 6690.42, 7135.06, 7697.92, 8142.56, 8587.19, 9031.82];
    expect(notes.length).toBe(app.length);
    notes.forEach((x, i) => expect(Math.abs(x - app[i]), `note ${i + 1}`).toBeLessThanOrEqual(0.01));
    // each text one path, as the desktop's (before, 29 paths for the 3 texts of the title frame, 37 for the 5 staff texts)
    const paths = (cls: string) => svg.split(`<path class="${cls}"`).length - 1;
    expect([paths('Text'), paths('InstrumentName'), paths('Lyrics'), paths('StaffText')]).toEqual([3, 2, 16, 5]);
    expect(files).toContain('dejavu/DejaVuSans.ttf');
    // Item L2k9: "ạ ợ ơ ư" drawn as Selawik's parts where Segoe UI has the ink: the title's bottom (the dot below, as
    // Selawik's full stop) and the subtitle's top (the horn of "Ư" in bold) where the app's are, to 2 units (1/1200
    // inch; before, 11 and 15), the boxes of the paths' points as the app's
    const box = (d: string) => {
      const n = d.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
      const ys = n.filter((_, i) => i % 2 === 1);
      return [Math.min(...ys), Math.max(...ys)];
    };
    const texts = [...svg.matchAll(/<path class="Text"[^>]*? d="([^"]*)"/g)].map((m) => box(m[1]));
    expect(Math.abs(texts[0][1] - 1051.9)).toBeLessThanOrEqual(2);
    expect(Math.abs(texts[1][0] - 1181.3)).toBeLessThanOrEqual(2);
    // Item L2k14: "ả" too, as Selawik's "a" and DejaVu Sans's hook above where Segoe UI has them: printing lays it out
    // without ink with the others drawn as parts, which the page draws once it has DejaVu Sans's outline of the hook
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('#print-root text')].map((t) => [t.textContent, [...t.querySelectorAll('tspan[fill-opacity="0"]')].map((s) => s.textContent).join('')]),
    );
    // (item L2k17: and "ǝ", Selawik's "e" turned)
    expect(hidden.find(([text]) => text?.startsWith('Ơn ưa'))?.[1]).toBe('Ơưǝĸạảợư');
    expect(hidden.find(([text]) => text === 'ǝu')?.[1]).toBe('ǝ');
    expect(hidden.find(([text]) => text === 'ảạ')?.[1]).toBe('ảạ');
    // Item L2k15: and "ƀ", as Selawik's "b" and the hyphen where Segoe UI has its stroke
    expect(hidden.find(([text]) => text === 'Ơƀ')?.[1]).toBe('Ơƀ');
    // Item L2k18: and "ĸ ſ ẞ ỽ", one glyph of Inter or Noto Sans where Segoe UI has its ink ("ỽ" in bold, before the
    // .notdef), those files cut and downloaded for this score only (item L2k20: Fira Sans's for "ẞ" and, in bold and light,
    // "ĸ", some scaled to Segoe UI's box; none of Noto Sans now)
    expect(hidden.find(([text]) => text?.startsWith('Ưu '))?.[1]).toBe('Ưỽĸſ');
    expect(files.filter((file) => file.startsWith('segoe-parts/')).sort()).toEqual([
      'segoe-parts/FiraSans-Bold.ttf',
      'segoe-parts/FiraSans-Light.ttf',
      'segoe-parts/FiraSans-Regular.ttf',
      'segoe-parts/Inter-Bold.ttf',
      'segoe-parts/Inter-Light.ttf',
      'segoe-parts/Inter-Regular.ttf',
    ]);
    await context.close();
  });

  // Item L2k6: a score's texts in Segoe UI with the 3 characters Selawik has with another advance than Segoe UI's ("ľ"
  // in the regular, "ö" and "ď" in the bold, kerned in bold: "Tö", "Yď", "öf"): measured as Segoe UI's glyphs (the
  // table's "char" lines) and drawn as Selawik's glyphs at those advances. Against the desktop's SVG (MuseScore4.exe -r
  // 120 -o): the systems start where its do (before, 13 and 26 units further), and the notes follow, to the hundredth.
  test("a score's texts in Segoe UI, with the characters Selawik has with another advance", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-advance.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const staves = [...new Set([...svg.matchAll(/class="StaffLines"[^>]*points="(-?[\d.]+),/g)].map((m) => Number(m[1])))];
    expect(staves.length).toBe(2);
    expect(Math.abs(staves[0] - 1330.34)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(staves[1] - 908.338)).toBeLessThanOrEqual(0.01);
    const notes = [...svg.matchAll(/<path class="Note"[^>]*? d="M(-?[\d.]+),/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const app = [1993.62, 2439.13, 2884.64, 3330.15, 3893.89, 4339.4, 4784.91, 5230.42, 5794.15, 6239.66, 6685.17, 7130.68, 7694.42, 8139.93, 8585.44, 9030.95];
    expect(notes.length).toBe(app.length);
    notes.forEach((x, i) => expect(Math.abs(x - app[i]), `note ${i + 1}`).toBeLessThanOrEqual(0.01));
    const paths = (cls: string) => svg.split(`<path class="${cls}"`).length - 1;
    expect([paths('Text'), paths('InstrumentName'), paths('Lyrics'), paths('StaffText')]).toEqual([3, 2, 16, 5]);
    await context.close();
  });

  // Item L2k8: a score's texts in Segoe UI with characters Segoe UI has and Selawik has not outside Latin (Greek,
  // Cyrillic, Armenian, Georgian, IPA, signs, arrows, "ﬁ"), kerned in bold and light ("ΤΑ", "Го", "*Α", "«Т", "’ѕ",
  // "Tﬀ"): measured as Segoe UI's glyphs (the table's "other" lines) and drawn in the font the web prototype takes them
  // from. Against the desktop's SVG (MuseScore4.exe -r 120 -o): the systems start where its do (before, 129 and 40
  // units further), and the notes follow, to the hundredth; each script item one path, as the desktop's.
  test("a score's texts in Segoe UI, with Greek, Cyrillic and signs Selawik has not", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-scripts.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const staves = [...new Set([...svg.matchAll(/class="StaffLines"[^>]*points="(-?[\d.]+),/g)].map((m) => Number(m[1])))];
    expect(staves.length).toBe(2);
    expect(Math.abs(staves[0] - 1566.34)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(staves[1] - 1021.34)).toBeLessThanOrEqual(0.01);
    const notes = [...svg.matchAll(/<path class="Note"[^>]*? d="M(-?[\d.]+),/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    const app = [2229.62, 2660.38, 3091.14, 3521.9, 4070.89, 4501.65, 4932.41, 5363.17, 5912.15, 6342.91, 6773.67, 7204.43, 7753.42, 8184.18, 8614.94, 9045.7];
    expect(notes.length).toBe(app.length);
    notes.forEach((x, i) => expect(Math.abs(x - app[i]), `note ${i + 1}`).toBeLessThanOrEqual(0.01));
    const paths = (cls: string) => svg.split(`<path class="${cls}"`).length - 1;
    expect([paths('Text'), paths('InstrumentName'), paths('Lyrics'), paths('StaffText')]).toEqual([9, 3, 17, 17]);
    await context.close();
  });

  // Item L2k25: "♯" in a Latin text in Segoe UI ("Fá♯ menor"), which the engine takes from Bravura (and "ﬅ" from Bravura
  // Text): drawn with DejaVu Sans's glyph where Segoe UI has its ink, from DejaVu Sans cut to those glyphs, downloaded
  // for such a text without the whole file. Against the desktop's SVG (segoe-sharp-desktop.svg, MuseScore4.exe -r 120
  // -o): the title's "♯" (its two contours) with its ink's centre where the app's is, to 3 units (1/1200 inch; the
  // export took DejaVu Sans's glyph before too, from the whole file). The screen and printing draw it so (before,
  // Bravura's): printing lays it out without ink, as the other characters drawn as parts.
  test("a score's Latin texts in Segoe UI with \"♯\"", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const files: string[] = [];
    page.on('request', (r) => {
      if (/\/fonts\//.test(r.url())) files.push(r.url().split('/fonts/').pop()!.split('?')[0]);
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-sharp.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    const sharp = (text: string) => {
      const d = text.match(/<path class="Text"[^>]*? d="([^"]*)"/)![1];
      // the title's contours: "F", "á" (three), then "♯" (two)
      const n = d.split('M').slice(5, 7).join(' ').match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const centre = (b: number[]) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const app = centre(sharp(readFileSync('tests/fixtures/canvas/segoe-sharp-desktop.svg', 'utf8')));
    centre(sharp(svg)).forEach((v, i) => expect(Math.abs(v - app[i]), `${i ? 'y' : 'x'}`).toBeLessThanOrEqual(3));
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('#print-root text')].map((t) => [t.textContent, [...t.querySelectorAll('tspan[fill-opacity="0"]')].map((s) => s.textContent).join('')]),
    );
    expect(hidden.find(([text]) => text === 'Fá♯ menor')?.[1]).toBe('♯');
    expect(hidden.find(([text]) => text === 'ﬅo')?.[1]).toBe('ﬅ');
    expect(files).toContain('segoe-parts/DejaVuSans.ttf');
    expect(files).not.toContain('dejavu/DejaVuSans.ttf');
    await context.close();
  });

  // Item L2k26: signs the engine takes from Campania or Bravura in a Latin text ("H₂O", "⅛"), IPA, Armenian and Georgian
  // in Segoe UI, regular, bold and light: drawn with a glyph of the weight (DejaVu Sans's, from its cut file for those
  // signs; Noto Sans Armenian's and Noto Sans Georgian's) where Segoe UI has its ink. Against the desktop's SVG
  // (segoe-signs-desktop.svg, MuseScore4.exe -r 120 -o): the title's "₂" with its ink's centre where the app's is, to
  // 4 units (1/1200 inch; before, Campania's at 27 in y). Printing lays those characters out without ink.
  test("a score's texts in Segoe UI with signs, IPA, Armenian and Georgian", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const files: string[] = [];
    page.on('request', (r) => {
      if (/\/fonts\//.test(r.url())) files.push(r.url().split('/fonts/').pop()!.split('?')[0]);
    });
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-signs.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8');
    // the title's contours: "H", then "₂"
    const sub = (text: string) => {
      const d = text.match(/<path class="Text"[^>]*? d="([^"]*)"/)![1];
      const n = d.split('M')[2].match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    };
    const app = sub(readFileSync('tests/fixtures/canvas/segoe-signs-desktop.svg', 'utf8'));
    sub(svg).forEach((v, i) => expect(Math.abs(v - app[i]), `${i ? 'y' : 'x'}`).toBeLessThanOrEqual(4));
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('#print-root text')].map((t) => [t.textContent, [...t.querySelectorAll('tspan[fill-opacity="0"]')].map((s) => s.textContent).join('')]),
    );
    expect(hidden.find(([text]) => text === 'H₂O e x⁴ ⅛ nota')?.[1]).toBe('₂⁴⅛');
    expect(hidden.find(([text]) => text?.startsWith('Ա Բ'))?.[1]).toBe('ԱԲաბაʃɐʔ');
    expect(files).toContain('segoe-parts/DejaVuSans.ttf');
    for (const weight of ['Regular', 'Bold', 'Light']) {
      expect(files).toContain(`segoe-parts/NotoSansArmenian-${weight}.ttf`);
      expect(files).toContain(`segoe-parts/NotoSansGeorgian-${weight}.ttf`);
    }
    await context.close();
  });

  // Item L2k34: printing lays out the characters without ink (drawn as parts after the text) at the desktop PDF's
  // advances, in Qt's whole pixels: the light "ზ ჯ ᵺ … ⴏ ⴕ" of segoe-rest each at a whole number of units, and the
  // spaces between them moved where the app's are (pdftotext read the line as one word where the app's has spaces).
  test("printing a score's texts in Segoe UI: the characters without ink at the desktop PDF's advances", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/segoe-rest.mscz');
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    const line = await page.evaluate(() => {
      const text = [...document.querySelectorAll('#print-root text')].find((t) => t.textContent?.startsWith('ზ ჯ ᵺ'))!;
      return {
        lengths: [...text.querySelectorAll('tspan[textLength]')].map((s) => Number(s.getAttribute('textLength'))),
        moved: [...text.querySelectorAll('tspan[dx]')].length,
      };
    });
    expect(line.lengths).toHaveLength(12);
    for (const length of line.lengths) expect(Number.isInteger(length), `${length}`).toBe(true);
    expect(line.moved).toBeGreaterThan(0);
    await context.close();
  });

  // Item L4u: gradients, a style sheet and clip paths as the desktop app exports them (MuseScore4.exe -r 120 -o): in
  // the SVG the shapes with the style sheet's colours, a gradient as black and the clipped shapes whole; in the PDF a
  // gradient as a shading pattern. Item L4v: the text in Edwin and Arial (Liberation Sans) as outlines (SVG) and in its
  // fonts (PDF); with a font the app leve has not got (Comic Sans MS), the image stays the file (SVG) and pixels (PDF).
  test('SVG images with gradients, a style sheet, clip paths and text: exported as the desktop exports them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_FEATURES);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8');
    const lines = svg.split('\n').filter((line) => /^<(path|image) class="Image"/.test(line));
    expect(lines.filter((line) => line.startsWith('<path'))).toHaveLength(24);
    expect(lines.filter((line) => line.startsWith('<image'))).toHaveLength(0);
    // The text's ranges where the desktop puts them ("Allegro" in Edwin at x 10, y 40 of the fourth image).
    expect(lines.filter((line) => line.includes('matrix(6.61417,0,0,6.61417,5239.37,2378.74)') && line.includes(' fill="#1f4fd1" '))).toHaveLength(1);
    // The desktop's: a gradient is black (no fill), its stroke black; the style sheet's colours; the clipped square whole.
    expect(lines).toContain('<path class="Image" transform="matrix(6.61417,0,0,6.61417,708.661,2114.17)" fill-rule="evenodd" d="M5,5 L65,5 L65,45 L5,45 L5,5 "/>');
    // The style sheet's two, and the text "mf dolce".
    expect(lines.filter((line) => line.includes(' fill="#ff8a1f" '))).toHaveLength(3);
    expect(lines).toContain('<path class="Image" fill="#1f4fd1" transform="matrix(6.61417,0,0,6.61417,3685.04,2114.17)" fill-rule="evenodd" d="M0,0 L100,0 L100,100 L0,100 L0,0 "/>');

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(pdf.match(/\/PatternType 2/g)).toHaveLength(7);
    expect(pdf.match(/\/ShadingType 3/g)).toHaveLength(3);
    // No pixels: the text in its fonts.
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toMatch(/\/BaseFont\/[A-Z]{6}\+LiberationSans-Bold\//);
    await context.close();
  });

  test('SVG images with text: Times New Roman as Liberation Serif, an unknown font left to the pixels', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXT);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const textSvg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    expect(textSvg.filter((line) => line.startsWith('<path class="Image"'))).toHaveLength(13);
    expect(textSvg.filter((line) => line.startsWith('<image class="Image"'))).toHaveLength(1);
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const textPdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(textPdf.match(/\/Subtype\/Image/g)).toHaveLength(2);
    expect(textPdf).toMatch(/\/BaseFont\/[A-Z]{6}\+LiberationSerif-BoldItalic\//);
    // Item L4z5: the <text>s on screen and in the PNG as paths in the app's fonts. "Tempo Irit." of the second image,
    // its tspan on the same line: the browser put "rit." on a line of its own, below "Fine al Coda" (26 pixels there,
    // and 90 against the desktop's 133 where the whole line is; with min channel under 200).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const [line, alone] = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      const count = (x0: number, x1: number, y0: number, y1: number) => {
        let n = 0;
        for (let y = y0; y <= y1; y += 1)
          for (let x = x0; x <= x1; x += 1) {
            const p = (y * image.width + x) * 4;
            if (Math.min(data[p], data[p + 1], data[p + 2]) < 200) n += 1;
          }
        return n;
      };
      return [count(222, 275, 260, 276), count(300, 345, 262, 276)];
    }, png.bytes.toString('base64'));
    expect(alone).toBe(0);
    expect(line).toBeGreaterThan(133 * 0.75);
    expect(line).toBeLessThan(133 * 1.25);
    await context.close();
  });

  // Item L4x: a tspan in a tspan, the font shorthand (not read) and a bold and an italic the font has not, imitated as
  // the desktop's FreeType engine and PDF do. Item L4y: the textArea too.
  test('SVG images with text: nested tspans, the font shorthand and imitated bold and italic, as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXT_STYLES);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    expect(svg.filter((line) => line.startsWith('<path class="Image"'))).toHaveLength(25);
    expect(svg.filter((line) => line.startsWith('<image class="Image"'))).toHaveLength(0);
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toMatch(/\/BaseFont\/[A-Z]{6}\+FreeSans\//);
    expect(pdf).toMatch(/\/BaseFont\/[A-Z]{6}\+MuseJazzText\//);
    await context.close();
  });

  // Item L2u2: Qt measures a text of two scripts ("Ωmega": Greek, then Latin) in its script items, each by itself, and
  // joins their boxes (QTextEngine::tightBoundingBox: the higher of the two, not down to the lower bottom), and draws
  // each item by itself (no kerning across). The frames and the glyphs as the desktop's SVG (MuseScore4.exe -o).
  test('a text of two scripts measured and drawn in its script items, as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(MIXED_SCRIPTS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8').split('\n');
    // Each staff text's frame (left, top, right, bottom) and how many paths its glyphs are in (one per script item),
    // in the order drawn.
    const frames: [string, number][] = [];
    for (const line of svg.filter((l) => l.startsWith('<path class="StaffText"'))) {
      const frame = /fill="none".* d="M([-\d.]+),([-\d.]+) L([-\d.]+),[-\d.]+ L[-\d.]+,([-\d.]+)/.exec(line);
      if (frame) frames.push([frame.slice(1).join(' '), 0]);
      else frames[frames.length - 1][1] += 1;
    }
    // The desktop's, the texts in Edwin alone (the last two have a character Edwin has not got, which the desktop
    // takes from Windows's fonts): "Ωmega" first, 582.33 by 165.34 (it was 584.33 by 199.33 here, down to the "g"),
    // and "ΓAΤo", 457.34 wide in four items (434.34 here before: the kerning of ΓA, AΤ and Τo).
    expect(frames.slice(0, 14)).toEqual([
      ['1655.87 951.334 2238.2 1116.67', 2], ['5669.27 929.321 6352.6 1128.65', 2], ['1059.65 2454.05 1668.99 2618.38', 2],
      ['5371.16 2434.03 6502.49 2630.37', 2], ['1059.65 3935.75 2065.99 4132.08', 2], ['1059.65 8460.9 1516.99 8625.24', 4],
      ['1059.65 9961.62 1623.99 10127', 2], ['5371.16 8459.9 6014.49 8625.24', 2], ['5371.16 6961.19 5719.49 7123.52', 3],
      ['1059.65 5437.46 1928.99 5633.8', 1], ['5371.16 3945.76 6561.49 4123.1', 2], ['5371.16 5456.48 6278.49 5624.81', 2],
      ['5371.16 9953.6 6747.49 10138.9', 2], ['1059.65 6961.19 1684.99 7123.52', 2],
    ]);
    await context.close();
  });

  // Item L2u3: Qt also starts an item where the bidi level changes ("שלום 123" is "שלום " at level 1 and "123" at level
  // 2) and at an emoji sequence, measures each by itself and draws them in the visual order (QTextEngine::bidiReorder),
  // the glyphs of an item right to left in the text's order. The frames and the glyphs as the desktop's SVG.
  test('a text right to left with numbers and Latin measured and drawn in its bidi items, as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(BIDI_ITEMS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => dialog.getByRole('button', { name: 'Exportar…' }).click())).bytes.toString('utf8').split('\n');
    // Each staff text's frame (left, top, right, bottom), its glyph paths (one per item), in the order drawn
    const frames: [string, string[]][] = [];
    for (const line of svg.filter((l) => l.startsWith('<path class="StaffText"'))) {
      const frame = /fill="none".* d="M([-\d.]+),([-\d.]+) L([-\d.]+),[-\d.]+ L[-\d.]+,([-\d.]+)/.exec(line);
      if (frame) frames.push([frame.slice(1).join(' '), []]);
      else frames[frames.length - 1][1].push(line);
    }
    // The desktop's, but for the three texts with an emoji sequence (the 6th, 8th and 13th drawn), which it draws with
    // Windows's color emoji font. "שלום 123": 634.33 wide in two items (648.33 in one here before).
    const desktop: [string, number][] = [
      ['1655.87 938.334 2290.2 1116.67', 2], ['5669.27 938.334 6693.6 1116.67', 3], ['1059.65 2422.03 1645.99 2630.37', 2],
      ['5371.16 2421.03 6280.49 2630.37', 3], ['1059.65 3941.76 1952.99 4120.1', 3], ['1059.65 9967.62 1730.99 10130', 1],
      ['5371.16 6967.19 5718.49 7125.52', 1], ['1059.65 5425.46 1531.99 5633.8', 1], ['5371.16 3941.76 6371.49 4120.1', 3],
      ['5371.16 5425.46 6234.49 5633.8', 4], ['1059.65 6944.18 1852.99 7135.51', 1], ['1828.87 11198.4 2646.2 11400.7', 1],
      ['1059.65 11450.3 2223.99 11628.7', 4],
    ];
    expect(frames.filter((_, i) => ![5, 7, 12].includes(i)).map(([f, glyphs]) => [f, glyphs.length])).toEqual(desktop);
    // "123" drawn on the left of "שלום ", whose glyphs start with the first letter's, on the right
    expect(frames[0][1][0]).toContain(' d="M1703.09,996.969 ');
    expect(frames[0][1][1]).toContain(' d="M2209.38,1010.83 ');
    // Item L2u4: on the screen, "☀️" and "1️⃣" (with U+FE0F) in FreeSerif, as the SVG, and not from the browser's
    // emoji font, wider than the engine measures: each text's ink ends where the SVG's does, at its frame.
    const ends = await page.evaluate(
      async ([svgText, boxes]) => {
        const canvas = document.querySelector<HTMLCanvasElement>('canvas.page[data-index="0"]')!;
        const { width: w, height: h } = canvas;
        const image = new Image();
        image.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
        await image.decode();
        const ctx = new OffscreenCanvas(w, h).getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(image, 0, 0, w, h);
        const k = w / 10200;
        const lastInk = (data: Uint8ClampedArray, bw: number, bh: number) => {
          for (let x = bw - 1; x >= 0; x -= 1) for (let y = 0; y < bh; y += 1) if (data[(y * bw + x) * 4] < 160) return x;
          return -1;
        };
        return boxes.map(([l, t, r, b]) => {
          const [x0, y0, x1, y1] = [Math.floor(l * k), Math.ceil(t * k) + 2, Math.ceil(r * k) + 30, Math.floor(b * k) - 2];
          const at = (c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => x0 + lastInk(c.getImageData(x0, y0, x1 - x0, y1 - y0).data, x1 - x0, y1 - y0);
          return { screen: at(canvas.getContext('2d')!), svg: at(ctx), frame: Math.round(r * k) };
        });
      },
      [svg.join('\n'), [7, 12].map((i) => frames[i][0].split(' ').map(Number))] as const,
    );
    for (const end of ends) {
      expect(Math.abs(end.screen - end.svg)).toBeLessThanOrEqual(1);
      expect(Math.abs(end.screen - end.frame)).toBeLessThanOrEqual(1);
    }
    await context.close();
  });

  // Item L4y: textAreas (a word wider than the line, spaces kept, tbreaks, text-anchor, a cut at the bottom, lines Qt
  // draws one over the other) laid out as the desktop's QTextLayout: in the SVG and the PDF where the desktop puts each
  // line (MuseScore4.exe -r 120 -o), and on the screen and in the PNG, where the browser would draw nothing.
  test('SVG images with textAreas: lines broken and placed as the desktop, on the screen and in the exports', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXTAREA);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    // SVG: a path per line and format range, at the desktop's places (its numbers to the last digit but one).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    const paths = svg.filter((line) => line.startsWith('<path class="Image"'));
    expect(paths).toHaveLength(40);
    expect(svg.filter((line) => line.startsWith('<image class="Image"'))).toHaveLength(0);
    const places = paths.map((line) => /matrix\(([^)]*)\)/.exec(line)![1].split(',').map(Number).slice(4));
    // "Super", "califr", "agilis", "tic" and "and a" (Edwin, 14), 1.1 lines apart; "big red" after a tbreak, aligned to
    // the end; the last line of the cut area; Liberation Sans for Arial; the rotated one.
    const desktop = [[741.732, 2215.45], [741.732, 2317.25], [741.732, 2419.15], [741.732, 2520.94], [741.732, 2622.84], [2507.51, 2391.86], [3718.11, 2323.04], [4379.53, 2466.89], [5210.91, 2530.66]];
    for (const [x, y] of desktop) expect(places.some(([px, py]) => Math.abs(px - x) < 0.02 && Math.abs(py - y) < 0.02), `${x}, ${y}`).toBe(true);
    // The three letters of "WMW" one over the other, where its first line is (Qt's clip is empty there).
    expect(places.filter(([px, py]) => Math.abs(px - 5966.93) < 0.02 && Math.abs(py - 2253.07) < 0.02)).toHaveLength(3);

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toMatch(/\/BaseFont\/[A-Z]{6}\+FreeSerif\//);

    // PNG at 120 dpi (drawn as the screen draws): each image's dark pixels near the desktop's (216, 415, 398 and 453;
    // the browser's antialiasing is not Qt's), and not the nothing a browser draws for a textArea.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const dark = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      return [0, 1, 2, 3].map((k) => {
        const x0 = Math.floor((708.66 + k * 1488.19) / 10) - 4;
        let n = 0;
        for (let y = 207; y <= 283; y += 1)
          for (let x = x0; x <= x0 + 140; x += 1) {
            const p = (y * image.width + x) * 4;
            if (Math.min(data[p], data[p + 1], data[p + 2]) < 128) n += 1;
          }
        return n;
      });
    }, png.bytes.toString('base64'));
    [216, 415, 398, 453].forEach((desktop, i) => {
      expect(dark[i], `image ${i}`).toBeGreaterThan(desktop * 0.6);
      expect(dark[i], `image ${i}`).toBeLessThan(desktop * 1.6);
    });
    await context.close();
  });

  // Item L4z: the breaks QUnicodeTools allows without a space (after a hyphen or a slash, not inside "x-1", "50%" or
  // "$40"), a textArea in <defs> drawn by <use>, and one in a file svgImage.ts does not read (a pattern), whose <image>
  // in the SVG gets it as paths. Places and dark pixels from the desktop's exports (MuseScore4.exe -r 120 -o).
  test('SVG images with textAreas: the breaks without spaces, <use> of a textArea, and the <image> of the SVG', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXTAREA_BREAKS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    const paths = svg.filter((line) => line.startsWith('<path class="Image"'));
    // The desktop's 31 (item L4w: the file with a pattern read, its group with an opacity an image).
    expect(paths).toHaveLength(31);
    const places = paths.map((line) => /matrix\(([^)]*)\)/.exec(line)![1].split(',').map(Number).slice(4));
    // The six lines of the first textArea (FreeSerif 12: "well-known state-of-", "the-art and/or", …), those of the
    // centred one, and the first line of each <use>.
    const desktop = [[741.732, 2210.7], [741.732, 2297.92], [741.732, 2385.25], [741.732, 2472.58], [741.732, 2647.23], [1231.18, 2205.43], [1172.17, 2285.42], [2229.92, 2200.16], [2659.84, 2200.16], [2990.55, 2180.31]];
    for (const [x, y] of desktop) expect(places.some(([px, py]) => Math.abs(px - x) < 0.02 && Math.abs(py - y) < 0.02), `${x}, ${y}`).toBe(true);
    // Item L4w: the file with a pattern is read (its five lines at the desktop's x 3718.11, the pattern's fill one
    // transparent pixel), and the group with an opacity is an image (a layer), as the desktop's two <image>s.
    for (const y of [2210.7, 2297.92, 2385.25, 2472.58, 2559.91]) expect(places.some(([px, py]) => Math.abs(px - 3718.11) < 0.02 && Math.abs(py - y) < 0.02), `${y}`).toBe(true);
    const images = svg.filter((line) => line.startsWith('<image class="Image"'));
    expect(images).toHaveLength(2);
    expect(images.filter((line) => line.includes(' width="1" height="1" '))).toHaveLength(1);
    expect(images.filter((line) => line.includes(' opacity="0.6" ') && line.includes(' y="2492" ') && line.includes(' height="237" '))).toHaveLength(1);

    // PNG at 120 dpi: the dark pixels of each image near the desktop's (572, 245, 432).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const dark = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      return [0, 1, 2].map((k) => {
        const x0 = Math.floor((708.66 + k * 1488.19) / 10) - 4;
        let n = 0;
        for (let y = 207; y <= 283; y += 1)
          for (let x = x0; x <= x0 + 140; x += 1) {
            const p = (y * image.width + x) * 4;
            if (Math.min(data[p], data[p + 1], data[p + 2]) < 128) n += 1;
          }
        return n;
      });
    }, png.bytes.toString('base64'));
    [572, 245, 432].forEach((desktop, i) => {
      expect(dark[i], `image ${i}`).toBeGreaterThan(desktop * 0.6);
      expect(dark[i], `image ${i}`).toBeLessThan(desktop * 1.6);
    });
    await context.close();
  });

  // Item L4z2: soft hyphens (shown where a line ends at one), line and paragraph separators, Thai, Devanagari,
  // Bengali, Tamil and Sinhala in textAreas (the whole FreeSerif or FreeSans, which their cut copies do not cover),
  // and Devanagari and Thai <text>s. Places and dark pixels from the desktop's exports (MuseScore4.exe -r 120 -o).
  test('SVG images with soft hyphens, separators and Indic and Thai textAreas: exported as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXTAREA_SCRIPTS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    const paths = svg.filter((line) => line.startsWith('<path class="Image"'));
    // The desktop's 60 paths (a path per item of a line: a script or a format range), and no image left in pixels.
    expect(paths).toHaveLength(60);
    expect(svg.filter((line) => line.startsWith('<image class="Image"'))).toHaveLength(0);
    const places = paths.map((line) => /matrix\(([^)]*)\)/.exec(line)![1].split(',').map(Number).slice(4));
    // Each line's start: "αβγ abcd" and its Greek and Latin items, the bold "hyphen-", the Devanagari <text>, "onetwo"
    // (U+2029 joins), Devanagari broken at a soft hyphen, the centred Thai, the line separators, "-" alone (the
    // desktop's own oddity), "w-", "hyphen-" before a tbreak.
    const desktop = [[741.73, 2210.7], [887.55, 2210.7], [1634.65, 2297.92], [1171.65, 2246.46], [2795.43, 2205.43], [3718.11, 2323.04], [4182.45, 2215.97], [4207.04, 2405.09], [5206.3, 2647.23], [6219.4, 2345.67], [6694.49, 2297.92], [6859.84, 2297.92], [7124.41, 2297.92]];
    for (const [x, y] of desktop) expect(places.some(([px, py]) => Math.abs(px - x) < 0.02 && Math.abs(py - y) < 0.02), `${x}, ${y}`).toBe(true);

    // PNG at 120 dpi: the dark pixels of each image near the desktop's.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const dark = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      const count = (x0: number, x1: number, y0: number, y1: number) => {
        let n = 0;
        for (let y = y0; y <= y1; y += 1)
          for (let x = x0; x <= x1; x += 1) {
            const p = (y * image.width + x) * 4;
            if (Math.min(data[p], data[p + 1], data[p + 2]) < 128) n += 1;
          }
        return n;
      };
      const images = [0, 1, 2, 3, 4].map((k) => {
        const x0 = Math.floor((708.66 + k * 1488.19) / 10) - 4;
        return count(x0, x0 + 140, 207, 283);
      });
      // Item L4z3: the Thai <text>'s row, and the Devanagari and Latin one's, of the first image.
      return [...images, count(117, 161, 229, 245), count(117, 161, 246, 260)];
    }, png.bytes.toString('base64'));
    // (before, the browser drew none of the textAreas: a few dozen pixels, the <text>s', in the first image only)
    [486, 260, 372, 226, 203].forEach((desktop, i) => {
      expect(dark[i], `image ${i}`).toBeGreaterThan(desktop * 0.8);
      expect(dark[i], `image ${i}`).toBeLessThan(desktop * 1.25);
    });
    // Item L4z3: the <text>s in the whole FreeSerif and FreeSans, as paths (before, the browser's own fonts: 89 and 42
    // dark pixels against the desktop's 46 and 66).
    expect(dark[5], 'Thai <text>').toBeGreaterThan(46 * 0.8);
    expect(dark[5], 'Thai <text>').toBeLessThan(46 * 1.25);
    expect(dark[6], 'Devanagari <text>').toBeGreaterThan(66 * 0.75);
    expect(dark[6], 'Devanagari <text>').toBeLessThan(66 * 1.25);
    await context.close();
  });

  // Item L4z4: Indic words wider than their textAreas, broken at their syllables as QUnicodeTools' indicAttributes
  // (Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Malayalam, Sinhala; a tspan inside a word, a bold one, a
  // centred one). Before, these images were left in pixels. Places and dark pixels from MuseScore4.exe -r 120 -o.
  test('SVG images with Indic words wider than their textAreas: broken at the syllables, as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_TEXTAREA_INDIC);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    expect(svg.filter((line) => line.startsWith('<image class="Image"'))).toHaveLength(0);
    const places = svg.filter((line) => line.startsWith('<path class="Image"')).map((line) => /matrix\(([^)]*)\)/.exec(line)![1].split(',').map(Number).slice(4));
    // Each path (a line, or an item of one) where the desktop's is: so the same lines.
    const desktop = [[741.73, 2221.24], [741.73, 2323.04], [741.73, 2424.94], [1171.65, 2210.7], [1171.65, 2297.92], [1568.5, 2210.7], [1568.5, 2297.92], [1568.5, 2385.25], [1795.66, 2210.7], [2229.92, 2215.97], [2229.92, 2310.53], [2229.92, 2405.09], [2659.84, 2215.97], [2659.84, 2310.53], [2659.84, 2405.09], [3056.69, 2215.97], [3056.69, 2310.53], [3056.69, 2405.09], [3718.11, 2215.97], [3718.11, 2310.53], [3718.11, 2405.09], [3718.11, 2499.66], [4148.03, 2215.97], [4148.03, 2310.53], [4148.03, 2405.09], [4544.88, 2215.97], [4544.88, 2310.53], [4544.88, 2405.09], [4544.88, 2499.66], [5206.3, 2215.97], [5206.3, 2310.53], [5206.3, 2405.09], [5636.22, 2210.7], [5636.22, 2297.92], [5636.22, 2385.25], [5828.34, 2210.7], [6033.07, 2215.97], [6033.07, 2310.53], [6033.07, 2405.09], [6697.8, 2323.04], [6720.53, 2221.24], [7124.41, 2215.97], [7124.41, 2310.53], [7124.41, 2405.09], [7521.26, 2210.7], [7521.26, 2297.92], [7521.26, 2385.25]];
    expect(places).toHaveLength(desktop.length);
    for (const [x, y] of desktop) expect(places.some(([px, py]) => Math.abs(px - x) < 0.02 && Math.abs(py - y) < 0.02), `${x}, ${y}`).toBe(true);

    // PNG at 120 dpi: the dark pixels of each image near the desktop's (in pixels, the browser drew no textArea).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const dark = await page.evaluate(async (base64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      return [0, 1, 2, 3, 4].map((k) => {
        const x0 = Math.floor((708.66 + k * 1488.19) / 10) - 4;
        let n = 0;
        for (let y = 207; y <= 283; y += 1)
          for (let x = x0; x <= x0 + 140; x += 1) {
            const p = (y * image.width + x) * 4;
            if (Math.min(data[p], data[p + 1], data[p + 2]) < 128) n += 1;
          }
        return n;
      });
    }, png.bytes.toString('base64'));
    [544, 455, 374, 364, 552].forEach((desktop, i) => {
      expect(dark[i], `image ${i}`).toBeGreaterThan(desktop * 0.8);
      expect(dark[i], `image ${i}`).toBeLessThan(desktop * 1.25);
    });
    await context.close();
  });

  // Item L4w: markers (paths under a clip, twice for a path with a fill and a stroke), symbols through <use>, an
  // <image>, masks, filters, groups with an opacity (images at the desktop's 1200 dpi, drawn by the browser) and
  // patterns (in the PDF a tiling of an image, in the SVG one transparent pixel), as the desktop's exports of the same
  // file (MuseScore4.exe -r 120 -o).
  test('SVG images with markers, symbols, images, masks, filters, opacities and patterns: exported as the desktop', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(SVG_EFFECTS);
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('svg');
    const svg = (await downloaded(page, () => go.click())).bytes.toString('utf8').split('\n');
    expect(svg.filter((line) => line.includes('<clipPath'))).toHaveLength(23);
    // The second marker of the first path, at twice the size (the stroke's pass).
    expect(svg.filter((line) => line.startsWith('<path class="Image" fill="#ff0000" transform="matrix(13.2283,0,0,13.2283,1198.11,2206.77)" d="M0,0 L6,3 L0,6 L0,0 " clip-path="url(#'))).toHaveLength(1);
    const images = svg.filter((line) => line.startsWith('<image class="Image"'));
    expect(images).toHaveLength(15);
    // The desktop's rectangles of the masks, the filters and the layers (a layer with markers aside: its bounds are
    // not Qt's), each a PNG.
    for (const rect of ['3718 2147 397 265', '4181 2147 265 265', '4534 2137 286 286', '3669 2438 615 298', '5157 2108 595 476', '5175 2480 513 295', '6139 2121 317 317']) {
      const [x, y, w, h] = rect.split(' ');
      const line = images.find((l) => l.includes(` x="${x}" y="${y}" width="${w}" height="${h}" `));
      expect(line, rect).toContain('xlink:href="data:image/png;base64,');
      const png = Buffer.from(/base64,([^"]*)"/.exec(line!)![1], 'base64');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(w), Number(h)]);
    }
    expect(images.filter((line) => line.includes(' width="1" height="1" '))).toHaveLength(5);

    await button.click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    const pdf = (await downloaded(page, () => go.click())).bytes.toString('latin1');
    // The patterns' tiles: their sizes and matrices are the desktop's.
    const tiles = [...pdf.matchAll(/\/PatternType 1\/PaintType 1\/TilingType 1\/BBox\[0 0 (\d+) (\d+)\][^M]*\/Matrix\[([^\]]*)\]/g)].map((m) => [m[1], m[2], m[3].split(' ').slice(0, 4).join(' ')]);
    expect(tiles).toEqual([
      ['67', '67', '0.059231402 0 0 -0.059231402'],
      ['100', '133', '0.059527559 0 0 -0.059676751'],
      ['125', '125', '0.059666782 -0.021716933 -0.021716933 -0.059666782'],
      ['265', '133', '0.059901946 0 0 -0.059676751'],
      ['34', '34', '0.058360352 0 0 -0.058360352'],
    ]);
    for (const size of ['397/Height 265', '286/Height 286', '615/Height 298', '595/Height 476']) expect(pdf).toContain(`/Width ${size}`);

    // Item L4w2: the PNG (the screen's drawing) as the desktop's PNG of the same file at 120 dpi
    // (svg-effects-desktop.png): per image, the pixels more than 40 of 255 off, with none of the 3 × 3 around within 40
    // (before: 42, 2347, 858, 0 and 973; now 4, 0, 28, 0 and 68).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill('120');
    await dialog.getByLabel('Resolução:').press('Tab');
    const png = await downloaded(page, () => go.click());
    const desktop = readFileSync('tests/fixtures/canvas/svg-effects-desktop.png');
    const off = await page.evaluate(
      async ([a, b]) => {
        const pixels = async (base64: string) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, image.width, image.height);
          ctx.drawImage(image, 0, 0);
          return { w: image.width, data: ctx.getImageData(0, 0, image.width, image.height).data };
        };
        const A = await pixels(a);
        const B = await pixels(b);
        if (A.w !== B.w) return null;
        const diff = (i: number, j: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(A.data[i + k] - B.data[j + k])));
        return [0, 1, 2, 3, 4].map((k) => {
          const x = (708.66 + k * 1488.19) / 10;
          let n = 0;
          for (let py = 207; py <= 283; py += 1)
            for (let px = Math.floor(x) - 4; px <= Math.ceil(x + 132.3) + 4; px += 1) {
              const i = (py * A.w + px) * 4;
              if (diff(i, i) <= 40) continue;
              let near = 255;
              for (let v = py - 1; v <= py + 1; v += 1) for (let u = px - 1; u <= px + 1; u += 1) near = Math.min(near, diff(i, (v * A.w + u) * 4));
              if (near > 40) n += 1;
            }
          return n;
        });
      },
      [desktop.toString('base64'), png.bytes.toString('base64')],
    );
    expect(off).not.toBeNull();
    // Item L4w3: the pattern's tile made at the drawing's resolution, as the desktop (68 with it at 1200 dpi; now 3).
    // Item L4w4: the blur and the shadow drawn in the drawing's pixels as Qt (28 with the browser's filters; now 0).
    [20, 20, 5, 20, 20].forEach((most, i) => expect(off![i], `image ${i + 1}`).toBeLessThanOrEqual(most));

    // Item L10m: the screen shows the frames (View > Show frames), the PNG not: without them, the canvas is the page printed
    await page.evaluate(() => (window as unknown as { leveCommand(code: string): void }).leveCommand('show-frames'));
    // Item L4w3: the screen draws the page again with the tiles made at its zoom, so the canvas is the PNG at its dpi
    // (with the 1200 dpi tiles, 1613 pixels differ at 96 dpi); item L4w4: and with the filters drawn as Qt there.
    const canvas = page.getByRole('img', { name: 'Página 1 de 1' });
    const dpi = Number(await canvas.getAttribute('data-drawn')) * 360;
    expect(Math.abs(dpi - Math.round(dpi))).toBeLessThan(1e-6);
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await dialog.getByLabel('Resolução:').fill(String(Math.round(dpi)));
    await dialog.getByLabel('Resolução:').press('Tab');
    const atScreen = (await downloaded(page, () => go.click())).bytes.toString('base64');
    const differing = () =>
      canvas.evaluate(async (c: HTMLCanvasElement, base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        if (image.width !== c.width || image.height !== c.height) return -1;
        const ctx = new OffscreenCanvas(c.width, c.height).getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0);
        const a = ctx.getImageData(0, 0, c.width, c.height).data;
        const b = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        // The images' band only: the PNG blends the texts as the desktop's raster engine (item L2h), the screen not.
        const from = Math.floor((200 * c.height) / 1320) * c.width * 4;
        const to = Math.ceil((290 * c.height) / 1320) * c.width * 4;
        for (let i = from; i < to; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n += 1;
        return n;
      }, atScreen);
    await expect.poll(differing, { timeout: 10_000 }).toBe(0);
    // Item L2h2: elsewhere the screen blends the texts as the PNG too, from masks: the whole page has the PNG's ink
    // (with the canvas's own text, 4% more).
    const inkOff = () =>
      canvas.evaluate(async (c: HTMLCanvasElement, base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const ctx = new OffscreenCanvas(c.width, c.height).getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0);
        const ink = (d: Uint8ClampedArray) => {
          let s = 0;
          for (let i = 0; i < d.length; i += 4) s += 765 - d[i] - d[i + 1] - d[i + 2];
          return s;
        };
        return Math.abs(ink(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data) / ink(ctx.getImageData(0, 0, c.width, c.height).data) - 1);
      }, atScreen);
    await expect.poll(inkOff, { timeout: 10_000 }).toBeLessThan(0.015);
    await context.close();
  });

  // Item L4w5: feColorMatrix, feComposite, feFlood and feBlend, a primitive's own subregion and
  // primitiveUnits="objectBoundingBox" drawn in the drawing's pixels as Qt: the PNG at 120 dpi as the desktop's
  // (svg-filters-desktop.png, MuseScore4.exe -r 120 -o), and the screen as the PNG at its dpi. Item L4w6: the same
  // for a filter with a mask, in a turned or flipped drawing, through a <use>, with markers, patterns or a textArea
  // inside, and a flood of currentColor (svg-filters-rest.mscz; its fifth image's textArea gives 32 pixels with no
  // filter, the browser's antialiasing of the glyphs, item L2h, and 63 with the shadow, which doubles them). Item
  // L4w7: masks of colours, with no filter, as Qt reads them, red and blue swapped (svg-masks.mscz, pixels 12 apart:
  // with the browser's luminance 3161, 3709, 39, 3235 and 2772; now 0, 5, 39, 1 and 0; the third image is L4w6's
  // masks after a filter, which stay under 40). Item L4w9: shapes past the viewBox, which Qt does not clip
  // (svg-overflow.mscz; per image with what passes it, from 8 pixels before it to 8 before the next and from y 190 to
  // 300: clipped, 0, 779, 20, 0 and 804).
  for (const [score, desktop, limits, apart, wide] of [
    ['svg-filters', 'svg-filters-desktop', [5, 5, 5, 5, 5], 40, false],
    ['svg-filters-rest', 'svg-filters-rest-desktop', [5, 5, 5, 5, 80], 40, false],
    ['svg-masks', 'svg-masks-desktop', [5, 10, 50, 5, 5], 12, false],
    ['svg-overflow', 'svg-overflow-desktop', [5, 5, 5, 5, 5], 40, true],
  ] as const)
  test(`SVG images with the other filter primitives: drawn as the desktop (${score})`, async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(`tests/fixtures/canvas/${score}.mscz`);
    const canvas = page.getByRole('img', { name: 'Página 1 de 1' });
    await expect(canvas).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    const exportPng = async (dpi: number) => {
      await button.click();
      await dialog.getByLabel('Formato:').selectOption('png');
      await dialog.getByLabel('Resolução:').fill(String(dpi));
      await dialog.getByLabel('Resolução:').press('Tab');
      return (await downloaded(page, () => go.click())).bytes.toString('base64');
    };
    // Per image, the pixels more than `apart` (40, or 12) of 255 off with none of the 3 × 3 around within it (with
    // the browser's filters: 1457, 460, 3448, 166 and 2; now 0 in each).
    const off = await page.evaluate(
      async ([a, b, apart, wide]) => {
        const pixels = async (base64: string) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, image.width, image.height);
          ctx.drawImage(image, 0, 0);
          return { w: image.width, data: ctx.getImageData(0, 0, image.width, image.height).data };
        };
        const A = await pixels(a);
        const B = await pixels(b);
        if (A.w !== B.w) return null;
        const diff = (i: number, j: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(A.data[i + k] - B.data[j + k])));
        return [0, 1, 2, 3, 4].map((k) => {
          const x = (708.66 + k * 1488.19) / 10;
          let n = 0;
          const [x0, y0, x1, y1] = wide ? [Math.floor(x) - 8, 190, Math.floor(x) + 140, 300] : [Math.floor(x) - 4, 207, Math.ceil(x + 132.3) + 4, 283];
          for (let py = y0; py <= y1; py += 1)
            for (let px = x0; px <= x1; px += 1) {
              const i = (py * A.w + px) * 4;
              if (diff(i, i) <= apart) continue;
              let near = 255;
              for (let v = py - 1; v <= py + 1; v += 1) for (let u = px - 1; u <= px + 1; u += 1) near = Math.min(near, diff(i, (v * A.w + u) * 4));
              if (near > apart) n += 1;
            }
          return n;
        });
      },
      [readFileSync(`tests/fixtures/canvas/${desktop}.png`).toString('base64'), await exportPng(120), apart, wide] as const,
    );
    expect(off).not.toBeNull();
    off!.forEach((n, i) => expect(n, `image ${i + 1}`).toBeLessThanOrEqual(limits[i]));

    // Item L10m: the screen shows the frames (View > Show frames), the PNG not: without them, the canvas is the page printed
    await page.evaluate(() => (window as unknown as { leveCommand(code: string): void }).leveCommand('show-frames'));
    const dpi = Math.round(Number(await canvas.getAttribute('data-drawn')) * 360);
    const atScreen = await exportPng(dpi);
    const differing = () =>
      canvas.evaluate(async (c: HTMLCanvasElement, base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        if (image.width !== c.width || image.height !== c.height) return -1;
        const ctx = new OffscreenCanvas(c.width, c.height).getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0);
        const a = ctx.getImageData(0, 0, c.width, c.height).data;
        const b = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        // The images' band only: the PNG blends the texts as the desktop's raster engine (item L2h), the screen not.
        const from = Math.floor((200 * c.height) / 1320) * c.width * 4;
        const to = Math.ceil((290 * c.height) / 1320) * c.width * 4;
        for (let i = from; i < to; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n += 1;
        return n;
      }, atScreen);
    await expect.poll(differing, { timeout: 10_000 }).toBe(0);
    await context.close();
  });

  // Item L6c: the audio formats, written by the audio engine (offline, with the score's mixer), which comes only now.
  test('File > Export of audio: WAV and MP3 with their settings, the sound got ready for it, the mixer in the file', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    // Flute and Cello, 8 seconds; the playback adds 3.
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    const sound = () => page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((p) => /\/(audio|sound)\//.test(p)));
    expect(await sound()).toEqual([]);
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('wav');
    // The desktop's WAV page: Sample rate 44100 Hz and Sample format 32-bit float; no bit rate.
    await expect(dialog.getByLabel('Taxa de Amostragem:')).toHaveValue('44100');
    await expect(dialog.getByLabel('Sample format:')).toHaveValue('3');
    await expect(dialog.getByLabel('Sample format:').locator('option')).toHaveText(['16-bit integer', '24-bit integer', '32-bit float']);
    await expect(dialog.getByLabel('Bit rate:')).toBeHidden();
    await expect(dialog.getByText('Cada parte selecionada será exportada em um arquivo de áudio separado.')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 120_000 }),
      go.click(),
      // The Export dialog goes, and "Exporting audio…" shows until the file is written.
      expect(page.getByRole('dialog', { name: 'Exportando áudio…' })).toBeVisible(),
    ]);
    expect(download.suggestedFilename()).toBe('real-hide-off.wav');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Exportando áudio…' })).toBeHidden();
    await expect(page.locator('#toast')).toHaveText('real-hide-off.wav foi para os downloads.');
    const wav = readFileSync(await download.path());
    /** The WAV's format and its samples (WavEncoder: "fmt " then "data"). */
    const readWav = (bytes: Buffer) => {
      expect(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 12)).toBe('RIFFWAVE');
      let at = 12;
      const fmt = { format: 0, channels: 0, rate: 0, bits: 0 };
      while (bytes.toString('latin1', at, at + 4) !== 'data') {
        if (bytes.toString('latin1', at, at + 4) === 'fmt ') {
          Object.assign(fmt, { format: bytes.readUInt16LE(at + 8), channels: bytes.readUInt16LE(at + 10), rate: bytes.readUInt32LE(at + 12), bits: bytes.readUInt16LE(at + 22) });
        }
        at += 8 + bytes.readUInt32LE(at + 4);
      }
      const data = bytes.subarray(at + 8, at + 8 + bytes.readUInt32LE(at + 4));
      let peak = 0;
      for (let i = 0; i + 4 <= data.length; i += 4) peak = Math.max(peak, Math.abs(data.readFloatLE(i)));
      return { ...fmt, frames: data.length / 4 / 2, peak };
    };
    const first = readWav(wav);
    expect(first).toMatchObject({ format: 3, channels: 2, rate: 44100, bits: 32, frames: 11 * 44100 });
    expect(first.peak).toBeGreaterThan(0.05);
    // The sound came for it: the audio engine and only the pieces of the font the score's instruments need.
    expect((await sound()).some((p) => p.endsWith('/audio/MuseAudio.js'))).toBe(true);

    // MP3 at 48000 Hz and 320 kbit/s: the first frame's header says so (MPEG-1 Layer III, after the ID3 tag).
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('mp3');
    await expect(dialog.getByLabel('Sample format:')).toBeHidden();
    await expect(dialog.getByLabel('Bit rate:')).toHaveValue('128');
    await dialog.getByLabel('Taxa de Amostragem:').selectOption('48000');
    await dialog.getByLabel('Bit rate:').selectOption('320');
    const mp3 = await downloaded(page, () => go.click());
    expect(mp3.name).toBe('real-hide-off.mp3');
    let at = mp3.bytes.toString('latin1', 0, 3) === 'ID3' ? 10 + ((mp3.bytes[6] << 21) | (mp3.bytes[7] << 14) | (mp3.bytes[8] << 7) | mp3.bytes[9]) : 0;
    while (!(mp3.bytes[at] === 0xff && (mp3.bytes[at + 1] & 0xe0) === 0xe0)) at += 1;
    expect(mp3.bytes[at + 1] & 0x1e).toBe(0x1a); // MPEG-1, Layer III
    expect(mp3.bytes[at + 2] >> 4).toBe(14); // 320 kbit/s
    expect((mp3.bytes[at + 2] >> 2) & 3).toBe(1); // 48000 Hz
    // OGG has no sample rate (Opus is always 48 kHz); the choices are kept for the next time.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('ogg');
    await expect(dialog.getByLabel('Taxa de Amostragem:')).toBeHidden();
    await dialog.getByLabel('Formato:').selectOption('wav');
    await expect(dialog.getByLabel('Taxa de Amostragem:')).toHaveValue('48000');
    await dialog.getByLabel('Taxa de Amostragem:').selectOption('44100');
    await page.keyboard.press('Escape');

    // The score's mixer is in the export: both tracks muted, the file is silent, as long as before.
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    await panel.getByRole('button', { name: 'Flute Mudo' }).click();
    await panel.getByRole('button', { name: 'Violoncello Mudo' }).click();
    await button.click();
    const muted = readWav((await downloaded(page, () => go.click())).bytes);
    expect(muted.frames).toBe(first.frames);
    expect(muted.peak).toBeLessThan(1e-4);
    await context.close();
  });

  test('File > Export > MP4 video: the settings page, the encoder downloaded only then, and the video with its sound', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/video/leve_video.wasm'), 'the video encoder is not built (bash tools/leve/setup.sh)');
    test.setTimeout(600_000);
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    // Flute and Cello, 8 seconds; the playback adds 3.
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    // The encoder's worker downloads most of it: the requests are listened to (the page's own record has not the worker's).
    const requested: string[] = [];
    context.on('request', (request) => requested.push(new URL(request.url()).pathname));
    const video = async () => requested.filter((p) => /\/video\//.test(p));
    expect(await video()).toEqual([]);
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    await dialog.getByLabel('Formato:').selectOption('mp4');
    // Mp4SettingsPage.qml: the audio settings with the bit rate, Video resolution 1080p, the two view modes.
    await expect(dialog.getByLabel('Taxa de Amostragem:')).toHaveValue('44100');
    await expect(dialog.getByLabel('Bit rate:')).toHaveValue('128');
    await expect(dialog.getByLabel('Sample format:')).toBeHidden();
    await expect(dialog.getByRole('combobox', { name: 'Video resolution' })).toHaveValue('2');
    await expect(dialog.getByRole('combobox', { name: 'Video resolution' }).locator('option')).toHaveText(['2160p', '1440p', '1080p']);
    await expect(dialog.getByRole('radio', { name: 'Use page layout' })).toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Reflow to fit video resolution' })).not.toBeChecked();
    await expect(dialog.getByText('Each selected part will be exported as a separate video file.')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 540_000 }),
      dialog.getByRole('button', { name: 'Exportar…' }).click(),
      expect(page.getByRole('dialog', { name: 'Exportando…' })).toBeVisible(),
    ]);
    expect(download.suggestedFilename()).toBe('real-hide-off.mp4');
    await expect(page.locator('#toast')).toHaveText('real-hide-off.mp4 foi para os downloads.');
    expect((await video()).map((p) => p.replace(/^.*\/video\//, '')).sort()).toEqual(['MuseSans-Medium.ttf', 'leve_video.mjs', 'leve_video.wasm', 'video_made_with.mp4']);

    // The MP4's boxes, as the real app's video of this score (ffprobe): an H.264 track of 1920×1080 with 336 frames at
    // 24 per second (3 s of title, 8 s of score: past the last page's end the score's frames end, then 3 s of the end
    // clip), and an AAC track of 17.04 s (the 11 s of the playback with 3 s of silence before and after).
    const mp4 = readFileSync(await download.path());
    const boxes = (from: number, to: number) => {
      const out: { type: string; at: number; end: number }[] = [];
      for (let at = from; at + 8 <= to; ) {
        const size = mp4.readUInt32BE(at);
        out.push({ type: mp4.toString('latin1', at + 4, at + 8), at: at + 8, end: at + size });
        at += size;
      }
      return out;
    };
    const top = boxes(0, mp4.length);
    expect(top[0].type).toBe('ftyp');
    const moov = top.find((b) => b.type === 'moov')!;
    const traks = boxes(moov.at, moov.end).filter((b) => b.type === 'trak');
    expect(traks.length).toBe(2);
    const inTrak = (trak: { at: number; end: number }, path: string[]) => {
      let box = trak;
      for (const type of path) box = boxes(box.at, box.end).find((b) => b.type === type)!;
      return box;
    };
    const tracks = traks.map((trak) => {
      const hdlr = inTrak(trak, ['mdia', 'hdlr']);
      const stbl = inTrak(trak, ['mdia', 'minf', 'stbl']);
      const stsd = boxes(stbl.at, stbl.end).find((b) => b.type === 'stsd')!;
      const stsz = boxes(stbl.at, stbl.end).find((b) => b.type === 'stsz')!;
      const mdhd = inTrak(trak, ['mdia', 'mdhd']);
      const tkhd = inTrak(trak, ['tkhd']);
      return {
        handler: mp4.toString('latin1', hdlr.at + 8, hdlr.at + 12),
        codec: mp4.toString('latin1', stsd.at + 12, stsd.at + 16),
        samples: mp4.readUInt32BE(stsz.at + 8),
        timescale: mp4.readUInt32BE(mdhd.at + 12),
        duration: mp4.readUInt32BE(mdhd.at + 16),
        width: mp4.readUInt32BE(tkhd.end - 8) / 65536,
        height: mp4.readUInt32BE(tkhd.end - 4) / 65536,
      };
    });
    const [picture, sound] = [tracks.find((t) => t.handler === 'vide')!, tracks.find((t) => t.handler === 'soun')!];
    expect(picture).toMatchObject({ codec: 'avc1', samples: 336, width: 1920, height: 1080 });
    expect(picture.duration / picture.timescale).toBeCloseTo(14, 2);
    expect(sound).toMatchObject({ codec: 'mp4a', timescale: 44100 });
    expect(sound.duration / sound.timescale).toBeGreaterThan(16.9);
    expect(sound.duration / sound.timescale).toBeLessThan(17.2);
    await context.close();
  });

  test('File > Save and Ctrl+S: the score downloaded as .mscz, and the saved file opens again', async ({ browser }) => {
    const page = await downloadingPage(browser);
    await page.locator('#score').focus();
    const saved = await downloaded(page, () => page.keyboard.press('Control+S'));
    expect(saved.name).toBe('triumph.mscz');
    expect(saved.bytes.toString('latin1', 0, 2)).toBe('PK');
    await expect(page.locator('#toast')).toHaveText('triumph.mscz foi para os downloads.');

    // The saved file, opened again as another file, is the same three pages.
    await page.locator('#file').setInputFiles({ name: 'saved.mscz', mimeType: 'application/octet-stream', buffer: saved.bytes });
    await expect(page.getByRole('tab', { name: 'saved' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3');
    await expect(page.getByRole('img', { name: 'Página 1 de 3' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);

    // Save a copy, from the File menu.
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await page.getByRole('menuitem', { name: 'Salvar outros' }).click();
    const copy = await downloaded(page, () => page.getByRole('menuitem', { name: 'Salvar uma cópia…' }).click());
    expect(copy.name).toBe('saved - copiar.mscz');
    await page.context().close();
  });

  // Item L10o: File > Save selection, Project properties and Quit
  test('File > Save selection, Project properties and Quit', async ({ browser }) => {
    const page = await downloadingPage(browser);
    const file = async (...path: (string | RegExp)[]) => {
      await page.getByRole('menuitem', { name: 'Arquivo' }).click();
      for (const name of path) await page.getByRole('menuitem', { name }).click();
    };
    const mscxOf = (files: Record<string, Uint8Array>) => Buffer.from(Object.entries(files).find(([name]) => name.endsWith('.mscx'))![1]).toString('utf8');
    const whole = (await dumpOf(page)).files;
    const wholeMscx = Object.entries(whole).find(([name]) => name.endsWith('.mscx'))![1];
    const ask = page.locator('#ask-dlg');

    // Save selection with a list selection (one element): the desktop's window, and nothing downloaded
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await expect(page.locator('#status')).not.toHaveText('Pronto.');
    await file('Salvar outros', 'Salvar seleção…');
    await expect(ask).toBeVisible();
    await expect(ask.getByRole('heading')).toHaveText('Não foi possível salvar sua partitura');
    await expect(ask).toContainText('A seleção está vazia');
    await ask.getByRole('button', { name: 'OK' }).click();
    await expect(ask).toBeHidden();

    // A range: "<score> - seleção.mscz", only its measures and none of the parts; the score stays as it was
    await page.locator('#score').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#status')).not.toContainText('Clave');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('#status')).toContainText('Seleção de tessitura');
    const saved = await downloaded(page, () => file('Salvar outros', 'Salvar seleção…'));
    expect(saved.name).toBe('triumph - seleção.mscz');
    const files = unzipSync(new Uint8Array(saved.bytes));
    expect(Object.keys(files).some((name) => name.startsWith('Excerpts/'))).toBe(false);
    const measures = (mscx: string) => mscx.match(/<Measure>/g)?.length ?? 0;
    expect(measures(mscxOf(files))).toBeGreaterThan(0);
    expect(measures(mscxOf(files))).toBeLessThan(measures(wholeMscx) / 4);
    await expect(page.getByRole('tab', { name: 'triumph', exact: true })).toBeVisible();

    // Project properties: the score's information; Cancel changes nothing
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await expect(undo).toBeDisabled();
    const dialog = page.getByRole('dialog', { name: 'Propriedades do projeto' });
    await file('Propriedades do projeto');
    await expect(dialog).toBeVisible();
    const composer = dialog.getByLabel('Compositor', { exact: true });
    await expect(dialog.getByLabel('Título do trabalho')).toBeFocused();
    await expect(dialog.getByLabel('Data de criação')).toHaveValue(/^([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{4})?$/);
    await expect(dialog.getByText('Versão:')).toBeVisible();
    await expect(dialog.getByText('Caminho do arquivo:')).toBeVisible();
    await expect(dialog.locator('.pp-path dd')).toHaveText('triumph.mscz');
    await composer.fill('Fulano');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toBeDisabled();

    // OK with nothing typed: as on the desktop, the tags the dialog does not keep (sourceRevisionId, and "poet" empty)
    // are dropped, a change; Undo puts them back
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1];
    await file('Propriedades do projeto');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar propriedades do projeto’');
    expect(await mscx()).not.toContain('sourceRevisionId');
    expect(await mscx()).not.toContain('name="poet"');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).toContain('<metaTag name="sourceRevisionId"></metaTag>');

    // A composer and a property of the user's own: one change
    await file('Propriedades do projeto');
    await composer.fill('Fulano');
    await dialog.getByRole('button', { name: 'Nova propriedade' }).click();
    const name = dialog.getByRole('textbox', { name: 'Propriedade', exact: true }).last();
    await expect(name).toBeFocused();
    await name.fill('tema');
    await dialog.getByRole('textbox', { name: 'tema: Valor' }).fill('Alegria');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar propriedades do projeto’');
    expect(await mscx()).toContain('<metaTag name="composer">Fulano</metaTag>');
    expect(await mscx()).toContain('<metaTag name="tema">Alegria</metaTag>');
    await expect(page.locator('[role="tab"][aria-selected="true"]:not(.prop-tab)')).toHaveText('*triumph');

    // The dialog shows them; a property deleted and Escape changes nothing; Undo brings the first information back
    await file('Propriedades do projeto');
    await expect(composer).toHaveValue('Fulano');
    await dialog.getByRole('button', { name: 'Excluir: tema' }).click();
    await expect(dialog.getByRole('textbox', { name: 'tema: Valor' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await mscx()).toContain('Alegria');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).not.toContain('Alegria');

    // Quit (Ctrl+Q): a score not saved asks first; Cancel keeps it open, Don't save closes it, and the home shows
    await page.keyboard.press('Control+y');
    await expect(undo).toBeEnabled();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+q');
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await file('Sair');
    await ask.getByRole('button', { name: 'Não salvar' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    await expect(page.locator('.tablist [role="tab"]')).toHaveCount(0);
    await page.context().close();
  });

  test('Save as with the browser\'s save dialog: Save writes the same file again, and the folder type writes a folder', async ({ page }) => {
    // The browser's dialogs answered by the page's private storage (OPFS), as if the user had picked there.
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.__asked = [];
      w.showSaveFilePicker = async (options: { suggestedName: string; types: { accept: Record<string, string[]> }[] }) => {
        (w.__asked as unknown[]).push(options);
        const root = await navigator.storage.getDirectory();
        return root.getFileHandle((w.__pickName as string) || options.suggestedName, { create: true });
      };
      w.showDirectoryPicker = async () => navigator.storage.getDirectory();
    });
    await start(page);
    await page.locator('#file').setInputFiles(MUSICXML);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES), { timeout: 60_000 });
    // An imported score asks where to save, as MuseScore does, with its two types.
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: search-fixture.mscz.');
    const asked = await page.evaluate(() => (window as unknown as { __asked: { suggestedName: string; types: { accept: Record<string, string[]> }[] }[] }).__asked);
    expect(asked[0].suggestedName).toBe('search-fixture.mscz');
    expect(asked[0].types.flatMap((type) => Object.values(type.accept).flat())).toEqual(['.mscz', '.mscx']);
    const sizeOf = (name: string) =>
      page.evaluate(async (n) => (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).size, name);
    expect(await sizeOf('search-fixture.mscz')).toBeGreaterThan(1000);
    // The score is now the saved file: Save writes there again without asking.
    const clearToast = () => page.locator('#toast').evaluate((toast) => (toast.textContent = ''));
    await clearToast();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: search-fixture.mscz.');
    expect(await page.evaluate(() => (window as unknown as { __asked: unknown[] }).__asked.length)).toBe(1);

    // Save as, the uncompressed folder: a folder named after the file, with the score and its style.
    await page.evaluate(() => ((window as unknown as Record<string, unknown>).__pickName = 'Pasta.mscx'));
    await clearToast();
    await page.keyboard.press('Control+Shift+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: Pasta/Pasta.mscx.');
    const folder = await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('Pasta');
      const names: string[] = [];
      for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
      let leftover = true;
      await root.getFileHandle('Pasta.mscx').catch(() => (leftover = false));
      return { names: names.sort(), leftover };
    });
    expect(folder.names).toEqual(expect.arrayContaining(['META-INF', 'Pasta.mscx', 'score_style.mss']));
    expect(folder.leftover).toBe(false);
    // An .mscx keeps its suffix (NotationProject::displayName, item L5l15)
    await expect(page.getByRole('tab', { name: 'Pasta.mscx', exact: true })).toHaveAttribute('aria-selected', 'true');
  });

  test('Open of an .mscx asks for its folder, opens the score with its style and parts, and Save writes back into it', async ({ page }) => {
    // A folder the desktop app saved (two parts), in the page's private storage (OPFS), and the browser's folder
    // picker answered from there: the first time with a folder that does not hold the file, then with its own.
    const dir = 'tests/fixtures/folders/parts';
    const files = ['parts.mscx', 'score_style.mss', 'audiosettings.json', 'viewsettings.json', 'automation.json', 'META-INF/container.xml',
      'Thumbnails/thumbnail.png', 'Excerpts/0_Flute/0_Flute.mscx', 'Excerpts/0_Flute/0_Flute.mss', 'Excerpts/1_Piano/1_Piano.mscx', 'Excerpts/1_Piano/1_Piano.mss']
      .map((path) => ({ path, bytes: [...readFileSync(`${dir}/${path}`)] }));
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.__asked = [];
      w.showDirectoryPicker = async (options: unknown) => {
        const asked = w.__asked as unknown[];
        asked.push(options);
        const root = await navigator.storage.getDirectory();
        return asked.length === 1 ? root.getDirectoryHandle('other', { create: true }) : root.getDirectoryHandle('parts');
      };
      w.showSaveFilePicker = async () => {
        throw new Error('Save should not ask where');
      };
    });
    await start(page);
    await page.evaluate(async (list) => {
      const root = await navigator.storage.getDirectory();
      for (const { path, bytes } of list) {
        let at = await root.getDirectoryHandle('parts', { create: true });
        const parts = path.split('/');
        for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part, { create: true });
        const writable = await (await at.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
        await writable.write(new Uint8Array(bytes));
        await writable.close();
      }
      // A file of the user's in the folder, which MuseScore neither reads nor removes.
      await (await root.getDirectoryHandle('parts')).getFileHandle('notes.txt', { create: true });
    }, files);

    const pick = () => page.locator('#file').setInputFiles(`${dir}/parts.mscx`);
    await pick();
    await expect(page.locator('#toast')).toHaveText('parts.mscx não está na pasta other. Escolha a pasta que a contém.');
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    await pick();
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '1', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 1' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    await expect(page.getByRole('tab', { name: 'parts.mscx', exact: true })).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => (window as unknown as { __asked: unknown[] }).__asked)).toEqual([
      { id: 'notavia-open', mode: 'read' },
      { id: 'notavia-open', mode: 'read' },
    ]);

    // Save writes into the folder itself, without asking where: the parts the engine read are written again (taken
    // out of the folder here, they come back), and the file it does not write stays.
    await page.evaluate(async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('parts')).removeEntry('Excerpts', { recursive: true }));
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: parts/parts.mscx.', { timeout: 30_000 });
    const after = await page.evaluate(async () => {
      const list = async (at: FileSystemDirectoryHandle, prefix: string): Promise<string[]> => {
        const out: string[] = [];
        for await (const [name, entry] of (at as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
          if (entry.kind === 'directory') out.push(...(await list(entry as FileSystemDirectoryHandle, `${prefix}${name}/`)));
          else out.push(`${prefix}${name}`);
        }
        return out;
      };
      return (await list(await (await navigator.storage.getDirectory()).getDirectoryHandle('parts'), '')).sort();
    });
    expect(after).toEqual(expect.arrayContaining(['Excerpts/0_Flute/0_Flute.mscx', 'Excerpts/1_Piano/1_Piano.mscx', 'notes.txt', 'parts.mscx', 'score_style.mss']));
  });

  test("Open with the browser's open dialog: Save writes into the .mscz opened, also from the recent list; an older or changed file asks where", async ({ page }) => {
    // The browser's dialogs answered from the page's private storage (OPFS), as if the user had picked there: the
    // open dialog gives the file named in __openName, the save dialog the suggested name, the folder picker the
    // folder named in __folderName. Each call is noted, with the name of the handle it starts at (startIn).
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.__asked = [];
      const note = (kind: string, options: Record<string, unknown>) =>
        (w.__asked as unknown[]).push({ kind, ...options, startIn: (options.startIn as FileSystemHandle | undefined)?.name ?? options.startIn });
      const root = () => navigator.storage.getDirectory();
      w.showOpenFilePicker = async (options: Record<string, unknown>) => {
        note('open', options);
        const [folder, name] = (w.__openName as string).split('/');
        return [name ? await (await (await root()).getDirectoryHandle(folder)).getFileHandle(name) : await (await root()).getFileHandle(folder)];
      };
      w.showSaveFilePicker = async (options: Record<string, unknown>) => {
        note('save', options);
        return (await root()).getFileHandle(options.suggestedName as string, { create: true });
      };
      w.showDirectoryPicker = async (options: Record<string, unknown>) => {
        note('folder', options);
        return (await root()).getDirectoryHandle(w.__folderName as string);
      };
    });
    const old = unzipSync(readFileSync(SECOND));
    const oldMain = Object.keys(old).find((name) => !name.includes('/') && name.endsWith('.mscx'))!;
    old[oldMain] = strToU8(strFromU8(old[oldMain]).replace('<museScore version="4.70">', '<museScore version="3.02">'));
    const put = (files: { path: string; bytes: number[] }[]) =>
      page.evaluate(async (list) => {
        for (const { path, bytes } of list) {
          let at = await navigator.storage.getDirectory();
          const parts = path.split('/');
          for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part, { create: true });
          const writable = await (await at.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
          await writable.write(new Uint8Array(bytes));
          await writable.close();
        }
      }, files);
    const bytesOf = (path: string) =>
      page.evaluate(async (p) => {
        let at = await navigator.storage.getDirectory();
        const parts = p.split('/');
        for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part);
        return [...new Uint8Array(await (await (await at.getFileHandle(parts[parts.length - 1])).getFile()).arrayBuffer())];
      }, path);
    type Asked = { kind: string; id?: string; startIn?: string; suggestedName?: string; excludeAcceptAllOption?: boolean; types?: { description: string; accept: Record<string, string[]> }[] };
    const asked = () => page.evaluate(() => (window as unknown as { __asked: Asked[] }).__asked.splice(0));
    const setName = (key: string, value: string) => page.evaluate(([k, v]) => ((window as unknown as Record<string, unknown>)[k] = v), [key, value]);
    const clearToast = () => page.locator('#toast').evaluate((toast) => (toast.textContent = ''));
    const parts = readFileSync('tests/fixtures/folders/parts/parts.mscx');

    await start(page);
    const original = [...readFileSync(TRIUMPH)];
    await put([
      { path: 'triumph.mscz', bytes: original },
      { path: 'old.mscz', bytes: [...zipSync(old)] },
      { path: 'parts/parts.mscx', bytes: [...parts] },
      { path: 'other/parts.mscx', bytes: [...parts] },
    ]);

    // The open dialog has MuseScore's file types, "All supported files" first, no "All files", and starts in
    // Documents or where the last score was opened.
    await setName('__openName', 'triumph.mscz');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await expectTriumph(page);
    const [open] = await asked();
    expect(open).toMatchObject({ kind: 'open', id: 'notavia-open', startIn: 'documents', excludeAcceptAllOption: true });
    expect(open.types!.map((type) => type.description)).toEqual([
      'Todos os arquivos suportados', 'Arquivos do MuseScore', 'Arquivos MusicXML', 'Arquivos MIDI', 'MNX files (experimental)', 'Arquivos MuseData',
      'Arquivos Capella', 'Arquivos BB (experimental)', 'Arquivos Overture/Score Writer (experimental)',
      'Arquivos Bagpipe Music Writer (experimental)', 'Arquivos Guitar Pro',
      'Arquivos Power Tab Editor (experimental)', 'Arquivos MEI', 'Arquivos TablEdit (experimental)',
      'Pastas do MuseScore não comprimidas (experimental)', 'Arquivos de desenvolvimento do MuseScore',
    ]);
    expect(open.types![1].accept).toEqual({ 'application/octet-stream': ['.mscz'] });
    expect(Object.values(open.types![0].accept)[0]).toEqual(expect.arrayContaining(['.mscz', '.mxl', '.mid', '.kar', '.mnx', '.json', '.md', '.cap', '.capx', '.mgu', '.sgu', '.ove', '.scw', '.bmw', '.bww', '.gp', '.tef', '.mscx', '.mscs']));

    // File > Export starts next to the score, as the desktop's (defaultSavingFilePath), then where this score's last
    // export went (ExportDialogModel's m_exportPath), a file or the folder of several (item L6m).
    const exportButton = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const exportDialog = page.getByRole('dialog', { name: 'Exportar' });
    const exportAs = async (format: string, toast: string) => {
      await exportButton.click();
      await exportDialog.getByLabel('Formato:').selectOption(format);
      await exportDialog.getByRole('button', { name: 'Exportar…' }).click();
      await expect(page.locator('#toast')).toHaveText(toast, { timeout: 60_000 });
      await clearToast();
    };
    await exportAs('pdf', 'Exportado: triumph.pdf.');
    expect(await asked()).toMatchObject([{ kind: 'save', id: 'notavia-export', suggestedName: 'triumph.pdf', startIn: 'triumph.mscz' }]);
    await exportAs('pdf', 'Exportado: triumph.pdf.');
    expect(await asked()).toMatchObject([{ kind: 'save', id: 'notavia-export', startIn: 'triumph.pdf' }]);
    await setName('__folderName', 'other');
    await exportAs('svg', '3 arquivos exportados em other.');
    expect(await asked()).toEqual([{ kind: 'folder', id: 'notavia-export', mode: 'readwrite', startIn: 'triumph.pdf' }]);
    await exportAs('pdf', 'Exportado: triumph.pdf.');
    expect(await asked()).toMatchObject([{ kind: 'save', startIn: 'other' }]);

    // Save writes into the file opened, without asking where.
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: triumph.mscz.', { timeout: 30_000 });
    expect(await asked()).toEqual([]);
    const saved = await bytesOf('triumph.mscz');
    expect(saved).not.toEqual(original);
    expect(Buffer.from(saved).toString('latin1', 0, 2)).toBe('PK');
    // Save as starts next to it.
    await clearToast();
    await page.keyboard.press('Control+Shift+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: triumph.mscz.', { timeout: 30_000 });
    expect(await asked()).toMatchObject([{ kind: 'save', suggestedName: 'triumph.mscz', startIn: 'triumph.mscz' }]);

    // Opened again from the recent list, after the page is loaded again: Save writes into the same file.
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await page.getByRole('button', { name: 'triumph', exact: true }).click();
    await expectTriumph(page);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: triumph.mscz.', { timeout: 30_000 });
    expect(await asked()).toEqual([]);

    // Changed on the device after the list kept its copy: Save does not write over it, and asks where, next to it.
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await put([{ path: 'triumph.mscz', bytes: original }]);
    await page.getByRole('button', { name: 'triumph', exact: true }).click();
    await expectTriumph(page);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: triumph.mscz.', { timeout: 30_000 });
    expect(await asked()).toMatchObject([{ kind: 'save', suggestedName: 'triumph.mscz', startIn: 'triumph.mscz' }]);

    // A score saved before MuseScore 4 asks where, as the desktop app does (it treats it as imported).
    await setName('__openName', 'old.mscz');
    await page.keyboard.press('Control+o');
    await expect(page.getByRole('tab', { name: 'old' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    expect(await asked()).toMatchObject([{ kind: 'open' }]);
    await clearToast();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+S');
    await expect(page.locator('#toast')).toHaveText('Salvo: old.mscz.', { timeout: 30_000 });
    expect(await asked()).toMatchObject([{ kind: 'save', suggestedName: 'old.mscz', startIn: 'old.mscz' }]);

    // An .mscx: the folder picker starts where the file is, and a folder that only has a copy of it is refused.
    await setName('__openName', 'parts/parts.mscx');
    await setName('__folderName', 'other');
    await page.keyboard.press('Control+o');
    await expect(page.locator('#toast')).toHaveText('parts.mscx não está na pasta other. Escolha a pasta que a contém.');
    expect(await asked()).toEqual([
      expect.objectContaining({ kind: 'open' }),
      { kind: 'folder', id: 'notavia-open', mode: 'read', startIn: 'parts.mscx' },
    ]);
    await setName('__folderName', 'parts');
    await page.keyboard.press('Control+o');
    await expect(page.getByRole('tab', { name: 'parts.mscx', exact: true })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    expect((await asked())[1]).toEqual({ kind: 'folder', id: 'notavia-open', mode: 'read', startIn: 'parts.mscx' });
  });

  test('touch on a tablet: the rail opens a panel over the score, the Menu button opens the menus', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'pt-BR' });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    // At a tablet's width a page opens at the width of the screen, not at 100%.
    expect(parseInt(await page.locator('#zoom-level').inputValue())).toBeLessThan(100);

    const palettes = page.locator('#rail').getByRole('button', { name: 'Paletas' });
    await palettes.tap();
    await expect(page.getByRole('complementary', { name: 'Paletas' })).toBeVisible();
    await expect(palettes).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: 'Fechar o painel' }).tap();
    await expect(page.locator('#panel')).toBeHidden();

    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    await page.getByRole('menuitem', { name: 'Visualizar' }).tap();
    await page.getByRole('menuitemcheckbox', { name: 'Propriedades' }).tap();
    await expect(page.getByRole('complementary', { name: 'Propriedades' })).toBeVisible();

    // Undo is in its place, switched off with nothing to undo, and says so when touched.
    const undo = page.getByRole('button', { name: 'Desfazer' });
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    // (force: Playwright does not tap what is aria-disabled.)
    await undo.tap({ force: true });
    await expect(page.locator('#toast')).toHaveText('Nada para desfazer.');
    await context.close();
  });

  test('a phone: a submenu opens in the menu\'s place and goes back; a shortcut the browser keeps says so; less motion', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'pt-BR', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await start(page);
    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    const menu = page.getByRole('menu', { name: 'Menu' });
    const menuBox = (await menu.boundingBox())!;
    await page.getByRole('menuitem', { name: 'Arquivo' }).tap();
    const file = page.getByRole('menu', { name: 'Arquivo' });
    await expect(file).toBeVisible();
    // In the menu's place, not over it shifted: the menu hides, and the submenu starts where it was.
    await expect(page.locator('.pop[aria-label="Menu"]')).toBeHidden();
    const fileBox = (await file.boundingBox())!;
    expect([fileBox.x, fileBox.y]).toEqual([menuBox.x, menuBox.y]);
    // Ctrl+W is Chrome's in a tab: the item shows Ctrl+Alt+W (item L12), and says where Ctrl+W works.
    await expect(file.getByRole('menuitem', { name: 'Fechar' })).toHaveAttribute('aria-description', /Ctrl\+W.*Ctrl\+Alt\+W.*Tela cheia, F11.*instalado como app/);
    await expect(file.getByRole('menuitem', { name: 'Fechar' }).locator('.k')).toHaveText('Ctrl+Alt+W');
    await expect(file.getByRole('menuitem', { name: 'Abrir...' })).not.toHaveAttribute('aria-description', /.+/);
    await file.getByRole('menuitem', { name: 'Voltar: Menu' }).tap();
    await expect(file).toHaveCount(0);
    await expect(menu).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Arquivo' })).toBeFocused();
    // With less motion the message fades in place: no movement, the fade stays.
    const toast = await page.locator('#toast').evaluate((el) => ({ transform: getComputedStyle(el).transform, transition: getComputedStyle(el).transitionDuration }));
    expect(toast.transform).toMatch(/^matrix\(1, 0, 0, 1, -?[\d.]+, 0\)$/);
    expect(toast.transition).toContain('0.2s');
    await context.close();
  });

  // Item L12: the shortcuts a browser tab keeps (Ctrl+N, Ctrl+W, Ctrl+T...) are shown with Alt added in the menus and the
  // tooltips, and work so; Ctrl still works (where the browser gives it), and Ctrl and a digit has no note (it reaches
  // the page, measured). A Ctrl+Alt letter is the key's own, whatever character it types (AltGr).
  test('a shortcut the browser keeps: the menu shows it with Alt, and Ctrl+Alt+N and Ctrl+N both work', async ({ page }) => {
    await start(page);
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    const file = page.getByRole('menu', { name: 'Arquivo' });
    const fileNew = file.getByRole('menuitem', { name: 'Novo...' });
    await expect(fileNew.locator('.k')).toHaveText('Ctrl+Alt+N');
    await expect(fileNew.locator('.k')).toHaveClass(/kept/);
    await expect(fileNew).toHaveAttribute('aria-description', /^Numa aba, o navegador fica com Ctrl\+N para ele: aqui o atalho é Ctrl\+Alt\+N\. O Ctrl\+N funciona/);
    await expect(file.getByRole('menuitem', { name: 'Abrir...' }).locator('.k')).toHaveText('Ctrl+O');
    await page.keyboard.press('Escape');
    await expect(file).toHaveCount(0);
    await expect(page.locator('#tabs [data-a="file-new"]')).toHaveAttribute('title', /\(Ctrl\+Alt\+N\)$/);
    const dialog = page.getByRole('dialog', { name: 'Nova partitura' });
    // (the dialog's close event, which gives the focus back, comes a moment after it is hidden)
    const closed = () => page.waitForFunction(() => !document.activeElement?.closest('dialog'));
    await page.keyboard.press('Control+Alt+KeyN');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await closed();
    // AltGr+N typing "ń" (a Polish keyboard) is Ctrl+Alt+N too, on the score
    await page.evaluate(() => {
      for (const type of ['keydown', 'keyup']) {
        document.body.dispatchEvent(new KeyboardEvent(type, { key: 'ń', code: 'KeyN', ctrlKey: true, altKey: true, bubbles: true, cancelable: true }));
      }
    });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await closed();
    await page.keyboard.press('Control+N');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await closed();
    // Add > Tuplets: Ctrl+2 reaches the page, so no note
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menu', { name: 'Adicionar' }).getByRole('menuitem', { name: 'Quiálteras' }).click();
    const duplet = page.getByRole('menu', { name: 'Quiálteras' }).getByRole('menuitem').first();
    await expect(duplet.locator('.k')).toHaveText('Ctrl+2');
    await expect(duplet.locator('.k')).not.toHaveClass(/kept/);
  });

  test('plays a score: sound comes out, the cursor moves, Space pauses, the speed changes the tempo', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    await page.locator('#file').setInputFiles(SECOND);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '1', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    // The score's tempo shows before anything plays, and nothing of the sound was downloaded to show the score.
    await expect(page.locator('#play-bpm')).toHaveText('= 120');
    const soundFiles = () =>
      page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((path) => /\/(audio|sound)\//.test(path)));
    expect(await soundFiles()).toEqual([]);
    expect((await engineStats(page)).engineParts).toEqual([]);

    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    // The audio engine's three scripts, the sound font's index, and only the pieces of the font this piano needs
    // (item L5d): never the whole font.
    const played = await soundFiles();
    expect(played.filter((path) => path.startsWith('/audio/'))).toHaveLength(3);
    expect(played.filter((path) => path.endsWith('/index.json'))).toHaveLength(1);
    const pieces = played.filter((path) => path.endsWith('.bin')).length;
    expect(pieces).toBeGreaterThan(1);
    expect(played.some((path) => path.endsWith('.sf3'))).toBe(false);
    await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible();
    // The engine's playback code is a part of its own (item L4d), downloaded with the rest of the sound.
    const stats = await engineStats(page);
    expect(stats.engineParts).toEqual(['playback']);
    expect(stats.lateParts).toEqual([]);

    // Sound that is not silence goes out.
    await expect.poll(() => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak()), { timeout: 20_000 }).toBeGreaterThan(0.005);
    // The cursor is over the page and moves to the right; the time and the beat go on.
    const cursor = page.locator('.play-cursor');
    await expect(cursor).toBeVisible();
    const leftOf = async () => (await cursor.boundingBox())!.x;
    const box = (await cursor.boundingBox())!;
    const sheet = (await page.locator('canvas.page').boundingBox())!;
    expect(box.x).toBeGreaterThan(sheet.x);
    expect(box.y).toBeGreaterThan(sheet.y);
    expect(box.y + box.height).toBeLessThan(sheet.y + sheet.height);
    // As tall as the system (one staff here) and three staff spaces more above and below: 10 spaces, 66 px at 100%.
    expect(box.height).toBeGreaterThan(55);
    expect(box.height).toBeLessThan(80);
    expect(box.width).toBeLessThan(6);
    const first = box.x;
    await expect.poll(leftOf, { timeout: 10_000 }).toBeGreaterThan(first + 20);
    await expect(page.locator('#play-time')).not.toHaveText('00:00.0');
    await expect(page.locator('#play-pos')).not.toHaveText('1.1');

    // Space, with the score in focus, pauses: the cursor goes and the time stands still.
    await page.locator('#score').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    await expect(cursor).toBeHidden();
    const paused = await page.locator('#play-time').textContent();
    await page.waitForTimeout(600);
    await expect(page.locator('#play-time')).toHaveText(paused!);

    // Rewind goes back to the start.
    await page.getByRole('button', { name: 'Rebobinar' }).click();
    await expect(page.locator('#play-time')).toHaveText('00:00.0');
    await expect(page.locator('#play-pos')).toHaveText('1.1');

    // The speed box: 200% doubles the tempo shown, and playing goes on from there.
    await page.locator('#tempo').click();
    const speed = page.getByRole('spinbutton', { name: 'Velocidade' });
    await speed.fill('200');
    await speed.press('Enter');
    await expect(page.locator('#play-bpm')).toHaveText('= 240');
    await expect(page.locator('#play-pct')).toHaveText('200%');
    await page.keyboard.press('Escape');
    await page.locator('#score').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running');
    await expect(cursor).toBeVisible();

    // Another score in a second tab: what played stops, and the transport is the new score's.
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await expect(page.locator('body')).toHaveAttribute('data-play', 'stopped');
    await expect(cursor).toBeHidden();
    await expect(page.locator('#play-pct')).toBeHidden();

    // A score with other instruments (flute and cello): their sounds are downloaded before it plays, and it sounds.
    await page.locator('#file').setInputFiles('tests/fixtures/playback/mixer.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    expect((await soundFiles()).filter((path) => path.endsWith('.bin')).length).toBeGreaterThan(pieces);
    await expect.poll(() => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak()), { timeout: 20_000 }).toBeGreaterThan(0.005);
  });

  test("plays with the score's saved mixer: the tracks muted in its audiosettings.json are silent", async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    // The loudest sample over two seconds of playing.
    const loudest = async () => {
      let peak = 0;
      for (let i = 0; i < 20; i++) {
        peak = Math.max(peak, await page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak()));
        await page.waitForTimeout(100);
      }
      return peak;
    };
    const play = async (name: string, buffer: Buffer) => {
      await page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
      await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
      await page.getByRole('button', { name: 'Tocar' }).click();
      await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
      return loudest();
    };
    // The desktop's file with the Flute hidden and muted: the Cello still sounds.
    const hidden = readFileSync('tests/fixtures/audio-midi/real-hide-on.mscz');
    expect(await play('real-hide-on.mscz', hidden)).toBeGreaterThan(0.005);
    // The same file with the Cello muted too: nothing comes out.
    const files = unzipSync(hidden);
    const settings = JSON.parse(strFromU8(files['audiosettings.json']));
    for (const track of settings.tracks) track.soloMuteState = { mute: true, solo: false };
    files['audiosettings.json'] = strToU8(JSON.stringify(settings));
    expect(await play('all-muted.mscz', Buffer.from(zipSync(files)))).toBeLessThan(0.0005);
  });

  // Item L5c: the loop, the metronome, the count-in and the playback settings, as PlaybackController does them.
  const peakOf = (page: Page) => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak());
  /** The loudest sample over `ms` of playing. */
  const loudestOver = async (page: Page, ms: number) => {
    let peak = 0;
    for (let waited = 0; waited < ms; waited += 100) {
      peak = Math.max(peak, await peakOf(page));
      await page.waitForTimeout(100);
    }
    return peak;
  };
  const playState = (page: Page) =>
    page.evaluate(() => (window as unknown as { levePlayState(): Promise<{ secs: number; total: number; status: string }> }).levePlayState());
  const openShort = async (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) => {
    await page.locator('#file').setInputFiles(file);
    const name = typeof file === 'string' ? file.split('/').pop()! : file.name;
    // An import, or a file without its score's <open>, opens not saved ("*", item L5l13), and the name of an import
    // or of a file from before MuseScore 4 keeps its suffix (item L5l15)
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const title = escape(name.replace(/\.[^.]+$/, ''));
    const suffix = escape(/\.[^.]+$/.exec(name)?.[0] ?? '');
    await expect(page.locator('[role="tab"][aria-selected="true"]:not(.prop-tab)')).toHaveText(new RegExp(`^\\*?${title}(${suffix})?$`), { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
  };
  const playAndWait = async (page: Page) => {
    await page.getByRole('button', { name: 'Tocar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
  };
  /** A checkbox item of the playback toolbar's "Playback settings" menu. */
  const setting = async (page: Page, name: string) => {
    await page.getByRole('button', { name: 'Configurações de reprodução' }).click();
    return page.getByRole('menuitemcheckbox', { name });
  };

  // Item L5f: the Mixer panel. The changes reach the sound while it plays, and are saved with the score.
  test('the Mixer panel: mute and volume change the sound at once, and are saved with the score', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    // The desktop's file with the Flute hidden but sounding: Flute and Cello both play.
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    // The panel, from the rail; downloaded only now, and it needs no sound.
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /mixer/.test(r.name)))).toBe(false);
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    const flute = panel.getByRole('region', { name: 'Flute' });
    const cello = panel.getByRole('region', { name: 'Violoncello' });
    await expect(flute).toBeVisible();
    await expect(panel.getByRole('region', { name: 'Metrônomo' })).toBeVisible();
    await expect(panel.getByRole('region', { name: 'Master' })).toBeVisible();
    // Aux channels are hidden by default, as in MuseScore; the reverb send is shown.
    await expect(panel.getByRole('region', { name: 'Aux 1' })).toHaveCount(0);
    const fluteVolume = flute.getByRole('slider', { name: 'Flute Volume' });
    await expect(fluteVolume).toHaveAttribute('aria-valuetext', '0,0 dB');
    await expect(flute.getByRole('slider', { name: 'Flute Reverb' })).toHaveAttribute('aria-valuetext', '30%');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/(audio|sound)\//.test(r.name)))).toBe(false);

    // In a loop, so it plays all along.
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    // Mute both, while it plays: silence.
    await cello.getByRole('button', { name: 'Violoncello Mudo' }).click();
    await flute.getByRole('button', { name: 'Flute Mudo' }).click();
    await expect(flute.getByRole('button', { name: 'Flute Mudo' })).toHaveAttribute('aria-pressed', 'true');
    // What was already made and the reverb's tail go out first (about a second).
    await page.waitForTimeout(1500);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    // The Flute back, at the bottom of its fader (-60 dB, Home on the keyboard): almost nothing.
    await flute.getByRole('button', { name: 'Flute Mudo' }).click();
    await page.waitForTimeout(1500);
    const fluteAlone = await loudestOver(page, 1500);
    expect(fluteAlone).toBeGreaterThan(0.002);
    await fluteVolume.focus();
    await page.keyboard.press('Home');
    await expect(fluteVolume).toHaveAttribute('aria-valuetext', '−60,0 dB');
    await page.waitForTimeout(1500);
    expect(await loudestOver(page, 1500)).toBeLessThan(fluteAlone / 100);
    // Two arrows up: a whole dB each, as MuseScore's fader.
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(fluteVolume).toHaveAttribute('aria-valuetext', '−58,0 dB');
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');

    // Saved and opened again: the volume and the mute come back.
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = readFileSync(await download.path());
    const settings = JSON.parse(strFromU8(unzipSync(saved)['audiosettings.json']));
    const track = (id: string) => settings.tracks.find((t: { instrumentId: string }) => t.instrumentId === id);
    expect(track('flute').out.volumeDb).toBe(-58);
    expect(track('violoncello').soloMuteState).toEqual({ mute: true, solo: false });
    await openShort(page, { name: 'saved.mscz', mimeType: 'application/octet-stream', buffer: saved });
    await expect(panel.getByRole('slider', { name: 'Flute Volume' })).toHaveAttribute('aria-valuetext', '−58,0 dB');
    await expect(panel.getByRole('button', { name: 'Violoncello Mudo' })).toHaveAttribute('aria-pressed', 'true');
    // The tab of the first score keeps its changed mixer while the engine has the other open.
    await page.getByRole('tab', { name: 'real-hide-off' }).click();
    await expect(panel.getByRole('slider', { name: 'Flute Volume' })).toHaveAttribute('aria-valuetext', '−58,0 dB');
    await context.close();
  });

  // Item L5l: the Layout panel's eye. Hiding an instrument is an undoable change of the score (with its staff, as the
  // desktop), mutes its tracks with Preferences > Audio & MIDI's option on, pauses when nothing is shown, and is saved.
  test('the Layout panel: the eye hides an instrument and mutes it, Undo shows it, and the score is saved as the desktop saves it', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /layout/.test(r.name)))).toBe(false);
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    await expect(panel.getByRole('button', { name: 'Flute, Visível' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Violoncello, Visível' })).toHaveAttribute('title', 'Ocultar instrumento');
    // The control bar is there: Add is a menu (item L5l5)
    await expect(panel.getByRole('button', { name: 'Adicionar instrumentos ou marcações de sistema' })).toHaveAttribute('aria-haspopup', 'menu');

    // Playing in a loop, the Flute hidden: its tracks muted (the Mixer shows it), the score not saved, Undo named
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    await panel.getByRole('button', { name: 'Flute, Visível' }).click();
    await expect(panel.getByRole('button', { name: 'Flute, Ocultar' })).toHaveAttribute('title', 'Exibir instrumento');
    await expect(page.getByRole('tab', { name: /mixer/ })).toHaveAccessibleName(/Não salvo/);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.002);
    // Both hidden: playing pauses, and Play is off until one is shown again (PlaybackController::isPlayAllowed)
    await panel.getByRole('button', { name: 'Violoncello, Visível' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    await expect(page.locator('#play')).toHaveAttribute('aria-disabled', 'true');
    await panel.getByRole('button', { name: 'Violoncello, Ocultar' }).click();
    await expect(page.locator('#play')).toHaveAttribute('aria-disabled', 'false');
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const mixer = page.getByRole('complementary', { name: 'Mixer' });
    await expect(mixer.getByRole('button', { name: 'Flute Mudo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(mixer.getByRole('button', { name: 'Violoncello Mudo' })).toHaveAttribute('aria-pressed', 'false');

    // Saved: the Flute's part and staff hidden, and its mute, as the desktop's real-hide-on.mscz
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = unzipSync(readFileSync(await download.path()));
    const mscx = strFromU8(saved['mixer.mscx']);
    expect(mscx).toContain('<isStaffVisible>0</isStaffVisible>');
    expect(mscx.match(/<show>0<\/show>/g)?.length).toBe(1);
    const flute = JSON.parse(strFromU8(saved['audiosettings.json'])).tracks.find((t: { instrumentId: string }) => t.instrumentId === 'flute');
    expect(flute.soloMuteState).toEqual({ mute: true, solo: false });

    // Undo, twice (the staff, then the instrument, as the desktop): the Cello shown last is hidden again
    await page.keyboard.press('Control+Z');
    await page.keyboard.press('Control+Z');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    await expect(panel.getByRole('button', { name: 'Violoncello, Ocultar' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Flute, Ocultar' })).toBeVisible();
    await context.close();
  });

  // Item L5l2: the staves in the Layout panel. An instrument opens to its staves, each with its eye, and "Add staff";
  // the score saved after both is the desktop's (tests/fixtures/layout/real-staff-hide.mscz, without the eids).
  test('the Layout panel: an instrument opens to its staves; Add staff and a staff hidden are saved as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    // The arrow before the Flute's name (VisibilityControls' expand button; the name selects the row, item L5l3)
    const flute = panel.locator('[data-ly="d0"]');
    await expect(flute).toHaveAttribute('aria-expanded', 'false');
    await expect(flute).toHaveAccessibleName('Expandir');
    await flute.click();
    await expect(flute).toHaveAttribute('aria-expanded', 'true');
    await expect(flute).toHaveAccessibleName('Recolher');
    // The staff, by its clef's name in Portuguese (Staff::staffName), with its eye and its settings (item L5l4)
    const staves = panel.getByRole('button', { name: 'Clave de Sol, Visível' });
    await expect(staves).toHaveCount(1);
    await expect(staves).toHaveAttribute('title', 'Ocultar pauta');
    await expect(panel.getByRole('button', { name: 'Configurações: Flute: Clave de Sol' })).toHaveAttribute('aria-haspopup', 'dialog');

    // Add staff: a second treble staff, the score not saved; then its eye hides it
    await panel.getByRole('button', { name: 'Adicionar pauta' }).click();
    await expect(staves).toHaveCount(2);
    await expect(page.getByRole('tab', { name: /mixer/ })).toHaveAccessibleName(/Não salvo/);
    await staves.nth(1).click();
    const hidden = panel.getByRole('button', { name: 'Clave de Sol, Ocultar' });
    await expect(hidden).toHaveAttribute('title', 'Exibir pauta');
    await expect(panel.getByRole('button', { name: 'Flute, Visível' })).toBeVisible();

    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const clean = (files: Record<string, Uint8Array>, name: string) => strFromU8(files[name]).replace(/<eid>[^<]*<\/eid>/g, '');
    const real = unzipSync(readFileSync('tests/fixtures/layout/real-staff-hide.mscz'));
    expect(clean(unzipSync(readFileSync(await download.path())), 'mixer.mscx')).toBe(clean(real, 'real-add-copy.mscx'));

    // Undo, twice: the staff shown, then gone
    await page.keyboard.press('Control+Z');
    await page.keyboard.press('Control+Z');
    await expect(staves).toHaveCount(1);
    // The Flute hidden, then its staff's eye: the Flute shown again (StaffTreeItem shows its instrument)
    await panel.getByRole('button', { name: 'Flute, Visível' }).click();
    await expect(panel.getByRole('button', { name: 'Clave de Sol, Ocultar' })).toBeVisible();
    await panel.getByRole('button', { name: 'Clave de Sol, Ocultar' }).click();
    await expect(panel.getByRole('button', { name: 'Flute, Visível' })).toBeVisible();
    await expect(staves).toHaveCount(1);
    await context.close();
  });

  // Item L5l3: the Layout panel's control bar and the eye in a part. Rows are selected by their names; the arrows move
  // the selection (instruments, or staves of one instrument) and Remove (or Delete) removes it, asking first for
  // instruments of a score with parts; the score saved after removing the Flute is the desktop's
  // (tests/fixtures/layout/real-parts-remove.mscz); in a part, the eye of an instrument it has not adds it.
  test('the Layout panel: the selection moves up and is removed, as the desktop saves it; in a part, an instrument it has not is added', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-parts-openall.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    const names = () => panel.locator('.ly-part > .ly-row .ly-name').allTextContents();
    const up = panel.locator('[data-ly="up"]');
    const down = panel.locator('[data-ly="down"]');
    const remove = panel.locator('[data-ly="rm"]');
    // Nothing selected: the arrows and Remove are off
    for (const button of [up, down, remove]) await expect(button).toHaveAttribute('aria-disabled', 'true');

    // The Piano selected (its name, pressed) and moved up; Undo puts it back
    const piano = panel.getByRole('button', { name: 'Piano', exact: true });
    await piano.click();
    await expect(piano).toHaveAttribute('aria-pressed', 'true');
    await expect(down).toHaveAttribute('aria-disabled', 'true');
    await expect(up).toHaveAccessibleName('Mover instrumentos selecionados para cima');
    await up.click();
    await expect.poll(names).toEqual(['Piano', 'Flute']);
    await expect(panel.getByRole('button', { name: 'Piano', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(up).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Control+Z');
    await expect.poll(names).toEqual(['Flute', 'Piano']);

    // The Piano's bass staff selected and moved up, then removed with Delete
    await panel.locator('[data-ly="d1"]').click();
    await panel.getByRole('button', { name: 'Clave de Fá', exact: true }).click();
    await expect(up).toHaveAccessibleName('Mover as pautas selecionadas para cima');
    await up.click();
    const staves = () => panel.locator('.ly-staff .ly-name').allTextContents();
    await expect.poll(staves).toEqual(['Clave de Fá', 'Clave de Sol']);
    await page.keyboard.press('Delete');
    await expect.poll(staves).toEqual(['Clave de Sol']);
    // The last staff left cannot go
    await panel.getByRole('button', { name: 'Clave de Sol', exact: true }).click();
    await expect(remove).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Control+Z');
    await page.keyboard.press('Control+Z');
    await expect.poll(staves).toEqual(['Clave de Sol', 'Clave de Fá']);

    // The Flute removed: the score has parts, so the app asks first; No keeps it, Yes removes it and its part
    await panel.getByRole('button', { name: 'Flute', exact: true }).click();
    await remove.click();
    const question = page.getByRole('dialog', { name: 'Tem certeza de que deseja excluir o instrumento selecionado?' });
    await expect(question).toContainText('Isso removerá o instrumento da partitura completa e de todas as partituras parciais.');
    await question.getByRole('button', { name: 'Não' }).click();
    await expect.poll(names).toEqual(['Flute', 'Piano']);
    await remove.click();
    await question.getByRole('button', { name: 'Sim' }).click();
    await expect.poll(names).toEqual(['Piano']);
    await expect(page.getByRole('tab', { name: /^Flute/ })).toHaveCount(0);
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const clean = (files: Record<string, Uint8Array>, name: string) =>
      strFromU8(files[name]).replace(/<eid>[^<]*<\/eid>/g, '').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    const ours = unzipSync(readFileSync(await download.path()));
    const real = unzipSync(readFileSync('tests/fixtures/layout/real-parts-remove.mscz'));
    expect(clean(ours, 'real-parts-openall.mscx')).toBe(clean(real, 'real-parts-openall.mscx'));
    expect(clean(ours, 'Excerpts/0_Piano/0_Piano.mscx')).toBe(clean(real, 'Excerpts/0_Piano/0_Piano.mscx'));
    await page.keyboard.press('Control+Z');
    await expect.poll(names).toEqual(['Flute', 'Piano']);

    // In the Flute's part, the Piano is listed hidden; its eye adds it to the part
    await page.getByRole('tab', { name: /^Flute/ }).click();
    const pianoEye = panel.getByRole('button', { name: 'Piano, Ocultar' });
    await expect(pianoEye).toHaveAttribute('title', 'Adicionar instrumento');
    await pianoEye.click();
    await expect(panel.getByRole('button', { name: 'Piano, Visível' })).toBeVisible();
    await expect(panel.locator('[data-ly="d1"]')).toBeVisible();
    await context.close();
  });

  // Item L5l7: dragging in the Layout panel. The row dragged moves in the list each time its centre enters another row
  // that takes it, and the drop does on the score only the last of those moves, as the desktop's endActiveDrag: the
  // Violoncello of real-sys-add.mscz dragged up past its system markings and then past the Flute is saved as the desktop
  // saved it after the same drag (tests/fixtures/layout/real-drag-sys.mscz, a pen drag in the app); one row up is the
  // arrow's move (real-move-up.mscz, which the desktop's drag of the Flute down also saves). On a touch screen the row
  // is held first (a swipe scrolls), and "Select several" selects more than one row.
  test('the Layout panel: rows dragged with the mouse and on a touch screen, saved as the desktop saves them; Select several', async ({ browser }) => {
    const clean = (files: Record<string, Uint8Array>, name: string) => strFromU8(files[name]).replace(/<eid>[^<]*<\/eid>/g, '');
    const save = async (page: Page, real: string, name: string) => {
      await page.locator('#score').focus();
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
      expect(clean(unzipSync(readFileSync(await download.path())), name)).toBe(clean(unzipSync(readFileSync(real)), name));
    };
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    const names = () => panel.locator('.ly-list .ly-name').allTextContents();
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const centre = async (name: string) => {
      // The name of a row (the top system markings' is not a button)
      const box = (await panel.locator('.ly-name').getByText(name, { exact: true }).first().boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const mouseDrag = async (name: string, to: string, dy: number, end = true) => {
      const from = await centre(name);
      const target = await centre(to);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x, target.y + dy, { steps: 24 });
      if (end) await page.mouse.up();
    };
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Violoncello']);
    // No "Select several" with a mouse: Ctrl and Shift select more than one
    await expect(panel.locator('[data-ly="multi"]')).toHaveCount(0);

    // The Violoncello dragged up onto the Flute: the arrow's move, with its name in Undo; nothing is selected by it
    await mouseDrag('Violoncello', 'Flute', 0, false);
    await expect(panel.locator('.ly-dragging .ly-name')).toHaveText('Violoncello');
    await expect.poll(names).toEqual(['Andamento', 'Violoncello', 'Flute']);
    await page.mouse.up();
    await expect(panel.locator('.ly-dragging')).toHaveCount(0);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Mover instrumentos’');
    await expect.poll(names).toEqual(['Andamento', 'Violoncello', 'Flute']);
    await expect(panel.locator('.ly-sel[aria-pressed="true"]')).toHaveCount(0);
    await save(page, 'tests/fixtures/layout/real-move-up.mscz', 'mixer.mscx');
    await page.keyboard.press('Control+Z');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Violoncello']);

    // The top system markings take no row (SystemObjectsLayerTreeItem::canAcceptDrop), and Escape puts the row back
    await mouseDrag('Flute', 'Andamento', 0);
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Violoncello']);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer');
    await mouseDrag('Flute', 'Violoncello', 0, false);
    await expect.poll(names).toEqual(['Andamento', 'Violoncello', 'Flute']);
    await page.keyboard.press('Escape');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Violoncello']);
    await page.mouse.up();
    await expect(panel).toBeVisible();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer');

    // A staff dragged among its instrument's staves: an instrument dragged closes to its row first
    await openShort(page, 'tests/fixtures/editor/real-parts-openall.mscz');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Piano']);
    await panel.locator('[data-ly="d1"]').click();
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Piano', 'Clave de Sol', 'Clave de Fá']);
    await mouseDrag('Clave de Fá', 'Clave de Sol', 0);
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Piano', 'Clave de Fá', 'Clave de Sol']);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Mover pautas’');
    await save(page, 'tests/fixtures/layout/real-parts-staff-up.mscz', 'real-parts-openall.mscx');
    await page.keyboard.press('Control+Z');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Piano', 'Clave de Sol', 'Clave de Fá']);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer');
    await mouseDrag('Piano', 'Flute', 0);
    await expect.poll(names).toEqual(['Andamento', 'Piano', 'Flute']);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Mover instrumentos’');
    await page.keyboard.press('Control+Z');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Piano']);

    // Past the system markings and then the Flute: only the last move is done, as the desktop does it
    await openShort(page, 'tests/fixtures/layout/real-sys-add.mscz');
    await expect.poll(names).toEqual(['Andamento', 'Flute', 'Andamento', 'Violoncello']);
    await mouseDrag('Violoncello', 'Flute', -4);
    await expect.poll(names).toEqual(['Andamentos', 'Violoncello', 'Marcações de sistema', 'Flute']);
    await save(page, 'tests/fixtures/layout/real-drag-sys.mscz', 'real-sys-add.mscx');
    await context.close();

    // On a touch screen (a tablet)
    const touch = await browser.newContext({ locale: 'pt-BR', viewport: { width: 820, height: 1180 }, hasTouch: true });
    const tablet = await touch.newPage();
    await start(tablet);
    await openShort(tablet, 'tests/fixtures/playback/mixer.mscz');
    await tablet.locator('#rail').getByRole('button', { name: 'Layout' }).tap();
    const tpanel = tablet.getByRole('complementary', { name: 'Layout' });
    const tnames = () => tpanel.locator('.ly-list .ly-name').allTextContents();
    await expect.poll(tnames).toEqual(['Andamento', 'Flute', 'Violoncello']);
    const tname = (name: string) => tpanel.getByRole('button', { name, exact: true });

    // "Select several": each tap adds a row or takes it away; off, a tap selects one row again
    const multi = tpanel.getByRole('button', { name: 'Selecionar vários' });
    await expect(multi).toHaveAttribute('aria-pressed', 'false');
    await multi.tap();
    await expect(multi).toHaveAttribute('aria-pressed', 'true');
    await tname('Flute').tap();
    await tname('Violoncello').tap();
    await expect(tname('Flute')).toHaveAttribute('aria-pressed', 'true');
    await expect(tname('Violoncello')).toHaveAttribute('aria-pressed', 'true');
    await expect(tpanel.locator('[data-ly="rm"]')).not.toHaveAttribute('aria-disabled', 'true');
    await tname('Flute').tap();
    await expect(tname('Flute')).toHaveAttribute('aria-pressed', 'false');
    await multi.tap();
    await tname('Flute').tap();
    await expect(tname('Flute')).toHaveAttribute('aria-pressed', 'true');
    await expect(tname('Violoncello')).toHaveAttribute('aria-pressed', 'false');

    const cdp = await touch.newCDPSession(tablet);
    const tcentre = async (name: string) => {
      const box = (await tname(name).boundingBox())!;
      return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    };
    const touchDrag = async (name: string, to: string, hold: number) => {
      const from = await tcentre(name);
      const target = await tcentre(to);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      await tablet.waitForTimeout(hold);
      for (let i = 1; i <= 12; i++) {
        const y = Math.round(from.y + ((target.y - from.y) * i) / 12);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x, y }] });
        await tablet.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    // A swipe without holding is not a drag
    await touchDrag('Violoncello', 'Flute', 0);
    await tablet.waitForTimeout(300);
    await expect.poll(tnames).toEqual(['Andamento', 'Flute', 'Violoncello']);
    // Held, the row lifts and is dragged
    await touchDrag('Violoncello', 'Flute', 500);
    await expect.poll(tnames).toEqual(['Andamento', 'Violoncello', 'Flute']);
    await expect(tablet.locator('[data-a="action://notation/undo"]').first()).toHaveAttribute('aria-label', 'Desfazer ‘Mover instrumentos’');
    await touch.close();
  });

  // Item L5l4: the settings in the Layout panel. The cog of an instrument and of a staff opens their settings; each
  // change is an undoable change, and the scores saved are the desktop's (tests/fixtures/layout/real-inst-settings.mscz
  // and real-part-settings.mscz, without the eids and the links' ids); in a part, "Reset all formatting" asks first.
  test('the Layout panel: the settings of an instrument and of a staff, saved as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const clean = (files: Record<string, Uint8Array>, name?: string) =>
      strFromU8(files[name ?? Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!])
        .replace(/<eid>[^<]*<\/eid>/g, '')
        .replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    const save = async () => {
      await page.locator('#score').focus();
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
      return unzipSync(readFileSync(await download.path()));
    };
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    const popup = page.getByRole('dialog', { name: 'Configurações: Flute' });

    // The Flute's settings: its names, changed when the editing finishes (Enter), and "Always hide"; "Replace
    // instrument" is the Instruments dialog, not here yet
    const cog = panel.locator('[data-ly="s0"]');
    await expect(cog).toHaveAccessibleName('Configurações: Flute');
    await expect(cog).toHaveAttribute('aria-expanded', 'false');
    await cog.click();
    await expect(cog).toHaveAttribute('aria-expanded', 'true');
    await popup.getByLabel('Nome na pauta principal').fill('Flauta');
    await popup.getByLabel('Nome na pauta principal').press('Enter');
    await expect(panel.getByRole('button', { name: 'Flauta', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: /mixer/ })).toHaveAccessibleName(/Não salvo/);
    await popup.getByLabel('Nome abreviado').fill('Fl.');
    await popup.getByLabel('Nome abreviado').press('Enter');
    await expect(popup.getByLabel('Nome abreviado')).toHaveValue('Fl.');
    await popup.getByRole('radio', { name: 'Sempre ocultar' }).check();
    await expect(popup.getByRole('radio', { name: 'Sempre ocultar' })).toBeChecked();
    await expect(popup.getByRole('button', { name: 'Substituir instrumento' })).not.toHaveAttribute('aria-disabled', 'true');
    // Escape closes the settings, and the focus goes back to the cog; the panel stays
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(panel).toBeVisible();
    let ours = await save();
    expect(clean(ours)).toBe(clean(unzipSync(readFileSync('tests/fixtures/layout/real-inst-settings.mscz'))));
    // Undo, with the settings open: "Auto" again, as the engine has it
    await cog.click();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Z');
    await expect(page.getByRole('dialog', { name: 'Configurações: Flauta' }).getByRole('radio', { name: 'Automático' })).toBeChecked();
    // The cog again closes them
    await cog.click();
    await expect(page.getByRole('dialog', { name: 'Configurações: Flauta' })).toBeHidden();
    await expect(cog).toHaveAttribute('aria-expanded', 'false');

    // The staff's settings: one staff type (off, saying why), small and the others; "Create a linked staff" closes
    // them and adds "[LIGAÇÃO] Clave de Sol"
    await panel.locator('[data-ly="d0"]').click();
    await panel.getByRole('button', { name: 'Configurações: Flauta: Clave de Sol' }).click();
    const staffPopup = page.getByRole('dialog', { name: 'Configurações: Flauta: Clave de Sol' });
    await expect(staffPopup.getByRole('combobox')).toBeDisabled();
    await staffPopup.getByRole('checkbox', { name: 'Pauta pequena' }).check();
    await expect(staffPopup.getByRole('checkbox', { name: 'Pauta pequena' })).toBeChecked();
    await staffPopup.getByRole('button', { name: 'Criar uma pauta vinculada' }).click();
    await expect(staffPopup).toBeHidden();
    await expect(panel.getByRole('button', { name: '[LIGAÇÃO] Clave de Sol', exact: true })).toBeVisible();
    await context.close();
  });

  // Item L5l8: the staff type, compared with the desktop. In guitar-drums.mscz (an acoustic guitar and a drum kit), the
  // guitar's staff offers the standard type and the tablatures of up to 6 strings, the drum kit's the standard and the
  // percussion ones, as the desktop's dropdowns; the guitar's to "Tab. 6-cord. comum" saves real-tab.mscz.
  test('the Layout panel: a staff type changed, saved as the desktop saves it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const clean = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]).replace(/<eid>[^<]*<\/eid>/g, '');
    await openShort(page, 'tests/fixtures/staff-type/guitar-drums.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    const options = (popup: ReturnType<typeof page.getByRole>) =>
      popup.getByRole('combobox').locator('option').evaluateAll((items) => items.map((o) => o.textContent));
    await panel.locator('[data-ly="d1"]').click();
    await panel.getByRole('button', { name: 'Configurações: Drum Kit: Clave de Fá' }).click();
    const drums = page.getByRole('dialog', { name: 'Configurações: Drum Kit: Clave de Fá' });
    await expect(drums.getByRole('combobox')).toHaveValue('4');
    await expect.poll(() => options(drums)).toEqual(['Normal', 'Perc. 1 linha', 'Perc. 2 linhas', 'Perc. 3 linhas', 'Perc. 5 linhas']);
    await page.keyboard.press('Escape');
    await panel.locator('[data-ly="d0"]').click();
    await panel.getByRole('button', { name: 'Configurações: Acoustic Guitar: Clave de Sol' }).click();
    const guitar = page.getByRole('dialog', { name: 'Configurações: Acoustic Guitar: Clave de Sol' });
    await expect.poll(() => options(guitar)).toHaveLength(15);
    await guitar.getByRole('combobox').selectOption({ label: 'Tab. 6-cord. comum' });
    await expect(page.getByRole('tab', { name: /guitar-drums/ })).toHaveAccessibleName(/Não salvo/);
    await page.keyboard.press('Escape');
    await expect(guitar).toBeHidden();
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    expect(clean(unzipSync(readFileSync(await download.path())))).toBe(clean(unzipSync(readFileSync('tests/fixtures/staff-type/real-tab.mscz'))));
    await context.close();
  });

  // Item L5l9: the Layout panel's "More options" (LayoutPanelContextMenuModel), in English as the desktop's runs
  // (.cache/leve/l5l9/runs.ps1): Collapse and Expand all instruments, and "Instrument ordering", whose orders for
  // mixer.mscz (no order) end with the score's own "(Customized)" checked after an empty row, as the desktop's menu
  // shows it; Orchestra sets the order only (real-order-orch.mscz), and the menu checks it then.
  test('the Layout panel: More options expands and collapses all, and sets the instrument ordering as the desktop saves it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page, 'Ready.');
    const clean = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]).replace(/<eid>[^<]*<\/eid>/g, '');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    await expect(panel.locator('[data-ly="d0"]')).toHaveAttribute('aria-expanded', 'false');
    const more = panel.getByRole('button', { name: 'More options' });
    const menu = page.getByRole('menu', { name: 'More options' });
    await more.click();
    await expect(menu.getByRole('menuitem')).toHaveText(['Instrument ordering', 'Collapse all instruments', 'Expand all instruments']);
    await menu.getByRole('menuitem', { name: 'Expand all instruments' }).click();
    await expect(panel.locator('[data-ly="d0"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.locator('[data-ly="d1"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('button', { name: 'Add staff' })).toHaveCount(2);
    await more.click();
    await menu.getByRole('menuitem', { name: 'Collapse all instruments' }).click();
    await expect(panel.locator('[data-ly="d0"]')).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('button', { name: 'Add staff' })).toHaveCount(0);

    // Instrument ordering: the repository's orders, Custom, and the score's own (no name) customized and checked
    await more.click();
    await menu.getByRole('menuitem', { name: 'Instrument ordering' }).click();
    const orders = page.getByRole('menu', { name: 'Instrument ordering' });
    const names = [
      'Orchestra', 'Choir', 'Marching Band', 'Big Band', 'Jazz Combo', 'Rock Band', 'Concert Band', 'Brass Band', 'Woodwind Ensemble',
      'Brass Ensemble', 'String Ensemble', 'Custom', '(Customized)',
    ];
    await expect(orders.getByRole('menuitemcheckbox')).toHaveText(names);
    await expect(orders.getByRole('menuitemcheckbox', { name: '(Customized)' })).toHaveAttribute('aria-checked', 'true');
    await expect(orders.getByRole('separator')).toHaveCount(1);
    await orders.getByRole('menuitemcheckbox', { name: 'Orchestra' }).click();
    await expect(page.getByRole('tab', { name: /mixer/ })).toHaveAccessibleName(/Not saved/);
    await more.click();
    await menu.getByRole('menuitem', { name: 'Instrument ordering' }).click();
    await expect(orders.getByRole('menuitemcheckbox', { name: 'Orchestra' })).toHaveAttribute('aria-checked', 'true');
    await expect(orders.getByRole('menuitemcheckbox', { name: '(Customized)' })).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    expect(clean(unzipSync(readFileSync(await download.path())))).toBe(clean(unzipSync(readFileSync('tests/fixtures/layout/real-order-orch.mscz'))));
    await context.close();
  });

  // Item L5l5: the system markings in the Layout panel. The top row ("Andamento", the score's tempo) is neither selected
  // nor moved; its cog hides its tempo (the score saved is real-sys-hide.mscz's); Add > System markings puts a row on
  // the Violoncello, which moves down below the bottom staff (real-sys-down.mscz) and is removed with Delete.
  test('the Layout panel: the system markings are added, moved, removed and hidden, saved as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const main = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]).replace(/<eid>[^<]*<\/eid>/g, '');
    const save = async () => {
      await page.locator('#score').focus();
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
      return unzipSync(readFileSync(await download.path()));
    };
    const real = (name: string) => unzipSync(readFileSync(`tests/fixtures/layout/${name}`));
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    // The rows: the top system markings, then the instruments
    const order = () => panel.locator('.ly-list > li').evaluateAll((items) => items.map((li) => li.querySelector('.ly-name')?.textContent));
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);
    const top = panel.locator('.ly-layer').first();
    await expect(top.getByRole('button', { name: 'Andamento', exact: true })).toHaveCount(0);
    await expect(top.locator('.ly-fixed')).toHaveAttribute('title', /ficam lá/);

    // Its cog: "Display at this position on the score", the tempo with its eye; hidden, the row says so
    await panel.getByRole('button', { name: 'Configurações: Andamento' }).click();
    const popup = page.getByRole('dialog', { name: 'Configurações: Andamento' });
    await expect(popup.getByText('Exibir nesta posição na partitura')).toBeVisible();
    await popup.getByRole('button', { name: 'Andamento, Visível' }).click();
    await expect(popup.getByRole('button', { name: 'Andamento, Ocultar' })).toHaveAttribute('title', 'Tornar marcação(ões) do sistema visíveis');
    await expect.poll(order).toEqual(['Marcações de sistema escondidas', 'Flute', 'Violoncello']);
    await expect(page.getByRole('tab', { name: /mixer/ })).toHaveAccessibleName(/Não salvo/);
    await page.keyboard.press('Escape');
    expect(main(await save())).toBe(main(real('real-sys-hide.mscz')));
    await page.keyboard.press('Control+Z');
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);

    // Add > System markings: on the Violoncello, the first instrument without ("New instrument" is the Instruments dialog)
    const add = panel.getByRole('button', { name: 'Adicionar instrumentos ou marcações de sistema' });
    await add.click();
    const menu = page.getByRole('menu', { name: 'Adicionar instrumentos ou marcações de sistema' });
    await expect(menu.getByRole('menuitem', { name: 'Novo instrumento' })).not.toHaveAttribute('aria-disabled', 'true');
    await menu.getByRole('menuitem', { name: 'Marcações do sistema (andamento, marcações de ensaio etc.)' }).click();
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Andamento', 'Violoncello']);
    // Now one row for each instrument: no more
    await add.click();
    await expect(menu.getByRole('menuitem', { name: /Marcações do sistema/ })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');

    // Selected and moved down, below the bottom staff: the arrows say what they move
    const row = panel.getByRole('button', { name: 'Andamento', exact: true });
    await row.click();
    const down = panel.locator('[data-ly="down"]');
    await expect(down).toHaveAccessibleName('Mover marcações do sistema selecionado para baixo');
    await down.click();
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello', 'Andamento']);
    await expect(panel.getByRole('button', { name: 'Andamento', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(down).toHaveAttribute('aria-disabled', 'true');
    expect(main(await save())).toBe(main(real('real-sys-down.mscz')));

    // Removed with Delete; Undo brings it back
    await panel.getByRole('button', { name: 'Andamento', exact: true }).click();
    await page.keyboard.press('Delete');
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);
    await page.keyboard.press('Control+Z');
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello', 'Andamento']);
    await context.close();
  });

  // Item L5l6: the Instruments dialog. Add > New instrument: the Oboe, then the Violin of "Strings - Bowed", go into
  // "Your score" where the desktop put them (its score order none, so "(Customized)"), and OK saves the desktop's file;
  // then the order Orchestra, the Horn in F and the Violoncello made soloist; and the Flute's "Replace instrument" with
  // the Clarinet in B♭. In Brazilian Portuguese (item L5l11): the names translated, downloaded when the dialog first
  // opens, and the files the desktop saved in Portuguese (real-pt-*; the English ones are part 13 of check-playback.mjs).
  test('the Instruments dialog: instruments added, the order, a soloist and Replace instrument, saved as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const namesFiles: string[] = [];
    context.on('request', (request) => {
      if (/\/assets\/instruments\.\w+\.data-[\w-]+\.js$/.test(request.url())) namesFiles.push(request.url());
    });
    const page = await context.newPage();
    await start(page);
    const main = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]).replace(/<eid>[^<]*<\/eid>/g, '');
    const save = async () => {
      await page.locator('#score').focus();
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
      return unzipSync(readFileSync(await download.path()));
    };
    const real = (name: string) => unzipSync(readFileSync(`tests/fixtures/layout/${name}`));
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    const order = () => panel.locator('.ly-list > li').evaluateAll((items) => items.map((li) => li.querySelector('.ly-name')?.textContent));
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);
    expect(namesFiles).toEqual([]);
    const openDialog = async () => {
      await panel.getByRole('button', { name: 'Adicionar instrumentos ou marcações de sistema' }).click();
      await page.getByRole('menu', { name: 'Adicionar instrumentos ou marcações de sistema' }).getByRole('menuitem', { name: 'Novo instrumento' }).click();
      return page.getByRole('dialog', { name: 'Adicionar ou remover instrumentos' });
    };
    let dialog = await openDialog();
    const lists = () => ({
      families: dialog.getByRole('listbox', { name: 'Família' }),
      instruments: dialog.getByRole('listbox', { name: 'Instrumentos' }),
      score: dialog.getByRole('listbox', { name: 'Sua partitura' }),
    });
    const row = (list: Locator, name: string | RegExp) => list.locator('.inst-row', { has: page.locator('.inst-name', { hasText: name }) });
    const names = (list: Locator) => list.locator('.inst-name').allTextContents();
    // At first: Common, the first family, the score's instruments and its order, "(Customized)"
    expect(namesFiles.map((u) => /instruments\.(\w+)\.data/.exec(u)?.[1])).toEqual(['pt']);
    await expect(row(lists().families, 'Madeiras')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => names(lists().score)).toEqual(['Flute', 'Violoncello']);
    await expect(dialog.getByRole('combobox', { name: 'Ordem:' })).toHaveValue(/\d+/);
    expect(await dialog.getByRole('combobox', { name: 'Ordem:' }).locator('option:checked').textContent()).toBe('Ordem:  (Personalizado)');
    const add = dialog.getByRole('button', { name: 'Adicionar instrumentos selecionados à partitura' });
    await expect(add).toBeDisabled();
    await row(lists().instruments, /^Oboé$/).click();
    await expect(dialog.getByText('Oboé padrão de concerto.')).toBeVisible();
    await add.click();
    await row(lists().families, 'Cordas Friccionadas').click();
    await row(lists().instruments, /^Violino$/).dblclick();
    await expect.poll(() => names(lists().score)).toEqual(['Violino', 'Flute', 'Violoncello', 'Oboé']);
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(order).toEqual(['Andamento', 'Violino', 'Flute', 'Violoncello', 'Oboé']);
    expect(main(await save())).toBe(main(real('real-pt-dlg-add.mscz')));
    await page.keyboard.press('Control+Z');
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);

    // The order Orchestra, the Horn in F of "Brass", and the Violoncello made soloist
    dialog = await openDialog();
    await dialog.getByRole('combobox', { name: 'Ordem:' }).selectOption({ label: 'Ordem: Orquestra' });
    await row(lists().families, 'Metais').click();
    await row(lists().instruments, /^Trompa em F$/).click();
    await add.click();
    await expect.poll(() => names(lists().score)).toEqual(['Flute', 'Trompa em F', 'Violoncello']);
    await row(lists().score, 'Violoncello').click();
    await dialog.getByRole('button', { name: 'Definir como solista' }).click();
    await expect.poll(() => names(lists().score)).toEqual(['Flute', 'Trompa em F', 'Solista: Violoncello']);
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Trompa em F', 'Violoncello']);
    expect(main(await save())).toBe(main(real('real-pt-dlg-orch.mscz')));
    await page.keyboard.press('Control+Z');
    await expect.poll(order).toEqual(['Andamento', 'Flute', 'Violoncello']);

    // The Flute's "Replace instrument": "Select instrument" on the Flute's family, OK once one is chosen
    await panel.getByRole('button', { name: 'Configurações: Flute' }).click();
    await page.getByRole('dialog', { name: 'Configurações: Flute' }).getByRole('button', { name: 'Substituir instrumento' }).click();
    dialog = page.getByRole('dialog', { name: 'Selecionar instrumento' });
    await expect(row(lists().families, 'Madeiras')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('button', { name: 'OK' })).toBeDisabled();
    await row(lists().instruments, /^Clarinete em B/).click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(order).toEqual(['Andamento', 'Clarinete', 'Violoncello']);
    expect(namesFiles.length).toBe(1);
    expect(main(await save())).toBe(main(real('real-pt-replace.mscz')));
    await context.close();
  });

  // Item L5l12: an import gets the instruments' names in the app's language, as the desktop's. In Brazilian
  // Portuguese, a MIDI file: the names' file is downloaded with it (not with a MuseScore file), the instruments get the
  // Portuguese names of the templates, and the file saved is the one the desktop saved in Portuguese (but the platform
  // and the date; with the <open> of the score shown since item L5l13). The import is not saved, as there: "*" in its tab.
  test('an import gets the instruments’ names in the app’s language, as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    const namesFiles: string[] = [];
    context.on('request', (request) => {
      const code = /\/assets\/instruments\.(\w+)\.data-[\w-]+\.js$/.exec(request.url())?.[1];
      if (code) namesFiles.push(code);
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    expect(namesFiles).toEqual([]);
    const shownTab = page.locator('[role="tab"][aria-selected="true"]');
    await expect(shownTab).toHaveText('mixer');
    await openShort(page, 'tests/fixtures/import-names/instrument_channels.mid');
    expect(namesFiles).toEqual(['pt']);
    // NotationProject::displayName (item L5l15): an import shows its suffix, on the tab and in the window's title
    await expect(shownTab).toHaveText('*instrument_channels.mid');
    await expect(page).toHaveTitle('*instrument_channels.mid – Notavia');
    // RecentScoresModel::makeItem (item L5l17): Home shows the suffix of every file that is not a .mscz, and searches it
    await page.getByRole('button', { name: 'Notavia: início' }).click();
    await expect(page.locator('#recent .rec-name')).toHaveText(['instrument_channels.mid', 'mixer']);
    await page.locator('#search').fill('.mid');
    await expect(page.locator('#recent .rec-name')).toHaveText(['instrument_channels.mid']);
    await page.locator('#search').fill('mscz');
    await expect(page.locator('#no-match')).toBeVisible();
    await page.locator('#search').fill('');
    await page.getByRole('navigation', { name: 'Áreas' }).getByRole('button', { name: 'Partitura' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    await expect.poll(() => panel.locator('.ly-list > li .ly-name').allTextContents()).toEqual(expect.arrayContaining(['Violinos', 'Trompete', 'Trombone']));
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const main = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!])
        .replace(/<eid>[^<]*<\/eid>/g, '')
        .replace(/<metaTag name="(platform|creationDate)">[^<]*<\/metaTag>/g, '');
    const real = unzipSync(readFileSync('tests/fixtures/import-names/real-pt-instrument_channels.mid.mscz'));
    expect(main(unzipSync(readFileSync(await download.path())))).toBe(main(real));
    expect(namesFiles).toEqual(['pt']);
    // Saved as a .mscz, it is no longer newly created (markAsSaved): the suffix goes
    await expect(shownTab).toHaveText('instrument_channels');
    await expect(page).toHaveTitle('instrument_channels – Notavia');
    await context.close();
  });

  // Item L5l14: a file of MuseScore 1 looks its instruments up by their names, in the app's language, as the desktop
  // does (recognizeMusicXmlId): the names' file is downloaded before it (not before a file of MuseScore 3), and the
  // Flute, not found among the Portuguese names, is saved as the desktop saved it in Portuguese ("winds").
  test('a file of MuseScore 1 looks its instruments up in the app’s language, as the desktop saves it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    const namesFiles: string[] = [];
    context.on('request', (request) => {
      const code = /\/assets\/instruments\.(\w+)\.data-[\w-]+\.js$/.exec(request.url())?.[1];
      if (code) namesFiles.push(code);
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/canvas/reunion.mscz');
    // A file from before MuseScore 4 shows its suffix, as the desktop's tab showed it (item L5l15)
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('*reunion.mscz');
    // but Home drops the suffix of every .mscz, of any version (RecentScoresModel::makeItem, item L5l17)
    await page.getByRole('button', { name: 'Notavia: início' }).click();
    await expect(page.locator('#recent .rec-name')).toHaveText(['reunion']);
    expect(namesFiles).toEqual([]);
    await openShort(page, 'tests/fixtures/import-names/ms1-flute.mscz');
    expect(namesFiles).toEqual(['pt']);
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const main = (files: Record<string, Uint8Array>) =>
      strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!])
        .replace(/<eid>[^<]*<\/eid>/g, '')
        .replace(/<metaTag name="(platform|creationDate)">[^<]*<\/metaTag>/g, '');
    const saved = main(unzipSync(readFileSync(await download.path())));
    expect(saved).toContain('<instrumentId>wind.group</instrumentId>');
    expect(saved).toBe(main(unzipSync(readFileSync('tests/fixtures/import-names/real-pt-ms1-flute.mscz.mscz'))));
    await context.close();
  });

  // In a part: the instrument's name on the part, its staves hiding together or not, "Never hide" and a voice hidden
  // (the score saved is real-part-settings.mscz's); then "Reset all formatting", Yes, gives the score's instrument back.
  test('the Layout panel: in a part, the settings and Reset all formatting, saved as the desktop saves them', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const clean = (files: Record<string, Uint8Array>, name: string) =>
      strFromU8(files[name]).replace(/<eid>[^<]*<\/eid>/g, '').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    await openShort(page, 'tests/fixtures/editor/real-parts-openall.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    await page.getByRole('tab', { name: /^Piano/ }).click();
    await panel.getByRole('button', { name: 'Configurações: Piano', exact: true }).click();
    const popup = page.getByRole('dialog', { name: 'Configurações: Piano' });
    await popup.getByLabel('Nome na parte da partitura').fill('Klavier');
    await popup.getByLabel('Nome na parte da partitura').press('Enter');
    await expect(panel.getByRole('button', { name: 'Klavier', exact: true })).toBeVisible();
    const together = popup.getByRole('checkbox', { name: /Ocultar pautas em um sistema/ });
    await expect(together).toBeChecked();
    await together.uncheck();
    await expect(together).not.toBeChecked();
    await popup.getByRole('radio', { name: 'Nunca ocultar' }).check();
    // With "Never hide" the checkbox is off
    await expect(together).toBeDisabled();
    await page.keyboard.press('Escape');
    await panel.locator('[data-ly="d1"]').click();
    await panel.getByRole('button', { name: 'Configurações: Klavier: Clave de Sol' }).click();
    const staffPopup = page.getByRole('dialog', { name: 'Configurações: Klavier: Clave de Sol' });
    await expect(staffPopup.getByText('Vozes visíveis na pauta')).toBeVisible();
    await staffPopup.getByRole('checkbox', { name: '2', exact: true }).uncheck();
    await expect(staffPopup.getByRole('checkbox', { name: '2', exact: true })).not.toBeChecked();
    await page.keyboard.press('Escape');
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const ours = unzipSync(readFileSync(await download.path()));
    const real = unzipSync(readFileSync('tests/fixtures/layout/real-part-settings.mscz'));
    expect(clean(ours, 'real-parts-openall.mscx')).toBe(clean(real, 'real-parts-openall.mscx'));
    expect(clean(ours, 'Excerpts/1_Piano/1_Piano.mscx')).toBe(clean(real, 'Excerpts/1_Piano/1_Piano.mscx'));

    // Reset all formatting: the settings close, the desktop's question; Yes gives back the score's Piano
    await panel.getByRole('button', { name: 'Configurações: Klavier', exact: true }).click();
    await page.getByRole('dialog', { name: 'Configurações: Klavier' }).getByRole('button', { name: 'Redefinir todas as formatações' }).click();
    const question = page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir todas as formatações?' });
    await expect(question).toContainText('Esta ação não pode ser desfeita');
    await question.getByRole('button', { name: 'Sim' }).click();
    await expect(panel.getByRole('button', { name: 'Piano', exact: true })).toBeVisible();
    await context.close();
  });

  // Item L5l3: an instrument removed while the score plays leaves the audio engine and the mixer (PlaybackController's
  // removeTrack, on the playback model's trackRemoved); the other goes on playing, and Undo brings its track back.
  test('the Layout panel: an instrument removed while playing leaves the mixer, and the other plays on', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    await page.locator('#rail').getByRole('button', { name: 'Layout' }).click();
    const panel = page.getByRole('complementary', { name: 'Layout' });
    await panel.getByRole('button', { name: 'Flute', exact: true }).click();
    await panel.locator('[data-ly="rm"]').click();
    await expect(panel.getByRole('button', { name: 'Flute, Visível' })).toHaveCount(0);
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running');
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.002);
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const mixer = page.getByRole('complementary', { name: 'Mixer' });
    await expect(mixer.getByRole('button', { name: 'Violoncello Mudo' })).toBeVisible();
    await expect(mixer.getByRole('button', { name: 'Flute Mudo' })).toHaveCount(0);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Z');
    await expect(mixer.getByRole('button', { name: 'Flute Mudo' })).toBeVisible();
    await context.close();
  });

  // Item L5v: once nothing played for a while, the audio engine goes (its WebAssembly memory comes back only so), and
  // the next Play links a new one, which goes on from where it paused, with the mixer, the speed and the loop.
  test('the audio engine goes once nothing plays for a while; the next Play goes on from the pause with the mixer, speed and loop', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR' });
    // A second and a half without playing, instead of a minute.
    await context.addInitScript(() => Object.assign(window, { leveAudioIdleMs: 1500 }));
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    const heap = () => page.evaluate(() => (window as unknown as { leveAudioHeap(): Promise<number> }).leveAudioHeap());
    const pieces = () => page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\/sound\/.*\.bin/.test(r.name)).length);
    type Play = { status: string; secs: number; started: boolean; loop: boolean; multiplier: number };
    const state = () => page.evaluate(() => (window as unknown as { levePlayState(): Promise<Play> }).levePlayState());
    // Before the first Play: the cello muted in the Mixer, the speed at 150%, the loop on.
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    const fluteMute = panel.getByRole('region', { name: 'Flute' }).getByRole('button', { name: 'Flute Mudo' });
    await panel.getByRole('region', { name: 'Violoncello' }).getByRole('button', { name: 'Violoncello Mudo' }).click();
    await page.locator('#tempo').click();
    const speed = page.getByRole('spinbutton', { name: 'Velocidade' });
    await speed.fill('150');
    await speed.press('Enter');
    await expect(page.locator('#play-pct')).toHaveText('150%');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();

    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.002);
    expect(await heap()).toBeGreaterThan(0);
    const downloaded = await pieces();
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    const paused = await state();
    const time = await page.locator('#play-time').textContent();
    expect(paused.secs).toBeGreaterThan(1);

    // A second and a half later the audio engine is gone, and the transport stays where it paused.
    await expect.poll(heap, { timeout: 10_000 }).toBe(0);
    expect(await state()).toMatchObject({ status: 'paused', started: false, secs: paused.secs, loop: true, multiplier: 1.5 });
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    await expect(page.locator('#play-time')).toHaveText(time!);
    await expect(page.locator('#play-pct')).toHaveText('150%');
    // Meanwhile the flute muted too, with no audio engine.
    await fluteMute.click();
    await expect(fluteMute).toHaveAttribute('aria-pressed', 'true');

    // Play: a new audio engine, with the sound font kept in the browser (no piece of it downloaded again), going on
    // from the pause with both tracks muted: silence.
    await playAndWait(page);
    expect(await heap()).toBeGreaterThan(0);
    const resumed = await state();
    expect(resumed.secs).toBeGreaterThan(paused.secs - 0.01);
    expect(resumed.secs).toBeLessThan(paused.secs + 3);
    expect(await pieces()).toBe(downloaded);
    await page.waitForTimeout(1000);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    // The flute back: it sounds, at 150%, in the loop.
    await fluteMute.click();
    await page.waitForTimeout(500);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.002);
    expect(await state()).toMatchObject({ status: 'running', loop: true, multiplier: 1.5 });

    // Gone again while paused: Rewind goes back to the start without an audio engine, and Play starts there.
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect.poll(heap, { timeout: 10_000 }).toBe(0);
    await page.getByRole('button', { name: 'Rebobinar' }).click();
    await expect(page.locator('#play-time')).toHaveText('00:00.0');
    await playAndWait(page);
    expect((await state()).secs).toBeLessThan(2);
    await context.close();
  });

  // Item L3k: Preferences > Audio & MIDI > Audio device, as the prototype (item 2e4d) with its fake device list: the
  // browser's devices, the microphone permission and setSinkId are made up here (a real second output is not on the
  // machine that runs the tests), and every setSinkId is recorded.
  test('Preferences > Audio & MIDI > Audio device: the microphone asked when the box opens, the output chosen plays at once, also after the audio engine was let go, and an output unplugged goes back to the default', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      // (only in the page)
      if (!navigator.mediaDevices) return;
      type Fake = { devices: { kind: string; deviceId: string; label: string }[]; permission: string; asked: number; sinks: string[]; refuse: string[] };
      const fake: Fake = {
        devices: [
          { kind: 'audiooutput', deviceId: 'default', label: 'Padrão - Alto-falantes (Realtek(R) Audio)' },
          { kind: 'audiooutput', deviceId: 'a1', label: 'Alto-falantes (Realtek(R) Audio)' },
          { kind: 'audiooutput', deviceId: 'h1', label: 'Fones de ouvido (USB)' },
        ],
        permission: 'prompt',
        asked: 0,
        sinks: [],
        refuse: [],
      };
      const changes = new EventTarget();
      Object.assign(window, { leveAudioIdleMs: 1500, fakeAudio: fake, fakeDeviceChange: () => changes.dispatchEvent(new Event('devicechange')) });
      const media = navigator.mediaDevices;
      media.enumerateDevices = async () =>
        (fake.permission === 'granted' ? fake.devices : [{ kind: 'audiooutput', deviceId: '', label: '' }]) as MediaDeviceInfo[];
      media.getUserMedia = async () => {
        fake.asked += 1;
        fake.permission = 'granted';
        return { getTracks: () => [{ stop() {} }] } as unknown as MediaStream;
      };
      media.addEventListener = ((type: string, listener: EventListener) => changes.addEventListener(type, listener)) as typeof media.addEventListener;
      const query = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (async (descriptor: PermissionDescriptor) =>
        descriptor.name === ('microphone' as PermissionName) ? ({ state: fake.permission, addEventListener() {} } as unknown as PermissionStatus) : query(descriptor)) as typeof navigator.permissions.query;
      const sinkOf = new WeakMap<AudioContext, string>();
      Object.defineProperty(AudioContext.prototype, 'sinkId', { configurable: true, get(this: AudioContext) { return sinkOf.get(this) ?? ''; } });
      Object.defineProperty(AudioContext.prototype, 'setSinkId', {
        configurable: true,
        value(this: AudioContext, id: string) {
          if (fake.refuse.includes(id)) return Promise.reject(new DOMException('not found', 'NotFoundError'));
          fake.sinks.push(id);
          sinkOf.set(this, id);
          return Promise.resolve();
        },
      });
    });
    const page = await context.newPage();
    const fake = () => page.evaluate(() => (window as unknown as { fakeAudio: { asked: number; sinks: string[]; permission: string } }).fakeAudio);
    const kept = () => page.evaluate(() => localStorage.getItem('leve.audio.outputDevice'));
    const heap = () => page.evaluate(() => (window as unknown as { leveAudioHeap(): Promise<number> }).leveAudioHeap());
    await start(page);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Áudio & MIDI' }).click();
      return dialog;
    };
    const optionsOf = (box: Locator) => box.locator('option').allTextContents();

    // Without the permission: "System default" alone, saying why; nothing asked yet
    let dialog = await openPrefs();
    let box = dialog.getByRole('combobox', { name: 'Audio device' });
    await expect(box).toBeEnabled();
    expect(await optionsOf(box)).toEqual(['Padrão do sistema']);
    await expect(box).toHaveAccessibleDescription(/O navegador só mostra os nomes das saídas a um site com permissão para usar o microfone/);
    expect((await fake()).asked).toBe(0);
    // Opening the box asks once; the outputs come, without Chrome's "Default - …" entry
    await box.click();
    await expect.poll(async () => optionsOf(box)).toEqual(['Padrão do sistema', 'Alto-falantes (Realtek(R) Audio)', 'Fones de ouvido (USB)']);
    expect((await fake()).asked).toBe(1);
    await expect(box).toHaveAccessibleDescription('');
    await page.keyboard.press('Escape').catch(() => {});
    // Chosen with no sound running: kept at once, also after Cancel (the desktop's controller keeps it)
    await box.selectOption({ label: 'Fones de ouvido (USB)' });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    expect(JSON.parse((await kept())!)).toEqual({ id: 'h1', name: 'Fones de ouvido (USB)' });
    expect((await fake()).sinks).toEqual([]);

    // The first Play: the new audio context plays to it
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    await playAndWait(page);
    expect((await fake()).sinks).toEqual(['h1']);
    // Changed while it plays: at once, to the default ("") and back
    dialog = await openPrefs();
    box = dialog.getByRole('combobox', { name: 'Audio device' });
    await expect(box).toHaveValue('h1');
    await box.selectOption({ label: 'Padrão do sistema' });
    await expect.poll(async () => (await fake()).sinks).toEqual(['h1', '']);
    expect(await kept()).toBeNull();
    await box.selectOption({ label: 'Fones de ouvido (USB)' });
    await expect.poll(async () => (await fake()).sinks).toEqual(['h1', '', 'h1']);
    // An output the browser can't open: the desktop's message, and the one before stays
    await page.evaluate(() => (window as unknown as { fakeAudio: { refuse: string[] } }).fakeAudio.refuse.push('a1'));
    await box.selectOption({ label: 'Alto-falantes (Realtek(R) Audio)' });
    const error = page.getByRole('dialog', { name: 'Não foi possível abrir o driver deste dispositivo.' });
    await error.getByRole('button', { name: 'OK' }).click();
    await expect(box).toHaveValue('h1');
    expect(JSON.parse((await kept())!).id).toBe('h1');
    await dialog.getByRole('button', { name: 'OK' }).click();

    // Paused, the audio engine goes; the next Play's new audio context plays to the output kept
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect.poll(heap, { timeout: 10_000 }).toBe(0);
    await playAndWait(page);
    expect((await fake()).sinks).toEqual(['h1', '', 'h1', 'h1']);

    // The headphones unplugged while it plays: back to the default, which is kept (nothing written), and the open box shows it
    dialog = await openPrefs();
    box = dialog.getByRole('combobox', { name: 'Audio device' });
    await page.evaluate(() => {
      const w = window as unknown as { fakeAudio: { devices: { deviceId: string }[] }; fakeDeviceChange(): void };
      w.fakeAudio.devices = w.fakeAudio.devices.filter((d) => d.deviceId !== 'h1');
      w.fakeDeviceChange();
    });
    await expect.poll(async () => (await fake()).sinks).toEqual(['h1', '', 'h1', 'h1', '']);
    expect(await kept()).toBeNull();
    await expect(box).toHaveValue('default');
    expect(await optionsOf(box)).toEqual(['Padrão do sistema', 'Alto-falantes (Realtek(R) Audio)']);
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running');

    // Kept after a reload, and Reset preferences puts the default back
    await page.evaluate(() => ((window as unknown as { fakeAudio: { refuse: string[] } }).fakeAudio.refuse = []));
    await box.selectOption({ label: 'Alto-falantes (Realtek(R) Audio)' });
    await expect.poll(async () => (await fake()).sinks.at(-1)).toBe('a1');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    box = dialog.getByRole('combobox', { name: 'Audio device' });
    await expect(box).toHaveValue('a1');
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' }).getByRole('button', { name: 'Redefinir' }).click();
    await expect(dialog.getByRole('combobox', { name: 'Audio device' })).toHaveValue('default');
    expect(await kept()).toBeNull();
    await context.close();
  });

  // A browser without setSinkId (Firefox, Safari): "System default" alone, switched off, saying so; nothing asked.
  test('Preferences > Audio & MIDI > Audio device in a browser that cannot choose the output', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      if (!navigator.mediaDevices) return;
      delete (AudioContext.prototype as unknown as Record<string, unknown>).setSinkId;
      navigator.mediaDevices.getUserMedia = () => {
        throw new Error('asked');
      };
    });
    const page = await context.newPage();
    await start(page);
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Preferências' });
    await dialog.getByRole('tab', { name: 'Áudio & MIDI' }).click();
    const box = dialog.getByRole('combobox', { name: 'Audio device' });
    await expect(box).toBeDisabled();
    await expect(box).toHaveText('Padrão do sistema');
    await expect(box).toHaveAccessibleDescription('Este navegador sempre toca pela saída padrão do sistema. Escolher outra saída funciona no Chrome e no Edge.');
    await context.close();
  });

  // Item L5r: the MIDI devices through Web MIDI, as the prototype (its keys/midi-check.mjs): a fake keyboard and a fake
  // synthesizer in place of navigator.requestMIDIAccess, which keeps what is sent to it.
  type FakeMidi = { asked: number; options: unknown; sent: number[][]; listened(): string[]; opened(): string[] };
  const fakeMidiScript = ({ permission }: { permission: string }) => {
    type Port = { id: string; name: string; manufacturer: string; type: string; state: string; connection: string; onmidimessage?: ((e: { data: Uint8Array }) => void) | null; open(): Promise<Port>; close(): Promise<Port>; send?(data: number[]): void };
    const inputs = new Map<string, Port>();
    const outputs = new Map<string, Port>();
    const sent: number[][] = [];
    let access: { inputs: Map<string, Port>; outputs: Map<string, Port>; sysexEnabled: boolean; onstatechange: ((e: { port: Port }) => void) | null } | null = null;
    const port = (id: string, name: string, type: string): Port => ({
      id, name, manufacturer: 'Test', type, state: 'connected', connection: 'closed', onmidimessage: null,
      open() { this.connection = 'open'; return Promise.resolve(this); },
      close() { this.connection = 'closed'; return Promise.resolve(this); },
      ...(type === 'output' ? { send(data: number[]) { sent.push(Array.from(data)); } } : {}),
    });
    const fake = {
      permission, asked: 0, options: null as unknown, sent,
      add(kind: 'input' | 'output', id: string, name: string) {
        const p = port(id, name, kind);
        (kind === 'input' ? inputs : outputs).set(id, p);
        access?.onstatechange?.({ port: p });
      },
      remove(kind: 'input' | 'output', id: string) {
        const map = kind === 'input' ? inputs : outputs;
        const p = map.get(id)!;
        p.state = 'disconnected';
        map.delete(id);
        access?.onstatechange?.({ port: p });
      },
      key(id: string, bytes: number[]) {
        inputs.get(id)?.onmidimessage?.({ data: new Uint8Array(bytes) });
      },
      listened: () => [...inputs.values()].filter((p) => p.onmidimessage).map((p) => p.id),
      opened: () => [...outputs.values()].filter((p) => p.connection === 'open').map((p) => p.id),
    };
    inputs.set('kbd-1', port('kbd-1', 'Test Keyboard', 'input'));
    outputs.set('synth-1', port('synth-1', 'Test Synth', 'output'));
    outputs.set('gs-1', port('gs-1', 'Microsoft GS Wavetable Synth', 'output'));
    Object.assign(window, { fakeMidi: fake });
    Object.assign(navigator, {
      requestMIDIAccess: (options: unknown) => {
        fake.asked += 1;
        fake.options = options;
        fake.permission = 'granted';
        access ??= { inputs, outputs, sysexEnabled: false, onstatechange: null };
        return Promise.resolve(access);
      },
    });
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (async (d: PermissionDescriptor) =>
      d.name === ('midi' as PermissionName) ? ({ state: fake.permission } as PermissionStatus) : query(d)) as typeof navigator.permissions.query;
  };

  test('Preferences > Audio & MIDI > MIDI input and output: connected at start, chosen at once and kept by OK, a key heard on the first instrument and sent with what plays to the MIDI output', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(fakeMidiScript, { permission: 'granted' });
    const page = await context.newPage();
    const fake = () => page.evaluate(() => {
      const f = (window as unknown as { fakeMidi: FakeMidi }).fakeMidi;
      return { asked: f.asked, listened: f.listened(), opened: f.opened(), sent: f.sent.slice() };
    });
    const key = (bytes: number[]) => page.evaluate((b) => (window as unknown as { fakeMidi: { key(id: string, b: number[]): void } }).fakeMidi.key('kbd-1', b), bytes);
    const clearSent = () => page.evaluate(() => ((window as unknown as { fakeMidi: FakeMidi }).fakeMidi.sent.length = 0));
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}') as { midiInputDevice?: string; midiOutputDevice?: string });
    const peak = () => page.evaluate(() => (window as unknown as { leveAudioPeak(): number }).leveAudioPeak());
    const noteOns = (sent: number[][], pitch?: number) => sent.filter((m) => (m[0] & 0xf0) === 0x90 && m[2] > 0 && (pitch === undefined || m[1] === pitch));
    await start(page);
    // The site has the permission: the keyboard is listened to from the start (the first device), and no output is
    // opened ("No device" by default), as on the desktop
    await expect.poll(async () => (await fake()).listened).toEqual(['kbd-1']);
    expect((await fake()).opened).toEqual([]);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Áudio & MIDI' }).click();
      return dialog;
    };
    const optionsOf = (box: Locator) => box.locator('option').allTextContents();
    let dialog = await openPrefs();
    let input = dialog.getByRole('combobox', { name: 'Entrada MIDI' });
    let output = dialog.getByRole('combobox', { name: 'MIDI output' });
    await expect(input).toBeEnabled();
    expect(await optionsOf(input)).toEqual(['Sem dispositivo', 'Test Keyboard']);
    await expect(input).toHaveValue('kbd-1');
    // The system's software synthesizer left out, as WinMidiOutPort leaves it out
    expect(await optionsOf(output)).toEqual(['Sem dispositivo', 'Test Synth']);
    await expect(output).toHaveValue('-1');
    await expect(input).toHaveAccessibleDescription(/^As teclas tocadas na entrada MIDI soam com o primeiro instrumento da partitura/);
    // Chosen: opened at once; Cancel closes it again and keeps nothing (the desktop's settings transaction)
    await output.selectOption({ label: 'Test Synth' });
    await expect.poll(async () => (await fake()).opened).toEqual(['synth-1']);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect.poll(async () => (await fake()).opened).toEqual([]);
    expect((await kept()).midiOutputDevice).toBeUndefined();
    // Chosen again and OK: kept
    dialog = await openPrefs();
    await dialog.getByRole('combobox', { name: 'MIDI output' }).selectOption({ label: 'Test Synth' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    expect(await kept()).toMatchObject({ midiInputDevice: '', midiOutputDevice: 'synth-1' });
    expect((await fake()).opened).toEqual(['synth-1']);

    // A key with no audio engine starts it, as Play does; the keys after it are heard on the Flute (the first staff)
    // and sent to the MIDI output on its channel, as the audio engine plays them
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await key([0x90, 67, 100]);
    await key([0x80, 67, 0]);
    await expect.poll(() => page.evaluate(() => (window as unknown as { leveAudioHeap(): Promise<number> }).leveAudioHeap()), { timeout: 90_000 }).toBeGreaterThan(0);
    await expect(page.locator('#status')).not.toHaveText(/Preparando|Baixando|Iniciando/, { timeout: 90_000 });
    await expect.poll(async () => {
      await clearSent();
      await key([0x90, 72, 100]);
      await page.waitForTimeout(300);
      return noteOns((await fake()).sent, 72).length;
    }, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(noteOns((await fake()).sent, 72)[0][0]).toBe(0x90);
    await expect.poll(peak, { timeout: 10_000 }).toBeGreaterThan(0.005);
    // Released: its note off goes out too
    await key([0x80, 72, 0]);
    await expect.poll(async () => (await fake()).sent.some((m) => m[1] === 72 && ((m[0] & 0xf0) === 0x80 || ((m[0] & 0xf0) === 0x90 && m[2] === 0)))).toBe(true);
    await expect(page.locator('body')).toHaveAttribute('data-play', 'stopped');

    // Playing: the notes go to the output, the Flute's on channel 1 and the Cello's on channel 2; stopped, all notes off
    await clearSent();
    await playAndWait(page);
    await expect.poll(async () => new Set(noteOns((await fake()).sent).map((m) => m[0] & 0x0f)).size, { timeout: 20_000 }).toBe(2);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect.poll(async () => (await fake()).sent.some((m) => m[0] === 0xb0 && m[1] === 123)).toBe(true);

    // The synthesizer unplugged: closed, nothing sent; plugged in again, opened again (still the one chosen)
    await page.evaluate(() => (window as unknown as { fakeMidi: { remove(k: string, id: string): void } }).fakeMidi.remove('output', 'synth-1'));
    expect((await fake()).opened).toEqual([]);
    await page.evaluate(() => (window as unknown as { fakeMidi: { add(k: string, id: string, n: string): void } }).fakeMidi.add('output', 'synth-1', 'Test Synth'));
    await expect.poll(async () => (await fake()).opened).toEqual(['synth-1']);
    // The keyboard unplugged: "No device", and it stays so when it comes back, as on the desktop
    await page.evaluate(() => (window as unknown as { fakeMidi: { remove(k: string, id: string): void } }).fakeMidi.remove('input', 'kbd-1'));
    await page.evaluate(() => (window as unknown as { fakeMidi: { add(k: string, id: string, n: string): void } }).fakeMidi.add('input', 'kbd-1', 'Test Keyboard'));
    expect((await fake()).listened).toEqual([]);
    dialog = await openPrefs();
    input = dialog.getByRole('combobox', { name: 'Entrada MIDI' });
    await expect(input).toHaveValue('-1');
    await input.selectOption({ label: 'Test Keyboard' });
    await expect.poll(async () => (await fake()).listened).toEqual(['kbd-1']);
    await dialog.getByRole('button', { name: 'OK' }).click();
    expect(await kept()).toMatchObject({ midiInputDevice: 'kbd-1', midiOutputDevice: 'synth-1' });

    // Kept after a reload: both connected at start; Reset preferences: the first input, and no output
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect.poll(async () => (await fake()).opened).toEqual(['synth-1']);
    expect((await fake()).listened).toEqual(['kbd-1']);
    dialog = await openPrefs();
    await expect(dialog.getByRole('combobox', { name: 'MIDI output' })).toHaveValue('synth-1');
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' }).getByRole('button', { name: 'Redefinir' }).click();
    output = dialog.getByRole('combobox', { name: 'MIDI output' });
    await expect(output).toHaveValue('-1');
    expect((await fake()).opened).toEqual([]);
    expect((await fake()).listened).toEqual(['kbd-1']);
    await context.close();
  });

  test('Preferences > Audio & MIDI > MIDI: asked only when the page opens; refused, or without Web MIDI, "No device" alone saying why', async ({ browser }) => {
    // Not asked yet: nothing at start, then the page asks once, without sysex, and the keyboard is listened to
    let context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(fakeMidiScript, { permission: 'prompt' });
    let page = await context.newPage();
    const fake = (p: Page) => p.evaluate(() => {
      const f = (window as unknown as { fakeMidi: FakeMidi }).fakeMidi;
      return { asked: f.asked, options: f.options, listened: f.listened() };
    });
    const openMidi = async (p: Page) => {
      await p.getByRole('menuitem', { name: 'Editar' }).click();
      await p.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = p.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Áudio & MIDI' }).click();
      return dialog;
    };
    await start(page);
    expect(await fake(page)).toEqual({ asked: 0, options: null, listened: [] });
    let dialog = await openMidi(page);
    await expect(dialog.getByRole('combobox', { name: 'Entrada MIDI' })).toHaveValue('kbd-1');
    expect(await fake(page)).toEqual({ asked: 1, options: { sysex: false }, listened: ['kbd-1'] });
    await context.close();

    // Refused: the boxes off, saying where to allow it
    context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      Object.assign(navigator, { requestMIDIAccess: () => Promise.reject(new DOMException('refused', 'NotAllowedError')) });
    });
    page = await context.newPage();
    await start(page);
    dialog = await openMidi(page);
    let input = dialog.getByRole('combobox', { name: 'Entrada MIDI' });
    await expect(input).toHaveAccessibleDescription(/^Este site não tem permissão para usar dispositivos MIDI/);
    await expect(input).toBeDisabled();
    await expect(dialog.getByRole('combobox', { name: 'MIDI output' })).toHaveText('Sem dispositivo');
    await context.close();

    // No Web MIDI (Safari)
    context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      delete (Navigator.prototype as unknown as Record<string, unknown>).requestMIDIAccess;
    });
    page = await context.newPage();
    await start(page);
    dialog = await openMidi(page);
    input = dialog.getByRole('combobox', { name: 'Entrada MIDI' });
    await expect(input).toBeDisabled();
    await expect(input).toHaveAccessibleDescription(/^Este navegador não dá dispositivos MIDI aos sites/);
    await context.close();
  });

  // Item L7: File > Parts opens a part in a tab after its score's; on it the pages are the part's, and the mixer
  // (and so what plays) has the part's own mute and solo, from Excerpts/<name>/audiosettings.json.
  test('File > Parts: a part opens in its own tab, with its pages and its own mute and solo', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    // The desktop saved this score with both parts open (their <open>): their tabs come with it, after the score's.
    await openShort(page, 'tests/fixtures/folders/real/parts-from-folder.mscz');
    // The score's tab, also once the mixer marks it not saved ("*" and "Não salvo", item L7a)
    const scoreTab = page.getByRole('tab', { name: /^parts-from-folder( Não salvo)?$/ });
    const fluteTab = page.getByRole('tab', { name: 'Flute (parte de parts-from-folder)' });
    const pianoTab = page.getByRole('tab', { name: 'Piano (parte de parts-from-folder)' });
    await expect(page.locator('[role="tab"]')).toHaveText(['parts-from-folder', 'Flute', 'Piano']);
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');
    // The score's own page: Flute and Piano on it.
    const inkScore = await inkOf(page, 0);

    // A part's tab: its page drawn, with less on it than the score's.
    await pianoTab.click();
    await expect(pianoTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score-title')).toHaveText('Piano (parte de parts-from-folder)');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeLessThan(inkScore);

    // The mixer on the part: the Flute muted, as the part's own file says; the Piano plays.
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    await expect(panel.getByRole('button', { name: 'Flute Mudo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.getByRole('button', { name: 'Piano Mudo' })).toHaveAttribute('aria-pressed', 'false');
    // On the score: its own mute and solo (both play).
    await scoreTab.click();
    await expect(panel.getByRole('button', { name: 'Flute Mudo' })).toHaveAttribute('aria-pressed', 'false');
    // A solo on the part goes to the part only.
    await pianoTab.click();
    await panel.getByRole('button', { name: 'Piano Solo' }).click();
    await expect(panel.getByRole('button', { name: 'Piano Solo' })).toHaveAttribute('aria-pressed', 'true');
    await scoreTab.click();
    await expect(panel.getByRole('button', { name: 'Piano Solo' })).toHaveAttribute('aria-pressed', 'false');

    // The part's tab closed: the tab before it shows (NotationSwitchListModel::closeNotation).
    await pianoTab.click();
    await page.getByRole('button', { name: 'Fechar a parte Piano' }).click();
    await expect(pianoTab).toHaveCount(0);
    await expect(fluteTab).toHaveAttribute('aria-selected', 'true');

    // File > Parts: the parts in MuseScore's order, the Flute open; Piano opened again, at the end.
    await page.getByRole('button', { name: 'Partes…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Partes' });
    await expect(dialog.locator('.dlg-check b')).toHaveText(['Flute', 'Piano']);
    await expect(dialog.locator('.dlg-check').first()).toContainText('aberta');
    await expect(dialog.getByRole('button', { name: 'Abrir selecionada' })).toBeDisabled();
    await dialog.getByRole('checkbox', { name: /Piano/ }).check();
    await dialog.getByRole('button', { name: 'Abrir selecionada' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(pianoTab).toHaveAttribute('aria-selected', 'true');
    // Its solo stayed with it.
    await expect(panel.getByRole('button', { name: 'Piano Solo' })).toHaveAttribute('aria-pressed', 'true');

    // Another score in between: the parts' tabs and the solo stay.
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('triumph', { timeout: 60_000 });
    await pianoTab.click();
    await expect(pianoTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[role="tab"]')).toHaveText(['*parts-from-folder', 'Flute', 'Piano', 'triumph']);
    await expect(panel.getByRole('button', { name: 'Piano Solo' })).toHaveAttribute('aria-pressed', 'true');
    // Saved: the solo in the part's own file only.
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = unzipSync(readFileSync(await download.path()));
    const piano = JSON.parse(strFromU8(saved['Excerpts/1_Piano/audiosettings.json']));
    expect(piano.tracks.find((t: { instrumentId: string }) => t.instrumentId === 'piano').soloMuteState).toEqual({ mute: false, solo: true });
    const flute = JSON.parse(strFromU8(saved['Excerpts/0_Flute/audiosettings.json']));
    expect(flute.tracks.every((t: { soloMuteState: { solo: boolean } }) => !t.soloMuteState.solo)).toBe(true);
    const main = JSON.parse(strFromU8(saved['audiosettings.json']));
    expect(main.tracks.every((t: { soloMuteState?: { solo: boolean } }) => !t.soloMuteState?.solo)).toBe(true);
    await context.close();
  });

  // Item L7b: File > Export lists the score and its parts (ExportDialogModel), the part shown selected, and writes each
  // part selected with the desktop's names (ExportProjectScenario); a PDF can have them all in one file, and an audio
  // file plays with the part's own mute.
  test('File > Export of parts: the part shown selected, a file per part with its name, one PDF of all, and the part\'s mute in its audio', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/folders/real/parts-from-folder.mscz');
    await page.getByRole('tab', { name: 'Piano (parte de parts-from-folder)' }).click();
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    const button = page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exportar' });
    const go = dialog.getByRole('button', { name: 'Exportar…' });
    const box = (name: string) => dialog.getByRole('group', { name: 'Selecionar partes para exportar' }).getByRole('checkbox', { name, exact: true });
    /** Every file one click downloads, by name. */
    const downloads = async (count: number, act: () => Promise<unknown>) => {
      const files = new Map<string, Buffer>();
      const all = new Promise<void>((resolve) => {
        page.on('download', async (download) => {
          files.set(download.suggestedFilename(), readFileSync(await download.path()));
          if (files.size === count) resolve();
        });
      });
      await act();
      await all;
      page.removeAllListeners('download');
      return files;
    };

    // The score and its parts, in MuseScore's order; the part shown comes selected.
    await button.click();
    await expect(dialog.getByRole('group', { name: 'Selecionar partes para exportar' }).getByRole('checkbox')).toHaveCount(3);
    await expect(dialog.locator('#export-parts-list .dlg-check')).toHaveText(['Partitura principal', 'Flute', 'Piano']);
    await expect(box('Piano')).toBeChecked();
    await expect(box('Flute')).not.toBeChecked();
    await expect(box('Partitura principal')).not.toBeChecked();
    // One part: the part's name in the file's (askExportPath), and its own music.
    await dialog.getByLabel('Formato:').selectOption('mid');
    const piano = await downloaded(page, () => go.click());
    expect(piano.name).toBe('parts-from-folder-Piano.mid');
    const tracks = (bytes: Buffer) => bytes.toString('latin1').split('MTrk').length - 1;
    // Clear selection, then the score alone: more tracks than the part's.
    await button.click();
    await expect(box('Piano')).toBeChecked(); // kept from the last time (ExportInfo)
    await dialog.getByRole('button', { name: 'Limpar seleção' }).click();
    await expect(go).toBeDisabled();
    await box('Partitura principal').check();
    const score = await downloaded(page, () => go.click());
    expect(score.name).toBe('parts-from-folder.mid');
    expect(tracks(score.bytes)).toBeGreaterThan(tracks(piano.bytes));

    // All of them as PDF: a file each (the score's, then "-<part>"), or one file with all the pages.
    await button.click();
    await dialog.getByRole('button', { name: 'Selecionar tudo' }).click();
    await dialog.getByLabel('Formato:').selectOption('pdf');
    await expect(dialog.getByRole('radio', { name: 'Cada parte em um arquivo separado' })).toBeChecked();
    const pdfs = await downloads(3, () => go.click());
    expect([...pdfs.keys()].sort()).toEqual(['parts-from-folder-Flute.pdf', 'parts-from-folder-Piano.pdf', 'parts-from-folder.pdf']);
    const pages = (bytes: Buffer) => bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    const each = [...pdfs.values()].reduce((sum, bytes) => sum + pages(bytes), 0);
    // The part's title is the work's and the part's (projectWorkTitleAndPartName).
    const titleOf = (bytes: Buffer) => Buffer.from(/\/Title<FEFF([0-9A-Fa-f]*)>/.exec(bytes.toString('latin1'))![1], 'hex').swap16().toString('utf16le');
    expect(titleOf(pdfs.get('parts-from-folder-Flute.pdf')!)).toMatch(/ - Flute$/);
    expect(titleOf(pdfs.get('parts-from-folder.pdf')!)).not.toMatch(/ - Flute/);
    await button.click();
    await dialog.getByRole('radio', { name: 'Todas as partes combinadas em um arquivo' }).check();
    const one = await downloaded(page, () => go.click());
    expect(one.name).toBe('parts-from-folder-Partitura_e_Partes.pdf');
    expect(pages(one.bytes)).toBe(each);
    // PNG has a file per page only: no such choice there.
    await button.click();
    await dialog.getByLabel('Formato:').selectOption('png');
    await expect(dialog.getByRole('radio', { name: 'Todas as partes combinadas em um arquivo' })).toBeHidden();
    await page.keyboard.press('Escape');

    // Item L7d: File > Print of the part shown names the job as that part's PDF ("<work> - Piano"), and gives the
    // page its title back after.
    const windowTitle = await page.title();
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void ((window as unknown as { printed: number }).printed += 1);
    });
    await page.keyboard.press('Control+P');
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    expect(await page.title()).toBe(titleOf(pdfs.get('parts-from-folder-Piano.pdf')!));
    expect(await page.title()).toMatch(/^.+ - Piano$/);
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    expect(await page.title()).toBe(windowTitle);
    await expect(page.locator('#print-root')).toHaveCount(0);

    // Audio, of a score with notes and no parts made (Flute and Cello): the Flute part, not made yet, is made for the
    // export only, with the Cello muted (initNotationSoloMuteState), so its WAV has less in it than the score's.
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    await button.click();
    await expect(dialog.locator('#export-parts-list .dlg-check')).toHaveText(['Partitura principal', 'Flute', 'Violoncello']);
    await box('Flute').check();
    await dialog.getByLabel('Formato:').selectOption('wav');
    const wavs = await downloads(2, () => go.click());
    expect([...wavs.keys()].sort()).toEqual(['real-hide-off-Flute.wav', 'real-hide-off.wav']);
    // Nothing was made in the score: File > Parts still has both not made.
    await page.getByRole('button', { name: 'Partes…' }).click();
    await expect(page.getByRole('dialog', { name: 'Partes' }).locator('.dlg-check')).toHaveCount(2);
    await expect(page.getByRole('dialog', { name: 'Partes' }).getByText('aberta')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tab', { name: /^real-hide-off/ })).toHaveText('real-hide-off');
    const energy = (bytes: Buffer) => {
      let at = 12;
      while (bytes.toString('latin1', at, at + 4) !== 'data') at += 8 + bytes.readUInt32LE(at + 4);
      const data = bytes.subarray(at + 8, at + 8 + bytes.readUInt32LE(at + 4));
      let sum = 0;
      for (let i = 0; i + 4 <= data.length; i += 4) sum += data.readFloatLE(i) ** 2;
      return sum;
    };
    const flute = energy(wavs.get('real-hide-off-Flute.wav')!);
    expect(flute).toBeGreaterThan(0);
    expect(flute).toBeLessThan(energy(wavs.get('real-hide-off.wav')!) * 0.9);
    await context.close();
  });

  // Item L7a: File > Parts makes and edits parts at once, as the desktop's PartListModel (the prototype's item 5d flow
  // "The dialog"); each change marks the score not saved ("*" on its tab), Save clears it, and closing asks first.
  test('File > Parts: create, duplicate, rename, reset and delete parts, open one not made yet, and "not saved"', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-wizard.mscz');
    const scoreTab = page.locator('.tab:not(.part) [role="tab"]');
    await expect(scoreTab).toHaveText('real-wizard');

    await page.getByRole('button', { name: 'Partes…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Partes' });
    const names = dialog.locator('.dlg-part b');
    const field = dialog.getByRole('textbox', { name: 'Nome da parte' });
    const menuOf = async (name: string) => {
      await dialog.getByRole('button', { name: `Ações da parte ${name}` }).click();
      return dialog.getByRole('menu', { name: `Ações da parte ${name}` });
    };
    // Both parts not made yet, and Open all on (it makes them)
    await expect(names).toHaveText(['Flute', 'Piano']);
    await expect(dialog.locator('.dlg-part').first()).toContainText('ainda não criada');
    await expect(dialog.getByRole('button', { name: 'Abrir todas' })).toBeEnabled();
    // A part not made yet has nothing to reset, and only a part the user made can be deleted
    let menu = await menuOf('Flute');
    await expect(menu.getByRole('menuitem', { name: 'Redefinir' })).toHaveAttribute('aria-disabled', 'true');
    await expect(menu.getByRole('menuitem', { name: 'Excluir' })).toHaveCount(0);

    // Duplicate: the copy right after it, its name ready to be typed over
    await menu.getByRole('menuitem', { name: 'Duplicar' }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('Flute (copiar)');
    await page.keyboard.type('Flauta 2');
    await page.keyboard.press('Enter');
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Piano']);
    // The score changed: "*" on its tab, "Não salvo" for the screen reader
    await expect(scoreTab).toHaveText('*real-wizard');
    await expect(scoreTab).toHaveAttribute('aria-label', 'real-wizard Não salvo');

    // Create new part: the last row, named at once
    await dialog.getByRole('button', { name: 'Criar nova parte' }).click();
    await expect(field).toHaveValue('Parte');
    await page.keyboard.type('Vazia');
    await page.keyboard.press('Enter');
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Piano', 'Vazia']);

    // Rename: a name another row has is refused ("O nome já existe"); Esc keeps the name
    menu = await menuOf('Piano');
    await menu.getByRole('menuitem', { name: 'Renomear' }).click();
    await page.keyboard.type('flauta 2');
    await expect(dialog.getByText('O nome já existe')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Piano', 'Vazia']);
    // A double click on the name renames too
    await names.nth(2).dblclick();
    await page.keyboard.type('Teclado');
    await page.keyboard.press('Enter');
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Teclado', 'Vazia']);

    // Delete: a part with instruments asks first (No keeps it); an empty one goes at once
    menu = await menuOf('Flauta 2');
    await menu.getByRole('menuitem', { name: 'Excluir' }).click();
    const question = page.getByRole('dialog', { name: 'Tem certeza que deseja excluir esta parte?' });
    await question.getByRole('button', { name: 'Não' }).click();
    await expect(question).toHaveCount(0);
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Teclado', 'Vazia']);
    menu = await menuOf('Vazia');
    await menu.getByRole('menuitem', { name: 'Excluir' }).click();
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Teclado']);

    // Open selected: Flauta 2 in its own tab, its pages drawn
    await dialog.getByRole('checkbox', { name: /Flauta 2/ }).check();
    await dialog.getByRole('button', { name: 'Abrir selecionada' }).click();
    await expect(dialog).toHaveCount(0);
    const partTab = page.getByRole('tab', { name: 'Flauta 2 (parte de real-wizard)' });
    await expect(partTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });

    // Saved: only the part opened is in the file (Teclado was never made, Vazia was deleted), and the "*" goes
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = unzipSync(readFileSync(await download.path()));
    expect(Object.keys(saved).filter((entry) => entry.startsWith('Excerpts/') && entry.endsWith('.mscx'))).toEqual(['Excerpts/0_Flauta_2/0_Flauta_2.mscx']);
    expect(strFromU8(saved['Excerpts/0_Flauta_2/0_Flauta_2.mscx'])).toContain('<metaTag name="partName">Flauta 2</metaTag>');
    await expect(scoreTab).toHaveText('real-wizard');

    // Reset asks first; Yes makes the part again, and it stays open in its tab
    await page.getByRole('button', { name: 'Partes…' }).click();
    await expect(names).toHaveText(['Flute', 'Teclado', 'Flauta 2']);
    menu = await menuOf('Flauta 2');
    await menu.getByRole('menuitem', { name: 'Redefinir' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza de que deseja redefinir esta parte?' }).getByRole('button', { name: 'Sim' }).click();
    await expect(scoreTab).toHaveText('*real-wizard');
    await dialog.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(partTab).toHaveAttribute('aria-selected', 'true');

    // Closing a score not saved asks: Cancelar keeps it, Não salvar closes it
    await page.getByRole('button', { name: 'Fechar real-wizard' }).click();
    const closing = page.getByRole('dialog', { name: 'Você deseja salvar as alterações na partitura “real-wizard” antes de fechá-la?' });
    await expect(closing).toContainText('Suas alterações serão perdidas caso não sejam salvas.');
    await expect(closing.getByRole('button', { name: 'Salvar', exact: true })).toBeFocused();
    await closing.getByRole('button', { name: 'Cancelar' }).click();
    await expect(scoreTab).toHaveCount(1);
    await page.getByRole('button', { name: 'Fechar real-wizard' }).click();
    await closing.getByRole('button', { name: 'Não salvar' }).click();
    await expect(scoreTab).toHaveCount(0);
    await context.close();
  });

  // Item L7c: Edit > Undo and Redo of the parts' changes, named as the desktop's menu names them, the tabs after an
  // undo, "not saved" by the undo stack, and the stack kept when the tab comes back and after a save.
  test('Edit > Undo and Redo of the parts: the tabs, "not saved" by the undo stack, after a tab switch and a save', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-wizard.mscz');
    const scoreTab = page.locator('.tab:not(.part) [role="tab"]').first();
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const redo = page.locator('.undo [data-a="action://notation/redo"]');
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await expect(undo).toHaveAttribute('title', 'Desfazer (Ctrl+Z)');
    await expect(redo).toHaveAttribute('aria-disabled', 'true');

    // Duplicate Flute and rename the copy: two changes
    await page.getByRole('button', { name: 'Partes…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Partes' });
    const names = dialog.locator('.dlg-part b');
    await expect(names).toHaveText(['Flute', 'Piano']);
    await dialog.getByRole('button', { name: 'Ações da parte Flute' }).click();
    await dialog.getByRole('menu', { name: 'Ações da parte Flute' }).getByRole('menuitem', { name: 'Duplicar' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome da parte' })).toHaveValue('Flute (copiar)');
    await page.keyboard.type('Flauta 2');
    await page.keyboard.press('Enter');
    await expect(names).toHaveText(['Flute', 'Flauta 2', 'Piano']);
    await dialog.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
    await expect(scoreTab).toHaveText('*real-wizard');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Renomear parte’');
    await expect(undo).toHaveAttribute('aria-disabled', 'false');

    // Edit > Undo, named after the change
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menu', { name: 'Editar' }).getByRole('menuitem', { name: 'Desfazer ‘Renomear parte’' }).click();
    await expect(redo).toHaveAttribute('aria-label', 'Refazer ‘Renomear parte’');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Adicionar/remover partes’');
    await expect(scoreTab).toHaveText('*real-wizard');
    // Ctrl+Z: back where the score was opened, so it is saved again (UndoStack::isClean)
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Z');
    await expect(scoreTab).toHaveText('real-wizard');
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await expect(redo).toHaveAttribute('aria-label', 'Refazer ‘Adicionar/remover partes’');
    // Ctrl+Y redoes (as Ctrl+Shift+Z): the copy is back, with its first name
    await page.keyboard.press('Control+Y');
    await expect(scoreTab).toHaveText('*real-wizard');
    await page.getByRole('button', { name: 'Partes…' }).click();
    // Sorted again on opening: a part the user made at the end
    await expect(names).toHaveText(['Flute', 'Piano', 'Flute (copiar)']);

    // The copy opened in its tab (opening is not on the undo stack); Undo takes the part away, and its tab with it
    await dialog.getByRole('checkbox', { name: /Flute \(copiar\)/ }).check();
    await dialog.getByRole('button', { name: 'Abrir selecionada' }).click();
    const partTab = page.getByRole('tab', { name: 'Flute (copiar) (parte de real-wizard)' });
    await expect(partTab).toHaveAttribute('aria-selected', 'true');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Z');
    await expect(partTab).toHaveCount(0);
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');
    // Opening a part changed the score outside the undo stack: still not saved
    await expect(scoreTab).toHaveText('*real-wizard');
    await page.keyboard.press('Control+Shift+Z');
    await expect(partTab).toHaveCount(1);
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');

    // Another score, and back: the engine kept the score (item L7e), with its undo stack
    await openShort(page, SECOND);
    await scoreTab.click();
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');
    await expect(partTab).toHaveCount(1);
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Adicionar/remover partes’');
    await expect(redo).toHaveAttribute('aria-label', 'Refazer ‘Renomear parte’');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Shift+Z');
    await expect(partTab).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Flauta 2 (parte de real-wizard)' })).toHaveCount(1);

    // Saved: the "*" goes, and Undo goes on past the save, also after another tab switch; back where the score was
    // opened, it counts as saved, as in the desktop (its clean state is where the score was opened)
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = unzipSync(readFileSync(await download.path()));
    expect(strFromU8(saved['Excerpts/0_Flauta_2/0_Flauta_2.mscx'])).toContain('<metaTag name="partName">Flauta 2</metaTag>');
    await expect(scoreTab).toHaveText('real-wizard');
    await page.getByRole('tab', { name: 'repeats' }).click();
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await scoreTab.click();
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Flauta 2 (parte de real-wizard)' })).toHaveCount(1);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Z');
    await expect(page.getByRole('tab', { name: 'Flute (copiar) (parte de real-wizard)' })).toHaveCount(1);
    await expect(scoreTab).toHaveText('*real-wizard');
    await page.keyboard.press('Control+Z');
    await expect(page.locator('.tab.part')).toHaveCount(0);
    await expect(scoreTab).toHaveText('real-wizard');
    await context.close();
  });

  // Item L7e: the engine keeps the scores of the tabs open, so a tab that comes back is the same score. Undo twice and
  // Redo twice, a dump of the tab before each and after the last (its pages and its saved file).
  const undoCycle = async (page: Page): Promise<Dump[]> => {
    const dumps = [await dumpOf(page)];
    for (const key of ['Control+Z', 'Control+Z', 'Control+Shift+Z', 'Control+Shift+Z']) {
      await page.locator('#score').focus();
      await page.keyboard.press(key);
      dumps.push(await dumpOf(page));
    }
    return dumps;
  };
  /** Before the switch the cycle runs twice (the second from where the first ended, as the one after the switch
   *  starts); after it, again; then the engine lets the score go (as past ENGINE_SCORES), and the tab that comes back
   *  is opened from its file with its changes done again, the way before; and the cycle again. */
  async function compareComingBack(page: Page, tab: Locator, away: Locator): Promise<void> {
    await undoCycle(page);
    const control = await undoCycle(page);
    // (pages and a file to compare, and an Undo that changes them)
    expect(control[0].shown.length).toBeGreaterThan(0);
    expect(control[0].main.length).toBeGreaterThan(0);
    expect(Object.keys(control[0].files).filter((name) => name.endsWith('.mscx')).length).toBeGreaterThan(0);
    expect(control[1].files).not.toEqual(control[0].files);
    expect(control[2].files).not.toEqual(control[1].files);
    const status = await page.locator('#status').textContent();
    const { scoresRead } = await heldScores(page);
    await away.click();
    await expect(away).toHaveAttribute('aria-selected', 'true');
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    // Not read again: the same score, its pages and its file the same, byte for byte, and its selection
    expect(await heldScores(page)).toEqual({ scoresRead, scoresKept: 2 });
    await expect(page.locator('#status')).toHaveText(status ?? '');
    const after = await undoCycle(page);
    expect(after[0]).toEqual(control[4]);
    expect(after).toEqual(control);

    await away.click();
    await expect(away).toHaveAttribute('aria-selected', 'true');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    expect(await heldScores(page)).toEqual({ scoresRead, scoresKept: 0 });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    expect((await heldScores(page)).scoresRead).toBe(scoresRead + 1);
    const replayed = await undoCycle(page);
    // The same drawing, and the same file but for the IDs of the elements the changes made again
    expect(replayed.map((dump) => dump.shown)).toEqual(after.map((dump) => dump.shown));
    expect(replayed.map(scoreOf)).toEqual(after.map(scoreOf));
  }

  test('a tab that comes back with its parts changed is the score the engine kept: pages, file, Undo and Redo', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-wizard.mscz');
    const scoreTab = page.locator('.tab:not(.part) [role="tab"]').first();
    // Flute duplicated, the copy renamed and opened in its tab (two changes on the undo stack, one outside it)
    await page.getByRole('button', { name: 'Partes…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Partes' });
    await dialog.getByRole('button', { name: 'Ações da parte Flute' }).click();
    await dialog.getByRole('menu', { name: 'Ações da parte Flute' }).getByRole('menuitem', { name: 'Duplicar' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome da parte' })).toHaveValue('Flute (copiar)');
    await page.keyboard.type('Flauta 2');
    await page.keyboard.press('Enter');
    await expect(dialog.locator('.dlg-part b')).toHaveText(['Flute', 'Flauta 2', 'Piano']);
    await dialog.getByRole('checkbox', { name: /Flauta 2/ }).check();
    await dialog.getByRole('button', { name: 'Abrir selecionada' }).click();
    const partTab = page.getByRole('tab', { name: 'Flauta 2 (parte de real-wizard)' });
    await expect(partTab).toHaveAttribute('aria-selected', 'true');
    // Two other tabs
    await openShort(page, SECOND);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    // The part shown when its tab comes back
    await partTab.click();
    await expect(partTab).toHaveAttribute('aria-selected', 'true');
    const part = await dumpOf(page);
    await page.getByRole('tab', { name: 'repeats' }).click();
    await partTab.click();
    await expect(partTab).toHaveAttribute('aria-selected', 'true');
    expect(await dumpOf(page)).toEqual(part);
    // The score shown, with Undo and Redo
    await scoreTab.click();
    await expect(scoreTab).toHaveAttribute('aria-selected', 'true');
    await compareComingBack(page, scoreTab, page.getByRole('tab', { name: 'repeats' }));
  });

  test('a tab that comes back with notes written in Braille is the score the engine kept: pages, file, Undo, Redo, selection', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.locator('#rail [data-panel="braille"]').click();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de entrada de seis teclas');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    // The octave mark, then C, D, E and F, quarters
    await cell('k');
    for (const [keys, pitch] of [
      [['f', 'j', 'k', 'l'], 'C4'],
      [['f', 'k', 'l'], 'D4'],
      [['f', 'd', 'j', 'l'], 'E4'],
      [['f', 'd', 'j', 'k', 'l'], 'F4'],
    ] as const) {
      await cell(...keys);
      await expect(status).toContainText(`Altura: ${pitch}`);
    }
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de navegação');
    const tab = page.getByRole('tab', { name: /mixer/ });
    await openShort(page, SECOND);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await compareComingBack(page, tab, page.getByRole('tab', { name: 'repeats' }));
  });

  // Item L7e: the engine holds 4 scores at most (ENGINE_SCORES), and only while what it has allocated is in its budget
  // (ENGINE_BUDGET_MB, here set lower): past them, the one shown longest ago is let go, and its tab comes back opened
  // from its file again. Item L7g: the budget is looked at before a score is read, not at a switch.
  test('the engine keeps 4 scores at most, within its memory budget; a score let go opens again when its tab comes back', async ({ page }) => {
    await start(page);
    const files = ['tests/fixtures/editor/real-wizard.mscz', SECOND, 'tests/fixtures/playback/tempo.mscz', 'tests/fixtures/playback/mixer.mscz'];
    for (const file of files) await openShort(page, file);
    expect(await heldScores(page)).toEqual({ scoresRead: 4, scoresKept: 3 });
    // A fifth: the first goes
    await openShort(page, 'tests/fixtures/playback/metronome.mscz');
    expect(await heldScores(page)).toEqual({ scoresRead: 5, scoresKept: 3 });
    const first = page.getByRole('tab', { name: 'real-wizard' });
    await first.click();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    // Opened again from its file; then the second goes, shown longest ago
    expect(await heldScores(page)).toEqual({ scoresRead: 6, scoresKept: 3 });
    await page.getByRole('tab', { name: 'tempo' }).click();
    await expect(page.getByRole('tab', { name: 'tempo' })).toHaveAttribute('aria-selected', 'true');
    expect(await heldScores(page)).toEqual({ scoresRead: 6, scoresKept: 3 });
    // A budget of 1 MB: a switch lets nothing go (the engine's memory never shrinks); each score kept goes before
    // another is read, and only the one shown then is kept
    await page.evaluate(() => Object.assign(window, { leveEngineBudgetMB: 1 }));
    await page.getByRole('tab', { name: 'mixer' }).click();
    await expect(page.getByRole('tab', { name: 'mixer' })).toHaveAttribute('aria-selected', 'true');
    expect(await heldScores(page)).toEqual({ scoresRead: 6, scoresKept: 3 });
    await openShort(page, 'tests/fixtures/playback/drums.mscz');
    await expect.poll(() => heldScores(page)).toEqual({ scoresRead: 7, scoresKept: 1 });
    await page.getByRole('tab', { name: 'tempo' }).click();
    await expect(page.getByRole('tab', { name: 'tempo' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    await expect.poll(() => heldScores(page)).toEqual({ scoresRead: 8, scoresKept: 1 });
  });

  // Item L3h: Preferences > Score's "Style for parts", read when the page loads, as the desktop reads it when it
  // starts (DefaultStyle::init): the parts made after it have the style, here MuseJazz.
  test('Edit > Preferences > Score: the style for parts, used by the parts made after the page loads again', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Partitura' }).click();
      return dialog;
    };
    let dialog = await openPrefs();
    await expect(dialog.getByRole('tab', { name: 'Partitura' })).toHaveAttribute('aria-selected', 'true');
    // Both styles empty, the desktop's default
    await expect(dialog.getByRole('textbox', { name: 'Style for full score' })).toHaveValue('');
    const field = dialog.getByRole('textbox', { name: 'Style for parts' });
    const row = dialog.locator('.prefs-combo').filter({ hasText: 'Style for parts' });
    await expect(field).toHaveValue('');
    await expect(row.getByRole('button', { name: 'Limpar' })).toBeDisabled();
    // Chosen: it is used after the page is loaded again, and says so; Clear puts it back
    let chooser = page.waitForEvent('filechooser');
    await row.getByRole('button', { name: 'Escolher…' }).click();
    await (await chooser).setFiles('tests/fixtures/import-options/MuseJazz.mss');
    await expect(field).toHaveValue('MuseJazz.mss');
    await expect(dialog.locator('.prefs-restart')).toHaveText(/^Recarregue a página para usar o novo estilo\./);
    await row.getByRole('button', { name: 'Limpar' }).click();
    await expect(field).toHaveValue('');
    await expect(dialog.locator('.prefs-restart')).toBeHidden();
    chooser = page.waitForEvent('filechooser');
    await row.getByRole('button', { name: 'Escolher…' }).click();
    await (await chooser).setFiles('tests/fixtures/import-options/MuseJazz.mss');
    await expect(field).toHaveValue('MuseJazz.mss');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    expect((await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}'))).partStyle.name).toBe('MuseJazz.mss');

    // Loaded again: the page shows it as kept, with nothing to reload for
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    await expect(dialog.getByRole('textbox', { name: 'Style for parts' })).toHaveValue('MuseJazz.mss');
    await expect(dialog.locator('.prefs-restart')).toBeHidden();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    // Parts > Open all makes both parts with it: MuseJazz's music font is downloaded for them, and the saved parts'
    // styles are MuseJazz, the score's still Leland
    await openShort(page, 'tests/fixtures/editor/real-wizard.mscz');
    expect((await engineStats(page)).resources.some((r) => r.name.includes('/res/fonts/musejazz/MuseJazz.otf'))).toBe(false);
    await page.getByRole('button', { name: 'Partes…' }).click();
    await page.getByRole('dialog', { name: 'Partes' }).getByRole('button', { name: 'Abrir todas' }).click();
    await expect(page.getByRole('tab', { name: 'Piano (parte de real-wizard)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    expect((await engineStats(page)).resources.some((r) => r.name.includes('/res/fonts/musejazz/MuseJazz.otf'))).toBe(true);
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = unzipSync(readFileSync(await download.path()));
    const styles = Object.keys(saved).filter((entry) => entry.startsWith('Excerpts/') && entry.endsWith('.mss'));
    expect(styles).toHaveLength(2);
    for (const entry of styles) expect(strFromU8(saved[entry])).toContain('<musicalSymbolFont>MuseJazz</musicalSymbolFont>');
    expect(strFromU8(saved['score_style.mss'])).not.toContain('<musicalSymbolFont>MuseJazz</musicalSymbolFont>');
    await context.close();
  });

  // Item L3j: Preferences > Score's "Style for full score", read when the page loads, as the desktop reads it when it
  // starts (DefaultStyle::init): every score opened or imported after it starts from it (EngravingProject::create).
  // A score of MuseScore 4 brings its whole style and keeps it; an imported one has the style, here MuseJazz.
  test('Edit > Preferences > Score: the style for full score, used by the scores imported after the page loads again', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    await start(page);
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Partitura' }).click();
      return dialog;
    };
    let dialog = await openPrefs();
    const field = dialog.getByRole('textbox', { name: 'Style for full score' });
    const row = dialog.locator('.prefs-combo').filter({ hasText: 'Style for full score' });
    await expect(row.getByRole('button', { name: 'Limpar' })).toBeDisabled();
    await expect(row.getByRole('button', { name: 'Escolher…' })).toHaveAttribute('title', 'Choose default style for full score');
    // Chosen: used after the page is loaded again, and says so; Clear puts it back
    let chooser = page.waitForEvent('filechooser');
    await row.getByRole('button', { name: 'Escolher…' }).click();
    await (await chooser).setFiles('tests/fixtures/import-options/MuseJazz.mss');
    await expect(field).toHaveValue('MuseJazz.mss');
    await expect(dialog.locator('.prefs-restart')).toHaveText(/^Recarregue a página para usar o novo estilo\./);
    await row.getByRole('button', { name: 'Limpar' }).click();
    await expect(field).toHaveValue('');
    await expect(dialog.locator('.prefs-restart')).toBeHidden();
    chooser = page.waitForEvent('filechooser');
    await row.getByRole('button', { name: 'Escolher…' }).click();
    await (await chooser).setFiles('tests/fixtures/import-options/MuseJazz.mss');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}'));
    expect(kept.scoreStyle.name).toBe('MuseJazz.mss');
    expect(kept.partStyle).toBeNull();

    // Loaded again: kept, with nothing to reload for
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    await expect(dialog.getByRole('textbox', { name: 'Style for full score' })).toHaveValue('MuseJazz.mss');
    await expect(dialog.locator('.prefs-restart')).toBeHidden();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    // A score of MuseScore 4 keeps its own style (Leland); a MusicXML imported after it has MuseJazz, whose music
    // font is downloaded only then
    const museJazz = async () => (await engineStats(page)).resources.some((r) => r.name.includes('/res/fonts/musejazz/MuseJazz.otf'));
    await openShort(page, 'tests/fixtures/editor/real-wizard.mscz');
    expect(await museJazz()).toBe(false);
    await openShort(page, 'tests/fixtures/import-options/testLayout.xml');
    expect(await museJazz()).toBe(true);
    await context.close();
  });

  // Item L5q: a score whose cello the desktop saved with a Muse Sounds sound, which the web has not (nor the desktop
  // without Muse Sounds): as the desktop's audio engine when the score opens, the cello is MS Basic at once (the Mixer
  // shows it, before any playing) and the score is not saved ("*" on its tab), as the desktop showed it
  // (docs/LEVE-REGISTRO.md, L5l10); saved, its audiosettings.json is the one the desktop saved.
  test('a Muse Sounds sound the web has not is MS Basic from the opening, and the score is not saved', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    const page = await context.newPage();
    await start(page);
    const files = unzipSync(readFileSync('tests/fixtures/audio-midi/real-hide-off.mscz'));
    const settings = JSON.parse(strFromU8(files['audiosettings.json']));
    const cello = settings.tracks.find((t: { instrumentId: string }) => t.instrumentId === 'violoncello');
    cello.in.resourceMeta = { attributes: { museName: 'Cello', playbackSetupData: 'strings.cello' }, hasNativeEditorSupport: false, id: '123', type: 'muse_sampler_sound_pack', vendor: 'Muse' };
    cello.out.auxSends = [{ active: true, signalAmount: 0.1 }, { active: true, signalAmount: 0 }];
    files['audiosettings.json'] = strToU8(JSON.stringify(settings, null, 4));
    await page.locator('#file').setInputFiles({ name: 'muse.mscz', mimeType: 'application/octet-stream', buffer: Buffer.from(zipSync(files)) });
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('*muse', { timeout: 60_000 });
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    await expect(panel.getByRole('region', { name: 'Violoncello' }).getByRole('button', { name: /^Violoncello Timbre/ })).toHaveText('MS Basic');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/(audio|sound)\//.test(r.name)))).toBe(false);
    const download = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const saved = unzipSync(readFileSync(await (await download).path()));
    const sorted = (bytes: Uint8Array) => {
      const json = JSON.parse(strFromU8(bytes));
      json.tracks.sort((a: { instrumentId: string }, b: { instrumentId: string }) => (a.instrumentId < b.instrumentId ? -1 : 1));
      return json;
    };
    expect(sorted(saved['audiosettings.json'])).toEqual(sorted(unzipSync(readFileSync('tests/fixtures/layout/real-muse.mscz'))['audiosettings.json']));
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('muse');
    await context.close();
  });

  // Item L10u: the tracks of audiosettings.json are in the order of the desktop's unordered_map (MSVC's), as the
  // prototype writes them: a score saved without tracks (the metronome first, then by part, a part's chord symbols
  // after its instruments) and one the desktop saved (its tracks listed again as the desktop's map does). Saved
  // unchanged, the whole file is the prototype's (tests/fixtures/audio-midi/proto-audiosettings/).
  test("saved unchanged, audiosettings.json is the prototype's, with its tracks in the same order", async ({ page }) => {
    await start(page);
    for (const [name, file] of [
      ['rich-fixture', 'tests/fixtures/rich-fixture.mscz'],
      ['guitar-bends', 'tests/fixtures/staff-type/guitar-bends.mscz'],
      ['real-template-symphony', 'tests/fixtures/new-score/real-template-symphony.mscz'],
    ]) {
      await openShort(page, file);
      const expected = readFileSync(`tests/fixtures/audio-midi/proto-audiosettings/${name}.json`, 'utf8');
      expect((await dumpOf(page)).files['audiosettings.json'], name).toBe(expected);
    }
  });

  // Item L10u2: Save draws the thumbnail of page 1 as the desktop's (Score::createThumbnail: 512 pixels high for a
  // portrait page, white, RGB at 1200 dpi) and writes it where MscSaver does, after the score and before
  // automation.json; also for a file that had none (guitar-bends). Its pixels against the prototype's Save
  // (tests/fixtures/audio-midi/proto-thumbnails/): the canvas and Qt antialias the edges apart.
  test("Save writes the thumbnail of page 1 where the desktop's goes, close to the prototype's", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    const page = await context.newPage();
    await start(page);
    for (const [name, file] of [
      ['rich-fixture', 'tests/fixtures/rich-fixture.mscz'],
      ['guitar-bends', 'tests/fixtures/staff-type/guitar-bends.mscz'],
    ]) {
      await openShort(page, file);
      const download = page.waitForEvent('download');
      await page.keyboard.press('Control+s');
      const saved = unzipSync(readFileSync(await (await download).path()));
      const order = [`${name}.mscx`, 'Thumbnails/thumbnail.png', 'automation.json', 'audiosettings.json', 'viewsettings.json'];
      expect(Object.keys(saved), name).toEqual(['score_style.mss', ...order, 'META-INF/container.xml']);
      const listed = [...strFromU8(saved['META-INF/container.xml']).matchAll(/full-path="([^"]+)"/g)].map((m) => m[1]);
      expect(listed, name).toEqual(['score_style.mss', ...order]);
      const png = saved['Thumbnails/thumbnail.png'];
      const view = new DataView(png.buffer, png.byteOffset);
      // IHDR: 395 by 512, 8 bits, RGB; pHYs: 47244 dots per meter
      expect([view.getUint32(16), view.getUint32(20), png[24], png[25]], name).toEqual([395, 512, 8, 2]);
      expect(view.getUint32(41), name).toBe(47244);
      const proto = readFileSync(`tests/fixtures/audio-midi/proto-thumbnails/${name}.png`);
      const diff = await pixelDiff(png, proto);
      // (measured: 0.17% and 0.22% of the pixels more than 64 apart, a mean of 0.48 and 0.66; a blank page is about 4%)
      expect(diff.far, name).toBeLessThan(0.01);
      expect(diff.mean, name).toBeLessThan(2);
      if (name !== 'guitar-bends') continue;
      // In a continuous view the thumbnail is still page 1 of the page view (createThumbnail's switchToPageMode), and
      // the view stays as it was. (Laid out again, a few pixels of the edges are 1 apart.)
      await page.locator('#view-mode').click();
      await page.getByRole('menuitemcheckbox', { name: 'Visualização contínua (horizontal)', exact: true }).click();
      await expect(page.locator('#view-mode')).toHaveText('Visualização contínua');
      const again = page.waitForEvent('download');
      await page.keyboard.press('Control+s');
      const continuous = unzipSync(readFileSync(await (await again).path()));
      expect((await pixelDiff(continuous['Thumbnails/thumbnail.png'], png)).max).toBeLessThanOrEqual(2);
      expect(strFromU8(continuous['viewsettings.json'])).toContain('"viewMode": "continuous_v"');
      await expect(page.locator('#view-mode')).toHaveText('Visualização contínua');
      await expect(page.locator('#score canvas.page')).toHaveCount(1);
    }
    await context.close();

    /** Two PNGs' pixels: the share more than 64 apart, the mean and the largest difference (of R, G and B). */
    async function pixelDiff(mine: Uint8Array, theirs: Uint8Array): Promise<{ far: number; mean: number; max: number }> {
      return page.evaluate(
        async ([mine, theirs]) => {
          const pixels = async (bytes: number[]) => {
            const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
            const canvas = new OffscreenCanvas(image.width, image.height);
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(image, 0, 0);
            return ctx.getImageData(0, 0, image.width, image.height).data;
          };
          const [a, b] = await Promise.all([pixels(mine), pixels(theirs)]);
          let far = 0;
          let sum = 0;
          let max = 0;
          for (let i = 0; i < a.length; i += 4) {
            const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
            if (d > 64) far += 1;
            sum += d;
            max = Math.max(max, d);
          }
          return { far: far / (a.length / 4), mean: sum / (a.length / 4), max };
        },
        [[...mine], [...theirs]],
      );
    }
  });

  // Item L5k: a track's sound, from the mixer's sound menu (InputResourceItem). The new sound's part of the sound font
  // is downloaded before the change reaches the audio engine; the sound is saved with the score.
  test("the Mixer panel: a track's sound changes before and while playing, and is saved with the score", async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    const flute = panel.getByRole('region', { name: 'Flute' });
    const sound = flute.getByRole('button', { name: /^Flute Timbre/ });
    await expect(sound).toHaveText('MS Basic');
    const choose = async (category: string, preset: string) => {
      await sound.click();
      await page.getByRole('menuitem', { name: 'SoundFonts' }).click();
      await page.getByRole('menuitem', { name: 'MS Basic' }).click();
      await page.getByRole('menuitem', { name: category, exact: true }).click();
      await page.getByRole('menuitemcheckbox', { name: preset, exact: true }).click();
      await expect(sound).toHaveText(preset);
    };
    const pieces = () =>
      page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\/sound\/.*\.bin/.test(r.name)).length);

    // Before anything plays: only the sound font's index comes (for the names), no audio engine and no samples.
    await choose('Brass', 'Trumpet');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/audio\/|\.bin/.test(r.name)))).toBe(false);
    // The Cello muted, in a loop: what sounds is the Flute's trumpet.
    await panel.getByRole('button', { name: 'Violoncello Mudo' }).click();
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    // While it plays: a clarinet, whose part of the font comes first; it sounds.
    const before = await pieces();
    await choose('Reed', 'Clarinet');
    expect(await pieces()).toBeGreaterThan(before);
    await page.waitForTimeout(500);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    await page.getByRole('button', { name: 'Pausar' }).click();

    // Saved and opened again: the clarinet.
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const saved = readFileSync(await download.path());
    const settings = JSON.parse(strFromU8(unzipSync(saved)['audiosettings.json']));
    const meta = settings.tracks.find((t: { instrumentId: string }) => t.instrumentId === 'flute').in.resourceMeta;
    expect([meta.id, meta.attributes.presetName, meta.type]).toEqual(['MS Basic\\0\\71', 'Clarinet', 'fluid_soundfont']);
    await openShort(page, { name: 'clarinet.mscz', mimeType: 'application/octet-stream', buffer: saved });
    await expect(panel.getByRole('button', { name: /^Flute Timbre/ })).toHaveText('Clarinet');
    await context.close();
  });

  // Item L5m: a channel's effects (MixerFxSection; on the web only Muse Reverb), saved with the score; and before a
  // new sound takes a track's sound flags away, MuseScore's warning (MixerChannelItem::askAboutChangingSound).
  test('the Mixer panel: Audio FX saved with the score, and the warning before a new sound takes sound flags away', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      // No way to ask for a folder, as on a phone: the .mscx below opens alone, without asking for its folder.
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    const flute = panel.getByRole('region', { name: 'Flute' });
    const cello = panel.getByRole('region', { name: 'Violoncello' });
    // One blank slot in each channel, as no shown channel has an effect (the aux channels are hidden).
    const slot = flute.getByRole('button', { name: /^Flute Áudio FX 1/ });
    await expect(slot).toHaveText('Sem efeitos');
    await expect(cello.getByRole('button', { name: /Áudio FX/ })).toHaveCount(1);
    await slot.click();
    await page.getByRole('menuitem', { name: 'Muse', exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Muse Reverb' }).click();
    await expect(slot).toHaveText('Muse Reverb');
    // Then a blank slot more in every channel (MixerPanelModel::updateOutputResourceItemCount).
    await expect(flute.getByRole('button', { name: /^Flute Áudio FX 2/ })).toHaveText('Sem efeitos');
    await expect(cello.getByRole('button', { name: /Áudio FX/ })).toHaveCount(2);
    const on = flute.getByRole('button', { name: 'Flute Muse Reverb: ligado' });
    await expect(on).toHaveAttribute('aria-pressed', 'true');
    // It plays with the reverb; switched off while playing, still sound.
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    await on.click();
    await expect(on).toHaveAttribute('aria-pressed', 'false');
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    await page.getByRole('button', { name: 'Pausar' }).click();
    // More options > View hides the section.
    await panel.getByRole('button', { name: 'Mais opções' }).click();
    const options = page.getByRole('menu', { name: 'Mais opções' });
    await options.getByRole('menuitem', { name: 'Visualizar' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Áudio FX' }).click();
    await expect(slot).toBeHidden();

    // Saved: the flute's reverb, switched off, as the desktop writes aux 1's; no blank slot.
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const settings = JSON.parse(strFromU8(unzipSync(readFileSync(await download.path()))['audiosettings.json']));
    const reverb = settings.aux[0].out.fxChain['0'];
    expect(settings.tracks.find((t: { instrumentId: string }) => t.instrumentId === 'flute').out.fxChain).toEqual({ 0: { ...reverb, active: false } });

    // A score whose violin has sound flags: a new sound asks first; cancelled, nothing changes.
    await openShort(page, 'tests/fixtures/playback/sound-flags.mscx');
    const sound = panel.getByRole('button', { name: /^Violin Timbre/ });
    const choose = async (preset: string) => {
      await sound.click();
      await page.getByRole('menuitem', { name: 'SoundFonts' }).click();
      await page.getByRole('menuitem', { name: 'MS Basic' }).click();
      await page.getByRole('menuitem', { name: 'Brass', exact: true }).click();
      await page.getByRole('menuitemcheckbox', { name: preset, exact: true }).click();
    };
    const ask = page.getByRole('dialog', { name: 'Tem certeza que gostaria de mudar esse som?' });
    await choose('Trumpet');
    await expect(ask).toBeVisible();
    await expect(ask.getByRole('button', { name: 'Mudar som' })).toBeFocused();
    await ask.getByRole('button', { name: 'Cancelar' }).click();
    await expect(ask).toBeHidden();
    await expect(sound).toHaveText('MS Basic');
    // Changed: the flags go, so the next new sound is not asked about.
    await choose('Trumpet');
    await ask.getByRole('button', { name: 'Mudar som' }).click();
    await expect(sound).toHaveText('Trumpet');
    await choose('Trombone');
    await expect(sound).toHaveText('Trombone');
    await expect(ask).toHaveCount(0);
    await context.close();
  });

  // Item L5n: the meters (VolumePressureMeter) show what the audio engine streams, and only while the panel is shown.
  test('the Mixer panel: the meters follow the sound, and cost nothing with the panel closed', async ({ browser }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    const context = await browser.newContext({ locale: 'pt-BR' });
    // What the worker sends the page about the meters, and the frames the page asks for.
    await context.addInitScript(() => {
      const w = window as unknown as { meterEvents: Record<string, [number, number]>[]; frames: number };
      w.meterEvents = [];
      w.frames = 0;
      const Native = window.Worker;
      window.Worker = class extends Native {
        constructor(...args: ConstructorParameters<typeof Worker>) {
          super(...args);
          this.addEventListener('message', ({ data }: MessageEvent) => {
            if (data?.event === 'meters') w.meterEvents.push(data.levels);
          });
        }
      };
      const frame = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => {
        w.frames += 1;
        return frame(callback);
      };
    });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/audio-midi/real-hide-off.mscz');
    type Counts = { events: number; frames: number; audio: number; signal: number };
    const counts = (): Promise<Counts> =>
      page.evaluate(async () => {
        const w = window as unknown as { meterEvents: unknown[]; frames: number; leveStats(): Promise<{ audioMessages: number; signalMessages: number }> };
        const stats = await w.leveStats();
        return { events: w.meterEvents.length, frames: w.frames, audio: stats.audioMessages, signal: stats.signalMessages };
      });
    const during = async (ms: number): Promise<Counts> => {
      const before = await counts();
      await page.waitForTimeout(ms);
      const after = await counts();
      return { events: after.events - before.events, frames: after.frames - before.frames, audio: after.audio - before.audio, signal: after.signal - before.signal };
    };
    /** A channel's meters as drawn (each side's share of the scale), and as the worker's last levels say they should
     *  be: clamped to -60 to 0 dBFS, at the bottom for a muted channel. */
    const meter = (name: string) =>
      page.evaluate((n) => {
        const w = window as unknown as { meterEvents: Record<string, [number, number]>[] };
        const region = [...document.querySelectorAll('section.mx-ch')].find((s) => s.querySelector('.mx-name')?.textContent === n)!;
        const id = region.querySelector<HTMLElement>('[data-mx]')!.dataset.mx!.split('|')[0];
        let level: [number, number] = [-100, -100];
        for (const levels of w.meterEvents) if (levels[id]) level = levels[id];
        const shown = [...region.querySelectorAll<HTMLElement>('.mx-m b')].map((b) => {
          const scale = /scaleX\(([\d.]+)\)/.exec(b.style.transform);
          return Math.round((scale ? 1 - Number(scale[1]) : 0) * 1000) / 1000;
        });
        const muted = region.classList.contains('muted');
        const sent = level.map((db) => (muted ? 0 : Math.round(((Math.min(0, Math.max(-60, db)) + 60) / 60) * 1000) / 1000));
        return { shown, sent };
      }, name);

    // Playing with the Mixer never opened: the audio engine streams no signal, the page gets no meters.
    await page.getByRole('button', { name: 'Repetir a reprodução' }).click();
    await playAndWait(page);
    await page.waitForTimeout(1000);
    const never = await during(2000);
    expect(never.signal).toBe(0);
    expect(never.events).toBe(0);

    // Open while it plays: the meters come up, each as the audio engine measured it.
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    const panel = page.getByRole('complementary', { name: 'Mixer' });
    await expect(panel.getByRole('region', { name: 'Flute' })).toBeVisible();
    await expect.poll(async () => Math.max(...(await meter('Flute')).shown), { timeout: 10_000 }).toBeGreaterThan(0.3);
    await expect.poll(async () => Math.max(...(await meter('Master')).shown)).toBeGreaterThan(0.3);
    const open = await during(2000);
    expect(open.signal).toBeGreaterThan(0);
    expect(open.events).toBeGreaterThan(0);
    // At most one event per frame.
    expect(open.events).toBeLessThanOrEqual(2000 / 16 + 2);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    // Paused: every meter back at the bottom, as the audio engine says.
    for (const name of ['Flute', 'Violoncello', 'Master']) {
      await expect.poll(() => meter(name)).toEqual({ shown: [0, 0], sent: [0, 0] });
    }

    // Playing again: what is drawn is what the engine sent.
    await playAndWait(page);
    await expect.poll(async () => Math.max(...(await meter('Violoncello')).shown), { timeout: 10_000 }).toBeGreaterThan(0.3);
    await expect.poll(async () => {
      const { shown, sent } = await meter('Violoncello');
      return shown.join() === sent.join() && shown[0] > 0;
    }).toBe(true);
    // The Flute muted: its meters stay at the bottom while the Cello's move.
    const flute = panel.getByRole('region', { name: 'Flute' });
    await flute.getByRole('button', { name: 'Flute Mudo' }).click();
    await expect(flute).toHaveClass(/muted/);
    for (let i = 0; i < 10; i += 1) {
      expect((await meter('Flute')).shown).toEqual([0, 0]);
      await page.waitForTimeout(100);
    }
    expect(Math.max(...(await meter('Violoncello')).shown)).toBeGreaterThan(0);
    await flute.getByRole('button', { name: 'Flute Mudo' }).click();

    // Closed while it plays: no meters to the page, no frame for them, and (item L5p) the audio engine no longer
    // streams the signal: its streams are dropped on both sides (RemoveStream).
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    await expect(panel).toBeHidden();
    await page.waitForTimeout(300);
    const closed = await during(2000);
    expect(closed.events).toBe(0);
    expect(closed.signal).toBe(0);
    // Open again: the meters move again.
    await page.locator('#rail').getByRole('button', { name: 'Mixer' }).click();
    await expect.poll(async () => (await during(500)).events).toBeGreaterThan(0);
    await expect.poll(async () => Math.max(...(await meter('Violoncello')).shown), { timeout: 10_000 }).toBeGreaterThan(0.3);
    // A tab in the background: none either.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    const hidden = await during(2000);
    expect(hidden.events).toBe(0);
    expect(hidden.signal).toBe(0);
    console.log(`meters, 2 s of playing: never opened ${JSON.stringify(never)}, open ${JSON.stringify(open)}, closed ${JSON.stringify(closed)}, hidden ${JSON.stringify(hidden)}`);
    await context.close();
  });

  test('the loop: its markers over the score, and the playback goes back to its start', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    await openShort(page, 'tests/fixtures/playback/metronome.mscz');
    const loop = page.getByRole('button', { name: 'Repetir a reprodução' });
    const markers = page.locator('.loop-mark');
    await expect(loop).toHaveAttribute('aria-pressed', 'false');
    await expect(markers).toHaveCount(0);
    // Without a selection the loop goes from the score's start to its end, before anything plays, and nothing of
    // the sound is downloaded for it.
    await loop.click();
    await expect(loop).toHaveAttribute('aria-pressed', 'true');
    await expect(markers.locator('visible=true')).toHaveCount(2);
    const sheet = (await page.locator('canvas.page').boundingBox())!;
    const [first, last] = [(await markers.nth(0).boundingBox())!, (await markers.nth(1).boundingBox())!];
    expect(first.x).toBeGreaterThan(sheet.x);
    expect(last.x).toBeGreaterThan(first.x + sheet.width / 2);
    expect(last.x).toBeLessThan(sheet.x + sheet.width);
    expect(first.height).toBeGreaterThan(55);
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/(audio|sound)\//.test(r.name)))).toBe(false);
    // Off and on again: the same markers come back (the boundaries stay).
    await loop.click();
    await expect(loop).toHaveAttribute('aria-pressed', 'false');
    await expect(markers.locator('visible=true')).toHaveCount(0);
    await loop.click();
    await expect(markers.locator('visible=true')).toHaveCount(2);

    // Played at 300% (the 7 s of music in 2.3 s), it goes round: the position falls back to the start and it does
    // not stop at the end.
    await page.locator('#tempo').click();
    const speed = page.getByRole('spinbutton', { name: 'Velocidade' });
    await speed.fill('300');
    await speed.press('Enter');
    await page.keyboard.press('Escape');
    await playAndWait(page);
    let highest = 0;
    await expect
      .poll(
        async () => {
          const { secs, status } = await playState(page);
          if (status !== 'running') return 'stopped';
          const wentBack = highest > 1.5 && secs < highest - 1;
          highest = Math.max(highest, secs);
          return wentBack ? 'back' : 'on';
        },
        { timeout: 15_000, intervals: [100] },
      )
      .toBe('back');
    await page.waitForTimeout(3000);
    expect((await playState(page)).status).toBe('running');
  });

  // Item L5j: the selection, as MuseScore's view makes it, and playing with it. mixer.mscz: a flute and a cello, four
  // bars of 4/4 on one system. The flute's staff and bar lines are found in the page's pixels.
  test('the selection: a click selects a bar, Shift+click a range, the loop and "Play from selection" use it, Escape clears it', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const sheet = page.locator('canvas.page').first();
    /** The first staff's lines (y) and the bar lines across it (x), in CSS pixels of the page, and the blue pixels. */
    const look = () =>
      sheet.evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext('2d')!;
        const { width, height } = canvas;
        const data = ctx.getImageData(0, 0, width, height).data;
        const dark = (x: number, y: number) => {
          const i = (y * width + x) * 4;
          return data[i] + data[i + 1] + data[i + 2] < 660;
        };
        let blue = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i + 2] > 150 && data[i] < 60 && data[i + 1] < 140) blue++;
        const rows: number[] = [];
        for (let y = 0; y < height; y++) {
          let count = 0;
          for (let x = 0; x < width; x += 2) if (dark(x, y)) count++;
          if (count > width * 0.6 / 2) rows.push(y);
        }
        // Rows next to each other are one line
        const lines: number[] = [];
        for (const y of rows) if (!lines.length || y - lines[lines.length - 1] > 2) lines.push(y);
        const staff = lines.slice(0, 5);
        const cello = lines.slice(5, 10);
        const bars: number[] = [];
        for (let x = 0; x < width; x++) {
          let all = true;
          for (let y = staff[0]; y <= staff[4]; y++) if (!dark(x, y)) { all = false; break; }
          // A bar line is far from the last one: the clef's spine, next to the system's start, and the final bar
          // line's thick stroke are not one
          if (all && (!bars.length || x - bars[bars.length - 1] > width / 20)) bars.push(x);
        }
        const css = canvas.getBoundingClientRect().width / width;
        return { staff: staff.map((y) => y * css), cello: cello.map((y) => y * css), bars: bars.map((x) => x * css), blue };
      });
    const before = await look();
    expect(before.staff).toHaveLength(5);
    expect(before.bars.length).toBeGreaterThanOrEqual(4);
    expect(before.blue).toBe(0);
    const box = (await sheet.boundingBox())!;
    // The cello's top space: each of its bars has a whole note at its start, and nothing on the right
    expect(before.cello).toHaveLength(5);
    const middle = box.y + (before.cello[0] + before.cello[1]) / 2;
    /** A click on the empty part of bar `n` (from 1) of the cello's staff. */
    const bar = (n: number) => box.x + before.bars[n - 1] + (before.bars[n] - before.bars[n - 1]) * 0.75;
    const ranges = page.locator('.sel-range');

    // A click on bar 2: the bar is selected (a range, outlined) and its note drawn in the selection color.
    await page.mouse.click(bar(2), middle);
    await expect(ranges.locator('visible=true')).toHaveCount(1);
    await expect.poll(async () => (await look()).blue, { timeout: 10_000 }).toBeGreaterThan(5);
    const one = (await ranges.first().boundingBox())!;
    // Shift+click on bar 3: the range goes to its end.
    await page.keyboard.down('Shift');
    await page.mouse.click(bar(3), middle);
    await page.keyboard.up('Shift');
    await expect.poll(async () => (await ranges.first().boundingBox())!.width, { timeout: 10_000 }).toBeGreaterThan(one.width * 1.5);
    const range = (await ranges.first().boundingBox())!;
    expect(range.x).toBeLessThan(box.x + before.bars[1] + 2);
    expect(range.x + range.width).toBeGreaterThan(box.x + before.bars[3] - 4);

    // The loop goes from the range's start to its end (toggleLoopPlayback), before anything plays.
    const loop = page.getByRole('button', { name: 'Repetir a reprodução' });
    await loop.click();
    const markers = page.locator('.loop-mark');
    await expect(markers.locator('visible=true')).toHaveCount(2);
    const [first, last] = [(await markers.nth(0).boundingBox())!, (await markers.nth(1).boundingBox())!];
    expect(first.x).toBeGreaterThan(box.x + before.bars[1]);
    expect(first.x).toBeLessThan(box.x + before.bars[2]);
    expect(last.x).toBeGreaterThan(box.x + before.bars[2]);
    expect(last.x).toBeLessThan(box.x + before.bars[3] + 4);
    await loop.click();
    await expect(markers.locator('visible=true')).toHaveCount(0);

    // "Play from selection" (Shift+Space): from bar 2.
    await page.keyboard.press('Shift+Space');
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running', { timeout: 90_000 });
    const started = (await playState(page)) as unknown as { measure: number; status: string };
    expect(started.measure).toBeGreaterThanOrEqual(2);
    expect(started.measure).toBeLessThanOrEqual(3);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');

    // Escape: nothing selected, nothing blue.
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(ranges.locator('visible=true')).toHaveCount(0);
    await expect.poll(async () => (await look()).blue, { timeout: 10_000 }).toBe(0);

    // A click on bar 4, then Play: it plays from there (the click moved the playback, seekElement).
    await page.mouse.click(bar(4), middle);
    await expect(ranges.locator('visible=true')).toHaveCount(1);
    await playAndWait(page);
    expect(((await playState(page)) as unknown as { measure: number }).measure).toBe(4);
  });

  // Item L5j2: the rest of the selection, in mixer.mscz (a flute and a cello, four bars of 4/4 on one system): the
  // keys of NotationActionController, the selection said in the status bar (in Portuguese, MuseScore's translation),
  // Shift and a drag, the note heard, and the selection kept while another tab is shown.
  test('the rest of the selection: the arrows and Shift with them, Ctrl+A, the status bar, Shift and a drag, a tab that comes back, the note heard', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const status = page.locator('#status');
    const ranges = page.locator('.sel-range');
    await page.locator('#score').focus();

    // Ctrl+Home: the first element; Right: the next chord; Ctrl+Right: the next bar's, said as the desktop says it
    await page.keyboard.press('Control+Home');
    await expect(status).toContainText('Compasso: 1');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.keyboard.press('Control+ArrowRight');
    await expect(status).toHaveText('Nota; Altura: G5; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 1; Pauta 1 (Flute)');
    // Shift+Right: a range to the next chord
    await page.keyboard.press('Shift+ArrowRight');
    await expect(status).toHaveText('Seleção de tessitura; Compasso inicial: 2; Batida inicial: 1; Compasso final: 2; Batida final: 2');
    await expect(ranges.locator('visible=true')).toHaveCount(1);
    const small = (await ranges.first().boundingBox())!;
    // Ctrl+Shift+Right: to the bar's end
    await page.keyboard.press('Control+Shift+ArrowRight');
    await expect(status).toContainText('Compasso final: 2; Batida final: 4');
    // Ctrl+A (Edit > Select all): the whole score, both staves
    await page.keyboard.press('Control+a');
    await expect(status).toContainText('Compasso inicial: 1; Batida inicial: 1');
    await expect.poll(async () => (await ranges.first().boundingBox())!.width).toBeGreaterThan(small.width * 4);
    const all = (await ranges.first().boundingBox())!;
    expect(all.height).toBeGreaterThan(small.height * 1.5);
    // Escape: nothing selected, and the status bar says nothing more
    await page.keyboard.press('Escape');
    await expect(ranges.locator('visible=true')).toHaveCount(0);
    await expect(status).toHaveText('');
    // The keys are the score's: in the zoom box Ctrl+A selects its text, not the score
    await page.locator('#zoom-level').focus();
    await page.keyboard.press('Control+a');
    await expect(ranges.locator('visible=true')).toHaveCount(0);

    // On a touch screen: a tap on the empty part of bar 2 of the cello (a whole note at the bar's start) selects the
    // bar; a finger held on bar 3 is Shift+click, the range up to there
    const touch = async (x: number, y: number, holdMs: number) => {
      await page.evaluate(
        async ({ x, y, holdMs }) => {
          const target = document.elementFromPoint(x, y)!;
          const init = { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true };
          target.dispatchEvent(new PointerEvent('pointerdown', init));
          await new Promise((done) => setTimeout(done, holdMs));
          target.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
        },
        { x, y, holdMs },
      );
    };
    const staffMiddle = all.y + all.height - small.height / 2;
    await touch(small.x + small.width * 1.6, staffMiddle, 50);
    await expect(status).toHaveText(/^Seleção de tessitura; Compasso inicial: 2; Batida inicial: 1; Compasso final: 2;/);
    await page.waitForTimeout(600);
    await touch(small.x + small.width * 3.6, staffMiddle, 700);
    // (the range's end is bar 3's end bar line, which the desktop says as bar 4, shown as 3: NotationAccessibility)
    await expect(status).toContainText('Compasso inicial: 2; Batida inicial: 1; Compasso final: 4; Fim do compasso exibido: 3');
    // (item L10i: then the context menu opens at the finger; Esc closes it first)
    await expect(page.getByRole('menu', { name: 'Menu de contexto' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu', { name: 'Menu de contexto' })).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(ranges.locator('visible=true')).toHaveCount(0);

    // Shift and a drag from the margin above the system (on nothing) to below it, across bars 2 and 3: the lasso
    // selects what is inside it, and on release a range of its notes and rests (Score::lassoSelectEnd)
    const top = all.y - 12;
    const bottom = all.y + all.height + 12;
    // (just after bar 2's bar line, where the range of its first beats began)
    const x1 = small.x + 2;
    const x2 = all.x + all.width * 0.7;
    await page.keyboard.down('Shift');
    await page.mouse.move(x1, top);
    await page.mouse.down();
    await page.mouse.move((x1 + x2) / 2, (top + bottom) / 2, { steps: 4 });
    await page.mouse.move(x2, bottom, { steps: 4 });
    await expect(page.locator('.sel-lasso')).toBeVisible();
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await expect(page.locator('.sel-lasso')).toBeHidden();
    await expect(status).toContainText('Seleção de tessitura; Compasso inicial: 2');
    await expect(ranges.locator('visible=true')).toHaveCount(1);
    const lassoed = (await ranges.first().boundingBox())!;
    expect(lassoed.height).toBeGreaterThan(small.height * 1.5);

    // Another tab, then back: the range is there again (the engine opened the score anew)
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(ranges.locator('visible=true')).toHaveCount(0);
    await page.getByRole('tab', { name: 'mixer' }).click();
    await expect(ranges.locator('visible=true')).toHaveCount(1, { timeout: 30_000 });
    await expect(status).toContainText('Seleção de tessitura; Compasso inicial: 2');
    const back = (await ranges.first().boundingBox())!;
    expect(Math.abs(back.width - lassoed.width)).toBeLessThan(2);

    // With the audio engine there, the chord the arrows go to is heard (playElements), and not with "Hear playback
    // when editing" off
    await playAndWait(page);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');
    await page.locator('#score').focus();
    const heard = async () => ((await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ elementsHeard: number }> }).leveStats())) as { elementsHeard: number }).elementsHeard;
    // (the first arrow of this test started the audio engine already: the elements heard since are counted)
    const before = await heard();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect.poll(heard).toBe(before + 1);
    await page.keyboard.press('Control+ArrowRight');
    await expect.poll(heard).toBe(before + 2);
    await page.locator('#play-settings').click();
    await page.getByRole('menuitemcheckbox', { name: 'Ouvir reprodução durante edição' }).click();
    await page.locator('#score').focus();
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Compasso: 2; Batida: 2');
    expect(await heard()).toBe(before + 2);
  });

  // Item L5j3: the first element heard once the audio engine it started is ready, the lasso from one page to another,
  // and the selection of each part open put back when its score's tab comes back
  test('what was left of the selection: the first note heard, the lasso across pages, the parts\' selections when the tab comes back', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    const status = page.locator('#status');
    const ranges = page.locator('.sel-range');
    const heard = async () => ((await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ elementsHeard: number }> }).leveStats())) as { elementsHeard: number }).elementsHeard;

    // No audio engine yet: the first note the arrows go to starts it, and is heard once it is ready
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await expect.poll(heard, { timeout: 30_000 }).toBe(1);

    // A score with two parts open: a selection in the score, and one in the Piano part
    await openShort(page, 'tests/fixtures/folders/real/parts-from-folder.mscz');
    const scoreTab = page.getByRole('tab', { name: /^parts-from-folder( Não salvo)?$/ });
    const pianoTab = page.getByRole('tab', { name: 'Piano (parte de parts-from-folder)' });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    await page.keyboard.press('Control+ArrowRight');
    await expect(status).toContainText('Compasso: 3');
    const scoreSelection = await status.textContent();

    // The Piano part: a selection of its own
    await pianoTab.click();
    await expect(pianoTab).toHaveAttribute('aria-selected', 'true');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+End');
    await expect(status).toContainText('Pauta 2 (Piano)');
    const partSelection = await status.textContent();
    expect(partSelection).not.toBe(scoreSelection);

    // Another score, three pages side by side: Shift and a drag from the bottom margin of page 1 to the top of page 2
    // selects on both pages (Score::lassoSelect takes the rectangle to each page it covers), and the range goes on
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('triumph', { timeout: 60_000 });
    await page.locator('#zoom-level').fill('35');
    await page.locator('#zoom-level').press('Enter');
    await expect(page.locator('#zoom-level')).toHaveValue('35%');
    const box = async (index: number) => (await page.locator(`canvas.page[data-index="${index}"]`).boundingBox())!;
    const [one, two] = [await box(0), await box(1)];
    expect(two.x).toBeGreaterThan(one.x + one.width);
    expect(two.x + two.width * 0.4).toBeLessThan(page.viewportSize()!.width);
    const from = { x: one.x + one.width * 0.75, y: one.y + one.height * 0.985 };
    const to = { x: two.x + two.width * 0.4, y: two.y + two.height * 0.02 };
    await page.keyboard.down('Shift');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    const lasso = (await page.locator('.sel-lasso').boundingBox())!;
    expect(lasso.x + lasso.width).toBeGreaterThan(two.x + two.width * 0.35);
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await expect(page.locator('.sel-lasso')).toBeHidden();
    await expect(status).toContainText('Seleção de tessitura;');
    const outline = async () => {
      const boxes = await ranges.locator('visible=true').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      return { one: boxes.some((b) => b.right <= one.x + one.width + 1), two: boxes.some((b) => b.left >= two.x - 1) };
    };
    await expect.poll(outline).toEqual({ one: true, two: true });

    // Back to the first score: its selection, and the Piano part's when its tab shows (the engine opened it anew)
    await scoreTab.click();
    await expect(status).toHaveText(scoreSelection!, { timeout: 30_000 });
    await pianoTab.click();
    await expect(pianoTab).toHaveAttribute('aria-selected', 'true');
    await expect(status).toHaveText(partSelection!);
  });

  // Item L3f: View > Braille: the welcome, then the selected measure in braille, following the selection; the cursor
  // moved in the text selects what it is on; Ctrl+Right goes to the next measure. The panel's code (the engine's braille
  // part) and liblouis's tables come only when it opens, all before the engine needs them.
  test('the Braille panel: the selected measure in braille, its cursor selecting in the score, downloaded when it opens', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const tables = async () => (await engineStats(page)).resources.filter((r) => r.name.includes('/res/braille/')).length;
    expect((await engineStats(page)).engineParts).not.toContain('braille');
    expect(await tables()).toBe(0);

    // A note selected before the panel opens: the desktop's panel does nothing while closed, so it opens on the welcome
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.locator('#rail [data-panel="braille"]').click();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await expect(page.locator('.br-mode')).toHaveText('Modo de navegação');
    const welcome = await area.inputValue();
    const stats = await engineStats(page);
    expect(stats.engineParts).toContain('braille');
    expect(stats.lateParts).toEqual([]);
    expect(await tables()).toBeGreaterThan(10);

    // The selection moves: the panel shows its measure, the current item marked
    await page.locator('#score').focus();
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Compasso: 1; Batida: 2');
    await expect(area).not.toHaveValue(welcome);
    const measure1 = await area.inputValue();
    expect(measure1).toMatch(/[⠁-⣿]/);
    await expect(page.locator('.br-mirror mark')).toHaveCount(1);
    const marked = await page.locator('.br-mirror mark').textContent();
    expect(measure1).toContain(marked!);

    // In the text, reached from the keyboard: its cursor at the current item; the arrows move it, and what it comes to
    // is selected in the score (here the bar's first element, before the note)
    await area.focus();
    const before = await status.textContent();
    for (let i = 0; i < 12 && (await status.textContent()) === before; i += 1) await page.keyboard.press('ArrowLeft');
    await expect(status).not.toHaveText(before!);
    await expect(status).toHaveText(/Compasso( exibido)?: 1;.*Pauta 1/);
    await expect(area).toHaveValue(measure1);

    // Ctrl+Right: the next measure, and its braille
    await page.keyboard.press('Control+ArrowRight');
    await expect(status).toContainText('Compasso: 2');
    await expect(area).not.toHaveValue(measure1);
    // The keys are the panel's: the text never changes
    const measure2 = await area.inputValue();
    await page.keyboard.type('fdsa');
    await expect(area).toHaveValue(measure2);
  });

  // Item L3f2: the six-key input. N turns it on with the note input (the mode's name, the green cursor, the note input
  // cursor on the score); an octave mark (dot 5) and a quarter C (dots 1, 4, 5, 6 pressed together) enter C4, which the
  // tab marks not saved; Delete deletes it; the note entered again stays when the tab comes back, out of note input; N in
  // the panel and Escape on the score end the note input.
  test('the Braille panel\'s six-key input: N, the dots pressed together enter notes, Delete, kept when the tab comes back', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.locator('#rail [data-panel="braille"]').click();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    const cursor = page.locator('.input-cursor');
    await expect(cursor).toBeHidden();

    await area.focus();
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de entrada de seis teclas');
    await expect(page.locator('.br')).toHaveClass(/br-input/);
    await expect(page.locator('#toast')).toContainText('Modo de entrada de seis teclas');
    await expect(area).toHaveAttribute('aria-label', 'Braille: Modo de entrada de seis teclas');
    await expect(cursor).toBeVisible();
    const tab = page.getByRole('tab', { name: /mixer/ });
    await expect(tab).not.toContainText('*');

    // The octave mark, then the four dots of a quarter C together: C4 entered where the input was, and selected
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    await cell('k');
    await cell('f', 'j', 'k', 'l');
    await expect(status).toContainText('Altura: C4');
    await expect(status).toContainText('Semínima');
    await expect(tab).toContainText('*');
    await expect(cursor).toBeVisible();
    await expect(area).toHaveValue(/[⠁-⣿]/);

    // Delete: the note goes (a rest in its place)
    await page.keyboard.press('Delete');
    await expect(status).toContainText('Pausa');
    // Entered again, then the panel back to navigation: no note input cursor
    await cell('k');
    await cell('f', 'j', 'k', 'l');
    await expect(status).toContainText('Altura: C4');
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de navegação');
    await expect(cursor).toBeHidden();

    // Another tab, then back: the score the engine kept (item L7e) has the note, and is out of note input, as it was
    // left (item L7f)
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await page.getByRole('tab', { name: /mixer/ }).click();
    await expect(status).toContainText('Altura: C4', { timeout: 30_000 });
    await expect(page.getByRole('tab', { name: /mixer/ })).toContainText('*');
    await expect(cursor).toBeHidden();

    // The note input on again, then Escape on the score ends it
    await area.focus();
    await page.keyboard.press('n');
    await expect(cursor).toBeVisible();
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(cursor).toBeHidden();
    await expect(status).toContainText('Altura: C4');
  });

  // Item L9b: a change draws again only the pages the engine's layouts laid out, the others keep their drawings (that
  // those are the engine's pages as they are now, byte for byte, tools/leve/check-redraw.mjs checks). In triumph.mscz,
  // its three pages drawn: a note written in the Braille panel on the first page, then Edit > Undo, draw the first
  // page again and neither of the other two.
  test('a note written in the Braille panel, and Undo, draw again only the page that changed', async ({ page }) => {
    // (wide enough for the three pages to be near the view, each drawn whole)
    await page.setViewportSize({ width: 2400, height: 900 });
    await withFileInput(page);
    await start(page);
    const status = page.locator('#status');
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(3, { timeout: 60_000 });
    // Each page's drawings from here on, by its canvas's data-drawn (set at each drawing)
    await page.evaluate(() => {
      const w = window as unknown as { leveDraws: number[] };
      w.leveDraws = [0, 0, 0];
      new MutationObserver((records) => {
        for (const record of records) w.leveDraws[Number((record.target as HTMLElement).dataset.index)] += 1;
      }).observe(document.querySelector('.pages')!, { subtree: true, attributes: true, attributeFilter: ['data-drawn'] });
    });
    const draws = () => page.evaluate(() => [...(window as unknown as { leveDraws: number[] }).leveDraws]);
    const resetDraws = () => page.evaluate(() => (window as unknown as { leveDraws: number[] }).leveDraws.fill(0));
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };

    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Compasso: 1');
    await page.locator('#rail [data-panel="braille"]').click();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    await page.keyboard.press('n');
    await expect(page.locator('.input-cursor')).toBeVisible();
    await cell('k');

    // A quarter C: the first page drawn again (the selection over it too), the other two not
    await resetDraws();
    await cell('f', 'j', 'k', 'l');
    await expect(status).toContainText('Altura: C4');
    await expect.poll(async () => (await draws())[0]).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect((await draws()).slice(1)).toEqual([0, 0]);

    // Edit > Undo: the same
    await page.keyboard.press('n');
    await expect(page.locator('.input-cursor')).toBeHidden();
    await page.locator('#score').focus();
    await resetDraws();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await draws())[0]).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect((await draws()).slice(1)).toEqual([0, 0]);
  });

  // Item L9c: the note input by MuseScore's actions (leve_action), from its keys, its toolbar and Add > Notes (that the
  // 22 scenarios of item L9a pressed on the keyboard give the real app's bars, tools/leve/check-note-input-app.mjs checks)
  test('the note input toolbar and keys: N, a duration, letters, the buttons marked, the cursor, Undo, Add > Notes, Esc', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const cursor = page.locator('.input-cursor');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const tip = page.locator('#note-tip');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const tab = page.getByRole('tab', { name: /mixer/ });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'false');
    // Customize toolbar is always on (it has no state, item L9r7)
    await expect(button('customize-toolbar')).toHaveAttribute('aria-disabled', 'false');
    await expect(cursor).toBeHidden();
    await expect(tip).toBeHidden();

    // N: the note input, by note name; then a quarter and C
    await page.keyboard.press('n');
    await expect(cursor).toBeVisible();
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#toast')).toContainText('Inserir por nome da nota');
    await expect(tip).toBeVisible();
    await page.keyboard.press('5');
    await expect(button('pad-note-4')).toHaveAttribute('aria-pressed', 'true');
    await expect(tab).not.toContainText('*');
    await page.keyboard.press('c');
    await expect(status).toContainText('Altura: C');
    await expect(status).toContainText('Semínima');
    await expect(tab).toContainText('*');
    // The half on the toolbar (the focus stays on the score), then D
    await button('pad-note-2').click();
    await expect(button('pad-note-2')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('pad-note-4')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('d');
    await expect(status).toContainText('Altura: D');
    await expect(status).toContainText('Mínima');
    // Undo: the D goes
    await page.keyboard.press('Control+z');
    await expect(page.locator('#toast')).toContainText('Desfeito: Digitar nota');
    // Add > Notes > E, on the toolbar's "Add"
    await button('add').click();
    await page.getByRole('menuitem', { name: /^Notas/ }).hover();
    await page.getByRole('menuitem', { name: /^E\b/ }).click();
    await expect(status).toContainText('Altura: E');
    // Esc ends it; the tip hidden stays hidden
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(cursor).toBeHidden();
    await expect(page.locator('#toast')).toContainText('Modo normal');
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'false');
    await expect(tip).toBeHidden();
    await page.keyboard.press('n');
    await expect(tip).toBeVisible();
    await page.locator('#note-tip-hide').click();
    await expect(tip).toBeHidden();
    await page.keyboard.press('Escape');
    await page.keyboard.press('n');
    await expect(cursor).toBeVisible();
    await expect(tip).toBeHidden();
  });

  // Item L9j: the note written is heard (seekAndPlaySelectedElement), and Play after writing plays the new notes (the
  // model made at the first Play follows the score: PlaybackModel's changesChannel, sent at the next Play); undone, the
  // rests are silent again (tools/leve/check-playback.mjs, part 22, compares every note sent with the score saved)
  test('what was written is heard, and Play after writing plays the new notes; undone, silence again', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    // 100 bars of rests: the first Play, before writing, is silent
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');
    const heard = async () => ((await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ elementsHeard: number }> }).leveStats())) as { elementsHeard: number }).elementsHeard;
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('n');
    await page.keyboard.press('5');
    const before = await heard();
    // Each note written is heard
    await page.keyboard.press('c');
    await expect.poll(heard).toBe(before + 1);
    expect(await loudestOver(page, 600)).toBeGreaterThan(0.005);
    for (const letter of ['d', 'e', 'f']) await page.keyboard.press(letter);
    await expect.poll(heard).toBe(before + 4);
    await page.keyboard.press('Escape');
    // Play from the start: the four notes sound
    await page.getByRole('button', { name: 'Rebobinar' }).click();
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeGreaterThan(0.005);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');
    // The four undone: Play from the start is silent again
    await page.locator('#score').focus();
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+z');
    await expect(page.getByRole('tab', { name: /base/ })).not.toContainText('*');
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Rebobinar' }).click();
    await playAndWait(page);
    expect(await loudestOver(page, 2000)).toBeLessThan(0.0005);
  });

  // Item L9r8: by duration the input's pitch is drawn at the cursor (drawInputPreview) and heard as it is chosen by a
  // letter or an arrow ("Play when setting pitch", Preferences > Note input), and the real-time advance by the pedal
  // clicks the metronome, switched on for 500 ms (tools/leve/check-input-preview.mjs compares the preview's line and the
  // pitch heard with the note written)
  test('by duration: the pitch chosen drawn at the cursor and heard; the real-time advance clicks the metronome', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await playAndWait(page);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-play', 'running');
    type Stats = { inputNotesHeard: number; metronomeClicks: number; elementsHeard: number };
    const stats = () => page.evaluate(() => (window as unknown as { leveStats(): Promise<Stats> }).leveStats()) as Promise<Stats>;
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const preview = page.locator('canvas.input-preview');
    // (item L9r14: by duration the ruler above the staff stands for the cursor, by default)
    const cursor = page.locator('canvas.input-ruler');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('m');
    await expect(cursor).toBeVisible();
    // The preview at the cursor, drawn
    await expect(preview).toBeVisible();
    const box = async () => (await preview.boundingBox())!;
    const inCursor = async () => {
      const [p, c] = [await box(), (await cursor.boundingBox())!];
      return p.x < c.x + c.width + 20 && p.x + p.width > c.x - 20;
    };
    expect(await inCursor()).toBe(true);
    const drawn = () => preview.evaluate((canvas: HTMLCanvasElement) => {
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      let ink = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) ink += 1;
      return ink;
    });
    expect(await drawn()).toBeGreaterThan(20);
    // A letter: heard, and the preview moves to its line; Up: heard again, a step higher
    const heard = (await stats()).inputNotesHeard;
    await page.keyboard.press('c');
    await expect.poll(async () => (await stats()).inputNotesHeard).toBe(heard + 1);
    expect(await loudestOver(page, 600)).toBeGreaterThan(0.005);
    await idle();
    const atC = (await box()).y;
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await stats()).inputNotesHeard).toBe(heard + 2);
    await expect.poll(async () => (await box()).y).toBeLessThan(atC);
    // The duration enters it: the note written heard (as before), not the preview; the preview goes on to the next place
    const elements = (await stats()).elementsHeard;
    const x = (await box()).x;
    await page.keyboard.press('5');
    await expect.poll(async () => (await stats()).elementsHeard).toBe(elements + 1);
    expect((await stats()).inputNotesHeard).toBe(heard + 2);
    await expect.poll(async () => (await box()).x).toBeGreaterThan(x);
    // Preferences > Note input > "Play when setting pitch" off: the letter is not heard, the preview still drawn
    await page.keyboard.press('Escape');
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: /Preferências/ }).click();
    await page.getByRole('tab', { name: 'Inserção de notas' }).click();
    const whenPitch = page.getByRole('checkbox', { name: /Reproduzir ao definir a altura/ });
    await expect(whenPitch).toBeChecked();
    await expect(whenPitch).toBeEnabled();
    await whenPitch.uncheck();
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('dialog', { name: 'Preferências' })).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await idle();
    await page.keyboard.press('m');
    await expect(page.getByRole('button', { name: 'Inserir por duração' })).toHaveAttribute('aria-pressed', 'true');
    await expect(preview).toBeVisible();
    await page.keyboard.press('d');
    await idle();
    await page.waitForTimeout(300);
    expect((await stats()).inputNotesHeard).toBe(heard + 2);
    // Out of the note input by duration there is no preview
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    // The real-time advance by the pedal: the metronome's click, the metronome on for a moment, then off again
    const metronome = page.getByRole('button', { name: 'Metrônomo' });
    await expect(metronome).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Control+Home');
    await page.evaluate(() => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand('note-input-realtime-manual'));
    await idle();
    await expect(preview).toBeHidden();
    const clicks = (await stats()).metronomeClicks;
    await page.keyboard.press('NumpadEnter');
    await expect.poll(async () => (await stats()).metronomeClicks).toBe(clicks + 1);
    expect(await loudestOver(page, 400)).toBeGreaterThan(0.005);
    await expect(metronome).toHaveAttribute('aria-pressed', 'false');
  });

  // Item L9d: the rests, the accidentals, the pitch, the chord and the voices, by their keys, the toolbar and Add > Notes
  // (that the 12 scenarios of item L9d give the real app's bars, tools/leve/check-note-input-app.mjs checks)
  test('the note input keys of L9d: the arrows, an accidental, the voices, the rest and Shift and a letter, on a selection and in note input', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    for (const code of ['pad-rest', 'flat2', 'flat', 'nat', 'sharp', 'sharp2', 'voice-1', 'voice-2']) {
      await expect(button(code)).toHaveAttribute('aria-disabled', 'false');
    }
    // On the selected note: Up a semitone, Ctrl+Down an octave, the flat ("-"), each one change to undo
    await page.keyboard.press('ArrowUp');
    await expect(undo).toHaveAttribute('title', /Alterar altura/);
    await expect(status).not.toContainText('Altura: G5');
    await page.keyboard.press('Control+z');
    await expect(status).toContainText('Altura: G5');
    await page.keyboard.press('Control+ArrowDown');
    await expect(status).toContainText('Altura: G4');
    await page.keyboard.press('-');
    await expect(undo).toHaveAttribute('title', /Alternar acidente/);
    await expect(status).toContainText('Altura: G♭4');
    // In note input: the voice marked (Ctrl+Alt+2), the rest (0), a note and Shift+E on it, the sharp on the toolbar
    await page.keyboard.press('n');
    await page.keyboard.press('Control+Alt+2');
    await expect(button('voice-2')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Control+Alt+1');
    await expect(button('voice-1')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('0');
    await expect(undo).toHaveAttribute('title', /Inserir pausa/);
    await expect(status).toContainText('Pausa');
    await page.keyboard.press('c');
    await page.keyboard.press('Shift+E');
    await expect(undo).toHaveAttribute('title', /Adicionar nota ao acorde/);
    await button('sharp').click();
    await expect(button('sharp')).toHaveAttribute('aria-pressed', 'true');
    // Add > Notes > Add G to chord, on the toolbar's "Add"
    await button('add').click();
    await page.getByRole('menuitem', { name: /^Notas/ }).hover();
    await page.getByRole('menuitem', { name: /^Adicionar G ao acorde/ }).click();
    await expect(status).toContainText('Altura: G');
    await expect(undo).toHaveAttribute('title', /Adicionar nota ao acorde/);
  });

  // Item L9e: the dot, W, Q, T and S on a selected note, the slur that follows the notes in note input (its button) and
  // Add > Lines > Slur (that the keys give the real app's and the prototype's .mscx, tools/leve/check-note-input*.mjs
  // check)
  test('the note input keys of L9e: the dot, W, Q, T and S on a selection, the slur in note input and Add > Lines > Slur', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    for (const code of ['tie', 'add-slur', 'pad-dot']) await expect(button(code)).toHaveAttribute('aria-disabled', 'false');
    // On the selected note, each key one change to undo
    for (const [key, name] of [
      ['.', /Alternar pontos de aumento/],
      ['w', /Aumentar duração/],
      ['q', /Diminuir duração/],
      ['t', /ligadura de prolongamento/],
      ['s', /Adicionar ligadura de expressão/],
    ] as const) {
      await page.keyboard.press(key);
      await expect(undo).toHaveAttribute('title', name);
      await page.keyboard.press('Control+z');
      await expect(undo).not.toHaveAttribute('title', name);
    }
    // In note input the slur's button starts the slur that follows the notes, and ends it
    await page.keyboard.press('n');
    await page.keyboard.press('c');
    await button('add-slur').click();
    await expect(button('add-slur')).toHaveAttribute('aria-pressed', 'true');
    await expect(undo).toHaveAttribute('title', /Adicionar ligadura de expressão/);
    await page.keyboard.press('d');
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    await expect(button('add-slur')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('s');
    await expect(button('add-slur')).toHaveAttribute('aria-pressed', 'false');
    // Add > Lines > Slur, on the toolbar's "Add", on the note selected after Esc
    await page.keyboard.press('Escape');
    await expect(status).toContainText('Nota');
    await button('add').click();
    await page.getByRole('menuitem', { name: /^Linhas/ }).hover();
    await page.getByRole('menuitem', { name: /^Ligadura de expressão/ }).click();
    await expect(undo).toHaveAttribute('title', /Adicionar ligadura de expressão/);
  });

  // Item L9f: the tuplets by Ctrl+3 on a selected note, off with nothing selected, and from the toolbar's tuplet menu in
  // note input, the keys after it still going to the score (that the 25 scenarios give the real app's .mscx,
  // tools/leve/check-note-input*.mjs check)
  test('the tuplets: Ctrl+3 on a selection, off with nothing selected, and the toolbar\'s tuplet menu in note input', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.keyboard.press('Control+3');
    await expect(undo).toHaveAttribute('title', /Adicionar quiáltera/);
    await page.keyboard.press('Control+z');
    await expect(undo).not.toHaveAttribute('title', /Adicionar quiáltera/);
    // Nothing selected: the menu's tuplets are off, and say why
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(status).not.toContainText('Nota');
    await button('tuplet').click();
    const triplet = page.getByRole('menuitem', { name: /^Tercina/ });
    await expect(triplet).toHaveAttribute('aria-disabled', 'true');
    await expect(triplet).toHaveAttribute('title', /nota ou pausa/);
    await page.keyboard.press('Escape');
    // In note input, the quintuplet from the menu, then a letter typed goes to the score
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('n');
    await button('tuplet').click();
    await page.getByRole('menuitem', { name: /^Quintina/ }).click();
    await expect(undo).toHaveAttribute('title', /Adicionar quiáltera/);
    await page.keyboard.press('c');
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
  });

  // Item L9r: Alt and a digit (an interval, not a menu's letter), the toolbar's articulation and flip, J and R on a
  // selected note, Add > Intervals, flip off with nothing selected (that the .mscx of 13 scenarios is the prototype's,
  // tools/leve/check-note-input*.mjs check)
  test('intervals, articulations, flip, enharmonic spelling and repeat on a selected note', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    for (const code of ['add-staccato', 'add-marcato', 'flip']) await expect(button(code)).toHaveAttribute('aria-disabled', 'false');
    for (const [key, name] of [
      ['Alt+Digit3', /Adicionar intervalo/],
      ['Alt+Shift+Digit5', /Adicionar intervalo/],
      ['Shift+S', /Alternar articulação/],
      ['x', /Inverter direção/],
      ['j', /grafia enarmônica/],
      ['r', /Repetir seleção/],
    ] as const) {
      await page.keyboard.press(key);
      await expect(undo).toHaveAttribute('title', name);
      await page.keyboard.press('Control+z');
      await expect(undo).not.toHaveAttribute('title', name);
    }
    // Alt and a digit opened no menu
    await expect(page.getByRole('menu')).toHaveCount(0);
    await button('add-marcato').click();
    await expect(undo).toHaveAttribute('title', /Alternar articulação/);
    await button('flip').click();
    await expect(undo).toHaveAttribute('title', /Inverter direção/);
    // Add > Intervals on the toolbar's "Add"
    await button('add').click();
    await page.getByRole('menuitem', { name: /^Intervalos/ }).hover();
    await page.getByRole('menuitem', { name: /^Terça acima/ }).click();
    await expect(undo).toHaveAttribute('title', /Adicionar intervalo/);
    // Nothing selected: flip does nothing (hasSelection)
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(status).not.toContainText('Nota');
    await button('flip').click();
    await page.keyboard.press('x');
    await page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await expect(undo).toHaveAttribute('title', /Adicionar intervalo/);
  });

  // Item L9r2: by duration (M and the toolbar's button: the letter chooses the note, the duration enters it), the
  // name the screen reader hears, Insert/overwrite (Ctrl+I), a note inserted (Ctrl+Shift and the letter), re-pitch
  // (Ctrl+Shift+I) and the real-time advance (Enter on the number pad: off out of note input, the main Enter not it)
  // (that the .mscx of 14 scenarios is the prototype's, tools/leve/check-note-input*.mjs check)
  test('the note input methods: by duration, insert, re-pitch and the real-time advance', async ({ page }) => {
    await start(page);
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const toast = page.locator('#toast');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    const before = await undo.getAttribute('title');
    // M: by duration, its button marked and its name heard; the letter enters nothing, the duration does
    await page.keyboard.press('m');
    await expect(button('note-input-by-duration')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'false');
    await expect(toast).toHaveText('Modo de inserção por duração');
    await page.keyboard.press('c');
    await idle();
    await expect(undo).toHaveAttribute('title', before ?? '');
    await page.keyboard.press('5');
    await expect(undo).toHaveAttribute('title', /Nota de pad/);
    // The button again ends the note input
    await button('note-input-by-duration').click();
    await expect(button('note-input-by-duration')).toHaveAttribute('aria-pressed', 'false');
    await expect(toast).toHaveText('Modo normal');
    // Out of note input the real-time advance is off: Enter on the number pad does nothing
    await page.keyboard.press('NumpadEnter');
    await idle();
    await expect(undo).toHaveAttribute('title', /Nota de pad/);
    // Ctrl+I: insert; Ctrl+Shift and a letter inserts a note
    await page.keyboard.press('Control+i');
    await expect(toast).toHaveText('Modo de inserção (expandir compassos)');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Shift+E');
    await expect(undo).toHaveAttribute('title', /Inserir nota/);
    await page.keyboard.press('Escape');
    // Ctrl+Shift+I: re-pitch, a letter changes the note there
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+Shift+I');
    await expect(toast).toHaveText('Modo de redefinição de alturas de notas existentes');
    await page.keyboard.press('d');
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    // The real-time advance in note input by the pedal (no key: as its hidden button)
    await page.evaluate(() => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand('note-input-realtime-manual'));
    await idle();
    // (the main Enter is the system break, item L10k: toggleLayoutBreakAvailable is true in note input too)
    await page.keyboard.press('Enter');
    await idle();
    await expect(undo).toHaveAttribute('title', /Quebra de layout/);
    await page.keyboard.press('NumpadEnter');
    await expect(undo).toHaveAttribute('title', /Avanço em tempo real/);
  });

  // Item L9r3: the other actions on notes by their keys: Shift+X, Alt+Shift+Up, Ctrl+Shift+Down (a piano's staff below),
  // Alt++ (Alt and a key no menu opens by is its shortcut), Shift+W, Ctrl+Shift+Backspace, Alt+X on a hairpin and
  // Ctrl+Alt+- on a dynamic; with nothing selected the staff below is off (that the .mscx of 17 scenarios is the
  // prototype's, tools/leve/check-note-input*.mjs check)
  test('the other actions on notes by their keys', async ({ page }) => {
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const command = (code: string) => page.evaluate((c) => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand(c), code);
    await openShort(page, 'tests/fixtures/note-input/piano-base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    for (const key of ['n', '5', 'c', 'd', 'Escape', 'ArrowLeft']) {
      await page.keyboard.press(key);
      await idle();
    }
    const steps: [string, RegExp][] = [
      ['Shift+X', /Espelhar cabeça da nota/],
      ['Alt+Shift+ArrowUp', /Alterar altura/],
      ['Control+Shift+ArrowDown', /Mover acorde\/pausa para pauta/],
      ['Alt+Shift+Equal', /Adicionar ligadura de prolongamento/],
      ['Shift+W', /Aumentar duração/],
    ];
    for (const [key, title] of steps) {
      await page.keyboard.press(key);
      await expect(undo).toHaveAttribute('title', title);
    }
    await expect(page.locator('#menubar [role="menu"]:visible')).toHaveCount(0);
    // The hairpin of bars 11 and 12, the dynamic of bar 7 and the rests of bars 5 and 6 (a full-measure rest), in a range
    for (const [bar, key, title] of [[11, 'Alt+x', /Inverter horizontalmente/], [7, 'Control+Alt+Minus', /Mudar voz/], [5, 'Control+Shift+Backspace', /Inserir compasso de espera completo/]] as const) {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+Home');
      for (let k = 1; k < bar; k += 1) await page.keyboard.press('Control+ArrowRight');
      await page.keyboard.press('Shift+ArrowRight');
      await idle();
      await page.keyboard.press(key);
      await expect(undo).toHaveAttribute('title', title);
    }
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await idle();
    expect(await command('move-down')).toBe(false);
  });

  // Item L10d: Add > Lines: the hairpins by their keys and from the menu (off with no note selected), with the grips of
  // the one added, its end moved by Shift+Right and dragged, Undo and Redo; the ottavas and the note-anchored line from
  // the menu. On the three screens. (That the .mscx of 19 steps is the real app's, tools/leve/check-lines.mjs checks.)
  test('Add > Lines: the hairpins, the ottavas and the note-anchored line', async ({ page }) => {
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const command = (code: string) => page.evaluate((c) => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand(c), code);
    const grips = page.locator('.edit-grips .grip');
    const spanners = async () => {
      const { files } = await dumpOf(page);
      const mscx = files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
      return [...mscx.matchAll(/<Spanner type="(\w+)">\s*<(?:HairPin|Ottava|NoteLine)/g)].map((m) => m[1]).sort();
    };
    await page.locator('#file').setInputFiles('tests/fixtures/lines/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await idle();
    expect(await command('add-hairpin')).toBe(false);
    const note = async () => {
      // (typed at once: the arrow is the selection's, not the grip's that Esc left)
      for (const key of ['Escape', 'Escape', 'Control+Home', 'ArrowRight']) await page.keyboard.press(key);
      await idle();
    };
    await note();
    await page.keyboard.press('Shift+Comma');
    await idle();
    await expect(grips).toHaveCount(4);
    await expect(undo).toHaveAttribute('title', /Adicionar crescendo\/diminuendo/);
    const end = () => page.locator('.edit-grips .grip.current').evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
    const first = await end();
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(async () => (await end()).x).toBeGreaterThan(first.x + 5);
    await idle();
    // Its end dragged two notes on
    const from = await end();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 4 });
    await page.mouse.move(from.x + 80, from.y + from.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await end()).x).toBeGreaterThan(from.x + 30);
    expect(await spanners()).toEqual(['HairPin']);
    for (let k = 0; k < 3; k += 1) await page.keyboard.press('Control+z');
    await idle();
    expect(await spanners()).toEqual([]);
    await page.keyboard.press('Control+y');
    await idle();
    expect(await spanners()).toEqual(['HairPin']);

    // The others from the menu
    const fromMenu = async (name: RegExp) => {
      await page.getByRole('menuitem', { name: 'Adicionar' }).click();
      await page.getByRole('menuitem', { name: /^Linhas$/ }).hover();
      await page.getByRole('menuitem', { name }).click();
      await idle();
    };
    await note();
    await fromMenu(/^Oitava acima/);
    await note();
    await fromMenu(/^Oitava abaixo/);
    await note();
    await fromMenu(/^Linha ancorada em nota/);
    await note();
    await page.keyboard.press('Shift+Period');
    await idle();
    await expect(grips).toHaveCount(4);
    expect(await spanners()).toEqual(['HairPin', 'HairPin', 'NoteLine', 'Ottava', 'Ottava']);
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await page.locator('#score').focus();
      await note();
      await page.keyboard.press('Shift+Comma');
      await idle();
      await expect(grips).toHaveCount(4);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `test-results/lines-${size.width}.png` });
    }
  });

  // Item L10g3: the actions of the palettes' cells by their keys (/, Shift+9, Alt+B and Ctrl+Alt+B) and by their codes
  // (the ones without a key; that the .mscx of 16 steps is the real app's, check-cell-actions.mjs checks)
  test("the actions of the palettes' cells by their keys and codes", async ({ page }) => {
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const command = (code: string) => page.evaluate((c) => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand(c), code);
    // (its first note, a C, has a note after it)
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    await page.locator('#score').focus();
    const first = async () => {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await idle();
    };
    await first();
    for (const [key, title] of [['Slash', /Adicionar nota ornamental/], ['Shift+Digit9', /Adicionar parênteses/], ['Alt+b', /Inserir bend de guitarra/], ['Control+Alt+b', /Inserir bend de guitarra/]] as const) {
      await first();
      await page.keyboard.press(key);
      await idle();
      await expect(undo).toHaveAttribute('title', title);
    }
    await expect(page.locator('#menubar [role="menu"]:visible')).toHaveCount(0);
    for (const [code, title] of [['add-trill', /Alternar ornamento/], ['add-down-bow', /Alternar articulação/], ['clef-bass', /Adicionar clave/], ['sharp-post', /Adicionar acidente/]] as const) {
      await first();
      expect(await command(code)).toBe(true);
      await idle();
      await expect(undo).toHaveAttribute('title', title);
    }
  });

  // Item L9r5: in note input on a tablature the digits and A to K are the frets, Up and Down the strings, Shift and a
  // digit its durations and ";" its rest; out of it the arrows change the pitch again. On a drum set its letters are its
  // drums, with Shift added to the chord (that the .mscx of 13 scenarios is the prototype's, check-note-input*.mjs check)
  test('the tablature and the percussion by their keys', async ({ page }) => {
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const command = (code: string) => page.evaluate((c) => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand(c), code);
    await openShort(page, 'tests/fixtures/note-input/tab-base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await idle();
    await page.keyboard.press('n');
    await idle();
    expect(await command('note-c')).toBe(false);
    const steps: [string, RegExp][] = [
      ['3', /3/],
      ['ArrowDown', /3/],
      ['2', /2/],
      ['ArrowRight', /2/],
      ['Shift+Digit6', /2/],
      ['5', /5/],
      ['ArrowRight', /5/],
      ['h', /7/],
      ['ArrowRight', /7/],
      ['Semicolon', /Inserir pausa/],
      ['Escape', /Inserir pausa/],
      ['ArrowUp', /Mudar posição vertical/],
    ];
    for (const [key, title] of steps) {
      await page.keyboard.press(key);
      await idle();
      await expect(undo).toHaveAttribute('title', title);
    }
    await openShort(page, 'tests/fixtures/note-input/drum-base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    await idle();
    for (const [key, title] of [['b', /Digitar nota/], ['Shift+A', /Adicionar nota ao acorde/], ['Escape', /Adicionar nota ao acorde/]] as const) {
      await page.keyboard.press(key);
      await idle();
      await expect(undo).toHaveAttribute('title', title);
    }
  });

  // Item L9r10: View > Percussion (O) shows the pads of the selected drum set, each with its drum's name, key and MIDI
  // note; a click writes its drum (with Shift added to the chord), Enter on a pad too, and the arrows move between the
  // pads; on a pitched staff it says to select a percussion staff (that the pads write the .mscx the prototype saved
  // for the drums' keys, check-percussion-panel.mjs checks)
  test('the Percussion panel writes the drums of its pads', async ({ page }) => {
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await openShort(page, 'tests/fixtures/note-input/drum-base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('o');
    await expect(page.locator('#panel-title')).toHaveText('Percussão');
    await expect(page.locator('#rail [data-panel="percussion"]')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    await idle();
    const snare = page.locator('.perc-pad[data-pitch="38"]');
    await expect(snare.locator('.perc-name')).toHaveText('Caixa Acústica');
    await expect(snare).toHaveAttribute('aria-description', /MIDI D2/);
    await snare.click();
    await idle();
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    await expect(page.locator('.input-cursor')).toBeVisible();
    await page.locator('.perc-pad[data-pitch="36"]').click({ modifiers: ['Shift'] });
    await idle();
    await expect(undo).toHaveAttribute('title', /Adicionar nota ao acorde/);
    // The keyboard: Enter writes the pad in focus, the arrows go to the next pad
    await snare.focus();
    await page.keyboard.press('ArrowRight');
    const next = page.locator('.perc-pad:focus');
    await expect(next).not.toHaveAttribute('data-pitch', '38');
    await page.keyboard.press('Enter');
    await idle();
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    // Item L9r18: Customize kit: a change applied at once ("Editar bateria"), Cancel puts the drumset back (that the
    // drumset saved is the desktop code's, check-customize-kit.mjs checks)
    await page.locator('.perc-tool', { hasText: 'Customizar kit' }).click();
    const kit = page.locator('#kit-dlg');
    await expect(kit.locator('h2')).toHaveText('Customizar kit');
    await expect(kit.locator('tbody tr')).toHaveCount(128);
    await kit.locator('tr[data-pitch="38"]').click();
    await expect(kit.locator('#kit-name')).toHaveValue('Caixa Acústica');
    await expect(kit.locator('#kit-shortcut')).toHaveText('B');
    const beforeKit = await undo.getAttribute('title');
    await kit.locator('#kit-stem').selectOption({ label: 'Embaixo' });
    await idle();
    await expect(undo).toHaveAttribute('title', /Editar bateria/);
    await kit.getByRole('button', { name: 'Cancelar' }).click();
    await idle();
    await expect(kit).toHaveCount(0);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await idle();
    await page.keyboard.press('Control+z');
    await idle();
    await expect(undo).toHaveAttribute('title', beforeKit!);
    // Item L9r17: Preview plays and writes nothing; Layout > 6 columns, a pad's menu > Delete pad, each undone
    const written = await undo.getAttribute('title');
    await page.locator('.perc-tool', { hasText: 'Visualização' }).click();
    await snare.click();
    await idle();
    await expect(undo).toHaveAttribute('title', written!);
    await page.locator('.perc-tool', { hasText: 'Escrever' }).click();
    await page.locator('.perc-tool', { hasText: 'Layout' }).click();
    await page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: '8 colunas' }).click();
    await page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: /^6$/ }).click();
    await idle();
    await expect(page.locator('.perc-grid')).toHaveAttribute('style', /--perc-columns: 6/);
    await expect(undo).toHaveAttribute('title', /Editar bateria/);
    await snare.click({ button: 'right' });
    await page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: 'Excluir pad' }).click();
    await idle();
    await expect(snare).toHaveCount(0);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await idle();
    await expect(snare).toHaveCount(1);
    // Item L9r20: the sound title, and Layout > Notation preview: each pad's note on a staff, its name as its tooltip
    // (that the drawing is the desktop code's, check-percussion-preview.mjs checks)
    await expect(page.locator('.perc-sound')).toHaveText('MS Basic');
    await page.locator('.perc-tool', { hasText: 'Layout' }).click();
    await page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: 'Preview de notação' }).click();
    await expect(snare.locator('canvas.perc-preview')).toHaveCount(1);
    await expect(snare).toHaveAttribute('title', 'Caixa Acústica');
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { levePercussionPreviews: () => unknown[] }).levePercussionPreviews().length))
      .toBeGreaterThan(0);
    await page.locator('.perc-tool', { hasText: 'Layout' }).click();
    await page.locator('.pop[role="menu"] [role^="menuitem"]', { hasText: 'Nomes dos pads' }).click();
    await expect(snare.locator('.perc-name')).toHaveText('Caixa Acústica');
    // A pitched staff: no pads. Item L9r22: with nothing on a percussion staff selected the panel closes by itself
    // (Preferences > Percussion's "Close the panel automatically"), and opened again it says so (that it opens and
    // closes as the desktop's for each setting, and the shadow note's popup, check-percussion-auto.mjs checks)
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await idle();
    await expect(page.locator('#rail [data-panel="percussion"]')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('o');
    await expect(page.locator('.perc-empty')).toBeVisible();
    await expect(page.locator('.perc-pad[data-pitch]')).toHaveCount(0);
  });

  // Item L10h: the Properties panel (F8): nothing selected and a note; its controls change the score by the
  // action's undo and follow the selection, V and Undo; a number typed; and on a phone (that the .mscx is the real
  // app's, and the undo and the replay, tools/leve/check-properties.mjs checks)
  test('the Properties panel: F8, a note, V and Undo', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/text-base.mscz');
    const rail = page.locator('#rail [data-panel="properties"]');
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    await expect(rail).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator('.prop');
    await expect(panel.locator('.empty')).toBeVisible();
    await expect(panel.locator('.prop-sec').first()).toBeHidden();
    // The first note
    await page.keyboard.press('Control+Home');
    const prop = (key: string) => panel.locator(`[data-prop="${key}"]`).first();
    await expect(panel.locator('.empty')).toBeHidden();
    await page.keyboard.press('ArrowRight');
    await expect(panel.getByRole('heading', { name: 'Nota', exact: true })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Pausa', exact: true })).toBeHidden();
    await expect(prop('visible')).toBeChecked();
    // V, and the panel with it; Ctrl+Z from the panel's check box is the score's
    await page.keyboard.press('v');
    await expect(prop('visible')).not.toBeChecked();
    await page.keyboard.press('Control+z');
    await expect(prop('visible')).toBeChecked();
    await prop('small').click();
    await expect(prop('small')).toBeChecked();
    await expect(prop('small')).toBeFocused();
    await expect(page).toHaveTitle(/^\*/);
    await page.keyboard.press('Control+z');
    await expect(prop('small')).not.toBeChecked();
    // The head's list, the hidden head (the opposite of its property) and the stem's tab
    await prop('head/head').selectOption('1');
    await expect(prop('head/head')).toHaveValue('1');
    await prop('head/visible').click();
    await expect(prop('head/visible')).toBeChecked();
    await expect(prop('visible')).not.toBeChecked();
    await panel.getByRole('tab').nth(0).focus();
    await page.keyboard.press('ArrowRight');
    const stem = panel.getByRole('tab').nth(1);
    await expect(stem).toHaveAttribute('aria-selected', 'true');
    await expect(prop('head/head')).toBeHidden();
    await prop('stem/StemDirection').locator('input[value="1"]').check();
    await expect(prop('stem/StemDirection').locator('input[value="1"]')).toBeChecked();
    // Appearance: a number typed, one out of its range, and one not a number
    await panel.locator('.prop-more > summary').filter({ hasText: 'Aparência' }).click();
    const stretch = prop('stretch');
    await stretch.fill('1200');
    await stretch.press('Enter');
    await expect(stretch).toHaveValue('1000');
    await stretch.press('ArrowDown');
    await expect(stretch).toHaveValue('995');
    await stretch.fill('');
    await stretch.press('Tab');
    await expect(stretch).toHaveValue('995');
    const x = panel.locator('[data-prop="offset"][data-axis="horizontal"]');
    await x.fill('1.5');
    await x.press('Tab');
    await expect(page.locator('.undo [data-a="action://notation/undo"]')).not.toHaveAttribute('aria-disabled', 'true');
    await expect(x).toHaveValue('1.5');
    await expect(panel.locator('[data-prop="offset"][data-axis="vertical"]')).toHaveValue('0');
    // The color with its opacity: one control, kept when the color is chosen again (item L10j4)
    const opacity = panel.locator('.prop-color .cf-percent').first();
    await expect(opacity).toHaveValue('100');
    await opacity.fill('40');
    await opacity.press('Enter');
    await expect(opacity).toHaveValue('40');
    await prop('color').fill('#336699');
    await expect(prop('color')).toHaveValue('#336699');
    await expect(opacity).toHaveValue('40');
    await opacity.fill('150');
    await opacity.press('Enter');
    await expect(opacity).toHaveValue('100');
    // Nothing selected again
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(panel.locator('.empty')).toBeVisible();
    await page.keyboard.press('F8');
    await expect(rail).toHaveAttribute('aria-expanded', 'false');

    // A phone: the panel over the score, nothing wider than it
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/note-input/text-base.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('Control+Home');
    await phone.keyboard.press('ArrowRight');
    await phone.keyboard.press('F8');
    await expect(phone.locator('.prop-sec').first()).toBeVisible();
    await phone.locator('[data-prop="small"]').first().tap();
    await expect(phone.locator('[data-prop="small"]').first()).toBeChecked();
    expect(await phone.locator('#panel .p-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const row = await phone.locator('.prop-check').first().boundingBox();
    expect(row!.height).toBeGreaterThanOrEqual(44);
    await context.close();
  });

  // Item L10h2: the other signs' sections of the Properties panel, each with its sign selected (Alt+Right goes through
  // them): the clef's, the barline's with "Show more", the tuplet's, a whole measure's folded, a text typed, and a phone
  // (that the .mscx is the real app's, tools/leve/check-properties.mjs checks)
  test('the Properties panel: the other signs', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/signs/signs.mscz');
    const panel = page.locator('.prop');
    const section = (name: string) => panel.locator(`[data-sign="${name}"]`);
    const prop = (key: string) => panel.locator(`[data-prop="${key}"]`).first();
    const to = async (n: number): Promise<void> => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < n; i++) await page.keyboard.press('Alt+ArrowRight');
    };
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    // A clef in the middle of a measure, and the one at the start of the score, whose position is the system's
    await to(1);
    await expect(section('clef')).toHaveAttribute('open', '');
    await expect(prop('clef/clefToBarlinePos').locator('input').first()).toBeDisabled();
    await to(12);
    await expect(prop('clef/clefToBarlinePos').locator('input').first()).toBeEnabled();
    await prop('clef/clefToBarlinePos').locator('input[value="2"]').check();
    await expect(prop('clef/clefToBarlinePos').locator('input[value="2"]')).toBeChecked();
    await prop('clef/showCourtesySig').click();
    await expect(prop('clef/showCourtesySig')).not.toBeChecked();
    await expect(section('barline')).toBeHidden();
    await page.keyboard.press('Control+z');
    // (the undo takes off the selection of a sign, as the desktop's)
    await expect(panel.locator('.empty')).toBeVisible();
    await to(12);
    await expect(prop('clef/showCourtesySig')).toBeChecked();
    // A barline: its type, and the count only with a right repeat
    await to(10);
    await expect(section('barline')).toHaveAttribute('open', '');
    await expect(prop('barline/repeatCount')).toBeHidden();
    await prop('barline/type').selectOption('2');
    await expect(prop('barline/type')).toHaveValue('2');
    await section('barline').locator('.prop-more > summary').click();
    await section('barline').getByRole('button', { name: 'Tick 1', exact: true }).click();
    await expect(prop('barline/spanFromOffset')).toHaveValue('-1');
    await expect(prop('barline/spanToOffset')).toHaveValue('-7');
    // A tuplet: a switch and a number within its limits
    await to(25);
    await prop('tuplet/numberType').locator('input[value="1"]').check();
    await prop('tuplet/lineWidth').fill('5');
    await prop('tuplet/lineWidth').press('Enter');
    await expect(prop('tuplet/lineWidth')).toHaveValue('1');
    // A whole measure: the signs' sections folded under the note's
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await expect(section('clef')).toBeVisible();
    await expect(section('clef')).not.toHaveAttribute('open', '');
    await section('clef').locator('summary').click();
    await expect(prop('clef/showCourtesySig')).toBeVisible();

    // A phone: nothing wider than it
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/signs/signs.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('Control+Home');
    for (let i = 0; i < 25; i++) await phone.keyboard.press('Alt+ArrowRight');
    await phone.keyboard.press('F8');
    await expect(phone.locator('[data-sign="tuplet"]')).toBeVisible();
    expect(await phone.locator('#panel .p-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await context.close();
  });

  // Item L10h3: the Properties panel's sections of the lines, the slurs, the dynamics and the tempo, and the Text one
  // (that the .mscx is the real app's, tools/leve/check-properties.mjs checks)
  test('the Properties panel: the lines and the texts', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const panel = page.locator('.prop');
    const section = (name: string) => panel.locator(`[data-sign="${name}"]`);
    const prop = (key: string) => panel.locator(`[data-prop="${key}"]`).first();
    const text = panel.locator('.prop-text-sec');
    const to = async (n: number): Promise<void> => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < n; i++) await page.keyboard.press('Alt+ArrowRight');
    };
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    // A tempo: its number only when it does not follow what is written; and the Text section
    await to(5);
    await expect(section('tempo')).toHaveAttribute('open', '');
    await expect(prop('tempo/tempo')).toBeDisabled();
    await prop('tempo/followText').click();
    await expect(prop('tempo/tempo')).toBeEnabled();
    await expect(prop('tempo/tempo')).toHaveValue('120');
    const bold = text.locator('[data-toggle="bold"]');
    await expect(bold).toHaveAttribute('aria-pressed', 'true');
    await bold.click();
    await expect(bold).toHaveAttribute('aria-pressed', 'false');
    await prop('text/size').fill('14');
    await prop('text/size').press('Enter');
    await expect(prop('text/size')).toHaveValue('14');
    // A dynamic: no Text section; between the staves only without a side chosen
    await to(6);
    await expect(section('dynamic')).toHaveAttribute('open', '');
    await expect(text).toBeHidden();
    await prop('dynamic/voiceAssignment').selectOption('3');
    await expect(prop('dynamic/voiceAssignment')).toHaveValue('3');
    await expect(prop('dynamic/centerBetweenStaves').locator('input').first()).toBeEnabled();
    await prop('dynamic/direction').locator('input[value="1"]').check();
    await expect(prop('dynamic/centerBetweenStaves').locator('input').first()).toBeDisabled();
    // A hairpin: its tabs; a text's offset only with the text
    await to(12);
    const tab = (name: string) => section('hairpin').getByRole('tab', { name, exact: true });
    await expect(tab('Posição')).toHaveAttribute('aria-selected', 'true');
    await tab('Texto').click();
    await expect(prop('hairpin/lineStyle')).toBeHidden();
    await prop('hairpin/beginText').fill('poco');
    await prop('hairpin/beginText').press('Enter');
    await expect(prop('hairpin/beginText')).toHaveValue('poco');
    await expect(text).toBeVisible();
    // A volta: the dashes' length only with dashes
    await to(30);
    await expect(prop('volta/endings')).toHaveValue('1');
    await expect(prop('volta/dashLineLength')).toBeHidden();
    await prop('volta/lineStyle').locator('input[value="1"]').check();
    await expect(prop('volta/dashLineLength')).toBeVisible();
    // A slur, with no tie's placement
    await to(39);
    await expect(prop('slur/lineType')).toBeVisible();
    await expect(prop('slur/tiePlacement')).toBeHidden();
    await prop('slur/lineType').selectOption('1');
    await expect(prop('slur/lineType')).toHaveValue('1');
    await to(43);
    await expect(prop('tie/tiePlacement')).toBeVisible();

    // A phone: nothing wider than it
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/lines/lines.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('Control+Home');
    for (let i = 0; i < 18; i++) await phone.keyboard.press('Alt+ArrowRight');
    await phone.keyboard.press('F8');
    await expect(phone.locator('[data-sign="pedal"]')).toBeVisible();
    await expect(phone.locator('.prop-text-sec')).toBeVisible();
    expect(await phone.locator('#panel .p-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await context.close();
  });

  // Item L10h4: the rest of the Properties panel: Playback, a range's measures and empty staves, the parts, and with
  // nothing selected the score's (that the .mscx is the real app's, tools/leve/check-properties.mjs checks)
  test('the Properties panel: the playback, the measures, the staves and the score', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/panel/panel.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const panel = page.locator('.prop');
    const prop = (key: string) => panel.locator(`[data-prop="${key}"]`).first();
    const button = (name: string) => panel.getByRole('button', { name, exact: true });
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    // Nothing selected: the Show boxes follow View > Show (item L10m), and the empty staves' style is the score's
    await expect(panel.getByRole('heading', { name: 'Aparência da partitura' })).toBeVisible();
    await expect(panel.locator('[data-do="show-invisible"]')).toBeEnabled();
    await expect(panel.locator('[data-do="show-invisible"]')).toBeChecked();
    await expect(button('Configurações de estilo')).toHaveAttribute('aria-disabled', 'false');
    await prop('score/hideEmptyStaves').click();
    await expect(prop('score/hideEmptyStaves')).toBeChecked();
    await expect(undo).toHaveAccessibleName(/estilo/i);
    await page.keyboard.press('Control+z');
    await expect(prop('score/hideEmptyStaves')).not.toBeChecked();
    // A note: its playback, without measures
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Alt+ArrowRight');
    await expect(panel.locator('.prop-more > summary').first()).toHaveText('Reproduzir');
    await panel.locator('.prop-more > summary').first().click();
    await expect(prop('head/velocity')).toHaveValue('64');
    await prop('head/velocity').fill('100');
    await prop('head/velocity').press('Enter');
    await expect(prop('head/velocity')).toHaveValue('100');
    await expect(undo).toHaveAccessibleName(/velocidade|intensidade/i);
    await expect(button('Excluir compassos selecionados')).toBeHidden();
    // Every measure: the systems locked, the empty staves hidden and shown, two measures inserted and removed
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await expect(panel.getByRole('heading', { name: 'Compassos', exact: true })).toBeVisible();
    await expect(panel.locator('[data-do="staves-show"]')).toBeDisabled();
    await panel.locator('[data-do="staves-hide"]').click();
    await expect(panel.locator('[data-do="staves-show"]')).toBeEnabled();
    await page.keyboard.press('Control+z');
    await expect(panel.locator('[data-do="staves-show"]')).toBeDisabled();
    const lock = panel.locator('[data-do="toggle-system-lock"]');
    const unlocked = await lock.textContent();
    await lock.click();
    await expect(lock).not.toHaveText(unlocked!);
    await page.locator('#score').focus();
    await page.keyboard.press('Alt+l');
    await expect(lock).toHaveText(unlocked!);
    await prop('measures/count').fill('2');
    await panel.locator('[data-do="insert"]').click();
    await expect(undo).toHaveAccessibleName(/Add 2 measure/);

    // A phone: nothing wider than it
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/panel/panel.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('Control+Home');
    for (let i = 0; i < 4; i++) await phone.keyboard.press('Alt+ArrowRight');
    await phone.keyboard.press('Control+Shift+ArrowRight');
    await phone.keyboard.press('F8');
    await expect(phone.locator('[data-do="make-into-system"]')).toBeVisible();
    expect(await phone.locator('#panel .p-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await context.close();
  });

  // Item L10h4: in a part, what is linked to the main score
  test('the Properties panel: a part linked to the score', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/panel-part/part.mscz');
    await page.getByRole('tab', { name: /Flute/ }).click();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Alt+ArrowRight');
    await page.keyboard.press('F8');
    const position = page.locator('[data-prop="parts/positionLinkedToMaster"]');
    await expect(position).toBeChecked();
    await expect(page.locator('[data-prop="parts/textLinkedToMaster"]')).toBeHidden();
    await position.click();
    await expect(position).not.toBeChecked();
  });

  // Item L10h5: the properties dialogs: each OK or Apply is one change, undone at once (that the .mscx is the real app's,
  // tools/leve/check-properties.mjs checks)
  test('the properties dialogs: the time signature, the measure and the texts', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/signs/signs.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const go = async (elements: number) => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < elements; i++) await page.keyboard.press('Alt+ArrowRight');
      await page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    };
    await go(3);
    await page.keyboard.press('F8');
    // The time signature: C, and back
    await page.locator('.prop [data-do="time-signature-properties"]').click();
    const time = page.locator('#timesig-dlg');
    await time.getByRole('radio', { name: '¢' }).check();
    await page.locator('#timesig-ok').click();
    await expect(time).toBeHidden();
    await expect(undo).toBeEnabled();
    await page.locator('.prop [data-do="time-signature-properties"]').click();
    await expect(time.getByRole('radio', { name: '¢' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(time).toBeHidden();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    // The measure: Apply keeps it open, and the next measure's
    await go(4);
    await page.keyboard.press('Control+Shift+ArrowRight');
    await page.locator('.prop [data-do="measure-properties"]').click();
    const measure = page.locator('#measure-dlg');
    const stemless = measure.locator('.pd-hit input').nth(1);
    await expect(stemless).not.toBeChecked();
    await stemless.check();
    const heading = await measure.locator('h2').textContent();
    await measure.locator('.pd-step').nth(1).click();
    await expect(measure.locator('h2')).not.toHaveText(heading!);
    await expect(stemless).not.toBeChecked();
    await measure.locator('.pd-step').nth(0).click();
    await expect(measure.locator('h2')).toHaveText(heading!);
    await expect(stemless).toBeChecked();
    await expect(measure.locator('.pd-step').nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(measure).toBeHidden();
    // The staff text: swing
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    await go(87);
    await page.locator('.prop [data-do="staff-text-properties"]').click();
    const text = page.locator('#stafftext-dlg');
    const ratio = text.locator('.dlg-num input');
    await expect(ratio).toBeDisabled();
    await text.getByRole('checkbox').check();
    await text.getByRole('radio').nth(1).check();
    await expect(ratio).toBeEnabled();
    await page.locator('#stafftext-ok').click();
    await expect(undo).toBeEnabled();
    // (the changed text is another one, not selected, as on the desktop: undoChangeElement)
    await go(87);
    await page.locator('.prop [data-do="staff-text-properties"]').click();
    await expect(text.getByRole('radio').nth(1)).toBeChecked();
  });

  // Item L10h5: Staff/Part properties: the names, the advanced style with its preview, the instrument replaced, and the
  // staff type change's section
  test('the properties dialogs: the staff and its type', async ({ page, browser }) => {
    test.setTimeout(120_000);
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/strings-base.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const range = async (p: Page) => {
      await p.locator('#score').focus();
      await p.keyboard.press('Control+Home');
      await p.keyboard.press('Control+a');
    };
    await range(page);
    await page.keyboard.press('F8');
    const opener = page.locator('.prop [data-do="staff-properties"]:visible');
    await opener.click();
    const staff = page.locator('#staff-dlg');
    const name = staff.locator('[data-name="long"]');
    await name.fill('Viola caipira');
    // The line color with its opacity (item L10j4)
    await staff.locator('.cf-percent').fill('25');
    await page.locator('#staff-ok').click();
    await expect(staff).toBeHidden();
    await expect(undo).toBeEnabled();
    await opener.click();
    await expect(name).toHaveValue('Viola caipira');
    await expect(staff.locator('.cf-percent')).toHaveValue('25');
    // Advanced: each change draws the preview again
    await staff.locator('.pd-advanced').click();
    const type = page.locator('#stafftype-dlg');
    const canvas = type.locator('.pd-preview canvas');
    await expect(canvas).toHaveAttribute('data-drawn', /./);
    const drawn = await canvas.getAttribute('data-drawn');
    const colours = () => canvas.evaluate((el: HTMLCanvasElement) => el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data.some((v, i) => i % 4 === 3 && v > 0));
    expect(await colours()).toBe(true);
    await type.locator('.dlg-num input').first().fill('4');
    await type.locator('.dlg-num input').first().press('Tab');
    await expect(canvas).not.toHaveAttribute('data-drawn', drawn!);
    await type.locator('.btn.primary').click();
    await expect(type).toBeHidden();
    await expect(staff.locator('.dlg-num input').first()).toHaveValue('4');
    await page.keyboard.press('Escape');
    await expect(staff).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();

    // The instrument replaced: the Layout panel shows the new one
    await range(page);
    await opener.click();
    const before = await staff.locator('.pd-instrument').textContent();
    await staff.locator('.pd-replace').click();
    const pick = page.locator('#inst-dlg');
    await pick.locator('.inst-search input, input.inst-search').first().fill('violino');
    await pick.locator('.inst-name').getByText('Violino', { exact: true }).first().click();
    await pick.locator('.btn.primary').click();
    await expect(staff.locator('.pd-instrument')).not.toHaveText(before!);
    await page.locator('#staff-ok').click();
    await expect(undo).toBeEnabled();
    await page.locator('#rail [data-panel="layout"]').first().click();
    await expect(page.locator('#panel')).toContainText(/Violin/);

    // The staff type change's section, and the dialog on a phone: nothing wider than it
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/dialogs/dialogs.mscz');
    await range(phone);
    await phone.keyboard.press('F8');
    await phone.locator('.prop [data-do="staff-properties"]:visible').click();
    await expect(phone.locator('#staff-dlg')).toBeVisible();
    expect(await phone.locator('#staff-dlg').evaluate((el) => el.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });

  // Item L10h6: the ornaments', ambitus's, symbols', bends' and tremolo bars' sections, with the curves drawn by the
  // pointer and the keyboard, the chords of a fretboard diagrams' frame, and a phone (that the .mscx is the real app's,
  // tools/leve/check-properties.mjs checks)
  test('the Properties panel: the ornaments, the curves and the chords of a frame', async ({ page, browser }) => {
    const score = 'tests/fixtures/properties/signs2/signs2.mscz';
    await start(page);
    await openShort(page, score);
    const panel = page.locator('.prop');
    const section = (name: string) => panel.locator(`[data-sign="${name}"]`);
    const prop = (key: string) => panel.locator(`[data-prop="${key}"]`).first();
    const to = async (n: number, on: Page = page): Promise<void> => {
      await on.locator('#score').focus();
      await on.keyboard.press('Control+Home');
      for (let i = 0; i < n; i++) await on.keyboard.press('Alt+ArrowRight');
    };
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    // A turn has its two intervals, a trill the whole choice, whose types follow the step
    await to(8);
    await expect(section('ornament')).toHaveAttribute('open', '');
    await prop('ornament/intervalAbove').selectOption('3');
    await expect(prop('ornament/intervalAbove')).toHaveValue('3');
    await expect(prop('ornament/intervalStep')).toBeHidden();
    await to(14);
    await expect(prop('ornament/intervalAbove')).toBeHidden();
    await expect(prop('ornament/ornamentShowAccidental')).toBeEnabled();
    await expect(prop('ornament/ornamentShowCueNote').locator('input').first()).toBeEnabled();
    await prop('ornament/intervalStep').selectOption('4');
    const perfect = panel.locator('[data-prop="ornament/intervalType"]:visible');
    await expect(perfect.locator('option[value="3"]')).toHaveCount(1);
    // The ambitus: a range of its own, and the staff's again
    await to(3);
    await prop('ambitus/topOctave').fill('7');
    await prop('ambitus/topOctave').press('Enter');
    await expect(prop('ambitus/topOctave')).toHaveValue('7');
    await section('ambitus').locator('[data-do="ambitus-update"]').click();
    await expect(prop('ambitus/topOctave')).not.toHaveValue('7');
    await to(22);
    await prop('symbol/scoreFont').selectOption('Leland');
    await expect(prop('symbol/scoreFont')).toHaveValue('Leland');
    // A bend's end, moved by the keyboard and dragged
    await to(28);
    const curve = section('bend').locator('.prop-curve');
    const end = curve.getByRole('slider').nth(1);
    const at = async (): Promise<string | null> => end.getAttribute('aria-valuetext');
    await end.focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(at).toMatch(/60\D+1¼/);
    await expect(end).toBeFocused();
    await end.scrollIntoViewIfNeeded();
    const box = (await curve.boundingBox())!;
    const dot = (await end.locator('.dot').boundingBox())!;
    await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, dot.y + dot.height / 2 - 10, { steps: 4 });
    await page.mouse.up();
    await expect.poll(at).not.toMatch(/\b60\b/);
    const dragged = await at();
    await page.keyboard.press('Control+z');
    await to(28);
    await expect.poll(at).toMatch(/60\D+1¼/);
    expect(dragged).not.toMatch(/1¼/);
    // A tremolo bar's points: a click adds one and takes it off, and so does the keyboard
    await to(24);
    const bar = section('tremolobar').locator('.prop-bar-curve');
    await expect(bar.locator('.curve-line circle')).toHaveCount(3);
    const size = (await bar.boundingBox())!;
    const place = { x: size.width * (3.5 / 13), y: size.height * 0.3 };
    await bar.click({ position: place });
    await expect(bar.locator('.curve-line circle')).toHaveCount(4);
    await expect(prop('tremolobar/tremoloBarType')).toHaveValue('6');
    await bar.click({ position: place });
    await expect(bar.locator('.curve-line circle')).toHaveCount(3);
    await bar.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(bar.locator('.curve-line circle')).toHaveCount(4);
    // The frame's chords: one hidden, one moved up, and all as they were
    await to(51);
    const names = section('fbox').locator('.prop-chord');
    await expect(names).toHaveText(['C', 'G', 'Am']);
    await section('fbox').getByRole('checkbox').nth(1).uncheck();
    await names.nth(2).click();
    await section('fbox').locator('[data-do="chords-up"]').click();
    await expect(names).toHaveText(['C', 'Am', 'G']);
    await expect(names.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(section('fbox').getByRole('checkbox').nth(2)).not.toBeChecked();
    await section('fbox').locator('[data-do="chords-reset"]').click();
    await expect(section('fbox').getByRole('checkbox').nth(2)).toBeChecked();
    await section('fbox').getByRole('tab').nth(1).click();
    await expect(prop('fbox/fretFrameTextScale')).toBeVisible();

    // A phone: nothing wider than it, and the finger drags a point
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, score);
    await to(28, phone);
    await phone.keyboard.press('F8');
    const touched = phone.locator('[data-sign="bend"]');
    await expect(touched).toBeVisible();
    expect(await phone.locator('#panel .p-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const point = touched.getByRole('slider').nth(1);
    expect((await point.locator('.reach').boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await context.close();
  });

  // Item L10j: Format > Style: the score changes as the dialog does, Cancel takes it back and OK is one change; the pages
  // by the keyboard, what switches a control off, and the reset buttons (that the .mscx and the style are the real app's,
  // tools/leve/check-style.mjs checks)
  test('Format > Style: the preview, OK, Cancel and the resets', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const dialog = page.locator('#style-dlg');
    const of = (sid: string) => dialog.locator(`.st-row[data-style="${sid}"]`);
    const number = async (sid: string, value: string): Promise<void> => {
      await of(sid).locator('input').fill(value);
      await of(sid).locator('input').press('Tab');
    };
    const open = async (): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Formatar' }).click();
      await page.getByRole('menuitem', { name: /^Estilo/ }).click();
      await expect(dialog).toBeVisible();
    };
    const drawn = async () => (await dumpOf(page)).main;
    const before = await drawn();

    // The preview, and Cancel
    await open();
    await expect(dialog.getByRole('tab', { name: 'Partitura', exact: true })).toBeFocused();
    await number('staffLineWidth', '0.4');
    await expect.poll(drawn).not.toEqual(before);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect.poll(drawn).toEqual(before);
    await expect(undo).toBeDisabled();

    // Enter keeps the dialog open; OK does all of it at once, with a page chosen by the keyboard
    await open();
    await of('staffLineWidth').locator('input').fill('0.4');
    await of('staffLineWidth').locator('input').press('Enter');
    await expect(dialog).toBeVisible();
    await expect(of('swingRatio').locator('input')).toBeDisabled();
    await of('swingUnit').getByRole('radio', { name: 'Colcheia', exact: true }).check();
    await expect(of('swingRatio').locator('input')).toBeEnabled();
    const tab = dialog.getByRole('tab', { name: 'Partitura', exact: true });
    await tab.focus();
    await page.keyboard.press('ArrowDown');
    const spacing = dialog.getByRole('tab', { name: 'Espaçamento', exact: true });
    await expect(spacing).toBeFocused();
    await expect(spacing).toHaveAttribute('aria-selected', 'true');
    await expect(of('staffDistance').locator('input')).toBeDisabled();
    await dialog.getByRole('radio', { name: 'Desabilitar alinhamento vertical das pautas' }).check();
    await expect(of('staffDistance').locator('input')).toBeEnabled();
    const reset = of('staffDistance').locator('.st-reset');
    await expect(reset).toBeDisabled();
    await number('staffDistance', '9');
    await expect(reset).toBeEnabled();
    // (a smaller most than the least becomes the least)
    await number('maxSystemDistance', '2');
    await expect(of('maxSystemDistance').locator('input')).toHaveValue('8.5');
    await reset.click();
    await expect(of('staffDistance').locator('input')).toHaveValue('6.5');
    await expect(of('staffDistance').locator('input')).toBeFocused();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toBeEnabled();
    const style = async () => (await dumpOf(page)).files['score_style.mss'];
    expect(await style()).toContain('<staffLineWidth>0.4</staffLineWidth>');
    expect(await style()).toContain('<enableVerticalSpread>0</enableVerticalSpread>');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    await expect.poll(drawn).toEqual(before);
    await page.keyboard.press('Control+Shift+z');
    await expect(undo).toBeEnabled();

    // All the styles to default: the dialog shows them at once; its page is the last one shown
    await open();
    await expect(spacing).toHaveAttribute('aria-selected', 'true');
    await dialog.getByRole('button', { name: 'Redefinir todos os estilos para padrão' }).click();
    await expect(dialog.getByRole('radio', { name: 'Habilitar alinhamento vertical das pautas' })).toBeChecked();
    // Every page draws with names for all it has
    for (const each of await dialog.locator('.prefs-tab').all()) {
      await each.click();
      expect(await dialog.locator('.st-page').evaluate((el) => [...el.querySelectorAll('input, select, textarea, fieldset:not([role="none"])')].filter((one) => {
        const label = one.getAttribute('aria-label') ?? one.closest('label')?.textContent ?? one.querySelector('legend')?.textContent;
        return !label?.trim();
      }).length)).toBe(0);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await style()).toContain('<staffLineWidth>0.4</staffLineWidth>');

    // A phone has the pages in a list
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/lines/lines.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('F8');
    await phone.locator('.prop [data-do="edit-style"]').click();
    const small = phone.locator('#style-dlg');
    await expect(small).toBeVisible();
    for (const code of ['spacing', 'header-and-footer', 'lyrics', 'measure-number', 'clefs-key-and-time-signatures', 'bend', 'chord-symbols', 'fretboard-diagrams', 'text-styles', 'tablature-styles']) {
      await small.locator('.st-pages').selectOption(code);
      expect(await small.locator('.prefs-main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await expect(small.locator('[data-style="slurShowTabSimple"]')).toBeVisible();
    await context.close();
  });

  // Item L10k: Format > Page settings (the score changes as the dialog does, Cancel takes it back and OK is one change),
  // Measures per system, the breaks and Format's layout (that the .mscx is the engine's own commands' is
  // .cache/leve/l10k/probe.mjs's check)
  test('Format > Page settings, Measures per system and the breaks', async ({ page, browser }) => {
    await page.addInitScript(() => localStorage.removeItem('leve.metricUnit'));
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const dialog = page.locator('#page-dlg');
    const drawn = async () => (await dumpOf(page)).main;
    const style = async () => (await dumpOf(page)).files['score_style.mss'];
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([name]) => name.endsWith('.mscx'))![1];
    const format = async (item: RegExp): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Formatar' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    const before = await drawn();

    // The fields in millimeters (a Brazilian system measures in them); a width typed is a custom size, shown at once;
    // Enter only sets the field; Cancel takes it all back
    await format(/^Definições da página/);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Milímetro (mm)' })).toBeChecked();
    const size = dialog.getByRole('combobox', { name: 'Tamanho da página' });
    await expect(size).toBeFocused();
    const width = dialog.getByLabel('Largura:');
    const was = await width.inputValue();
    await width.fill('150');
    await width.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(size.locator('option:checked')).toHaveText('Custom');
    await expect.poll(drawn).not.toEqual(before);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(drawn).toEqual(before);
    await expect(undo).toBeDisabled();

    // Landscape, A5 kept on its side, inches, the first page number: OK is one change
    await format(/^Definições da página/);
    await expect(width).toHaveValue(was);
    await size.selectOption({ label: 'A5' });
    await dialog.getByRole('radio', { name: 'Paisagem' }).check();
    await expect(width).toHaveValue('210.06');
    await expect(dialog.getByLabel('Altura:')).toHaveValue('148.08');
    await dialog.getByRole('radio', { name: 'Polegada (in)' }).check();
    await expect(width).toHaveValue('8.27');
    await width.press('ArrowUp');
    await expect(width).toHaveValue('8.32');
    await expect(size.locator('option:checked')).toHaveText('Custom');
    await dialog.getByLabel('Número da primeira página:').fill('3');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toBeEnabled();
    expect(await style()).toContain('<pageWidth>8.32</pageWidth>');
    expect(await style()).toContain('<pageHeight>5.83</pageHeight>');
    expect(await mscx()).toContain('<page-offset>2</page-offset>');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    await expect.poll(drawn).toEqual(before);

    // The unit chosen is kept; Reset all page settings shows the defaults at once; Escape is Cancel
    await format(/^Definições da página/);
    await expect(dialog.getByRole('radio', { name: 'Polegada (in)' })).toBeChecked();
    const top = dialog.getByLabel('Superior').first();
    await top.fill('1');
    await top.press('Tab');
    await expect.poll(drawn).not.toEqual(before);
    await dialog.getByRole('button', { name: 'Redefinir ao padrão todas as configurações de página' }).click();
    await expect(top).toHaveValue('0.59');
    // (the default paper, A4 or Letter, is the engine's: the system's country, engine.worker.ts)
    await expect(size.locator('option:checked')).toHaveText(/^(A4|Letter \/ ANSI A)$/);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(drawn).toEqual(before);
    await expect(undo).toBeDisabled();

    // Measures per system: the whole score without a range, locked 2 measures a system, then the locks removed
    const breaks = page.locator('#breaks-dlg');
    await format(/^Compassos por sistema/);
    await expect(breaks).toBeVisible();
    await expect(breaks.getByRole('radio', { name: 'Bloquear layout com X compassos por sistema' })).toBeFocused();
    await breaks.getByLabel('Número de compassos').fill('2');
    await breaks.getByRole('button', { name: 'OK' }).click();
    await expect(breaks).toBeHidden();
    await expect.poll(async () => (await mscx()).match(/<systemLock>/g)?.length ?? 0).toBeGreaterThan(1);
    await format(/^Compassos por sistema/);
    await breaks.getByRole('radio', { name: 'Remover bloqueios de sistema atual' }).check();
    await breaks.getByRole('button', { name: 'OK' }).click();
    await expect.poll(mscx).not.toContain('<systemLock>');

    // The breaks by their keys on the measure selected, toggled; Stretch and its reset; Ctrl+R
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await expect(page.locator('#status')).toContainText('Barra de compasso');
    await page.keyboard.press('Alt+ArrowRight');
    // (the key waits for the selection shown: without one, it is off)
    await expect(page.locator('#status')).not.toContainText('Barra de compasso');
    await page.keyboard.press('Enter');
    await expect.poll(mscx).toContain('<subtype>line</subtype>');
    await page.keyboard.press('Enter');
    await expect.poll(mscx).not.toContain('<subtype>line</subtype>');
    await page.keyboard.press('Control+Enter');
    await expect.poll(mscx).toContain('<subtype>page</subtype>');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('}');
    await expect.poll(mscx).toContain('<stretch>1.1</stretch>');
    await format(/^Espaçamento/);
    await page.getByRole('menuitem', { name: /^Redefinir extensão do layout/ }).click();
    await expect.poll(mscx).not.toContain('<stretch>');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+r');

    // The Properties' button, on a phone: the dialog in the screen
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/lines/lines.mscz');
    await phone.locator('#score').focus();
    await phone.keyboard.press('F8');
    await phone.locator('.prop [data-do="page-settings"]').click();
    const small = phone.locator('#page-dlg');
    await expect(small).toBeVisible();
    expect(await small.locator('.dlg-body').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await small.getByRole('button', { name: 'Cancelar' }).click();
    await context.close();
  });

  // Item L10l: Tools > Transpose (the whole score without a selection, cleared after OK), the voices swapped and the
  // spellings, each one change to undo
  test('Tools > Transpose, the voices and the spellings', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([name]) => name.endsWith('.mscx'))![1];
    const pitches = async () => [...(await mscx()).matchAll(/<pitch>(\d+)<\/pitch>/g)].map(([, p]) => Number(p));
    const tools = async (...items: RegExp[]): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Ferramentas' }).click();
      for (const item of items) await page.getByRole('menuitem', { name: item }).click();
    };
    const before = await pitches();
    expect(before.length).toBeGreaterThan(0);
    const dialog = page.locator('#transpose-dlg');

    // Without a selection all is selected, a range: To key is on and chosen, with its list focused; Cancel changes nothing
    await tools(/^Transpor/);
    await expect(dialog).toBeVisible();
    const toKey = dialog.getByRole('radio', { name: 'Para o tom' });
    await expect(toKey).toBeEnabled();
    await expect(toKey).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Para o tom' })).toBeFocused();
    await expect(dialog.getByRole('checkbox', { name: 'Transpor armaduras de clave' })).toBeEnabled();
    // (no chord symbol selected)
    await expect(dialog.getByRole('checkbox', { name: /^Transpor cifras/ })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toBeDisabled();

    // By interval, a major second up: every pitch two semitones higher, one change; the selection the dialog made is gone
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await tools(/^Transpor/);
    await dialog.getByRole('radio', { name: 'Por intervalo' }).check();
    await expect(dialog.getByRole('combobox', { name: 'Para o tom' })).toBeDisabled();
    await dialog.getByRole('combobox', { name: 'Tipo de intervalo' }).selectOption({ index: 4 });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(pitches).toEqual(before.map((p) => p + 2));
    await expect(undo).toHaveAttribute('title', /Transposição/);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(pitches).toEqual(before);
    await expect(undo).toBeDisabled();

    // The dialog remembers its choices for the next time; an augmented unison up writes sharps
    await tools(/^Transpor/);
    await expect(dialog.getByRole('radio', { name: 'Por intervalo' })).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Tipo de intervalo' })).toHaveValue('4');
    await dialog.getByRole('combobox', { name: 'Tipo de intervalo' }).selectOption({ index: 1 });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect.poll(pitches).toEqual(before.map((p) => p + 1));
    const tpcs = async () => [...(await mscx()).matchAll(/<tpc>(-?\d+)<\/tpc>/g)].map(([, tpc]) => Number(tpc));
    const sharps = await tpcs();

    // Respell with flats: the same pitches with other spellings, one change to undo
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Reescrever alturas com bemóis/);
    await expect.poll(tpcs).not.toEqual(sharps);
    expect(await pitches()).toEqual(before.map((p) => p + 1));
    await expect(undo).toHaveAttribute('title', /Reescrever alturas com bemóis/);
    await page.keyboard.press('Control+z');
    await expect.poll(tpcs).toEqual(sharps);
    await page.keyboard.press('Control+z');
    await expect.poll(pitches).toEqual(before);
    await expect(undo).toBeDisabled();

    // Exchange voice 1-2 on the whole score: the notes go to voice 2, with rests in voice 1
    const voices = async () => (await mscx()).split('<voice>').length;
    const oneVoice = await voices();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Vozes/, /^Trocar vozes 1-2/);
    await expect.poll(voices).toBeGreaterThan(oneVoice);
    await expect(undo).toHaveAttribute('title', /Trocar vozes/);
    await page.keyboard.press('Control+z');
    await expect.poll(voices).toBe(oneVoice);

    // Fill with slashes: the measures filled with slashes, one change
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Preencher com barras/);
    await expect.poll(async () => (await mscx()).includes('<head>slash</head>')).toBe(true);
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();

    // Regroup rhythms and Resequence rehearsal marks run without changing the pitches
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Reagrupar/);
    await tools(/^Reordenar marcação de ensaio/);
    expect(await pitches()).toEqual(before);
  });

  // Item L10l: Tools > Implode and Explode, on a range of two staves (a flute in quarters, a cello in wholes)
  test('Tools > Implode and Explode', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const staves = async (): Promise<number[][]> => {
      const mscx = Object.entries((await dumpOf(page)).files).find(([name]) => name.endsWith('.mscx'))![1];
      const content = mscx.slice(mscx.lastIndexOf('</Part>'));
      return content.split('<Staff id=').slice(1).map((staff) => [...staff.matchAll(/<pitch>(\d+)<\/pitch>/g)].map(([, p]) => Number(p)));
    };
    const tools = async (item: RegExp): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Ferramentas' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    const before = await staves();
    expect(before[0].every((p) => p === 79) && before[1].every((p) => p === 48)).toBe(true);

    // Implode: the cello's notes join the flute's staff
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Implodir/);
    await expect.poll(async () => (await staves())[0].includes(48)).toBe(true);
    await expect(undo).toHaveAttribute('title', /Implodir/);

    // Explode: the flute's staff spread again over the two staves
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await tools(/^Explodir/);
    await expect.poll(async () => (await staves())[0].includes(48)).toBe(false);
    await expect(undo).toHaveAttribute('title', /Explodir/);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect.poll(staves).toEqual(before);
    await expect(undo).toBeDisabled();
  });

  // Item L10m: View > Show (what the canvas draws, saved with the score, no change to undo nor to save), the
  // Properties' boxes, Concert pitch in the status bar (one change to undo) and the zoom list
  test('View > Show, Concert pitch and the zoom list', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const shown = async () => (await dumpOf(page)).shown.join();
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([name]) => name.endsWith('.mscx'))![1];
    const show = async (item: RegExp): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Visualizar' }).click();
      await page.getByRole('menuitem', { name: 'Exibir', exact: true }).click();
      await page.getByRole('menuitemcheckbox', { name: item }).click();
    };
    const before = await shown();

    // Show frames: on, as the score has it; off, the title frame's border goes, the score keeps it, nothing to undo
    await page.getByRole('menuitem', { name: 'Visualizar' }).click();
    await page.getByRole('menuitem', { name: 'Exibir', exact: true }).click();
    await expect(page.getByRole('menuitemcheckbox', { name: /^Exibir quadros/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('menuitemcheckbox', { name: /^Exibir margens da página/ })).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await show(/^Exibir quadros/);
    await expect.poll(shown).not.toEqual(before);
    await expect.poll(mscx).toContain('<showFrames>0</showFrames>');
    await expect(undo).toBeDisabled();
    await expect(page).not.toHaveTitle(/^\*/);
    await show(/^Exibir quadros/);
    await expect.poll(shown).toEqual(before);

    // The page margins, by the Properties' box with nothing selected, which follows the menu
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    const margins = page.locator('.prop [data-do="show-pageborders"]');
    await expect(margins).not.toBeChecked();
    await expect(margins).toBeEnabled();
    await margins.click();
    await expect(margins).toBeChecked();
    await expect.poll(shown).not.toEqual(before);
    await expect.poll(mscx).toContain('<showMargins>1</showMargins>');
    await show(/^Exibir margens da página/);
    await expect(margins).not.toBeChecked();
    await expect.poll(shown).toEqual(before);
    await expect(undo).toBeDisabled();

    // Concert pitch, in the status bar: one change, undone
    const concert = page.locator('#concert-pitch');
    await expect(concert).toHaveAttribute('aria-pressed', 'false');
    await concert.click();
    await expect(concert).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await dumpOf(page)).files['score_style.mss']).toContain('<concertPitch>1</concertPitch>');
    await expect(undo).toHaveAttribute('title', /Mostrar tom de concerto/);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(concert).toHaveAttribute('aria-pressed', 'false');
    await expect(undo).toBeDisabled();

    // The zoom list: a percentage, then Whole page, marked, which follows the window's size
    const zoom = page.locator('#zoom-level');
    await page.locator('#zoom-list').click();
    await page.getByRole('menuitemcheckbox', { name: '200%' }).click();
    await expect(zoom).toHaveValue('200%');
    await page.locator('#zoom-list').click();
    await expect(page.getByRole('menuitemcheckbox', { name: '200%' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemcheckbox', { name: 'Página inteira' }).click();
    const whole = await zoom.inputValue();
    expect(whole).not.toBe('200%');
    await page.locator('#zoom-list').click();
    await expect(page.getByRole('menuitemcheckbox', { name: 'Página inteira' })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1600, height: 700 });
    await expect(zoom).not.toHaveValue(whole);

    // On a phone, with no status bar: Concert pitch and the zoom list in the menu
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/lines/lines.mscz');
    await phone.locator('#menu1').tap();
    await expect(phone.getByRole('menuitemcheckbox', { name: /Tom de concerto/ })).toHaveAttribute('aria-checked', 'false');
    await phone.getByRole('menuitem', { name: 'Zoom' }).tap();
    await expect(phone.getByRole('menuitemcheckbox', { name: 'Largura da Página' })).toBeVisible();
    await context.close();
  });

  // Item L10m2: the status bar's view modes: the continuous views (one page, the whole score), saved with the score and
  // marking it not saved, with nothing to undo; the Properties' system buttons only out of the horizontal one; the page
  // view again draws what it drew
  test('The view modes of the status bar', async ({ page, browser }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const button = page.locator('#view-mode');
    const pages = page.locator('#score canvas.page');
    const viewSettings = async () => (await dumpOf(page)).files['viewsettings.json'];
    const choose = async (name: string): Promise<void> => {
      await button.click();
      await page.getByRole('menuitemcheckbox', { name, exact: true }).click();
    };
    const before = (await dumpOf(page)).shown.join();
    const pageCount = await pages.count();
    const paper = (await pages.first().boundingBox())!;
    expect(paper.height).toBeGreaterThan(paper.width);
    await expect(button).toHaveText('Visualização da página');
    await button.click();
    await expect(page.getByRole('menuitemcheckbox', { name: 'Visualização da página', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');

    // The horizontal continuous view: one page, wider than high, saved as the desktop names it ("continuous_v")
    await choose('Visualização contínua (horizontal)');
    await expect(button).toHaveText('Visualização contínua');
    await expect(pages).toHaveCount(1);
    // (the canvas of the page is replaced when the view is laid out again: read its size until it is the new one)
    const shape = async () => {
      const box = await pages.first().boundingBox();
      return box ? { wide: box.width > box.height * 3, paperWide: Math.abs(box.width - paper.width) < 2, short: box.height < paper.height } : null;
    };
    await expect.poll(shape).toMatchObject({ wide: true });
    await expect.poll(viewSettings).toContain('"viewMode": "continuous_v"');
    await expect(page).toHaveTitle(/^\*/);
    await expect(undo).toBeDisabled();
    // The Properties: no system buttons with measures selected
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('F8');
    const lock = page.locator('.prop [data-do="toggle-system-lock"]');
    await expect(page.locator('.prop [data-do="insert"]')).toBeVisible();
    await expect(lock).toBeHidden();
    // Page Down moves the view sideways
    await page.locator('#score').focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => page.locator('#score').evaluate((desk) => desk.scrollLeft)).toBeGreaterThan(0);

    // The vertical one: one page, of the paper's width and only as high as its systems; its system buttons are there
    await choose('Visualização contínua (vertical)');
    await expect(button).toHaveText('Visualização contínua');
    await expect(pages).toHaveCount(1);
    await expect.poll(shape).toMatchObject({ wide: false, paperWide: true, short: true });
    await expect.poll(viewSettings).toContain('"viewMode": "continuous_h"');
    await expect(lock).toBeVisible();

    // The page view again: the pages as before, the file's settings back
    await choose('Visualização da página');
    await expect(button).toHaveText('Visualização da página');
    await expect(pages).toHaveCount(pageCount);
    await expect.poll(async () => (await dumpOf(page)).shown.join()).toEqual(before);
    await expect.poll(viewSettings).toContain('"viewMode": "page"');
    await expect(undo).toBeDisabled();

    // On a phone, with no status bar: in the menu
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/properties/lines/lines.mscz');
    await phone.locator('#menu1').tap();
    await phone.getByRole('menuitem', { name: 'Visualização da página' }).tap();
    await phone.getByRole('menuitemcheckbox', { name: 'Visualização contínua (vertical)' }).tap();
    await expect(phone.locator('#score canvas.page')).toHaveCount(1);
    await context.close();
  });

  // Item L10m4: the panel of the horizontal continuous view (ContinuousPanel): hidden while the first measure starts in
  // the view, then at the view's left edge with the names, clef, key and time signature in the invisible color
  test('The panel of the horizontal continuous view', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const desk = page.locator('#score');
    const panel = page.locator('#score .continuous-panel');
    const canvas = panel.locator('canvas');
    await expect(panel).toBeHidden();
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização contínua (horizontal)', exact: true }).click();
    await expect.poll(async () => {
      const box = await page.locator('#score canvas.page').first().boundingBox();
      return box ? box.width > box.height * 3 : false;
    }).toBe(true);
    await expect(panel).toBeHidden();
    // The gray of the invisible elements (#808080) the panel draws, and the white of its background
    const inks = () =>
      canvas.evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let gray = 0;
        let white = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 200 && Math.abs(data[i] - 128) < 8 && data[i] === data[i + 1] && data[i] === data[i + 2]) gray += 1;
          if (data[i + 3] === 255 && data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 255) white += 1;
        }
        return { gray, white };
      });
    const leftEdge = async () => {
      const [view, drawn] = await Promise.all([desk.boundingBox(), canvas.boundingBox()]);
      return view && drawn ? Math.round(drawn.x - view.x) : null;
    };
    // Scrolled past the first measure: shown at the view's left edge, and it stays there as the view goes on
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth / 3));
    await expect(panel).toBeVisible();
    await expect.poll(leftEdge).toBe(0);
    await expect.poll(async () => (await inks()).gray).toBeGreaterThan(100);
    expect((await inks()).white).toBeGreaterThan(100);
    await desk.evaluate((d) => (d.scrollLeft = (d.scrollWidth * 2) / 3));
    await expect.poll(leftEdge).toBe(0);
    await expect(panel).toBeVisible();
    // Ctrl+Home: the first element, with the start of the score in view, and no panel
    await desk.focus();
    await page.keyboard.press('Control+Home');
    await expect(panel).toBeHidden();
    // Back at the start, and out of the horizontal view: none
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth / 2));
    await expect(panel).toBeVisible();
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização da página', exact: true }).click();
    await expect(panel).toBeHidden();
  });

  // Item L10m5: the one page of the horizontal continuous view of a long score is asked for and drawn by the part of it
  // near the view (leve_page_region_json), on a canvas over the page, again as the view scrolls past what it got and
  // after an edit, which makes the page wider without drawing it all again
  test('The horizontal continuous view of a long score, by the part in view', async ({ page }) => {
    await start(page);
    // (not openShort: two of its three pages are drawn in the page view)
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/triumph.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
    const desk = page.locator('#score');
    const sheet = page.locator('#score canvas.page');
    const piece = page.locator('#score canvas.piece');
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização contínua (horizontal)', exact: true }).click();
    await expect(sheet).toHaveCount(1);
    await expect(piece).toHaveCount(1);
    // The ink drawn: the dark pixels of the piece
    const ink = () =>
      piece.evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let dark = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] < 100 && data[i + 1] < 100 && data[i + 2] < 100) dark += 1;
        return dark;
      });
    await expect.poll(ink).toBeGreaterThan(1000);
    // (the page is far wider than what is drawn of it)
    const drawnWidth = async () => (await piece.boundingBox())!.width;
    expect(await drawnWidth()).toBeLessThan((await sheet.boundingBox())!.width / 2);
    // Scrolled to the end: drawn there, with the music of the end
    const at = () => piece.getAttribute('data-rect');
    const first = await at();
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth));
    await expect.poll(at).not.toBe(first);
    await expect.poll(ink).toBeGreaterThan(1000);
    // (from the view's left edge to the page's end: the view shows the margin past the page too)
    const [view, drawn, whole] = await Promise.all([desk.boundingBox(), piece.boundingBox(), sheet.boundingBox()]);
    expect(drawn!.x).toBeLessThanOrEqual(view!.x);
    expect(drawn!.x + drawn!.width).toBeGreaterThanOrEqual(Math.min(view!.x + view!.width, whole!.x + whole!.width) - 1);
    // Sixteenth notes in the first bar: the page takes its new width, and is drawn again where the view is
    const width = async () => Math.round((await sheet.boundingBox())!.width);
    const before = await width();
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await desk.focus();
    await page.keyboard.press('Control+Home');
    await idle();
    await page.keyboard.press('n');
    await idle();
    await page.keyboard.press('3');
    for (let i = 0; i < 16; i += 1) await page.keyboard.press(i % 2 ? 'd' : 'c');
    await idle();
    await expect.poll(width).not.toBe(before);
    await expect(sheet).toHaveCount(1);
    await expect(piece).toHaveCount(1);
    await expect.poll(ink).toBeGreaterThan(1000);
    await page.keyboard.press('Escape');
    // The page view: its pages drawn whole again
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização da página', exact: true }).click();
    await expect(sheet).toHaveCount(3);
    await expect(piece).toHaveCount(0);
  });

  // Item L10m6: the selection drawn over the one page of the horizontal continuous view of a long score is asked for
  // only in the part of the page asked for (leve_selection_region_json), again as the view scrolls past it
  test('The selection over the horizontal continuous view of a long score, by the part in view', async ({ page }) => {
    // The selection's requests to the worker: whether each named a part of the page
    await page.addInitScript(() => {
      const w = window as unknown as { leveSelectionAsked: boolean[] };
      w.leveSelectionAsked = [];
      const Original = Worker;
      (window as unknown as { Worker: typeof Worker }).Worker = class extends Original {
        postMessage(message: unknown, options?: StructuredSerializeOptions | Transferable[]): void {
          const m = message as { type?: string; region?: unknown } | null;
          if (m?.type === 'selectionPage') w.leveSelectionAsked.push(Array.isArray(m.region));
          super.postMessage(message, options as StructuredSerializeOptions);
        }
      };
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/triumph.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
    const desk = page.locator('#score');
    const piece = page.locator('#score canvas.piece');
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização contínua (horizontal)', exact: true }).click();
    await expect(piece).toHaveCount(1);
    // The selection's blue (voice 1's) drawn on the piece
    const blue = () =>
      piece.evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] < 60 && data[i + 1] > 60 && data[i + 1] < 140 && data[i + 2] > 150) count += 1;
        return count;
      });
    const asked = () => page.evaluate(() => (window as unknown as { leveSelectionAsked: boolean[] }).leveSelectionAsked);
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await expect.poll(blue).toBe(0);
    await desk.focus();
    await page.keyboard.press('Control+a');
    await idle();
    await expect.poll(blue).toBeGreaterThan(1000);
    // Scrolled to the end: the selection there drawn too, asked for with the part of the page there
    const at = () => piece.getAttribute('data-rect');
    const first = await at();
    const before = (await asked()).length;
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth));
    await expect.poll(at).not.toBe(first);
    await expect.poll(blue).toBeGreaterThan(1000);
    const all = await asked();
    expect(all.length).toBeGreaterThan(before);
    expect(all.every(Boolean)).toBe(true);
    // Nothing selected: drawn without it
    await page.keyboard.press('Escape');
    await idle();
    await expect.poll(blue).toBe(0);
  });

  // Item L10n: View > Navigator (NotationNavigator): the score small in a band of 100 pixels under it (beside it with the
  // pages in a column), downloaded only when it opens, the pages drawn as printing with their numbers in the page view,
  // the part in view in a rectangle that follows the view, a press bringing the view's middle there and a drag moving
  // it; kept shown for the next visit, and in the continuous view the one page drawn by the part near the band's view
  test('Navigator: the score small under it, the view in a rectangle, pressed and dragged', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const fetched: string[] = [];
    page.on('request', (request) => fetched.push(request.url()));
    // The pages the worker is asked for, and whether as printing
    await page.addInitScript(() => {
      const w = window as unknown as { levePagesAsked: { print: boolean; region: boolean }[] };
      w.levePagesAsked = [];
      const Original = Worker;
      (window as unknown as { Worker: typeof Worker }).Worker = class extends Original {
        postMessage(message: unknown, options?: StructuredSerializeOptions | Transferable[]): void {
          const m = message as { type?: string; region?: unknown; print?: boolean } | null;
          if (m?.type === 'page') w.levePagesAsked.push({ print: !!m.print, region: Array.isArray(m.region) });
          super.postMessage(message, options as StructuredSerializeOptions);
        }
      };
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/triumph.mscz');
    await expect(page.locator('#score canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
    const asked = () => page.evaluate(() => (window as unknown as { levePagesAsked: { print: boolean; region: boolean }[] }).levePagesAsked);
    expect((await asked()).some((a) => a.print)).toBe(false);
    expect(fetched.some((url) => /\/navigator-[^/]*\.(js|css)$/.test(url))).toBe(false);

    const navigator = page.locator('.navigator');
    const sheets = navigator.locator('canvas.page');
    const numbers = navigator.locator('.nav-numbers span');
    const cursor = navigator.locator('.nav-cursor');
    const desk = page.locator('#score');
    const openMenu = async () => {
      await page.getByRole('menuitem', { name: 'Visualizar' }).click();
      return page.getByRole('menuitemcheckbox', { name: /^Navegador/ });
    };
    const unchecked = await openMenu();
    await expect(unchecked).toHaveAttribute('aria-checked', 'false');
    await unchecked.click();
    await expect(navigator).toBeVisible();
    expect(fetched.some((url) => /\/navigator-[^/]*\.js$/.test(url))).toBe(true);
    await expect(navigator).toHaveAttribute('title', 'Navegador');
    // Under the score, 100 pixels high, the score's box ending where it starts
    const [deskBox, navBox] = [(await desk.boundingBox())!, (await navigator.boundingBox())!];
    expect(Math.round(navBox.height)).toBe(100);
    expect(Math.abs(navBox.y - (deskBox.y + deskBox.height))).toBeLessThan(2);
    expect(Math.abs(navBox.width - deskBox.width)).toBeLessThan(2);
    // The three pages, the last as high as the band, drawn as printing, with their numbers
    await expect(sheets).toHaveCount(3);
    await expect(navigator.locator('canvas.page[data-drawn]')).toHaveCount(3);
    await expect(numbers).toHaveText(['1', '2', '3']);
    expect(Math.abs((await sheets.last().boundingBox())!.height - 99)).toBeLessThan(1.5);
    expect((await asked()).filter((a) => a.print).length).toBeGreaterThanOrEqual(3);
    const ink = () =>
      sheets.first().evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let dark = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] < 200) dark += 1;
        return dark;
      });
    await expect.poll(ink).toBeGreaterThan(150);
    // The rectangle: the part in view, on the first page at first
    await expect(cursor).toBeVisible();
    const rect = async () => (await cursor.boundingBox())!;
    const first = (await sheets.first().boundingBox())!;
    const r0 = await rect();
    expect(r0.x).toBeGreaterThanOrEqual(first.x - 1);
    expect(r0.x).toBeLessThan(first.x + first.width);
    // It follows the view
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth));
    await expect.poll(async () => (await rect()).x).toBeGreaterThan(r0.x + 20);
    // A press on the first page brings the view's middle there
    await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
    await expect.poll(() => desk.evaluate((d) => d.scrollLeft)).toBeLessThan(400);
    // (the point pressed in the rectangle: the view cannot go past the start to have its middle there)
    await expect.poll(async () => {
      const r = await rect();
      return Math.abs(r.x + r.width / 2 - (first.x + first.width / 2)) < r.width / 2 + 2;
    }).toBe(true);
    // A drag of the rectangle moves the view as much, in the score's units
    const before = await desk.evaluate((d) => d.scrollLeft);
    const r1 = await rect();
    await page.mouse.move(r1.x + r1.width / 2, r1.y + r1.height / 2);
    await page.mouse.down();
    await page.mouse.move(r1.x + r1.width / 2 + 20, r1.y + r1.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => desk.evaluate((d) => d.scrollLeft)).toBeGreaterThan(before + 100);
    await expect.poll(async () => (await rect()).x).toBeGreaterThan(r1.x + 15);
    // The wheel over the band moves nothing
    const scrolled = await desk.evaluate((d) => d.scrollLeft);
    await page.mouse.move(navBox.x + 50, navBox.y + 50);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(200);
    expect(await desk.evaluate((d) => d.scrollLeft)).toBe(scrolled);

    // An edit draws the band's page again (once the edits stop)
    const count = (await asked()).filter((a) => a.print).length;
    await desk.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('v');
    await expect.poll(async () => (await asked()).filter((a) => a.print).length).toBeGreaterThan(count);
    await page.keyboard.press('Control+z');

    // The horizontal continuous view: one page, no numbers, asked for by the part near the band's view
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização contínua (horizontal)', exact: true }).click();
    await expect(sheets).toHaveCount(1);
    await expect(numbers).toHaveCount(0);
    await expect(cursor).toBeVisible();
    await expect.poll(async () => (await asked()).some((a) => a.print && a.region)).toBe(true);
    await desk.evaluate((d) => (d.scrollLeft = d.scrollWidth));
    await expect.poll(async () => {
      const [r, n] = [await rect(), (await navigator.boundingBox())!];
      return r.x + r.width <= n.x + n.width + 1 && r.x >= n.x - 1;
    }).toBe(true);
    await page.locator('#view-mode').click();
    await page.getByRole('menuitemcheckbox', { name: 'Visualização da página', exact: true }).click();
    await expect(numbers).toHaveText(['1', '2', '3']);

    // Kept shown: there with the next score after reloading; View > Navigator hides it, the score's box whole again
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/triumph.mscz');
    await expect(navigator).toBeVisible({ timeout: 60_000 });
    await expect(numbers).toHaveText(['1', '2', '3']);
    const checked = await openMenu();
    await expect(checked).toHaveAttribute('aria-checked', 'true');
    await checked.click();
    await expect(navigator).toBeHidden();
    await expect.poll(async () => Math.round((await desk.boundingBox())!.height)).toBeGreaterThan(Math.round(deskBox.height) + 90);
    expect(errors).toEqual([]);

    // On a tablet and a phone the pages are in a column: the band is beside the score, 100 pixels wide
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/canvas/triumph.mscz');
      await expect(touch.locator('#score canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
      await touch.getByRole('button', { name: 'Menu', exact: true }).tap();
      await touch.getByRole('menuitem', { name: 'Visualizar' }).tap();
      await touch.getByRole('menuitemcheckbox', { name: /^Navegador/ }).tap();
      const band = touch.locator('.navigator');
      await expect(band).toBeVisible();
      await expect(band.locator('canvas.page[data-drawn]').first()).toBeAttached();
      const [d, n] = [(await touch.locator('#score').boundingBox())!, (await band.boundingBox())!];
      expect(Math.round(n.width)).toBe(100);
      expect(Math.abs(n.x - (d.x + d.width))).toBeLessThan(2);
      expect(n.x + n.width).toBeLessThanOrEqual(width + 0.5);
      // A tap on the last page brings the view there
      const last = (await band.locator('canvas.page').last().boundingBox())!;
      await touch.mouse.click(last.x + last.width / 2, last.y + last.height / 2);
      await expect.poll(() => touch.locator('#score').evaluate((s) => s.scrollTop)).toBeGreaterThan(500);
      await context.close();
    }
  });

  // Item L10n2: View > Timeline (F12), a band under the score with the meta rows and the grid of measures by staff
  test('Timeline: the meta rows and the measures by staff under the score, which select', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const fetched: string[] = [];
    page.on('request', (request) => fetched.push(request.url()));
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/reunion.mscz');
    await expect(page.locator('#score canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
    expect(fetched.some((url) => /\/timeline-[^/]*\.(js|css)$/.test(url))).toBe(false);

    type State = { measures: number; staves: string[]; metas: { row: number; text: string; selected: boolean }[]; cells: string[]; selected: string[]; range: boolean };
    const state = () => page.evaluate(() => (window as unknown as { leveTimelineState(): State | null }).leveTimelineState());
    const pointOf = (target: { column: number; staff: number } | { meta: string } | { measures: number }) =>
      page.evaluate((t) => (window as unknown as { leveTimelinePoint(t: unknown): { x: number; y: number } | null }).leveTimelinePoint(t), target);
    const band = page.locator('#timeline');
    const button = page.locator('#rail-timeline');
    const desk = page.locator('#score');

    // F12 opens it under the score, room for the meta rows and three staves, its code downloaded then
    await desk.focus();
    await page.keyboard.press('F12');
    await expect(band).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(fetched.some((url) => /\/timeline-[^/]*\.js$/.test(url))).toBe(true);
    const [deskBox, bandBox] = [(await desk.boundingBox())!, (await band.boundingBox())!];
    expect(Math.round(bandBox.height)).toBe(1 + 36 + 220);
    expect(bandBox.y).toBeGreaterThanOrEqual(deskBox.y + deskBox.height - 1);
    await expect(band.getByRole('heading', { name: 'Linha do tempo' })).toBeVisible();
    // The meta rows' names in the app's language, then a row per staff named by its part
    await expect(band.locator('.tl-meta-names li')).toHaveText(['Andamento', 'Fórmula de compasso', 'Marcação de ensaio', 'Armaduras de clave', 'Barras de compasso', 'Saltos e marcadores', 'Compassos']);
    await expect.poll(async () => (await state())?.measures ?? 0).toBeGreaterThan(10);
    const shown = (await state())!;
    await expect(band.locator('.tl-staff-names li')).toHaveCount(shown.staves.length);
    // reunion: the piano's two staves; the tempo, the time signature and the key at the start, each in its row
    expect(shown.staves).toEqual(['Piano', 'Piano']);
    expect(shown.metas.some((m) => m.row === 0 && m.text.startsWith('Andante con moto'))).toBe(true);
    expect(shown.metas.some((m) => m.row === 1 && /^\d+\/\d+$/.test(m.text))).toBe(true);
    expect(shown.metas.some((m) => m.row === 3 && m.text === '1♭')).toBe(true);
    expect(shown.selected.every((row) => !row.includes('1'))).toBe(true);

    // A press on a measure of a staff selects it, as a range
    const press = async (target: Parameters<typeof pointOf>[0], modifiers: string[] = []) => {
      const point = (await pointOf(target))!;
      for (const key of modifiers) await page.keyboard.down(key);
      await page.mouse.click(point.x, point.y);
      for (const key of modifiers) await page.keyboard.up(key);
    };
    await press({ column: 2, staff: 0 });
    await expect.poll(async () => (await state())?.selected[0].slice(0, 5)).toBe('00100');
    expect((await state())!.range).toBe(true);
    // Shift extends the range to a measure of another staff
    await press({ column: 4, staff: 1 }, ['Shift']);
    await expect.poll(async () => (await state())?.selected.slice(0, 2).map((row) => row.slice(0, 6))).toEqual(['001110', '001110']);
    // Ctrl with a selection clears it; without one, it selects the whole measure
    await press({ column: 3, staff: 0 }, ['Control']);
    await expect.poll(async () => (await state())?.selected.every((row) => !row.includes('1'))).toBe(true);
    await press({ column: 3, staff: 0 }, ['Control']);
    await expect.poll(async () => (await state())?.selected.every((row) => row.slice(0, 5) === '00010')).toBe(true);
    // A value of a meta row selects its elements, and is marked
    const timeSig = shown.metas.find((m) => m.row === 1)!.text;
    await press({ meta: timeSig });
    await expect.poll(async () => (await state())?.metas.find((m) => m.row === 1)?.selected).toBe(true);
    // An edit reads the rows again: a measure with notes, its notes deleted, is empty; undone, it has them again
    const column = shown.cells[0].indexOf('1');
    expect(column).toBeGreaterThanOrEqual(0);
    await press({ column, staff: 0 });
    const notes = async () => Number((await state())?.cells[0][column]) & 1;
    await expect.poll(async () => (await state())?.cells[0][column]).toBe('3');
    await desk.focus();
    await page.keyboard.press('Delete');
    await expect.poll(notes).toBe(0);
    await page.keyboard.press('Control+z');
    await expect.poll(notes).toBe(1);

    // The band's close hides it, the focus back on the rail's button; View > Timeline shows it again, checked
    await band.getByRole('button', { name: 'Fechar o painel' }).click();
    await expect(band).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('menuitem', { name: 'Visualizar' }).click();
    const item = page.getByRole('menuitemcheckbox', { name: /^Linha do tempo/ });
    await expect(item).toHaveAttribute('aria-checked', 'false');
    await item.click();
    await expect(band).toBeVisible();
    expect(errors).toEqual([]);

    // On a tablet (its rail button) and a phone (the rail's "More"): across the window under the score; a tap selects
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/canvas/reunion.mscz');
      await expect(touch.locator('#score canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
      if (width > 600) await touch.locator('#rail-timeline').tap();
      else {
        await touch.locator('#rail-more').tap();
        await touch.getByRole('menuitemcheckbox', { name: 'Linha do tempo' }).tap();
      }
      const touchBand = touch.locator('#timeline');
      await expect(touchBand).toBeVisible();
      const box = (await touchBand.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
      if (width <= 600) expect(Math.round(box.width)).toBe(width);
      const touchState = () => touch.evaluate(() => (window as unknown as { leveTimelineState(): State | null }).leveTimelineState());
      await expect.poll(async () => (await touchState())?.measures ?? 0).toBeGreaterThan(10);
      const cell = (await touch.evaluate(() => (window as unknown as { leveTimelinePoint(t: unknown): { x: number; y: number } | null }).leveTimelinePoint({ column: 1, staff: 0 })))!;
      await touch.touchscreen.tap(cell.x, cell.y);
      await expect.poll(async () => (await touchState())?.selected[0].slice(0, 3)).toBe('010');
      await context.close();
    }
  });

  // Item L10n3: the rest of View > Timeline: the drag and the lasso, the zoom, the value under the mouse, the meta rows'
  // context menu, arrows and collapse, the eyes, Edit instruments and the band's height
  test('Timeline: drag, lasso, zoom, the meta rows moved and hidden, the eyes and the height', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/canvas/reunion.mscz');
    await expect(page.locator('#score canvas.page[data-drawn]').first()).toBeAttached({ timeout: 60_000 });
    type State = {
      measures: number;
      metas: { row: number; text: string; selected: boolean; x: number }[];
      selected: string[];
      gridWidth: number;
      rows: string[];
      height: number;
      hovered: string | null;
    };
    const state = () => page.evaluate(() => (window as unknown as { leveTimelineState(): State | null }).leveTimelineState());
    const pointOf = (target: { column: number; staff: number } | { meta: string } | { measures: number }) =>
      page.evaluate((t) => (window as unknown as { leveTimelinePoint(t: unknown): { x: number; y: number } | null }).leveTimelinePoint(t), target);
    const band = page.locator('#timeline');
    const scroller = band.locator('.tl-scroll');
    await page.locator('#score').focus();
    await page.keyboard.press('F12');
    await expect.poll(async () => (await state())?.measures ?? 0).toBeGreaterThan(10);
    const rows = ['Andamento', 'Fórmula de compasso', 'Marcação de ensaio', 'Armaduras de clave', 'Barras de compasso', 'Saltos e marcadores', 'Compassos'];
    expect((await state())!.rows).toEqual(rows);

    // Ctrl and the wheel: the measures one pixel wider each step, the point under the mouse kept
    const c = (await pointOf({ column: 4, staff: 0 }))!;
    await page.mouse.move(c.x, c.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 3; i += 1) await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect.poll(async () => (await state())?.gridWidth).toBe(23);
    // (to the widest, 50, so that the rows of reunion's 23 measures scroll)
    await page.keyboard.down('Control');
    for (let i = 0; i < 30; i += 1) await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect.poll(async () => (await state())?.gridWidth).toBe(50);
    await scroller.evaluate((s) => (s.scrollLeft = 0));

    // A drag scrolls the rows (Timeline::mouseMoveEvent's DRAG)
    const a = (await pointOf({ column: 8, staff: 0 }))!;
    const left = await scroller.evaluate((s) => s.scrollLeft);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x - 60, a.y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => scroller.evaluate((s) => s.scrollLeft)).toBe(left + 60);
    await scroller.evaluate((s) => (s.scrollLeft = 0));

    // Shift and a drag: a lasso, which selects the measures it meets, from the top left one to the bottom right one
    const from = (await pointOf({ column: 1, staff: 0 }))!;
    const to = (await pointOf({ column: 3, staff: 1 }))!;
    await page.keyboard.down('Shift');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await expect.poll(async () => (await state())?.selected.slice(0, 2).map((row) => row.slice(0, 5))).toEqual(['01110', '01110']);

    // The value under the mouse comes on top
    const tempo = (await state())!.metas.find((m) => m.row === 0)!.text;
    const t = (await pointOf({ meta: tempo }))!;
    await page.mouse.move(t.x, t.y);
    await expect.poll(async () => (await state())?.hovered).toBe(tempo);

    // The meta rows' context menu: a row hidden, then Show all
    const names = band.locator('.tl-meta-names');
    await names.locator('li').first().click({ button: 'right' });
    await page.getByRole('menuitemcheckbox', { name: 'Andamento' }).click();
    await expect.poll(async () => (await state())?.rows).toEqual(rows.slice(1));
    expect((await state())!.metas.some((m) => m.text === tempo)).toBe(false);
    // (the band one row shorter)
    expect((await state())!.height).toBe(220 - 20);
    await scroller.click({ button: 'right', position: { x: 300, y: 10 } });
    await page.getByRole('menuitem', { name: 'Exibir todos' }).click();
    await expect.poll(async () => (await state())?.rows).toEqual(rows);

    // A row's arrow moves it up; the Measures row collapses the meta rows into one, and expands them
    const rehearsal = names.locator('li', { hasText: 'Marcação de ensaio' });
    await rehearsal.hover();
    await rehearsal.getByRole('button', { name: /^Mover meta-linha para cima/ }).click();
    await expect.poll(async () => (await state())?.rows.slice(0, 3)).toEqual(['Andamento', 'Marcação de ensaio', 'Fórmula de compasso']);
    await names.locator('li', { hasText: 'Compassos' }).click();
    await expect.poll(async () => (await state())?.rows).toEqual(['', 'Compassos']);
    expect((await state())!.metas.every((m) => m.row === 0)).toBe(true);
    await names.locator('li', { hasText: 'Compassos' }).click();
    await expect.poll(async () => (await state())?.rows.length).toBe(7);

    // The eye of a staff's row hides its instrument (undoable), and shows it again
    const staff = band.locator('.tl-staff-names li').first();
    await staff.hover();
    await staff.getByRole('button', { name: /^Ocultar instrumento na partitura/ }).click();
    await expect(staff).toHaveClass(/off/);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(staff).not.toHaveClass(/off/);

    // A staff's name's context menu: Edit instruments, the Instruments dialog
    await staff.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Editar instrumentos' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // The band's top edge changes its height, by the mouse and by the keys
    const grip = band.locator('.tl-grip');
    const g = (await grip.boundingBox())!;
    await page.mouse.move(g.x + 300, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + 300, g.y + g.height / 2 - 60, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await state())?.height).toBe(280);
    await grip.focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(async () => (await state())?.height).toBe(260);
    await page.keyboard.press('Home');
    await expect.poll(async () => (await state())?.height).toBe(143 + 20 + 17);
    // (kept: the height after reloading)
    await page.keyboard.press('ArrowUp');
    expect(await page.evaluate(() => localStorage.getItem('leve.timelineHeight'))).toBe('200');
    expect(errors).toEqual([]);
  });

  // Item L10j2: the pages the desktop has in QML: what a style turns off or hides, the pictures, the sizes, the texts and
  // the reset buttons of more than one style
  test('Format > Style: the pages of the measure numbers, the time signatures and the lines', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const dialog = page.locator('#style-dlg');
    const of = (sid: string) => dialog.locator(`.st-row[data-style="${sid}"]:visible`);
    const show = (code: string) => dialog.locator(`[data-page="${code}"]`).click();
    const style = async () => (await dumpOf(page)).files['score_style.mss'];
    await page.getByRole('menuitem', { name: 'Formatar' }).click();
    await page.getByRole('menuitem', { name: /^Estilo/ }).click();
    await expect(dialog).toBeVisible();

    // The measure numbers: their place is of the text style they have
    await show('measure-number');
    await expect(of('measureNumberVPlacement')).toBeHidden();
    await of('measureNumberPlacementMode').getByRole('radio', { name: 'Em todas as pautas' }).check();
    await expect(of('measureNumberVPlacement')).toBeVisible();
    await expect(of('measureNumberPosBelow').getByLabel('Deslocamento quando abaixo da pauta: Y')).toHaveValue('2');
    await of('measureNumberTextStyle').locator('select').selectOption('measure_number_alternate');
    await expect(of('measureNumberPosBelow')).toBeHidden();
    const below = of('measureNumberAlternatePosBelow').getByLabel('Deslocamento quando abaixo da pauta: Y');
    await expect(below).toHaveValue('4');
    await below.fill('5');
    await expect(of('mmRestRangeHPlacement').locator('input').first()).toBeDisabled();
    await of('mmRestShowMeasureNumberRange').locator('input').check();
    await expect(of('mmRestRangeHPlacement').locator('input').first()).toBeEnabled();
    await expect(of('mmRestRangePosAbove')).toBeHidden();
    await of('mmRestRangeVPlacement').getByRole('radio', { name: 'Acima' }).check();
    await expect(of('mmRestRangePosAbove')).toBeVisible();
    await of('showMeasureNumber').locator('input').uncheck();
    await expect(below).toBeDisabled();
    await of('showMeasureNumber').locator('input').check();
    // ("Edit text style": the text style chosen there)
    await dialog.getByRole('button', { name: 'Editar estilo de texto' }).first().click();
    await expect(dialog.locator('[data-page="text-styles"]')).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.locator('.st-text select').first()).toHaveValue('measure-number-alternate');

    // The time signatures: each place has its own size; both numbers follow the lock; one button puts all of it back
    await show('clefs-key-and-time-signatures');
    await expect(of('timeSigNormalScale')).toBeVisible();
    await of('timeSigPlacement').getByRole('radio', { name: 'Acima das pautas' }).check();
    await expect(of('timeSigNormalScale')).toBeHidden();
    const size = of('timeSigAboveScale');
    await size.getByLabel('Escala: Largura').fill('3');
    await expect(size.getByLabel('Escala: Altura')).toHaveValue('3');
    await size.getByRole('checkbox').uncheck();
    await size.getByLabel('Escala: Altura').fill('1.5');
    await expect(size.getByLabel('Escala: Largura')).toHaveValue('3');
    await of('timeSigAboveStyle').getByRole('radio', { name: 'Estreito' }).check();
    await of('timeSigAboveStyle').locator('.st-reset').click();
    await expect(size.getByLabel('Escala: Altura')).toHaveValue('2');
    await expect(size.getByRole('checkbox')).toBeChecked();
    await of('timeSigCenterOnBarline').getByRole('radio', { name: 'À esquerda' }).check();
    await expect(of('timeSigVSMarginCentered')).toBeHidden();
    await expect(of('timeSigVSMarginNonCentered').getByRole('radio').first()).toBeDisabled();
    const picture = dialog.locator('.st-image:visible').first();
    await expect(picture).toHaveAttribute('src', './style/timesig-above_staves.png');
    await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    // A line's dashes only when it is dashed, its place keeps the other side's, and a text
    await show('volta');
    await expect(of('voltaDashLineLen')).toBeHidden();
    await of('voltaLineStyle').getByRole('radio', { name: 'Tracejada' }).check();
    await expect(of('voltaDashLineLen')).toBeVisible();
    await of('voltaPosAbove').locator('input').fill('-4');
    await show('glissando-note-line');
    await dialog.getByRole('textbox', { name: 'Exibir texto' }).fill('a & b');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const saved = await style();
    for (const one of ['<measureNumberTextStyle>measure_number_alternate<', '<measureNumberAlternatePosBelow x="0" y="5"/>', '<measureNumberPlacementMode>on-all-staves<',
      '<timeSigPlacement>aboveStaves<', '<timeSigAboveScale w="2" h="2"/>', '<timeSigCenterOnBarline>0<', '<voltaLineStyle>dashed<', '<voltaPosAbove x="0" y="-4"/>', '<glissandoText>a &amp; b<']) expect(saved).toContain(one);
    // One change, and Undo
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(page.locator('.undo [data-a="action://notation/undo"]')).toBeDisabled();
  });

  // Item L10j3: the chord symbols', the fretboard diagrams' and the text styles' pages
  test('Format > Style: the chord symbols, the fretboard diagrams and the text styles', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    await openShort(page, 'tests/fixtures/properties/signs2/signs2.mscz');
    const dialog = page.locator('#style-dlg');
    const of = (sid: string) => dialog.locator(`.st-row[data-style="${sid}"]:visible`);
    const show = (code: string) => dialog.locator(`[data-page="${code}"]`).click();
    const style = async () => (await dumpOf(page)).files['score_style.mss'];
    // (each command with what it is drawn with, in any order: a new layout draws elements of the same z in another one,
    // and leaves another font on what is no text)
    type Drawn = { item: { children: { datas: { state: number; texts?: object[] }[] }[] }; states: object[] };
    const drawn = async () =>
      (await dumpOf(page)).main.map((text) => {
        const { item, states } = JSON.parse(text) as Drawn;
        return item.children.flatMap(({ datas }) => datas.map(({ state, ...data }) => JSON.stringify([{ ...states[state], ...(!data.texts && { font: '' }) }, data]))).sort();
      });
    const open = async (): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Formatar' }).click();
      await page.getByRole('menuitem', { name: /^Estilo/ }).click();
      await expect(dialog).toBeVisible();
    };
    const before = await drawn();
    const styled = await style();
    await open();

    // The preset, with its chord list, and what it and the spelling turn off
    await show('chord-symbols');
    const bass = of('chordBassNoteStagger');
    await bass.getByRole('radio', { name: 'Deslocada' }).check();
    await of('chordStyle').locator('select').selectOption('legacy');
    await expect(bass.getByRole('radio').first()).toBeDisabled();
    await expect(bass.getByRole('radio', { name: 'Alinhada' })).toBeChecked();
    await of('chordStyle').locator('select').selectOption('jazz');
    await expect(bass.getByRole('radio').first()).toBeEnabled();
    await expect.poll(drawn).not.toEqual(before);
    const caps = of('allCapsNoteNames').getByRole('checkbox');
    await expect(caps).toBeDisabled();
    await of('chordSymbolSpelling').getByRole('radio').nth(3).check();
    await expect(caps).toBeEnabled();
    const extensions = of('chordExtensionMag');
    await extensions.locator('input').fill('80');
    await of('chordExtensionAdjust').locator('input').fill('10');
    await extensions.locator('.st-reset').click();
    await expect(of('chordExtensionAdjust').locator('input')).toHaveValue('0');
    await expect(of('capoPosition').locator('input')).toBeDisabled();

    // A chord symbols' file: one that is not is refused
    await of('chordStyle').locator('select').selectOption('custom');
    const file = dialog.locator('.st-file:visible');
    const choose = async (name: string, content: string): Promise<void> => {
      const chooser = page.waitForEvent('filechooser');
      await file.getByRole('button').click();
      await (await chooser).setFiles({ name, mimeType: 'application/xml', buffer: Buffer.from(content) });
    };
    await choose('outro.xml', '<a/>');
    await expect(file.getByRole('alert')).not.toBeEmpty();
    await choose('cifras.xml', readFileSync('tests/fixtures/style/chords.xml', 'utf8'));
    await expect(file.locator('output')).toHaveText('cifras.xml');
    await expect(file.locator('.st-error')).toBeEmpty();

    // The fret number's side is called by the diagram's way, and its suffix shows
    await show('fretboard-diagrams');
    await expect(of('fretNumPos').getByRole('radio')).toHaveCount(2);
    const side = await of('fretNumPos').textContent();
    await of('fretOrientation').getByRole('radio').nth(1).check();
    await expect.poll(() => of('fretNumPos').textContent()).not.toBe(side);
    await expect(of('fretCustomSuffix').locator('input')).toBeDisabled();
    await of('fretUseCustomSuffix').getByRole('radio').nth(1).check();
    await of('fretCustomSuffix').locator('input').fill('th');
    await expect(dialog.locator('.st-page')).toContainText(' 3th');

    // The text styles: their button, the one chosen, the user's names and what is off with no frame
    await dialog.locator('.st-edit-text').last().click();
    const chosen = dialog.locator('.st-text select').first();
    await expect(chosen).toHaveValue('fretboard-diagram-fingering');
    await chosen.selectOption('chord-symbols');
    await expect(chosen).toBeFocused();
    await expect(dialog.locator('.st-text').getByLabel('Borda', { exact: false }).first()).toBeDisabled();
    await of('chordSymbolAFontSize').locator('input').fill('14');
    await of('chordSymbolAFontStyle').getByRole('button', { name: 'Negrito' }).click();
    await expect(of('chordSymbolAFontStyle').getByRole('button', { name: 'Negrito' })).toHaveAttribute('aria-pressed', 'true');
    await of('chordSymbolAColor').locator('input[type=color]').fill('#ff0000');
    await of('chordSymbolAColor').getByLabel('Opacidade').fill('50');
    await of('chordSymbolAFrameType').locator('select').selectOption('1');
    await expect(of('chordSymbolAFrameBgColor').locator('.cf-percent')).toHaveValue('0');
    await of('chordSymbolAFrameBgColor').locator('input[type=color]').fill('#00ff00');
    await expect(of('chordSymbolAFrameBgColor').locator('.cf-percent')).toHaveValue('100');
    await of('chordSymbolAAlign').locator('select').nth(1).selectOption('top');
    await of('chordSymbolAFontSpatiumDependent').getByRole('checkbox').uncheck();
    await expect(dialog.locator('.st-point .dlg-unit:last-child').first()).toHaveText('mm');
    await of('chordSymbolAFontSize').locator('.st-reset').click();
    await expect(of('chordSymbolAFontSize').locator('input')).toHaveValue('10');
    await chosen.selectOption('user3');
    await of('user3Name').locator('input').fill('Meu estilo');
    await expect(chosen.locator('option:checked')).toHaveText('Meu estilo');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const saved = await style();
    for (const one of ['<chordStyle>custom<', '<chordDescriptionFile>/chord-files/cifras.xml<', '<chordSymbolSpelling>solfeggio<', '<fretOrientation>1<', '<fretCustomSuffix>th<', '<chordSymbolAFontStyle>1<',
      '<chordSymbolAColor r="255" g="0" b="0" a="128"/>', '<chordSymbolAFrameType>1<', '<chordSymbolAFrameBgColor r="0" g="255" b="0" a="255"/>', '<chordSymbolAAlign>center,top<', '<user3Name>Meu estilo<']) expect(saved).toContain(one);
    // One change, and Undo
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(page.locator('.undo [data-a="action://notation/undo"]')).toBeDisabled();
    await expect.poll(drawn).toEqual(before);
    expect(await style()).toEqual(styled);

    // An instrument name's "Style settings", and the staff type's "Edit text style"
    const box = (await page.locator('canvas.page').first().boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.093, box.y + box.height * 0.163);
    if (!(await page.locator('.prop').isVisible())) await page.keyboard.press('F8');
    await page.locator('.prop [data-do="text-style"]').click();
    await expect(dialog.locator('.st-text select').first()).toHaveValue('instrument-name-long');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await openShort(page, 'tests/fixtures/note-input/tab-base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+a');
    await page.locator('.prop [data-do="staff-properties"]:visible').click();
    await page.locator('#staff-dlg .pd-advanced').click();
    const type = page.locator('#stafftype-dlg');
    await type.getByRole('radio', { name: 'Estilo de texto' }).check();
    await type.getByRole('button', { name: 'Editar estilo de texto' }).click();
    await expect(dialog.locator('.st-text select').first()).toHaveValue('tab-fret-number');
    await of('tabFretNumberFontStyle').getByRole('button', { name: 'Negrito' }).click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(type).toBeVisible();
    expect(await style()).toContain('<tabFretNumberFontStyle>1<');
  });

  // Item L10j: Load style and Save style, and in the Properties panel a property's menu, "Save as default style for this
  // score" and Reset
  test('the style files, and a style set from the Properties panel', async ({ page }) => {
    await withFileInput(page);
    await page.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
    });
    await start(page);
    await openShort(page, 'tests/fixtures/properties/lines/lines.mscz');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const style = async () => (await dumpOf(page)).files['score_style.mss'];
    const format = async (name: RegExp): Promise<void> => {
      await page.getByRole('menuitem', { name: 'Formatar' }).click();
      await page.getByRole('menuitem', { name }).click();
    };
    // (the file that is not a style's says so)
    const load = async (text: string): Promise<void> => {
      const chooser = page.waitForEvent('filechooser');
      await format(/^Carregar estilo/);
      await (await chooser).setFiles({ name: 'a.mss', mimeType: 'application/xml', buffer: Buffer.from(text) });
    };
    await load('não é um estilo');
    await expect(page.locator('#error-dlg')).toBeVisible();
    await page.locator('#error-dlg .btn.primary').click();
    await expect(undo).toBeDisabled();
    await load('<?xml version="1.0"?><museScore version="4.70"><Style><staffLineWidth>0.15</staffLineWidth></Style></museScore>');
    await expect(undo).toBeEnabled();
    expect(await style()).toContain('<staffLineWidth>0.15</staffLineWidth>');
    const download = page.waitForEvent('download');
    await format(/^Salvar estilo/);
    const file = await download;
    expect(file.suggestedFilename()).toBe('lines.mss');
    const text = readFileSync((await file.path())!, 'utf8');
    expect(text).toContain('<staffLineWidth>0.15</staffLineWidth>');
    expect(text.split('\n').length).toBeGreaterThan(1000);

    // A hairpin's thickness: its own, then the score's, and Reset
    await page.locator('#score').focus();
    await page.keyboard.press('F8');
    await page.keyboard.press('Control+Home');
    for (let i = 0; i < 12; i++) await page.keyboard.press('Alt+ArrowRight');
    await page.locator('.prop-tab:visible', { hasText: 'Estilo' }).click();
    const width = page.locator('[data-prop="hairpin/lineWidth"]');
    const menu = page.locator('.prop-with').filter({ has: width }).locator('.prop-reset:visible');
    const item = (name: RegExp) => page.locator('.pop').getByRole('menuitem', { name });
    await expect(menu).toHaveAccessibleName('Menu para “Espessura”');
    await menu.click();
    await expect(item(/^Redefinir/)).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await width.fill('0.3');
    await width.press('Enter');
    await menu.click();
    await item(/padrão para esta partitura/).click();
    await expect.poll(style).toContain('<hairpinLineWidth>0.3</hairpinLineWidth>');
    await width.fill('0.5');
    await width.press('Enter');
    await menu.click();
    await item(/^Redefinir/).click();
    await expect(width).toHaveValue('0.3');
    // A property with no style has the reset alone
    await page.locator('.prop-tab:visible', { hasText: 'Posição' }).click();
    const place = page.locator('.prop-with').filter({ has: page.locator('[data-prop="hairpin/centerBetweenStaves"]') });
    await expect(place.locator('.prop-reset:visible')).toBeDisabled();
    await place.locator('label').nth(1).click();
    await expect(place.locator('.prop-reset:visible')).toBeEnabled();
    await place.locator('.prop-reset:visible').click();
    await expect(place.locator('input').first()).toBeChecked();
  });

  // Item L9r11: a string tunings selected, the Properties panel shows "Fretted instruments" with Edit strings, whose
  // dialog lists the instrument's strings from the highest; New string… asks for a pitch (the note selection, from
  // middle C), Cancel changes nothing, and OK keeps the strings and frets changed, outside the undo stack (the score
  // not saved, Undo still off). On a phone, in note input on a tablature the touch keys are the frets and the strings
  // (that the .mscx is the prototype's, and the args, the undo and the replay, tools/leve/check-edit-strings.mjs checks)
  test('Edit strings from the Properties panel, and the frets and strings on the touch keys', async ({ page, browser }) => {
    await start(page);
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await openShort(page, 'tests/fixtures/note-input/strings-base.mscz');
    await page.locator('#rail [data-panel="properties"]').click();
    const section = page.locator('.props-sec');
    await expect(section).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    await page.keyboard.press('Control+ArrowRight');
    await idle();
    for (let k = 0; k < 6 && !(await section.isVisible()); k += 1) {
      await page.keyboard.press('Alt+ArrowRight');
      await idle();
    }
    await expect(section.locator('h3')).toHaveText('Instrumentos de cordas trastejadas');
    const edit = page.locator('#props-edit-strings');
    await expect(edit).toHaveText('Editar cordas');
    await edit.click();
    const dialog = page.locator('#strings-dlg');
    await expect(dialog.locator('h2')).toHaveText('Dados da corda');
    const rows = dialog.locator('tbody tr');
    await expect(rows).toHaveCount(6);
    await expect(rows.first().locator('.str-name')).toHaveText('E4');
    await expect(rows.last().locator('.str-name')).toHaveText('E2');
    await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.locator('#strings-dlg-frets')).toHaveValue('24');
    // New string…: the note selection from middle C; Down an octave lower, Enter chooses; the string goes below the
    // one selected
    await dialog.getByRole('button', { name: 'Nova corda...' }).click();
    const pitches = page.locator('#pitch-dlg');
    await expect(pitches.locator('h2')).toHaveText('Seleção de nota');
    await expect(pitches.locator('.pitch-cell[aria-selected="true"]')).toHaveText('C4');
    await page.keyboard.press('ArrowDown');
    await expect(pitches.locator('.pitch-cell[aria-selected="true"]')).toHaveText('C3');
    await page.keyboard.press('Enter');
    await expect(pitches).toHaveCount(0);
    await expect(rows).toHaveCount(7);
    await expect(rows.nth(1).locator('.str-name')).toHaveText('C3');
    // Cancel: nothing changed
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveTitle(/^\*/);
    // OK: the high E always open, the low E deleted, 20 frets
    await edit.click();
    await rows.first().locator('input').check();
    await rows.last().locator('.str-name').click();
    await dialog.getByRole('button', { name: 'Excluir corda' }).click();
    await expect(rows).toHaveCount(5);
    await dialog.locator('#strings-dlg-frets').fill('20');
    await dialog.locator('#strings-ok').click();
    await expect(dialog).toHaveCount(0);
    await idle();
    await expect(page).toHaveTitle(/^\*/);
    await expect(page.locator('.undo [data-a="action://notation/undo"]')).toHaveAttribute('aria-disabled', 'true');
    await edit.click();
    await expect(rows).toHaveCount(5);
    await expect(rows.first().locator('input')).toBeChecked();
    await expect(rows.last().locator('.str-name')).toHaveText('A2');
    await expect(dialog.locator('#strings-dlg-frets')).toHaveValue('20');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // A phone: in note input on a tablature the frets and the strings take the letters' place
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await start(phone);
    await openShort(phone, 'tests/fixtures/note-input/tab-base.mscz');
    const phoneIdle = () => phone.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const keys = phone.locator('#note-keys');
    const undo = keys.locator('[data-a="action://notation/undo"]');
    await phone.locator('#score').focus();
    await phone.keyboard.press('Control+Home');
    await phone.keyboard.press('ArrowRight');
    await phoneIdle();
    await expect(keys.locator('[data-key="c"]')).toBeVisible();
    await phone.locator('.tp [data-a="note-input"]').tap();
    await phoneIdle();
    await expect(keys).toHaveAttribute('data-tab', '');
    await expect(keys.locator('[data-key="c"]')).toBeHidden();
    await expect(phone.locator('#chord-mode')).toBeHidden();
    await keys.locator('[data-a="fret-3"]').tap();
    await phoneIdle();
    await expect(undo).toHaveAttribute('aria-label', /3/);
    await expect(phone.locator('#key-down')).toHaveAttribute('data-a', 'string-below');
    await phone.locator('#key-down').tap();
    await keys.locator('[data-a="fret-2"]').tap();
    await phoneIdle();
    await expect(undo).toHaveAttribute('aria-label', /2/);
    // Out of note input the letters and the pitch arrows again
    await phone.locator('.tp [data-a="note-input"]').tap();
    await phoneIdle();
    await expect(keys).not.toHaveAttribute('data-tab', '');
    await expect(phone.locator('#key-down')).toHaveAttribute('data-a', 'pitch-down');
    await context.close();
  });

  // Item L9r6: with a lyric selected Up and Down move it to the verse above or below; with a text or an articulation the
  // arrows nudge it (Left and Right too on a text, which then stays selected), and on an articulation Right moves the
  // selection (that the .mscx of 6 scenarios is the prototype's, check-note-input*.mjs check)
  test('the arrows on a lyric, a text and an articulation', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const press = async (key: string, times = 1) => {
      for (let k = 0; k < times; k += 1) {
        await page.keyboard.press(key);
        await idle();
      }
    };
    await openShort(page, 'tests/fixtures/note-input/text-base.mscz');
    await page.locator('#score').focus();
    // The clef, the key and time signatures, the note, its lyric
    await press('Control+Home');
    await press('Alt+ArrowRight', 4);
    await expect(status).toContainText('la');
    await press('ArrowDown');
    await expect(undo).toHaveAttribute('title', /Mover letra/);
    // The staff text of bar 3: nudged by the four arrows, and still selected
    await press('Escape');
    await press('Control+Home');
    await press('Control+ArrowRight', 2);
    await press('Alt+ArrowRight');
    await expect(status).toContainText('dolce');
    await press('ArrowRight');
    await expect(undo).toHaveAttribute('title', /Ajustar elemento/);
    await press('Control+ArrowLeft');
    await press('ArrowUp');
    // (the status bar tells the edit; the text is still selected: the next element is its note's neighbor)
    await press('Alt+ArrowRight');
    await expect(status).toContainText(/D5.*Compasso: 3/);
    // An articulation: Up nudges it; Right moves the selection (MuseScore's moveSelection, to its note)
    await press('Escape');
    await press('Control+Home');
    await press('Control+ArrowRight', 6);
    await press('Alt+ArrowRight');
    await press('ArrowUp');
    await expect(undo).toHaveAttribute('title', /Ajustar elemento/);
    await press('ArrowRight');
    await expect(status).toContainText(/Nota; Altura: C5.*Compasso: 7/);
  });

  // Item L9r12: S on a note out of note input edits the slur by its end grip (six grips drawn, the end one filled); the
  // arrows move the grip ("Editar acionamento de tecla"), Tab goes to the next grip, a drag of the end grip moves it ("Arrastar
  // elemento"), Esc ends the editing with the slur still selected (that the .mscx of 4 scenarios is the prototype's,
  // tools/leve/check-note-input*.mjs check)
  test('the grips of a slur: S on a note, the keys, a drag and Esc', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const grips = page.locator('.edit-grips .grip');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const press = async (key: string, times = 1) => {
      for (let k = 0; k < times; k += 1) {
        await page.keyboard.press(key);
        await idle();
      }
    };
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.locator('#score').focus();
    await press('Control+Home');
    for (const key of ['n', '5', 'c', 'd', 'e', 'Escape', 'ArrowLeft', 'ArrowLeft', 's']) await press(key);
    await expect(grips).toHaveCount(6);
    await expect(page.locator('.edit-grips .grip.current')).toHaveCount(1);
    await expect(page.locator('.edit-grips .grip-line')).toHaveCount(1);
    await expect(status).toContainText('Ligadura');
    await press('ArrowUp');
    await expect(undo).toHaveAttribute('title', /Editar acionamento de tecla/);
    // Tab: the next grip is the current one (the end is the second, BEZIER1 the third)
    await expect(grips.nth(1)).toHaveClass(/current/);
    await press('Tab');
    await expect(grips.nth(2)).toHaveClass(/current/);
    // The end grip dragged by the mouse: the grip pressed (the first whose area holds the press, findGrip) becomes the
    // current one and goes where the pointer went
    const boxes = await grips.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    const box = boxes[1];
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 10, y - 10, { steps: 3 });
    await page.mouse.move(x + 20, y - 20, { steps: 3 });
    await page.mouse.up();
    await idle();
    await expect(undo).toHaveAttribute('title', /Arrastar elemento/);
    const current = await grips.evaluateAll((els) => els.findIndex((el) => el.classList.contains('current')));
    expect(current).toBe(1);
    const moved = await grips.nth(current).boundingBox();
    expect(Math.abs(moved!.x - boxes[current].x - 20)).toBeLessThan(3);
    expect(Math.abs(moved!.y - boxes[current].y + 20)).toBeLessThan(3);
    // Esc: no grips; a second Esc clears the selection (that the first keeps the slur selected, check-note-input.mjs
    // checks in the engine)
    await press('Escape');
    await expect(grips).toHaveCount(0);
    await press('Escape');
    await expect(grips).toHaveCount(0);
  });

  // Item L9r19: Edit grid (the page command "edit-grid-size", which the Inspector's "Configure grid" will call): the two
  // spin boxes at 1 / 2 sp, kept to 1 to 20, Cancel and Esc keeping the grid, OK keeping it (also after the page loads
  // again) and changing the least a grip moves by with the arrow keys (the .mscx of the same keys: the prototype's
  // default, tools/leve/check-note-input*.mjs)
  test('Edit grid: the dialog, its range, Cancel, OK, and the arrows moving a grip by the grid', async ({ page }) => {
    await start(page);
    const dialog = page.locator('#grid-dlg');
    const horizontal = page.locator('#grid-horizontal');
    const vertical = page.locator('#grid-vertical');
    const grips = page.locator('.edit-grips .grip');
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const press = async (key: string, times = 1) => {
      for (let k = 0; k < times; k += 1) {
        await page.keyboard.press(key);
        await idle();
      }
    };
    const open = async () => {
      await page.evaluate(() => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand('edit-grid-size'));
      await expect(dialog).toBeVisible();
    };
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.locator('#score').focus();
    await press('Control+Home');
    for (const key of ['n', '5', 'c', 'd', 'e', 'Escape', 'ArrowLeft', 'ArrowLeft', 's']) await press(key);
    await expect(grips).toHaveCount(6);
    // the end grip, one arrow to the right: half a space at first (the grid at 1 / 2)
    const gripX = async () => (await grips.nth(1).boundingBox())!.x;
    const x0 = await gripX();
    await press('ArrowRight');
    const half = (await gripX()) - x0;
    expect(half).toBeGreaterThan(1);

    await open();
    await expect(horizontal).toHaveValue('2');
    await expect(vertical).toHaveValue('2');
    await expect(dialog.locator('h2')).toHaveText('Editar grade');
    // Cancel keeps it; so does Esc
    await horizontal.fill('20');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await open();
    await expect(horizontal).toHaveValue('2');
    await horizontal.fill('20');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // the range: 1 to 20, whole numbers, and the last value for what is not a number
    await open();
    await horizontal.fill('99');
    await horizontal.blur();
    await expect(horizontal).toHaveValue('20');
    await vertical.fill('0');
    await vertical.blur();
    await expect(vertical).toHaveValue('1');
    await vertical.fill('');
    await vertical.blur();
    await expect(vertical).toHaveValue('1');
    await vertical.fill('4');
    await page.locator('#grid-ok').click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}'))).toMatchObject({ gridHorizontal: 20, gridVertical: 4 });
    // the same arrow now moves the grip by 0.1 space (the key's step), a fifth of half a space (the grip's places are whole pixels: less than 0.6 of it)
    const x1 = await gripX();
    await page.locator('#score').focus();
    await press('ArrowRight');
    const fine = (await gripX()) - x1;
    expect(fine).toBeGreaterThan(0);
    expect(fine).toBeLessThan(half * 0.6);
    // kept after the page loads again
    await page.reload();
    await page.waitForFunction(() => 'leveCommand' in window);

    await open();
    await expect(horizontal).toHaveValue('20');
    await expect(vertical).toHaveValue('4');
  });

  // Item L9f2: Tuplets > Other... (the toolbar's tuplet menu and Add > Tuplets): the "Create tuplet" dialog with the ratio
  // 3/2 and the style's number and bracket, the ratio kept to 1 to 9999, OK doing the tuplet chosen, Cancel and Esc doing
  // nothing, and the window for a ratio that gives no note value (that the .mscx of 6 scenarios is the prototype's,
  // tools/leve/check-note-input*.mjs check)
  test('Tuplets > Other...: the dialog with the ratio, number and bracket, Cancel and Esc, and a ratio with no note value', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const button = (code: string) => page.locator(`#notes [data-note="${code}"]`);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const dialog = page.locator('#tuplet-dlg');
    const actual = dialog.getByRole('spinbutton').first();
    const normal = dialog.getByRole('spinbutton').nth(1);
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    // Off with nothing selected, and says why
    await button('tuplet').click();
    const other = page.getByRole('menuitem', { name: /^Outro/ });
    await expect(other).toHaveAttribute('aria-disabled', 'true');
    await expect(other).toHaveAttribute('title', /nota ou pausa/);
    await page.keyboard.press('Escape');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    // The toolbar's menu: the dialog, as MuseScore's (3 / 2, Number, Auto), the ratio's first box focused
    await button('tuplet').click();
    await page.getByRole('menuitem', { name: /^Outro/ }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Criar quiáltera' })).toBeVisible();
    await expect(actual).toHaveValue('3');
    await expect(normal).toHaveValue('2');
    await expect(actual).toBeFocused();
    await expect(dialog.locator('[data-tuplet="number0"]')).toBeChecked();
    await expect(dialog.locator('[data-tuplet="bracket0"]')).toBeChecked();
    await expect(dialog.getByRole('radiogroup')).toHaveCount(2);
    // A spin box keeps to 1 to 9999 (QSpinBox), Enter in it is OK
    await actual.fill('0');
    await actual.blur();
    await expect(actual).toHaveValue('1');
    await normal.fill('20000');
    await normal.blur();
    await expect(normal).toHaveValue('9999');
    // Cancel does nothing, and the focus goes back to the score
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(undo).not.toHaveAttribute('title', /Adicionar quiáltera/);
    await expect(page.locator('#score')).toBeFocused();
    // Add > Tuplets > Other..., Esc does nothing
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Quiálteras/ }).hover();
    await page.getByRole('menuitem', { name: /^Outro/ }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(undo).not.toHaveAttribute('title', /Adicionar quiáltera/);
    // 5 / 4, Ratio and Bracket, with OK
    await button('tuplet').click();
    await page.getByRole('menuitem', { name: /^Outro/ }).click();
    await actual.fill('5');
    await normal.fill('4');
    await dialog.locator('[data-tuplet="number1"]').check();
    await dialog.locator('[data-tuplet="bracket1"]').check();
    await page.screenshot({ path: 'test-results/tuplet-dialog.png' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(undo).toHaveAttribute('title', /Adicionar quiáltera/);
    await page.keyboard.press('Control+z');
    await expect(undo).not.toHaveAttribute('title', /Adicionar quiáltera/);
    // A ratio with no note value (3 in the time of 5): Score::addTuplet's window, and nothing changed
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await button('tuplet').click();
    await page.getByRole('menuitem', { name: /^Outro/ }).click();
    await normal.fill('5');
    await actual.press('Enter');
    const warning = page.locator('#ask-dlg');
    await expect(warning).toBeVisible();
    await expect(warning.getByRole('heading')).toHaveText(/^Não é possível criar quiáltera com relação 3\/5 para a duração \d+\/\d+$/);
    await warning.getByRole('button', { name: 'OK' }).click();
    await expect(warning).toHaveCount(0);
    await expect(undo).not.toHaveAttribute('title', /Adicionar quiáltera/);
  });

  // Item L9g: Ctrl+C on a note of one tab and Ctrl+V on a rest of another (MuseScore's clipboard is the engine worker's),
  // the paste done again when the engine let the tab go and it comes back (its change kept with the clipboard), Ctrl+X
  // and Backspace, and Edit > Copy and Paste (that the 14 scenarios give the real app's .mscx, tools/leve/
  // check-note-input*.mjs check)
  test('copy, cut and paste: Ctrl+C in one tab and Ctrl+V in another, done again when the tab comes back, Ctrl+X, Backspace and the Edit menu', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await page.keyboard.press('Control+c');
    // Another tab: its first rest, and the note pasted on it
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    const baseTab = page.getByRole('tab', { name: /base/ });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Pausa');
    await page.keyboard.press('Control+v');
    await expect(undo).toHaveAttribute('title', /Colar/);
    await expect(status).toContainText('Altura: G5');
    // The engine lets the tab go (another shown), and it comes back with the paste done again
    await page.getByRole('tab', { name: /mixer/ }).click();
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await baseTab.click();
    await expect(baseTab).toHaveAttribute('aria-selected', 'true');
    await expect(undo).toHaveAttribute('title', /Colar/, { timeout: 30_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Altura: G5');
    // Ctrl+X takes it off (a copy and "Delete"), and Edit > Paste puts it back; Backspace deletes it again
    await page.keyboard.press('Control+x');
    await expect(status).toContainText('Pausa');
    await expect(undo).not.toHaveAttribute('title', /Colar/);
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Colar', exact: true }).click();
    await expect(undo).toHaveAttribute('title', /Colar/);
    await expect(status).toContainText('Altura: G5');
    await page.locator('#score').focus();
    await page.keyboard.press('Backspace');
    await expect(status).toContainText('Pausa');
    // Nothing selected: Edit > Cut and Copy are off, Paste is on
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page.getByRole('menuitem', { name: 'Copiar', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('menuitem', { name: 'Recortar', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('menuitem', { name: 'Colar', exact: true })).not.toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
  });

  // Item L9r4: a note copied in one window of the app and pasted in another through the system's clipboard, with half
  // (Ctrl+Shift+Q) and double (Ctrl+Shift+W) duration, swapped (Ctrl+Shift+X) and the old one pasted in the first window;
  // the Edit menu's items (that the .mscx of 7 scenarios is the prototype's, tools/leve/check-note-input*.mjs check)
  test('paste half and double duration and swap, from one window of the app to another by the system clipboard', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] });
    const [first, second] = [await context.newPage(), await context.newPage()];
    const idle = (page: Page) => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const press = async (page: Page, ...keys: string[]) => {
      await page.bringToFront();
      for (const key of keys) {
        await page.keyboard.press(key);
        await idle(page);
      }
    };
    for (const page of [first, second]) {
      await start(page);
      await openShort(page, 'tests/fixtures/note-input/base.mscz');
      await page.locator('#score').focus();
    }
    // The first window: a quarter C copied
    await press(first, 'Control+Home', 'ArrowRight', 'n', '5', 'c', 'Escape');
    await expect(first.locator('#status')).toContainText('Altura: C5; Duração: Semínima');
    await press(first, 'Control+c');
    // The second: half duration on its first rest, and double on the next
    const status = second.locator('#status');
    const undo = second.locator('.undo [data-a="action://notation/undo"]');
    await press(second, 'Control+Home', 'ArrowRight', 'Control+Shift+Q');
    await expect(undo).toHaveAttribute('title', /Colar/);
    await expect(status).toContainText('Altura: C5; Duração: Colcheia');
    await press(second, 'ArrowRight', 'Control+Shift+W');
    await expect(status).toContainText('Altura: C5; Duração: Mínima');
    // Swap: the eighth takes the quarter's place, and goes to the clipboard, which the first window pastes
    await press(second, 'Control+Home', 'ArrowRight', 'Control+Shift+X');
    await expect(status).toContainText('Altura: C5; Duração: Semínima');
    await press(first, 'ArrowRight');
    await expect(first.locator('#status')).toContainText('Pausa');
    await press(first, 'Control+v');
    await expect(first.locator('#status')).toContainText('Altura: C5; Duração: Colcheia');
    // Edit: the pastes on, Swap off with nothing selected
    await press(second, 'Escape', 'Escape');
    await second.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(second.getByRole('menuitem', { name: /^Colar metade da duração/ })).not.toHaveAttribute('aria-disabled', 'true');
    await expect(second.getByRole('menuitem', { name: /^Colar dobro da duração/ })).not.toHaveAttribute('aria-disabled', 'true');
    await expect(second.getByRole('menuitem', { name: /^Trocar com a área de transferência/ })).toHaveAttribute('aria-disabled', 'true');
    await second.keyboard.press('Escape');
    await context.close();
  });

  // Item L9r9: an image copied in another program pastes on the element selected, by Ctrl+V (the browser's paste event)
  // and by Edit > Paste (the system's clipboard), saved in the .mscz as the PNG pasted; Undo takes it out (that the .mscx
  // of 3 scenarios is the prototype's, tools/leve/check-note-input.mjs checks)
  test('an image copied in another program pastes on the note and on the rest selected', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    const status = page.locator('#status');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.locator('#score').focus();
    for (const key of ['Control+Home', 'ArrowRight', 'n', '5', 'c', 'Escape']) await page.keyboard.press(key);
    await expect(status).toContainText('Altura: C5; Duração: Semínima');
    const png = [...readFileSync('tests/fixtures/note-input/paste-image.png')];
    const copyImage = () =>
      page.evaluate(async (bytes) => {
        const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }, png);
    const images = async () => {
      const { files } = await dumpOf(page);
      const pictures = Object.keys(files).filter((name) => name.startsWith('Pictures/'));
      const size = pictures.map((name) => {
        const bytes = Buffer.from(files[name], 'latin1');
        return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
      });
      const main = Object.keys(files).find((name) => !name.includes('/') && name.endsWith('.mscx'))!;
      return { count: (files[main].match(/<Image>/g) ?? []).length, size };
    };
    await copyImage();
    await page.evaluate(() =>
      document.addEventListener('paste', (event) => {
        (window as unknown as { pastedTypes: string[] }).pastedTypes = [...(event.clipboardData?.items ?? [])].map((item) => `${item.kind} ${item.type}`);
      }, { capture: true, once: true }),
    );
    await page.locator('#score').focus();
    await page.keyboard.press('Control+v');
    await idle();
    await expect(undo).toHaveAttribute('title', /Colar/);
    // (Ctrl+V let the browser fire its paste event, with the image)
    expect(await page.evaluate(() => (window as unknown as { pastedTypes?: string[] }).pastedTypes)).toContain('file image/png');
    expect(await images()).toEqual({ count: 1, size: ['60x40'] });
    // Edit > Paste on the next rest: the image from the system's clipboard
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    for (const key of ['Control+Home', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key);
    await expect(status).toContainText('Pausa');
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Colar', exact: true }).click();
    await idle();
    await expect.poll(async () => (await images()).count).toBe(2);
    // Undo takes both out
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await idle();
    await expect.poll(async () => (await images()).count).toBe(0);
    await context.close();
  });

  // Item L9h: in note input the shadow note follows the mouse, a click puts a note on the line clicked ("put-note"), the
  // right button takes it out ("remove-note"), and out of note input there is no shadow note (that Shift+click on each
  // notehead with its duration saves the same .mscx, at two zooms, tools/leve/check-note-click.mjs checks)
  test('writing with the mouse: the shadow note under it, a click puts a note, the right button takes it out', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const shadow = page.locator('.shadow-note');
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Pausa');
    const cursor = page.locator('.input-cursor');
    await page.keyboard.press('n');
    await expect(cursor).toBeVisible();
    // The middle of the note input cursor: the first beat, on the staff's middle line (B4 in the treble clef)
    const box = (await cursor.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x - 4, y);
    await page.mouse.move(x, y);
    await expect(shadow).toBeVisible();
    const drawn = await shadow.evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      return data.some((v, i) => i % 4 === 3 && v > 0);
    });
    expect(drawn).toBe(true);
    // A duration chosen hides it until the mouse moves (NotationNoteInput::padNote)
    await page.keyboard.press('6');
    await expect(shadow).toBeHidden();
    await page.mouse.move(x, y + 1);
    await expect(shadow).toBeVisible();
    await page.keyboard.press('5');
    await page.mouse.click(x, y);
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    await expect(status).toContainText('B4');
    // The right button takes it out ("Delete note": a rest there again)
    await page.mouse.click(x, y, { button: 'right' });
    await expect(undo).toHaveAttribute('title', /Excluir nota/);
    await page.keyboard.press('Control+z');
    await expect(undo).toHaveAttribute('title', /Digitar nota/);
    // Escape ends the note input, and the shadow note goes (the mouse moved once the undo's selection is shown: a
    // selection that comes after the move hides the shadow until the next one, as the desktop does)
    await page.evaluate(() => (window as unknown as { leveIdle(): Promise<void> }).leveIdle());
    await page.mouse.move(x, y + 1);
    await page.mouse.move(x, y);
    await expect(shadow).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cursor).toBeHidden();
    await expect(shadow).toBeHidden();
    await page.mouse.move(x, y - 1);
    await expect(shadow).toBeHidden();
  });

  // Item L13: two fingers on the score zoom the score, held to the point between them (which follows the fingers), and
  // not the whole page: the desk takes only one finger's scroll from the browser (touch-action), the touch events of two
  // fingers and Safari's gesture events are prevented, and on a touch screen no field is under 16px (Safari zooms the
  // page into one). Chromium's touch, not Safari's own zoom, which the user checks on the iPhone.
  for (const screen of [
    { name: 'phone', width: 390, height: 844 },
    { name: 'tablet', width: 820, height: 1180 },
  ]) {
    test(`the pinch on the score zooms the score, not the page (${screen.name})`, async ({ browser }) => {
      const context = await browser.newContext({
        locale: 'pt-BR',
        viewport: { width: screen.width, height: screen.height },
        hasTouch: true,
        isMobile: screen.width < 600,
      });
      const page = await context.newPage();
      await start(page);
      await openShort(page, 'tests/fixtures/note-input/base.mscz');
      const desk = page.locator('#score');
      const zoomOf = async () => parseInt(await page.locator('#zoom-level').inputValue(), 10);
      const zoom = await zoomOf();
      const status = await page.locator('#status').textContent();
      // What the browser may do on the desk, and in the rest of the page
      expect(await desk.evaluate((d) => getComputedStyle(d).touchAction)).toBe('pan-x pan-y');
      expect(await page.locator('#zoom-in').evaluate((b) => getComputedStyle(b).touchAction)).toBe('manipulation');
      expect(await page.locator('#zoom-level').evaluate((b) => parseFloat(getComputedStyle(b).fontSize))).toBeGreaterThanOrEqual(16);
      expect(await desk.evaluate((d) => d.dispatchEvent(new Event('gesturestart', { bubbles: true, cancelable: true })))).toBe(false);
      expect(await desk.evaluate((d) => d.dispatchEvent(new Event('gesturechange', { bubbles: true, cancelable: true })))).toBe(false);
      // The two-finger touch events seen after the desk's handlers
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { pinchSeen: string[] }).pinchSeen = seen;
        for (const type of ['touchstart', 'touchmove'])
          document.addEventListener(type, (e) => {
            const t = e as TouchEvent;
            if (t.touches.length === 2) seen.push(`${type} ${t.defaultPrevented}`);
          });
      });
      // The point of the page between the fingers, as a share of the page
      const before = (await page.locator('canvas.page').first().boundingBox())!;
      const deskBox = (await desk.boundingBox())!;
      const mid = { x: Math.round(deskBox.x + deskBox.width * 0.45), y: Math.round(Math.max(before.y + 40, deskBox.y + 120)) };
      const share = { x: (mid.x - before.x) / before.width, y: (mid.y - before.y) / before.height };
      expect(share.x).toBeGreaterThan(0);
      expect(share.x).toBeLessThan(1);
      expect(share.y).toBeGreaterThan(0);
      // Fingers 40 px apart spread to 120 (3 times), and the point between them moves 20 px left and 30 up
      const cdp = await context.newCDPSession(page);
      const fingers = (half: number, dx: number, dy: number) => [
        { x: mid.x - half + dx, y: mid.y + dy, id: 1 },
        { x: mid.x + half + dx, y: mid.y + dy, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(20, 0, 0) });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(20 + i * 4, -i * 2, -i * 3) });
        await page.waitForTimeout(16);
      }
      // The pages stretch while the fingers move
      expect(await page.locator('.pages').evaluate((p) => p.style.transform)).toContain('scale(3)');
      const end = { x: mid.x - 20, y: mid.y - 30 };
      const moving = (await page.locator('canvas.page').first().boundingBox())!;
      expect(Math.abs(moving.x + share.x * moving.width - end.x)).toBeLessThan(2);
      expect(Math.abs(moving.y + share.y * moving.height - end.y)).toBeLessThan(2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      // (the box shows the zoom rounded)
      await expect.poll(async () => Math.abs((await zoomOf()) - zoom * 3)).toBeLessThanOrEqual(2);
      expect(await page.locator('.pages').evaluate((p) => p.style.transform)).toBe('');
      const seen = await page.evaluate(() => (window as unknown as { pinchSeen: string[] }).pinchSeen);
      expect(seen.length).toBeGreaterThan(5);
      expect(seen.every((s) => s.endsWith('true'))).toBe(true);
      // The same point of the page is now between the fingers, where they ended
      const after = (await page.locator('canvas.page').first().boundingBox())!;
      expect(Math.abs(after.x + share.x * after.width - end.x)).toBeLessThan(2);
      expect(Math.abs(after.y + share.y * after.height - end.y)).toBeLessThan(2);
      // The whole page was not zoomed (the browser's scale), and nothing was selected by the fingers
      expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
      await expect(page.locator('#status')).toHaveText(status!);
      await context.close();
    });
  }

  // Item L9i: on a phone's touch screen the note input toolbar comes up at the bottom with the touch keys while there is
  // a selection or note input; a letter writes, the chord key makes the letters add to the chord, a tap on the staff
  // puts a note as a click does, the finger held takes it out, a drag scrolls and writes nothing, and the keys' Undo
  // undoes (that the 36 scenarios by the buttons give the real app's bars, and the finger the engine's put-note and
  // remove-note, on a tablet and a phone, tools/leve/check-note-touch.mjs checks)
  test('writing by touch on a phone: the touch keys at the bottom, a tap puts a note, the finger held takes it out', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    const status = page.locator('#status');
    const keys = page.locator('#note-keys');
    const undo = keys.locator('[data-a="action://notation/undo"]');
    const cursor = page.locator('.input-cursor');
    const desk = page.locator('#score');
    // Nothing selected: no toolbar at the bottom, the pencil only
    await expect(page.locator('#notes')).toBeHidden();
    await expect(keys).toBeHidden();
    await desk.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(keys).toBeVisible();
    await expect(page.locator('#notes')).toBeVisible();
    const deskBox = (await desk.boundingBox())!;
    const keysBox = (await keys.boundingBox())!;
    expect(keysBox.y).toBeGreaterThan(deskBox.y + deskBox.height - 1);
    // N by the pencil; the tip speaks of the finger
    await page.locator('.tp [data-a="note-input"]').tap();
    await expect(cursor).toBeVisible();
    await expect(page.locator('#note-tip .tip-touch')).toBeVisible();
    await expect(page.locator('#note-tip .tip-keys')).toBeHidden();
    await page.locator('#notes [data-note="pad-note-4"]').tap();
    await keys.locator('[data-key="c"]').tap();
    await expect(status).toContainText('C5');
    await expect(undo).toHaveAttribute('aria-label', /Digitar nota/);
    // The chord key: the letters add to the chord, until it is pressed again
    const chord = page.locator('#chord-mode');
    await chord.tap();
    await expect(chord).toHaveAttribute('aria-pressed', 'true');
    await expect(keys.locator('[data-key="e"]')).toHaveAttribute('aria-label', 'Adicionar E ao acorde');
    await keys.locator('[data-key="e"]').tap();
    await expect(status).toContainText('E5');
    await chord.tap();
    await expect(keys.locator('[data-key="e"]')).toHaveAttribute('aria-label', 'E');
    // A tap on the staff: the cursor's middle line (B4), on the second beat
    const box = (await cursor.boundingBox())!;
    const at = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    await page.touchscreen.tap(at.x, at.y);
    await expect(status).toContainText('B4');
    await expect(undo).toHaveAttribute('aria-label', /Digitar nota/);
    // The finger held there takes it out ("Delete note")
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(undo).toHaveAttribute('aria-label', /Excluir nota/);
    // A drag scrolls the score, and writes nothing
    const top = await desk.evaluate((d) => d.scrollTop);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 500 }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 500 - i * 25 }] });
      await page.waitForTimeout(16);
    }
    // (held still before it is lifted: a fling would take the next tap to stop it)
    await page.waitForTimeout(300);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => desk.evaluate((d) => d.scrollTop)).toBeGreaterThan(top);
    await page.waitForTimeout(300);
    await expect(undo).toHaveAttribute('aria-label', /Excluir nota/);
    // The keys' Undo
    await undo.tap();
    await expect(undo).toHaveAttribute('aria-label', /Digitar nota/);
    // The pencil ends the note input; with nothing selected the toolbar goes down again
    await page.locator('.tp [data-a="note-input"]').tap();
    await expect(cursor).toBeHidden();
    await desk.focus();
    await page.keyboard.press('Escape');
    await expect(keys).toBeHidden();
    await context.close();
  });

  // Item L9c: a tab the engine let go (item L7g) comes back in the note input the actions left (leve_action_state,
  // then leve_action_replay with no action), and the next letter goes on from there
  test('a tab the engine let go comes back in the note input of the toolbar\'s keys, the next note after the last', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const cursor = page.locator('.input-cursor');
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    const tab = page.getByRole('tab', { name: /mixer/ });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    for (const key of ['n', '5', 'c', 'd']) await page.keyboard.press(key);
    await expect(status).toContainText('Altura: D');
    await expect(status).toContainText('Batida: 2');
    const at = await cursor.getAttribute('style');
    const { scoresRead } = await heldScores(page);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(cursor).toBeHidden();
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(cursor).toBeVisible({ timeout: 30_000 });
    await expect(cursor).toHaveAttribute('style', at!);
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    await expect(page.locator('#notes [data-note="pad-note-4"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#score').focus();
    await page.keyboard.press('e');
    await expect(status).toContainText('Altura: E');
    await expect(status).toContainText('Batida: 3');
  });

  // Item L7f: each tab keeps its note input, as each desktop window keeps its own. In mixer.mscz: N, the octave mark,
  // C4 and a tie waiting for its next note; another tab, which has its own panel (no note input, then its own); back:
  // still in note input, the cursor and the panel where they were, and the next C4 is tied to the first, as in the
  // same keys without the switch (another page): the same pages and the same file (but the random IDs of the elements).
  // Item L7g: `dropped`, the engine lets the score go before it comes back (leveDropKept): it opens again from its file
  // with its keys done again, and back in that note input.
  const writeTied = async (p: Page, away: '' | 'kept' | 'dropped'): Promise<Dump> => {
    await start(p);
    const status = p.locator('#status');
    const cursor = p.locator('.input-cursor');
    const area = p.locator('.br-text');
    const mode = p.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await p.keyboard.down(key);
      for (const key of [...keys].reverse()) await p.keyboard.up(key);
    };
    await openShort(p, 'tests/fixtures/playback/mixer.mscz');
    await p.locator('#score').focus();
    await p.keyboard.press('Control+Home');
    await p.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');
    await p.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    await p.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // The octave mark and a quarter C, then the tie (dot 4, then dots 1 and 4): it waits for the next note
    await cell('k');
    await cell('f', 'j', 'k', 'l');
    await expect(status).toContainText('Altura: C4');
    await cell('j');
    await cell('f', 'j');
    await expect(cursor).toBeVisible();
    // (the tie changes nothing to see: its keys are given time to reach the engine)
    await p.waitForTimeout(500);
    if (away) {
      const tab = p.getByRole('tab', { name: /mixer/ });
      const at = await cursor.getAttribute('style');
      const text = await area.inputValue();
      const { scoresRead } = await heldScores(p);
      // Another tab: its own panel, in navigation, and no note input; then its own note input
      await openShort(p, 'tests/fixtures/playback/tempo.mscz');
      const other = p.getByRole('tab', { name: /tempo/ });
      await expect(mode).toHaveText('Modo de navegação');
      await expect(cursor).toBeHidden();
      await p.locator('#score').focus();
      await p.keyboard.press('Control+Home');
      await area.focus();
      await p.keyboard.press('n');
      await expect(mode).toHaveText('Modo de entrada de seis teclas');
      await expect(cursor).toBeVisible();
      const otherAt = await cursor.getAttribute('style');
      if (away === 'dropped') {
        await p.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
        expect(await heldScores(p)).toEqual({ scoresRead: scoresRead + 1, scoresKept: 0 });
      }
      // Back: the score the engine kept (or opened again), in note input, the cursor where it was, the panel's text as
      // it was
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(mode).toHaveText('Modo de entrada de seis teclas');
      await expect(cursor).toBeVisible();
      await expect(cursor).toHaveAttribute('style', at!);
      await expect(area).toHaveValue(text);
      expect(await heldScores(p)).toEqual({ scoresRead: scoresRead + (away === 'dropped' ? 2 : 1), scoresKept: 1 });
      // And the other tab's note input is its own
      await other.click();
      await expect(other).toHaveAttribute('aria-selected', 'true');
      await expect(mode).toHaveText('Modo de entrada de seis teclas');
      await expect(cursor).toHaveAttribute('style', otherAt!);
      await p.locator('#score').focus();
      await p.keyboard.press('Escape');
      await expect(cursor).toBeHidden();
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(mode).toHaveText('Modo de entrada de seis teclas');
      await expect(cursor).toHaveAttribute('style', at!);
    }
    // The next C4, tied to the first (the input cursor moves past it)
    await area.focus();
    const before = await cursor.getAttribute('style');
    await cell('f', 'j', 'k', 'l');
    await expect(cursor).not.toHaveAttribute('style', before!);
    await expect(status).toContainText('Altura: C4');
    await expect(p.getByRole('tab', { name: /mixer/ })).toContainText('*');
    return dumpOf(p);
  };
  for (const away of ['kept', 'dropped'] as const) {
    const name =
      away === 'kept'
        ? 'a tab that comes back keeps its note input: the cursor, the panel, the tie waiting, the next note as without the switch'
        : 'a tab the engine let go comes back in its note input too: the cursor, the panel, the tie waiting, the next note';
    test(name, async ({ page }) => {
      const control = await writeTied(await page.context().newPage(), '');
      expect(Object.values(control.files).some((text) => text.includes('<Tie'))).toBe(true);
      const after = await writeTied(page, away);
      expect(after.shown).toEqual(control.shown);
      expect(scoreOf(after)).toEqual(scoreOf(control));
    });
  }

  // Item L7k: at the end of the score the note input stays on the last chord, and each note writes over it. A long
  // slur started on a note written over this way still starts at it when it ends, as on the desktop (NotationBraille
  // keeps the note, which the undo stack keeps alive): the slur's start is not in the score, and the file has only its
  // end. The tab the engine let go comes back with its keys done again: the same pages and file as without the switch.
  const writeOverSlurStart = async (p: Page, dropped: boolean): Promise<{ before: Dump; after: Dump }> => {
    await start(p);
    const status = p.locator('#status');
    const area = p.locator('.br-text');
    const mode = p.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await p.keyboard.down(key);
      for (const key of [...keys].reverse()) await p.keyboard.up(key);
    };
    await openShort(p, 'tests/fixtures/canvas/reunion.mscz');
    // The last measure: the final barline, and the element before it
    await p.locator('#score').focus();
    await p.keyboard.press('Control+End');
    await expect(status).toContainText('Compasso: 24');
    await p.keyboard.press('Alt+ArrowLeft');
    await expect(status).toContainText('Compasso: 23');
    await p.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    await p.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // Eight eighths, C to C (dots 1 4 5, 1 5, 1 2 4, 1 2 4 5, 1 2 5, 2 4, 2 4 5): past the end of the score, where the
    // input stays on the last one
    for (const keys of [['f', 'j', 'k'], ['f', 'k'], ['f', 'd', 'j'], ['f', 'd', 'j', 'k'], ['f', 'd', 'k'], ['d', 'j'], ['d', 'j', 'k'], ['f', 'j', 'k']]) {
      await cell(...keys);
    }
    await expect(status).toContainText(/Altura: C[♯♭]?\d/);
    // The long slur's start (dots 5 6, then 1 2) and an eighth G, which starts it; an eighth A over the G
    await cell('k', 'l');
    await cell('f', 'd');
    await cell('f', 'd', 'k');
    await expect(status).toContainText(/Altura: G[♯♭]?\d/);
    await cell('d', 'j');
    await expect(status).toContainText(/Altura: A[♯♭]?\d/);
    const before = await dumpOf(p);
    // The long slur's end (dots 4 5, then 2 3)
    await cell('j', 'k');
    await cell('d', 's');
    // (the slur changes the page: its keys are given time to reach the engine)
    await p.waitForTimeout(500);
    if (dropped) {
      const tab = p.getByRole('tab', { name: /reunion/ });
      const { scoresRead } = await heldScores(p);
      await openShort(p, 'tests/fixtures/playback/tempo.mscz');
      await expect(mode).toHaveText('Modo de navegação');
      await p.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
      await expect(p.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
      // (read again from its file, with its keys done again)
      expect(await heldScores(p)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    }
    return { before, after: await dumpOf(p) };
  };
  test('a long slur started on a note written over at the end of the score: the tab let go comes back with it', async ({ page }) => {
    const control = await writeOverSlurStart(await page.context().newPage(), false);
    // The slur's end only: one more slur in the file, and no more slur starts
    const count = (dump: Dump, re: RegExp) => Object.values(dump.files).reduce((n, text) => n + (text.match(re) ?? []).length, 0);
    expect(count(control.after, /<Spanner type="Slur">/g)).toBe(count(control.before, /<Spanner type="Slur">/g) + 1);
    expect(count(control.after, /<Slur>/g)).toBe(count(control.before, /<Slur>/g));
    const { after } = await writeOverSlurStart(page, true);
    expect(after.shown).toEqual(control.after.shown);
    expect(scoreOf(after)).toEqual(scoreOf(control.after));
  });

  // Item L7l: a tie (dots 4, then 1 4) to a note written over the last chord at the end of the score starts and ends
  // on the new note, as on the desktop (addTie's Score::undoAddElement finds the start note's chord by its segment,
  // which holds the new chord). Another note written over that one gave the tie to two undo commands, each of which
  // deleted it when the score went: letting the score go broke the engine. Now it does not, and the tab comes back
  // with its keys done again: the same pages and file as before it went.
  test('a tie to a note written over at the end of the score: letting the score go keeps the engine', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const area = page.locator('.br-text');
    const mode = page.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    const count = (dump: Dump, re: RegExp) => Object.values(dump.files).reduce((n, text) => n + (text.match(re) ?? []).length, 0);
    const replaced = () => page.evaluate(async () => (await (window as unknown as { leveStats(): Promise<{ enginesReplaced: number }> }).leveStats()).enginesReplaced);
    await openShort(page, 'tests/fixtures/canvas/reunion.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+End');
    await expect(status).toContainText('Compasso: 24');
    await page.keyboard.press('Alt+ArrowLeft');
    await expect(status).toContainText('Compasso: 23');
    await page.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    await page.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // Eight eighths, C to C, past the end of the score (as L7k's test), where the input stays on the last one
    for (const keys of [['f', 'j', 'k'], ['f', 'k'], ['f', 'd', 'j'], ['f', 'd', 'j', 'k'], ['f', 'd', 'k'], ['d', 'j'], ['d', 'j', 'k'], ['f', 'j', 'k']]) {
      await cell(...keys);
    }
    await expect(status).toContainText(/Altura: C[♯♭]?\d/);
    // A quarter G (dots 1 2 5 6), the tie, and a quarter G written over it: tied from itself to itself
    await cell('f', 'd', 'k', 'l');
    await expect(status).toContainText(/Altura: G[♯♭]?\d/);
    const untied = await dumpOf(page);
    await cell('j');
    await cell('f', 'j');
    await cell('f', 'd', 'k', 'l');
    const tied = await settledDump(page);
    expect(count(tied, /<Tie>/g)).toBe(count(untied, /<Tie>/g) + 1);
    expect(count(tied, /<Spanner type="Tie">/g)).toBe(count(untied, /<Spanner type="Tie">/g) + 2);
    // A quarter C (dots 1 4 5 6) written over the tied G: the tie goes with it
    await cell('f', 'j', 'k', 'l');
    await expect(status).toContainText(/Altura: C[♯♭]?\d/);
    const before = await settledDump(page);
    expect(count(before, /<Tie>/g)).toBe(count(untied, /<Tie>/g));
    // The score let go (another tab opened, the engine lets the kept one go), then back
    const tab = page.getByRole('tab', { name: /reunion/ });
    const { scoresRead } = await heldScores(page);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(mode).toHaveText('Modo de navegação');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    expect(await replaced()).toBe(0);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    // (read again from its file, with its keys done again)
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    const after = await dumpOf(page);
    expect(after.shown).toEqual(before.shown);
    expect(scoreOf(after)).toEqual(scoreOf(before));
    expect(await replaced()).toBe(0);
  });

  // Item L7j: more of the Braille panel's keys are done again with one layout when the tab let go comes back: a note
  // with octave moves after it, a tie, a whole note past the barline, a dot that takes a half past it, Delete; and,
  // laid out as pressed, a tuplet of eighths (they have beams). In a score of rests (with parts whose multimeasure rests
  // are laid out too). The tab comes back with the same pages and file as before it went.
  test('the Braille keys of more than one change, done again with one layout: the tab let go comes back the same', async ({ page }) => {
    await start(page);
    const area = page.locator('.br-text');
    const mode = page.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    const count = (dump: Dump, re: RegExp) => Object.values(dump.files).reduce((n, text) => n + (text.match(re) ?? []).length, 0);
    await openShort(page, 'tests/fixtures/editor/real-parts-edit.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    const untouched = await dumpOf(page);
    await page.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // (F D S J K L are the dots 1 to 6) The octave mark 5 (dots 4 6) and a quarter C (1 4 5 6): moved by octaves
    await cell('j', 'l');
    await cell('f', 'j', 'k', 'l');
    // The tie (dots 4, then 1 4) to another quarter C
    await cell('j');
    await cell('f', 'j');
    await cell('f', 'j', 'k', 'l');
    // A whole D (1 3 5 6) on beat 3: past the barline in two halves; a half E (1 2 3 4) and a dot (3): past it too
    await cell('f', 's', 'k', 'l');
    await cell('f', 'd', 's', 'j');
    await cell('s');
    // A quarter F (1 2 4 5 6) and Delete, then a quarter G (1 2 5 6)
    await cell('f', 'd', 'j', 'k', 'l');
    await page.keyboard.press('Delete');
    await cell('f', 'd', 'k', 'l');
    // A triplet (dots 2 3, Space) of eighths C, D, E (1 4 5, 1 5, 1 2 4)
    await cell('d', 's');
    await page.keyboard.press('Space');
    await cell('f', 'j', 'k');
    await cell('f', 'k');
    await cell('f', 'd', 'j');
    const before = await settledDump(page);
    // (the keys made what they say)
    expect(count(before, /<Tuplet>/g)).toBeGreaterThan(count(untouched, /<Tuplet>/g));
    expect(count(before, /<dots>1<\/dots>/g)).toBeGreaterThan(count(untouched, /<dots>1<\/dots>/g));
    expect(count(before, /<Spanner type="Tie">/g)).toBeGreaterThan(count(untouched, /<Spanner type="Tie">/g));
    const tab = page.getByRole('tab', { name: /^real-parts-edit/ });
    const { scoresRead } = await heldScores(page);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(mode).toHaveText('Modo de navegação');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // (read again from its file, with its keys done again)
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    const after = await dumpOf(page);
    expect(after.shown).toEqual(before.shown);
    expect(scoreOf(after)).toEqual(scoreOf(before));
  });

  // Item L7n: done again with one layout, the keys near beams wait too when, pressed, they changed no stem's
  // beamCorrection (the engine's "beamsKept"): in triumph, whose measures have eighths, quarters written over them from
  // the first measure (the beams left keep their stems' side); and, laid out as pressed, eighths (their stems get a
  // beam) and a dot. The tab let go comes back with the same pages and file as before it went.
  test('the Braille keys near beams that kept every beamCorrection, done again with one layout: the tab let go comes back the same', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const area = page.locator('.br-text');
    const mode = page.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    // (three pages: not openShort)
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(page.getByRole('tab', { name: 'triumph' })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    const untouched = await dumpOf(page);
    await page.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // (F D S J K L are the dots 1 to 6) The octave mark 4 (dot 5), then quarters C and D in turn (1 4 5 6, 1 5 6)
    await cell('k');
    for (let i = 0; i < 12; i += 1) {
      await cell(...(i % 2 ? ['f', 'k', 'l'] : ['f', 'j', 'k', 'l']));
      await expect(status).toContainText(i % 2 ? 'D4' : 'C4');
    }
    // Eighths E, F, G, A (1 2 4, 1 2 4 5, 1 2 5, 2 4), then a quarter B (2 4 5 6) and a dot (3)
    for (const [keys, name] of [[['f', 'd', 'j'], 'E4'], [['f', 'd', 'j', 'k'], 'F4'], [['f', 'd', 'k'], 'G4'], [['d', 'j'], 'A4'], [['d', 'j', 'k', 'l'], 'B4']] as const) {
      await cell(...keys);
      await expect(status).toContainText(name);
    }
    await cell('s');
    const before = await settledDump(page);
    expect(before.shown).not.toEqual(untouched.shown);
    const tab = page.getByRole('tab', { name: /triumph/ });
    const { scoresRead } = await heldScores(page);
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(mode).toHaveText('Modo de navegação');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // (read again from its file, with its keys done again)
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    const after = await dumpOf(page);
    expect(after.shown).toEqual(before.shown);
    expect(scoreOf(after)).toEqual(scoreOf(before));
  });

  // Item L7o: in a score with a tablature, the Braille keys done again with one layout wait too when, pressed, their
  // layouts wrote nothing in the score that no layout puts back (the engine's "scoreKept"), and the others are laid
  // out as pressed. On the guitar tablature of real-tab: quarters C and D over its notes, a whole note on beat 4 and
  // quarters after it. The tab let go comes back with the same pages and file, with one layout (the keys not done again
  // key by key, and their layouts waiting: with the engine before the item, none waits).
  test('the Braille keys on a tablature, done again with one layout: the tab let go comes back the same', async ({ page }) => {
    await start(page);
    const area = page.locator('.br-text');
    const mode = page.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    const replays = () =>
      page.evaluate(async () => {
        const stats = await (window as unknown as { leveStats(): Promise<{ keysDoneAgainAlone: number; keysWaited: number }> }).leveStats();
        return { alone: stats.keysDoneAgainAlone, waited: stats.keysWaited };
      });
    await openShort(page, 'tests/fixtures/staff-type/real-tab.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    const untouched = await dumpOf(page);
    await page.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // (F D S J K L are the dots 1 to 6) The octave mark 4 (dot 5), seven quarters C and D in turn (1 4 5 6, 1 5 6)
    await cell('k');
    for (let i = 0; i < 7; i += 1) await cell(...(i % 2 ? ['f', 'k', 'l'] : ['f', 'j', 'k', 'l']));
    // A whole E (1 2 3 4 6) on beat 4, and quarters C and D
    await cell('f', 'd', 's', 'j', 'l');
    await cell('f', 'j', 'k', 'l');
    await cell('f', 'k', 'l');
    const before = await settledDump(page);
    expect(scoreOf(before)).not.toEqual(scoreOf(untouched));
    const tab = page.getByRole('tab', { name: /^real-tab/ });
    const { scoresRead } = await heldScores(page);
    const replaysBefore = await replays();
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(mode).toHaveText('Modo de navegação');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // (read again from its file, with its keys done again with one layout)
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    // (not done again key by key, and the layout of most keys waited: the engine before the item waited in no score
    // with a tablature)
    const replaysAfter = await replays();
    expect(replaysAfter.alone).toBe(replaysBefore.alone);
    expect(replaysAfter.waited - replaysBefore.waited).toBeGreaterThanOrEqual(4);
    const after = await dumpOf(page);
    expect(after.shown).toEqual(before.shown);
    expect(scoreOf(after)).toEqual(scoreOf(before));
  });

  // Item L7p: by guitar bends and a symbol on a small note, the Braille keys done again with one layout wait too: what
  // a layout writes in the score is counted at its end (the bends' layout hides and shows again the same note), with
  // the size of each symbol on a note, and the layout of what waited puts the sizes back; and the frettings each layout
  // writes in the undo stack for the notes bent back on the tablature, written by the commands as the layouts recorded
  // when the keys were pressed wrote them. In guitar_bends (a guitar with its tablature linked, bends, and a pre-bend's
  // grace note whose parentheses are two symbols), quarters C and D on the guitar. The tab let go comes back with the
  // same pages and file, with one layout (the keys not done again key by key, and their layouts waiting: with the
  // engine before the item, none waits there).
  test('the Braille keys by guitar bends and small symbols, done again with one layout: the tab let go comes back the same', async ({ page }) => {
    await start(page);
    const area = page.locator('.br-text');
    const mode = page.locator('.br-mode');
    const cell = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.down(key);
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
    };
    const replays = () =>
      page.evaluate(async () => {
        const stats = await (window as unknown as { leveStats(): Promise<{ keysDoneAgainAlone: number; keysWaited: number }> }).leveStats();
        return { alone: stats.keysDoneAgainAlone, waited: stats.keysWaited };
      });
    await openShort(page, 'tests/fixtures/staff-type/guitar-bends.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.locator('#rail [data-panel="braille"]').click();
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await area.focus();
    const untouched = await dumpOf(page);
    await page.keyboard.press('n');
    await expect(mode).toHaveText('Modo de entrada de seis teclas');
    // (F D S J K L are the dots 1 to 6) The octave mark 4 (dot 5), then twelve quarters C and D in turn (1 4 5 6, 1 5 6)
    await cell('k');
    for (let i = 0; i < 12; i += 1) await cell(...(i % 2 ? ['f', 'k', 'l'] : ['f', 'j', 'k', 'l']));
    const before = await settledDump(page);
    expect(scoreOf(before)).not.toEqual(scoreOf(untouched));
    const tab = page.getByRole('tab', { name: /^guitar-bends/ });
    const { scoresRead } = await heldScores(page);
    const replaysBefore = await replays();
    await openShort(page, 'tests/fixtures/playback/tempo.mscz');
    await expect(mode).toHaveText('Modo de navegação');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(mode).toHaveText('Modo de entrada de seis teclas', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // (read again from its file, with its keys done again with one layout)
    expect(await heldScores(page)).toEqual({ scoresRead: scoresRead + 2, scoresKept: 1 });
    // (not done again key by key, and the layout of most keys waited: the engine before the item waited in no score
    // with a tablature and a symbol on a small note)
    const replaysAfter = await replays();
    expect(replaysAfter.alone).toBe(replaysBefore.alone);
    expect(replaysAfter.waited - replaysBefore.waited).toBeGreaterThanOrEqual(6);
    const after = await dumpOf(page);
    expect(after.shown).toEqual(before.shown);
    expect(scoreOf(after)).toEqual(scoreOf(before));
  });

  // Item L3f3: Preferences > Braille. "Show braille panel" is View > Braille's state, and the advanced options are off
  // while it is off; the table for lyrics chosen is downloaded with what it includes (and no other), and the panel's
  // text changes at the next measure it converts, as on the desktop; the choices are kept for the next visit.
  test('Preferences > Braille: the table for lyrics, downloaded alone, and the interval direction, kept', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    await openShort(page, 'tests/fixtures/braille/lyrics-tables.mscz');
    const downloaded = async (name: string) => (await engineStats(page)).resources.some((r) => r.name.includes(`/res/braille/${name}?`));
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Braille' }).click();
      return dialog;
    };
    let dialog = await openPrefs();
    const show = dialog.getByRole('checkbox', { name: 'Exibir painel braille' });
    const table = dialog.getByRole('combobox', { name: 'Braille table for lyrics' });
    const direction = dialog.getByRole('combobox', { name: 'Interval direction' });
    await expect(show).not.toBeChecked();
    await expect(table).toBeDisabled();
    await expect(direction).toBeDisabled();
    await expect(table).toHaveValue('Unified English uncontracted braille [en-ueb-g1.ctb]');
    await expect(table.locator('option')).toHaveCount(201);
    await expect(direction.locator('option')).toHaveText(['Automático', 'Acima', 'Embaixo']);
    // Shown with OK: the Braille panel opens
    await show.check();
    await expect(table).toBeEnabled();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    expect(await downloaded('en-ueb-g1.ctb')).toBe(true);
    expect(await downloaded('de-g2.ctb')).toBe(false);

    // The first measure with the default table (the welcome shown until the panel converts it)
    const welcome = await area.inputValue();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await expect(status).toContainText('Compasso: 1');
    await expect(area).not.toHaveValue(welcome);
    await expect(area).toHaveValue(/[⠁-⣿]/);
    const before = await area.inputValue();

    // German contracted, Up: only de-g2.ctb and what it includes come; the text shown stays
    dialog = await openPrefs();
    await expect(show).toBeChecked();
    await table.selectOption('German contracted braille [de-g2.ctb]');
    await direction.selectOption('1');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => downloaded('de-g2.ctb'), { timeout: 30_000 }).toBe(true);
    expect(await downloaded('zh-tw.ctb')).toBe(false);
    await expect(area).toHaveValue(before);
    // The next measure, and back: the lyrics with the new table
    await page.locator('#score').focus();
    await page.keyboard.press('Control+ArrowRight');
    await expect(status).toContainText('Compasso: 2');
    await page.keyboard.press('Control+ArrowLeft');
    await expect(status).toContainText('Compasso: 1');
    await expect(area).not.toHaveValue(before);
    const kept = JSON.parse((await page.evaluate(() => localStorage.getItem('leve.prefs.app'))) ?? '{}');
    expect([kept.brailleTable, kept.brailleIntervalDirection]).toEqual(['German contracted braille [de-g2.ctb]', 1]);

    // Hidden from the page: the panel closes; loaded again, the choices are there
    dialog = await openPrefs();
    await show.uncheck();
    await expect(direction).toBeDisabled();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(area).toBeHidden();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    await expect(table).toHaveValue('German contracted braille [de-g2.ctb]');
    await expect(direction).toHaveValue('1');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
  });

  // Item L3f4: without a selection, N starts the note input at the first note of the view (resolveNoteInputStartPosition:
  // page 2 of triumph at the view's top left, its measure 38), not at the score's; and what an edit could not do is shown
  // (checkAndShowError): Delete on the first key signature gives MuseScore's dialog, with "Don't show this message again",
  // kept, and forgotten by "Reset preferences".
  test('the Braille panel: the note input starts in the view, and an edit\'s error is shown', async ({ page }) => {
    await withFileInput(page);
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    const status = page.locator('#status');
    await page.locator('#rail [data-panel="braille"]').click();
    const area = page.locator('.br-text');
    await expect(area).toHaveValue(/^[⠀-⣿ ]+$/, { timeout: 30_000 });
    await page.locator('#score').evaluate((desk) => {
      const second = document.querySelector<HTMLCanvasElement>('canvas.page[data-index="1"]')!;
      desk.scrollLeft = second.offsetLeft;
      desk.scrollTop = second.offsetTop;
    });
    await area.focus();
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de entrada de seis teclas');
    await expect(status).toContainText('Compasso: 38; Batida: 1; Pauta 1');
    await page.keyboard.press('n');
    await expect(page.locator('.br-mode')).toHaveText('Modo de navegação');

    // The first key signature, reached in the panel, cannot be deleted: the dialog, with OK focused
    const toKeySig = async () => {
      await page.keyboard.press('Control+Home');
      await expect(status).toHaveText('Quadro vertical');
      // (the title frame and its texts, the first clef, then the key signature: one element at a time, each one shown
      // before the next)
      for (let i = 0; i < 10 && !/Armadura/.test((await status.textContent()) ?? ''); i += 1) {
        const before = await status.textContent();
        await page.keyboard.press('Alt+ArrowRight');
        await expect(status).not.toHaveText(before!);
      }
      await expect(status).toContainText('Armadura');
    };
    await toKeySig();
    await page.keyboard.press('Delete');
    const dialog = page.getByRole('alertdialog', { name: 'Esta armadura de clave não pode ser excluída' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Por favor, substitua-o por um sinal de armadura de clave das paletas.');
    const again = dialog.getByRole('checkbox', { name: 'Não mostre esta mensagem novamente' });
    await expect(again).not.toBeChecked();
    await expect(dialog.getByRole('button', { name: 'OK' })).toBeFocused();
    // Nothing deleted (the tab not marked), and the selection on the note there, as Score::cmdDeleteSelection leaves it
    await expect(page.getByRole('tab', { name: /triumph/ })).not.toContainText('*');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(area).toBeFocused();
    await expect(status).toContainText('Nota');

    // Again, with "Don't show this message again": kept, and the next time no dialog
    await toKeySig();
    await page.keyboard.press('Delete');
    await expect(dialog).toBeVisible();
    await again.check();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    // (kept by the dialog's close event, which comes after it is hidden)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('leve.prefs.mscoreErrors'))).toBe('["CANNOT_REMOVE_KEY_SIG"]');
    await area.focus();
    await toKeySig();
    await page.keyboard.press('Delete');
    await expect(status).toContainText('Nota');
    // (a dialog would come with the reply that moved the selection)
    await page.waitForTimeout(500);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    // "Reset preferences" forgets it
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const prefs = page.getByRole('dialog', { name: 'Preferências' });
    await prefs.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: 'Tem certeza que deseja redefinir as preferências?' }).getByRole('button', { name: 'Redefinir' }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('leve.prefs.mscoreErrors'))).toBeNull();
  });

  test('the metronome and the count-in sound over rests, with nothing more downloaded', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    // Only rests: nothing sounds without the metronome.
    await openShort(page, 'tests/fixtures/playback/metronome.mscz');
    await playAndWait(page);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    const pieces = () => page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.bin')).length);
    const before = await pieces();
    const metronome = page.getByRole('button', { name: 'Metrônomo' });
    await metronome.click();
    await expect(metronome).toHaveAttribute('aria-pressed', 'true');
    expect(await loudestOver(page, 2000)).toBeGreaterThan(0.005);
    await metronome.click();
    await expect(metronome).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(600);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);

    // The count-in, from the Playback settings menu: a bar of clicks before playing from the start, then silence.
    await page.locator('#score').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-play', 'paused');
    await page.getByRole('button', { name: 'Rebobinar' }).click();
    const countIn = await setting(page, 'Habilitar contagem regressiva durante a reprodução');
    await expect(countIn).toHaveAttribute('aria-checked', 'false');
    await countIn.click();
    await page.locator('#score').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-play', 'running');
    expect(await loudestOver(page, 1800)).toBeGreaterThan(0.005);
    // A bar of 4/4 at 120 lasts 2 s; then only rests.
    await page.waitForTimeout(800);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    expect(await pieces()).toBe(before);

    // The settings are the app's: they are there after the page opens again.
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await openShort(page, 'tests/fixtures/playback/metronome.mscz');
    await expect(await setting(page, 'Habilitar contagem regressiva durante a reprodução')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
  });

  test('the playback settings: repeats, chord symbols, and the score panned with the cursor', async ({ page }) => {
    test.skip(!existsSync('dist-leve/audio/MuseAudio.js'), 'the audio engine is not built (bash tools/leve/setup.sh)');
    await start(page);
    // Without repeats the score is shorter: 4 bars fewer at 120, 8 s.
    await openShort(page, SECOND);
    await playAndWait(page);
    expect((await playState(page)).total).toBeCloseTo(17, 1);
    const repeats = await setting(page, 'Tocar repetições');
    await expect(repeats).toHaveAttribute('aria-checked', 'true');
    await repeats.click();
    await expect.poll(async () => (await playState(page)).total).toBeCloseTo(13, 1);
    await (await setting(page, 'Tocar repetições')).click();
    await expect.poll(async () => (await playState(page)).total).toBeCloseTo(17, 1);

    // Chord symbols over rests: they sound, and not with "Play chord symbols" off.
    const harmony = (step: string) =>
      `<harmony><root><root-step>${step}</root-step></root><kind>major</kind></harmony><note><rest measure="yes"/><duration>8</duration><voice>1</voice></note>`;
    const bars = ['C', 'F', 'G', 'C', 'F', 'G', 'C', 'G']
      .map((step, n) => `<measure number="${n + 1}">${n ? '' : '<attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'}${harmony(step)}</measure>`)
      .join('');
    const xml = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars}</part></score-partwise>`;
    await openShort(page, { name: 'chords.musicxml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await playAndWait(page);
    expect(await loudestOver(page, 2000)).toBeGreaterThan(0.005);
    await (await setting(page, 'Tocar cifras')).click();
    // (The reverb of the last chord dies away first.)
    await page.waitForTimeout(2500);
    expect(await loudestOver(page, 1500)).toBeLessThan(0.0005);
    await (await setting(page, 'Tocar cifras')).click();
    expect(await loudestOver(page, 2500)).toBeGreaterThan(0.005);

    // Pan score automatically: at 400% with the view scrolled to the page's right edge, the cursor starts out of
    // view; the view goes to it, and not with the setting off.
    await openShort(page, 'tests/fixtures/playback/metronome.mscz');
    const zoom = page.locator('#zoom-level');
    await zoom.fill('400%');
    await zoom.press('Enter');
    const desk = page.locator('#score');
    const scrollLeft = () => desk.evaluate((el) => el.scrollLeft);
    const far = await desk.evaluate((el) => (el.scrollLeft = el.scrollWidth - el.clientWidth));
    expect(far).toBeGreaterThan(500);
    const pan = await setting(page, 'Panorâmica automática da partitura');
    await expect(pan).toHaveAttribute('aria-checked', 'true');
    await pan.click();
    await playAndWait(page);
    const view = (await desk.boundingBox())!;
    await expect(page.locator('.play-cursor')).toBeAttached();
    await page.waitForTimeout(1500);
    expect((await page.locator('.play-cursor').boundingBox())!.x).toBeLessThan(view.x);
    expect(await scrollLeft()).toBe(far);
    await (await setting(page, 'Panorâmica automática da partitura')).click();
    await expect.poll(scrollLeft, { timeout: 4000 }).toBeLessThan(far - 500);
  });

  // Item L9r7: "Customize toolbar" (NoteInputBarCustomiseModel): every button the toolbar can have, shown or hidden and in
  // order, kept; the hidden ones (the methods, the long durations, the dots, laissez vibrer, the cross-staff beaming and the
  // voices 3 and 4) with their icons; and the "Note input" page of Preferences, whose default input mode is what N starts.
  test('Customize toolbar shows, hides and orders the toolbar\'s buttons, kept; Preferences > Note input sets the default mode', async ({ page }) => {
    await start(page);
    const status = page.locator('#status');
    const bar = page.locator('#notes');
    const button = (code: string) => bar.locator(`[data-note="${code}"]`);
    const order = () => bar.locator('button').evaluateAll((list) => list.map((el) => (el as HTMLElement).dataset.note));
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await expect(status).toContainText('Nota; Altura: G5');

    // The default configuration: none of the hidden buttons
    const hidden = ['note-input-rhythm', 'pad-note-1024', 'note-breve', 'pad-dot2', 'lv', 'cross-staff-beaming', 'voice-3'];
    for (const code of hidden) await expect(button(code)).toHaveCount(0);
    const before = await order();
    expect(before.slice(0, 3)).toEqual(['note-input-by-note-name', 'note-input-by-duration', 'pad-note-64']);

    const pop = page.locator('#cust-pop');
    await button('customize-toolbar').click();
    await expect(pop).toBeVisible();
    await expect(pop.getByRole('heading', { name: 'Personalizar barra de ferramentas' })).toBeVisible();
    const rows = pop.getByRole('option');
    await expect(rows).toHaveCount(51);
    await expect(pop.locator('li.cust-sep')).toHaveCount(7);
    // (the first rows: the two methods shown, the five hidden ones)
    await expect(rows.nth(2)).toHaveAttribute('aria-checked', 'false');
    await expect(rows.nth(0)).toHaveAttribute('aria-checked', 'true');
    const row = (code: string) => pop.locator(`li[data-code="${code}"]`);
    // Only a separator line can be removed; "Add" and the moves need a selection
    const tool = (name: string) => pop.getByRole('button', { name });
    for (const name of ['Excluir', 'Mover para cima', 'Mover para baixo', 'Adicionar linha separadora']) await expect(tool(name)).toHaveAttribute('aria-disabled', 'true');

    // The box shows a hidden button on the toolbar, with its icon; the keyboard does it too (arrows and Space)
    for (const code of hidden) {
      await row(code).locator('.cust-box').click();
      await expect(row(code)).toHaveAttribute('aria-checked', 'true');
      await expect(button(code)).toHaveCount(1);
    }
    const icons = await Promise.all(hidden.slice(0, 6).map((code) => button(code).locator('use').getAttribute('href')));
    expect(icons).toEqual(['#i-m-rhythm', '#i-n1024', '#i-breve', '#i-adot2', '#i-lv', '#i-cross']);
    await expect(button('voice-3')).toHaveText('3');
    await row('pad-note-1024').click();
    await page.keyboard.press('Space');
    await expect(button('pad-note-1024')).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(button('pad-note-1024')).toHaveCount(1);

    // Moves: the rhythm button, selected, goes up past the two methods; and a separator line is put before a button
    await row('note-input-rhythm').click();
    await expect(tool('Mover para cima')).not.toHaveAttribute('aria-disabled', 'true');
    await tool('Mover para cima').click();
    await tool('Mover para cima').click();
    await expect.poll(async () => (await order()).slice(0, 3)).toEqual(['note-input-rhythm', 'note-input-by-note-name', 'note-input-by-duration']);
    await tool('Mover para baixo').click();
    await tool('Mover para baixo').click();
    await expect.poll(async () => (await order()).slice(0, 3)).toEqual(['note-input-by-note-name', 'note-input-by-duration', 'note-input-rhythm']);
    const separators = () => bar.locator('.sep').count();
    const sepsBefore = await separators();
    await row('pad-dot2').click();
    await expect(tool('Adicionar linha separadora')).not.toHaveAttribute('aria-disabled', 'true');
    await tool('Adicionar linha separadora').click();
    await expect(pop.locator('li.cust-sep')).toHaveCount(8);
    await expect.poll(separators).toBe(sepsBefore + 1);
    // the new line, selected, can be removed; a button cannot
    await expect(tool('Excluir')).toHaveAttribute('aria-disabled', 'true');
    await pop.locator('li.cust-sep').nth(3).click();
    await expect(tool('Excluir')).not.toHaveAttribute('aria-disabled', 'true');
    await tool('Excluir').click();
    await expect(pop.locator('li.cust-sep')).toHaveCount(7);
    await expect(rows).toHaveCount(51);
    await page.screenshot({ path: 'test-results/l9r7-customize.png' });

    // Esc closes it, the focus goes back to where it was (the score: a click on the toolbar takes none); the toolbar's buttons work: the rhythm method starts note input
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    await button('note-input-rhythm').click();
    await expect(page.locator('#toast')).toContainText('Modo de inserção apenas por ritmo');
    await expect(button('note-input-rhythm')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.input-cursor')).toBeVisible();
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');

    // Kept: loaded again, the toolbar has them in this order
    const shown = await order();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await openShort(page, 'tests/fixtures/playback/mixer.mscz');
    expect(await order()).toEqual(shown);
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('leve.toolbar.noteInput'))) ?? '[]')).toHaveLength(51);

    // Preferences > Note input: its sections; the default input mode and hearing playback work, the rest is off
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Inserção de notas' }).click();
      return dialog;
    };
    let dialog = await openPrefs();
    const method = dialog.getByRole('combobox', { name: 'Default input mode' });
    const hear = dialog.getByRole('checkbox', { name: /Ouvir reprodução ao adicionar/ });
    await expect(method.locator('option')).toHaveText(['Inserir por nome da nota', 'Inserir por duração']);
    await expect(method).toHaveValue('by-note-name');
    await expect(hear).toBeChecked();
    // (item L5r2: the MIDI devices work, on by default)
    await expect(dialog.getByRole('checkbox', { name: 'Habilitar entrada MIDI' })).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Input by duration mode cursor' })).toHaveValue('0');
    await expect(dialog.getByRole('heading', { name: 'Pré-visualização da nota' })).toBeVisible();
    await page.screenshot({ path: 'test-results/l9r7-prefs.png' });
    // Cancel keeps nothing
    await method.selectOption('by-duration');
    await hear.uncheck();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    dialog = await openPrefs();
    await expect(method).toHaveValue('by-note-name');
    await expect(hear).toBeChecked();
    // OK: Note input (not N, which is by note name) now starts input by duration, and a note clicked is not heard
    await method.selectOption('by-duration');
    await hear.uncheck();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const kept = JSON.parse((await page.evaluate(() => localStorage.getItem('leve.prefs.app'))) ?? '{}');
    expect(kept.defaultNoteInputMethod).toBe('by-duration');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('notavia-playback'))) ?? '{}').hearWhenEditing).toBe(false);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => (window as unknown as { leveCommand(code: string): void }).leveCommand('note-input'));
    await expect(page.locator('#toast')).toContainText('Modo de inserção por duração');
    await expect(button('note-input-by-duration')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('n');
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.input-cursor')).toBeHidden();
    await page.evaluate(() => (window as unknown as { leveCommand(code: string): void }).leveCommand('note-input'));
    await expect(button('note-input-by-duration')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.input-cursor')).toBeHidden();

    // "Reset preferences" puts the default mode, hearing and the default toolbar back
    dialog = await openPrefs();
    await dialog.getByRole('button', { name: 'Redefinir preferências' }).click();
    await page.getByRole('dialog', { name: /Tem certeza/ }).getByRole('button', { name: 'Redefinir' }).click();
    await expect(method).toHaveValue('by-note-name');
    await expect(hear).toBeChecked();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    expect(await order()).toEqual(before);
    await page.evaluate(() => (window as unknown as { leveCommand(code: string): void }).leveCommand('note-input'));
    await expect(button('note-input-by-note-name')).toHaveAttribute('aria-pressed', 'true');
  });

  // Item L9r13: the rest of Preferences > Note input that the engine uses (leve_note_input_prefs), kept and given to it:
  // the accidental applied to the previous note entered, the note colors kept (not drawn yet: item L9r15), and the
  // options under "Hear playback" enabled with it (tools/leve/check-note-input.mjs compares the .mscx with the
  // prototype's, and check-input-preview.mjs what is heard)
  test('Preferences > Note input: the accidental to the previous note, the note colors and the preview options', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    const openPrefs = async () => {
      await page.getByRole('menuitem', { name: 'Editar' }).click();
      await page.getByRole('menuitem', { name: 'Preferências…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferências' });
      await dialog.getByRole('tab', { name: 'Inserção de notas' }).click();
      return dialog;
    };
    let dialog = await openPrefs();
    const apply = dialog.getByRole('combobox', { name: 'Apply accidentals, augmentation dots, and articulations' });
    const hear = dialog.getByRole('checkbox', { name: /Ouvir reprodução ao adicionar/ });
    const duration = dialog.getByRole('spinbutton', { name: /Playback duration/ });
    const chord = dialog.getByRole('checkbox', { name: 'Tocar cifra durante a edição' });
    const colorOutside = dialog.getByRole('checkbox', { name: 'Colorir notas fora da tessitura' });
    await expect(apply).toBeEnabled();
    await expect(apply).toHaveValue('0');
    await expect(duration).toHaveValue('500');
    await expect(chord).toBeChecked();
    await expect(colorOutside).toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Todas as vozes no instrumento' })).toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: /Nunca preencher automaticamente/ })).not.toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Habilitar entrada MIDI' })).toBeEnabled();
    const playMidi = dialog.getByRole('checkbox', { name: 'Reproduzir entrada MIDI' });
    await expect(playMidi).toBeChecked();
    await expect(dialog.getByRole('combobox', { name: 'Input by duration mode cursor' })).toHaveValue('0');
    // "Hear playback" off switches the options under it off, as the desktop's
    await hear.uncheck();
    await expect(duration).toBeDisabled();
    await expect(chord).toBeDisabled();
    // (item L5r2: and "Play MIDI input", shown unchecked, as NoteInputPreferencesPage)
    await expect(playMidi).toBeDisabled();
    await expect(playMidi).not.toBeChecked();
    await hear.check();
    await expect(playMidi).toBeChecked();
    await expect(duration).toBeEnabled();
    await apply.selectOption('1');
    await duration.fill('800');
    await duration.blur();
    await chord.uncheck();
    await colorOutside.uncheck();
    await page.screenshot({ path: 'test-results/l9r13-prefs.png' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const kept = JSON.parse((await page.evaluate(() => localStorage.getItem('leve.prefs.app'))) ?? '{}');
    expect(kept).toMatchObject({ applyToNextNote: false, notePlayDuration: 800, playChordWhenEditing: false, colorNotesOutsideRange: false });

    // The sharp after a note goes to it: C sharp entered
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('n');
    await page.keyboard.press('5');
    await page.keyboard.press('c');
    await page.keyboard.press('NumpadAdd');
    await page.keyboard.press('d');
    await page.keyboard.press('Escape');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([name]) => name.endsWith('.mscx') && !name.includes('/'))![1];
    await expect.poll(async () => (await mscx()).match(/<Accidental>\s*<subtype>accidentalSharp<\/subtype>/g)?.length ?? 0).toBe(1);

    // Kept after the page is loaded again
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    dialog = await openPrefs();
    await expect(apply).toHaveValue('1');
    await expect(duration).toHaveValue('800');
    await expect(chord).not.toBeChecked();
    await expect(colorOutside).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
  });

  // Item L9r14: the note input by duration shows its ruler above the staff (NotationRuler: the beats' marks and the
  // DURATION_CURSOR icon, drawn by the engine, leve_action_ruler) instead of the note input cursor, by default; "On
  // staff" (Preferences > Note input > "Input by duration mode cursor") shows the cursor again
  test('the ruler of the note input by duration, and "Input by duration mode cursor"', async ({ page }) => {
    await start(page);
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    const ruler = page.locator('canvas.input-ruler');
    const cursor = page.locator('.input-cursor');
    const preview = page.locator('canvas.input-preview');
    const ink = () =>
      ruler.evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1;
        return n;
      });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    // By note name: the cursor, no ruler
    await page.keyboard.press('n');
    await expect(cursor).toBeVisible();
    await expect(ruler).toBeHidden();
    // By duration: the ruler, drawn above the staff (above the preview, which is on it), and no cursor
    await page.keyboard.press('m');
    await expect(ruler).toBeVisible();
    await expect(cursor).toBeHidden();
    await expect(preview).toBeVisible();
    await expect.poll(ink).toBeGreaterThan(50);
    const [r, p] = [(await ruler.boundingBox())!, (await preview.boundingBox())!];
    expect(r.y + r.height).toBeLessThan(p.y + p.height);
    expect(r.y).toBeLessThan(p.y);
    // A note entered: the icon moves on with the input, a beat on
    const pixels = () => ruler.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    const before = await pixels();
    await page.keyboard.press('5');
    await page.keyboard.press('c');
    await page.keyboard.press('5');
    await expect.poll(pixels).not.toBe(before);
    await page.screenshot({ path: 'test-results/l9r14-ruler.png' });
    await page.keyboard.press('Escape');
    await expect(ruler).toBeHidden();
    await expect(cursor).toBeHidden();

    // "On staff": by duration shows the cursor; kept
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Preferências' });
    await dialog.getByRole('tab', { name: 'Inserção de notas' }).click();
    const where = dialog.getByRole('combobox', { name: 'Input by duration mode cursor' });
    await expect(where).toBeEnabled();
    await expect(where).toHaveValue('0');
    await where.selectOption('1');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    const kept = JSON.parse((await page.evaluate(() => localStorage.getItem('leve.prefs.app'))) ?? '{}');
    expect(kept.useNoteInputCursorInInputByDuration).toBe(true);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('m');
    await expect(cursor).toBeVisible();
    await expect(ruler).toBeHidden();
    await page.keyboard.press('Escape');
  });
  // Item L10a: File > New. The home's New score, the tabs' "+" and Ctrl+N open the New score dialog; Cancel makes
  // nothing; its two pages make a score that is not saved, named by its title, and saved as the real app saves it.
  test('File > New: the New score dialog makes a score as the desktop makes it', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page, 'Ready.');
    expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /newScore/.test(r.name)))).toBe(false);
    const dialog = page.getByRole('dialog', { name: 'New score' });
    await page.getByRole('button', { name: 'New score' }).click();
    await expect(dialog).toBeVisible();
    // The first page: "Choose instruments", the search first, Next and Done off with no instrument
    await expect(dialog.getByRole('tab', { name: 'Choose instruments' })).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('searchbox')).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Next' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('tab')).toHaveCount(0);

    await page.getByRole('button', { name: 'New score' }).click();
    await dialog.getByRole('searchbox').fill('flute');
    await dialog.getByRole('listbox', { name: 'Instruments' }).locator('.inst-row', { has: page.locator('.inst-name', { hasText: /^Flute$/ }) }).dblclick();
    await expect(dialog.getByRole('listbox', { name: 'Your score' }).locator('.inst-name')).toHaveText(['Flute']);
    await dialog.getByRole('button', { name: 'Next' }).click();
    // The second page: AdditionalInfoModel's defaults, the hints of the empty texts
    await expect(dialog.getByRole('heading', { name: 'Additional score information' })).toBeFocused();
    await expect(dialog.getByRole('radio', { name: 'Major', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.ns-key option:checked')).toHaveText('C major');
    await expect(dialog.getByRole('checkbox', { name: 'Show tempo marking on my score' })).not.toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Quarter note', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('spinbutton', { name: 'Initial number of measures' })).toHaveValue('32');
    await expect(dialog.getByLabel('Title', { exact: true })).toHaveAttribute('placeholder', 'Untitled score');
    await dialog.getByLabel('Title', { exact: true }).fill('Minha flauta');
    await dialog.getByLabel('Composer', { exact: true }).fill('Ana Souza');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown');
    await expect(page.getByRole('tab', { name: /^Minha flauta ./ })).toHaveText('*Minha flauta');
    await expect(page).toHaveTitle('*Minha flauta – Notavia');
    // Saved: the name is the title, and the .mscx and the style are the real app's
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    expect(download.suggestedFilename()).toBe('Minha flauta.mscz');
    const clean = (xml: string) =>
      xml
        .replace(/<eid>[^<]*<\/eid>/g, '')
        .replace(/<metaTag name="creationDate">[^<]*<\/metaTag>/, '')
        .replace(/<metaTag name="platform">[^<]*<\/metaTag>/, '');
    const ours = unzipSync(readFileSync(await download.path()));
    const real = unzipSync(readFileSync('tests/fixtures/new-score/real-flute.mscz'));
    const mscx = (files: Record<string, Uint8Array>) => clean(strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]));
    expect(mscx(ours)).toBe(mscx(real));
    expect(strFromU8(ours['score_style.mss'])).toBe(strFromU8(real['score_style.mss']));
    await expect(page.getByRole('tab', { name: 'Minha flauta', exact: true })).toBeVisible();

    // The tabs' "+" and Ctrl+N open it too
    await page.locator('#tabs [data-a="file-new"]').click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+N');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await context.close();
  });

  // Item L10a2: the tab "Create from template". The templates come only when the tab opens; the search, the categories
  // and the preview; a score made from a template is the real app's; and the next File > New opens on this tab.
  test('File > New: Create from template makes the real app’s score, and is remembered', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'en-US', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await start(page, 'Ready.');
    const dialog = page.getByRole('dialog', { name: 'New score' });
    // (the worker downloads them: its requests are the page's)
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    const templatesDownloaded = () => asked.some((url) => /templates\.json/.test(url));
    await page.getByRole('button', { name: 'New score' }).click();
    await expect(dialog).toBeVisible();
    expect(templatesDownloaded()).toBe(false);
    const tab = dialog.getByRole('tab', { name: 'Create from template' });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const categories = dialog.getByRole('listbox', { name: 'Category' });
    const templates = dialog.getByRole('listbox', { name: 'Template' });
    // TemplatesModel: the categories of categories.json, the first one and its first template chosen
    await expect(categories.locator('.inst-name')).toHaveText(['General', 'Choral', 'Chamber Music', 'Solo', 'Jazz', 'Popular', 'Band and Percussion', 'Orchestral']);
    expect(templatesDownloaded()).toBe(true);
    await expect(templates.locator('.inst-name')).toHaveText(['Treble Clef', 'Bass Clef', 'Grand Staff']);
    await expect(templates.locator('[aria-selected="true"]')).toHaveText('Treble Clef');
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeEnabled();
    // The preview: the template's first page drawn
    const preview = dialog.getByRole('img', { name: 'Preview: Treble Clef' });
    await expect(preview).not.toHaveClass(/loading/, { timeout: 30_000 });
    expect(await preview.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width > 0 && c.height > 0)).toBe(true);
    await dialog.getByRole('button', { name: 'Zoom in' }).click();
    // The search: by title or category; the categories become those of what it found
    await dialog.getByRole('searchbox', { name: 'Template: Search' }).fill('quartet');
    await expect(templates.locator('.inst-name')).toHaveText(['Barbershop Quartet (Men)', 'Barbershop Quartet (Women)', 'String Quartet', 'Wind Quartet', 'Saxophone Quartet', 'Brass Quartet']);
    await expect(categories.locator('.inst-name')).toHaveText(['Choral', 'Chamber Music']);
    await dialog.getByRole('searchbox', { name: 'Template: Search' }).fill('nothing like it');
    await expect(templates).toHaveAttribute('data-none', 'No results found');
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled();
    // A category clicked clears the search
    await dialog.getByRole('searchbox', { name: 'Template: Search' }).fill('quartet');
    await categories.getByText('Chamber Music').click();
    await expect(dialog.getByRole('searchbox', { name: 'Template: Search' })).toHaveValue('');
    await expect(categories.locator('.inst-name')).toHaveCount(8);
    await expect(templates.locator('.inst-name')).toHaveText(['String Quartet', 'Wind Quartet', 'Wind Quintet', 'Saxophone Quartet', 'Brass Quartet', 'Brass Quintet']);
    await categories.getByText('Solo').click();
    await expect(templates.locator('.inst-name')).toHaveText(['Guitar', 'Guitar + Tablature', 'Guitar Tablature', 'Piano']);
    await templates.getByText('Guitar + Tablature').click();
    await expect(dialog.getByRole('img', { name: 'Preview: Guitar + Tablature' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown');
    await expect(page.getByRole('tab', { name: /^Untitled score ./ })).toHaveText('*Untitled score');
    await page.locator('#score').focus();
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    const clean = (xml: string) =>
      xml
        .replace(/<eid>[^<]*<\/eid>/g, '')
        .replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>')
        .replace(/<metaTag name="creationDate">[^<]*<\/metaTag>/, '')
        .replace(/<metaTag name="platform">[^<]*<\/metaTag>/, '');
    const mscx = (files: Record<string, Uint8Array>) => clean(strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))!]));
    const ours = unzipSync(readFileSync(await download.path()));
    const real = unzipSync(readFileSync('tests/fixtures/new-score/real-template-guitar.mscz'));
    expect(mscx(ours)).toBe(mscx(real));
    expect(strFromU8(ours['score_style.mss'])).toBe(strFromU8(real['score_style.mss']));
    // updatePreferredScoreCreationMode: the next File > New opens on "Create from template", a double click is Done
    await page.locator('#score').focus();
    await page.keyboard.press('Control+N');
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await templates.getByText('Bass Clef').dblclick();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('tab', { name: /^Untitled score/ })).toHaveCount(2);
    await context.close();
  });

  // Item L10b: Add > Measures asks how many (SelectMeasuresCountDialog: 1 to 999, Cancel and Esc nothing), the undo
  // names the count, the frames select themselves, an image goes into the frame selected, and Tools > Measures joins.
  // (That the .mscx of each of 19 steps is the real app's, tools/leve/check-measures.mjs checks.)
  test('Add > Measures and Frames: the count dialog, a frame with an image, and Join measures', async ({ page }) => {
    await withFileInput(page);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const dialog = page.locator('#measures-dlg');
    const count = dialog.getByRole('spinbutton', { name: 'Número de compassos a inserir:' });
    const addMenu = async (sub: RegExp, item: RegExp) => {
      await page.getByRole('menuitem', { name: 'Adicionar' }).click();
      await page.getByRole('menuitem', { name: sub }).hover();
      await page.getByRole('menuitem', { name: item }).click();
    };
    // (two pages)
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    /** The measures of the first staff of the .mscx */
    const measuresOf = async () => {
      const { files } = await dumpOf(page);
      const mscx = files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
      const staff = mscx.slice(mscx.lastIndexOf('<Staff id="1">'));
      return (staff.slice(0, staff.indexOf('</Staff>')).match(/<Measure[ >]/g) ?? []).length;
    };
    const before = await measuresOf();
    // With nothing selected, the engine says why (MsError::NO_MEASURE_SELECTED)
    await addMenu(/^Compassos/, /^Inserir antes da seleção/);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading')).toHaveText('Inserir antes da seleção');
    await expect(count).toBeFocused();
    await expect(count).toHaveValue('1');
    // The spin box keeps to 1 to 999
    await count.fill('0');
    await count.blur();
    await expect(count).toHaveValue('1');
    await count.fill('5000');
    await count.blur();
    await expect(count).toHaveValue('999');
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.screenshot({ path: `test-results/measures-dialog-${size.width}.png` });
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
    await addMenu(/^Compassos/, /^Inserir antes da seleção/);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await measuresOf()).toBe(before);
    await addMenu(/^Compassos/, /^Inserir antes da seleção/);
    await expect(count).toBeFocused();
    await count.fill('3');
    await count.press('Enter');
    const none = page.getByRole('alertdialog', { name: 'Nenhum compasso selecionado' });
    await expect(none).toBeVisible();
    await none.getByRole('button', { name: 'OK' }).click();
    await expect(none).toBeHidden();
    expect(await measuresOf()).toBe(before);

    // 3 measures before the first: the undo says "Add 3 measure(s)" (the Portuguese is not translated in 4.7.6)
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await addMenu(/^Compassos/, /^Inserir antes da seleção/);
    await expect(count).toBeFocused();
    await count.fill('3');
    await count.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(undo).toHaveAttribute('title', /Add 3 measure\(s\)/);
    expect(await measuresOf()).toBe(before + 3);
    await page.keyboard.press('Control+z');
    expect(await measuresOf()).toBe(before);
    await page.keyboard.press('Control+y');
    expect(await measuresOf()).toBe(before + 3);

    // A vertical frame before the selection, selected; an image into it
    await addMenu(/^Quadros/, /^Inserir quadro vertical/);
    await expect(undo).toHaveAttribute('title', /Adicionar quadro vertical/);
    await page.locator('#score').focus();
    await page.keyboard.press('Shift'); // a key of the user's, for the file input
    const chooser = page.waitForEvent('filechooser');
    await page.evaluate(() => (window as unknown as { leveCommand: (code: string) => boolean }).leveCommand('add-image'));
    await (await chooser).setFiles('tests/fixtures/note-input/paste-image.png');
    await expect(undo).toHaveAttribute('title', /Adicionar imagem/);
    const files = Object.keys((await dumpOf(page)).files);
    expect(files.some((name) => /^Pictures\/.+\.png$/.test(name))).toBe(true);
    await page.keyboard.press('Control+z');
    await expect(undo).toHaveAttribute('title', /Adicionar quadro vertical/);

    // Tools > Measures > Join selected measures: measures 2 to 4, one
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    for (let i = 0; i < 2; i += 1) await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('#status')).toContainText('Compasso inicial: 2; Batida inicial: 1; Compasso final: 4');
    const joined = await measuresOf();
    await page.getByRole('menuitem', { name: 'Ferramentas' }).click();
    await page.getByRole('menuitem', { name: /^Compassos/ }).hover();
    await page.getByRole('menuitem', { name: /^Juntar compassos selecionados/ }).click();
    await expect(undo).toHaveAttribute('title', /Unir compassos/);
    expect(await measuresOf()).toBeLessThan(joined);
    expect(errors).toEqual([]);
  });

  // Item L10c: Add > Text starts the text's editing (the frame, the cursor, the box typed in focused), the keys type
  // (Backspace, the quotes made curly), Esc ends it with the text kept selected, Ctrl+Z undoes it at once, a text from
  // another program pastes into the text edited, and a double click on a text edits it again. On the three screens.
  // (That the .mscx of each step is the real app's, tools/leve/check-text.mjs checks.)
  test('Add > Text: the text edited by the keys, the paste and a double click', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const textOf = async () => {
      const { files } = await dumpOf(page);
      const mscx = files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
      // (the dump's files are bytes in a string)
      const texts = [...mscx.matchAll(/<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map((m) => m[1]);
      return texts.map((text) => Buffer.from(text, 'latin1').toString('utf8'));
    };
    const input = page.locator('.text-edit-input');
    const frame = page.locator('.edit-text .text-frame');
    await page.locator('#score').focus();
    // (the first note: Ctrl+Home selects the clef)
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Texto$/ }).hover();
    await page.getByRole('menuitem', { name: /^Texto de pauta/ }).click();
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await expect(page.locator('.edit-text .text-cursor')).toHaveCount(1);
    await page.keyboard.type('dolcx');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('e "a"');
    await page.waitForTimeout(300);
    const dolce = (await frame.boundingBox())!;
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    expect(await textOf()).toEqual(['dolce “a”']);
    await expect(undo).toHaveAttribute('title', /text/i);

    // A double click on the first text edits it again; End and a letter type at its end
    await page.mouse.dblclick(dolce.x + dolce.width / 2, dolce.y + dolce.height / 2);
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    expect(await textOf()).toEqual(['dolce “a”!']);

    // Add > Text by its key on the three screens: the frame and the cursor drawn
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      // (a phone shows the score with its panel closed)
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Control+t');
      await expect(frame).toHaveCount(1);
      await page.screenshot({ path: `test-results/text-edit-${size.width}.png` });
      const box = (await frame.boundingBox())!;
      expect(box.width).toBeGreaterThan(4);
      await page.keyboard.press('Escape');
      // (an empty text goes when its editing ends)
      await expect(frame).toHaveCount(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    expect(await textOf()).toEqual(['dolce “a”!']);
    await page.keyboard.press('Control+z');
    expect(await textOf()).toEqual(['dolce “a”']);
    await page.keyboard.press('Control+z');
    expect(await textOf()).toEqual([]);
    await page.keyboard.press('Control+y');
    await page.keyboard.press('Control+y');
    expect(await textOf()).toEqual(['dolce “a”!']);

    // Another program's text pasted into a new text (pasteIntoTextEdit)
    await page.evaluate(() => navigator.clipboard.writeText('colado'));
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+t');
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    const cursor = page.locator('.edit-text .text-cursor');
    const before = (await cursor.getAttribute('x'))!;
    await page.keyboard.press('Control+v');
    // (the cursor after the text pasted)
    await expect(cursor).not.toHaveAttribute('x', before);
    await page.keyboard.press('Escape');
    await expect.poll(textOf).toEqual(['dolce “a”!', 'colado']);
    expect(errors).toEqual([]);
  });

  // Item L10c3: the fingerings typed note after note (Space, and Right and Left at the text's edges), Add > Text >
  // Instrument change, which asks for the instrument, and a text edited that ends, as one change, when another tab is
  // shown. (That the .mscx of each step is the real app's, tools/leve/check-chords.mjs checks: near-steps.json.)
  test('Add > Text: fingerings note after note, the instrument change, and the text edited when the tab changes', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const texts = async (tag: string) => [...(await mscx()).matchAll(new RegExp(`<${tag}>[\\s\\S]*?<text>([^<]*)</text>`, 'g'))].map((m) => m[1]);
    const count = async (tag: string) => (await mscx()).split(`<${tag}>`).length - 1;
    const input = page.locator('.text-edit-input');
    const frame = page.locator('.edit-text .text-frame');
    const addText = async (name: RegExp) => {
      await page.getByRole('menuitem', { name: 'Adicionar' }).click();
      await page.getByRole('menuitem', { name: /^Texto$/ }).hover();
      await page.getByRole('menuitem', { name }).click();
    };

    // Fingerings: 1 on the first note, Space, 2, Right at its end, 3, Left in the text, Left at its start (the 2 there,
    // all of it selected), 4
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await addText(/^Digitação/);
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.type('1');
    await page.keyboard.press('Space');
    await page.keyboard.type('2');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('3');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('4');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    expect(await texts('Fingering')).toEqual(['1', '4', '3']);
    await page.screenshot({ path: 'test-results/fingerings-1600.png' });

    // Add > Text > Instrument change asks for the instrument: cancelled, nothing; chosen, the change
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await addText(/^Mudança de instrumento/);
    const dialog = page.getByRole('dialog', { name: 'Selecionar instrumento' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await count('InstrumentChange')).toBe(0);
    await addText(/^Mudança de instrumento/);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('listbox', { name: 'Instrumentos' }).locator('.inst-row').first().click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => count('InstrumentChange')).toBe(1);
    await expect(frame).toHaveCount(0);

    // A staff text edited when another score's tab is shown: back on this one, it is no longer edited, and one Undo
    // takes all of it away
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+t');
    await expect(frame).toHaveCount(1);
    await page.keyboard.type('ab');
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.getByRole('tab', { name: /recorded/ })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(frame).toHaveCount(0);
    await page.getByRole('tab', { name: /^base/ }).click();
    await expect(page.getByRole('tab', { name: /^base/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await expect(frame).toHaveCount(0);
    expect(await texts('StaffText')).toEqual(['ab']);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(() => count('StaffText')).toBe(0);
    expect(await count('InstrumentChange')).toBe(1);
    expect(errors).toEqual([]);
  });

  // Item L10c5: the dynamics popup, while a dynamic is edited or selected alone: its buttons, its pages by the arrows and
  // the keyboard, and the crescendo of its hairpin page. (That the .mscx of each step is the real app's, with the grips
  // of a hairpin dragged, tools/leve/check-chords.mjs checks.)
  test('The dynamics popup: Ctrl+D, a dynamic chosen, its pages and a crescendo', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const subtypes = async () => [...(await mscx()).matchAll(/<Dynamic>[\s\S]*?<subtype>([^<]*)<\/subtype>/g)].map((m) => m[1]);
    const popup = page.locator('.dyn-popup');
    const buttons = popup.locator('.dyn-button');
    const input = page.locator('.text-edit-input');
    const frame = page.locator('.edit-text .text-frame');

    // The note on beat `beat` of the first measure chosen (the status bar says it), from the score's start
    // (again while the keys come before the score takes them, just after it opened)
    const toNote = (beat: number) =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        for (let i = 0; i < beat; i++) await page.keyboard.press('ArrowRight');
        await expect(page.locator('#status')).toContainText(new RegExp(`Nota;.*Compasso: 1; Batida: ${beat};`), { timeout: 2000 });
      }).toPass({ timeout: 15_000 });

    // Ctrl+D on a note: an empty dynamic edited, the popup below it and its edit frame (a dynamic below the staff),
    // with the first page, the keys still in the text
    await toNote(1);
    await page.keyboard.press('Control+d');
    await expect(frame).toHaveCount(1);
    await expect(popup).toBeVisible();
    await expect(buttons).toHaveCount(6);
    await expect(input).toBeFocused();
    const [box, frameBox] = [await popup.boundingBox(), await frame.boundingBox()];
    expect(box!.y).toBeGreaterThanOrEqual(frameBox!.y + frameBox!.height - 1);
    await expect(popup.locator('.dyn-icon').first()).toHaveCSS('background-image', /^url\("blob:/);
    await page.screenshot({ path: 'test-results/dynamic-popup-1600.png' });

    // f chosen: the dynamic's, its editing over, the popup still there for it
    await buttons.nth(4).click();
    await expect.poll(subtypes).toEqual(['f']);
    await expect(frame).toHaveCount(0);
    await expect(popup).toBeVisible();

    // The keyboard: Left before the first button goes round to the last page, and on to the hairpins' page; its
    // crescendo adds one after the dynamic, which is then the one chosen (no popup)
    await buttons.first().focus();
    await page.keyboard.press('ArrowLeft');
    await expect(buttons).toHaveCount(3);
    await expect(buttons.last()).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowLeft');
    await expect(buttons).toHaveCount(2);
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await expect.poll(async () => /<HairPin>/.test(await mscx())).toBe(true);
    await expect(popup).toBeHidden();
    expect(await subtypes()).toEqual(['f']);

    // The arrows; Esc closes it until another dynamic is chosen
    await toNote(2);
    await page.keyboard.press('Control+d');
    await expect(popup).toBeVisible();
    await popup.getByRole('button', { name: 'Próximas dinâmicas' }).click();
    await expect(buttons).toHaveCount(3);
    await buttons.nth(2).click();
    await expect.poll(subtypes).toEqual(['f', 'fffff']);
    await buttons.first().focus();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();

    // The other screens: the popup whole inside the window
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await toNote(3);
      await page.keyboard.press('Control+d');
      await expect(popup).toBeVisible();
      const shown = (await popup.boundingBox())!;
      expect(shown.x).toBeGreaterThanOrEqual(0);
      expect(shown.x + shown.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/dynamic-popup-${width}.png` });
      // (Esc ends the tie's editing first, then unselects it)
      for (let i = 0; i < 3 && (await popup.isVisible()); i++) await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  // Item L10i8: the harp pedal diagram's and the capo's popups (HarpPedalPopup, CapoPopup): shown with their element
  // selected alone, each control one change of the score; F2 shows and hides them (and edits nothing by grips), a click
  // again on the element too, Esc and a scroll of the view close them. (Each change follows the app's code; it is not
  // compared with the real app yet: docs/LEVE-REGISTRO.md, L10i8.)
  test('The element popups: the harp pedal diagram and the capo, F2, and the view scrolled', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/popups/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const harp = page.locator('.el-popup[data-type="harp"]');
    const capo = page.locator('.el-popup[data-type="capo"]');
    // The diagram or the capo: from the score's start (Ctrl+Home), Alt+Right to it (the diagram is after the harp's
    // clef and signatures), or from its end (Ctrl+End, the guitar's last element) Alt+Left back to it
    const toElement = (popup: typeof harp, from = 'Control+Home', key = 'Alt+ArrowRight') =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press(from);
        for (let i = 0; i < 40 && !(await popup.isVisible()); i++) {
          const status = await page.locator('#status').textContent();
          await page.keyboard.press(key);
          await expect(page.locator('#status')).not.toHaveText(status ?? '', { timeout: 2000 });
        }
        await expect(popup).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 20_000 });

    // The harp's: above its staves, every pedal a radio button; D sharp chosen, then by the keyboard C flat
    await toElement(harp);
    await expect(harp.getByRole('radio')).toHaveCount(23);
    await expect(harp.locator('[data-key="pedal-0-1"]')).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: 'test-results/element-popup-harp-1600.png' });
    await harp.locator('[data-key="pedal-0-2"]').click();
    await expect.poll(async () => /<string name="0">2<\/string>/.test(await mscx())).toBe(true);
    await expect(harp.locator('[data-key="pedal-0-2"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#status')).toContainText(/./);
    await harp.locator('[data-key="pedal-0-2"]').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(harp.locator('[data-key="pedal-1-0"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(async () => /<string name="1">0<\/string>/.test(await mscx())).toBe(true);
    await expect(harp.locator('[data-key="pedal-1-0"]')).toBeFocused();
    // The text instead of the diagram
    await harp.locator('[data-key="diagram-0"]').click();
    await expect.poll(async () => /<isDiagram>0<\/isDiagram>/.test(await mscx())).toBe(true);
    // Undo comes back to the diagram, and the popup shows it
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(harp.locator('[data-key="diagram-1"]')).toHaveAttribute('aria-checked', 'true');

    // Esc closes it; F2 shows it again and hides it, without the grips of an edited element
    await harp.locator('[data-key="diagram-1"]').focus();
    await page.keyboard.press('Escape');
    await expect(harp).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('F2');
    await expect(harp).toBeVisible();
    await expect(page.locator('.grip')).toHaveCount(0);
    await page.keyboard.press('F2');
    await expect(harp).toBeHidden();
    await page.keyboard.press('F2');
    await expect(harp).toBeVisible();
    // A scroll of the view closes it
    await page.mouse.move(1200, 800);
    await page.mouse.wheel(0, 200);
    await expect(harp).toBeHidden();

    // The capo's: on, the fret, a string, the text by hand and below
    await toElement(capo, 'Control+End', 'Alt+ArrowLeft');
    await page.screenshot({ path: 'test-results/element-popup-capo-1600.png' });
    await capo.locator('[data-key="on-0"]').click();
    await expect.poll(async () => /<active>0<\/active>/.test(await mscx())).toBe(true);
    await expect(capo.locator('select')).toHaveCount(0);
    await capo.locator('[data-key="on-1"]').click();
    await expect(capo.locator('select')).toBeVisible();
    await capo.locator('select').selectOption('2');
    await expect.poll(async () => /<transposeMode>2<\/transposeMode>/.test(await mscx())).toBe(true);
    await capo.locator('[data-key="fret"]').fill('3');
    await capo.locator('[data-key="fret"]').press('Enter');
    await expect.poll(async () => /<fretPosition>3<\/fretPosition>/.test(await mscx())).toBe(true);
    await expect(capo.getByRole('button', { pressed: true })).toHaveCount(6);
    await capo.locator('[data-key="string-5"]').click();
    await expect(capo.locator('[data-key="string-5"]')).toHaveAttribute('aria-pressed', 'false');
    await capo.locator('[data-key="user"]').check();
    await expect(capo.locator('[data-key="text"]')).toBeVisible();
    await capo.locator('[data-key="text"]').fill('Capo 3');
    await capo.locator('[data-key="text"]').press('Enter');
    await expect.poll(async () => /<text>Capo 3<\/text>/.test(await mscx())).toBe(true);
    await capo.locator('[data-key="placement-1"]').click();
    await expect.poll(async () => /<placement>below<\/placement>/.test(await mscx())).toBe(true);
    await page.screenshot({ path: 'test-results/element-popup-capo-on-1600.png' });

    // The other screens: the popups whole inside the window
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      // (the panel over the score closed, as there to see the score)
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      for (const [popup, name, from, key] of [
        [harp, 'harp', 'Control+Home', 'Alt+ArrowRight'],
        [capo, 'capo', 'Control+End', 'Alt+ArrowLeft'],
      ] as const) {
        await toElement(popup, from, key);
        const shown = (await popup.boundingBox())!;
        expect(shown.x).toBeGreaterThanOrEqual(0);
        expect(shown.x + shown.width).toBeLessThanOrEqual(width);
        await page.screenshot({ path: `test-results/element-popup-${name}-${width}.png` });
        await popup.locator('[role="radio"]').first().focus();
        await page.keyboard.press('Escape');
        await expect(popup).toBeHidden();
      }
    }
    expect(errors).toEqual([]);
  });

  // Item L10i10: the string tunings' popup (StringTuningsPopup, StringTuningsSettingsModel): the presets and the number
  // of strings, each string shown or hidden and its pitch typed or a semitone up, each one change of the score (the
  // presets and the preset a string's change comes to: tests/unit/leveStringTunings.test.ts)
  test('The element popups: the string tunings', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/popups/tunings.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const tunings = page.locator('.el-popup[data-type="tunings"]');
    const field = (row: number) => tunings.locator(`[data-key="value-${row}"]`);
    // From the score's start, Alt+Right to it (after the clef and the signatures)
    const toElement = () =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        for (let i = 0; i < 20 && !(await tunings.isVisible()); i++) {
          const status = await page.locator('#status').textContent();
          await page.keyboard.press('Alt+ArrowRight');
          await expect(page.locator('#status')).not.toHaveText(status ?? '', { timeout: 2000 });
        }
        await expect(tunings).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 20_000 });

    // The guitar's six strings from the highest, no preset yet: "Custom" chosen
    await toElement();
    await expect(tunings.locator('.ep-tuning')).toHaveCount(6);
    await expect(field(0)).toHaveValue('E4');
    await expect(field(5)).toHaveValue('E2');
    await expect(tunings.locator('[data-key="preset"]')).toHaveValue('Personalizado');
    await expect(tunings.locator('[data-key="count"]')).toHaveValue('6');
    await expect(tunings.locator('[data-key="count"] option:checked')).toHaveText('6 corda(s)');
    await page.screenshot({ path: 'test-results/element-popup-tunings-1600.png' });

    // A preset: its strings, every one shown
    await tunings.locator('[data-key="preset"]').selectOption('Dropped D');
    await expect.poll(async () => /<preset>Dropped D<\/preset>[\s\S]*<string useFlat="1">38<\/string>/.test(await mscx())).toBe(true);
    await expect(field(5)).toHaveValue('D2');
    // The lowest string a semitone up twice by the arrow (with sharps): D sharp is no preset, E is Standard's
    await field(5).focus();
    await page.keyboard.press('ArrowUp');
    await expect(field(5)).toHaveValue('D♯2');
    await expect(tunings.locator('[data-key="preset"]')).toHaveValue('Personalizado');
    await expect(field(5)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(field(5)).toHaveValue('E2');
    await expect.poll(async () => /<preset>Standard<\/preset>/.test(await mscx())).toBe(true);
    // Typed, with b for the flat; a text that is not a pitch comes back
    await field(0).fill('eb4');
    await field(0).press('Enter');
    await expect(field(0)).toHaveValue('E♭4');
    await expect.poll(async () => /<preset>Personalizado<\/preset>[\s\S]*<string useFlat="1">63<\/string>/.test(await mscx())).toBe(true);
    await field(1).fill('x');
    await field(1).press('Enter');
    await expect(field(1)).toHaveValue('B3');
    // The highest string hidden by its eye
    await tunings.locator('[data-key="eye-0"]').click();
    await expect.poll(async () => /<visibleStrings>4,3,2,1,0<\/visibleStrings>/.test(await mscx())).toBe(true);
    await expect(tunings.locator('[data-key="eye-0"]')).toHaveAttribute('aria-label', 'Corda 1, Ocultar');
    // Seven strings: the first preset for seven; Ctrl+Z back to six
    await tunings.locator('[data-key="count"]').selectOption('7');
    await expect(tunings.locator('.ep-tuning')).toHaveCount(7);
    await expect.poll(async () => (await mscx()).match(/<StringData>[\s\S]*?<\/StringData>/g)?.some((data) => data.split('<string').length === 8)).toBe(true);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(tunings.locator('.ep-tuning')).toHaveCount(6);
    await expect.poll(async () => /<visibleStrings>4,3,2,1,0<\/visibleStrings>/.test(await mscx())).toBe(true);
    await page.screenshot({ path: 'test-results/element-popup-tunings-changed-1600.png' });
    // Esc closes it
    await field(2).focus();
    await page.keyboard.press('Escape');
    await expect(tunings).toBeHidden();

    // The other screens: the popup whole inside the window
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await toElement();
      const shown = (await tunings.boundingBox())!;
      expect(shown.x).toBeGreaterThanOrEqual(0);
      expect(shown.x + shown.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/element-popup-tunings-${width}.png` });
      await field(0).focus();
      await page.keyboard.press('Escape');
      await expect(tunings).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  // Item L10i11: the staff visibility indicator, drawn on the screen at the end of a system that hides empty staves
  // (in the formatting colour), selected by a click, and its popup (StaffVisibilityPopup): a part shown and hidden in
  // that system, its staves, Reset all and Ctrl+Z, F2 and Esc, at the three widths
  test('The element popups: the staff visibility', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/popups/staves.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // Item L10i13: the icon font, guessed by leve_wanted_files (the style hides empty staves) and downloaded before
    // the engine opened the score, not while the layout waited (a synchronous request). Item L10m3: its copy cut to the
    // icons the canvas shows, and not the whole font
    {
      const resources = (await engineStats(page)).resources;
      expect(resources.filter((r) => r.name.includes('/res/fonts/musescoreicon/cut/MusescoreIcon.ttf')).map((r) => r.initiatorType)).toEqual(['fetch']);
      expect(resources.filter((r) => r.name.includes('/res/fonts/musescoreicon/MusescoreIcon.ttf'))).toEqual([]);
      expect(resources.filter((r) => r.name.includes('/res/') && r.initiatorType === 'xmlhttprequest').map((r) => r.name)).toEqual([]);
    }
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const popup = page.locator('.el-popup[data-type="staves"]');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    // The first indicator on the first page: the topmost pixels in the formatting colour (#C31989), in the window
    const indicator = async () => {
      const canvas = page.locator('canvas.page[data-index="0"]');
      const found = await canvas.evaluate((c: HTMLCanvasElement) => {
        const { data, width, height } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
        let top = -1;
        let xs: number[] = [];
        for (let y = 0; y < height && (top < 0 || y < top + 40); y++) {
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            if (Math.abs(data[i] - 195) < 40 && data[i + 1] < 90 && Math.abs(data[i + 2] - 137) < 40 && data[i + 3] > 200) {
              if (top < 0) top = y;
              xs.push(x);
            }
          }
        }
        if (top < 0) return null;
        xs = xs.sort((a, b) => a - b);
        return { x: (xs[0] + xs[xs.length - 1]) / 2 / width, y: (top + 6 * (c.width / c.clientWidth)) / height };
      });
      expect(found).not.toBeNull();
      await canvas.evaluate((c, at) => {
        const scroller = c.parentElement!.parentElement!;
        scroller.scrollTo({ top: Math.max(0, c.offsetTop + at.y * c.clientHeight - 200), left: Math.max(0, c.offsetLeft + at.x * c.clientWidth - scroller.clientWidth / 2) });
      }, found!);
      const box = (await canvas.boundingBox())!;
      return [box.x + found!.x * box.width, box.y + found!.y * box.height] as const;
    };
    // (one click: a click again on it selected hides its popup)
    const open = async () => {
      const [x, y] = await indicator();
      await page.mouse.click(x, y);
      await expect(popup).toBeVisible({ timeout: 15_000 });
    };
    const eye = (key: string) => popup.locator(`[data-key="eye-${key}"]`);

    // The second system ("System 2": the app shows the system's index, the title frame's system the first), its three
    // parts: the flute shown (the system's only staff left), the piano and the violin hidden; nothing to reset
    await open();
    await expect(popup.locator('.ep-sub')).toHaveText(/2$/);
    await expect(popup.locator('.ep-tree > li')).toHaveCount(3);
    await expect(eye('part-0')).toHaveAttribute('aria-label', /, Visível$/);
    await expect(eye('part-1')).toHaveAttribute('aria-label', /, Ocultar$/);
    await expect(popup.locator('[data-key="reset"]')).toBeDisabled();
    await expect(popup.locator('[data-key="arrow-part-0"]')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/element-popup-staves-1600.png' });

    // The piano shown in that system: an override in each of its measures for its two staves, one undo step
    await eye('part-1').click();
    await expect(eye('part-1')).toHaveAttribute('aria-label', /, Visível$/);
    await expect.poll(async () => ((await mscx()).match(/<hideIfEmpty>/g) ?? []).length).toBeGreaterThan(0);
    await expect(undo).toHaveAttribute('title', /Piano/);
    await expect(undo).not.toHaveAttribute('title', /Change part visibility/);
    // Its staves, opened by its arrow; the lower one hidden again
    await popup.locator('[data-key="arrow-part-1"]').click();
    await expect(popup.locator('.ep-row-staff')).toHaveCount(2);
    await expect(popup.locator('[data-key="arrow-part-1"]')).toHaveAttribute('aria-expanded', 'true');
    await eye('staff-2').click();
    await expect(eye('staff-2')).toHaveAttribute('aria-label', /, Ocultar$/);
    await expect(popup.locator('.ep-row-staff')).toHaveCount(2);
    // (the screenshot once the page is drawn again)
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'test-results/element-popup-staves-changed-1600.png' });
    // Reset all: no override left; Ctrl+Z gives them back
    const overrides = ((await mscx()).match(/<hideIfEmpty>/g) ?? []).length;
    await popup.locator('[data-key="reset"]').click();
    await expect.poll(async () => ((await mscx()).match(/<hideIfEmpty>/g) ?? []).length).toBe(0);
    await expect(popup.locator('[data-key="reset"]')).toBeDisabled();
    await expect(undo).toHaveAttribute('title', /Redefinir a visibilidade de todos as pautas/);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => ((await mscx()).match(/<hideIfEmpty>/g) ?? []).length).toBe(overrides);
    // (the undo leaves no element but a note selected: the popup goes with its element)
    await expect(popup).toBeHidden();
    // F2 hides and shows it; Esc closes it
    await open();
    await expect(popup.locator('[data-key="reset"]')).toBeEnabled();
    await page.locator('#score').focus();
    await page.keyboard.press('F2');
    await expect(popup).toBeHidden();
    await page.keyboard.press('F2');
    await expect(popup).toBeVisible();
    await popup.locator('[data-key="eye-part-0"]').focus();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();

    // The other screens: the popup whole inside the window
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await page.locator('#score').focus();
      await page.keyboard.press('Escape');
      await open();
      const shown = (await popup.boundingBox())!;
      expect(shown.x).toBeGreaterThanOrEqual(0);
      expect(shown.x + shown.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/element-popup-staves-${width}.png` });
      await eye('part-0').focus();
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  // Item L10i12: the partial tie popup (a tie over a repeat's end: the next note or the repeat's start) and the sound
  // flag popup (MS Basic has no preset: the text that says so)
  test('The element popups: the partial tie and the sound flag', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    // The sound flag score is an .mscx: it opens alone, without asking for its folder (as on a phone, item L6e)
    await page.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
      delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/popups/tie.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const ties = async () => ((await mscx()).match(/<(Tie|PartialTie)\b/g) ?? []).sort();
    const popup = page.locator('.el-popup[data-type="tie"]');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const row = (n: number) => popup.locator('.ep-tie-row').nth(n);
    // The tie, by the keys (the score's first element, then the next ones: the tie after the second note)
    const open = async () => {
      await page.locator('#score').focus();
      // (Esc ends the tie's editing first, then unselects it)
      for (let i = 0; i < 3 && (await popup.isVisible()); i++) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
      await expect(popup).toBeHidden();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < 16 && !(await popup.isVisible()); i++) {
        await page.keyboard.press('Alt+ArrowRight');
        await page.waitForTimeout(150);
      }
      await expect(popup).toBeVisible({ timeout: 15_000 });
    };

    // Its two places, in the app's language: the next note (on) and the repeat's start (off)
    await open();
    await expect(popup.locator('.ep-tie-row')).toHaveCount(2);
    await expect(row(0)).toHaveText('Ligadura de prolongamento para próxima nota (m. 3)');
    await expect(row(0)).toHaveAttribute('aria-checked', 'true');
    await expect(row(1)).toHaveText('Ligadura de prolongamento para início da partitura (m. 1)');
    await expect(row(1)).toHaveAttribute('aria-checked', 'false');
    await page.screenshot({ path: 'test-results/element-popup-tie-1600.png' });
    expect(await ties()).toEqual(['<Tie']);
    // The repeat's start on: an incoming partial tie on the first note, one undo step with the app's name
    await row(1).click();
    await expect(row(1)).toHaveAttribute('aria-checked', 'true');
    await expect.poll(ties).toEqual(['<PartialTie', '<Tie']);
    await expect(undo).toHaveAttribute('title', /ligadura de prolongamento parcial/i);
    // The next note off, by the keyboard: the tie made an outgoing partial tie, the popup still shown for it
    await row(1).focus();
    await page.keyboard.press('ArrowUp');
    await expect(row(0)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(row(0)).toHaveAttribute('aria-checked', 'false');
    await expect(popup).toBeVisible();
    await expect.poll(ties).toEqual(['<PartialTie', '<PartialTie']);
    // Both off: the tie stays (translucent) while the popup is open, and goes when it closes (Esc), with the toggle
    // before in one undo step
    await row(1).click();
    await expect(row(1)).toHaveAttribute('aria-checked', 'false');
    await expect.poll(ties).toEqual(['<PartialTie']);
    await page.screenshot({ path: 'test-results/element-popup-tie-off-1600.png' });
    await row(1).focus();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect.poll(ties).toEqual([]);
    await expect(undo).toHaveAttribute('title', /ligadura de prolongamento parcial/i);
    await page.locator('#score').focus();
    // (one Ctrl+Z gives back the last toggle and the tie together: never a translucent tie)
    await page.keyboard.press('Control+z');
    await expect.poll(ties).toEqual(['<PartialTie', '<PartialTie']);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect.poll(ties).toEqual(['<Tie']);
    // F2 hides and shows it
    await open();
    await page.keyboard.press('F2');
    await expect(popup).toBeHidden();
    await page.keyboard.press('F2');
    await expect(popup).toBeVisible();
    await expect(page.locator('.el-popup')).toHaveCount(1);

    // The other screens: the popup whole inside the window
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await open();
      const shown = (await popup.boundingBox())!;
      expect(shown.x).toBeGreaterThanOrEqual(0);
      expect(shown.x + shown.width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/element-popup-tie-${width}.png` });
    }

    // The sound flag: a violin's staff text with a playing technique shows its icon on the canvas (the icon font downloaded
    // before the score opened); a click on it shows the popup: the track's sound, the menu off, and the text that says
    // MS Basic has no option
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.locator('#file').setInputFiles('tests/fixtures/playback/sound-flags.mscx');
    await expect(page.locator('[role="tab"][aria-selected="true"]:not(.prop-tab)')).toHaveText(/sound-flags/, { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(1, { timeout: 60_000 });
    {
      const resources = (await engineStats(page)).resources;
      expect(resources.filter((r) => r.name.includes('/res/fonts/musescoreicon/cut/MusescoreIcon.ttf')).map((r) => r.initiatorType)).toEqual(['fetch']);
    }
    const sound =page.locator('.el-popup[data-type="sound"]');
    // The first icon: its round ground (#CFD5DD at half, a cold grey), in the window
    const icon = async () => {
      const canvas = page.locator('canvas.page[data-index="0"]');
      await expect(canvas).toHaveAttribute('data-drawn', /.*/);
      const found = await canvas.evaluate((c: HTMLCanvasElement) => {
        const { data, width, height } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
        let sx = 0;
        let sy = 0;
        let n = 0;
        let first: [number, number] | null = null;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
            if (r > 215 && r < 240 && b - r >= 5 && g - r >= 2 && data[i + 3] > 200) {
              first ??= [x, y];
              if (Math.abs(x - first[0]) < 40 && Math.abs(y - first[1]) < 40) {
                sx += x;
                sy += y;
                n++;
              }
            }
          }
        }
        return n ? { x: sx / n / width, y: sy / n / height } : null;
      });
      expect(found).not.toBeNull();
      const box = (await canvas.boundingBox())!;
      return [box.x + found!.x * box.width, box.y + found!.y * box.height] as const;
    };
    const [x, y] = await icon();
    await page.mouse.click(x, y);
    await expect(sound).toBeVisible({ timeout: 15_000 });
    await expect(sound.locator('.ep-sound-title')).toHaveText(/^MS Basic: /);
    await expect(sound.locator('.ep-sound-none')).toHaveText('Opções de sound flags não estão disponíveis para esse som.');
    await expect(sound.locator('button')).toBeDisabled();
    await expect(sound).toHaveAttribute('aria-label', 'Configuração de sound flags');
    const shown = (await sound.boundingBox())!;
    // Above the icon, or below it where the window has no room above (the score here is near the top): never on it
    expect(shown.y + shown.height <= y || shown.y >= y).toBe(true);
    await page.screenshot({ path: 'test-results/element-popup-sound-1600.png' });
    await page.locator('#score').focus();
    await page.keyboard.press('F2');
    await expect(sound).toBeHidden();
    await page.keyboard.press('F2');
    await expect(sound).toBeVisible();
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });

  // Item L10e: Add > Text > Lyrics (Ctrl+L) and the lyric's keys (-, Space, Shift+- and Backspace at its start),
  // Tools > Copy lyrics to clipboard, and another program's text pasted into a lyric a syllable at a time, the rest left on
  // the clipboard. (That the .mscx of each step, and the clipboard after, are the real app's, tools/leve/check-chords.mjs
  // checks.)
  test('Lyrics: Ctrl+L, the syllables by the keys, Copy lyrics, and the paste a syllable at a time', async ({ page, context }) => {
    test.setTimeout(180_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    // (each lyric as "<text><syllabic>/<verse>", in the file's order)
    const lyrics = async () =>
      [...(await mscx()).matchAll(/<Lyrics>([\s\S]*?)<\/Lyrics>/g)].map(([, body]) => {
        const tag = (name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(body)?.[1] ?? '';
        return `${tag('text')}${tag('syllabic') ? ` ${tag('syllabic')}` : ''}${tag('no') ? `/${tag('no')}` : ''}`;
      });
    const input = page.locator('.text-edit-input');
    const frame = page.locator('.edit-text .text-frame');
    const toNote = (beat: number) =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        for (let i = 0; i < beat; i++) await page.keyboard.press('ArrowRight');
        await expect(page.locator('#status')).toContainText(new RegExp(`Nota;.*Compasso: 1; Batida: ${beat};`), { timeout: 2000 });
      }).toPass({ timeout: 15_000 });

    // Ctrl+L on the first note: "Hel", - to the next note, "lo", Space, "world"
    await toNote(1);
    await page.keyboard.press('Control+l');
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.type('Hel');
    await page.keyboard.press('-');
    await page.keyboard.type('lo');
    await page.keyboard.press('Space');
    await page.keyboard.type('world');
    await page.screenshot({ path: 'test-results/lyrics-1600.png' });
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    await expect.poll(lyrics).toEqual(['Hel begin', 'lo end', 'world']);
    // On the fourth note: "ab", Space to the next measure, "x", Backspace twice (the second at its start: back to "ab",
    // all of it selected, the empty one left going), "c", Shift+- and Esc (the next note's new lyric left empty goes, and
    // with it the melisma, as in the app: lyrics-steps.json's sixth step)
    await toNote(4);
    await page.keyboard.press('Control+l');
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.type('ab');
    await page.keyboard.press('Space');
    await page.keyboard.type('x');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('c');
    await page.keyboard.press('Shift+Minus');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    await expect.poll(lyrics).toEqual(['Hel begin', 'lo end', 'world', 'c']);

    // Tools > Copy lyrics to clipboard
    await page.getByRole('menuitem', { name: 'Ferramentas' }).click();
    await page.getByRole('menuitem', { name: /^Copiar letras para a área de transferência/ }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('Hello world c');

    // Another program's text pasted into a new lyric (the second verse of the first note): its first syllable, to the
    // next note; again, the next one; the rest is left on the clipboard
    await page.evaluate(() => navigator.clipboard.writeText('Twin-kle lit-tle star'));
    await toNote(1);
    await page.keyboard.press('Control+l');
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.press('Control+v');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('kle lit-tle star');
    await page.keyboard.press('Control+v');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('lit-tle star');
    await page.keyboard.press('Escape');
    await expect.poll(lyrics).toEqual(['Hel begin', 'Twin begin/1', 'lo end', 'kle end/1', 'world', 'c']);

    // The other screens: a lyric edited, its frame and the box typed in focused (a phone's keyboard)
    for (const [width, height] of [
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await toNote(3);
      await page.keyboard.press('Control+l');
      await expect(frame).toHaveCount(1);
      await expect(input).toBeFocused();
      await page.keyboard.type('la');
      await page.screenshot({ path: `test-results/lyrics-${width}.png` });
      await page.keyboard.press('Control+z');
      await expect(frame).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  // Item L10e2: the keys typed right after Ctrl+L, Ctrl+K or Add > Text > Fingering, before the engine answers (the page
  // does not know yet that the text is a lyric, a chord symbol or a fingering, and sends them as the text's keys): the
  // engine gives the text's shortcut keys to the shortcuts, in their order. All of them in one task of the page, so that
  // none can wait for the answer.
  test('The keys typed right after a text begins, before the engine answers', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const lyrics = async () =>
      [...(await mscx()).matchAll(/<Lyrics>([\s\S]*?)<\/Lyrics>/g)].map(([, body]) => {
        const tag = (name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(body)?.[1] ?? '';
        return `${tag('text')}${tag('syllabic') ? ` ${tag('syllabic')}` : ''}${tag('no') ? `/${tag('no')}` : ''}`;
      });
    const frame = page.locator('.edit-text .text-frame');
    const toNote = (beat: number) =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        for (let i = 0; i < beat; i++) await page.keyboard.press('ArrowRight');
        await expect(page.locator('#status')).toContainText(new RegExp(`Nota;.*Compasso: 1; Batida: ${beat};`), { timeout: 2000 });
      }).toPass({ timeout: 15_000 });
    // The shortcut (on the score) or the menu item (clicked), then the keys on the box typed in, all at once: each key a
    // character, or [key, code, Shift]
    type Key = string | [string, string, boolean?];
    const typeAhead = (start: { shortcut?: string; menuItem?: string }, keys: Key[]) =>
      page.evaluate(
        ({ start, keys }) => {
          const press = (target: Element, key: string, code: string, init: KeyboardEventInit = {}) =>
            target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init }));
          if (start.shortcut) press(document.querySelector('#score')!, start.shortcut, `Key${start.shortcut.toUpperCase()}`, { ctrlKey: true });
          else [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent!.trim().startsWith(start.menuItem!))!.click();
          const input = document.querySelector('.text-edit-input')!;
          if (document.activeElement !== input) throw new Error('the box typed in has no focus');
          for (const key of keys) {
            if (typeof key === 'string') press(input, key, key === ' ' ? 'Space' : `Key${key.toUpperCase()}`);
            else press(input, key[0], key[1], { shiftKey: !!key[2] });
          }
        },
        { start, keys },
      );
    const ESC: Key = ['Escape', 'Escape'];

    // Lyrics: "Hel", - to the next note, "lo", Space, "world" (lyrics-steps.json's first step)
    await toNote(1);
    await typeAhead({ shortcut: 'l' }, [...'Hel', ['-', 'Minus'], ...'lo', ' ', ...'world', ESC]);
    await expect(frame).toHaveCount(0);
    await expect.poll(lyrics).toEqual(['Hel begin', 'lo end', 'world']);
    // "ab" and Shift+- on the fourth note (the next note's empty lyric goes with the editing, and the melisma with it)
    await toNote(4);
    await typeAhead({ shortcut: 'l' }, [...'ab', ['_', 'Minus', true], ESC]);
    await expect(frame).toHaveCount(0);
    await expect.poll(lyrics).toEqual(['Hel begin', 'lo end', 'world', 'ab']);
    // On the first note again, the second verse: "two", Enter for a third, "three", Up and Down between them
    await toNote(1);
    await typeAhead({ shortcut: 'l' }, [...'two', ['Enter', 'Enter'], ...'three', ['ArrowUp', 'ArrowUp'], ['ArrowDown', 'ArrowDown'], ESC]);
    await expect(frame).toHaveCount(0);
    await expect.poll(lyrics).toEqual(['Hel begin', 'two/1', 'three/2', 'lo end', 'world', 'ab']);

    // Chord symbols (Ctrl+K): "C", Space to the next note, "G": two of them, and no space in either
    const harmonies = async () => [...(await mscx()).matchAll(/<Harmony>[\s\S]*?<\/Harmony>/g)].length;
    const before = await harmonies();
    await toNote(1);
    await typeAhead({ shortcut: 'k' }, ['C', ' ', 'G', ESC]);
    await expect(frame).toHaveCount(0);
    await expect.poll(harmonies).toBe(before + 2);

    // Fingerings (Add > Text > Fingering): "1", Space to the next note, "2"
    await toNote(2);
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Texto$/ }).hover();
    await expect(page.getByRole('menuitem', { name: /^Digitação/ })).toBeVisible();
    await typeAhead({ menuItem: 'Digitação' }, ['1', ' ', '2', ESC]);
    await expect(frame).toHaveCount(0);
    await expect
      .poll(async () => [...(await mscx()).matchAll(/<Fingering>[\s\S]*?<text>([^<]*)<\/text>/g)].map((m) => m[1]))
      .toEqual(['1', '2']);
    expect(errors).toEqual([]);
  });

  // Item L10i: the score's context menu, by Shift+F10, by the right button and by a finger held (that what select similar
  // and the right button select is the real app's, tools/leve/check-chords.mjs checks: similar-steps.json)
  test('The context menu: Shift+F10, the right button, a finger held; Select > Similar', async ({ page, browser }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const hidden = async () => {
      const { files } = await dumpOf(page);
      const mscx = Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
      return (mscx.match(/<visible>0<\/visible>/g) ?? []).length;
    };
    const toNote = (beat: number) =>
      expect(async () => {
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        for (let i = 0; i < beat; i++) await page.keyboard.press('ArrowRight');
        await expect(page.locator('#status')).toContainText(new RegExp(`Nota;.*Compasso: 1; Batida: ${beat};`), { timeout: 2000 });
      }).toPass({ timeout: 15_000 });
    const menu = page.getByRole('menu', { name: 'Menu de contexto' });
    const item = (name: string | RegExp) => menu.getByRole('menuitem', { name });
    const inside = async (width: number, height: number) => {
      const box = (await page.locator('.pop[aria-label="Menu de contexto"]').boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    };

    // A note, Shift+F10: the element's items, the first one focused; Select > Similar, then V hides every note
    await toNote(1);
    await page.keyboard.press('Shift+F10');
    await expect(menu).toBeVisible();
    for (const name of ['Recortar', 'Copiar', 'Colar', 'Trocar com a área de transferência', 'Deletar', 'Selecionar', 'Editar elemento', 'Estilo'])
      await expect(item(new RegExp(`^${name}`))).toBeVisible();
    await expect(item(/^Recortar/)).toBeFocused();
    await inside(1600, 1000);
    await item(/^Selecionar/).click();
    const select = page.getByRole('menu', { name: 'Selecionar' });
    await expect(select.getByRole('menuitem', { name: /^Semelhante nesta pauta/ })).toBeVisible();
    // ("More…", the selection dialogs, item L10i5)
    await expect(select.getByRole('menuitem', { name: /^Mais/ })).not.toHaveAttribute('aria-disabled', 'true');
    await select.getByRole('menuitem', { name: /^Semelhante$/ }).click();
    await expect(menu).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('v');
    await expect.poll(hidden).toBeGreaterThan(100);
    await page.keyboard.press('Control+z');
    await expect.poll(hidden).toBe(0);

    // The menu's place from the keyboard is the element's: there, the right button chooses the second note alone
    await toNote(2);
    await page.keyboard.press('Shift+F10');
    await expect(menu).toBeVisible();
    const at = await page.locator('.ctx-anchor').evaluate((anchor) => [parseFloat(anchor.style.left), parseFloat(anchor.style.top)]);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await toNote(1);
    await page.mouse.click(at[0], at[1], { button: 'right' });
    await expect(menu).toBeVisible();
    await expect(page.locator('#status')).toContainText(/Nota;.*Compasso: 1; Batida: 2;/);
    await expect(item(/^Editar elemento/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // Nothing selected, the right button on the page's margin: the page's items (item L10k: Page settings works)
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#status')).not.toContainText('Nota;');
    const sheet = (await page.locator('canvas.page').first().boundingBox())!;
    await page.mouse.click(sheet.x + 12, sheet.y + 12, { button: 'right' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveCount(3);
    await item(/^Definições da página/).click();
    await expect(page.getByRole('dialog', { name: 'Configurações de página' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.click(sheet.x + 12, sheet.y + 12, { button: 'right' });
    await item(/^Estilo/).click();
    await expect(page.getByRole('dialog', { name: 'Estilo' })).toBeVisible();
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);

    // A tablet and a phone: the menu inside the window; on the phone, a finger held on a note opens it there
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
      await expect(touch.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      const tmenu = touch.getByRole('menu', { name: 'Menu de contexto' });
      await expect(async () => {
        await touch.locator('#score').focus();
        await touch.keyboard.press('Control+Home');
        await touch.keyboard.press('ArrowRight');
        await expect(touch.locator('#status')).toContainText(/Nota;.*Batida: 1;/, { timeout: 2000 });
      }).toPass({ timeout: 15_000 });
      await touch.keyboard.press('Shift+F10');
      await expect(tmenu).toBeVisible();
      const box = (await touch.locator('.pop[aria-label="Menu de contexto"]').boundingBox())!;
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height).toBe(true);
      const [x, y] = await touch.locator('.ctx-anchor').evaluate((anchor) => [Math.round(parseFloat(anchor.style.left)), Math.round(parseFloat(anchor.style.top))]);
      await touch.keyboard.press('Escape');
      await expect(tmenu).toBeHidden();
      const cdp = await context.newCDPSession(touch);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await touch.waitForTimeout(800);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(tmenu).toBeVisible();
      await expect(tmenu.getByRole('menuitem', { name: /^Recortar/ })).toBeVisible();
      await context.close();
    }
  });

  // Item L10i2: Edit > Find / Go to (Ctrl+F), the band under the score, which searches at each key (that what it selects
  // is the real app's, on the staff of the selection before, tools/leve/check-chords.mjs checks: find-steps.json)
  test('Find / Go to: Ctrl+F, a measure, a range, Enter and Esc', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const status = page.locator('#status');
    const bar = page.getByRole('search', { name: 'Encontrar / Ir para' });
    const box = bar.getByRole('textbox', { name: 'Encontrar / Ir para:' });

    // The menu item is on; Ctrl+F opens the band with the keyboard in its box, and each key searches
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page.getByRole('menuitem', { name: /^Encontrar \/ Ir para/ })).not.toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+f');
    await expect(bar).toBeVisible();
    await expect(box).toBeFocused();
    await page.keyboard.type('5');
    await expect(status).toHaveText(/^Seleção de tessitura; Compasso inicial: 5; Batida inicial: 1; Compasso final: 5;/);
    await page.keyboard.type('-7');
    await expect(status).toHaveText(/^Seleção de tessitura; Compasso inicial: 5; Batida inicial: 1; Compasso final: 7;/);
    // Enter closes it, and the keyboard is the score's again
    await page.keyboard.press('Enter');
    await expect(bar).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    // The text stays, all selected; a text that finds nothing leaves nothing selected; Esc closes it
    await page.keyboard.press('Control+f');
    await expect(box).toHaveValue('5-7');
    expect(await box.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([0, 3]);
    await page.keyboard.type('99');
    await expect(status).not.toContainText('Compasso inicial');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('12');
    await expect(status).toHaveText(/^Seleção de tessitura; Compasso inicial: 12;/);
    await page.keyboard.press('Escape');
    await expect(bar).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    await expect(status).toHaveText(/^Seleção de tessitura; Compasso inicial: 12;/);

    // The band in the window, its box no wider than the desktop's, on a computer, a tablet and a phone
    await page.keyboard.press('Control+f');
    const fits = async (where: Page, width: number) => {
      const band = (await where.locator('.find').boundingBox())!;
      const input = (await where.locator('.find-box').boundingBox())!;
      const close = (await where.locator('.find .b.ic').boundingBox())!;
      expect(band.x).toBeGreaterThanOrEqual(0);
      expect(band.x + band.width).toBeLessThanOrEqual(width);
      expect(input.width).toBeLessThanOrEqual(500);
      expect(input.width).toBeGreaterThan(120);
      expect(close.x + close.width).toBeLessThanOrEqual(width);
    };
    await fits(page, 1600);
    await page.locator('.find .b.ic').click();
    await expect(bar).toBeHidden();
    expect(errors).toEqual([]);
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
      await expect(touch.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      await touch.locator('#score').focus();
      await touch.keyboard.press('Control+f');
      // (typed right away, while the band comes the first time: the box's, not the score's)
      await touch.keyboard.type('3');
      await expect(touch.getByRole('search', { name: 'Encontrar / Ir para' })).toBeVisible();
      await expect(touch.getByRole('textbox', { name: 'Encontrar / Ir para:' })).toHaveValue('3');
      await expect(touch.locator('#status')).toHaveText(/Compasso inicial: 3;/);
      await fits(touch, width);
      await context.close();
    }
  });

  // Item L10i3: the History panel (View > History, Edit > History): the undo stack's states, a row clicked or chosen by
  // the keyboard undoing or redoing to it, a change made after an undo dropping the rows after it, and Undo followed
  // (that the score after each row is the real app's, and its list too, tools/leve/check-chords.mjs checks:
  // history-steps.json)
  test('History panel: the changes listed, a row clicked or chosen by the keyboard, and a change after it', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const panel = page.locator('#panel');
    const rows = page.locator('.hi-row');
    const current = page.locator('.hi-row[aria-current="step"]');
    const tab = page.getByRole('tab').first();
    const find = async (text: string) => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+f');
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
      await expect(page.locator('#status')).toHaveText(new RegExp(`Compasso inicial: ${text};`));
    };

    // Edit > History opens the panel: "File opened", with the tick
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitemcheckbox', { name: /^Histórico/ }).click();
    await expect(panel).toHaveAttribute('aria-label', 'Histórico');
    await expect(page.locator('#panel-title')).toHaveText('Histórico');
    await expect(rows).toHaveText(['Arquivo aberto']);
    await expect(current).toHaveText('Arquivo aberto');
    await expect(page.locator('#rail [data-panel="history"]')).toHaveAttribute('aria-expanded', 'true');

    // Each change adds its row, the tick on it
    await find('2');
    await page.keyboard.press('v');
    await expect(rows).toHaveText(['Arquivo aberto', 'Alternar visibilidade']);
    await find('4');
    await page.keyboard.press('v');
    await expect(rows).toHaveText(['Arquivo aberto', 'Alternar visibilidade', 'Alternar visibilidade']);
    await expect(current).toHaveText('Alternar visibilidade');
    await expect(rows.nth(2)).toHaveAttribute('aria-current', 'step');

    // A row clicked undoes to it; the rows after it can be redone (in italics)
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
    await expect(rows.nth(2)).toHaveClass(/redo/);
    await expect(rows.nth(2)).toHaveCSS('font-style', 'italic');
    await expect(page.locator('[data-a="action://notation/redo"]').first()).toHaveAttribute('aria-disabled', 'false');
    await expect(tab).toHaveText(/^\*/);
    // The keyboard: the arrows move in the list, Enter and Space choose; back at "File opened" the score is as opened
    await expect(rows.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(rows.nth(0)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rows.nth(0)).toHaveAttribute('aria-current', 'step');
    await expect(tab).not.toHaveText(/^\*/);
    await page.keyboard.press('End');
    await expect(rows.nth(2)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(rows.nth(2)).toHaveAttribute('aria-current', 'step');
    await expect(tab).toHaveText(/^\*/);

    // A change after an undo drops the rows that could be redone; Undo moves the tick
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
    await find('6');
    await page.keyboard.press('v');
    await expect(rows).toHaveText(['Arquivo aberto', 'Alternar visibilidade', 'Alternar visibilidade']);
    await expect(rows.nth(2)).toHaveAttribute('aria-current', 'step');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
    expect(errors).toEqual([]);

    // On a tablet (its rail button) and a phone (the rail's "More"), the rows inside the window
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
      await expect(touch.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      if (width > 600) await touch.locator('#rail [data-panel="history"]').click();
      else {
        await touch.locator('#rail-more').click();
        await touch.getByRole('menuitemcheckbox', { name: 'Histórico' }).click();
      }
      await expect(touch.locator('#panel-title')).toHaveText('Histórico');
      const row = touch.locator('.hi-row').first();
      await expect(row).toHaveText('Arquivo aberto');
      const box = (await row.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.height).toBeGreaterThanOrEqual(32);
      await context.close();
    }
  });

  // Item L10i4: the Selection filter panel (View > Selection filter): the voices, the chords' notes for a range with chords
  // of several notes, the kinds of element under "All", Clear all and Select all, and an action on the range leaving out
  // what it takes out. (That the score after each button and action is the real app's, and the panel too,
  // tools/leve/check-chords.mjs checks: filter-steps.json)
  test('Selection filter panel: voices, chords and elements, and what a range then leaves out', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    const panel = page.locator('#panel');
    const sf = page.locator('.sf');
    const voice = (n: number) => sf.getByRole('button', { name: `Voz ${n}` });
    const kind = (name: string) => sf.getByRole('checkbox', { name, exact: true });
    const clearAll = sf.getByRole('button', { name: 'Limpar tudo' });
    const selectAll = sf.getByRole('button', { name: 'Selecionar tudo' });

    // A score opened, the panel from its rail button: everything on; Select all disabled, the chords' section hidden
    // without a range of chords
    await page.locator('#file').setInputFiles('tests/fixtures/chords/e01.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await page.locator('#rail [data-panel="selection"]').click();
    await expect(panel).toHaveAttribute('aria-label', 'Filtro de seleção');
    await expect(page.locator('#rail [data-panel="selection"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(voice(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(kind('Todos')).toBeChecked();
    await expect(selectAll).toBeDisabled();
    await expect(clearAll).toBeEnabled();
    await expect(sf.getByRole('heading', { name: 'Acordes' })).toBeHidden();
    await expect(sf.getByRole('heading', { name: 'Elementos de notação' })).toBeVisible();

    // Bars 5-6 (chords of two and three notes): the chords' rows from the top note, those under the largest chord's top
    await page.locator('#score').focus();
    await page.keyboard.press('Control+f');
    await page.keyboard.type('5-6');
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).toHaveText(/Compasso inicial: 5;/);
    await expect(sf.getByRole('heading', { name: 'Acordes' })).toBeVisible();
    await expect(sf.locator('.sf-chords .sf-toggle:visible')).toHaveText(['Nota superior', 'Segunda nota', 'Nota inferior']);
    await expect(sf.getByRole('switch', { name: 'Incluir notas únicas' })).toBeChecked();

    // Voice 1 off and on; Top note off enables Select all
    await voice(1).click();
    await expect(voice(1)).toHaveAttribute('aria-pressed', 'false');
    await voice(1).click();
    await expect(voice(1)).toHaveAttribute('aria-pressed', 'true');
    const top = sf.getByRole('button', { name: 'Nota superior' });
    await top.click();
    await expect(top).toHaveAttribute('aria-pressed', 'false');
    await expect(selectAll).toBeEnabled();

    // Two kinds off: "All" mixed; Clear all turns every kind off (and disables itself, the keyboard going to Select all)
    await kind('Cifras').click();
    await expect(kind('Cifras')).not.toBeChecked();
    await expect.poll(() => kind('Todos').evaluate((input: HTMLInputElement) => input.indeterminate)).toBe(true);
    await clearAll.focus();
    await page.keyboard.press('Enter');
    await expect(kind('Dinâmicas')).not.toBeChecked();
    await expect(kind('Todos')).not.toBeChecked();
    await expect(sf.getByRole('switch', { name: 'Incluir notas únicas' })).not.toBeChecked();
    await expect(clearAll).toBeDisabled();
    await expect(selectAll).toBeFocused();
    await expect(voice(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Enter');
    await expect(kind('Todos')).toBeChecked();
    await expect(top).toHaveAttribute('aria-pressed', 'true');
    await expect(selectAll).toBeDisabled();
    await expect(clearAll).toBeFocused();

    // Top note off, then Delete: bar 6 keeps its chords' top notes, single notes now, so bars 5-6 found again have no
    // chord of several notes (the chords' section hidden); the filter is the score's, Top note still off
    await top.click();
    await expect(top).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#score').focus();
    await page.keyboard.press('Delete');
    await expect(page.getByRole('tab').first()).toHaveText(/^\*/);
    await page.keyboard.press('Control+f');
    await page.keyboard.type('5-6');
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).toHaveText(/Compasso inicial: 5;/);
    await expect(sf.getByRole('heading', { name: 'Acordes' })).toBeHidden();
    await expect(selectAll).toBeEnabled();
    expect(errors).toEqual([]);

    // On a tablet (its rail button) and a phone (the rail's "More"), the panel inside the window, Select all in reach
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/chords/e01.mscz');
      await expect(touch.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      if (width > 600) await touch.locator('#rail [data-panel="selection"]').click();
      else {
        await touch.locator('#rail-more').click();
        await touch.getByRole('menuitemcheckbox', { name: 'Filtro de seleção' }).click();
      }
      await expect(touch.locator('#panel-title')).toHaveText('Filtro de seleção');
      for (const target of [touch.locator('.sf').getByRole('button', { name: 'Voz 4' }), touch.locator('.sf').getByRole('button', { name: 'Limpar tudo' })]) {
        await expect(target).toBeVisible();
        const box = (await target.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        expect(box.height).toBeGreaterThanOrEqual(32);
      }
      await context.close();
    }
  });

  // Item L10i5: Select > More…, the dialogs of a note (Select notes) and of another element (Select), from the context
  // menu; OK selects, Esc leaves the selection. (That what they select is the real app's, and what they show,
  // tools/leve/check-chords.mjs checks: more-steps.json)
  test('Select > More…: the notes dialog and the elements dialog', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/c18.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const status = page.locator('#status');
    const menu = page.getByRole('menu', { name: 'Menu de contexto' });
    const more = async () => {
      await page.keyboard.press('Shift+F10');
      await expect(menu).toBeVisible();
      await menu.getByRole('menuitem', { name: /^Selecionar/ }).click();
      await page.getByRole('menu', { name: 'Selecionar' }).getByRole('menuitem', { name: /^Mais/ }).click();
    };
    await expect(async () => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await expect(status).toContainText(/Nota;.*Compasso: 1; Batida: 1;/, { timeout: 2000 });
    }).toPass({ timeout: 15_000 });

    // A note: Select notes, with what the note is; In selection off and disabled for one note; Esc changes nothing
    await more();
    const notes = page.getByRole('dialog', { name: 'Selecionar notas' });
    await expect(notes).toBeVisible();
    const pitch = notes.getByRole('checkbox', { name: 'Mesma altura: C5' });
    await expect(pitch).toBeVisible();
    await expect(notes.getByRole('checkbox', { name: /^Mesma cabeça de nota: / })).toBeFocused();
    await expect(notes.getByRole('checkbox', { name: /^Mesmo tipo de nota: \S+ nota$/ })).toBeVisible();
    await expect(notes.getByRole('checkbox', { name: 'Na seleção' })).toBeDisabled();
    await expect(notes.getByRole('checkbox', { name: 'Na seleção' })).not.toBeChecked();
    await expect(notes.getByRole('radio', { name: 'Substituir seleção' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(notes).toBeHidden();
    await expect(status).toContainText(/Nota;.*Compasso: 1; Batida: 1;/);
    // Same pitch, OK: every C5 selected (a list), the keyboard back on the score
    await more();
    await pitch.check();
    await notes.getByRole('button', { name: 'OK' }).click();
    await expect(notes).toBeHidden();
    await expect(status).toHaveText(/^Seleção de lista/);
    await expect(page.locator('#score')).toBeFocused();

    // A rest (bar 4): Select, its type over a rule, Same duration enabled; Same staff and Add to selection by the keyboard
    await expect(async () => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowRight');
      await expect(status).toContainText(/Pausa;.*Compasso: 4;/, { timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    await more();
    const elements = page.getByRole('dialog', { name: 'Selecionar', exact: true });
    await expect(elements).toBeVisible();
    await expect(elements.locator('.sd-type')).toHaveText(/Tipo de elemento:\s*Pausa/);
    await expect(elements.getByRole('checkbox', { name: /^Mesmo subtipo/ })).toBeDisabled();
    await expect(elements.getByRole('checkbox', { name: 'Mesma duração' })).toBeEnabled();
    await elements.getByRole('checkbox', { name: 'Mesma pauta' }).check();
    await elements.getByRole('radio', { name: 'Adicionar à seleção' }).check();
    await page.keyboard.press('Enter');
    await expect(elements).toBeHidden();
    await expect(status).toHaveText(/^Seleção de lista/);
    expect(errors).toEqual([]);

    // On a tablet and a phone: the dialog inside the window, its boxes and OK in reach
    for (const [width, height] of [[820, 1180], [390, 844]]) {
      const context = await browser.newContext({ locale: 'pt-BR', viewport: { width, height }, hasTouch: true });
      const touch = await context.newPage();
      await start(touch);
      await touch.locator('#file').setInputFiles('tests/fixtures/chords/c18.mscz');
      await expect(touch.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      await expect(async () => {
        await touch.locator('#score').focus();
        await touch.keyboard.press('Control+Home');
        await touch.keyboard.press('ArrowRight');
        await expect(touch.locator('#status')).toContainText(/Nota;.*Batida: 1;/, { timeout: 2000 });
      }).toPass({ timeout: 15_000 });
      await touch.keyboard.press('Shift+F10');
      await touch.getByRole('menu', { name: 'Menu de contexto' }).getByRole('menuitem', { name: /^Selecionar/ }).click();
      await touch.getByRole('menu', { name: 'Selecionar' }).getByRole('menuitem', { name: /^Mais/ }).click();
      const dialog = touch.getByRole('dialog', { name: 'Selecionar notas' });
      await expect(dialog).toBeVisible();
      for (const target of [dialog.getByRole('checkbox', { name: /^Mesma cabeça de nota/ }), dialog.getByRole('button', { name: 'OK' })]) {
        await target.scrollIntoViewIfNeeded();
        const box = (await target.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
      }
      const row = (await dialog.locator('label.dlg-check').first().boundingBox())!;
      expect(row.height).toBeGreaterThanOrEqual(32);
      await context.close();
    }
  });

  // Item L10i6: the view's keys (PgDown, PgUp, End and Home), Shift+L (get-location), and the context menu's Customize
  // kit and Select instrument. (That the navigation keys select what the real app's do, tools/leve/check-chords.mjs
  // checks: nav-steps.json)
  test('Navigation keys: the view keys, Shift+L, and Customize kit and Select instrument in the context menu', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/c18.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const status = page.locator('#status');
    const desk = page.locator('#score');
    const scroll = () => desk.evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop, height: el.clientHeight, max: el.scrollHeight - el.clientHeight }));
    await page.locator('#zoom-level').fill('300%');
    await page.locator('#zoom-level').press('Enter');
    await desk.focus();
    await page.keyboard.press('Home');
    await expect.poll(scroll).toMatchObject({ left: 0, top: 0 });
    // PgDown: 80% of the view down; PgUp back up
    await page.keyboard.press('PageDown');
    const { height } = await scroll();
    await expect.poll(async () => Math.round((await scroll()).top)).toBe(Math.round(height * 0.8));
    await page.keyboard.press('PageUp');
    await expect.poll(async () => (await scroll()).top).toBe(0);
    // End: the last measure's bottom in the view; Home: the start again
    await page.keyboard.press('End');
    await expect.poll(async () => (await scroll()).top).toBeGreaterThan(height);
    await page.keyboard.press('Home');
    await expect.poll(scroll).toMatchObject({ left: 0, top: 0 });
    await page.locator('#zoom-level').fill('100%');
    await page.locator('#zoom-level').press('Enter');

    // Shift+L after Esc: the note chosen before is chosen again
    await expect(async () => {
      await desk.focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await expect(status).toContainText(/Nota;.*Compasso: 1; Batida: 1;/, { timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(status).not.toContainText(/Nota;/);
    await page.keyboard.press('Shift+L');
    await expect(status).toContainText(/Nota;.*Compasso: 1; Batida: 1;/);

    // Select instrument on an instrument change (Add > Text > Instrument change): the Instruments dialog with one
    // instrument, and the change gets it ("Substituir instrumento")
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Texto$/ }).hover();
    await page.getByRole('menuitem', { name: /^Mudança de instrumento/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Selecionar instrumento' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('listbox', { name: 'Instrumentos' }).locator('.inst-row').first().click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    // (the change added is not selected: Alt+Right from the note to it, the next element of its segment)
    await desk.focus();
    for (let i = 0; i < 8 && !/^Mudança de instrumento/.test((await status.textContent()) ?? ''); i++) {
      await page.keyboard.press('Alt+ArrowRight');
      await page.waitForTimeout(150);
    }
    await expect(status).toContainText(/^Mudança de instrumento/);
    await page.keyboard.press('Shift+F10');
    const menu = page.getByRole('menu', { name: 'Menu de contexto' });
    await expect(menu).toBeVisible();
    await menu.getByRole('menuitem', { name: /^Selecionar instrumento/ }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('listbox', { name: 'Instrumentos' }).locator('.inst-row').nth(1).click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(undo).toHaveAttribute('title', /Substituir instrumento/);

    // Customize kit on a measure of a drumset's staff (the right button in the measure selected)
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/drum-base.mscz');
    await expect(page.getByRole('tab', { name: /drum-base/ })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    // (a click on the second measure's staff, off its rest, selects the measure)
    const sheet = (await page.locator('canvas.page').first().boundingBox())!;
    await page.mouse.click(sheet.x + 245, sheet.y + 185);
    await expect(page.locator('.sel-range').first()).toBeVisible();
    const range = (await page.locator('.sel-range').first().boundingBox())!;
    await page.mouse.click(range.x + range.width - 10, range.y + range.height / 2, { button: 'right' });
    await expect(menu).toBeVisible();
    await menu.getByRole('menuitem', { name: /^Customizar kit/ }).click();
    const kit = page.locator('#kit-dlg');
    await expect(kit.locator('h2')).toHaveText('Customizar kit');
    await expect(kit.locator('tbody tr')).toHaveCount(128);
    await page.keyboard.press('Escape');
    await expect(kit).toBeHidden();
    expect(errors).toEqual([]);
  });

  // Item L10i9: Customize kit takes the instrument of the staff the right click hit (CustomizeKitDialog::
  // initDrumsetAndKey's hit context), not the note input's: in guitar-drums.mscz (an acoustic guitar over a drum kit) a
  // range on both staves keeps the note input on the guitar, and the drum kit's measure right-clicked opens the drum
  // kit's drumset; a change goes to it ("Editar bateria").
  test('Customize kit: the drumset of the staff right-clicked in a range on more staves', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    await openShort(page, 'tests/fixtures/staff-type/guitar-drums.mscz');
    const desk = page.locator('#score');
    await desk.focus();
    await page.keyboard.press('Control+a');
    await expect(page.locator('.sel-range').first()).toBeVisible();
    // (the right end of the range's first system, in the lower staff: the drum kit's last measure there, after its note)
    const range = (await page.locator('.sel-range').first().boundingBox())!;
    const status = page.locator('#status');
    const before = await status.textContent();
    await page.mouse.click(range.x + range.width - 8, range.y + range.height * 0.8, { button: 'right' });
    const menu = page.getByRole('menu', { name: 'Menu de contexto' });
    await expect(menu).toBeVisible();
    // (the range on both staves stays selected: the note input is still on the guitar)
    await expect(status).toHaveText(before!);
    expect(await page.locator('.sel-range').first().boundingBox()).toEqual(range);
    await menu.getByRole('menuitem', { name: /^Customizar kit/ }).click();
    const kit = page.locator('#kit-dlg');
    await expect(kit.locator('h2')).toHaveText('Customizar kit');
    await expect(kit.locator('tbody tr')).toHaveCount(128);
    await kit.locator('tr[data-pitch="38"]').click();
    await expect(kit.locator('#kit-name')).toHaveValue('Caixa Acústica');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await kit.locator('#kit-stem').selectOption({ label: 'Embaixo' });
    await expect(undo).toHaveAttribute('title', /Editar bateria/);
    await kit.getByRole('button', { name: 'OK' }).click();
    await expect(kit).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  // Item L10f: the chord symbols typed, the next one by Space, ";" and Ctrl+Right (and a phone keyboard's space); the
  // Properties panel's Chord symbol section, with its button for the fretboard diagram; and Tools > Realize chord symbols.
  // (That the .mscx of each step is the real app's, tools/leve/check-chords.mjs checks.)
  test('Chord symbols: typed one after the other, their properties and their notes', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
    };
    const names = async () => [...(await mscx()).matchAll(/<Harmony>[\s\S]*?<name>([^<]*)<\/name>/g)].map((m) => m[1]);
    const input = page.locator('.text-edit-input');
    const frame = page.locator('.edit-text .text-frame');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+k');
    await expect(frame).toHaveCount(1);
    await expect(input).toBeFocused();
    await page.keyboard.type('Cm7');
    await page.keyboard.press('Space');
    await page.keyboard.type('Am');
    await page.keyboard.press(';');
    await page.keyboard.type('F');
    // (a phone's keyboard gives its space without a key)
    await input.evaluate((el) => el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true, bubbles: true })));
    await page.keyboard.type('G');
    await page.keyboard.press('Control+ArrowRight');
    await page.keyboard.type('E');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    expect(await names()).toEqual(['m7', 'm']);
    expect((await mscx()).match(/<Harmony>/g)).toHaveLength(5);
    await page.keyboard.press('Control+z');
    expect((await mscx()).match(/<Harmony>/g)).toHaveLength(4);
    await page.keyboard.press('Control+y');

    // The Properties of the last one, selected by a click on its place
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+k');
    await expect(frame).toHaveCount(1);
    await page.keyboard.type('D7');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    await page.keyboard.press('F8');
    const section = page.locator('.prop [data-sign="harmony"]');
    await expect(section).toBeVisible();
    await expect(section.locator('h3')).toHaveText('Cifra');
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/chord-symbol-${size.width}.png` });
      const wide = await section.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(wide, `${size.width}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await section.locator('select[data-prop="harmony/harmonyVoicing"]').selectOption('3');
    await expect.poll(mscx).toContain('<harmonyVoicing>3</harmonyVoicing>');
    await section.locator('[data-do="add-fretboard-diagram"]').click();
    await expect.poll(mscx).toContain('<FretDiagram>');
    await page.locator('.undo [data-a="action://notation/undo"]').click();
    await expect.poll(mscx).not.toContain('<FretDiagram>');

    // Tools > Realize chord symbols
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+k');
    await expect(frame).toHaveCount(1);
    await page.keyboard.type('Gmaj7');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    const notes = (await mscx()).match(/<Note>/g)!.length;
    await page.getByRole('menuitem', { name: 'Ferramentas' }).click();
    await page.getByRole('menuitem', { name: /^Converter cifras/ }).click();
    const dialog = page.locator('#realize-dlg');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.pd-chords')).toHaveText('Gmaj7');
    await expect(dialog.locator('select').first()).toBeDisabled();
    await dialog.locator('button[aria-expanded]').click();
    await expect(dialog.locator('table tbody tr')).toHaveCount(1);
    await dialog.locator('input[type="checkbox"]').check();
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.screenshot({ path: `test-results/realize-${size.width}.png` });
      const wide = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(wide, `${size.width}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await dialog.locator('select').nth(1).selectOption('6');
    await dialog.locator('#realize-ok').click();
    await expect.poll(async () => (await mscx()).match(/<Note>/g)!.length).toBeGreaterThan(notes);
    expect(errors).toEqual([]);
  });

  // Item L10f2: the Properties panel's Fretboard diagram section: the diagram clicked (a dot, a kind of mark, a barre),
  // reached with the arrows and pressed with Enter, its fingers, the Settings tab and Clear; on the three screens, with
  // nothing cut off. (That the .mscx of each click is the real app's, tools/leve/check-chords.mjs checks.)
  test('The fretboard diagram in the Properties: its dots, marks, barre, fingers and settings', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/chords/base.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    const diagram = async () => {
      const { files } = await dumpOf(page);
      const mscx = files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
      return /<FretDiagram>[\s\S]*?<\/FretDiagram>/.exec(mscx)?.[0] ?? '';
    };
    const frame = page.locator('.edit-text .text-frame');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+k');
    await expect(frame).toHaveCount(1);
    await page.keyboard.type('C');
    await page.keyboard.press('Escape');
    await expect(frame).toHaveCount(0);
    await page.keyboard.press('F8');
    await page.locator('.prop [data-sign="harmony"] [data-do="add-fretboard-diagram"]').click();
    const section = page.locator('.prop [data-sign="fret"]');
    await expect(section).toBeVisible();
    const canvas = section.locator('svg.prop-fret');
    await expect(canvas).toBeVisible();
    await expect.poll(diagram).toContain('<FretDiagram>');
    // (a string, from 0 on the left, and a fret, 0 above the first: fretCanvas.ts's cells)
    const cell = async (string: number, fret: number, modifiers?: ('Shift' | 'Control')[]) => {
      const box = (await canvas.boundingBox())!;
      const width = await canvas.evaluate((el) => (el as SVGSVGElement).viewBox.baseVal.width);
      const scale = box.width / width;
      await canvas.click({ position: { x: (26 + (string + 0.5) * 44) * scale, y: (fret + 0.5) * 40 * scale }, modifiers });
    };
    // A dot, a cross, a barre to the last string, and a second dot on a string with Ctrl
    await cell(5, 3);
    await expect.poll(diagram).toMatch(/<string no="5">\s*<dot fret="3">normal<\/dot>/);
    await section.locator('[data-fret="type"] input[value="1"]').check();
    await cell(4, 2);
    await expect.poll(diagram).toMatch(/<string no="4">\s*<dot fret="2">cross<\/dot>/);
    await section.locator('[data-fret="type"] input[value="0"]').check();
    const barre = section.locator('input[data-fret="barre"]');
    await barre.check();
    await expect(section.locator('input[data-fret="several"]')).toBeDisabled();
    await expect(section.locator('[data-fret="type"] input').first()).toBeDisabled();
    await cell(1, 1);
    await expect.poll(diagram).toContain('<barre start="1" end="-1">1</barre>');
    await barre.uncheck();
    await cell(5, 4, ['Control']);
    await expect.poll(diagram).toMatch(/<string no="5">\s*<dot fret="3">normal<\/dot>\s*<dot fret="4">normal<\/dot>/);

    // The keyboard: to the row above the frets of the first string (not played in C), and Enter takes its cross away,
    // and marks it open; it is said
    await canvas.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
    expect(await diagram()).toMatch(/<string no="0">\s*<marker>cross<\/marker>/);
    await page.keyboard.press('Enter');
    await expect.poll(diagram).not.toMatch(/<string no="0">/);
    await page.keyboard.press('Enter');
    await expect.poll(diagram).toMatch(/<string no="0">\s*<marker>circle<\/marker>/);
    await expect(section.locator('.prop-said')).toContainText('6');

    // The fingers, from the lowest string
    await section.locator('input[data-prop="fret/fretShowFingering"]').check();
    const fingers = section.locator('.prop-fingers input');
    await expect(fingers).toHaveCount(6);
    await fingers.first().fill('1');
    await fingers.first().press('Enter');
    await expect.poll(diagram).toContain('<fretFingering>0,0,0,0,0,1</fretFingering>');

    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(300);
      await section.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/fret-diagram-${size.width}.png` });
      const wide = await section.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(wide, `${size.width}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });

    // The Settings tab: seven strings draw seven, and the fret number shows beside the first fret
    await section.getByRole('tab').nth(1).click();
    const strings = section.locator('input[data-prop="fret/strings"]');
    await strings.fill('7');
    await strings.press('Enter');
    await expect.poll(() => canvas.evaluate((el) => (el as SVGSVGElement).viewBox.baseVal.width)).toBe(2 * 26 + 7 * 44);
    const offset = section.locator('input[data-prop="fret/fretOffset"]');
    await offset.fill('5');
    await offset.press('Enter');
    await expect.poll(diagram).toContain('<fretOffset>4</fretOffset>');
    await expect(canvas.locator('text').first()).toHaveText('5');

    // Clear: no dot, no barre, the fret number and the fingers back
    await section.locator('[data-do="fret-clear"]').click();
    await expect.poll(diagram).not.toMatch(/<dot |<barre |<fretOffset>|<fretFingering>/);
    expect(errors).toEqual([]);
  });

  // Item L10c2: while a text is edited, the text bar takes the note input toolbar's place: Ctrl+B and its buttons format
  // what is typed next (the focus stays in the text), the font and the size go back to the text with Enter, and the
  // bar shows the format at the cursor. On the three screens, with nothing cut off. (That the .mscx of each format is
  // the real app's, tools/leve/check-text.mjs checks.)
  test('The text bar: bold, italic, the font and the size of the text edited', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const textOf = async () => {
      const { files } = await dumpOf(page);
      const mscx = files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!];
      return [...mscx.matchAll(/<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map((m) => m[1]);
    };
    const bar = page.locator('#text-bar');
    const input = page.locator('.text-edit-input');
    const button = (code: string) => bar.locator(`[data-a="${code}"]`);
    await expect(bar).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+t');
    await expect(bar).toBeVisible();
    await expect(page.locator('#notes')).toBeHidden();
    await expect(button('text-b')).toHaveAttribute('title', 'Negrito (Ctrl+B)');
    await expect(page.locator('#text-font')).toHaveValue('Edwin');
    await expect(page.locator('#text-size')).toHaveValue('10');
    await page.keyboard.type('a');
    await page.keyboard.press('Control+b');
    await expect(button('text-b')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('bold');
    await page.keyboard.press('Control+b');
    await expect(button('text-b')).toHaveAttribute('aria-pressed', 'false');
    await button('text-i').click();
    await expect(button('text-i')).toHaveAttribute('aria-pressed', 'true');
    await expect(input).toBeFocused();
    await page.keyboard.type('it');
    await button('text-i').click();
    await page.locator('#text-font').fill('FreeSerif');
    await page.locator('#text-font').press('Enter');
    await expect(input).toBeFocused();
    await page.keyboard.type('f');
    await page.locator('#text-size').fill('14');
    await page.locator('#text-size').press('Enter');
    await expect(input).toBeFocused();
    await page.keyboard.type('g');
    await expect(page.locator('#text-font')).toHaveValue('FreeSerif');
    await expect(page.locator('#text-size')).toHaveValue('14');
    await page.keyboard.press('Escape');
    await expect(bar).toBeHidden();
    await expect(page.locator('#notes')).toBeVisible();
    await expect.poll(textOf).toEqual(['a<b>bold</b><i>it</i><font face="FreeSerif"/>f<font size="14"/>g']);

    // On the three screens the bar shows whole (on a phone in two rows, at the bottom)
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Control+t');
      await expect(bar).toBeVisible();
      await page.screenshot({ path: `test-results/text-bar-${size.width}.png` });
      expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const code of ['text-b', 'text-i', 'text-u', 'text-s', 'text-sub', 'text-sup']) {
        const box = (await button(code).boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      }
      await page.keyboard.press('Escape');
      await expect(bar).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  // Item L10c4: Insert special characters (Shift+F2 and the text bar's button): a character of Common symbols, a music
  // symbol (<sym>), a block of Unicode symbols, the keyboard in the grid, and Esc; on the three screens it shows whole
  test('Insert special characters: the symbols and characters put in the text edited', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const textOf = async () => {
      const { files } = await dumpOf(page);
      // (the file's text is UTF-8)
      const mscx = Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
      return [...mscx.matchAll(/<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map((m) => m[1]);
    };
    const dialog = page.locator('#special-chars');
    const input = page.locator('.text-edit-input');
    const keysButton = page.locator('#text-bar [data-a="show-keys"]');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+t');
    await expect(page.locator('#text-bar')).toBeVisible();
    await expect(keysButton).toHaveAttribute('title', 'Inserir caracteres especiais... (Shift+F2)');
    await page.keyboard.type('a');
    await page.keyboard.press('Shift+F2');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('h2')).toHaveText('Caracteres especiais');
    await expect(dialog.getByRole('tab', { name: 'Símbolos comuns' })).toHaveAttribute('aria-selected', 'true');
    await expect(keysButton).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.locator('.spc-cell[aria-label="Segno"] .spc-icon')).toBeVisible();
    // Common symbols: © (a character), then the segno (the music font's, an icon), the keyboard staying in the text
    await dialog.locator('.spc-cell[aria-label="©"]').click();
    await expect(input).toBeFocused();
    await expect(dialog.locator('.spc-cell[aria-label="Segno"]')).toHaveCount(1);
    await dialog.locator('.spc-cell[aria-label="Segno"]').click();
    await page.keyboard.type('b');
    // Unicode symbols: Basic Latin first; Arrows chosen, its first cell by the keyboard
    await dialog.getByRole('tab', { name: 'Símbolos Unicode' }).click();
    await expect(dialog.locator('.spc-cell[aria-label="0x00026 &"]')).toHaveCount(1);
    await dialog.locator('.spc-range').selectOption({ label: 'Setas' });
    await dialog.locator('.spc-cell').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(dialog.locator('.spc-cell[aria-label="0x02191 ↑"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    // Musical symbols: the SMuFL ranges, the first chosen, its icons drawn by the engine
    await dialog.getByRole('tab', { name: 'Símbolos musicais' }).click();
    await expect(dialog.locator('.spc-range option').first()).toHaveText('Accordion');
    await expect(dialog.locator('.spc-cell .spc-icon').first()).toBeVisible();
    await dialog.locator('.spc-cell').first().click();
    // Esc in the window closes it, and Shift+F2 opens and closes it again
    await dialog.locator('.spc-cell').first().focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(input).toBeFocused();
    await page.keyboard.press('Shift+F2');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Shift+F2');
    await expect(dialog).toBeHidden();
    await page.keyboard.press('Escape');
    await expect.poll(textOf).toEqual(['a©<sym>segno</sym><font face="Edwin"/>b↑<sym>accdnRH3RanksPiccolo</sym>']);

    // On the three screens the window shows whole, and closes when the text's editing ends
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (await page.locator('#panel-close').isVisible()) await page.locator('#panel-close').click();
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Control+t');
      await expect(page.locator('#text-bar')).toBeVisible();
      await keysButton.click();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.spc-cell .spc-icon').first()).toBeVisible();
      await page.screenshot({ path: `test-results/special-chars-${size.width}.png` });
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      for (const tab of await dialog.getByRole('tab').all()) {
        const tabBox = (await tab.boundingBox())!;
        expect(tabBox.x + tabBox.width).toBeLessThanOrEqual(box.x + box.width);
      }
      await dialog.getByRole('tab', { name: 'Símbolos comuns' }).click();
      await expect(dialog.locator('.spc-cell[aria-label="Segno"] .spc-icon')).toBeVisible();
      // (the icons' picture decoded before the capture)
      await dialog.locator('.spc-cell[aria-label="Segno"] .spc-icon').evaluate((icon) => {
        const image = new Image();
        image.src = /url\("(.*)"\)/.exec((icon as HTMLElement).style.backgroundImage)![1];
        return image.decode();
      });
      await page.screenshot({ path: `test-results/special-chars-common-${size.width}.png` });
      await dialog.getByRole('tab', { name: 'Símbolos musicais' }).click();
      // (item L10g2: the window stays open when the text's editing ends, as the desktop's; its own button closes it)
      await dialog.getByRole('button', { name: 'Fechar' }).click();
      await expect(dialog).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(page.locator('#text-bar')).toBeHidden();
    }
    expect(errors).toEqual([]);
  });

  // Item L10g: the Palettes panel (F9): the default palettes the engine builds, a palette opened, a cell clicked applied
  // to the selection and undone, a hidden palette added (Add palettes), the keyboard in the grid, and the three screens
  test('Palettes: the default palettes, a cell applied, a palette added', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    // MuseScore opens the palettes at first on a computer: the 13 of the default tree, closed
    await expect(heads).toHaveCount(13);
    await expect(heads.first()).toHaveText('Claves');
    await expect(heads.first()).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.locator('.pal-add')).toHaveText('Adicionar paletas');
    await heads.first().click();
    await expect(heads.first()).toHaveAttribute('aria-expanded', 'true');
    const bass = panel.locator('.pal-cell[aria-label="Clave de Fá"]');
    await expect(bass).toBeVisible();
    await expect(bass.locator('.pal-icon')).toHaveAttribute('style', /background-image: url\("blob:/);
    // A note selected, the cell clicked: the clef before it (applyPaletteElement), and Undo takes it away
    const bassClefs = async () => (await mscx()).split('<concertClefType>F</concertClefType>').length - 1;
    const before = await bassClefs();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await bass.click();
    await expect.poll(bassClefs).toBe(before + 1);
    await expect(bass).toHaveAttribute('aria-selected', 'true');
    // (the click left the keyboard in the score)
    await expect(page.locator('#score')).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect.poll(bassClefs).toBe(before);
    // (the change's name as the desktop's: its type in the app's language, for one)
    await expect(page.getByText('Desfeito: Aplicar elemento de paleta: Clave', { exact: true })).toBeVisible();

    // Add palettes: Ornaments, not shown at first, shown at the top; its Trill on the note by the keyboard
    await panel.locator('.pal-add').click();
    const more = panel.locator('.pal-more');
    await expect(more).toBeVisible();
    await expect(more.locator('h3')).toHaveText('Mais paletas');
    await more.getByRole('button', { name: 'Adicionar paleta Ornamentos' }).click();
    await expect(more.getByText('Ornamentos adicionado/a(s)')).toBeVisible();
    await expect(heads).toHaveCount(14);
    await expect(heads.first()).toHaveText('Ornamentos');
    await panel.locator('.pal-add').click();
    await expect(more).toBeHidden();
    await heads.first().click();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    const first = panel.locator('.pal-grid').first().locator('.pal-cell').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(panel.locator('.pal-cell[aria-label="Trinado"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await mscx()).includes('<subtype>ornamentTrill</subtype>')).toBe(true);

    // The three screens: the panel whole, its cells in rows inside it
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(panel).toBeVisible();
      const grid = panel.locator('.pal-grid').nth(1);
      await expect(grid.locator('.pal-icon').first()).toHaveAttribute('style', /blob:/);
      // (item L10i4: the grid may draw its icons again between the two lines above, so the picture is waited for here
      // too, and decoded once there)
      await expect
        .poll(() =>
          grid.locator('.pal-icon').first().evaluate(async (icon) => {
            const url = /url\("(.*)"\)/.exec((icon as HTMLElement).style.backgroundImage)?.[1];
            if (!url) return false;
            const image = new Image();
            image.src = url;
            await image.decode();
            return true;
          }),
        )
        .toBe(true);
      await page.screenshot({ path: `test-results/palettes-${size.width}.png` });
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      const gridBox = (await grid.boundingBox())!;
      expect(gridBox.x + gridBox.width).toBeLessThanOrEqual(box.x + box.width);
      const cellBox = (await grid.locator('.pal-cell').first().boundingBox())!;
      expect(cellBox.height).toBeGreaterThanOrEqual(size.width < 1100 ? 30 : 27);
    }
    expect(errors).toEqual([]);
  });

  // Item L10g4: a cell dragged to the score and let go there (NotationInteraction's updateDropSingle and dropSingle):
  // with the mouse, the drop's target shown while it moves; with a finger, picked up by a press held still, while a
  // finger that moves at once does not drag
  test('Palettes: a cell dragged to the score, with the mouse and a finger', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    await heads.first().click();
    const bass = panel.locator('.pal-cell[aria-label="Clave de Fá"]');
    await expect(bass.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const bassClefs = async () => (await mscx()).split('<concertClefType>F</concertClefType>').length - 1;
    const before = await bassClefs();
    // The middle of measure 2's staff (page 1 is 3060 by 3960 units; the measure's rectangle there, 931,622 238x124)
    const pageBox = (await page.locator('canvas.page').first().boundingBox())!;
    const target = { x: pageBox.x + (pageBox.width * (931 + 119)) / 3060, y: pageBox.y + (pageBox.height * (622 + 62)) / 3960 };
    const cellBox = (await bass.boundingBox())!;
    await page.mouse.move(cellBox.x + cellBox.width / 2, cellBox.y + cellBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x - 40, target.y, { steps: 8 });
    await page.mouse.move(target.x, target.y, { steps: 4 });
    // While it moves: the cell's picture under the pointer, the drop's rectangle on the measure, the score unchanged
    await expect(page.locator('.cell-ghost')).toBeVisible();
    await expect(page.locator('.cell-ghost')).not.toHaveClass(/off/);
    await expect(page.locator('canvas.drop-target')).toBeVisible();
    const drop = (await page.locator('canvas.drop-target').boundingBox())!;
    expect(drop.x).toBeLessThanOrEqual(target.x);
    expect(drop.x + drop.width).toBeGreaterThanOrEqual(target.x);
    await page.screenshot({ path: 'test-results/palettes-drag-1600.png' });
    expect(await bassClefs()).toBe(before);
    await page.mouse.up();
    await expect.poll(bassClefs).toBe(before + 1);
    await expect(page.locator('.cell-ghost')).toHaveCount(0);
    await expect(page.locator('canvas.drop-target')).toBeHidden();
    // (the drop is not the cell's click: nothing applied to a selection, the cell not selected)
    await expect(bass).toHaveAttribute('aria-selected', 'false');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(bassClefs).toBe(before);
    await expect(page.getByText('Desfeito: Soltar elemento: Clave', { exact: true })).toBeVisible();

    // Esc while dragging: nothing dropped
    await page.mouse.move(cellBox.x + cellBox.width / 2, cellBox.y + cellBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 8 });
    await expect(page.locator('.cell-ghost')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cell-ghost')).toHaveCount(0);
    await page.mouse.up();
    expect(await bassClefs()).toBe(before);

    // A finger: moved at once it scrolls (no drag); held still it picks the cell up, and let go on the score drops it
    const touch = (type: string, x: number, y: number, on: 'cell' | 'window') =>
      page.evaluate(
        ({ type, x, y, on }) => {
          const cell = document.querySelector('.pal-cell[aria-label="Clave de Fá"]')!;
          const init = { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 };
          (on === 'cell' ? cell : window).dispatchEvent(new PointerEvent(type, init));
        },
        { type, x, y, on },
      );
    const at = { x: cellBox.x + cellBox.width / 2, y: cellBox.y + cellBox.height / 2 };
    await touch('pointerdown', at.x, at.y, 'cell');
    await touch('pointermove', at.x, at.y + 30, 'window');
    await page.waitForTimeout(500);
    await expect(page.locator('.cell-ghost')).toHaveCount(0);
    await touch('pointerup', at.x, at.y + 30, 'window');
    await touch('pointerdown', at.x, at.y, 'cell');
    await page.waitForTimeout(500);
    await expect(page.locator('.cell-ghost')).toBeVisible();
    await touch('pointermove', target.x, target.y, 'window');
    await expect(page.locator('canvas.drop-target')).toBeVisible();
    await touch('pointerup', target.x, target.y, 'window');
    await expect.poll(bassClefs).toBe(before + 1);

    // The tablet and the phone: the cell's picture and the drop shown over the score beside (or above) the panel
    for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(bass).toBeVisible();
      // (the panel is drawn again after the resize: the cell's box once it is there)
      await expect.poll(() => bass.boundingBox()).not.toBeNull();
      const cell = (await bass.boundingBox())!;
      const scoreBox = (await page.locator('#score').boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      // (a point of the score: right of the panel on the tablet; on the phone the panel steps aside while dragging)
      const over = size.width > 500
        ? { x: (panelBox.x + panelBox.width + scoreBox.x + scoreBox.width) / 2, y: scoreBox.y + 160 }
        : { x: scoreBox.x + scoreBox.width / 2, y: scoreBox.y + 160 };
      await touch('pointerdown', cell.x + cell.width / 2, cell.y + cell.height / 2, 'cell');
      await page.waitForTimeout(500);
      // (on the phone the panel stays while the finger is over the cell's palette, item L10g8: first off it, below)
      const section = (await panel.locator('.pal-pal', { has: page.locator('.pal-cell[aria-label="Clave de Fá"]') }).first().boundingBox())!;
      if (size.width < 600) await touch('pointermove', over.x, section.y + section.height + 12, 'window');
      await touch('pointermove', over.x, over.y, 'window');
      await expect(page.locator('.cell-ghost')).toBeVisible();
      const ghost = (await page.locator('.cell-ghost').boundingBox())!;
      // (under a finger the picture is lifted above it, to be seen)
      expect(ghost.y + ghost.height).toBeLessThanOrEqual(over.y + 2);
      if (size.width < 600) await expect(panel).toBeHidden();
      await page.screenshot({ path: `test-results/palettes-drag-${size.width}.png` });
      await page.keyboard.press('Escape');
      await expect(page.locator('.cell-ghost')).toHaveCount(0);
      await touch('pointerup', over.x, over.y, 'window');
      await expect(panel).toBeVisible();
    }
    expect(await bassClefs()).toBe(before + 1);
    expect(errors).toEqual([]);
  });

  // Item L10g2: the panel's menu (single click, one palette at a time, collapse and expand all), a palette's menu (Hide
  // palette), the search (Ctrl+F9: the master tree filtered, Enter applies the first found, Esc ends it) and Insert
  // special characters left open after the text's editing, its cell applied to the selection; the three screens
  test('Palettes: the menus, the search, special characters with no text', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    const menuItem = (name: string) => page.locator('.pop').getByRole('menuitem', { name, exact: true });
    const panelMenu = async (name: string) => {
      await page.locator('#panel-more').click();
      await page.locator('.pop').getByRole('menuitemcheckbox', { name, exact: true }).or(menuItem(name)).click();
    };

    // The panel's "More options": Expand all, then Collapse all
    await page.locator('#panel-more').click();
    await expect(page.locator('.pop').getByRole('menuitemcheckbox', { name: 'Clique simples para abrir uma paleta' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pop').getByRole('menuitemcheckbox', { name: 'Abrir apenas uma paleta por vez' })).toHaveAttribute('aria-checked', 'false');
    await menuItem('Expandir todas as paletas').click();
    for (const head of await heads.all()) await expect(head).toHaveAttribute('aria-expanded', 'true');
    await panelMenu('Colapsar todas as paletas');
    for (const head of await heads.all()) await expect(head).toHaveAttribute('aria-expanded', 'false');
    // One palette at a time: opening a second closes the first; Expand all is off then
    await panelMenu('Abrir apenas uma paleta por vez');
    await heads.nth(0).click();
    await heads.nth(1).click();
    await expect(heads.nth(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(heads.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#panel-more').click();
    await expect(menuItem('Expandir todas as paletas')).toHaveAttribute('aria-disabled', 'true');
    // (the menu opened by the mouse, the keyboard on its button: Esc closes it)
    await page.keyboard.press('Escape');
    await expect(page.locator('.pop[role="menu"]')).toHaveCount(0);
    await panelMenu('Abrir apenas uma paleta por vez');
    // Without "Single-click to open a palette" a click does not open it, a double click does
    await panelMenu('Clique simples para abrir uma paleta');
    await heads.nth(2).click();
    await expect(heads.nth(2)).toHaveAttribute('aria-expanded', 'false');
    await heads.nth(2).dblclick();
    await expect(heads.nth(2)).toHaveAttribute('aria-expanded', 'true');
    await panelMenu('Clique simples para abrir uma paleta');
    await panelMenu('Colapsar todas as paletas');

    // A palette's menu: Hide palette; it is in "Add palettes" again
    await heads.first().hover();
    await panel.locator('#pal-menu-0').click();
    await menuItem('Ocultar paleta').click();
    await expect(heads).toHaveCount(12);
    await expect(heads.first()).toHaveText('Armaduras de clave');
    await expect(panel.locator('#pal-head-1')).toBeFocused();
    await panel.locator('.pal-add').click();
    await expect(panel.locator('.pal-more').getByRole('button', { name: 'Adicionar paleta Claves' })).toBeVisible();
    await panel.locator('.pal-add').click();

    // The search: Ctrl+F9 with a note selected; Enter applies the first cell found
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+F9');
    const field = panel.locator('#pal-search');
    await expect(field).toBeFocused();
    await expect(panel.locator('.pal-hint')).toHaveText('Começe a digitar para pesquisar todas as paletas');
    await expect(heads.first()).toBeHidden();
    await field.fill('trinado');
    const found = panel.locator('#pal-results .pal-cell');
    await expect(found.first()).toBeVisible();
    for (const cell of await found.all()) expect((await cell.getAttribute('aria-label'))!.toLowerCase()).toContain('trinado');
    await expect(panel.locator('#pal-results .pal-found').first()).toBeVisible();
    await expect(found.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const trills = async () => ((await mscx()).match(/<Trill>|ornamentTrill/g) ?? []).length;
    const trillsBefore = await trills();
    await page.keyboard.press('Enter');
    await expect.poll(trills).toBeGreaterThan(trillsBefore);
    // A palette's name finds all its cells (Claves, hidden in the panel, is in the master tree)
    await field.fill('claves');
    await expect(panel.locator('#pal-results .pal-found')).toHaveText(['Claves']);
    await expect.poll(() => found.count()).toBeGreaterThan(30);
    await field.fill('qqzzqq');
    await expect(panel.locator('.pal-hint')).toHaveText('Nenhum resultado encontrado');
    await expect(found).toHaveCount(0);
    await field.fill('fermata');
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(field).toBeVisible();
      // (the panel's menu reachable on every screen)
      await expect(page.locator('#panel-more')).toBeVisible();
      await expect(found.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
      await found.first().locator('.pal-icon').evaluate((icon) => {
        const image = new Image();
        image.src = /url\("(.*)"\)/.exec((icon as HTMLElement).style.backgroundImage)![1];
        return image.decode();
      });
      await page.screenshot({ path: `test-results/palettes-search-${size.width}.png` });
      const box = (await panel.boundingBox())!;
      const fieldBox = (await panel.locator('.pal-search').boundingBox())!;
      expect(fieldBox.x + fieldBox.width).toBeLessThanOrEqual(box.x + box.width);
      expect(fieldBox.height).toBeGreaterThanOrEqual(size.width < 1100 ? 44 : 32);
    }
    await page.setViewportSize({ width: 1600, height: 1000 });
    if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
    // Esc ends the search: the palettes again, the keyboard on "Add palettes"
    await field.focus();
    await page.keyboard.press('Escape');
    await expect(field).toBeHidden();
    await expect(heads).toHaveCount(12);
    await expect(panel.locator('.pal-add')).toBeFocused();

    // Insert special characters stays open when the text's editing ends; its music symbol then goes on the selection
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+t');
    await expect(page.locator('#text-bar')).toBeVisible();
    await page.keyboard.type('a');
    await page.keyboard.press('Shift+F2');
    const dialog = page.locator('#special-chars');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#text-bar')).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    const segnos = async () => (await mscx()).split('<name>segno</name>').length - 1;
    const before = await segnos();
    await dialog.locator('.spc-cell[aria-label="Segno"]').click();
    await expect.poll(segnos).toBe(before + 1);
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(dialog).toBeHidden();
    expect(errors).toEqual([]);
  });

  // Item L10g5: the palettes edited: a palette's menu (Insert new palette, Palette properties, Enable editing, Reset
  // palette, Save and Load palette), a cell's menu (Properties, Delete), the "More" of a palette (Add to), the palettes
  // moved by their headers, and the tree kept in the browser (the page opened again shows it); the three screens
  test('Palettes: editing the palettes', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    const menuItem = (name: string) => page.locator('.pop').getByRole('menuitem', { name, exact: true }).or(page.locator('.pop').getByRole('menuitemcheckbox', { name, exact: true }));
    const paletteMenu = async (at: number, name: string) => {
      await heads.nth(at).hover();
      await panel.locator('.pal-menu').nth(at).click();
      await menuItem(name).click();
    };

    // Insert new palette: "Untitled palette" before Clefs, opened, empty
    await paletteMenu(0, 'Inserir nova paleta');
    await expect(heads).toHaveCount(14);
    await expect(heads.first()).toHaveText('Paleta sem título');
    await expect(heads.first()).toHaveAttribute('aria-expanded', 'true');
    await expect(heads.first()).toBeFocused();
    // Palette properties: the name, shown at once; OK keeps it
    await paletteMenu(0, 'Propriedades da paleta…');
    const props = page.locator('#pal-props-dlg');
    await expect(props).toBeVisible();
    await props.locator('#pal-props-dlg-name').fill('Minha paleta');
    await props.locator('#pal-props-dlg-name').press('Tab');
    await expect(heads.first()).toHaveText('Minha paleta');
    await page.screenshot({ path: 'test-results/palettes-props-1600.png' });
    await props.locator('#pal-props-dlg-ok').click();
    await expect(props).toHaveCount(0);
    await expect(heads.first()).toHaveText('Minha paleta');

    // The "More" of Clefs: the master's clefs it has not got; one picked and added at its end
    await heads.nth(1).click();
    const clefs = panel.locator('.pal-pal').nth(1);
    const count = await clefs.locator('.pal-grid').first().locator('.pal-cell').count();
    await clefs.locator('.pal-more-btn').click();
    const pool = clefs.locator('.pal-pool');
    await expect(pool).toBeVisible();
    const add = pool.locator('.pal-pool-add');
    await expect(add).toHaveText('Adicionar a Claves');
    await expect(add).toBeDisabled();
    const poolCells = pool.locator('.pal-cell');
    await expect(poolCells.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const name = await poolCells.first().getAttribute('aria-label');
    await poolCells.first().click();
    await expect(poolCells.first()).toHaveAttribute('aria-selected', 'true');
    await expect(add).toBeEnabled();
    await page.screenshot({ path: 'test-results/palettes-more-1600.png' });
    await add.click();
    await expect(clefs.locator('.pal-grid').first().locator('.pal-cell')).toHaveCount(count + 1);
    await expect(clefs.locator('.pal-grid').first().locator('.pal-cell').last()).toHaveAttribute('aria-label', name!);
    await expect(pool.locator(`.pal-cell[aria-label="${name}"]`)).toHaveCount(0);
    await clefs.locator('.pal-more-btn').click();
    await expect(pool).toHaveCount(0);

    // A cell's menu: Properties (the name), then Delete
    const last = clefs.locator('.pal-grid').first().locator('.pal-cell').last();
    await last.click({ button: 'right' });
    await menuItem('Propriedades…').click();
    const cellProps = page.locator('#pal-cell-dlg');
    await cellProps.locator('#pal-cell-dlg-name').fill('Clave nova');
    await cellProps.locator('#pal-cell-dlg-ok').click();
    await expect(last).toHaveAttribute('aria-label', 'Clave nova');
    await last.click({ button: 'right' });
    await menuItem('Excluir').click();
    await expect(clefs.locator('.pal-grid').first().locator('.pal-cell')).toHaveCount(count);

    // Enable editing off: Palette properties disabled, Delete of a cell too
    await paletteMenu(1, 'Habilitar edição');
    await heads.nth(1).hover();
    await panel.locator('.pal-menu').nth(1).click();
    await expect(menuItem('Habilitar edição')).toHaveAttribute('aria-checked', 'false');
    await expect(menuItem('Propriedades da paleta…')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await paletteMenu(1, 'Habilitar edição');

    // Save palette: a .mpal (a zip with its palette.xml); Load palette: it comes back as a custom palette before
    // (as a browser without the File System Access API: the file is downloaded)
    await page.evaluate(() => delete (window as unknown as Record<string, unknown>).showSaveFilePicker);
    const download = page.waitForEvent('download');
    await paletteMenu(1, 'Salvar paleta…');
    const file = await download;
    expect(file.suggestedFilename()).toBe('Claves.mpal');
    const path = await file.path();
    const bytes = readFileSync(path!);
    expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
    const chooser = page.waitForEvent('filechooser');
    await paletteMenu(1, 'Carregar paleta…');
    await (await chooser).setFiles(path!);
    await expect(heads).toHaveCount(15);
    await expect(heads.nth(1)).toHaveText('Claves');
    // (a custom palette's Hide/Delete asks; Delete permanently takes it away)
    await paletteMenu(1, 'Ocultar/Excluir paleta');
    await page.getByRole('button', { name: 'Excluir permanentemente' }).click();
    await expect(heads).toHaveCount(14);

    // Reset palette: Clefs as it was, asked first
    await paletteMenu(1, 'Redefinir paleta');
    await page.getByRole('button', { name: 'Sim' }).click();
    // (the reset done and drawn again: the keyboard on its header)
    await expect(heads.nth(1)).toBeFocused();
    await expect(clefs.locator('.pal-grid').first().locator('.pal-cell')).toHaveCount(count);

    // A palette moved by its header with the mouse: Minha paleta after Key signatures
    await expect(heads.nth(2)).toBeVisible();
    const from = (await heads.first().boundingBox())!;
    const to = (await heads.nth(2).boundingBox())!;
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, to.y + to.height - 2, { steps: 10 });
    await expect(panel.locator('.pal-drop-line')).toBeVisible();
    await page.screenshot({ path: 'test-results/palettes-reorder-1600.png' });
    await page.mouse.up();
    await expect(heads.nth(2)).toHaveText('Minha paleta');
    // "Allow reordering palettes" off: the header does not move it
    await page.locator('#panel-more').click();
    await menuItem('Permitir reordenação das paletas').click();
    const head = (await heads.first().boundingBox())!;
    await page.mouse.move(head.x + 40, head.y + head.height / 2);
    await page.mouse.down();
    await page.mouse.move(head.x + 40, head.y + head.height * 4, { steps: 10 });
    await expect(panel.locator('.pal-drop-line')).toHaveCount(0);
    await page.mouse.up();
    await expect(heads.nth(2)).toHaveText('Minha paleta');
    await page.locator('#panel-more').click();
    await menuItem('Permitir reordenação das paletas').click();

    // The page opened again: the tree kept
    await page.reload();
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
    await expect(heads).toHaveCount(14);
    await expect(heads.nth(2)).toHaveText('Minha paleta');

    // The three screens: the More popup within the panel
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      const clefHead = panel.locator('.pal-head', { hasText: 'Claves' });
      if ((await clefHead.getAttribute('aria-expanded')) !== 'true') await clefHead.click();
      const section = panel.locator('.pal-pal', { has: page.locator('.pal-head', { hasText: 'Claves' }) });
      const more = section.locator('.pal-more-btn');
      if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
      await expect(section.locator('.pal-pool .pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
      await section.locator('.pal-pool').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/palettes-edit-${size.width}.png` });
      const box = (await panel.boundingBox())!;
      const poolBox = (await section.locator('.pal-pool').boundingBox())!;
      expect(poolBox.x).toBeGreaterThanOrEqual(box.x);
      expect(poolBox.x + poolBox.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect((await section.locator('.pal-pool-add').boundingBox())!.height).toBeGreaterThanOrEqual(size.width < 1100 ? 44 : 32);
    }
    expect(errors).toEqual([]);
  });

  // Item L10g8: drags into the palettes: a cell moved in its palette with the mouse, copied with Ctrl, a cell of "More"
  // put in, a clef of the score dragged in with Ctrl+Shift, a cell put in an empty palette, nothing with the editing off,
  // and with a finger on the tablet and the phone (where the panel stays while the finger is over the palette)
  test('Palettes: drags into the palettes', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    await heads.first().click();
    const clefs = panel.locator('.pal-pal', { has: page.locator('.pal-head', { hasText: 'Claves' }) });
    const grid = clefs.locator('.pal-grid').first();
    const cells = grid.locator('.pal-cell:not(.pal-placeholder)');
    await expect(cells.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const labels = () => cells.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    // (a palette drawn again after an edit replaces its cells: the box of the one there now)
    const center = async (locator: import('@playwright/test').Locator) => {
      await expect.poll(async () => (await locator.boundingBox()) !== null).toBe(true);
      const box = (await locator.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await during?.();
      await page.mouse.up();
    };
    const placeholder = grid.locator('.pal-placeholder');
    const ghost = page.locator('.cell-ghost');

    // Moved with the mouse: the first cell to the place of the fourth, the place held for it shown meanwhile
    const start0 = await labels();
    await drag(await center(cells.nth(0)), await center(cells.nth(3)), async () => {
      await expect(placeholder).toBeVisible();
      await expect(ghost).not.toHaveClass(/off/);
      await expect(page.locator('canvas.drop-target')).toBeHidden();
      // (the cell dragged is out of the grid while its place is held)
      await expect(grid.locator('.pal-cell.pal-dragged')).toBeHidden();
      await expect(grid.locator('.pal-cell:not(.pal-placeholder):not(.pal-dragged)')).toHaveCount(start0.length - 1);
      await page.screenshot({ path: 'test-results/palettes-into-1600.png' });
    });
    await expect.poll(labels).toEqual([start0[1], start0[2], start0[3], start0[0], ...start0.slice(4)]);
    await expect(placeholder).toHaveCount(0);
    await expect(ghost).toHaveCount(0);

    // Copied with Ctrl: the second cell's copy at the first place (a custom cell; the cell stays)
    const start1 = await labels();
    await page.keyboard.down('Control');
    await drag(await center(cells.nth(1)), await center(cells.nth(0)));
    await page.keyboard.up('Control');
    await expect.poll(labels).toEqual([start1[1], ...start1]);

    // A cell of "More" put in before the third
    await clefs.locator('.pal-more-btn').click();
    const poolCell = clefs.locator('.pal-pool .pal-cell').first();
    await expect(poolCell.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const poolName = await poolCell.getAttribute('aria-label');
    const start2 = await labels();
    await drag(await center(poolCell), await center(cells.nth(2)));
    await expect.poll(labels).toEqual([...start2.slice(0, 2), poolName, ...start2.slice(2)]);
    await expect(clefs.locator(`.pal-pool .pal-cell[aria-label="${poolName}"]`)).toHaveCount(0);
    await clefs.locator('.pal-more-btn').click();

    // An element of the score with Ctrl+Shift: the bass clef dropped on measure 2 (selected), then dragged into the palette
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const bassClefs = async () => (await mscx()).split('<concertClefType>F</concertClefType>').length - 1;
    const before = await bassClefs();
    const pageBox = (await page.locator('canvas.page').first().boundingBox())!;
    const measure2 = { x: pageBox.x + (pageBox.width * (931 + 119)) / 3060, y: pageBox.y + (pageBox.height * (622 + 62)) / 3960 };
    await drag(await center(grid.locator('.pal-cell[aria-label="Clave de Fá"]').first()), measure2);
    await expect.poll(bassClefs).toBe(before + 1);
    // (the clef dropped is not selected, as on the desktop, whose Measure::drop gives none: selected from the keyboard,
    // two elements before measure 2's first note, past the barline: the clef ends measure 1)
    const idle = () => page.evaluate(() => (window as unknown as { leveIdle: () => Promise<void> }).leveIdle());
    await page.locator('#score').focus();
    for (const key of ['Control+Home', 'Control+ArrowRight', 'Alt+ArrowLeft', 'Alt+ArrowLeft']) {
      await page.keyboard.press(key);
      await idle();
    }
    await expect(page.locator('#status')).toContainText(/^Clave/);
    const selectionBox = () => page.evaluate(() => (window as unknown as { leveSelectionBox: () => Promise<{ x: number; y: number; width: number; height: number } | null> }).leveSelectionBox());
    await expect.poll(selectionBox).not.toBeNull();
    const clef = (await selectionBox())!;
    const start3 = await labels();
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await drag({ x: clef.x + clef.width / 2, y: clef.y + clef.height / 2 }, await center(cells.nth(0)), async () => {
      await expect(page.locator('#status')).toContainText(/^Clave/);
      await expect(ghost).toBeVisible();
      await expect(ghost.locator('canvas')).toHaveCount(1);
      await expect(placeholder).toBeVisible();
      await page.screenshot({ path: 'test-results/palettes-from-score-1600.png' });
    });
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await expect.poll(async () => (await labels()).length).toBe(start3.length + 1);
    expect((await labels()).slice(1)).toEqual(start3);
    // (the score unchanged by it)
    expect(await bassClefs()).toBe(before + 1);

    // An empty palette says it takes a drop; a cell of Clefs put in it
    await heads.first().hover();
    await panel.locator('.pal-menu').first().click();
    await page.locator('.pop').getByRole('menuitem', { name: 'Inserir nova paleta', exact: true }).click();
    await expect(heads).toHaveCount(14);
    const mine = panel.locator('.pal-pal').first();
    await expect(mine.locator('.pal-none')).toHaveText('Arraste e solte qualquer elemento aqui');
    const clefCells = panel.locator('.pal-pal').nth(1).locator('.pal-grid').first().locator('.pal-cell:not(.pal-placeholder)');
    const firstClef = await clefCells.first().getAttribute('aria-label');
    await drag(await center(clefCells.first()), await center(mine.locator('.pal-grid')));
    await expect(mine.locator('.pal-cell')).toHaveCount(1);
    await expect(mine.locator('.pal-cell')).toHaveAttribute('aria-label', firstClef!);

    // Editing off: not taken, nothing held, the picture faded
    await heads.nth(1).hover();
    await panel.locator('.pal-menu').nth(1).click();
    await page.locator('.pop').getByRole('menuitemcheckbox', { name: 'Habilitar edição', exact: true }).click();
    // (the palette drawn again with its editing off)
    await expect(cells.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const start4 = await labels();
    await drag(await center(cells.nth(0)), await center(cells.nth(2)), async () => {
      await expect(ghost).toHaveClass(/off/);
      await expect(placeholder).toHaveCount(0);
    });
    expect(await labels()).toEqual(start4);
    await heads.nth(1).hover();
    await panel.locator('.pal-menu').nth(1).click();
    await page.locator('.pop').getByRole('menuitemcheckbox', { name: 'Habilitar edição', exact: true }).click();

    // A finger on the tablet and the phone: held on a cell, moved to another place of its palette (the list does not
    // scroll; on the phone the panel stays while the finger is over the palette, and steps aside off it)
    const touch = (type: string, x: number, y: number, on: 'first' | 'window') =>
      page.evaluate(
        ({ type, x, y, on }) => {
          const section = [...document.querySelectorAll('.pal-pal')].find((s) => s.querySelector('.pal-head')?.textContent?.includes('Claves'));
          const cell = section!.querySelector('.pal-grid .pal-cell')!;
          const init = { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 };
          (on === 'first' ? cell : window).dispatchEvent(new PointerEvent(type, init));
        },
        { type, x, y, on },
      );
    for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(cells.first()).toBeVisible();
      await cells.first().scrollIntoViewIfNeeded();
      const before5 = await labels();
      const a = await center(cells.nth(0));
      const c = await center(cells.nth(2));
      await touch('pointerdown', a.x, a.y, 'first');
      await page.waitForTimeout(500);
      await expect(ghost).toBeVisible();
      await touch('pointermove', c.x, c.y, 'window');
      await expect(placeholder).toBeVisible();
      await expect(panel).toBeVisible();
      await page.screenshot({ path: `test-results/palettes-into-${size.width}.png` });
      await touch('pointerup', c.x, c.y, 'window');
      await expect.poll(labels).toEqual([before5[1], before5[2], before5[0], ...before5.slice(3)]);
      if (size.width < 600) {
        // off the palette the panel steps aside (the score takes the drop); Esc, and it is back
        const section = (await clefs.boundingBox())!;
        const b = await center(cells.nth(0));
        await touch('pointerdown', b.x, b.y, 'first');
        await page.waitForTimeout(500);
        await touch('pointermove', b.x, Math.min(size.height - 10, section.y + section.height + 60), 'window');
        await expect(panel).toBeHidden();
        await page.keyboard.press('Escape');
        await touch('pointerup', b.x, b.y, 'window');
        await expect(panel).toBeVisible();
      }
    }
    expect(errors).toEqual([]);
  });

  // Item L10g11: a cell let go in a palette's "More" (hidden in the palette) and in its "Custom" list, the panel that
  // rolls while a cell is near its edge (the mouse, and a finger on the tablet and the phone), and a closed palette
  // opened under a cell held over its header
  test('Palettes: drags into the "More", the rolling panel and a palette opened under a drag', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    await heads.first().click();
    const clefs = panel.locator('.pal-pal', { has: page.locator('.pal-head', { hasText: 'Claves' }) });
    const grid = clefs.locator('.pal-grid').first();
    const cells = grid.locator('.pal-cell:not(.pal-placeholder)');
    await expect(cells.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const labels = () => cells.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    // (a palette drawn again after an edit replaces its cells: the box of the one there now)
    const center = async (locator: import('@playwright/test').Locator) => {
      await expect.poll(async () => (await locator.boundingBox()) !== null).toBe(true);
      const box = (await locator.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await during?.();
      await page.mouse.up();
    };
    const ghost = page.locator('.cell-ghost');

    // A cell of the palette let go in its "More": hidden in the palette, listed by the "More"
    await clefs.locator('.pal-more-btn').click();
    const poolGrid = clefs.locator('.pal-pool .pal-grid').first();
    await expect(poolGrid.locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const start0 = await labels();
    const hidden = start0[1]!;
    await expect(poolGrid.locator(`.pal-cell[aria-label="${hidden}"]`)).toHaveCount(0);
    await drag(await center(cells.nth(1)), await center(poolGrid.locator('.pal-cell').first()), async () => {
      await expect(ghost).not.toHaveClass(/off/);
      await expect(poolGrid.locator('.pal-placeholder')).toBeVisible();
      await page.screenshot({ path: 'test-results/palettes-more-drop-1600.png' });
    });
    await expect.poll(labels).toEqual([start0[0], ...start0.slice(2)]);
    await expect(poolGrid.locator(`.pal-cell[aria-label="${hidden}"]`)).toHaveCount(1);
    // copied (Ctrl) it is not taken
    await page.keyboard.down('Control');
    await drag(await center(cells.nth(1)), await center(poolGrid.locator('.pal-cell').first()), async () => {
      await expect(ghost).toHaveClass(/off/);
    });
    await page.keyboard.up('Control');
    expect(await labels()).toEqual([start0[0], ...start0.slice(2)]);

    // "Custom": a custom cell (a copy, hidden) makes the list; a cell copied into it is put in the palette, visible
    await page.keyboard.down('Control');
    await drag(await center(cells.nth(1)), await center(cells.nth(0)));
    await page.keyboard.up('Control');
    await expect.poll(async () => (await labels()).length).toBe(start0.length);
    await cells.nth(0).click({ button: 'right' });
    await page.locator('.pop').getByRole('menuitem', { name: 'Excluir', exact: true }).click();
    await page.getByRole('button', { name: 'Ocultar', exact: true }).click();
    const customGrid = clefs.locator('.pal-pool .pal-grid').nth(1);
    await expect(customGrid.locator('.pal-cell')).toHaveCount(1);
    const start1 = await labels();
    // (a cell not custom moved there is not taken)
    await drag(await center(cells.nth(2)), await center(customGrid.locator('.pal-cell').first()), async () => {
      await expect(ghost).toHaveClass(/off/);
    });
    expect(await labels()).toEqual(start1);
    await page.keyboard.down('Control');
    await drag(await center(cells.nth(2)), await center(customGrid.locator('.pal-cell').first()), async () => {
      await expect(ghost).not.toHaveClass(/off/);
      await expect(customGrid.locator('.pal-placeholder')).toBeVisible();
    });
    await page.keyboard.up('Control');
    await expect.poll(labels).toEqual([start1[2], ...start1]);
    await expect(customGrid.locator('.pal-cell')).toHaveCount(1);
    await clefs.locator('.pal-more-btn').click();

    // The panel rolls while a cell is near its bottom edge (the palettes opened to fill it), and stops when it leaves
    const scrollTop = () =>
      page.evaluate(() => {
        let at = document.querySelector('.pal-list')?.parentElement ?? null;
        while (at && !(['auto', 'scroll'].includes(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight)) at = at.parentElement;
        return at ? { top: at.scrollTop, box: at.getBoundingClientRect().toJSON() as DOMRect } : null;
      });
    for (let i = 1; i < 6; i += 1) await heads.nth(i).click();
    await expect.poll(async () => (await scrollTop()) !== null).toBe(true);
    // (from the top: the Clefs' cells seen, room to roll down)
    await page.evaluate(() => {
      let at = document.querySelector('.pal-list')?.parentElement ?? null;
      while (at && !(['auto', 'scroll'].includes(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight)) at = at.parentElement;
      if (at) at.scrollTop = 0;
    });
    const list0 = (await scrollTop())!;
    const from = await center(cells.nth(0));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, list0.box.bottom - 6, { steps: 10 });
    await expect.poll(async () => (await scrollTop())!.top, { timeout: 5000 }).toBeGreaterThan(list0.top + 40);
    await page.mouse.move(from.x, list0.box.top + list0.box.height / 2, { steps: 5 });
    const still = (await scrollTop())!.top;
    await page.waitForTimeout(300);
    expect((await scrollTop())!.top).toBe(still);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(ghost).toHaveCount(0);

    // A closed palette opens under a cell held over its header; let go, the cell goes in it
    const closedName = (await panel.locator('.pal-pal:not(.pal-open) .pal-name').first().textContent())!;
    const closed = panel.locator('.pal-pal', { has: page.locator('.pal-name', { hasText: closedName }) });
    await clefs.scrollIntoViewIfNeeded();
    const source = await center(cells.nth(0));
    await page.mouse.move(source.x, source.y);
    await page.mouse.down();
    await page.mouse.move(source.x + 20, source.y + 20, { steps: 3 });
    await closed.scrollIntoViewIfNeeded();
    const header = await center(closed.locator('.pal-head'));
    await page.mouse.move(header.x, header.y, { steps: 10 });
    await expect(closed).not.toHaveClass(/pal-open/);
    await expect(closed).toHaveClass(/pal-open/, { timeout: 3000 });
    // (its cells now take the cell: the place held among them)
    const opened = await center(closed.locator('.pal-grid .pal-cell').first());
    await page.mouse.move(opened.x, opened.y, { steps: 5 });
    await expect(closed.locator('.pal-placeholder')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(closed.locator('.pal-placeholder')).toHaveCount(0);

    // A finger on the tablet and the phone: held on a cell, moved to the panel's bottom edge over its palette: the panel
    // rolls (the finger's own scroll is held off while a cell is dragged), and stops when the finger is let go
    const touch = (type: string, x: number, y: number, on: 'first' | 'window') =>
      page.evaluate(
        ({ type, x, y, on }) => {
          const section = [...document.querySelectorAll('.pal-pal')].find((s) => s.querySelector('.pal-head')?.textContent?.includes('Claves'));
          const cell = section!.querySelector('.pal-grid .pal-cell')!;
          const init = { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 };
          (on === 'first' ? cell : window).dispatchEvent(new PointerEvent(type, init));
        },
        { type, x, y, on },
      );
    for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(cells.first()).toBeVisible();
      await page.evaluate(() => {
        const section = [...document.querySelectorAll('.pal-pal')].find((s) => s.querySelector('.pal-head')?.textContent?.includes('Claves'));
        section?.scrollIntoView({ block: 'start' });
      });
      const box = (await scrollTop())!;
      const section = (await clefs.boundingBox())!;
      const a = await center(cells.nth(0));
      await touch('pointerdown', a.x, a.y, 'first');
      await page.waitForTimeout(500);
      await expect(ghost).toBeVisible();
      // (the bottom edge of the panel, still over the palette: on the phone the panel stays there)
      const y = Math.min(box.box.bottom, section.y + section.height) - 6;
      await touch('pointermove', a.x, y, 'window');
      await expect(panel).toBeVisible();
      await page.screenshot({ path: `test-results/palettes-roll-${size.width}.png` });
      if (y > box.box.bottom - 48) await expect.poll(async () => (await scrollTop())!.top, { timeout: 5000 }).toBeGreaterThan(box.top);
      await touch('pointerup', a.x, y, 'window');
      const after = (await scrollTop())!.top;
      await page.waitForTimeout(300);
      expect((await scrollTop())!.top).toBe(after);
      await expect(ghost).toHaveCount(0);
      // the "More" with the cell hidden, as drawn
      await clefs.locator('.pal-more-btn').click();
      await expect(clefs.locator('.pal-pool .pal-grid').first().locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
      await clefs.locator('.pal-pool').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/palettes-more-${size.width}.png` });
      await clefs.locator('.pal-more-btn').click();
    }
    expect(errors).toEqual([]);
  });

  // Item L10g7: the instrument change dragged to the score asks for its instrument (the Instruments dialog, choosing
  // one), a cell dropped while a text is edited (the editing ends as the desktop's, and Undo takes the text away as
  // there, tests/fixtures/palettes/d16 and d17), and the score that rolls while a cell is near its edges, with the mouse
  // and a finger (not when the cell comes in across an edge); the three screens
  test('Palettes: the instrument change dragged, a drop with a text edited, the score rolling near its edges', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    const count = async (tag: string) => (await mscx()).split(`<${tag}>`).length - 1;
    const panel = page.locator('#panel');
    const heads = panel.locator('.pal-head');
    await expect(heads).toHaveCount(13);
    const section = (name: string) => panel.locator('.pal-pal', { has: page.locator('.pal-head', { hasText: name }) });
    const ghost = page.locator('.cell-ghost');
    // A point of page 1 (3060 by 3960 units): measure 2's staff, its rectangle 931,622 238x124
    const pageBox = (await page.locator('canvas.page').first().boundingBox())!;
    const measure2 = { x: pageBox.x + (pageBox.width * (931 + 119)) / 3060, y: pageBox.y + (pageBox.height * (622 + 62)) / 3960 };
    const drag = async (cell: import('@playwright/test').Locator, to: { x: number; y: number }) => {
      const box = (await cell.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x - 30, to.y, { steps: 8 });
      await page.mouse.move(to.x, to.y, { steps: 4 });
      await expect(ghost).not.toHaveClass(/off/);
      await page.mouse.up();
    };

    // The instrument change: let go on measure 2, the Instruments dialog chooses its instrument; cancelled, nothing
    await heads.filter({ hasText: 'Texto' }).click();
    const change = section('Texto').locator('.pal-cell[aria-label="Mudança de instrumento"]');
    await expect(change.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    await drag(change, measure2);
    const dialog = page.getByRole('dialog', { name: 'Selecionar instrumento' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Escolha o instrumento para o qual a pauta muda aqui')).toBeVisible();
    await page.screenshot({ path: 'test-results/palettes-instrument-change-1600.png' });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await count('InstrumentChange')).toBe(0);
    await drag(change, measure2);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('listbox', { name: 'Instrumentos' }).locator('.inst-row').first().click();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => count('InstrumentChange')).toBe(1);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(() => count('InstrumentChange')).toBe(0);
    await heads.filter({ hasText: 'Texto' }).click();
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');

    // A staff text edited on the first note, and a staccato let go on measure 5's first note meanwhile: the drop is
    // made, the editing ends (the staccato is selected), and Undo takes the text away, the staccato kept (the real app's)
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Texto$/ }).hover();
    await page.getByRole('menuitem', { name: /^Texto de pauta/ }).click();
    const frame = page.locator('.edit-text .text-frame');
    await expect(frame).toHaveCount(1);
    await page.keyboard.type('ab');
    await heads.filter({ hasText: 'Articulações' }).click();
    const staccato = section('Articulações').locator('.pal-cell[aria-label^="Staccato"]').first();
    await expect(staccato.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    // (measure 5's first note, at 1851,672 of page 1)
    const staccatos = await count('Articulation');
    await drag(staccato, { x: pageBox.x + (pageBox.width * 1851) / 3060, y: pageBox.y + (pageBox.height * 672) / 3960 });
    await expect.poll(() => count('Articulation')).toBe(staccatos + 1);
    await expect(frame).toHaveCount(0);
    expect(await mscx()).toContain('<text>ab</text>');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await mscx()).includes('<text>ab</text>')).toBe(false);
    expect(await count('Articulation')).toBe(staccatos + 1);
    await heads.filter({ hasText: 'Articulações' }).click();

    // The score rolls while the cell is near its edges, once the cell has been over it away from them
    const scroll = () => page.evaluate(() => ({ top: document.getElementById('score')!.scrollTop, left: document.getElementById('score')!.scrollLeft }));
    const score = (await page.locator('#score').boundingBox())!;
    await heads.first().click();
    const bass = section('Claves').locator('.pal-cell[aria-label="Clave de Fá"]');
    await expect(bass.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const cell = (await bass.boundingBox())!;
    const s0 = await scroll();
    await page.mouse.move(cell.x + cell.width / 2, cell.y + cell.height / 2);
    await page.mouse.down();
    // (in across the left edge, from the panel: no roll)
    await page.mouse.move(score.x + 8, score.y + score.height / 2, { steps: 10 });
    await page.waitForTimeout(400);
    expect(await scroll()).toEqual(s0);
    // (over the middle, then down to the bottom edge: it rolls down, and stops away from the edge)
    await page.mouse.move(score.x + score.width / 2, score.y + score.height / 2, { steps: 6 });
    await page.mouse.move(score.x + score.width / 2, score.y + score.height - 6, { steps: 6 });
    await expect.poll(async () => (await scroll()).top, { timeout: 5000 }).toBeGreaterThan(s0.top + 40);
    await page.screenshot({ path: 'test-results/palettes-score-roll-1600.png' });
    await page.mouse.move(score.x + score.width / 2, score.y + score.height / 2, { steps: 4 });
    const still = await scroll();
    await page.waitForTimeout(300);
    expect(await scroll()).toEqual(still);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(ghost).toHaveCount(0);

    // A finger on the tablet and the phone: held on the cell, over the score's middle, then at its bottom edge: it rolls
    // (the finger's own scroll and the pinch are held off while a cell is dragged), and stops when it is let go
    const touch = (type: string, x: number, y: number, on: 'cell' | 'window') =>
      page.evaluate(
        ({ type, x, y, on }) => {
          const target = document.querySelector('.pal-cell[aria-label="Clave de Fá"]')!;
          const init = { pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 };
          (on === 'cell' ? target : window).dispatchEvent(new PointerEvent(type, init));
        },
        { type, x, y, on },
      );
    for (const size of [{ width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
      await expect(bass).toBeVisible();
      await page.evaluate(() => document.getElementById('score')!.scrollTo(0, 0));
      await expect.poll(() => bass.boundingBox()).not.toBeNull();
      const at = (await bass.boundingBox())!;
      await touch('pointerdown', at.x + at.width / 2, at.y + at.height / 2, 'cell');
      await page.waitForTimeout(500);
      await expect(ghost).toBeVisible();
      const box = (await page.locator('#score').boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      const x = size.width > 500 ? (panelBox.x + panelBox.width + box.x + box.width) / 2 : box.x + box.width / 2;
      // (on the phone the panel stays while the finger is over the cell's palette, item L10g8: first off it, below)
      const clefs = (await section('Claves').boundingBox())!;
      if (size.width < 600) await touch('pointermove', x, clefs.y + clefs.height + 12, 'window');
      await touch('pointermove', x, box.y + box.height / 2, 'window');
      const top0 = (await scroll()).top;
      await touch('pointermove', x, box.y + box.height - 6, 'window');
      await expect.poll(async () => (await scroll()).top, { timeout: 5000 }).toBeGreaterThan(top0 + 20);
      await page.screenshot({ path: `test-results/palettes-score-roll-${size.width}.png` });
      await page.keyboard.press('Escape');
      await touch('pointerup', x, box.y + box.height - 6, 'window');
      const after = await scroll();
      await page.waitForTimeout(300);
      expect(await scroll()).toEqual(after);
      await expect(ghost).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  // Item L10g6: the Master palette (Shift+F9): its palettes, a cell applied to the selection, the key signatures'
  // editor (accidentals dragged to its staff, Add, the cell deleted), the time signatures' (a cell chosen fills the
  // fields, Add), the editors' palettes kept in the browser, and "Create time signature" of a palette's "More"; the
  // three screens
  test('Master palette', async ({ page }) => {
    test.setTimeout(240_000);
    page.setDefaultTimeout(20_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    await page.keyboard.press('Shift+F9');
    const window = page.locator('#master-palette');
    await expect(window).toBeVisible();
    await expect(window.locator('#mp-title')).toHaveText('Paleta principal');
    const tabs = window.locator('.mp-tab');
    // (the 24 palettes, and Symbols: item L10g9)
    await expect(tabs).toHaveCount(25);
    await expect(tabs.first()).toHaveText('Claves');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(window.locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    // a cell clicked: applied to the selection
    // (the first element selected, the clef: made a bass clef)
    const bass = async () => (await mscx()).split('<concertClefType>F</concertClefType>').length;
    const before = await bass();
    await window.locator('.pal-cell[aria-label="Clave de Fá"]').first().click();
    await expect.poll(bass).toBeGreaterThan(before);
    await page.screenshot({ path: 'test-results/master-palette-1600.png' });

    // Key signatures: the built-in ones read only; a sharp dragged to the staff, Add: a cell at the end
    await tabs.nth(1).click();
    const keys = window.locator('.mp-scroll .pal-grid');
    await expect(keys.locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const keyCount = await keys.locator('.pal-cell').count();
    const sharp = window.locator('.mp-accidentals .pal-cell[aria-label="Sustenido"]');
    await expect(sharp.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const staff = window.locator('.mp-canvas');
    const from = (await sharp.boundingBox())!;
    const to = (await staff.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 60, to.y + 40, { steps: 12 });
    await page.mouse.up();
    await expect(window.locator('.mp-canvas-status')).toHaveAttribute('data-count', '1');
    await page.screenshot({ path: 'test-results/master-palette-keys-1600.png' });
    await window.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(keys.locator('.pal-cell')).toHaveCount(keyCount + 1);
    // the cell added deleted (asked first); a built-in one cannot be
    await keys.locator('.pal-cell').first().click({ button: 'right' });
    await expect(page.locator('.pop').getByRole('menuitem', { name: 'Excluir' })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await keys.locator('.pal-cell').last().click({ button: 'right' });
    await page.locator('.pop').getByRole('menuitem', { name: 'Excluir' }).click();
    await page.getByRole('button', { name: 'Sim' }).click();
    await expect(keys.locator('.pal-cell')).toHaveCount(keyCount);
    // Clear: the staff empty again
    await window.getByRole('button', { name: 'Limpar' }).click();
    await expect(window.locator('.mp-canvas-status')).toHaveAttribute('data-count', '0');

    // Time signatures: 4/4 chosen at first; a cell clicked fills the fields; 7/8 with its text, Add
    await tabs.nth(2).click();
    const times = window.locator('.mp-scroll .pal-grid');
    await expect(times.locator('.pal-cell').nth(2)).toHaveAttribute('aria-selected', 'true');
    const value = window.getByLabel('Valor:');
    await expect(value).toHaveValue('4');
    await times.locator('.pal-cell').first().click();
    await expect(value).toHaveValue('2');
    const timeCount = await times.locator('.pal-cell').count();
    await value.fill('7');
    await window.locator('select.mp-select').selectOption('8');
    await window.getByLabel('Texto:').fill('2+2+3');
    await window.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(times.locator('.pal-cell')).toHaveCount(timeCount + 1);
    await expect(times.locator('.pal-cell').last()).toHaveAttribute('aria-selected', 'true');
    await page.screenshot({ path: 'test-results/master-palette-times-1600.png' });
    // Shift+F9 again closes it; Esc too
    await page.locator('#score').focus();
    await page.keyboard.press('Shift+F9');
    await expect(window).toBeHidden();

    // The page opened again: the time signature added kept
    await page.reload();
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Shift+F9');
    await window.locator('.mp-tab').nth(2).click();
    await expect(times.locator('.pal-cell')).toHaveCount(timeCount + 1);
    await times.locator('.pal-cell').last().click({ button: 'right' });
    await page.locator('.pop').getByRole('menuitem', { name: 'Excluir' }).click();
    await page.getByRole('button', { name: 'Sim' }).click();
    await expect(times.locator('.pal-cell')).toHaveCount(timeCount);
    await window.locator('.mp-head button').click();
    await expect(window).toBeHidden();

    // "Create time signature" of the Time signatures' "More": the editor alone, its Add puts the cell in the palette
    const panel = page.locator('#panel');
    if (!(await panel.isVisible())) await page.locator('#rail [data-panel="palettes"]').click();
    const head = panel.locator('.pal-head', { hasText: 'Fórmulas de compasso' });
    if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
    const section = panel.locator('.pal-pal', { has: page.locator('.pal-head', { hasText: 'Fórmulas de compasso' }) });
    const cells = section.locator('.pal-grid').first().locator('.pal-cell');
    await expect(cells.first()).toBeVisible();
    const inPalette = await cells.count();
    await section.locator('.pal-more-btn').click();
    await section.getByRole('button', { name: 'Criar fórmula de compasso' }).click();
    const alone = page.locator('#sig-editor');
    await expect(alone).toBeVisible();
    await expect(section.locator('.pal-pool')).toHaveCount(0);
    await alone.getByLabel('Valor:').fill('5');
    await alone.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(cells).toHaveCount(inPalette + 1);
    await page.screenshot({ path: 'test-results/master-palette-alone-1600.png' });
    await alone.getByRole('button', { name: 'Adicionar', exact: true }).press('Escape');
    await expect(alone).toBeHidden();

    // The three screens: the window within the screen, its list or its select, the cells drawn
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.locator('#score').focus();
      if (!(await window.isVisible())) await page.keyboard.press('Shift+F9');
      await expect(window).toBeVisible();
      if (size.width < 600) await window.locator('.mp-choose').selectOption({ label: 'Armaduras de clave' });
      else await window.locator('.mp-tab').nth(1).click();
      await expect(window.locator('.mp-accidentals .pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
      await page.screenshot({ path: `test-results/master-palette-${size.width}.png` });
      const box = (await window.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      expect((await window.getByRole('button', { name: 'Limpar' }).boundingBox())!.height).toBeGreaterThanOrEqual(size.width < 1100 ? 44 : 32);
      await window.locator('.mp-head button').click();
    }
    expect(errors).toEqual([]);
  });

  // Item L10g10: the beam groups of Create time signature (NoteGroups): the three examples of 4/4, the third eighth
  // clicked, "Also change shorter notes" and the sixth clicked (as tests/fixtures/palettes/g01.mscz in the real app),
  // the keyboard, an icon of the Beam selector dragged to a 16th, Reset, Add and the cell applied with those groups;
  // the three screens
  test('Master palette: beam groups', async ({ page }) => {
    test.setTimeout(240_000);
    page.setDefaultTimeout(20_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    await page.locator('#score').focus();
    // (the second measure's first element: the signature made goes there, as in the real app's g01.mscz)
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Control+ArrowRight');
    const mscx = async () => {
      const { files } = await dumpOf(page);
      return Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
    };
    await page.keyboard.press('Shift+F9');
    const window = page.locator('#master-palette');
    await window.locator('.mp-tab').nth(2).click();
    const groups = window.locator('.ng');
    await expect(groups.getByRole('heading', { name: 'Grupos de barras de ligação' })).toBeVisible();
    const canvases = groups.locator('.ng-canvas');
    await expect(canvases).toHaveCount(3);
    const statuses = groups.locator('.mp-canvas-status');
    // (4/4: 8 eighths, 16 16ths and 32 32nds; the eighths beamed by 4)
    await expect(statuses.nth(0)).toHaveAttribute('data-modes', '0 0 0 0 2 0 0 0');
    await expect(statuses.nth(2)).toHaveAttribute('data-modes', /^(\d ){31}\d$/);
    const centre = async (view: number, note: number) => {
      const notes = ((await canvases.nth(view).getAttribute('data-notes')) ?? '').split(' ');
      const [x, y] = notes[note].split(',').map(Number);
      const box = (await canvases.nth(view).boundingBox())!;
      return { x: box.x + x, y: box.y + y };
    };
    const at = async (view: number, note: number) => {
      const { x, y } = await centre(view, note);
      await page.mouse.click(x, y);
    };
    const selector = groups.locator('.ng-selector .pal-cell');
    await expect(selector).toHaveCount(4);
    await expect(selector.first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    // the third eighth clicked: a beam starts there; Also change shorter notes, the sixth eighth: the 16th and the 32nd
    // at its time start one too
    await at(0, 2);
    await expect(statuses.nth(0)).toHaveAttribute('data-modes', '0 0 2 0 2 0 0 0');
    await groups.getByLabel('Altere também notas de menor valor').check();
    await at(0, 5);
    await expect(statuses.nth(0)).toHaveAttribute('data-modes', '0 0 2 0 2 2 0 0');
    await expect(statuses.nth(1)).toHaveAttribute('data-modes', /^(\d ){10}2 /);
    await page.screenshot({ path: 'test-results/beam-groups-1600.png' });
    // Add, and the cell added applied: the time signature with those groups (as the real app's g01.mscz)
    const times = window.locator('.mp-scroll .pal-grid');
    const timeCount = await times.locator('.pal-cell').count();
    await window.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(times.locator('.pal-cell')).toHaveCount(timeCount + 1);
    await times.locator('.pal-cell').last().click();
    await expect.poll(async () => (await mscx()).includes('<Node pos="20" action="273"/>')).toBe(true);
    expect(await mscx()).toContain('<Node pos="8" action="273"/>');
    // the keyboard: the first 16th focused, the arrows to the fourth, Enter: a beam starts there
    await canvases.nth(1).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(statuses.nth(1)).toHaveText(/^4\/16 · /);
    await page.keyboard.press('Enter');
    await expect(statuses.nth(1)).toHaveAttribute('data-modes', /^0 0 0 2 /);
    // "Break inner beams (16th)" dragged to the second 16th
    const icon = (await selector.nth(3).boundingBox())!;
    const to = await centre(1, 1);
    await page.mouse.move(icon.x + icon.width / 2, icon.y + icon.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
    await expect(statuses.nth(1)).toHaveAttribute('data-modes', /^0 4 0 2 /);
    // Reset: the groups of the cell chosen
    await groups.getByRole('button', { name: 'Redefinir' }).click();
    await expect(statuses.nth(1)).toHaveAttribute('data-modes', /^0 0 0 0 2 /);
    await times.locator('.pal-cell').last().click({ button: 'right' });
    await page.locator('.pop').getByRole('menuitem', { name: 'Excluir' }).click();
    await page.getByRole('button', { name: 'Sim' }).click();
    await expect(times.locator('.pal-cell')).toHaveCount(timeCount);

    // The three screens: the examples within the window, scrolled sideways when wider
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await expect(canvases.nth(2)).toBeVisible();
      await groups.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/beam-groups-${size.width}.png` });
      const box = (await window.boundingBox())!;
      const examples = (await groups.locator('.ng-examples').boundingBox())!;
      expect(examples.x + examples.width).toBeLessThanOrEqual(box.x + box.width);
      expect((await groups.getByRole('button', { name: 'Redefinir' }).boundingBox())!.height).toBeGreaterThanOrEqual(size.width < 1100 ? 44 : 32);
    }
    expect(errors).toEqual([]);
  });

  // Item L10g9: the Master palette's Symbols (SymbolDialog): All symbols in the score's font, a cell applied, the
  // search, a font of its own, System flag, the keyboard, another range (each keeps its own fields), and the three screens
  test('Master palette: Symbols', async ({ page }) => {
    test.setTimeout(240_000);
    page.setDefaultTimeout(30_000);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await start(page);
    await page.locator('#file').setInputFiles('tests/fixtures/note-input/recorded.mscz');
    await expect(page.locator('canvas.page[data-drawn]')).toHaveCount(2, { timeout: 60_000 });
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    const symbols = async () => {
      const { files } = await dumpOf(page);
      const text = Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!], 'latin1').toString('utf8');
      return [...text.matchAll(/<Symbol>[\s\S]*?<\/Symbol>/g)].map((m) => m[0].replace(/\s+/g, ' ').replace(/ <eid>.*?<\/eid>/, ''));
    };
    await page.keyboard.press('Shift+F9');
    const window = page.locator('#master-palette');
    const tab = window.locator('.mp-tab').last();
    await expect(tab).toHaveText('Símbolos');
    await tab.click();
    const range = window.locator('.mps-range');
    await expect(range).toHaveValue(await range.locator('option').first().getAttribute('value') as string);
    await expect(range.locator('option').first()).toHaveText('All symbols');
    await expect(window.locator('#mps-font')).toHaveValue('1');
    await expect(window.locator('#mps-font option:checked')).toHaveText('Leland');
    const grid = window.locator('.mps-grid');
    const first = grid.locator('.pal-cell').first();
    await expect(first.locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    const all = Number(await window.locator('.mps').getAttribute('data-cells'));
    expect(all).toBeGreaterThan(2500);
    // (only the rows in view are made)
    expect(await grid.locator('.pal-cell').count()).toBeLessThan(200);
    await page.screenshot({ path: 'test-results/master-symbols-1600.png' });
    // a cell clicked: the symbol in the score's font on the note selected; the cell selected
    await first.click();
    await expect.poll(symbols).toEqual(['<Symbol> <name>accdnRH3RanksPiccolo</name> <font>Leland</font> </Symbol>']);
    await expect(first).toHaveAttribute('aria-selected', 'true');
    // the search: the names in the app's language, in any case; nothing found says so
    await window.locator('.mps-search').fill('SUSTENIDO');
    await expect.poll(async () => Number(await window.locator('.mps').getAttribute('data-cells'))).toBeLessThan(all);
    const found = Number(await window.locator('.mps').getAttribute('data-cells'));
    expect(found).toBeGreaterThan(10);
    for (const name of await grid.locator('.pal-cell').evaluateAll((cells) => cells.slice(0, 20).map((c) => c.getAttribute('aria-label') ?? '')))
      expect(name.toLowerCase()).toContain('sustenido');
    await window.locator('.mps-search').fill('qqzzqq');
    await expect(window.locator('.mps-none')).toBeVisible();
    await window.getByRole('button', { name: 'Limpar' }).click();
    await expect(window.locator('.mps')).toHaveAttribute('data-cells', String(all));
    // the font Bravura, System flag on: the cell applied in that font (the flag, against the real app: check-palettes.mjs, y02)
    await window.locator('#mps-font').selectOption({ label: 'Bravura' });
    await expect(grid.locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
    await window.getByLabel('Indicador de Sistema').check();
    // the keyboard: the second cell, Enter
    await grid.locator('.pal-cell').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(grid.locator('.pal-cell').nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await symbols()).filter((s) => s.includes('accdnRH3RanksClarinet') && s.includes('Bravura')).length).toBe(1);
    // another range: its own fields (the score's font, no flag); back to All symbols, its own kept
    await range.selectOption({ label: 'Analytics' });
    await expect(window.locator('.mps')).toHaveAttribute('data-cells', '12');
    await expect(window.locator('#mps-font option:checked')).toHaveText('Leland');
    await expect(window.getByLabel('Indicador de Sistema')).not.toBeChecked();
    await range.selectOption({ label: 'All symbols' });
    await expect(window.locator('#mps-font option:checked')).toHaveText('Bravura');
    await expect(window.getByLabel('Indicador de Sistema')).toBeChecked();

    // The three screens: the window within the screen, the cells drawn, the controls large enough
    for (const size of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await expect(window).toBeVisible();
      if (size.width < 600) await expect(window.locator('.mp-choose')).toHaveValue(String((await window.locator('.mp-choose option').count()) - 1));
      await expect(grid.locator('.pal-cell').first().locator('.pal-icon')).toHaveAttribute('style', /blob:/);
      await page.screenshot({ path: `test-results/master-symbols-${size.width}.png` });
      const box = (await window.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      for (const control of [window.getByRole('button', { name: 'Limpar' }), window.locator('#mps-font'), window.locator('.mps-search')]) {
        const r = (await control.boundingBox())!;
        expect(r.height).toBeGreaterThanOrEqual(size.width < 1100 ? 44 : 32);
        expect(r.x + r.width).toBeLessThanOrEqual(box.x + box.width);
      }
    }
    expect(errors).toEqual([]);
  });

  // Item L11: the guide "Your first score", walked through to the end on the three screens: it opens by itself on the
  // first visit, each step points at its element and waits for it to be done (the keys on a computer, the fingers on a
  // tablet and a phone), up to the score saved and exported; then it does not open by itself again, and Help opens it.
  for (const screen of [
    { name: 'computer', viewport: { width: 1600, height: 1000 }, touch: false },
    { name: 'tablet', viewport: { width: 820, height: 1180 }, touch: true },
    { name: 'phone', viewport: { width: 390, height: 844 }, touch: true },
  ]) {
    test(`the guide "Your first score", to the end, on the ${screen.name}`, async ({ browser }) => {
      test.setTimeout(240_000);
      const context = await browser.newContext({
        locale: 'pt-BR',
        viewport: screen.viewport,
        hasTouch: screen.touch,
        isMobile: screen.touch && screen.viewport.width < 600,
        acceptDownloads: true,
      });
      await context.addInitScript(() => {
        delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
        // (a browser driven by a test is not a first visit: this one asks for it)
        localStorage.setItem('leve.guideTest', '1');
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20_000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await start(page);
      const tip = page.locator('.g-tip');
      const spot = page.locator('.g-spot:not(.off)');
      let shot = 0;
      const atStep = async (step: string) => {
        await expect(tip).toHaveAttribute('data-step', step, { timeout: 30_000 });
        await expect(tip).not.toHaveAttribute('data-done', '');
        await page.screenshot({ path: `test-results/guide-${screen.name}-${String((shot += 1)).padStart(2, '0')}-${step}.png` });
      };
      /** The ring is around `target` */
      const ringed = async (target: Locator) => {
        const box = (await target.boundingBox())!;
        await expect
          .poll(async () => {
            const ring = await spot.boundingBox();
            // (a target at the screen's edge pulls the ring in: it holds the target's middle)
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
            return !!ring && ring.x <= x && ring.y <= y && ring.x + ring.width >= x && ring.y + ring.height >= y;
          })
          .toBe(true);
      };
      /** The balloon never covers what it points at (a phone's sheet keeps to the other edge) */
      const clear = async (target: Locator) => {
        const box = (await target.boundingBox())!;
        const balloon = (await tip.boundingBox())!;
        const overlap = Math.min(box.y + box.height, balloon.y + balloon.height) - Math.max(box.y, balloon.y);
        const across = Math.min(box.x + box.width, balloon.x + balloon.width) - Math.max(box.x, balloon.x);
        expect(overlap <= 0 || across <= 0).toBe(true);
      };
      const press = (target: Locator) => target.click();
      const menu = async (...path: RegExp[]) => {
        if (await page.locator('#menubar').isVisible()) await page.locator('#menubar').getByRole('menuitem', { name: path[0] }).click();
        else {
          await page.locator('#menu1').click();
          await page.getByRole('menuitem', { name: path[0] }).filter({ visible: true }).click();
        }
        for (const name of path.slice(1)) await page.getByRole('menuitem', { name }).filter({ visible: true }).first().click();
      };

      // The first visit: the welcome, in the corner, with no veil; the strip on Home
      await atStep('welcome');
      await expect(tip.getByRole('heading')).toHaveText('Sua primeira partitura');
      await expect(spot).toHaveCount(0);
      await expect(page.locator('#guide-strip')).toBeVisible();
      await tip.getByRole('button', { name: 'Começar' }).click();

      // 1: New score
      await atStep('new');
      await expect(tip).toContainText('1 de 11');
      await ringed(page.locator('#new-score'));
      await clear(page.locator('#new-score'));
      await press(page.locator('#new-score'));
      // 2: the instrument (the search, then the arrow, then Next)
      await atStep('instrument');
      const dialog = page.locator('#inst-dlg');
      await ringed(dialog.locator('.inst-cols .inst-search'));
      await dialog.locator('.inst-cols .inst-search').fill('Piano');
      await dialog.getByRole('listbox', { name: 'Instrumentos' }).locator('.inst-row', { has: page.locator('.inst-name', { hasText: /^Piano$/ }) }).click();
      await ringed(dialog.locator('.inst-add'));
      await dialog.locator('.inst-add').click();
      await ringed(dialog.locator('.ns-next'));
      await dialog.locator('.ns-next').click();
      // 3: title, key and time signature
      await atStep('info');
      await ringed(dialog.locator('.ns-title input'));
      await dialog.locator('.ns-title input').fill('Minha música');
      await dialog.locator('.ns-key').selectOption({ index: 1 });
      await dialog.locator('input[type="number"][id^="ns-timesig-n"]').fill('3');
      await ringed(dialog.locator('.dlg-foot .btn.primary'));
      await dialog.locator('.dlg-foot .btn.primary').click();
      // 4: note input
      await atStep('input');
      const pencil = page.locator(screen.viewport.width < 600 ? '.tp [data-a="note-input"]' : '#notes > button:first-child');
      await ringed(pencil);
      await clear(pencil);
      if (screen.touch) await press(pencil);
      else await page.keyboard.press('n');
      // 5: four notes, counted
      await atStep('notes');
      const keys = page.locator('#note-keys');
      if (screen.touch) {
        await ringed(keys.locator('.knotes'));
        await clear(keys.locator('.knotes'));
      } else {
        await ringed(page.locator('#notes [data-a="pad-note-4"]'));
      }
      for (const letter of ['c', 'd', 'e', 'f']) {
        if (screen.touch) await press(keys.locator(`[data-key="${letter}"]`));
        else await page.keyboard.press(letter);
        if (letter === 'd') await expect(tip).toContainText('2 de 4');
      }
      // 6: another duration and a rest
      await atStep('durations');
      await ringed(page.locator('#notes [data-a="pad-note-8"]'));
      if (screen.touch) {
        await press(keys.locator('.knotes [data-a="rest"]'));
        await press(page.locator('#notes [data-a="pad-note-8"]'));
        await press(keys.locator('[data-key="g"]'));
      } else {
        for (const key of ['0', '4', 'g']) await page.keyboard.press(key);
      }
      // 7: the note up, and an octave
      await atStep('pitch');
      if (screen.touch) {
        await ringed(page.locator('#key-up'));
        await press(page.locator('#key-up'));
        await press(keys.locator('[data-a="pitch-up-octave"]'));
      } else {
        await expect(spot).toHaveCount(0);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Control+ArrowUp');
      }
      // 8: a measure more
      await atStep('measures');
      if (screen.touch) await menu(/^Adicionar/, /^Compassos/, /^Inserir um compasso no final/);
      else await page.keyboard.press('Control+b');
      // 9: play
      await atStep('play');
      await ringed(page.locator('#play'));
      if (screen.touch) await press(page.locator('#play'));
      else {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Space');
      }
      // 10: save (the download, without the browser's save dialog)
      await atStep('save');
      const saved = page.waitForEvent('download');
      if (screen.touch) await menu(/^Arquivo/, /^Salvar( Ctrl\+S)?$/);
      else await page.keyboard.press('Control+s');
      expect((await saved).suggestedFilename()).toBe('Minha música.mscz');
      // 11: export as PDF
      await atStep('export');
      const exportButton = page.locator(screen.viewport.width < 600 ? '.head .exp' : '.tool .btn.exp');
      await ringed(exportButton);
      await press(exportButton);
      const exportDialog = page.locator('#export-dlg');
      await expect(exportDialog).toBeVisible();
      // (the balloon goes inside the dialog, which makes the rest of the page inert)
      await expect(exportDialog.locator('.g-tip')).toHaveCount(1);
      const exported = page.waitForEvent('download');
      await exportDialog.locator('.dlg-foot .btn.primary').click();
      expect((await exported).suggestedFilename()).toMatch(/\.pdf$/);
      // The end: the saved score's name, ringed without the veil
      await atStep('end');
      await expect(tip).toContainText('Minha música.mscz');
      await expect(page.locator('.g-spot.bare')).toHaveCount(1);
      await tip.getByRole('button', { name: 'Concluir' }).click();
      await expect(tip).toHaveCount(0);

      // It does not come back by itself; Help opens it again, and the strip's cross hides the strip
      await page.reload();
      await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
      await page.waitForTimeout(500);
      await expect(tip).toHaveCount(0);
      await menu(/^Ajuda/, /^Guia: sua primeira partitura/);
      await atStep('welcome');
      await tip.getByRole('button', { name: 'Pular' }).click();
      await expect(tip).toHaveCount(0);
      await expect(page.locator('#guide-strip')).toBeVisible();
      await page.locator('#guide-strip-hide').click();
      await expect(page.locator('#guide-strip')).toBeHidden();
      expect(errors).toEqual([]);
      await context.close();
    });
  }

  // Item L11: the guide in the seven languages: every step has its texts, with the app's own names put in
  test('the guide "Your first score" in the seven languages', async ({ browser }) => {
    for (const locale of ['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN']) {
      const context = await browser.newContext({ locale, viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      await page.goto(url);
      await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
      await page.locator('.home-only [data-home-page="learn"]').click();
      await page.locator('[data-home="learn"] [data-guide-open]').click();
      const tip = page.locator('.g-tip');
      await expect(tip).toHaveAttribute('data-step', 'welcome');
      const seen = new Set<string>();
      for (let step = 0; step <= 12; step += 1) {
        const text = (await tip.innerText()).trim();
        expect(text, `${locale}, step ${step}`).not.toMatch(/\{\w+\}|undefined/);
        seen.add(await tip.getByRole('heading').innerText());
        if (step < 12) await tip.locator('.g-foot .btn.primary').click();
      }
      expect(await tip.getAttribute('data-step')).toBe('end');
      expect(seen.size, locale).toBe(13);
      await context.close();
    }
  });

  // Item L10q: Plugins > Manage plugins…, Home > Plugins (search, category, the panel, Enable and Disable) and Color
  // Notes run from the Plugins menu through the plugin API, undone as one change
  test('Plugins: Home > Plugins and Color Notes', async ({ browser }) => {
    const page = await downloadingPage(browser);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const menu = page.getByRole('menu', { name: 'Plugins', exact: true });
    const plugins = async () => {
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      await expect(menu).toBeVisible();
    };
    // No plugin is enabled at first (the desktop's): the menu has only Manage plugins…
    await plugins();
    await expect(menu.getByRole('menuitem')).toHaveText(['Gerenciar plugins...']);
    await menu.getByRole('menuitem', { name: 'Gerenciar plugins...' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    const home = page.locator('[data-home="plugins"]');
    await expect(home).toBeVisible();
    await expect(page.locator('[data-home-page="plugins"]').first()).toHaveAttribute('aria-current', 'page');
    await expect(home.getByRole('heading', { name: 'Plugins', exact: true })).toBeVisible();
    const enabled = home.getByRole('region', { name: 'Habilitadas' });
    const disabled = home.getByRole('region', { name: 'Desabilitadas' });
    await expect(enabled).toBeHidden();
    await expect(disabled.locator('.plug-name')).toHaveText([
      'Color Notes', 'Courtesy Accidentals', 'Lilypond Lyrics', 'Mirror Intervals', 'Note Names', 'Retrograde', 'Tuning and temperaments',
    ]);
    // Each picture downloaded and shown
    await expect.poll(() => disabled.locator('img').evaluateAll((images) => images.every((i) => (i as HTMLImageElement).naturalWidth === 512))).toBe(true);

    // The search (the name, any case), and one that leaves nothing
    const search = home.getByRole('searchbox', { name: 'Procurar plugins' });
    await search.fill('NOTE');
    await expect(disabled.locator('.plug-name')).toHaveText(['Color Notes', 'Note Names']);
    await search.fill('zzz');
    await expect(disabled).toBeHidden();
    await expect(home.locator('.none')).toHaveText('Nenhum plugin corresponde a “zzz”.');
    await search.fill('');
    // The category
    const category = home.getByRole('combobox', { name: 'Categoria' });
    await expect(category.locator('option')).toHaveText(['Todos', 'Ferramentas de composição/arranjo', 'Cor das notas', 'Reproduzir', 'Letra']);
    await category.selectOption({ label: 'Letra' });
    await expect(disabled.locator('.plug-name')).toHaveText(['Lilypond Lyrics']);
    await category.selectOption({ label: 'Todos' });
    await expect(disabled.locator('.plug')).toHaveCount(7);
    await expect(home.getByRole('button', { name: 'Recarregar plugins' })).toBeVisible();

    // A plugin's panel: its description, version and shortcut; Escape closes it, the focus back on the card
    const card = disabled.getByRole('button', { name: 'Color Notes' });
    await card.click();
    const panel = home.getByRole('region', { name: 'Color Notes' });
    await expect(panel).toBeVisible();
    await expect(card).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toContainText('This plugin colors notes in the selection depending on their pitch as per the Boomwhackers convention');
    await expect(panel.locator('.plug-info')).toHaveText(/Versão:\s*3\.5\s*Atalho:\s*Não definido/);
    // (item L10q4: Edit shortcut opens the shortcut's dialog; an app's plugin has no Remove)
    await expect(panel.getByRole('button', { name: 'Editar atalho' })).not.toHaveAttribute('aria-disabled', 'true');
    await expect(panel.getByRole('button', { name: 'Remover' })).toBeHidden();
    await expect(panel.getByRole('button', { name: 'Habilitar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(card).toBeFocused();
    // Enable: the plugin moves to Enabled, kept for the next visit
    await card.click();
    await panel.getByRole('button', { name: 'Habilitar' }).click();
    await expect(panel).toBeHidden();
    await expect(enabled.locator('.plug-name')).toHaveText(['Color Notes']);
    await expect(disabled.locator('.plug')).toHaveCount(6);
    await expect(enabled.getByRole('button', { name: 'Color Notes' })).toBeFocused();
    expect(await page.evaluate(() => localStorage.getItem('leve.plugins'))).toBe('["musescore://extensions/colornotes"]');
    // And Tuning and temperaments, enabled (item L10q7: every plugin of the app runs; once the one the app could not run
    // yet, shown off)
    await disabled.getByRole('button', { name: 'Tuning and temperaments' }).click();
    await home.getByRole('region', { name: 'Tuning and temperaments' }).getByRole('button', { name: 'Habilitar' }).click();
    await expect(enabled.locator('.plug-name')).toHaveText(['Color Notes', 'Tuning and temperaments']);

    // The Plugins menu: the enabled ones by category
    await page.getByRole('navigation', { name: 'Áreas' }).getByRole('button', { name: 'Partitura' }).click();
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await plugins();
    await expect(menu.getByRole('menuitem')).toHaveText(['Gerenciar plugins...', 'Cor das notas', 'Reproduzir']);
    await menu.getByRole('menuitem', { name: 'Reproduzir' }).click();
    await expect(page.getByRole('menuitem', { name: 'Tuning and temperaments' })).not.toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    // Color Notes without a selection: the whole score colored by pitch, one change, then nothing selected
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    await expect(undo).toBeDisabled();
    // (without the elements' ids, which a save gives the elements without one at random)
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const before = await mscx();
    await plugins();
    await menu.getByRole('menuitem', { name: 'Cor das notas' }).click();
    await page.getByRole('menuitem', { name: 'Color Notes' }).click();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    const colored = await mscx();
    // (the Boomwhackers colors: C #e21c48, D #f99d1c, E #fff32b, G #009c95...)
    const colors = new Set([...colored.matchAll(/<color r="(\d+)" g="(\d+)" b="(\d+)" a="255"\/>/g)].map((m) => m.slice(1).join(',')));
    expect(colors.size).toBeGreaterThanOrEqual(5);
    for (const color of colors) {
      expect(['226,28,72', '242,102,34', '249,157,28', '255,204,51', '255,243,43', '188,216,95', '98,188,71', '0,156,149', '0,113,187', '94,80,161', '141,91,166', '207,62,150', '0,0,0']).toContain(color);
    }
    // (the selection the plugin made with select-all, dropped by its escape)
    await expect(page.locator('#status')).toHaveText('triumph.mscz: 3 páginas');
    // The engine lets the tab go (another shown), and it comes back with the plugin run again (its script kept with the
    // change)
    await openShort(page, 'tests/fixtures/note-input/base.mscz');
    await page.evaluate(() => (window as unknown as { leveDropKept(): Promise<void> }).leveDropKept());
    const tab = page.getByRole('tab', { name: /triumph/ });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’', { timeout: 30_000 });
    expect(await mscx()).toBe(colored);
    // Undo: the score as it was
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).toBe(before);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // Item L10q2: the plugins without a window that use the rest of the API (Cursor, newElement, Note.add, the enums,
  // curScore.parts and the staves): Courtesy Accidentals > Remove and Add (their .js) and Note Names (its QML read as
  // a script), on a score with accidentals; the numbers are those of the prototype (the same files, byte for byte)
  test('Plugins: Courtesy Accidentals and Note Names', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() =>
      localStorage.setItem('leve.plugins', '["musescore://extensions/courtesy_accidentals","musescore://extensions/v1/note_names/notenames.qml"]'),
    );
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    await openShort(page, 'tests/fixtures/import-names/real-pt-ms1-flute.mscz.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const count = (text: string, tag: string) => text.split(`<${tag}>`).length - 1;
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const run = async (...path: string[]) => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+a');
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      let menu = page.getByRole('menu', { name: 'Plugins', exact: true });
      for (const item of ['Ferramentas de composição/arranjo', ...path]) {
        await menu.getByRole('menuitem', { name: item, exact: true }).click();
        menu = page.getByRole('menu', { name: item, exact: true });
      }
    };
    const before = await mscx();
    expect([count(before, 'Accidental'), count(before, 'Text')]).toEqual([52, 0]);
    // Remove: the accidentals the key and the measure already give go
    await run('Courtesy Accidentals', 'Remove');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    await expect.poll(async () => count(await mscx(), 'Accidental')).toBe(8);
    // Add: the courtesy ones after a barline come back (two in this score)
    await run('Courtesy Accidentals', 'Add');
    await expect.poll(async () => count(await mscx(), 'Accidental')).toBe(10);
    // Note Names: a staff text with the name over each note (the plugin's own undo name)
    await run('Note Names');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Add note names selection’');
    const named = await mscx();
    expect(count(named, 'Text')).toBe(52);
    // (the 8 notes with an accidental named with it: C♯, C♭, C♯♯...)
    expect(named.match(/<text>C<\/text>/g)).toHaveLength(44);
    // Each one a change of its own: three undos give the score back
    await page.locator('#score').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).toBe(before);
    expect(errors).toEqual([]);
    await context.close();
  });

  test('Plugins: Retrograde', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => localStorage.setItem('leve.plugins', '["musescore://extensions/v1/new_retrograde/newretrograde.qml"]'));
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    // A score with a tuplet, an acciaccatura, ties, dynamics and a full-measure rest
    await openShort(page, 'tests/fixtures/rich-fixture.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const before = await mscx();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    await page.getByRole('menu', { name: 'Plugins', exact: true }).getByRole('menuitem', { name: 'Ferramentas de composição/arranjo', exact: true }).click();
    const tools = page.getByRole('menu', { name: 'Ferramentas de composição/arranjo', exact: true });
    await expect(tools.getByRole('menuitem')).toHaveText(['Retrograde']);
    await expect(tools.getByRole('menuitem', { name: 'Retrograde', exact: true })).not.toHaveAttribute('aria-disabled', 'true');
    await tools.getByRole('menuitem', { name: 'Retrograde', exact: true }).click();
    // One change with the plugin's name, also for the full-measure rests, grace notes and ties it makes by cmd()
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Retrograde selection’');
    // The same file as the desktop's (the prototype's, without the elements' ids)
    const expected = readFileSync('tests/fixtures/plugins/retrograde-rich-fixture.mscx', 'utf8').replace(/\r\n/g, '\n');
    // (read as the dump reads the file's bytes)
    const expectedBytes = Buffer.from(expected, 'utf8').toString('latin1');
    await expect.poll(mscx).toBe(expectedBytes);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    // Undo gives the score back; the undone annotations come back in another order in their segment (the rehearsal mark
    // before the dynamic), as in the desktop (the prototype's file after the same undo is this one)
    const lines = (text: string) => text.split('\n').sort();
    expect(lines(await mscx())).toEqual(lines(before));
    expect(errors).toEqual([]);
    await context.close();
  });

  // Item L10q3: the plugins with a window: Mirror Intervals and Courtesy Accidentals > Configure, each window drawn by
  // the app with the plugin's texts, its button that acts running the plugin with the window's controls; the files are
  // the prototype's (the same steps there, without the elements' ids)
  test('Plugins: Mirror Intervals and Courtesy Accidentals > Configure', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() =>
      localStorage.setItem('leve.plugins', '["musescore://extensions/courtesy_accidentals","musescore://extensions/v1/intervals/mirror-intervals-3.qml"]'),
    );
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    await openShort(page, 'tests/fixtures/import-names/real-pt-ms1-flute.mscz.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const prototype = (name: string) => Buffer.from(readFileSync(`tests/fixtures/plugins/${name}.mscx`, 'utf8').replace(/\r\n/g, '\n'), 'utf8').toString('latin1');
    const count = (text: string) => text.split('<Accidental>').length - 1;
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const choose = async (...path: string[]) => {
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      let menu = page.getByRole('menu', { name: 'Plugins', exact: true });
      for (const item of ['Ferramentas de composição/arranjo', ...path]) {
        await menu.getByRole('menuitem', { name: item, exact: true }).click();
        menu = page.getByRole('menu', { name: item, exact: true });
      }
    };
    const selectAll = async () => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+a');
    };
    const before = await mscx();

    // Mirror Intervals: its window, "Pivot" on C; Esc closes it and does nothing
    await selectAll();
    await choose('Mirror Intervals');
    const mirror = page.getByRole('dialog', { name: 'Mirror Intervals' });
    await expect(mirror).toBeVisible();
    const pivot = mirror.getByLabel('Pivot');
    await expect(pivot).toBeFocused();
    await expect(pivot.locator('option')).toHaveText(['G', 'G♯', 'A', 'B♭', 'B', 'C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯']);
    await expect(pivot.locator('option:checked')).toHaveText('C');
    await expect(mirror.locator('.dlg-foot button')).toHaveText(['Cancel', 'Apply']);
    await page.keyboard.press('Escape');
    await expect(mirror).toBeHidden();
    await expect(undo).toBeDisabled();
    // Around E: one change, the prototype's file
    await selectAll();
    await choose('Mirror Intervals');
    await pivot.selectOption({ label: 'E' });
    await mirror.getByRole('button', { name: 'Apply' }).click();
    await expect(mirror).toBeHidden();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    await expect.poll(mscx).toBe(prototype('mirror-intervals-flute-e'));
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).toBe(before);

    // Courtesy Accidentals: Remove (52 → 8 accidentals), then Configure
    await selectAll();
    await choose('Courtesy Accidentals', 'Remove');
    await expect.poll(async () => count(await mscx())).toBe(8);
    await choose('Courtesy Accidentals', 'Configure');
    const configure = page.getByRole('dialog', { name: 'Configure' });
    await expect(configure.getByRole('group', { name: 'Add courtesy accidentals for' })).toBeVisible();
    const nextMeasure = configure.getByRole('radio', { name: 'notes up to the next measure' });
    const nextMeasures = configure.getByRole('radio', { name: 'notes up to the next', exact: true });
    const upTo = configure.getByRole('radio', { name: 'notes up to the', exact: true });
    const dodecaphonic = configure.getByRole('radio', { name: 'all notes (dodecaphonic style)' });
    const bracket = configure.getByRole('checkbox', { name: 'Put accidentals in parenthesis' });
    const endScore = configure.getByRole('checkbox', { name: 'end of the score' });
    const measures = configure.getByRole('spinbutton');
    await expect(nextMeasure).toBeChecked();
    await expect(nextMeasure).toBeFocused();
    await expect(measures).toHaveValue('2');
    // (the three events the plugin turned off, and the end of the score on)
    for (const off of ['next full measure rest', 'next double bar line', 'next rehearsal mark']) await expect(configure.getByRole('checkbox', { name: off })).toBeDisabled();
    await expect(endScore).toBeChecked();
    // The dodecaphonic style has no parentheses
    await dodecaphonic.check();
    await expect(bracket).toBeDisabled();
    await expect(configure.locator('.dlg-foot button')).toHaveText(['Cancelar', 'Add accidentals']);
    // Up to the next 3 measures, in parentheses: the prototype's file
    await nextMeasures.check();
    await expect(bracket).toBeEnabled();
    await measures.fill('3');
    await bracket.check();
    await configure.getByRole('button', { name: 'Add accidentals' }).click();
    await expect(configure).toBeHidden();
    await expect.poll(mscx).toBe(prototype('courtesy-configure-flute-three'));
    const added = await mscx();
    expect(count(added)).toBe(10);

    // The choices are kept for the next time (the plugin's Settings); "notes up to the" with no event: the plugin's
    // message, and nothing done
    await choose('Courtesy Accidentals', 'Configure');
    await expect(nextMeasures).toBeChecked();
    await expect(measures).toHaveValue('3');
    await expect(bracket).toBeChecked();
    await upTo.check();
    await endScore.uncheck();
    await configure.getByRole('button', { name: 'Add accidentals' }).click();
    // (titled as the plugin's window, the message box having no title of its own)
    const message = page.getByRole('dialog', { name: 'Configure' }).filter({ hasText: 'No terminating event selected' });
    await expect(message).toBeVisible();
    await message.getByRole('button', { name: 'OK' }).click();
    await expect(message).toBeHidden();
    expect(await mscx()).toBe(added);
    expect(errors).toEqual([]);
    await context.close();
  });

  // Item L10q6: Lilypond Lyrics, a window that stays open and leaves the score usable; each button runs its own code with
  // the window's controls, which come back as the script left them. The files and the dumped text are the prototype's
  // (the same steps there, without the elements' ids)
  test('Plugins: Lilypond Lyrics', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => localStorage.setItem('leve.plugins', '["musescore://extensions/v1/lilyrics/lilyrics.qml"]'));
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-keys.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const prototype = (name: string) => Buffer.from(readFileSync(`tests/fixtures/plugins/${name}.mscx`, 'utf8').replace(/\r\n/g, '\n'), 'utf8').toString('latin1');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const openIt = async () => {
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      await page.getByRole('menu', { name: 'Plugins', exact: true }).getByRole('menuitem', { name: 'Letra', exact: true }).click();
      await page.getByRole('menu', { name: 'Letra', exact: true }).getByRole('menuitem', { name: 'Lilypond Lyrics', exact: true }).click();
    };
    await openIt();
    const lily = page.getByRole('dialog', { name: 'Lilypond Lyrics' });
    await expect(lily).toBeVisible();
    // Not modal: the score stays usable behind it
    expect(await lily.evaluate((d) => d.matches(':modal'))).toBe(false);
    const text = lily.getByRole('textbox', { name: 'Lilypond Lyrics' });
    await expect(text).toBeFocused();
    await expect(text).toHaveValue('');
    await expect(lily.getByText('Example: Ky -- _ ri -- e~e -- lei -- son __ _ _')).toBeVisible();
    await expect(lily.locator('.pw-tools button')).toHaveText(['Paste', 'Dump', 'Merge', 'Clean', 'Untie', 'Untie all', 'Condense', 'Expand']);
    // (the staff, the voice and the verse read from the selection when it opens: none, so 1)
    for (const name of ['Staff:', 'Voice:', 'Verse:']) await expect(lily.getByLabel(name)).toHaveValue('1');
    await expect(lily.getByRole('checkbox', { name: 'Skip ties' })).toBeChecked();
    await expect(lily.getByRole('checkbox', { name: 'Extender' })).toBeChecked();
    await expect(lily.getByLabel('~')).toHaveValue('1');

    // Paste: the lyrics in the score, one change; the window stays open
    await text.fill('Ky -- ri -- e~e -- lei __ _ son');
    await lily.getByRole('button', { name: 'Paste', exact: true }).click();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    await expect.poll(mscx).toBe(prototype('lilyrics-paste-real-keys'));
    await expect(lily).toBeVisible();
    // Condense and Expand change the text only; Dump writes the score's lyrics, as the prototype's
    await lily.getByRole('button', { name: 'Condense', exact: true }).click();
    await expect(text).toHaveValue('Ky-ri-e~e-lei  son ');
    await lily.getByRole('button', { name: 'Expand', exact: true }).click();
    await expect(text).toHaveValue('Ky -- ri -- e~e -- lei __ _ son');
    await lily.getByRole('button', { name: 'Dump', exact: true }).click();
    await expect(text).toHaveValue('Ky -- ri -- e<sym>lyricsElision</sym><font_face="FreeSerif"/>e -- lei __ _ son');
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    // Esc closes it; opened again, its text is empty (the plugin keeps nothing in 4.7.6)
    await page.keyboard.press('Escape');
    await expect(lily).toBeHidden();
    await openIt();
    await expect(text).toHaveValue('');
    await lily.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(lily).toBeHidden();
    // Undo gives the score back
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();

    // Untie all on a score with a quarter tied to an eighth: the tied eighth deleted, and the quarter left as it is,
    // as in the desktop, where the plugin's "inc-duration-dotted" is not done while its window is open
    await openShort(page, 'tests/fixtures/plugins/lilyrics-ties.mscz');
    await openIt();
    await lily.getByRole('button', { name: 'Untie all', exact: true }).click();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Editar plugin’');
    await expect.poll(mscx).toBe(prototype('lilyrics-untie-all'));
    expect(errors).toEqual([]);
    await context.close();
  });

  // Item L10q7: Tuning and temperaments, a window that stays open, whose own commands (the list, the notes, the offsets,
  // Save, Reset, Undo and Redo) are the plugin's code run in the page, and whose Apply runs applyTemperament with the
  // score (curScore.doLayout and the chords' bbox for the annotations). Every plugin of the app runs: all seven enabled,
  // none is off in the menu. The file is the prototype's (the same steps there, without the elements' ids)
  test('Plugins: Tuning and temperaments', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      if (localStorage.getItem('leve.plugins')) return;
      localStorage.setItem(
        'leve.plugins',
        JSON.stringify([
          'musescore://extensions/colornotes',
          'musescore://extensions/courtesy_accidentals',
          'musescore://extensions/v1/intervals/mirror-intervals-3.qml',
          'musescore://extensions/v1/lilyrics/lilyrics.qml',
          'musescore://extensions/v1/new_retrograde/newretrograde.qml',
          'musescore://extensions/v1/note_names/notenames.qml',
          'musescore://extensions/v1/tuning/tuning.qml',
        ]),
      );
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    await openShort(page, 'tests/fixtures/editor/real-keys.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const prototype = (name: string) => Buffer.from(readFileSync(`tests/fixtures/plugins/${name}.mscx`, 'utf8').replace(/\r\n/g, '\n'), 'utf8').toString('latin1');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const before = await mscx();

    // Every plugin of the app in the menu, none off
    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    const menu = page.getByRole('menu', { name: 'Plugins', exact: true });
    await expect(menu.getByRole('menuitem')).toHaveText(['Gerenciar plugins...', 'Cor das notas', 'Ferramentas de composição/arranjo', 'Letra', 'Reproduzir']);
    const titles: string[] = [];
    for (const category of ['Cor das notas', 'Ferramentas de composição/arranjo', 'Letra', 'Reproduzir']) {
      await menu.getByRole('menuitem', { name: category, exact: true }).hover();
      const sub = page.getByRole('menu', { name: category, exact: true });
      await expect(sub).toBeVisible();
      for (const item of await sub.getByRole('menuitem').all()) {
        titles.push((await item.textContent())!.trim());
        await expect(item).not.toHaveAttribute('aria-disabled', 'true');
      }
    }
    expect(titles).toEqual(['Color Notes', 'Courtesy Accidentals', 'Mirror Intervals', 'Retrograde', 'Note Names', 'Lilypond Lyrics', 'Tuning and temperaments']);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    const openIt = async () => {
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      await menu.getByRole('menuitem', { name: 'Reproduzir', exact: true }).click();
      await page.getByRole('menu', { name: 'Reproduzir', exact: true }).getByRole('menuitem', { name: 'Tuning and temperaments', exact: true }).click();
    };
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await openIt();
    const tuning = page.getByRole('dialog', { name: 'Tuning and temperaments' });
    await expect(tuning).toBeVisible();
    // Not modal: the score stays usable behind it
    expect(await tuning.evaluate((d) => d.matches(':modal'))).toBe(false);
    // Equal at first, chosen and with the keyboard; the list under its three headings
    await expect(tuning.getByRole('radio', { name: 'Equal' })).toBeChecked();
    await expect(tuning.getByRole('radio', { name: 'Equal' })).toBeFocused();
    await expect(tuning.locator('.pw-tuning-head')).toHaveText(['Western tuning systems', 'Arabic modal systems', 'Custom tunings']);
    const offsets = tuning.getByRole('group', { name: 'Pitch offsets' }).getByRole('spinbutton');
    await expect(offsets).toHaveCount(12);
    const values = () => offsets.evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value));
    expect(await values()).toEqual(Array(12).fill('0'));
    const save = tuning.getByRole('button', { name: 'Save', exact: true });
    const reset = tuning.getByRole('button', { name: 'Reset', exact: true });
    const back = tuning.getByRole('button', { name: 'Desfazer', exact: true });
    const forward = tuning.getByRole('button', { name: 'Refazer', exact: true });
    for (const off of [save, reset, back, forward]) await expect(off).toBeDisabled();

    // Pythagorean, root D: the offsets the prototype's window shows; the window's own Undo and Redo
    await tuning.getByRole('radio', { name: 'Pythagorean' }).check();
    const rootNote = tuning.getByRole('group', { name: 'Root note' });
    const pureTone = tuning.getByRole('group', { name: 'Pure tone' });
    await rootNote.getByRole('radio', { name: 'D', exact: true }).click();
    await expect(pureTone.getByRole('radio', { name: 'D', exact: true })).toBeChecked();
    expect(await values()).toEqual(['-3.9', '9.8', '0', '13.7', '3.9', '-5.9', '7.8', '-2', '11.7', '2', '15.6', '5.9']);
    for (const on of [save, reset, back]) await expect(on).toBeEnabled();
    await back.click();
    await expect(rootNote.getByRole('radio', { name: 'C', exact: true })).toBeChecked();
    await expect(forward).toBeEnabled();
    await forward.click();
    await expect(rootNote.getByRole('radio', { name: 'D', exact: true })).toBeChecked();
    // In fifths, the notes go C, G, D...
    await tuning.getByRole('checkbox', { name: 'Display pitches chromatically' }).uncheck();
    await expect(rootNote.locator('.pw-note')).toHaveText(['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'E♭', 'B♭', 'F']);
    expect((await values()).slice(0, 3)).toEqual(['-3.9', '-2', '0']);
    await tuning.getByRole('checkbox', { name: 'Display pitches chromatically' }).check();

    // Vallotti, root E♭, pure tone G, the global offset 2.5, annotated: Apply, one change; the prototype's file
    await tuning.getByRole('radio', { name: 'Vallotti' }).check();
    await rootNote.getByRole('radio', { name: 'E♭', exact: true }).click();
    await pureTone.getByRole('radio', { name: 'G', exact: true }).click();
    const global = tuning.getByRole('spinbutton', { name: 'Global tuning offset:' });
    await global.fill('2.5');
    await global.press('Enter');
    await tuning.getByRole('checkbox', { name: 'Annotate tunings in score' }).check();
    await tuning.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(tuning).toBeHidden();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Add tuning to selection’');
    await expect.poll(mscx).toBe(prototype('tuning-vallotti-real-keys'));

    // Its Settings kept: opened again, Vallotti and the annotation as they were; Esc closes it, nothing done
    await openIt();
    await expect(tuning.getByRole('radio', { name: 'Vallotti' })).toBeChecked();
    await expect(tuning.getByRole('checkbox', { name: 'Annotate tunings in score' })).toBeChecked();
    await expect(rootNote.getByRole('radio', { name: 'E♭', exact: true })).toBeChecked();
    await expect(global).toHaveValue('2.5');
    await page.keyboard.press('Escape');
    await expect(tuning).toBeHidden();
    // Undo gives the score back
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    expect(await mscx()).toBe(before);
    expect(errors).toEqual([]);
    await context.close();
  });

  // Item L10q4: the user's plugins: My Note Names (a copy of Note Names, the folder of the prototype's item 2e5b1)
  // installed from its folder, its picture, its shortcut set in the shortcut's dialog, the question when its shortcut is
  // used while it is disabled, run (the same file as Note Names'), removed; a .mext installed, with the placeholder
  test("Plugins: the user's plugins", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      if (!sessionStorage.getItem('kept')) localStorage.setItem('leve.plugins', '["musescore://extensions/v1/note_names/notenames.qml"]');
      sessionStorage.setItem('kept', '1');
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page);
    const managePlugins = async () => {
      await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
      await page.getByRole('menu', { name: 'Plugins', exact: true }).getByRole('menuitem', { name: 'Gerenciar plugins...' }).click();
    };
    await managePlugins();
    const home = page.locator('[data-home="plugins"]');
    const enabled = home.getByRole('region', { name: 'Habilitadas' });
    const disabled = home.getByRole('region', { name: 'Desabilitadas' });
    await expect(disabled.locator('.plug')).toHaveCount(6);
    // Install from folder: the folder as it is, its plugin found
    await expect(home.getByRole('button', { name: 'Instalar de pasta…' })).toBeVisible();
    await home.locator('input[webkitdirectory]').setInputFiles('tests/fixtures/folders-pref/Plugins/My Note Names');
    await expect(home.locator('.plug-note')).toHaveText('Instalado: My Note Names.');
    await expect(disabled.locator('.plug-name')).toHaveText([
      'Color Notes', 'Courtesy Accidentals', 'Lilypond Lyrics', 'Mirror Intervals', 'My Note Names', 'Retrograde', 'Tuning and temperaments',
    ]);
    // (its own picture, from its folder)
    const card = disabled.getByRole('button', { name: 'My Note Names' });
    await expect.poll(() => card.locator('img').evaluate((i) => (i as HTMLImageElement).src.startsWith('blob:') && (i as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await card.click();
    const panel = home.getByRole('region', { name: 'My Note Names' });
    await expect(panel.locator('.plug-info')).toHaveText(/Versão:\s*1\.0\s*Atalho:\s*Não definido/);
    await expect(panel.getByRole('button', { name: 'Remover' })).toBeVisible();

    // Edit shortcut: the dialog, a key another action has, then Ctrl+Alt+K
    await panel.getByRole('button', { name: 'Editar atalho' }).click();
    const dialog = page.getByRole('dialog', { name: 'Inserir sequência de atalho' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Atalho antigo:')).toHaveValue('');
    const field = dialog.getByLabel('Novo atalho:');
    await expect(field).toBeFocused();
    await page.keyboard.press('Control+z');
    await expect(field).toHaveValue('Ctrl+Z');
    await expect(dialog.locator('.sc-info')).not.toBeEmpty();
    await page.keyboard.press('Control+Alt+k');
    await expect(field).toHaveValue('Ctrl+Alt+K');
    await expect(dialog.locator('.sc-info')).toBeEmpty();
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();
    await expect.poll(async () => JSON.parse((await page.evaluate(() => localStorage.getItem('leve.shortcuts'))) ?? 'null')).toEqual({ 'action://extensions/v1/my note names/mynotenames.qml?action=main': 'Ctrl+Alt+K' });
    await card.click();
    await expect(panel.locator('.plug-info')).toHaveText(/Atalho:\s*Ctrl\+Alt\+K/);
    await page.keyboard.press('Escape');

    // Its shortcut used while it is disabled: the question; No does nothing, Yes enables it and runs it
    await openShort(page, 'tests/fixtures/editor/real-keys.mscz');
    const mscx = async () => Object.entries((await dumpOf(page)).files).find(([n]) => n.endsWith('.mscx'))![1].replace(/<eid>[^<]*<\/eid>/g, '');
    const undo = page.locator('.undo [data-a="action://notation/undo"]');
    const before = await mscx();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+Alt+k');
    const question = page.getByRole('dialog', { name: /My Note Names.*desabilitado/ });
    await expect(question).toBeVisible();
    await expect(question).toContainText('Início > Plugins');
    await question.getByRole('button', { name: 'Não' }).click();
    await expect(undo).toBeDisabled();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Alt+k');
    await question.getByRole('button', { name: 'Sim' }).click();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Add note names selection’');
    const named = await mscx();
    expect(named).not.toBe(before);
    // The same file as the app's Note Names gives (the plugin is its copy)
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    await page.keyboard.press('Control+a');
    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    await page.getByRole('menu', { name: 'Plugins', exact: true }).getByRole('menuitem', { name: 'Ferramentas de composição/arranjo', exact: true }).click();
    const tools = page.getByRole('menu', { name: 'Ferramentas de composição/arranjo', exact: true });
    // (after the app's QML plugins, with its shortcut)
    await expect(tools.getByRole('menuitem')).toHaveText([/^Note Names/, /^My Note Names\s*Ctrl\+Alt\+K/]);
    await tools.getByRole('menuitem', { name: 'Note Names', exact: true }).click();
    await expect(undo).toHaveAttribute('aria-label', 'Desfazer ‘Add note names selection’');
    await expect.poll(mscx).toBe(named);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');

    // A .mext: installed (its manifest's title, the placeholder picture); the same again: already installed
    await managePlugins();
    const fileInput = home.locator('input[type="file"]:not([webkitdirectory])');
    await fileInput.setInputFiles('tests/fixtures/plugins/my-color-notes.mext');
    await expect(home.locator('.plug-note')).toHaveText('Instalado: My Color Notes.');
    const mext = disabled.getByRole('button', { name: 'My Color Notes' });
    await expect(mext.locator('img')).toHaveAttribute('src', /placeholder.*\.webp$/);
    await fileInput.setInputFiles('tests/fixtures/plugins/my-color-notes.mext');
    const already = page.getByRole('dialog', { name: 'A extensão já está instalada.' });
    await expect(already).toBeVisible();
    await already.getByRole('button', { name: 'OK' }).click();
    await expect(disabled.getByRole('button', { name: 'My Color Notes' })).toHaveCount(1);

    // Remove: gone, also after the page is opened again (Reload plugins reading the files)
    await enabled.getByRole('button', { name: 'My Note Names' }).click();
    await home.getByRole('region', { name: 'My Note Names' }).getByRole('button', { name: 'Remover' }).click();
    await expect(home.getByRole('button', { name: 'My Note Names' })).toHaveCount(0);
    await mext.click();
    await home.getByRole('region', { name: 'My Color Notes' }).getByRole('button', { name: 'Remover' }).click();
    await expect(home.getByRole('button', { name: 'My Color Notes' })).toHaveCount(0);
    await page.reload();
    await start(page);
    await managePlugins();
    await home.getByRole('button', { name: 'Recarregar plugins' }).click();
    await expect(home.locator('.plug')).toHaveCount(7);
    expect(errors).toEqual([]);
    await context.close();
  });
});
