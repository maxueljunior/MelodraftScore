// "What do you want to do?" (item L48 of docs/LEVE.md; leve/src/ask/): the search in the built page, on a computer, a tablet and
// a phone: what it shows, the buttons that use a function or lead to it in the menus, the dictionary alone when the small
// model does not come, and that nothing typed leaves the page.
import { existsSync } from 'node:fs';
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import german from '../../leve/src/ask/askData.de';
import spanish from '../../leve/src/ask/askData.es';
import french from '../../leve/src/ask/askData.fr';
import japanese from '../../leve/src/ask/askData.ja';
import chinese from '../../leve/src/ask/askData.zh';
import { ASK_TEXTS } from '../../leve/src/ask/askTexts';
import { NUMBER_TEXTS } from '../../leve/src/numberTexts';
import { movementsScore } from '../movementsScore.mjs';
import { test } from './leveCsp';

const TRIUMPH = 'tests/fixtures/canvas/triumph.mscz';
const T = ASK_TEXTS.pt;

test.describe('light version, the search "What do you want to do?"', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let url = '';
  let browser: Browser;

  // (Playwright's own browser: leveCsp.ts looks at its pages for what the published policy blocks)
  test.beforeAll(async ({ browser: own }) => {
    browser = own;
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4177, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0];
  });
  test.afterAll(async () => {
    await app?.close();
  });

  async function start(options: BrowserContextOptions, score = false, before?: (page: Page) => Promise<unknown>): Promise<{ page: Page; asked: string[]; errors: string[] }> {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1600, height: 1000 }, ...options });
    const page = await context.newPage();
    const asked: string[] = [];
    const errors: string[] = [];
    page.on('request', (request) => asked.push(`${request.url()} ${request.postData() ?? ''}`));
    page.on('pageerror', (error) => errors.push(String(error)));
    await before?.(page);
    await page.goto(url);
    if (score) {
      await page.locator('#file').setInputFiles(TRIUMPH);
      await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
      await expect(page.locator('#play')).toBeEnabled();
    }
    return { page, asked, errors };
  }
  const open = async (page: Page, foot: string | RegExp = T.modelReady) => {
    await page.locator('#ask-open').click();
    await expect(page.locator('.ask-foot')).toContainText(foot, { timeout: 60_000 });
  };
  const name = (page: Page) => page.locator('#want-dlg .ask-name');

  test('on a computer: the function in the person\'s words, used from there, or shown in the menu', async () => {
    const { page, asked, errors } = await start({}, true);
    await open(page);
    await page.locator('#ask-text').fill('tá alto demais pra eu cantar');
    await expect(name(page)).toHaveText('Transpor');
    await expect(page.locator('.ask-path li')).toHaveText(['Ferramentas', 'Transpor…']);
    await page.getByRole('button', { name: T.showInMenu }).click();
    await expect(page.locator('#want-dlg')).toBeHidden();
    await expect(page.locator('.mi.way')).toHaveText(/^Transpor/);
    await expect(page.locator('.mi.way')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pop[role="menu"]')).toHaveCount(0);
    // the submenus on the way open too
    await open(page);
    await page.locator('#ask-text').fill('quinta acima');
    await expect(name(page)).toHaveText('Quinta acima');
    await page.getByRole('button', { name: T.showInMenu }).click();
    await expect(page.locator('.mi.way')).toHaveText([/^Intervalos/, /^Quinta acima/]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    // a panel that is not in the menus: the palette opened in it
    await open(page);
    await page.locator('#ask-text').fill('clave');
    await expect(name(page)).toHaveText('Claves');
    await page.getByRole('button', { name: T.openPalette }).click();
    await expect(page.locator('.pal-pal.pal-open').filter({ hasText: 'Claves' })).toBeVisible();
    // used from there
    await open(page);
    await page.locator('#ask-text').fill('cada músico com a sua folha');
    await expect(name(page)).toHaveText('Partes');
    await page.getByRole('button', { name: T.useNow }).click();
    await expect(page.locator('dialog[open]')).not.toHaveId('want-dlg');
    await expect(page.locator('dialog[open]')).toBeVisible();
    // what was typed is in no request, and every request is the app's own
    expect(asked.filter((line) => /cantar|musico|m%C3%BAsico|clave/i.test(decodeURIComponent(line)))).toEqual([]);
    expect(asked.filter((line) => !line.startsWith(url) && !line.startsWith('blob:') && !line.startsWith('data:'))).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the fermata: in Breaths & pauses, not in Articulations, with the way to a palette that is not in the panel yet', async () => {
    const { page, errors } = await start({}, true);
    await open(page);
    await page.locator('#ask-text').fill('fermata');
    await expect(name(page)).toHaveText('Fermata');
    await expect(page.locator('.ask-path li')).toHaveText(['Paletas', 'Adicionar paletas', 'Respirações e pausas', 'Fermata']);
    await page.getByRole('button', { name: T.openPalette }).click();
    await expect(page.locator('.pal-found')).toHaveText(['Respirações e pausas']);
    await expect(page.locator('.pal-pal.pal-open [title^="Fermata"], .pal-pal.pal-open [aria-label^="Fermata"]').first()).toBeAttached();
    // once it is in the panel, the way to it is shorter
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Adicionar paletas' }).click();
    await page.getByRole('button', { name: /Respirações e pausas/ }).first().click();
    await page.keyboard.press('Escape');
    await open(page);
    await page.locator('#ask-text').fill('fermata');
    await expect(page.locator('.ask-path li')).toHaveText(['Paletas', 'Respirações e pausas', 'Fermata']);
    await page.getByRole('button', { name: T.openPalette }).click();
    await expect(page.locator('.pal-pal.pal-open').filter({ hasText: 'Respirações e pausas' })).toBeVisible();
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the measures counted by movement: put in Format by the page, shown there and used from the search, on a computer and on a phone (item L78)', async () => {
    for (const [width, height] of [[1600, 1000], [820, 1180], [390, 844], [844, 390]]) {
      const touch = width < 1000;
      const { page, errors } = await start({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
      await page.locator('#file').setInputFiles({ name: 'sonata.musicxml', mimeType: 'application/xml', buffer: Buffer.from(movementsScore()) });
      await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
      const find = async () => {
        await open(page);
        await page.locator('#ask-text').fill('recomeçar a numeração em cada movimento');
        await expect(name(page)).toHaveText('Numerar os compassos por movimento');
      };
      await find();
      await page.getByRole('button', { name: T.showInMenu }).click();
      const item = page.locator('.mi.way:visible').filter({ hasText: 'Numerar os compassos por movimento' });
      // (without room beside the menu, the mark leads through it)
      await expect(page.locator('.mi.way:visible').first()).toBeVisible();
      if (!(await item.count())) await page.locator('.mi.way:visible').last().click();
      await expect(item).toHaveText(/^Numerar os compassos por movimento/);
      await expect(item).toBeInViewport();
      await expect(item).toHaveAttribute('aria-checked', 'false');
      if (process.env.L78_SHOTS) await page.screenshot({ path: `${process.env.L78_SHOTS}/menu-${width}x${height}.png` });
      await item.click();
      await expect(page.locator('#toast')).toHaveText(NUMBER_TEXTS.pt.eachNow);
      // on already, "Use now" keeps it on
      await find();
      await page.getByRole('button', { name: T.useNow }).click();
      await expect(page.locator('#toast')).toHaveText(NUMBER_TEXTS.pt.eachNow);
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test('says what the app does not do and what it did not understand, and the subjects lead to a function', async () => {
    const { page, errors } = await start({});
    await open(page);
    await expect(page.locator('#want-dlg')).toContainText(T.beginHint);
    await page.locator('#ask-text').fill('faz uma música pra mim');
    await expect(page.locator('#want-dlg h2')).toHaveText(T.cannot);
    // (not a search of the internet: with no function for it, or only the nearest ones, it says so)
    await page.locator('#ask-text').fill('história da bossa nova');
    await expect(page.locator('#want-dlg h2')).toHaveText(T.near);
    await expect(page.locator('#want-dlg')).toContainText(T.nearHint);
    await page.locator('#ask-text').fill('que horas são');
    await expect(page.locator('#want-dlg h2')).toHaveText(T.unknown);
    await page.getByRole('button', { name: T.themes.som }).click();
    await page.locator('.ask-op').filter({ hasText: /^\s*Mixer/ }).click();
    await expect(name(page)).toHaveText('Mixer');
    // (no score open: it says what is missing, and has no button that would do nothing)
    await expect(page.locator('.ask-note')).toHaveText(T.needScore);
    await expect(page.getByRole('button', { name: T.useNow })).toHaveCount(0);
    await page.getByRole('button', { name: T.backThemes }).click();
    await expect(page.locator('#want-dlg h2')).toHaveText(T.themes.som);
    await page.keyboard.press('Escape');
    await expect(page.locator('#want-dlg')).toBeHidden();
    await expect(page.locator('#ask-open')).toBeFocused();
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('without the small model the dictionary answers, and the foot says so; opened again, the AI comes', async () => {
    const { page } = await start({}, false, (p) => p.route('**/ask-small-*.bin', (route) => route.abort()));
    await page.locator('#ask-open').click();
    await expect(page.locator('.ask-foot')).toContainText(T.modelComingMore);
    await page.locator('#ask-text').fill('digitaçao');
    await expect(name(page)).toHaveText('Digitação');
    await expect(page.locator('.ask-foot')).not.toContainText(T.modelReady);
    await page.unrouteAll();
    await expect(page.locator('.ask-foot')).toContainText(T.modelReady, { timeout: 60_000 });
    await page.context().close();
  });

  test('the AI comes ahead, before the search is opened, on a computer; not on a phone that does not say it is on Wi-Fi', async () => {
    for (const [touch, comes] of [[false, true], [true, false]]) {
      const context = await browser.newContext({ locale: 'pt-BR', hasTouch: touch, isMobile: touch });
      const page = await context.newPage();
      await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { effectiveType: '4g' } }));
      await page.clock.install();
      const asked: string[] = [];
      page.on('request', (request) => asked.push(request.url()));
      await page.goto(url);
      await expect(page.locator('#ask-open')).toBeVisible();
      expect(asked.filter((line) => line.includes('ask-small'))).toEqual([]);
      await page.clock.fastForward(21_000);
      if (comes) await expect.poll(() => asked.filter((line) => line.includes('ask-small')).length).toBe(1);
      else {
        await page.waitForTimeout(500);
        expect(asked.filter((line) => line.includes('ask-small'))).toEqual([]);
      }
      await context.close();
    }
  });

  test('opened before the AI came ahead, the search asks for its file, and nothing asks for it again', async () => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    await page.clock.install();
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await page.goto(url);
    await page.locator('#ask-open').click();
    await expect.poll(() => asked.filter((line) => line.includes('ask-small')).length).toBe(1);
    await page.clock.fastForward(21_000);
    await page.waitForTimeout(500);
    expect(asked.filter((line) => line.includes('ask-small')).length).toBe(1);
    await context.close();
  });

  for (const [width, height] of [[390, 844], [820, 1180], [844, 390]]) {
    test(`by touch, ${width}×${height}: the menus lead to the function, one after the other`, async () => {
      const { page, errors } = await start({ viewport: { width, height }, hasTouch: true, isMobile: true }, true);
      await page.locator('#ask-open').tap();
      await expect(page.locator('.ask-foot')).toContainText(T.modelReady, { timeout: 60_000 });
      await page.locator('#ask-text').fill('quinta acima');
      await expect(name(page)).toHaveText('Quinta acima');
      const box = (await page.locator('#want-dlg').boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await page.locator('.ask-answer').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      for (const button of await page.locator('#want-dlg button:visible').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await page.getByRole('button', { name: T.showInMenu }).tap();
      // with room beside the menu (a phone on its side) the submenus are open already; without, the marks lead through them
      const target = page.locator('.mi.way:visible').filter({ hasText: 'Quinta acima' });
      await expect(page.locator('.mi.way:visible').first()).toBeVisible();
      for (const step of ['Adicionar', 'Intervalos']) if (!(await target.count())) await page.locator('.mi.way:visible').filter({ hasText: step }).last().tap();
      await expect(target).toBeInViewport({ ratio: 0.9 });
      await expect(page.locator('.mi.way:visible').last()).toHaveText(/^Quinta acima/);
      expect(errors).toEqual([]);
      await page.context().close();
    });
  }

  test('on small screens the button says in words what it is for, and on a phone it opens for a moment in the top bar, not over the score', async () => {
    const touch = { hasTouch: true, isMobile: true };
    for (const [width, height, short] of [[320, 568, true], [360, 740, true], [390, 844, true], [820, 1180, false], [844, 390, false]] as const) {
      const { page } = await start({ ...touch, viewport: { width, height } });
      const button = page.locator('#ask-open');
      await expect(button).toHaveText(T.title, { useInnerText: true });
      await page.locator('#file').setInputFiles(TRIUMPH);
      await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
      await expect(button).toHaveText(short ? 'Como faço?' : T.title, { useInnerText: true });
      await expect(button).toHaveAccessibleName(/Como faço\?/);
      const words = button.locator(short ? '.ask-short' : '.ask-full');
      expect(await words.evaluate((el: HTMLElement) => el.scrollWidth - el.clientWidth), `${width}: cut`).toBeLessThanOrEqual(0);
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      const title = page.locator('.head .title-sel');
      if (short) expect((await title.boundingBox())!.width, `${width}: the score's name`).toBeGreaterThanOrEqual(60);
      expect(await page.locator('.head').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      await page.context().close();
    }
    // the first visits: the whole question, an example, and back; the score stays where it is; used once, it does not come again
    const { page, errors } = await start({ ...touch, viewport: { width: 390, height: 844 } }, false, (p) => p.addInitScript(() => localStorage.setItem('leve.askHintTest', '1')));
    const button = page.locator('#ask-open');
    const hint = page.locator('.head[data-ask-hint]');
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(hint).toBeVisible({ timeout: 15_000 });
    const desk = await page.locator('#score').boundingBox();
    await expect(button).toHaveText(T.title, { useInnerText: true });
    await expect(button).toHaveText('Ex.: mudar o tom', { useInnerText: true });
    await expect(hint).toHaveCount(0);
    await expect(button).toHaveText('Como faço?', { useInnerText: true });
    expect(await page.locator('#score').boundingBox()).toEqual(desk);
    await button.tap();
    await expect(page.locator('#want-dlg')).toBeVisible();
    await page.reload();
    await page.locator('#file').setInputFiles(TRIUMPH);
    await expect(page.locator('#play')).toBeEnabled();
    await page.waitForTimeout(2500);
    await expect(hint).toHaveCount(0);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('in English too', async () => {
    const { page } = await start({ locale: 'en-US' });
    await open(page, ASK_TEXTS.en.modelReady);
    await page.locator('#ask-text').fill('the piano is louder than the voice');
    await expect(name(page)).toHaveText('Mixer');
    await page.context().close();
  });

  // [the app's language, a locale of it, what is typed and what the app shows for it]
  const OWN = [
    {
      lang: 'es', locale: 'es-MX', S: spanish.texts, short: '¿Cómo hago?',
      high: ['está muy alto para mi voz', 'Transportar', ['Herramientas', 'Transportar…']],
      fermata: ['calderón', ['Paletas', 'Agregar paletas', 'Respiraciones y pausas', 'Calderón']],
      song: 'hazme una canción', time: 'qué hora es', parts: ['cada músico con su hoja', 'Partes'],
      fifth: ['Añadir', 'Intervalos', 'Quinta ascendente'],
    },
    {
      lang: 'fr', locale: 'fr-CA', S: french.texts, short: 'Comment faire ?',
      high: ['c’est trop haut pour ma voix', 'Transposer', ['Outils', 'Transposer…']],
      fermata: ['point d’orgue', ['Palettes', 'Ajouter des palettes', 'Respirations et pauses', "Point d'orgue"]],
      song: 'fais-moi une chanson', time: 'quelle heure est-il', parts: ['chaque musicien avec sa feuille', 'Parties'],
      fifth: ['Ajouter', 'Intervalles', 'Quinte au-dessus'],
    },
    {
      lang: 'de', locale: 'de-AT', S: german.texts, short: 'Wie geht das?',
      high: ['das ist zu hoch für meine Stimme', 'Transponieren', ['Werkzeuge', 'Transponieren…']],
      fermata: ['Fermate', ['Paletten', 'Paletten hinzufügen', 'Fermaten, Atemzeichen & Zäsuren', 'Fermate']],
      song: 'schreib mir ein Lied', time: 'wie spät ist es', parts: ['jeder Musiker mit seinem Blatt', 'Auszüge'],
      fifth: ['Hinzufügen', 'Intervalle', 'Quinte darüber'],
    },
    {
      lang: 'ja', locale: 'ja-JP', S: japanese.texts, short: '使い方は？',
      high: ['私の声には高すぎる', '移調', ['ツール', '移調…']],
      fermata: ['フェルマータ', ['パレット', 'パレットを追加', 'ブレスと休止', 'フェルマータ']],
      song: '私のために曲を作って', time: '今何時', parts: ['奏者ごとに自分の楽譜', 'パート'],
      fifth: ['追加', '音程', '5度上'],
    },
    {
      lang: 'zh', locale: 'zh-TW', S: chinese.texts, short: '怎么做？',
      high: ['这个调对我来说太高了', '移调', ['工具', '移调…']],
      fermata: ['延长记号', ['符号面板', '添加面板', '呼吸与停顿', '延音记号']],
      song: '帮我写一首歌', time: '现在几点了', parts: ['每个乐手一份自己的谱子', '分谱'],
      fifth: ['添加', '音程', '上方 五度'],
    },
  ] as const;
  for (const { lang, locale, S, short, high, fermata, song, time, parts, fifth } of OWN) {
    test(`in another language, ${lang}: its own small model, the names the app shows, the menus and the buttons`, async () => {
      const { page, asked, errors } = await start({ locale }, true);
      await expect(page.locator('#ask-open')).toHaveText(S.title, { useInnerText: true });
      await open(page, S.modelReady);
      // (only its model comes, not the one of another language)
      expect(asked.filter((line) => /ask-small/.test(line)).map((line) => line.includes(`ask-small-${lang}`))).toEqual([true]);
      await page.locator('#ask-text').fill(high[0]);
      await expect(name(page)).toHaveText(high[1]);
      await expect(page.locator('.ask-path li')).toHaveText([...high[2]]);
      await page.getByRole('button', { name: S.showInMenu }).click();
      await expect(page.locator('.mi.way')).toHaveText(new RegExp(`^${high[1]}`));
      await page.keyboard.press('Escape');
      await open(page, S.modelReady);
      await page.locator('#ask-text').fill(fermata[0]);
      await expect(page.locator('.ask-path li')).toHaveText([...fermata[1]]);
      await page.getByRole('button', { name: S.openPalette }).click();
      await expect(page.locator('.pal-found')).toHaveText([fermata[1][2]]);
      await page.keyboard.press('Escape');
      await open(page, S.modelReady);
      await page.locator('#ask-text').fill(song);
      await expect(page.locator('#want-dlg h2')).toHaveText(S.cannot);
      await page.locator('#ask-text').fill(time);
      await expect(page.locator('#want-dlg h2')).toHaveText(S.unknown);
      await page.locator('#ask-text').fill(parts[0]);
      await expect(name(page)).toHaveText(parts[1]);
      await page.getByRole('button', { name: S.useNow }).click();
      await expect(page.locator('dialog[open]')).not.toHaveId('want-dlg');
      const typed: string[] = [high[0], fermata[0], parts[0], song, time];
      expect(asked.filter((line) => typed.some((text) => decodeURIComponent(line).includes(text)))).toEqual([]);
      expect(errors).toEqual([]);
      await page.context().close();
    });

    for (const [width, height] of [[360, 740], [390, 844], [820, 1180], [844, 390]]) {
      test(`in another language by touch, ${lang}, ${width}×${height}: its button, and the menus lead to the function`, async () => {
        const { page, errors } = await start({ locale, viewport: { width, height }, hasTouch: true, isMobile: true }, true);
        const button = page.locator('#ask-open');
        const words = button.locator(width < 600 ? '.ask-short' : '.ask-full');
        await expect(words).toHaveText(width < 600 ? short : S.title);
        expect(await words.evaluate((el: HTMLElement) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect(await page.locator('.head').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        if (width < 600) expect((await page.locator('.head .title-sel').boundingBox())!.width).toBeGreaterThanOrEqual(60);
        await button.tap();
        await expect(page.locator('.ask-foot')).toContainText(S.modelReady, { timeout: 60_000 });
        await page.locator('#ask-text').fill(fifth[2].toLowerCase());
        await expect(name(page)).toHaveText(fifth[2]);
        expect(await page.locator('.ask-answer').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        for (const each of await page.locator('#want-dlg button:visible').all()) expect((await each.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
        await page.getByRole('button', { name: S.showInMenu }).tap();
        const target = page.locator('.mi.way:visible').filter({ hasText: fifth[2] });
        await expect(page.locator('.mi.way:visible').first()).toBeVisible();
        for (const step of fifth.slice(0, 2)) if (!(await target.count())) await page.locator('.mi.way:visible').filter({ hasText: step }).last().tap();
        await expect(target).toBeInViewport({ ratio: 0.9 });
        expect(errors).toEqual([]);
        await page.context().close();
      });
    }
  }
});
