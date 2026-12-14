// Item L10q of docs/LEVE.md: the plugins. The runtime (leve/src/pluginRuntime.ts) runs Color Notes' own script against
// a stand-in for the engine (the requests of leve_action_plugin), and the Plugins menu (leve/src/plugins.ts) lists the
// enabled plugins by category as AppMenuModel::makePluginsMenuSubitems does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUGINS } from '../../leve/src/pluginCatalog';
import { encodeValue, runPlugin } from '../../leve/src/pluginRuntime';

// (the page's texts in English, without a browser)
vi.mock('../../leve/src/i18n', () => ({ lang: 'en', t: (key: string) => key }));

type Element = Record<string, unknown> & { t: number; n: string };

/** A stand-in for leveplugins.cpp: handles over a list of elements, with their properties. */
function fakeEngine(elements: Element[], selected: number[]) {
  const requests: string[] = [];
  let selection = selected;
  const handle = (i: number) => ({ h: i, t: elements[i].t, n: elements[i].n });
  const ask = (request: string): string => {
    requests.push(request);
    const [op, h, key] = request.split('\n');
    if (op === 'selection') return JSON.stringify({ v: selection.map(handle) });
    if (op === 'cmd') {
      if (h === 'select-all') selection = elements.map((_, i) => i).filter((i) => elements[i].n === 'Note');
      if (h === 'escape') selection = [];
      return '{"v": true}';
    }
    if (op === 'start' || op === 'end') return '{"v": true}';
    const element = elements[Number(h)];
    if (!(key in element)) return '{"absent": true}';
    if (op === 'get') {
      const value = element[key];
      if (typeof value === 'number' && key.startsWith('@')) return JSON.stringify({ v: handle(value) });
      return JSON.stringify({ v: value });
    }
    element[key] = request.split('\n').slice(3).join('\n').replace(/^s:/, '');
    return '{"v": true}';
  };
  return { ask, requests };
}

const colorNotes = PLUGINS.find((p) => p.uri === 'musescore://extensions/colornotes')!;
const run = { source: colorNotes.actions[0].source!, func: colorNotes.actions[0].func };
const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

describe('the plugins catalog', () => {
  it('has the seven plugins the desktop lists, by title, and runs Color Notes only', () => {
    expect(PLUGINS.map((p) => p.title)).toEqual([
      'Color Notes',
      'Courtesy Accidentals',
      'Lilypond Lyrics',
      'Mirror Intervals',
      'Note Names',
      'Retrograde',
      'Tuning and temperaments',
    ]);
    expect(PLUGINS.flatMap((p) => p.actions.filter((a) => a.source).map(() => p.title))).toEqual(['Color Notes']);
    expect(PLUGINS.find((p) => p.title === 'Courtesy Accidentals')!.actions.map((a) => a.title)).toEqual(['Configure', 'Add', 'Remove']);
  });
});

