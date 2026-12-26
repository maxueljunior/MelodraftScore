// Items L26b and L26h of docs/LEVE.md: notes written by speaking, from the microphone to the score. The browser's own microphone is replaced
// by one that plays a recording when the test says so (tests/fixtures/voice, a Piper voice, CC0), and our server that hears by one that
// answers what the test tells it, word by word as the sound comes (tools/leve/voz/servico/ear.py has its rules).
import { existsSync, readFileSync } from 'node:fs';
import { chromium, expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { preview, type PreviewServer } from 'vite';
import { headerComplaint } from './leveCsp';

const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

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

type Say = { say(audio: string, loud?: number, forEver?: boolean): Promise<number>; micFails?: string; micOpen(): boolean };
/** The server that hears, as the test wants it. */
interface Ear {
  /** What is said next, and what the server says it asks for, if it says so. */
  hears: string;
  asks?: [string, number];
  /** Milliseconds each answer takes. */
  takes: number;
  /** It has no room, it does not answer, or it has forgotten the phrase: for so many requests. */
  busy: number;
  down: number;
  forgets: number;
  /** The requests with sound, and the phrases begun. */
  asked: URL[];
  phrases: number;
}
/** Seconds of the recording that every phrase told is said with. */
const SAID = 1.1;
async function hearing(context: BrowserContext): Promise<Ear> {
  const ear: Ear = { hears: '', takes: 20, busy: 0, down: 0, forgets: 0, asked: [], phrases: 0 };
  const kept = new Map<string, { samples: number; text: string; asks?: [string, number] }>();
  await context.route('https://voice.melodraft.com/**', async (route) => {
    const at = new URL(route.request().url());
    const answer = (status: number, body: object): Promise<void> =>
      route.fulfill({ status, body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }).catch(() => {});
    if (at.pathname === '/health') return ear.down ? route.abort() : answer(200, { ok: true, people: 0, room: !ear.busy });
    const name = at.searchParams.get('phrase')!;
    const from = Number(at.searchParams.get('from'));
    ear.asked.push(at);
    if (ear.down > 0) {
      ear.down -= 1;
      return route.abort();
    }
    if (ear.busy > 0) return answer(503, { busy: true });
    if (ear.forgets > 0) {
      ear.forgets -= 1;
      kept.clear();
    }
    let one = kept.get(name);
    if (!one && from) return answer(409, { have: 0 });
    if (!one) {
      kept.set(name, (one = { samples: 0, text: ear.hears, asks: ear.asks }));
      ear.phrases += 1;
    }
    if (from !== one.samples) return answer(409, { have: one.samples });
    one.samples += (route.request().postDataBuffer()?.length ?? 0) / 2;
    const words = one.text.split(' ');
    const over = at.searchParams.has('end') || at.searchParams.has('well');
    const text = over ? one.text : words.slice(0, Math.ceil(words.length * Math.min(1, one.samples / 16000 / SAID))).join(' ');
    if (ear.takes) await new Promise((done) => setTimeout(done, ear.takes));
    return answer(200, { text, since: 0.2, heard: one.samples, ms: ear.takes, ...(at.searchParams.has('end') && one.asks ? { asks: one.asks } : {}) });
  });
  return ear;
}

/** A new score for a flute, a piano (`true`) or other instruments, with the voice band open, or not yet. */
async function band(options: BrowserContextOptions = {}, first?: (() => void) | string, piano: boolean | string[] = false, open = true): Promise<{ page: Page; ear: Ear; wrong: string[]; sent: string[]; asked: string[]; dictate(text: string, answer?: string): Promise<void>; close(): Promise<void> }> {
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
  const ear = await hearing(context);
  const wrong: string[] = [];
  const sent: string[] = [];
  const asked: string[] = [];
  const page = await context.newPage();
  page.on('pageerror', (error) => wrong.push(error.message));
  page.on('console', (message) => {
    if (headerComplaint(message) || message.type() === 'error') wrong.push(message.text());
  });
  // What leaves the page: questions for files, with nothing in them, and the voice, to the server that hears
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
  /** Says a phrase, once the one before is done, and waits for the answer to it. */
  let before = false;
  const dictate = async (text: string, answer?: string): Promise<void> => {
    // (its notes are in the score before it is over: only then is it told)
    if (before) await expect(told(page)).not.toHaveText('');
    before = true;
    ear.hears = text;
    // (the answer may be the same as the one before)
    await told(page).evaluate((line) => void (line.textContent = ''));
    await say(page, 'apaga-isso');
    if (answer !== undefined) await expect(told(page)).toHaveText(answer);
  };
  return { page, ear, wrong, sent, asked, dictate, close: () => context.close() };
}
const start = async (page: Page): Promise<void> => {
  await page.locator('.speech [data-do="start"]').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
};
/** A recording at the microphone; `loud`: 1 is near it. */
const say = (page: Page, what: string, loud = 1, forEver = false): Promise<number> =>
  page.evaluate(({ data, loud, forEver }) => (window as unknown as Say).say(data, loud, forEver), { data: readFileSync(`tests/fixtures/voice/${what}.flac`).toString('base64'), loud, forEver });
const status = (page: Page) => page.locator('#status');
const told = (page: Page) => page.locator('.speech-said');

test('a scale is dictated, its last note put right, talk writes nothing, and the phrase is taken back', async () => {
  const { page, ear, wrong, sent, dictate, close } = await band();
  await expect(page.locator('.speech-first')).toContainText('Ela não é guardada');
  expect(ear.asked).toEqual([]);
  await start(page);
  await dictate('dó ré mi fá sol lá si dó', 'Escrito: dó, ré, mi, fá, sol, lá, si, dó');
  // (all in the octave of the middle C, the last one too)
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  // The notes go to the score and leave nothing over it
  await expect(page.locator('.speech-ink, .speech-flight')).toHaveCount(0);

  await dictate('não era fá sustenido', 'Corrigido: fá♯');
  await expect(status(page)).toContainText('Altura: F♯4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  await dictate('ontem eu fui no mercado comprar pão', 'Não achei notas nessa frase.');
  await expect(status(page)).toContainText('Compasso: 2; Batida: 4');
  await dictate('apaga isso', 'Frase desfeita');
  await expect(page.locator('[data-a="action://notation/undo"]:visible').first()).toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('button', { name: 'Desligar o microfone' }).click();
  await expect(page.locator('.speech-state')).toHaveText('Desligado');
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  // The voice goes to our server alone, as sound with no name of anyone
  expect(sent.length).toBeGreaterThan(4);
  for (const one of sent) expect(one).toMatch(/^POST https:\/\/voice\.melodraft\.com\/hear\?phrase=[\da-f-]{36}&from=\d+&lang=pt(?:&well=1)?(?:&end=1)?$/);
  expect(wrong).toEqual([]);
  await close();
});

test('the notes are in the score while the phrase is still being said', async () => {
  const { page, ear, wrong, close } = await band({ reducedMotion: 'reduce' });
  await start(page);
  ear.hears = 'dó ré mi fá sol lá si dó dó dó dó dó';
  // (as long as the recording is, and longer than what the ear takes to tell all of the phrase)
  await say(page, 'conversa');
  await expect(status(page)).toHaveText(/Altura: [A-G]4; Duração: Semínima; Voz: 1; Compasso: [12];/, { timeout: 2000 });
  expect(ear.asked.some((one) => one.searchParams.has('end'))).toBe(false);
  await expect(page.locator('.speech-state')).toHaveText('Escrevendo');
  await expect(page.locator('.speech-heard')).toContainText('dó ré');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 4');
  await expect(page.locator('.speech-state')).toHaveText('Feito');
  expect(wrong).toEqual([]);
  await close();
});

test('a note that takes the place of another while it is said does not say anything was undone, and an article is not shown as a note', async () => {
  const { page, wrong, dictate, close } = await band({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const told = ((window as unknown as { told: string[] }).told = []) as string[];
    new MutationObserver(() => told.push(document.querySelector('#toast')!.textContent!)).observe(document.querySelector('#toast')!, { childList: true });
  });
  await start(page);
  // (quarter notes until the end says what they are)
  await dictate('uma escadinha de dó até sol em colcheia', 'Escrito: dó, ré, mi, fá, sol');
  await expect(status(page)).toContainText('Altura: G4; Duração: Colcheia; Voz: 1; Compasso: 1; Batida: 3');
  await page.locator('.speech [data-spoken="en"]').click();
  await dictate('A write down a G, an A, and then a B.', 'Escrito: G, A, B');
  await expect(page.locator('.speech-heard b')).toHaveText(['G,', 'A,', 'B.']);
  expect((await page.evaluate(() => (window as unknown as { told: string[] }).told)).filter((one) => one.startsWith('Desfeito'))).toEqual([]);
  expect(wrong).toEqual([]);
  await close();
});

test('without the microphone the band says what to do, and hears once it is there', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  const fails = (name: string) => page.evaluate((why) => void ((window as unknown as Say).micFails = why), name);
  await fails('NotAllowedError');
  await page.locator('.speech [data-do="start"]').click();
  await expect(page.locator('.speech-state')).toHaveText('Sem permissão');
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

test('a server that drops the line or forgets the phrase loses no note and writes none twice', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  await start(page);
  ear.forgets = 1;
  await dictate('dó ré', 'Escrito: dó, ré');
  // In the middle of the next one: an answer that never comes, and then a server that knows nothing of it
  ear.hears = 'mi fá sol lá';
  await say(page, 'conversa');
  await expect.poll(() => ear.phrases).toBeGreaterThan(1);
  ear.down = 1;
  await expect.poll(() => ear.down).toBe(0);
  ear.forgets = 1;
  await expect(told(page)).toHaveText('Escrito: mi, fá, sol, lá');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 2');
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
  // (a request that fails is written to the console by the browser itself)
  expect(wrong.filter((one) => !/Failed to load resource/.test(one))).toEqual([]);
  await close();
});

test('with the server full or away the band says so, what was written stays, and the browser hears only if the person says so', async () => {
  const native = (): void => {
    const own = window as unknown as { nativeOn: number; nativeSays(text: string): void };
    own.nativeOn = 0;
    const One = class extends EventTarget {
      start(): void {
        own.nativeOn += 1;
        own.nativeSays = (text) => {
          const result = Object.assign([{ transcript: text, confidence: 1 }], { isFinal: true });
          const event = Object.assign(new Event('result'), { results: [result], resultIndex: 0 });
          this.dispatchEvent(event);
        };
      }
      stop(): void {}
      abort(): void {}
    };
    Object.assign(window, { SpeechRecognition: One, webkitSpeechRecognition: One });
  };
  const { page, ear, wrong, dictate, close } = await band({}, native);
  await start(page);
  await dictate('dó ré', 'Escrito: dó, ré');
  ear.busy = 1;
  await dictate('mi');
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'reserve');
  await expect(page.locator('.speech-first h2')).toHaveText('Muita gente falando agora');
  await expect(page.locator('.speech-first p')).toContainText('sua voz vai para a empresa que faz o navegador');
  expect(await page.evaluate(() => [(window as unknown as Say).micOpen(), (window as unknown as { nativeOn: number }).nativeOn])).toEqual([false, 0]);
  await expect(status(page)).toContainText('Altura: D4;');
  // It is asked for, and hears
  await page.getByRole('button', { name: 'Usar o do navegador' }).click();
  await expect(page.locator('.speech-hint')).toHaveText('Quem ouve agora é o navegador.');
  await page.evaluate(() => (window as unknown as { nativeSays(text: string): void }).nativeSays('sol'));
  await expect(told(page)).toHaveText('Escrito: sol');
  await expect(status(page)).toContainText('Altura: G4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 3');
  await page.locator('.speech-mic').click();
  expect(wrong.filter((one) => !/Failed to load resource/.test(one))).toEqual([]);
  await close();

  // No answer at all, in a browser with none of its own
  const other = await band({}, () => {
    Object.assign(window, { webkitSpeechRecognition: undefined, SpeechRecognition: undefined });
  });
  other.ear.down = 1e9;
  await other.page.locator('.speech [data-do="start"]').click();
  await expect(other.page.locator('.speech-first h2')).toHaveText('O reconhecedor não respondeu');
  await expect(other.page.locator('.speech-first p')).toHaveText('O que você já escreveu está na partitura. Tente de novo daqui a pouco.');
  await expect(other.page.locator('.speech [data-do="start"]')).toBeHidden();
  other.ear.down = 0;
  await other.page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(other.page.locator('#speech')).toHaveAttribute('data-state', 'on');
  await other.dictate('dó', 'Escrito: dó');
  await other.close();
});

test('with reduced motion nothing flies, and the note is written all the same', async () => {
  const { page, ear, wrong, dictate, close } = await band({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } });
  await start(page);
  await page.evaluate(() => {
    const seen = window as unknown as { flew: number };
    seen.flew = 0;
    new MutationObserver((all) => all.forEach(({ addedNodes }) => addedNodes.forEach((one) => (seen.flew += (one as Element).classList?.contains('speech-flight') ? 1 : 0)))).observe(document.body, { childList: true });
  });
  await dictate('dó ré mi fá sol lá si dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4');
  expect(await page.evaluate(() => (window as unknown as { flew: number }).flew)).toBe(0);
  expect(wrong).toEqual([]);
  await close();
});

