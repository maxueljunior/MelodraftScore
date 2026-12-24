// Item L29 of docs/LEVE.md: the app at the moment of a publishing. Cloudflare Pages still answered 404 to two files of a
// new version 27 s after its publishing had ended (L27b), and a page loaded then never opened. Here a server answers as
// Pages does (its rules in leve/public/_headers with how long the browser keeps each file, and 404.html with `no-store`
// for what it does not have, as measured on the published app), and is told what is not there yet, or any more.
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium, expect, firefox, webkit, type Browser, type BrowserType, type Page } from '@playwright/test';
import { refusedInLeaving, test } from './leveCsp';
import { TEXTS } from '../../leve/src/guardTexts';
import { CODES, type Lang } from '../../leve/src/languages';
import { headersFor, readRules } from '../../tools/leve/pages-headers.mjs';

// (LEVE_OUT: another build, as leve/vite.config.ts; the one from before this item fails here)
const OUT = resolve(process.env.LEVE_OUT || 'dist-leve');
const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const MUSICXML = 'tests/fixtures/search-fixture.musicxml';
// Texts in Arial Narrow: a data file the engine asks for in the middle of laying the score out (item L2l)
const CAP_ARIAL_NARROW = 'tests/fixtures/open-formats/edge-arial-narrow.capx';
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

/** A browser this computer does not have: its tests are left out. */
const absent = (type: BrowserType): boolean => !(type === chromium && executablePath) && !existsSync(type.executablePath());

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

interface Site {
  url: string;
  /** What the server does not have now, by its path. */
  missing: (path: string) => boolean;
  /** The page as the server has it now (an older or a newer version of it); `loaded`: for the browser to show it, and not
   *  for the app to look at it. */
  page: (html: string, loaded: boolean) => string;
  /** What the server gives for a file, other than what is in it, and as what. */
  file: (path: string) => string | undefined;
  type: (path: string) => string | undefined;
  /** How long it takes to answer, in milliseconds. */
  slow: (path: string) => number;
  asked: { path: string; status: number }[];
  close(): Promise<void>;
}

