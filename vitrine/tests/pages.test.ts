// The pages in a real browser: every size, every language, the crate, the star, and the whole way from no account to a
// profile that is up, with a passkey made by the browser's own virtual device.
// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';
// @ts-expect-error a plain script
import { examples, start } from '../tools/local.mjs';

const LOCALES = ['', 'pt-br/', 'es/', 'fr/', 'de/', 'ja/', 'zh-cn/'];
const SIZES = [[1600, 900], [1440, 900], [1024, 768], [820, 1180], [390, 844], [360, 740], [844, 390], [320, 640]] as const;
let mf: any;
let db: any;
let origin: string;
let browser: Browser;

beforeAll(async () => {
  ({ mf, db, origin } = await start());
  await examples(db, 40);
  const own = '/opt/pw-browsers/chromium';
  browser = await chromium.launch(existsSync(own) ? { executablePath: own } : {});
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await mf?.dispose();
});

async function open(path: string, options: BrowserContextOptions = {}): Promise<{ page: Page; faults: string[]; close: () => Promise<void> }> {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  const faults: string[] = [];
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('console', (message) => message.type() === 'error' && faults.push(message.text()));
  await page.goto(origin + path);
  return { page, faults, close: () => context.close() };
}

/** What a person would call broken: a page wider than the screen, words cut off, words over other words. */
const broken = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const wide = document.documentElement.scrollWidth - innerWidth;
    for (const e of document.querySelectorAll('.bar, .foot')) if (e.clientWidth !== document.documentElement.clientWidth) out.push(`${e.className} does not go from side to side`);
    if (wide > 0) out.push(`the page is ${wide}px too wide`);
    const name = (e: Element) => `${e.tagName}.${e.className} "${e.textContent!.trim().slice(0, 30)}"`;
    for (const e of document.querySelectorAll<HTMLElement>('h1, h2, .button, .hero__lead, .sticker span, .kinds a, .sleeve__name, .fold__lead, .fold__text, .record__line p, label, .bar a')) {
      if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('.crate__item')) continue;
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`cut: ${name(e)} ${e.scrollWidth} > ${e.clientWidth}`);
      const box = e.getBoundingClientRect();
      const sleeve = e.classList.contains('sleeve__name') && e.closest('.sleeve')?.getBoundingClientRect();
      if (sleeve && box.bottom > sleeve.bottom + 1) out.push(`off the sleeve: ${name(e)}`);
      if (!e.closest('.kinds') && box.width && (box.left < -1 || box.right > innerWidth + 1)) out.push(`off the screen: ${name(e)}`);
    }
    const [text, sticker, crate, bar] = ['.hero__lead', '.sticker', '.crate', '.bar'].map((s) => document.querySelector(s)?.getBoundingClientRect());
    const over = (a?: DOMRect, b?: DOMRect) => !!a && !!b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    if (over(text, sticker)) out.push('the lead is under the sticker');
    if (over(text, crate) || over(sticker, crate)) out.push('the crate is over the words');
    const title = document.querySelector('.hero h1');
    if (title && over(title.getBoundingClientRect(), bar)) out.push('the title is under the bar');
    return out;
  });

