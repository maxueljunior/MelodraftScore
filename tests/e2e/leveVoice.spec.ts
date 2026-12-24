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

type Say = { say(audio: string, loud?: number, forEver?: boolean): Promise<number>; micFails?: string; micOpen(): boolean };
/** A recognizer that hears at once what the test tells it, for what does not depend on hearing well. */
type Told = { hears: string; holds?: boolean; kept?: boolean; takes?: number };
const quick = (): void => {
  const own = window as unknown as Told;
  const Real = window.Worker;
  own.hears = '';
  own.kept = true;
  window.Worker = class extends EventTarget {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    constructor(at: string | URL, options?: WorkerOptions) {
      super();
      if (!/^voice/.test(options?.name ?? '')) return new Real(at, options) as never;
    }
    postMessage(message: { type: string; id: number }): void {
      const tell = (data: unknown, after: number): void => void setTimeout(() => this.onmessage?.({ data }), after);
      const text = own.hears;
      if (message.type === 'hear') tell({ type: 'heard', id: message.id, heard: { music: [{ text, score: 0, count: 5 }], free: { text, score: 0, count: 5 } } }, own.takes ?? 50);
      if (message.type !== 'load') return;
      tell({ type: 'progress', loaded: 45e6, size: 200e6, kept: own.kept }, 50);
      const open = (): void => (own.holds ? void setTimeout(open, 50) : tell({ type: 'ready', threads: 1 }, 50));
      setTimeout(open, 100);
    }
    terminate(): void {
      this.onmessage = null;
    }
  } as unknown as typeof Worker;
};

/** A new score for a flute, a piano (`true`) or other instruments, with the voice band open, or not yet. */
async function band(options: BrowserContextOptions = {}, first?: (() => void) | string, piano: boolean | string[] = false, open = true): Promise<{ page: Page; wrong: string[]; sent: string[]; asked: string[]; close(): Promise<void> }> {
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
    own.say = async (data, loud = 1, forEver = false) => {
      const sound = await audio!.decodeAudioData(Uint8Array.from(atob(data), (one) => one.charCodeAt(0)).buffer);
      const source = audio!.createBufferSource();
      source.buffer = sound;
      source.loop = forEver;
      source.connect(new GainNode(audio!, { gain: loud })).connect(out);
      source.start();
      return sound.duration;
    };
  });
  if (first) await context.addInitScript(first);
  const wrong: string[] = [];
  const sent: string[] = [];
  const asked: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => wrong.push(error.message));
  page.on('console', (message) => {
    if (headerComplaint(message) || message.type() === 'error') wrong.push(message.text());
  });
  // What leaves the page: only questions for files, never with something in them
  page.on('request', (request) => {
    asked.push(new URL(request.url()).pathname);
    if (request.method() !== 'GET' || request.postData()) sent.push(`${request.method()} ${request.url()}`);
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'Nova partitura' }).first().click();
  if (piano === true) await page.getByText('Teclados', { exact: true }).locator('visible=true').first().click();
  for (const name of Array.isArray(piano) ? piano : [piano ? 'Piano' : 'Flauta']) {
    // (each in its family: looked for by its name)
    if (Array.isArray(piano)) await page.getByRole('dialog').getByRole('searchbox').fill(name);
    await page.getByText(name, { exact: true }).locator('visible=true').last().dblclick();
  }
  await page.getByRole('button', { name: 'Concluído' }).click();
  await expect(page.locator('#rail-voice')).toBeVisible({ timeout: 30_000 });
  if (open) {
    await page.locator('#rail-voice').click();
    await expect(page.locator('#speech')).toHaveAttribute('data-state', 'intro');
  }
  return { page, wrong, sent, asked, close: () => context.close() };
}
const start = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on', { timeout: 60_000 });
};
/** A recording at the microphone; `loud`: 1 is near it. */
const say = (page: Page, what: string, loud = 1, forEver = false): Promise<number> =>
  page.evaluate(({ data, loud, forEver }) => (window as unknown as Say).say(data, loud, forEver), { data: readFileSync(`tests/fixtures/voice/${what}.flac`).toString('base64'), loud, forEver });
const status = (page: Page) => page.locator('#status');
const told = (page: Page) => page.locator('.speech-said');

