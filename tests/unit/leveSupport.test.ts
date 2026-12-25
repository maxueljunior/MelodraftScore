// Items L39 and L39b of docs/LEVE.md: the support in the app, by Pix in Portuguese (Brazil) and on Ko-fi in the other six
// languages. The code, its QR and the address are the site's own (landing/src/support.ts), and the texts say only what is true; what is kept is what the cookie page says. The page and the slip are in
// tests/e2e/leveSupport.spec.ts.
import { readFileSync } from 'node:fs';
import jsqr from 'jsqr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KOFI_URL, PIX_CODE, PIX_KEY, PIX_QR, SUPPORT, type SupportText } from '../../landing/src/support';
import { CODES, type Lang } from '../../leve/src/languages';

const store = new Map<string, string>();
const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
vi.stubGlobal('localStorage', storage);
beforeEach(() => {
  store.clear();
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', storage);
});
const support = () => import('../../leve/src/support');
/** The support's words of i18n.ts with the app in `lang` */
const KEYS = ['supportLink', 'supportTitle', 'supportStrip', 'supportStripText', 'supportStripGo', 'supportStripHide', 'supportThanks', 'supportAsk', 'supportGo'] as const;
async function wordsIn(lang: Lang): Promise<Record<(typeof KEYS)[number], string>> {
  vi.resetModules();
  vi.stubGlobal('navigator', { languages: [CODES[lang][1]], language: CODES[lang][1] });
  const { localeReady, t } = await import('../../leve/src/i18n');
  await localeReady;
  return Object.fromEntries(KEYS.map((key) => [key, t(key)])) as Record<(typeof KEYS)[number], string>;
}
const LANGS = Object.keys(CODES) as Lang[];
const siteOf = (lang: Lang): SupportText => SUPPORT[CODES[lang][1].toLowerCase() as keyof typeof SUPPORT];

