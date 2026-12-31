// The pen mode (docs/CANETA.md; leve/src/ink/) in the built page: strokes drawn with trusted pen, finger and mouse events
// become the score expected, and each step undoes. The strokes are made by code (tests/ink/hands.ts), not by a hand.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { expect, webkit, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { preview, type PreviewServer } from 'vite';
import { hand, write, type Truth, type TNote } from '../ink/hands';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { Pen } from '../ink/pen';
import { dice, pan, pinch, type Pan } from '../ink/twoHands';
import { test } from './leveCsp';

/** A blank score: `measures` of 4/4 in G major for one flute, or what `first` says */
const blank = (measures = 16, first = '<key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>', bars: Record<number, string> = {}): Buffer =>
  Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>Estudo</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part></part-list><part id="P1">${Array.from(
      { length: measures },
      (_v, i) => `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>8</divisions>${first}</attributes>`}${bars[i + 1] ?? '<note><rest measure="yes"/><duration>32</duration></note>'}</measure>`,
    ).join('')}</part></score-partwise>`,
  );
const quarter = (step: string, octave: number): string => `<note><pitch><step>${step}</step>${step === 'F' ? '<alter>1</alter>' : ''}<octave>${octave}</octave></pitch><duration>8</duration><type>quarter</type></note>`;

type Base = 1 | 2 | 4 | 8 | 16 | 32;
const n = (x: number, y: number, base: Base, more: Partial<TNote> = {}): TNote => ({ type: 'note', x, heads: [y], base, dots: 0, up: y >= 2, ...more });
const r = (x: number, base: Base, dots: 0 | 1 = 0): Truth => ({ type: 'rest', x, base, dots });
/** Notes under one beam, `step` spaces apart */
let beams = 0;
const beamed = (x: number, step: number, notes: [number, Base, (0 | 1)?][]): Truth[] => {
  beams += 1;
  return notes.map(([y, base, dots = 0], i) => n(x + i * step, y, base, { beam: beams, up: true, dots }));
};