test('a scale is dictated, its last note put right, talk writes nothing, and the phrase is taken back', async () => {
  const { page, wrong, sent, close } = await band();
  const asked: string[] = [];
  page.on('request', (request) => void asked.push(new URL(request.url()).pathname));
  await expect(page.locator('.speech-first')).toContainText('Sua voz não sai deste aparelho');
  await start(page);
  // One runtime alone is downloaded: the faster one, where it was built (this browser takes it). Both recognizers ask for it, and the browser
  // keeps it from one to the other
  const runtimes = [...new Set(asked.filter((path) => path.endsWith('.wasm') && path.includes('ort-wasm')))];
  expect(runtimes).toHaveLength(1);
  expect(runtimes[0].includes('relaxedsimd')).toBe(existsSync('dist-leve/voice/ort/index.json'));
  // (what speeds the recognizer up: the page apart, by the headers it is published with)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);

  await say(page, 'escala');
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi, fá, sol, lá, si, dó', { timeout: 30_000 });
  // (all in the octave of the middle C, the last one too)
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  // The notes go to the score and leave nothing over it
  await expect(page.locator('.speech-ink')).toHaveCount(8);
  await expect(page.locator('.speech-ink, .speech-flight')).toHaveCount(0);

  await say(page, 'nao-era-fa-sustenido');
  await expect(told(page)).toHaveText('Corrigido: fá♯', { timeout: 30_000 });
  await expect(status(page)).toContainText('Altura: F♯4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');

  await say(page, 'conversa');
  await expect(told(page)).toHaveText('Não ouvi notas nessa frase.', { timeout: 30_000 });
  await expect(status(page)).toContainText('Compasso: 2; Batida: 4');

  await say(page, 'apaga-isso');
  await expect(page.locator('.speech-hint')).toHaveText('Frase desfeita', { timeout: 30_000 });
  await expect(page.locator('[data-a="action://notation/undo"]:visible').first()).toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('button', { name: 'Desligar o microfone' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Desligado');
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
  await expect(page.locator('.speech-state')).toHaveText('Desligado');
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
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4', { timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { flew: number }).flew)).toBe(0);
  expect(wrong).toEqual([]);
  await close();
});

test('the last note goes up an octave and is put right, the staff says so, and the microphone comes back after the playback', async () => {
  const { page, wrong, close } = await band({}, quick);
  await start(page);
  const dictate = async (text: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
  };
  await dictate('dó ré mi');
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi');
  await expect(page.locator('.speech-hint')).toHaveText('Errou? Diga “apaga isso”.');
  await dictate('uma oitava acima');
  await expect(told(page)).toHaveText('Uma oitava acima');
  await expect(status(page)).toContainText('Altura: E5;');
  await dictate('não era fá');
  await expect(told(page)).toHaveText('Corrigido: fá');
  await expect(status(page)).toContainText('Altura: F4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 3');
  await dictate('uma oitava acima');
  await expect(status(page)).toContainText('Altura: F5;');
  await dictate('apaga isso');
  await expect(told(page)).toHaveText('Frase desfeita');
  await expect(status(page)).toContainText('Altura: F4;');

  // While the score plays the microphone is off, or it would hear it
  await page.keyboard.press('Escape');
  await dictate('toca a partitura');
  // (from its start, and not from the last note, which is what is selected)
  await expect(page.locator('#play-time')).toHaveText(/^00:00\.\d$/);
  await expect(page.locator('.speech-hint')).toHaveText('Volto a ouvir quando a partitura parar.', { timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  await page.getByRole('button', { name: 'Pausar' }).first().click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
  expect(wrong).toEqual([]);
  await close();
});

test('the octave one works in is always in sight, changes by voice and by hand, and holds every note', async () => {
  const { page, wrong, close } = await band({}, quick);
  const octave = page.locator('.speech-octave');
  await expect(octave).toBeHidden();
  await start(page);
  await expect(octave).toContainText('dó 3');
  const dictate = async (text: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
  };
  await dictate('dó si');
  await expect(told(page)).toHaveText('Escrito: dó, si');
  await expect(status(page)).toContainText('Altura: B4;');
  await dictate('si uma oitava acima');
  await expect(told(page)).toHaveText('Escrito: si 4');
  await expect(status(page)).toContainText('Altura: B5;');
  await expect(page.locator('.speech-hint')).toHaveText('Para seguir nessa oitava, diga “oitava quatro”.');
  // (that note alone)
  await dictate('dó ré');
  await expect(status(page)).toContainText('Altura: D4;');
  await dictate('oitava quatro');
  await expect(told(page)).toHaveText('As notas vão do dó 4 ao si 4.');
  await expect(octave).toContainText('dó 4');
  await dictate('dó ré oitava dois mi fá');
  await expect(octave).toContainText('dó 2');
  await expect(status(page)).toContainText('Altura: F3; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1');
  await dictate('apaga isso');
  await expect(octave).toContainText('dó 4');
  await expect(status(page)).toContainText('Altura: D4;');

  // By hand: what was said before the button is still of the octave before
  await page.evaluate(() => void ((window as unknown as Told).takes = 2500));
  await dictate('sol');
  await expect(page.locator('.speech-state')).toHaveText('Escrevendo');
  await page.getByRole('button', { name: 'Oitava mais aguda' }).click();
  await expect(octave).toContainText('dó 5');
  await expect(told(page)).toHaveText('Escrito: sol');
  await expect(status(page)).toContainText('Altura: G5;');
  await dictate('sol');
  await expect(status(page)).toContainText('Altura: G6;');

  // It ends where the notes do, and is kept for the next visit
  const higher = page.getByRole('button', { name: 'Oitava mais aguda' });
  await higher.click();
  await higher.click();
  await expect(octave).toContainText('dó 7');
  await expect(higher).toHaveAttribute('aria-disabled', 'true');
  await higher.click({ force: true });
  await expect(octave).toContainText('dó 7');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('leve.voice')!).worksIn)).toBe(8);
  expect(wrong).toEqual([]);
  await close();
});

test('the middle C is "dó 3" on both staves of a piano, whatever octave was kept while it was "dó 4"', async () => {
  const before = (): void => localStorage.setItem('leve.voice', JSON.stringify({ octave: 3 }));
  const { page, wrong, close } = await band({}, `(${quick})(); (${before})();`, true);
  const dictate = async (text: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
    await expect(told(page)).toHaveText(`Escrito: ${text.replace('oitava três ', '')}`);
  };
  await start(page);
  await expect(page.locator('.speech-octave')).toContainText('dó 3');
  await dictate('dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 1; Pauta 1 (Piano)');
  // The second measure, in the staff of the bass clef
  await page.keyboard.press('Escape');
  await page.locator('canvas.page[data-index="0"]').click({ position: { x: 275, y: 247 } });
  await expect(status(page)).toContainText('Compasso inicial: 2');
  await dictate('oitava três dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 1; Pauta 2 (Piano)');
  expect(wrong).toEqual([]);
  await close();
});

test('the microphone does not open for a band that was closed, and nothing is downloaded again without being asked for', async () => {
  const { page, wrong, close } = await band({}, quick);
  const set = (more: Partial<Told>) => page.evaluate((one) => void Object.assign(window, one), more);
  await set({ holds: true });
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'loading');
  await page.locator('.speech [data-do="close"]').click();
  await set({ holds: false });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  // (closing it was giving up on the download)
  await page.locator('#rail-voice').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'intro');
  await start(page);

  // Another visit, with the browser's storage emptied
  await page.context().addInitScript(() => void Object.assign(window, { holds: true, kept: false }));
  await page.reload();
  await page.getByRole('button', { name: 'Nova partitura' }).first().click();
  await page.getByText('Flauta', { exact: true }).dblclick();
  await page.getByRole('button', { name: 'Concluído' }).click();
  await page.locator('#rail-voice').click();
  await expect(page.locator('.speech-size')).toHaveText(/^Falta baixar 1\d\d MB do reconhecedor\./);
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'intro');
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect(page.locator('.speech-count')).toHaveText('90 de 400 MB');
  await set({ holds: false });
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
  expect(wrong).toEqual([]);
  await close();
});

