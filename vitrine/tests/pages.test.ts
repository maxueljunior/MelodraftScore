// The pages in a real browser: every size, every language, the wall, the star, and the whole way from no account to a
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

let people = 0;
async function open(path: string, options: BrowserContextOptions = {}): Promise<{ page: Page; faults: string[]; close: () => Promise<void> }> {
  // (each person with a browser of their own: the star is one for each device)
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 }, userAgent: `Mozilla/5.0 Chrome/140 Person/${++people}`, ...options });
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
    const over = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const e of document.querySelectorAll<HTMLElement>('.strip span, h1, h2, p, strong, em, label, .button, .way, .kinds a, .art span, .bar a, .bar summary, .foot a')) {
      if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('.sr-only, .skip')) continue;
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`cut: ${name(e)} ${e.scrollWidth} > ${e.clientWidth}`);
      const box = e.getBoundingClientRect();
      if (!e.closest('.filters') && box.width && (box.left < -1 || box.right > innerWidth + 1)) out.push(`off the screen: ${name(e)}`);
    }
    // The words of a tile stay in it, and the star is never over them.
    for (const tile of document.querySelectorAll<HTMLElement>('.tile')) {
      const all = tile.getBoundingClientRect();
      const text = [...tile.querySelectorAll('h2, .tag p, strong, em, a > span')].map((x) => x.getBoundingClientRect()).filter((x) => x.width);
      if (text.some((x) => x.top < all.top || x.bottom > all.bottom || x.left < all.left || x.right > all.right + 1)) out.push(`out of the tile: ${name(tile)}`);
      if (text.some((x, n) => text.some((y, m) => n < m && over(x, y)))) out.push(`words over words: ${name(tile)}`);
      const star = tile.querySelector('.star')?.getBoundingClientRect();
      if (star && (star.top < all.top || text.some((x) => over(x, star)))) out.push(`the star is over the words: ${name(tile)}`);
    }
    const bar = [...document.querySelectorAll('.bar > *, .bar__nav > *')].filter((x) => !x.matches('.bar__nav')).map((x) => x.getBoundingClientRect()).filter((x) => x.width);
    if (bar.some((x, n) => bar.some((y, m) => n < m && over(x, y)))) out.push('the bar is over itself');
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

  it.each([0, 1, 2, 3])('with %i people on the wall', async (many) => {
    const few = await start();
    await examples(few.db, many);
    await Promise.all(SIZES.flatMap(([width, height]) => ['pt-br', 'de', 'ja'].map(async (locale) => {
      const { page, close } = await open('/enter', { viewport: { width, height } });
      await page.goto(`${few.origin}/${locale}/`);
      await page.evaluate(() => document.fonts.ready);
      expect(await broken(page), `${locale} ${width}`).toEqual([]);
      expect(await page.locator('.tile').count()).toBe(many ? many + 1 : 9);
      await close();
    })));
    await few.mf.dispose();
  }, 90_000);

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

  it('without the script: the wall, the search, the profile and the star still work', async () => {
    const { page, close } = await open('/pt-br/', { javaScriptEnabled: false });
    expect(await page.locator('.tile[data-id^=p]').count()).toBe(24);
    await page.locator('[name=q]').fill('quarteto');
    await page.keyboard.press('Enter');
    await page.waitForURL(/q=quarteto/);
    expect(await page.locator('.tile h2').first().textContent()).toContain('Quarteto');
    await page.locator('.tile h2 a').first().click();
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
          if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.classList.contains('skip')) continue;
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

describe('the wall', () => {
  const names = (page: Page) => page.locator('.tile[data-id^=p] h2').allTextContents();
  it('answers while one types, keeps the address, and goes back', async () => {
    const { page, faults, close } = await open('/pt-br/');
    const all = (await names(page)).length;
    const box = page.locator('[name=q]');
    await box.pressSequentially('violinista rec', { delay: 30 });
    await page.waitForFunction(() => location.search.includes('q=violinista+rec'));
    await expect.poll(async () => (await names(page)).every((x) => x.startsWith('Ana Exemplo'))).toBe(true);
    expect(await box.evaluate((x) => x === document.activeElement)).toBe(true);
    await box.fill('zzz');
    await page.locator('.nobody').waitFor();
    expect(await page.locator('[role=status]').textContent()).toContain('Ninguém');
    await box.fill('');
    await expect.poll(async () => (await names(page)).length).toBe(all);

    await page.locator('.kinds a', { hasText: 'Bandas' }).click();
    await expect.poll(async () => page.locator('.kinds [aria-current]').textContent()).toBe('Bandas');
    expect(page.url()).toContain('kind=band');
    // The kind stays while one types, and the star works in a tile that has just come.
    await box.fill('quarteto');
    await expect.poll(async () => (await names(page)).every((x) => x.startsWith('Quarteto'))).toBe(true);
    expect(page.url()).toContain('kind=band');
    await page.waitForTimeout(700);
    await page.locator('.star').first().click();
    await page.locator('.star:not([aria-busy])[aria-pressed=true]').waitFor();
    await page.locator('[name=lang]').selectOption('pt-br');
    await page.waitForURL(/lang=pt-br/);
    await page.goBack();
    await page.waitForFunction(() => !location.search.includes('lang'));
    await expect.poll(async () => page.locator('[name=lang]').inputValue()).toBe('');
    expect(faults).toEqual([]);
    await close();
  });
  it('shows the last thing that was typed, even when an older answer comes later', async () => {
    const { page, faults, close } = await open('/pt-br/');
    await page.route('**/*q=quarteto*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.continue().catch(() => {});
    });
    await page.locator('[name=q]').fill('quarteto');
    await page.waitForTimeout(400);
    await page.locator('[name=q]').fill('violinista');
    await page.waitForTimeout(1500);
    expect((await names(page))[0]).toContain('Ana Exemplo');
    expect(page.url()).toContain('q=violinista');
    expect(faults).toEqual([]);
    await close();
  });
  it('opens the person from anywhere on the tile, but not from the star', async () => {
    const { page, close } = await open('/pt-br/');
    await page.locator('.star').first().click();
    await page.locator('.star:not([aria-busy])[aria-pressed=true]').waitFor();
    expect(page.url()).toBe(`${origin}/pt-br/`);
    await page.locator('.tile').first().click({ position: { x: 30, y: 30 } });
    await page.waitForURL(/\/p\//);
    await close();
  });
});

/** Someone with a new account, on the page of their profile. */
const signedIn = async () => {
  const opened = await open('/pt-br/enter', { viewport: { width: 1440, height: 900 } });
  const device = await opened.page.context().newCDPSession(opened.page);
  await device.send('WebAuthn.enable');
  await device.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await opened.page.getByRole('button', { name: 'Criar minha conta' }).click();
  await opened.page.waitForURL(/\/pt-br\/me$/);
  return opened;
};

describe('from nobody to a profile that is up', () => {
  it('makes the account with a passkey, fills one screen, publishes, edits, and comes back later', async () => {
    const { page, faults, close } = await open('/pt-br/', { viewport: { width: 390, height: 844 } });
    const device = await page.context().newCDPSession(page);
    await device.send('WebAuthn.enable');
    await device.send('WebAuthn.addVirtualAuthenticator', {
      options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    await page.locator('.bar__publish').click();
    await page.getByRole('button', { name: 'Criar minha conta' }).click();
    await page.waitForURL(/\/pt-br\/me$/);
    expect(await broken(page)).toEqual([]);

    // Nothing filled: each field says what is missing, and the focus goes to the first.
    await page.locator('[data-save]').click();
    await page.locator('#e-name:not([hidden])').waitFor();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('f-name');

    const picture = await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1800, height: 1200 });
      const pen = canvas.getContext('2d')!;
      for (let i = 0; i < 4000; i++) (pen.fillStyle = `hsl(${i % 360} 70% 50%)`), pen.fillRect(Math.random() * 1800, Math.random() * 1200, 60, 60);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1]!;
    });
    // With no photo the drawing goes with the kind of person, until they choose one; then it is theirs.
    const shown = () => page.locator('[data-preview] img').getAttribute('src');
    await page.locator('#f-kind').selectOption('teacher');
    expect(await shown()).toBe('/art/guitar-cobalt.svg');
    await page.locator('.art:has([value=flute])').click();
    await page.locator('.color:has([value=mustard])').click();
    await page.locator('#f-kind').selectOption('school');
    expect(await shown()).toBe('/art/flute-mustard.svg');
    expect(await broken(page)).toEqual([]);
    await page.locator('input[name=picture]').setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
    await page.locator('[data-preview] img[src^=blob]').waitFor();
    expect(await page.locator('[data-drawing]').isVisible()).toBe(false);
    expect(await broken(page)).toEqual([]);
    await page.locator('#f-name').fill('Conceição da Rabeca');
    expect(await page.locator('[data-preview] h2').textContent()).toBe('Conceição da Rabeca');
    await page.locator('#f-kind').selectOption('musician');
    await page.locator('#f-city').fill('Olinda');
    // The count follows the text; what is over the limit stays, is told, and is not sent.
    const count = page.locator('#c-phrase');
    expect(await count.textContent()).toBe('0 / 1.000');
    await page.locator('#f-phrase').fill('é'.repeat(1003));
    expect(await count.textContent()).toBe('1.003 / 1.000');
    expect(await page.locator('#e-phrase').isVisible()).toBe(true);
    expect(await broken(page)).toEqual([]);
    await page.locator('#f-phrase').fill('Rabeca, ciranda e coco.');
    expect(await count.textContent()).toBe('23 / 1.000');
    expect(await page.locator('#e-phrase').isVisible()).toBe(false);
    await page.locator('#f-link0').fill('instagram.com/conceicao');
    await page.locator('input[name=agree]').check();
    await page.locator('[data-save]').click();
    await page.locator('[data-done]:not([hidden])').waitFor();
    expect(await broken(page)).toEqual([]);

    const link = (await page.locator('[data-done-link]').getAttribute('href'))!;
    const visitor = await open(link, { viewport: { width: 390, height: 844 } });
    expect(await visitor.page.locator('h1').textContent()).toBe('Conceição da Rabeca');
    expect(await visitor.page.locator('.person__picture img').evaluate(async (x: HTMLImageElement) => (await createImageBitmap(await (await fetch(x.src)).blob())).width)).toBe(1200);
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
          await page.waitForFunction(() => (window as unknown as { removed?: number }).removed === 1 && !document.querySelector('.person-check'));
        }
        await context.close();
      }
    } finally {
      await own.mf.dispose();
    }
  }, 60_000);
});

