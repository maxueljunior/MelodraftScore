// Item L39 of docs/LEVE.md: the support by Pix in the app. The code and its QR are the site's own (landing/src/support.ts),
// and the texts say only what is true; what is kept is what the cookie page says. The page and the slip are in
// tests/e2e/leveSupport.spec.ts.
import { readFileSync } from 'node:fs';
import jsqr from 'jsqr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PIX_CODE, PIX_KEY, PIX_QR, SUPPORT } from '../../landing/src/support';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
beforeEach(() => {
  store.clear();
  vi.resetModules();
});
const support = () => import('../../leve/src/support');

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
    for (const file of ['support', 'supportPage', 'supportAsk']) expect(readFileSync(`leve/src/${file}.ts`, 'utf8')).not.toMatch(/br\.gov\.bcb|@/);
  });
});

describe('the words', () => {
  it('are the same on the site and in the app, and promise nothing for ever, nor say that someone paid', async () => {
    const { SUPPORT_HOME } = await support();
    const site = SUPPORT['pt-br']!;
    expect([SUPPORT_HOME.link, SUPPORT_HOME.title, SUPPORT_HOME.strip]).toEqual([site.link, site.spine, site.heading]);
    const texts = [...Object.values(SUPPORT_HOME), ...JSON.stringify(site).split('"'), ...readFileSync('leve/src/supportAsk.ts', 'utf8').split("'")];
    for (const text of texts) expect(text).not.toMatch(/\bnunca\b|para sempre|obrigad[oa]/i);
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
