// "Play and write" (item L71 of docs/LEVE.md; leve/src/live/) in the built page, served with the app's own headers: a
// keyboard that is not there (tests/live/keyboard.ts) is played with the metronome, and the score has what was played.
import { existsSync } from 'node:fs';
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { preview, type PreviewServer } from 'vite';
import { fakeKeyboard, keyboard, type Note } from '../live/keyboard';
import { test } from './leveCsp';

interface Score {
  measures?: number;
  staves?: 1 | 2;
  meter?: [number, number];
  fifths?: number;
  transpose?: string;
  /** Notes already in a measure's first staff, by its number */
  there?: Record<number, string>;
}
const scoreOf = ({ measures = 8, staves = 2, meter = [4, 4], fifths = 0, transpose = '', there = {} }: Score = {}): Buffer => {
  const long = (32 * meter[0]) / meter[1];
  const clefs = staves > 1 ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>';
  const attributes = `<attributes><divisions>8</divisions><key><fifths>${fifths}</fifths></key><time><beats>${meter[0]}</beats><beat-type>${meter[1]}</beat-type></time>${clefs}${transpose}</attributes>`;
  const rest = (s: number): string => `<note><rest measure="yes"/><duration>${long}</duration><voice>${s * 4 + 1}</voice><staff>${s + 1}</staff></note>`;
  return Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Estudo</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from(
      { length: measures },
      (_, i) => `<measure number="${i + 1}">${i ? '' : attributes}${there[i + 1] ?? rest(0)}${staves > 1 ? `<backup><duration>${long}</duration></backup>${rest(1)}` : ''}</measure>`,
    ).join('')}</part></score-partwise>`,
  );
};
const quarter = (step: string, octave: number): string => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>8</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>`;

