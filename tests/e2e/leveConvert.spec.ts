// Item L23u of docs/LEVE.md: File > Convert file… (leve/src/convertFile.ts) against the conversion service itself
// (tools/leve/conversao/servico/server.mjs), run here behind https://convert.melodraft.com with stand-ins for its
// converters (tests/unit/conversaoFake.mjs): the whole way of a person through real requests, uploads that are cut, the
// line, the refusals in words, a conversion cancelled at each moment, the internet gone in the middle, the service down.
// leve.spec.ts has the dialog's own details, with the service's answers written in the tests.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { createServer as createHttp, request as ask, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer, get, type Server } from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { strFromU8, unzipSync, unzlibSync } from 'fflate';
import { chromium, expect, firefox, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { settings } from '../../tools/leve/conversao/servico/config.mjs';
import type { Job, Jobs } from '../../tools/leve/conversao/servico/queue.mjs';
import { createService } from '../../tools/leve/conversao/servico/server.mjs';
import { INSTRUMENTS } from '../../tools/leve/conversao/servico/instruments.mjs';
import { CONVERT_TEXTS, INSTRUMENT_NAMES } from '../../leve/src/convertTexts';
import { NUMBER_TEXTS } from '../../leve/src/numberTexts';
import { headerComplaint, test } from './leveCsp';
import { localCert } from './localCert';
import { manyPages, numbersIn } from '../manyPages.mjs';
import { Pen } from '../ink/pen';

const HOST = 'convert.melodraft.com';
const FAKE = resolve('tests/unit/conversaoFake.mjs');
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const T = CONVERT_TEXTS.pt;
/** A score of the converter, with a tempo, so that the app does not ask for one (item L33). */
const SCORE = readFileSync('tests/fixtures/search-fixture.musicxml', 'utf8').replace('</attributes>', '$&<sound tempo="120"/>');

/** Files the stand-ins understand: what they do is written in them. */
const pdf = (text: string, name = 'coral.pdf', size = 0) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from(`%PDF-1.7 ${text} `), Buffer.alloc(size, 0x20)]) });
const png = (text: string, name = 'p.png') => ({ name, mimeType: 'image/png', buffer: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(` ${text}`)]) });
const wav = (text: string, name = 'som.wav') => ({ name, mimeType: 'audio/wav', buffer: Buffer.from(`RIFF\0\0\0\0WAVE ${text}`) });
type Given = ReturnType<typeof pdf>;

