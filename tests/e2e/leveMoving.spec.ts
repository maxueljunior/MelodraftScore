// Item L16 of docs/LEVE.md: what the old address of the light version kept, taken to the new one, between two windows and by
// a file (leve/src/moving.ts, bring.ts, keptData.ts). The built page (dist-leve/) is answered at the two real addresses,
// and at a third that is neither, from the disk: nothing goes to the network.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium, expect, firefox, test, webkit, type BrowserContext, type Page } from '@playwright/test';
import { headersFor, readRules } from '../../tools/leve/pages-headers.mjs';
import { headerComplaint, refusedInLeaving } from './leveCsp';

const OLD = 'https://notavia.pages.dev';
const NEW = 'https://app.melodraft.com';
const OTHER = 'https://other.example';
const DIST = process.env.LEVE_OUT || 'dist-leve';
const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const SECOND = 'tests/fixtures/playback/repeats.mscz';
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

/** What _headers says of each answer, at both addresses (item L19). */
const RULES = readRules(readFileSync(`${DIST}/_headers`, 'utf8'));

async function addresses(context: BrowserContext): Promise<void> {
  await context.route('**/*', async (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (![OLD, NEW, OTHER].includes(origin)) return route.abort();
    if (origin === OTHER && pathname === '/blank') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>other</title>' });
    const path = join(DIST, normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!(await stat(path).catch(() => null))?.isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ headers: { ...headersFor(RULES, pathname), 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }, body: await readFile(path) });
  });
}