test('whoever does not use the voice spends nothing with it, and the band gives back what it took', async () => {
  const { page, wrong, asked, close } = await band({}, undefined, false, false);
  const speech = page.locator('#speech');
  const ofVoice = (): string[] => asked.filter((one) => /\/voice\/|whisper|ort-wasm|\/panel-/.test(one));
  const parts = (): number => asked.filter((one) => /\/voice\/.*\.bin$/.test(one)).length;
  const shut = page.locator('.speech [data-do="close"]');
  const workers = page.workers().length;
  await page.keyboard.press('n');
  await page.keyboard.press('c');
  await expect(status(page)).toContainText('Duração: Semínima');
  expect(ofVoice()).toEqual([]);
  expect(await page.evaluate(() => caches.has('melodraft-voice'))).toBe(false);

  // The band alone asks how large the recognizer is, and keeps nothing
  await page.locator('#rail-voice').click();
  await expect(page.locator('.speech-size')).toContainText(/baixado uma vez: 1\d\d MB/);
  expect(ofVoice().filter((one) => !/\/panel-|index\.json$/.test(one))).toEqual([]);
  expect(await page.evaluate(() => caches.has('melodraft-voice'))).toBe(false);

  // Closed in the middle of the download, it stops, and says later how much is left
  await page.getByRole('button', { name: 'Baixar e começar' }).click();
  await expect.poll(parts).toBeGreaterThan(3);
  await shut.click();
  await expect.poll(() => page.workers().length).toBe(workers);
  const came = parts();
  await page.waitForTimeout(1500);
  expect(parts()).toBe(came);
  await page.locator('#rail-voice').click();
  await expect(page.locator('.speech-size')).toHaveText(/^Falta baixar \d+ MB/);
  expect(Number(/\d+/.exec((await page.locator('.speech-size').textContent())!)![0])).toBeLessThan(170);
  await start(page);

  // Closed, it gives its memory back after a while, and comes back with nothing downloaded
  await page.clock.install();
  await shut.click();
  expect(page.workers().length).toBeGreaterThan(workers);
  await page.clock.runFor(31_000);
  await page.clock.resume();
  await expect.poll(() => page.workers().length, { timeout: 15_000 }).toBe(workers);
  const all = parts();
  await page.locator('#rail-voice').click();
  await expect(speech).toHaveAttribute('data-state', 'on');
  await say(page, 'escala');
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi, fá, sol, lá, si, dó', { timeout: 30_000 });
  expect(parts()).toBe(all);

  // And leaves the browser when it is told to
  await page.locator('.speech [data-do="help"]').click();
  await page.getByRole('button', { name: /^Apagar o reconhecedor \(\d{3} MB\)$/ }).click();
  await expect(speech).toHaveAttribute('data-state', 'intro');
  await expect(page.locator('.speech-size')).toContainText(/baixado uma vez: 1\d\d MB/);
  expect(await page.evaluate(() => caches.has('melodraft-voice'))).toBe(false);
  await expect.poll(() => page.workers().length, { timeout: 15_000 }).toBe(workers);
  expect(wrong).toEqual([]);
  await close();
});