async function openSite(): Promise<Site> {
  const rules = readRules(readFileSync(join(OUT, '_headers'), 'utf8'));
  const site: Site = { url: '', missing: () => false, page: (html) => html, file: () => undefined, type: () => undefined, slow: () => 0, asked: [], close: async () => {} };
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
    const slow = site.slow(path);
    if (slow) await new Promise((done) => setTimeout(done, slow));
    const file = join(OUT, path === '/' ? 'index.html' : path);
    const { 'strict-transport-security': _https, 'cache-control': cache, ...headers } = headersFor(rules, path);
    const other = site.file(path);
    if (site.missing(path) || (other === undefined && (!file.startsWith(OUT) || !existsSync(file) || !statSync(file).isFile()))) {
      site.asked.push({ path, status: 404 });
      response.writeHead(404, { ...headers, 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(readFileSync(join(OUT, '404.html')));
      return;
    }
    site.asked.push({ path, status: 200 });
    let body = other === undefined ? readFileSync(file) : Buffer.from(other);
    if (path === '/' || path === '/index.html') body = Buffer.from(site.page(body.toString('utf8'), request.headers['sec-fetch-dest'] === 'document'));
    response.writeHead(200, { ...headers, 'content-type': site.type(path) ?? headers['content-type'] ?? TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache ?? 'public, max-age=0, must-revalidate' }).end(body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  site.url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  site.close = () => new Promise<void>((done) => {
    server.closeAllConnections();
    server.close(() => done());
  });
  return site;
}

/** The files the first screen depends on, each kind alone (a publishing can lack any of them). */
const KINDS: [name: string, path: RegExp][] = [
  ['the entry script', /^\/assets\/index-[\w-]+\.js$/],
  ['a script the entry imports', /^\/assets\/modulepreload-polyfill-/],
  ['the style sheet', /^\/assets\/index-[\w-]+\.css$/],
  ["the app's script", /^\/assets\/main-/],
  ["a script the app's imports", /^\/assets\/rolldown-runtime-/],
  ["the worker's script", /^\/assets\/engineStart\.worker-/],
  ["the engine's worker", /^\/assets\/engine\.worker-/],
  ['the list of the data', /^\/(?:v\/\w+\/)?res\/manifest\.json$/],
  ["the engine's JavaScript", /^\/(?:v\/\w+\/)?engine\/leve_engine\.js$/],
  ['the engine', /^\/(?:v\/\w+\/)?engine\/leve_engine\.wasm$/],
  ["a data file of the engine's start", /^\/(?:v\/\w+\/)?res\/fonts\/leland\/Leland\.otf$/],
];
/** Everything a version brings with a new address. */
const NEW = /^\/(?:assets|engine|res|v)\//;

const refused = (site: Site, path: RegExp) => site.asked.filter((one) => one.status === 404 && path.test(one.path)).length;
const came = (site: Site, path: RegExp) => site.asked.filter((one) => one.status === 200 && path.test(one.path)).length;
const documents = (site: Site) => came(site, /^\/$/);
/** What `path` names is not there for `ms`, from the first time it is asked for. */
function late(site: Site, path: RegExp, ms: number): void {
  let until = 0;
  site.missing = (asked) => path.test(asked) && Date.now() < (until ||= Date.now() + ms);
}
/** The site with a newer version: the files of the page's are gone, and its page starts with another script. */
function newVersion(site: Site): void {
  site.missing = (path) => NEW.test(path);
  site.page = (html) => html.replace(/assets\/index-[\w-]+\.js/, 'assets/index-NEWNEW00.js');
}
function sameVersion(site: Site): void {
  site.missing = () => false;
  site.page = (html) => html;
}

/** The app opened by itself: Home with its texts and its look, and the engine ready. */
async function expectOpen(page: Page, timeout = 30_000): Promise<void> {
  await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout });
  await expect(page.getByRole('heading', { name: 'Partituras', exact: true })).toBeVisible();
  // (the style sheet: Home's one tangerine action)
  await expect(page.getByRole('button', { name: 'Abrir outra…' })).toHaveCSS('background-color', 'rgb(255, 122, 51)');
}
async function openTriumph(page: Page): Promise<void> {
  await page.locator('#file').setInputFiles(TRIUMPH);
  await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 30_000 });
  await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 30_000 });
}
/** Page 1 as it is on the screen (its pixels, by their hash). It is drawn a second time once its texts' masks are made. */
const firstPage = (page: Page) =>
  page.evaluate(async () => {
    const picture = new TextEncoder().encode(document.querySelector<HTMLCanvasElement>('canvas.page[data-index="0"]')!.toDataURL());
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', picture))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  });
const enginesReplaced = (page: Page) =>
  page.evaluate(async () => (await (window as unknown as { leveStats(): Promise<{ enginesReplaced: number }> }).leveStats()).enginesReplaced);
const toast = (page: Page) => page.locator('#toast');
/** The slip that stays (leve/src/notice.ts). */
const slip = (page: Page, head: string) => page.getByRole('region', { name: head });
const LATE = 'Uma parte do app ainda não chegou.';
const GONE = 'Uma parte do app não foi baixada, e sem ela nenhuma partitura abre.';
const UPDATED = 'O Melodraft foi atualizado.';
const PART_LATE = 'Esta parte do app ainda não chegou. Tentando de novo…';
const PART_GONE = 'Esta parte do app não foi baixada. Confira a conexão e tente de novo.';
const preferences = async (page: Page) => {
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  await page.getByRole('menuitem', { name: 'Preferências…' }).click();
};
/** The page's clock moved on, wait after wait, until `done`; what the page downloads between them takes its own time. */
async function waits(page: Page, done: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 60 && !(await done()); i += 1) {
    await page.clock.fastForward(30_000);
    await page.waitForTimeout(150);
  }
  expect(await done()).toBe(true);
}

test.use({ launchOptions: { executablePath }, locale: 'pt-BR' });

test.describe('light version, at the moment of a publishing', () => {
  test.skip(!existsSync(join(OUT, 'index.html')), 'the light version is not built (npm run build:leve)');

  let site: Site;
  test.beforeEach(async () => {
    site = await openSite();
  });
  test.afterEach(() => site.close());

  /** Page 1 in a page that opened with every file there. */
  let normal = '';
  async function normalPage(browser: Browser): Promise<string> {
    if (!normal) {
      const usual = await openSite();
      const page = await browser.newPage({ locale: 'pt-BR' });
      await page.goto(usual.url);
      await expectOpen(page);
      await openTriumph(page);
      await expect.poll(async () => normal === (normal = await firstPage(page)), { intervals: [1000] }).toBe(true);
      await page.context().close();
      await usual.close();
    }
    return normal;
  }

  for (const [name, path] of KINDS) {
    test(`${name} that is not there for 4 seconds comes by itself`, async ({ page, browser }) => {
      late(site, path, 4000);
      await page.goto(site.url);
      await expectOpen(page);
      expect(refused(site, path)).toBeGreaterThan(0);
      // The file itself came, not what the server says in its place (a font that was the page of error drew nothing)
      expect(came(site, path)).toBeGreaterThan(0);
      await expect(page.locator('#notice')).toBeHidden();
      const usual = await normalPage(browser);
      await openTriumph(page);
      await expect.poll(() => firstPage(page)).toBe(usual);
      // Nothing else keeps an answer: the app has no service worker
      expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
    });
  }

  for (const type of [chromium, firefox, webkit] as BrowserType[]) {
    test(`${type.name()}: a page loaded while no file of the new version is there opens once they are`, async () => {
      test.skip(absent(type), `${type.name()} is not installed`);
      const browser: Browser = await type.launch(type === chromium ? { executablePath } : {});
      try {
        const page = await browser.newPage({ locale: 'pt-BR' });
        late(site, NEW, 9000);
        await page.goto(site.url);
        // What it says meanwhile, with none of the app's files
        const saying = page.getByRole('dialog', { name: TEXTS.pt[0] });
        await expect(saying).toBeVisible();
        await expect(saying).toContainText(TEXTS.pt[1]);
        await expectOpen(page, 45_000);
        expect(refused(site, NEW)).toBeGreaterThan(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);

        // And the engine alone: the app is there, and says so until it comes
        late(site, /engine/, 9000);
        const next = await browser.newPage({ locale: 'pt-BR' });
        await next.goto(site.url);
        await expect(slip(next, LATE)).toBeVisible();
        await expect(slip(next, LATE).getByRole('button')).toHaveCount(0);
        await expectOpen(next, 45_000);
        await expect(next.locator('#notice')).toBeHidden();
        await openTriumph(next);
      } finally {
        await browser.close();
      }
    });

    test(`${type.name()}: opened with everything there, nothing is downloaded twice, nor the page loaded again`, async () => {
      test.skip(absent(type), `${type.name()} is not installed`);
      // (a profile on the disk, as a window that is not private: with none, WebKit keeps no file, and a piece is taken twice)
      const profile = mkdtempSync(join(tmpdir(), 'leve-publish-'));
      const context = await type.launchPersistentContext(profile, { locale: 'pt-BR', viewport: { width: 1280, height: 800 }, ...(type === chromium ? { executablePath } : {}) });
      try {
        await context.addInitScript(() => delete (window as unknown as Record<string, unknown>).showSaveFilePicker);
        const page = await context.newPage();
        await page.goto(site.url);
        // (a busy computer's antivirus was seen to hold all of a browser's traffic for 38 s, on the version before too)
        await expectOpen(page, 60_000);
        await openTriumph(page);
        await preferences(page);
        await expect(page.getByRole('dialog', { name: 'Preferências' })).toBeVisible();
        await page.keyboard.press('Escape');
        // And what the engine's worker takes to write a PDF
        await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
        const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('dialog', { name: 'Exportar' }).getByRole('button', { name: 'Exportar…' }).click()]);
        expect(pdf.suggestedFilename()).toBe('triumph.pdf');
        expect(came(site, /export\/leve_hb\.(?:mjs|wasm)$/)).toBe(2);
        const times = new Map<string, number>();
        for (const { path } of site.asked) times.set(path, (times.get(path) ?? 0) + 1);
        expect([...times].filter(([, count]) => count > 1)).toEqual([]);
        expect(site.asked.filter((one) => one.status !== 200)).toEqual([]);
      } finally {
        await context.close();
        await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
      }
    });
  }

  // Firefox and Safari give up at once what is on its way when a page begins to be left, while it still shows and the next
  // one has not answered; Chromium only when it has
  for (const type of [chromium, firefox, webkit] as BrowserType[]) {
    test(`${type.name()}: a page left with something still on its way says nothing of it, and goes where it was sent`, async () => {
      test.skip(absent(type), `${type.name()} is not installed`);
      const browser: Browser = await type.launch(type === chromium ? { executablePath } : {});
      try {
        const next = '/next';
        site.file = (path) => (path === next ? '<!doctype html><title>next</title>' : undefined);
        site.type = (path) => (path === next ? TYPES['.html'] : undefined);
        /** Leaves the app's page with `path` on its way, asked for by `need`, for an address that answers after `wait`. */
        const leave = async (path: RegExp, need: (page: Page) => Promise<void>, wait: number, unsaid: boolean) => {
          const context = await browser.newContext({ locale: 'pt-BR' });
          const errors: string[] = [];
          context.on('weberror', (error) => refusedInLeaving(error.error().message) || errors.push(error.error().message));
          await context.addInitScript(() => {
            new MutationObserver(() => {
              const said = [...document.querySelectorAll('dialog[aria-labelledby="leve-guard"], #notice, #toast')].filter((one) => one.checkVisibility()).map((one) => one.textContent!.trim());
              if (said.join('')) sessionStorage.setItem('said', said.join(' '));
            }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
          });
          if (unsaid) await context.addInitScript(() => addEventListener('beforeunload', (event) => event.stopImmediatePropagation(), true));
          const page = await context.newPage();
          site.asked.length = 0;
          let coming = 0;
          // (only the first time: whoever asks again has it at once)
          site.slow = (asked) => (asked === next ? wait : path.test(asked) && !coming++ ? 9000 : 0);
          await page.goto(site.url, { waitUntil: 'commit' });
          await need(page);
          await expect.poll(() => coming).toBe(1);
          await page.evaluate((to) => void (location.href = to), next);
          await page.waitForURL(`**${next}`, { timeout: 15_000 });
          expect(await page.evaluate(() => sessionStorage.getItem('said')), String(path)).toBeNull();
          expect(documents(site)).toBe(1);
          expect(errors).toEqual([]);
          await context.close();
        };
        const script = /^\/assets\/main-/;
        const dialog = /^\/assets\/preferencesDialog-[\w-]+\.js$/;
        const open = async (page: Page) => {
          await expectOpen(page);
          await preferences(page);
        };
        await leave(script, async () => {}, 3500, false);
        await leave(dialog, open, 3500, false);
        // (an iPhone's Safari does not say that the page is being left)
        if (type === webkit) {
          await leave(script, async () => {}, 500, true);
          await leave(dialog, open, 500, true);
        }
      } finally {
        await browser.close();
      }
    });
  }

  test('the look of the page and its menus come after it, when they were not there with it', async ({ browser }) => {
    for (const [path, there] of [
      [/^\/assets\/archivo-/, (page) => page.evaluate(() => [...document.fonts].some((face) => face.family.includes('Archivo Variable') && face.status === 'loaded'))],
      [/^\/assets\/guide-notes-/, (page) => page.evaluate(() => document.querySelector<HTMLImageElement>('#guide-strip img')!.naturalWidth > 0)],
      [/^\/assets\/menuData-/, async (page) => (await page.locator('#cvb-where').textContent()) === 'Também em Arquivo > Convert file'],
    ] as [RegExp, (page: Page) => Promise<boolean>][]) {
      const page = await browser.newPage({ locale: 'pt-BR' });
      site.asked.length = 0;
      late(site, path, 3000);
      await page.goto(site.url);
      await expectOpen(page);
      await expect.poll(() => there(page), { timeout: 20_000, message: String(path) }).toBe(true);
      expect(refused(site, path)).toBeGreaterThan(0);
      // Nobody waits for them, so nothing is said
      await expect(toast(page)).toHaveText('');
      await expect(page.locator('#notice')).toBeHidden();
      await page.context().close();
    }
  });

  test("the file of the app's language is waited for, and the app never shows in another one first", async ({ browser }) => {
    const context = await browser.newContext({ locale: 'ja-JP' });
    const page = await context.newPage();
    const path = /^\/assets\/ja-/;
    late(site, path, 4000);
    await page.goto(site.url);
    await expect(page.getByRole('dialog', { name: TEXTS.ja[0] })).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 30_000 });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.locator('#new-score')).toHaveText(/[\u3040-\u30ff\u4e00-\u9fff]/);
    expect(refused(site, path)).toBeGreaterThan(0);
    await context.close();
  });

  test('a page of the version before, with none of its files there any more, opens as the new one; and the other way round', async ({ page }) => {
    for (const name of ['index-OLDOLD00.js', 'index-NEWNEW00.js']) {
      const loaded = documents(site);
      const until = Date.now() + 3000;
      site.page = (html) => (Date.now() < until ? html.replace(/index-[\w-]+\.js/, name) : html);
      await page.goto('about:blank');
      await page.goto(site.url);
      await expect(page.getByRole('dialog', { name: TEXTS.pt[0] })).toBeVisible();
      await expectOpen(page);
      expect(documents(site) - loaded).toBeGreaterThan(1);
    }
  });

  test('a file that never comes: the page stops trying and says so in each of its languages, and the button brings the app', async ({ browser }) => {
    test.setTimeout(240_000);
    for (const [lang, [trying, tryingText, failed, failedText, again]] of Object.entries(TEXTS) as [Lang, (typeof TEXTS)[Lang]][]) {
      const context = await browser.newContext({ locale: CODES[lang][1] });
      const page = await context.newPage();
      await page.clock.install();
      site.asked.length = 0;
      site.missing = (path) => /^\/assets\/main-/.test(path);
      await page.goto(site.url);
      const screen = page.getByRole('dialog');
      await expect(screen).toHaveAccessibleName(trying);
      await expect(screen).toHaveAttribute('lang', CODES[lang][1]);
      await expect(screen).toContainText(tryingText);
      await expect(screen.getByRole('button')).toHaveCount(0);
      const button = screen.getByRole('button', { name: again, exact: true });
      await waits(page, () => button.isVisible());
      await expect(screen).toHaveAccessibleName(failed);
      await expect(screen).toContainText(failedText);
      await expect(button).toBeFocused();
      // (fourteen tries after the first, each the page and what it names; the page itself was loaded once)
      expect(refused(site, /main-/)).toBeLessThanOrEqual(16);
      const asked = site.asked.length;
      await page.clock.fastForward(3_600_000);
      await page.waitForTimeout(500);
      expect(site.asked.length).toBe(asked);
      // Escape does not close it: behind it there is nothing
      await page.keyboard.press('Escape');
      await expect(screen).toBeVisible();

      sameVersion(site);
      await button.click();
      await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 30_000 });
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator('html')).toHaveAttribute('lang', CODES[lang][1]);
      await context.close();
    }
  });

  test('a script that comes and is no good: the page loads a few times and gives up, also where the browser keeps nothing', async ({ browser }) => {
    for (const [why, keeps, most] of [
      // (what the browser refuses is, for the page, a file that did not come)
      ['refused', true, 15],
      ['refused', false, 2],
      ['broken', true, 3],
    ] as const) {
      const context = await browser.newContext({ locale: 'pt-BR' });
      if (!keeps) await context.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get: () => { throw new DOMException('denied', 'SecurityError'); } }));
      const page = await context.newPage();
      // (the page's own clock, except where the browser's says that the page was loaded again)
      if (keeps) await page.clock.install();
      let loads = 0;
      page.on('load', () => (loads += 1));
      const main = /^\/assets\/main-/;
      if (why === 'broken') site.file = (path) => (main.test(path) ? 'this is not a script' : undefined);
      else site.type = (path) => (main.test(path) ? 'text/html' : undefined);
      await page.goto(site.url);
      const button = page.getByRole('button', { name: TEXTS.pt[4], exact: true });
      if (keeps) await waits(page, () => button.isVisible().catch(() => false));
      else await expect(button).toBeVisible({ timeout: 20_000 });
      expect(loads, `${why}, ${keeps}`).toBe(most);
      // (a connection has nothing to do with a script that came and does not run)
      await expect(page.getByRole('dialog')).toContainText(TEXTS.pt[why === 'broken' ? 5 : 3]);
      const asked = site.asked.length;
      if (keeps) await page.clock.fastForward(3_600_000);
      await page.waitForTimeout(keeps ? 500 : 4000);
      expect(site.asked.length).toBe(asked);
      await context.close();
      site.file = site.type = () => undefined;
    }
  });

  test('a page of the version before whose engine is gone: with nothing done in it, it loads the new version by itself, once', async ({ browser }) => {
    const entry = /assets\/index-[\w-]+\.js/.exec(readFileSync(join(OUT, 'index.html'), 'utf8'))![0];
    const old = 'assets/index-OLDOLD00.js';
    const engine = /leve_engine\.(?:js|wasm)$/;
    const opened = async () => {
      const page = await browser.newPage({ locale: 'pt-BR' });
      const loads = { count: 0 };
      page.on('load', () => (loads.count += 1));
      site.file = (path) => (path === `/${old}` ? readFileSync(join(OUT, entry), 'utf8') : undefined);
      await page.goto(site.url);
      return { page, loads };
    };
    /** What a test looks for in a page counts there as something done by a person: here it is only waited for. */
    const loadedTwice = async ({ loads }: { loads: { count: number } }) => {
      for (let i = 0; i < 100 && loads.count < 2; i += 1) await new Promise((done) => setTimeout(done, 200));
      expect(loads.count).toBe(2);
    };
    // The page is the old one once, with its scripts, and the engine of its version is gone
    let shown = 0;
    const once = (html: string, loaded: boolean) => (loaded && (shown += 1) === 1 ? html.replace(entry, old) : html);
    const gone = (path: string) => shown < 2 && engine.test(path);
    site.page = once;
    site.missing = gone;
    const alone = await opened();
    await loadedTwice(alone);
    await expectOpen(alone.page);
    await expect(alone.page.locator('#notice')).toBeHidden();
    expect(alone.loads.count).toBe(2);
    await alone.page.context().close();

    // Someone touched it: it says so, and loads only when told
    shown = 0;
    const touched = await opened();
    await touched.page.locator('h1', { hasText: 'Partituras' }).click();
    await expect(slip(touched.page, UPDATED)).toBeVisible({ timeout: 20_000 });
    await touched.page.waitForTimeout(6000);
    expect(touched.loads.count).toBe(1);
    await slip(touched.page, UPDATED).getByRole('button', { name: 'Recarregar' }).click();
    await expectOpen(touched.page);
    await touched.page.context().close();

    // The site goes on giving the old page to load and the new one to look at: once, and then it says so
    site.page = (html, loaded) => (loaded ? html.replace(entry, old) : html);
    site.missing = (path) => engine.test(path);
    const again = await opened();
    await loadedTwice(again);
    await new Promise((done) => setTimeout(done, 10_000));
    expect(again.loads.count).toBe(2);
    await expect(slip(again.page, UPDATED)).toBeVisible();
    await again.page.context().close();
  });

  test('the page that takes in what the old address kept waits for its script too', async ({ page }) => {
    const path = /^\/assets\/bring-/;
    late(site, path, 3000);
    await page.goto(`${site.url}#bring`);
    await expect(page.getByRole('dialog', { name: TEXTS.pt[0] })).toBeVisible();
    await expect(page.locator('.mv-page h1')).toBeVisible({ timeout: 20_000 });
    expect(refused(site, path)).toBeGreaterThan(0);
    expect(new URL(page.url()).hash).toBe('#bring');
  });

  test('with the app open, a dialog, a part of the engine and a font that are late are asked for again, and nothing is lost', async ({ page }) => {
    await page.goto(site.url);
    await expectOpen(page);
    await openTriumph(page);
    await page.evaluate(() => Object.assign(window, { sameLoad: true }));

    // A dialog, with its style sheet
    const dialog = /^\/assets\/preferencesDialog-/;
    late(site, dialog, 1500);
    await preferences(page);
    await expect(toast(page)).toHaveText(PART_LATE);
    await expect(page.getByRole('dialog', { name: 'Preferências' })).toBeVisible();
    await expect(toast(page)).toHaveText('');
    expect(refused(site, dialog)).toBeGreaterThan(1);
    expect(await page.evaluate(() => [...document.styleSheets].some((sheet) => /\/preferencesDialog-/.test(sheet.href ?? '') && sheet.cssRules.length > 0))).toBe(true);
    await page.keyboard.press('Escape');

    // The part of the engine that reads MusicXML, taken before the file opens
    const part = /engine\/leve_engine\.musicxml\.wasm$/;
    late(site, part, 3000);
    await page.locator('#file').setInputFiles(MUSICXML);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '4', { timeout: 30_000 });
    expect(refused(site, part)).toBeGreaterThan(1);
    expect(came(site, part)).toBe(1);

    // A font the engine opens in the middle of its work, which cannot wait for long
    const font = /res\/fonts\/liberation-narrow\//;
    late(site, font, 1000);
    await page.locator('#file').setInputFiles(CAP_ARIAL_NARROW);
    await expect(page.getByRole('tab')).toHaveCount(3, { timeout: 30_000 });
    expect(refused(site, font)).toBeGreaterThan(0);

    expect(await enginesReplaced(page)).toBe(0);
    await expect(page.locator('#notice')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad)).toBe(true);
  });

  test('an app left open while a new version is published says so when a piece is gone, keeps what is open, saves it, and loads again only when told', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR', acceptDownloads: true });
    await context.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
    });
    const page = await context.newPage();
    await page.goto(site.url);
    await expectOpen(page);
    // An import is a score not saved yet
    await page.locator('#file').setInputFiles(MUSICXML);
    const tab = page.locator('[role="tab"][aria-selected="true"]:not(.prop-tab)');
    await expect(tab).toHaveText('*search-fixture.musicxml', { timeout: 30_000 });
    // (what saving needs is here before anyone saves)
    await expect.poll(() => came(site, /^\/assets\/saving-/) && came(site, /^\/assets\/autosave-/)).toBeTruthy();
    await page.evaluate(() => Object.assign(window, { sameLoad: true }));

    newVersion(site);
    await preferences(page);
    const updated = slip(page, UPDATED);
    await expect(updated).toBeVisible();
    await expect(updated).toContainText('Salve suas partituras e recarregue a página para continuar.');
    await expect(toast(page)).toHaveText('');
    await updated.getByRole('button', { name: 'Agora não' }).click();
    await expect(updated).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();

    // Asked again, for a panel and for a file of the engine's: said again
    await page.locator('#rail [data-panel="mixer"]').click();
    await expect(updated).toBeVisible();
    await updated.getByRole('button', { name: 'Agora não' }).click();
    await page.locator('#file').setInputFiles(CAP_ARIAL_NARROW);
    await expect(updated).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect(tab).toHaveText('*search-fixture.musicxml');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 30_000 });
    // Nothing loads the page by itself
    await page.waitForTimeout(8_000);
    expect(await page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad)).toBe(true);

    // "Recarregar" keeps the copy of the changes, and the browser asks before leaving a score that is not saved
    let asked = 0;
    page.on('dialog', (question) => {
      asked += 1;
      void question.dismiss();
    });
    await updated.getByRole('button', { name: 'Recarregar' }).click();
    await expect.poll(() => asked).toBe(1);
    expect(await page.evaluate(() => localStorage.getItem('leve.autosave'))).not.toBeNull();
    expect(await page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad)).toBe(true);
    await expect(updated).toBeVisible();

    // Saving goes on working with the files of its version gone
    const [saved] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
    expect(saved.suggestedFilename()).toBe('search-fixture.mscz');
    expect(readFileSync(await saved.path()).subarray(0, 2).toString('latin1')).toBe('PK');
    await expect(tab).toHaveText('search-fixture');

    // And now it loads without a question, as the version there is
    sameVersion(site);
    await updated.getByRole('button', { name: 'Recarregar' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad ?? false).catch(() => true)).toBe(false);
    await expectOpen(page);
    expect(asked).toBe(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await context.close();
  });

  test('an engine that never comes: the app says so and stops asking, and "Tentar de novo" brings it, with the file opened meanwhile', async ({ page }) => {
    await page.clock.install();
    let loads = 0;
    page.on('load', () => (loads += 1));
    site.missing = (path) => /leve_engine\.wasm$/.test(path);
    await page.goto(site.url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'starting');
    await page.locator('#file').setInputFiles(TRIUMPH);
    const gone = slip(page, GONE);
    await waits(page, () => gone.isVisible());
    await expect(gone).toContainText('Confira a conexão, espere alguns minutos e tente de novo.');
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'failed');
    // One message at a time: not "is taking longer than usual" too
    await expect(page.locator('#slow-open')).toBeHidden();
    const asked = site.asked.length;
    expect(refused(site, /leve_engine\.wasm$/)).toBeLessThanOrEqual(14);
    await page.clock.fastForward(3_600_000);
    await page.waitForTimeout(500);
    expect(site.asked.length).toBe(asked);

    sameVersion(site);
    await gone.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 30_000 });
    await expect(page.locator('#notice')).toBeHidden();
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 30_000 });
    expect(loads).toBe(1);
  });

  test('a panel opened with no network says so, and works when it is opened again with it', async ({ page }) => {
    await page.goto(site.url);
    await expectOpen(page);
    await openTriumph(page);
    const mixer = page.locator('#rail [data-panel="mixer"]');
    await page.context().setOffline(true);
    await mixer.click();
    await expect(toast(page)).toHaveText(PART_GONE);
    await expect(page.locator('#notice')).toBeHidden();
    await page.context().setOffline(false);
    await mixer.click();
    await mixer.click();
    await expect(page.locator('#panel').getByRole('slider').first()).toBeVisible();
  });
});