test.describe('light version, play and write', () => {
  test.skip(!existsSync('.cache/leve/engine/leve_engine.wasm'), 'the engine is not built (bash tools/leve/setup.sh)');
  let app: PreviewServer | undefined;
  let url = '';
  let browser: Browser;
  test.beforeAll(async ({ browser: own }) => {
    browser = own;
    app = await preview({ configFile: 'leve/vite.config.ts', preview: { port: 4179, strictPort: false, open: false } });
    url = app.resolvedUrls!.local[0];
  });
  test.afterAll(async () => {
    await app?.close();
  });

  interface Opened {
    page: Page;
    errors: string[];
    panel: ReturnType<Page['locator']>;
  }
  async function start(score: Buffer, { plugged = true, permission = 'prompt' as 'prompt' | 'granted' | 'denied', on = true, options = {} as BrowserContextOptions, kept = {} as Record<string, string> } = {}): Promise<Opened> {
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1400, height: 900 }, ...options });
    await context.addInitScript(fakeKeyboard, { plugged, permission });
    await context.addInitScript((values) => {
      delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
      for (const [key, value] of Object.entries(values)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    }, kept);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && /^live:/.test(message.text())) errors.push(message.text());
    });
    await page.goto(url);
    await open(page, score);
    if (on) await page.getByRole('button', { name: 'Tocar e escrever' }).click();
    const panel = page.getByRole('region', { name: 'Tocar e escrever' });
    if (on) await expect(panel).toBeVisible();
    return { page, errors, panel };
  }
  async function open(page: Page, score: Buffer, name = 'estudo.musicxml'): Promise<void> {
    await page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: score });
    await expect(page.getByRole('tab', { name: new RegExp(name.split('.')[0]), selected: true, includeHidden: true })).toHaveCount(1);
    await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
    await expect(page.locator('#play')).toBeEnabled();
    await expect(page.locator('.page').first()).toBeVisible();
  }
  const mscxOf = async (page: Page): Promise<string> => {
    const mscz = await page.evaluate(async () => (await (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump()).mscz);
    const files = unzipSync(new Uint8Array(Buffer.from(mscz, 'base64')));
    return strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))!]);
  };
  /** A staff of the file, measure by measure: "8.:67" a dotted eighth G, "4:r" a quarter rest, "~" tied, "t" in a triplet */
  const music = (mscx: string, staff = 1): string[] => {
    const names: Record<string, string> = { whole: '1', half: '2', quarter: '4', eighth: '8', '16th': '16', '32nd': '32', measure: 'm' };
    const from = mscx.indexOf(`<Staff id="${staff}">`, mscx.lastIndexOf('</Part>'));
    const end = mscx.indexOf('</Staff>', from);
    return [...mscx.slice(from, end).matchAll(/<Measure[ >][\s\S]*?<\/Measure>/g)].map(([measure]) => {
      let three = false;
      return [...measure.matchAll(/<(Chord|Rest)>[\s\S]*?<\/\1>|<Tuplet>|<endTuplet\/>/g)]
        .flatMap(([el, kind]) => {
          if (el === '<Tuplet>') return ((three = true), []);
          if (el === '<endTuplet/>') return ((three = false), []);
          return [`${names[/<durationType>(\w+)</.exec(el)![1]]}${/<dots>1</.test(el) ? '.' : ''}${three ? 't' : ''}:${kind === 'Rest' ? 'r' : [...el.matchAll(/<pitch>(\d+)</g)].map((m) => m[1]).join('+')}${/<Spanner type="Tie">\s*<Tie>/.test(el) ? '~' : ''}`];
        })
        .join(' ');
    });
  };
  /** A point in a measure (from 0) of the first staff, by the mode's own frame: the pointer goes over the page until it is there */
  async function measure(page: Page, number: number, from = 0.5): Promise<{ x: number; y: number }> {
    const place = await page.evaluate(
      async ([n]) => (await (window as unknown as { leveLiveBars(): Promise<{ number: number; left: number; right: number; y: number }[]> }).leveLiveBars()).find((b) => b.number === n)!,
      [number],
    );
    return { x: place.left + (place.right - place.left) * from, y: place.y };
  }
  async function click(page: Page, number: number): Promise<void> {
    const { x, y } = await measure(page, number);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
  }
  const without = (mscx: string): string => mscx.replace(/<eid>[^<]*<\/eid>|<BarLine>\s*<\/BarLine>/g, '').replace(/\s+/g, ' ');

  const RIGHT: string[] = ['4:64 4:64 4:65 4:67', '4:67 8:65 8:64 4:62 4:60', '4.:60 8:62 2:64', '8t:67 8t:69 8t:71 4:72 2:67', '16:72 16:71 16:69 16:67 4:65 4:r 4:64', '2.:62 4:67~', '4:67 4:65 2:64', '1:60+64+67'];
  const LEFT: string[] = ['2:48 2:52', '2:43 2:55', '1:48', '2:53 2:48', '4:45 4:52 2:50', '1:43', '2:55 2:48', '1:36+48'];
  /** What is written above, as it is played */
  const notesOf = (bars: string[], first = 0): Note[] => {
    const out: Note[] = [];
    const tied = new Map<number, Note>();
    let at = first;
    for (const one of bars.flatMap((b) => b.split(' '))) {
      const [, base, dot, three, what, tie] = /^(\d+)(\.?)(t?):([\d+r]+)(~?)$/.exec(one)!;
      const ticks = ((1920 / Number(base)) * (dot ? 1.5 : 1) * (three ? 2 : 3)) / 3;
      for (const pitch of what === 'r' ? [] : what.split('+').map(Number)) {
        const held = tied.get(pitch);
        if (held) held[2] += ticks;
        else out.push([pitch, at, ticks]);
        if (tie) tied.set(pitch, held ?? out[out.length - 1]);
        else tied.delete(pitch);
      }
      at += ticks;
    }
    return out;
  };

  test('eight measures in the two staves of a piano: the keys seen at once, the figures at each barline, one Undo, Redo, and the same after saving', async () => {
    const { page, errors, panel } = await start(scoreOf());
    // The permission is asked now, and only now; the browser lets the page have MIDI with the headers it is served with
    await expect.poll(() => keyboard.asked(page)).toBe(1);
    await expect(panel).toContainText('Teclado: Piano de teste');
    await expect(panel.getByRole('status')).toContainText('Clique num compasso');
    const before = await mscxOf(page);
    await click(page, 1);
    await expect(panel).toContainText('Prepare-se');
    const playing = keyboard.play(page, [...notesOf(RIGHT), ...notesOf(LEFT)]);
    await expect(panel).toContainText('Compasso 1');
    // The first key is on the page before its measure ends
    await expect(page.locator('.live-bar .live-head').first()).toBeAttached();
    await expect(panel).toContainText('Compasso 4', { timeout: 15_000 });
    // The first measures are written already
    expect(Number(await page.locator('.live-layer').getAttribute('data-written'))).toBeGreaterThanOrEqual(2);
    await playing;
    await page.keyboard.press('Space');
    await expect(panel.getByRole('status')).toContainText('8 compassos escritos');
    const after = await mscxOf(page);
    expect(music(after, 1)).toEqual(RIGHT);
    expect(music(after, 2)).toEqual(LEFT);
    await expect(page.locator('.live-bar')).toHaveCount(0);

    await page.keyboard.press('Control+z');
    await expect.poll(async () => without(await mscxOf(page)) === without(before)).toBe(true);
    await page.keyboard.press('Control+Shift+z');
    await expect.poll(async () => without(await mscxOf(page)) === without(after)).toBe(true);

    // Saved, and opened again
    const saved = await page.evaluate(async () => (await (window as unknown as { leveDump(): Promise<{ mscz: string }> }).leveDump()).mscz);
    await open(page, Buffer.from(saved, 'base64'), 'salva.mscz');
    // (another score shown: the mode is off)
    await expect(panel).toHaveCount(0);
    const again = await mscxOf(page);
    expect(music(again, 1)).toEqual(RIGHT);
    expect(music(again, 2)).toEqual(LEFT);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('at the end of the score it gets measures, and only the ones played stay', async () => {
    const { page, errors, panel } = await start(scoreOf({ measures: 2, staves: 1, meter: [3, 4] }), { permission: 'granted' });
    await click(page, 2);
    const bars = ['4:60 4:62 4:64', '2.:65', '4:67 2:64'];
    await keyboard.play(page, notesOf(bars));
    await page.keyboard.press('Escape');
    await expect(panel.getByRole('status')).toContainText('3 compassos escritos');
    expect(music(await mscxOf(page))).toEqual(['m:r', ...bars]);
    // Start goes on from where it stopped
    await expect(panel.getByRole('button', { name: /^Começar no compasso [45]$/ })).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => music(await mscxOf(page))).toEqual(['m:r', 'm:r']);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('what was there: said before, replaced only in the staff played, and a stop in the middle leaves the rest', async () => {
    const there = { 1: quarter('C', 5) + quarter('D', 5) + quarter('E', 5) + quarter('F', 5) };
    const { page, errors, panel } = await start(scoreOf({ measures: 3, there }), { permission: 'granted' });
    const { x, y } = await measure(page, 1);
    await page.mouse.move(x, y);
    await expect(panel.getByRole('status')).toContainText('já tem notas');
    // Only the left hand: the right hand's notes stay
    await page.mouse.click(x, y);
    await keyboard.play(page, notesOf(['2:48 2:43']));
    await page.waitForTimeout(150);
    await panel.getByRole('button', { name: 'Parar' }).click();
    await expect(panel.getByRole('status')).toContainText('1 compasso escrito');
    let now = await mscxOf(page);
    expect(music(now, 1)[0]).toBe('4:72 4:74 4:76 4:77');
    expect(music(now, 2)[0]).toBe('2:48 2:43');
    // The right hand, stopped in the third beat
    await panel.getByRole('button', { name: /Começar no compasso/ }).focus();
    await click(page, 1);
    await keyboard.play(page, notesOf(['4:60 4:62']));
    await page.mouse.click(x, y);
    await expect(panel.getByRole('status')).toContainText('escrito');
    now = await mscxOf(page);
    expect(music(now, 1)[0]).toBe('4:60 4:62 4:76 4:77');
    expect(music(now, 2)[0]).toBe('2:48 2:43');
    expect(errors).toEqual([]);
    await page.context().close();
  });

  for (const quiet of [false, true]) {
    test(`the keyboard unplugged in the middle: it stops, keeps what was played and says so${quiet ? ' (a browser that tells nobody)' : ''}`, async () => {
      const { page, errors, panel } = await start(scoreOf({ staves: 1 }), { permission: 'granted' });
      await click(page, 1);
      await keyboard.play(page, notesOf(['4:60 4:62 4:64 4:65', '4:67 4:67']));
      await keyboard.unplug(page, quiet);
      await expect(panel.getByRole('status')).toContainText('O teclado foi desligado. 2 compassos escritos');
      expect(music(await mscxOf(page)).slice(0, 2)).toEqual(['4:60 4:62 4:64 4:65', quiet ? expect.stringMatching(/^4:67 4:67 / ) as unknown as string : '4:67 4:67 2:r']);
      await expect(panel.getByRole('button', { name: 'Procurar o teclado' })).toBeVisible();
      await keyboard.plug(page);
      await expect(panel).toContainText('Teclado: Piano de teste');
      expect(errors).toEqual([]);
      await page.context().close();
    });
  }

  test('another tab in the middle: it stops, and what was played stays', async () => {
    const { page, panel } = await start(scoreOf({ staves: 1 }), { permission: 'granted' });
    await click(page, 1);
    await keyboard.play(page, notesOf(['4:60 4:62 2:64']));
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(panel.getByRole('status')).toContainText('Parou porque você saiu desta aba. 1 compasso escrito');
    expect(music(await mscxOf(page))[0]).toBe('4:60 4:62 2:64');
    await page.context().close();
  });

  test('a B flat part, by the note written, in 6/8, with a delay of the keyboard taken off', async () => {
    const transpose = '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>';
    const { page, errors, panel } = await start(scoreOf({ staves: 1, meter: [6, 8], fifths: 2, transpose }), { permission: 'granted' });
    await panel.getByRole('button', { name: 'Mais opções' }).click();
    const delay = panel.getByRole('spinbutton', { name: 'As notas saem atrasadas em' });
    await delay.fill('120');
    await delay.press('Tab');
    await click(page, 1);
    // D, F sharp, A written: C, E, G heard
    const bars = ['8:62 8:66 8:69 4.:74', '4:73 8:71 4.:69'];
    await keyboard.play(page, notesOf(bars), 120);
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('status')).toContainText('2 compassos escritos');
    const sounding = (await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}') as { midiUseWrittenPitch?: boolean })).midiUseWrittenPitch ?? true;
    const semis = sounding ? -2 : 0;
    expect(music(await mscxOf(page)).slice(0, 2)).toEqual(bars.map((b) => b.replace(/:(\d+)/g, (_, p: string) => `:${Number(p) + semis}`)));
    // Kept on this device
    await page.reload();
    expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('leve-live')!) as { delay: number }).delay)).toBe(120);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the three ways never take the place of a duration, in any language, and the score is as tall as without the third', async () => {
    test.setTimeout(240_000);
    const LOCALES = ['pt-BR', 'en-US', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN'];
    for (const [width, height, touch] of [[1600, 1000, false], [1280, 800, false], [1180, 820, true], [1024, 768, false], [1024, 768, true], [820, 1180, true]] as const) {
      for (const locale of width === 1024 || width === 1280 ? LOCALES : ['pt-BR', 'de-DE']) {
        const said = `${width}x${height} ${touch ? 'touch ' : ''}${locale}`;
        const { page, errors } = await start(scoreOf(), { on: false, permission: 'granted', options: { viewport: { width, height }, hasTouch: touch, locale } });
        const tall = (): Promise<number> => page.locator('#score').evaluate((el) => Math.round(el.getBoundingClientRect().height));
        const pushed = (): Promise<string[]> =>
          page.locator('#notes').evaluate((el) => {
            const box = el.getBoundingClientRect();
            return [...el.querySelectorAll<HTMLElement>('button')].filter((b) => b.getBoundingClientRect().right > box.right + 1).map((b) => b.dataset.note ?? '');
          });
        const read = await tall();
        const third = page.locator('#live-mode');
        const pencil = page.locator('#write');
        // (it asks for a mouse: on a tablet there are two, as without it)
        if (touch) {
          await expect(pencil, said).toBeHidden();
          await expect(third, said).toBeHidden();
          await expect(page.locator('#draw-mode [data-write="draw"]'), said).toBeVisible();
          await page.context().close();
          continue;
        }
        const over = await pushed();
        if (await pencil.isVisible()) {
          await expect(third, said).toBeHidden();
          await pencil.click();
        } else expect(over, said).toEqual([]);
        await expect(third, said).toBeVisible();
        const names = await page.locator('#draw-mode').evaluate((el) => [el.getBoundingClientRect().right - innerWidth, ...[...el.querySelectorAll<HTMLElement>('button')].map((b) => b.scrollWidth - b.clientWidth)]);
        expect(Math.max(...names), said).toBeLessThanOrEqual(0);
        await third.click();
        await expect(page.locator('.live-panel'), said).toBeVisible();
        await expect(page.locator('#draw-mode'), said)[(await pencil.isVisible()) ? 'toBeHidden' : 'toBeVisible']();
        await expect(third, said).toHaveAttribute('aria-pressed', 'true');
        expect(await pushed(), said).toEqual(over);
        await expect.poll(tall, said).toBe(read);
        expect(errors, said).toEqual([]);
        await page.context().close();
      }
    }
  });

  test('chosen right after a key that begins note input, it stays on', async () => {
    const { page, errors, panel } = await start(scoreOf(), { permission: 'granted' });
    const { x, y } = await measure(page, 1);
    await page.locator('#live-mode').click();
    await expect(panel).toHaveCount(0);
    await page.mouse.click(x, y);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('#notes [data-note="note-input-by-note-name"]')!.click();
      document.querySelector<HTMLElement>('#live-mode')!.click();
    });
    await expect(panel).toBeVisible();
    await expect(page.locator('.input-cursor')).toBeHidden();
    await page.waitForTimeout(600);
    await expect(panel).toBeVisible();
    // And note input begun with it on is to click the notes in
    await page.locator('#notes [data-note="note-input-by-note-name"]').click();
    await expect(panel).toHaveCount(0);
    await expect(page.locator('.input-cursor')).toBeVisible();
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('without a keyboard, without permission, and where it is not offered', async () => {
    let { page, panel } = await start(scoreOf(), { plugged: false });
    await expect(panel.getByRole('status')).toContainText('Nenhum teclado encontrado. Ligue um teclado MIDI pelo cabo USB.');
    await click(page, 1);
    await expect(panel.getByRole('button', { name: 'Parar' })).toBeHidden();
    // The keyboard's own lowest key of the right hand
    await keyboard.plug(page);
    await expect(panel.getByRole('status')).toContainText('Clique num compasso');
    await panel.getByRole('button', { name: 'Mais opções' }).click();
    await panel.getByRole('button', { name: 'Escolher apertando uma tecla' }).click();
    await keyboard.send(page, [0x90, 55, 80]);
    await expect(panel.getByRole('combobox', { name: 'As mãos se dividem em' })).toHaveValue('55');
    // Esc leaves the mode, and a click on the score is what it always was
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tocar e escrever' })).toHaveAttribute('aria-pressed', 'false');
    await page.context().close();

    ({ page, panel } = await start(scoreOf(), { permission: 'denied' }));
    await expect(panel.getByRole('status')).toContainText('não está deixando este site usar aparelhos MIDI');
    await page.context().close();

    // On a phone, and in a browser with no MIDI, the switch has no such button
    ({ page, panel } = await start(scoreOf(), { on: false, options: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }));
    await expect(page.locator('#live-mode')).toBeHidden();
    await page.context().close();
    const context = await browser.newContext({ locale: 'pt-BR' });
    await context.addInitScript(() => {
      delete (Navigator.prototype as unknown as Record<string, unknown>).requestMIDIAccess;
    });
    page = await context.newPage();
    await page.goto(url);
    await open(page, scoreOf());
    await expect(page.locator('#live-mode')).toBeHidden();
    await context.close();
  });

  test('left while it waits, counts or is played, by Home, the news, another score or its tab: it stops, what was played is in its own score, and Home has the whole screen', async () => {
    test.setTimeout(240_000);
    const played = ['4:60 4:62 4:64 4:65', '4:67 4:67 2:r'];
    const ways: Record<string, (page: Page) => Promise<unknown>> = {
      Home: (page) => page.locator('#logo').click(),
      news: (page) => page.locator('#catalog').click(),
      open: (page) => page.locator('#file').setInputFiles({ name: 'outra.musicxml', mimeType: 'application/octet-stream', buffer: scoreOf({ measures: 3, staves: 1 }) }),
      tab: (page) => page.getByRole('tab', { name: /primeira/ }).click(),
    };
    for (const [way, go] of Object.entries(ways)) {
      for (const when of ['waits', 'counts', 'plays'] as const) {
        const said = `${way}, while it ${when}`;
        const { page, errors, panel } = await start(scoreOf({ measures: 3, staves: 1 }), { on: false, permission: 'granted', options: { viewport: { width: 1280, height: 800 } } });
        if (way === 'tab') {
          await open(page, scoreOf({ measures: 2, staves: 1 }), 'primeira.musicxml');
          await open(page, scoreOf({ measures: 3, staves: 1 }), 'segunda.musicxml');
        }
        await page.getByRole('button', { name: 'Tocar e escrever' }).click();
        await expect(panel, said).toBeVisible();
        if (when !== 'waits') await click(page, 1);
        if (when === 'counts') await expect(panel).toContainText('Prepare-se');
        if (when === 'plays') await keyboard.play(page, notesOf(played));
        await go(page);
        await expect(panel, said).toHaveCount(0);
        await expect(page.locator('.app'), said).not.toHaveAttribute('data-live', /.*/);
        await expect(page.locator('#live-mode'), said).toHaveAttribute('aria-pressed', 'false');
        if (way === 'Home' || way === 'news') {
          await expect(page.locator(way === 'news' ? '[data-home="news"]' : '#home'), said).toBeVisible();
          await expect(page.locator('#draw-mode'), said).toBeHidden();
          expect(await page.locator('#home').evaluate((el) => [Math.round(el.getBoundingClientRect().right), document.querySelector('.live-layer')]), said).toEqual([1280, null]);
          await page.locator('[data-area-go="score"]').filter({ visible: true }).first().click();
        } else {
          // The other score has nothing of it
          await expect.poll(async () => music(await mscxOf(page)), said).toEqual(Array.from({ length: way === 'open' ? 3 : 2 }, () => 'm:r'));
          await page.getByRole('tab', { name: way === 'open' ? /estudo/ : /segunda/ }).click();
        }
        await expect(page.locator('.app')).toHaveAttribute('data-area', 'score');
        await expect.poll(async () => music(await mscxOf(page)), said).toEqual(when === 'plays' ? [...played, 'm:r'] : ['m:r', 'm:r', 'm:r']);
        if (when === 'plays') {
          await page.keyboard.press('Control+z');
          await expect.poll(async () => music(await mscxOf(page)), said).toEqual(['m:r', 'm:r', 'm:r']);
        }
        expect(errors, said).toEqual([]);
        await page.context().close();
      }
    }
  });

  test('found in "What do you want to do?" by what it does, and turned on from there; Draw and it turn each other off', async () => {
    const { page, errors, panel } = await start(scoreOf(), { on: false, permission: 'granted' });
    await page.locator('#ask-open').click();
    await expect(page.locator('.ask-foot')).toContainText('IA', { timeout: 60_000 });
    await page.locator('#ask-text').fill('quero tocar no teclado e as notas aparecerem sozinhas com a duração');
    await page.locator('#want-dlg').getByText('Tocar e escrever', { exact: true }).first().click();
    await expect(page.locator('#want-dlg .ask-name')).toHaveText('Tocar e escrever');
    await expect(page.locator('.ask-path li')).toHaveText(['Barra de notas', 'Tocar e escrever']);
    // (in a window where the three do not fit, the pencil that holds them is told from the one at the start of the bar)
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.locator('#ask-text').fill('tocar e escrever');
    await expect(page.locator('.ask-path li')).toHaveText(['Barra de notas', 'Lápis (no fim da barra)', 'Tocar e escrever']);
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.locator('#ask-text').fill('Tocar e escrever');
    await expect(page.locator('.ask-path li')).toHaveText(['Barra de notas', 'Tocar e escrever']);
    await page.getByRole('button', { name: 'Usar agora' }).click();
    await expect(panel).toBeVisible();
    await page.getByRole('button', { name: /^Desenhar/ }).click();
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', { name: 'Tocar e escrever' }).click();
    await expect(panel).toBeVisible();
    await expect(page.getByRole('button', { name: /^Desenhar/ })).toHaveAttribute('aria-pressed', 'false');
    // The app's messages stay over the panel
    await expect.poll(async () => parseFloat(await page.evaluate(() => document.documentElement.style.getPropertyValue('--dock')))).toBeGreaterThan((await panel.boundingBox())!.height - 2);
    // From the menu too
    await page.getByRole('menuitem', { name: 'Adicionar' }).click();
    await page.getByRole('menuitem', { name: /^Notas/ }).click();
    await page.getByRole('menuitemcheckbox', { name: /^Tocar e escrever/ }).click();
    await expect(panel).toHaveCount(0);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('the headers it is served with let the page have MIDI', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(url);
    expect(await page.evaluate(() => (document as unknown as { featurePolicy: { allowsFeature(f: string): boolean } }).featurePolicy.allowsFeature('midi'))).toBe(true);
    await context.close();
  });

  test('a test site (teste.…): a band that says so and closes, no Google Analytics, no notice of a new address, and Convert file says it does not work there', async () => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    const page = await context.newPage();
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).hostname));
    const there = url.replace(/\/\/[^:/]+/, '//teste.localhost');
    await page.goto(there);
    const band = page.getByRole('region', { name: 'Esta é uma versão de teste.' });
    await expect(band).toContainText('salve o arquivo');
    await expect(page.locator('#convert-band')).toBeHidden();
    await expect(page.locator('#consent, .mv')).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Arquivo' }).click();
    await page.getByRole('menuitem', { name: /^Convert/ }).click();
    await expect(page.locator('#toast')).toContainText('não funciona nesta versão de teste');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await band.getByRole('button', { name: 'Fechar' }).click();
    await page.reload();
    await expect(page.locator('#new-score')).toBeVisible();
    await expect(band).toHaveCount(0);
    expect(asked.filter((host) => host && host !== 'teste.localhost')).toEqual([]);
    // Anywhere else there is no band
    await page.goto(url);
    await expect(page.locator('#new-score')).toBeVisible();
    await expect(page.locator('.ts')).toHaveCount(0);
    await context.close();
  });
});
