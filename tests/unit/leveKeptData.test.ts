// Item L16 of docs/LEVE.md: what the old address kept, as one file (leve/src/keptData.ts, keptZip.ts): it comes back as it
// was, what is not right is refused whole, and the settings that arrive never write over the ones here. The scores, the
// copies and the plugins are added in the browser's database: tests/e2e/leveMoving.spec.ts.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { NEW_ADDRESS, OLD_ADDRESS, moveMessage } from '../../leve/src/addresses';
import { NOT_TAKEN, TAKEN, addSettings, beside, gatherSettings, packKept, readKept, type KeptData } from '../../leve/src/keptData';
import { readZip, writeZip } from '../../leve/src/keptZip';
import { MOVING_TEXTS } from '../../leve/src/movingTexts';
import { factory } from '../../leve/src/workspaces';

class Store implements Storage {
  private readonly map: Map<string, string>;
  constructor(start: Record<string, string> = {}) {
    this.map = new Map(Object.entries(start));
  }
  get length() {
    return this.map.size;
  }
  key = (i: number) => [...this.map.keys()][i] ?? null;
  getItem = (key: string) => this.map.get(key) ?? null;
  setItem = (key: string, value: string) => void this.map.set(key, value);
  removeItem = (key: string) => void this.map.delete(key);
  clear = () => this.map.clear();
  all = () => Object.fromEntries(this.map);
}

const validLayout = (narrow: boolean) => factory(narrow).layout;
const bytes = (...values: number[]) => new Uint8Array(values);
const DATA: KeptData = {
  recents: [
    { id: 'a|3|1', name: 'Über: 歌/1.mscz', modified: 1, opened: 9, pages: 2, file: new Blob([bytes(1, 2, 3)]), thumb: new Blob([bytes(7)]) },
    { id: 'b|2|1', name: 'f.mscx', modified: 2, opened: 8, file: new Blob([bytes(4)]), folder: [{ path: 'Pictures/x.png', file: new Blob([bytes(5, 6)]) }] },
  ],
  copies: [{ id: 'c', name: 'c.mscz', saved: 5, bytes: bytes(8, 9).buffer }],
  plugins: [{ path: 'extensions/x_1/manifest.json', blob: new Blob(['{}']) }],
  settings: { 'leve.paletteDrag': 'true', 'leve.plugin.abc': '{"a":1}' },
};
const blobBytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())];
/** The file with its index changed */
async function withIndex(change: (index: Record<string, never>) => unknown): Promise<Uint8Array> {
  const files = readZip(await packKept(DATA));
  const index = JSON.parse(new TextDecoder().decode(files.get('melodraft.json'))) as Record<string, never>;
  const changed = change(index) ?? index;
  return writeZip([...files].map(([name, b]) => ({ name, bytes: name === 'melodraft.json' ? new TextEncoder().encode(JSON.stringify(changed)) : b })));
}