test('someone talking nearby neither writes nor keeps who dictates waiting', async () => {
  const { page, wrong, close } = await band();
  await start(page);
  await say(page, 'escala');
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi, fá, sol, lá, si, dó', { timeout: 30_000 });

  // A television that never stops, and the voice over it, four times louder
  await say(page, 'conversa', 0.25, true);
  await page.waitForTimeout(6000);
  await expect(status(page)).toContainText('Compasso: 2; Batida: 4');
  const said = await say(page, 'nao-era-fa-sustenido');
  await page.waitForTimeout(said * 1000);
  await expect(told(page)).toHaveText('Corrigido: fá♯', { timeout: 12_000 });
  await expect(status(page)).toContainText('Altura: F♯4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  expect(wrong).toEqual([]);
  await close();
});

test('when it is loud around, the band says to hold the microphone, and says it once', async () => {
  const { page, wrong, close } = await band({}, quick);
  await start(page);
  const hint = page.locator('.speech-hint');
  const loud = 'Muito barulho. Segure o microfone para falar.';
  for (const next of ['Não ouvi notas nessa frase.', 'Não ouvi notas nessa frase.', loud, 'Não ouvi notas nessa frase.']) {
    await page.waitForTimeout((await say(page, 'conversa')) * 1000);
    await expect(hint).toHaveText(next, { timeout: 3000 });
    // (read by who does not see the band too)
    await expect(told(page)).toHaveText(next);
    await expect(page.locator('.speech-state')).toHaveText('Ouvindo');
  }
  expect(wrong).toEqual([]);
  await close();
});

// Item L26f: the length of the notes, and the rest of the note input
test('a length said by itself stays for the next notes, and its sign follows the toolbar', async () => {
  const { page, wrong, close } = await band({}, quick);
  await start(page);
  const sign = page.locator('.speech-length');
  await expect(sign).toHaveText('semínima');
  const dictate = async (text: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
  };
  await dictate('semicolcheia');
  await expect(told(page)).toHaveText('Próximas notas: semicolcheia.');
  await expect(sign).toHaveText('semicolcheia');
  await dictate('dó ré mi fá');
  await expect(status(page)).toContainText('Altura: F4; Duração: Semicolcheia; Voz: 1; Compasso: 1; Batida: 1.75');
  await dictate('muda para semínima pontuada');
  await expect(sign).toHaveText('semínima pontuada');
  // By hand, in the toolbar
  await page.locator('#notes [data-note="pad-note-8"]').click();
  await expect(sign).toHaveText('colcheia');
  await dictate('sol');
  await expect(status(page)).toContainText('Altura: G4; Duração: Colcheia; Voz: 1; Compasso: 1; Batida: 2');
  await dictate('não era mínima');
  await expect(status(page)).toContainText('Altura: G4; Duração: Mínima; Voz: 1; Compasso: 1; Batida: 2');
  await expect(told(page)).toHaveText('Corrigido: sol');
  await expect(sign).toHaveText('mínima');
  // The whole phrase again, as long as it was
  await dictate('semicolcheias lá si');
  await expect(told(page)).toHaveText('Escrito: lá, si');
  await dictate('liga essas notas');
  await expect(told(page)).toHaveText('Corrigido: lá, si');
  await expect(status(page)).toContainText('Altura: B4; Duração: Semicolcheia; Voz: 1; Compasso: 1; Batida: 4.25');
  await dictate('apaga a última nota');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semicolcheia; Voz: 1; Compasso: 1; Batida: 4;');
  expect(wrong).toEqual([]);
  await close();
});

test('each hand of a piano has its staff and its octave, and each voice its notes', async () => {
  const { page, wrong, close } = await band({}, quick, true);
  await start(page);
  const octave = page.locator('.speech-octave');
  const dictate = async (text: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
  };
  await dictate('dó ré mi');
  await expect(status(page)).toContainText('Altura: E4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 3; Pauta 1');
  await dictate('mão esquerda');
  await expect(told(page)).toHaveText('Piano, mão esquerda · compasso 1. As notas vão do dó 2 ao si 2.');
  await expect(octave).toContainText('dó 2');
  await dictate('acorde de dó maior');
  await expect(status(page)).toContainText('Altura: G3; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 1; Pauta 2');
  await dictate('voz dois');
  await expect(told(page)).toHaveText('Piano, mão esquerda, voz 2 · compasso 1');
  await dictate('sol');
  await expect(status(page)).toContainText('Voz: 2;');
  await dictate('voz um');
  await expect(told(page)).toHaveText('Piano, mão esquerda · compasso 1');
  await dictate('vai para o compasso três');
  await expect(told(page)).toHaveText('Piano, mão esquerda · compasso 3');
  await dictate('dó');
  await expect(status(page)).toContainText('Altura: C3; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1; Pauta 2');
  // (the hand, the voice and the length go on in the next measure)
  await dictate('colcheia');
  await expect(told(page)).toHaveText('Próximas notas: colcheia.');
  await dictate('próximo compasso');
  await expect(told(page)).toHaveText('Piano, mão esquerda · compasso 4');
  await dictate('ré');
  await expect(status(page)).toContainText('Altura: D3; Duração: Colcheia; Voz: 1; Compasso: 4; Batida: 1; Pauta 2');
  await dictate('vai para o compasso três então semínima');
  await expect(told(page)).toHaveText('Piano, mão esquerda · compasso 3. Próximas notas: semínima.');
  await dictate('mão direita');
  await expect(octave).toContainText('dó 3');
  await dictate('fá');
  await expect(status(page)).toContainText('Altura: F4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1; Pauta 1');
  // A measure that is not there: nothing is written, and the place is not lost
  await dictate('vai para o compasso 150 dó ré');
  await expect(told(page)).toHaveText('A partitura não tem esse compasso.');
  await expect(status(page)).toContainText('Altura: F4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1; Pauta 1');
  // What is asked for and the notes, in one breath
  await dictate('apaga isso sol lá');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 2; Pauta 1');
  expect(wrong).toEqual([]);
  await close();
});

test('each hand goes on from where it stopped, the other begins where the passage did, and no note is lost', async () => {
  const { page, wrong, close } = await band({}, quick, true);
  await start(page);
  const dictate = async (text: string, answer: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
    await expect(told(page)).toHaveText(answer);
  };
  // (before the first note too)
  await expect(told(page)).toHaveText('Piano, mão direita · compasso 1');
  await dictate('dó ré mi fá sol lá si', 'Escrito: dó, ré, mi, fá, sol, lá, si');
  await dictate('mão esquerda', 'Piano, mão esquerda · compasso 1. As notas vão do dó 2 ao si 2.');
  await dictate('dó sol', 'Escrito: dó, sol');
  await expect(status(page)).toContainText('Altura: G3; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 2; Pauta 2');
  await dictate('mão direita', 'Piano, mão direita · compasso 2. As notas vão do dó 3 ao si 3.');
  await dictate('sol', 'Escrito: sol');
  await expect(status(page)).toContainText('Altura: G4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4; Pauta 1');
  // The last note written put right from the other staff, and the notes go on in that one
  await dictate('clave de fá', 'Piano, mão esquerda · compasso 1. As notas vão do dó 2 ao si 2.');
  await dictate('não era fá', 'Corrigido: fá 3');
  await dictate('lá', 'Escrito: lá');
  await expect(status(page)).toContainText('Altura: A3; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 3; Pauta 2');
  // Two phrases taken back: the A, and the change of staff
  await dictate('apaga isso', 'Frase desfeita');
  await dictate('mi', 'Escrito: mi');
  await expect(status(page)).toContainText('Altura: E3; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 3; Pauta 2');
  // By hand: the F, which is what was put before the B
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < 7; i += 1) await page.keyboard.press('ArrowRight');
  await expect(status(page)).toContainText('Altura: B4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 3; Pauta 1');
  await page.keyboard.press('ArrowRight');
  await expect(status(page)).toContainText('Altura: F4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4; Pauta 1');
  expect(wrong).toEqual([]);
  await close();
});

