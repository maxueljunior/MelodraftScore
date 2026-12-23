// Item L19 of docs/LEVE.md: the security headers the app is published with (leve/public/_headers), in the browser: what the
// policy has to let through in the three engines, and what it has to stop. The rest of the app runs under the same headers
// in leve.spec.ts, leveMoving.spec.ts and leveConsent.spec.ts, where anything blocked is an error (leveCsp.ts).
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, firefox, test, webkit, type BrowserType, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { headerComplaint } from './leveCsp';

const DIST = process.env.LEVE_OUT || 'dist-leve';
const SCORE = 'tests/fixtures/playback/repeats.mscz';
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

let server: PreviewServer;
let url = '';
test.beforeAll(async () => {
  server = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4185, strictPort: false, open: false } });
  url = server.resolvedUrls!.local[0];
});
test.afterAll(() => server.close());

async function opened(type: BrowserType): Promise<{ page: Page; complaints: string[]; errors: string[]; asked: string[]; close(): Promise<void> }> {
  // (a profile on the disk: WebKit keeps no file in IndexedDB without one)
  const profile = mkdtempSync(join(tmpdir(), 'leve-headers-'));
  const context = await type.launchPersistentContext(profile, { locale: 'en-US', ...(type === chromium ? { executablePath } : {}) });
  await context.addInitScript(() => {
    localStorage.setItem('leve.plugins', '["musescore://extensions/v1/my web asker/mywebasker.qml"]');
    // (files go to the downloads, without the browser's own save dialog)
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    document.addEventListener('securitypolicyviolation', (event) => {
      const target = event.target as Partial<Element> | null;
      console.log(`violation: ${event.violatedDirective} ${event.blockedURI} ${target?.tagName ?? ''}`);
    });
  });
  const asked: string[] = [];
  await context.route(/^https:\/\//, (route) => {
    asked.push(route.request().url());
    if (route.request().url().endsWith('.png')) return route.fulfill({ contentType: 'image/png', body: readFileSync('tests/fixtures/plugins/user-windows/My Roles/parts.png') });
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/plain', body: 'hello' });
  });
  const complaints: string[] = [];
  context.on('console', (message) => {
    // (WebKit complains of a style of its own inside every <select> a page makes, which looks the same without it: there
    // the page's own events say what was stopped, with the element)
    const own = type === webkit && /^Refused to apply a stylesheet/.test(message.text());
    const violation = message.text().startsWith('violation: ') && !(type === webkit && message.text() === 'violation: style-src-attr inline SELECT');
    if ((headerComplaint(message) && !own) || violation) complaints.push(message.text());
  });
  const errors: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await expect(page.locator('#home h1').first()).toBeVisible({ timeout: 60_000 });
  return { page, complaints, errors, asked, close: () => context.close().then(() => rm(profile, { recursive: true, force: true, maxRetries: 5 })) };
}

