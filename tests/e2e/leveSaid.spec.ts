// Item L83 of docs/LEVE.md: on a phone, which has no status bar, what is selected is said to the screen reader by a line of its
// own (#selection-said, leve/src/main.ts); on a computer and a tablet the status bar says it, as before. In Chromium and WebKit.
// With SAID_SHOTS=<folder>, it keeps the captures and the heights of the score (LEVE_OUT=<folder> measures another build).
import { appendFileSync, existsSync } from 'node:fs';
import { chromium, expect, webkit, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { test } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const SHOTS = process.env.SAID_SHOTS;
const note = (step: string, octave: number, type: string, duration: number, chord = false) =>
  `<note>${chord ? '<chord/>' : ''}<pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><type>${type}</type></note>`;
/** A chord, a rest and a note; then bars with one whole note each, in the space under the top one */
const SCORE = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${note('F', 4, 'quarter', 1)}${note('C', 5, 'quarter', 1, true)}<note><rest/><duration>1</duration><type>quarter</type></note>${note('A', 4, 'half', 2)}</measure>
<measure number="2">${note('C', 5, 'whole', 4)}</measure><measure number="3">${note('C', 5, 'whole', 4)}</measure></part></score-partwise>`;

const PHONE = { locale: 'pt-BR', viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } satisfies BrowserContextOptions;
const ON_ITS_SIDE = { ...PHONE, viewport: { width: 664, height: 390 } };

for (const { name, type, options } of [
  { name: 'chromium', type: chromium, options: { executablePath, args: ['--no-sandbox'] } },
  { name: 'webkit', type: webkit, options: {} },
]) {
  test.describe(`light version, the selection said, in ${name}`, () => {
    test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
    test.skip(!existsSync(executablePath && name === 'chromium' ? executablePath : type.executablePath()), `${name} is not installed`);
    let app: PreviewServer;
    let browser: Browser;
    let url = '';
    test.beforeAll(async () => {
      app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4193, strictPort: false, open: false } });
      url = app.resolvedUrls!.local[0]!;
      browser = await type.launch(options);
    });
    test.afterAll(async () => {
      await browser?.close();
      await app?.close();
    });

    async function open(context: BrowserContextOptions): Promise<Page> {
      const page = await (await browser.newContext(context)).newPage();
      await page.addInitScript(() => {
        // (no sound for what is selected: the status bar would say that it gets ready)
        localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false }));
        // What a screen reader hears: each new text of a live region that is there for it
        const heard: string[] = [];
        Object.assign(window, { heard });
        new MutationObserver((changes) => {
          const regions = new Set<Element>();
          for (const { target } of changes) {
            const region = (target instanceof Element ? target : target.parentElement)?.closest('[role="status"], [role="alert"], [aria-live]');
            if (region && region.getAttribute('aria-live') !== 'off' && region.checkVisibility({ visibilityProperty: true })) regions.add(region);
          }
          for (const region of regions) if (region.textContent) heard.push(region.textContent);
        }).observe(document, { subtree: true, childList: true, characterData: true });
      });
      await page.goto(url);
      await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
      await page.locator('#file').setInputFiles({ name: 'said.musicxml', mimeType: 'application/xml', buffer: Buffer.from(SCORE) });
      await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
      await expect(page.locator('canvas.page[data-drawn]').first()).toBeVisible({ timeout: 60_000 });
      return page;
    }
    const idle = (page: Page) => page.evaluate(() => (window as unknown as { leveIdle(): Promise<void> }).leveIdle());
    const heard = (page: Page, clear = false) => page.evaluate((c) => (c ? (window as unknown as { heard: string[] }).heard.splice(0) : [...(window as unknown as { heard: string[] }).heard]), clear);
    /** The middle of what is drawn in the selection's color, in the window */
    const blue = (page: Page) =>
      page.locator('canvas.page').first().evaluate((canvas: HTMLCanvasElement) => {
        const { width, height } = canvas;
        const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
        let [x0, y0, x1, y1] = [width, height, -1, -1];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 2] - data[i] < 60) continue;
          const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
          [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
        }
        const box = canvas.getBoundingClientRect();
        return x1 < 0 ? null : { x: box.x + ((x0 + x1) / 2) * (box.width / width), y: box.y + ((y0 + y1) / 2) * (box.height / height) };
      });
    /** Where the chord's top note, the rest and the middle of bar 2 are, found with the keys; nothing is selected at the end */
    async function places(page: Page) {
      const found: { x: number; y: number }[] = [];
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < 9 && found.length < 5; i++) {
        await page.keyboard.press('ArrowRight');
        await idle(page);
        const text = (await page.locator('#status').textContent()) ?? '';
        if (!/^(Nota|Pausa);/.test(text)) continue;
        await expect(async () => {
          const at = await blue(page);
          // (drawn again after the last one)
          expect(at && (!found.length || at.x > found.at(-1)!.x + 2)).toBeTruthy();
          found.push(at!);
        }).toPass({ timeout: 10_000 });
      }
      expect(found).toHaveLength(5);
      await page.keyboard.press('Escape');
      await expect(page.locator('#status')).toHaveText('');
      await idle(page);
      const [chord, rest, , second, third] = found;
      return { chord, rest, bar: { x: second.x + (third.x - second.x) / 2, y: second.y } };
    }

    for (const [way, context] of [['upright', PHONE], ['on its side', ON_ITS_SIDE]] as const) {
      test(`on a phone ${way}, a note, a chord, a rest and a bar touched are said, once each`, async () => {
        const page = await open(context);
        const at = await places(page);
        const status = (text: RegExp) => page.getByRole('status').filter({ hasText: text });
        await page.waitForTimeout(400);
        expect(await page.getByRole('status').filter({ hasText: /Compasso/ }).count()).toBe(0);
        for (const [place, says] of [
          [at.chord, /^Nota;.*Compasso: 1;/],
          [at.rest, /^Pausa;.*Compasso: 1;/],
          [at.bar, /^Seleção de tessitura; Compasso inicial: 2;/],
        ] as const) {
          await heard(page, true);
          await page.touchscreen.tap(place.x, place.y);
          // (by the accessibility tree: what is not shown has no role there)
          await expect(status(says)).toHaveCount(1);
          await page.waitForTimeout(500);
          expect((await heard(page)).filter((text) => says.test(text))).toHaveLength(1);
          // The same as the status bar would say
          expect(await status(says).textContent()).toBe(await page.locator('#status').textContent());
        }
        // The other note of the chord, and a note written by the touch keys
        await page.touchscreen.tap(at.chord.x, at.chord.y);
        await expect(status(/^Nota; Altura: C5;/)).toHaveCount(1);
        await page.locator('#score').focus();
        await page.keyboard.press('Alt+ArrowDown');
        await expect(status(/^Nota; Altura: F4;/)).toHaveCount(1);
        await page.locator('.tp [data-a="note-input"]').tap();
        await expect(page.locator('.input-cursor')).toBeVisible();
        await heard(page, true);
        await page.locator('#note-keys [data-key="g"]').tap();
        await expect(status(/^Nota; Altura: G/)).toHaveCount(1);
        await page.waitForTimeout(500);
        expect((await heard(page)).filter((text) => /^Nota;/.test(text))).toHaveLength(1);
        await page.locator('.tp [data-a="note-input"]').tap();
        // Nothing else of the status bar came with it, and nothing new takes the keyboard
        await expect(page.locator('footer.stat')).toBeHidden();
        expect(await page.locator('#selection-said').evaluate((e: HTMLElement) => e.tabIndex)).toBe(-1);
        // Nothing selected: nothing left to be read
        await page.locator('#score').focus();
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(page.locator('#selection-said')).toHaveText('');
        await page.context().close();
      });
    }

    test('a lasso on a narrow window is said when it ends, and playing says nothing', async () => {
      const page = await open({ locale: 'pt-BR', viewport: { width: 390, height: 664 } });
      const at = await places(page);
      const said = page.locator('#selection-said');
      await heard(page, true);
      await page.keyboard.down('Shift');
      // (from under the staff, where there is nothing: first around the rest alone, then up to bar 2's note)
      await page.mouse.move(at.rest.x - 10, at.rest.y + 50);
      await page.mouse.down();
      const shown: (string | null)[] = [];
      for (const [x, y] of [[at.rest.x + 6, at.rest.y + 20], [at.rest.x + 9, at.rest.y - 12], [at.rest.x + 10, at.rest.y - 14], [at.bar.x, at.rest.y - 14]]) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(500);
        shown.push(await page.locator('#status').textContent());
      }
      expect(shown.join()).toContain('Pausa;');
      expect((await heard(page)).filter((text) => /Nota;|Pausa;|Seleção/.test(text))).toEqual([]);
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await expect(said).toHaveText(/^Seleção de tessitura;/);
      expect((await heard(page)).filter((text) => /Nota;|Pausa;|Seleção/.test(text))).toHaveLength(1);
      // The arrows pressed one after the other: where they stop is said
      await page.keyboard.press('Escape');
      await expect(said).toHaveText('');
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Home');
      await heard(page, true);
      await page.evaluate(() => {
        for (let i = 0; i < 12; i++) document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
      });
      await expect(said).toHaveText(/Compasso: 3;/);
      await page.waitForTimeout(500);
      expect((await heard(page)).filter((text) => /Compasso/.test(text)).length).toBeLessThan(6);
      if (name === 'chromium' && existsSync(`${process.env.LEVE_OUT || 'dist-leve'}/sound`)) {
        await page.keyboard.press('Escape');
        await expect(said).toHaveText('');
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        await page.keyboard.press('ArrowRight');
        await expect(said).toHaveText(/./);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(async () => (await (window as unknown as { levePlayState(): Promise<{ status: string }> }).levePlayState()).status), { timeout: 60_000 }).toBe('running');
        await heard(page, true);
        await page.waitForTimeout(2000);
        expect(await heard(page)).toEqual([]);
      }
      await page.context().close();
    });

    test('a computer and a tablet say it by the status bar alone', async () => {
      for (const viewport of [{ width: 1600, height: 1000 }, { width: 820, height: 1180 }]) {
        const page = await open({ locale: 'pt-BR', viewport, hasTouch: viewport.width === 820 });
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        await page.keyboard.press('ArrowRight');
        const regions = page.getByRole('status').filter({ hasText: /Compasso: 1;/ });
        await expect(regions).toHaveCount(1);
        await page.waitForTimeout(500);
        await expect(regions).toHaveCount(1);
        await expect(regions).toHaveId('status');
        await expect(page.locator('#selection-said')).toBeHidden();
        await page.context().close();
      }
    });

    test('the heights of the score', async () => {
      test.skip(!SHOTS, 'measured by hand, with SAID_SHOTS');
      for (const [way, context] of [
        ['upright', PHONE],
        ['side', ON_ITS_SIDE],
        ['tablet', { locale: 'pt-BR', viewport: { width: 820, height: 1180 }, hasTouch: true }],
        ['computer', { locale: 'pt-BR', viewport: { width: 1600, height: 1000 } }],
      ] as const) {
        const page = await open(context);
        const measure = async (mode: string) => {
          await idle(page);
          await page.waitForTimeout(500);
          const got = await page.evaluate(() => {
            const { x, y, width, height } = document.querySelector('#score')!.getBoundingClientRect();
            const { scrollWidth, scrollHeight } = document.documentElement;
            return { score: [x, y, width, height], page: [scrollWidth, scrollHeight] };
          });
          appendFileSync(`${SHOTS}/heights.txt`, `${name} ${way} ${mode} ${JSON.stringify(got)}\n`);
          await page.screenshot({ path: `${SHOTS}/${name}-${way}-${mode}.png` });
        };
        await measure('read');
        await page.locator('#score').focus();
        await page.keyboard.press('Control+Home');
        await page.keyboard.press('ArrowRight');
        await measure('selected');
        await page.keyboard.press('n');
        await measure('writing');
        await page.context().close();
      }
    });
  });
}