/** The checksum a Pix code ends with: CRC-16/CCITT-FALSE of all that comes before it. */
function checksum(code: string): string {
  let crc = 0xffff;
  for (const char of code.slice(0, -4)) {
    crc ^= char.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
/** What a phone reads in the path, drawn 4 pixels a module with 4 modules of white around it. */
function readQr(path: string): string | undefined {
  const side = (PIX_QR.size + 8) * 4;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  let [x, y] = [0, 0];
  for (const [, command, a, , b] of path.matchAll(/([Mmh])(-?[\d.]+)( (-?[\d.]+))?/g)) {
    if (command === 'M') [x, y] = [Number(a), Math.floor(Number(b))];
    else if (command === 'm') x += Number(a);
    else {
      for (let py = (y + 4) * 4; py < (y + 5) * 4; py += 1) for (let px = (x + 4) * 4; px < (x + 4 + Number(a)) * 4; px += 1) pixels.fill(0, (py * side + px) * 4, (py * side + px) * 4 + 3);
      x += Number(a);
    }
  }
  return jsqr(pixels, side, side)?.data;
}

describe('the Pix', () => {
  it('is the code the owner paid with, whole, and its QR reads as it', () => {
    expect(PIX_CODE).toBe('00020126430014br.gov.bcb.pix0121contato@melodraft.com5204000053039865802BR5913Maxuel Junior6006BRASIL62070503***63044DE4');
    expect(checksum(PIX_CODE)).toBe(PIX_CODE.slice(-4));
    expect(PIX_CODE).toContain(PIX_KEY);
    expect(readQr(PIX_QR.path)).toBe(PIX_CODE);
  });

  it('is written once, in the file the site and the app both read', () => {
    expect(readFileSync('leve/src/supportPage.ts', 'utf8')).toContain("from '../../landing/src/support'");
    for (const file of ['support', 'supportPage', 'supportAsk', 'i18n', ...['es', 'fr', 'de', 'ja', 'zh'].map((l) => `locales/${l}`)]) expect(readFileSync(`leve/src/${file}.ts`, 'utf8'), file).not.toMatch(/br\.gov\.bcb|contato@|ko-fi\.com/);
  });
});

describe('the words', () => {
  it('are the same on the site and in the app, in the seven languages', async () => {
    for (const lang of LANGS) {
      const words = await wordsIn(lang);
      const site = siteOf(lang);
      expect([words.supportLink, words.supportTitle, words.supportStrip], lang).toEqual([site.link, site.spine, site.heading]);
    }
  });

  it('name the Pix only in Portuguese and Ko-fi only in the others, never the two together', async () => {
    for (const lang of LANGS) {
      const words = await wordsIn(lang);
      const [own, other] = lang === 'pt' ? [/\bPix\b/, /ko-fi/i] : [/\bKo-fi\b/, /pix/i];
      expect(words.supportStripText, lang).toMatch(own);
      expect(words.supportAsk, lang).toMatch(own);
      const site = siteOf(lang);
      expect([!!site.pix, !!site.kofi], lang).toEqual([lang === 'pt', lang !== 'pt']);
      expect([...Object.values(words), JSON.stringify(site)].join('\n'), lang).not.toMatch(other);
    }
    expect(KOFI_URL).toBe('https://ko-fi.com/melodraft');
  });

  it('promise nothing for ever, thank nobody for paying, and in Portuguese are the ones approved', async () => {
    const never = /\b(nunca|jamás|jamais|never|forever|niemals?|nie|immer)\b|para sempre|para siempre|pour toujours|für immer|永遠|ずっと|決して|永远|绝不|obrigad[oa]|gracias|merci|thank|danke|ありがとう|谢谢|感谢|MuseScore/i;
    for (const lang of LANGS) for (const text of [...Object.values(await wordsIn(lang)), ...JSON.stringify(siteOf(lang)).split('"')]) expect(text, lang).not.toMatch(never);
    expect(await wordsIn('pt')).toEqual({
      supportLink: 'Apoiar',
      supportTitle: 'Apoie o Melodraft',
      supportStrip: 'Ajude a manter o Melodraft grátis',
      supportStripText: 'Uma pessoa só faz o app e paga o servidor do conversor. Um Pix de qualquer valor ajuda.',
      supportStripGo: 'Como apoiar',
      supportStripHide: 'Fechar este aviso',
      supportThanks: 'Que bom que deu certo!',
      supportAsk: 'O conversor é grátis para você, mas o servidor dele custa dinheiro todo mês. Se poupou o seu tempo, um Pix ajuda a mantê-lo assim.',
      supportGo: 'Apoiar com Pix',
    });
  });

  it('never break Ko-fi at its hyphen', async () => {
    const { whole } = await support();
    expect(whole('Ab 3 US-Dollar auf Ko-fi')).toBe('Ab 3 <span class="nw">US-Dollar</span> auf <span class="nw">Ko-fi</span>');
  });
});

describe('what the browser keeps', () => {
  it('is that the strip was closed, and the day of a "Not now"', async () => {
    const { closeStrip, notNow, stripClosed } = await support();
    expect(stripClosed()).toBe(false);
    expect(store.size).toBe(0);
    closeStrip();
    notNow(new Date(2026, 11, 24, 23, 59));
    expect(stripClosed()).toBe(true);
    expect([...store]).toEqual([['leve.support', '{"strip":1,"notNow":"2026-12-24"}']]);
  });

  it('puts the ask off for 90 days', async () => {
    const { notNow, putOff } = await support();
    expect(putOff()).toBe(false);
    notNow(new Date(2026, 11, 24, 12));
    const after = (days: number, hour = 12) => putOff(new Date(2026, 11, 24 + days, hour));
    expect([0, 1, 89, 90].map((days) => after(days))).toEqual([true, true, true, true]);
    // (the day alone is kept: the 90th is still quiet, whatever the hour)
    expect([after(90, 23), after(91, 0), after(400)]).toEqual([true, false, false]);
  });

  it('holds for the visit in a browser that keeps nothing, and a broken text is as none', async () => {
    store.set('leve.support', '{');
    const broken = await support();
    expect([broken.stripClosed(), broken.putOff()]).toEqual([false, false]);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } });
    vi.resetModules();
    const { closeStrip, notNow, putOff, stripClosed } = await support();
    closeStrip();
    notNow();
    expect([stripClosed(), putOff()]).toEqual([true, true]);
  });
});