describe('nothing breaks', () => {
  it.each(SIZES)('at %ix%i, in the seven languages', async (width, height) => {
    // The languages at the same time: one after the other they take minutes.
    await Promise.all(LOCALES.map(async (locale) => {
      const { page, faults, close } = await open(`/${locale}`, { viewport: { width, height } });
      for (const path of ['', 'p/exemplo-4', 'p/exemplo-8', 'p/exemplo-5', 'enter', 'rules', '?q=zzz']) {
        if (path) await page.goto(`${origin}/${locale}${path}`);
        await page.evaluate(() => document.fonts.ready);
        expect(await broken(page), `/${locale}${path}`).toEqual([]);
      }
      expect(faults.filter((x) => !x.includes('404'))).toEqual([]);
      await close();
    }));
  }, 180_000);

  it('with letters twice the size, and with spacing of the person\'s own', async () => {
    const { page, close } = await open('/de/', { viewport: { width: 640, height: 450 } });
    expect(await broken(page)).toEqual([]);
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('p, a, label, .button { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }');
      document.adoptedStyleSheets = [sheet];
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await close();
  });

  it('without the script: the shelf, the profile and the star still work', async () => {
    const { page, close } = await open('/pt-br/', { javaScriptEnabled: false });
    expect(await page.locator('.record').count()).toBe(24);
    await page.locator('.record').nth(1).locator('.record__cover').click();
    await page.locator('.star--large').click();
    expect(await page.locator('.star--large').getAttribute('aria-pressed')).toBe('true');
    expect(page.url()).toContain('/pt-br/p/');
    await close();
  });

  it('gives every control a name and at least 24px, and one h1 to each page', async () => {
    for (const path of ['/pt-br/', '/pt-br/p/exemplo-3', '/pt-br/enter', '/pt-br/rules']) {
      const { page, close } = await open(path, { viewport: { width: 390, height: 844 } });
      const wrong = await page.evaluate(() => {
        const out: string[] = [];
        for (const e of document.querySelectorAll<HTMLElement>('a, button, input:not([type=hidden]), select, textarea, summary')) {
          if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.crate__item') || e.classList.contains('skip')) continue;
          const text = e.getAttribute('aria-label') ?? (e.textContent!.trim() || (e as HTMLInputElement).labels?.[0]?.textContent?.trim());
          if (!text) out.push(`no name: ${e.outerHTML.slice(0, 80)}`);
          const { width, height } = e.getBoundingClientRect();
          if ((width < 24 || height < 24) && getComputedStyle(e).display !== 'inline' && !(e as HTMLInputElement).labels?.length) out.push(`small: ${e.outerHTML.slice(0, 80)} ${width}x${height}`);
        }
        if (document.querySelectorAll('h1').length !== 1) out.push('h1');
        return out;
      });
      expect(wrong, path).toEqual([]);
      await close();
    }
  });
});

describe('the crate', () => {
  const label = (page: Page) => page.locator('.crate__label strong').textContent();
  it('turns with the buttons, the keys and the finger, and never leaves the crate empty', async () => {
    const { page, faults, close } = await open('/pt-br/');
    const first = await label(page);
    await page.locator('[data-turn="1"]').click();
    const second = await label(page);
    expect(second).not.toBe(first);
    await page.keyboard.press('ArrowLeft');
    expect(await label(page)).toBe(first);
    await page.keyboard.press('ArrowLeft');
    expect(await label(page)).not.toBe(first);
    await page.waitForTimeout(1200);
    const front = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.crate__item')].filter((x) => x.style.visibility === 'visible' && Math.abs(Number(x.style.getPropertyValue('--d'))) < 0.01).length);
    expect(front).toBe(1);
    const stage = (await page.locator('.crate__stage').boundingBox())!;
    const before = await label(page);
    await page.mouse.move(stage.x + 60, stage.y + 200);
    await page.mouse.down();
    await page.mouse.move(stage.x + 300, stage.y + 200, { steps: 8 });
    await page.mouse.up();
    expect(await label(page)).not.toBe(before);
    expect(page.url()).toBe(`${origin}/pt-br/`);
    expect(faults).toEqual([]);
    await close();
  });
  it('opens the record in front', async () => {
    const { page, close } = await open('/pt-br/');
    await page.locator('.crate__item a[tabindex="0"]').click();
    await page.waitForURL(/\/p\//);
    await close();
  });
});

describe('from nobody to a profile that is up', () => {
  it('makes the account with a passkey, fills one screen, publishes, edits, and comes back later', async () => {
    const { page, faults, close } = await open('/pt-br/', { viewport: { width: 390, height: 844 } });
    const device = await page.context().newCDPSession(page);
    await device.send('WebAuthn.enable');
    await device.send('WebAuthn.addVirtualAuthenticator', {
      options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    await page.locator('.sticker').click();
    await page.getByRole('button', { name: 'Criar minha conta' }).click();
    await page.waitForURL(/\/pt-br\/me$/);
    expect(await broken(page)).toEqual([]);

    // Nothing filled: each field says what is missing, and the focus goes to the first.
    await page.locator('.button--main').click();
    await page.locator('#e-name:not([hidden])').waitFor();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('f-name');

    const picture = await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1800, height: 1200 });
      const pen = canvas.getContext('2d')!;
      for (let i = 0; i < 4000; i++) (pen.fillStyle = `hsl(${i % 360} 70% 50%)`), pen.fillRect(Math.random() * 1800, Math.random() * 1200, 60, 60);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]!;
    });
    await page.locator('input[name=picture]').setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
    await page.locator('[data-preview] img').waitFor();
    await page.locator('#f-name').fill('Conceição da Rabeca');
    expect(await page.locator('[data-preview] .sleeve__name').textContent()).toBe('Conceição da Rabeca');
    await page.locator('#f-kind').selectOption('musician');
    await page.locator('#f-city').fill('Olinda');
    await page.locator('#f-phrase').fill('Rabeca, ciranda e coco.');
    await page.locator('#f-link0').fill('instagram.com/conceicao');
    await page.locator('input[name=sleeve][value=mustard]').check({ force: true });
    expect(await page.locator('[data-preview] .sleeve').getAttribute('class')).toContain('s-mustard');
    await page.locator('input[name=agree]').check();
    await page.locator('.button--main').click();
    await page.locator('[data-done]:not([hidden])').waitFor();
    expect(await broken(page)).toEqual([]);

    const link = (await page.locator('[data-done-link]').getAttribute('href'))!;
    const visitor = await open(link, { viewport: { width: 390, height: 844 } });
    expect(await visitor.page.locator('h1').textContent()).toBe('Conceição da Rabeca');
    expect(await visitor.page.locator('.fold__label img').evaluate((x: HTMLImageElement) => x.decode().then(() => x.naturalWidth))).toBeGreaterThan(300);
    await visitor.page.locator('.star--large').click();
    await visitor.page.locator('.star--large:not([aria-busy])[aria-pressed=true]').waitFor();
    expect(await visitor.page.locator('[data-count]').textContent()).toBe('1');
    await visitor.page.reload();
    expect(await visitor.page.locator('.star--large').getAttribute('aria-pressed')).toBe('true');
    await visitor.page.locator('.report summary').click();
    await visitor.page.locator('[data-report] input[type=radio]').first().check();
    await visitor.page.locator('[data-report] button').click();
    await visitor.page.locator('.report .notice').waitFor();
    expect(visitor.faults).toEqual([]);
    await visitor.close();

    // Out, and in again with the same passkey.
    await page.locator('form[action="/api/leave"] button').click();
    await page.waitForLoadState();
    await page.goto(`${origin}/pt-br/enter`);
    await page.getByRole('button', { name: 'Já tenho conta' }).click();
    await page.waitForURL(/\/pt-br\/me$/);
    expect(await page.locator('#f-name').inputValue()).toBe('Conceição da Rabeca');
    expect(faults.filter((x) => !/422/.test(x))).toEqual([]);
    await close();
  }, 60_000);
});

