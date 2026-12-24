// @vitest-environment jsdom
// Item L37 of docs/LEVE.md: what a file picker offers on each device (leve/src/fileAccept.ts), and a score file known by
// its content when its name does not say it (leve/src/scoreContent.ts).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { nameForSuffix, suffixOfContent } from '../../leve/src/scoreContent';

const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const CROS = 'Mozilla/5.0 (X11; CrOS aarch64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';

type Device = [string, { userAgent: string; platform: string; maxTouchPoints: number; userAgentData?: { platform: string } }];
const ANDROID: Device[] = [
  ['an Android phone', { userAgent: PHONE, platform: 'Linux armv81', maxTouchPoints: 5, userAgentData: { platform: 'Android' } }],
  ['Firefox on Android', { userAgent: 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0', platform: 'Linux aarch64', maxTouchPoints: 5 }],
  ['an Android known only by userAgentData', { userAgent: LINUX, platform: 'Linux x86_64', maxTouchPoints: 5, userAgentData: { platform: 'Android' } }],
  ['an Android tablet asking for the desktop site', { userAgent: LINUX, platform: 'Linux armv81', maxTouchPoints: 5, userAgentData: { platform: 'Linux' } }],
];
const COMPUTERS: Device[] = [
  ['Windows', { userAgent: WINDOWS, platform: 'Win32', maxTouchPoints: 10, userAgentData: { platform: 'Windows' } }],
  ['Linux', { userAgent: LINUX, platform: 'Linux x86_64', maxTouchPoints: 10, userAgentData: { platform: 'Linux' } }],
  ['a Chromebook', { userAgent: CROS, platform: 'Linux aarch64', maxTouchPoints: 10, userAgentData: { platform: 'Chrome OS' } }],
  ['a Mac', { userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 }],
];
const IOS: Device[] = [
  ['an iPhone', { userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 }],
  ['an iPad', { userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 }],
];

async function on([, device]: Device) {
  vi.stubGlobal('navigator', device);
  vi.resetModules();
  return import('../../leve/src/fileAccept');
}
const input = () => Object.assign(document.createElement('input'), { type: 'file', accept: '.old' });
const TYPES = [{ description: 'MusicXML', accept: { 'application/octet-stream': ['.mxl'] } }];
afterEach(() => vi.unstubAllGlobals());

describe('what a file picker offers', () => {
  it.each(ANDROID)('%s: every file, in every picker', async (...device) => {
    const { openFilter, setAccept } = await on(device);
    for (const known of [false, true]) {
      const el = input();
      setAccept(el, ['mxl', 'pdf'], known);
      expect(el.hasAttribute('accept')).toBe(false);
    }
    // (excludeAcceptAllOption without types is an error in Chrome)
    expect(openFilter(TYPES)).toEqual({});
  });

  it.each(COMPUTERS)('%s: the filter, as before', async (...device) => {
    const { openFilter, savedType, setAccept } = await on(device);
    const el = input();
    setAccept(el, ['mxl', 'text/xml']);
    expect(el.accept).toBe('.mxl,text/xml');
    expect(openFilter(TYPES)).toEqual({ types: TYPES, excludeAcceptAllOption: true });
    expect(savedType('application/xml', 'a.mei')).toBe('application/xml');
  });

  it.each(IOS)('%s: every file, but for the types it knows', async (...device) => {
    const { setAccept } = await on(device);
    const [any, known] = [input(), input()];
    setAccept(any, ['mscz']);
    setAccept(known, ['pdf'], true);
    expect(any.hasAttribute('accept')).toBe(false);
    expect(known.accept).toBe('.pdf');
  });

  it('on Android a file is saved with a type that does not put another suffix after its name', async () => {
    const { savedType } = await on(ANDROID[0]);
    expect(savedType('application/xml', 'a.mei')).toBe('application/octet-stream');
    expect(savedType('application/xml', '.mss')).toBe('application/octet-stream');
    expect(savedType('application/json', 'a.mnx')).toBe('application/octet-stream');
    expect(savedType('text/plain', 'a.brf')).toBe('application/octet-stream');
    // Its own suffix, or a type Android does not know: as it is
    expect(savedType('application/xml', 'a.XML')).toBe('application/xml');
    expect(savedType('application/vnd.recordare.musicxml', 'a.mxl')).toBe('application/vnd.recordare.musicxml');
    expect(savedType('application/vnd.recordare.musicxml+xml', 'a.musicxml')).toBe('application/vnd.recordare.musicxml+xml');
    expect(savedType('audio/midi', 'a.mid')).toBe('audio/midi');
  });
});

describe('a score known by its content', () => {
  const file = (path: string) => new Uint8Array(readFileSync(`tests/fixtures/${path}`));
  it.each([
    ['open-formats/testHello.mxl', 'mxl'],
    ['search-fixture.mscz', 'mscz'],
    ['search-fixture.musicxml', 'musicxml'],
    ['open-formats/base_folder.mscx', 'mscx'],
    ['open-formats/human_tempo.mid', 'mid'],
    ['open-formats/score-03.mei', 'mei'],
    ['open-formats/ghost-note.gp', 'gp'],
    ['open-formats/accent.gpx', 'gpx'],
    ['open-formats/heavy-accent.gp5', 'gp5'],
    ['open-formats/copyright.gp3', 'gp3'],
    ['open-formats/tupletSimple.mnx', 'mnx'],
  ])('%s', (path, suffix) => expect(suffixOfContent(file(path))).toBe(suffix));

  it('MusicXML in UTF-16, and with a comment before its root', () => {
    const xml = '\uFEFF<?xml version="1.0" encoding="UTF-16"?><score-partwise version="4.0"/>';
    expect(suffixOfContent(new Uint8Array(Buffer.from(xml, 'utf16le')))).toBe('musicxml');
    expect(suffixOfContent(strToU8('<?xml version="1.0"?>\n<!-- <mei> -->\n<!DOCTYPE score-timewise PUBLIC "a" "b">\n<score-timewise/>'))).toBe('musicxml');
  });

  it('the file of the old address, and what is not a score', () => {
    expect(suffixOfContent(zipSync({ 'melodraft.json': strToU8('{}') }))).toBe('melodraft');
    expect(suffixOfContent(zipSync({ 'photo.jpg': strToU8('x') }))).toBeNull();
    expect(suffixOfContent(zipSync({ 'META-INF/container.xml': strToU8('<container/>'), 'book.opf': strToU8('x') }))).toBeNull();
    for (const text of ['', 'PK', 'hello', '%PDF-1.7', '<html><body/></html>', '{"a":1}']) expect(suffixOfContent(strToU8(text))).toBeNull();
  });

  it('the name it opens with', () => {
    expect(nameForSuffix('partitura.mxl.zip', 'mxl')).toBe('partitura.mxl');
    expect(nameForSuffix('partitura.zip', 'mxl')).toBe('partitura.mxl');
    expect(nameForSuffix('partitura', 'mxl')).toBe('partitura.mxl');
    expect(nameForSuffix('Op. 5', 'musicxml')).toBe('Op. 5.musicxml');
    expect(nameForSuffix('hino.mei.xml', 'mei')).toBe('hino.mei');
    expect(nameForSuffix('a.mxl', 'mxl')).toBe('a.mxl');
  });
});
