// Item L84c of docs/LEVE.md: scores opened from and saved in Google Drive and OneDrive (leve/src/cloud.ts), with the two
// services of leveCloudFake.ts at their real addresses: the seven things agreed with the user (docs/LEVE-REGISTRO.md, "Google
// Drive e OneDrive: o que foi pedido"), and that no work is lost when something fails.
// With CLOUD_SHOTS=<folder>, it keeps the captures of the screens (computer, tablet and phone).
import { existsSync, readFileSync } from 'node:fs';
import { chromium, expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { test } from './leveCsp';
import { answer, FakeCloud, IDS, type Service } from './leveCloudFake';
import { STAGE_TEXTS } from '../../leve/src/saveStageTexts';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const SHOTS = process.env.CLOUD_SHOTS;
const SCORE = 'tests/fixtures/playback/repeats.mscz';
const NAME: Record<Service, string> = { google: 'Google Drive', microsoft: 'OneDrive' };
const GO: Record<Service, string> = { google: 'Continuar no Google', microsoft: 'Continuar na Microsoft' };
/** An app without the two services (item L84d turned them on for everybody) */
const NONE = { google: { client: '', key: '', project: '' }, microsoft: { client: '' } };
const THEIRS = /google|gstatic|microsoft|1drv|onedrive|sharepoint|live\.com/;

test.describe('light version, Google Drive and OneDrive', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer;
  let browser: Browser;
  let url = '';
  const errors: string[] = [];
  const contexts: BrowserContext[] = [];
  test.beforeAll(async () => {
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4191, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0]!;
    browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  });
  test.afterAll(async () => {
    await browser?.close();
    await app?.close();
  });
  test.afterEach(async () => {
    for (const context of contexts.splice(0)) await context.close();
    expect(errors.splice(0)).toEqual([]);
  });

  async function newContext(clouds: FakeCloud[], ids: object | null = IDS, options: BrowserContextOptions = {}): Promise<BrowserContext> {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1600, height: 900 }, ...options });
    contexts.push(context);
    context.setDefaultTimeout(20_000);
    await context.addInitScript((given) => {
      if (given) Object.assign(window, { leveCloudIds: given });
      Object.assign(window, { showSaveFilePicker: undefined, showDirectoryPicker: undefined });
    }, ids);
    for (const cloud of clouds) await cloud.serve(context);
    return context;
  }
  async function start(context: BrowserContext): Promise<Page> {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await ready(page);
    return page;
  }
  const ready = (page: Page) => expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
  const shown = (page: Page) => expect(page.locator('#score')).toHaveAttribute('data-state', 'shown', { timeout: 60_000 });
  async function openScore(page: Page, file = SCORE): Promise<void> {
    await page.locator('#file').setInputFiles(file);
    await shown(page);
  }
  const tab = (page: Page) => page.locator('.tablist [role="tab"][aria-selected="true"]');
  const idle = (page: Page) => page.evaluate(() => (window as unknown as { leveIdle(): Promise<void> }).leveIdle());
  async function edit(page: Page, key = 'ArrowUp'): Promise<void> {
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press(key);
    await idle(page);
    await expect(tab(page)).toHaveText(/^\*/);
  }
  const copies = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('notavia-leve-autosave', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('copies', { keyPath: 'id' });
          open.onsuccess = () => {
            const count = open.result.transaction('copies').objectStore('copies').count();
            count.onsuccess = () => {
              open.result.close();
              resolve(count.result);
            };
          };
        }),
    );
  const split = (page: Page) => page.locator('.save-split .btn').first();
  const dialog = (page: Page) => page.locator('dialog[open]');
  const press = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true }).click();
  async function chooseIn(page: Page, service: Service): Promise<void> {
    await page.locator('.save-more').click();
    await page.getByRole('menuitem', { name: `No ${NAME[service]}` }).click();
  }
  /** The first save there, from a score with changes to the file in the service */
  async function saved(page: Page, service: Service): Promise<void> {
    await chooseIn(page, service);
    await answer(page, 'allow', () => press(page, GO[service]));
    await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${NAME[service]}`, { timeout: 30_000 });
    await expect(tab(page)).not.toHaveText(/^\*/);
  }
  const leaveOf = (page: Page, service: Service) => page.evaluate((name) => sessionStorage.getItem(`leve.cloudLeave.${name}`), service);
  /** What the browser keeps for longer than the tab: localStorage, the cookies, the address and the two databases */
  const everywhere = (page: Page) =>
    page.evaluate(async () => {
      const all: unknown[] = [{ ...localStorage }, document.cookie, location.href];
      for (const { name } of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const open = indexedDB.open(name!);
          open.onsuccess = () => resolve(open.result);
        });
        for (const store of db.objectStoreNames) {
          all.push(
            await new Promise((resolve) => {
              const got = db.transaction(store).objectStore(store).getAll();
              got.onsuccess = () => resolve(got.result);
            }),
          );
        }
        db.close();
      }
      return JSON.stringify(all);
    });
  /** How many of the service's windows opened from now on */
  function windows(page: Page): () => number {
    let opened = 0;
    page.on('popup', () => (opened += 1));
    return () => opened;
  }
  /** What the page must still be after a save that failed */
  async function nothingLost(page: Page): Promise<void> {
    await expect(tab(page)).toHaveText(/^\*/);
    await expect.poll(() => copies(page)).toBe(1);
    await expect(page.locator('#toast')).not.toHaveText(/^Salva no/);
  }

  for (const service of ['google', 'microsoft'] as const) {
    const there = NAME[service];

    test(`${service}: the first save explains, asks for leave in the click and saves; Save again writes the same file`, async () => {
      const cloud = new FakeCloud(service);
      const context = await newContext([cloud]);
      const asked: string[] = [];
      context.on('request', (request) => {
        if (THEIRS.test(new URL(request.url()).hostname)) asked.push(request.url());
      });
      const page = await start(context);
      await openScore(page);
      await edit(page);
      await page.locator('.save-more').click();
      await expect(page.locator('.place-head')).toBeVisible();
      // Nothing of Google's or Microsoft's before the service is chosen
      expect(asked).toEqual([]);
      await page.getByRole('menuitem', { name: `No ${there}` }).click();
      await expect(dialog(page)).toContainText('Fica na sua conta');
      await expect(dialog(page)).toContainText('Só salva quando você clica em Salvar');
      await answer(page, 'allow', () => press(page, GO[service]));
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}, na pasta Melodraft.`);
      await expect(tab(page)).toHaveText('repeats');
      expect(cloud.scores.map(({ name }) => name)).toEqual(['repeats.mscz']);
      expect(cloud.scores[0].bytes.subarray(0, 2).toString()).toBe('PK');
      await expect.poll(() => copies(page)).toBe(0);

      const before = cloud.scores[0].bytes;
      await edit(page);
      await expect(split(page)).toHaveAttribute('aria-label', `Salvar no ${there}`);
      await page.keyboard.press('Control+s');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores).toHaveLength(1);
      expect(cloud.scores[0].rev).toBe(2);
      expect(cloud.scores[0].bytes.equals(before)).toBe(false);
      await expect(dialog(page)).toHaveCount(0);
      // The leave is in this tab alone: nowhere that another tab, or the next person, could find it
      expect(await leaveOf(page, service)).toContain(cloud.token);
      const kept = await everywhere(page);
      expect(kept).toContain('repeats');
      expect(kept).not.toContain(cloud.token);
      expect(await page.evaluate(() => localStorage.getItem('leve.cloud'))).toBe(service);

      // Home says where it lives, and opens it again with Save going there
      await page.keyboard.press('Control+Alt+w');
      await expect(page.locator('#recent .where')).toHaveText(there);
      await page.locator('#recent .rec-name').first().click();
      await shown(page);
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      await edit(page);
      await split(page).click();
      await expect.poll(() => cloud.scores[0].rev).toBe(3);
    });

    test(`${service}: loading the page again keeps the leave and the score, in this tab alone; turning it off ends both`, async () => {
      const cloud = new FakeCloud(service);
      const context = await newContext([cloud]);
      const page = await start(context);
      await openScore(page);
      await edit(page);
      await saved(page, service);
      const opened = windows(page);

      // Saved, and loaded again: the score comes back by itself, and Save goes to the same file
      await page.reload();
      await shown(page);
      await expect(tab(page)).toHaveText('repeats');
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      await edit(page);
      await page.keyboard.press('Control+s');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores.map(({ rev }) => rev)).toEqual([2]);

      // With changes not saved: the automatic copy, as before, and Save there
      await edit(page);
      await page.evaluate(() => (window as unknown as { leveAutosaveNow(): Promise<void> }).leveAutosaveNow());
      await expect.poll(() => copies(page)).toBe(1);
      page.on('dialog', (one) => void one.accept());
      await page.reload();
      await press(page, 'Sim');
      await shown(page);
      await expect(split(page)).toHaveAttribute('aria-label', `Salvar no ${there}`);
      await page.keyboard.press('Control+s');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores.map(({ rev }) => rev)).toEqual([3]);

      // Changed there meanwhile: what comes back is the newer one
      cloud.change(cloud.scores[0], readFileSync(SCORE));
      await page.reload();
      await shown(page);
      await edit(page);
      await page.keyboard.press('Control+s');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores.map(({ rev }) => rev)).toEqual([5]);

      // Left at Home: it opens in Home, and the list comes without a window
      await page.locator('.tool [data-area-go="home"]').click();
      await page.reload();
      await ready(page);
      await page.locator('.from').getByRole('tab', { name: there }).click();
      await expect(page.locator('.from-list .rec-name')).toHaveText(['repeats']);
      await expect(page.locator('.tablist .tab')).toHaveCount(0);
      expect(opened()).toBe(0);

      // Another tab has nothing of it, and asks in the click
      const other = await start(context);
      expect(await other.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('leve.cloud')))).toEqual([]);
      await answer(other, 'allow', () => other.locator('.from').getByRole('tab', { name: there }).click());
      await expect(other.locator('.from-list .rec-name')).toHaveText(['repeats']);

      // Turned off in a page just loaded, which has not used the leave yet: gone here, given back, and gone in the other tab
      const token = (JSON.parse((await leaveOf(page, service))!) as { token: string }).token;
      await page.reload();
      await ready(page);
      await page.evaluate(() => (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-open-from-cloud'));
      await page.locator('.from-bar').getByRole('button', { name: 'Como funciona' }).click();
      await dialog(page).getByText('Como desligo?').click();
      await press(page, `Desligar o ${there}`);
      await expect(page.locator('.from-first')).toBeVisible();
      for (const one of [page, other]) await expect.poll(() => leaveOf(one, service)).toBeNull();
      if (service === 'google') await expect.poll(() => page.evaluate(() => (window as unknown as { __revoked?: string }).__revoked)).toBe(token);
      await answer(other, 'allow', async () => {
        await other.locator('.from').getByRole('tab', { name: 'Recentes' }).click();
        await other.locator('.from').getByRole('tab', { name: there }).click();
        await other.locator('.from-first').getByRole('button', { name: GO[service] }).click();
      });
      await expect(other.locator('.from-list .rec-name')).toHaveText(['repeats']);
    });

    test(`${service}: a leave kept that is over, refused, broken or of another registration is thrown away`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      const good = JSON.parse((await leaveOf(page, service))!) as object;
      const opened = windows(page);
      const over = { until: Date.now() - 1000, renewalUntil: Date.now() - 1000 };
      for (const text of [JSON.stringify({ ...good, ...over }), '{"client":', 'null', JSON.stringify({ ...good, client: 'another' })]) {
        await page.evaluate(([name, value]) => sessionStorage.setItem(`leve.cloudLeave.${name}`, value), [service, text]);
        await page.reload();
        await shown(page);
        await expect.poll(() => leaveOf(page, service), text).toBeNull();
      }
      expect(opened()).toBe(0);
      await edit(page);
      await answer(page, 'allow', () => split(page).click());
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      if (service === 'microsoft') {
        // The hour is over and the day is not: renewed without a window
        const now = JSON.parse((await leaveOf(page, service))!) as object;
        await page.evaluate((value) => sessionStorage.setItem('leve.cloudLeave.microsoft', value), JSON.stringify({ ...now, until: Date.now() - 1000 }));
        await page.reload();
        await shown(page);
        await edit(page);
        await split(page).click();
        await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
        expect(opened()).toBe(1);
      }
      // Refused by the service, the renewal too
      await page.reload();
      await shown(page);
      cloud.token = '';
      cloud.fail('token', 400);
      await edit(page);
      await answer(page, 'allow', () => split(page).click());
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(await leaveOf(page, service)).toContain(cloud.token);
      expect(cloud.scores).toHaveLength(1);
    });

    for (const [screen, options] of [
      ['a computer', { viewport: { width: 1600, height: 1000 } }],
      ['a tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }],
      ['a phone', { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }],
    ] as [string, BrowserContextOptions][]) {
      test(`${service}: Save as on ${screen} asks where, and the score lives there from then on`, async () => {
        const cloud = new FakeCloud(service);
        const otherName: Service = service === 'google' ? 'microsoft' : 'google';
        const other = new FakeCloud(otherName);
        const page = await start(await newContext([cloud, other], IDS, options));
        cloud.put('repeats.mscz', readFileSync(SCORE));
        const wide = screen === 'a computer';
        await page.locator('.from').getByRole('tab', { name: there }).click();
        await answer(page, 'allow', () => page.locator('.from-first').getByRole('button', { name: GO[service] }).click());
        await page.locator('.from-list .rec-name').first().click();
        await shown(page);
        const lives = (name: string | null) =>
          wide
            ? expect(split(page)).toHaveAttribute('aria-label', name ? `Salva no ${name}` : 'Salvar')
            : name
              ? expect(page.locator('.place-sub:visible')).toHaveText(name)
              : expect(page.locator('.place-sub:visible')).toHaveCount(0);
        const ask = async (home: Service = service, next: Service = otherName) => {
          if (wide) await page.keyboard.press('Control+Shift+s');
          else {
            await page.locator('#menu1').tap();
            await page.getByRole('menuitem', { name: /^Arquivo/ }).tap();
            await page.getByRole('menuitem').filter({ hasText: /^Salvar como/ }).tap();
          }
          await expect(dialog(page)).toContainText('Salvar como');
          await expect(dialog(page).locator('.cloud-places b')).toHaveText([`No ${NAME[home]}`, `No ${NAME[next]}`, 'Neste aparelho']);
          // (whole on the screen, with no scroll to reach a place)
          const box = (await dialog(page).boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
          expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
          expect(await dialog(page).locator('.dlg-body').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
        };
        const place = (name: string) => dialog(page).locator('.cloud-places button').filter({ hasText: name }).click();
        const name = dialog(page).getByRole('textbox', { name: 'Nome' });
        await lives(there);

        // Given up: nothing changes
        await ask();
        if (SHOTS) {
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/salvar-como-${service}-${screen.replace(' ', '-')}.png` });
        }
        await press(page, 'Cancelar');
        await ask();
        await page.keyboard.press('Escape');
        await expect(dialog(page)).toHaveCount(0);
        await lives(there);
        expect([cloud.scores.length, other.scores.length]).toEqual([1, 0]);

        // The same service: another file, and the one before as it was
        await ask();
        await expect(name).toHaveValue('repeats');
        await name.fill('Ensaio.mscz');
        await place(`No ${there}`);
        await expect(page.locator('#toast')).toHaveText(`Salva no ${there}: Ensaio. Agora, Salvar grava lá.`);
        await lives(there);
        await expect(page.locator(wide ? '.tablist [aria-selected="true"]' : '.title-name:visible').first()).toHaveText('Ensaio');
        expect(cloud.scores.map((file) => [file.name, file.rev])).toEqual([['repeats.mscz', 1], ['Ensaio.mscz', 1]]);

        // The one before, opened again from there, is itself, and not the one just saved
        await page.locator('#logo').click();
        await page.locator('.from').getByRole('tab', { name: 'Recentes' }).click();
        await page.locator('.from').getByRole('tab', { name: there }).click();
        await page.locator('.from-list .rec-name').filter({ hasText: 'repeats' }).click();
        await shown(page);
        await expect(page.locator('.tablist .tab:not(.part)')).toHaveCount(2);

        // The other service, with the first window refused and then given
        await ask();
        await place(`No ${NAME[otherName]}`);
        await answer(page, 'refuse', () => press(page, GO[otherName]));
        await expect(dialog(page)).toContainText('Faltou a permissão');
        await lives(there);
        await answer(page, 'allow', () => press(page, 'Tentar de novo'));
        await expect(page.locator('#toast')).toHaveText(`Salva no ${NAME[otherName]}: repeats. Agora, Salvar grava lá.`);
        await lives(NAME[otherName]);
        expect(other.scores.map((file) => [file.name, file.rev])).toEqual([['repeats.mscz', 1]]);
        await page.evaluate(() => (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-save'));
        await expect.poll(() => other.scores[0].rev).toBe(2);
        expect(cloud.scores.map(({ rev }) => rev)).toEqual([1, 1]);

        // This device: said, and Save no longer goes there
        await ask(otherName, service);
        await name.fill('Em casa');
        const [download] = await Promise.all([page.waitForEvent('download'), place('Neste aparelho')]);
        expect(download.suggestedFilename()).toBe('Em casa.mscz');
        await expect(page.locator('#toast')).toHaveText(`Salva neste aparelho: Em casa.mscz. Salvar não grava mais no ${NAME[otherName]}.`);
        await lives(null);
        await Promise.all([page.waitForEvent('download'), page.evaluate(() => (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-save'))]);
        expect(other.scores.map(({ rev }) => rev)).toEqual([2]);

        // And one that is not in the cloud is not asked
        await Promise.all([page.waitForEvent('download'), page.evaluate(() => (window as unknown as { leveCommand(code: string): boolean }).leveCommand('file-save-as'))]);
        await expect(dialog(page)).toHaveCount(0);
      });
    }

    test(`${service}: a copy or a Save as that fails there is done on this device, and never in the place before`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      await page.keyboard.press('Control+Shift+s');
      cloud.fail('list', 'cut');
      await dialog(page).locator('.cloud-places button').first().click();
      await expect(dialog(page)).toContainText('Sem internet');
      await Promise.all([page.waitForEvent('download'), press(page, 'Salvar neste aparelho')]);
      await expect(page.locator('#toast')).toHaveText(`Salva neste aparelho: repeats.mscz. Salvar não grava mais no ${there}.`);
      await expect(split(page)).toHaveAttribute('aria-label', 'Salvar');
      expect(cloud.scores.map(({ rev }) => rev)).toEqual([1]);
    });

    test(`${service}: a window blocked, refused or given up saves nothing and says so`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await page.evaluate(() => {
        const w = window as unknown as { __open: typeof open };
        w.__open = window.open;
        window.open = () => null;
      });
      await chooseIn(page, service);
      await press(page, GO[service]);
      await expect(dialog(page)).toContainText('O navegador bloqueou a janela');
      await expect(dialog(page)).toContainText(new URL(url).host);
      await nothingLost(page);
      await page.evaluate(() => (window.open = (window as unknown as { __open: typeof open }).__open));
      await answer(page, 'refuse', () => press(page, 'Abrir a janela'));
      await expect(dialog(page)).toContainText('Faltou a permissão');
      await nothingLost(page);
      if (service === 'google') {
        await answer(page, 'close', () => press(page, 'Tentar de novo'));
        await expect(dialog(page)).toContainText('Faltou a permissão');
      } else {
        // (Microsoft's window does not tell that it was closed: coming back here offers another)
        await answer(page, 'close', () => press(page, 'Tentar de novo'));
        await expect(page.locator('.cloud-wait')).toBeVisible();
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await answer(page, 'refuse', () => page.locator('.cloud-wait').getByRole('button', { name: 'Abrir a janela' }).click());
        await expect(dialog(page)).toContainText('Faltou a permissão');
      }
      await nothingLost(page);
      // And on the device instead: a download here, as any Save
      const [download] = await Promise.all([page.waitForEvent('download'), press(page, 'Salvar neste aparelho')]);
      expect(download.suggestedFilename()).toBe('repeats.mscz');
      expect(cloud.scores).toEqual([]);
    });

    test(`${service}: leave that ends in the middle of a save is renewed and the save goes on`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      await edit(page);
      cloud.token = '';
      if (service === 'google') await answer(page, 'allow', () => split(page).click());
      else await split(page).click();
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores).toHaveLength(1);
      expect(cloud.scores[0].rev).toBe(2);
      await expect(tab(page)).not.toHaveText(/^\*/);
    });

    test(`${service}: no internet, no room and an answer that got lost`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      const before = cloud.scores[0].bytes;
      await edit(page);
      cloud.fail('put', 'cut');
      await split(page).click();
      await expect(dialog(page)).toContainText('Sem internet');
      await nothingLost(page);
      expect(cloud.scores[0].bytes.equals(before)).toBe(true);
      cloud.fail('begin', 507);
      await press(page, 'Tentar de novo');
      await expect(dialog(page)).toContainText(`O seu ${there} está cheio`);
      await nothingLost(page);
      expect(cloud.scores[0].bytes.equals(before)).toBe(true);
      // It arrives, and the answer does not: the next Save knows it as its own, with no question
      cloud.fail('put', 'lost');
      await press(page, 'Tentar de novo');
      await expect(dialog(page)).toContainText('Sem internet');
      await nothingLost(page);
      expect(cloud.scores[0].rev).toBe(2);
      await press(page, 'Tentar de novo');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      expect(cloud.scores).toHaveLength(1);
      await expect(tab(page)).not.toHaveText(/^\*/);
      await expect.poll(() => copies(page)).toBe(0);
    });

    test(`${service}: a first save whose answer got lost makes one file, not two`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await chooseIn(page, service);
      cloud.fail('put', 'lost');
      await answer(page, 'allow', () => press(page, GO[service]));
      await expect(dialog(page)).toContainText('Sem internet');
      await nothingLost(page);
      await press(page, 'Tentar de novo');
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      expect(cloud.scores.map(({ name }) => name)).toEqual(['repeats.mscz']);
    });

    test(`${service}: changed there, or deleted there, asks first`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      const [file] = cloud.scores;
      const theirs = Buffer.concat([file.bytes, Buffer.from('theirs')]);
      cloud.change(file, theirs);
      await edit(page);
      await split(page).click();
      await expect(dialog(page)).toContainText('Há outra versão desta partitura');
      await expect(dialog(page).locator('.btn.primary')).toHaveText('Salvar uma cópia');
      await nothingLost(page);
      expect(file.bytes.equals(theirs)).toBe(true);
      await press(page, 'Salvar uma cópia');
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      expect(cloud.scores.map(({ name }) => name)).toEqual(['repeats.mscz', 'repeats 2.mscz']);
      expect(file.bytes.equals(theirs)).toBe(true);
      await expect(tab(page)).toHaveText('repeats 2');

      // Replace: over the version one was told about, and no other
      const copy = cloud.scores[1];
      cloud.change(copy, theirs);
      await edit(page);
      await split(page).click();
      await expect(dialog(page)).toContainText('Há outra versão');
      cloud.change(copy, theirs);
      await press(page, 'Substituir a de lá');
      await expect(dialog(page)).toContainText('Há outra versão');
      expect(copy.bytes.equals(theirs)).toBe(true);
      await press(page, 'Substituir a de lá');
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      expect(copy.bytes.equals(theirs)).toBe(false);

      copy.gone = true;
      await edit(page);
      await split(page).click();
      await expect(dialog(page)).toContainText(`Esta partitura não está mais no ${there}`);
      await nothingLost(page);
      await press(page, `Salvar de novo no ${there}`);
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
      expect(cloud.scores).toHaveLength(2);
    });

    test(`${service}: Save as pressed while a save is on its way waits for it, and then asks once`, async () => {
      const cloud = new FakeCloud(service);
      const page = await start(await newContext([cloud]));
      await openScore(page);
      await edit(page);
      await saved(page, service);
      await edit(page);
      let go = () => {};
      cloud.fail('put', () => new Promise<void>((resolve) => (go = resolve)));
      await page.keyboard.press('Control+s');
      await expect(split(page)).toHaveAttribute('aria-busy', 'true');
      await expect.poll(() => cloud.asked.filter((step) => step === 'put').length).toBe(2);
      await page.keyboard.press('Control+Shift+s');
      await page.keyboard.press('Control+Shift+s');
      await expect(dialog(page)).toHaveCount(0);
      go();
      await expect(dialog(page)).toContainText('Salvar como');
      await expect(dialog(page)).toHaveCount(1);
      expect(cloud.scores[0].rev).toBe(2);
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toHaveCount(0);
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);
    });

    test(`${service}: Save pressed twice, an edit on the way, and the page closed on the way`, async () => {
      const cloud = new FakeCloud(service);
      const context = await newContext([cloud]);
      const page = await start(context);
      await openScore(page);
      await edit(page);
      await saved(page, service);
      await edit(page);
      let go = () => {};
      cloud.fail('put', () => new Promise<void>((resolve) => (go = resolve)));
      const puts = () => cloud.asked.filter((step) => step === 'put').length;
      await split(page).dblclick();
      await expect.poll(puts).toBe(2);
      await expect(split(page)).toHaveAttribute('aria-busy', 'true');
      await page.keyboard.press('Control+s');
      // (changed while the save is on its way: that change is not saved yet)
      await page.locator('#score').focus();
      await page.keyboard.press('Control+ArrowUp');
      await idle(page);
      go();
      await expect(split(page)).toHaveAttribute('aria-busy', 'false');
      await expect(page.locator('#toast')).toHaveText(`Salva no ${there}.`);
      await expect(tab(page)).toHaveText(/^\*/);
      expect(puts()).toBe(2);
      expect(cloud.scores[0].rev).toBe(2);

      const before = cloud.scores[0].bytes;
      cloud.fail('put', () => new Promise<void>((resolve) => (go = resolve)));
      await split(page).click();
      await expect.poll(puts).toBe(3);
      const asks: string[] = [];
      page.on('dialog', (one) => {
        asks.push(one.type());
        void one.accept();
      });
      await page.close({ runBeforeUnload: true });
      await expect.poll(() => page.isClosed()).toBe(true);
      expect(asks).toEqual(['beforeunload']);
      expect(cloud.scores[0].bytes.equals(before)).toBe(true);
      // The automatic copy comes back at the next visit, and still lives there
      const again = await start(context);
      await again.locator('dialog[open]').getByRole('button', { name: 'Sim' }).click();
      await shown(again);
      await expect(split(again)).toHaveAttribute('aria-label', `Salvar no ${there}`);
      await answer(again, 'allow', () => split(again).click());
      await expect(split(again)).toHaveAttribute('aria-label', `Salva no ${there}`);
      expect(cloud.scores).toHaveLength(1);
    });

    test(`${service}: Home opens from there, and a newer version is the one opened`, async () => {
      const cloud = new FakeCloud(service);
      const bytes = readFileSync(SCORE);
      const old = cloud.put('Coral.mscz', bytes, new Date(Date.now() - 86_400_000));
      cloud.put('Valsa.musicxml', readFileSync('tests/fixtures/leve/cloud-waltz.musicxml'), new Date(Date.now() - 2 * 86_400_000));
      const page = await start(await newContext([cloud]));
      const leaf = page.locator('.from').getByRole('tab', { name: there });
      await leaf.click();
      await expect(page.locator('.from-first')).toContainText(`Abrir do ${there}`);
      await expect(page.locator('#recent')).toBeHidden();
      await answer(page, 'allow', () => page.locator('.from-first').getByRole('button', { name: GO[service] }).click());
      await expect(page.locator('.from-list .rec-name')).toHaveText(['Coral', 'Valsa.musicxml']);
      await page.locator('#search').fill('val');
      await expect(page.locator('.from-list .rec-name')).toHaveText(['Valsa.musicxml']);
      await page.locator('#search').fill('');
      await page.locator('.from-list .rec-name').first().click();
      await shown(page);
      await expect(tab(page)).toHaveText(/Coral/);
      await edit(page);
      await split(page).click();
      await expect.poll(() => old.rev).toBe(2);
      await expect(split(page)).toHaveAttribute('aria-label', `Salva no ${there}`);

      // Changed on another device: opened again from there, the new one comes, in the same tab
      cloud.change(old, bytes);
      await page.locator('.tool [data-area-go="home"]').click();
      await expect(leaf).toHaveAttribute('aria-selected', 'true');
      await page.locator('.from-list .rec-name').first().click();
      await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
      await shown(page);
      await expect(page.locator('.tablist .tab:not(.part)')).toHaveCount(1);
      await edit(page);
      await split(page).click();
      await expect.poll(() => old.rev).toBe(4);
      await expect(dialog(page)).toHaveCount(0);

      // What is not a score of MuseScore 4 opens as on the device, and Save asks where
      await page.locator('.tool [data-area-go="home"]').click();
      await page.locator('.from-list .rec-name').nth(1).click();
      await expect(tab(page)).toHaveText(/Valsa/);
      await expect(split(page)).toHaveAttribute('aria-label', 'Salvar');

      // No internet in the list
      await page.locator('.tool [data-area-go="home"]').click();
      cloud.fail('list', 'cut');
      await leaf.click();
      await expect(page.locator('.from-failed')).toContainText('Sem internet');
      await page.locator('.from-failed').getByRole('button').click();
      await expect(page.locator('.from-list .rec-name')).toHaveCount(2);

      // Turned off: forgotten here, and the files there stay
      await page.locator('.from-bar').getByRole('button', { name: 'Como funciona' }).click();
      await dialog(page).getByText('Como desligo?').click();
      await dialog(page).getByRole('button', { name: `Desligar o ${there}` }).click();
      await expect(page.locator('.from-first')).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('leve.cloud'))).toBeNull();
      await page.locator('.from').getByRole('tab', { name: 'Recentes' }).click();
      await expect(page.locator('#recent .rec-name').first()).toBeVisible();
      await expect(page.locator('#recent .where')).toHaveCount(0);
      expect(cloud.scores).toHaveLength(2);
    });
  }

  test('google: another file chosen in the Picker opens, with the ids it needs', async () => {
    const cloud = new FakeCloud('google');
    const file = cloud.put('Do Drive.mscz', readFileSync(SCORE));
    const page = await start(await newContext([cloud]));
    await page.locator('.from').getByRole('tab', { name: 'Google Drive' }).click();
    await answer(page, 'allow', () => page.getByRole('button', { name: GO.google }).click());
    await page.getByRole('button', { name: 'Procurar outra no Google Drive…' }).click();
    await page.waitForFunction(() => '__picker' in window);
    const set = await page.evaluate(() => {
      const picker = (window as unknown as { __picker: Record<string, unknown> }).__picker;
      return { key: picker.setDeveloperKey, project: picker.setAppId, origin: picker.setOrigin };
    });
    expect(set).toEqual({ key: IDS.google.key, project: IDS.google.project, origin: new URL(url).origin });
    // The app's policy refuses the <style> Google's window brings, so its place on the screen is in our own (cloud.css)
    const placed = await page.evaluate(() => {
      const made = ['picker-dialog-bg', 'picker-dialog'].map((name) => document.body.appendChild(Object.assign(document.createElement('div'), { className: name })));
      const found = made.map((element) => [getComputedStyle(element).position, getComputedStyle(element).zIndex]);
      for (const element of made) element.remove();
      return found;
    });
    expect(placed).toEqual([['fixed', '1000'], ['fixed', '1001']]);
    await page.evaluate((id) => (window as unknown as { __picker: { setCallback(data: object): void } }).__picker.setCallback({ action: 'picked', docs: [{ id }] }), file.id);
    await shown(page);
    await expect(split(page)).toHaveAttribute('aria-label', 'Salva no Google Drive');
  });

  test('another copy in the other service leaves the score where it lives; File has both ways', async () => {
    const google = new FakeCloud('google');
    const microsoft = new FakeCloud('microsoft');
    const page = await start(await newContext([google, microsoft]));
    await openScore(page);
    await edit(page);
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await expect(page.getByRole('menuitem', { name: 'Abrir da nuvem…' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Salvar na nuvem...' }).click();
    await dialog(page).getByRole('button', { name: /Google Drive/ }).click();
    await answer(page, 'allow', () => press(page, GO.google));
    await expect(split(page)).toHaveAttribute('aria-label', 'Salva no Google Drive');
    await edit(page);
    await chooseIn(page, 'microsoft');
    await answer(page, 'allow', () => press(page, GO.microsoft));
    await expect(page.locator('#toast')).toHaveText('Cópia salva no OneDrive: repeats.');
    await expect(split(page)).toHaveAttribute('aria-label', 'Salvar no Google Drive');
    expect([google.scores.length, microsoft.scores.length]).toEqual([1, 1]);
    // Save as, on the device: from then on it lives here
    await page.keyboard.press('Control+Shift+s');
    await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Neste aparelho' }).click()]);
    await expect(split(page)).toHaveAttribute('aria-label', 'Salvar');
  });

  test('a copy for the other service that fails goes to this device, and not to where the score lives', async () => {
    const google = new FakeCloud('google');
    const microsoft = new FakeCloud('microsoft');
    const page = await start(await newContext([google, microsoft]));
    await openScore(page);
    await edit(page);
    await saved(page, 'google');
    await edit(page);
    await chooseIn(page, 'microsoft');
    await answer(page, 'refuse', () => press(page, GO.microsoft));
    await Promise.all([page.waitForEvent('download'), press(page, 'Salvar neste aparelho')]);
    await expect(split(page)).toHaveAttribute('aria-label', 'Salvar no Google Drive');
    expect([google.scores[0].rev, microsoft.scores.length]).toEqual([1, 0]);
  });

  test('the file of this device opened again does not put its old content under the score of the cloud', async () => {
    const cloud = new FakeCloud('google');
    const page = await start(await newContext([cloud]));
    await openScore(page);
    await edit(page);
    await saved(page, 'google');
    await page.locator('#logo').click();
    await page.locator('#file').setInputFiles(SCORE);
    await expect(page.locator('#app')).toHaveAttribute('data-area', 'score');
    await idle(page);
    await page.waitForTimeout(500);
    const kept = await page.evaluate(
      () =>
        new Promise<number[][]>((resolve) => {
          const open = indexedDB.open('notavia-leve');
          open.onsuccess = () => {
            const got = open.result.transaction('recent').objectStore('recent').getAll();
            got.onsuccess = async () => {
              const files = (got.result as { file: Blob }[]).map(async ({ file }) => [...new Uint8Array(await file.arrayBuffer())]);
              open.result.close();
              resolve(await Promise.all(files));
            };
          };
        }),
    );
    expect(kept).toHaveLength(1);
    expect(Buffer.from(kept[0]).equals(cloud.scores[0].bytes)).toBe(true);
  });

  test('a browser that keeps nothing in the tab works as before: a window after each load', async () => {
    const cloud = new FakeCloud('google');
    const context = await newContext([cloud]);
    await context.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw new DOMException('no', 'SecurityError');
        },
      });
    });
    const page = await start(context);
    await openScore(page);
    await edit(page);
    await saved(page, 'google');
    await page.reload();
    await ready(page);
    await page.locator('#recent .rec-name').first().click();
    await shown(page);
    await edit(page);
    await answer(page, 'allow', () => split(page).click());
    await expect(page.locator('#toast')).toHaveText('Salva no Google Drive.');
    expect(cloud.scores).toHaveLength(1);
  });

  test('the search finds saving there, opening from there and how it works, which says what Melodraft sees and how to turn it off', async () => {
    const page = await start(await newContext([new FakeCloud('google')]));
    const look = async (text: string, name: string, go: string) => {
      await page.locator('#ask-open').click();
      await page.locator('#ask-text').fill(text);
      await expect(page.locator('#want-dlg .ask-name')).toHaveText(name);
      await page.locator('#want-dlg .btn.primary').getByText(go, { exact: true }).click();
    };
    await look('abrir do google drive', 'Abrir da nuvem', 'Usar agora');
    await expect(page.locator('.from').getByRole('tab', { name: 'Google Drive' })).toHaveAttribute('aria-selected', 'true');
    await look('onde fica o arquivo', 'Google Drive e OneDrive: como funciona', 'Abrir');
    const how = page.locator('#how-dlg');
    await expect(how).toBeVisible();
    await expect(how.locator('summary')).toHaveText(['Onde o arquivo fica?', 'Quando ele é salvo?', 'E sem internet?', 'Por que às vezes ele pede para confirmar de novo?', 'Posso usar a conta da escola ou do trabalho?', 'Como desligo?']);
    await how.locator('summary').nth(1).click();
    await expect(how.locator('details').nth(1)).toContainText('Não é sincronização');
    // nothing is on yet: no button that does nothing, and where the permission is
    await how.locator('summary').last().click();
    await expect(how.locator('details').last()).toContainText('Ainda não há nada ligado');
    await expect(how.locator('details').last().getByRole('button')).toHaveCount(0);
    await expect(how.getByRole('link', { name: 'Permissões da conta do Google' })).toHaveAttribute('href', 'https://myaccount.google.com/connections');
    await expect(how.getByRole('link', { name: 'Política de privacidade' })).toHaveAttribute('href', 'https://melodraft.com/pt-br/privacy/#pv-cloud');
    await page.keyboard.press('Escape');
    await openScore(page);
    await look('salvar na nuvem', 'Salvar na nuvem', 'Usar agora');
    await expect(dialog(page).getByRole('button', { name: /Google Drive/ })).toBeVisible();
  });

  test('without ids the app is the one of before, and asks nothing of theirs', async () => {
    const context = await newContext([], NONE);
    const asked: string[] = [];
    context.on('request', (request) => {
      if (THEIRS.test(new URL(request.url()).hostname) || /\/cloud/.test(request.url())) asked.push(request.url());
    });
    const page = await start(context);
    await expect(page.locator('.from, .save-split, .cloud-icons, .place-two')).toHaveCount(0);
    await openScore(page);
    await edit(page);
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await expect(page.getByRole('menuitem', { name: 'Salvar na nuvem...' })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('menuitem', { name: 'Abrir da nuvem…' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
    await expect(tab(page)).not.toHaveText(/^\*/);
    expect(asked).toEqual([]);
  });

  test('on a phone the score keeps its height, and saving on the device its presses', async () => {
    const sizes: Record<string, number[]> = {};
    for (const ids of [NONE, IDS]) {
      for (const viewport of [{ width: 390, height: 664 }, { width: 664, height: 390 }]) {
        const context = await newContext([], ids, { viewport, hasTouch: true, isMobile: true });
        const page = await start(context);
        await openScore(page);
        const height = () => page.locator('#score').evaluate((el) => el.clientHeight);
        const key = `${viewport.width}x${viewport.height}`;
        const first = await height();
        await page.locator('#write').tap();
        await expect(page.locator('#app')).toHaveAttribute('data-writing', /.*/);
        await page.waitForTimeout(400);
        (sizes[key] ??= []).push(first, await height());
        if (ids === IDS) {
          // Ctrl+S has no place there; Save in the File menu is as far as before
          await page.locator('.title-sel:visible').first().tap();
          await expect(page.locator('.place-head')).toBeVisible();
          await expect(page.getByRole('menuitem', { name: 'Neste aparelho' })).not.toContainText('Ctrl');
          await page.keyboard.press('Escape');
        }
        await page.locator('#menu1').tap();
        await page.getByRole('menuitem', { name: /^Arquivo/ }).tap();
        await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem').filter({ hasText: /^Salvar(Ctrl\+S)?$/ }).tap()]);
        await context.close();
        contexts.pop();
      }
    }
    console.log('score height on a phone, without and with the cloud (read, write):', JSON.stringify(sizes));
    for (const [read, write, readCloud, writeCloud] of Object.values(sizes)) expect([readCloud, writeCloud]).toEqual([read, write]);
  });

  test('on a phone the place under the name is never cut, in any language', async () => {
    for (const locale of ['en', 'pt-BR', 'es', 'fr', 'de', 'ja', 'zh-CN']) {
      for (const service of ['google', 'microsoft'] as const) {
        const cloud = new FakeCloud(service);
        cloud.put('Ode.mscz', readFileSync(SCORE));
        const context = await newContext([cloud], IDS, { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, locale });
        const page = await start(context);
        await page.locator('.from').getByRole('tab').nth(service === 'google' ? 1 : 2).tap();
        await answer(page, 'allow', () => page.locator('.from-panel .btn.primary').tap());
        await page.locator('.from-panel').getByText('Ode', { exact: true }).tap();
        const sub = page.locator('.place-sub:visible');
        await expect(sub, locale).toHaveText(/Drive$/);
        const [width, needed] = await sub.locator('span').evaluate((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return [e.getBoundingClientRect().width, range.getBoundingClientRect().width];
        });
        expect(needed, `${locale} ${service}`).toBeLessThanOrEqual(width + 0.02);
        if (locale === 'pt-BR') await expect(sub).toHaveText(service === 'google' ? 'Google Drive' : 'OneDrive');
        await context.close();
        contexts.pop();
      }
    }
  });

  // --- Item L87: the sign of a save, one for the three places (leve/src/saveStage.ts)

  const SCREENS: [string, BrowserContextOptions][] = [
    ['computador', { viewport: { width: 1600, height: 1000 } }],
    ['tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }],
    ['celular', { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }],
    ['celular-deitado', { viewport: { width: 664, height: 390 }, hasTouch: true, isMobile: true }],
  ];
  const sign = (page: Page) => page.locator('.save-stage');
  const command = (page: Page, code: string) => page.evaluate((c) => void (window as unknown as { leveCommand(code: string): boolean }).leveCommand(c), code);
  /** Every state the sign goes through, with when; and every frame the page asks for */
  async function watchSign(page: Page): Promise<void> {
    await page.evaluate(() => {
      const w = window as unknown as { __signs: [string, number][]; __frames: number };
      w.__signs = [];
      w.__frames = 0;
      let last = '';
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (run) => {
        w.__frames += 1;
        return ask(run);
      };
      new MutationObserver(() => {
        const now = document.querySelector<HTMLElement>('.save-stage')?.dataset.state ?? '';
        if (last !== now) w.__signs.push([now, performance.now()]);
        last = now;
      }).observe(document.querySelector('.head')!, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] });
    });
  }
  const signs = (page: Page) => page.evaluate(() => (window as unknown as { __signs: [string, number][] }).__signs.splice(0));
  const names = (list: [string, number][]) => list.map(([state]) => state);
  /** In the menu band, and over nothing of the score */
  async function offTheScore(page: Page): Promise<void> {
    const at = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
    const [mark, band, score] = [await at('.save-stage'), await at('.head'), await at('#score')];
    expect(mark.top).toBeGreaterThanOrEqual(band.top);
    expect(mark.bottom).toBeLessThanOrEqual(band.bottom);
    expect(mark.bottom).toBeLessThanOrEqual(score.top);
    expect(mark.left).toBeGreaterThanOrEqual(0);
    expect(mark.right).toBeLessThanOrEqual(band.right);
    expect(await sign(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  }
  const shot = async (page: Page, name: string) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** The browser's save dialog, answered with this page's private files; `__pick`: 'cancel', or 'broken' (a file that fails) */
  const withPicker = (context: BrowserContext) =>
    context.addInitScript(() => {
      Object.assign(window, {
        showSaveFilePicker: async ({ suggestedName }: { suggestedName: string }) => {
          const how = (window as unknown as { __pick?: string }).__pick;
          if (how === 'cancel') throw new DOMException('no', 'AbortError');
          const handle = await (await navigator.storage.getDirectory()).getFileHandle(suggestedName, { create: true });
          if (how === 'broken') Object.defineProperty(handle, 'createWritable', { value: () => Promise.reject(new Error('disco cheio')) });
          return handle;
        },
      });
    });

  for (const [screen, options] of SCREENS) {
    for (const service of ['google', 'microsoft'] as const) {
      test(`${service}: the sign of a save on ${screen}: loose on its way, closed when kept, hanging when not`, async () => {
        const cloud = new FakeCloud(service);
        const page = await start(await newContext([cloud], IDS, options));
        await openScore(page);
        const height = () => page.locator('#score').evaluate((el) => el.clientHeight);
        const before = await height();
        await page.waitForFunction(() => performance.now() > 2500);
        await idle(page);
        await watchSign(page);
        // Waiting for the leave is not saving
        let go = () => {};
        cloud.fail('put', () => new Promise<void>((resolve) => (go = resolve)));
        await command(page, 'file-save-to-cloud');
        await dialog(page).getByRole('button', { name: new RegExp(NAME[service]) }).click();
        const [popup] = await Promise.all([page.waitForEvent('popup'), press(page, GO[service])]);
        await expect(page.locator('.cloud-wait')).toBeVisible();
        expect(names(await signs(page))).toEqual([]);
        await Promise.all([popup.waitForEvent('close'), popup.locator('#allow').click().catch(() => {})]);
        await expect(sign(page)).toHaveAttribute('data-state', 'saving');
        await expect(sign(page)).toHaveText(`Salvando…${NAME[service]}`);
        await expect(sign(page)).toHaveAttribute('aria-hidden', 'true');
        // (said once: the button keeps its words)
        await expect(page.getByText('Salvando', { exact: false }).filter({ visible: true })).toHaveCount(1);
        await offTheScore(page);
        // Not "saved" before the service says so, however long it takes, and nothing said of it
        await page.waitForTimeout(900);
        await expect(sign(page)).toHaveAttribute('data-state', 'saving');
        await expect(page.locator('#toast')).toHaveText('');
        await shot(page, `l87-${service}-${screen}-1-salvando`);
        // The search under it still takes the press
        await page.locator('#ask-open').click();
        await expect(page.locator('#want-dlg')).toBeVisible();
        await page.keyboard.press('Escape');
        go();
        await expect(sign(page)).toHaveAttribute('data-state', 'saved');
        await expect(sign(page)).toHaveText(`Salva${NAME[service]}`);
        await expect(page.locator('#toast')).toHaveText(`Salva no ${NAME[service]}, na pasta Melodraft.`);
        await expect(page.locator('#toast')).toHaveCSS('opacity', '0');
        await page.waitForTimeout(700);
        await shot(page, `l87-${service}-${screen}-2-salva`);
        expect(await height()).toBe(before);
        await expect(sign(page)).toHaveCount(0);

        // No internet: no barline, and the question says why; given up, the sign goes
        await page.locator('#score').focus();
        await page.keyboard.press('Control+a');
        await page.keyboard.press('ArrowUp');
        await idle(page);
        await signs(page);
        cloud.fail('put', 'cut');
        await command(page, 'file-save');
        await expect(dialog(page)).toContainText('Sem internet');
        await expect(sign(page)).toHaveAttribute('data-state', 'failed');
        await expect(sign(page)).toHaveText(`Não foi salva${NAME[service]}`);
        await offTheScore(page);
        await page.waitForTimeout(1100);
        await shot(page, `l87-${service}-${screen}-3-nao-salva`);
        expect(names(await signs(page))).toEqual(['saving', 'failed']);
        await press(page, 'Tentar de novo');
        await expect(page.locator('#toast')).toHaveText(`Salva no ${NAME[service]}.`);
        await expect(sign(page)).toHaveCount(0);
        expect(names(await signs(page)).filter(Boolean)).toEqual(['saving', 'saved']);
      });
    }

    test(`this device: the sign of a save on ${screen}`, async () => {
      const context = await newContext([], IDS, options);
      await withPicker(context);
      const page = await start(context);
      await openScore(page);
      const height = () => page.locator('#score').evaluate((el) => el.clientHeight);
      const before = await height();
      await page.waitForFunction(() => performance.now() > 2500);
      await idle(page);
      await watchSign(page);
      const pick = (how: string) => page.evaluate((value) => void Object.assign(window, { __pick: value }), how);

      // The browser's dialog given up: nothing is said
      await pick('cancel');
      await command(page, 'file-save-as');
      await page.waitForTimeout(600);
      expect(names(await signs(page))).toEqual([]);
      await expect(page.locator('#toast')).toHaveText('');

      // It could not be written: never "saved", and why, on the screen and until it is read
      await pick('broken');
      await command(page, 'file-save-as');
      await expect(page.locator('#toast')).toContainText('disco cheio');
      await expect(page.locator('#toast')).toHaveCSS('opacity', '1');
      await expect(sign(page)).toHaveText('Não foi salvaNeste aparelho');
      await offTheScore(page);
      await page.waitForTimeout(1100);
      await shot(page, `l87-aparelho-${screen}-3-nao-salva`);
      expect(names(await signs(page))).toEqual(['saving', 'failed']);

      // The first time: the file is there before the sign says it, and the sign goes by itself
      await pick('');
      await command(page, 'file-save-as');
      await expect(page.locator('#toast')).toHaveText(/^Salvo: .+\.mscz\.$/);
      await expect(page.locator('#toast')).toHaveCSS('opacity', '0');
      await expect(sign(page)).toHaveText('SalvaNeste aparelho');
      await offTheScore(page);
      expect(await height()).toBe(before);
      await expect(sign(page)).toHaveCount(0);
      const first = await signs(page);
      expect(names(first)).toEqual(['saving', 'saved', '']);

      // And Save soon after: in the same file, and shorter
      await command(page, 'file-save');
      await expect(sign(page)).toHaveAttribute('data-state', 'saved');
      // (still at its end: nothing asks for frames any more)
      await page.waitForTimeout(1050);
      const frames = await page.evaluate(async () => {
        const w = window as unknown as { __frames: number };
        const from = w.__frames;
        await new Promise((resolve) => setTimeout(resolve, 600));
        return w.__frames - from;
      });
      expect(frames).toBeLessThanOrEqual(1);
      await expect(sign(page)).toHaveCount(0);
      const second = await signs(page);
      expect(names(second)).toEqual(['saving', 'saved', '']);
      const seen = (list: [string, number][]) => list[2][1] - list[1][1];
      expect(seen(second)).toBeLessThan(seen(first) - 500);

      // The automatic copy is not a save
      await page.locator('#score').focus();
      await page.keyboard.press('Control+a');
      await page.keyboard.press('ArrowUp');
      await idle(page);
      await page.evaluate(() => (window as unknown as { leveAutosaveNow(): Promise<void> }).leveAutosaveNow());
      await expect.poll(() => copies(page)).toBe(1);
      expect(names(await signs(page))).toEqual([]);
    });
  }

  test('the sign where the browser only downloads says so, and with less motion nothing moves', async () => {
    const context = await newContext([], IDS, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const page = await start(context);
    await openScore(page);
    await page.waitForFunction(() => performance.now() > 2500);
    await idle(page);
    await watchSign(page);
    await Promise.all([page.waitForEvent('download'), command(page, 'file-save')]);
    await expect(sign(page)).toHaveText('BaixadaNos seus downloads');
    await expect(page.locator('#toast')).toHaveText('repeats.mscz foi para os downloads.');
    const staff = () => page.locator('.ss-lines').getAttribute('d');
    const still = await staff();
    await page.waitForTimeout(300);
    expect(await staff()).toBe(still);
    expect(await sign(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await shot(page, 'l87-baixada-celular');
    await expect(sign(page)).toHaveCount(0);
    expect(names(await signs(page))).toEqual(['saving', 'downloaded', '']);
  });

  test('the words of the sign are never cut, in any language, on the phones', async () => {
    for (const [locale, lang] of [['en', 'en'], ['pt-BR', 'pt'], ['es', 'es'], ['fr', 'fr'], ['de', 'de'], ['ja', 'ja'], ['zh-CN', 'zh']] as const) {
      const context = await newContext([], IDS, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, locale });
      const page = await start(context);
      await openScore(page);
      await page.waitForFunction(() => performance.now() > 2500);
      await idle(page);
      const texts = STAGE_TEXTS[lang];
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 664 });
        await Promise.all([page.waitForEvent('download'), command(page, 'file-save')]);
        await expect(sign(page)).toContainText(texts.downloads);
        // (each pair of words in the sign that is there, which fits itself again as when the phone turns)
        const cut = await page.evaluate((pairs) => {
          const [title, place] = document.querySelectorAll('.ss-words > *');
          return pairs.filter(([a, b]) => {
            title.textContent = a;
            place.textContent = b;
            window.dispatchEvent(new Event('resize'));
            return [title, place].some((one) => {
              const range = document.createRange();
              range.selectNodeContents(one);
              return range.getBoundingClientRect().width > one.getBoundingClientRect().width + 0.02;
            });
          });
        }, [[texts.saving, 'Google Drive'], [texts.saved, texts.device], [texts.failed, 'Google Drive'], [texts.downloaded, texts.downloads]]);
        expect(cut, `${locale} ${width}`).toEqual([]);
      }
      await context.close();
      contexts.pop();
    }
  });

  test('captures', async () => {
    test.skip(!SHOTS, 'CLOUD_SHOTS=<folder>');
    test.setTimeout(600_000);
    const screens: [string, BrowserContextOptions][] = [
      ['computador', { viewport: { width: 1600, height: 1000 } }],
      ['tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }],
      ['celular', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
    ];
    for (const locale of ['pt-BR', 'de-DE']) {
      for (const [screen, options] of screens) {
        if (locale !== 'pt-BR' && screen === 'tablet') continue;
        const cloud = new FakeCloud('google');
        const other = new FakeCloud('microsoft');
        for (const [name, days] of [['Coral da escola, 2ª voz.mscz', 1], ['Minueto em Sol.mscz', 4], ['Valsa para a Helena.mscz', 13]] as const) cloud.put(name, readFileSync(SCORE), new Date(Date.now() - days * 86_400_000));
        const context = await newContext([cloud, other], IDS, { ...options, locale });
        const page = await start(context);
        const shot = async (name: string) => {
          await page.waitForTimeout(350);
          await page.screenshot({ path: `${SHOTS}/${locale.slice(0, 2)}-${screen}-${name}.png` });
        };
        const wide = screen === 'computador';
        const menu = () => (wide ? page.locator('.save-more').click() : page.locator('.title-sel:visible').first().click());
        const row = (text: string) => page.getByRole('menuitem').filter({ hasText: text }).first();
        await page.locator('.from').getByRole('tab', { name: 'Google Drive' }).click();
        await shot('abrir');
        await page.locator('.from').getByRole('tab').first().click();
        await openScore(page);
        await page.evaluate(() => (window as unknown as { leveCommand(code: string): boolean }).leveCommand('select-all'));
        await page.locator('#score').focus();
        await page.keyboard.press('Control+a');
        await page.keyboard.press('ArrowUp');
        await idle(page);
        await page.keyboard.press('Escape');
        await shot('partitura');
        await menu();
        await shot('lugar');
        await row('Google Drive').click();
        await shot('primeira');
        const go = dialog(page).locator('.btn.primary');
        const [popup] = await Promise.all([page.waitForEvent('popup'), go.click()]);
        await shot('espera');
        await Promise.all([popup.waitForEvent('close'), popup.locator('#allow').click().catch(() => {})]);
        await expect(page.locator('#toast')).toHaveText(/Melodraft/);
        await shot('salva');
        await menu();
        await shot('lugar-nuvem');
        await page.keyboard.press('Escape');
        cloud.change(cloud.scores[3], readFileSync(SCORE));
        await page.locator('#score').focus();
        await page.keyboard.press('Control+a');
        await page.keyboard.press('ArrowUp');
        await idle(page);
        await page.keyboard.press('Control+s');
        await expect(dialog(page)).toBeVisible();
        await shot('mudada');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        cloud.fail('look', 'cut');
        await page.keyboard.press('Control+s');
        await expect(dialog(page)).toBeVisible();
        await shot('sem-internet');
        await page.keyboard.press('Escape');
        await page.locator('#logo').click();
        await shot('inicio');
        await page.locator('.from').getByRole('tab', { name: 'Google Drive' }).click();
        await expect(page.locator('.from-list .rec-name')).toHaveCount(4);
        await shot('lista');
        await page.locator('.from-bar .cloud-link').click();
        await shot('como');
        await dialog(page).locator('summary').last().click();
        await dialog(page).locator('.dlg-body').evaluate((el) => (el.scrollTop = el.scrollHeight));
        await shot('como-mais');
        await page.keyboard.press('Escape');
        if (wide) {
          await page.locator('.from').getByRole('tab', { name: 'OneDrive' }).click();
          await shot('abrir-onedrive');
        }
        await context.close();
        contexts.pop();
      }
    }
  });
});
