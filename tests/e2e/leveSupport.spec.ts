// Items L39 and L39b of docs/LEVE.md: the support (leve/src/support.ts, supportPage.ts, supportAsk.ts): by Pix with the app in
// Portuguese (Brazil), on Ko-fi in the other six languages, the page with its QR read back from the screen or its link, the strip that does not come back once closed, and
// the ask after "Good" at the end of the line of questions, quiet for 90 days after "Not now". The conversion service is
// answered here. The events are in leveConsent.spec.ts.
import { existsSync } from 'node:fs';
import jsqr from 'jsqr';
import { chromium, expect, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { KOFI_URL, PIX_CODE, PIX_KEY, SUPPORT } from '../../landing/src/support';
import { CONVERT_TEXTS } from '../../leve/src/convertTexts';
import { CODES, type Lang } from '../../leve/src/languages';
import { test } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const T = CONVERT_TEXTS.pt;
const S = SUPPORT['pt-br'];
const SUPPORT_HOME = { link: S.link, title: S.spine, strip: S.heading, stripGo: 'Como apoiar', stripHide: 'Fechar este aviso' };
const [GO, LATER, THANKS] = ['Apoiar com Pix', 'Agora não', 'Que bom que deu certo!'];
/** The six other languages: the browser's, and the words of the ask after "Good" */
const OTHERS: [Exclude<Lang, 'pt'>, string, string, string][] = [
  ['en', 'en-US', 'Glad it worked!', 'Not now'],
  ['es', 'es-ES', '¡Qué bien que haya funcionado!', 'Ahora no'],
  ['fr', 'fr-FR', 'Tant mieux si ça a marché\u00a0!', 'Pas maintenant'],
  ['de', 'de-DE', 'Schön, dass es geklappt hat!', 'Nicht jetzt'],
  ['ja', 'ja-JP', 'うまくいってよかったです！', '今はしない'],
  ['zh', 'zh-CN', '很高兴转换成功！', '暂不'],
];
/** Phones upright and on their side, and a tablet */
const SCREENS = [[360, 740], [390, 844], [414, 896], [667, 375], [844, 390], [932, 430], [820, 1180]];
const siteOf = (lang: Exclude<Lang, 'pt'>) => SUPPORT[CODES[lang][1].toLowerCase() as Exclude<keyof typeof SUPPORT, 'pt-br'>];
const TEMPO = '<sound tempo="120"/>';
const note = (step: string, sure: number, chord = true) => `<note>${chord ? '<chord/>' : ''}<pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration><type>whole</type><!-- sure: ${sure} --></note>`;
/** A score as homr writes it: with a tempo or without one, and with a note to check or none. */
const score = (tempo: boolean, doubt: boolean) =>
  `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1"><measure number="1"><!-- imgpage: 0 0 0 0 0 --><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${tempo ? TEMPO : ''}${note('B', doubt ? 300 : 990, false)}${['G', 'E', 'C', 'D'].map((step) => note(step, 990)).join('')}</measure></part></score-partwise>`;

test.describe('light version, the support by Pix and on Ko-fi', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let url = '';
  let browser: Browser;
  let errors: string[] = [];
  /** Every address of Ko-fi's asked for */
  let asked: string[] = [];
  /** What the next conversion gives */
  let result = score(true, false);

  test.beforeAll(async () => {
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4176, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0];
    browser = await chromium.launch({ executablePath });
  });
  test.afterAll(async () => {
    await browser?.close();
    await app?.close();
  });
  test.beforeEach(() => {
    errors = [];
    asked = [];
    result = score(true, false);
  });
  test.afterEach(() => expect(errors).toEqual([]));

  async function open(options: BrowserContextOptions & { theme?: object; day?: Date; kept?: string } = {}): Promise<{ context: BrowserContext; page: Page }> {
    const { theme, day, kept, ...rest } = options;
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 }, ...rest });
    if (theme) await context.addInitScript((look) => localStorage.setItem('leve.appearance', JSON.stringify(look)), theme);
    if (kept) await context.addInitScript((text) => localStorage.setItem('leve.support', text), kept);
    if (day) await context.clock.install({ time: day });
    await context.route('https://convert.melodraft.com/**', (route) => {
      const { pathname } = new URL(route.request().url());
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*' };
      const job = { id: 'a'.repeat(22), engine: 'homr', units: 1, estimate_s: 1, ahead: 0, wait_s: 0, elapsed_s: 1 };
      if (pathname.endsWith('/result')) return route.fulfill({ headers, body: result });
      if (pathname === '/jobs') return route.fulfill({ status: 202, headers, json: { ...job, state: 'queued' } });
      if (pathname.startsWith('/jobs/')) return route.fulfill({ headers, json: { ...job, state: 'done', result: { name: 'a.musicxml', bytes: result.length } } });
      if (pathname === '/health') return route.fulfill({ headers, json: { ok: true, queued: 0, running: 0 } });
      return route.fulfill({ status: 404, headers, json: { error: 'not_found' } });
    });
    // (never the real page: Ko-fi's is a stand-in)
    await context.route(/ko-fi\.com/, (route) => {
      asked.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Ko-fi</title>' });
    });
    context.setDefaultTimeout(30_000);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    // (leaving with a score not saved)
    page.on('dialog', (dialog) => void dialog.accept());
    await start(page);
    return { context, page };
  }
  const start = async (page: Page) => {
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
  };
  const openScore = async (page: Page) => {
    await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  };
  const command = (page: Page, name: string) => page.evaluate((n) => (window as unknown as { leveCommand(name: string): void }).leveCommand(n), name);
  const convert = async (page: Page, texts = T) => {
    await command(page, 'file-convert-to-score');
    const dialog = page.locator('#convert-dlg');
    await dialog.locator('input[type=file][multiple]').setInputFiles({ name: 'valsa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 ') });
    await dialog.getByRole('button', { name: texts.convert, exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('#cv-rate')).toHaveCount(1);
  };
  const rail = (page: Page) => page.locator('nav.rail.home-only');
  const place = (page: Page) => page.locator('[data-home="support"]');
  const strip = (page: Page) => page.getByRole('region', { name: SUPPORT_HOME.strip });
  const slip = (page: Page) => page.locator('#cv-rate');
  const good = (page: Page) => slip(page).getByRole('button', { name: T.good, exact: true });
  const stored = (page: Page) => page.evaluate(() => localStorage.getItem('leve.support'));
  /** What a phone's camera reads on the screen */
  const readScreen = async (page: Page): Promise<string | undefined> => {
    const shot = (await page.screenshot()).toString('base64');
    const [width, height, data] = await page.evaluate(async (png) => {
      const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
      const ctx = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!;
      ctx.drawImage(picture, 0, 0);
      const { data } = ctx.getImageData(0, 0, picture.width, picture.height);
      let text = '';
      for (let i = 0; i < data.length; i += 4) text += String.fromCharCode(data[i]);
      return [picture.width, picture.height, btoa(text)] as const;
    }, shot);
    const grey = Buffer.from(data, 'base64');
    const pixels = new Uint8ClampedArray(grey.length * 4);
    grey.forEach((value, i) => pixels.fill(value, i * 4, i * 4 + 4));
    return jsqr(pixels, width, height)?.data;
  };

  /** The rail's items to touch, their names whole on one line, and nothing wider than the screen */
  const fits = async (page: Page, size: string, width: number) => {
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('home')!.scrollWidth - document.getElementById('home')!.clientWidth]), size).toEqual([width, 0]);
    for (const button of await rail(page).getByRole('button').all()) {
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height), size).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, size).toBeLessThanOrEqual(width);
      expect(await button.locator('span').evaluate((el) => [el.scrollWidth <= el.parentElement!.clientWidth, el.getClientRects().length]), size).toEqual([true, 1]);
    }
  };
  const slipFits = async (page: Page, size: string, width: number) => {
    for (const button of await slip(page).getByRole('button').all()) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.height, box.width), size).toBeGreaterThanOrEqual(44);
      expect(box.x, size).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, size).toBeLessThanOrEqual(width);
      // (its word whole inside it)
      expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth), size).toBe(true);
    }
  };
  /** Ko-fi's name on one line wherever it is written */
  const unbroken = async (where: Locator, size: string) => {
    for (const name of await where.locator('.nw').all()) if (await name.isVisible()) expect(await name.evaluate((el) => el.getClientRects().length), size).toBe(1);
  };

  for (const [lang, locale, thanks, later] of OTHERS) {
    test(`in ${locale}: the strip, the page with the link to Ko-fi and the ask, nothing of the Pix nor of Ko-fi's own, on every screen`, async () => {
      test.setTimeout(240_000);
      const site = siteOf(lang);
      const texts = CONVERT_TEXTS[lang];
      const { context, page } = await open({ locale });
      const strip = page.getByRole('region', { name: site.heading, exact: true });
      await expect(strip).toBeHidden();
      await openScore(page);
      await page.locator('.logo').click();
      await expect(rail(page).getByRole('button')).toHaveCount(4);
      await expect(rail(page).getByRole('button').last()).toHaveText(site.link);
      await expect(strip).toContainText('Ko-fi');
      // By keyboard: the strip opens the page, and the link is the next stop after its name
      await strip.getByRole('button').first().focus();
      await page.keyboard.press('Enter');
      await expect(place(page).getByRole('heading', { level: 1, name: site.spine, exact: true })).toBeFocused();
      const link = place(page).getByRole('link', { name: site.kofi.go, exact: true });
      // (the page's own file is here)
      await expect(link).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
      expect(await link.evaluate((el) => ['href', 'target', 'rel'].map((name) => el.getAttribute(name)))).toEqual([KOFI_URL, '_blank', 'noopener']);
      await expect(link).toHaveAccessibleDescription(site.kofi.opens);
      for (const text of [site.lead, site.body, site.kofi.heading, site.kofi.how, site.kofi.opens, 'ko-fi.com/melodraft', ...site.costs.flatMap(({ title, detail }) => [title, detail])]) await expect(place(page).getByText(text, { exact: true })).toBeVisible();
      await expect(place(page).locator('img, iframe, script, button, input, form, [role=img]')).toHaveCount(0);
      const html = await page.content();
      for (const text of ['br.gov.bcb', PIX_KEY, 'sup-qr', '\\bPix\\b']) expect(html).not.toMatch(new RegExp(text));
      // Nothing of Ko-fi's until the link is pressed, and then only its page, in a tab that does not know this one
      expect(asked).toEqual([]);
      const opened = context.waitForEvent('page');
      await page.keyboard.press('Enter');
      const tab = await opened;
      await expect(tab).toHaveTitle('Ko-fi');
      expect(await tab.evaluate(() => window.opener === null)).toBe(true);
      await tab.close();
      expect(asked).toEqual([KOFI_URL]);
      expect(await stored(page)).toBeNull();
      await context.close();

      const phone = await open({ locale, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      await rail(phone.page).getByRole('button').last().tap();
      const go = place(phone.page).getByRole('link');
      await expect(go).toBeVisible();
      for (const [width, height] of SCREENS) {
        await phone.page.setViewportSize({ width, height });
        const size = `${width}x${height}`;
        await fits(phone.page, size, width);
        await unbroken(place(phone.page), size);
        expect((await go.boundingBox())!.height, size).toBeGreaterThanOrEqual(44);
        expect(await go.evaluate((el) => el.scrollWidth <= el.clientWidth), size).toBe(true);
        if (width < 932) expect((await go.boundingBox())!.y, size).toBeLessThan((await place(phone.page).locator('.sup-costs').boundingBox())!.y);
      }
      // After "Good"
      await phone.page.setViewportSize({ width: 390, height: 844 });
      await convert(phone.page, texts);
      await slip(phone.page).getByRole('button', { name: texts.good as string, exact: true }).tap();
      await expect(slip(phone.page).getByRole('heading')).toHaveText(thanks);
      await expect(slip(phone.page).locator('p')).toContainText('Ko-fi');
      await expect(slip(phone.page)).not.toContainText(/pix/i);
      await expect(slip(phone.page).getByRole('status')).toContainText('Ko-fi');
      for (const [width, height] of SCREENS) {
        await phone.page.setViewportSize({ width, height });
        await slipFits(phone.page, `${width}x${height}`, width);
        await unbroken(slip(phone.page), `${width}x${height}`);
        // (and the score's own rail, with the original's button, holds its names: "Eigenschaften")
        expect(await phone.page.locator('.rail .rb:visible').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent!.trim())), `${width}x${height}`).toEqual([]);
      }
      // (time passes for the double click's guard: a fast machine is here before it)
      await phone.page.waitForTimeout(600);
      await slip(phone.page).getByRole('button', { name: later, exact: true }).tap();
      await expect(slip(phone.page)).toHaveCount(0);
      expect(await stored(phone.page)).toMatch(/^\{"notNow":"\d{4}-\d\d-\d\d"\}$/);
      expect(asked).toEqual([KOFI_URL]);
      await phone.context.close();
    });
  }

  test('another language chosen: the Pix or Ko-fi with the page loaded again, and what was closed or put off stays so', async () => {
    test.setTimeout(240_000);
    const speak = async (page: Page, language: string) => {
      await page.evaluate((code) => localStorage.setItem('leve.prefs.app', JSON.stringify({ language: code })), language);
      await start(page);
      await rail(page).getByRole('button').last().click();
    };
    const { context, page } = await open({ locale: 'en-US' });
    await openScore(page);
    await page.locator('.logo').click();
    await rail(page).getByRole('button').last().click();
    await expect(place(page).getByRole('link')).toHaveAttribute('href', KOFI_URL);
    await speak(page, 'pt_BR');
    await expect(place(page).getByRole('button', { name: S.pix.copy })).toBeVisible();
    await expect(place(page).getByRole('link')).toHaveCount(0);
    expect(await page.content()).not.toMatch(/ko-fi/i);
    await speak(page, 'de');
    await expect(place(page).getByRole('link')).toHaveAttribute('href', KOFI_URL);
    await expect(place(page).getByRole('button')).toHaveCount(0);
    expect(await page.content()).not.toMatch(/\bPix\b/);
    // Closed in German: closed in Portuguese too
    await rail(page).getByRole('button').first().click();
    await page.locator('#support-strip button').last().click();
    await speak(page, 'pt_BR');
    await rail(page).getByRole('button').first().click();
    await expect(page.locator('#recent tbody tr')).toHaveCount(1);
    await expect(page.locator('#support-strip')).toBeHidden();
    await context.close();
    // Put off in Portuguese: quiet in English on the 90th day, back on the 91st
    for (const [days, count] of [[90, 0], [91, 1]] as const) {
      const other = await open({ locale: 'en-US', day: new Date(2026, 11, 24 + days, 12), kept: '{"notNow":"2026-12-24"}' });
      await convert(other.page, CONVERT_TEXTS.en);
      await slip(other.page).getByRole('button', { name: CONVERT_TEXTS.en.good as string, exact: true }).click();
      await expect(slip(other.page)).toHaveCount(count);
      await other.context.close();
    }
  });

  test('the page: downloaded when opened, the QR read from the screen in every theme, the code copied and said, or shown selected', async () => {
    for (const theme of [undefined, { follow: false, theme: 'dark' }, { contrast: true, contrastTheme: 'white' }, { contrast: true, contrastTheme: 'black' }]) {
      const { context, page } = await open({ theme });
      // (each file is listed twice: asked for ahead, then used)
      const loaded = () => page.evaluate(() => new Set(performance.getEntriesByType('resource').flatMap((r) => (/supportPage/.test(r.name) ? [r.name] : []))).size);
      expect(await loaded()).toBe(0);
      const link = rail(page).getByRole('button', { name: SUPPORT_HOME.link });
      await link.focus();
      await page.keyboard.press('Enter');
      await expect(place(page).getByRole('heading', { level: 1, name: SUPPORT_HOME.title })).toBeVisible();
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(link).toBeFocused();
      const copy = place(page).getByRole('button');
      await expect(copy).toHaveText(S.pix.copy);
      expect(await loaded()).toBe(2);
      for (const text of [S.lead, S.body, S.pix.heading, S.pix.scan, S.pix.payee, PIX_KEY, ...S.costs.flatMap(({ title, detail }) => [title, detail])]) await expect(place(page).getByText(text, { exact: true })).toBeVisible();
      await expect(place(page).getByRole('img', { name: S.pix.qrAlt })).toBeVisible();
      expect(await readScreen(page)).toBe(PIX_CODE);

      if (!theme) {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.keyboard.press('Tab');
        await expect(copy).toBeFocused();
        expect(await copy.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
        await page.keyboard.press('Enter');
        await expect(copy).toHaveText(S.pix.copied);
        await expect(place(page).getByRole('status')).toHaveText(`${S.pix.copied}. ${S.pix.next}`);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PIX_CODE);
        await expect(copy).toHaveText(S.pix.copy, { timeout: 6000 });
        // Refused by the browser: the code itself, selected, and Ctrl+C takes it
        await page.evaluate(() => {
          void navigator.clipboard.writeText('');
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('refused')) } });
        });
        await copy.click();
        await expect(place(page).getByRole('status')).toHaveText(S.pix.failed);
        await expect(place(page).getByText(PIX_CODE)).toBeVisible();
        expect(await page.evaluate(() => getSelection()!.toString())).toBe(PIX_CODE);
        await page.keyboard.press('Control+c');
        await page.evaluate(() => delete (navigator as unknown as { clipboard?: unknown }).clipboard);
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PIX_CODE);
        // Nothing is asked for, nothing kept
        await expect(place(page).locator('input, textarea, select, form')).toHaveCount(0);
        expect(await stored(page)).toBeNull();
      }
      await context.close();
    }
  });

  test('on phones: four items to touch, no QR but the button first, and on a tablet the QR beside it', async () => {
    const { context, page } = await open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    await rail(page).getByRole('button', { name: SUPPORT_HOME.link }).tap();
    const [qr, copy, costs] = [place(page).locator('.sup-qr'), place(page).getByRole('button'), place(page).locator('.sup-costs')];
    await expect(copy).toBeVisible();
    for (const [width, height] of SCREENS) {
      await page.setViewportSize({ width, height });
      const size = `${width}x${height}`;
      await fits(page, size, width);
      const tablet = width === 820;
      await expect(qr).toBeVisible({ visible: tablet });
      await expect(place(page).getByText(tablet ? S.pix.scan : S.pix.paste)).toBeVisible();
      expect((await copy.boundingBox())!.height, size).toBeGreaterThanOrEqual(44);
      if (width < 932) expect((await copy.boundingBox())!.y, size).toBeLessThan((await costs.boundingBox())!.y);
    }
    expect(await readScreen(page)).toBe(PIX_CODE);
    await context.close();
  });

  test('the strip: only over recent scores, opens the page, and closed it does not come back', async () => {
    const { context, page } = await open();
    await expect(page.locator('#no-recent')).toBeVisible();
    await expect(strip(page)).toBeHidden();
    await openScore(page);
    await page.locator('.logo').click();
    await expect(strip(page)).toBeVisible();
    expect((await strip(page).boundingBox())!.y).toBeLessThan((await page.locator('#recent').boundingBox())!.y);
    await strip(page).getByRole('button', { name: SUPPORT_HOME.stripGo }).focus();
    await page.keyboard.press('Enter');
    await expect(place(page).getByRole('button', { name: S.pix.copy })).toBeVisible();
    await expect(place(page).getByRole('heading', { level: 1 })).toBeFocused();
    await rail(page).getByRole('button').first().click();
    await strip(page).getByRole('button', { name: SUPPORT_HOME.stripHide }).focus();
    await page.keyboard.press('Enter');
    await expect(strip(page)).toBeHidden();
    await expect(page.locator('#new-score')).toBeFocused();
    expect(await stored(page)).toBe('{"strip":1}');
    await start(page);
    await expect(page.locator('#recent tbody tr')).toHaveCount(1);
    await expect(strip(page)).toBeHidden();
    await expect(rail(page).getByRole('button', { name: SUPPORT_HOME.link })).toBeVisible();
    await context.close();
  });

  test('after "Good": at the end of the line, not while notes are written, never with the keyboard, nor after "Bad"', async () => {
    test.setTimeout(240_000);
    const { context, page } = await open();
    // A tempo to choose first; then the notes to check under it, and neither covers the other
    result = score(false, true);
    await convert(page);
    await expect(page.locator('#tempo-ask')).toBeVisible();
    await expect(slip(page)).toBeHidden();
    await page.getByRole('button', { name: 'Fechar sem andamento' }).click();
    await good(page).focus();
    await page.keyboard.press('Enter');
    await expect(slip(page)).toContainText(THANKS);
    await expect(page.locator('#score')).toBeFocused();
    await expect(slip(page).getByRole('status')).toContainText(THANKS);
    const [ask, checks] = [(await slip(page).boundingBox())!, (await page.locator('#doubts').boundingBox())!];
    expect(ask.y + ask.height).toBeLessThanOrEqual(checks.y);
    // Another notice, the search, notes being written: it waits
    const notice = (hidden: boolean) => page.evaluate((off) => void (document.getElementById('notice')!.hidden = off), hidden);
    await notice(false);
    await expect(slip(page)).toBeHidden();
    await notice(true);
    await expect(slip(page)).toBeVisible();
    await command(page, 'find');
    await expect(slip(page)).toBeHidden();
    await page.locator('.find').press('Escape');
    await expect(slip(page)).toBeVisible();
    await page.locator('#score').focus();
    await page.keyboard.press('n');
    await expect(slip(page)).toBeHidden();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(slip(page)).toBeVisible();
    // A message of the app shows clear of it
    await page.evaluate(() => void (document.getElementById('toast')!.textContent = 'Uma mensagem'));
    await expect(async () => {
      const [toast, box] = [(await page.locator('#toast').boundingBox())!, (await slip(page).boundingBox())!];
      expect(toast.y + toast.height).toBeLessThanOrEqual(box.y);
    }).toPass({ timeout: 5000 });
    // Home has its own strip; and the page it opens takes it away, with nothing kept
    await page.locator('.logo').click();
    await expect(slip(page)).toBeHidden();
    await page.locator('.areas button[data-area-go="score"]:visible').click();
    // (the double click's guard, as above)
    await page.waitForTimeout(600);
    await slip(page).getByRole('button', { name: GO }).click();
    await expect(place(page).getByRole('button', { name: S.pix.copy })).toBeVisible();
    await expect(place(page).getByRole('heading', { level: 1 })).toBeFocused();
    await expect(slip(page)).toHaveCount(0);
    expect(await stored(page)).toBeNull();
    // Not twice in a visit; and after "Bad", never
    result = score(true, false);
    await convert(page);
    await good(page).click();
    await expect(slip(page)).toHaveCount(0);
    await context.close();
    const other = await open();
    await convert(other.page);
    await slip(other.page).getByRole('button', { name: T.bad, exact: true }).click();
    await expect(slip(other.page).getByRole('textbox')).toBeVisible();
    await expect(other.page.getByText(THANKS)).toHaveCount(0);
    await other.context.close();
  });

  test('"Not now", the cross and Esc keep it away for 90 days: quiet on the 89th, back on the 91st', async () => {
    test.setTimeout(240_000);
    for (const how of ['later', 'cross', 'Escape'] as const) {
      // The app opened so many days after, with what the browser kept, and "Good" said
      const at = async (days: number, kept?: string) => {
        const opened = await open({ day: new Date(2026, 11, 24 + days, 12), kept });
        await convert(opened.page);
        await good(opened.page).click();
        return opened;
      };
      const { context, page } = await at(0);
      await expect(slip(page)).toContainText(THANKS);
      // (time passes for the double click's guard)
      await page.waitForTimeout(600);
      if (how === 'Escape') await slip(page).getByRole('button', { name: GO }).press('Escape');
      else await slip(page).getByRole('button', { name: how === 'later' ? LATER : T.close, exact: true }).click();
      await expect(slip(page)).toHaveCount(0);
      await expect(page.locator('#score')).toBeFocused();
      expect(await stored(page)).toBe('{"notNow":"2026-12-24"}');
      await context.close();
      if (how !== 'later') continue;
      const quiet = await at(89, '{"notNow":"2026-12-24"}');
      await expect(slip(quiet.page)).toHaveCount(0);
      await quiet.context.close();
      const back = await at(91, '{"notNow":"2026-12-24"}');
      await expect(slip(back.page)).toContainText(THANKS);
      await back.context.close();
    }
  });

  test('a double click on "Good" answers nothing else, and on a phone the slip fits, upright and on its side', async () => {
    const { context, page } = await open();
    await convert(page);
    await good(page).dblclick();
    await expect(slip(page)).toContainText(THANKS);
    expect(await stored(page)).toBeNull();
    await context.close();
    const phone = await open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await convert(phone.page);
    await good(phone.page).tap();
    for (const [width, height] of [[360, 740], [390, 844], [667, 375], [844, 390], [820, 1180]]) {
      await phone.page.setViewportSize({ width, height });
      await slipFits(phone.page, `${width}x${height}`, width);
    }
    await phone.context.close();
  });
});