test.describe('light version, Convert file with the service', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');

  let app: PreviewServer;
  let url = '';
  let browser: Browser;
  let https: Server;
  /** The service of the test going on: made again for each one, with its own limits */
  let service: ReturnType<typeof createService> | null = null;
  let work = '';
  let requests: string[] = [];
  /** Item L63: with the service down, the page that answers in its place, by its status; none, and the connection breaks */
  let front = 0;
  /** Item L43d: what is between the app and the service, for the files sent (the first one is 1) */
  let between: ((sent: { body: Buffer; n: number; again: boolean; pass(body: Buffer): Promise<{ status: number; body: Buffer }>; answer(status: number, body: string | Buffer): void }) => void) | null = null;

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4175, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0];
    https = createServer(localCert(HOST), (req, res) => {
      requests.push(`${req.method} ${req.url}`);
      if (service && between && req.method === 'POST' && req.url!.startsWith('/jobs')) void meddle(req, res);
      else if (service) service.server.emit('request', req, res);
      else if (front) {
        const cors = { 'Access-Control-Allow-Origin': new URL(url).origin, 'Access-Control-Allow-Methods': 'GET, POST, DELETE' };
        res.writeHead(req.method === 'OPTIONS' ? 204 : front, { ...cors, 'Content-Type': 'text/html' }).end(req.method === 'OPTIONS' ? undefined : '<!doctype html><title>Starting</title>');
      } else req.socket.destroy();
    });
    await new Promise<void>((done) => https.listen(0, '127.0.0.1', done));
    const { port } = https.address() as { port: number };
    browser = await chromium.launch({ executablePath, args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1:${port}`] });
    // (the browser takes seconds over the first secure address it opens, and the app would take the service for silent)
    const first = await browser.newContext({ ignoreHTTPSErrors: true });
    await (await first.newPage()).goto(`https://${HOST}/`).catch(() => {});
    await first.close();
  });
  test.afterAll(async () => {
    await browser?.close();
    https?.closeAllConnections();
    https?.close();
    await app?.close();
  });
  test.afterEach(async () => {
    between = null;
    front = 0;
    await service?.close();
    service = null;
    if (work) rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    work = '';
  });

  /** Takes a sending whole, and gives it to `between`, which passes it on to the service as it likes. */
  async function meddle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const got: Buffer[] = [];
    for await (const part of req) got.push(part as Buffer);
    const { server } = service!;
    if (!server.listening) await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as { port: number };
    const pass = (body: Buffer) => new Promise<{ status: number; body: Buffer }>((done, fail) => {
      const on = ask({ host: '127.0.0.1', port, path: req.url, method: 'POST', headers: { ...req.headers, 'content-length': body.length } }, async (answer) => {
        const back: Buffer[] = [];
        for await (const part of answer) back.push(part as Buffer);
        done({ status: answer.statusCode!, body: Buffer.concat(back) });
      });
      on.on('error', fail).end(body);
    });
    between!({
      body: Buffer.concat(got), n: requests.filter((r) => r.startsWith('POST /jobs')).length, again: req.url!.endsWith('again=1'), pass,
      answer: (status, body) => void res.writeHead(status, { 'Access-Control-Allow-Origin': new URL(url).origin, 'Content-Type': 'application/json' }).end(body),
    });
  }

  function serve(env: Record<string, string> = {}): void {
    work = mkdtempSync(join(tmpdir(), 'converter-'));
    requests = [];
    const s = settings({
      WORK_DIR: join(work, 'jobs'), FEEDBACK_DIR: join(work, 'feedback'), REQUIRE_CLOUDFLARE: '0', ALLOWED_ORIGINS: new URL(url).origin, MIN_FREE_DISK_BYTES: '0', START_S: '1', HOMR_PAGE_S: '2', ...env,
    });
    s.runner = [process.execPath, FAKE, 'run'];
    s.probe = [process.execPath, FAKE, 'probe'];
    service = createService(s, { log: () => {} });
  }
  /** The service as it was before it had this in its limits. (Asked of the service here, never with route.fetch: Playwright
   *  would look the real address up, and the test would be of what is on air) */
  const limitsWithout = (page: Page, key: string) =>
    page.route(`https://${HOST}/limits`, async (route) => {
      const body = await new Promise<string>((done, fail) => {
        get({ host: '127.0.0.1', port: (https.address() as { port: number }).port, path: '/limits', headers: route.request().headers(), rejectUnauthorized: false }, async (answer) => {
          const back: Buffer[] = [];
          for await (const part of answer) back.push(part as Buffer);
          done(Buffer.concat(back).toString());
        }).on('error', fail);
      });
      await route.fulfill({ headers: { 'Access-Control-Allow-Origin': new URL(url).origin }, json: { ...JSON.parse(body), [key]: undefined } });
    });
  /** The folders of files the service has now */
  const kept = () => readdirSync(join(work, 'jobs'));
  const posted = () => requests.filter((r) => r === 'POST /jobs').length;

  /** The app open; `phone`: one that never converts by itself, and has a camera. */
  async function open(phone = false, browserNow = browser): Promise<{ context: BrowserContext; page: Page; dialog: ReturnType<Page['locator']>; question: ReturnType<Page['locator']>; done(): Promise<void> }> {
    const context = await browserNow.newContext({
      ignoreHTTPSErrors: true, locale: 'pt-BR', ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }),
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => headerComplaint(m) && errors.push(m.text()));
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await page.evaluate(() => (window as unknown as { leveCommand(name: string): void }).leveCommand('file-convert-to-score'));
    const dialog = page.locator('#convert-dlg');
    await expect(dialog).toBeVisible();
    return {
      context, page, dialog, question: page.locator('#ask-dlg'),
      async done() {
        expect(errors).toEqual([]);
        await context.close();
      },
    };
  }
  type Opened = Awaited<ReturnType<typeof open>>;
  const choose = async ({ dialog }: Opened, files: Given | Given[]) => {
    await dialog.locator('input[type=file][multiple]').setInputFiles(files);
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
  };
  const convert = ({ dialog }: Opened) => dialog.getByRole('button', { name: T.convert, exact: true }).click();
  /** Item L76: on a phone the notices come one at a time, and "How does your score look?" is the first */
  const rated = async (page: Page) => {
    await page.locator('#cv-rate').getByRole('button', { name: T.close, exact: true }).tap({ timeout: 60_000 });
    // (the next one takes no touch as it comes: bandTurns.ts)
    await page.waitForTimeout(500);
  };
  const status = ({ dialog }: Opened) => dialog.getByRole('status').first();
  const cancel = async ({ dialog, question }: Opened) => {
    await dialog.getByRole('button', { name: T.cancelConversion }).click();
    await question.getByRole('button', { name: T.yesCancel }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');
  };
  const command = (page: Page, name = 'file-convert-to-score') => page.evaluate((n) => (window as unknown as { leveCommand(name: string): void }).leveCommand(n), name);

  test('cancelled while the service was answering, its job does not stay there (item L43c)', async () => {
    serve();
    let there = false;
    let go: () => void = () => {};
    const wait = new Promise<void>((done) => (go = done));
    between = ({ body, pass, answer }) => {
      void pass(body).then(async (from) => {
        there = true;
        await wait;
        answer(from.status, from.body);
      });
    };
    const on = await open();
    await choose(on, pdf('music_sleep=20000'));
    await convert(on);
    await expect.poll(() => there, { timeout: 15_000 }).toBe(true);
    await cancel(on);
    expect(kept()).toHaveLength(1);
    go();
    await expect.poll(kept, { timeout: 15_000 }).toEqual([]);
    await on.done();
  });

  // Item L38c: what the app refuses alone, before sending anything, is told to the service's sums
  test('counts each refusal of the app itself, and says nothing of the file but its ending', async () => {
    serve({ IMAGES_MAX_FILES: '3', AUDIO_MAX_BYTES: '2000' });
    const limits = () => expect.poll(() => requests.includes('GET /limits')).toBe(true);
    const on = await open();
    const { dialog, question } = on;
    await limits();
    const said = () => requests.filter((r) => r === 'POST /refused').length;
    const refused = async (files: Given | Given[], title: string) => {
      const before = said();
      await dialog.locator('input[type=file][multiple]').setInputFiles(files);
      await expect(question).toContainText(title);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      // (Chromium says in its next frame that it closed, and only then it leaves the page: the next one would be a second)
      await expect(question).toHaveCount(0);
      await expect(dialog).toHaveAttribute('data-page', 'select');
      await expect.poll(said).toBe(before + 1);
    };
    // the format (by the name, and a HEIC photo this browser cannot open), kinds mixed, the size and the number
    await refused({ name: 'Carta da Maria.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }, T.unsupportedT);
    await refused({ name: 'Foto da Maria.HEIC', mimeType: 'image/heic', buffer: Buffer.from('x') }, T.heicT);
    await refused([pdf(''), png('')], T.mixedT);
    await refused(wav('x'.repeat(3000)), T.tooLargeT);
    await refused(['1', '2', '3', '4'].map((n) => png('', `${n}.png`)), T.tooManyImagesT);
    expect(posted()).toBe(0);
    await on.done();
    await service!.close();
    service = null;
    const kept = readFileSync(join(work, 'feedback', 'totais.json'), 'utf8');
    expect(kept).not.toMatch(/Maria/);
    expect(Object.values(JSON.parse(kept))[0]).toMatchObject({
      app_codigos: { unsupported_format: 2, mixed_file_types: 1, audio_file_too_large: 1, too_many_images: 1 },
      app_formatos: { docx: 1, heic: 1 }, codigos: {}, formatos: {},
    });
  });

  test('tells a service that does not count them nothing, and a lost count changes nothing of the warning (item L38c)', async () => {
    serve();
    for (const counts of [false, true]) {
      const on = await open();
      const { page, dialog, question } = on;
      const tried: string[] = [];
      await page.route(`https://${HOST}/refused`, (route) => {
        tried.push(route.request().method());
        return route.abort();
      });
      if (!counts) {
        // (the service as it was before this item)
        await limitsWithout(page, 'refusals');
        await page.reload();
        await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
        await command(page);
      }
      await dialog.locator('input[type=file][multiple]').setInputFiles([pdf(''), png('')]);
      await expect(question).toContainText(T.mixedT);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      if (counts) await expect.poll(() => tried).toEqual(['POST']);
      else {
        await page.waitForTimeout(1000);
        expect(tried).toEqual([]);
      }
      await on.done();
    }
  });

  // Item L38b: a PNG with no background is ink on paper, not a black page
  test('a see-through PNG is shown on white, with the advice of the same page on white', async () => {
    serve();
    const o = await open();
    const [clear, white] = await o.page.evaluate(async () => {
      const made: number[][] = [];
      for (const paper of [false, true]) {
        const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 1600 });
        const ctx = canvas.getContext('2d')!;
        if (paper) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, 1200, 1600);
        }
        ctx.fillStyle = '#000';
        for (let y = 200; y < 1400; y += 24) ctx.fillRect(100, y, 1000, 3);
        const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
        made.push([...new Uint8Array(await blob.arrayBuffer())]);
      }
      return made;
    });
    const file = (name: string, bytes: number[]) => ({ name, mimeType: 'image/png', buffer: Buffer.from(bytes) });
    await choose(o, [file('clear.png', clear), file('white.png', white)]);
    await expect(o.dialog.locator('.cv-thumb canvas')).toHaveCount(2);
    const [seen, expected] = await o.dialog.locator('.cv-file').evaluateAll((rows) => rows.map((row) => {
      const canvas = row.querySelector('canvas')!;
      return {
        corner: [...canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data],
        advice: [...row.querySelectorAll('.cv-advice')].map((a) => a.textContent),
      };
    }));
    expect(seen).toEqual(expected);
    expect(seen.corner).toEqual([255, 255, 255, 255]);
    await o.dialog.locator('.cv-thumb').first().click();
    await expect(o.page.locator('#cv-photo-dlg img')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await o.done();
  });

  test('two conversions one after the other, the window closed in one of them, and "Bad" kept by the service', async () => {
    serve({ TIMEOUT_MIN_S: '60' });
    const on = await open();
    const { page, dialog, question } = on;
    // The first, watched: sent, converting, open in a tab of its own; nothing of it stays on the service
    await choose(on, pdf('music sleep=1500'));
    await convert(on);
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await expect(page.getByRole('tab', { name: /coral\.musicxml/ })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(dialog).toBeHidden();
    await expect.poll(kept).toEqual([]);
    const slip = page.locator('#cv-rate');
    await slip.getByRole('button', { name: T.bad }).click();
    await slip.getByRole('textbox').fill('Faltou o segundo compasso.');
    await slip.getByRole('button', { name: T.submitFeedback }).click();
    await expect(slip).toHaveCount(0);
    const words = readdirSync(join(work, 'feedback')).map((f) => readFileSync(join(work, 'feedback', f), 'utf8')).join('');
    expect(words).toContain('Faltou o segundo compasso.');
    // The second, with the window closed: said when it is ready, dismissed, and still there to open
    await command(page);
    await choose(on, [png('music sleep=5000', 'a.png'), png('', 'b.png')]);
    await convert(on);
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await dialog.getByRole('button', { name: T.close, exact: true }).last().click();
    await expect(dialog).toBeHidden();
    // (the step it is at, meanwhile, and the way back to the window: item L27)
    await expect(page.locator('.cvp-slip')).toContainText(T.findingStaffs);
    await page.locator('.cvp-slip').getByRole('button', { name: T.showIt }).click();
    await expect(dialog).toHaveAttribute('data-page', 'progress');
    await expect(page.locator('.cvp-slip')).toBeHidden();
    await dialog.getByRole('button', { name: T.close, exact: true }).last().click();
    await expect(page.locator('.cvp-slip')).toContainText(T.readyShort, { timeout: 20_000 });
    await expect(question).toBeHidden();
    await page.locator('.cvp-slip').getByRole('button', { name: T.dismiss }).click();
    await expect(page.locator('.cvp-slip')).toBeHidden();
    await command(page);
    await expect(dialog).toHaveAttribute('data-page', 'ready');
    await dialog.getByRole('button', { name: T.openScore }).click();
    await expect(page.getByRole('tab', { name: /^a\.musicxml/ })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(page.locator('#original .or-page')).toHaveCount(0);
    await on.done();
  });

  // Item L41b: the instruments that play in an audio, said before converting it
  test('an audio of other instruments: converted at once as before, or with the instruments said, and what came of them is told (item L41b)', async () => {
    test.setTimeout(180_000);
    serve();
    // (what the service was asked for, by its own reading of the form)
    const asked = () => [...service!.jobs.all.values()].map((j) => (j as unknown as { instruments: string[] | null }).instruments);
    const on = await open();
    const { page, dialog, question } = on;
    const N = INSTRUMENT_NAMES.pt;
    const toggle = dialog.getByRole('button', { name: T.insAsk });
    const other = dialog.getByRole('radio', { name: T.sourceOther });
    const one = (name: string) => dialog.getByRole('checkbox', { name, exact: true });
    const again = async (text: string, name: string) => {
      await command(page);
      await choose(on, wav(text, name));
      await other.check();
    };
    await expect.poll(() => requests.includes('GET /limits')).toBe(true);

    // Only for the other instruments, and closed: who just wants to convert does
    await choose(on, wav('music chose=used out=3', 'um.wav'));
    await expect(other).toBeVisible();
    await expect(toggle).toHaveCount(0);
    await dialog.getByRole('radio', { name: T.sourcePiano }).check();
    await expect(toggle).toHaveCount(0);
    await other.check();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toContainText(T.insNone);
    await expect(dialog.getByRole('checkbox')).toHaveCount(0);
    await convert(on);
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('#cv-rate')).toBeVisible();
    await expect(question).toHaveCount(0);
    expect(asked()).toEqual([null]);

    // By the keyboard: opened, two marked, one of them unmarked and marked again
    await again('music chose=used', 'dois.wav');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByRole('group', { name: T.insWoodwinds })).toBeVisible();
    await expect(dialog.getByRole('checkbox')).toHaveCount(INSTRUMENTS.length);
    await page.keyboard.press('Tab');
    await expect(one(N.voice)).toBeFocused();
    await one(N.cello).focus();
    await page.keyboard.press('Space');
    await one(N.violin).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Space');
    await expect(toggle).toContainText(`${N.violin}, ${N.cello}`);
    // (kept while the person looks at the other kinds, which are sent without them)
    await dialog.getByRole('radio', { name: T.sourceVoice }).check();
    await expect(toggle).toHaveCount(0);
    await other.check();
    await expect(one(N.violin)).toBeChecked();
    await convert(on);
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('#cv-rate')).toBeVisible();
    await expect(question).toHaveCount(0);
    expect(asked().at(-1)).toEqual(['violin', 'cello']);

    // Drum notes heard and the drums not marked: said, with how many, and the audio back to mark them
    await again('music chose=used out=3', 'tres.wav');
    await toggle.click();
    await one(N.flute).check();
    await convert(on);
    await expect(question).toContainText(T.insOutT, { timeout: 60_000 });
    await expect(question).toContainText(T.insOutDrums[1].replace('%n', '3'));
    await question.getByRole('button', { name: T.insAgain }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await expect(other).toBeChecked();
    await expect(toggle).toContainText(N.flute);
    await toggle.click();
    await one(N.flute).uncheck();
    await one(N.drums).check();
    await convert(on);
    await expect(question).toContainText(T.insOutOthers[1].replace('%n', '3'), { timeout: 60_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    expect(asked().slice(-2)).toEqual([['flute'], ['drums']]);

    // At most fifteen, and the drums besides; cleared, it goes without a choice
    await again('music chose=used', 'quatro.wav');
    await toggle.click();
    const boxes = dialog.getByRole('checkbox');
    for (let i = 0; i < 15; i++) await boxes.nth(i).check();
    await expect(dialog.getByText(T.insFull[1].replace('%n', '15'))).toBeVisible();
    await expect(one(N.tuba)).toBeDisabled();
    await one(N.drums).check();
    await dialog.getByRole('button', { name: T.insClear }).click();
    await expect(one(N.voice)).toBeFocused();
    await expect(one(N.tuba)).toBeEnabled();
    await expect(toggle).toContainText(T.insNone);
    await convert(on);
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    expect(asked().at(-1)).toBeNull();
    await on.done();
  });

  test('a band with drums: warned before, in view with Convert, and after when the score is too full to read, one message only (item L75)', async () => {
    test.setTimeout(180_000);
    serve();
    for (const [width, height] of [[1280, 800], [390, 664]]) {
      const on = await open(width < 800);
      const { page, dialog, question } = on;
      await page.setViewportSize({ width, height });
      await expect.poll(() => requests.includes('GET /limits')).toBe(true);
      const other = dialog.getByRole('radio', { name: T.sourceOther });
      const go = async (text: string, source = T.sourceOther) => {
        await choose(on, wav(text));
        await dialog.getByRole('radio', { name: source }).check();
        await convert(on);
      };
      await choose(on, wav('music crowded'));
      await other.check();
      await expect(dialog.getByText(T.sourceBand)).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole('button', { name: T.convert, exact: true })).toBeInViewport({ ratio: 1 });
      await convert(on);
      // (the score is open, and stays: the message has one button, over the ask of how it looks)
      await expect(question).toContainText(T.tooFull, { timeout: 60_000 });
      await expect(question).toContainText(T.misreadT);
      await expect(question.locator('.dlg-foot button')).toHaveCount(1);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(question).toHaveCount(0);
      await expect(page.locator('#cv-rate')).toBeVisible();

      // Not of a score that can be read, nor of a piano's
      for (const [text, source] of [['music', T.sourceOther], ['music crowded', T.sourcePiano]]) {
        await command(page);
        await go(text, source);
        await expect(dialog).toBeHidden({ timeout: 60_000 });
        await expect(page.locator('#cv-rate')).toBeVisible();
        await page.waitForTimeout(300);
        await expect(question).toHaveCount(0);
      }

      // What came of the instruments chosen is said, and nothing after it
      await command(page);
      await choose(on, wav('music crowded chose=aside'));
      await other.check();
      await dialog.getByRole('button', { name: T.insAsk }).click();
      await dialog.getByRole('checkbox', { name: INSTRUMENT_NAMES.pt.violin, exact: true }).check();
      await convert(on);
      await expect(question).toContainText(T.insAside, { timeout: 60_000 });
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await page.waitForTimeout(300);
      await expect(question).toHaveCount(0);
      await on.done();
    }
  });

  test('the instruments of an audio on a phone and a tablet, and with a service from before them (item L41b)', async () => {
    test.setTimeout(180_000);
    serve();
    const N = INSTRUMENT_NAMES.pt;
    for (const [width, height, old] of [[390, 844, false], [820, 1180, false], [390, 844, true]] as const) {
      const on = await open(true);
      const { page, dialog, question } = on;
      await page.setViewportSize({ width, height });
      if (old) {
        await limitsWithout(page, 'instruments');
        await page.reload();
        await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
        await command(page);
      }
      await choose(on, wav('music chose=aside'));
      await dialog.getByRole('radio', { name: T.sourceOther }).tap();
      const toggle = dialog.getByRole('button', { name: T.insAsk });
      if (old) {
        await page.waitForTimeout(500);
        await expect(toggle).toHaveCount(0);
        await convert(on);
        await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
        await expect(question).toHaveCount(0);
        await on.done();
        continue;
      }
      // (closed, Convert is in view as it was without it)
      await expect(dialog.getByRole('button', { name: T.convert, exact: true })).toBeInViewport({ ratio: 1 });
      await toggle.tap();
      const rows = await dialog.locator('.cv-ins-one').evaluateAll((all) => all.map((el) => ({ high: el.getBoundingClientRect().height, wide: el.scrollWidth - el.clientWidth })));
      expect(rows).toHaveLength(INSTRUMENTS.length);
      expect(Math.min(...rows.map((r) => r.high))).toBeGreaterThanOrEqual(44);
      expect(Math.max(...rows.map((r) => r.wide))).toBe(0);
      await dialog.locator('.cv-ins-one', { hasText: N['english-horn'] }).tap();
      await expect(toggle).toContainText(N['english-horn']);
      await convert(on);
      await expect(question).toContainText(T.insAside, { timeout: 60_000 });
      await question.getByRole('button', { name: T.ok, exact: true }).tap();
      await expect(question).toHaveCount(0);
      await on.done();
    }
  });

  test('the steps of a conversion on a phone, as the service says them (item L27)', async () => {
    serve({ TIMEOUT_MIN_S: '60' });
    const on = await open(true);
    const { page, dialog } = on;
    // A real picture, sent on its side: the page of the progress is it, turned as it was read
    const picture = Buffer.from(await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [80, 60];
      canvas.getContext('2d')!.fillRect(10, 10, 20, 20);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
    await choose(on, { name: 'valsa.png', mimeType: 'image/png', buffer: Buffer.concat([picture, Buffer.from(' music tells sleep=5000')]) });
    await convert(on);
    await expect(status(on)).toHaveText(T.reading, { timeout: 15_000 });
    const steps = dialog.getByRole('listitem');
    await expect(steps).toHaveText([/^Enviar o arquivo/, /^Achar as pautas · ?3 pautas|^Achar as pautas 3 pautas/, /^Lendo as notas com IA…\s*Pauta 2 de 3/, 'Escrever a partitura', 'Abrir partitura']);
    await expect(dialog.locator('[aria-current=step]')).toHaveCount(1);
    await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    // (a staff read, one being read, one found; and the picture upright)
    await expect.poll(() => dialog.locator('.cvp-marks > polygon').evaluateAll((all) => all.map((p) => (p as SVGElement).dataset.state))).toEqual(['read', 'now', 'found']);
    expect(await dialog.locator('.cvp-pic canvas').evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([60, 80]);
    // All of it on the phone's screen, without scrolling
    expect(await dialog.locator('.dlg-body').evaluate((b) => b.scrollHeight - b.clientHeight)).toBeLessThanOrEqual(0);
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 40_000 });
    await on.done();
  });

  test('with the window closed, the slip: the line going down, folded off the score, ready with Open, and a failure with its way out (item L27b)', async () => {
    test.setTimeout(150_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    await page.locator('#convert-dlg .dlg-head .b.ic').click();
    await page.locator('#file').setInputFiles('tests/fixtures/search-fixture.musicxml');
    const name = page.locator('.head .title-name');
    await expect(name).toContainText('search-fixture', { timeout: 30_000 });
    const [slip, small] = [page.locator('.cvp-slip'), page.locator('.cvp-small')];
    const line = slip.locator('.cvp-tile-line b:not([data-gone])');
    // The service as it says it: three before this one, then two, one, none, and the conversion
    let job: Record<string, unknown> = { state: 'queued', ahead: 3, wait_s: 90 };
    await page.route(`https://${HOST}/jobs/*`, async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      await route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { id: 'job', estimate_s: 40, elapsed_s: 5, pages: 1, engine: 'homr', ...job } });
    });
    await page.route(`https://${HOST}/jobs/*/result`, (route) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: SCORE }));
    const begin = async (name: string) => {
      await command(page);
      await choose(on, png('music sleep=100', name));
      await convert(on);
      await dialog.getByRole('button', { name: T.close, exact: true }).last().click();
      await expect(slip).toBeVisible();
    };
    await begin('valsa.png');
    await expect(line).toHaveText('3', { timeout: 15_000 });
    await expect(slip).toContainText('3 conversões antes da sua');
    job = { state: 'queued', ahead: 2, wait_s: 60 };
    await expect(line).toHaveText('2', { timeout: 10_000 });
    // (read aloud once, and not at each place)
    const said = page.locator('body > .vh[role=status]');
    await expect(said).toHaveText(T.stepWait);

    // While notes are written on a phone it folds by itself, off their keys, and comes back after
    await command(page, 'note-input');
    await expect(slip).toBeHidden();
    await expect(small).toBeVisible();
    await command(page, 'note-input');
    await page.keyboard.press('Escape');
    await expect(slip).toBeVisible();
    await expect(small).toBeHidden();

    // Folded: nothing over the score, and the place still goes down; every target is a finger's
    for (const b of await slip.getByRole('button').all()) {
      const box = (await b.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await slip.getByRole('button', { name: T.fold }).click();
    await expect(slip).toBeHidden();
    await expect(small).toBeFocused();
    for (const [width, height] of [[390, 664], [844, 390], [820, 1180], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const [button, score] = [(await small.boundingBox())!, (await page.locator('#score').boundingBox())!];
      expect(button.y + button.height, `${width}x${height}`).toBeLessThanOrEqual(score.y);
      expect(Math.min(button.width, button.height), `${width}x${height}`).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    job = { state: 'queued', ahead: 1, wait_s: 30 };
    await expect(small.locator('.cvp-tile-line b:not([data-gone])')).toHaveText('1', { timeout: 10_000 });
    await expect(small).toHaveAttribute('aria-label', `${T.unfold}: 1 conversão antes da sua`);
    const outline = [0.1, 0.2, 0.9, 0.2, 0.9, 0.3, 0.1, 0.3];
    job = { state: 'running', progress: { step: 'read', page: 1, pages: 1, count: [1, 1, 1, 1], at: [outline, outline, outline, outline], staff: 1, read: [0], left_s: 18 } };
    await expect(small).toHaveAttribute('aria-label', `${T.unfold}: ${T.reading}`, { timeout: 10_000 });
    await small.click();
    await expect(slip.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    await expect(slip).toContainText('20 segundos');
    await slip.getByRole('button', { name: T.fold }).click();

    // Ready, folded as it was left: said in the band, and nothing opens nor asks
    job = { state: 'done', result: { name: 'valsa.musicxml', bytes: 10 } };
    await expect(small).toContainText(T.readyShort, { timeout: 10_000 });
    await expect(said).toContainText('valsa');
    await expect(question).toBeHidden();
    await expect(slip).toBeHidden();
    await expect(name).toContainText('search-fixture');
    await small.click();
    await slip.getByRole('button', { name: T.openIt, exact: true }).click();
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 30_000 });
    await expect(name).toContainText('valsa');
    await expect(slip).toBeHidden();
    await expect(small).toBeHidden();

    // A failure is said there too, over nothing the person does, and its way out sends the same file again
    job = { state: 'failed', error: { code: 'internal' } };
    await begin('outra.png');
    await expect(slip).toContainText('Algo deu errado na conversão de ‘outra’', { timeout: 15_000 });
    await expect(page.locator('#cv-rate')).toHaveCount(0);
    await expect(question).toBeHidden();
    const before = posted();
    await slip.getByRole('button', { name: T.retry }).click();
    await expect.poll(posted).toBe(before + 1);
    // (with the window open, it is the question it was)
    await expect(question).toContainText('Algo deu errado', { timeout: 15_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(slip).toBeHidden();
    await on.done();
  });

  test('a conversion cancelled at each moment leaves nothing on the service, and another can start at once', async () => {
    serve({ UPLOAD_GRACE_S: '600' });
    const on = await open();
    const { page, context } = on;
    // While it is choosing where to convert (this browser can convert a PDF itself, and asks the service for its line):
    // the file never leaves
    let asked = false;
    await page.route(`https://${HOST}/health`, async (route) => {
      asked = true;
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue().catch(() => {});
    });
    await choose(on, pdf('music sleep=4000'));
    await convert(on);
    await expect(status(on)).toHaveText(T.preparing);
    await expect.poll(() => asked).toBe(true);
    await cancel(on);
    await page.waitForTimeout(4000);
    expect(posted()).toBe(0);
    await page.unroute(`https://${HOST}/health`);

    // While it is being sent
    const network = await context.newCDPSession(page);
    await network.send('Network.enable');
    await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: 1e6, uploadThroughput: 200_000 });
    await choose(on, pdf('music', 'grande.pdf', 3_000_000));
    await convert(on);
    await expect(status(on)).toHaveText(T.sending);
    await expect(on.dialog.locator('.cvp-detail')).toHaveText(/^[1-9]\d?%$/, { timeout: 15_000 });
    await cancel(on);
    await expect.poll(kept).toEqual([]);
    await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    // While it converts; and the next one is taken at once
    await choose(on, pdf('music sleep=60000'));
    await convert(on);
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await cancel(on);
    await expect.poll(kept, { timeout: 15_000 }).toEqual([]);
    await choose(on, pdf('music sleep=100', 'outra.pdf'));
    await convert(on);
    await expect(page.getByRole('tab', { name: /outra\.musicxml/ })).toBeVisible({ timeout: 30_000 });
    await on.done();
  });

  test('says in words each refusal and each failure, and keeps the files chosen', async () => {
    test.setTimeout(180_000);
    serve({ DAILY_UNITS_PER_DEVICE: '40', TIMEOUT_MIN_S: '1', TIMEOUT_FACTOR: '0', UPLOAD_GRACE_S: '29', UPLOAD_MIN_BYTES_PER_S: '400000' });
    const on = await open();
    const { page, context, dialog, question } = on;
    const say = async (files: Given | Given[], title: string, text: string | RegExp, within = 20_000) => {
      if ((await dialog.getAttribute('data-page')) === 'chosen') {
        await dialog.getByRole('button', { name: T.back }).click();
        await question.getByRole('button', { name: T.yesBack }).click();
        await expect(question).toHaveCount(0);
        await expect(dialog).toHaveAttribute('data-page', 'select');
      }
      await choose(on, files);
      if ([files].flat()[0].name.endsWith('.wav')) await dialog.getByRole('radio').first().check();
      await convert(on);
      await expect(question).toContainText(title, { timeout: within });
      await expect(question).toContainText(text);
      // (never a code of the service's)
      expect(await question.innerText()).not.toMatch(/[a-z]+_[a-z]+/);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(question).toHaveCount(0);
      await expect(dialog).toHaveAttribute('data-page', 'chosen');
      await expect(dialog.locator('.cv-file')).toHaveCount([files].flat().length);
    };
    await say(pdf('pages=14'), T.tooManyPagesT, '14 páginas');
    await say(pdf('broken'), T.unreadableT, T.unreadable);
    await say({ ...pdf(''), buffer: Buffer.from('a letter') }, T.unsupportedT, T.unsupported);
    await say(png('w=10000 h=9000'), T.imageTooLargeT, '60 megapixels');
    await say(wav('seconds=1200'), T.tooLongT, '20 minutos');
    // The conversion itself: no music found, broken, stopped for taking too long
    await say(pdf('exit=2'), T.noMusicT, /não achou pautas com notas em ‘coral’/);
    await say(wav('exit=2'), T.noMusicT, /não ouviu notas em ‘som’/);
    await say([png('exit=1', '1.png'), png('', '2.png')], T.failedT, /Algo deu errado na conversão de ‘1’/);
    await say(pdf('sleep=60000'), T.failedT, /demorou demais/);
    // More pages than what is left today, and then nothing left
    const jobs = service!.jobs as unknown as Jobs;
    const { key } = service!.jobs.all.values().next().value as Job;
    for (const units of [9, 9, 9]) jobs.add({ id: `x${units}${Math.random()}`, key, engine: 'homr', pages: units, category: 'pdf', dir: '' });
    for (const job of [...jobs.line]) jobs.finish(job, 'cancelled');
    // (where the app cannot convert by itself, as on a phone)
    await page.route('**/homr/files.json*', (route) => route.fulfill({ status: 404 }));
    await say(pdf('pages=10'), T.unitsT, /10.*hoje/s);
    await page.unroute('**/homr/files.json*');
    // Where it can, it converts here what the service has no room for (item L28): this one is no real PDF, and it is here
    // that it is found out
    const here = page.waitForRequest('**/homr.html*');
    await say(pdf('pages=10'), T.unreadableT, T.unreadable, 60_000);
    await here;
    // Too slow to be worth waiting for: cut by the service
    const network = await context.newCDPSession(page);
    await network.send('Network.enable');
    await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: 1e6, uploadThroughput: 100_000 });
    await say(pdf('music', 'grande.pdf', 4_000_000), T.slowT, T.slow, 80_000);
    await network.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    // The service down
    await service!.close();
    service = null;
    await page.route(`https://${HOST}/health`, (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: { ok: true, queued: 0, running: 0 } }));
    await say(pdf('music'), T.awayT, T.away);
    await context.setOffline(true);
    await say(pdf('music'), T.offlineT, T.offline);
    await context.setOffline(false);
    await on.done();
  });

  test('an upload that stops in the middle, with nothing said by the service, is told as slow (item L23p)', async () => {
    test.setTimeout(120_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    await choose(on, pdf('music', 'grande.pdf', 40_000_000));
    // A service that answers its other addresses, and takes the upload without ever reading it
    const real = service!.server.emit.bind(service!.server);
    service!.server.emit = ((name: string, req: { method: string } | undefined, res: never) => (req?.method === 'POST' ? true : real(name, req as never, res))) as never;
    await convert(on);
    await expect(status(on)).toHaveText(T.sending);
    await expect(question).toContainText(T.slowT, { timeout: 60_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await expect(page.locator('.cvp-slip')).toBeHidden();
    await on.done();
  });

  // --- Item L43d: a sending that comes broken, as one person's iPad did, in WebKit and in Chromium

  /** WebKit has no way to be told where an address is, so it goes by a proxy which only knows this one. */
  async function openWebkit(kind = webkit): Promise<{ safari: Browser; close(): Promise<void> }> {
    const { port } = https.address() as { port: number };
    const proxy = createHttp((_, res) => res.writeHead(502).end());
    proxy.on('connect', (req, socket) => {
      socket.on('error', () => {});
      if (req.url !== `${HOST}:443`) return void socket.end('HTTP/1.1 502 Not here\r\n\r\n');
      const to = connect(port, '127.0.0.1', () => {
        socket.write('HTTP/1.1 200 OK\r\n\r\n');
        to.pipe(socket).pipe(to);
      });
      to.on('error', () => socket.destroy());
    });
    await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done));
    const safari = await kind.launch({ proxy: { server: `http://127.0.0.1:${(proxy.address() as { port: number }).port}`, bypass: '127.0.0.1,localhost' } });
    return {
      safari,
      async close() {
        await safari.close();
        proxy.closeAllConnections();
        proxy.close();
      },
    };
  }
  const BAD = JSON.stringify({ error: 'bad_request', message: '' });
  const SENDS = ['POST /jobs', 'POST /jobs?again=1'];
  const sends = () => requests.filter((r) => r.startsWith('POST /jobs'));

  // Item L74: the sound of a video, taken here. The videos are of tests/fixtures/video-sound/ (a tone at 440 Hz on the left, at
  // 660 on the right, for 3 seconds); what each is and what is read of it, in tests/unit/leveVideoSound.test.ts.
  const video = (name: string, called = name): Given => ({ name: called, mimeType: name.endsWith('webm') ? 'video/webm' : name.endsWith('mov') ? 'video/quicktime' : 'video/mp4', buffer: readFileSync(`tests/fixtures/video-sound/${name}`) });
  const MIDI = Buffer.from('4d546864000000060000000101e04d54726b0000000d00903c508f00803c0000ff2f00', 'hex');
  /** How loud a tone is in half a second of the WAV file sent, and what its header says */
  const soundOf = (body: Buffer) => {
    const from = body.indexOf('RIFF');
    const rate = body.readUInt32LE(from + 24);
    const pcm = Array.from({ length: rate / 2 }, (_, i) => body.readInt16LE(from + 44 + (Math.floor(rate / 4) + i) * 2) / 32768);
    const tone = (hz: number) => (2 * Math.hypot(...[Math.cos, Math.sin].map((f) => pcm.reduce((sum, v, i) => sum + v * f((2 * Math.PI * hz * i) / rate), 0)))) / pcm.length;
    return { channels: body.readUInt16LE(from + 22), bits: body.readUInt16LE(from + 34), rate, seconds: body.readUInt32LE(from + 40) / 2 / rate, tones: [440, 660, 550].map((hz) => Math.round(tone(hz) * 100) / 100) };
  };
  for (const name of ['webkit', 'chromium'] as const) {
    test(`only the sound of a video is sent, and it becomes a score, in ${name} (item L74)`, async () => {
      test.setTimeout(180_000);
      const own = name === 'webkit' ? await openWebkit() : null;
      serve({ DAILY_JOBS_PER_DEVICE: '20' });
      const bodies: Buffer[] = [];
      between = ({ body, pass, answer }) => {
        bodies.push(body);
        void pass(body).then((from) => answer(from.status, from.body));
      };
      const on = await open(true, own?.safari ?? browser);
      const { page, dialog } = on;
      // (Playwright's WebKit for Windows has no Web Audio; GitHub's, on Linux, does, as Safari)
      const sounds = await page.evaluate(() => typeof OfflineAudioContext === 'function');
      if (sounds) {
        await page.route(`https://${HOST}/jobs/*/result`, (route) => route.fulfill({ status: 200, contentType: 'audio/midi', headers: { 'Access-Control-Allow-Origin': '*' }, body: MIDI }));
        for (const file of ['phone.mp4', 'iphone.mov', 'live.mp4', 'browser.webm', 'camera.mov']) {
          if (!(await dialog.isVisible())) await command(page);
          await choose(on, video(file, `IMG ${file}`));
          await expect(dialog.getByRole('listitem').filter({ hasText: `IMG ${file}` })).toBeVisible();
          await expect(dialog).toContainText(T.videoNote);
          // (on a phone, what plays in it is asked in view, and no keyboard comes up over it for the name)
          await expect(dialog.getByRole('radio').first()).toBeFocused();
          await expect(dialog.getByRole('listitem').first()).toBeInViewport();
          await dialog.getByRole('radio').first().check();
          await convert(on);
          await expect(page.getByRole('heading', { level: 1, name: new RegExp(`IMG ${file.split('.')[0]}`) })).toBeVisible({ timeout: 40_000 });
          const body = bodies.at(-1)!;
          expect(body.includes(`filename="IMG ${file.split('.')[0]}.wav"`)).toBe(true);
          expect(['ftyp', 'avc1', 'V_VP8'].filter((of) => body.includes(of)), file).toEqual([]);
          const wav = soundOf(body);
          expect([wav.channels, wav.bits, wav.rate], file).toEqual([1, 16, 44100]);
          expect(Math.abs(wav.seconds - (file === 'camera.mov' ? 1 : 3)), file).toBeLessThan(0.3);
          if (file !== 'camera.mov') {
            // (both channels, each at half: 0.3 and 0.2)
            expect(Math.abs(wav.tones[0] - 0.15), file).toBeLessThan(0.02);
            expect(Math.abs(wav.tones[1] - 0.1), file).toBeLessThan(0.02);
            expect(wav.tones[2], file).toBeLessThan(0.02);
          }
        }
        expect(bodies).toHaveLength(5);
      }
      await on.done();
      await own?.close();
      test.skip(!sounds, 'this WebKit has no Web Audio');
    });
  }

  test('a video with no sound, too long, too large or that cannot be read is said before anything is sent, and it can be stopped (item L74)', async () => {
    serve({ TRANSKUN_MAX_SECONDS: '1' }); // (and a second over it is let pass)
    const on = await open();
    const { page, dialog, question } = on;
    await expect.poll(() => requests.includes('GET /limits')).toBe(true);
    const input = dialog.locator('input[type=file][multiple]');
    const said = async (file: Given, title: string, text: string) => {
      await input.setInputFiles(file);
      await expect(question).toContainText(title);
      await expect(question).toContainText(text);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(question).toHaveCount(0);
      await expect(dialog).toHaveAttribute('data-page', 'select');
    };
    await said(video('nosound.mp4'), T.videoSilentT, T.videoSilent);
    await said(video('phone.mp4'), T.videoLongT, '1 minuto');
    await said({ ...video('phone.mp4'), buffer: video('phone.mp4').buffer.subarray(0, 9000) }, T.unreadableT, T.videoUnreadable);
    await said({ ...video('phone.mp4'), name: 'nota.mov', buffer: Buffer.from('a letter by the name of a video') }, T.unreadableT, T.videoUnreadable);
    await page.unrouteAll();
    // Silence from its beginning to its end
    await service!.close();
    serve();
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await command(page);
    await said(video('mute.mp4'), T.videoSilentT, T.videoSilent);

    // The formats, where they are said, and the picker's
    await dialog.getByRole('button', { name: T.requirements }).click();
    await expect(dialog.locator('.cv-req-list')).toContainText('MP4, MOV, M4V, WEBM');
    expect(await input.getAttribute('accept')).toContain('.mp4,.mov,.m4v,.webm');

    // Large, by its size alone; and stopped while it is taken: the first page again, and the sound that comes late goes nowhere
    await page.evaluate(() => {
      const [large, slow] = ['grande.mp4', 'lento.mp4'].map((name) => new File(['x'], name, { type: 'video/mp4' }));
      Object.defineProperty(large, 'size', { value: 5 * 1024 ** 3 });
      const never = new File(['x'.repeat(100)], 'x');
      never.arrayBuffer = () => new Promise(() => {});
      Object.defineProperty(slow, 'slice', { value: () => never });
      Object.assign(window, { large, slow });
    });
    const drop = (which: 'large' | 'slow') =>
      page.evaluate((key) => {
        const event = new DragEvent('drop', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: { files: [(window as unknown as Record<string, File>)[key]], types: ['Files'] } });
        document.querySelector('#convert-dlg')!.dispatchEvent(event);
      }, which);
    await drop('large');
    await expect(question).toContainText(T.tooLargeT);
    await expect(question).toContainText('4 GB');
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(question).toHaveCount(0);
    for (const how of ['button', 'Escape'] as const) {
      await drop('slow');
      await expect(dialog).toHaveAttribute('data-page', 'sound');
      await expect(status(on)).toHaveText(T.videoTaking);
      await expect(dialog.getByRole('progressbar', { name: T.videoTaking })).toBeVisible();
      if (how === 'button') await dialog.getByRole('button', { name: T.cancel, exact: true }).click();
      else {
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await command(page);
      }
      await expect(dialog).toHaveAttribute('data-page', 'select');
    }
    expect(posted()).toBe(0);
    await on.done();
  });

  // Item L77: an M4A as a phone's voice recorder writes it (recorder.m4a, the sound of phone.mp4 as it is) and an AAC alone
  // (loose.aac, its frames) go the same way; one in Apple Lossless too, where the browser decodes it.
  const sound = (name: string, called = name): Given => ({ name: called, mimeType: name.endsWith('aac') ? 'audio/aac' : 'audio/mp4', buffer: readFileSync(`tests/fixtures/video-sound/${name}`) });
  for (const name of ['webkit', 'firefox', 'chromium'] as const) {
    test(`an M4A of a voice recorder and an AAC become a score, in ${name} (item L77)`, async () => {
      test.setTimeout(180_000);
      test.skip(name === 'firefox' && !existsSync(firefox.executablePath()), 'Firefox is not installed here');
      const own = name === 'chromium' ? null : await openWebkit(name === 'webkit' ? webkit : firefox);
      serve({ DAILY_JOBS_PER_DEVICE: '20' });
      const bodies: Buffer[] = [];
      between = ({ body, pass, answer }) => {
        bodies.push(body);
        void pass(body).then((from) => answer(from.status, from.body));
      };
      // (Playwright's Firefox has no phone)
      const on = await open(name !== 'firefox', own?.safari ?? browser);
      const { page, dialog, question } = on;
      const sounds = await page.evaluate(() => typeof OfflineAudioContext === 'function');
      // (on Windows, an antivirus may stop Firefox at the certificate made here: there it goes as far as Convert)
      const reached = process.platform !== 'win32' || (await page.evaluate((host) => fetch(`https://${host}/limits`).then((a) => a.ok, () => false), HOST));
      let read = 0;
      if (sounds) {
        await page.route(`https://${HOST}/jobs/*/result`, (route) => route.fulfill({ status: 200, contentType: 'audio/midi', headers: { 'Access-Control-Allow-Origin': '*' }, body: MIDI }));
        for (const [file, called] of [['recorder.m4a', 'Nova Gravação 7.m4a'], ['loose.aac', 'coro.AAC'], ['lossless.m4a', 'sem perdas.m4a']]) {
          const title = called.replace(/\.\w+$/, '');
          if (!(await dialog.isVisible())) await command(page);
          await dialog.locator('input[type=file][multiple]').setInputFiles(sound(file, called));
          await expect(page.locator('#convert-dlg[data-page=chosen], #ask-dlg[open]').first()).toBeVisible();
          // (Apple Lossless, where the browser does not have it)
          if (file === 'lossless.m4a' && (await question.isVisible())) {
            await expect(question).toContainText(T.losslessT);
            await expect(question).toContainText(T.lossless);
            break;
          }
          await expect(dialog.getByRole('listitem').filter({ hasText: called })).toBeVisible();
          // (what is said of a picture is only of a video)
          await expect(dialog).not.toContainText(T.videoNote);
          read += 1;
          if (!reached) {
            await dialog.getByRole('button', { name: `${T.remove}: ${called}` }).click();
            await question.getByRole('button', { name: T.yesBack }).click();
            await expect(dialog).toHaveAttribute('data-page', 'select');
            continue;
          }
          await dialog.getByRole('radio').first().check();
          await convert(on);
          await expect(page.getByRole('heading', { level: 1, name: new RegExp(title) })).toBeVisible({ timeout: 40_000 });
          const body = bodies.at(-1)!;
          expect(body.includes(`filename="${title}.wav"`), file).toBe(true);
          expect(body.includes('ftyp'), file).toBe(false);
          const wav = soundOf(body);
          expect([wav.channels, wav.bits, wav.rate], file).toEqual([1, 16, 44100]);
          expect(Math.abs(wav.seconds - 3), file).toBeLessThan(0.3);
          expect(Math.abs(wav.tones[0] - 0.15), file).toBeLessThan(0.02);
          expect(Math.abs(wav.tones[1] - 0.1), file).toBeLessThan(0.02);
          expect(wav.tones[2], file).toBeLessThan(0.02);
        }
        expect(read).toBeGreaterThanOrEqual(2);
        expect(bodies).toHaveLength(reached ? read : 0);
        console.log(`item L77, ${name}: Apple Lossless ${read === 3 ? 'read' : 'not read, and said'}`);
      }
      await on.done();
      await own?.close();
      test.skip(!sounds, 'this WebKit has no Web Audio');
    });
  }

  test('an M4A or an AAC that cannot be converted is said before anything is sent (item L77)', async () => {
    serve({ TRANSKUN_MAX_SECONDS: '1' });
    const on = await open();
    const { page, dialog, question } = on;
    await expect.poll(() => requests.includes('GET /limits')).toBe(true);
    const input = dialog.locator('input[type=file][multiple]');
    const said = async (file: Given, title: string, text: string) => {
      await input.setInputFiles(file);
      await expect(question).toContainText(title);
      await expect(question).toContainText(text);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(question).toHaveCount(0);
      await expect(dialog).toHaveAttribute('data-page', 'select');
    };
    for (const file of ['recorder.m4a', 'loose.aac']) await said(sound(file), T.tooLongT, '1 minuto');
    await said({ ...sound('recorder.m4a'), buffer: sound('recorder.m4a').buffer.subarray(0, 9000) }, T.unreadableT, T.audioUnreadable);
    await said({ ...sound('loose.aac'), buffer: Buffer.from('a letter by the name of an audio') }, T.unreadableT, T.audioUnreadable);
    await said({ ...sound('recorder.m4a'), buffer: Buffer.alloc(0) }, T.notHandedT, T.notHanded);
    const locked = sound('recorder.m4a', 'comprada.m4p');
    locked.buffer.write('drms', locked.buffer.indexOf('mp4a', locked.buffer.indexOf('stsd')), 'latin1');
    await said(locked, T.protectedT, T.protected);
    const large = await page.evaluate(() => {
      const file = new File(['x'], 'grande.m4a', { type: 'audio/mp4' });
      Object.defineProperty(file, 'size', { value: 51 * 1024 ** 2 });
      const event = new DragEvent('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { files: [file], types: ['Files'] } });
      return document.querySelector('#convert-dlg')!.dispatchEvent(event);
    });
    expect(large).toBe(false);
    await expect(question).toContainText(T.tooLargeT);
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(question).toHaveCount(0);

    // The formats, where they are said; and the picker's, with the photo, the PDF and the video still in it
    await dialog.getByRole('button', { name: T.requirements }).click();
    await expect(dialog.locator('.cv-req-list')).toContainText('MP3, WAV, FLAC, M4A, AAC');
    expect(await input.getAttribute('accept')).toBe('.pdf,.png,.jpg,.jpeg,.mp3,.wav,.flac,.m4a,.aac,.mp4,.mov,.m4v,.webm');

    // While it is read: what of, and nothing about a picture
    await page.evaluate(() => {
      const slow = new File(['x'.repeat(100)], 'lento.m4a', { type: 'audio/mp4' });
      const never = new File(['x'.repeat(100)], 'x');
      never.arrayBuffer = () => new Promise(() => {});
      Object.defineProperty(slow, 'slice', { value: () => never });
      const event = new DragEvent('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { files: [slow], types: ['Files'] } });
      document.querySelector('#convert-dlg')!.dispatchEvent(event);
    });
    await expect(dialog).toHaveAttribute('data-page', 'sound');
    await expect(status(on)).toHaveText(T.audioTaking);
    await expect(dialog.getByRole('progressbar', { name: T.audioTaking })).toBeVisible();
    await expect(dialog).not.toContainText(T.videoNote);
    await dialog.getByRole('button', { name: T.cancel, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');
    expect(posted()).toBe(0);
    await on.done();

    // Silence from its beginning to its end
    await service!.close();
    serve();
    const again = await open();
    await again.dialog.locator('input[type=file][multiple]').setInputFiles({ ...sound('recorder.m4a', 'mudo.m4a'), buffer: video('mute.mp4').buffer });
    await expect(again.question).toContainText(T.audioSilentT);
    await expect(again.question).toContainText(T.audioSilent);
    expect(posted()).toBe(0);
    await again.done();
  });

  for (const name of ['webkit', 'chromium'] as const) {
    test(`a first sending that comes broken ends in a score, with nothing done by the person, in ${name} (item L43d)`, async () => {
      test.setTimeout(240_000);
      // (the service counts by the day, in UTC, and what is counted here is of one day)
      const toMidnight = 86_400_000 - (Date.now() % 86_400_000);
      if (toMidnight < 60_000) await new Promise((done) => setTimeout(done, toMidnight + 1000));
      const own = name === 'webkit' ? await openWebkit() : null;
      serve({ DAILY_JOBS_PER_DEVICE: '20' });
      const on = await open(true, own?.safari ?? browser);
      const { page, dialog, question } = on;
      const jobs = () => service!.jobs.all.size;
      const said: string[] = [];
      await page.exposeFunction('heard', (text: string) => said.push(text));
      await page.evaluate(() => {
        const status = document.querySelector('#convert-dlg')!;
        new MutationObserver(() => {
          for (const s of status.querySelectorAll('[role=status]')) (window as unknown as { heard(t: string): void }).heard(s.textContent!);
        }).observe(status, { subtree: true, childList: true, characterData: true });
      });
      const goes = async (file: Given, tab: string) => {
        requests = [];
        said.length = 0;
        const before = jobs();
        if (!(await dialog.isVisible())) await command(page);
        await choose(on, file);
        await convert(on);
        await expect(page.getByRole('heading', { level: 1, name: new RegExp(tab) })).toBeVisible({ timeout: 40_000 });
        await expect(question).toHaveCount(0);
        expect(sends()).toEqual(SENDS);
        expect(jobs()).toBe(before + 1);
        expect(said).toContain(T.sendingAgain);
        await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();
      };
      // What the first one has: nothing; its first half; a file cut in a form that is whole; and what no service of ours says
      type Way = (body: Buffer) => Buffer;
      const cutFile: Way = (body) => {
        const at = body.indexOf('%PDF-1.7');
        return Buffer.concat([body.subarray(0, at + 9), body.subarray(body.indexOf('\r\n--', at))]);
      };
      const ways: [string, Way][] = [['vazio', () => Buffer.alloc(0)], ['cortado', (body) => body.subarray(0, body.length >> 1)], ['trocado', cutFile]];
      for (const [tab, way] of ways) {
        between = async ({ body, n, pass, answer }) => {
          const { status: code, body: back } = await pass(n === 1 ? way(body) : body);
          answer(code, back);
        };
        await goes(pdf('music', `${tab}.pdf`, 200_000), tab);
      }
      between = async ({ body, n, pass, answer }) => (n === 1 ? answer(400, '<html>Bad Request</html>') : pass(body).then((r) => answer(r.status, r.body)));
      await goes(png('music', 'foto.png'), 'foto');
      // The first did come, and the app was told it had not: the same conversion, and not two
      between = async ({ body, n, pass, answer }) => {
        const real = await pass(body);
        if (n === 1) answer(400, BAD);
        else answer(real.status, real.body);
      };
      await goes(pdf('music sleep=1500', 'chegou.pdf'), 'chegou');
      const { recusados, reenvios, envios } = await today();
      expect([recusados.envio, reenvios, envios]).toEqual([3, { chegou: 4, ja_estava: 1 }, { vazio: 1, quebrado: 1, tamanho: 1 }]);
      const { today: left } = (await (await fetch(`http://127.0.0.1:${(service!.server.address() as { port: number }).port}/limits`)).json()) as { today: { jobs: number } };
      expect(left.jobs).toBe(5);

      // Always broken: sent twice and no more, said with what to do, the file still there; and Retry is one more try
      requests = [];
      between = ({ answer }) => answer(400, BAD);
      await command(page);
      await choose(on, pdf('music', 'nunca.pdf'));
      await convert(on);
      await expect(question).toContainText(T.brokenT, { timeout: 20_000 });
      await expect(question).toContainText(T.broken);
      expect(sends()).toEqual(SENDS);
      between = null;
      await question.getByRole('button', { name: T.retry }).click();
      await expect(page.getByRole('heading', { level: 1, name: /nunca/ })).toBeVisible({ timeout: 40_000 });
      expect(sends()).toEqual([...SENDS, 'POST /jobs']);
      await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();

      // Refused for what it is: sent once
      for (const [file, title] of [[pdf('pages=14'), T.tooManyPagesT], [pdf('broken'), T.unreadableT], [{ ...pdf(''), buffer: Buffer.from('a letter') }, T.unsupportedT]] as const) {
        requests = [];
        await command(page);
        await choose(on, file);
        await convert(on);
        await expect(question).toContainText(title, { timeout: 20_000 });
        expect(sends()).toEqual(['POST /jobs']);
        await question.getByRole('button', { name: T.ok, exact: true }).click();
        await dialog.locator('.dlg-head .b.ic').click();
        await question.getByRole('button', { name: T.yesCancel }).click();
        await expect(dialog).toBeHidden();
      }

      // A file cut on the disk after it was chosen, which WebKit would send as it is now: nothing goes, and what to do is said
      requests = [];
      const disk = join(work, 'na nuvem.pdf');
      writeFileSync(disk, pdf('music', '', 300_000).buffer);
      await command(page);
      await dialog.locator('input[type=file][multiple]').setInputFiles(disk);
      await expect(dialog).toHaveAttribute('data-page', 'chosen');
      await page.waitForTimeout(1100);
      truncateSync(disk, 100_000);
      await convert(on);
      await expect(question).toContainText(T.notHandedT, { timeout: 20_000 });
      await expect(question).toContainText(T.notHanded);
      expect(sends()).toEqual([]);
      // (within the phone's screen, the two ways out to the touch)
      for (const out of await question.getByRole('button').all()) expect((await out.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(dialog.locator('.cv-file')).toHaveCount(1);
      await on.done();
      await own?.close();
    });
  }
  /** The sums of the day, as the service has them for who has the token */
  const today = async () => {
    await expect.poll(() => existsSync(join(work, 'feedback', 'totais.json')), { timeout: 10_000 }).toBe(true);
    let last = '';
    await expect(() => {
      const now = readFileSync(join(work, 'feedback', 'totais.json'), 'utf8');
      const same = now === last;
      last = now;
      expect(same).toBe(true);
    }).toPass({ intervals: [6000], timeout: 30_000 });
    return Object.values(JSON.parse(last))[0] as Record<'recusados' | 'reenvios' | 'envios', Record<string, number>>;
  };

  test('an answer lost on the way: one conversion, also when the browser sends it again by itself, and Retry finds it there (item L43d)', async () => {
    serve();
    const on = await open(true);
    const { page, question } = on;
    // Chromium, over a connection it had open, repeats the request: the person sees nothing of it
    between = async ({ body, n, pass, answer }) => {
      const real = await pass(body);
      if (n === 1) https.closeAllConnections();
      else answer(real.status, real.body);
    };
    await choose(on, pdf('music sleep=1000', 'um.pdf'));
    await convert(on);
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 40_000 });
    expect(sends()).toEqual(['POST /jobs', 'POST /jobs']);
    expect(service!.jobs.all.size).toBe(1);
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();
    // Broken every time: said, and not sent again by the app
    requests = [];
    between = async ({ body, again, pass, answer }) => {
      const real = await pass(body);
      if (again) answer(real.status, real.body);
      else https.closeAllConnections();
    };
    await command(page);
    await choose(on, pdf('music sleep=1000', 'dois.pdf'));
    await convert(on);
    await expect(question).toContainText(T.awayT, { timeout: 20_000 });
    expect(new Set(sends())).toEqual(new Set(['POST /jobs']));
    await question.getByRole('button', { name: T.retry }).click();
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 40_000 });
    expect(sends().at(-1)).toBe(SENDS[1]);
    expect(service!.jobs.all.size).toBe(2);
    await on.done();
  });

  // --- Item L63: the service restarts, and what it was converting goes again by itself

  /** The service stopped, with what it had in its folders, and begun again: a line with nobody in it */
  async function goDown(answers = 0): Promise<void> {
    front = answers;
    const old = work;
    await service!.close();
    service = null;
    rmSync(old, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  function comeBack(env: Record<string, string> = {}): void {
    const before = requests;
    serve(env);
    requests = before;
  }
  /** Every text the window says as it goes, also the ones that are there for a moment */
  async function heard(page: Page): Promise<string[]> {
    const said: string[] = [];
    await page.exposeFunction('heard', (text: string) => said.push(text));
    await page.evaluate(() => {
      const dialog = document.querySelector('#convert-dlg')!;
      new MutationObserver(() => {
        for (const s of dialog.querySelectorAll('[role=status]')) (window as unknown as { heard(t: string): void }).heard(s.textContent!);
      }).observe(dialog, { subtree: true, childList: true, characterData: true });
    });
    return said;
  }
  const asksFor = (what: string) => requests.filter((r) => r.startsWith(what)).length;

  test('the service restarts, away for over a minute, with one being read and another in the line, its window closed: each goes again by itself, once (item L63)', async () => {
    test.setTimeout(180_000);
    serve();
    const reading = await open(true);
    const inLine = await open(true);
    await reading.page.clock.install();
    await inLine.page.clock.install();
    const said = await heard(reading.page);
    await choose(reading, pdf('music sleep=6000', 'lendo.pdf'));
    await convert(reading);
    await expect(status(reading)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await choose(inLine, png('music sleep=1000', 'na fila.png'));
    await convert(inLine);
    await expect(status(inLine)).toContainText('1 conversão', { timeout: 15_000 });
    await inLine.dialog.getByRole('button', { name: T.close, exact: true }).last().click();
    const slip = inLine.page.locator('.cvp-slip');
    await expect(slip).toContainText('1 conversão antes da sua');

    // Away: a page of what is in front of it, first as an error and then as something not found, for a minute and a half
    await goDown(502);
    await expect(status(reading)).toHaveText(T.reconnecting, { timeout: 20_000 });
    await expect(slip).toContainText(T.reconnecting, { timeout: 20_000 });
    front = 404;
    for (const { page } of [reading, inLine]) {
      const asked = asksFor('GET /jobs/');
      await page.clock.fastForward(90_000);
      await expect.poll(() => asksFor('GET /jobs/'), { timeout: 20_000 }).toBeGreaterThan(asked);
    }
    await expect(status(reading)).toHaveText(T.reconnecting);
    await expect(slip).toContainText(T.reconnecting);
    for (const { question } of [reading, inLine]) await expect(question).toBeHidden();
    expect(sends()).toEqual(['POST /jobs', 'POST /jobs']);

    comeBack();
    for (const { page } of [reading, inLine]) await page.clock.fastForward(20_000);
    await expect(reading.dialog.getByRole('listitem').first()).toContainText(T.sentAgain, { timeout: 30_000 });
    expect(said).toContain(T.sendingLost);
    // (each its own score)
    await expect(reading.page.getByRole('heading', { level: 1, name: /lendo/ })).toBeVisible({ timeout: 40_000 });
    await slip.getByRole('button', { name: T.openIt, exact: true }).click({ timeout: 40_000 });
    await expect(inLine.page.getByRole('heading', { level: 1, name: /na fila/ })).toBeVisible({ timeout: 30_000 });
    expect(sends()).toEqual(Array(4).fill('POST /jobs'));
    expect(service!.jobs.all.size).toBe(2);
    expect(kept()).toEqual([]);
    await reading.done();
    await inLine.done();
  });

  test('the service restarts as soon as the files are there, and again while they go: the same choices, and one conversion (item L63)', async () => {
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page, dialog, question } = on;
    const said = await heard(page);
    const N = INSTRUMENT_NAMES.pt;
    await expect.poll(() => requests.includes('GET /limits')).toBe(true);
    await choose(on, wav('music chose=used sleep=1000', 'quarteto.wav'));
    await dialog.getByRole('radio', { name: T.sourceOther }).check();
    await dialog.getByRole('button', { name: T.insAsk }).click();
    await dialog.getByRole('checkbox', { name: N.violin, exact: true }).check();
    const forms: string[] = [];
    const field = (body: Buffer, name: string) => new RegExp(`name="${name}"\r\n\r\n([^\r]*)`).exec(body.toString('latin1'))?.[1];
    let down: Promise<void> | null = null;
    between = async ({ body, n, pass, answer }) => {
      forms.push(`${field(body, 'engine')} ${field(body, 'instruments')} ${field(body, 'bytes')}`);
      const real = await pass(body);
      // (the first: there, and gone; the second: a page in place of the answer, though it came; the third is the second again)
      if (n === 2) return answer(502, '<!doctype html><title>Bad gateway</title>');
      answer(real.status, real.body);
      if (n === 1) down = goDown(502);
    };
    await convert(on);
    await expect.poll(() => !!down, { timeout: 20_000 }).toBe(true);
    await down;
    comeBack();
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
    await expect(question).toHaveCount(0);
    expect(sends()).toEqual(['POST /jobs', 'POST /jobs', 'POST /jobs?again=1']);
    expect(new Set(forms)).toEqual(new Set([`mt3 violin ${forms[0].split(' ')[2]}`]));
    expect(service!.jobs.all.size).toBe(1);
    expect(said).toContain(T.sendingLost);
    expect(said).toContain(T.reconnecting);
    await on.done();
  });

  test('given up while the service is away, nothing goes when it is back; away for too long, it is said, and Retry sends (item L63)', async () => {
    test.setTimeout(180_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    await page.clock.install();
    const begin = async (name: string) => {
      requests = [];
      if (!(await dialog.isVisible())) await command(page);
      await choose(on, pdf('music sleep=5000', name));
      await convert(on);
      await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    };
    const quiet = async () => {
      await page.clock.fastForward(60_000);
      await page.waitForTimeout(1500);
      expect(asksFor('POST /jobs')).toBe(1);
      expect(kept()).toEqual([]);
    };
    // While it is asked how it goes
    await begin('um.pdf');
    await goDown();
    await expect(status(on)).toHaveText(T.reconnecting, { timeout: 20_000 });
    await cancel(on);
    comeBack();
    await quiet();

    // Once it is known to be lost, and the files wait to go again (the POST does not get there: one try, and no job)
    await begin('dois.pdf');
    await page.route(`https://${HOST}/jobs*`, (route) => (route.request().method() === 'POST' ? route.abort() : route.fallback()));
    let tries = 0;
    page.on('request', (r) => void (r.method() === 'POST' && r.url().includes('/jobs') && (tries += 1)));
    await goDown();
    comeBack();
    await expect(status(on)).toHaveText(T.reconnecting, { timeout: 20_000 });
    await expect.poll(() => tries, { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
    await cancel(on);
    await page.unroute(`https://${HOST}/jobs*`);
    await quiet();

    // Ten minutes with nobody there: said as today, with the file and Retry
    await begin('tres.pdf');
    tries = 0;
    await goDown();
    comeBack();
    await page.route(`https://${HOST}/jobs*`, (route) => (route.request().method() === 'POST' ? route.abort() : route.fallback()));
    await expect.poll(() => tries, { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
    await expect(async () => {
      await page.clock.fastForward(20_000);
      await expect(question).toContainText(T.awayT, { timeout: 300 });
    }).toPass({ timeout: 60_000 });
    // (each wait longer than the one before: some 30 tries in ten minutes, and not 200)
    expect(tries).toBeLessThan(45);
    await page.unroute(`https://${HOST}/jobs*`);
    await question.getByRole('button', { name: T.retry }).click();
    await expect(page.getByRole('heading', { level: 1, name: /tres/ })).toBeVisible({ timeout: 40_000 });
    expect(service!.jobs.all.size).toBe(1);
    await on.done();
  });

  test('what ended in another way does not go again by itself: failed, no music, stopped on the service, forgotten after an hour, no more today (item L63)', async () => {
    test.setTimeout(180_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    await page.clock.install();
    const begin = async (does: string, reads = true) => {
      requests = [];
      if ((await dialog.getAttribute('data-page')) === 'chosen') {
        await dialog.getByRole('button', { name: T.back }).click();
        await question.getByRole('button', { name: T.yesBack }).click();
        await expect(dialog).toHaveAttribute('data-page', 'select');
      }
      await choose(on, pdf(does));
      await convert(on);
      if (reads) await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    };
    const ends = async (text: string, times = 1) => {
      await expect(question).toContainText(text, { timeout: 30_000 });
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await page.clock.fastForward(60_000);
      await page.waitForTimeout(1000);
      expect(sends()).toEqual(Array(times).fill('POST /jobs'));
      await expect(dialog.locator('.cv-file')).toHaveCount(1);
    };
    await begin('exit=1', false);
    await ends('Algo deu errado na conversão');
    await begin('exit=2', false);
    await ends('não achou pautas com notas');
    await begin('music sleep=60000');
    const { jobs, server } = service!;
    const { id } = [...(jobs.all as Map<string, Job>).values()].find((j) => j.state === 'running') as Job;
    if (!server.listening) await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/jobs/${id}`, { method: 'DELETE' });
    await ends('se perdeu');
    // An hour asleep: it may have ended long ago, and been forgotten
    await begin('music sleep=60000');
    await goDown();
    await page.clock.fastForward(61 * 60_000);
    comeBack();
    await ends('se perdeu');
    // Lost, and what the service then refuses is said, and not asked for again
    await begin('pages=1 music sleep=60000');
    await goDown();
    comeBack({ DAILY_UNITS_PER_DEVICE: '0' });
    await ends(T.dailyT, 2);
    await on.done();
  });

  test('the internet gone while it converts: said, and the score still comes when it is back', async () => {
    test.setTimeout(120_000);
    serve({ TIMEOUT_MIN_S: '60' });
    const on = await open(true);
    const { page, context, question } = on;
    await choose(on, pdf('music sleep=6000'));
    await convert(on);
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await context.setOffline(true);
    await expect(status(on)).toHaveText(T.reconnecting, { timeout: 20_000 });
    await context.setOffline(false);
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 40_000 });
    await expect(question).toBeHidden();
    await on.done();
  });

  test('a score the service no longer has, or lost with it: said, with the photos still there', async () => {
    test.setTimeout(120_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    const photos = [png('music sleep=5000', '1.png'), png('', '2.png')];
    await choose(on, photos);
    // (the connection breaks in the middle of the download: the service has given the score, and deleted it)
    await page.route(`https://${HOST}/jobs/*/result`, async (route) => {
      // (asked of the service here, never with route.fetch: Playwright would look the real address up)
      const { pathname } = new URL(route.request().url());
      await new Promise<void>((done, fail) => {
        get({ host: '127.0.0.1', port: (https.address() as { port: number }).port, path: pathname, rejectUnauthorized: false }, (answer) => answer.resume().on('end', done)).on('error', fail);
      });
      await route.abort();
    }, { times: 1 });
    await convert(on);
    await expect(question).toContainText('se perdeu', { timeout: 40_000 });
    await question.getByRole('button', { name: T.retry }).click();
    // Sent again as it was, without choosing nor photographing anything again; and the service restarts in the middle: it goes
    // again by itself, once (item L63), and the second time it is said
    await expect.poll(posted, { timeout: 20_000 }).toBe(2);
    // (only once it converts: the photos still being read, their folder gone, would be refused as files that do not open)
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 20_000 });
    await goDown();
    comeBack();
    await expect.poll(posted, { timeout: 20_000 }).toBe(3);
    await expect(question).toBeHidden();
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 20_000 });
    await goDown();
    comeBack();
    await expect(question).toContainText('se perdeu', { timeout: 40_000 });
    expect(sends()).toEqual(Array(3).fill('POST /jobs'));
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await expect(dialog.locator('.cv-file')).toHaveCount(2);
    await on.done();
  });

  test('the rings stay on their notes with the zoom and in every view, and neither they nor the original are in the file saved; closed, the photos are let go', async () => {
    serve();
    const context = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'pt-BR', viewport: { width: 1600, height: 1000 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
      // (the photos' addresses: given out, and taken back)
      const live = new Set<string>();
      Object.assign(window, { livePhotos: live });
      const [make, drop] = [URL.createObjectURL, URL.revokeObjectURL];
      URL.createObjectURL = (of) => {
        const address = make.call(URL, of);
        if (of instanceof File && of.name.endsWith('.png')) live.add(address);
        return address;
      };
      URL.revokeObjectURL = (address) => (live.delete(address), drop.call(URL, address));
    });
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    const command = (name: string) => page.evaluate((n) => (window as unknown as { leveCommand(name: string): void }).leveCommand(n), name);
    await command('file-convert-to-score');
    const dialog = page.locator('#convert-dlg');
    // (real pictures, with the stand-in's words after their end)
    const photo = Buffer.from(await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 800 });
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
    const file = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.concat([photo, Buffer.from(' music')]) });
    await dialog.locator('input[type=file][multiple]').setInputFiles([file('a.png'), file('b.png')]);
    await expect(dialog.locator('.cv-file')).toHaveCount(2);
    await dialog.getByRole('button', { name: T.convert, exact: true }).click();
    const original = page.locator('#original');
    await expect(original).toHaveAttribute('data-state', 'ready', { timeout: 40_000 });
    await expect(original.locator('.or-page')).toHaveCount(2);
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();
    const rings = page.locator('.pages .doubt-ring');
    await expect(rings).toHaveCount(1);
    // The note under the middle of the ring is the one it is for (the stand-in marks the first, a C5)
    const onTheNote = async () => {
      await page.locator('#score').focus();
      await page.keyboard.press('Escape');
      await expect(page.locator('#status')).not.toContainText('Altura: C5');
      const ring = (await rings.first().boundingBox())!;
      await page.mouse.click(ring.x + ring.width / 2, ring.y + ring.height / 2);
      await expect(page.locator('#status')).toContainText('Altura: C5', { timeout: 2000 });
      await expect(page.locator('#status')).toContainText('Compasso: 1;');
    };
    // (the first note clicked starts the sound, which takes the status line until it is ready)
    await expect(onTheNote).toPass({ timeout: 40_000 });
    for (const name of ['zoom-whole-page', 'view-mode-continuous', 'view-mode-single', 'view-mode-page', 'zoom-page-width']) {
      await command(name);
      await expect(onTheNote, name).toPass({ timeout: 10_000 });
    }

    const download = page.waitForEvent('download', { timeout: 20_000 });
    await page.locator('#score').focus();
    await command('file-save');
    const saved = await (await download).path();
    expect(await page.evaluate(() => (window as unknown as { livePhotos: Set<string> }).livePhotos.size)).toBeGreaterThan(0);
    await command('file-close');
    await expect(original).toBeHidden();
    await expect.poll(() => page.evaluate(() => (window as unknown as { livePhotos: Set<string> }).livePhotos.size)).toBe(0);
    await page.locator('#file').setInputFiles({ name: 'salva.mscz', mimeType: 'application/zip', buffer: readFileSync(saved) });
    await expect(page.getByRole('tab', { name: /salva/ })).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    await expect(page.locator('.pages .page, .pages svg, .pages canvas').first()).toBeVisible();
    await expect(rings).toHaveCount(0);
    await expect(original).toBeHidden();
    await expect(page.locator('#rail-original')).toBeHidden();
    await expect(page.locator('#rail-doubts')).toBeHidden();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('a note to check is the one of its voice and of its staff, and the original keeps its measures when one is deleted, put back, and another is deleted (item L81)', async () => {
    serve();
    const on = await open();
    const { page } = on;
    // Four measures alike, in two staves: in each, the same C5 in the two voices of the upper staff and in the lower one.
    // To check: the second voice's in measure 1, and the lower staff's in measure 3
    const line = (m: number, voice: number, staff: number, notes: [step: string, octave: number, quarters: number][], doubtful = false) =>
      notes.map(([step, octave, quarters], k) => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${quarters}</duration><voice>${voice}</voice><type>${{ 1: 'quarter', 2: 'half', 4: 'whole' }[quarters]}</type><staff>${staff}</staff><!-- imgpos: ${120 + m * 250 + (k * 180) / notes.length}, ${staff * 200} --><!-- sure: ${doubtful && !k ? 300 : 990} --></note>`).join('');
    const again = '<backup><duration>4</duration></backup>';
    const clef = (n: number) => `<clef number="${n}"><sign>G</sign><line>2</line></clef>`;
    const measures = [0, 1, 2, 3].map((m) => `<measure number="${m + 1}">${m ? '' : `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>${clef(1)}${clef(2)}</attributes><sound tempo="120"/>`}${line(m, 1, 1, [['C', 5, 1], ['E', 5, 1], ['G', 5, 1], ['E', 5, 1]])}${again}${line(m, 2, 1, [['C', 5, 2], ['A', 4, 2]], m === 0)}${again}${line(m, 3, 2, [['C', 5, 4]], m === 2)}</measure>`);
    const xml = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`;
    await page.route(`https://${HOST}/jobs/*/result`, (route) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': new URL(url).origin }, body: xml }));
    const photo = Buffer.from(await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 600 });
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
    await choose(on, { name: 'folha.png', mimeType: 'image/png', buffer: Buffer.concat([photo, Buffer.from(' music')]) });
    await convert(on);
    const original = page.locator('#original');
    await expect(original).toHaveAttribute('data-state', 'ready', { timeout: 40_000 });
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(2);

    const told = page.locator('#status');
    const next = page.locator('#doubts').getByRole('button', { name: 'Próxima nota para conferir' });
    /** (the first sound takes the status line until it is ready: gone to again) */
    const checks = async (...says: RegExp[]) => {
      await expect(async () => {
        await next.click();
        for (const text of says) await expect(told).toHaveText(text, { timeout: 1500 });
      }).toPass({ timeout: 40_000 });
    };
    await checks(/C5/, /Voz: 2/, /Compasso: 1;/, /Pauta 1/);
    await checks(/C5/, /Voz: 1/, /Compasso: 3;/, /Pauta 2/);

    const press = async (measure: number) => {
      const box = (await original.locator('.or-page').boundingBox())!;
      await page.mouse.click(box.x + (box.width * (measure * 250 - 20)) / 1200, box.y + box.height / 3);
    };
    /** The measure of the original pressed is that one of the score, and is the one marked */
    const is = async (measure: number, now: number) => {
      await expect(async () => {
        // (one pressed again while it is selected is let go, as in the Timeline)
        await page.locator('#score').focus();
        await page.keyboard.press('Escape');
        await expect(original.locator('.or-mark')).toHaveCount(0, { timeout: 1500 });
        await press(measure);
        await expect(original.locator('.or-mark')).toHaveCount(1, { timeout: 1500 });
        await expect(told).toContainText(`Compasso inicial: ${now};`, { timeout: 1500 });
      }).toPass({ timeout: 15_000 });
      await expect.poll(() => original.locator('.or-mark').evaluateAll((all) => all.map((e) => {
        const xs = e.getAttribute('points')!.split(' ').map((p) => Number(p.split(',')[0]));
        return Math.round(((Math.min(...xs) + Math.max(...xs)) / 2 - 60) / 250 + 0.5);
      }))).toEqual([measure]);
    };
    const key = async (keys: string, done: number) => {
      await page.locator('#score').focus();
      await page.keyboard.press(keys);
      await expect.poll(() => page.evaluate(() => (window as unknown as { leveAsk(s: string): Promise<number> }).leveAsk('out.value = curScore.nmeasures;'))).toBe(done);
    };
    await is(3, 3);
    await key('Control+Delete', 3);
    await key('Control+z', 4);
    await is(3, 3);
    await is(1, 1);
    await key('Control+Delete', 3);
    await is(2, 1);
    await is(3, 2);
    await is(4, 3);
    // (the first one to check went with its measure; the other is where it was, now measure 2)
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(1);
    await checks(/C5/, /Compasso: 2;/, /Pauta 2/);
    await key('Control+z', 4);
    await is(1, 1);
    await is(4, 4);
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(2);

    // With the original closed, what is done to the score is still followed
    await page.locator('#rail-original').click();
    await expect(original).toBeHidden();
    /** From its first note, to the end of it or of the next one: the last measure selected */
    const whole = async (measure: number) => {
      await page.locator('#score').focus();
      await page.keyboard.press('Control+Shift+ArrowRight');
      await expect(told).toContainText(`Compasso inicial: ${measure};`);
      return Number((await told.textContent())!.match(/Compasso final: (\d+)/)![1]);
    };
    await checks(/Compasso: 3;/, /Pauta 2/);
    await key('Control+Delete', 4 - ((await whole(3)) - 2));
    await key('Control+z', 4);
    await checks(/Voz: 2/, /Compasso: 1;/);
    const last = await whole(1);
    await key('Control+Delete', 4 - last);
    await page.locator('#rail-original').click();
    await expect(original).toHaveAttribute('data-state', 'ready');
    await is(last + 1, 1);
    await is(4, 4 - last);
    await on.done();
  });

  // Item L23z: the pages are centered by the stylesheet, so they move with no zoom when the view changes size
  test('a photo with no tempo asks for one: put over the first note, undone, closed; with one, or from audio, nothing is asked (item L33)', async () => {
    serve();
    const marked = async (page: Page) => {
      const { mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump());
      const files = unzipSync(Buffer.from(mscz, 'base64'));
      const mscx = strFromU8(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!]);
      return [...mscx.matchAll(/<Tempo>[\s\S]*?<tempo>([\d.]+)<\/tempo>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map(([, speed, text]) => [Number(speed) * 60, text]);
    };
    const [asks, checks, slip] = ['#tempo-ask', '#doubts', '#cv-rate'];
    const on = await open();
    const { page } = on;
    await choose(on, png('music notempo'));
    await convert(on);
    const ask = page.getByRole('region', { name: 'Andamento' });
    await expect(ask).toContainText('Não achamos o andamento desta partitura. Quer escolher?', { timeout: 40_000 });
    // One thing at a time: the notes to check and "how did it go?" come after it
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(1);
    await expect(page.locator(checks)).toBeHidden();
    await expect(page.locator(slip)).toBeHidden();
    expect(await marked(page)).toEqual([]);
    // By the keyboard: the figure, the number, Enter
    const [figure, number] = [ask.getByRole('combobox', { name: 'Figura' }), ask.getByRole('spinbutton', { name: 'Batidas por minuto' })];
    await figure.focus();
    await figure.selectOption('Semínima pontuada');
    await page.keyboard.press('Tab');
    await expect(number).toBeFocused();
    await page.keyboard.type('60');
    await page.keyboard.press('Enter');
    await expect(ask).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    const dotted = [[90, '<sym>metNoteQuarterUp</sym><sym>space</sym><sym>metAugmentationDot</sym> = 60']];
    expect(await marked(page)).toEqual(dotted);
    await expect(page.locator(checks)).toBeVisible();
    await expect(page.locator(slip)).toBeVisible();
    // One step to undo, which asks again; and again
    await page.keyboard.press('Control+z');
    await expect(ask).toBeVisible();
    expect(await marked(page)).toEqual([]);
    await page.keyboard.press('Control+Shift+z');
    await expect(ask).toBeHidden();
    expect(await marked(page)).toEqual(dotted);
    await page.keyboard.press('Control+z');
    // Nothing without a number, and none out of what a score takes
    await number.fill('');
    await ask.getByRole('button', { name: 'Pôr andamento' }).click();
    await expect(number).toBeFocused();
    await number.fill('9');
    await number.press('Tab');
    await expect(number).toHaveValue('20');
    // Closed, it stays closed, and the score has none
    await ask.getByRole('button', { name: 'Fechar sem andamento' }).click();
    await expect(ask).toBeHidden();
    await expect(page.locator(checks)).toBeVisible();
    expect(await marked(page)).toEqual([]);

    // With a tempo nothing is asked, nor downloaded; what is heard has its own
    await on.done();
    for (const file of [png('music range'), wav('music')]) {
      const other = await open();
      await choose(other, file);
      if (file.name.endsWith('.wav')) await other.dialog.getByRole('radio').first().check();
      await convert(other);
      await expect(other.page.locator(slip)).toBeVisible({ timeout: 40_000 });
      expect(await other.page.evaluate(() => performance.getEntriesByType('resource').some((r) => /tempoBar/.test(r.name)))).toBe(false);
      // (a range stays as it is printed, and plays in the middle of it: 111 eighth notes a minute)
      if (file.name.endsWith('.png')) expect(await marked(other.page)).toEqual([[55.5, '(<sym>metNote8thUp</sym> = 96 - 126)']]);
      await other.done();
    }

    // On a phone and on a tablet, by touch, within the screen
    const phone = await open(true);
    await choose(phone, pdf('music notempo'));
    await convert(phone);
    const there = phone.page.locator(asks);
    await rated(phone.page);
    await expect(there).toBeVisible({ timeout: 40_000 });
    for (const [width, height] of [[820, 1180], [844, 390], [390, 844]]) {
      await phone.page.setViewportSize({ width, height });
      for (const field of await there.locator('select, input, button').all()) {
        const box = (await field.boundingBox())!;
        expect(box.x + box.width, `${width}x${height}`).toBeLessThanOrEqual(width);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      expect(await phone.page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await there.locator('select').selectOption('Colcheia');
    await there.locator('input').fill('126');
    await there.getByRole('button', { name: 'Pôr andamento' }).tap();
    await expect(there).toBeHidden();
    expect(await marked(phone.page)).toEqual([[63, '<sym>metNote8thUp</sym> = 126']]);
    await phone.done();
  });

  test('a staccato on almost every note is asked about, as it comes and after a command given to all of them, and stays when it is right (item L50c)', async () => {
    serve();
    const dots = async (page: Page) => {
      const { mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump());
      const files = unzipSync(Buffer.from(mscz, 'base64'));
      const mscx = strFromU8(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!]);
      return mscx.match(/<subtype>articStaccato(Above|Below)<\/subtype>/g)?.length ?? 0;
    };
    const [tempo, slip] = ['#tempo-ask', '#cv-rate'];
    // An exercise that has them on all: asked about, first of all, and nothing is taken out by itself
    const lesson = await open();
    await choose(lesson, png('dotted=40 notempo'));
    await convert(lesson);
    const asks = lesson.page.getByRole('region', { name: 'O mesmo sinal nas notas' });
    await expect(asks).toContainText('Todas as notas têm staccato. No original é assim?', { timeout: 40_000 });
    await expect(lesson.page.locator(tempo)).toBeHidden();
    await expect(lesson.page.locator(slip)).toBeHidden();
    expect(await dots(lesson.page)).toBe(40);
    await asks.getByRole('button', { name: 'Está certo' }).click();
    await expect(asks).toBeHidden();
    await expect(lesson.page.locator(tempo)).toBeVisible();
    expect(await dots(lesson.page)).toBe(40);
    // (not asked again of what was said right)
    const add = lesson.page.locator(tempo).getByRole('button', { name: 'Pôr andamento' });
    await add.click();
    await expect(lesson.page.locator(slip)).toBeVisible();
    await expect(asks).toBeHidden();
    await lesson.done();

    // On many notes and not almost all, nothing is asked; a command given to the whole score is told at once
    const on = await open();
    const { page } = on;
    await choose(on, png('dotted=35'));
    await convert(on);
    await expect(page.locator(slip)).toBeVisible({ timeout: 40_000 });
    const told = page.getByRole('region', { name: 'O mesmo sinal nas notas' });
    await expect(told).toBeHidden();
    expect(await dots(page)).toBe(35);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Shift+N');
    await expect(told).toContainText('Todas as notas têm tenuto.');
    await told.getByRole('button', { name: 'Tirar de todas' }).focus();
    await page.keyboard.press('Enter');
    await expect(told).toBeHidden();
    await expect(page.locator('#score')).toBeFocused();
    // (only what was asked about, in one step to undo)
    expect(await dots(page)).toBe(35);
    await page.keyboard.press('Control+z');
    await expect(told).toContainText('tenuto');
    await page.keyboard.press('Control+z');
    await expect(told).toBeHidden();
    await on.done();

    // On a phone and on a tablet, by touch, within the screen
    const phone = await open(true);
    await choose(phone, png('dotted=37'));
    await convert(phone);
    const there = phone.page.locator('#same-mark');
    await rated(phone.page);
    await expect(there).toContainText('Quase todas as notas têm staccato.', { timeout: 40_000 });
    for (const [width, height] of [[820, 1180], [844, 390], [390, 844]]) {
      await phone.page.setViewportSize({ width, height });
      for (const button of await there.locator('button').all()) {
        const box = (await button.boundingBox())!;
        expect(box.x + box.width, `${width}x${height}`).toBeLessThanOrEqual(width);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      expect(await phone.page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await there.getByRole('button', { name: 'Tirar de todas' }).tap();
    await expect(there).toBeHidden();
    expect(await dots(phone.page)).toBe(0);
    await phone.done();
  });

  /** The texts of an exported PDF, in the order they are drawn: each font's glyphs by its ToUnicode. */
  const textsOf = (bytes: Buffer): string[] => {
    const all = bytes.toString('latin1');
    const object = (id: string): string => new RegExp(`(?:^|\\n)${id} 0 obj([\\s\\S]*?)endobj`).exec(all)![1];
    const stream = (id: string): string => Buffer.from(unzlibSync(Buffer.from(/stream\r?\n([\s\S]*?)\r?\nendstream/.exec(object(id))![1], 'latin1'))).toString('latin1');
    const fonts = new Map<string, Map<string, string>>();
    for (const [, name, id] of all.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const unicode = /\/ToUnicode (\d+) 0 R/.exec(object(id));
      if (unicode) fonts.set(name, new Map([...stream(unicode[1]).matchAll(/<(\w{4})><(\w{4})>/g)].map(([, glyph, char]) => [glyph, String.fromCharCode(parseInt(char, 16))])));
    }
    const texts: string[] = [];
    for (const [, id] of all.matchAll(/\/Contents (\d+) 0 R/g)) {
      let font: Map<string, string> | undefined;
      for (const [, name, run] of stream(id).matchAll(/\/(\w+) [\d.]+ Tf|(\[[^\]]*\] TJ|<\w+> Tj)/g)) {
        if (name) font = fonts.get(name);
        else texts.push([...run.matchAll(/<(\w+)>/g)].flatMap(([, hex]) => hex.match(/\w{4}/g)!).map((glyph) => font?.get(glyph) ?? '').join(''));
      }
    }
    return texts;
  };
  /** The measure numbers drawn (the scores here have no other number in italics), and the score as it would be saved */
  const numbered = async (page: Page) => {
    const { main, mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ main: string[]; mscz: string }> }).leveDump());
    type Drawn = { texts?: { text: string }[]; state: number };
    const drawn = main.flatMap((json) => {
      const { item, states } = JSON.parse(json) as { item: { children: { datas: Drawn[] }[] }; states: Record<number, { font: { italic: boolean } }> };
      return item.children.flatMap(({ datas }) => datas.filter(({ state, texts }) => texts && states[state].font.italic).flatMap(({ texts }) => texts!.map(({ text }) => text)));
    });
    return { numbers: drawn.filter((text) => /^\d+$/.test(text)).map(Number).sort((a, b) => a - b), mscz: Buffer.from(mscz, 'base64') };
  };
  const NUMBER = NUMBER_TEXTS.pt.number;
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  test('every measure numbered with one touch, while it is converted and with the score open: a pickup out of the count, one step to undo, and in what is saved and exported (item L49)', async () => {
    test.setTimeout(150_000);
    serve();
    const on = await open();
    const { page, dialog } = on;
    const box = page.locator('#number-all').getByRole('checkbox', { name: NUMBER });
    const downloaded = async (click: () => Promise<void>) => {
      const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), click()]);
      return readFileSync(await file.path());
    };
    const exported = async (format: string) => {
      await page.evaluate(() => void delete (window as unknown as Record<string, unknown>).showSaveFilePicker);
      await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
      const go = page.getByRole('dialog', { name: 'Exportar' });
      await go.getByLabel('Formato:').selectOption(format);
      if (format === 'musicxml') await go.getByLabel('Tipo de arquivo:').selectOption(format);
      return downloaded(() => go.getByRole('button', { name: 'Exportar…' }).click());
    };

    // Asked for while it is converted, with a pickup: number 1 is the first whole measure; and the fifth, cut in two by a
    // repeat, is counted once (item L49b). The score opens so
    await choose(on, png('dotted=0 pickup halfway sleep=3000'));
    await convert(on);
    await expect(dialog).toHaveAttribute('data-page', 'progress');
    const early = dialog.getByRole('checkbox', { name: NUMBER });
    await expect(early).not.toBeChecked();
    await early.check();
    // (kept with the window closed)
    await dialog.getByRole('button', { name: T.close, exact: true }).last().click();
    await expect(page.locator('.cvp-slip')).toContainText(T.readyShort, { timeout: 20_000 });
    await command(page);
    await dialog.getByRole('button', { name: T.openScore }).click();
    await expect(page.locator('#number-all')).toBeVisible({ timeout: 60_000 });
    await expect(box).toBeChecked();
    await expect.poll(async () => (await numbered(page)).numbers).toEqual(range(1, 10));

    // One step to undo, and the box says what the score has
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(box).not.toBeChecked();
    await expect(page.getByRole('button', { name: /^Desfazer/ }).first()).toBeDisabled();
    expect((await numbered(page)).numbers.length).toBeLessThan(4);
    await page.keyboard.press('Control+Shift+z');
    await expect(box).toBeChecked();

    // Exported, with the pickup and the second half as MusicXML says them
    const pdfTexts = textsOf(await exported('pdf'));
    for (const n of range(1, 10)) expect(pdfTexts).toContain(String(n));
    const xml = (await exported('musicxml')).toString('utf8');
    expect([...xml.matchAll(/<measure number="(\w+)"( implicit="yes")?/g)].map(([, n, out]) => n + (out ? '*' : ''))).toEqual(['0*', ...range(1, 5).map(String), 'X1*', ...range(6, 10).map(String)]);
    // Saved and opened again: numbered, as any score; the option is of what was just converted
    const { mscz } = await numbered(page);
    await page.locator('#file').setInputFiles({ name: 'salva.mscz', mimeType: 'application/octet-stream', buffer: mscz });
    await expect(page).toHaveTitle(/salva/);
    await expect(page.locator('#number-all')).toBeHidden();
    await expect.poll(async () => (await numbered(page)).numbers).toEqual(range(1, 10));
    await on.done();

    // Without a pickup; pressed with the score open, by the keyboard, on and off, and changed in Format > Style too
    const bare = await open();
    const open2 = bare.page.locator('#number-all').getByRole('checkbox', { name: NUMBER });
    await choose(bare, png('dotted=0'));
    await convert(bare);
    await expect(open2).toBeVisible({ timeout: 60_000 });
    await expect(open2).not.toBeChecked();
    const first = (await numbered(bare.page)).numbers;
    await open2.focus();
    await bare.page.keyboard.press('Space');
    await expect(open2).toBeChecked();
    await expect.poll(async () => (await numbered(bare.page)).numbers).toEqual(range(1, 10));
    await bare.page.keyboard.press('Space');
    await expect(open2).not.toBeChecked();
    await expect.poll(async () => (await numbered(bare.page)).numbers).toEqual(first);
    // (pressed twice at once, the last one holds)
    await open2.evaluate((input: HTMLInputElement) => (input.click(), input.click(), input.click()));
    await expect.poll(async () => (await numbered(bare.page)).numbers).toEqual(range(1, 10));
    await expect(open2).toBeChecked();
    await bare.page.evaluate(() => (window as unknown as { leveAsk(source: string): Promise<unknown> }).leveAsk("curScore.startCmd('x'); curScore.style.setValue('measureNumberInterval', 2); curScore.endCmd();"));
    await expect(open2).not.toBeChecked();
    await bare.page.locator('#number-all').getByRole('button', { name: 'Fechar' }).click();
    await expect(bare.page.locator('#number-all')).toBeHidden();
    await expect(bare.page.locator('#score')).toBeFocused();
    await bare.done();
  });

  test('a score of three movements: the measures counted from 1 in each, under it and in Format, one step to undo, back as it was, saved and exported; on a phone in the same row (item L78)', async () => {
    test.setTimeout(240_000);
    serve();
    const on = await open();
    const { page, dialog } = on;
    const row = page.locator('#number-all');
    const box = row.getByRole('checkbox', { name: NUMBER });
    const each = row.getByRole('checkbox', { name: NUMBER_TEXTS.pt.each });
    const sorted = (...lasts: number[]) => lasts.flatMap((last) => range(1, last)).sort((a, b) => a - b);
    // (a page may go while they are read)
    const shown = async () => numbered(page).then((now) => now.numbers, () => []);
    await choose(on, png('movements sleep=2000'));
    await convert(on);
    await dialog.getByRole('checkbox', { name: NUMBER }).check();
    await expect(box).toBeChecked({ timeout: 60_000 });
    // From the beginning to the end, unless it is asked for
    await expect(each).toBeVisible();
    await expect(each).not.toBeChecked();
    await expect.poll(shown).toEqual(range(1, 23));
    await each.check();
    await expect.poll(shown).toEqual(sorted(10, 6, 7));
    // One step to undo; and the box says what the score has
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(each).not.toBeChecked();
    expect(await shown()).toEqual(range(1, 23));
    await page.keyboard.press('Control+Shift+z');
    await expect(each).toBeChecked();
    // Without all the numbers, and with them again; taken back, no section break is left
    await box.uncheck();
    await expect(each).toBeChecked();
    await box.check();
    await expect.poll(shown).toEqual(sorted(10, 6, 7));
    const sections = async () => strFromU8(unzipSync((await numbered(page)).mscz)['score.mscx'] ?? Object.entries(unzipSync((await numbered(page)).mscz)).find(([name]) => name.endsWith('.mscx'))![1]).match(/<subtype>section<\/subtype>/g)?.length ?? 0;
    expect(await sections()).toBe(2);
    await each.uncheck();
    await expect.poll(shown).toEqual(range(1, 23));
    expect(await sections()).toBe(0);
    // Pressed twice at once, the last one holds
    await each.evaluate((input: HTMLInputElement) => (input.click(), input.click(), input.click()));
    await expect.poll(shown).toEqual(sorted(10, 6, 7));
    await expect(each).toBeChecked();

    // Exported to PDF; saved and opened again, with the choice in Format
    await page.evaluate(() => void delete (window as unknown as Record<string, unknown>).showSaveFilePicker);
    await page.locator('.tool').getByRole('button', { name: 'Exportar', exact: true }).click();
    const go = page.getByRole('dialog', { name: 'Exportar' });
    await go.getByLabel('Formato:').selectOption('pdf');
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), go.getByRole('button', { name: 'Exportar…' }).click()]);
    const printed = textsOf(readFileSync(await file.path())).filter((text) => /^\d+$/.test(text)).map(Number);
    expect(Math.max(...printed)).toBe(10);
    expect(printed.filter((n) => n === 6).length).toBe(3);
    await page.locator('#file').setInputFiles({ name: 'salva.mscz', mimeType: 'application/octet-stream', buffer: (await numbered(page)).mscz });
    await expect(page).toHaveTitle(/salva/);
    await expect(row).toBeHidden();
    const format = async () => {
      await page.getByRole('menuitem', { name: 'Formatar', exact: true }).click();
      const item = page.getByRole('menuitemcheckbox', { name: 'Numerar os compassos por movimento' });
      await expect(item).toBeVisible();
      return item;
    };
    let item = await format();
    await expect(item).toHaveAttribute('aria-checked', 'true');
    await item.click();
    await expect.poll(shown).toEqual(range(1, 23));
    item = await format();
    await expect(item).toHaveAttribute('aria-checked', 'false');
    await item.click();
    await expect.poll(shown).toEqual(sorted(10, 6, 7));
    // With one movement there is nothing to choose, there or under the score
    await page.locator('#file').setInputFiles({ name: 'uma.musicxml', mimeType: 'application/xml', buffer: Buffer.from(SCORE) });
    await expect(page).toHaveTitle(/uma/);
    item = await format();
    await expect(item).toHaveAttribute('aria-disabled', 'true');
    await item.click({ force: true });
    await expect(page.locator('#toast')).toHaveText(new RegExp(NUMBER_TEXTS.pt.oneMovement.slice(0, 40)));
    await on.done();

    // On a phone the row is as high as without it, and everything in it can be touched
    const phone = await open(true);
    await choose(phone, png('movements'));
    await convert(phone);
    await rated(phone.page);
    const mine = phone.page.locator('#number-all');
    await expect(mine).toBeVisible();
    await expect(mine.locator('.number-all-each')).toBeVisible();
    for (const [width, height] of [[320, 568], [390, 664], [750, 342], [820, 1180]]) {
      await phone.page.setViewportSize({ width, height });
      const at = `${width}x${height}`;
      const boxes = await mine.evaluate((el) => [el, ...el.querySelectorAll('label, .b')].map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
      expect(boxes[0].height, at).toBeLessThanOrEqual(46);
      expect(boxes[0].right, at).toBeLessThanOrEqual(width);
      for (const [i, one] of boxes.slice(1).entries()) {
        expect(Math.min(one.height, one.width), at).toBeGreaterThanOrEqual(44);
        expect(one.right, at).toBeLessThanOrEqual(boxes[i + 2]?.left ?? width);
      }
      if (process.env.L78_SHOTS) await phone.page.screenshot({ path: join(process.env.L78_SHOTS, `${at}.png`) });
    }
    // ... in every language
    for (const width of [320, 360, 390, 430, 701, 820]) {
      await phone.page.setViewportSize({ width, height: width < 700 ? 664 : 1180 });
      for (const [lang, said] of Object.entries(NUMBER_TEXTS)) {
        const fits = await mine.evaluate((el, [number, whole, short]) => {
          const spans = el.querySelectorAll('label span');
          spans.forEach((span, i) => (span.textContent = [number, whole, short][i]));
          return [Math.round(el.getBoundingClientRect().height), ...[...spans].filter((span) => span.getClientRects().length).map((span) => span.scrollWidth - span.clientWidth)];
        }, [said.number, said.each, said.eachShort]);
        expect(fits, `${lang}, ${width}`).toEqual([45, 0, 0]);
      }
    }
    await phone.page.setViewportSize({ width: 390, height: 664 });
    await mine.evaluate((el, texts) => el.querySelectorAll('label span').forEach((span, i) => (span.textContent = texts[i])), [NUMBER, NUMBER_TEXTS.pt.each, NUMBER_TEXTS.pt.eachShort]);
    await mine.locator('.number-all-each').tap();
    await expect(mine.getByRole('checkbox', { name: NUMBER_TEXTS.pt.eachShort })).toBeChecked();
    await phone.done();
  });

  test('every measure of an audio numbered, and on a tablet the option beside each of the bands there may be, on a phone after them (items L49 and L76)', async () => {
    test.setTimeout(150_000);
    serve();
    const heard = await open();
    await choose(heard, wav('music sleep=2500'));
    await heard.dialog.getByRole('radio', { name: T.sourcePiano }).check();
    await convert(heard);
    await heard.dialog.getByRole('checkbox', { name: NUMBER }).check();
    const box = heard.page.locator('#number-all').getByRole('checkbox', { name: NUMBER });
    await expect(heard.page.locator('#number-all')).toBeVisible({ timeout: 60_000 });
    await expect(box).toBeChecked();
    const measures = await heard.page.evaluate(() => (window as unknown as { leveAsk(source: string): Promise<number> }).leveAsk('out.value = curScore.nmeasures;'));
    // (the box says it at once; the numbers come a moment later)
    await expect.poll(async () => (await numbered(heard.page)).numbers).toEqual(range(1, measures));
    await box.uncheck();
    await expect.poll(async () => (await numbered(heard.page)).numbers).toEqual([]);
    await heard.done();

    // On a tablet the row and the band under it are both whole, one over the other, and neither is over the score; on a phone
    // the row comes after them, alone
    const phone = await open(true);
    const { page } = phone;
    await choose(phone, png('dotted=40 notempo'));
    await convert(phone);
    const row = page.locator('#number-all');
    await rated(page);
    for (const band of ['#same-mark', '#tempo-ask']) {
      await expect(page.locator(band)).toBeVisible({ timeout: 60_000 });
      for (const [width, height] of [[820, 1180], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height });
        const at = `${band} ${width}x${height}`;
        if (width !== 820) {
          await expect(row, at).toBeHidden();
          await expect(page.locator(band), at).toBeVisible();
          continue;
        }
        const [score, over, under] = await Promise.all(['#score', '#number-all', band].map(async (one) => (await page.locator(one).boundingBox())!));
        expect(score.y + score.height, at).toBeLessThanOrEqual(over.y + 1);
        expect(over.y + over.height, at).toBeLessThanOrEqual(under.y + 1);
        expect(score.height, at).toBeGreaterThan(60);
        expect(over.height, at).toBeGreaterThanOrEqual(44);
        expect(over.x + over.width, at).toBeLessThanOrEqual(width);
        expect((await row.locator('label').boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
        expect(await row.locator('label span').evaluate((one) => one.scrollWidth <= one.clientWidth || one.getClientRects().length === 1), at).toBe(true);
      }
      await page.waitForTimeout(500);
      await page.locator(band).getByRole('button', { name: band === '#same-mark' ? 'Está certo' : 'Fechar sem andamento' }).tap();
    }
    await page.waitForTimeout(500);
    for (const [width, height] of [[844, 390], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const [score, over, label] = await Promise.all(['#score', '#number-all', '#number-all label'].map(async (one) => (await page.locator(one).boundingBox())!));
      expect(score.y + score.height).toBeLessThanOrEqual(over.y + 1);
      expect(over.x + over.width).toBeLessThanOrEqual(width);
      expect(label.height).toBeGreaterThanOrEqual(44);
      expect(await row.locator('label span').evaluate((one) => one.scrollWidth <= one.clientWidth || one.getClientRects().length === 1)).toBe(true);
    }
    await row.locator('label').tap();
    await expect(row.getByRole('checkbox')).toBeChecked();
    await expect.poll(async () => (await numbered(page)).numbers).toEqual(range(1, 10));
    await phone.done();
  });

  test('on a phone one notice at a time, none lost: "How does your score look?" first, then the next as each is closed or answered; Review goes before them when it is asked for (item L76)', async () => {
    test.setTimeout(180_000);
    serve();
    const IDS = ['cv-rate', 'same-mark', 'tempo-ask', 'odd-measures', 'doubts', 'number-all'];
    const phone = await open(true);
    const { page } = phone;
    await page.setViewportSize({ width: 390, height: 664 });
    // Every band seen from the moment the score opens, and what is told to a screen reader
    await page.evaluate((ids) => {
      const w = window as unknown as { seen: string[]; said: string[] };
      Object.assign(w, { seen: [], said: [] });
      const look = () => {
        const now = ids.filter((id) => document.getElementById(id)?.offsetHeight).join('+');
        if (now && w.seen.at(-1) !== now) w.seen.push(now);
        requestAnimationFrame(look);
      };
      look();
      new MutationObserver((changes) => {
        for (const { target } of changes) if (target instanceof Element && target.matches('.app > .vh[role="status"]') && target.textContent) w.said.push(target.textContent);
      }).observe(document.body, { childList: true, subtree: true });
    }, IDS);
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
    /** Only this one, upright and on its side, all of it to touch, under a score that has the most of what is left */
    const only = async (id: string) => {
      for (const [width, height, least] of [[750, 342, 190], [390, 664, id === 'odd-measures' ? 290 : 345]]) {
        await page.setViewportSize({ width, height });
        const at = `${id} ${width}x${height}`;
        await expect(page.locator(`#${id}`), at).toBeVisible();
        for (const other of IDS) if (other !== id) await expect(page.locator(`#${other}`), `${at}: ${other}`).toBeHidden();
        const [desk, band] = [(await page.locator('#score').boundingBox())!, (await page.locator(`#${id}`).boundingBox())!];
        expect(desk.height, at).toBeGreaterThan(least);
        expect(desk.y + desk.height, at).toBeLessThanOrEqual(band.y + 1);
        for (const one of await page.locator(`#${id} :is(button, label, select, input:not([type=checkbox])):visible`).all()) {
          const box = (await one.boundingBox())!;
          expect(Math.min(box.width, box.height), at).toBeGreaterThanOrEqual(44);
          expect(box.x + box.width, at).toBeLessThanOrEqual(width);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBe(width);
      }
      // (it takes no touch as it comes)
      await page.waitForTimeout(500);
    };
    const review = page.locator('#rail-doubts');
    await choose(phone, pdf('oddbars notempo'));
    await convert(phone);
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
    // (the original's pane closed: the whole view is the score's)
    await page.locator('#rail-original').tap();
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(1);
    await only('cv-rate');
    expect(await seen()).toEqual(['cv-rate']);
    await expect.poll(said).toEqual([T.rateT]);
    expect(await page.evaluate(() => !!document.activeElement?.closest('#cv-rate'))).toBe(false);

    // Review, asked for: what there is to check takes the place, and gives it back
    await expect(review).toHaveAttribute('aria-expanded', 'false');
    await review.tap();
    await only('odd-measures');
    await expect(review).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#odd-measures').getByRole('button', { name: 'Esconder os compassos para conferir' }).tap();
    await only('doubts');
    // The note being checked is in view over the band
    await page.locator('#doubts').getByRole('button', { name: 'Próxima nota para conferir' }).tap();
    await expect(page.locator('.pages .doubt-ring.at')).toHaveCount(1);
    for (const [width, height] of [[750, 342], [390, 664]]) {
      await page.setViewportSize({ width, height });
      await expect(async () => {
        const [ring, desk, band] = await Promise.all(['.pages .doubt-ring.at', '#score', '#doubts'].map(async (one) => (await page.locator(one).boundingBox())!));
        expect(ring.y, `${width}x${height}`).toBeGreaterThanOrEqual(desk.y);
        expect(ring.y + ring.height, `${width}x${height}`).toBeLessThanOrEqual(Math.min(desk.y + desk.height, band.y));
      }).toPass({ timeout: 5000 });
    }
    await page.locator('#doubts').getByRole('button', { name: 'Esconder as notas para conferir' }).tap();
    await page.locator('#score').focus();
    await page.keyboard.press('Escape');
    await only('cv-rate');
    await expect(review).toHaveAttribute('aria-expanded', 'false');

    // Answered, the next; the support that "Good" asks for comes after what puts the score right
    await page.locator('#cv-rate').getByRole('button', { name: T.good, exact: true }).tap();
    await only('tempo-ask');
    await page.locator('#tempo-ask').getByRole('button', { name: 'Pôr andamento' }).tap();
    await expect(page.locator('#cv-rate.cv-support')).toBeVisible();
    for (const id of IDS.slice(1)) await expect(page.locator(`#${id}`)).toBeHidden();
    // (the double click's guard: supportAsk.ts)
    await page.waitForTimeout(600);
    await page.locator('#cv-rate').getByRole('button', { name: T.close, exact: true }).tap();
    await only('number-all');
    // What has the keyboard is not taken away by another: the tempo undone asks again only when it is left
    const box = page.locator('#number-all').getByRole('checkbox');
    await box.focus();
    await page.evaluate(() => (window as unknown as { leveCommand(name: string): void }).leveCommand('action://notation/undo'));
    await expect(page.locator('#tempo-ask')).not.toHaveAttribute('hidden');
    await expect(box).toBeFocused();
    await expect(page.locator('#tempo-ask')).toBeHidden();
    await page.locator('#score').focus();
    await only('tempo-ask');
    await page.getByRole('button', { name: 'Fechar sem andamento' }).tap();
    await only('number-all');
    await page.locator('#number-all').getByRole('button', { name: 'Fechar' }).tap();
    for (const id of IDS) await expect(page.locator(`#${id}`)).toBeHidden();
    expect((await seen()).filter((now) => now.includes('+'))).toEqual([]);
    await phone.done();

    // The words after "Bad" are alone too, and the rest comes when they are sent
    const other = await open(true);
    await choose(other, pdf('oddbars notempo'));
    await convert(other);
    await other.page.locator('#cv-rate').getByRole('button', { name: T.bad, exact: true }).tap({ timeout: 60_000 });
    await expect(other.page.locator('#cv-rate').getByRole('textbox')).toBeFocused();
    for (const id of IDS.slice(1)) await expect(other.page.locator(`#${id}`)).toBeHidden();
    await other.page.locator('#cv-rate').getByRole('textbox').fill('Faltaram notas.');
    await other.page.locator('#cv-rate').getByRole('button', { name: T.submitFeedback }).tap();
    await expect(other.page.locator('#cv-rate')).toHaveCount(0);
    for (const [id, close] of [['tempo-ask', 'Fechar sem andamento'], ['odd-measures', 'Esconder os compassos para conferir'], ['doubts', 'Esconder as notas para conferir'], ['number-all', 'Fechar']]) {
      await expect(other.page.locator(`#${id}`)).toBeVisible();
      for (const one of IDS) if (one !== id) await expect(other.page.locator(`#${one}`), `${id}: ${one}`).toBeHidden();
      await other.page.waitForTimeout(500);
      await other.page.locator(`#${id}`).getByRole('button', { name: close, exact: true }).tap();
    }
    for (const id of IDS) await expect(other.page.locator(`#${id}`)).toBeHidden();
    await other.done();
  });

  for (const name of ['chromium', 'webkit'] as const) {
    test(`two quick touches close one notice, not the next that comes under the finger, which looks as it always does, in ${name} (item L76)`, async () => {
      test.setTimeout(120_000);
      const own = name === 'webkit' ? await openWebkit() : null;
      serve();
      const on = await open(true, own?.safari ?? browser);
      const { page } = on;
      await page.setViewportSize({ width: 390, height: 664 });
      await choose(on, pdf('music notempo'));
      await convert(on);
      const [slip, tempo, checks, all] = ['#cv-rate', '#tempo-ask', '#doubts', '#number-all'].map((id) => page.locator(id));
      await expect(slip).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(600);
      /** The middle of the band's cross, touched as many times as a finger can */
      const touch = async (band: typeof slip, times: number) => {
        const box = (await band.getByRole('button').and(band.locator('.b.ic')).last().boundingBox())!;
        for (let i = 0; i < times; i += 1) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      };
      /** The buttons of a band, by their colors, that look as with a mouse over them */
      const lit = (band: typeof slip) => band.locator('.b, .btn').evaluateAll((buttons) => buttons.filter((b) => (b as HTMLElement).offsetHeight).flatMap((b) => {
        const plain = b.cloneNode(true) as HTMLElement;
        plain.style.cssText = 'position:fixed;left:-999px;transition:none';
        b.parentElement!.append(plain);
        const [is, was] = [getComputedStyle(b), getComputedStyle(plain)].map((style) => `${style.backgroundColor} ${style.color}`);
        plain.remove();
        return is === was ? [] : [`${b.textContent || b.getAttribute('aria-label')}: ${is}, not ${was}`];
      }));
      await touch(slip, 2);
      await expect(tempo).toBeVisible();
      await page.waitForTimeout(600);
      await expect.soft(tempo).toBeVisible();
      expect.soft(await lit(tempo)).toEqual([]);
      if (process.env.L76_SHOTS) await page.screenshot({ path: join(process.env.L76_SHOTS, `toque-andamento-${name}.png`) });
      // Later, a touch is an answer; and a key always is
      if (await tempo.isVisible()) await touch(tempo, 1);
      await expect(checks).toBeVisible();
      await page.waitForTimeout(600);
      expect.soft(await lit(checks)).toEqual([]);
      if (process.env.L76_SHOTS) await page.screenshot({ path: join(process.env.L76_SHOTS, `toque-conferir-${name}.png`) });
      await touch(checks, 1);
      await expect(all).toBeVisible();
      await all.locator('.b.ic').press('Enter');
      await expect(all).toBeHidden({ timeout: 300 });
      // (WebKit complains of a style of its own when a <select> is filled, the tempo's figures, which its list does without)
      await (own ? on.context.close() : on.done());
      await own?.close();
    });
  }

  test('on a phone the invitation to the Vitrine, after an export, comes in the place of the notes to check, which come back after it (item L76)', async () => {
    test.setTimeout(120_000);
    serve();
    const phone = await open(true);
    const { page } = phone;
    await page.setViewportSize({ width: 390, height: 664 });
    await page.evaluate(() => Object.assign(window, { showSaveFilePicker: undefined, showDirectoryPicker: undefined }));
    await choose(phone, pdf('music'));
    await convert(phone);
    const [slip, checks, offer] = ['#cv-rate', '#doubts', '#vitrine-offer'].map((id) => page.locator(id));
    await expect(slip).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(600);
    await slip.locator('.b.ic').tap();
    await expect(checks).toBeVisible();
    await page.evaluate(() => (window as unknown as { leveCommand(name: string): void }).leveCommand('file-export'));
    await Promise.all([page.waitForEvent('download'), page.locator('dialog[open] .btn.primary').click()]);
    await expect(offer).toBeVisible();
    for (const [width, height] of [[750, 342], [390, 664]]) {
      await page.setViewportSize({ width, height });
      if (process.env.L76_SHOTS) await page.screenshot({ path: join(process.env.L76_SHOTS, `convite-${width}.png`) });
      await expect.soft(checks, `${width}x${height}`).toBeHidden();
      await expect.soft(offer, `${width}x${height}`).toBeVisible();
    }
    await offer.locator('.b').tap();
    await expect(offer).toHaveCount(0);
    await expect(checks).toBeVisible();
    await phone.done();
  });

  test('on a computer the beginning of the score is still in view when the original beside it is closed (item L76)', async () => {
    serve();
    const on = await open();
    const { page } = on;
    await choose(on, pdf('music'));
    await convert(on);
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(1, { timeout: 60_000 });
    const sheet = async () => (await page.locator('.pages canvas.page').first().boundingBox())!;
    const beside = await sheet();
    await page.locator('#rail-original').click();
    await expect(async () => expect((await sheet()).width).toBeGreaterThan(beside.width * 1.5)).toPass({ timeout: 5000 });
    expect((await sheet()).y).toBeGreaterThanOrEqual((await page.locator('#score').boundingBox())!.y);
    await on.done();
  });

  /** The long black lines there are in a strip of the screen, as the pages are drawn */
  const staffLines = async (page: Page, strip: { left: number; top: number; width: number; height: number }): Promise<number> => {
    const shot = (await page.screenshot({ clip: { x: strip.left, y: strip.top, width: strip.width, height: strip.height } })).toString('base64');
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      paint.drawImage(image, 0, 0);
      const { data: dots, width, height } = paint.getImageData(0, 0, image.width, image.height);
      let lines = 0;
      for (let y = 0, was = false; y < height; y += 1) {
        let dark = 0;
        for (let x = 0; x < width; x += 1) if (dots[(y * width + x) * 4] < 150) dark += 1;
        const line = dark > width * 0.9;
        if (line && !was) lines += 1;
        was = line;
      }
      return lines;
    }, shot);
  };

  test('Draw on a converted score: the pen’s bar, the numbering’s row and the bands there may be, none over another, and each works with the other on (items L49 and L53)', async () => {
    test.setTimeout(240_000);
    serve();
    for (const [width, height, phone] of [[1600, 1000, false], [820, 1180, true], [390, 844, true], [844, 390, true]] as const) {
      const on = await open(phone);
      const { page } = on;
      await page.setViewportSize({ width, height });
      await choose(on, png('dotted=0 notempo'));
      await convert(on);
      const at = `${width}x${height}`;
      const row = page.locator('#number-all');
      // (on a phone the row is the last of the notices, one at a time: item L76)
      if (width < 600 || height < 500) {
        await rated(page);
        await page.getByRole('button', { name: 'Fechar sem andamento' }).tap();
      }
      await expect(row, at).toBeVisible({ timeout: 60_000 });
      const before = (await numbered(page)).numbers;
      await page.evaluate(() => (window as unknown as { leveCommand(name: string): void }).leveCommand('draw-on'));
      const dock = page.locator('.ink-dock');
      await expect(dock.locator('.ink-bar'), at).toBeVisible();
      const pen = new Pen(page);
      await pen.quiet();
      // Whoever is on the screen of these has a place of its own
      const apart = async (when: string): Promise<void> => {
        if (process.env.DRAW_SHOTS) await page.screenshot({ path: join(process.env.DRAW_SHOTS, `${at}-${when}.png`) });
        const boxes: { name: string; box: { x: number; y: number; width: number; height: number } }[] = [];
        for (const name of ['.ink-bar', '#number-all', '#draw-mode', '#tempo-ask', '#cv-rate', '#same-mark', '#doubts']) {
          const box = await page.locator(name).filter({ visible: true }).first().boundingBox({ timeout: 300 }).catch(() => null);
          if (box) boxes.push({ name, box });
        }
        // (the bar's own buttons too, with the original beside a phone's score; and a staff is in view, over the bar)
        const parts = await dock.evaluate((el) => [...el.querySelectorAll<HTMLElement>('.ink-how .b, .ink-tools .b, .ink-convert')].filter((b) => b.offsetParent).map((b) => {
          const { left, right } = b.getBoundingClientRect();
          return { left, right, cut: b.scrollWidth > b.clientWidth + 1 };
        }));
        const bar = boxes.find((b) => b.name === '.ink-bar')!.box;
        for (const [i, part] of parts.entries()) {
          expect(part.left, `${at} ${when} button ${i}`).toBeGreaterThanOrEqual(i ? parts[i - 1].right - 2 : bar.x);
          expect(part.right, `${at} ${when} button ${i}`).toBeLessThanOrEqual(bar.x + bar.width);
          expect(part.cut, `${at} ${when} button ${i}`).toBe(false);
        }
        const { x: left, y: top, width: wide } = (await page.locator('#score').boundingBox())!;
        await expect.poll(() => staffLines(page, { left: left + wide / 2, top, width: 120, height: bar.y - top }), `${at} ${when}: a staff in view`).toBeGreaterThanOrEqual(5);
        for (const [i, a] of boxes.entries()) {
          expect(a.box.x, `${at} ${when} ${a.name}`).toBeGreaterThanOrEqual(-1);
          expect(a.box.x + a.box.width, `${at} ${when} ${a.name}`).toBeLessThanOrEqual(width + 1);
          for (const b of boxes.slice(i + 1)) {
            const over = Math.min(a.box.x + a.box.width, b.box.x + b.box.width) - Math.max(a.box.x, b.box.x) > 1 && Math.min(a.box.y + a.box.height, b.box.y + b.box.height) - Math.max(a.box.y, b.box.y) > 1;
            expect(over, `${at} ${when}: ${a.name} and ${b.name}`).toBe(false);
          }
        }
      };
      // (on a phone what the pen's bar says lies on the score, and not on a band open between the two: item L73)
      if (width < 600 || height < 500) {
        const said = (await page.locator('.ink-say').boundingBox())!;
        const score = (await page.locator('#score').boundingBox())!;
        expect(said.y + said.height, at).toBeLessThanOrEqual(score.y + score.height);
        expect(said.x + said.width, at).toBeLessThanOrEqual(score.x + score.width);
        expect(said.x, at).toBeGreaterThanOrEqual(score.x);
      }
      await apart('open');
      if (height < 500) {
        // (a phone on its side has no height for the row and a staff over the pen's bar)
        await expect(row, at).toBeHidden();
        await page.locator('#write').click();
        await expect(row, at).toBeVisible();
      } else {
        const box = row.getByRole('checkbox');
        await row.locator('label').click();
        await expect(box, at).toBeChecked();
        await expect.poll(async () => (await numbered(page)).numbers, at).toEqual(range(1, 10));
        await pen.quiet();
        await expect(dock.locator('.ink-bar'), at).toBeVisible();
        await apart('numbered');
        // (the pen's Undo takes the numbers back too)
        await dock.getByRole('button', { name: 'Desfazer' }).click();
        await expect(box, at).not.toBeChecked();
        await expect.poll(async () => (await numbered(page)).numbers, at).toEqual(before);
      }
      await on.done();
    }

    // "How did it go?" waits while Draw is on, where the pen's bar is
    const on = await open();
    await choose(on, png('dotted=0'));
    await convert(on);
    const slip = on.page.locator('#cv-rate');
    await expect(slip).toBeVisible({ timeout: 60_000 });
    await on.page.locator('#draw-mode button').nth(1).click();
    await expect(on.page.locator('.ink-bar')).toBeVisible();
    await expect(slip).toBeHidden();
    await expect(on.page.locator('#number-all')).toBeVisible();
    await on.page.locator('#draw-mode button').first().click();
    await expect(slip).toBeVisible();
    await on.done();
  });

  test('the measures that don’t add up: gone to in the score and in the photo, doubled in one step, said right, and one band at a time (item L42b)', async () => {
    test.setTimeout(150_000);
    serve();
    /** How long each measure of the flute lasts, in quarters, as the score would be saved */
    const lasts = async (page: Page) => {
      const { mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump());
      const files = unzipSync(Buffer.from(mscz, 'base64'));
      const mscx = strFromU8(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!]);
      const staff = mscx.match(/<Staff id="1">\s*(?:<VBox>[\s\S]*?<\/VBox>\s*)?<Measure[\s\S]*?<\/Staff>/)![0];
      return staff.match(/<Measure[\s\S]*?<\/Measure>/g)!.map((m) => m.match(/<durationType>\w+/g)!.map((d) => d.slice(14)).join(' '));
    };
    const [band, checks, asks, slip] = ['#odd-measures', '#doubts', '#tempo-ask', '#cv-rate'];
    const on = await open();
    const { page } = on;
    // (a picture the browser can show, so the original is beside the score, with the stand-in's words after its end)
    const photo = Buffer.from(await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 1000 });
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }));
    const picture = (words: string) => ({ name: 'folha.png', mimeType: 'image/png', buffer: Buffer.concat([photo, Buffer.from(` ${words}`)]) });
    await choose(on, picture('oddbars notempo'));
    await convert(on);

    // One at a time: the tempo, then the measures, then the notes to check with "how did it go?"
    await expect(page.locator(asks)).toBeVisible({ timeout: 40_000 });
    await expect(page.locator('.pages .doubt-ring')).toHaveCount(1);
    for (const other of [band, checks, slip]) await expect(page.locator(other)).toBeHidden();
    await page.locator(asks).getByRole('button', { name: 'Fechar sem andamento' }).click();
    const bar = page.getByRole('region', { name: 'Compassos para conferir' });
    await expect(bar).toContainText('Confira estes 6 compassos');
    await expect(bar).toContainText('Pode ser assim no original. Se cada nota durar o dobro, os compassos 1, 2, 5 e 7 fecham.');
    for (const other of [asks, checks, slip]) await expect(page.locator(other)).toBeHidden();
    const chips = bar.getByRole('group').getByRole('button');
    const numbers = ['1', '2', '5', '7', '9', '10'];
    await expect(chips).toHaveText(numbers);
    const double = bar.getByRole('button', { name: /^Dobrar a duração/ });
    const right = bar.getByRole('button', { name: 'Está certo' });
    await expect(right).toHaveAttribute('aria-disabled', 'true');

    // To a measure, by the keyboard: selected in the score and marked in the photo, on the staff that is short
    const chip = (n: number) => bar.getByRole('button', { name: `Compasso ${n}`, exact: true });
    await chip(9).focus();
    await page.keyboard.press('Enter');
    await expect(chip(9)).toBeFocused();
    await expect(chip(9)).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toContainText('Compasso 9: as notas somam 3/4, e não 4/4.');
    await expect(page.locator('#original .or-mark')).toHaveCount(1);
    await expect(page.locator('#status')).toContainText('Compasso inicial: 9');
    await expect(double).toBeHidden();
    await chip(10).click();
    await expect(bar).toContainText('Compasso 10: as notas somam 5/4, e não 4/4.');

    // One doubled: only it, in one step to undo, which brings it back
    const before = await lasts(page);
    await chip(5).click();
    await expect(double).toHaveAccessibleName('Dobrar a duração: Compasso 5');
    await double.click();
    await expect(chips).toHaveText(numbers.filter((n) => n !== '5'));
    const one = await lasts(page);
    expect(one[4]).toBe('quarter eighth eighth quarter quarter');
    expect(one.map((m, i) => (i === 4 ? before[4] : m))).toEqual(before);
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(chips).toHaveText(numbers);
    expect(await lasts(page)).toEqual(before);
    await expect(page.locator('[data-a="action://notation/undo"]').first()).toHaveAttribute('aria-disabled', 'true');

    // A measure put before the first: they follow, by their new numbers
    await chip(1).click();
    await expect(page.locator('#status')).toContainText('Compasso inicial: 1');
    await command(page, 'insert-measure');
    await expect(chips).toHaveText(numbers.map((n) => String(Number(n) + 1)));
    await page.locator('#score').focus();
    await page.keyboard.press('Control+z');
    await expect(chips).toHaveText(numbers);

    // Closed, the notes to check come; asked for again, none chosen this time, all of them doubled at once
    await on.done();
    const again = await open();
    const there = again.page;
    await choose(again, picture('oddbars'));
    await convert(again);
    const bar2 = there.locator(band);
    await expect(bar2).toBeVisible({ timeout: 40_000 });
    const rail = there.locator('#rail-doubts');
    await expect(rail).toHaveAttribute('aria-expanded', 'true');
    await bar2.getByRole('button', { name: 'Esconder os compassos para conferir' }).click();
    await expect(bar2).toBeHidden();
    await expect(rail).toBeFocused();
    await expect(there.locator(checks)).toBeVisible();
    await rail.click();
    await expect(there.locator(checks)).toBeHidden();
    await expect(rail).toHaveAttribute('aria-expanded', 'false');
    await rail.click();
    await expect(bar2).toBeVisible();
    await expect(there.locator(checks)).toBeHidden();
    await bar2.getByRole('button', { name: 'Dobrar a duração: Compasso 1, Compasso 2, Compasso 5, Compasso 7' }).click();
    await expect(bar2).toContainText('Confira estes 2 compassos');
    await expect(there.locator('#toast')).toContainText('As notas agora duram o dobro.');
    await expect(bar2.locator('.btn')).toBeHidden();
    // Said right, one after the other; the last one gone, the notes to check come, and the keyboard is in the score
    await bar2.getByRole('button', { name: 'Compasso 9' }).click();
    const ok = bar2.getByRole('button', { name: 'Está certo' });
    await ok.click();
    await expect(bar2).toContainText('Compasso 10: as notas somam 5/4');
    await ok.click();
    await expect(bar2).toBeHidden();
    await expect(there.locator('#score')).toBeFocused();
    await expect(there.locator(checks)).toBeVisible();
    await expect(there.locator(slip)).toBeVisible();
    // What was doubled is undone in one step, and asks again; what was said right does not
    await there.keyboard.press('Control+z');
    await expect(bar2.getByRole('group').getByRole('button')).toHaveText(['1', '2', '5', '7']);
    await again.done();

    // On a phone and on a tablet, by touch, within the screen; and a score that adds up shows nothing
    const phone = await open(true);
    await choose(phone, pdf('oddbars'));
    await convert(phone);
    const touch = phone.page.locator(band);
    await rated(phone.page);
    await expect(touch).toBeVisible({ timeout: 40_000 });
    for (const [width, height] of [[820, 1180], [844, 390], [390, 844]]) {
      await phone.page.setViewportSize({ width, height });
      for (const field of await touch.locator('button:visible').all()) {
        const box = (await field.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      expect(await phone.page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await touch.getByRole('button', { name: 'Compasso 7', exact: true }).tap();
    await touch.getByRole('button', { name: /^Dobrar a duração/ }).tap();
    await expect(touch.getByRole('group').getByRole('button')).toHaveText(numbers.filter((n) => n !== '7'));
    await phone.done();
    const whole = await open();
    await choose(whole, png('music'));
    await convert(whole);
    await expect(whole.page.locator(checks)).toBeVisible({ timeout: 40_000 });
    await expect(whole.page.locator(band)).toBeHidden();
    await whole.done();
  });

  test('the rests of many measures: joined as in the original with all their measures there, and one whose number could not be read is told (item L44b)', async () => {
    serve();
    for (const phone of [false, true]) {
      const on = await open(phone);
      const { page } = on;
      await choose(on, png('longrests'));
      await convert(on);
      const bar = page.getByRole('region', { name: 'Compassos para conferir' });
      if (phone) await rated(page);
      await expect(bar).toBeVisible({ timeout: 40_000 });
      // Nine measures, the ones of the rest of 4 too, which is drawn as one
      const { mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump());
      const files = unzipSync(Buffer.from(mscz, 'base64'));
      const text = (end: string) => strFromU8(files[Object.keys(files).find((name) => name.endsWith(end) && !name.includes('/'))!]);
      expect(text('.mscx').match(/<Measure>/g)).toHaveLength(9);
      expect(text('.mscx')).toContain('<multiMeasureRest>4</multiMeasureRest>');
      expect(text('.mss')).toContain('<createMultiMeasureRests>1</createMultiMeasureRests>');

      const chips = bar.getByRole('group').getByRole('button');
      await expect(chips).toHaveText(['7', '8']);
      await expect(bar).toContainText('Confira estes 2 compassos');
      await expect(bar).toContainText('ou uma pausa mais longa ficou aqui com um compasso só.');
      // (and the doubtful note, which comes after the rest, has its ring)
      await expect(page.locator('.pages .doubt-ring')).toHaveCount(1);
      const seven = bar.getByRole('button', { name: 'Compasso 7', exact: true });
      await seven.click();
      await expect(bar).toContainText('Compasso 7: não deu para ler quantos compassos dura esta pausa.');
      await expect(bar).toContainText('Veja o número em cima dela no original e acrescente os que faltam.');
      await expect(page.locator('#status')).toContainText('Compasso inicial: 7');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      // A measure put beside it: it is not asked about any more, until that is undone
      await command(page, 'insert-measure');
      await expect(chips).toHaveText(['9']);
      await page.locator('#score').focus();
      await page.keyboard.press('Control+z');
      await expect(chips).toHaveText(['7', '8']);
      await seven.click();
      await bar.getByRole('button', { name: 'Está certo' }).click();
      await expect(chips).toHaveText(['8']);
      await expect(bar).toContainText('Compasso 8: as notas somam 3/4, e não 4/4.');
      await on.done();
    }
  });
  test('what lies over the pages follows them when the window changes size, and a phone on its side keeps the score and Play in view', async () => {
    serve();
    const on = await open(true);
    const { page } = on;
    await page.setViewportSize({ width: 390, height: 664 });
    await choose(on, pdf('music'));
    await convert(on);
    const ring = page.locator('.pages .doubt-ring');
    await expect(ring).toHaveCount(1, { timeout: 40_000 });
    // (the original's pane closed: the whole view is the score's)
    await page.locator('#rail-original').tap();
    await expect(page.locator('#original')).toBeHidden();
    /** Where the middle of what is laid over is, from the page's corner, and where the page is */
    const place = (of: string, p = page) => p.evaluate((selector) => {
      const sheet = document.querySelector('.pages canvas.page')!.getBoundingClientRect();
      const box = document.querySelector(`.pages ${selector}`)!.getBoundingClientRect();
      return { x: box.left + box.width / 2 - sheet.left, y: box.top + box.height / 2 - sheet.top, left: sheet.left };
    }, of);
    const first = await place('.doubt-ring');
    const lefts = new Set([first.left]);
    for (const [width, height] of [[820, 1180], [1180, 820], [750, 342], [844, 390], [390, 664]]) {
      await page.setViewportSize({ width, height });
      await expect(async () => {
        const now = await place('.doubt-ring');
        expect(Math.hypot(now.x - first.x, now.y - first.y), `${width}x${height}`).toBeLessThan(0.6);
        lefts.add(now.left);
      }).toPass({ timeout: 5000 });
    }
    expect(lefts.size).toBeGreaterThan(3);

    // On its side, with the slip and then with the band (item L76): the score between the bars and it, and Play free
    for (const band of ['#cv-rate', '#doubts']) {
      for (const [width, height] of [[750, 342], [844, 390]]) {
        await page.setViewportSize({ width, height });
        await expect(page.locator(band)).toBeVisible();
        await expect(page.locator(band === '#doubts' ? '#cv-rate' : '#doubts')).toBeHidden();
        const [under, desk] = [(await page.locator(band).boundingBox())!, (await page.locator('#score').boundingBox())!];
        expect(desk.height, `${width}x${height}`).toBeGreaterThan(180);
        expect(desk.y + desk.height).toBeLessThanOrEqual(under.y + 1);
        const free = (selector: string) => page.locator(selector).evaluate((el) => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        for (const selector of ['#play', `${band} button:not([aria-disabled="true"])`]) expect(await free(`${selector} >> nth=0`), selector).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
      if (band === '#cv-rate') await rated(page);
    }
    // (a note gone to: its keys come under the band, and the score stays in view)
    await page.locator('#doubts').getByRole('button', { name: 'Próxima nota para conferir' }).tap();
    await expect(page.locator('#note-keys')).toBeVisible();
    expect((await page.locator('#score').boundingBox())!.height).toBeGreaterThan(120);
    await on.done();

    // On a computer: a panel opened, the window made narrower, and the piece a page drawn large is shown by
    const pc = await open();
    await pc.page.setViewportSize({ width: 1600, height: 1000 });
    await choose(pc, pdf('music'));
    await convert(pc);
    await expect(pc.page.locator('.pages .doubt-ring')).toHaveCount(1, { timeout: 40_000 });
    const zoom = async (value: string) => {
      await pc.page.locator('#zoom-level').fill(value);
      await pc.page.locator('#zoom-level').press('Enter');
    };
    await zoom('40');
    await pc.page.locator('#score').focus();
    await pc.page.keyboard.press('Control+a');
    await expect(pc.page.locator('.pages .sel-range').first()).toBeVisible();
    const over = ['.doubt-ring', '.sel-range'];
    const were = await Promise.all(over.map((of) => place(of, pc.page)));
    const stay = (what: string) => expect(async () => {
      const now = await Promise.all(over.map((of) => place(of, pc.page)));
      now.forEach((at, i) => expect(Math.hypot(at.x - were[i].x, at.y - were[i].y), `${over[i]}, ${what}`).toBeLessThan(0.6));
      expect(Math.abs(now[0].left - were[0].left), what).toBeGreaterThan(20);
    }).toPass({ timeout: 5000 });
    await pc.page.locator('#rail [data-panel="palettes"]').click();
    await stay('a panel');
    await pc.page.setViewportSize({ width: 1300, height: 900 });
    await stay('a smaller window');
    await zoom('600');
    const off = () => pc.page.evaluate(() => {
      const piece = document.querySelector<HTMLElement>('.pages .piece')!;
      const sheet = document.querySelector(`.pages canvas.page[data-index="${piece.dataset.index}"]`)!.getBoundingClientRect();
      const [x, y] = piece.dataset.rect!.split(' ').map((n) => Number(n) / devicePixelRatio);
      const box = piece.getBoundingClientRect();
      return Math.hypot(box.left - sheet.left - x, box.top - sheet.top - y);
    });
    await expect(pc.page.locator('.pages .piece')).toHaveCount(1);
    expect(await off()).toBeLessThan(0.6);
    await pc.page.setViewportSize({ width: 1090, height: 900 });
    await pc.page.waitForTimeout(300);
    expect(await off()).toBeLessThan(0.6);
    await pc.done();
  });

  test('the converter of this computer ended by the browser (no memory): the file goes to the service, and nothing hangs', async () => {
    serve();
    const on = await open();
    const { page } = on;
    await page.route(`https://${HOST}/health`, (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: { ok: true, queued: 9, running: 1 } }));
    // (a frame that began, and answers nothing more: what the app sees of one whose process is gone)
    await page.route('**/homr.html', (route) => route.fulfill({ contentType: 'text/html', body: '<script>parent.postMessage({ type: "ready", isolated: true, cores: 4 }, location.origin)</script>' }));
    await choose(on, pdf('music sleep=100'));
    await convert(on);
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect.poll(posted, { timeout: 60_000 }).toBe(1);
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /coral\.musicxml/ })).toBeVisible({ timeout: 30_000 });
    await on.context.close();
  });

  test('the saving code, missed once with no internet, is asked again', async () => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    await page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let missed = 0;
    await page.route('**/assets/saving-*.js', (route) => {
      missed += 1;
      return route.abort();
    });
    await page.goto(url);
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect.poll(() => missed, { timeout: 10_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(2000);
    await page.unroute('**/assets/saving-*.js');
    await page.locator('#file').setInputFiles('tests/fixtures/search-fixture.musicxml');
    await expect(page.locator('.tablist').getByRole('tab', { selected: true })).toContainText('search-fixture', { timeout: 30_000 });
    const download = page.waitForEvent('download', { timeout: 20_000 });
    await page.evaluate(() => (window as unknown as { leveCommand(name: string): void }).leveCommand('file-save'));
    expect((await download).suggestedFilename()).toMatch(/\.mscz$/);
    expect(errors.filter((e) => /saving/.test(e))).toEqual([]);
    await context.close();
  });

  test('a file that is gone from the disk is said, and nothing hangs', async () => {
    serve();
    const on = await open();
    const { page, dialog, question } = on;
    // (a File whose bytes can no longer be read, as one moved or deleted after it was chosen)
    await page.evaluate(() => {
      const gone = () => Promise.reject(new DOMException('gone', 'NotReadableError'));
      const file = new File(['%PDF-1.7 music'], 'sumiu.pdf', { type: 'application/pdf' });
      Object.assign(file, { arrayBuffer: gone, slice: () => ({ arrayBuffer: gone }) });
      const transfer = { types: ['Files'], files: [file], dropEffect: 'none' };
      const drop = new Event('drop', { bubbles: true, cancelable: true });
      Object.assign(drop, { dataTransfer: transfer });
      document.querySelector('#convert-dlg')!.dispatchEvent(drop);
    });
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await convert(on);
    await expect(question).toContainText(T.notHandedT, { timeout: 15_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    expect(posted()).toBe(0);
    await on.done();
  });

  // --- Item L43: a PDF with more pages than one conversion takes

  const PDFIUM = existsSync('dist-leve/homr/pdfium.wasm');
  const book = (count: number, does: string | ((page: number) => string) = 'music', name = 'livro.pdf') => ({ name, mimeType: 'application/pdf', buffer: manyPages(count, does) });
  /** The pages of the PDF the service is converting now, by the numbers written in them */
  const atService = (): number[] => {
    const pdfs = readdirSync(join(work, 'jobs'), { recursive: true }).map(String).filter((f) => f.endsWith('.pdf'));
    return pdfs.length ? numbersIn(readFileSync(join(work, 'jobs', pdfs[0]))) : [];
  };

  test('a PDF of 14 pages on a phone: the pages chosen by their pictures or written, a score of those, and then the others (item L43)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const on = await open(true);
    const { page, dialog, question } = on;
    const field = dialog.getByLabel(T.pagesField);
    const said = dialog.locator('.cv-pages-said');
    const sheet = (n: number) => dialog.getByRole('checkbox', { name: T.page.replace('%1', String(n)), exact: true });
    const chosen = () => dialog.locator('.cv-sheet input').evaluateAll((all) => all.flatMap((box, i) => ((box as HTMLInputElement).checked ? [i + 1] : [])));
    await choose(on, book(14, 'music_sleep=2500'));

    // How many it has, all of them chosen (item L43c), how long they take and what is left today; each page with its picture
    await expect(dialog.getByRole('group', { name: 'Este PDF tem 14 páginas' })).toBeVisible();
    await expect(dialog).toContainText('Todas viram uma partitura só, convertidas em partes de até 10 páginas.');
    await expect(dialog).toContainText('Cada página conta no limite do dia, que é de 150 páginas ou minutos de música.');
    await expect(field).toHaveValue('1-14');
    await expect(said).toHaveText('14 páginas escolhidas. A conversão deve levar menos de um minuto, mais a fila, se houver.');
    expect(await chosen()).toEqual(range(1, 14));
    await expect(dialog.locator('.cv-sheet canvas').first()).toBeAttached();
    await expect.poll(() => dialog.locator('.cv-sheet canvas').first().evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      let ink = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 128) ink += 1;
      return ink > 50;
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    // One less, by touch
    await sheet(12).tap();
    await expect(field).toHaveValue('1-11, 13-14');
    // None, a page that is not there, and what is not a number
    await dialog.getByRole('button', { name: T.pagesClear }).tap();
    await expect(said).toHaveText(T.pagesNone);
    expect(await chosen()).toEqual([]);
    await field.fill('11-15');
    await field.press('Enter');
    await expect(said).toHaveText('Este PDF vai da página 1 à página 14.');
    await field.fill('tudo');
    await field.blur();
    await expect(said).toHaveText(T.pagesWrong);
    await convert(on);
    expect(posted()).toBe(0);
    // Written: the pictures follow
    await field.fill('14, 11-12');
    expect(await chosen()).toEqual([11, 12, 14]);
    await field.blur();
    await expect(field).toHaveValue('11-12, 14');
    await sheet(13).tap();
    await expect(field).toHaveValue('11-14');

    // Only those go; the original beside the score has them, with the numbers of the whole PDF
    await convert(on);
    await expect(dialog).toHaveAttribute('data-page', 'progress');
    await expect.poll(atService, { timeout: 15_000 }).toEqual([11, 12, 13, 14]);
    const pane = page.locator('#original');
    await expect(pane).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
    await expect(pane.locator('.or-page')).toHaveCount(4);
    await expect(pane.locator('.or-page').first()).toHaveAttribute('aria-label', 'Página 11 do original');
    await expect(pane.locator('.or-name')).toHaveText('Páginas 11-14 de livro.pdf');

    // The person left the others out: they are not offered, and the same PDF says the ones done
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();
    await command(page);
    await expect(dialog.getByRole('button', { name: T.pagesGo })).toHaveCount(0);
    await choose(on, book(14, 'music_sleep=2500'));
    await expect(field).toHaveValue('1-10');
    await expect(dialog).toContainText('Já convertidas: 11-14.');
    await convert(on);
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(1, 10));
    await expect(pane.locator('.or-page')).toHaveCount(10, { timeout: 60_000 });
    // All of it converted: nothing more is offered
    await command(page);
    await expect(dialog).toHaveAttribute('data-page', 'select');
    await expect(dialog.getByRole('button', { name: T.pagesGo })).toHaveCount(0);
    await expect(question).toBeHidden();
    await on.done();
  });

  test('every page of a long PDF, in two pieces, is one count: the measures numbered from 1 to the last (item L49)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page, dialog } = on;
    await choose(on, book(13, 'music_sleep=2500'));
    await convert(on);
    const box = dialog.getByRole('checkbox', { name: NUMBER });
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(1, 10));
    await box.check();
    // (the next piece has its own view, and what was chosen, with the keyboard where it was)
    await expect.poll(atService, { timeout: 30_000 }).toEqual(range(11, 13));
    await expect(box).toBeChecked();
    await expect(box).toBeFocused();
    await expect(page.locator('#number-all')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#number-all').getByRole('checkbox')).toBeChecked();
    await expect.poll(async () => (await numbered(page)).numbers).toEqual(range(1, 13));
    await on.done();
  });

  test('a PDF with a score and the part of each instrument: only the score, which pages stayed out, and all of them if wanted (item L59)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page, question } = on;
    const pages = page.locator('#original .or-page');
    const count = () => page.evaluate(() => (window as unknown as { leveAsk(source: string): Promise<number> }).leveAsk('out.value = curScore ? curScore.nmeasures : 0;'));
    // Twelve pages, in two pieces: the score in the first four, and the second piece has nothing but parts
    const scores: (string | null)[] = [];
    between = async ({ body, pass, answer }) => {
      scores.push(/name="score"\r\n\r\n([^\r]*)/.exec(body.toString('latin1'))?.[1] ?? null);
      const back = await pass(body);
      answer(back.status, back.body);
    };
    await choose(on, book(12, 'music_partsfrom=5'));
    await convert(on);
    await expect(question).toContainText(T.partsOutT, { timeout: 60_000 });
    await expect(question).toContainText('a parte de cada instrumento (páginas: 5-12)');
    expect(scores).toEqual(['0+', '4:4:1']);
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(question).toBeHidden();
    await expect.poll(count).toBe(4);
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();

    // A short one, converted with its parts when asked
    await command(page);
    await choose(on, book(5, 'music_partsfrom=3', 'curto.pdf'));
    await convert(on);
    await expect(question).toContainText('(páginas: 3-5)', { timeout: 60_000 });
    await question.getByRole('button', { name: T.partsToo }).click();
    await expect.poll(() => scores.length, { timeout: 30_000 }).toBe(4);
    expect(scores.slice(2)).toEqual(['0', null]);
    await expect.poll(count, { timeout: 60_000 }).toBe(5);
    await expect(question).toBeHidden();
    await expect(pages).toHaveCount(5);
    await on.done();
  });

  test('a long PDF with the keyboard; a conversion that fails keeps the pages, and Bad sends only the ones converted (item L43)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page, dialog, question } = on;
    const field = dialog.getByLabel(T.pagesField);
    const name = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    await choose(on, book(300, 'music_exit=3'));
    // As many as go in a day; one more is said, and Convert goes nowhere (item L43c)
    await expect(field).toHaveValue('1-150');
    await field.fill('1-151');
    await expect(dialog.locator('.cv-pages-said')).toHaveText('São 151 páginas escolhidas, e dá para converter até 150 por dia. Tire 1.');
    await convert(on);
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(posted()).toBe(0);
    await field.fill('1-10');
    // Only the pictures near what is seen are there, also after going to the end
    await expect(dialog.locator('.cv-sheet')).toHaveCount(300);
    await expect.poll(() => dialog.locator('.cv-sheet canvas').count()).toBeGreaterThan(4);
    expect(await dialog.locator('.cv-sheet canvas').count()).toBeLessThan(60);
    // One stop of Tab, then the arrows
    await field.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await name()).toBe('Página 1');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(field).toHaveValue('1, 3-10');
    await page.keyboard.press('End');
    expect(await name()).toBe('Página 300');
    await page.keyboard.press('Space');
    await expect(field).toHaveValue('1, 3-10, 300');
    await expect(dialog.locator('.cv-sheet').last().locator('canvas')).toBeVisible();
    await expect(dialog.locator('.cv-sheet').first().locator('canvas')).toHaveCount(0);
    expect(await dialog.locator('.cv-sheet canvas').count()).toBeLessThan(60);
    await page.keyboard.press('ArrowUp');
    expect(Number((await name())!.slice(7))).toBeLessThan(300);
    // The page the arrows reach is never under the pages written, which stay in view
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('ArrowUp');
      expect(await page.evaluate(() => document.activeElement!.getBoundingClientRect().top - document.querySelector('.cv-pages-bar')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    }
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(T.cancel);

    // It fails: the pages are the same, and Retry sends them again
    await field.fill('7, 300');
    await convert(on);
    await expect(question).toContainText(T.failedT, { timeout: 30_000 });
    await question.getByRole('button', { name: T.retry }).click();
    await expect.poll(posted).toBe(2);
    await expect(question).toContainText(T.failedT, { timeout: 30_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(field).toHaveValue('7, 300');

    // Another one that converts: the file sent with Bad has only its pages
    await dialog.getByRole('button', { name: T.back }).click();
    await question.getByRole('button', { name: T.yesBack }).click();
    await choose(on, book(20));
    await field.fill('19-20');
    await convert(on);
    const slip = page.locator('#cv-rate');
    await slip.getByRole('button', { name: T.bad }).click({ timeout: 60_000 });
    await slip.getByRole('textbox').fill('Duas páginas.');
    await box(page).check();
    await submit(page).click();
    await expect(slip.getByRole('heading', { name: T.fileSentT })).toBeVisible({ timeout: 15_000 });
    expect(numbersIn(sent((await slip.locator('strong').textContent())!)['original-01.pdf'])).toEqual([19, 20]);
    await on.done();
  });

  test('a PDF that fits goes as it is, one with a password is said at once, and without PDFium the service still says how many pages are too many (item L43)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page, dialog, question } = on;
    const locked = { name: 'fechado.pdf', mimeType: 'application/pdf', buffer: readFileSync('tests/fixtures/locked.pdf') };
    await dialog.locator('input[type=file][multiple]').setInputFiles(locked);
    await expect(question).toContainText(T.lockedT, { timeout: 15_000 });
    await expect(question.getByRole('button', { name: T.tell })).toBeVisible();
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');
    expect(posted()).toBe(0);

    const short = book(3, 'music_sleep=2500', 'curto.pdf');
    await choose(on, short);
    await page.waitForTimeout(1000);
    await expect(dialog.locator('.cv-sheets')).toHaveCount(0);
    await convert(on);
    await expect.poll(atService, { timeout: 15_000 }).toEqual([1, 2, 3]);
    await expect(page.locator('#original .or-name')).toHaveText('curto.pdf', { timeout: 60_000 });

    await page.route('**/homr/files.json*', (route) => route.fulfill({ status: 404 }));
    await command(page);
    await choose(on, book(14));
    await convert(on);
    await expect(question).toContainText(T.tooManyPagesT, { timeout: 40_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await on.done();
  });

  // --- Item L43c: a long PDF whole, a few pages at a time, in one score

  /** How many measures the score on the screen has: the stand-in writes one for each page */
  const measures = async (page: Page): Promise<number> => {
    const { mscz } = await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump());
    const files = unzipSync(Buffer.from(mscz, 'base64'));
    const score = Object.keys(files).find((f) => f.endsWith('.mscx'))!;
    return strFromU8(files[score]).split('<Measure').length - 1;
  };
  const pieces = () => requests.filter((r) => r.startsWith('POST /jobs')).length;
  /** The original's pane, with this many pages */
  const beside = async (page: Page, pages: number) => {
    const pane = page.locator('#original');
    await expect(pane).toHaveAttribute('data-state', 'ready', { timeout: 60_000 });
    // (the pane of the score before is there until the new one opens)
    await expect(pane.locator('.or-page')).toHaveCount(pages, { timeout: 60_000 });
    return pane;
  };

  test('a PDF of 23 pages sent once becomes one score, three conversions behind each other, also with the window closed (item L43c)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    const said: (string | undefined)[] = [];
    // (the first piece waits here: the step of the pages says how many only until it begins)
    let goes = () => {};
    const seen = new Promise<void>((done) => (goes = done));
    between = async ({ body, pass, answer }) => {
      await seen;
      said.push(/name="times"\r\n\r\n([^\r]*)/.exec(body.toString('latin1'))?.[1]);
      const given = await pass(body);
      answer(given.status, given.body);
    };
    const on = await open(true);
    const { page, dialog, question } = on;
    await choose(on, book(23, 'music_tells_sleep=3000'));
    await convert(on);
    const steps = dialog.locator('.cvp-steps');
    await expect(steps).toContainText('Ler as 23 páginas');
    goes();
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(1, 10));
    await expect(dialog.locator('.cvp-page')).toHaveText('Página 1 de 23');
    await expect(dialog).toContainText('deixe o app aberto');
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(11, 20));
    // The pages counted along the PDF, and the step the same as before
    await expect(dialog.locator('.cvp-page')).toHaveText('Página 11 de 23', { timeout: 10_000 });
    await expect(steps.locator('[data-state=now]')).toHaveCount(1);
    expect(Number(await steps.locator('[role=progressbar]').getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(43);
    await expect(dialog.locator('.cvp-sheet canvas')).toBeVisible();
    // Closed: it goes on, and the score opens from the slip
    await dialog.getByRole('button', { name: T.close, exact: true }).last().click();
    await expect.poll(atService, { timeout: 15_000 }).toEqual([21, 22, 23]);
    await page.getByRole('button', { name: T.openIt, exact: true }).click({ timeout: 30_000 });
    const pane = await beside(page, 23);
    await expect(pane.locator('.or-page').last()).toHaveAttribute('aria-label', 'Página 23 do original');
    expect(await measures(page)).toBe(23);
    expect(said).toEqual([undefined, '4/4', '4/4']);
    await expect(question).toBeHidden();
    await command(page);
    await expect(dialog.getByRole('button', { name: T.pagesGo })).toHaveCount(0);
    expect(kept()).toEqual([]);
    await on.done();
  });

  test('the limit of the day ends in the middle of a long PDF: the score has what fitted, says what is missing, and nothing is lost (item L43c)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve({ DAILY_UNITS_PER_DEVICE: '14' });
    const on = await open();
    const { page, dialog, question } = on;
    // (where the app cannot convert by itself, as on a phone: a computer with Chrome or Edge goes on in the browser)
    const alone = () => void delete (WebAssembly as unknown as { Suspending?: unknown }).Suspending;
    await page.addInitScript(alone);
    await page.evaluate(alone);
    await expect.poll(() => requests.includes('GET /limits')).toBe(true);
    await choose(on, book(23));
    const field = dialog.getByLabel(T.pagesField);
    await expect(field).toHaveValue('1-14');
    // (what was left was less than the app thought: another tab converted meanwhile, for one)
    await page.route(`https://${HOST}/limits`, (route) => route.abort());
    await field.fill('1-13');
    await convert(on);
    await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
    expect(await measures(page)).toBe(13);
    await command(page);
    await expect(dialog).toContainText('livro.pdf: falta converter as páginas 14-23.');
    await page.keyboard.press('Escape');

    await service!.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    serve({ DAILY_UNITS_PER_DEVICE: '14' });
    await page.unroute(`https://${HOST}/limits`);
    await page.route(`https://${HOST}/limits`, (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: {} }));
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await command(page);
    await choose(on, book(23));
    await expect(field).toHaveValue('1-23');
    await convert(on);
    await expect(question).toContainText(T.longCutT, { timeout: 60_000 });
    await expect(question).toContainText('Páginas na partitura: 1-14. Páginas que faltam: 15-23.');
    expect(await measures(page)).toBe(14);
    const pane = await beside(page, 14);
    await expect(pane.locator('.or-name')).toHaveText('Páginas 1-14 de livro.pdf');
    // Continued on the same day: said again, no second score, and still there to go on with
    const tabs = await page.locator('.tablist [role=tab]').count();
    await question.getByRole('button', { name: T.pagesGo }).click();
    await expect(question).toContainText(T.dailyT, { timeout: 30_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');
    await expect(dialog).toContainText('livro.pdf: falta converter as páginas 15-23.');
    expect(await page.locator('.tablist [role=tab]').count()).toBe(tabs);
    await on.done();
  });

  test('a piece that fails goes once more and then ends the score there; Continue makes the whole one; pages with no music are said (item L43c)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(180_000);
    serve();
    let broken = true;
    between = async ({ body, pass, answer }) => {
      // (the second piece becomes one the converter breaks with, until it is let through)
      const breaks = body.toString('latin1').replace(/(name="bytes"\r\n\r\n)(\d+)/, (_, name: string, size: string) => name + (Number(size) + 6)).replace('%%EOF', '$&exit=3');
      const given = await pass(broken && numbersIn(body).includes(12) ? Buffer.from(breaks, 'latin1') : body);
      answer(given.status, given.body);
    };
    const on = await open();
    const { page, dialog, question } = on;
    await choose(on, book(33, (n) => (n === 25 ? 'music_exit=2' : 'music')));
    await convert(on);
    await expect(question).toContainText(T.longCutT, { timeout: 60_000 });
    await expect(question).toContainText('Páginas na partitura: 1-10. Páginas que faltam: 11-33.');
    expect(pieces()).toBe(3);
    expect(await measures(page)).toBe(10);
    broken = false;
    await question.getByRole('button', { name: T.pagesGo }).click();
    await expect(dialog).toHaveAttribute('data-page', 'progress');
    await expect(question).toContainText('As páginas 21-22, 24-29 parecem ter música', { timeout: 60_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    expect(await measures(page)).toBe(23);
    // (23 and 30 have only words)
    await expect((await beside(page, 33)).locator('.or-empty')).toHaveCount(10);
    expect(pieces()).toBe(6);
    await on.done();
  });

  test('the pages of a PDF that are not in the score are said once, by their numbers, and seen in the original; not a cover, a blank page or the parts (item L80)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(400_000);
    serve({ DAILY_UNITS_PER_DEVICE: '500' });
    const on = await open();
    const { page, dialog, question } = on;
    const lost = (...pages: number[]) => (n: number) => (pages.includes(n) ? 'music_staved_quiet' : 'music_staved');
    const pane = page.locator('#original');
    const given = async (pdf: Given, written?: string) => {
      if (!(await dialog.isVisible())) await command(page);
      await choose(on, pdf);
      if (written) await dialog.getByLabel(T.pagesField).fill(written);
      await convert(on);
    };
    /** What is said, and then the score as it is: no second question. */
    const said = async (title: string, text: string, press: string) => {
      await expect(question).toContainText(title, { timeout: 60_000 });
      await expect(question).toContainText(text);
      await question.getByRole('button', { name: press, exact: true }).click();
      await expect(question.filter({ hasText: text })).toHaveCount(0);
    };
    const quietly = async (pages: number) => {
      await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
      await beside(page, pages);
      await page.waitForTimeout(400);
      await expect(question).toBeHidden();
    };
    const closeRate = () => page.locator('#cv-rate').getByRole('button', { name: T.close, exact: true }).click();
    const inView = (n: number) => pane.locator('.or-page').nth(n).evaluate((el) => {
      const [box, view] = [el.getBoundingClientRect(), el.closest('.or-view')!.getBoundingClientRect()];
      return box.top >= view.top && box.top < view.top + view.height / 2;
    });

    // Three pages without the second: seen in the original, with the keyboard there
    await given(book(3, lost(2)));
    await said('Uma página não está na partitura', 'A página 2 parece ter música', 'Ver a página 2');
    await expect.poll(() => inView(1)).toBe(true);
    await expect(pane.locator('.or-view')).toBeFocused();
    await expect(pane.locator('.or-empty')).toHaveText('Página 2: não achamos música aqui');
    expect(await measures(page)).toBe(2);
    await closeRate();
    // Complete: nothing
    await given(book(3, 'music_staved'));
    await quietly(3);
    await expect(pane.locator('.or-empty')).toHaveCount(0);
    await closeRate();
    // A page of words and a blank one: nothing is asked, and the original says it over them
    await given(book(4, (n) => (n === 2 ? 'music_quiet' : n === 4 ? 'music_blank_quiet' : 'music')));
    await quietly(4);
    await expect(pane.locator('.or-empty')).toHaveText(['Página 2: não achamos música aqui', 'Página 4: não achamos música aqui']);
    await closeRate();

    // Twelve in two pieces: the 2nd, the last, and the two
    for (const [pages, title, text] of [[[2], 'Uma página', 'A página 2 parece'], [[12], 'Uma página', 'A página 12 parece'], [[2, 12], 'Há páginas', 'As páginas 2, 12 parecem']] as const) {
      await given(book(12, lost(...pages)));
      await said(title, text, `Ver a página ${pages[0]}`);
      await expect.poll(() => inView(pages[0] - 1)).toBe(true);
      expect(await measures(page)).toBe(12 - pages.length);
      await closeRate();
    }
    // Only some pages chosen: by their numbers in the whole PDF, and nothing of the ones not chosen
    await given(book(12, lost(1, 5, 8)), '3-5, 8');
    await said('Há páginas', 'As páginas 5, 8 parecem ter música', 'Ver a página 5');
    await expect.poll(() => inView(2)).toBe(true);
    await expect(pane.locator('.or-empty').last()).toHaveText('Página 8: não achamos música aqui');
    await closeRate();
    // The parts left out have their own words, and the page lost before them its own
    await given(book(5, (n) => (n === 2 ? 'music_staved_quiet_partsfrom=4' : 'music_staved_partsfrom=4')));
    await said(T.partsOutT, '(páginas: 4-5)', T.ok);
    await said('Uma página', 'A página 2 parece', T.ok);
    await expect(question).toBeHidden();
    await expect(pane.locator('.or-empty')).toHaveCount(1);
    await closeRate();
    // The pages could not be looked at: a soft word, that frightens nobody
    await page.evaluate(() => {
      const Real = Worker;
      (window as unknown as { Worker: unknown }).Worker = function (at: URL, options: WorkerOptions) {
        if (options?.name !== 'pdf-look') return new Real(at, options);
        const dead = { terminate() {}, postMessage() { setTimeout(() => (dead as unknown as { onerror(): void }).onerror()); } };
        return dead;
      };
    });
    await given(book(3, lost(2)));
    await said('Uma página em que não achamos música', 'Se ela for uma capa ou só tiver texto, não falta nada.', T.ok);
    await on.done();
  });

  test('the page lost, on a phone and a tablet, by touch: the question whole on the screen, and as much of the score in view as with nothing lost (item L80)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(300_000);
    serve({ DAILY_UNITS_PER_DEVICE: '500' });
    const shots = process.env.L80_SHOTS;
    const on = await open(true);
    const { page, dialog, question } = on;
    for (const [width, height] of [[390, 664], [664, 390], [820, 1180], [1600, 1000]]) {
      await page.setViewportSize({ width, height });
      const desks: number[] = [];
      for (const lost of [false, true]) {
        if (!(await dialog.isVisible())) await command(page);
        await choose(on, book(3, (n) => (lost && n === 2 ? 'music_staved_quiet' : 'music_staved')));
        await convert(on);
        if (lost) {
          await expect(question).toContainText('A página 2 parece ter música', { timeout: 60_000 });
          const box = (await question.boundingBox())!;
          expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width}x${height}`).toBe(true);
          for (const b of await question.locator('.dlg-foot .btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          if (shots) await page.screenshot({ path: join(shots, `ask-${width}.png`) });
          await question.getByRole('button', { name: 'Ver a página 2', exact: true }).tap();
          await expect(question).toBeHidden();
          await expect(page.locator('.or-empty')).toBeInViewport();
        }
        // (a slip that has just come takes no touch yet: bandTurns.ts)
        await expect(page.locator('#cv-rate')).toBeVisible({ timeout: 60_000 });
        await page.waitForTimeout(900);
        await rated(page);
        await beside(page, 3);
        // (the next notice has come, and the view has settled)
        await page.waitForTimeout(1500);
        desks.push((await page.locator('#score').boundingBox())!.height);
        if (shots) await page.screenshot({ path: join(shots, `${lost ? 'seen' : 'whole'}-${width}.png`) });
      }
      expect(desks[1], `${width}x${height}`).toBe(desks[0]);
    }
    await on.done();
  });

  test('the internet gone between two pieces: it waits and goes on; stopped by the person, the score has the pages done (item L43c)', async () => {
    test.skip(!PDFIUM, 'homr/ is not in dist-leve');
    test.setTimeout(240_000);
    serve();
    const on = await open();
    const { page, dialog, question } = on;
    await choose(on, book(23, 'music_sleep=1500'));
    await convert(on);
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(1, 10));
    let cut = 0;
    await page.route(`https://${HOST}/jobs*`, (route) => (route.request().method() === 'POST' && (cut += 1) === 1 ? route.abort() : route.fallback()));
    await expect(dialog).toContainText(T.reconnecting, { timeout: 30_000 });
    await expect.poll(atService, { timeout: 40_000 }).toEqual(range(11, 20));
    expect(requests).toContain('POST /jobs?again=1');
    // Stopped: the job goes from the service, and what was converted opens
    await dialog.getByRole('button', { name: T.cancelConversion }).click();
    await expect(question).toContainText('As páginas já convertidas (1-10)');
    await question.getByRole('button', { name: T.longStopYes }).click();
    await expect(question).toContainText('Páginas na partitura: 1-10. Páginas que faltam: 11-23.', { timeout: 30_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    expect(await measures(page)).toBe(10);
    await expect.poll(kept, { timeout: 15_000 }).toEqual([]);
    // Later, from File > Convert file…: the others, and one score of all of them
    await command(page);
    await dialog.getByRole('button', { name: T.pagesGo }).click();
    await expect.poll(atService, { timeout: 15_000 }).toEqual(range(11, 20));
    await beside(page, 23);
    expect(await measures(page)).toBe(23);
    await on.done();
  });

  // --- Item L30: "Bad" with the file and the score

  /** What the service keeps of the words, and of the files, by folder */
  const words = () => {
    const dir = join(work, 'feedback');
    return (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.jsonl')).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean)).map((l) => JSON.parse(l) as Record<string, string>);
  };
  const sent = (code: string) => {
    const dir = join(work, 'feedback', 'arquivos');
    const at = join(dir, readdirSync(dir).find((n) => n.endsWith(code))!);
    return Object.fromEntries(readdirSync(at).map((n) => [n, readFileSync(join(at, n))]));
  };
  const filesAsked = () => requests.filter((r) => r.startsWith('POST /feedback/files/')).length;
  const box = (page: Page) => page.locator('#cv-rate').getByRole('checkbox', { name: T.sendFileToo });
  /** A conversion from its files to "Bad", with the words written */
  async function toBad(on: Opened, files: Given | Given[], text: string): Promise<void> {
    const { page, dialog } = on;
    if (!(await dialog.isVisible())) await command(page);
    await choose(on, files);
    if ([files].flat()[0].name.endsWith('.wav')) await dialog.getByRole('radio').first().check();
    await convert(on);
    await page.locator('#cv-rate').getByRole('button', { name: T.bad }).click({ timeout: 60_000 });
    await page.locator('#cv-rate').getByRole('textbox').fill(text);
  }
  const submit = (page: Page) => page.locator('#cv-rate').getByRole('button', { name: T.submitFeedback });

  test('"Bad" sends the file and the score only with the box ticked, with no name and no place of the photo (item L30)', async () => {
    test.setTimeout(180_000);
    serve();
    const on = await open();
    const { page } = on;
    const slip = page.locator('#cv-rate');
    // What goes in each form, and each body in words, as the page gives them to the browser
    await page.evaluate(() => {
      const w = window as unknown as { forms: string[] };
      w.forms = [];
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function (body?: XMLHttpRequestBodyInit | null) {
        if (body instanceof FormData) w.forms.push([...body].map(([k, v]) => `${k}=${typeof v === 'string' ? '' : v.name}`).join(' '));
        send.call(this, body);
      };
    });
    const forms = () => page.evaluate(() => (window as unknown as { forms: string[] }).forms);
    const bodies: (string | null)[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/feedback') bodies.push(r.postData()); });
    // A real photo, turned on its side, with the place and the phone in it, and a page of text in the PNG
    const picture = async (type: string) => Buffer.from(await page.evaluate(async (t) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [80, 60];
      const c = canvas.getContext('2d')!;
      for (let i = 0; i < 60; i++) { c.fillStyle = `hsl(${i * 40} 80% 50%)`; c.fillRect((i * 13) % 80, i, 30, 7); }
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), t, 0.8));
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, type));
    const exif = Buffer.concat([Buffer.from('Exif\0\0MM\0\x2a\0\0\0\x08\0\x02\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\x88\x25\0\x04\0\0\0\x01\0\0\0\x26\0\0\0\0', 'latin1'), Buffer.from('GPS 23.5S 46.6W Fone da Maria')]);
    const plain = await picture('image/jpeg');
    const photo = { name: 'Quintal da Maria.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif, plain.subarray(2), Buffer.from('video da Maria, music')]) };
    const second = { name: 'Maria 2.png', mimeType: 'image/png', buffer: await picture('image/png') };

    // Unticked, as it comes: the body is the one of before the box, and nothing else leaves
    await toBad(on, [photo, second], 'Faltou o segundo compasso.');
    await expect(box(page)).not.toBeChecked();
    await expect(slip).toContainText(T.feedbackPrivacyBox);
    await expect(box(page)).toHaveAccessibleDescription(T.sendFileHintPhoto.replace('%1', '90'));
    await expect(slip.getByRole('textbox')).toHaveAccessibleDescription(T.feedbackPrivacyBox);
    await submit(page).click();
    await expect(slip).toHaveCount(0);
    await expect(page.locator('#toast')).toContainText(T.feedbackThanks);
    expect(bodies).toEqual([JSON.stringify({ texto: 'Faltou o segundo compasso.', tipo: 'imagem', motor: 'homr', lingua: 'pt' })]);
    expect(words()).toEqual([{ dia: expect.any(String), tipo: 'imagem', motor: 'homr', lingua: 'pt', texto: 'Faltou o segundo compasso.' }]);
    expect(filesAsked()).toBe(0);
    expect((await forms()).filter((f) => f.includes('score='))).toEqual([]);
    expect(existsSync(join(work, 'feedback', 'arquivos'))).toBe(false);

    // Ticked, with the keyboard alone: from the words to the box, and on to the button
    await toBad(on, [photo, second], 'Agora com as fotos.');
    await expect(box(page)).toBeVisible();
    await slip.getByRole('textbox').focus();
    await page.keyboard.press('Tab');
    await expect(box(page)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(box(page)).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(submit(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(slip.getByRole('heading', { name: T.fileSentT })).toBeFocused({ timeout: 15_000 });
    await expect(slip.getByRole('textbox')).toHaveCount(0);
    const code = (await slip.locator('strong').textContent())!;
    expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    const until = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(Date.now() + 90 * 86_400_000);
    await expect(slip).toContainText(T.fileSent.replace('%1', until));
    await expect(slip.getByRole('link', { name: T.whereToWrite })).toHaveAttribute('href', 'https://melodraft.com/pt-br/privacy/');
    expect(JSON.parse(bodies[1]!)).toEqual({ texto: 'Agora com as fotos.', tipo: 'imagem', motor: 'homr', lingua: 'pt', arquivo: true });
    expect((await forms()).at(-1)).toBe('file=file file=file score=score');
    expect(words()[1]).toMatchObject({ texto: 'Agora com as fotos.', envio: code });
    const kept = sent(code);
    expect(Object.keys(kept).sort()).toEqual(['original-01.jpg', 'original-02.png', 'partitura.musicxml']);
    expect(kept['partitura.musicxml'].toString()).toContain('<score-partwise');
    for (const file of Object.values(kept)) expect(file.toString('latin1')).not.toMatch(/Maria|GPS|Fone/);
    // The same picture, point by point, turned the same way
    const points = (bytes: Buffer) => page.evaluate(async (b) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(b)]));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const c = canvas.getContext('2d')!;
      c.drawImage(image, 0, 0);
      return [image.width, image.height, ...c.getImageData(0, 0, image.width, image.height).data].join();
    }, [...bytes]);
    const before = await points(photo.buffer);
    expect(before).toMatch(/^60,80,/);
    expect(await points(kept['original-01.jpg'])).toBe(before);
    expect(await points(kept['original-02.png'])).toBe(await points(second.buffer));
    await slip.getByRole('button', { name: T.close }).click();
    await expect(slip).toHaveCount(0);
    await on.context.close();
  });

  test('the box in the other ways of a conversion: a PDF, an audio file, a tab recorded, and a photo read on this computer (item L30)', async () => {
    test.setTimeout(240_000);
    serve();
    const on = await open();
    const { page, dialog } = on;
    const slip = page.locator('#cv-rate');
    const go = async (): Promise<Record<string, Buffer>> => {
      await box(page).check();
      await submit(page).click();
      await expect(slip.getByRole('heading', { name: T.fileSentT })).toBeVisible({ timeout: 15_000 });
      const files = sent((await slip.locator('strong').textContent())!);
      await slip.getByRole('button', { name: T.close }).click();
      return files;
    };
    const coral = pdf('music');
    await toBad(on, coral, 'Um PDF.');
    await expect(box(page)).toHaveAccessibleDescription(T.sendFileHint.replace('%1', '90'));
    expect(await go()).toEqual({ 'original-01.pdf': coral.buffer, 'partitura.musicxml': expect.any(Buffer) });
    const song = wav('music');
    await toBad(on, song, 'Um áudio.');
    const audio = await go();
    expect(audio['original-01.wav']).toEqual(song.buffer);
    expect(audio['partitura.mid'].subarray(0, 4).toString()).toBe('MThd');

    // The sound of a tab, recorded here: the recording goes as the file
    await page.evaluate(() => {
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.getContext('2d')!.fillRect(0, 0, 8, 8);
        const context = new AudioContext();
        const out = context.createMediaStreamDestination();
        const tone = context.createOscillator();
        tone.connect(out);
        tone.start();
        return new MediaStream([...canvas.captureStream(1).getVideoTracks(), ...out.stream.getAudioTracks()]);
      };
    });
    await command(page);
    await dialog.getByRole('button', { name: T.recordTab }).click();
    await dialog.getByRole('button', { name: T.record, exact: true }).click();
    await expect(status(on)).toHaveText(T.recording, { timeout: 15_000 });
    await page.waitForTimeout(1200);
    await dialog.getByRole('button', { name: T.stop, exact: true }).click();
    await expect(dialog).toHaveAttribute('data-page', 'chosen');
    await dialog.getByRole('radio').first().check();
    await convert(on);
    // (the stand-in of the converter gives no score that opens for a sound it does not know: the service's answer is
    // the same MIDI as above)
    await page.route(`https://${HOST}/jobs/*/result`, (route) => route.fulfill({ status: 200, contentType: 'audio/midi', headers: { 'Access-Control-Allow-Origin': '*' }, body: audio['partitura.mid'] }));
    await slip.getByRole('button', { name: T.bad }).click({ timeout: 60_000 });
    await slip.getByRole('textbox').fill('Uma aba.');
    const recorded = await go();
    expect(Object.keys(recorded).sort()).toEqual(['original-01.wav', 'partitura.mid']);
    expect(recorded['original-01.wav'].length).toBeGreaterThan(20_000);
    expect(words().at(-1)).toMatchObject({ tipo: 'gravacao', motor: 'transkun' });

    // Read by this computer, with a line on the service (the converter's own page is a stand-in): the photo never went to
    // be converted, and goes now because the person said so
    const before = posted();
    await page.route(`https://${HOST}/health`, (route) => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, json: { ok: true, queued: 9, running: 1 } }));
    const xml = SCORE;
    await page.route('**/homr.html', (route) => route.fulfill({ contentType: 'text/html', body: `<script>
      addEventListener('message', (e) => { if (e.data.type === 'convert') parent.postMessage({ type: 'done', xml: ${JSON.stringify(xml).replace(/</g, '\\u003c')} }, location.origin); });
      parent.postMessage({ type: 'ready', isolated: true, cores: 4 }, location.origin);
    </script>` }));
    const score = pdf('music');
    await toBad(on, score, 'Neste computador.');
    expect(await go()).toEqual({ 'original-01.pdf': score.buffer, 'partitura.musicxml': Buffer.from(xml) });
    expect(words().at(-1)).toMatchObject({ tipo: 'pdf', motor: 'homr_navegador' });
    expect(posted()).toBe(before);
    await on.context.close();
  });

  test('the box is not there when the service takes no files, and a file that does not get there never takes the words with it (item L30)', async () => {
    test.setTimeout(240_000);
    serve({ FEEDBACK_FILES_MAX_BYTES: '0', FEEDBACK_PER_ADDRESS: '50' });
    let on = await open();
    // A service with no room for files, or one from before there was a box: the slip as it was
    await toBad(on, pdf('music'), 'Sem a opção.');
    await expect(on.page.locator('#cv-rate')).toContainText(T.feedbackPrivacy);
    await expect(box(on.page)).toHaveCount(0);
    await submit(on.page).click();
    await expect(on.page.locator('#cv-rate')).toHaveCount(0);
    expect(words()).toHaveLength(1);
    await on.done();
    await service!.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

    serve({ FEEDBACK_PER_ADDRESS: '50' });
    on = await open();
    const { page } = on;
    const slip = page.locator('#cv-rate');
    const tick = async (text: string) => {
      await toBad(on, pdf('music'), text);
      await box(page).check();
    };
    const notSent = slip.getByRole('heading', { name: T.fileNotSentT });
    // Full between the box and the button (or a service from before the box, in the middle of an update): said, and kept
    await tick('Encheu.');
    for (const status of [200, 204]) {
      await page.route(`https://${HOST}/feedback`, (route) => (route.request().method() === 'POST' ? route.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*' }, ...(status === 200 ? { json: { envio: null } } : {}) }) : route.fallback()));
      await submit(page).click();
      await expect(notSent).toBeFocused();
      await expect(slip).toContainText(T.fileNotSentFull);
      await expect(slip.getByRole('button', { name: T.retry })).toHaveCount(0);
      await page.unroute(`https://${HOST}/feedback`);
      if (status === 200) await tick('Um serviço antigo.');
    }
    // The connection broken with the file on its way: the words are there, and the file goes again, by itself, when asked
    await tick('Caiu a rede.');
    await page.route(`https://${HOST}/feedback/files/*`, (route) => route.abort());
    await submit(page).click();
    await expect(notSent).toBeFocused();
    await expect(slip).toContainText(T.fileNotSent);
    expect(words().filter((w) => w.texto === 'Caiu a rede.')).toHaveLength(1);
    await page.unroute(`https://${HOST}/feedback/files/*`);
    // (and one that came broken is no lack of room: it can go again too, item L43d)
    await page.route(`https://${HOST}/feedback/files/*`, (route) => route.fulfill({ status: 400, headers: { 'Access-Control-Allow-Origin': '*' }, json: { error: 'bad_request' } }), { times: 1 });
    await slip.getByRole('button', { name: T.retry }).click();
    await expect(notSent).toBeFocused();
    await expect(slip).toContainText(T.fileNotSent);
    await slip.getByRole('button', { name: T.retry }).click();
    await expect(slip.getByRole('heading', { name: T.fileSentT })).toBeVisible();
    expect(words().filter((w) => w.texto === 'Caiu a rede.')).toHaveLength(1);
    expect(Object.keys(sent((await slip.locator('strong').textContent())!))).toHaveLength(2);
    // Closed while the file goes: it stops, and says so
    await tick('Fechei no meio.');
    await page.route(`https://${HOST}/feedback/files/*`, () => {});
    await submit(page).click();
    await expect(slip.getByRole('status')).toHaveText(T.sending);
    await slip.getByRole('button', { name: T.close }).click();
    await expect(slip).toHaveCount(0);
    await expect(page.locator('#toast')).toContainText(T.fileNotSentT);
    await page.unroute(`https://${HOST}/feedback/files/*`);

    // A file gone from the disk: before "Bad", not offered; after the box was ticked, said
    const disk = join(work, 'no disco.pdf');
    for (const late of [false, true]) {
      writeFileSync(disk, '%PDF-1.7 music');
      await command(page);
      await on.dialog.locator('input[type=file][multiple]').setInputFiles(disk);
      await convert(on);
      const bad = slip.getByRole('button', { name: T.bad });
      await expect(bad).toBeVisible({ timeout: 60_000 });
      if (!late) rmSync(disk);
      await bad.click();
      await slip.getByRole('textbox').fill('Sumiu.');
      if (late) {
        await box(page).check();
        rmSync(disk);
        await submit(page).click();
        await expect(notSent).toBeFocused();
        await expect(slip).toContainText(T.fileNotSentGone);
      } else {
        await page.waitForTimeout(500);
        await expect(box(page)).toHaveCount(0);
        await expect(slip).toContainText(T.feedbackPrivacy);
        await submit(page).click();
        await expect(slip).toHaveCount(0);
      }
    }
    expect(words().filter((w) => w.texto === 'Sumiu.')).toHaveLength(2);
    // After a reload nothing is offered of what the page no longer has
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await expect(slip).toHaveCount(0);
    await on.context.close();
  });

  // --- Item L43b: no score came out, and the person can say what happened

  const tellBox = (page: Page) => page.locator('#cv-tell-dlg').getByRole('checkbox', { name: T.sendFileToo });

  test('no score: the message says why, and what happened goes with the reason, and the file only when it could help and the box is ticked (item L43b)', async () => {
    test.setTimeout(240_000);
    serve({ FEEDBACK_PER_ADDRESS: '50', TIMEOUT_MIN_S: '2', TIMEOUT_FACTOR: '0', AUDIO_MAX_BYTES: '2000' });
    const on = await open(true);
    const { page, dialog, question } = on;
    const form = page.locator('#cv-tell-dlg');
    const link = question.getByRole('button', { name: T.tell });
    const bodies: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/feedback') bodies.push(r.postDataJSON() as Record<string, unknown>); });
    const forms = () => requests.filter((r) => r.startsWith('POST /feedback/files/')).length;
    const fail = async (files: Given | Given[], title: string) => {
      if ((await dialog.getAttribute('data-page')) === 'chosen') {
        await dialog.getByRole('button', { name: T.back }).click();
        await question.getByRole('button', { name: T.yesBack }).click();
        await expect(dialog).toHaveAttribute('data-page', 'select');
        await expect(question).toHaveCount(0);
      }
      await choose(on, files);
      if ([files].flat()[0].name.endsWith('.wav')) await dialog.getByRole('radio').first().check();
      await convert(on);
      await expect(question).toContainText(title, { timeout: 30_000 });
    };

    // No music found, by the finger: the words alone, the message still there with its ways out, and not asked twice
    await fail(pdf('exit=2', 'Carta da Maria.pdf'), T.noMusicT);
    await expect(question.getByRole('button', { name: T.tryAnother })).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(form.getByRole('textbox')).toBeFocused();
    await expect(tellBox(page)).not.toBeChecked();
    await expect(form).toContainText(T.tellPrivacyBox);
    await expect(tellBox(page)).toHaveAccessibleDescription(T.tellFileHint.replace('%1', '90'));
    await expect(form.getByRole('button', { name: T.submitFeedback })).toBeDisabled();
    // (closed with words in it: they are there when it is opened again, and Esc does not throw them away)
    await form.getByRole('textbox').fill('Era um coral.');
    await page.keyboard.press('Escape');
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: T.close }).click();
    await expect(form).toHaveCount(0);
    await expect(link).toBeFocused();
    await link.click();
    await expect(form.getByRole('textbox')).toHaveValue('Era um coral.');
    await form.getByRole('button', { name: T.submitFeedback }).click();
    await expect(form).toHaveCount(0);
    await expect(question.getByRole('status')).toHaveText(T.feedbackThanks);
    await expect(link).toHaveCount(0);
    expect(bodies).toEqual([{ texto: 'Era um coral.', tipo: 'pdf', motor: 'homr', lingua: 'pt', falha: 'dont_recognize_notes' }]);
    expect(words()).toEqual([{ dia: expect.any(String), tipo: 'pdf', motor: 'homr', lingua: 'pt', falha: 'dont_recognize_notes', texto: 'Era um coral.' }]);
    expect(forms()).toBe(0);
    await question.getByRole('button', { name: T.tryAnother }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');

    // Broken, with the file: it goes alone, without its name, with the code to have it deleted
    const given = pdf('exit=1', 'Carta da Maria.pdf');
    await fail(given, T.failedT);
    await link.click();
    await form.getByRole('textbox').fill('Quebrou.');
    await tellBox(page).check();
    await form.getByRole('button', { name: T.submitFeedback }).click();
    await expect(form.getByRole('heading', { name: T.tellSentT })).toBeFocused({ timeout: 15_000 });
    const code = (await form.locator('strong').textContent())!;
    expect(sent(code)).toEqual({ 'original-01.pdf': given.buffer });
    expect(words().at(-1)).toMatchObject({ falha: 'broke', envio: code });
    expect(JSON.stringify(words())).not.toMatch(/Maria/);
    await form.getByRole('button', { name: T.close }).click();
    await expect(question.getByRole('status')).toHaveText(T.feedbackThanks);
    // (Retry is still one touch away)
    await question.getByRole('button', { name: T.retry }).click();
    await expect(question).toContainText(T.failedT, { timeout: 30_000 });
    await question.getByRole('button', { name: T.ok, exact: true }).click();

    // Refused for what is known without it: no box, and the words say so
    await fail(pdf('pages=14'), T.tooManyPagesT);
    await link.click();
    await expect(form).toContainText(T.tellPrivacy);
    await page.waitForTimeout(500);
    await expect(tellBox(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);
    await question.getByRole('button', { name: T.tryAnother }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');

    // Refused by the app, before anything left: the words can go, and never the file
    const before = posted();
    const refused = async (files: Given | Given[], title: string, falha?: string) => {
      await dialog.locator('input[type=file][multiple]').setInputFiles(files);
      await expect(question).toContainText(title);
      await expect(link).toHaveCount(falha ? 1 : 0);
      if (falha) {
        await link.click();
        await form.getByRole('textbox').fill('Recusado.');
        await page.waitForTimeout(300);
        await expect(tellBox(page)).toHaveCount(0);
        await form.getByRole('button', { name: T.submitFeedback }).click();
        await expect(form).toHaveCount(0);
        expect(words().at(-1)).toMatchObject({ falha });
      }
      await question.getByRole('button', { name: T.ok, exact: true }).click();
      await expect(question).toHaveCount(0);
    };
    await refused({ name: 'Carta da Maria.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }, T.unsupportedT, 'unsupported_format');
    await refused(wav('x'.repeat(3000)), T.tooLargeT, 'file_too_large');
    await refused([pdf(''), png('')], T.mixedT);
    expect(posted()).toBe(before);
    expect(forms()).toBe(1);
    expect(JSON.stringify(words())).not.toMatch(/Maria/);

    // Cancelled by the person: nothing is asked
    await choose(on, pdf('music sleep=60000'));
    await convert(on);
    await expect(status(on)).toHaveText(T.findingStaffs, { timeout: 15_000 });
    await cancel(on);
    await page.waitForTimeout(500);
    await expect(question).toHaveCount(0);
    await expect(form).toHaveCount(0);
    await on.done();
  });

  test('no score with the window closed, the line full, the service gone, and a service from before (item L43b)', async () => {
    test.setTimeout(240_000);
    serve({ FEEDBACK_PER_ADDRESS: '50' });
    const on = await open(true);
    const { page, dialog, question } = on;
    const form = page.locator('#cv-tell-dlg');
    const slip = page.locator('.cvp-slip');
    // The window closed: the slip has both, side by side, and stays for its way out
    await choose(on, pdf('exit=2 sleep=2500'));
    await convert(on);
    await dialog.locator('.dlg-head .b.ic').click();
    await expect(slip).toContainText(T.noMusicT, { timeout: 30_000 });
    // (nothing of the slip out of the phone's screen: its cross once was)
    for (const act of await slip.getByRole('button').all()) {
      const { x, width, height } = (await act.boundingBox())!;
      expect(x + width).toBeLessThanOrEqual(378);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    await slip.getByRole('button', { name: T.tell }).click();
    await form.getByRole('textbox').fill('Pela tira.');
    await form.getByRole('button', { name: T.submitFeedback }).click();
    await expect(form).toHaveCount(0);
    await expect(page.locator('#toast')).toContainText(T.feedbackThanks);
    await expect(slip.getByRole('button', { name: T.tell })).toHaveCount(0);
    expect(words().at(-1)).toMatchObject({ texto: 'Pela tira.', falha: 'dont_recognize_notes' });
    await slip.getByRole('button', { name: T.tryAnother }).click();
    await expect(dialog).toHaveAttribute('data-page', 'select');

    // The line full: the same files again, in one touch
    await page.route(`https://${HOST}/jobs`, (route) => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, json: { error: 'queue_full' } }), { times: 1 });
    await choose(on, pdf('music', 'fila.pdf'));
    await convert(on);
    await expect(question).toContainText(T.busyT, { timeout: 20_000 });
    await expect(question.getByRole('button', { name: T.tell })).toBeVisible();
    await question.getByRole('button', { name: T.retry }).click();
    await expect(page.getByRole('heading', { level: 1, name: /fila/ })).toBeVisible({ timeout: 40_000 });
    await page.locator('#cv-rate').getByRole('button', { name: T.close }).click();

    // Nobody there to be told: the message says so, and offers nothing that would not arrive
    await service!.close();
    service = null;
    await command(page);
    await choose(on, pdf('music'));
    await convert(on);
    await expect(question).toContainText(T.awayT, { timeout: 20_000 });
    await expect(question.getByRole('button', { name: T.tell })).toHaveCount(0);
    await question.getByRole('button', { name: T.ok, exact: true }).click();
    await on.done();
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

    // The service on air now takes no file without a score: the words go, and no box is there
    serve({ FEEDBACK_PER_ADDRESS: '50' });
    const old = await open(true);
    await old.page.route(`https://${HOST}/limits`, (route) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { feedback: { max_chars: 3000, per_day: 5, files: { keep_days: 90, max_bytes: 88 * 1048576 } } } }));
    await old.page.reload();
    await expect(old.page.locator('body')).toHaveAttribute('data-engine', 'ready', { timeout: 60_000 });
    await command(old.page);
    await choose(old, pdf('exit=2'));
    await convert(old);
    await old.question.getByRole('button', { name: T.tell }).click({ timeout: 30_000 });
    const there = old.page.locator('#cv-tell-dlg');
    await there.getByRole('textbox').fill('Serviço de antes.');
    await old.page.waitForTimeout(500);
    await expect(tellBox(old.page)).toHaveCount(0);
    await expect(there).toContainText(T.tellPrivacy);
    await there.getByRole('button', { name: T.submitFeedback }).click();
    await expect(old.question.getByRole('status')).toHaveText(T.feedbackThanks);
    await old.done();
  });
});