describe('the file', () => {
  it('comes back as it was, and any zip program opens it', async () => {
    const file = await packKept(DATA);
    const back = readKept(file);
    expect(back.recents.map(({ id, name, modified, opened, pages }) => ({ id, name, modified, opened, pages }))).toEqual([
      { id: 'a|3|1', name: 'Über: 歌/1.mscz', modified: 1, opened: 9, pages: 2 },
      { id: 'b|2|1', name: 'f.mscx', modified: 2, opened: 8, pages: undefined },
    ]);
    expect(await blobBytes(back.recents[0].file)).toEqual([1, 2, 3]);
    expect(await blobBytes(back.recents[0].thumb!)).toEqual([7]);
    expect(back.recents[1].folder!.map((f) => f.path)).toEqual(['Pictures/x.png']);
    expect(await blobBytes(back.recents[1].folder![0].file)).toEqual([5, 6]);
    expect(back.copies).toEqual(DATA.copies);
    expect(back.plugins.map((p) => p.path)).toEqual(['extensions/x_1/manifest.json']);
    expect(back.settings).toEqual(DATA.settings);
    const opened = unzipSync(file);
    expect([...opened['scores/1/Über_ 歌_1.mscz']]).toEqual([1, 2, 3]);
  });

  it('takes any name a file may have', async () => {
    const recents = [
      { id: 'a', name: `${'x'.repeat(5)}🎵${'y'.repeat(94)}.mscz`, modified: -5, opened: 1, file: new Blob([bytes(1)]) },
      { id: 'b', name: '1 x.mscx', modified: 0, opened: 1, file: new Blob([bytes(2)]), folder: [{ path: 'x.mscx', file: new Blob([bytes(3)]) }] },
    ];
    const back = readKept(await packKept({ recents, copies: [], plugins: [], settings: {} }));
    expect(back.recents.map(({ name, modified }) => [name, modified])).toEqual(recents.map(({ name, modified }) => [name, modified]));
    expect(await blobBytes(back.recents[1].file)).toEqual([2]);
    expect(await blobBytes(back.recents[1].folder![0].file)).toEqual([3]);
  });

  it('is refused whole when it is cut, changed on the way, or not one', async () => {
    const file = await packKept(DATA);
    expect(() => readKept(file.slice(0, -30))).toThrow();
    const flipped = file.slice();
    flipped[readZip(file).get('scores/1/Über_ 歌_1.mscz')!.byteOffset] ^= 1;
    expect(() => readKept(flipped)).toThrow(/damaged/);
    for (const other of [bytes(), bytes(1, 2, 3), writeZip([{ name: 'a', bytes: bytes(1) }]), new Uint8Array(1000).fill(0x50)]) expect(() => readKept(other)).toThrow();
  });

  it('is refused when a value is not what the app writes', async () => {
    const bad: ((index: any) => unknown)[] = [
      (i) => ({ ...i, format: 'other' }),
      (i) => ({ ...i, version: 2 }),
      (i) => ({ ...i, recents: {} }),
      (i) => ({ ...i, recents: [null] }),
      (i) => ({ ...i, recents: [{ ...i.recents[0], id: 5 }] }),
      (i) => ({ ...i, recents: [{ ...i.recents[0], modified: 'x' }] }),
      (i) => ({ ...i, recents: [{ ...i.recents[0], file: 'nowhere' }] }),
      (i) => ({ ...i, copies: [{ ...i.copies[0], saved: null }] }),
      (i) => ({ ...i, plugins: [{ ...i.plugins[0], path: 'extensions/../../x' }] }),
      (i) => ({ ...i, plugins: [{ ...i.plugins[0], path: 'other/x.qml' }] }),
      (i) => ({ ...i, settings: [] }),
      (i) => ({ ...i, settings: { 'leve.shortcuts': '[]' } }),
      (i) => ({ ...i, settings: { 'leve.paletteDrag': 'perhaps' } }),
      (i) => ({ ...i, settings: { 'leve.prefs.app': '{' } }),
      () => [],
    ];
    for (const change of bad) {
      const file = await withIndex(change);
      expect(() => readKept(file), change.toString()).toThrow();
    }
    // a setting this version does not know, or that is of one address only, is left out
    const file = await withIndex((i: any) => ({ ...i, settings: { 'leve.autosave': '1', other: 'x', __proto__x: '1', 'leve.metricUnit': '1' } }));
    expect(readKept(file).settings).toEqual({ 'leve.metricUnit': '1' });
  });
});

describe('what arrives with an id that is here', () => {
  const content = (entry: { id: string; text: string }) => (entry.text === 'unreadable' ? Promise.reject(new Error('no')) : Promise.resolve(new TextEncoder().encode(entry.text)));
  it('keeps its id when it is the same, and gets one of its own, always the same, when it is other work', async () => {
    const here = [{ id: 'a', text: 'one' }, { id: 'b', text: 'one' }, { id: 'c', text: 'unreadable' }];
    const arriving = [{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }, { id: 'c', text: 'two' }, { id: 'd', text: 'two' }];
    const ready = await beside(here, arriving, content);
    expect(ready.map((e) => e.text)).toEqual(['one', 'two', 'two', 'two']);
    expect(ready[0].id).toBe('a');
    expect(ready[1].id).toMatch(/^b\u0000[0-9a-f]+$/);
    expect(ready[2].id).toMatch(/^c\u0000[0-9a-f]+$/);
    expect(ready[3].id).toBe('d');
    expect(await beside([...here, ready[1]], arriving, content)).toEqual(ready);
  });
});