test('the last note goes up an octave and is put right, the staff says so, and the microphone comes back after the playback', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  await start(page);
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
  // (it stops after the last note, and not after the 32 measures)
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on', { timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Pausar' })).toHaveCount(0);
  expect(wrong).toEqual([]);
  await close();
});

test('the octave one works in is always in sight, changes by voice and by hand, and holds every note', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  const octave = page.locator('.speech-octave');
  await expect(octave).toBeHidden();
  await start(page);
  await expect(octave).toContainText('dó 3');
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
  ear.takes = 1500;
  const asked = ear.asked.length;
  await dictate('sol');
  await expect.poll(() => ear.asked.length).toBeGreaterThan(asked);
  await page.getByRole('button', { name: 'Oitava mais aguda' }).click();
  await expect(octave).toContainText('dó 5');
  await expect(told(page)).toHaveText('Escrito: sol');
  await expect(status(page)).toContainText('Altura: G5;');
  ear.takes = 20;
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
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('leve.voice')!).worksIn)).toBe(8);
  expect(wrong).toEqual([]);
  await close();
});

test('the middle C is "dó 3" on both staves of a piano, whatever octave was kept while it was "dó 4"', async () => {
  const before = (): void => localStorage.setItem('leve.voice', JSON.stringify({ octave: 3 }));
  const { page, ear, wrong, dictate, close } = await band({}, before, true);
  await start(page);
  await expect(page.locator('.speech-octave')).toContainText('dó 3');
  await dictate('dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 1; Pauta 1 (Piano)');
  // The second measure, in the staff of the bass clef
  await page.keyboard.press('Escape');
  await page.locator('canvas.page[data-index="0"]').click({ position: { x: 275, y: 247 } });
  await expect(status(page)).toContainText('Pausa; Duração: Compasso; Voz: 1; Compasso: 2; Batida: 1; Pauta 2 (Piano)');
  await dictate('oitava três dó');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 1; Pauta 2 (Piano)');
  expect(wrong).toEqual([]);
  await close();
});