test('the instruments by their names, a click takes the notes there and writes none, and the pen shows where they go', async () => {
  const { page, wrong, close } = await band({ reducedMotion: 'reduce' }, quick, ['Flauta', 'Oboé']);
  const pen = page.locator('.speech-pen');
  await expect(pen).toHaveCount(0);
  await start(page);
  const dictate = async (text: string, answer: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
    await expect(told(page)).toHaveText(answer);
  };
  /** Its nib is over the note input's cursor, in the middle of the staff. */
  const nib = async (): Promise<{ x: number; y: number }> => {
    const at = (await pen.boundingBox())!;
    const cursor = (await page.locator('.input-cursor').boundingBox())!;
    expect(at.x).toBeGreaterThan(cursor.x);
    expect(at.x).toBeLessThan(cursor.x + cursor.width);
    expect(Math.abs(at.y - cursor.y - cursor.height / 2)).toBeLessThan(1);
    return at;
  };
  await expect(page.locator('.speech-pen.is-named')).toHaveText('Flauta · compasso 1');
  const first = await nib();
  await dictate('dó ré mi fá sol', 'Escrito: dó, ré, mi, fá, sol');
  // What the score has not: nothing moves, and nothing is lost
  await dictate('mão esquerda', 'Este instrumento tem uma pauta só.');
  await dictate('vai para o violino dó dó', 'Não achei esse instrumento na partitura.');
  await dictate('instrumento anterior', 'Não há outro instrumento nessa direção.');
  await dictate('lá', 'Escrito: lá');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 2; Pauta 1 (Flauta)');
  await dictate('vai para o oboé', 'Oboé · compasso 1');
  await expect(page.locator('.speech-pen.is-named')).toHaveText('Oboé · compasso 1');
  const second = await nib();
  expect(Math.abs(second.x - first.x)).toBeLessThan(12);
  expect(second.y).toBeGreaterThan(first.y + 30);
  await dictate('dó ré', 'Escrito: dó, ré');
  await dictate('flauta si', 'Escrito: si');
  await expect(status(page)).toContainText('Altura: B4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 3; Pauta 1 (Flauta)');
  await dictate('próximo instrumento', 'Oboé · compasso 1');
  // A click on the flute: no note, and the next ones go there
  await page.mouse.click(1000, first.y);
  await expect(told(page)).toHaveText('Flauta · compasso 6');
  await expect(status(page)).toContainText('Pausa; Duração: Compasso;');
  const there = await nib();
  expect(Math.abs(there.y - first.y)).toBeLessThan(2);
  expect(there.x).toBeGreaterThan(second.x + 200);
  await dictate('mi', 'Escrito: mi');
  await expect(status(page)).toContainText('Altura: E4;');
  await expect(status(page)).toContainText('Batida: 1; Pauta 1 (Flauta)');
  // Without the microphone there is no pen, and a click is the note input's own
  await page.locator('.speech-mic').click();
  await expect(pen).toHaveCount(0);
  const undo = page.getByRole('button', { name: /^Desfazer/ }).first();
  await expect(undo).toBeEnabled();
  await page.mouse.click(1150, first.y);
  await expect(status(page)).toContainText('Nota; Altura: ');
  // The microphone on and off with nothing said: the note input is as it was
  await page.keyboard.press('Escape');
  await expect(page.locator('.input-cursor')).toBeHidden();
  await page.locator('.speech-mic').click();
  await expect(pen).toHaveCount(1);
  await page.locator('.speech-mic').click();
  await expect(pen).toHaveCount(0);
  await expect(page.locator('.input-cursor')).toBeHidden();
  expect(wrong).toEqual([]);
  await close();
});

