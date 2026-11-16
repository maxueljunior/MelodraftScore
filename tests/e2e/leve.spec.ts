// The light version (leve/, docs/LEVE.md): the engine in a page, inside the app's shell. Serves the built page
// (dist-leve/) itself, so it runs both with `npm run test:leve` and inside `npm run test:e2e`.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';

const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const SECOND = 'tests/fixtures/playback/repeats.mscz';
const MUSICXML = 'tests/fixtures/search-fixture.musicxml';
const MUSICXML_PAGES = 4;
const ENGINE_BUILT = existsSync('.cache/leve/engine/leve_engine.wasm');
// A browser already on the machine, when Playwright's own download is not there (as in tools/leve/render.mjs).
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

// Portuguese, so the names checked are those of MuseScore's Portuguese translation (leve/src/i18n.ts).
test.use({ launchOptions: { executablePath }, locale: 'pt-BR' });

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
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#status')).toHaveText('Pronto.');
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

  async function expectTriumph(page: Page): Promise<void> {
    await expect(page.locator('#score')).toHaveAttribute('data-pages', '3', { timeout: 60_000 });
    await expect(page.locator('canvas.page')).toHaveCount(3);
    await expect(page.getByRole('img', { name: 'Página 1 de 3' })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.02);
  }

  test('opens triumph.mscz with the button, draws its pages and zooms sharp', async ({ page }) => {
    await start(page);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await expect(page.locator('#page-ind')).toHaveText('Página 1 de 3');

    // The engine and its data came to the worker, not in the page's own JavaScript.
    const stats = await page.evaluate(() => (window as unknown as { leveStats(): Promise<{ resources: { name: string }[] }> }).leveStats());
    expect(stats.resources.some((r) => r.name.includes('/engine/leve_engine.wasm'))).toBe(true);
    expect(stats.resources.some((r) => r.name.includes('/res/fonts/mscore/MScore.otf'))).toBe(true);

    // Zoom redraws with more pixels; it doesn't stretch the old picture.
    const first = page.locator('canvas.page[data-index="0"]');
    const before = await first.evaluate((c: HTMLCanvasElement) => c.width);
    await page.getByRole('button', { name: 'Ampliar' }).click();
    await expect(page.locator('#zoom-level')).toHaveValue('150%');
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(before * 1.4);
    const box = await first.boundingBox();
    expect(Math.abs(box!.width - (await first.evaluate((c: HTMLCanvasElement) => c.width)) / (await page.evaluate(() => devicePixelRatio)))).toBeLessThan(2);

    // The keyboard (Ctrl+−) and the percentage box zoom too.
    await page.locator('#score').focus();
    await page.keyboard.press('Control+-');
    await expect(page.locator('#zoom-level')).toHaveValue('100%');
    await page.locator('#zoom-level').fill('50');
    await page.locator('#zoom-level').press('Enter');
    await expect(page.locator('#zoom-level')).toHaveValue('50%');
    await expect.poll(() => first.evaluate((c: HTMLCanvasElement) => c.width)).toBeLessThan(before * 0.6);
  });

  test('opens a file dropped on the page', async ({ page }) => {
    await start(page);
    const bytes = [...readFileSync(TRIUMPH)];
    await page.evaluate((data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(data)], 'triumph.mscz'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, bytes);
    await expectTriumph(page);
  });

  test('opens a MusicXML file with MuseScore\'s importer, and says which formats do not open yet', async ({ page }) => {
    await start(page);
    expect(await page.locator('#file').getAttribute('accept')).toContain('.musicxml');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Abrir outra…' }).click();
    await (await chooser).setFiles(MUSICXML);
    // The engine's page count for this file (node tools/leve/render.mjs), with its page and system breaks.
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES), { timeout: 60_000 });
    await expect(page.getByRole('img', { name: `Página 1 de ${MUSICXML_PAGES}` })).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });
    expect(await inkOf(page, 0)).toBeGreaterThan(0.01);

    // A format MuseScore opens and the engine does not yet: the page says so, by name.
    const bytes = [...readFileSync('tests/fixtures/open-formats/human_tempo.mid')];
    await page.evaluate((data) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(data)], 'human_tempo.mid'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    }, bytes);
    await expect(page.locator('#toast')).toHaveText('Ainda não é possível abrir human_tempo.mid: o Notavia ainda não abre arquivos MIDI.');
    await expect(page.locator('#score')).toHaveAttribute('data-pages', String(MUSICXML_PAGES));
  });

  test('Home keeps the recent scores in the browser, and opens one again with a click', async ({ page }) => {
    await start(page);
    // Ctrl+O, MuseScore's shortcut, opens the file picker.
    const chooser = page.waitForEvent('filechooser');
    await expect(page.getByText('Nenhuma partitura recente ainda.')).toBeVisible();
    await page.keyboard.press('Control+o');
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);
    await page.getByRole('button', { name: 'Notavia: início' }).click();
    const row = page.locator('#recent tbody tr');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('3 páginas');
    // The picture of page 1 is made from the page drawn.
    await expect(row.locator('img.thumb')).toHaveCount(1, { timeout: 10_000 });

    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
    await expect(page.locator('#recent tbody tr')).toHaveCount(1);
    await page.getByRole('button', { name: 'triumph', exact: true }).click();
    await expectTriumph(page);
    await expect(page.getByRole('tab', { name: 'triumph' })).toHaveAttribute('aria-selected', 'true');

    // File > Open recent lists it too.
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await page.getByRole('menuitem', { name: 'Abrir recentes' }).click();
    await expect(page.getByRole('menuitem', { name: 'triumph.mscz' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('two scores in tabs: switch, and close one', async ({ page }) => {
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    await page.locator('#file').setInputFiles(SECOND);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#score')).not.toHaveAttribute('data-pages', '3');
    await expect(page.locator('canvas.page[data-index="0"]')).toHaveAttribute('data-drawn', /.+/, { timeout: 60_000 });

    // Back to the first: the engine opens it again and draws the same pages.
    await page.getByRole('tab', { name: 'triumph' }).click();
    await expect(page.getByRole('tab', { name: 'triumph' })).toHaveAttribute('aria-selected', 'true');
    await expectTriumph(page);

    // The keyboard moves between tabs (arrows) and opens one (Enter).
    await page.getByRole('tab', { name: 'triumph' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'repeats' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'repeats' })).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('button', { name: 'Fechar repeats' }).click();
    await expect(tabs).toHaveCount(1);
    await expectTriumph(page);
    await page.getByRole('button', { name: 'Fechar triumph' }).click();
    await expect(tabs).toHaveCount(0);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'home');
  });

  test('a menu opened with the keyboard: Alt, arrows, Enter and Esc', async ({ page }) => {
    await start(page);
    // Listening early: Playwright catches the file picker only once its listener has reached the browser.
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Alt');
    const file = page.getByRole('menuitem', { name: 'Arquivo' });
    await expect(file).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Editar' });
    await expect(menu).toBeVisible();
    // What does not exist yet is in its place, switched off, and says so.
    const undo = menu.getByRole('menuitem', { name: 'Desfazer' });
    await expect(undo).toBeFocused();
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await expect(undo).toHaveAttribute('aria-description', 'Ainda não disponível');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();

    // File > Open… runs from the keyboard: down to it, Enter, and the file picker opens.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menu', { name: 'Arquivo' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Abrir...' })).toBeFocused();
    await page.keyboard.press('Enter');
    await (await chooser).setFiles(TRIUMPH);
    await expectTriumph(page);

    // A submenu: View > Toolbars, with Right, and an item that works (the status bar goes away and comes back).
    await page.keyboard.press('Alt');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem', { name: 'Barra de ferramentas' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const statusBar = page.getByRole('menuitemcheckbox', { name: 'Barra de status' });
    await expect(statusBar).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(statusBar).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('footer.stat')).toBeHidden();
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('touch on a tablet: the rail opens a panel over the score, the Menu button opens the menus', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'pt-BR' });
    const page = await context.newPage();
    await start(page);
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expectTriumph(page);
    // At a tablet's width a page opens at the width of the screen, not at 100%.
    expect(parseInt(await page.locator('#zoom-level').inputValue())).toBeLessThan(100);

    const palettes = page.locator('#rail').getByRole('button', { name: 'Paletas' });
    await palettes.tap();
    await expect(page.getByRole('complementary', { name: 'Paletas' })).toBeVisible();
    await expect(palettes).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: 'Fechar o painel' }).tap();
    await expect(page.locator('#panel')).toBeHidden();

    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    await page.getByRole('menuitem', { name: 'Visualizar' }).tap();
    await page.getByRole('menuitemcheckbox', { name: 'Propriedades' }).tap();
    await expect(page.getByRole('complementary', { name: 'Propriedades' })).toBeVisible();

    // Play is in its place, switched off, and says so when touched.
    const play = page.getByRole('button', { name: 'Tocar' });
    await expect(play).toHaveAttribute('aria-disabled', 'true');
    // (force: Playwright does not tap what is aria-disabled.)
    await play.tap({ force: true });
    await expect(page.locator('#toast')).toHaveText('Tocar: ainda não disponível');
    await context.close();
  });
});