test('the microphone does not open for a band that was closed, and whoever agreed once is heard at once', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  // Closed while the browser asks for the microphone
  await page.evaluate(() => {
    const media = navigator.mediaDevices;
    const real = media.getUserMedia.bind(media);
    media.getUserMedia = async (what) => {
      await new Promise((done) => setTimeout(done, 400));
      return real(what);
    };
  });
  await page.locator('.speech [data-do="start"]').click();
  await page.locator('.speech [data-do="close"]').click();
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  await page.locator('#rail-voice').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
  await dictate('dó', 'Escrito: dó');

  // Another visit
  const before = ear.asked.length;
  await page.reload();
  await page.getByRole('button', { name: 'Nova partitura' }).first().click();
  await page.getByText('Flauta', { exact: true }).dblclick();
  await page.getByRole('button', { name: 'Concluído' }).click();
  await page.locator('#rail-voice').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'on');
  await page.waitForTimeout(500);
  // (with nobody speaking, nothing is sent)
  expect(ear.asked.length).toBe(before);
  expect(wrong).toEqual([]);
  await close();
});

test('whoever does not use the voice spends nothing with it, and a closed band sends nothing', async () => {
  const { page, ear, wrong, asked, close } = await band({}, () => void caches.open('melodraft-voice'), false, false);
  const ofVoice = (): string[] => asked.filter((one) => /\/voice\/|whisper|ort-wasm|\/panel-|^\/health|^\/hear/.test(one));
  const workers = page.workers().length;
  await page.keyboard.press('n');
  await page.keyboard.press('c');
  await expect(status(page)).toContainText('Duração: Semínima');
  expect(ofVoice()).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);

  // The band alone takes its own code, a few tens of kB, lets go of what an older version of it kept, and asks the server nothing
  await page.locator('#rail-voice').click();
  await expect(page.locator('#speech')).toHaveAttribute('data-state', 'intro');
  await expect.poll(() => page.evaluate(() => caches.has('melodraft-voice'))).toBe(false);
  expect(ofVoice().filter((one) => !/\/panel-/.test(one))).toEqual([]);
  expect(page.workers().length).toBe(workers);
  const heavy = await page.evaluate(() => performance.getEntriesByType('resource').filter((one) => /\/panel-/.test(one.name)).reduce((all, one) => all + (one as PerformanceResourceTiming).encodedBodySize, 0));
  expect(heavy).toBeGreaterThan(0);
  expect(heavy).toBeLessThan(200_000);

  await start(page);
  ear.hears = 'dó ré mi fá';
  await say(page, 'conversa', 1, true);
  await expect.poll(() => ear.asked.length).toBeGreaterThan(2);
  await page.locator('.speech [data-do="close"]').click();
  expect(await page.evaluate(() => (window as unknown as Say).micOpen())).toBe(false);
  await page.waitForTimeout(300);
  const came = ear.asked.length;
  await page.waitForTimeout(1000);
  expect(ear.asked.length).toBe(came);
  expect(wrong).toEqual([]);
  await close();
});

