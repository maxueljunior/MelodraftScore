// Item L79 of docs/LEVE.md: the copies of auto save with two tabs open (leve/src/autosave.ts), and the notice of a copy that
// was not written (leve/src/copyNotice.ts); and the folder of a score with no room for the new version, with the browser's own
// files (each thing that can fail there is in tests/unit/leveFolderSaving.test.ts).
// With COPIES_SHOTS=<folder>, it keeps the captures of the notice.
import { existsSync, readFileSync } from 'node:fs';
import { chromium, expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { test } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const SHOTS = process.env.COPIES_SHOTS;

test.describe('light version, the copies of auto save', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let browser: Browser;
  let url = '';
  const errors: string[] = [];
  test.beforeAll(async () => {
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4189, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0]!;
    browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  });
  test.afterAll(async () => {
    await browser?.close();
    await app?.close();
  });
  test.afterEach(() => expect(errors.splice(0)).toEqual([]));

  async function newContext(options: BrowserContextOptions = {}): Promise<BrowserContext> {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 }, ...options });
    await context.addInitScript(() => {
      // (to the downloads: no window of the system)
      Object.assign(window, { showSaveFilePicker: undefined, showDirectoryPicker: undefined });
      // The device without room for a copy, and a browser that gives the site no storage
      const w = window as unknown as { __full?: boolean; __refused?: boolean };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
        if (w.__full && this.name === 'copies') throw new DOMException('No room', 'QuotaExceededError');
        return put.apply(this, args);
      };
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (this: IDBFactory, ...args: Parameters<typeof open>) {
        if (w.__refused && args[0] === 'notavia-leve-autosave') throw new DOMException('Storage is blocked', 'SecurityError');
        return open.apply(this, args);
      };
    });
    return context;
  }
  async function start(context: BrowserContext): Promise<Page> {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await ready(page);
    return page;
  }
  const ready = (page: Page) => expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
  const tab = (page: Page) => page.locator('.tablist [role="tab"][aria-selected="true"]:not(.prop-tab)');
  async function openScore(page: Page, file = 'tests/fixtures/playback/repeats.mscz'): Promise<void> {
    await page.locator('#file').setInputFiles(file);
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  }
  const idle = (page: Page) => page.evaluate(() => (window as unknown as { leveIdle(): Promise<void> }).leveIdle());
  async function edit(page: Page): Promise<void> {
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('ArrowUp');
    await idle(page);
    await expect(tab(page)).toHaveText(/^\*/);
  }
  const turn = (page: Page) => page.evaluate(() => (window as unknown as { leveAutosaveNow(): Promise<void> }).leveAutosaveNow());
  /** The turns go on until the band is there, or gone: a key may still be on its way to the score at the first one */
  const turnsTo = (page: Page, shown: boolean) =>
    expect(async () => {
      await turn(page);
      expect(await page.locator('#copy-failed').isVisible()).toBe(shown);
    }).toPass({ timeout: 20_000 });
  const set = (page: Page, what: '__full' | '__refused', on: boolean) => page.evaluate(([name, value]) => Object.assign(window, { [name as string]: value }), [what, on] as const);
  /** The names of the copies kept */
  const copies = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const open = indexedDB.open('notavia-leve-autosave', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('copies', { keyPath: 'id' });
          open.onsuccess = () => {
            const all = open.result.transaction('copies').objectStore('copies').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(all.result.map(({ name }: { name: string }) => name).sort());
            };
          };
        }),
    );
  /** When the last one was written */
  const saved = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('notavia-leve-autosave', 1);
          open.onsuccess = () => {
            const all = open.result.transaction('copies').objectStore('copies').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(Math.max(0, ...all.result.map((copy: { saved: number }) => copy.saved)));
            };
          };
        }),
    );
  const asking = (page: Page) => page.getByRole('dialog', { name: 'A última visita terminou com alterações que não foram salvas.' });

  test('a score open in a tab is not offered in another, whose No and Esc leave its copy; once the first is gone, it is', async () => {
    const context = await newContext();
    // Left by a visit that is over
    const old = await start(context);
    await openScore(old, 'tests/fixtures/editor/real-chords.mscz');
    await edit(old);
    await turn(old);
    await expect.poll(() => copies(old)).toEqual(['real-chords.mscz']);
    await old.close();

    const a = await start(context);
    await expect(asking(a)).toContainText('Deseja restaurar real-chords?');
    await a.keyboard.press('Escape');
    await openScore(a);
    await edit(a);
    await turn(a);
    await expect.poll(() => copies(a)).toEqual(['real-chords.mscz', 'repeats.mscz']);

    // Another tab asks only for the old one: Esc leaves both
    const b = await start(context);
    await expect(asking(b)).toContainText('Deseja restaurar real-chords?');
    await b.keyboard.press('Escape');
    await expect(asking(b)).toHaveCount(0);
    expect(await copies(b)).toEqual(['real-chords.mscz', 'repeats.mscz']);
    // ... and No removes only it
    await b.reload();
    await ready(b);
    await asking(b).getByRole('button', { name: 'Não', exact: true }).click();
    await expect.poll(() => copies(b)).toEqual(['repeats.mscz']);
    // With only the copy of a tab that is open there is nothing to ask
    await b.reload();
    await ready(b);
    await b.waitForTimeout(1500);
    await expect(asking(b)).toHaveCount(0);
    expect(await b.evaluate(() => localStorage.getItem('leve.autosave'))).toBe('1');

    // The same file changed in this tab too: a copy for each
    await openScore(b);
    await edit(b);
    await turn(b);
    await expect.poll(() => copies(b)).toEqual(['repeats.mscz', 'repeats.mscz']);
    await b.close();

    // The first closes without saving: both are offered at the next visit, and both open
    await a.close();
    const c = await start(context);
    await expect(asking(c)).toContainText('Deseja restaurar repeats, repeats?');
    await asking(c).getByRole('button', { name: 'Sim', exact: true }).click();
    await expect(c.locator('.tablist [role="tab"]')).toHaveText(['*repeats', '*repeats'], { timeout: 60_000 });
    expect(await copies(c)).toEqual(['repeats.mscz', 'repeats.mscz']);
    await context.close();
  });

  test('a copy not written is said in a band, once, until one is, or the score is saved', async () => {
    const context = await newContext({ acceptDownloads: true });
    const page = await start(context);
    const band = page.locator('#copy-failed');
    await openScore(page);
    await edit(page);
    await turnsTo(page, false);
    await set(page, '__full', true);
    await edit(page);
    await turnsTo(page, true);
    await expect(band).toContainText('A cópia automática não foi gravada.');
    expect(await band.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    const said = band.getByRole('status');
    await expect(said).toHaveText(/A cópia automática não foi gravada\. Pode faltar espaço/);
    // (the copy before is as it was)
    expect(await copies(page)).toEqual(['repeats.mscz']);
    // It stays, without being said again, at the next turns
    await said.evaluate((el) => (el.textContent = ''));
    await edit(page);
    await turn(page);
    await page.waitForTimeout(300);
    await expect(band).toBeVisible();
    await expect(said).toHaveText('');
    // A copy that works takes it away
    await set(page, '__full', false);
    await edit(page);
    await turnsTo(page, false);

    // Closed by the person, it does not come back for the same trouble, and does after a copy that worked
    await set(page, '__full', true);
    await edit(page);
    await turnsTo(page, true);
    await band.getByRole('button', { name: 'Fechar' }).click();
    await expect(band).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    await edit(page);
    await turn(page);
    await page.waitForTimeout(300);
    await expect(band).toBeHidden();
    await set(page, '__full', false);
    const was = await saved(page);
    await edit(page);
    await expect.poll(async () => (await turn(page), saved(page))).toBeGreaterThan(was);
    await set(page, '__full', true);
    await edit(page);
    await turnsTo(page, true);

    // From another score that is open, it says which one, and its Save saves that one
    await openScore(page, 'tests/fixtures/editor/real-chords.mscz');
    await expect(tab(page)).toHaveText(/real-chords/);
    await expect(band).toContainText('A cópia automática de repeats não foi gravada.');
    const [download] = await Promise.all([page.waitForEvent('download'), band.getByRole('button', { name: 'Salvar' }).click()]);
    expect(download.suggestedFilename()).toBe('repeats.mscz');
    await expect(tab(page)).toHaveText('repeats');
    await expect(band).toBeHidden();
    await expect.poll(() => copies(page)).toEqual([]);

    // Undone to the score as it was opened (UndoStack::isClean), there is nothing to say
    await page.locator('.tablist').getByRole('tab', { name: 'real-chords' }).click();
    await expect(tab(page)).toHaveText('real-chords');
    await edit(page);
    await turnsTo(page, true);
    await expect(band).toContainText('A cópia automática não foi gravada.');
    await page.keyboard.press('Control+z');
    await idle(page);
    await expect(tab(page)).toHaveText('real-chords');
    await expect(band).toBeHidden();
    // ... nor with auto save off
    await edit(page);
    await turnsTo(page, true);
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await page.getByRole('menuitem', { name: 'Preferências…' }).click();
    const prefs = page.getByRole('dialog', { name: 'Preferências' });
    await prefs.getByRole('tab', { name: 'Salvar e publicar' }).click();
    await prefs.getByRole('checkbox', { name: 'Salvar automaticamente a cada' }).uncheck();
    await prefs.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(band).toBeHidden();
    await context.close();
  });

  test('a browser that gives the site no storage is not asked about it', async () => {
    const context = await newContext();
    const page = await start(context);
    await set(page, '__refused', true);
    await openScore(page);
    await edit(page);
    await turn(page);
    await page.waitForTimeout(500);
    await expect(page.locator('#copy-failed')).toBeHidden();
    await context.close();
  });

  test('Save in the folder of a score with no room, at the first file, in the middle and at the last: the folder is as it was, and then it saves', async () => {
    const dir = 'tests/fixtures/folders/parts';
    const files = ['parts.mscx', 'score_style.mss', 'audiosettings.json', 'viewsettings.json', 'automation.json', 'META-INF/container.xml', 'Thumbnails/thumbnail.png',
      'Excerpts/0_Flute/0_Flute.mscx', 'Excerpts/0_Flute/0_Flute.mss', 'Excerpts/1_Piano/1_Piano.mscx', 'Excerpts/1_Piano/1_Piano.mss']
      .map((path) => ({ path, bytes: [...readFileSync(`${dir}/${path}`)] }));
    const context = await newContext();
    await context.addInitScript(() => {
      // The browser's dialogs answered by the page's private storage, and the n-th write or close that has no room
      const w = window as unknown as { __room: { step: string; n: number }; __count: Record<string, number> };
      Object.assign(window, {
        showDirectoryPicker: async () => (await navigator.storage.getDirectory()).getDirectoryHandle('parts'),
        showSaveFilePicker: async () => Promise.reject(new Error('Save should not ask where')),
        __room: { step: '', n: 0 },
        __count: { write: 0, close: 0 },
      });
      const proto = FileSystemWritableFileStream.prototype as unknown as Record<string, (...args: unknown[]) => Promise<void>>;
      for (const step of ['write', 'close']) {
        const real = step === 'close' ? (WritableStream.prototype as unknown as typeof proto).close : proto[step];
        proto[step] = async function (this: unknown, ...args: unknown[]) {
          if (w.__room.step === step && (w.__count[step] += 1) === w.__room.n) throw new DOMException('No room', 'QuotaExceededError');
          if (w.__room.step !== step) w.__count[step] += 1;
          return real.apply(this, args);
        };
      }
    });
    const page = await start(context);
    await page.evaluate(async (list) => {
      const root = await navigator.storage.getDirectory();
      for (const { path, bytes } of list) {
        let at = await root.getDirectoryHandle('parts', { create: true });
        const names = path.split('/');
        for (const name of names.slice(0, -1)) at = await at.getDirectoryHandle(name, { create: true });
        const writable = await (await at.getFileHandle(names.at(-1)!, { create: true })).createWritable();
        await writable.write(new Uint8Array(bytes));
        await writable.close();
      }
    }, files);
    const folder = () =>
      page.evaluate(async () => {
        const out: Record<string, string> = {};
        const read = async (at: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
          for await (const [name, entry] of (at as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
            if (entry.kind === 'directory') await read(entry as FileSystemDirectoryHandle, `${prefix}${name}/`);
            else out[prefix + name] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await (await (entry as FileSystemFileHandle).getFile()).arrayBuffer()))].join();
          }
        };
        await read(await (await navigator.storage.getDirectory()).getDirectoryHandle('parts'), '');
        return out;
      });
    const room = (step: string, n: number) => page.evaluate((to) => Object.assign(window, { __room: to, __count: { write: 0, close: 0 } }), { step, n });
    const counted = () => page.evaluate(() => (window as unknown as { __count: Record<string, number> }).__count);
    const toast = page.locator('#toast');
    const save = async () => {
      await toast.evaluate((el) => (el.textContent = ''));
      await page.locator('#score').focus();
      await page.keyboard.press('Control+S');
    };
    // (its measures are empty: a note in the first rest)
    const note = async (on: Page) => {
      await on.locator('#score').focus();
      await on.keyboard.press('Control+Home');
      for (const key of ['n', 'c', 'Escape', 'Escape']) await on.keyboard.press(key);
      await idle(on);
      await expect(tab(on)).toHaveText('*parts.mscx');
    };
    await openScore(page, `${dir}/parts.mscx`);
    await note(page);
    const before = await folder();
    for (const [step, n] of [['write', 1], ['write', 4], ['close', 1], ['close', 3]] as const) {
      await room(step, n);
      await save();
      await expect(toast, `${step} ${n}`).toHaveText('Não foi possível salvar parts: a pasta parts continua como estava (No room)');
      expect(await folder(), `${step} ${n}`).toEqual(before);
      await expect(tab(page)).toHaveText('*parts.mscx');
    }
    // With room it saves; how many files it wrote says which one is the last, the score
    await room('', 0);
    await save();
    await expect(toast).toHaveText('Salvo: parts/parts.mscx.');
    const wrote = await counted();
    expect(wrote.write).toBe(wrote.close);
    const saved = await folder();
    expect(Object.keys(saved)).toEqual(expect.arrayContaining(files.map(({ path }) => path)));
    expect(saved['parts.mscx']).not.toBe(before['parts.mscx']);
    await note(page);
    await room('', 0);
    await save();
    await expect(toast).toHaveText('Salvo: parts/parts.mscx.');
    const { close: last } = await counted();
    await note(page);
    const again = await folder();
    for (const step of ['write', 'close']) {
      await room(step, last);
      await save();
      await expect(toast, `${step}, the last`).toHaveText(/a pasta parts continua como estava/);
      expect(await folder(), `${step}, the last`).toEqual(again);
    }
    await context.close();
  });

  const SCREENS: [name: string, width: number, height: number, touch: boolean, most: number][] = [
    ['computer', 1600, 1000, false, 42],
    ['tablet', 820, 1180, true, 54],
    ['phone', 390, 664, true, 46],
    ['phone-side', 664, 390, true, 46],
  ];
  for (const [name, width, height, touch, most] of SCREENS) {
    test(`the band takes one row of the ${name}, in the seven languages, and covers nothing`, async () => {
      const context = await newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
      const page = await start(context);
      await openScore(page);
      await edit(page);
      const band = page.locator('#copy-failed');
      const room = () => page.locator('#score').evaluate((el) => el.getBoundingClientRect().height);
      // With the notes selected (on a phone, the keys to write are there), then with none
      const writing = await room();
      await page.keyboard.press('Escape');
      await idle(page);
      const before = await room();
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-before.png` });
      await edit(page);
      await set(page, '__full', true);
      await turn(page);
      if (name === 'phone-side') {
        // (no height for both: said in passing, and the band comes once the keys go)
        await expect(page.locator('#toast')).toHaveText('A cópia automática não foi gravada.');
        await expect(band).toBeHidden();
      } else await expect(band).toBeVisible();
      const withBand = await room();
      expect(writing - withBand).toBeLessThanOrEqual(name === 'phone-side' ? 0 : most);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-writing.png` });
      await page.keyboard.press('Escape');
      await idle(page);
      await expect(band).toBeVisible();
      const row = (await band.boundingBox())!;
      if (SHOTS) console.log(`${name}: the score ${before} -> ${await room()}, writing ${writing} -> ${withBand}, the band ${row.height}`);
      expect(row.height).toBeLessThanOrEqual(most);
      expect(before - (await room())).toBeLessThanOrEqual(most);
      // Nothing under it: what is there is the band's own
      expect(await band.evaluate((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        return [0.02, 0.25, 0.5, 0.75, 0.98].every((x) => el.contains(document.elementFromPoint(left + (right - left) * x, (top + bottom) / 2)));
      })).toBe(true);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
      if (touch) {
        // A finger has 44 px on each button
        for (const button of await band.getByRole('button').all()) {
          const box = (await button.boundingBox())!;
          expect(await button.evaluate((el, [x, y]) => [-21, 21].every((d) => el.contains(document.elementFromPoint(x, y + d))), [box.x + box.width / 2, row.y + row.height / 2] as const)).toBe(true);
          expect(box.width).toBeGreaterThanOrEqual(44);
        }
      }
      await context.close();
      for (const locale of ['en-US', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN']) {
        const other = await newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale });
        const there = await start(other);
        await openScore(there);
        await edit(there);
        await there.keyboard.press('Escape');
        await idle(there);
        await set(there, '__full', true);
        await turn(there);
        const line = there.locator('#copy-failed');
        await expect(line).toBeVisible();
        expect((await line.boundingBox())!.height, locale).toBeLessThanOrEqual(most);
        expect(await line.locator('.copy-failed-title').evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1), locale).toBe(true);
        if (SHOTS) await there.screenshot({ path: `${SHOTS}/${name}-${locale}.png` });
        await other.close();
      }
    });
  }
});
