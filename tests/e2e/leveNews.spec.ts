// Item L46 of docs/LEVE-REGISTRO.md: what is new in each version (leve/src/news/): the popup, once for each version and device
// and never over anything else, the page Help > What's new and the number of the bar, which is not the version in the files.
import { existsSync } from 'node:fs';
import { chromium, expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { preview, type PreviewServer } from 'vite';
import { MELODRAFT_VERSION } from '../../landing/src/version';
import { CODES, type Lang } from '../../leve/src/languages';
import { NEWS, NEWS_TEXTS } from '../../leve/src/news/news';
import { test } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const [release] = NEWS;
/** Who used the app before this version */
const BEEN = { seen: 1 };
const SCREENS = [[1600, 1000], [820, 1180], [390, 844], [844, 390], [360, 640]];

test.describe('light version, what is new in each version', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let url = '';
  let browser: Browser;
  let errors: string[] = [];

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
  });
  test.afterEach(() => expect(errors).toEqual([]));

  async function open(guide: object | null, options: BrowserContextOptions & { theme?: string; lang?: Lang; before?: (page: Page) => Promise<unknown> } = {}): Promise<{ context: BrowserContext; page: Page }> {
    const { theme, lang, before, ...rest } = options;
    const context = await browser.newContext({ locale: lang ? CODES[lang][1] : 'pt-BR', viewport: { width: 1280, height: 800 }, ...rest });
    await context.addInitScript(
      ([kept, look]) => {
        localStorage.setItem('leve.newsTest', '1');
        if (kept && !localStorage.getItem('leve.guide')) localStorage.setItem('leve.guide', kept);
        if (look) localStorage.setItem('leve.appearance', look);
      },
      [guide && JSON.stringify(guide), theme ? JSON.stringify(theme === 'dark' ? { theme } : { contrast: true, contrastTheme: 'black' }) : null] as const,
    );
    context.setDefaultTimeout(30_000);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => void dialog.accept());
    await before?.(page);
    await page.goto(url);
    await ready(page);
    return { context, page };
  }
  const ready = (page: Page) => expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
  const popup = (page: Page) => page.locator('#news-dlg');
  const kept = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('leve.guide') ?? '{}') as { news?: string }).news);
  const all = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('leve.guide') ?? '{}') as object);
  /** Long enough for it to have come */
  const noPopup = async (page: Page) => {
    await page.waitForTimeout(2500);
    await expect(popup(page)).toHaveCount(0);
  };

  test('the popup comes once in each version, and closes with Esc, the button and a press outside', async () => {
    for (const way of ['escape', 'button', 'outside'] as const) {
      const { context, page } = await open(BEEN);
      const dialog = popup(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleName(`Novidades Versão ${MELODRAFT_VERSION}`);
      await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(release.main.map(({ title }) => title.pt));
      await expect(dialog.getByRole('button', { name: 'Fechar' })).toBeFocused();
      // (a press inside does nothing)
      await dialog.getByRole('heading', { level: 3 }).first().click();
      await expect(dialog).toBeVisible();
      if (way === 'escape') await page.keyboard.press('Escape');
      else if (way === 'button') await dialog.getByRole('button', { name: 'Fechar' }).click();
      else await page.mouse.click(20, 400);
      await expect(dialog).toHaveCount(0);
      expect(await kept(page)).toBe(MELODRAFT_VERSION);
      if (way === 'button') {
        await page.reload();
        await ready(page);
        await noPopup(page);
      }
      await context.close();
    }
  });

  test('who skipped versions sees the newest; who has never used the app sees none, nor at the next visit', async () => {
    const old = await open({ ...BEEN, news: '4.7.9' });
    await expect(popup(old.page)).toBeVisible();
    await old.context.close();
    const later = await open({ ...BEEN, news: '99.0.0' });
    await noPopup(later.page);
    await later.context.close();

    const fresh = await open(null);
    await noPopup(fresh.page);
    expect(await all(fresh.page)).toEqual({ seen: 1, news: MELODRAFT_VERSION });
    await fresh.page.reload();
    await ready(fresh.page);
    await noPopup(fresh.page);
    // (and it is told of the version after that one, as anybody who has been here)
    await fresh.page.evaluate(() => localStorage.setItem('leve.guide', JSON.stringify({ ...JSON.parse(localStorage.getItem('leve.guide')!), news: '4.9.0' })));
    await fresh.page.reload();
    await ready(fresh.page);
    await expect(popup(fresh.page)).toBeVisible();
    await fresh.context.close();
  });

  // Item L72: the guide "Your first score" is gone. Its key stays, with what it and the rest of Home keep there
  test('the first visit is Home alone, with the three ways to begin, on every screen', async () => {
    for (const [width, height] of [[1440, 900], [820, 1180], [390, 844], [390, 664]]) {
      const phone = width < 600;
      const { context, page } = await open(null, { viewport: { width, height }, hasTouch: width < 1000, isMobile: phone });
      await noPopup(page);
      await expect(page.locator('dialog[open], [popover]:popover-open')).toHaveCount(0);
      for (const control of [page.locator('#new-score'), page.locator('#open'), page.locator('#cvb-go')]) await expect(control, `${width}`).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#no-recent')).toBeVisible();
      await expect(page.locator('#support-strip')).toBeHidden();
      await expect(page.locator('nav.rail.home-only [data-home-page]')).toHaveText(['Partituras', 'Plugins', 'Apoiar']);
      await expect(page.locator('#home')).not.toContainText('Sua primeira partitura');
      expect(await page.locator('#home').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await context.close();
    }
  });

  test('on the narrowest phone the two buttons of Home hold their words, in the seven languages', async () => {
    for (const lang of Object.keys(CODES) as Lang[]) {
      const { context, page } = await open({ ...BEEN, news: MELODRAFT_VERSION }, { lang, viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
      const [first, second] = await page.locator('#new-score, #open').evaluateAll((all) => all.map((el) => ({ y: el.getBoundingClientRect().y, width: el.getBoundingClientRect().width, right: el.getBoundingClientRect().right, fits: el.scrollWidth <= el.clientWidth })));
      // (side by side, or, with longer words, as French's, one over the other with the same width)
      const tidy = second.y === first.y || Math.abs(second.width - first.width) < 1;
      expect([first.fits, second.fits, tidy, second.right <= 360], lang).toEqual([true, true, true, true]);
      await context.close();
    }
  });

  test('what was put away on Home before the guide went stays away, and the news comes once', async () => {
    // Who closed the guide's strip and the band of Convert file; who left the guide in the middle (it kept only `seen`)
    for (const before of [{ seen: 1, stripHidden: 1, convertHidden: 1, askHint: 2, news: '4.9.0' }, { seen: 1 }]) {
      const { context, page } = await open(before);
      await expect(popup(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popup(page)).toHaveCount(0);
      expect(await all(page)).toEqual({ ...before, news: MELODRAFT_VERSION });
      const band = page.locator('#convert-band');
      await ('convertHidden' in before ? expect(band).toBeHidden() : expect(band).toBeVisible());
      await page.reload();
      await ready(page);
      await noPopup(page);
      await ('convertHidden' in before ? expect(band).toBeHidden() : expect(band).toBeVisible());
      await page.locator('#new-score').click();
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await context.close();
    }
  });

  test('it waits for the next visit when something was done, a score opens or another notice is there', async () => {
    // A key or a press before it
    const busy = await open(BEEN, { before: (page) => page.addInitScript(() => {
        // (as soon as the app runs: the bar has its number)
        const timer = setInterval(() => {
          if (!document.getElementById('catalog')?.textContent) return;
          clearInterval(timer);
          dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
        }, 5);
      }) });
    await noPopup(busy.page);
    expect(await kept(busy.page)).toBeUndefined();
    await busy.context.close();

    // A score opened at once, by a file
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      localStorage.setItem('leve.newsTest', '1');
      localStorage.setItem('leve.guide', '{"seen":1}');
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await page.waitForTimeout(2000);
    // (it may have come before the file was chosen by the test: never after)
    if (await popup(page).count()) expect(await kept(page)).toBe(MELODRAFT_VERSION);
    else expect(await kept(page)).toBeUndefined();
    await context.close();

    // The slip that stays (a version published meanwhile)
    const slip = await open(BEEN, { before: (p) => p.addInitScript(() => addEventListener('DOMContentLoaded', () => (document.getElementById('notice')!.hidden = false))) });
    await noPopup(slip.page);
    expect(await kept(slip.page)).toBeUndefined();
    await slip.context.close();
  });

  test('the slip of a new version takes the popup away, and the news comes at the next visit', async () => {
    const { context, page } = await open(BEEN);
    await expect(popup(page)).toBeVisible();
    await page.evaluate(() => (document.getElementById('notice')!.hidden = false));
    await expect(popup(page)).toHaveCount(0);
    expect(await kept(page)).toBeUndefined();
    await page.reload();
    await expect(popup(page)).toBeVisible();
    await context.close();
  });

  test('the page: from the popup, the menu and the number of the bar, every version with all it has', async () => {
    const { context, page } = await open(BEEN);
    const home = page.locator('[data-home="news"]');
    await popup(page).getByRole('button', { name: 'Ver todas' }).click();
    await expect(popup(page)).toHaveCount(0);
    await expect(home.getByRole('heading', { level: 1, name: 'Novidades' })).toBeFocused();
    await expect(home.locator('.rel')).toHaveCount(NEWS.length);
    await expect(home.getByRole('heading', { level: 2 }).first()).toHaveAccessibleName(`Versão ${MELODRAFT_VERSION}`);
    await expect(home.locator('.rel').first().locator('.rel-more li')).toHaveText(release.more.map((said) => said.pt));

    await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await expect(home).toBeHidden();
    const number = page.getByRole('button', { name: `MLD ${MELODRAFT_VERSION}: Novidades` });
    await expect(number).toHaveText(`MLD ${MELODRAFT_VERSION}`);
    await number.click();
    await expect(home).toBeVisible();
    await expect(home).toHaveCount(1);

    await page.locator('nav.rail.home-only [data-home-page="scores"]').click();
    await expect(home).toBeHidden();
    await page.getByRole('menuitem', { name: 'Ajuda' }).click();
    await page.getByRole('menuitem', { name: 'Novidades' }).click();
    await expect(home).toBeVisible();

    // The file saved says what the engine is, not Melodraft's version
    const mscz = await page.evaluate(async () => (await (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump()).mscz);
    const files = unzipSync(new Uint8Array(Buffer.from(mscz, 'base64')));
    const mscx = Buffer.from(files[Object.keys(files).find((name) => name.endsWith('.mscx'))!]).toString('utf8');
    expect(mscx).toContain('<programVersion>4.7.6</programVersion>');
    expect(mscx).not.toContain(MELODRAFT_VERSION);
    await context.close();
  });

  test('with Draw left on, Home and the news have the whole screen of a phone, whatever the way there', async () => {
    for (const [width, height] of [[390, 664], [750, 342]]) {
      const { context, page } = await open({ ...BEEN, news: MELODRAFT_VERSION }, { viewport: { width, height }, hasTouch: true, isMobile: true });
      await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
      await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
      const draw = page.locator('#draw-mode button').nth(1);
      if (!(await draw.isVisible())) await page.locator('button.p-only[data-a="note-input"]').tap();
      await draw.tap();
      await expect(page.locator('.app')).toHaveAttribute('data-draw', /.*/);
      await expect(page.locator('.ink-bar')).toBeVisible();
      const whole = async (what: string) => {
        await expect(page.locator('#draw-mode'), what).toBeHidden();
        const box = await page.locator('#home').evaluate((el) => [Math.round(el.getBoundingClientRect().right), innerWidth]);
        expect(box[0], `${what} ${width}`).toBe(box[1]);
      };
      await page.locator('#logo').tap();
      await expect(page.locator('#home')).toBeVisible();
      await whole('Home');
      await page.locator('#catalog').evaluate((el: HTMLElement) => el.click());
      await expect(page.locator('[data-home="news"]')).toBeVisible();
      await whole('the news');
      await context.close();
    }
  });

  test('on a phone it says the titles, and no ring is drawn before a key is pressed', async () => {
    const { context, page } = await open(BEEN, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    const dialog = popup(page);
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(release.main.length);
    for (const said of await dialog.locator('.news-item p').all()) await expect(said).toBeHidden();
    const close = dialog.getByRole('button', { name: 'Fechar' });
    await expect(close).toBeFocused();
    const ring = () => close.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(await ring()).toBe('none');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    expect(await ring()).toBe('solid');
    // What each one says in full is in the page
    await dialog.getByRole('button', { name: 'Ver todas' }).tap();
    await expect(page.locator('[data-home="news"] .rel').first().locator('.news-item p')).toHaveText(release.main.map(({ text }) => text.pt));
    await expect(page.locator('[data-home="news"] .news-item p').first()).toBeVisible();
    await context.close();
  });

  test('it fits on every screen, in the seven languages, dark and with no motion', async () => {
    const cases: [Lang, number[], string?][] = [...SCREENS.map((screen) => ['pt', screen] as [Lang, number[]]), ...(['en', 'es', 'fr', 'de', 'ja', 'zh'] as const).map((l) => [l, [390, 844]] as [Lang, number[]]), ['de', [1280, 800]], ['fr', [1280, 800]], ['ja', [1280, 800]], ['pt', [1280, 800], 'dark'], ['pt', [390, 844], 'dark'], ['pt', [1280, 800], 'hc-black']];
    for (const [lang, [width, height], theme] of cases) {
      const { context, page } = await open(BEEN, { lang, theme, viewport: { width, height }, hasTouch: width < 1000, reducedMotion: 'reduce' });
      const dialog = popup(page);
      const name = `${lang} ${width}x${height}${theme ? ` ${theme}` : ''}`;
      await expect(dialog, name).toBeVisible();
      const over = await dialog.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const sheet = el.querySelector('.news-list')!;
        const title = el.querySelector('h2')!;
        const disc = el.querySelector('.news-label')!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(title);
        const words = range.getBoundingClientRect();
        const version = el.querySelector('#news-version')!.getBoundingClientRect();
        return {
          inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
          wide: sheet.scrollWidth - sheet.clientWidth,
          title: title.scrollWidth - title.clientWidth,
          covered: Math.max(words.bottom, version.bottom) > disc.top && words.right > disc.left,
          buttons: [...el.querySelectorAll('button')].every((b) => b.getBoundingClientRect().bottom <= box.bottom && b.scrollWidth <= b.clientWidth),
          still: el.getAnimations({ subtree: true }).length,
          // (item L46c: on a phone it is a note over the app, with every item seen at once)
          page: innerWidth <= 600 && (box.height > innerHeight * 0.66 || sheet.scrollHeight > sheet.clientHeight),
          cut: innerHeight <= 500 && sheet.scrollHeight > sheet.clientHeight,
        };
      });
      expect(over, name).toEqual({ inside: true, wide: 0, title: 0, covered: false, buttons: true, still: 0, page: false, cut: false });
      if (process.env.NEWS_SHOTS) await page.screenshot({ path: `${process.env.NEWS_SHOTS}/${name.replace(/ /g, '-')}.png` });
      await dialog.getByRole('button', { name: NEWS_TEXTS[lang].all }).click();
      const home = page.locator('[data-home="news"]');
      await expect(home).toBeVisible();
      expect(await page.locator('#home').evaluate((el) => el.scrollWidth - el.clientWidth), name).toBe(0);
      if (process.env.NEWS_SHOTS) await page.screenshot({ path: `${process.env.NEWS_SHOTS}/pagina-${name.replace(/ /g, '-')}.png` });
      await context.close();
    }
  });
});