test('the band says each note as the score has it: with the sign of the key', async () => {
  const { page, wrong, dictate, close } = await band({}, undefined, true);
  await start(page);
  await dictate('acorde de mi com fá', 'Escrito: mi fá');
  await dictate('a armadura é de ré maior', 'Armadura: 2 sustenidos.');
  await dictate('dó ré mi fá', 'Escrito: dó♯, ré, mi, fá♯');
  await expect(status(page)).toContainText('Altura: F♯4');
  await dictate('acorde dó mi sol', 'Escrito: dó♯ mi sol');
  await dictate('dó natural', 'Escrito: dó♮');
  await dictate('não, era fá', 'Corrigido: fá♯');
  expect(wrong).toEqual([]);
  await close();
});

test('on an instrument that is written in another key too', async () => {
  const { page, wrong, dictate, close } = await band({}, undefined, ['Saxofone Alto']);
  await start(page);
  // (a score in C major is in A major for an alto saxophone, and one in D major in B major)
  await dictate('dó ré mi fá', 'Escrito: dó♯, ré, mi, fá♯');
  await dictate('a armadura é de ré maior');
  await dictate('dó ré mi fá', 'Escrito: dó♯, ré♯, mi, fá♯');
  expect(wrong).toEqual([]);
  await close();
});

