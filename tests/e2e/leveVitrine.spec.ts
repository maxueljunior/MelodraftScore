// docs/VITRINE.md: the invitation to the Vitrine after an export (leve/src/vitrineOffer.ts): it shows once, in the seven
// languages and on every screen, never takes the keyboard, waits while notes are written, and then stays away for 90 days.
// The Vitrine is a stand-in here. The events are in tests/unit/leveAppEvents.test.ts.
import { existsSync } from 'node:fs';
import { chromium, expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { test } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

test.describe('light version, the invitation to the Vitrine', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let browser: Browser;
  let url = '';
  const errors: string[] = [];
  test.beforeAll(async () => {
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4186, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0]!;
    browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  });
  test.afterAll(async () => {
    await browser?.close();
    await app?.close();
  });
  test.afterEach(() => expect(errors.splice(0)).toEqual([]));

  async function open(options: BrowserContextOptions & { kept?: string } = {}) {
    const { kept, ...rest } = options;
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 }, ...rest });
    await context.addInitScript((day) => {
      // (to the downloads: no window of the system)
      Object.assign(window, { showSaveFilePicker: undefined, showDirectoryPicker: undefined });
      if (day) localStorage.setItem('leve.vitrine', day);
    }, kept);
    await context.route(/vitrine\.melodraft\.com/, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Vitrine</title>' }));
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await openScore(page);
    return { context, page, offer: page.locator('#vitrine-offer') };
  }
  const openScore = async (page: Page) => {
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await page.locator('#file').setInputFiles('tests/fixtures/playback/repeats.mscz');
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  };
  const command = (page: Page, name: string) => page.evaluate((n) => (window as unknown as { leveCommand(name: string): void }).leveCommand(n), name);
  const exportIt = async (page: Page) => {
    await command(page, 'file-export');
    const go = page.locator('dialog[open] .btn.primary');
    await Promise.all([page.waitForEvent('download'), go.click()]);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  };
  const daysAgo = (days: number) => {
    const day = new Date(Date.now() - days * 86_400_000);
    return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  };

  test('shows once after an export, without taking the keyboard, and "Not now" gives the score back', async () => {
    const { context, page, offer } = await open();
    await expect(offer).toHaveCount(0);
    await exportIt(page);
    await expect(offer).toBeVisible();
    await expect(offer.locator('h2')).toHaveText('Partitura pronta! Agora mostre você.');
    expect(await offer.evaluate((x) => x.contains(document.activeElement))).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('leve.vitrine'))).toBe(daysAgo(0));
    // The app's own message is over it, not under.
    const [slip, said] = [(await offer.boundingBox())!, (await page.locator('.toast').boundingBox())!];
    expect(said.y + said.height).toBeLessThanOrEqual(slip.y + 1);
    await offer.getByRole('button', { name: 'Agora não' }).click();
    await expect(offer).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('score');
    await exportIt(page);
    await openScore(page);
    await exportIt(page);
    await page.waitForTimeout(500);
    await expect(offer).toHaveCount(0);
    await context.close();
  });

  test('opens the Vitrine in its language, in another tab, with nothing of the score in the address', async () => {
    const { context, page, offer } = await open({ locale: 'fr-FR' });
    await exportIt(page);
    const [other] = await Promise.all([context.waitForEvent('page'), offer.locator('a').click()]);
    expect(other.url()).toBe('https://vitrine.melodraft.com/fr/enter');
    await expect(offer).toHaveCount(0);
    await context.close();
  });

  test('stays away for 90 days, and waits while notes are written', async () => {
    const quiet = await open({ kept: daysAgo(90) });
    await exportIt(quiet.page);
    await quiet.page.waitForTimeout(500);
    await expect(quiet.offer).toHaveCount(0);
    await quiet.context.close();
    const { context, page, offer } = await open({ kept: daysAgo(92) });
    await exportIt(page);
    await expect(offer).toBeVisible();
    await page.evaluate(() => document.querySelector<HTMLElement>('.app')!.setAttribute('data-writing', ''));
    await expect(offer).toBeHidden();
    await page.evaluate(() => document.querySelector<HTMLElement>('.app')!.removeAttribute('data-writing'));
    await expect(offer).toBeVisible();
    await context.close();
  });

  test('fits every screen, in every language, with targets a finger can press', async () => {
    const cases: [string, number, number][] = [['de-DE', 320, 640], ['ja-JP', 360, 740], ['zh-CN', 390, 844], ['fr-FR', 667, 375], ['es-ES', 844, 390], ['en-US', 820, 1180]];
    await Promise.all(cases.map(async ([locale, width, height]) => {
      const { context, page, offer } = await open({ locale, viewport: { width, height }, isMobile: true, hasTouch: true });
      await exportIt(page);
      await expect(offer).toBeVisible();
      const faults = await offer.evaluate((x) => {
        const box = x.getBoundingClientRect();
        const out: string[] = [];
        if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight) out.push('off the screen');
        for (const e of x.querySelectorAll('h2, p, .btn')) if (e.scrollWidth > e.clientWidth + 1) out.push(`cut: ${e.textContent}`);
        for (const e of x.querySelectorAll('.btn')) if (e.getBoundingClientRect().height < 40) out.push(`small: ${e.textContent}`);
        return out;
      });
      expect(faults, `${locale} ${width}`).toEqual([]);
      await context.close();
    }));
  });
});