describe('the settings', () => {
  it('are gathered without what is of one address only', () => {
    expect(gatherSettings(new Store({ 'leve.autosave': '1', 'leve.audio.outputDevice': 'x', 'leve.prefs.app': '{}', 'leve.appearance': 'broken', 'leve.plugin.a': '{}', else: '1' }))).toEqual({ 'leve.prefs.app': '{}', 'leve.plugin.a': '{}' });
  });

  it('never write over the ones here', () => {
    const here = new Store({ 'leve.prefs.app': '{"own":1}', 'leve.metricUnit': '0' });
    expect(addSettings({ 'leve.prefs.app': '{"old":1}', 'leve.metricUnit': '1', 'leve.paletteDrag': 'true' }, here)).toEqual({ added: 1, noRoom: false });
    expect(here.all()).toEqual({ 'leve.prefs.app': '{"own":1}', 'leve.metricUnit': '0', 'leve.paletteDrag': 'true' });
  });

  it('shortcuts: the actions with none here, but not with keys taken here', () => {
    const here = new Store({ 'leve.shortcuts': '{"a":"Ctrl+1","b":"Ctrl+2; Ctrl+3"}' });
    addSettings({ 'leve.shortcuts': '{"a":"Ctrl+9","c":"Ctrl+3","d":"Ctrl+4"}' }, here);
    expect(JSON.parse(here.getItem('leve.shortcuts')!)).toEqual({ a: 'Ctrl+1', b: 'Ctrl+2; Ctrl+3', d: 'Ctrl+4' });
  });

  it('the window goes whole where none is, and beside the ones here as more workspaces', () => {
    const snapshot = (wide: boolean) => ({ layout: validLayout(wide), stores: {} });
    const old = { 'leve.workspaces': JSON.stringify({ current: 'Mine', saved: { Default: snapshot(true), Mine: snapshot(false) } }), 'leve.palettesOpen': '["a"]' };
    const none = new Store();
    addSettings(old, none);
    expect(none.all()).toEqual(old);
    const own = { current: 'Mine', saved: { Mine: snapshot(true) } };
    const here = new Store({ 'leve.workspaces': JSON.stringify(own) });
    addSettings(old, here);
    const joined = JSON.parse(here.getItem('leve.workspaces')!) as { current: string; saved: Record<string, unknown> };
    expect(joined.current).toBe('Mine');
    expect(joined.saved.Mine).toEqual(own.saved.Mine);
    // (Default is the same as Mine here, so it is not added again)
    expect(Object.keys(joined.saved)).toEqual(['Mine', 'Mine 2']);
    expect(here.getItem('leve.palettesOpen')).toBeNull();
    // again: nothing more
    expect(addSettings(old, here).added).toBe(0);
  });

  it('say when the browser has no room', () => {
    const full = new Store();
    full.setItem = () => {
      throw new Error('full');
    };
    expect(addSettings({ 'leve.metricUnit': '1' }, full)).toEqual({ added: 0, noRoom: true });
  });

  it('every one the app keeps is taken, or left behind for a reason', () => {
    const keys = new Set<string>();
    const scan = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) scan(path);
        else if (/\.ts$/.test(entry.name)) for (const m of readFileSync(path, 'utf8').matchAll(/['"`](leve\.[A-Za-z][\w.]*|notavia-(?:playback|mixer|sound-flags-warning))['"`]/g)) keys.add(m[1]);
      }
    };
    scan('leve/src');
    const known = new Set([...Object.keys(TAKEN), ...Object.keys(NOT_TAKEN), 'leve.plugin.']);
    expect([...keys].filter((key) => !known.has(key) && !key.startsWith('leve.plugin.'))).toEqual([]);
    expect([...known].filter((key) => !keys.has(key))).toEqual([]);
  });
});

describe('the messages', () => {
  const other = {} as Window;
  const event = (data: unknown, origin = OLD_ADDRESS, source: unknown = other) => ({ data, origin, source }) as MessageEvent;
  it('count only from the window and the address they should come from', () => {
    expect(moveMessage(event({ melodraft: 'ready' }), other, OLD_ADDRESS)).toEqual({ melodraft: 'ready' });
    expect(moveMessage(event({ melodraft: 'data', bytes: new ArrayBuffer(2) }), other, OLD_ADDRESS)?.melodraft).toBe('data');
    for (const origin of ['https://evil.example', 'http://notavia.pages.dev', 'https://x.notavia.pages.dev', 'https://notavia.pages.dev.evil.example', 'null', '', NEW_ADDRESS]) expect(moveMessage(event({ melodraft: 'ready' }, origin), other, OLD_ADDRESS), origin).toBeNull();
    expect(moveMessage(event({ melodraft: 'ready' }, OLD_ADDRESS, {}), other, OLD_ADDRESS)).toBeNull();
    expect(moveMessage(event({ melodraft: 'ready' }, OLD_ADDRESS, null), null, OLD_ADDRESS)).toBeNull();
    for (const data of [null, 'ready', {}, { melodraft: 'x' }, { melodraft: 'data' }, { melodraft: 'data', bytes: 'x' }]) expect(moveMessage(event(data), other, OLD_ADDRESS)).toBeNull();
  });
});

describe('the app at its two addresses', () => {
  const read = (file: string) => readFileSync(file, 'utf8');
  it('is not for search engines, and keeps the link between its windows', () => {
    const rules = read('leve/public/_headers').replace(/^#.*$/gm, '');
    expect(rules).toMatch(/^\/\*\r?\n {2}X-Robots-Tag: noindex\r?$/m);
    // (only the converter's own frame, its worker and its files are cross-origin isolated: item L23a4)
    const blocks = rules.split(/\r?\n(?=\/)/).filter((block) => /Cross-Origin-/i.test(block));
    expect(blocks.map((block) => block.split(/\r?\n/)[0].trim())).toEqual(['/homr.html', '/homr', '/assets/homr.worker-*', '/homr/*']);
    expect(read('leve/index.html')).toContain('<meta name="robots" content="noindex" />');
  });

  it('has a PNG icon of 180 pixels with no transparency for the iPhone', () => {
    expect(read('leve/index.html')).toContain('<link rel="apple-touch-icon" href="apple-touch-icon.png" />');
    const png = readFileSync('leve/public/apple-touch-icon.png');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
    // colour type 2: RGB, with no alpha
    expect(png[25]).toBe(2);
  });

  it('every text has the same places to fill in the seven languages', () => {
    const places = (text: string | string[]) => [...String(text).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const [lang, texts] of Object.entries(MOVING_TEXTS)) for (const [key, text] of Object.entries(texts)) {
      expect(places(text), `${lang} ${key}`).toEqual(places(MOVING_TEXTS.en[key as keyof typeof texts]));
      expect(String(text), `${lang} ${key}`).not.toBe('');
    }
  });
});