describe('a profile that comes filled in', () => {
  const invitation = new URLSearchParams([['name', 'Rabeca & Cia'], ['kind', 'teacher'], ['art', 'violin'], ['sleeve', 'wine'], ['city', 'Olinda'], ['online', '1'], ['phrase', 'Aulas de rabeca, "ao vivo" <b>e</b> online.'], ['link', 'https://exemplo.org/'], ['link', 'instagram.com/rabeca'], ['agree', '1'], ['id', 'x']]);
  it('lets the person frame the photo, by the finger, the wheel, the keys and the range, and keeps it sharp', async () => {
    const { page, faults, close } = await signedIn();
    // Four colours, each in its corner, and a file larger than what is kept.
    const file = async (width: number, height: number) => ({
      name: 'eu.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        await page.evaluate(
          ([w, h]) => {
            const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
            const pen = canvas.getContext('2d')!;
            ['#ff0000', '#00ff00', '#0000ff', '#ffff00'].forEach((color, i) => ((pen.fillStyle = color), pen.fillRect((i % 2) * (w! / 2), i > 1 ? h! / 2 : 0, w! / 2, h! / 2)));
            return canvas.toDataURL('image/png').split(',')[1]!;
          },
          [width, height],
        ),
        'base64',
      ),
    });
    const canvas = page.locator('.frame canvas');
    /** The colours at the four corners of a picture: r, g, b, y, or "-" for the ground. */
    const corners = (selector: string) =>
      page.locator(selector).evaluate(async (x) => {
        if (x instanceof HTMLImageElement) await x.decode();
        const small = Object.assign(document.createElement('canvas'), { width: 40, height: 40 });
        const pen = small.getContext('2d')!;
        pen.drawImage(x as HTMLImageElement, 0, 0, 40, 40);
        return [[2, 2], [37, 2], [2, 37], [37, 37]]
          .map(([a, b]) => [...pen.getImageData(a!, b!, 1, 1).data].slice(0, 3).map((v) => (v > 200 ? 1 : v < 70 ? 0 : 2)).join(''))
          .map((key) => ({ '100': 'r', '010': 'g', '001': 'b', '110': 'y' })[key] ?? '-')
          .join('');
      });
    await page.locator('input[name=picture]').setInputFiles(await file(3000, 2000));
    await expect.poll(() => corners('.frame canvas')).toBe('rgby');
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    expect(Math.abs(box.width - box.height)).toBeLessThan(1);
    // Drawn to the right, only the left side is seen; closer, still that corner; and the tile beside it follows.
    await page.mouse.move(box.x + 60, box.y + 60);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -400), await page.waitForTimeout(40);
    await expect.poll(async () => Number(await page.locator('.frame input').inputValue())).toBe(100);
    await page.mouse.down();
    await page.mouse.move(box.x + 330, box.y + 330, { steps: 5 });
    await page.mouse.up();
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 330, box.y + 330, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => corners('.frame canvas')).toBe('rrrr');
    await expect.poll(() => corners('[data-preview] img')).toBe('rrrr');
    // The whole picture fits too, on a ground; and the keys move it.
    const range = page.locator('.frame input');
    await range.focus();
    await page.keyboard.press('Home');
    await expect.poll(() => corners('.frame canvas')).toBe('----');
    await range.evaluate((x: HTMLInputElement) => ((x.value = '100'), x.dispatchEvent(new Event('input', { bubbles: true }))));
    await canvas.focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('Shift+ArrowRight');
    for (let i = 0; i < 40; i++) await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(() => corners('.frame canvas')).toBe('yyyy');
    expect(await page.locator('.frame__few').isVisible()).toBe(true);
    await range.evaluate((x: HTMLInputElement) => ((x.value = '30'), x.dispatchEvent(new Event('input', { bubbles: true }))));
    expect(await page.locator('.frame__few').isVisible()).toBe(false);
    const seen = await corners('.frame canvas');

    // What goes on air is what was in the square, in the two sizes, and whole on the profile and on the wall.
    await page.locator('#f-name').fill('Foto Exemplo');
    await page.locator('#f-city').fill('Olinda');
    await page.locator('#f-phrase').fill('Uma foto bem enquadrada.');
    await page.locator('input[name=agree]').check();
    await page.locator('[data-save]').click();
    await page.locator('[data-done]:not([hidden])').waitFor();
    const link = (await page.locator('[data-done-link]').getAttribute('href'))!;
    await page.goto(new URL(link, origin).href);
    expect(await corners('.person__picture img')).toBe(seen);
    expect(await page.locator('.person__picture').evaluate((x) => Math.abs(x.clientWidth - x.clientHeight))).toBeLessThan(2);
    const src = (await page.locator('.person__picture img').getAttribute('src'))!;
    const wide = (address: string) => page.evaluate(async (a) => (await createImageBitmap(await (await fetch(a)).blob())).width, address);
    expect([await wide(src), await wide(`${src}/small`)]).toEqual([1280, 640]);
    // The picture for a story shows the photo whole too, and says that the link was copied.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await page.locator('[data-story-make]').click();
    const story = page.locator('[data-story-ready]:not([hidden]) img');
    await story.waitFor();
    expect(
      await story.evaluate((x: HTMLImageElement) => {
        const large = Object.assign(document.createElement('canvas'), { width: x.naturalWidth, height: x.naturalHeight });
        const pen = large.getContext('2d')!;
        pen.drawImage(x, 0, 0);
        const at = (a: number, b: number) => [...pen.getImageData(a, b, 1, 1).data].slice(0, 3).map((v) => (v > 200 ? 1 : v < 70 ? 0 : 2)).join('');
        // 20 points from the edges of the square, past its round corners, and the ground just outside it.
        return [at(180, 332), at(980, 412), at(180, 1212), at(900, 1212), at(180, 300), at(180, 1240)].map((key) => ({ '100': 'r', '010': 'g', '001': 'b', '110': 'y' })[key] ?? '-').join('');
      }),
    ).toBe(`${seen}--`);
    const down = page.waitForEvent('download');
    await page.locator('[data-story-save]').click();
    expect((await down).suggestedFilename()).toBe('melodraft-vitrine.png');
    await page.locator('[data-story-linked]:not([hidden])').waitFor();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    expect(await broken(page)).toEqual([]);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${origin}/pt-br/?q=foto+exemplo`);
      const tile = page.locator('.tile__picture--photo img');
      expect(await tile.evaluate((x) => Math.abs(x.clientWidth - x.clientHeight)), `${width}`).toBeLessThan(2);
      // The name lies on the foot and covers little of the photo.
      expect(await page.locator('.tile .tag').evaluate((x) => (x.closest('.tile')!.querySelector('img')!.getBoundingClientRect().bottom - x.getBoundingClientRect().top) / x.closest('.tile')!.clientWidth), `${width}`).toBeLessThan(0.16);
      expect(await broken(page), `${width}`).toEqual([]);
    }
    expect(faults).toEqual([]);
    await close();
  }, 60_000);
  it('is shown at the way in, waits for the account, never goes to the server by itself, and gives the picture for a story', async () => {
    const { page, faults, close } = await open('/', { viewport: { width: 390, height: 844 } });
    const sent: string[] = [];
    page.on('request', (request) => sent.push(request.url()));
    const device = await page.context().newCDPSession(page);
    await device.send('WebAuthn.enable');
    await device.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await page.goto(`${origin}/pt-br/enter#${invitation}`);
    expect(await page.locator('.tag__name').textContent()).toBe('Rabeca & Cia');
    expect(await page.locator('.enter__picture img').getAttribute('src')).toBe('/art/violin-wine.svg');
    expect(await page.locator('.enter__lead').textContent()).toContain('já está preenchido');
    expect(page.url()).toBe(`${origin}/pt-br/enter`);
    expect(await broken(page)).toEqual([]);
    await page.getByRole('button', { name: 'Criar minha conta' }).click();
    await page.waitForURL(/\/pt-br\/me$/);
    const values = await page.locator('[data-profile]').evaluate((form: HTMLFormElement) => [...new FormData(form)].filter(([, value]) => typeof value === 'string'));
    expect(values).toEqual([['art', 'violin'], ['sleeve', 'wine'], ['name', 'Rabeca & Cia'], ['kind', 'teacher'], ['city', 'Olinda'], ['online', '1'], ['phrase', 'Aulas de rabeca, "ao vivo" <b>e</b> online.'], ['link', 'https://exemplo.org/'], ['link', 'instagram.com/rabeca'], ['link', ''], ['link', ''], ['lang', 'pt-br']]);
    // The rules are theirs to accept, and publishing is theirs to do.
    expect(await page.locator('#f-agree').isChecked()).toBe(false);
    expect(await page.locator('[data-preview] h2').textContent()).toBe('Rabeca & Cia');
    expect(sent.filter((url) => /abeca/.test(decodeURIComponent(url)))).toEqual([]);

    await page.locator('#f-agree').check();
    await page.locator('[data-save]').click();
    await page.locator('[data-done]:not([hidden])').waitFor();
    for (const place of ['me', 'profile']) {
      if (place === 'profile') await page.locator('[data-done-link]').click();
      await page.locator('[data-story-make]').click();
      const picture = page.locator('[data-story-ready]:not([hidden]) img');
      await picture.waitFor();
      expect(await picture.evaluate((x: HTMLImageElement) => [x.naturalWidth, x.naturalHeight])).toEqual([1080, 1920]);
      expect(await page.locator('[data-story-save]').getAttribute('href')).toMatch(/^blob:/);
      expect(await broken(page)).toEqual([]);
    }
    // A stranger is offered no picture.
    const visitor = await open(new URL(page.url()).pathname);
    expect(await visitor.page.locator('[data-story]').count()).toBe(0);
    await visitor.close();
    // Used once: the next new profile in this tab starts empty.
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
    expect(faults).toEqual([]);
    await close();
  }, 60_000);

  it('takes only what the form itself could be given', async () => {
    const { page, faults, close } = await open('/enter#name=' + 'x'.repeat(900) + '&kind=king&art=../../x&sleeve=%22%3E&lang=xx&link=javascript:alert(1)');
    expect(((await page.locator('.tag__name').textContent()) ?? '').length).toBe(48);
    expect(await page.locator('.enter__picture img').getAttribute('src')).toBe('/art/voices-cobalt.svg');
    expect(await broken(page)).toEqual([]);
    expect(faults).toEqual([]);
    await close();
  });
});

