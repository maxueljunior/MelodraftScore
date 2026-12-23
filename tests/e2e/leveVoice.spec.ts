// Item L26b of docs/LEVE.md: notes written by speaking, from the microphone to the score, with the real recognizer. The browser's own
// microphone is replaced by one that plays a recording when the test says so (tests/fixtures/voice, a Piper voice, CC0). It
// needs the recognizer in the build (tools/leve/voz/montar_modelo.py and cortar_modelo.mjs), and says so where it is not.
import { existsSync, readFileSync } from 'node:fs';
import { chromium, expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { headerComplaint } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const ready = existsSync('dist-leve/voice/small/index.json');

let server: PreviewServer;
let browser: Browser;
let url = '';
test.beforeAll(async () => {
  server = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4186, strictPort: false, open: false } });
  url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ executablePath });
});
test.afterAll(async () => {
  await browser.close();
  await server.close();
});
test.skip(!ready, 'the recognizer is not in dist-leve/voice');

type Say = { say(audio: string): Promise<number>; micFails?: string; micOpen(): boolean };

/** A new score for a flute, with the voice band open. */
async function band(options: BrowserContextOptions = {}): Promise<{ page: Page; wrong: string[]; sent: string[]; close(): Promise<void> }> {
  const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 800 }, ...options });
  await context.addInitScript(() => {
    const own = window as unknown as Say;
    let audio: AudioContext | null = null;
    let out: GainNode;
    const tracks: MediaStreamTrack[] = [];
    navigator.mediaDevices.getUserMedia = async () => {
      if (own.micFails) throw new DOMException('', own.micFails);
      audio ??= new AudioContext();
      out ??= audio.createGain();
      await audio.resume();
      const to = audio.createMediaStreamDestination();
      out.connect(to);
      tracks.push(...to.stream.getTracks());
      return to.stream;
    };
    own.micOpen = () => tracks.some((track) => track.readyState === 'live');
    own.say = async (data) => {
      const sound = await audio!.decodeAudioData(Uint8Array.from(atob(data), (one) => one.charCodeAt(0)).buffer);
      const source = audio!.createBufferSource();
      source.buffer = sound;
      source.connect(out);
      source.start();
      return sound.duration;
    };
  });
  const wrong: string[] = [];
  const sent: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => wrong.push(error.message));
  page.on('console', (message) => {
    if (headerComplaint(message) || message.type() === 'error') wrong.push(message.text());
  });
  // What leaves the page: only questions for files, never with something in them
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postData()) sent.push(`${request.method()} ${request.url()}`);
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'Nova partitura' }).first().click();
  await page.getByText('Flauta', { exact: true }).dblclick();
  await page.getByRole('button', { name: 'Concluído' }).click();
  await expect(page.locator('#rail-voice')).toBeVisible({ timeout: 30_000 });
  await page.locator('#rail-voice').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'intro');
  return { page, wrong, sent, close: () => context.close() };
}
const start = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on', { timeout: 60_000 });
};
const say = (page: Page, what: string): Promise<number> =>
  page.evaluate((data) => (window as unknown as Say).say(data), readFileSync(`tests/fixtures/voice/${what}.flac`).toString('base64'));
const status = (page: Page) => page.locator('#status');
const told = (page: Page) => page.locator('.speech-said');

test('a scale is dictated, its last note put right, talk writes nothing, and the phrase is taken back', async () => {
  const { page, wrong, sent, close } = await band();
  await expect(page.locator('.speech-first')).toContainText('Sua voz não sai deste aparelho');
  await start(page);
  // (what speeds the recognizer up: the page apart, by the headers it is published with)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);

  await say(page, 'escala');
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi, fá, sol, lá, si, dó', { timeout: 30_000 });
  await expect(status(page)).toContainText('Altura: C6; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  // The notes go to the score and leave nothing over it
  await expect(page.locator('.speech-ink')).toHaveCount(8);
  await expect(page.locator('.speech-ink, .speech-flight')).toHaveCount(0);

  await say(page, 'nao-era-fa-sustenido');
  await expect(told(page)).toHaveText('Corrigido: fá♯', { timeout: 30_000 });
  await expect(status(page)).toContainText('Altura: F♯5; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');

  await say(page, 'conversa');
  await expect(told(page)).toHaveText('Não ouvi notas nessa frase.', { timeout: 30_000 });
  await expect(status(page)).toContainText('Compasso: 2; Batida: 4');

  await say(page, 'apaga-isso');
  await expect(page.locator('.speech-hint')).toHaveText('Frase desfeita', { timeout: 30_000 });
  await expect(page.locator('[data-a="action://notation/undo"]:visible').first()).toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('button', { name: 'Desligar o microfone' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Microfone desligado');
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  expect(sent).toEqual([]);
  expect(wrong).toEqual([]);
  await close();
});

test('without the microphone the band says what to do, and hears once it is there', async () => {
  const { page, wrong, close } = await band();
  const fails = (name: string) => page.evaluate((why) => void ((window as unknown as Say).micFails = why), name);
  await fails('NotAllowedError');
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Sem permissão', { timeout: 60_000 });
  await expect(page.locator('.speech-hint')).toHaveText('Libere o microfone no cadeado do endereço.');
  await fails('NotFoundError');
  await page.getByRole('button', { name: 'Ligar o microfone' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Nenhum microfone');
  await fails('');
  await page.getByRole('button', { name: 'Ligar o microfone' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Ouvindo');
  // The keyboard's way, and the way out
  await page.getByRole('button', { name: 'Desligar o microfone' }).press('Enter');
  await expect(page.locator('.speech-state')).toHaveText('Microfone desligado');
  await page.locator('.speech [data-do="close"]').click();
  await expect(page.locator('#speech')).toBeHidden();
  await expect(page.locator('#rail-voice')).toBeFocused();
  expect(wrong).toEqual([]);
  await close();
});

test('a download that stops goes on from where it was', async () => {
  const { page, close } = await band();
  const asked: string[] = [];
  let cut = true;
  await page.context().route(/\/voice\/small\/(?!index)/, (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return cut && asked.length > 5 ? route.abort() : route.continue();
  });
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'failed', { timeout: 60_000 });
  await expect(page.locator('.speech-load')).toContainText('O que já baixou fica guardado');
  const before = new Set(asked.slice(0, 5));
  cut = false;
  asked.length = 0;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on', { timeout: 60_000 });
  expect(asked.filter((one) => before.has(one)).length).toBeLessThanOrEqual(1);
  await close();
});

test('with reduced motion nothing flies, and the note is written all the same', async () => {
  const { page, wrong, close } = await band({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } });
  await start(page);
  await page.evaluate(() => {
    const seen = window as unknown as { flew: number };
    seen.flew = 0;
    new MutationObserver((all) => all.forEach(({ addedNodes }) => addedNodes.forEach((one) => (seen.flew += (one as Element).classList?.contains('speech-flight') ? 1 : 0)))).observe(document.body, { childList: true });
  });
  await say(page, 'escala');
  await expect(status(page)).toContainText('Altura: C6; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4', { timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { flew: number }).flew)).toBe(0);
  expect(wrong).toEqual([]);
  await close();
});
