// The light version (leve/, docs/LEVE.md): the engine in a page. Serves the built page (dist-leve/) itself,
// so it runs both with `npm run test:leve` and inside `npm run test:e2e`.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';

const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const ENGINE_BUILT = existsSync('.cache/leve/engine/leve_engine.wasm');
// A browser already on the machine, when Playwright's own download is not there (as in tools/leve/render.mjs).
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

test.use({ launchOptions: { executablePath } });

test.describe('light version', () => {
  test.skip(!ENGINE_BUILT, 'the engine is not built (bash tools/leve/setup.sh)');

  let server: PreviewServer;
  let url = '';
  test.beforeAll(async () => {
    test.setTimeout(180_000);
    if (!existsSync('dist-leve/index.html')) execSync('npm run build:leve', { stdio: 'inherit' });
    server = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4175, strictPort: false, open: false } });
    url = server.resolvedUrls!.local[0];
  });
  test.afterAll(async () => {
    await server?.close();
  });

  async function start(page: Page): Promise<void> {
    await page.goto(url);
    await expect(page.locator('#status')).toHaveText('Pronto.', { timeout: 60_000 });
  }

  /** Share of the canvas's pixels that are not white. */
  const inkOf = (page: Page, index: number) =>
    page.evaluate((i) => {
      const canvas = document.querySelector<HTMLCanvasElement>(`canvas.page[data-index="${i}"]`)!;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let ink = 0;
      for (let p = 0; p < data.length; p += 4) if (data[p] < 200) ink += 1;
      return ink / (canvas.width * canvas.height);
    }, index);

  test('opens triumph.mscz with the button, draws its pages and zooms sharp', async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 60_000 });
    await expect(page.locator('canvas.page')).toHaveCount(3);
    await expect(page.getByRole('img', { name: 'Página 1 de 3' })).toHaveAttribute('data-drawn', /.+/);
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);

    // The engine and its data came to the worker, not in the page's own JavaScript.
    const stats = await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ resources: { name: string }[] }> }).leveStats());
    expect(stats.resources.some((r) => r.name.includes('/engine/leve_engine.wasm'))).toBe(true);
    expect(stats.resources.some((r) => r.name.includes('/res/fonts/mscore/MScore.otf'))).toBe(true);

    // Zoom redraws with more pixels; it doesn't stretch the old picture.
    const first = page.locator('canvas.page[data-index="0"]');
    const before = await first.evaluate((c: HTMLCanvasElement) => c.width);
    await page.getByRole('button', { name: 'Aumentar o zoom' }).click();
    await expect(page.locator('#zoom-level')).toHaveText('150%');
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(before * 1.4);
    const box = await first.boundingBox();
    expect(Math.abs(box!.width - (await first.evaluate((c: HTMLCanvasElement) => c.width)) / (await page.evaluate(() => devicePixelRatio)))).toBeLessThan(2);
  });

  test('opens a file dropped on the page', async ({ page }) => {
    await start(page);
    const bytes = [...readFileSync(TRIUMPH)];
    await page.evaluate((data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(data)], 'triumph.mscz'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, bytes);
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'Página 1 de 3' })).toHaveAttribute('data-drawn', /.+/);
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);
  });
});