test.describe('light version, the pen mode', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer | undefined;
  let url = '';
  let browser: Browser;
  test.beforeAll(async ({ browser: own }) => {
    browser = own;
    // (INK_URL=<address>: the app published there)
    if (process.env.INK_URL) return void (url = process.env.INK_URL);
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4178, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0];
  });
  test.afterAll(async () => {
    await app?.close();
  });

  /** Draw, from its switch; on a phone the pencil brings it */
  async function turnOn(page: Page): Promise<void> {
    const on = page.locator('#draw-mode button').nth(1);
    // (the score is there a moment before its bars, after a reload)
    await expect(on.or(page.locator('.tp [data-a="note-input"]').first()).filter({ visible: true }).first()).toBeVisible();
    if (!(await on.isVisible())) await page.locator('.tp [data-a="note-input"]').first().click();
    await on.click();
    await expect(page.locator('.ink-bar')).toBeVisible();
  }
  async function start(score: Buffer, options: BrowserContextOptions = {}, draw = true, from = browser): Promise<{ page: Page; pen: Pen; errors: string[] }> {
    const context = await from.newContext({ locale: 'pt-BR', viewport: { width: 1180, height: 820 }, hasTouch: true, ...options });
    // (files are saved as downloads)
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && /^(pen|draw):/.test(message.text())) errors.push(message.text());
    });
    await page.goto(url);
    // (over the internet, and in WebKit, the page is there before its scripts, and a file given then is given to no one)
    if (process.env.INK_URL || from !== browser) await page.waitForLoadState('networkidle');
    await page.locator('#file').setInputFiles({ name: 'estudo.musicxml', mimeType: 'application/octet-stream', buffer: score });
    await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
    await expect(page.locator('#play')).toBeEnabled();
    await expect(page.locator('.page').first()).toBeVisible();
    const pen = new Pen(page);
    if (draw) {
      await turnOn(page);
      await expect.poll(async () => (await pen.state())?.papers.length ?? 0).toBeGreaterThan(0);
      await pen.quiet();
    }
    return { page, pen, errors };
  }
  const mscxOf = async (page: Page): Promise<string> => {
    const mscz = await page.evaluate(async () => (await (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump()).mscz);
    const files = unzipSync(new Uint8Array(Buffer.from(mscz, 'base64')));
    return strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))!]);
  };
  /** The music of the file, measure by measure: "8.:67" a dotted eighth G, "4:r" a quarter rest, "~" tied to the next */
  const music = (mscx: string): string[] => {
    const names: Record<string, string> = { whole: '1', half: '2', quarter: '4', eighth: '8', '16th': '16', '32nd': '32', measure: 'm' };
    return [...mscx.slice(mscx.indexOf('<Staff id="1">', mscx.indexOf('</Part>'))).matchAll(/<Measure[ >][\s\S]*?<\/Measure>/g)].map(([measure]) =>
      [...measure.matchAll(/<(Chord|Rest)>[\s\S]*?<\/\1>/g)]
        .map(([el, kind]) => `${names[/<durationType>(\w+)</.exec(el)![1]]}${/<dots>1</.test(el) ? '.' : ''}:${kind === 'Rest' ? 'r' : [...el.matchAll(/<pitch>(\d+)</g)].map((m) => m[1]).join('+')}${/<Spanner type="Tie">\s*<Tie>/.test(el) ? '~' : ''}`)
        .join(' '),
    );
  };
  const undo = async (page: Page, pen: Pen): Promise<void> => {
    await page.locator('.ink-tools').getByRole('button', { name: 'Desfazer' }).click();
    await pen.quiet();
  };
  /** A touch of the pen out of the measure, over the staff's empty page */
  const tapOut = async (pen: Pen): Promise<void> => {
    const { x, y, sp } = await pen.paper();
    await pen.tap(x + 2 * sp, y - 8 * sp);
    await pen.quiet();
  };

  test('the reference video: two measures written, corrected and copied with the pen, each step undone', async () => {
    const video = process.env.INK_VIDEO;
    if (video) mkdirSync(video, { recursive: true });
    const { page, pen, errors } = await start(blank());
    // (INK_VIDEO=<folder>: at a hand's pace, each picture the browser draws in a file named by its time)
    if (video) {
      pen.pace = 9;
      const cdp = await page.context().newCDPSession(page);
      cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
        writeFileSync(`${video}/${metadata.timestamp!.toFixed(3)}.jpg`, Buffer.from(data, 'base64'));
        void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90 });
    }
    const pause = (ms: number): Promise<void> => (video ? page.waitForTimeout(ms) : Promise.resolve());
    const h = hand(3);
    const steps: string[][] = [music(await mscxOf(page))];
    const original = await mscxOf(page);
    const step = async (measures: string[]): Promise<void> => {
      const now = music(await mscxOf(page));
      const state = (await pen.state())!;
      // (what still waits, for a failure's message)
      const left = JSON.stringify({ music: now.slice(0, 5), ink: state.ink, doubts: state.doubts, papers: state.papers.map((p) => [Math.round(p.x0), Math.round(p.x1), p.cells.map((c) => c.cell.measure)]) });
      expect(now.slice(0, measures.length), left).toEqual(measures);
      steps.push(now);
      await pause(700);
    };
    /** Takes the note of this time of the score and leaves it `by` lines and spaces lower */
    const move = async (tick: number, by: number): Promise<void> => {
      const note = (await pen.notes()).find((o) => o.tick === tick)!;
      const way = Array.from({ length: 9 }, (_v, i) => ({ x: note.x + i * 0.4, y: note.y + ((by * note.sp) / 2) * (i / 8) }));
      await pen.stroke(way);
      await pen.quiet();
      await pause(250);
    };
    const count = (value: string) => expect(page.locator('.ink-count')).toHaveText(value);

    // Measure 1: two eighths and four sixteenths, and a touch out of the measure
    await page.locator('.ink-how .b').nth(2).click();
    await pen.write(await pen.paper(), write(h, [...beamed(2, 2.6, [[3, 8], [2.5, 8]]), ...beamed(8, 2.2, [[3, 16], [2.5, 16], [2, 16], [1.5, 16]])]));
    await count('15');
    await pause(500);
    await tapOut(pen);
    await count('');
    await step(['8:67 8:69 16:67 16:69 16:71 16:72 2:r']);

    // The heights put right: the second eighth one lower, the last sixteenth two higher
    await move(240, 1);
    await step(['8:67 8:67 16:67 16:69 16:71 16:72 2:r']);
    await move(840, -2);
    await step(['8:67 8:67 16:67 16:69 16:71 16:76 2:r']);

    // The lasso around the four sixteenths, and a touch in the empty room copies them
    const four = (await pen.notes()).filter((o) => o.tick >= 480 && o.tick < 960);
    const [x0, x1] = [Math.min(...four.map((o) => o.x)) - 1.1 * four[0].sp, Math.max(...four.map((o) => o.x)) + 1.2 * four[0].sp];
    const [y0, y1] = [Math.min(...four.map((o) => o.y)) - 1.4 * four[0].sp, Math.max(...four.map((o) => o.y)) + 1.3 * four[0].sp];
    await pen.stroke(Array.from({ length: 48 }, (_v, i) => ({ x: (x0 + x1) / 2 + ((x1 - x0) / 2) * Math.cos(-2 + (i / 47) * 6.4) * 1.12, y: (y0 + y1) / 2 + ((y1 - y0) / 2) * Math.sin(-2 + (i / 47) * 6.4) * 1.12 })));
    expect((await pen.quiet()).picked).toBe(4);
    await expect(page.locator('.ink-pick')).toBeVisible();
    await pause(800);
    const free = await pen.paper();
    await pen.tap(free.x + 3 * free.sp, free.y + 2 * free.sp);
    await pen.quiet();
    await step(['8:67 8:67 16:67 16:69 16:71 16:76 16:67 16:69 16:71 16:76 4:r']);
    await move(960, -1);
    await step(['8:67 8:67 16:67 16:69 16:71 16:76 16:69 16:69 16:71 16:76 4:r']);

    // Two sixteenths and an eighth fill the measure
    await pen.write(await pen.paper(), write(h, beamed(1.5, 2.4, [[2, 16], [2.5, 16], [3, 8]])));
    await pause(400);
    await tapOut(pen);
    const first = '8:67 8:67 16:67 16:69 16:71 16:76 16:69 16:69 16:71 16:76 16:71 16:69 8:67';
    await step([first]);

    // Measure 2: a dotted eighth and two thirty-seconds
    await pen.write(await pen.paper(), write(h, beamed(2, 2.8, [[3, 8, 1], [2.5, 32], [2, 32]])));
    await pause(400);
    await tapOut(pen);
    await step([first, '8.:67 32:69 32:71 4:r 2:r']);

    // The tie from the measure before, over the barline
    const [from, to] = [(await pen.notes()).find((o) => o.tick === 1680)!, (await pen.notes()).find((o) => o.tick === 1920)!];
    await pen.stroke(Array.from({ length: 16 }, (_v, i) => ({ x: from.x + 0.5 * from.sp + ((to.x - from.x - from.sp) * i) / 15, y: from.y + (1 + 0.9 * Math.sin((Math.PI * i) / 15)) * from.sp })));
    await pause(400);
    await tapOut(pen);
    await step([`${first}~`, '8.:67 32:69 32:71 4:r 2:r']);

    // Two thirty-seconds and a dotted eighth, a quarter and a quarter rest
    await pen.write(await pen.paper(), write(h, [...beamed(2, 2.4, [[2, 32], [1.5, 32], [1, 8, 1]])]));
    await pause(400);
    await tapOut(pen);
    await step([`${first}~`, '8.:67 32:69 32:71 32:71 32:72 8.:74 2:r']);
    await pen.write(await pen.paper(), write(h, [n(2.5, 3, 4), r(6.5, 4)]));
    await pause(400);
    await tapOut(pen);
    await step([`${first}~`, '8.:67 32:69 32:71 32:71 32:72 8.:74 4:67 4:r']);
    await pause(1500);
    expect((await pen.state())!.ink).toBe(0);
    expect((await pen.state())!.doubts).toEqual([]);

    // Each step undone, back to the file as it was
    if (video) {
      await page.context().close();
      return;
    }
    for (let i = steps.length - 2; i >= 0; i -= 1) {
      await undo(page, pen);
      expect(music(await mscxOf(page)), `step ${i}`).toEqual(steps[i]);
    }
    expect(await mscxOf(page)).toBe(original);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  /** Four measures of all kinds, in what a hand draws for them; heights far from the staff too */
  const LINE: Truth[][] = [
    [n(2.5, 3, 4), ...beamed(6, 2.8, [[2.5, 8], [2, 8]]), n(13, 1, 2, { up: false })],
    [n(3, 2.5, 4, { dots: 1, acc: ['sharp'] }), n(8, 3, 8), r(12, 4), n(16, 1.5, 4, { up: false })],
    [...beamed(2, 2.4, [[3, 16], [2.5, 16], [2, 16], [2.5, 16]]), r(13, 4), n(17, 0, 2, { heads: [2, 3], up: true })],
    [n(4, 2, 1)],
  ];
  const LINE_READ = ['4:67 8:69 8:71 2:74', '4.:70 8:67 4:r 4:72', '16:67 16:69 16:71 16:69 4:r 2:67+71', '1:71'];

  test('both ways to convert write the same file, a whole line at once too; the wait starts again with each stroke', async () => {
    const files: string[] = [];
    const jobs = [
      async (): Promise<void> => {
        // By itself, measure after measure
        const { page, pen, errors } = await start(blank(8));
        const h = hand(5);
        for (const measure of LINE) {
          await pen.write(await pen.paper(), write(h, measure));
          await expect.poll(async () => (await pen.state())!.ink, { timeout: 15_000 }).toBe(0);
          await pen.quiet();
          await page.waitForTimeout(350);
        }
        const mscx = await mscxOf(page);
        expect(music(mscx).slice(0, 4)).toEqual(LINE_READ);
        files.push(mscx);
        // Undone, the file is the one opened
        for (let i = 0; i < 4; i += 1) await undo(page, pen);
        expect(music(await mscxOf(page)).join()).toBe(Array(8).fill('m:r').join());
        expect(errors).toEqual([]);
        await page.context().close();
      },
      async (): Promise<void> => {
        // The four measures in one strip, and the button once: one step to undo
        const { page, pen, errors } = await start(blank(8), { viewport: { width: 1600, height: 1000 } });
        await page.locator('.ink-how .b').nth(2).click();
        await pen.quiet();
        const h = hand(5);
        const before = await mscxOf(page);
        for (const [i, measure] of LINE.entries()) {
          await page.locator('#score').evaluate((desk, by) => void (desk.scrollLeft += by), i ? 480 : 0);
          await page.waitForTimeout(150);
          const at = await pen.paper();
          await pen.write({ x: at.x + at.cells[i].x * at.sp, y: at.y, sp: at.sp }, write(h, measure));
        }
        await page.waitForTimeout(2500);
        expect(await mscxOf(page)).toBe(before);
        expect((await pen.state())!.ink).toBeGreaterThan(30);
        await page.locator('.ink-convert').click();
        await pen.quiet();
        const mscx = await mscxOf(page);
        expect(music(mscx).slice(0, 4)).toEqual(LINE_READ);
        files.push(mscx);
        await undo(page, pen);
        expect(await mscxOf(page)).toBe(before);
        expect(errors).toEqual([]);
        await page.context().close();
      },
      async (): Promise<void> => {
        // A stroke before the wait ends starts it again
        const { page, pen } = await start(blank(4));
        const strokes = write(hand(3), [n(3, 3, 4), n(7, 2, 4)]);
        const at = await pen.paper();
        for (const stroke of strokes) {
          await pen.write(at, [stroke]);
          await page.waitForTimeout(600);
          expect((await pen.state())!.ink).toBeGreaterThan(0);
        }
        expect(music(await mscxOf(page))[0]).toBe('m:r');
        await expect.poll(async () => (await pen.state())!.ink).toBe(0);
        await pen.quiet();
        expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
        await page.context().close();
      },
    ];
    await Promise.all(jobs.map((job) => job()));
    // (each element has an identity of its own, made by chance)
    const plain = (mscx: string): string => mscx.replace(/<eid>[^<]*<\/eid>/g, '');
    expect(plain(files[0])).toBe(plain(files[1]));
  });

  test('100 drawings beside notes move none, 100 times a head is taken leaves no ink', async () => {
    const scale = [['G', 4], ['A', 4], ['B', 4], ['C', 5], ['D', 5], ['E', 5], ['F', 5], ['E', 4]] as [string, number][];
    const bar = (i: number): string => [0, 1, 2, 3].map((k) => quarter(...scale[(i * 3 + k) % 8])).join('');
    const { page, pen, errors } = await start(blank(8, undefined, Object.fromEntries(Array.from({ length: 7 }, (_v, i) => [i + 1, bar(i)]))), { viewport: { width: 1600, height: 1000 } });
    await page.locator('.ink-how .b').nth(2).click();
    await pen.quiet();
    await page.locator('#score').evaluate((desk) => void (desk.scrollLeft = 0));
    await page.waitForTimeout(300);
    const before = await mscxOf(page);
    const box = (await page.locator('#score').boundingBox())!;
    const seen = async () => (await pen.notes()).filter((o) => o.x > box.x + 230 && o.x < box.x + box.width - 60).sort((a, b) => a.x - b.x);
    const around = await seen();
    expect(around.length).toBeGreaterThan(5);
    // A dot, an accidental's line, a stem and a tie begin beside the head
    const beside = [
      (o: (typeof around)[number]) => [{ x: o.x + 1.15 * o.sp, y: o.y }, { x: o.x + 1.25 * o.sp, y: o.y + 0.1 * o.sp }],
      (o: (typeof around)[number]) => Array.from({ length: 8 }, (_v, i) => ({ x: o.x - 1.5 * o.sp, y: o.y + (i / 7 - 0.5) * 2.6 * o.sp })),
      (o: (typeof around)[number]) => Array.from({ length: 8 }, (_v, i) => ({ x: o.x - 0.95 * o.sp, y: o.y + 0.2 * o.sp + (i / 7) * 3 * o.sp })),
      (o: (typeof around)[number]) => Array.from({ length: 10 }, (_v, i) => ({ x: o.x + (0.2 + i * 0.35) * o.sp, y: o.y + (1 + 0.5 * Math.sin((i / 9) * Math.PI)) * o.sp })),
    ];
    for (let i = 0; i < 100; i += 1) await pen.stroke(beside[i % 4](around[i % around.length]));
    const drawn = await pen.quiet();
    expect(drawn.ink).toBe(100);
    expect(await mscxOf(page)).toBe(before);
    for (let i = 0; i < 100; i += 1) await page.keyboard.press('Control+Z');
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    expect(await mscxOf(page)).toBe(before);

    // The head taken and left one line or space away, then back: no ink, and the note is where the pen left it
    for (let i = 0; i < 100; i += 1) {
      const o = (await seen())[Math.floor(i / 2) % around.length];
      const by = i % 2 ? -1 : 1;
      await pen.stroke(Array.from({ length: 6 }, (_v, k) => ({ x: o.x + ((i % 5) - 2) * 0.1 * o.sp, y: o.y + ((k / 5) * by * o.sp) / 2 })));
      const state = await pen.quiet();
      expect(state.ink).toBe(0);
      const now = state.cells.flatMap((c) => c.els).find((e) => e.tick === o.tick)!;
      expect(now.notes[0].line).toBe(o.line + by);
    }
    expect(music(await mscxOf(page))).toEqual(music(before));
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('ink that waits is never lost: at Play, at Save, at Export, at Print, at Click, at another score', async () => {
    const { page, pen, errors } = await start(blank(8));
    await page.locator('.ink-how .b').nth(2).click();
    const h = hand(3);
    // Play: what is sure becomes notes first
    await pen.write(await pen.paper(), write(h, [n(3, 3, 4)]));
    await page.locator('#play').click();
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await page.locator('#play').click();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 2:r');
    // Save: a head with no stem stays as ink, and is told
    await pen.write(await pen.paper(), [...write(h, [n(3, 2, 4)]), [{ x: 8, y: 3.2 }, { x: 8.5, y: 3 }, { x: 9, y: 2.75 }]]);
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
    expect(download.suggestedFilename()).toContain('estudo');
    expect((await pen.quiet()).ink).toBe(1);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
    await expect(page.locator('.ink-say')).toContainText('1 ');
    // Click: the ink left is kept, and is there again with Draw
    await page.locator('#draw-mode button').first().click();
    await expect(page.locator('.ink-layer')).toHaveCount(0);
    await expect(page.locator('.ink-bar')).toHaveCount(0);
    await page.locator('#draw-mode button').nth(1).click();
    await expect(page.locator('.ink-bar')).toBeVisible();
    await expect.poll(async () => (await pen.state())?.ink).toBe(1);
    // Another score, and back
    await page.locator('#file').setInputFiles({ name: 'outra.musicxml', mimeType: 'application/octet-stream', buffer: blank(4) });
    await expect(page.getByRole('tab', { name: /outra/ })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => (await pen.state())?.ink).toBe(0);
    await page.getByRole('tab', { name: /estudo/ }).click();
    await expect.poll(async () => (await pen.state())?.ink, { timeout: 15_000 }).toBe(1);
    // Export
    await pen.quiet();
    const at = await pen.paper();
    await pen.write({ ...at, x: at.x + 14 * at.sp }, write(h, [n(3, 2, 4)]));
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Exportar' })).toBeVisible();
    expect((await pen.quiet()).ink).toBeGreaterThanOrEqual(1);
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the palm, two fingers, a stroke cut off, the zigzag, the full measure and the lasso that does not fit', async () => {
    const { page, pen, errors } = await start(blank(6, undefined, { 2: 'CDEF'.split('').map((s) => quarter(s, 5)).join('') }));
    const h = hand(3);
    const at = await pen.paper();
    // The palm down with the pen draws nothing, and scrolls nothing
    await pen.write(at, write(h, [n(3, 3, 4)]));
    const left = await page.locator('#score').evaluate((desk) => desk.scrollLeft);
    await pen.fingers([Array.from({ length: 10 }, (_v, i) => ({ x: at.x + 300 + i * 12, y: at.y + 160 }))]);
    expect(await page.locator('#score').evaluate((desk) => desk.scrollLeft)).toBe(left);
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 2:r');
    // A stroke the system cuts off is gone, not a note
    const now = await pen.paper();
    await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y)!;
      const send = (type: string, dx: number, buttons: number): boolean => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'pen', isPrimary: true, clientX: x + dx, clientY: y + dx, buttons, pressure: buttons ? 0.5 : 0 }));
      send('pointerdown', 0, 1);
      for (let i = 1; i < 12; i += 1) send('pointermove', i * 4, 1);
      send('pointercancel', 48, 0);
    }, { x: now.x + 60, y: now.y + 10 });
    expect((await pen.quiet()).ink).toBe(0);
    // The canvas of the stroke is over the score only while one is drawn (it left a tablet's score black)
    await expect(page.locator('.ink-live')).toHaveCount(1);
    await expect(page.locator('.ink-live')).toBeHidden();
    // The zigzag over a printed note takes it out; Undo brings it back
    const [note] = await pen.notes();
    await pen.stroke(Array.from({ length: 25 }, (_v, i) => ({ x: note.x - 1.3 * note.sp + (i % 6 < 3 ? i % 6 : 6 - (i % 6)) * 0.9 * note.sp, y: note.y - note.sp + i * 0.08 * note.sp })));
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toMatch(/r$/);
    expect(music(await mscxOf(page))[0]).not.toContain('67');
    await undo(page, pen);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 2:r');
    // A measure that is full takes nothing: the ink stays, and says why
    const full = music(await mscxOf(page))[1];
    const [third, fourth] = (await pen.notes()).slice(-2);
    const mid = (third.x + fourth.x) / 2;
    await pen.stroke([0, 1, 2, 3].map((i) => ({ x: mid - 0.5 * note.sp + i * 0.33 * note.sp, y: note.y - i * 0.12 * note.sp })));
    await pen.stroke(Array.from({ length: 8 }, (_v, i) => ({ x: mid + 0.5 * note.sp, y: note.y - i * 0.45 * note.sp })));
    await page.locator('.ink-convert').click();
    const state = await pen.quiet();
    expect(state.ink).toBe(2);
    expect(state.doubts).toHaveLength(1);
    await expect(page.locator('.ink-ask')).toBeVisible();
    expect(music(await mscxOf(page))[1]).toBe(full);
    await page.locator('.ink-ask .ink-drop').click();
    expect((await pen.quiet()).ink).toBe(0);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('what is in doubt is asked by the ink, and the notes chosen are doubled and erased from their bar', async () => {
    const { page, pen, errors } = await start(blank(6));
    // (a head gone around almost twice, winding in: as much a half note as a quarter note painted in a hurry)
    const wound = Array.from({ length: 50 }, (_v, i) => ({ x: 4 + 0.62 * (1 - i / 98) * Math.cos((i / 49) * 11.3), y: 2.5 + 0.45 * (1 - i / 98) * Math.sin((i / 49) * 11.3) }));
    const stem = Array.from({ length: 30 }, (_v, i) => ({ x: 4.6, y: 2.45 - (3.2 * i) / 29 }));
    const flat = write(hand(44), [n(4, 2.5, 2, { acc: ['flat'] })]).filter((s) => s.every((q) => q.x < 3.35));
    const strokes = [wound, stem, ...flat];
    await page.locator('.ink-how .b').nth(2).click();
    await pen.write(await pen.paper(), strokes);
    await page.locator('.ink-convert').click();
    await pen.quiet();
    const ask = page.locator('.ink-ask');
    await expect(ask).toContainText('Qual destas é?');
    await expect(ask.locator('.ink-choice')).toHaveText(['Mínima ♭', 'Semínima ♭']);
    expect(music(await mscxOf(page))[0]).toBe('m:r');
    await ask.getByRole('button', { name: 'Semínima' }).click();
    await pen.quiet();
    await expect(ask).toBeHidden();
    await expect(page.locator('.ink-count')).toHaveText('');
    const written = music(await mscxOf(page))[0];
    expect(written).toMatch(/^4:\d+ 4:r 2:r$/);
    // The lasso, and its bar
    const lasso = async (): Promise<void> => {
      const [note] = await pen.notes();
      await pen.stroke(Array.from({ length: 40 }, (_v, i) => ({ x: note.x + 2.4 * note.sp * Math.cos((i / 39) * 6.4), y: note.y + 2.6 * note.sp * Math.sin((i / 39) * 6.4) })));
      await pen.quiet();
    };
    const bar = page.locator('.ink-pick');
    await lasso();
    await bar.getByRole('button', { name: 'Duplicar' }).click();
    await pen.quiet();
    const one = written.split(' ')[0];
    expect(music(await mscxOf(page))[0]).toMatch(new RegExp(`^${one} ${one} `));
    await undo(page, pen);
    expect(music(await mscxOf(page))[0]).toBe(written);
    await lasso();
    await bar.getByRole('button', { name: 'Apagar' }).click();
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).not.toMatch(/\d:\d/);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // What the first testers did (videos of 2026-12-28): nobody draws by the rules
  const ring = (x: number, y: number): Pt[] => Array.from({ length: 24 }, (_v, i) => ({ x: x + 0.62 * Math.cos(i * 0.27), y: y + 0.45 * Math.sin(i * 0.27) }));
  const line = (...ends: Pt[]): Pt[] => ends.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_v, j) => ({ x: ends[i].x + ((b.x - ends[i].x) * j) / 11, y: ends[i].y + ((b.y - ends[i].y) * j) / 11 + 0.03 * Math.sin(j) })));
  const arc = (a: Pt, b: Pt, high: number): Pt[] => Array.from({ length: 26 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 25, y: a.y + ((b.y - a.y) * i) / 25 - high * Math.sin((Math.PI * i) / 25) }));
  const byHand = async (page: Page): Promise<void> => page.locator('.ink-how .b').nth(2).click();
  const convert = async (page: Page, pen: Pen): Promise<void> => {
    await page.locator('.ink-convert').click();
    await pen.quiet();
  };
  const slurs = (mscx: string): { slurs: number; ties: number } => ({ slurs: (mscx.match(/<Slur>/g) ?? []).length, ties: (mscx.match(/<Tie>/g) ?? []).length });

  test('drawn by someone who does not mind the rules: stems at the wrong side, heads not painted, lines that do not touch, an x', async () => {
    const { page, pen, errors } = await start(blank(6));
    await byHand(page);
    const at = await pen.paper();
    // Two unpainted quavers under a beam, stems at the left; a half note, its stem at the left; an x and a flagged ring
    await pen.write(at, [
      ring(2, 3), ring(5, 2.5), line({ x: 1.2, y: 2.8 }, { x: 1.2, y: -0.6 }), line({ x: 4.2, y: 2.4 }, { x: 4.3, y: -0.5 }), line({ x: 0.9, y: -0.8 }, { x: 4.6, y: -0.7 }),
      ring(9, 3), line({ x: 8.3, y: 3 }, { x: 8.3, y: -0.4 }),
      line({ x: 11.2, y: 2 }, { x: 12.3, y: 3.1 }), line({ x: 12.3, y: 2 }, { x: 11.2, y: 3 }), ring(14, 2.5), line({ x: 14.8, y: 2.3 }, { x: 14.8, y: -1 }), line({ x: 14.8, y: -1 }, { x: 15.7, y: 0.3 }),
    ]);
    await convert(page, pen);
    expect((await pen.state())!.doubts).toEqual([]);
    const mscx = await mscxOf(page);
    expect(music(mscx)[0]).toMatch(/^8:67 8:69 2:67 8:71 8:r$/);
    expect(mscx).toContain('accidentalDoubleSharp');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a p is asked, not written: one answer makes it the note, the other rubs it out', async () => {
    const { page, pen, errors } = await start(blank(6));
    const before = music(await mscxOf(page));
    const p = [line({ x: 5, y: 1.14 }, { x: 5, y: 3.94 }), line(...([[0, 0.4], [0.2, 0.1], [0.5, 0], [0.85, 0.15], [0.95, 0.5], [0.8, 0.9], [0.45, 1.1], [0, 0.9]] as const).map(([x, y]) => ({ x: 5 + 1.4 * x, y: 1 + 1.4 * y })))];
    const ask = page.locator('.ink-ask');
    // By itself: the hand is still, and nothing was written
    await pen.write(await pen.paper(), p);
    await expect(ask).toContainText('Foi isto que você desenhou?', { timeout: 15000 });
    await expect(ask.locator('.ink-choice')).toHaveCount(1);
    await expect(ask).toContainText('ficam nas Paletas');
    expect(music(await mscxOf(page))).toEqual(before);
    await ask.locator('.ink-drop').click();
    await pen.quiet();
    await expect(ask).toBeHidden();
    expect((await pen.state())!.doubts).toEqual([]);
    // Who did mean a note has it in one tap
    await pen.write(await pen.paper(), p);
    await expect(ask).toBeVisible({ timeout: 15000 });
    await ask.locator('.ink-choice').click();
    await pen.quiet();
    await expect(ask).toBeHidden();
    expect(music(await mscxOf(page))[0]).toMatch(/^[248]:\d+ /);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('slurs and ties on the notes already written, from the head itself, high or over many notes: the notes stay where they are', async () => {
    const { page, pen, errors } = await start(blank(6, undefined, { 1: ['G', 'A', 'A', 'C'].map((step, i) => quarter(step, i === 3 ? 5 : 4)).join('') }));
    const before = music(await mscxOf(page))[0];
    for (const pointer of ['pen', 'mouse'] as const) {
      const notes = await pen.notes();
      const { sp } = notes[0];
      const draw = async (i: number, j: number, high: number): Promise<void> => {
        const [a, b] = [notes[i], notes[j]];
        await pen.stroke(arc(a, b, high * sp), { pointer });
        await page.waitForTimeout(60);
      };
      await byHand(page);
      await draw(0, 3, 4.2);
      await draw(1, 2, 1.1);
      expect((await pen.state())!.ink).toBe(2);
      await convert(page, pen);
      const mscx = await mscxOf(page);
      expect((await pen.state())!.doubts).toEqual([]);
      expect(slurs(mscx)).toEqual({ slurs: 1, ties: 1 });
      expect(music(mscx)[0].replace('~', '')).toBe(before);
      await page.screenshot({ path: test.info().outputPath(`slur-${pointer}.png`) });
      await undo(page, pen);
      expect(slurs(await mscxOf(page))).toEqual({ slurs: 0, ties: 0 });
      await page.getByRole('button', { name: 'Refazer' }).last().click();
      await pen.quiet();
      expect(slurs(await mscxOf(page))).toEqual({ slurs: 1, ties: 1 });
      await undo(page, pen);
    }
    // A note is still moved by its head, by a hand that does not go straight
    const [note] = await pen.notes();
    await pen.stroke(line({ x: note.x, y: note.y }, { x: note.x + 0.7 * note.sp, y: note.y - 1 * note.sp }));
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toMatch(/^4:71 4:69/);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // The measure drawn by the person too: its barline says how long it is, and its time signature may be drawn
  const barAt = (x: number, tilt = 0.15): Pt[] => line({ x: x + tilt, y: -0.4 }, { x, y: 4.3 });
  const byMeasure = async (page: Page, pen: Pen): Promise<void> => {
    await page.locator('.ink-how .b').nth(1).click();
    await pen.quiet();
  };
  /** Each measure's time signature, as the file has it, and its own length when it is another */
  const meters = (mscx: string): string[] =>
    [...mscx.slice(mscx.indexOf('<Staff id="1">', mscx.indexOf('</Part>'))).matchAll(/<Measure([^>]*)>([\s\S]*?)<\/Measure>/g)].map(([, attr, body]) => {
      const sig = /<TimeSig>[\s\S]*?<sigN>(\d+)<\/sigN>\s*<sigD>(\d+)<\/sigD>/.exec(body);
      return `${/len="([^"]+)"/.exec(attr)?.[1] ?? ''}${sig ? `=${sig[1]}/${sig[2]}` : ''}`;
    });

  test('by measure: the barline drawn makes it music, as long as it was written, and what does not fit the time is asked', async () => {
    const { page, pen, errors } = await start(blank(3));
    await byMeasure(page, pen);
    const h = hand(5);
    // Nothing turns into music before the barline, however long one waits
    await pen.write(await pen.paper(), write(h, [n(3, 3, 4), n(7, 2, 4), n(11, 1, 4), n(15, 2, 4)]));
    await page.waitForTimeout(1600);
    expect(music(await mscxOf(page))[0]).toBe('m:r');
    await pen.write(await pen.paper(), [barAt(18.5)]);
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page)).slice(0, 2)).toEqual(['4:67 4:71 4:74 4:71', 'm:r']);
    expect((await pen.state())!.papers[0].cells[0].cell.measure).toBe(1);

    // Three quarters in a measure of four: asked, and the notes are there already
    await pen.write(await pen.paper(), [...write(h, [n(3, 3, 4), n(7, 2, 4), n(11, 1, 4)]), barAt(14.5)]);
    const ask = page.locator('.ink-ask');
    await expect(ask).toContainText('Você escreveu 3/4 num compasso de 4/4');
    await expect(ask.locator('.ink-act')).toHaveText(['Mudar para 3/4 daqui em diante', 'Só este compasso em 3/4', 'Completar com pausas']);
    await pen.quiet();
    expect(music(await mscxOf(page))[1]).toBe('4:67 4:71 4:74 4:r');
    await ask.getByRole('button', { name: 'Só este' }).click();
    await pen.quiet();
    let mscx = await mscxOf(page);
    expect(music(mscx).slice(0, 3)).toEqual(['4:67 4:71 4:74 4:71', '4:67 4:71 4:74', 'm:r']);
    expect(meters(mscx)).toEqual(['=4/4', '3/4', '']);

    // Five quarters, more than there is room for in the time; the last measure, so that one more comes after it
    await pen.write(await pen.paper(), [...write(h, [n(3, 3, 4), n(7, 2, 4), n(11, 1, 4), n(15, 2, 4), n(19, 3, 4)]), barAt(22.5)]);
    await expect(ask).toContainText('Você escreveu 5/4 num compasso de 4/4');
    await expect(ask.locator('.ink-act')).toHaveCount(2);
    await pen.quiet();
    expect(music(await mscxOf(page))[2]).toBe('m:r');
    await ask.getByRole('button', { name: 'Mudar para 5/4' }).click();
    await pen.quiet();
    mscx = await mscxOf(page);
    expect(music(mscx)).toEqual(['4:67 4:71 4:74 4:71', '4:67 4:71 4:74', '4:67 4:71 4:74 4:71 4:67', 'm:r']);
    expect(meters(mscx)[2]).toBe('=5/4');
    expect((await pen.state())!.ink).toBe(0);
    // One step to undo
    await undo(page, pen);
    expect(music(await mscxOf(page))).toEqual(['4:67 4:71 4:74 4:71', '4:67 4:71 4:74', 'm:r']);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('by measure: what is written after the barline goes on to the next measure, a time signature is drawn, and music after is not lost', async () => {
    const { page, pen, errors } = await start(blank(4, undefined, { 4: 'CDEF'.split('').map((s) => quarter(s, 5)).join('') }), { viewport: { width: 1600, height: 1000 } });
    await byMeasure(page, pen);
    const h = hand(5);
    // The time signature: 3/4
    const three = line({ x: 1.2, y: 0.2 }, { x: 2, y: 0 }, { x: 2.3, y: 0.4 }, { x: 1.7, y: 0.9 }, { x: 2.3, y: 1.3 }, { x: 1.9, y: 1.9 }, { x: 1.1, y: 1.85 });
    const four = [line({ x: 1.5, y: 2.1 }, { x: 1.1, y: 3.2 }, { x: 2.4, y: 3.2 }), line({ x: 2, y: 2.6 }, { x: 1.95, y: 4 })];
    // All at once, two measures and the ink of the third
    await pen.write(await pen.paper(), [three, ...four, ...write(h, [n(6, 3, 4), n(10, 2, 4), n(14, 1, 4)]), barAt(17.5), ...write(h, [n(21, 3, 4), n(25, 2, 2)])]);
    await expect.poll(async () => (await pen.state())!.papers[0].cells[0].cell.measure, { timeout: 15_000 }).toBe(1);
    const state = await pen.quiet();
    expect(state.ink).toBe(4);
    let mscx = await mscxOf(page);
    expect(music(mscx).slice(0, 2)).toEqual(['4:67 4:71 4:74', 'm:r']);
    expect(meters(mscx)[0]).toBe('=3/4');
    // The ink that was after it is in the next measure, inside its paper
    await pen.write(await pen.paper(), [barAt(9.5)]);
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    mscx = await mscxOf(page);
    expect(music(mscx).slice(0, 2)).toEqual(['4:67 4:71 4:74', '4:67 2:71']);
    expect((mscx.match(/<pitch>/g) ?? []).length).toBe(9);
    // Shorter, with music after it: this measure alone is the first answer, and the music stays as it is
    const last = music(mscx).slice(3);
    await pen.write(await pen.paper(), [...write(h, [n(3, 3, 2)]), barAt(6.5)]);
    const ask = page.locator('.ink-ask');
    await expect(ask.locator('.ink-act').first()).toHaveText('Só este compasso em 2/4');
    // (going on without an answer: it is not lost, and Convert tells it again)
    await ask.locator('.ink-act').first().click();
    await pen.quiet();
    mscx = await mscxOf(page);
    expect(music(mscx)[2]).toBe('2:67');
    expect(music(mscx).slice(3)).toEqual(last);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a barline drawn while the app converts by itself: gone where the measure is full, asked where it is not', async () => {
    const { page, pen, errors } = await start(blank(3), { viewport: { width: 1600, height: 1000 } });
    const h = hand(5);
    await pen.write(await pen.paper(), [...write(h, [n(3, 3, 4), n(7, 2, 4), n(11, 1, 4), n(15, 2, 4)]), barAt(18.5)]);
    await expect.poll(async () => (await pen.state())!.ink, { timeout: 15_000 }).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page)).slice(0, 2)).toEqual(['4:67 4:71 4:74 4:71', 'm:r']);
    // Drawn a little late, over the printed one
    await pen.write(await pen.paper(), [barAt(0.2)]);
    await expect.poll(async () => (await pen.state())!.ink, { timeout: 15_000 }).toBe(0);
    // Two notes and a barline
    await pen.write(await pen.paper(), [...write(h, [n(3, 3, 4), n(7, 2, 4)]), barAt(10.5)]);
    const ask = page.locator('.ink-ask');
    await expect(ask).toContainText('Você escreveu 2/4 num compasso de 4/4', { timeout: 15_000 });
    await pen.quiet();
    expect(music(await mscxOf(page))[1]).toBe('4:67 4:71 2:r');
    await ask.getByRole('button', { name: 'Completar com pausas' }).click();
    await pen.quiet();
    expect((await pen.state())!.ink).toBe(0);
    expect(music(await mscxOf(page)).slice(0, 3)).toEqual(['4:67 4:71 4:74 4:71', '4:67 4:71 2:r', 'm:r']);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the eraser of the bar takes out ink and notes, until it is put down', async () => {
    const { page, pen, errors } = await start(blank(4));
    await byHand(page);
    const at = await pen.paper();
    await pen.write(at, write(hand(3), [n(3, 3, 4), n(7, 2, 4)]));
    await convert(page, pen);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
    await pen.write(await pen.paper(), write(hand(3), [n(3, 3, 4)]));
    expect((await pen.state())!.ink).toBeGreaterThan(1);
    const rubber = page.getByRole('button', { name: 'Borracha' });
    await rubber.click();
    await expect(rubber).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ink-say')).toContainText('Borracha ligada');
    const now = await pen.paper();
    await pen.stroke(line({ x: now.x + 1.5 * now.sp, y: now.y + 3 * now.sp }, { x: now.x + 5 * now.sp, y: now.y + 2.6 * now.sp }, { x: now.x + 3 * now.sp, y: now.y - now.sp }));
    await pen.quiet();
    expect((await pen.state())!.ink).toBe(0);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
    // A touch on a note's head, with the eraser: the note goes, and is not chosen
    const [, second] = await pen.notes();
    await pen.tap(second.x, second.y);
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 2:r');
    await undo(page, pen);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
    await rubber.click();
    await expect(rubber).toHaveAttribute('aria-pressed', 'false');
    await pen.write(await pen.paper(), write(hand(3), [n(3, 3, 4)]));
    expect((await pen.state())!.ink).toBeGreaterThan(0);
    // What the panel shows answers at once after the pen (on a tablet it did not)
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('what was not understood is said exactly: each stroke framed with what it lacks, and only it is erased', async () => {
    const { page, pen, errors } = await start(blank(6));
    await byHand(page);
    const at = await pen.paper();
    const ask = page.locator('.ink-ask');
    // A good quarter note, and a stem alone far from it
    await pen.write(at, [line({ x: 1.5, y: 3.2 }, { x: 2.5, y: 2.8 }), line({ x: 2.5, y: 2.9 }, { x: 2.5, y: -0.4 }), line({ x: 8, y: 3 }, { x: 8, y: -0.4 })]);
    await convert(page, pen);
    expect(music(await mscxOf(page))[0]).toMatch(/^4:67 /);
    await expect(ask).toContainText('Esta haste está sem cabeça de nota.');
    await expect(page.locator('.ink-odd')).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath('stem.png') });
    // Put away, the ink stays; touched, the words are back; and the head drawn then makes the note
    await ask.getByRole('button', { name: 'Fechar' }).click();
    await expect(ask).toBeHidden();
    expect((await pen.state())!.ink).toBe(1);
    const lone = await page.locator('.ink-doubt').boundingBox();
    await pen.tap(lone!.x + lone!.width / 2, lone!.y + lone!.height / 2);
    await expect(ask).toBeVisible();
    await pen.stroke(line({ x: lone!.x + lone!.width / 2 - at.sp, y: lone!.y + lone!.height + 0.1 * at.sp }, { x: lone!.x + lone!.width / 2, y: lone!.y + lone!.height - 0.3 * at.sp }));
    await convert(page, pen);
    expect((await pen.state())!.ink).toBe(0);
    expect(music(await mscxOf(page))[0]).toMatch(/^4:67 4:67 /);
    // An accidental with no note, and a scrawl: each on its own
    const more = await pen.paper();
    await pen.write(more, [
      line({ x: 1, y: 0.4 }, { x: 0.9, y: 3 }), line({ x: 1.6, y: 0.2 }, { x: 1.5, y: 2.8 }), line({ x: 0.5, y: 1.3 }, { x: 2.1, y: 1 }), line({ x: 0.5, y: 2.2 }, { x: 2.1, y: 1.9 }),
      line({ x: 8, y: -1 }, { x: 9, y: 4 }, { x: 10.5, y: 0 }, { x: 11, y: 4.5 }, { x: 8.2, y: 5 }),
    ]);
    await convert(page, pen);
    expect((await pen.state())!.doubts.map((d) => d.why).sort()).toEqual(['sign', 'stroke']);
    const words = [await ask.locator('.ink-why').textContent()];
    await page.screenshot({ path: test.info().outputPath('two.png') });
    await ask.locator('.ink-drop').click();
    await pen.quiet();
    words.push(await ask.locator('.ink-why').textContent());
    expect(words.sort()).toEqual(['Não achei a nota deste acidente (♯). Desenhe-o à esquerda da nota, na mesma altura.', 'Não reconheci o traço destacado. Apague-o e desenhe de novo só essa parte. Claves, dinâmicas e textos ficam nas Paletas.']);
    await ask.locator('.ink-drop').click();
    expect((await pen.quiet()).ink).toBe(0);
    // No room: what was read, and what would fit
    await pen.write(await pen.paper(), [...write(hand(3), [n(1.5, 3, 4), n(5, 3, 8), n(10, 2.5, 2)])]);
    await convert(page, pen);
    await expect(ask.locator('.ink-why')).toHaveText('Isto não cabe. Neste compasso só resta espaço para: Colcheia.');
    await expect(ask.locator('.ink-read')).toContainText('O que eu li');
    await expect(ask.getByRole('img', { name: 'Mínima' })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('room.png') });
    expect(errors).toEqual([]);
    await page.context().close();
  });

  for (const [who, pause] of [['pen', 0], ['mouse', 0], ['mouse', 1300]] as const) test(`an accidental goes on a written note however it is drawn, among tight notes: ${who}${pause ? ', slowly' : ''}`, async () => {
    test.setTimeout(240_000);
    const eighth = (step: string, octave: number): string => quarter(step, octave).replace('<duration>8', '<duration>4').replace('quarter', 'eighth');
    const { page, pen, errors } = await start(blank(6, undefined, { 1: 'GABCGABC'.split('').map((s, i) => eighth(s, i % 4 === 3 ? 5 : 4)).join('') }));
    const cross = (h: number, w: number, lean: number): Pt[][] => [
      line({ x: -w / 2 + lean, y: -h / 2 }, { x: -w / 2 - lean, y: h / 2 }), line({ x: w / 2 + lean, y: -h / 2 }, { x: w / 2 - lean, y: h / 2 }),
      line({ x: -w, y: -h * 0.14 }, { x: w, y: -h * 0.22 }), line({ x: -w, y: h * 0.22 }, { x: w, y: h * 0.14 }),
    ];
    const signs: Record<string, [string, Pt[][]]> = {
      'sharp': ['accidentalSharp', cross(2.8, 0.6, 0)],
      'sharp, big': ['accidentalSharp', cross(4.4, 1, 0.15)],
      'sharp, small': ['accidentalSharp', cross(1.7, 0.5, 0.05)],
      'sharp, leaning': ['accidentalSharp', cross(3, 0.7, 0.4)],
      'sharp, the bars first': ['accidentalSharp', [2, 3, 0, 1].map((i) => cross(2.8, 0.7, 0.1)[i])],
      'sharp, one line up and one across in turn': ['accidentalSharp', [0, 2, 1, 3].map((i) => cross(3, 0.6, 0.1)[i])],
      'flat': ['accidentalFlat', [[...line({ x: -0.3, y: -1.9 }, { x: -0.3, y: 0.6 }), ...line({ x: -0.3, y: 0.6 }, { x: 0.4, y: 0.1 }, { x: 0.3, y: -0.5 }, { x: -0.3, y: -0.3 })]]],
      'natural': ['accidentalNatural', [line({ x: -0.35, y: -1.4 }, { x: -0.35, y: 0.6 }, { x: 0.35, y: 0.4 }), line({ x: -0.35, y: -0.4 }, { x: 0.35, y: -0.6 }, { x: 0.35, y: 1.4 })]],
      'double sharp': ['accidentalDoubleSharp', [line({ x: -0.5, y: -0.5 }, { x: 0.5, y: 0.5 }), line({ x: 0.5, y: -0.5 }, { x: -0.5, y: 0.5 })]],
    };
    const wrong: string[] = [];
    for (const [name, [subtype, strokes]] of Object.entries(signs)) {
      const before = await mscxOf(page);
      const note = (await pen.notes())[5];
      for (const s of strokes) {
        await pen.stroke(s.map((p) => ({ x: note.x + (p.x - 1.7) * note.sp, y: note.y + p.y * note.sp })), { pointer: who });
        if (pause) await page.waitForTimeout(pause);
      }
      await expect.poll(async () => (await pen.state())!.ink, { timeout: 6000 }).toBe(0).catch(() => {});
      const state = await pen.quiet();
      const after = await mscxOf(page);
      const got = [...after.matchAll(/<subtype>(accidental\w+)<\/subtype>/g)].map((m) => m[1]).join();
      const notes = (xml: string): number => xml.split('<Note>').length;
      if (got !== subtype || notes(after) !== notes(before) || state.ink) wrong.push(`${name}: ${got || 'nothing'}, ink ${state.ink}, notes ${notes(before)} to ${notes(after)}, ${state.doubts.map((d) => d.why).join()}`);
      // (back to the notes alone)
      for (let i = 0; i < 12 && ((await pen.state())!.ink || (await mscxOf(page)) !== before); i += 1) await undo(page, pen);
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  for (const [who, pause] of [['pen', 0], ['mouse', 1300]] as const) test(`every other symbol, drawn in an empty measure and becoming music by itself: ${who}${pause ? ', stopping after each stroke' : ''}`, async () => {
    test.setTimeout(240_000);
    const { page, pen, errors } = await start(blank(6));
    const signs: Record<string, [string, Truth[]]> = {
      'whole': ['1:', [n(3, 3, 1)]],
      'half': ['2:', [n(3, 3, 2)]],
      'quarter': ['4:', [n(3, 3, 4)]],
      'quarter, dotted': ['4.:', [n(3, 3, 4, { dots: 1 })]],
      'eighth': ['8:', [n(3, 3, 8)]],
      '16th': ['16:', [n(3, 3, 16)]],
      '32nd': ['32:', [n(3, 3, 32)]],
      'chord': ['4:', [n(3, 3, 4, { heads: [1, 2, 3] })]],
      'two eighths': ['8: 8:', beamed(3, 3, [[3, 8], [2.5, 8]])],
      'half rest': ['2:r', [r(3, 2)]],
      'quarter rest': ['4:r', [r(3, 4)]],
      'eighth rest': ['8:r', [r(3, 8)]],
      '16th rest': ['16:r', [r(3, 16)]],
      '32nd rest': ['32:r', [r(3, 32)]],
    };
    const wrong: string[] = [];
    let seed = 30;
    for (const [name, [want, truth]] of Object.entries(signs)) {
      const before = await mscxOf(page);
      const at = await pen.paper();
      const heads = truth.flatMap((t) => (t.type === 'note' ? [t] : []));
      for (const s of write(hand((seed += 1)), truth)) {
        // (what became a note already is written on, there where it is seen now)
        const on = pause && heads.length ? await pen.notes() : [];
        const to = (p: Pt): Pt => {
          if (!on.length) return { x: at.x + p.x * at.sp, y: at.y + p.y * at.sp };
          const [a, b] = [on[0], on.length > 1 ? on[on.length - 1] : null];
          const wide = b && heads.length > 1 ? (b.x - a.x) / (heads[1].x - heads[0].x) : a.sp;
          const low = Math.max(...on.filter((o) => Math.abs(o.x - a.x) < a.sp).map((o) => o.y));
          return { x: a.x + (p.x - heads[0].x) * wide, y: low + (p.y - Math.max(...heads[0].heads)) * a.sp };
        };
        await pen.stroke(s.map(to), { pointer: who });
        if (pause) await page.waitForTimeout(pause);
      }
      await expect.poll(async () => (await pen.state())!.ink, { timeout: 6000 }).toBe(0).catch(() => {});
      const state = await pen.quiet();
      // (the paper drawn on is of the first or the second measure)
      const got = music(await mscxOf(page)).find((m) => m !== 'm:r') ?? 'nothing';
      const short = got.replace(/:[\d+]+/g, ':');
      if (!`${short} `.startsWith(`${want} `) || state.ink || (name === 'chord' && !/^4:\d+\+\d+\+\d+ /.test(got))) wrong.push(`${name}: ${got}, ink ${state.ink}, ${state.doubts.map((d) => d.why).join()}`);
      for (let i = 0; i < 12 && ((await pen.state())!.ink || (await mscxOf(page)) !== before); i += 1) await undo(page, pen);
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('by itself, what lacks something is told once the hand is still, and goes on with the next stroke; on a phone too', async () => {
    const { page, pen, errors } = await start(blank(6), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, false);
    await page.locator('.tp [data-a="note-input"]').first().click();
    await page.locator('#draw-mode button').nth(1).click();
    await expect(page.locator('.ink-bar')).toBeVisible();
    await pen.quiet();
    const ask = page.locator('.ink-ask');
    const at = await pen.paper();
    await pen.write(at, [line({ x: 2, y: 3.2 }, { x: 3, y: 2.8 })]);
    await page.waitForTimeout(1500);
    // (the stem may be on its way: nothing is said yet)
    await expect(ask).toBeHidden();
    await expect(ask).toContainText('Esta cabeça de nota está sem haste.', { timeout: 6000 });
    await page.screenshot({ path: test.info().outputPath('phone.png') });
    const head = (await page.locator('.ink-doubt').boundingBox())!;
    const x = head.x + head.width;
    await pen.stroke(line({ x, y: head.y + 0.2 * at.sp }, { x, y: head.y - 3.2 * at.sp }));
    await expect.poll(async () => (await pen.quiet()).ink, { timeout: 8000 }).toBe(0);
    await expect(ask).toBeHidden();
    expect(music(await mscxOf(page))[0]).toMatch(/^4:67 /);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a note drawn on a rest takes its place, also of a rest the person wrote', async () => {
    const { page, pen, errors } = await start(blank(6));
    await byHand(page);
    await pen.write(await pen.paper(), write(hand(3), [n(1.5, 3, 4), r(6, 4), n(10, 3, 4), r(15, 4)]));
    await convert(page, pen);
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 4:67 4:r');
    const state = (await pen.state())!;
    const rest = state.cells[0].els.find((e) => e.rest && e.tick === 480)!;
    const [first] = await pen.notes();
    const cell = state.cells[0];
    const own = cell.els.find((e) => e.tick === 0)!.notes[0];
    const sp = first.sp;
    const x = first.x + ((rest.x + rest.w / 2 - own.x - own.w / 2) / cell.sp) * sp;
    const y = first.y - 3 * sp;
    // Two quavers under a beam, right on the quarter rest
    await pen.write({ x, y, sp }, [
      line({ x: -0.9, y: 3.2 }, { x: 0, y: 2.8 }), line({ x: 0, y: 2.9 }, { x: 0, y: -0.5 }), line({ x: 1, y: 2.7 }, { x: 1.9, y: 2.3 }), line({ x: 1.9, y: 2.4 }, { x: 1.9, y: -0.5 }), line({ x: -0.1, y: -0.5 }, { x: 2, y: -0.6 }),
    ]);
    await convert(page, pen);
    expect((await pen.state())!.doubts).toEqual([]);
    expect(music(await mscxOf(page))[0]).toMatch(/^4:67 8:67 8:69 4:67 4:r$/);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  const FOUR = (): Buffer => blank(6, undefined, { 1: 'GABC'.split('').map((step, i) => quarter(step, i === 3 ? 5 : 4)).join('') });
  /** What is on the notes of the first measure */
  const signs = async (page: Page): Promise<string[]> => {
    const mscx = await mscxOf(page);
    const bar = /<Measure[ >][\s\S]*?<\/Measure>/.exec(mscx.slice(mscx.indexOf('<Staff id="1">', mscx.indexOf('</Part>'))))![0];
    return [...bar.matchAll(/<(Chord|Dynamic)>[\s\S]*?<\/\1>/g)].map(([el, kind]) => (kind === 'Dynamic' ? 'dynamic' : [/<pitch>(\d+)/.exec(el)![1], ...(el.match(/(?<=<subtype>(?:artic|accidental))[A-Z][a-z]+/g) ?? []).sort()].join(' ')));
  };

  test('a note touched and the notes of a loop are what the toolbar and the palettes act on, and Draw goes on', async () => {
    const { page, pen, errors } = await start(FOUR());
    const press = async (code: string): Promise<void> => {
      await page.locator(`#notes [data-note="${code}"]`).click();
      await page.waitForTimeout(200);
      await pen.quiet();
    };
    const on = page.locator('.app[data-draw][data-writing]');
    // With nothing selected a button says what to do, and Draw stays
    await press('sharp');
    await expect(page.getByText('Toque numa nota primeiro e depois no botão.').first()).toBeVisible();
    expect(await signs(page)).toEqual(['67', '69', '71', '72']);
    // The pen's touch
    const touch = async (i: number): Promise<void> => {
      const note = (await pen.notes())[i];
      await pen.tap(note.x, note.y);
      await pen.quiet();
    };
    await touch(1);
    await expect(on).toHaveCount(1);
    await press('sharp');
    await press('add-staccato');
    expect(await signs(page)).toEqual(['67', '70 Sharp Staccato', '71', '72']);
    // A note moved is the one selected
    const last = (await pen.notes())[3];
    await pen.stroke([{ x: last.x, y: last.y }, { x: last.x, y: last.y + 0.3 * last.sp }, { x: last.x, y: last.y + 0.5 * last.sp }]);
    await pen.quiet();
    await press('add-tenuto');
    expect(await signs(page)).toEqual(['67', '70 Sharp Staccato', '71', '71 Tenuto']);
    // The loop's notes, all at once
    const loop = async (): Promise<void> => {
      // (once the page stopped moving, as after a palette's sign)
      await expect(async () => {
        const at = JSON.stringify(await pen.notes());
        await page.waitForTimeout(150);
        expect(JSON.stringify(await pen.notes())).toBe(at);
      }).toPass();
      const [first, , third] = await pen.notes();
      const [cx, cy, rx] = [(first.x + third.x) / 2, (first.y + third.y) / 2, (third.x - first.x) / 2 + 1.5 * first.sp];
      await pen.stroke(Array.from({ length: 50 }, (_v, i) => ({ x: cx + rx * Math.cos((i / 49) * 6.4), y: cy + 3 * first.sp * Math.sin((i / 49) * 6.4) })));
      await pen.quiet();
    };
    await loop();
    expect((await pen.state())!.picked).toBe(3);
    await press('add-sforzato');
    expect(await signs(page)).toEqual(['67 Accent', '70 Accent Sharp Staccato', '71 Accent', '71 Tenuto']);
    expect((await pen.state())!.picked).toBe(3);
    await page.screenshot({ path: test.info().outputPath('loop.png') });
    // One of them touched is selected alone
    await touch(1);
    expect((await pen.state())!.picked).toBe(0);
    await press('add-staccato');
    expect(await signs(page)).toEqual(['67 Accent', '70 Accent Sharp', '71 Accent', '71 Tenuto']);
    // A palette
    await touch(0);
    await page.locator('#panel').getByText('Dinâmicas', { exact: true }).first().click();
    await page.locator('#panel').getByRole('option', { name: /mezzo-?\s?forte|^mf$/i }).first().click();
    await expect.poll(async () => (await signs(page))[0]).toBe('dynamic');
    await expect(page.locator('.ink-bar')).toBeVisible();
    // (on the loop's notes, the dynamic is what is selected then: the loop's frame goes)
    await loop();
    expect((await pen.state())!.picked).toBe(3);
    await page.locator('#panel').getByRole('option', { name: /mezzo-?\s?forte|^mf$/i }).first().click();
    await expect.poll(async () => (await pen.state())!.picked).toBe(0);
    await expect(page.locator('.ink-pick')).toBeHidden();
    await pen.quiet();
    // Writing goes on, and lets go of the note
    await pen.write(await pen.paper(), write(hand(3), [n(3, 3, 4)]));
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    await expect(on).toHaveCount(0);
    expect(music(await mscxOf(page))[1]).toBe('4:67 4:r 2:r');
    // A pen's touch out of the notes lets go too
    await touch(0);
    await expect(on).toHaveCount(1);
    await tapOut(pen);
    await expect(on).toHaveCount(0);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a finger touches a note to select it, where fingers draw and where they move the page; on a phone the buttons come', async () => {
    const touch = async (pen: Pen, i: number): Promise<void> => {
      const note = (await pen.notes())[i];
      await pen.fingers([[{ x: note.x, y: note.y }]]);
      await pen.quiet();
    };
    const { page, pen, errors } = await start(FOUR());
    const sharp = page.locator('#notes [data-note="sharp"]');
    await touch(pen, 0);
    await sharp.click();
    await expect.poll(() => signs(page)).toEqual(['68 Sharp', '69', '71', '72']);
    // (a pen seen: the finger moves the page)
    await tapOut(pen);
    await page.waitForTimeout(700);
    await touch(pen, 1);
    await sharp.click();
    await expect.poll(() => signs(page)).toEqual(['68 Sharp', '70 Sharp', '71', '72']);
    expect((await pen.state())!.ink).toBe(0);
    expect(errors).toEqual([]);
    await page.context().close();

    const phone = await start(FOUR(), { viewport: { width: 390, height: 844 }, isMobile: true }, false);
    await phone.page.locator('.tp [data-a="note-input"]').first().click();
    await phone.page.locator('#draw-mode button').nth(1).click();
    await expect(phone.page.locator('.ink-bar')).toBeVisible();
    await phone.pen.quiet();
    await expect(phone.page.locator('#notes')).toBeHidden();
    await touch(phone.pen, 3);
    await expect(phone.page.locator('#notes')).toBeVisible();
    await expect(phone.page.locator('.keys')).toBeHidden();
    await expect(phone.page.locator('#draw-mode')).toBeHidden();
    await phone.page.locator('#notes [data-note="flat"]').click();
    await expect.poll(() => signs(phone.page)).toEqual(['67', '69', '71', '71 Flat']);
    await phone.page.screenshot({ path: test.info().outputPath('phone.png') });
    expect(phone.errors).toEqual([]);
    await phone.page.context().close();
  });

  test('says that it is still in testing: the first time with what to do, and once to who had drawn before', async () => {
    const beta = 'O Desenhar ainda está em testes: confira as notas.';
    const { page, pen, errors } = await start(blank(4));
    const say = page.locator('.ink-say');
    await expect(page.locator('#draw-mode button').nth(1)).toHaveText('DesenharBeta');
    await expect(say).toContainText('Escreva no compasso marcado');
    await expect(say).toContainText(beta);
    await pen.write(await pen.paper(), write(hand(3), [n(3, 2, 4)]));
    await pen.quiet();
    await expect(say).toBeHidden();
    const turn = async (): Promise<void> => {
      await page.locator('#draw-mode button').nth(0).click();
      await expect(page.locator('.ink-bar')).toHaveCount(0);
      await page.locator('#draw-mode button').nth(1).click();
      await expect(page.locator('.ink-bar')).toBeVisible();
    };
    await turn();
    await page.waitForTimeout(500);
    await expect(say).toBeHidden();
    // (who drew before these words came)
    await page.evaluate(() => {
      const { told: _told, ...rest } = JSON.parse(localStorage.getItem('leve-ink')!);
      localStorage.setItem('leve-ink', JSON.stringify(rest));
    });
    await turn();
    await expect(say).toHaveText(beta);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('two staves of a piano take the ink each on its own; a tablature and the percussion say why they do not', async () => {
    const two = blank(4, '<key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>');
    const piano = await start(two);
    await piano.page.locator('.ink-how .b').nth(2).click();
    const top = await piano.pen.paper(0);
    const h = hand(3);
    await piano.pen.write(top, write(h, [n(3, 3, 4)]));
    // (a stroke on the lower staff opens its room: then it is known where that is, and the stroke goes)
    await piano.pen.stroke([0, 1, 2].map((i) => ({ x: top.x + (3 + i) * top.sp, y: top.y + 9.5 * top.sp })));
    await piano.pen.quiet();
    await expect.poll(async () => (await piano.pen.state())!.papers.length).toBe(2);
    const papers = [await piano.pen.paper(0), await piano.pen.paper(1)];
    const bottom = papers.find((at) => at.y > top.y + 5 * top.sp)!;
    await undo(piano.page, piano.pen);
    await piano.pen.write(bottom, write(h, [n(3, 3, 2)]));
    await piano.page.locator('.ink-convert').click();
    await piano.pen.quiet();
    expect((await mscxOf(piano.page)).match(/<pitch>\d+</g)).toEqual(['<pitch>67<', '<pitch>47<']);
    expect(piano.errors).toEqual([]);
    await piano.page.context().close();
    for (const [first, says] of [
      ['<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>6</staff-lines></staff-details>', /tablatura/],
      ['<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>percussion</sign></clef>', /percussão/],
    ] as const) {
      // (a drum set is one by its instruments, not by the clef)
      const drums = '<part-name>Bateria</part-name><score-instrument id="P1-I36"><instrument-name>Bass Drum 1</instrument-name></score-instrument><midi-instrument id="P1-I36"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>36</midi-unpitched></midi-instrument>';
      const hit = '<note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>32</duration><instrument id="P1-I36"/><type>whole</type></note>';
      const score = first.includes('percussion') ? Buffer.from(blank(4, first, { 1: hit }).toString().replace('<part-name>Flauta</part-name>', drums)) : blank(4, first);
      const { page } = await start(score, {}, false);
      await page.locator('#draw-mode button').nth(1).click();
      await expect(page.locator('.ink-say, #toast').filter({ hasText: says })).toBeVisible();
      await page.context().close();
    }
  });

  for (const [width, height] of [[1600, 1000], [820, 1180], [390, 844], [844, 390]]) {
    test(`the search finds Draw, and "Use now" turns it on: ${width}×${height}`, async () => {
      const { page, errors } = await start(blank(4), { viewport: { width, height }, isMobile: width === 390 || height === 390 }, false);
      await page.locator('#ask-open, [data-a="ask"]').first().click();
      await page.locator('#ask-text').fill('desenhar com a caneta');
      await expect(page.locator('.ask-path li').last()).toHaveText('Desenhar');
      // (on a phone it is in the pencil, item L73)
      await expect(page.locator('.ask-path li')).toHaveText([width === 390 || height === 390 ? 'Lápis (no alto)' : 'Barra de notas', 'Desenhar']);
      await page.getByRole('button', { name: 'Usar agora' }).first().click();
      await expect(page.locator('.ink-bar')).toBeVisible();
      await expect(page.locator('#draw-mode button').nth(1)).toHaveAttribute('aria-pressed', 'true');
      expect(errors).toEqual([]);
      await page.context().close();
    });
  }

  test('on a phone Draw is in Add > Notes, and in the pencil', async () => {
    const { page, pen, errors } = await start(blank(6), { viewport: { width: 390, height: 844 }, isMobile: true }, false);
    await expect(page.locator('#draw-mode')).toBeHidden();
    await page.locator('.tp [data-a="note-input"]').first().click();
    await expect(page.locator('#draw-mode')).toBeVisible();
    await page.locator('#draw-mode button').nth(1).click();
    await expect(page.locator('.ink-bar')).toBeVisible();
    await expect(page.locator('.keys')).toBeHidden();
    await pen.quiet();
    await expect(page.locator('#toast')).toHaveText('');
    // The pencil ends it, and the notes by touch are one more tap
    await page.locator('.tp [data-a="note-input"]').first().click();
    await expect(page.locator('.ink-bar')).toBeHidden();
    await expect(page.locator('.keys')).toBeHidden();
    await page.locator('#draw-mode button').first().click();
    await expect(page.locator('.keys')).toBeVisible();
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: 'Notas', exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: /Desenhar as notas/ }).click();
    await expect(page.locator('.ink-bar')).toBeVisible();
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('on a phone Draw stays on when it is chosen right after the pencil, with the note input still on its way', async () => {
    const { page, pen, errors } = await start(blank(12), { viewport: { width: 390, height: 844 } }, false);
    for (let i = 0; i < 6; i += 1) {
      // (both in one go, as two quick taps on a slow phone)
      await page.evaluate(() => {
        document.querySelector<HTMLElement>('#write')!.click();
        document.querySelector<HTMLElement>('#draw-mode [data-write="draw"]')!.click();
      });
      await expect.poll(async () => (await pen.state())?.papers.length ?? 0, `${i}`).toBeGreaterThan(0);
      await page.waitForTimeout(400);
      await expect(page.locator('.app'), `${i}`).toHaveAttribute('data-draw', '');
      expect((await pen.state())!.papers.length, `${i}`).toBeGreaterThan(0);
      // Back to the notes by touch, for the pencil to ask for the note input again
      await page.locator('#write').click();
      await page.locator('#draw-mode [data-write="click"]').click();
      await expect(page.locator('.app')).toHaveAttribute('data-writing', '');
      await page.locator('#write').click();
      await expect(page.locator('#write')).toHaveAttribute('aria-pressed', 'false');
    }
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('on a phone the ways to write hang from the pencil, and the score keeps its height in each one', async () => {
    for (const [width, height, click, drawn] of [[390, 664, 300, 420], [750, 342, 190, 190]] as const) {
      const { page, pen, errors } = await start(blank(6), { viewport: { width, height }, isMobile: true }, false);
      const at = `${width}x${height}`;
      const pencil = page.locator('#write');
      const ways = page.locator('#draw-mode');
      const tall = (): Promise<number> => page.locator('#score').evaluate((el) => el.getBoundingClientRect().height);
      const read = await tall();
      await expect(ways, at).toBeHidden();
      // One tap writes the notes by touch, with the durations and the rest in view, and says which other way there is
      await pencil.tap();
      await expect(page.locator('.input-cursor'), at).toBeVisible();
      await expect(ways.locator('[data-write="click"]'), at).toHaveAttribute('aria-pressed', 'true');
      await expect(ways, at).toBeVisible();
      expect(await tall(), at).toBeGreaterThanOrEqual(click);
      const box = (await page.locator('#notes').boundingBox())!;
      for (const code of ['pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1', 'pad-rest']) {
        const own = (await page.locator(`#notes [data-note="${code}"]`).boundingBox())!;
        expect(own.x, `${at} ${code}`).toBeGreaterThanOrEqual(box.x - 1);
        expect(own.x + own.width, `${at} ${code}`).toBeLessThanOrEqual(box.x + box.width + 1);
        expect(own.width, `${at} ${code}`).toBeGreaterThanOrEqual(44);
      }
      // The next touch puts the ways away, and does what it does
      await page.locator('#note-keys [data-key="c"]').tap();
      await expect(ways, at).toBeHidden();
      await expect(page.locator('#note-keys [data-a="action://notation/undo"]'), at).toHaveAttribute('aria-label', /Digitar nota/);
      // From one way to the other in two taps
      await pencil.tap();
      await expect(pencil, at).toHaveAttribute('aria-pressed', 'false');
      await ways.locator('[data-write="draw"]').tap();
      await expect(page.locator('.ink-bar'), at).toBeVisible();
      await expect(ways, at).toBeHidden();
      await expect(pencil, at).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.keys'), at).toBeHidden();
      await expect(page.locator('#notes'), at).toBeHidden();
      await pen.quiet();
      expect(await tall(), at).toBeGreaterThanOrEqual(drawn);
      // The bar is under the score, not over it, and what it says goes by itself
      const score = (await page.locator('#score').boundingBox())!;
      expect((await page.locator('.ink-bar').boundingBox())!.y, at).toBeGreaterThanOrEqual(score.y + score.height - 1);
      await expect(page.locator('.ink-say'), at).toBeVisible();
      await expect(page.locator('.ink-say'), at).toBeHidden({ timeout: 11_000 });
      // Turned round and back, with Draw on
      await page.setViewportSize({ width: height, height: width });
      await expect(page.locator('.ink-bar'), at).toBeVisible();
      await expect(ways, at).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBe(0);
      await page.setViewportSize({ width, height });
      await expect.poll(tall, at).toBeGreaterThanOrEqual(drawn);
      // The pencil ends it, and then begins again the way that was last used
      await pencil.tap();
      await expect(page.locator('.ink-bar'), at).toHaveCount(0);
      await expect.poll(tall, at).toBe(read);
      await pencil.tap();
      await expect(page.locator('.ink-bar'), at).toBeVisible();
      // By the keyboard: the ways come after the pencil, and Esc puts them away
      await page.keyboard.press('Escape');
      await pencil.focus();
      await page.keyboard.press('Enter');
      await expect(pencil, at).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('Tab');
      await expect(ways.locator('button').first(), at).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(pencil, at).toBeFocused();
      await expect(ways, at).toBeHidden();
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test('with Draw off the pen, the finger and the mouse do what they did, and nothing of it is downloaded', async () => {
    const { page, pen, errors } = await start(blank(6, undefined, { 1: 'GABC'.split('').map((s, i) => quarter(s, i === 3 ? 5 : 4)).join('') }), {}, false);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    const box = (await page.locator('.page').first().boundingBox())!;
    // A finger scrolls the page, and a touch of the pen chooses what is under it
    const top = (): Promise<number> => page.locator('#score').evaluate((desk) => desk.scrollTop);
    await pen.fingers([Array.from({ length: 12 }, (_v, i) => ({ x: box.x + 400, y: box.y + 500 - i * 12 }))]);
    await expect.poll(top).toBeGreaterThan(60);
    await expect(async () => {
      // (the page may still be gliding from the finger)
      await page.locator('#score').evaluate((desk) => desk.scrollTo(0, 0));
      await pen.tap(box.x + 156, box.y + 186);
      await expect(page.locator('#status')).toContainText('Pauta 1 (Flauta)', { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(page.locator('.ink-layer')).toHaveCount(0);
    expect(await page.locator('#score').getAttribute('data-ink')).toBeNull();
    expect(asked.filter((u) => /ink/i.test(u))).toEqual([]);
    // One word that a pen can write, once
    await expect(page.locator('#toast')).toContainText('Desenhar');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a finger draws where no pen was seen, and two move the page; the mouse draws too', async () => {
    const { page, pen, errors } = await start(blank(6));
    const at = await pen.paper();
    const h = hand(3);
    for (const stroke of write(h, [n(3, 3, 4), n(7, 2, 4)])) await pen.fingers([stroke.map((p) => ({ x: at.x + p.x * at.sp, y: at.y + p.y * at.sp }))]);
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:r');
    const left = await page.locator('#score').evaluate((desk) => desk.scrollLeft);
    await pen.fingers([0, 80].map((dx) => Array.from({ length: 14 }, (_v, i) => ({ x: at.x + 200 + dx - i * 9, y: at.y + 60 + dx }))));
    await page.waitForTimeout(400);
    expect(await page.locator('#score').evaluate((desk) => desk.scrollLeft)).toBeGreaterThan(left + 60);
    expect((await pen.quiet()).ink).toBe(0);
    const now = await pen.paper();
    for (const stroke of write(h, [n(3, 2.5, 2)])) await pen.stroke(stroke.map((p) => ({ x: now.x + p.x * now.sp, y: now.y + p.y * now.sp })), { pointer: 'mouse' });
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:71 2:69');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // --- Item L57: moving the score is not zooming it

  /** A hand that goes sideways: one finger faster, or later, and both shaking */
  const sideways = (by: number, seed: number): Pan => ({ by: Math.abs(by), to: (by < 0 ? Math.PI : 0) + 0.12 * (seed % 3) - 0.12, ms: 450, apart: 70 + 15 * (seed % 4), angle: seed * 0.7, faster: seed % 2 ? 0.35 : -0.3, late: seed % 3 ? 30 : 0, shake: 1.6, breath: 16, bend: 18 });
  const zoomOf = async (page: Page): Promise<number> => parseInt(await page.locator('#zoom-level').inputValue(), 10);
  const scrollOf = (page: Page): Promise<{ x: number; y: number }> => page.locator('#score').evaluate((desk) => ({ x: desk.scrollLeft, y: desk.scrollTop }));
  const SCREENS = [
    [390, 844],
    [844, 390],
    [820, 1180],
    [1180, 820],
  ] as const;

  for (const engine of ['chromium', 'webkit'] as const) {
    test(`two fingers together only move the score, straight, and a clear pinch zooms it (${engine})`, async () => {
      test.setTimeout(240_000);
      const made = engine === 'webkit';
      test.skip(made && !existsSync(webkit.executablePath()), 'WebKit is not installed');
      const own = made ? await webkit.launch() : browser;
      try {
        for (const [width, height] of SCREENS) {
          const name = `${width}×${height}`;
          const { page, pen, errors } = await start(blank(12), { viewport: { width, height } }, true, own);
          const at = { x: width * 0.5, y: height * 0.45 };
          const zoom = await zoomOf(page);
          const was = await scrollOf(page);
          let far = was.x;
          for (const [i, by] of [-150, -170, 120, -160, 90].entries()) {
            const d = dice(i + 1);
            await pen.hand(pan(sideways(by, i), d, at), made);
            await pen.quiet();
            const now = await scrollOf(page);
            expect(await zoomOf(page), `${name}, ${i}: the zoom`).toBe(zoom);
            expect(now.y, `${name}, ${i}: up or down`).toBe(was.y);
            // (all that the hand went, but the first pixels, which say where to)
            expect(Math.abs(far - now.x - by), `${name}, ${i}: sideways`).toBeLessThan(45);
            far = now.x;
          }
          // Opening zooms in, and closing out
          await pen.hand(pinch({ from: 60, to: 150, ms: 400, angle: 0.5, still: false, shake: 1, drift: 10 }, dice(8), at), made);
          await pen.quiet();
          const near = await zoomOf(page);
          expect(near, name).toBeGreaterThan(zoom * 1.3);
          await pen.hand(pinch({ from: 180, to: 80, ms: 400, angle: 0.5, still: true, shake: 1, drift: 10 }, dice(9), at), made);
          await pen.quiet();
          expect(await zoomOf(page), name).toBeLessThan(near * 0.85);
          // Moved first and opened later, in the same gesture
          const [before, from] = [await zoomOf(page), await scrollOf(page)];
          const d = dice(4);
          const way = pan({ ...sideways(-120, 1), apart: 60 }, d, at);
          const last = way[way.length - 1];
          const [dx, dy] = [last.a.x - last.b.x, last.a.y - last.b.y];
          const open = pinch({ from: Math.hypot(dx, dy), to: Math.hypot(dx, dy) + 100, ms: 400, angle: Math.atan2(dy, dx), still: false, shake: 1, drift: 0 }, d, { x: (last.a.x + last.b.x) / 2, y: (last.a.y + last.b.y) / 2 }, last.t);
          await pen.hand([...way, ...open.slice(1)], made);
          await pen.quiet();
          expect(await zoomOf(page), name).toBeGreaterThan(before * 1.2);
          expect((await scrollOf(page)).x, name).toBeGreaterThan(from.x + 60);
          // Nothing of it was drawn
          expect((await pen.state())!.ink).toBe(0);
          expect(music(await mscxOf(page))[0]).toBe('m:r');
          expect(errors).toEqual([]);
          await page.context().close();
        }
      } finally {
        if (made) await own.close();
      }
    });
  }

  test('the zoom is locked from the bar, or from its menu on a phone, says so, and is kept on the device', async () => {
    for (const [width, height] of [
      [390, 844],
      [820, 1180],
    ]) {
      const phone = width < 600;
      const { page, pen, errors } = await start(blank(8), { viewport: { width, height } });
      const say = page.locator('.ink-say');
      const at = { x: width * 0.5, y: height * 0.45 };
      const open = pinch({ from: 60, to: 190, ms: 400, angle: 0.4, still: false, shake: 1, drift: 0 }, dice(3), at);
      const more = page.locator('.ink-bar').getByRole('button', { name: 'Mais opções' });
      const lock = page.locator('.ink-lock');
      // The help says what the fingers do
      await expect(say).toContainText('Dois dedos movem a partitura. Para dar zoom, abra ou feche os dedos.');
      const toggle = async (): Promise<void> => {
        if (phone) {
          await more.click();
          await page.getByRole('menuitemcheckbox', { name: 'Travar o zoom' }).click();
        } else await lock.click();
      };
      await expect(lock).toBeVisible({ visible: !phone });
      await expect(page.locator('.ink-mark')).toBeHidden();
      await toggle();
      await expect(say).toHaveText('Zoom travado: dois dedos só movem a partitura.');
      const locked = async (): Promise<void> => {
        if (phone) await expect(page.locator('.ink-mark')).toBeVisible();
        else await expect(lock).toHaveAttribute('aria-pressed', 'true');
        await expect(more).toHaveAttribute('aria-description', 'Zoom travado: dois dedos só movem a partitura.');
        const zoom = await zoomOf(page);
        const x = (await scrollOf(page)).x;
        await pen.hand(open);
        expect(await zoomOf(page)).toBe(zoom);
        await expect(say).toHaveText(`O zoom está travado. Para destravar, use “${phone ? 'Mais opções' : 'Travar o zoom'}” nesta barra.`);
        await pen.hand(pan(sideways(-140, 1), dice(5), at));
        expect((await scrollOf(page)).x).toBeGreaterThan(x + 90);
        expect(await zoomOf(page)).toBe(zoom);
      };
      await locked();
      // Turned off and on, it is as it was
      await (phone ? page.locator('#write') : page.locator('#draw-mode button').nth(0)).click();
      await expect(page.locator('.ink-bar')).toHaveCount(0);
      await turnOn(page);
      await expect.poll(async () => (await pen.state())?.papers.length ?? 0).toBeGreaterThan(0);
      await pen.quiet();
      await locked();
      expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('leve-ink')!) as { zoomLock: boolean }).zoomLock)).toBe(true);
      await toggle();
      await expect(say).toHaveText('Zoom destravado: para dar zoom, abra ou feche dois dedos.');
      const zoom = await zoomOf(page);
      await pen.hand(open);
      await expect.poll(() => zoomOf(page)).toBeGreaterThan(zoom * 1.4);
      // What the fingers do is there to be read again
      await more.click();
      await page.getByRole('menuitem', { name: 'O que os dedos fazem' }).click();
      await expect(say).toContainText('Um dedo desenha.');
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test('a finger that draws keeps the page still under it when another one comes, and one that rests leaves no dot', async () => {
    const { page, pen, errors } = await start(blank(24), { viewport: { width: 820, height: 1180 } });
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { id: number; x: number; y: number }[]): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const at = await pen.paper();
    const [zoom, was] = [await zoomOf(page), await scrollOf(page)];
    // A stem, slowly, and the side of the hand comes down in the middle of it
    const stem = (i: number): { id: number; x: number; y: number } => ({ id: 1, x: at.x + 6 * at.sp, y: at.y + (3 - i * 0.12) * at.sp });
    await page.locator('.ink-how .b').nth(2).click();
    await send('touchStart', stem(0));
    for (let i = 1; i < 13; i += 1) {
      await send('touchMove', stem(i));
      await page.waitForTimeout(45);
    }
    const palm = (i: number): { id: number; x: number; y: number } => ({ id: 2, x: at.x + 300 + 6 * i, y: at.y + 320 + 8 * i });
    await send('touchStart', stem(13), palm(0));
    for (let i = 1; i < 14; i += 1) await send('touchMove', stem(13 + i), palm(i));
    await send('touchEnd');
    expect((await pen.quiet()).ink).toBe(1);
    expect(await zoomOf(page)).toBe(zoom);
    expect(await scrollOf(page)).toEqual(was);
    await undo(page, pen);
    // A finger that rests on the page, and then the other one: they move it, and no dot is left
    const pair = (i: number): { id: number; x: number; y: number }[] => [1, 2].map((id) => ({ id, x: 300 + 90 * id - 8 * i, y: 640 }));
    await send('touchStart', pair(0)[0]);
    await page.waitForTimeout(600);
    await send('touchStart', ...pair(0));
    for (let i = 1; i < 20; i += 1) {
      await send('touchMove', ...pair(i));
      await page.waitForTimeout(12);
    }
    await send('touchEnd');
    expect((await pen.quiet()).ink).toBe(0);
    expect((await scrollOf(page)).x).toBeGreaterThan(was.x + 100);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // --- Item L56: the hand that rests, and what the audit found

  type Down = { id: number; x: number; y: number; radiusX?: number; radiusY?: number };
  const touching = async (page: Page): Promise<(type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: Down[]) => Promise<unknown>> => {
    const cdp = await page.context().newCDPSession(page);
    return (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  const inkOf = (kept: object): string => JSON.stringify({ taught: true, told: true, ...kept });
  const keep = (page: Page, kept: object): Promise<void> => page.evaluate((value) => localStorage.setItem('leve-ink', value), inkOf(kept));

  test('the side of the hand rests on the page before or after the finger that draws, and the stroke is whole', async () => {
    for (const [width, height] of [[820, 1180], [390, 844]] as const) for (const first of ['palm', 'finger'] as const) {
      const { page, pen, errors } = await start(blank(12), { viewport: { width, height } });
      const send = await touching(page);
      await page.locator('.ink-how .b').nth(2).evaluate((b: HTMLElement) => b.click());
      const at = await pen.paper();
      const was = await scrollOf(page);
      const stem = (i: number): Down => ({ id: 1, x: at.x + 6 * at.sp, y: at.y + (3 - i * 0.25) * at.sp, radiusX: 11, radiusY: 11 });
      const palm = (i: number): Down => ({ id: 9, x: at.x + 11 * at.sp + i * 0.2, y: at.y + 13 * at.sp, radiusX: 42, radiusY: 34 });
      let i = 0;
      if (first === 'palm') {
        await send('touchStart', palm(0));
        await page.waitForTimeout(180);
      } else {
        await send('touchStart', stem(0));
        for (i = 1; i < 6; i += 1) await send('touchMove', stem(i));
      }
      await send('touchStart', palm(0), stem(i));
      for (; i < 13; i += 1) {
        await send('touchMove', palm(i), stem(i));
        await page.waitForTimeout(12);
      }
      await send('touchEnd', palm(13));
      await send('touchEnd');
      const name = `${width}, ${first} first`;
      expect((await pen.quiet()).ink, name).toBe(1);
      expect(await scrollOf(page), name).toEqual(was);
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test('a hand that rests on the bar while the pen writes presses nothing, and a finger that taps it does', async () => {
    const { page, pen, errors } = await start(blank(12), { viewport: { width: 820, height: 1180 } });
    const send = await touching(page);
    await page.locator('.ink-how .b').nth(2).click();
    const at = await pen.paper();
    let ink = 0;
    for (const name of ['Borracha', 'Desfazer', 'Mais opções', 'Converter']) {
      const box = (await page.locator('.ink-bar').getByRole('button', { name }).boundingBox())!;
      await send('touchStart', { id: 5, x: box.x + box.width / 2, y: box.y + box.height / 2, radiusX: 40, radiusY: 30 });
      await pen.stroke(Array.from({ length: 8 }, (_v, i) => ({ x: at.x + (3 + ink * 3) * at.sp, y: at.y + i * 0.4 * at.sp })));
      await send('touchEnd');
      ink += 1;
      await page.waitForTimeout(200);
      expect((await pen.quiet()).ink, name).toBe(ink);
      await expect(page.locator('[role="menu"]')).toHaveCount(0);
      expect(await page.locator('#score').getAttribute('data-rubber'), name).toBeNull();
    }
    const rubber = (await page.locator('.ink-bar').getByRole('button', { name: 'Borracha' }).boundingBox())!;
    await page.touchscreen.tap(rubber.x + 20, rubber.y + 20);
    await expect(page.locator('#score')).toHaveAttribute('data-rubber', '');
    // Escape puts the eraser down
    await page.keyboard.press('Escape');
    await expect(page.locator('#score')).not.toHaveAttribute('data-rubber', '');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('where a pen was used, a finger that moves the score is told how to draw, and draws once it is chosen', async () => {
    const { page, pen, errors } = await start(blank(12), { viewport: { width: 390, height: 844 } }, false);
    await keep(page, { pen: true });
    await page.reload();
    await page.locator('#file').setInputFiles({ name: 'estudo.musicxml', mimeType: 'application/octet-stream', buffer: blank(12) });
    await expect(page.locator('#play')).toBeEnabled();
    await turnOn(page);
    await expect.poll(async () => (await pen.state())?.papers.length ?? 0).toBeGreaterThan(0);
    await pen.quiet();
    const drag = async (): Promise<void> => {
      const at = await pen.paper();
      await pen.fingers([Array.from({ length: 14 }, (_v, i) => ({ x: at.x + 90 - i * 5, y: at.y + 20 }))]);
      await pen.quiet();
    };
    await page.locator('.ink-way').click();
    await page.getByRole('menuitemcheckbox', { name: 'Eu converto' }).click();
    await drag();
    expect((await pen.state())!.ink).toBe(0);
    await expect(page.locator('.ink-say')).toContainText('Para desenhar com o dedo, use “Mais opções”');
    await page.locator('.ink-more').click();
    await page.getByRole('menuitemcheckbox', { name: 'Desenhar com o dedo' }).click();
    await expect(page.locator('.ink-say')).toContainText('Um dedo desenha.');
    await drag();
    expect((await pen.state())!.ink).toBe(1);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the bar on top leaves the foot to the hand, and covers neither the staff nor a question', async () => {
    for (const [width, height] of SCREENS) {
      const { page, pen, errors } = await start(blank(12), { viewport: { width, height } }, false);
      await keep(page, { side: 'top' });
      await page.reload();
      await page.locator('#file').setInputFiles({ name: 'estudo.musicxml', mimeType: 'application/octet-stream', buffer: blank(12) });
      await expect(page.locator('#play')).toBeEnabled();
      await turnOn(page);
      await expect.poll(async () => (await pen.state())?.papers.length ?? 0).toBeGreaterThan(0);
      await pen.quiet();
      const at = await pen.paper();
      const bar = (await page.locator('.ink-bar').boundingBox())!;
      const desk = (await page.locator('#score').boundingBox())!;
      const name = `${width}×${height}`;
      expect(bar.y - desk.y, name).toBeLessThan(20);
      expect(at.y, name).toBeGreaterThan(bar.y + bar.height);
      expect(at.y + 4 * at.sp, name).toBeLessThan(desk.y + desk.height);
      await pen.stroke(Array.from({ length: 8 }, (_v, i) => ({ x: at.x + 4 * at.sp, y: at.y + i * 0.4 * at.sp })));
      const ask = page.locator('.ink-ask');
      await expect(ask).toBeVisible({ timeout: 9000 });
      const box = (await ask.boundingBox())!;
      expect(box.y >= bar.y + bar.height, name).toBe(true);
      // Escape puts the question away, and the ink stays
      await page.keyboard.press('Escape');
      await expect(ask).toBeHidden();
      expect((await pen.state())!.ink).toBe(1);
      // The menu opens on the screen
      await page.locator('.ink-more').click();
      const menu = (await page.locator('[role="menu"]').first().boundingBox())!;
      expect(menu.y, name).toBeGreaterThanOrEqual(0);
      expect(menu.y + menu.height, name).toBeLessThanOrEqual(height);
      await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test('a score too small to write on comes closer, and a big one starts at its first staff', async () => {
    const { page, pen, errors } = await start(blank(12));
    await page.locator('#zoom-level').fill('25');
    await page.locator('#zoom-level').press('Enter');
    await pen.quiet();
    const far = await pen.paper();
    await pen.stroke(Array.from({ length: 8 }, (_v, i) => ({ x: far.x + 20 + i * 2, y: far.y + 2 })));
    const now = await pen.quiet();
    expect(now.ink).toBe(0);
    await expect(page.locator('.ink-say')).toContainText('ficou mais perto');
    await page.waitForTimeout(1000);
    const near = await pen.paper();
    expect(near.sp).toBeGreaterThan(12);
    expect(near.y).toBeGreaterThan(140);
    expect(near.y).toBeLessThan(700);
    await pen.write(near, write(hand(3), [n(3, 3, 4)]));
    await expect.poll(async () => (await pen.state())!.ink).toBe(0);
    await pen.quiet();
    expect(music(await mscxOf(page))[0]).toBe('4:67 4:r 2:r');
    // What was written is said to who hears the app
    await expect(page.locator('.ink-dock [role="status"]')).toHaveText('Semínima');
    expect(errors).toEqual([]);
    await page.context().close();
    const one = blank(12).toString();
    const part = /<part id="P1">.*<\/part>/.exec(one)![0];
    const ids = Array.from({ length: 16 }, (_v, i) => `P${i + 1}`);
    const many = Buffer.from(one.replace(/<score-part .*<\/score-part>/, ids.map((id) => `<score-part id="${id}"><part-name>${id}</part-name></score-part>`).join('')).replace(part, ids.map((id) => part.replace('P1', id)).join('')));
    const big = await start(many, { viewport: { width: 820, height: 1180 } });
    const state = (await big.pen.state())!;
    expect(state.papers.at(-1)!.staff).toBe(0);
    const at = await big.pen.paper();
    expect(at.y).toBeGreaterThan(157);
    expect(at.y).toBeLessThan(1000);
    // Where the score is shown light on dark, the stroke being drawn is as the ink let go
    const looks = await big.page.evaluate(() => {
      document.documentElement.dataset.invert = '';
      const look = (of: string): string => getComputedStyle(document.querySelector(of)!).filter;
      return [look('.ink-live'), look('.ink-svg')];
    });
    expect(looks[0]).toContain('invert');
    expect(looks[0]).toBe(looks[1]);
    expect(big.errors).toEqual([]);
    await big.page.context().close();
  });

  // With a pen the first finger already moves the score: by the browser's own scroll, but on Windows, where it is the
  // app's. The second one joins, and the score goes on with the hand
  for (const [where, userAgent, scroll] of [
    ['a tablet', 'Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'scroll'],
    ['Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'own'],
  ] as const) test(`with a pen, a second finger that joins the first goes on moving the score, on ${where}`, async () => {
    const { page, pen, errors } = await start(blank(24), { viewport: { width: 820, height: 1180 }, userAgent });
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { id: number; x: number; y: number }[]): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const pair = (i: number): { id: number; x: number; y: number }[] => [1, 2].map((id) => ({ id, x: 300 + 90 * id - 8 * i, y: 640 }));
    const now = await pen.paper();
    await pen.stroke([{ x: now.x + 40, y: now.y + 10 }, { x: now.x + 60, y: now.y + 12 }]);
    await pen.quiet();
    await undo(page, pen);
    await expect(page.locator('#score')).toHaveAttribute('data-ink', scroll);
    await page.waitForTimeout(700);
    const [zoom, mid] = [await zoomOf(page), await scrollOf(page)];
    await send('touchStart', pair(0)[0]);
    for (let i = 1; i < 11; i += 1) {
      await send('touchMove', pair(i)[0]);
      await page.waitForTimeout(16);
    }
    await send('touchStart', ...pair(10));
    for (let i = 11; i < 26; i += 1) {
      await send('touchMove', ...pair(i));
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(200);
    await send('touchEnd');
    await pen.quiet();
    const by = (await scrollOf(page)).x - mid.x;
    expect(by).toBeGreaterThan(150);
    expect(by).toBeLessThan(215);
    expect(await zoomOf(page)).toBe(zoom);
    expect((await pen.state())!.ink).toBe(0);
    expect(errors).toEqual([]);
    await page.context().close();
  });
});