for (const type of [chromium, firefox, webkit]) {
  test(`${type.name()}: a score opens, plays and prints, and a plugin's window takes what it asks of the web`, async () => {
    const { page, complaints, errors, asked, close } = await opened(type);
    const words: string[] = [];
    page.on('console', (message) => words.push(message.text()));
    // The plugin installed, with its code read in the page and in the worker
    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    await page.getByRole('menu', { name: 'Plugins', exact: true }).getByRole('menuitem').first().click();
    const home = page.locator('[data-home="plugins"]');
    await home.locator('input[webkitdirectory]').setInputFiles('tests/fixtures/plugins/user-windows/My Web Asker');
    await expect(home.locator('.plug-note')).toContainText('My Web Asker');
    await page.locator('#file').setInputFiles(SCORE);
    await expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
    await expect(page.locator('canvas.page').first()).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });

    await page.getByRole('menuitem', { name: 'Plugins', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Composing/arranging tools' }).click();
    await page.getByRole('menuitem', { name: 'My Web Asker' }).click();
    const asker = page.getByRole('dialog', { name: 'My Web Asker' });
    await expect(asker.getByText('nothing yet')).toBeVisible();
    await expect.poll(() => asker.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await asker.getByRole('button', { name: 'Ask' }).click();
    await expect(asker.getByText('asked')).toBeVisible();
    await expect.poll(() => words.some((text) => text.includes('answered 200 hello'))).toBe(true);
    expect(asked).toEqual(['https://plugins.example/pic.png', 'https://plugins.example/words.txt']);
    await page.keyboard.press('Escape');
    await expect(asker).toBeHidden();

    // After what the worker downloaded for the plugin's window, and now for a PDF, the score is still there (Safari ran the
    // worker's script twice: engineStart.worker.ts)
    const download = page.waitForEvent('download');
    await page.locator('.tool .btn.exp').click();
    await page.locator('#export-dlg .dlg-foot .btn.primary').click();
    expect((await download).suggestedFilename()).toBe('repeats.pdf');
    await expect(page.locator('#export-dlg')).toBeHidden();
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await expect(page).toHaveTitle(/^\*repeats/);

    // The pages to print at the score's own size, with no <style> of the page's own
    await page.evaluate(() => {
      window.print = () => void ((window as unknown as { printed: string }).printed = [...document.styleSheets[0].cssRules].slice(-2).map((rule) => rule.cssText).join(' '));
    });
    await page.evaluate(() => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand('print'));
    await expect.poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed ?? '')).toMatch(/@page\s*\{.*8\.\d+in 11(\.\d+)?in.*#print-root \.print-page/s);
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    await expect(page.locator('#print-root')).toHaveCount(0);
    expect(await page.evaluate(() => [...document.styleSheets[0].cssRules].some((rule) => rule.cssText.startsWith('@page')))).toBe(false);

    // The audio engine: its script from memory (blob:), and its WebAssembly compiled in the worklet
    if (readdirSync(`${DIST}/v`).some((hash) => existsSync(`${DIST}/v/${hash}/audio/MuseAudio.js`)) && (await page.evaluate(() => typeof AudioWorkletNode === 'function'))) {
      await page.locator('#score').focus();
      await page.keyboard.press('Space');
      await expect(page.getByRole('button', { name: /^Pause/ }).first()).toBeVisible({ timeout: 60_000 });
    }
    expect(complaints).toEqual([]);
    expect(errors).toEqual([]);
    await close();
  });
}

test('what the app does not ask for is stopped: inline code and styles, other addresses, another page around it', async () => {
  const { page, complaints, asked, close } = await opened(chromium);
  expect(
    await page.evaluate(async () => {
      const run = window as unknown as { ran?: string };
      const script = document.createElement('script');
      script.textContent = 'window.ran = "script"';
      document.body.append(script);
      document.body.insertAdjacentHTML('beforeend', '<img src="x:" onerror="window.ran = \'attribute\'"><p id="styled" style="color: rgb(1, 2, 3)">text</p>');
      const other = document.createElement('script');
      const loaded = new Promise((resolve) => ((other.onload = () => resolve('loaded')), (other.onerror = () => resolve('stopped'))));
      other.src = 'https://other.example/code.js';
      document.body.append(other);
      return {
        other: await loaded,
        fetched: await fetch('https://other.example/words').then(() => 'sent', () => 'stopped'),
        ran: run.ran ?? 'nothing',
        color: getComputedStyle(document.getElementById('styled')!).color === 'rgb(1, 2, 3)' ? 'styled' : 'plain',
      };
    }),
  ).toEqual({ other: 'stopped', fetched: 'stopped', ran: 'nothing', color: 'plain' });
  // The worker, where a plugin runs: no code from another address
  const worker = page.workers().find((w) => w.url().includes('/assets/engineStart.worker-'))!;
  expect(await worker.evaluate((address) => import(address).then(() => 'loaded', () => 'stopped'), 'https://other.example/code.js')).toBe('stopped');
  expect(asked).toEqual([]);
  // (and the browser did say so in the console, from the page and from the worker: what leveCsp.ts waits for)
  expect(complaints.length).toBeGreaterThanOrEqual(6);

  // Inside another page
  await page.route('https://around.example/', (route) => route.fulfill({ contentType: 'text/html', body: `<iframe src="${url}"></iframe>` }));
  await page.goto('https://around.example/');
  await expect.poll(() => page.frames()[1]?.url()).toMatch(/^chrome-error:/);
  await close();
});