test('it says how many notes it took out, and a word left over does not cover what was done', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  await start(page);
  await dictate('dó ré mi fá', 'Escrito: dó, ré, mi, fá');
  ear.hears = 'na moral';
  await say(page, 'apaga-isso');
  await expect(page.locator('.speech-heard')).toContainText('moral');
  await page.waitForTimeout(1500);
  await expect(told(page)).toHaveText('Escrito: dó, ré, mi, fá');
  await dictate('apaga as últimas três notas', 'Últimas 3 notas apagadas');
  await expect(status(page)).toContainText('Altura: C4; Duração: Semínima; Voz: 1; Compasso: 1; Batida: 1');
  await dictate('apaga as últimas três notas', 'Última nota apagada');
  expect(wrong).toEqual([]);
  await close();
});

test('someone talking nearby neither writes nor keeps who dictates waiting', async () => {
  const { page, ear, wrong, dictate, close } = await band();
  await start(page);
  await dictate('dó ré mi fá sol lá si dó', 'Escrito: dó, ré, mi, fá, sol, lá, si, dó');
  await dictate('dó', 'Escrito: dó');

  // A television that never stops, and the voice over it, four times louder
  ear.hears = 'ontem eu fui lá em casa e dei um sol de presente';
  await say(page, 'conversa', 0.25, true);
  await page.waitForTimeout(6000);
  await expect(status(page)).toContainText('Compasso: 3; Batida: 1');
  ear.hears = 'não era fá sustenido';
  const said = await say(page, 'nao-era-fa-sustenido');
  await page.waitForTimeout(said * 1000);
  await expect(told(page)).toHaveText('Corrigido: fá♯', { timeout: 6000 });
  await expect(status(page)).toContainText('Altura: F♯4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1');
  expect(wrong).toEqual([]);
  await close();
});