describe("the check that there is a person (Cloudflare's, played by a stand-in here)", () => {
  // It leaves the token in the page's hands only after a tap, or fails at once.
  const stand = (good: boolean) => `window.turnstile = {
    render(place, options) {
      if (${!good}) return setTimeout(() => options['error-callback']('600010')), 'w';
      options['before-interactive-callback']();
      const tap = Object.assign(document.createElement('button'), { type: 'button', id: 'tap', textContent: 'ok', onclick: () => options.callback('a token') });
      place.append(tap);
      return 'w';
    },
    remove() { window.removed = (window.removed ?? 0) + 1; },
  };`;
  it('says what it is doing, waits for the person, and leaves nothing behind; when it fails, says so and lets try again', async () => {
    const asked: string[] = [];
    const own = await start({
      bindings: { TURNSTILE_SITE: 'site', TURNSTILE_SECRET: 'secret' },
      outbound: async (request: any) => {
        asked.push(((await request.json()) as { response: string }).response);
        return new (await import('miniflare')).Response(JSON.stringify({ success: true, hostname: 'localhost' }));
      },
    });
    try {
      for (const good of [false, true]) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage();
        await context.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: stand(good) }));
        const device = await context.newCDPSession(page);
        await device.send('WebAuthn.enable');
        await device.send('WebAuthn.addVirtualAuthenticator', {
          options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
        });
        await page.goto(`${own.origin}/pt-br/enter`);
        const make = page.getByRole('button', { name: 'Criar minha conta' });
        await make.click();
        if (good) {
          await page.getByText('Conferindo se você é uma pessoa').waitFor();
          expect(await broken(page)).toEqual([]);
          await page.locator('#tap').click();
          await page.waitForURL(/\/pt-br\/me$/);
          expect(asked).toEqual(['a token']);
        } else {
          await page.getByText('Não conseguimos confirmar que você é uma pessoa').waitFor();
          expect(await make.isEnabled()).toBe(true);
          await page.waitForFunction(() => (window as unknown as { removed?: number }).removed === 1 && !document.querySelector('.person'));
        }
        await context.close();
      }
    } finally {
      await own.mf.dispose();
    }
  }, 60_000);
});