describe('the question about Google Analytics', () => {
  let ask: any;
  let at: string;
  beforeAll(async () => {
    ask = await start({ bindings: { GA_ID: 'G-TEST000000' } });
    at = ask.origin;
    await examples(ask.db, 12);
  }, 60_000);
  afterAll(() => ask?.mf.dispose());
  /** A browser whose requests to Google are answered here, and written down. */
  const visitor = async (options: BrowserContextOptions = {}) => {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, userAgent: 'Mozilla/5.0 Chrome/140', ...options });
    const google: string[] = [];
    const faults: string[] = [];
    await context.route(/google/, (route) => {
      google.push(route.request().url());
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => faults.push(error.message));
    page.on('console', (message) => message.type() === 'error' && faults.push(message.text()));
    const told = () => page.evaluate(() => JSON.stringify(((window as any).dataLayer ?? []).map((x: any) => [...x])));
    return { context, page, google, faults, told };
  };

  it('asks for nothing of Google before the yes or after a no, and keeps the answer', async () => {
    const { context, page, google, faults } = await visitor();
    await page.goto(at);
    const box = page.locator('#consent');
    await box.waitFor();
    const [yes, no] = await Promise.all(['granted', 'denied'].map((x) => box.locator(`[data-consent-choice=${x}]`).boundingBox()));
    expect([Math.round(yes!.width), yes!.height]).toEqual([Math.round(no!.width), no!.height]);
    await box.getByRole('button', { name: 'Decline' }).click();
    await page.goto(`${at}/p/exemplo-1`);
    expect(await box.isVisible()).toBe(false);
    expect(google).toEqual([]);
    const kept = (await context.cookies()).find((x) => x.name === 'melodraft-consent')!;
    expect(kept.value).toBe('denied');
    // Asked again from the foot of the page, and Escape leaves the answer as it was.
    await page.getByRole('button', { name: 'Cookies' }).click();
    await page.keyboard.press('Escape');
    expect(await box.isVisible()).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-consent-open'))).toBe(true);
    expect(google).toEqual([]);
    expect(faults).toEqual([]);
    await context.close();
  });
  it('after the yes tells the kind of page and what was done, never who was looked at or searched for; a no stops it', async () => {
    const { context, page, google, faults, told } = await visitor();
    await page.goto(`${at}/?q=Exemplo`);
    await page.getByRole('button', { name: 'Accept' }).click();
    expect(google).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-TEST000000']);
    expect(await told()).not.toContain('Exemplo');
    await page.goto(`${at}/pt-br/p/exemplo-1`);
    const name = await page.locator('h1').textContent();
    await page.evaluate(() => document.querySelectorAll('.links a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault())));
    await page.locator('.links a').first().click();
    await page.locator('.star').click();
    await page.waitForFunction(() => [...(window as any).dataLayer].some((x) => x[1] === 'vitrine_star'));
    const all = await told();
    expect(all).toContain('["event","vitrine_contact",{"tipo":"instagram"}]');
    expect(all).toContain(`"page_location":"${at}/pt-br/p/"`);
    for (const secret of ['exemplo-1', name!]) expect(all).not.toContain(secret);
    await context.addCookies([{ name: '_ga', value: '1', url: at }]);
    await page.locator('[data-consent-open]').click();
    await page.getByRole('button', { name: 'Recusar' }).click();
    expect((await context.cookies()).map((x) => x.name)).not.toContain('_ga');
    expect(await page.evaluate(() => (window as any)['ga-disable-G-TEST000000'])).toBe(true);
    expect(faults).toEqual([]);
    // The owner's own totals count with or without the yes.
    await expect.poll(async () => ask.db.prepare("SELECT views, clicks FROM visits WHERE profile_id = 'p1'").first()).toEqual({ views: 1, clicks: 1 });
    await context.close();
  });
  it('fits every size in the seven languages, and is not on the page where a report is decided', async () => {
    await Promise.all(SIZES.map(async ([width, height]) => {
      const { context, page } = await visitor({ viewport: { width, height } });
      for (const locale of LOCALES) {
        await page.goto(`${at}/${locale}p/exemplo-1`);
        await page.locator('#consent').waitFor();
        await page.evaluate(() => document.fonts.ready);
        expect(await broken(page), `/${locale} ${width}`).toEqual([]);
        const box = (await page.locator('#consent').boundingBox())!;
        expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `/${locale} ${width}x${height}`).toBe(true);
        expect(await page.locator('#consent').evaluate((e) => [...e.querySelectorAll('.button')].filter((b) => b.scrollWidth > b.clientWidth).length)).toBe(0);
      }
      await context.close();
    }));
    expect(await (await fetch(`${at}/decidir?p=x&e=1&s=x`)).text()).not.toContain('gtag');
  }, 60_000);
});
