// Items L10q and L10q2 of docs/LEVE.md: the plugins. The runtime (leve/src/pluginRuntime.ts) runs Color Notes' own script
// against a stand-in for the engine (the requests of leve_action_plugin), reads a QML plugin as a script, and computes
// fractions as the engine does; the Plugins menu (leve/src/plugins.ts) lists the enabled plugins by category as
// AppMenuModel::makePluginsMenuSubitems does.
import { readFileSync } from 'node:fs';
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
  it('has the seven plugins the desktop lists, by title, and runs all of them', () => {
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
      'Tuning and temperaments',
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

describe('Tuning and temperaments (item L10q7)', () => {
  const TUNING = SCRIPTS['musescore://extensions/v1/tuning/tuning.qml#main'];
  /** The window's side of the plugin, as pluginWindows.ts runs it: the QML read as a script, with its Settings and its
   *  twelve pitch offset fields */
  function tuningWindow(data = '') {
    const options = { data };
    const fields = Array.from({ length: 12 }, () => ({ control: { currentValue: 0, underlyingValue: 0 } }));
    const made = new Function(
      'qsTr', 'qsTranslate', 'options', 'annotateBox', 'errorDialog', 'finalValueRepeater', 'curScore',
      `${qmlScript(TUNING.source, '__leveOnRun')}\nreturn { root: root, history: commandHistory, run: __leveOnRun };`,
    )((s: string) => s, (_: string, s: string) => s, options, { checked: false }, { open() {} }, { itemAt: (i: string) => fields[Number(i)] }, {});
    const root = made.root;
    root.pitchOffsets = root.chromaticOffsets;
    made.run();
    const shown = () => fields.map((f) => f.control.currentValue);
    return { root, history: made.history, options, shown };
  }

  it('has the code of Apply, and runs its window\'s commands with the plugin\'s own code', () => {
    expect(TUNING.accept).toBe('options.data = formatCurrentValues()\napplyTemperament()\nquit()');
    const { root, history, options, shown } = tuningWindow();
    expect(root.tuningModel.filter((t: { id: string }) => t.id === 'separatorLine').map((t: { name: string }) => t.name)).toEqual([
      'Western tuning systems',
      'Arabic modal systems',
      'Custom tunings',
    ]);
    expect([root.currentTemperament, root.saveIsAvailable, root.resetIsAvailable, root.undoIndex]).toEqual([1, false, false, -1]);
    expect(JSON.parse(options.data)).toHaveLength(root.tuningModel.length);
    // Pythagorean, root D: the offsets the prototype's window shows, C to B
    root.temperamentClicked(4);
    root.changeRootNote(2);
    expect(shown()).toEqual([-3.9, 9.8, 0, 13.7, 3.9, -5.9, 7.8, -2, 11.7, 2, 15.6, 5.9]);
    expect([root.currentPureTone, root.saveIsAvailable, root.resetIsAvailable, root.undoIndex, root.undoLength]).toEqual([2, true, true, 1, 2]);
    // Undo the root note, then redo it (the window's own history)
    history.undo();
    expect([root.currentRoot, root.currentPureTone, root.undoIndex]).toEqual([0, 0, 0]);
    history.redo();
    expect(root.currentRoot).toBe(2);
    // An offset edited (C's field: its underlying offset, counted from the root in fifths, is 10), and Reset
    root.editingFinishedFor(10, 10, root.tuningModel[4].offsets[10]);
    expect(shown()[0]).toBe(10);
    // (Reset puts the tuning back as it comes, its root C)
    root.resetCurrentPage();
    expect([root.currentRoot, shown()[0], shown()[2]]).toEqual([0, 0, 3.9]);
    root.changeRootNote(2);
    // Saved, and read again by a new window
    options.data = root.formatCurrentValues();
    const again = tuningWindow(options.data);
    expect(again.root.tuningModel[4].root).toBe(2);
  });

  it('applies the tuning chosen in the window to the selected notes, as one command (applyTemperament)', () => {
    const { root } = tuningWindow();
    root.temperamentClicked(4);
    root.changeRootNote(2);
    const state = Object.fromEntries(['tuningModel', 'currentTemperament', 'currentRoot', 'currentPureTone', 'currentGlobalOffset', 'chromatic'].map((n) => [n, JSON.parse(JSON.stringify(root[n]))]));
    // A chord of C and D (handles 1 and 2) in the selection, its measure the last one
    const tunings: Record<string, string> = {};
    const requests: string[] = [];
    const handle = (h: number, t: number, n: string) => ({ h, t, n });
    const ask = (request: string): string => {
      requests.push(request);
      const [op, h, key, value] = request.split('\n');
      if (op === 'score') return JSON.stringify({ v: handle(1000, 3, 'Score') });
      if (op === 'enums') return JSON.stringify({ v: { Element: { NOTE: 93, CHORD: 92, TEXT: 48 } } });
      if (op === 'selection') return JSON.stringify({ v: [handle(1, 93, 'Note'), handle(2, 93, 'Note')] });
      if (op === 'start' || op === 'end' || op === 'cmd') return '{"v": true}';
      if (op === 'set') {
        tunings[h] = value;
        return '{"v": true}';
      }
      const values: Record<string, unknown> = {
        '1': { type: 93, parent: handle(3, 92, 'Chord'), pitch: 60, selected: true, elements: [] },
        '2': { type: 93, parent: handle(3, 92, 'Chord'), pitch: 62, selected: true, elements: [] },
        '3': { type: 92, notes: [handle(1, 93, 'Note'), handle(2, 93, 'Note')], fraction: { f: [0, 1] } },
        '1000': { lastMeasure: handle(4, 90, 'Measure') },
        '4': { tick: { f: [3, 4] }, ticks: { f: [3, 4] } },
      };
      const of = values[h] as Record<string, unknown> | undefined;
      return of && key in of ? JSON.stringify({ v: of[key] }) : '{"absent": true}';
    };
    const ids = { annotateBox: { checked: false }, options: { data: '' }, errorDialog: { title: 'Error' } };
    const result = runPlugin({ source: TUNING.source, func: '__leveAccept', qml: true, accept: TUNING.accept, ids, root: state, title: 'Tuning and temperaments' }, ask, quiet);
    expect(result).toBe(1);
    expect(quiet.error).not.toHaveBeenCalled();
    expect(tunings).toEqual({ '1': 'n:-3.9', '2': 'n:0' });
    expect(requests.filter((r) => /^(start|end)/.test(r))).toEqual(['start\nAdd tuning to selection', 'end\n0']);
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

  it('reads signals, alias properties, a QtObject and the root\'s id (item L10q7)', () => {
    const qml = `MuseScore {
    id: top
    property int count: 0
    property alias steps: history.index
    readonly property var names: ["a", "b"]
    signal refresh()
    onRefresh: { count++ }
    onScoreStateChanged: { count = -1 }
    function bump() { history.add(); top.refresh() }
    QtObject {
        id: history
        property int index: -1
        function add() { index++ }
    }
}`;
    const script = qmlScript(qml, '__leveOnRun')!;
    const out = new Function(`${script}; top.bump(); top.bump(); return [count, top.steps, top.hasOwnProperty('count'), top.names, typeof scoreStateChanged];`)();
    expect(out).toEqual([2, 1, true, ['a', 'b'], 'undefined']);
    const set = new Function(`${script}; top.count = 5; top.steps = 9; return [count, history.index];`)();
    expect(set).toEqual([5, 9]);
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
    // does not run yet were shown off (item L10q7: none is left)
    expect(composing.sub().map((i) => [i.label, !!i.disabled])).toEqual([
      ['Courtesy Accidentals', false],
      ['Mirror Intervals', false],
      ['Retrograde', false],
      ['Note Names', false],
    ]);
    const courtesy = composing.sub()[0] as unknown as { sub: () => { label: string; disabled?: boolean }[] };
    expect(courtesy.sub().map((i) => [i.label, !!i.disabled])).toEqual([['Configure', false], ['Add', false], ['Remove', false]]);
    const off = (at: number) => (items[at] as { sub: () => { label: string; disabled?: boolean }[] }).sub().map((i) => [i.label, !!i.disabled]);
    // (item L10q6: Lilypond Lyrics on; item L10q7: Tuning and temperaments on)
    expect(off(3)).toEqual([['Lilypond Lyrics', false]]);
    expect(off(4)).toEqual([['Tuning and temperaments', false]]);
  });
});

// Item L10q4: the user's plugins: their manifests read as the desktop reads them, the JavaScript files a QML plugin
// imports, the shortcuts, and the menu with them
describe("the user's plugins", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  });

  it('reads a QML plugin as ExtPluginsLoader does', async () => {
    const { parseQmlManifest } = await import('../../leve/src/userPlugins');
    const qml = readFileSync('tests/fixtures/folders-pref/Plugins/My Note Names/mynotenames.qml', 'utf8');
    const m = parseQmlManifest(qml, 'plugins/My Note Names/mynotenames.qml')!;
    expect(m).toMatchObject({
      uri: 'musescore://extensions/v1/my note names/mynotenames.qml',
      title: 'My Note Names',
      version: '1.0',
      category: 'composing-arranging-tools',
      thumb: 'plugins/My Note Names/my_note_names.png',
      removable: true,
      legacy: true,
      paths: { main: 'plugins/My Note Names/mynotenames.qml' },
      actions: [{ code: 'main', title: '', type: 'macros', func: 'main', runs: true }],
    });
    // A dialog is a "form" (item L10q8: its window drawn from its QML); no title: the file's name; not a plugin: null
    const dialog = parseQmlManifest('import MuseScore 3.0\nMuseScore {\n  pluginType: "dialog"\n  onRun: {}\n}\n', 'plugins/a/Other Name.qml')!;
    expect([dialog.title, dialog.actions[0].type, dialog.actions[0].runs]).toEqual(['Other Name', 'form', true]);
    expect(parseQmlManifest('import QtQuick 2.0\nItem {\n}\n', 'plugins/x.qml')).toBeNull();
  });

  it('reads an extension manifest as ExtensionsLoader does', async () => {
    const { parseExtensionManifest } = await import('../../leve/src/userPlugins');
    const m = parseExtensionManifest(
      JSON.stringify({ uri: 'musescore://extensions/mine', type: 'macros', title: 'Mine', version: '2', thumbnail: 'pic.png', actions: [{ path: 'main.js' }, { code: 'x', path: 'sub/x.qml', type: 'form', title: 'X' }] }),
      'extensions/mine_1/',
    );
    expect(m).toMatchObject({
      uri: 'musescore://extensions/mine',
      thumb: 'extensions/mine_1/pic.png',
      paths: { 0: 'extensions/mine_1/main.js', x: 'extensions/mine_1/sub/x.qml' },
      actions: [
        { code: '0', title: '', type: 'macros', func: 'main', runs: true },
        { code: 'x', title: 'X', type: 'form', func: 'main' },
      ],
    });
    expect(parseExtensionManifest('{"uri":"a","title":"b","actions":[]}', '')).toBe('type is required but not specified');
    expect(parseExtensionManifest('{"uri":"a","type":"macros","title":"b","actions":[{}]}', '')).toBe('action `path` is required but not specified');
  });

  it("gives a QML plugin the JavaScript files it imports, as objects", async () => {
    const { qmlImports, jsLibrary } = await import('../../leve/src/qmlScript');
    const qml = 'import QtQuick 2.0\nimport "lib/util.js" as Util\nimport MuseScore 3.0\nMuseScore {\n  onRun: { done(Util.twice(21)) }\n}\n';
    expect(qmlImports(qml)).toEqual([{ path: 'lib/util.js', name: 'Util' }]);
    const lib = jsLibrary('Util', '.pragma library\nvar base = 0;\nfunction twice(x) { return base + helper(x); }\nfunction helper(x) { return x * 2; }\n');
    const done = vi.fn();
    new Function('done', `${lib}\n${qmlScript(qml, '__leveOnRun')}\n__leveOnRun();`)(done);
    expect(done).toHaveBeenCalledWith(42);
  });

  it('keeps the shortcuts, finds the plugin of one, and shows it in the menu', async () => {
    const { keepUserPlugins, pluginActionCode, pluginForShortcut, pluginMenuItems, pluginShortcut, runTitle, setEnabled, setUserShortcut } = await import('../../leve/src/plugins');
    const { parseQmlManifest } = await import('../../leve/src/userPlugins');
    const mine = parseQmlManifest(readFileSync('tests/fixtures/folders-pref/Plugins/My Note Names/mynotenames.qml', 'utf8'), 'plugins/My Note Names/mynotenames.qml')!;
    keepUserPlugins([mine]);
    const code = pluginActionCode(mine.uri, 'main');
    expect(code).toBe('action://extensions/v1/my note names/mynotenames.qml?action=main');
    // (the code of the desktop's shortcuts.xml for Note Names)
    expect(pluginActionCode('musescore://extensions/v1/note_names/notenames.qml', 'main')).toBe('action://extensions/v1/note_names/notenames.qml?action=main');
    setUserShortcut(code, 'Ctrl+Alt+K');
    expect(pluginShortcut(mine.uri, 'main')).toBe('Ctrl+Alt+K');
    expect(pluginForShortcut('Ctrl+Alt+K')).toMatchObject({ plugin: { uri: mine.uri }, action: { code: 'main' } });
    expect(pluginForShortcut('Ctrl+Alt+J')).toBeNull();
    expect(runTitle(mine, mine.actions[0])).toBe('Run plugin My Note Names');
    const courtesy = PLUGINS.find((p) => p.title === 'Courtesy Accidentals')!;
    expect(runTitle(courtesy, courtesy.actions[1])).toBe('Run plugin Courtesy Accidentals: Add');
    // In the menu after the app's QML plugins of its category, with its shortcut
    setEnabled(mine.uri, true);
    setEnabled('musescore://extensions/v1/note_names/notenames.qml', true);
    const items = pluginMenuItems({ run: vi.fn(), canRun: () => true, why: () => '' });
    const composing = (items[1] as { sub: () => { label: string; shortcut?: string }[] }).sub();
    expect(composing.map((i) => [i.label, i.shortcut])).toEqual([['Note Names', undefined], ['My Note Names', 'Ctrl+Alt+K']]);
  });

  it("names a key pressed in the shortcut's dialog as Qt does", async () => {
    const { sequenceOf } = await import('../../leve/src/shortcutDialog');
    const key = (k: string, code: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
      sequenceOf({ key: k, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });
    expect(key('k', 'KeyK', { ctrlKey: true, altKey: true })).toBe('Ctrl+Alt+K');
    expect(key('K', 'KeyK', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+K');
    // (Shift dropped but with a letter and the keys of isShiftAllowed)
    expect(key('%', 'Digit5', { shiftKey: true })).toBe('5');
    expect(key('ArrowUp', 'ArrowUp', { shiftKey: true })).toBe('Shift+Up');
    expect(key('F5', 'F5')).toBe('F5');
    expect(key('Control', 'ControlLeft', { ctrlKey: true })).toBe('');
  });
});

describe('the shortcuts file of Preferences > Shortcuts (item L10r)', () => {
  it('is written as the desktop writes it and read back, with the keys of an action in order', async () => {
    const { parseShortcutsXml, shortcutsXml } = await import('../../leve/src/shortcutStore');
    const xml = shortcutsXml([
      { code: 'action://notation/delete', sequences: ['Del', 'Backspace'] },
      { code: 'file-new', sequences: [] },
      { code: 'a&b', sequences: ['Ctrl+<'] },
    ]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<Shortcuts>\n  <SC>\n    <key>action://notation/delete</key>\n    <seq>Del</seq>')).toBe(true);
    expect(parseShortcutsXml(xml)).toEqual({ 'action://notation/delete': ['Del', 'Backspace'], 'file-new': [], 'a&b': ['Ctrl+<'] });
  });
  it('reads the file the app wrote for a plugin, and skips what is not a shortcut', async () => {
    const { parseShortcutsXml } = await import('../../leve/src/shortcutStore');
    const { readFileSync } = await import('node:fs');
    const text = readFileSync('tests/fixtures/plugins/notenames-shortcut.xml', 'utf8');
    expect(parseShortcutsXml(text)).toEqual({ 'action://extensions/v1/note_names/notenames.qml?action=main': ['Ctrl+Alt+K'] });
    expect(parseShortcutsXml('<Shortcuts><SC><seq>X</seq></SC></Shortcuts>')).toEqual({});
  });
  it('keeps Ctrl+N when Ctrl+Alt+N was pressed (the browser keeps Ctrl+N, item L12)', async () => {
    const { sequenceOf } = await import('../../leve/src/shortcutDialog');
    expect(sequenceOf({ key: 'n', code: 'KeyN', ctrlKey: true, metaKey: false, altKey: true, shiftKey: false })).toBe('Ctrl+N');
    expect(sequenceOf({ key: 'k', code: 'KeyK', ctrlKey: true, metaKey: false, altKey: true, shiftKey: false })).toBe('Ctrl+Alt+K');
  });
});