test('when it is loud around, the band says to hold the microphone, and says it once', async () => {
  const { page, ear, wrong, close } = await band();
  await start(page);
  ear.hears = 'ontem a gente saiu para jantar';
  const hint = page.locator('.speech-hint');
  const loud = 'Muito barulho. Segure o microfone para falar.';
  for (const next of ['Não achei notas nessa frase.', 'Não achei notas nessa frase.', loud, 'Não achei notas nessa frase.']) {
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
  const { page, ear, wrong, dictate, close } = await band();
  await start(page);
  const sign = page.locator('.speech-length');
  await expect(sign).toHaveText('semínima');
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
  const { page, ear, wrong, dictate, close } = await band({}, undefined, true);
  await start(page);
  const octave = page.locator('.speech-octave');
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
  const { page, ear, wrong, dictate, close } = await band({}, undefined, true);
  await start(page);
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
  const { page, ear, wrong, dictate, close } = await band({ reducedMotion: 'reduce' }, undefined, ['Flauta', 'Oboé']);
  const pen = page.locator('.speech-pen');
  await expect(pen).toHaveCount(0);
  await start(page);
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
  // What the score has not: nothing moves, the notes said with it stay where they were going, and the band says so
  await dictate('mão esquerda', 'Este instrumento tem uma pauta só.');
  await dictate('vai para o violino dó dó', 'Não achei esse instrumento na partitura.');
  await dictate('instrumento anterior', 'Não há outro instrumento nessa direção.');
  await dictate('lá', 'Escrito: lá');
  await expect(status(page)).toContainText('Altura: A4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 4; Pauta 1 (Flauta)');
  await dictate('vai para o oboé', 'Oboé · compasso 1');
  await expect(page.locator('.speech-pen.is-named')).toHaveText('Oboé · compasso 1');
  const second = await nib();
  expect(Math.abs(second.x - first.x)).toBeLessThan(12);
  expect(second.y).toBeGreaterThan(first.y + 30);
  await dictate('dó ré', 'Escrito: dó, ré');
  await dictate('flauta si', 'Escrito: si');
  await expect(status(page)).toContainText('Altura: B4; Duração: Semínima; Voz: 1; Compasso: 3; Batida: 1; Pauta 1 (Flauta)');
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
  const { page, ear, wrong, dictate, close } = await band({ reducedMotion: 'reduce' }, undefined, ['Flauta', 'Oboé', 'Bateria (comum)']);
  await start(page);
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

// Item L26h: the score itself, by voice
test('measures, key, time, tempo and dynamics are asked for by voice, each taken back in one step, and what cannot be done is said', async () => {
  const { page, wrong, dictate, close } = await band({ reducedMotion: 'reduce' });
  await start(page);
  await dictate('dó ré mi fá', 'Escrito: dó, ré, mi, fá');
  await dictate('põe mais quatro compassos', 'Compassos no fim da partitura: mais 4.');
  await dictate('a armadura é de ré maior', 'Armadura: 2 sustenidos.');
  await dictate('três por quatro', 'Fórmula de compasso: 3/4.');
  await dictate('andamento cento e vinte', 'Andamento: 120.');
  await dictate('acelera um pouco', 'Andamento: um pouco mais rápido.');
  // (from the 120 there was)
  const speed = async (): Promise<number[]> => {
    const files = unzipSync(Buffer.from((await page.evaluate(() => (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump())).mscz, 'base64'));
    const mscx = strFromU8(files[Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'))!]);
    return [...mscx.matchAll(/<Tempo>[\s\S]*?<tempo>([\d.]+)<\/tempo>/g)].map(([, one]) => Math.round(Number(one) * 60));
  };
  await expect.poll(speed).toEqual([138]);
  await dictate('põe um mezzo forte', 'Dinâmica: mf.');
  await dictate('coloca um crescendo aqui', 'Ainda não sei fazer isso por voz: crescendo e diminuendo. Use o menu ou as paletas.');
  await dictate('sol', 'Escrito: sol');
  // (the notes go on where they were going, in the new measures of three)
  await expect(status(page)).toContainText('Altura: G4; Duração: Semínima; Voz: 1; Compasso: 2; Batida: 2');
  for (let i = 0; i < 7; i += 1) await dictate('apaga isso', 'Frase desfeita');
  await expect(status(page)).toContainText('Compasso: 1; Batida: 4');
  await expect.poll(speed).toEqual([]);
  expect(wrong).toEqual([]);
  await close();
});

test('what is asked for in words of one’s own is done when the server knows what it is, and a doubt is said', async () => {
  const { page, ear, wrong, dictate, close } = await band({ reducedMotion: 'reduce' });
  await start(page);
  await dictate('dó ré mi', 'Escrito: dó, ré, mi');
  ear.asks = ['faster', 0.95];
  await dictate('nossa, isso aí tá se arrastando demais', 'Andamento: um pouco mais rápido.');
  await expect(page.locator('#speech')).not.toHaveAttribute('data-mood', 'doubt');
  // (the last note: a quarter becomes a half)
  ear.asks = ['longer', 0.5];
  await dictate('esse aí merecia respirar mais', 'Escrevi mi (mínima). Era isso?');
  await expect(page.locator('#speech')).toHaveAttribute('data-mood', 'doubt');
  await expect(status(page)).toContainText('Altura: E4; Duração: Mínima; Voz: 1; Compasso: 1; Batida: 3');
  // (it knows what is wanted, and not of which note)
  ear.asks = ['set_nth', 0.95];
  await dictate('troca aquilo ali');
  await expect(page.locator('#speech')).toHaveAttribute('data-mood', 'unsure');
  await expect(status(page)).toContainText('Altura: E4; Duração: Mínima');
  expect(wrong).toEqual([]);
  await close();
});
