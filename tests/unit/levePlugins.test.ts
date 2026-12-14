// Items L10q and L10q2 of docs/LEVE.md: the plugins. The runtime (leve/src/pluginRuntime.ts) runs Color Notes' own script
// against a stand-in for the engine (the requests of leve_action_plugin), reads a QML plugin as a script, and computes
// fractions as the engine does; the Plugins menu (leve/src/plugins.ts) lists the enabled plugins by category as
// AppMenuModel::makePluginsMenuSubitems does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUGINS } from '../../leve/src/pluginCatalog';
import { encodeValue, Fraction, qmlScript, runPlugin } from '../../leve/src/pluginRuntime';
import { SCRIPTS } from '../../leve/src/pluginScripts';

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
    if (op === 'score') return JSON.stringify({ v: { h: 1000, t: 3, n: 'Score' } });
    if (op === 'enums') return JSON.stringify({ v: { Element: { NOTE: 93, CHORD: 92 } } });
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
const run = { source: SCRIPTS['musescore://extensions/colornotes#0'].source, func: colorNotes.actions[0].func };
const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

describe('the plugins catalog', () => {
  it('has the seven plugins the desktop lists, by title, and runs all but Tuning and temperaments', () => {
    expect(PLUGINS.map((p) => p.title)).toEqual([
      'Color Notes',
      'Courtesy Accidentals',
      'Lilypond Lyrics',
      'Mirror Intervals',
      'Note Names',
      'Retrograde',
      'Tuning and temperaments',
    ]);
    expect(PLUGINS.flatMap((p) => p.actions.filter((a) => a.runs).map((a) => `${p.title}${a.title ? ` > ${a.title}` : ''}`))).toEqual([
      'Color Notes',
      'Courtesy Accidentals > Configure',
      'Courtesy Accidentals > Add',
      'Courtesy Accidentals > Remove',
      'Lilypond Lyrics',
      'Mirror Intervals',
      'Note Names',
      'Retrograde',
    ]);
    // Item L10q3: a plugin with a window has the code of its button that acts
    expect(SCRIPTS['musescore://extensions/v1/intervals/mirror-intervals-3.qml#main'].accept).toBe('applyMirrorIntervals()\nquit()');
    expect(SCRIPTS['musescore://extensions/courtesy_accidentals#configure'].accept).toMatch(/^let hasError = false\n[\s\S]*addAcc\(\)[\s\S]*\nquit\(\)$/);
    // Item L10q6: a window that stays open has the code of each of its buttons, and its bindings read when it opens
    const lily = SCRIPTS['musescore://extensions/v1/lilyrics/lilyrics.qml#main'];
    expect(Object.keys(lily.buttons!)).toEqual(['buttonPaste', 'buttonDump', 'buttonMerge', 'buttonClean', 'buttonTies', 'buttonTiesAll', 'buttonCondense', 'buttonExpand']);
    expect(lily.buttons!.buttonPaste).toBe('curScore.startCmd();\npasteGlobal();\ncurScore.endCmd();');
    expect(lily.open).toBe('spinStaff.to = Boolean(curScore) ? curScore.ntracks/4 : 0;\nspinStaff.value = staffSelection();\nspinVoice.value = voiceSelection();\nspinVerse.value = verseSelection();');
    // The order the desktop loads them in: the extensions, then the QML plugins by folder
    expect([...PLUGINS].sort((a, b) => a.loaded - b.loaded).map((p) => p.title)).toEqual([
      'Color Notes',
      'Courtesy Accidentals',
      'Mirror Intervals',
      'Lilypond Lyrics',
      'Retrograde',
      'Note Names',
      'Tuning and temperaments',
    ]);
    for (const p of PLUGINS) for (const a of p.actions) expect(Boolean(SCRIPTS[`${p.uri}#${a.code}`])).toBe(Boolean(a.runs));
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

  // Item L10q3: a plugin with a window runs its button's code, with the window's controls by their ids, and its message
  // box goes to the page
  it("runs a window's button with its controls, and shows its message box", () => {
    const engine = fakeEngine([], []);
    // (the score's cursor: no range selected, so no segment)
    const ask = (request: string): string => {
      const [op, h, key] = request.split('\n');
      if (h === '1000' && key === 'newCursor') return op === 'get' ? '{"m": true}' : JSON.stringify({ v: { h: 5, t: 0, n: 'Cursor' } });
      if (h === '5') return op === 'get' && key === 'rewind' ? '{"m": true}' : '{"v": null}';
      return engine.ask(request);
    };
    const show = vi.fn();
    const mirror = SCRIPTS['musescore://extensions/v1/intervals/mirror-intervals-3.qml#main'];
    const ids = { pivotNote: { model: [{ text: 'C', note: 0 }], currentIndex: 0 }, errorDialog: { title: 'Error' } };
    expect(runPlugin({ source: mirror.source, qml: true, func: '__leveAccept', accept: mirror.accept, ids, title: 'Mirror Intervals' }, ask, quiet, show)).toBe(1);
    expect(show).toHaveBeenCalledWith({ title: 'Error', text: 'No selection. This plugin requires a current selection to run.' });

    // Courtesy Accidentals > Configure: "notes up to the" with no event: its message, and nothing done
    show.mockClear();
    engine.requests.length = 0;
    const configure = SCRIPTS['musescore://extensions/courtesy_accidentals#configure'];
    const off = { checked: false };
    const controls = {
      optNextMeasure: off,
      optNumMeasures: off,
      valNumMeasures: { currentValue: 2 },
      optEvent: { checked: true },
      optFullRest: off,
      optDoubleBar: off,
      optRehearsalMark: off,
      optEndScore: off,
      optDodecaphonic: off,
      optUseBracket: off,
    };
    const args = { source: configure.source, qml: true, func: '__leveAccept', accept: configure.accept, ids: controls, title: 'Courtesy Accidentals' };
    expect(runPlugin(args, ask, quiet, show)).toBe(1);
    expect(show).toHaveBeenCalledWith({ title: 'Courtesy Accidentals', text: 'No terminating event selected' });
    expect(engine.requests.filter((r) => r.startsWith('start'))).toEqual([]);
  });
});

// Item L10q6: Lilypond Lyrics' window: each button runs its own code with the window's controls, which come back as the
// script left them (its TextArea's text and selection, its spin boxes)
describe("Lilypond Lyrics' buttons", () => {
  const lily = SCRIPTS['musescore://extensions/v1/lilyrics/lilyrics.qml#main'];
  const controls = (text: string) => ({
    textLily: { textArea: true, text, cursorPosition: 0, selectionStart: 0, selectionEnd: 0 },
    spinStaff: { value: 1, from: 1, to: 2 },
    spinVoice: { value: 1, from: 1, to: 4 },
    spinVerse: { value: 1, from: 1, to: 8 },
    comboPos: { currentIndex: 1 },
    checkTie: { checked: true },
    checkExtender: { checked: true },
    comboElision: { currentIndex: 0 },
    lyricsSettings: {},
  });
  /** Runs a button (null: the bindings read when the window opens) against a score of two staves, the selection a
   *  lyric of verse 2 in voice 2 of the second staff; the controls after it */
  const press = (button: string | null, text: string) => {
    const ask = (request: string): string => {
      const [op, h, key] = request.split('\n');
      if (op === 'score') return JSON.stringify({ v: { h: 1000, t: 3, n: 'Score' } });
      if (op === 'enums') return '{"v": {}}';
      if (op === 'selection') return JSON.stringify({ v: [{ h: 1, t: 50, n: 'Lyrics' }] });
      if (op === 'get' && h === '1000' && key === 'ntracks') return '{"v": 8}';
      if (op === 'get' && h === '1' && key === 'track') return '{"v": 5}';
      if (op === 'get' && h === '1' && key === 'verse') return '{"v": 1}';
      return '{}';
    };
    let out: Record<string, { text?: string; value?: number; to?: number; selectionStart?: number; cursorPosition?: number }> = {};
    const args = button
      ? { source: lily.source, qml: true, func: '__leveAccept', accept: lily.buttons![button], ids: controls(text), completed: false as const }
      : { source: lily.source, qml: true, func: '__leveAccept', accept: lily.open!, ids: controls(text) };
    expect(runPlugin(args, ask, quiet, () => {}, (ids) => (out = ids as typeof out))).toBe(1);
    return out;
  };

  it('reads the staff, the voice and the verse of the selection when the window opens, its text left empty', () => {
    const out = press(null, '');
    expect([out.spinStaff.to, out.spinStaff.value, out.spinVoice.value, out.spinVerse.value]).toEqual([2, 2, 2, 2]);
    // (the QML's Component.onCompleted sets the text to its Settings' lastLyrics, which is nothing: refused, as QML does)
    expect(out.textLily.text).toBe('');
    expect(quiet.error).not.toHaveBeenCalled();
  });

  it('condenses, expands and cleans the text with the plugin\'s own code', () => {
    const lilypond = 'Ky -- _ ri -- e __ _ _ lei -- son';
    const condensed = press('buttonCondense', lilypond).textLily.text!;
    expect(condensed).toBe('Ky--ri-e   lei-son ');
    expect(press('buttonExpand', condensed).textLily.text).toBe('Ky -- _ ri -- e __ _ _ lei -- son');
    const cleaned = press('buttonClean', '\\lyricmode { la % a comment\n\\set stanza = "1." li }');
    expect(cleaned.textLily.text).toBe(' { la \n 1._li }');
    expect(cleaned.textLily.cursorPosition).toBe(0);
  });

  it('merges the sections beyond the staves into the first ones (remove and insert of its TextArea)', () => {
    const out = press('buttonMerge', '{a}\n{b}\n{c}');
    expect(out.textLily.text).toBe('{a\nc}\n\n{b}\n\n');
    expect(out.textLily.cursorPosition).toBe(out.textLily.text!.length);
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
    expect(encodeValue(null)).toBe('u:');
    expect(encodeValue('a\nb\\')).toBe('s:a\\nb\\\\');
    expect(encodeValue(new Fraction(3, -8))).toBe('f:-3/8');
    const element = {};
    expect(encodeValue(element, (v) => (v === element ? 7 : undefined))).toBe('h:7');
  });
});

describe('Fraction', () => {
  it('computes as mu::engraving::Fraction: the sign, the reductions and the ticks rounded', () => {
    const f = (z: number, n: number) => new Fraction(z, n);
    expect(f(1, 4).ticks).toBe(480);
    expect(f(1, 3).ticks).toBe(640);
    expect(f(-1, 1).ticks).toBe(-1);
    expect(f(-1, 3).ticks).toBe(-640);
    expect(Fraction.fromTicks(960).str).toBe('1/2');
    // + and - over the lcm, not reduced; * reduced only when the other has a denominator; / by an int always
    expect(f(1, 4).plus(f(1, 4)).str).toBe('2/4');
    expect(f(1, 4).plus(f(1, 6)).str).toBe('5/12');
    expect(f(3, 4).minus(f(1, 2)).str).toBe('1/4');
    expect(f(2, 4).times(f(2, 1)).str).toBe('4/4');
    expect(f(2, 4).times(f(1, 2)).str).toBe('1/4');
    expect(f(2, 4).times(3).str).toBe('6/4');
    expect(f(2, 4).dividedBy(2).str).toBe('1/4');
    expect(f(1, 4).dividedBy(f(-1, 1)).str).toBe('-1/4');
    expect(f(1, 2).equals(f(2, 4))).toBe(true);
    expect(f(1, 2).identical(f(2, 4))).toBe(false);
    expect(f(1, 2).greaterThan(f(1, 3)) && f(1, 3).lessThan(f(1, 2))).toBe(true);
  });
});

describe('qmlScript', () => {
  it('reads a QML plugin as a script: its properties, its functions and its onRun', () => {
    const qml = `import QtQuick
import MuseScore 3.0
// MuseScore {} in a comment
MuseScore {
    title: qsTr("Test { not a block")
    version: "1.0"
    property var count: 1 + 1
    property var list: [1,
        2]
    property bool flag
    function twice(x) { return x / 2 * 4 /* } */ }
    function match(t) {
        return /^[A-H](♭|♯)*$/.test(t) && t !== "}"
    }
    Item { id: hidden; function main() { return "no" } }
    Component.onCompleted: { count = twice(count) }
    onRun: {
        list.push(count)
        if (match("C♯")) list.push("}")
    }
}`;
    const script = qmlScript(qml, '__leveOnRun')!;
    const out = new Function(`${script}; __leveOnRun(); return [count, list, flag, typeof main];`)();
    expect(out).toEqual([4, [1, 2, 4, '}'], undefined, 'undefined']);
    expect(qmlScript('var x = 1', 'f')).toBeNull();
  });

  it('reads the app\'s Note Names as a script with its onRun', () => {
    const script = qmlScript(SCRIPTS['musescore://extensions/v1/note_names/notenames.qml#main'].source, '__leveOnRun')!;
    expect(() => new Function('qsTranslate', 'qsTr', script)).not.toThrow();
    expect(script).toMatch(/function nameNote\(note\)/);
    expect(script).toMatch(/function __leveOnRun\(\) \{\s+if \(curScore\.selection\.elements\.length == 0\)/);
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
    // (in the order the desktop loads them, as its menu shows them: Retrograde before Note Names)
    expect(composing.sub().map((i) => i.label)).toEqual(['Courtesy Accidentals', 'Mirror Intervals', 'Retrograde', 'Note Names']);
    const color = (items[1] as { sub: () => { label: string; disabled?: boolean; run?: () => void }[] }).sub();
    expect(color.map((i) => [i.label, i.disabled])).toEqual([['Color Notes', false]]);
    color[0].run!();
    expect(host.run).toHaveBeenCalledWith(PLUGINS[0], PLUGINS[0].actions[0]);
    // Item L10q3: Mirror Intervals and Courtesy Accidentals > Configure, with their windows, are on; the ones the app
    // does not run yet are shown off (Lilypond Lyrics and Tuning and temperaments)
    expect(composing.sub().map((i) => [i.label, !!i.disabled])).toEqual([
      ['Courtesy Accidentals', false],
      ['Mirror Intervals', false],
      ['Retrograde', false],
      ['Note Names', false],
    ]);
    const courtesy = composing.sub()[0] as unknown as { sub: () => { label: string; disabled?: boolean }[] };
    expect(courtesy.sub().map((i) => [i.label, !!i.disabled])).toEqual([['Configure', false], ['Add', false], ['Remove', false]]);
    const off = (at: number) => (items[at] as { sub: () => { label: string; disabled?: boolean }[] }).sub().map((i) => [i.label, !!i.disabled]);
    // (item L10q6: Lilypond Lyrics on)
    expect(off(3)).toEqual([['Lilypond Lyrics', false]]);
    expect(off(4)).toEqual([['Tuning and temperaments', true]]);
  });
});