describe('runPlugin', () => {
  beforeEach(() => vi.clearAllMocks());

  it('runs Color Notes on the selection as one command, the Boomwhackers colors by pitch', () => {
    const elements: Element[] = [
      { t: 93, n: 'Note', pitch: 60, color: '#000000', accidental: null, dots: [] },
      { t: 93, n: 'Note', pitch: 61, color: '#000000', accidental: '@2', dots: [] },
      { t: 9, n: 'Accidental', color: '#000000' },
      { t: 93, n: 'Note', pitch: 67, color: '#009c95', accidental: null, dots: [] },
      { t: 25, n: 'Rest' },
    ];
    // (the accidental is the handle 2: the stand-in answers a "@n" text as that handle)
    elements[1].accidental = 2;
    const engine = fakeEngine(elements, [0, 1, 3, 4]);
    const ask = (request: string) => {
      const [op, h, key] = request.split('\n');
      if (op === 'get' && key === 'accidental' && h === '1') return JSON.stringify({ v: { h: 2, t: 9, n: 'Accidental' } });
      return engine.ask(request);
    };
    expect(runPlugin(run, ask, quiet)).toBe(1);
    expect(elements[0].color).toBe('#e21c48');
    expect(elements[2].color).toBe('#f26622');
    expect(elements[1].color).toBe('#f26622');
    // A note already in its color goes black (colornotes main.js)
    expect(elements[3].color).toBe('#000000');
    expect(engine.requests.filter((r) => r.startsWith('start') || r.startsWith('end'))).toEqual(['start\n', 'end\n0']);
    expect(engine.requests.some((r) => r.startsWith('cmd'))).toBe(false);
  });

  it('colors the whole score without a selection, selecting all and then nothing (cmd)', () => {
    const elements: Element[] = [{ t: 93, n: 'Note', pitch: 62, color: '#000000', accidental: null, dots: [] }];
    const engine = fakeEngine(elements, []);
    expect(runPlugin(run, engine.ask, quiet)).toBe(1);
    expect(elements[0].color).toBe('#f99d1c');
    expect(engine.requests.filter((r) => r.startsWith('cmd'))).toEqual(['cmd\nselect-all', 'cmd\nescape']);
  });

  it('gives 0 for a script that does not evaluate or has not the function, and 1 when it throws', () => {
    const { ask } = fakeEngine([], []);
    expect(runPlugin({ source: 'function (', func: 'main' }, ask, quiet)).toBe(0);
    expect(runPlugin({ source: 'var x = 1', func: 'main' }, ask, quiet)).toBe(0);
    expect(runPlugin({ source: 'function main() {}', func: 'main; alert(1)' }, ask, quiet)).toBe(0);
    expect(runPlugin({ source: 'function main() { throw new Error("no") }', func: 'main' }, ask, quiet)).toBe(1);
    expect(quiet.error).toHaveBeenCalled();
  });
});

describe('encodeValue', () => {
  it('writes a boolean, a number, a text and a point as the engine reads them', () => {
    expect(encodeValue(true)).toBe('b:1');
    expect(encodeValue(2.5)).toBe('n:2.5');
    expect(encodeValue(Number.NaN)).toBeNull();
    expect(encodeValue('#ff0000')).toBe('s:#ff0000');
    expect(encodeValue({ x: 1, y: -2 })).toBe('p:1,-2');
    expect(encodeValue(undefined)).toBeNull();
  });
});

describe('the Plugins menu', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  });

  it('has nothing after Manage plugins… until a plugin is enabled, then its categories by title', async () => {
    const { pluginMenuItems, setEnabled } = await import('../../leve/src/plugins');
    const host = { run: vi.fn(), canRun: () => true, why: () => '' };
    expect(pluginMenuItems(host)).toEqual([]);
    for (const p of PLUGINS) setEnabled(p.uri, true);
    const items = pluginMenuItems(host);
    expect(items[0]).toBe('sep');
    const labels = items.slice(1).map((i) => (i === 'sep' ? i : i.label));
    expect(labels).toEqual(['Color notes', 'Composing/arranging tools', 'Lyrics', 'Playback']);
    const composing = items[2] as { sub: () => { label: string; disabled?: boolean; sub?: unknown }[] };
    expect(composing.sub().map((i) => i.label)).toEqual(['Courtesy Accidentals', 'Mirror Intervals', 'Note Names', 'Retrograde']);
    const color = (items[1] as { sub: () => { label: string; disabled?: boolean; run?: () => void }[] }).sub();
    expect(color.map((i) => [i.label, i.disabled])).toEqual([['Color Notes', false]]);
    color[0].run!();
    expect(host.run).toHaveBeenCalledWith(PLUGINS[0], PLUGINS[0].actions[0]);
    // The ones the app does not run yet are shown off
    expect(composing.sub().every((i) => i.sub || i.disabled)).toBe(true);
  });
});