test('an instrument and a measure in one breath, a measure more at the end of the score, and no notes on a drum staff', async () => {
  const { page, wrong, close } = await band({ reducedMotion: 'reduce' }, quick, ['Flauta', 'Oboé', 'Bateria (comum)']);
  await start(page);
  const dictate = async (text: string, answer: string): Promise<void> => {
    await page.evaluate((one) => void ((window as unknown as Told).hears = one), text);
    await say(page, 'apaga-isso');
    await expect(told(page)).toHaveText(answer);
  };
  await dictate('vai para o oboé compasso trinta e dois', 'Oboé · compasso 32');
  await dictate('dó ré mi fá sol lá', 'Escrito: dó, ré, mi, fá, sol, lá');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semínima; Voz: 1; Compasso: 33; Batida: 2; Pauta 2 (Oboé)');
  // The one that is not there: nothing is written, and nothing moves
  await dictate('flauta compasso noventa dó', 'A partitura não tem esse compasso.');
  await expect(status(page)).toContainText('Pauta 2 (Oboé)');
  // Nor on a drum staff, which takes no names of notes, and where the notes go stays there
  await dictate('vai para a bateria', 'Bateria · compasso 32');
  await dictate('dó ré mi', 'Percussão não se escreve pelo nome das notas.');
  await expect(status(page)).toContainText('Pausa; Duração: Compasso; Voz: 1; Compasso: 32; Batida: 1; Pauta 3 (Bateria)');
  await dictate('oboé dó', 'Escrito: dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 33; Batida: 3; Pauta 2 (Oboé)');
  // Every note is there
  await page.keyboard.press('Escape');
  await expect(page.locator('.input-cursor')).toBeHidden();
  for (const [pitch, bar, beat] of [['A4', 33, 2], ['G4', 33, 1], ['F4', 32, 4], ['E4', 32, 3]]) {
    await page.keyboard.press('ArrowLeft');
    await expect(status(page)).toContainText(`Altura: ${pitch}; Duração: Semínima; Voz: 1; Compasso: ${bar}; Batida: ${beat}; Pauta 2 (Oboé)`);
  }
  expect(wrong).toEqual([]);
  await close();
});