type Entry = Record<string, unknown>;
/** Puts entries in one of the app's databases; `files`: the fields that are Blobs, given as bytes. */
const put = (page: Page, db: string, store: string, entries: Entry[]) =>
  page.evaluate(
    async ([name, storeName, list]) => {
      const opened = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: name.endsWith('plugins') ? 'path' : 'id' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const blob = (text: string) => new Blob([text]);
      await new Promise<void>((resolve, reject) => {
        const tx = opened.transaction(storeName, 'readwrite');
        for (const entry of list) {
          const { file, blob: content, bytes, ...rest } = entry as Record<string, string>;
          tx.objectStore(storeName).put({ ...rest, ...(file ? { file: blob(file) } : {}), ...(content ? { blob: blob(content) } : {}), ...(bytes ? { bytes: new TextEncoder().encode(bytes).buffer } : {}) });
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      opened.close();
    },
    [db, store, entries] as const,
  );
/** Everything an address keeps: the three databases, with the contents as text, and the settings. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const read = async (name: string, store: string) => {
      const opened = await new Promise<IDBDatabase | null>((resolve) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      });
      if (!opened?.objectStoreNames.contains(store)) return {};
      const all = await new Promise<Record<string, unknown>[]>((resolve) => {
        const request = opened.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as Record<string, unknown>[]);
      });
      const sha = async (bytes: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 8).join('.');
      const out: Record<string, unknown> = {};
      for (const entry of all) {
        const content = (entry.file ?? entry.blob) as Blob | undefined;
        const folder = entry.folder as { path: string; file: Blob }[] | undefined;
        out[String(entry.id ?? entry.path)] = {
          name: entry.name,
          opened: entry.opened,
          sha: await sha(content ? await content.arrayBuffer() : (entry.bytes as ArrayBuffer)),
          ...(entry.thumb ? { thumb: await sha(await (entry.thumb as Blob).arrayBuffer()) } : {}),
          ...(folder ? { folder: await Promise.all(folder.map(async (f) => [f.path, await sha(await f.file.arrayBuffer())])) } : {}),
        };
      }
      // (only now: WebKit may not find a file's contents once its database is closed)
      opened.close();
      return out;
    };
    return {
      recents: await read('notavia-leve', 'recent'),
      copies: await read('notavia-leve-autosave', 'copies'),
      plugins: await read('notavia-leve-plugins', 'files'),
      settings: { ...localStorage } as Record<string, string>,
    };
  });

const score = (id: string, opened: number, text: string): Entry => ({ id, name: `${id}.mscz`, modified: 1, opened, file: text });
const MANIFEST = (uri: string) => JSON.stringify({ uri, type: 'macros', title: uri.split('/').pop(), actions: [{ code: 'main', path: 'main.js', title: 'Main' }] });
const homeReady = (page: Page) => expect(page.locator('#home h1').first()).toBeVisible({ timeout: 60_000 });

/** The old address with real scores the app opened, and the rest put in by hand. */
async function fillOld(page: Page): Promise<void> {
  await page.goto(OLD);
  await homeReady(page);
  for (const file of [TRIUMPH, SECOND]) {
    await page.locator('#file').setInputFiles(file);
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  }
  // (the app has finished with its own list, which keeps 10 as it opens scores: the pictures come last. Tried again: WebKit does
  // not read a file whose entry is written over meanwhile)
  await expect(async () => expect(Object.values((await kept(page)).recents).filter((entry) => (entry as Entry).thumb)).toHaveLength(2)).toPass({ timeout: 30_000 });
  await put(page, 'notavia-leve', 'recent', [score('shared', 50, 'of the old address'), ...Array.from({ length: 8 }, (_, i) => score(`old${i}`, i + 1, `old score ${i}`))]);
  await put(page, 'notavia-leve-autosave', 'copies', [{ id: 'copy', name: 'copy.mscz', saved: 7, bytes: 'a copy' }, { id: 'both', name: 'both.mscz', saved: 8, bytes: 'the old copy' }]);
  await put(page, 'notavia-leve-plugins', 'files', [
    { path: 'extensions/mine_1/manifest.json', blob: MANIFEST('musescore://extensions/mine') },
    { path: 'extensions/mine_1/main.js', blob: 'function main() {}' },
    { path: 'extensions/both_1/manifest.json', blob: MANIFEST('musescore://extensions/both') },
    { path: 'extensions/both_1/main.js', blob: 'old' },
  ]);
  await page.evaluate(() => {
    localStorage.setItem('leve.autosave', '1');
    localStorage.setItem('leve.prefs.app', JSON.stringify({ autoSaveInterval: 9 }));
    localStorage.setItem('leve.shortcuts', JSON.stringify({ 'file-open': 'Ctrl+Alt+9' }));
    localStorage.setItem('leve.plugins', JSON.stringify(['musescore://extensions/mine']));
    localStorage.setItem('leve.metricUnit', '1');
    localStorage.setItem('leve.audio.outputDevice', 'only here');
  });
}
/** Loaded again; the copies are offered back, as always: left for later. */
async function reloadOld(page: Page): Promise<void> {
  await page.reload();
  await expect(page.locator('#ask-dlg')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#ask-dlg')).toBeHidden();
}
/** The new address, where the person already worked. */
async function fillNew(page: Page): Promise<void> {
  // (a page that does not start the app)
  await page.goto(`${NEW}/404.html`);
  await put(page, 'notavia-leve', 'recent', [score('shared', 90, 'of the new address'), score('own', 80, 'own score')]);
  await put(page, 'notavia-leve-autosave', 'copies', [{ id: 'both', name: 'both.mscz', saved: 9, bytes: 'the new copy' }]);
  await put(page, 'notavia-leve-plugins', 'files', [
    { path: 'extensions/both_9/manifest.json', blob: MANIFEST('musescore://extensions/both') },
    { path: 'extensions/both_9/main.js', blob: 'new' },
  ]);
  await page.evaluate(() => {
    localStorage.setItem('leve.autosave', '1');
    localStorage.setItem('leve.metricUnit', '0');
  });
}
type Kept = Awaited<ReturnType<typeof kept>>;
/** Nothing of the old address changed, what the new one had is as it was, and the rest arrived. */
function checkMoved(old: Kept, before: Kept, after: Kept): void {
  for (const what of ['recents', 'copies', 'plugins'] as const) expect(after[what]).toMatchObject(before[what]);
  for (const [id, entry] of Object.entries(old.recents)) if (id !== 'shared') expect(after.recents[id], id).toEqual(entry);
  // (the same score with other work in it at each address: both are kept)
  const second = (what: Record<string, unknown>, id: string) => Object.entries(what).filter(([key]) => key.startsWith(`${id}\u0000`) && /^[0-9a-f]+$/.test(key.slice(id.length + 1)));
  expect(second(after.recents, 'shared').map(([, entry]) => entry)).toEqual([old.recents.shared]);
  expect(Object.keys(after.recents)).toHaveLength(13);
  expect(second(after.copies, 'both').map(([, entry]) => (entry as Entry).sha)).toEqual([(old.copies.both as Entry).sha]);
  expect(Object.keys(after.copies)).toHaveLength(3);
  expect(after.copies.copy).toEqual(old.copies.copy);
  expect(Object.keys(after.plugins).sort()).toEqual(['extensions/both_9/main.js', 'extensions/both_9/manifest.json', 'extensions/mine_1/main.js', 'extensions/mine_1/manifest.json']);
  expect(after.settings).toMatchObject({ 'leve.metricUnit': '0', 'leve.autosave': '1', 'leve.prefs.app': old.settings['leve.prefs.app'], 'leve.shortcuts': old.settings['leve.shortcuts'], 'leve.plugins': old.settings['leve.plugins'] });
  expect(after.settings).not.toHaveProperty(['leve.audio.outputDevice']);
}

const ENGINE_BUILT = existsSync('.cache/leve/engine/leve_engine.wasm');
const BROWSERS = { chromium, firefox, webkit };

for (const [name, type] of Object.entries(BROWSERS)) {
  test.describe(`the move to the new address, ${name}`, () => {
    test.skip(!ENGINE_BUILT, 'the engine is not built (bash tools/leve/setup.sh)');
    test.skip(!(name === 'chromium' && executablePath) && !existsSync(type.executablePath()), `${name} is not installed`);
    test.describe.configure({ timeout: 60_000 });

    let context: BrowserContext;
    let profile = '';
    const errors: string[] = [];
    test.beforeEach(async () => {
      // (a profile on the disk: WebKit keeps no file in a private window's database, and on Windows opens none whose path is long)
      profile = mkdtempSync(join(tmpdir(), 'mv-'));
      context = await type.launchPersistentContext(profile, { executablePath: name === 'chromium' ? executablePath : undefined, locale: 'pt-BR', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
      errors.length = 0;
      context.on('weberror', (error) => refusedInLeaving(error.error().message) || errors.push(error.error().message));
      context.on('console', (message) => {
        const complaint = headerComplaint(message);
        if (complaint) errors.push(complaint);
      });
      await addresses(context);
    });
    test.afterEach(async () => {
      await context.close();
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      expect(errors).toEqual([]);
    });

    test('between two windows: everything arrives, and nothing that was there is lost', async () => {
      const page = await context.newPage();
      const there = await context.newPage();
      await fillNew(there);
      const before = await kept(there);
      await there.close();
      await fillOld(page);
      await reloadOld(page);
      await expect(page.locator('.mv')).toBeVisible();
      const old = await kept(page);

      const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('.mv .btn', { hasText: 'Levar para o novo endereço' }).click()]);
      await expect(popup.locator('.mv-card h1')).toHaveText('Suas partituras estão aqui', { timeout: 60_000 });
      await expect(popup.locator('.mv-body li')).toHaveText(['11 partituras recentes', '2 cópias não salvas', '1 plugin', 'preferências']);
      await expect(page.locator('.mv-status')).toContainText('suas partituras estão em app.melodraft.com');
      expect(popup.url()).toBe(`${NEW}/`);
      expect(await popup.evaluate(() => window.opener)).toBeNull();
      const arrived = await kept(popup);
      checkMoved(old, before, arrived);
      const { settings: oldSettings, ...oldNow } = await kept(page);
      expect(oldNow).toEqual({ recents: old.recents, copies: old.copies, plugins: old.plugins });
      expect(oldSettings).toMatchObject(old.settings);

      // The app starts with them, with no notice, and a score opens
      await popup.locator('.btn', { hasText: 'Abrir o Melodraft' }).click();
      await expect(popup.locator('#ask-dlg')).toBeVisible({ timeout: 60_000 });
      await popup.keyboard.press('Escape');
      await expect(popup.locator('#recent tbody tr')).toHaveCount(13);
      await expect(popup.locator('.mv, .mv-again')).toHaveCount(0);
      await popup.locator('#recent .rec-name', { hasText: 'triumph' }).click();
      await expect(popup.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
      // (the list keeps what arrived, though it is longer than the app's own, and every file in it. Tried again: the app
      // writes the opened score's entry now, and WebKit does not read a file whose entry is written over meanwhile)
      const contents = (recents: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(recents as Record<string, { sha: string; folder?: unknown }>).map(([id, { sha, folder }]) => [id, { sha, folder }]));
      expect(Object.keys(arrived.recents)).toHaveLength(13);
      await expect(async () => expect(contents((await kept(popup)).recents)).toEqual(contents(arrived.recents))).toPass({ timeout: 20_000 });

      // Again: there is nothing new
      await page.bringToFront();
      const [again] = await Promise.all([context.waitForEvent('page'), page.locator('.mv .btn', { hasText: 'Levar para o novo endereço' }).click()]);
      await expect(again.locator('.mv-card h1')).toHaveText('Já estava tudo aqui', { timeout: 60_000 });
      expect(Object.keys((await kept(again)).recents)).toHaveLength(13);
    });

    test('cut short, and refused by the browser halfway: nothing is lost, and the next time completes it', async () => {
      const page = await context.newPage();
      const there = await context.newPage();
      await fillNew(there);
      const before = await kept(there);
      await fillOld(page);
      await reloadOld(page);
      const old = await kept(page);
      const take = async () => (await Promise.all([context.waitForEvent('page'), page.locator('.mv .btn', { hasText: 'Levar para o novo endereço' }).click()]))[0];

      // The other window closed before it took anything
      await (await take()).close();
      await expect(page.locator('.mv-status')).toContainText('foi fechada antes do fim');
      expect(await kept(there)).toEqual(before);

      // The browser refuses the copies (no room), after the recent scores were kept
      await context.addInitScript(() => {
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (this: IDBObjectStore, ...args: [unknown]) {
          const request = add.apply(this, args);
          if (this.name === 'copies' && !document.cookie.includes('room')) this.transaction.abort();
          return request;
        };
      });
      const refused = await take();
      await expect(refused.locator('.mv-card h1')).toHaveText('Não foi possível guardar as partituras', { timeout: 60_000 });
      await expect(page.locator('.mv-status')).toContainText('Nada se perdeu aqui');
      const half = await kept(refused);
      expect(half.recents).toMatchObject(before.recents);
      expect({ copies: half.copies, plugins: half.plugins, settings: half.settings }).toEqual({ copies: before.copies, plugins: before.plugins, settings: before.settings });
      const { settings, ...rest } = await kept(page);
      expect(rest).toEqual({ recents: old.recents, copies: old.copies, plugins: old.plugins });
      expect(settings).toMatchObject(old.settings);

      // With room again, the rest arrives
      await refused.evaluate(() => (document.cookie = 'room=1'));
      await refused.close();
      const last = await take();
      await expect(last.locator('.mv-card h1')).toHaveText('Suas partituras estão aqui', { timeout: 60_000 });
      await expect(last.locator('.mv-body li')).toHaveText(['2 cópias não salvas', '1 plugin', 'preferências']);
      checkMoved(old, before, await kept(last));
    });

    test('by a file: downloaded at the old address, opened at the new one', async () => {
      const page = await context.newPage();
      const there = await context.newPage();
      await fillNew(there);
      const before = await kept(there);
      await fillOld(page);
      await reloadOld(page);
      const old = await kept(page);
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.mv .btn', { hasText: 'Baixar um arquivo' }).click()]);
      expect(download.suggestedFilename()).toMatch(/^melodraft-\d{4}-\d\d-\d\d\.melodraft$/);
      await expect(page.locator('.mv-status')).toContainText('Abrir outra');
      const buffer = readFileSync(await download.path());
      const file = { name: download.suggestedFilename(), mimeType: 'application/octet-stream', buffer };

      await there.goto(NEW);
      await expect(there.locator('#ask-dlg')).toBeVisible({ timeout: 60_000 });
      await there.keyboard.press('Escape');
      await expect(there.locator('#recent tbody tr')).toHaveCount(2);
      // A damaged one is refused, and Cancel adds nothing
      await there.locator('#file').setInputFiles({ ...file, buffer: buffer.subarray(0, -40) });
      await expect(there.locator('#ask-dlg')).toContainText('Não foi possível ler este arquivo');
      await there.locator('#ask-dlg .btn').click();
      await there.locator('#file').setInputFiles(file);
      await expect(there.locator('#ask-dlg')).toContainText('11 partituras recentes, 2 cópias não salvas, 2 plugins e preferências');
      await there.locator('#ask-dlg .btn', { hasText: 'Cancelar' }).click();
      expect((await kept(there)).recents).toEqual(before.recents);

      await there.locator('#file').setInputFiles(file);
      await there.locator('#ask-dlg .btn', { hasText: 'Trazer' }).click();
      await expect(there.locator('#ask-dlg')).toContainText('Suas partituras estão aqui');
      await expect(there.locator('#ask-dlg')).toContainText('11 partituras recentes');
      checkMoved(old, before, await kept(there));
      await there.locator('#ask-dlg .btn', { hasText: 'Recarregar' }).click();
      await expect(there.locator('#recent tbody tr')).toHaveCount(13);
    });

    test('a third address gets nothing and gives nothing', async () => {
      // It opens the new address and sends it what looks right: the page does not take it
      const page = await context.newPage();
      await page.goto(`${OTHER}/blank`);
      const [popup] = await Promise.all([
        context.waitForEvent('page'),
        page.evaluate((to) => {
          const heard: unknown[] = [];
          addEventListener('message', (event) => heard.push(event.data));
          const other = window.open(`${to}/#bring`)!;
          Object.assign(window, { heard, send: () => (other.postMessage({ melodraft: 'coming' }, '*'), other.postMessage({ melodraft: 'data', bytes: new ArrayBuffer(8) }, '*')) });
        }, NEW),
      ]);
      await expect(popup.locator('.mv-card h1')).toHaveText('Trazendo suas partituras', { timeout: 60_000 });
      await page.evaluate(() => (window as unknown as { send(): void }).send());
      await expect(popup.locator('.mv-card h1')).toHaveText('As partituras não chegaram', { timeout: 20_000 });
      expect(await page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toEqual([]);
      expect((await kept(popup)).recents).toEqual({});

      // Its page, where the new address should be, asks the old one for the data: nothing is sent
      const old = await context.newPage();
      await old.goto(OLD);
      await homeReady(old);
      await put(old, 'notavia-leve', 'recent', [score('mine', 1, 'mine')]);
      await old.reload();
      await context.route(({ origin, pathname }) => origin === NEW && pathname === '/', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>location.replace('${OTHER}/blank')</script>` }));
      const [wrong] = await Promise.all([context.waitForEvent('page'), old.locator('.mv .btn', { hasText: 'Levar para o novo endereço' }).click()]);
      await wrong.waitForURL(`${OTHER}/blank*`);
      const heard = await wrong.evaluate(async () => {
        const got: unknown[] = [];
        addEventListener('message', (event) => got.push(event.data));
        (window.opener as Window | null)?.postMessage({ melodraft: 'ready' }, '*');
        await new Promise((resolve) => setTimeout(resolve, 1500));
        return got;
      });
      expect(heard).toEqual([]);
      await wrong.close();
      await expect(old.locator('.mv-status')).toContainText('foi fechada antes do fim');
    });

    test('the notice: only at the old address, and closed for good', async () => {
      const page = await context.newPage();
      for (const address of [NEW, OTHER]) {
        await page.goto(address);
        await homeReady(page);
        await page.waitForTimeout(500);
        await expect(page.locator('.mv, .mv-again')).toHaveCount(0);
      }
      await page.goto(OLD);
      const notice = page.locator('.mv');
      // With nothing kept, only the way there
      await expect(notice).toContainText('O Melodraft agora fica em app.melodraft.com', { timeout: 60_000 });
      await expect(notice.locator('.btn')).toHaveText(['Abrir o novo endereço']);
      await notice.locator('[aria-label="Fechar este aviso"]').click();
      await expect(notice).toBeHidden();
      await expect(page.locator('.mv-again')).toBeFocused();
      await page.reload();
      await expect(page.locator('.mv-again')).toBeVisible({ timeout: 60_000 });
      await expect(notice).toBeHidden();
      await page.locator('.mv-again').click();
      await expect(notice).toBeVisible();
      expect(page.url()).toBe(`${OLD}/`);
    });

    test('a blocked window, and one that was not opened by the old address, point to the file', async () => {
      const page = await context.newPage();
      await page.goto(OLD);
      await homeReady(page);
      await put(page, 'notavia-leve', 'recent', [score('mine', 1, 'mine')]);
      await page.reload();
      await page.evaluate(() => (window.open = () => null));
      await page.locator('.mv .btn', { hasText: 'Levar para o novo endereço' }).click();
      await expect(page.locator('.mv-status')).toContainText('não abriu a outra janela');
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.mv .btn', { hasText: 'Baixar um arquivo' }).click()]);
      const buffer = readFileSync(await download.path());
      await page.goto(`${NEW}/#bring`);
      await expect(page.locator('.mv-card h1')).toHaveText('As partituras não chegaram', { timeout: 60_000 });
      await page.locator('.mv-page input[type=file]').setInputFiles({ name: 'x.melodraft', mimeType: 'application/octet-stream', buffer });
      await expect(page.locator('.mv-card h1')).toHaveText('Suas partituras estão aqui');
      expect(Object.keys((await kept(page)).recents)).toEqual(['mine']);
    });
  });
}
