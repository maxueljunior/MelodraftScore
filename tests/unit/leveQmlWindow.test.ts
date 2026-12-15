// @vitest-environment jsdom
// Item L10q8 of docs/LEVE.md: the window of a user's plugin, drawn from its own QML (leve/src/qmlWindow.ts, with the
// tree of leve/src/qmlTree.ts), whose handlers run in the worker with the window's controls (pluginRuntime.ts:
// rootNames, __root and __quit). Mirror Intervals and Courtesy Accidentals > Configure, as the app installs them, are
// the plugins: their windows are drawn from their QML, and their buttons give the worker the controls the app's own
// windows give (item L10q3). Item L10q9: My Window Parts, with a Repeater, a ListView, an Image, a Canvas, FileDialogs
// and a FileIO, the bindings that read its functions and the on…Changed handlers.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPlugin, setPluginWindows } from '../../leve/src/pluginRuntime';
import * as pluginWindows from '../../leve/src/pluginSession';
import { replay, type Replay } from '../../leve/src/qmlCanvas';
import type { LiveBack, LiveRun } from '../../leve/src/qmlLive';
import { parseQml, typeName } from '../../leve/src/qmlTree';

vi.mock('../../leve/src/i18n', () => ({ lang: 'en', t: (key: string, ...args: string[]) => (args.length ? `${key}: ${args.join()}` : key) }));

// (item L10q20: the worker loads it before a user's plugin's window runs its code)
setPluginWindows(pluginWindows);

// (copies of the app's files, installed as the user's plugins by the e2e test)
const fixtures = 'tests/fixtures/plugins/user-windows';
const mirrorQml = (): string => readFileSync(`${fixtures}/My Mirror Intervals/mymirror.qml`, 'utf8');
const configureQml = (): string => readFileSync(`${fixtures}/My Courtesy/configure.qml`, 'utf8');

describe('parseQml', () => {
  it('reads an object tree: types, ids, properties, handlers, declarations, a ListModel and trailing comments', () => {
    const file = parseQml(`import QtQuick 2.0
import QtQuick.Controls 2.15
import MuseScore 3.0
MuseScore {
    title: "A" + // the title
        "B"
    property int count: 3
    property alias on: box.checked
    property var list:
        [1, 2]
    function f(a) { return { x: a } }
    signal done(int x)
    anchors { fill: parent }
    Column {
        id: col
        Layout.fillWidth: true
        CheckBox { id: box; text: qsTr("On"); checked: true // kept
            onClicked: { if (checked) count++ }
        }
        ComboBox {
            model: ListModel { ListElement { text: "x" } ListElement { text: "y" } }
            onActivated: function (index) { console.log(index) }
        }
        Repeater { model: 3; delegate: Text { text: index } }
    }
    Component.onCompleted: { count = 4 }
}
`)!;
    expect(file.imports).toEqual(['QtQuick', 'QtQuick.Controls', 'MuseScore']);
    const root = file.root;
    expect(root.type).toBe('MuseScore');
    expect(root.props.get('title')).toBe('"A" + // the title\n        "B"');
    expect(root.declared).toEqual([
      { name: 'count', type: 'int', alias: null, expr: '3' },
      { name: 'on', type: 'alias', alias: 'box.checked', expr: null },
      { name: 'list', type: 'var', alias: null, expr: '[1, 2]' },
    ]);
    expect(root.handlers.get('Component.onCompleted')).toBe('{ count = 4 }');
    expect(root.children.map(typeName)).toEqual(['Column']);
    const [col] = root.children;
    expect([col.id, col.props.get('Layout.fillWidth')]).toEqual(['col', 'true']);
    const [box, combo, repeater] = col.children;
    expect([box.id, box.props.get('text'), box.props.get('checked'), box.handlers.get('onClicked')]).toEqual(['box', 'qsTr("On")', 'true', '{ if (checked) count++ }']);
    expect(combo.objects.get('model')!.children.map((e) => e.props.get('text'))).toEqual(['"x"', '"y"']);
    expect(combo.handlers.get('onActivated')).toBe('function (index) { console.log(index) }');
    expect(repeater.type).toBe('Repeater');
  });

  it('reads the object after a function (item L10q9: it was taken for the function)', () => {
    const { root } = parseQml('MuseScore {\n    function f(a) {\n        return a\n    }\n    FileIO { id: io }\n    Item {}\n}\n')!;
    expect(root.children.map((c) => [c.type, c.id])).toEqual([
      ['FileIO', 'io'],
      ['Item', null],
    ]);
  });

  it("reads Mirror Intervals' window", () => {
    const { root } = parseQml(mirrorQml())!;
    const grid = root.children[0].children[0];
    expect(grid.type).toBe('GridLayout');
    expect(grid.children.map((c) => [c.type, c.id])).toEqual([
      ['Label', null],
      ['StyledDropdown', 'pivotNote'],
      ['FlatButton', 'applyButton'],
      ['FlatButton', 'cancelButton'],
    ]);
    expect(grid.children[1].props.get('currentIndex')).toBe('5');
    expect(grid.children[2].handlers.get('onClicked')).toMatch(/applyMirrorIntervals\(\)\s+quit\(\)/);
    expect(root.children.map((c) => c.type)).toEqual(['Item', 'MessageDialog']);
  });
});

describe('runPlugin for a window drawn from its QML', () => {
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => {
    if (request === 'score') return JSON.stringify({ v: { h: 1000, t: 3, n: 'Score' } });
    if (request === 'enums') return '{"v": {}}';
    return '{"v": null}';
  };
  const qml = `import MuseScore 3.0
MuseScore {
    pluginType: "dialog"
    property int clicks: 0
    property var names: ["a"]
    property var score: curScore
    function add(name) { names.push(name); clicks++ }
}`;

  it("gives back the root object's plain properties, quit() and the controls; a MessageDialog shows", () => {
    let back: Record<string, unknown> = {};
    const show = vi.fn();
    const ids = { field: { text: 'b' }, box: { messageDialog: true, title: 'Box', text: '' } };
    const accept = 'with (field) { (function () { add(text); box.text = "n: " + clicks; box.open(); quit(); }).apply(null, []); }';
    const args = { source: qml, qml: true, func: '__leveAccept', accept, ids, root: { clicks: 2, names: ['a', 'z'] }, rootNames: ['clicks', 'names', 'score'], completed: false as const };
    expect(runPlugin(args, ask, quiet, show, (ids) => (back = ids))).toBe(1);
    expect(show).toHaveBeenCalledWith({ title: 'Box', text: 'n: 3' });
    // (the score is not plain data)
    expect(back).toEqual({ field: { text: 'b' }, box: { title: 'Box', text: 'n: 3' }, __root: { clicks: 3, names: ['a', 'z', 'b'] }, __quit: true });
  });

  it("gives a list control find and textAt, and ButtonBoxModel's numbers", () => {
    let back: Record<string, unknown> = {};
    const ids = { list: { model: [{ text: 'G', note: 7 }, { text: 'C', note: 0 }], currentIndex: 0 } };
    const accept = 'list.currentIndex = list.find("C"); list.picked = list.textAt(1) + ButtonBoxModel.Cancel;';
    runPlugin({ source: qml, qml: true, func: '__leveAccept', accept, ids, rootNames: [] }, ask, quiet, () => {}, (ids) => (back = ids));
    expect(back.list).toMatchObject({ currentIndex: 1, picked: 'C8' });
    expect(back.__quit).toBe(false);
  });
});

describe('openQmlWindow', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("draws Mirror Intervals from its QML; Apply gives the worker the controls of the app's own window", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const runs: { accept: string; ids: Record<string, Record<string, unknown>> }[] = [];
    let quit = false;
    openQmlWindow(mirrorQml(), 'Mirror Intervals', async (accept, ids) => {
      runs.push({ accept, ids: ids as Record<string, Record<string, unknown>> });
      return { ...ids, __root: {}, __quit: quit };
    }, 'mirror');
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('h2')!.textContent).toBe('Mirror Intervals');
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    const select = dialog.querySelector('select')!;
    expect([...select.options].map((o) => o.text)).toEqual(['G', 'G♯', 'A', 'B♭', 'B', 'C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯']);
    expect(select.selectedIndex).toBe(5);
    expect([...dialog.querySelectorAll('button.btn')].map((b) => b.textContent)).toEqual(['Apply', 'Cancel']);
    expect(dialog.style.getPropertyValue('--qml-width')).toBe('300px');
    // When it opened: its onRun
    expect(runs[0].accept).toContain("if (typeof __leveOnRun === 'function') __leveOnRun();");

    // E chosen: the dropdown's onActivated (currentIndex = index), done here
    select.selectedIndex = 9;
    select.dispatchEvent(new Event('change'));
    expect(select.selectedIndex).toBe(9);
    expect(runs).toHaveLength(1);

    // Apply: its onClicked with the controls; quit() closes the window
    quit = true;
    dialog.querySelector<HTMLButtonElement>('button.btn')!.click();
    await settle();
    expect(runs[1].accept).toMatch(/^with \(applyButton\) \{ \(function \(\) \{\s+applyMirrorIntervals\(\)\s+quit\(\)\s+\}\)\.apply\(null, \[\]\); \}$/);
    expect(runs[1].ids.pivotNote).toMatchObject({ currentIndex: 9, currentText: 'E', model: expect.arrayContaining([{ text: 'E', note: 4 }]) });
    expect(runs[1].ids.errorDialog).toMatchObject({ messageDialog: true, title: 'Error' });
    expect(dialog.isConnected).toBe(false);

    // Cancel (only quit()) closes it here, without the worker
    openQmlWindow(mirrorQml(), 'Mirror Intervals', async (_, ids) => ({ ...ids, __quit: false }), 'mirror');
    await settle();
    const again = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    again.querySelectorAll<HTMLButtonElement>('button.btn')[1].click();
    expect(again.isConnected).toBe(false);
  });

  it('draws Courtesy Accidentals > Configure: the group, the radio buttons, the bindings and the Settings', async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    localStorage.setItem('leve.plugin.CourtesyAccidentalPlugin', JSON.stringify({ typeNumMeasures: true, typeNextMeasure: false, valueNumMeasure: 3, valueUseBracket: true }));
    const runs: { accept: string; ids: Record<string, Record<string, unknown>> }[] = [];
    openQmlWindow(configureQml(), 'Configure', async (accept, ids) => {
      runs.push({ accept, ids: ids as Record<string, Record<string, unknown>> });
      return { ...ids, __root: {}, __quit: false };
    }, 'configure');
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('legend')!.textContent).toBe('Add courtesy accidentals for');
    const labels = [...dialog.querySelectorAll('label.dlg-check')];
    const input = (text: string) => labels.find((l) => l.textContent === text)!.querySelector('input')!;
    expect(labels.map((l) => [l.textContent, l.querySelector('input')!.type, l.querySelector('input')!.checked, l.querySelector('input')!.disabled])).toEqual([
      ['notes up to the next measure', 'radio', false, false],
      ['notes up to the next', 'radio', true, false],
      ['notes up to the', 'radio', false, false],
      ['next full measure rest', 'checkbox', false, true],
      ['next double bar line', 'checkbox', false, true],
      ['next rehearsal mark', 'checkbox', false, true],
      ['end of the score', 'checkbox', true, false],
      ['all notes (dodecaphonic style)', 'radio', false, false],
      ['Put accidentals in parenthesis', 'checkbox', true, false],
    ]);
    expect(dialog.querySelector<HTMLInputElement>('.pw-qml-num input')!.value).toBe('3');
    // The ButtonBox: Cancel (a standard button), then "Add accidentals", the accent
    expect([...dialog.querySelectorAll('.pw-qml-box button')].map((b) => [b.textContent, b.className])).toEqual([
      ['cancel', 'btn'],
      ['Add accidentals', 'btn primary'],
    ]);

    // The dodecaphonic style: one radio button of the group checked, and the parenthesis off (enabled: !optDodecaphonic.checked)
    input('all notes (dodecaphonic style)').click();
    expect(input('notes up to the next').checked).toBe(false);
    expect(input('Put accidentals in parenthesis').disabled).toBe(true);
    // A Muse CheckBox changes by its own handler (checked = !checked), here
    input('end of the score').click();
    expect(input('end of the score').checked).toBe(false);
    expect(JSON.parse(localStorage.getItem('leve.plugin.CourtesyAccidentalPlugin')!)).toMatchObject({ valueDodecaphonic: true, typeNumMeasures: false, typeEndScore: false, valueNumMeasure: 3 });

    // "Add accidentals": its onClicked in the worker, with the controls by their ids
    const add = [...dialog.querySelectorAll<HTMLButtonElement>('.pw-qml-box button')][1];
    add.click();
    await settle();
    const last = runs[runs.length - 1];
    expect(last.accept).toContain('curScore.startCmd()');
    expect(last.ids.optDodecaphonic).toMatchObject({ checked: true });
    expect(last.ids.optEndScore).toMatchObject({ checked: false });
    expect(last.ids.valNumMeasures).toMatchObject({ currentValue: 3 });
    // Cancel: the ButtonBox's onStandardButtonClicked, run with its button's number
    [...dialog.querySelectorAll<HTMLButtonElement>('.pw-qml-box button')][0].click();
    await settle();
    expect(runs[runs.length - 1].accept).toContain('.apply(null, [8])');
  });

  it('names a control it cannot draw, and draws the rest', async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const qml = 'import MuseScore 3.0\nMuseScore {\n  ColumnLayout {\n    TableView { id: c }\n    Button { text: "Go"; onClicked: go() }\n  }\n}\n';
    openQmlWindow(qml, 'P', async (_, ids) => ({ ...ids }), 'p');
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')!.textContent).toBe('pluginUnshown: TableView');
    expect(dialog.querySelector('button.btn')!.textContent).toBe('Go');
  });
});

// Item L10q9: the Repeater, the ListView, the Image, the Canvas, the FileDialog and FileIO, the bindings that read the
// plugin's functions after the window opened, and the on…Changed handlers; the worker is runPlugin itself
describe('openQmlWindow, item L10q9', () => {
  const partsQml = (): string => readFileSync(`${fixtures}/My Window Parts/mywindowparts.qml`, 'utf8');
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => {
    if (request === 'score') return JSON.stringify({ v: { h: 1000, t: 3, n: 'Score' } });
    if (request === 'enums') return '{"v": {}}';
    return '{"v": null}';
  };
  /** The worker: runPlugin with the window's code, as main.ts gives it */
  const worker = (qml: string, runs: { accept: string; ids: Record<string, Record<string, unknown>> }[] = []) =>
    async (accept: string, ids: Record<string, unknown>, more: object) => {
      runs.push({ accept, ids: ids as Record<string, Record<string, unknown>> });
      let back: Record<string, unknown> | null = null;
      // (what the page sends goes as JSON, as to the engine's worker)
      const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = b));
      return back;
    };
  const drawn: unknown[][] = [];
  beforeEach(() => {
    document.body.replaceChildren();
    drawn.length = 0;
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    // (a canvas's context that keeps what is drawn on it)
    (HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () =>
      new Proxy({} as Record<string, unknown>, {
        get: (target, name) => (name in target ? target[name as string] : (...args: unknown[]) => void drawn.push([name, ...args])),
        set: (target, name, value) => {
          target[name as string] = value;
          drawn.push(['=', name, value]);
          return true;
        },
      });
  });
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it('runs a Canvas, a FileIO, a FileDialog, itemAt and the on…Changed handlers in the worker', () => {
    let back: Record<string, unknown> = {};
    const ids = {
      bar: { canvas: true, width: 100, height: 10, __paint: [], __ctx: {} },
      textFile: { fileIO: true, source: '' },
      dlg: { fileDialog: true, selectedFile: 'file:///notes.txt' },
      buttons: { model: ['A'] },
      __ibuttons_0_1: { text: 'A', checked: false },
      box: { checked: false, seen: 0, label: '' },
    };
    // (item L10q19: its on…Changed handler and a binding, which the worker follows)
    const live: LiveRun = {
      order: 0,
      bindings: [['box\nlabel', '"bound " + box.seen', 0, null]],
      handlers: [['box\nchecked', 'function () { seen++; }', 0]],
      scopes: [['with (box) { ', 1]],
      acts: [],
      groups: {},
    };
    const accept = [
      'with (bar) { var ctx = getContext("2d"); ctx.fillStyle = Qt.rgba(1, 0, 0, 1); ctx.fillRect(0, 0, width, height); var g = ctx.createLinearGradient(0, 0, 10, 0); g.addColorStop(0, "red"); ctx.strokeStyle = g; requestPaint(); }',
      'textFile.source = dlg.selectedFile; box.read = textFile.read(); textFile.source = "file:///out.txt"; textFile.write("x\\n"); box.exists = textFile.exists();',
      'buttons.itemAt(0).checked = true; box.checked = true; box.checked = true; dlg.open();',
    ].join('\n');
    runPlugin({ source: 'import MuseScore 3.0\nMuseScore {\n}', qml: true, func: '__leveAccept', accept, ids, rootNames: [], live, parts: { buttons: { type: 'Repeater', kind: 'repeat', parent: null, template: 0 }, __ibuttons_0_1: { type: 'Button', kind: 'button', parent: 'buttons', item: ['buttons', 0, '__ibuttons_0'] as [string, number, string] } }, templates: [{ list: false, parts: [] }], files: { '/notes.txt': 'a\r\nb' } }, ask, quiet, () => {}, (b) => (back = b));
    expect(back.bar).toMatchObject({
      __requestPaint: true,
      __paint: [['=', 'fillStyle', 'rgba(255, 0, 0, 1)'], ['fillRect', 0, 0, 100, 10], ['__gradient', 1, 'createLinearGradient', 0, 0, 10, 0], ['__stop', 1, 0, 'red'], ['=', 'strokeStyle', { __g: 1 }]],
      __ctx: { fillStyle: 'rgba(255, 0, 0, 1)', strokeStyle: { __g: 1 }, __gradients: 1 },
    });
    // (FileIO::read: each line with "\n", and one more)
    expect(back.box).toMatchObject({ read: 'a\nb\n\n', exists: true, checked: true, seen: 1, label: 'bound 1' });
    expect(back.__writes).toEqual([['/out.txt', 'x\n', false]]);
    // (item L10q20: the item the page has, in a worker that did not make it)
    expect(back.__views).toEqual({ buttons: [[0], null] });
    expect(back.__ibuttons_0_1).toMatchObject({ checked: true });
    expect(back.dlg).toMatchObject({ __open: true });
    expect((back.__live as LiveBack).bound).toEqual({ 'box\nlabel': [['box\nseen', 1]] });
  });

  it('draws My Window Parts: the Image, the Repeater, the ListView, the Canvas, and the bindings of its functions', async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const runs: { accept: string; ids: Record<string, Record<string, unknown>> }[] = [];
    const asked: string[] = [];
    openQmlWindow(partsQml(), 'My Window Parts', worker(partsQml(), runs), 'parts', async (path) => {
      asked.push(path);
      return `blob:${path}`;
    });
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    // The Image: the plugin's file
    expect(asked).toEqual(['parts.png']);
    expect(dialog.querySelector<HTMLImageElement>('img.pw-qml-image')!.getAttribute('src')).toBe('blob:parts.png');
    // The label bound to marking(), a function of the plugin, evaluated in the worker
    const labels = () => [...dialog.querySelectorAll('.pw-qml-label:not(.pw-qml-item *)')].map((p) => p.textContent);
    expect(labels()).toEqual(['Marking: Allegro', 'Changes: 0']);
    // The Repeater: a button for each name, the first highlighted
    const buttons = () => [...dialog.querySelectorAll<HTMLButtonElement>('.pw-qml-repeat > button')];
    expect(buttons().map((b) => [b.textContent, b.className])).toEqual([
      ['Allegro', 'btn primary'],
      ['Andante', 'btn'],
      ['Largo', 'btn'],
    ]);
    // The ListView: its items, the first current
    const list = dialog.querySelector<HTMLElement>('.pw-qml-list')!;
    const rows = () => [...list.querySelectorAll('.pw-qml-item')].map((r) => [r.textContent, r.getAttribute('aria-current')]);
    expect(rows()).toEqual([
      ['1. Allegro', 'true'],
      ['2. Andante', null],
      ['3. Largo', null],
    ]);
    expect(list.style.height).toBe('96px');
    // The Canvas: its onPaint after the window opened, drawn here
    const canvas = dialog.querySelector<HTMLCanvasElement>('canvas.pw-qml-canvas')!;
    expect(canvas.style.width).toBe('300px');
    expect(drawn).toContainEqual(['fillRect', 0, 0, 100, 24]);

    // "Andante" in the Repeater: picked = index, in the worker; the root's onPickedChanged (changes++, the canvas
    // repainted); the list follows (currentIndex: picked), and the label of marking()
    drawn.length = 0;
    buttons()[1].click();
    await settle();
    expect(labels()).toEqual(['Marking: Andante', 'Changes: 1']);
    expect(buttons().map((b) => b.className)).toEqual(['btn', 'btn primary', 'btn']);
    expect(rows().map((r) => r[1])).toEqual([null, 'true', null]);
    expect(drawn).toContainEqual(['fillRect', 0, 0, 200, 24]);

    // The list's third item clicked: its MouseArea (list.currentIndex = index), then the list's onCurrentIndexChanged
    // (picked = currentIndex)
    list.querySelectorAll<HTMLElement>('.pw-qml-item')[2].querySelector<HTMLElement>('.pw-qml-press')!.click();
    await settle();
    expect(runs.some((r) => /__leveScope\("__ilist_2"\).*list\.currentIndex = index/s.test(r.accept))).toBe(true);
    expect(labels()).toEqual(['Marking: Largo', 'Changes: 2']);
    // The arrow keys move the list's current item
    list.focus();
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await settle();
    expect(rows().map((r) => r[1])).toEqual([null, 'true', null]);
    expect(labels()).toEqual(['Marking: Andante', 'Changes: 3']);
  });

  it("opens a text with its FileDialog, reads it with FileIO, and saves the marking with the other one's", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const clicked: HTMLInputElement[] = [];
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      clicked.push(this);
    });
    const downloads: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    const runs: { accept: string; ids: Record<string, Record<string, unknown>> }[] = [];
    openQmlWindow(partsQml(), 'My Window Parts', worker(partsQml(), runs), 'parts');
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    const button = (text: string) => [...dialog.querySelectorAll<HTMLButtonElement>('button.btn')].find((b) => b.textContent === text)!;
    // "Open text…": only openDialog.open(), so the browser's file dialog opens on the click, for text files
    button('Open text…').click();
    expect(clicked).toHaveLength(1);
    expect([clicked[0].type, clicked[0].accept, clicked[0].multiple]).toEqual(['file', '.txt', false]);
    const text = new File(['presto\n'], 'tempo.txt', { type: 'text/plain' });
    Object.defineProperty(clicked[0], 'files', { value: [text] });
    clicked[0].dispatchEvent(new Event('change'));
    await settle();
    // Its onAccepted: textFile.source = selectedFile, loaded = textFile.read().trim()
    const last = runs[runs.length - 1];
    expect(last.ids.openDialog).toMatchObject({ selectedFile: 'file:///tempo.txt', fileUrl: 'file:///tempo.txt' });
    expect(dialog.querySelector('.pw-qml-label')!.textContent).toBe('Marking: Allegro presto');
    // "Save marking…": no save dialog in this browser, so the file is downloaded with the plugin's name
    button('Save marking…').click();
    await settle();
    expect(runs[runs.length - 1].ids.saveDialog).toMatchObject({ selectedFile: 'file:///My Window Parts.txt' });
    expect(downloads).toEqual(['My Window Parts.txt']);
    click.mockRestore();
  });
});

// Item L10q10: what the window of a user's plugin did not draw: in a Canvas, a text in the path, drawImage,
// putImageData and getImageData (qmlCanvas.ts, and the worker's context); in a ListView, its header, footer, sections
// and highlight; a group of properties (section { … }) read as its dotted names
describe('openQmlWindow, item L10q10', () => {
  const listQml = (): string => readFileSync(`${fixtures}/My Canvas List/mycanvaslist.qml`, 'utf8');
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
  const worker = (qml: string) => async (accept: string, ids: Record<string, unknown>, more: object) => {
    let back: Record<string, unknown> | null = null;
    const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
    runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = b));
    return back;
  };
  /** A 2D context that keeps its calls */
  const recorder = (calls: unknown[][]): CanvasRenderingContext2D =>
    new Proxy({ font: '10px sans-serif' } as Record<string, unknown>, {
      get: (target, name) =>
        name in target
          ? target[name as string]
          : name === 'createImageData'
            ? (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
            : (...args: unknown[]) => void calls.push([name, ...args]),
      set: (target, name, value) => {
        target[name as string] = value;
        calls.push(['=', name, value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
  beforeEach(() => {
    document.body.replaceChildren();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  });
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it('reads a group of properties as its dotted names', () => {
    const file = parseQml('import QtQuick 2.15\nListView {\n  section { property: "family"; criteria: ViewSection.FirstCharacter; delegate: Text { text: section } }\n  anchors { fill: parent }\n}')!;
    expect([...file.root.props]).toEqual([
      ['section.property', '"family"'],
      ['section.criteria', 'ViewSection.FirstCharacter'],
      ['anchors.fill', 'parent'],
    ]);
    expect(typeName(file.root.objects.get('section.delegate')!)).toBe('Text');
    expect(file.root.children).toEqual([]);
  });

  it("keeps a canvas's pictures, its image data and its loadImage in the worker", () => {
    let back: Record<string, unknown> = {};
    const ids = {
      art: { canvas: true, width: 20, height: 10, __paint: [], __ctx: {}, __loaded: ['b.png'] },
      other: { canvas: true, width: 5, height: 5, __paint: [], __ctx: {} },
      pic: { __image: true, source: 'c.png' },
      box: {},
    };
    const accept = [
      'with (art) { var ctx = getContext("2d"); ctx.beginPath(); ctx.text("Ab", 4, 8); ctx.fill();',
      'var d = ctx.createImageData(2, 1); d.data[0] = 255; d.data[7] = 9; box.size = [d.width, d.height, d.data.length, ctx.createImageData(d).data.length];',
      'ctx.putImageData(d, 1, 2); ctx.putImageData(d, 1, 2, 0, 0, 2, 1);',
      'ctx.drawImage("b.png", 1, 2); ctx.drawImage(other, 0, 0, 5, 5); ctx.drawImage(pic, 0, 0); ctx.drawImage(d, 3, 4);',
      'loadImage("a.png"); box.loaded = [isImageLoaded("b.png"), isImageLoaded("a.png"), isImageLoading("a.png")];',
      // (no OffscreenCanvas here: what getImageData reads is empty, of its size)
      'var px = ctx.getImageData(0, 0, 2, 2); box.read = [px.width, px.height, px.data.length]; }',
    ].join('\n');
    runPlugin({ source: 'import MuseScore 3.0\nMuseScore {\n}', qml: true, func: '__leveAccept', accept, ids, rootNames: [] }, ask, quiet, () => {}, (b) => (back = b));
    const data = { __data: [2, 1, btoa(String.fromCharCode(255, 0, 0, 0, 0, 0, 0, 9))] };
    expect((back.art as { __paint: unknown[] }).__paint).toEqual([
      ['beginPath'],
      ['text', 'Ab', 4, 8],
      ['fill'],
      ['putImageData', data, 1, 2],
      ['putImageData', data, 1, 2, 0, 0, 2, 1],
      ['drawImage', { __url: 'b.png' }, 1, 2],
      ['drawImage', { __item: 'other' }, 0, 0, 5, 5],
      ['drawImage', { __url: 'c.png' }, 0, 0],
      ['drawImage', data, 3, 4],
    ]);
    expect(back.art).toMatchObject({ __load: ['a.png'] });
    expect(back.box).toMatchObject({ size: [2, 1, 8, 8], loaded: [true, false, true], read: [2, 2, 16] });
  });

  it('draws a text in the path when it is filled or stroked, a picture, and putImageData only with its dirty rectangle', () => {
    const calls: unknown[][] = [];
    const scratches: unknown[][][] = [];
    const r: Replay = {
      gradients: new Map(),
      ratio: 2,
      texts: [],
      picture: (source) => ((source as { __url?: string }).__url === 'b.png' ? { image: 'B' as unknown as CanvasImageSource, width: 48, height: 40, scale: 1 } : (source as { __item?: string }).__item === 'o' ? { image: 'O' as unknown as CanvasImageSource, width: 5, height: 5, scale: 2 } : null),
      scratch: (w, h) => {
        const kept: unknown[][] = [['size', w, h]];
        scratches.push(kept);
        return { canvas: `S${scratches.length}` as unknown as CanvasImageSource, context: recorder(kept) };
      },
    };
    const data = { __data: [4, 2, btoa('\0'.repeat(32))] };
    replay(recorder(calls), [
      ['=', 'font', 'bold 28px sans-serif'],
      ['beginPath'],
      ['text', 'Ab', 4, 40],
      ['=', 'font', '12px serif'],
      ['rect', 0, 0, 2, 2],
      ['fill'],
      ['stroke'],
      ['beginPath'],
      ['fill'],
      ['drawImage', { __url: 'b.png' }, 80, 6],
      ['drawImage', { __url: 'x.png' }, 80, 6],
      ['drawImage', { __item: 'o' }, 1, 2, 3, 4],
      ['drawImage', { __item: 'o' }, 1, 1, 2, 2, 0, 0, 4, 4],
      ['putImageData', data, 1, 2],
      ['putImageData', data, 10, 20, 1, 0, 9, 9],
    ], r);
    const drawn = calls.filter(([name]) => name !== '=' && name !== 'save' && name !== 'restore');
    expect(drawn).toEqual([
      ['beginPath'],
      ['rect', 0, 0, 2, 2],
      ['fill'],
      ['fillText', 'Ab', 4, 40],
      ['stroke'],
      ['strokeText', 'Ab', 4, 40],
      ['beginPath'],
      ['fill'],
      ['drawImage', 'B', 0, 0, 48, 40, 80, 6, 48, 40],
      ['drawImage', 'O', 0, 0, 10, 10, 1, 2, 3, 4],
      ['drawImage', 'O', 2, 2, 4, 4, 0, 0, 4, 4],
      // (the dirty part, 3 by 2 from x 1, copied, then drawn from (1, 0) of the copy, as Qt does)
      ['drawImage', 'S2', 1, 0, 3, 2, 10, 20, 3, 2],
    ]);
    // (the text in the font it was added with, on the baseline at its x)
    expect(calls.slice(calls.findIndex((c) => c[0] === 'fillText') - 3, calls.findIndex((c) => c[0] === 'fillText'))).toEqual([
      ['=', 'font', 'bold 28px sans-serif'],
      ['=', 'textAlign', 'left'],
      ['=', 'textBaseline', 'alphabetic'],
    ]);
    expect(scratches[1]).toEqual([['size', 3, 2], ['drawImage', 'S1', -1, -0]]);
  });

  it('draws My Canvas List: the header, the sections, the footer and the highlight of its list', async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const calls: unknown[][] = [];
    (HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () => recorder(calls);
    openQmlWindow(listQml(), 'My Canvas List', worker(listQml()), 'canvas-list', async (path) => `blob:${path}`);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    const list = dialog.querySelector<HTMLElement>('.pw-qml-list')!;
    expect([...list.children].map((e) => [e.className, e.textContent])).toEqual([
      ['pw-qml-list-part', 'Instruments'],
      ['pw-qml-list-part pw-qml-section', 'Woodwinds'],
      ['pw-qml-item pw-qml-current', 'Flute'],
      ['pw-qml-item', 'Oboe'],
      ['pw-qml-list-part pw-qml-section', 'Brass'],
      ['pw-qml-item', 'Horn'],
      ['pw-qml-item', 'Trumpet'],
      ['pw-qml-list-part', '4 instruments'],
      ['pw-qml-highlight', ''],
    ]);
    expect(list.classList.contains('pw-qml-highlit')).toBe(true);
    // (the Rectangles' colors: the section's label, and the highlight's with its radius)
    expect(list.querySelector<HTMLElement>('.pw-qml-section > *')!.style.background).toBe('rgb(221, 227, 240)');
    const highlight = list.querySelector<HTMLElement>('.pw-qml-highlight > *')!;
    expect([highlight.style.background, highlight.style.borderRadius]).toEqual(['rgb(255, 216, 168)', '4px']);
    expect(list.querySelector('.pw-qml-highlight')!.getAttribute('aria-hidden')).toBe('true');
    // The canvas's onPaint: the text in its path, filled; its putImageData; the picture asked for (not loaded here)
    expect(calls).toContainEqual(['fillText', 'Ab', 4, 40]);
    expect(calls.some((c) => c[0] === 'drawImage')).toBe(true);
    // A click on "Horn": the current item and the highlight follow
    list.querySelectorAll<HTMLElement>('.pw-qml-item')[2].querySelector<HTMLElement>('.pw-qml-press')!.click();
    await settle();
    expect(list.querySelector('.pw-qml-item[aria-current="true"]')!.textContent).toBe('Horn');
    expect(list.querySelector<HTMLElement>('.pw-qml-highlight')!.hidden).toBe(false);
  });
});

// Item L10q11: a ListModel that the script changes in the worker (listModel), the lists that show it made again; a
// Canvas's toDataURL (the PPM and BMP as the prototype's Qt wrote them for My List Model's canvas); a ListView's
// headerItem, footerItem and highlightItem, its section.labelPositioning, and its highlight's speed (smoothedMs)
describe('openQmlWindow, item L10q11', () => {
  const modelQml = (): string => readFileSync(`${fixtures}/My List Model/mylistmodel.qml`, 'utf8');
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
  const worker = (qml: string) => async (accept: string, ids: Record<string, unknown>, more: object) => {
    let back: Record<string, unknown> | null = null;
    const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
    runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = b));
    return back;
  };
  beforeEach(() => {
    document.body.replaceChildren();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    (HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () =>
      new Proxy({} as Record<string, unknown>, { get: (target, name) => (name in target ? target[name as string] : () => undefined) });
  });
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it("changes a ListModel as Qt's does, with Qt's warnings for a bad index", async () => {
    const { listModel } = await import('../../leve/src/pluginControls');
    const warnings: string[] = [];
    const { model, items } = listModel([{ name: 'A' }, { name: 'B' }], (w) => warnings.push(w));
    const m = model as Record<string, (...a: unknown[]) => unknown> & { count: number };
    m.append([{ name: 'C' }, { name: 'D' }]);
    m.insert(0, { name: 'Z' });
    m.setProperty(1, 'name', 'A2');
    m.remove(2);
    m.move(0, 2, 1);
    (m.get(0) as Record<string, unknown>).name = 'first';
    m.set(m.count, { name: 'E' });
    m.set(0, { extra: 1 });
    // (item L10q12: a role the others were not given reads as its type's empty value)
    expect(items()).toEqual([{ name: 'first', extra: 1 }, { name: 'C', extra: 0 }, { name: 'Z', extra: 0 }, { name: 'D', extra: 0 }, { name: 'E', extra: 0 }]);
    expect([m.count, m.get(5), m.get(-1)]).toEqual([5, undefined, undefined]);
    m.remove(4, 2);
    m.insert(9, { name: 'x' });
    m.setProperty(5, 'name', 'x');
    m.append(3);
    m.move(0, 4, 2);
    m.sync();
    expect(warnings).toEqual([
      'remove: indices [4 - 6] out of range [0 - 5]',
      'insert: index 9 out of range',
      'set: index 5 out of range',
      'append: value is not an object',
      'move: out of range',
      'List sync() can only be called from a WorkerScript',
    ]);
    m.clear();
    expect([m.count, JSON.stringify(m)]).toEqual([0, '[]']);
  });

  it("writes a canvas's pixels as Qt's PPM, BMP and PNG writers (the prototype's toDataURL for My List Model)", async () => {
    const { imageDataUrl } = await import('../../leve/src/qmlImageWriters');
    const { inflateSync } = await import('node:zlib');
    // (red, green, blue over red, green and nothing: My List Model's canvas)
    const image = { width: 3, height: 2, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 0]) };
    expect(imageDataUrl(image, 'image/x-portable-pixmap')).toBe('data:image/x-portable-pixmap;base64,UDYKMyAyCjI1NQr/AAAA/wAAAP//AAAA/wAAAAA=');
    expect(imageDataUrl(image, 'IMAGE/BMP')).toBe('data:image/bmp;base64,Qk1OAAAAAAAAADYAAAAoAAAAAwAAAAIAAAABABgAAAAAABgAAADEDgAAxA4AAAAAAAAAAAAAAAD/AP8AAAAAAAAAAAD/AP8A/wAAAAAA');
    expect([imageDataUrl(image, 'image/gif'), imageDataUrl(null), imageDataUrl({ width: 0, height: 0, data: new Uint8ClampedArray() })]).toEqual(['data:,', 'data:,', 'data:,']);
    const png = Buffer.from(imageDataUrl(image).replace('data:image/png;base64,', ''), 'base64');
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]]).toEqual([3, 2, 8, 6]);
    const idat = png.indexOf('IDAT');
    const raw = inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
    expect([...raw]).toEqual([0, ...image.data.subarray(0, 12), 0, ...image.data.subarray(12)]);
  });

  it("gives a ListView's highlight Qt's time to move (SmoothedAnimation)", async () => {
    const { smoothedMs } = await import('../../leve/src/qmlWindow');
    expect([smoothedMs(40, 400, -1), smoothedMs(-40, 200, -1), smoothedMs(400, 400, 500), smoothedMs(400, -1, 250), smoothedMs(40, -1, -1), smoothedMs(0, 400, -1)]).toEqual([100, 200, 500, 250, 0, 0]);
  });

  it("runs My List Model: its ListModel changed in the worker, the list made again, the headerItem and toDataURL", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    openQmlWindow(modelQml(), 'My List Model', worker(modelQml()), 'list-model', async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    const list = dialog.querySelector<HTMLElement>('.pw-qml-list')!;
    const shown = () => [...list.children].filter((e) => !e.classList.contains('pw-qml-sticky') && !e.classList.contains('pw-qml-highlight')).map((e) => e.textContent);
    expect(shown()).toEqual(['Instruments', 'Woodwinds', 'Flute', 'Oboe', 'Clarinet', 'Brass', 'Horn', 'Trumpet', 'Trombone', 'Strings', 'Violin', 'Cello', '8 instruments']);
    // (CurrentLabelAtStart: one label for each section, kept hidden until the list scrolls)
    expect([...list.querySelectorAll<HTMLElement>('.pw-qml-sticky')].map((e) => [e.textContent, e.hidden])).toEqual([
      ['Woodwinds', true],
      ['Brass', true],
      ['Strings', true],
    ]);
    [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Change')!.click();
    await settle();
    expect(dialog.textContent).toContain('Changes: 9 Alto flute! Harp 9 true');
    expect(shown()).toEqual(['Instruments', 'Woodwinds', 'Alto flute!', 'Piccolo', 'Bass clarinet', 'Brass', 'Horn', 'Trumpet', 'Trombone', 'Strings', 'Violin', 'Cello', 'Harp', '9 instruments']);
    expect(quiet.warn).toHaveBeenCalledWith('[plugin]', 'ListModel: remove: indices [42 - 43] out of range [0 - 9]');

    // In the worker: the list's headerItem and footerItem, and the canvas's picture as the page drew it (item L10q12:
    // with the image writers the worker loads first)
    const { setImageWriters } = await import('../../leve/src/pluginControls');
    setImageWriters(await import('../../leve/src/qmlImageWriters'));
    let back: Record<string, unknown> = {};
    runPlugin(
      {
        source: modelQml(), qml: true, func: '__leveAccept', title: 'T', rootNames: [],
        parts: { list: { type: 'ListView', kind: 'list', parent: null, template: 0 } },
        templates: [{ list: true, parts: [] }],
        accept: 'out.text = list.headerItem.text + "|" + list.footerItem.text + "|" + (list.highlightItem !== null) + "|" + list.model.count + "|" + swatch.toDataURL("image/x-portable-pixmap")',
        ids: {
          out: { text: '' },
          instruments: { listModel: true, items: [{ name: 'A' }] },
          list: { highlightFollowsCurrentItem: true, __model: 'instruments', __header: 'h', __footer: 'f', __highlight: 'l', count: 0 },
          h: { text: 'Head' }, f: { text: 'Foot' }, l: {},
          swatch: { canvas: true, width: 1, height: 1, __paint: [['=', 'fillStyle', '#ff0000'], ['fillRect', 0, 0, 1, 1]], __ctx: {} },
        },
      },
      ask, quiet, () => {}, (b) => (back = b),
    );
    // (no OffscreenCanvas here: the pixels are not read, so the PPM's one pixel is empty; e2e reads them)
    expect((back.out as { text: string }).text).toBe('Head|Foot|true|1|data:image/x-portable-pixmap;base64,UDYKMSAxCjI1NQoAAAA=');
    expect(back.list).not.toHaveProperty('model');
  });
});

describe('openQmlWindow, item L10q12', () => {
  const rolesQml = (): string => readFileSync(`${fixtures}/My Roles/myroles.qml`, 'utf8');
  /** The staff text My Roles wrote in the prototype (.cache/leve/l10q12/proto.mjs), split at " | " */
  const prototype = (): string[] => /<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(readFileSync('tests/fixtures/plugins/roles-flute-proto.mscx', 'utf8'))![1].split(' | ');
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
  beforeEach(() => {
    document.body.replaceChildren();
    quiet.warn.mockClear();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    (HTMLCanvasElement.prototype as unknown as { getContext: () => unknown }).getContext = () =>
      new Proxy({} as Record<string, unknown>, { get: (target, name) => (name in target ? target[name as string] : () => undefined) });
  });
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it("writes a canvas's pixels as Qt's JPEG and XPM writers, and TIFF as the app without a TIFF writer (My Roles)", async () => {
    const { imageDataUrl } = await import('../../leve/src/qmlImageWriters');
    // (My Roles's canvas: white, blue, orange and green rectangles; two columns left transparent at the top)
    const data = new Uint8ClampedArray(19 * 17 * 4);
    const fill = (x: number, y: number, w: number, h: number, rgb: number[]) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([...rgb, 255], (j * 19 + i) * 4);
    };
    fill(0, 0, 17, 17, [255, 255, 255]);
    fill(2, 3, 9, 7, [0x1f, 0x3e, 0x9e]);
    fill(8, 6, 11, 11, [0xff, 0x88, 0x00]);
    fill(0, 12, 5, 5, [0x20, 0xc0, 0x40]);
    const image = { width: 19, height: 17, data };
    const [, , , , jpeg, tiff, xpm] = prototype();
    expect(imageDataUrl(image, 'image/jpeg')).toBe(jpeg);
    expect(imageDataUrl(image, 'image/tiff')).toBe(tiff);
    expect(imageDataUrl(image, 'image/xpm')).toBe(xpm);
    expect(tiff).toBe('data:image/tiff;base64,');
    // (a half-transparent pixel: its colour premultiplied, as the canvas's QImage keeps it)
    const half = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 128]) };
    expect(Buffer.from(imageDataUrl(half, 'image/xpm').split(',')[1], 'base64').toString()).toContain('". c #800000"');
  });

  it("keeps a ListModel's roles in the type they were made with, unless dynamicRoles (the prototype's warnings)", async () => {
    const { listModel } = await import('../../leve/src/pluginControls');
    const warnings: string[] = [];
    type Model = Record<string, (...a: unknown[]) => unknown> & { count: number };
    const fixed = listModel([], (w) => warnings.push(w)).model as Model;
    const loose = listModel([], (w) => warnings.push(w), true).model as Model;
    // (My Roles's Roles button)
    fixed.append({ a: 1, b: 'x' });
    fixed.append({ a: 'two', c: true });
    fixed.setProperty(0, 'a', '5');
    fixed.setProperty(0, 'b', 3);
    (fixed.get(1) as Record<string, unknown>).b = 4;
    fixed.setProperty(0, 'c', true);
    fixed.set(0, { c: null });
    loose.append({ a: 1 });
    loose.append({ a: 'two', c: true });
    loose.setProperty(0, 'a', '5');
    const f = (i: number) => fixed.get(i) as Record<string, unknown>;
    const l = (i: number) => loose.get(i) as Record<string, unknown>;
    const typed = [fixed.count, f(0).a, typeof f(0).a, f(0).b, f(1).a, f(1).b === '', f(0).c, f(1).c, l(0).a, typeof l(0).a, l(1).a, l(0).c === undefined, l(1).c].join(' ');
    expect(typed).toBe(prototype()[0]);
    expect(warnings).toEqual([
      "Can't assign to existing role 'a' of different type [String -> Number]",
      "Can't assign to existing role 'a' of different type [String -> Number]",
      "Can't assign to existing role 'b' of different type [Number -> String]",
    ]);
    // (the rest, by qqmllistmodel.cpp: a null member of a new item, null given alone, the roles kept for the next run;
    // item L10q13: an array given alone makes a role that is a list, with no ListModel, as the prototype)
    fixed.append({ d: null });
    fixed.setProperty(0, 'e', [1]);
    fixed.setProperty(0, 'g', null);
    expect(warnings.slice(3)).toEqual(['d is null. Adding an object with a null member does not create a role for it.', "Can't create role for unsupported data type"]);
    expect(['e' in f(0), f(0).e]).toEqual([true, undefined]);
    const again = listModel([{ a: 7 }], () => {}, false, [['a', 'Number'], ['z', 'Bool']]);
    expect(again.items()).toEqual([{ a: 7, z: false }]);
    expect(again.roles()).toEqual([['a', 'Number'], ['z', 'Bool']]);
  });

  it("runs My Roles: a delegate writes its model's roles, and the list's currentSection", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let back: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: rolesQml(), qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = b));
      return back;
    };
    openQmlWindow(rolesQml(), 'My Roles', run, 'roles', async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    expect(dialog.textContent).toContain('Section: Woodwinds');
    const list = dialog.querySelector<HTMLElement>('.pw-qml-list')!;
    const rows = () => [...list.querySelectorAll<HTMLElement>('[role="listitem"]')].map((e) => e.textContent);
    expect(rows().slice(0, 3)).toEqual(['Flute 1', 'Oboe 1', 'Clarinet 2']);
    list.querySelector<HTMLElement>('[role="listitem"] .pw-qml-press')!.click();
    await settle();
    expect(rows().slice(0, 3)).toEqual(['Flute* 7', 'Oboe 1', 'Clarinet 2']);
    expect(quiet.warn).toHaveBeenCalledWith('[plugin]', "ListModel: Can't assign to existing role 'desks' of different type [String -> Number]");
    [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Roles')!.click();
    await settle();
    expect(dialog.textContent).toContain(`Typed: ${prototype()[0]}`);
  });
});

describe('openQmlWindow, item L10q13', () => {
  const nestedQml = (): string => readFileSync(`${fixtures}/My Nested/mynested.qml`, 'utf8');
  /** The staff text My Nested wrote in the prototype (.cache/leve/l10q13/proto.mjs), split at " | " */
  const prototype = (): string[] =>
    /<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(readFileSync('tests/fixtures/plugins/nested-flute-proto.mscx', 'utf8'))![1].replace(/&quot;/g, '"').split(' | ');
  const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
  type Model = Record<string, (...a: unknown[]) => unknown> & { count: number };
  beforeEach(() => {
    document.body.replaceChildren();
    quiet.warn.mockClear();
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  });
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it("makes a role that is a list a ListModel in each item, and keeps dates and addresses for the next run (My Nested's Nested)", async () => {
    const { listModel } = await import('../../leve/src/pluginControls');
    const warnings: string[] = [];
    const warn = (w: string) => warnings.push(w);
    // (My Nested's ListModels as the page gives them: each ListElement's roles last to first, the empty values filled)
    const families = listModel(
      [
        { members: [{ desks: 2, part: 'Flute' }, { desks: 1, part: 'Oboe' }], name: 'Woodwinds' },
        { members: [{ desks: 0, part: 'Horn' }], name: 'Brass' },
        { members: [], name: 'Strings' },
      ],
      warn,
    ).model as Model;
    const stamps = listModel([], warn);
    const s = stamps.model as Model;
    const at = (m: Model, i: number) => m.get(i) as Record<string, unknown>;
    const inner = (i: number) => at(families, i).members as Model;
    // (My Nested's Nested button)
    const woodwinds = inner(0);
    woodwinds.append({ part: 'Piccolo', desks: 1 });
    woodwinds.setProperty(1, 'desks', 3);
    at(inner(1), 0).part = 'Horn in F';
    families.append({ name: 'Keys', members: [{ part: 'Piano' }, { part: 'Celesta', desks: 1 }, 5] });
    at(families, 2).members = [{ part: 'Violin' }, { part: 'Viola' }];
    at(families, 0).name = ['not', 'a', 'list'];
    s.append({ when: new Date(Date.UTC(2026, 11, 15, 12, 30)), link: new URL('https://example.com/score?id=7'), title: 'A' });
    s.append({ when: new Date(0), link: new URL('https://a.example/'), title: 'B' });
    s.setProperty(1, 'when', '2027-01-02T03:04:05Z');
    s.setProperty(1, 'link', 'https://b.example/x');
    s.setProperty(1, 'title', new Date(Date.UTC(2026, 0, 1)));
    s.setProperty(0, 'tags', ['x']);
    s.setProperty(1, 'extra', { a: 1 });
    const nested = [typeof at(s, 0).tags, typeof at(s, 1).tags, typeof at(s, 1).extra, woodwinds.count, at(woodwinds, 2).part, at(woodwinds, 1).desks, at(inner(1), 0).part,
      inner(3).count, at(inner(3), 1).desks, at(inner(3), 2).part === '', inner(2).count, at(inner(2), 1).part, JSON.stringify(at(families, 1)),
      typeof at(families, 0).members, at(families, 0).name, families.count].join(' ');
    expect(nested).toBe(prototype()[0]);
    expect(warnings).toEqual([
      "Can't assign to existing role 'name' of different type [String -> List]",
      "Can't assign to existing role 'when' of different type [String -> DateTime]",
      "Can't assign to existing role 'link' of different type [String -> Url]",
      "Can't assign to existing role 'title' of different type [DateTime -> String]",
    ]);
    // The next run: the items and the roles as the page keeps them (JSON), the dates and addresses made again
    const kept = JSON.parse(JSON.stringify({ items: stamps.items(), roles: stamps.roles() })) as { items: unknown; roles: unknown };
    const again = listModel(kept.items, warn, false, kept.roles).model as Model;
    const [a, b] = [at(again, 0), at(again, 1)];
    expect([again.count, typeof a.when, a.when instanceof Date, (a.when as Date).getTime(), String(a.link), JSON.stringify(a.link), (b.when as Date).toISOString(), String(b.link)]).toEqual([
      2, 'object', true, 1797337800000, 'https://example.com/score?id=7', '"https://example.com/score?id=7"', '2027-01-02T03:04:05.000Z', 'https://b.example/x',
    ]);
    // (a date read is a copy, as a QDateTime is; a text that is not a date, an invalid one)
    (a.when as Date).setFullYear(2000);
    again.setProperty(0, 'when', 'next week');
    expect([(at(again, 0).when as Date).getTime(), (b.when as Date).getTime()]).toEqual([NaN, Date.UTC(2027, 0, 2, 3, 4, 5)]);
    // (with dynamicRoles, an array is a ListModel too)
    const loose = listModel([{ list: [{ x: 1 }] }], warn, true).model as Model;
    at(loose, 0).other = [{ y: 2 }, { y: 3 }];
    expect([(at(loose, 0).list as Model).count, ((at(loose, 0).other as Model).get(1) as Record<string, unknown>).y, JSON.stringify(loose)]).toEqual([1, 3, '[{"list":[{"x":1}],"other":[{"y":2},{"y":3}]}]']);
  });

  it("runs My Nested: the lists in its ListModel's items, a nested delegate writing them, a JavaScript list's delegates writing modelData, dates and addresses in a later run", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let back: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: nestedQml(), qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
      return back;
    };
    openQmlWindow(nestedQml(), 'My Nested', run, 'nested', async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    const labels = () => [...dialog.querySelectorAll<HTMLElement>('.pw-qml-body *')].filter((e) => e.children.length === 0 && /^(- |\w+ \(\d+\)$)/.test(e.textContent ?? '')).map((e) => e.textContent);
    expect(labels()).toEqual(['Woodwinds (2)', '- Flute 2', '- Oboe 1', 'Brass (1)', '- Horn 0', 'Strings (0)']);
    expect(dialog.textContent).toContain('First: Flute');
    const button = (text: string) => [...dialog.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
    const press = (text: string) => [...dialog.querySelectorAll<HTMLElement>('.pw-qml-press')].find((e) => e.textContent === text)!;
    press('- Flute 2').click();
    await settle();
    button('p').click();
    await settle();
    button('n1').click();
    await settle();
    expect([button('p!'), button('n11'), button('mf')].every(Boolean)).toBe(true);
    button('Nested').click();
    await settle();
    // (as the prototype's window showed it, .cache/leve/l10q13/oracle/s8.png)
    expect(labels()).toEqual(['Woodwinds (3)', '- Flute 3', '- Oboe 3', '- Piccolo 1', 'Brass (1)', '- Horn in F 0', 'Strings (2)', '- Violin 0', '- Viola 0', 'Keys (3)', '- Piano 0', '- Celesta 1', '-  0']);
    expect(dialog.textContent).toContain(`Nested: ${prototype()[0]}`);
    button('Later').click();
    await settle();
    expect(dialog.textContent).toContain(`Later: ${prototype()[1]}`);
    expect(quiet.warn).toHaveBeenCalledWith('[plugin]', "ListModel: Can't assign to existing role 'name' of different type [String -> List]");
  });
});

describe('QmlDate and My Dates, item L10q14', () => {
  // (the texts depend on the time zone: the prototype's were taken in São Paulo and in Kolkata, .cache/leve/l10q14/proto.mjs)
  let zone: string | undefined;
  beforeAll(() => {
    zone = process.env.TZ;
    process.env.TZ = 'America/Sao_Paulo';
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  /** The staff texts My Dates wrote in the prototype (São Paulo): what the script read, and the date given to a text */
  const prototype = (): string[] =>
    [...readFileSync('tests/fixtures/plugins/dates-flute-proto.mscx', 'utf8').matchAll(/<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map((m) => m[1].replace(/&quot;/g, '"'));

  it("writes a date's texts as QML's JavaScript does, and leaves the app's Date as it is", async () => {
    const { QmlDate, qtDateString } = await import('../../leve/src/qmlValues');
    const at = (year: number, ...rest: number[]) => {
      const d = new QmlDate(2026, ...(rest as [number]));
      d.setFullYear(year);
      return d;
    };
    /** A date before the year 1, made in UTC (the local time Qt gives those years is not the browser's: item L10q15) */
    const early = (year: number) => {
      const d = new QmlDate(Date.UTC(2026, 0, 1, 12));
      d.setUTCFullYear(year);
      return d;
    };
    const d = new QmlDate(2026, 11, 15, 9, 30);
    const texts = (): string[] => [
      String(d), `${d}`, d + '', d.toDateString(), d.toTimeString(), d.toUTCString(), String(new QmlDate(2026, 11, 5, 23, 4, 5)), String(new QmlDate(1990, 0, 15, 12)),
      String(at(5, 0, 1)), early(0).toUTCString(), early(-44).toUTCString(), String(at(12345, 0, 1)), early(-44).toDateString(),
    ];
    expect(texts()).toEqual([
      'Tue Dec 15 09:30:00 2026 GMT-0300', 'Tue Dec 15 09:30:00 2026 GMT-0300', 'Tue Dec 15 09:30:00 2026 GMT-0300', 'Tue Dec 15 2026', '09:30:00', 'Tue Dec 15 12:30:00 2026 GMT',
      'Sat Dec 5 23:04:05 2026 GMT-0300', 'Mon Jan 15 12:00:00 1990 GMT-0200', 'Sat Jan 1 00:00:00 0005 GMT-0306', 'Sat Jan 1 12:00:00 -001 GMT', 'Sun Jan 1 12:00:00 -045 GMT',
      'Mon Jan 1 00:00:00 12345 GMT-0300', 'Sun Jan 1 -045',
    ]);
    const bad = new QmlDate(NaN);
    expect([String(bad), bad.toDateString(), bad.toTimeString(), bad.toUTCString(), (bad as unknown as { toGMTString: () => string }).toGMTString()]).toEqual(['Invalid Date', '', '', 'Invalid Date', 'Invalid Date']);
    // (Date() called as a function: the text of now; a QmlDate is a Date; toGMTString is toUTCString)
    expect((QmlDate as unknown as () => string)()).toMatch(/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d\d:\d\d:\d\d \d{4} GMT-0300$/);
    expect([d instanceof Date, d instanceof QmlDate, Object.prototype.toString.call(d), JSON.stringify(d), QmlDate.name, QmlDate.UTC(2026, 0, 1)]).toEqual([
      true, true, '[object Date]', '"2026-12-15T12:30:00.000Z"', 'Date', Date.UTC(2026, 0, 1),
    ]);
    const proto = QmlDate.prototype as unknown as Record<string, unknown>;
    expect(proto.toGMTString).toBe(proto.toUTCString);
    expect(qtDateString(new Date(0))).toBe('Wed Dec 31 21:00:00 1969 GMT-0300');
    // (the app's own Date writes as the browser does)
    expect(new Date(2026, 11, 15, 9, 30).toString()).not.toBe(String(d));
    // (in Kolkata, as the prototype there: a half hour, the offset after GMT with "+", the local mean time of the year 5)
    process.env.TZ = 'Asia/Kolkata';
    try {
      const k = new QmlDate(2026, 11, 15, 9, 30);
      expect([String(k), k.toUTCString(), String(at(5, 0, 1)), String(new QmlDate(Date.UTC(2026, 11, 15, 12, 30))), early(-44).toUTCString()]).toEqual([
        'Tue Dec 15 09:30:00 2026 GMT+0530', 'Tue Dec 15 04:00:00 2026 GMT', 'Sat Jan 1 00:00:00 0005 GMT+0553', 'Tue Dec 15 18:00:00 2026 GMT+0530', 'Sun Jan 1 12:00:00 -045 GMT',
      ]);
    } finally {
      process.env.TZ = 'America/Sao_Paulo';
    }
  });

  it('has the local time of the dates before the year 1 as the prototype, in four time zones (item L10q15)', async () => {
    // (Qt takes, out of the system's range, the offset of a year from 1970 to 1996 with the same calendar: -0200 in
    // a January like 1996's in São Paulo, and not the browser's local mean time; the same probe as the prototype's)
    const { QmlDate } = await import('../../leve/src/qmlValues');
    const oracle = new Map(
      readFileSync('tests/fixtures/plugins/dates-before-year-1-proto.txt', 'utf8').replace(/\r\n/g, '\n').split('== ').slice(1).map((b) => {
        const [zone, ...lines] = b.trim().split('\n');
        return [zone.replace('_', '/'), lines] as const;
      }),
    );
    const probe = (): string[] => {
      const utcAt = (y: number, m: number) => {
        const q = new QmlDate(Date.UTC(2026, m, 15, 12, 0, 0));
        q.setUTCFullYear(y);
        return q;
      };
      const show = (q: Date) =>
        [String(q), q.getTime(), `${q.getHours()}:${q.getMinutes()}:${q.getSeconds()}`, q.getDate(), q.getDay(), q.getFullYear(), q.getTimezoneOffset(), q.toDateString(), q.toTimeString()].join('|');
      const out: string[] = [];
      for (const y of [1, 0, -1, -4, -8, -12, -16, -32, -100, -1000]) out.push(`U${y}j=${show(utcAt(y, 0))}`, `U${y}l=${show(utcAt(y, 6))}`);
      const b = new QmlDate(Date.UTC(2026, 0, 1, 0, 0, 0));
      b.setUTCFullYear(1);
      out.push(`B0=${show(b)}`, `Bm=${show(new QmlDate(b.getTime() - 1))}`, `Bh=${show(new QmlDate(b.getTime() - 3600000))}`, `Bp=${show(new QmlDate(b.getTime() + 3600000 * 4))}`);
      const local = (year: number, ...rest: number[]) => {
        const d = new QmlDate(2026, ...(rest as [number]));
        d.setFullYear(year);
        return d;
      };
      for (const y of [1, 0, -4, -8]) out.push(`L${y}j=${show(local(y, 0, 15, 12))}`, `L${y}l=${show(local(y, 6, 15, 12))}`);
      out.push(`E23=${show(local(0, 11, 31, 23))}`, `E21=${show(local(0, 11, 31, 21))}`, `F1=${show(local(1, 0, 1, 0))}`, `F2=${show(local(1, 0, 1, 2))}`);
      out.push(`N=${show(new QmlDate(-4, 0, 15, 12))}`, `P=${show(new QmlDate('0000-06-01T12:00:00'))}`, `Pn=${show(new QmlDate('-000004-01-15T12:00:00'))}`);
      const changed = (y: number, change: (d: Date) => void) => {
        const d = utcAt(y, 0);
        change(d);
        return show(d);
      };
      out.push(`H=${changed(-4, (d) => d.setHours(5))}`, `M=${changed(-4, (d) => d.setMonth(6))}`, `D=${changed(0, (d) => d.setDate(40))}`, `T=${changed(-4, (d) => d.setMinutes(0))}`);
      out.push(`Now=${new QmlDate().getTimezoneOffset()}`);
      return out;
    };
    try {
      for (const zone of ['America/Sao_Paulo', 'America/New_York', 'Australia/Sydney', 'Asia/Kolkata']) {
        process.env.TZ = zone;
        expect([zone, ...probe()]).toEqual([zone, ...oracle.get(zone)!]);
      }
      // (parse reads a local ISO time the same way; setYear and getYear follow QV4's code, from +0 for an invalid date
      // and 0 to 99 as 1900 to 1999)
      process.env.TZ = 'America/Sao_Paulo';
      expect(QmlDate.parse('-000004-01-15T12:00:00')).toBe(-62292189600000);
      const y = new QmlDate(NaN) as Date & { setYear: (y: number) => number; getYear: () => number };
      y.setYear(-4);
      expect([y.getTime(), y.getYear(), String(y)]).toEqual([-62293442400000, -1904, 'Mon Jan 1 00:00:00 -005 GMT-0200']);
      y.setYear(5);
      expect(String(y)).toBe('Sun Jan 1 00:00:00 1905 GMT-0306');
    } finally {
      process.env.TZ = 'America/Sao_Paulo';
    }
  });

  it("gives an element's text a date as the prototype writes it (QVariant's local ISO text)", async () => {
    const { QmlDate } = await import('../../leve/src/qmlValues');
    const { encodeValue } = await import('../../leve/src/pluginRuntime');
    expect(encodeValue(new QmlDate(2026, 11, 15, 9, 30))).toBe(`s:${prototype()[1]}`);
    expect(encodeValue(new QmlDate(NaN))).toBe('s:');
  });

  it.each([
    ['My Locale Dates', 'the texts of its dates in the language (item L10q16)', 'mylocaledates.qml', 'dates-locale-proto.txt', ['More', 'Go', 'Data'], 477],
    ['My Locale Numbers', 'its numbers and money, the rest of Qt.locale(), and the dates it reads (item L10q18)', 'mylocalenumbers.qml', 'numbers-locale-proto.txt', ['Read', 'Locales', 'Numbers'], 568],
  ])('runs %s: %s as the prototype, in four time zones and two languages', async (plugin, _, file, fixture, buttons, count) => {
    // (the prototype's staff texts, .cache/leve/l10q16/proto2.mjs and l10q18/: every line in English in São Paulo, and of
    // the other zones and of Portuguese the lines that are others)
    const sections = readFileSync(`tests/fixtures/plugins/${fixture}`, 'utf8').replace(/\r\n/g, '\n').split(/^== /m).slice(1).map((s) => {
      const [head, ...lines] = s.replace(/\n$/, '').split('\n');
      const [lang, zone] = head.split(' ');
      return { lang, zone, lines };
    });
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const { localeTables, setLocaleTables, setQmlLanguage } = await import('../../leve/src/qmlLocale');
    setLocaleTables(await localeTables());
    const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const qml = readFileSync(`${fixtures}/${plugin}/${file}`, 'utf8');
    const settle = async () => {
      for (let i = 0; i < 12; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    /** What each button writes, the window opened for each as in the prototype */
    const texts = async (lang: string): Promise<string[]> => {
      const all: string[] = [];
      for (const name of buttons) {
        document.body.replaceChildren();
        let root: Record<string, unknown> = {};
        const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
          let back: Record<string, unknown> | null = null;
          const args = JSON.parse(JSON.stringify({ source: qml, lang, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
          runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
          root = ((back as Record<string, unknown> | null)?.__root as Record<string, unknown>) ?? root;
          return back;
        };
        setQmlLanguage(lang);
        openQmlWindow(qml, plugin, run, plugin, async () => null);
        await settle();
        [...document.querySelectorAll<HTMLElement>('dialog.pw-qml button')].find((b) => b.textContent === name)!.click();
        await settle();
        all.unshift(...(root.out as string[]));
      }
      return all;
    };
    try {
      const base = sections[0].lines;
      expect(base).toHaveLength(count);
      for (const { lang, zone, lines } of sections) {
        process.env.TZ = zone;
        const mine = await texts(lang);
        expect([lang, zone, ...(lines === base ? mine : mine.filter((l, i) => l !== base[i]))]).toEqual([lang, zone, ...lines]);
      }
    } finally {
      process.env.TZ = 'America/Sao_Paulo';
      setQmlLanguage('en_US');
    }
  }, 30_000);

  it("has the short texts in an extension's JavaScript, whose engine has no QQmlDateExtension (item L10q16, by Qt's code)", () => {
    const said: unknown[] = [];
    const log = { log: (...a: unknown[]) => void said.push(a.at(-1)), warn: vi.fn(), error: vi.fn() };
    const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
    const source = 'function main() { var d = new Date(2026, 11, 15, 9, 30); console.log([d.toLocaleString(), d.toLocaleDateString(), d.toLocaleTimeString()].join("|")); }';
    for (const lang of ['en_US', 'pt_BR', 'ja']) runPlugin({ source, func: 'main', lang }, ask, log);
    expect(said).toEqual(['12/15/26 9:30\u202fAM|12/15/26|9:30\u202fAM', '15/12/2026 09:30|15/12/2026|09:30', '2026/12/15 9:30|2026/12/15|9:30']);
  });

  it("has JavaScript's own numbers in an extension's JavaScript, and leaves the app's as they were (item L10q18, by Qt's code)", () => {
    const own = [(1234.5).toLocaleString('de'), 'a'.localeCompare('B', 'en')];
    const said: unknown[] = [];
    const log = { log: (...a: unknown[]) => void said.push(a.at(-1)), warn: vi.fn(), error: vi.fn() };
    const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
    const text = 'console.log([(1234.5).toLocaleString(), typeof Number.fromLocaleString, typeof (1).toLocaleCurrencyString, typeof Date.fromLocaleString, "a".localeCompare("B")].join("|"))';
    runPlugin({ source: `function main() { ${text} }`, func: 'main', lang: 'pt_BR' }, ask, log);
    runPlugin({ source: `import MuseScore 3.0\nMuseScore {\n  onRun: { ${text} }\n}\n`, func: 'main', lang: 'pt_BR', qml: true }, ask, log);
    expect(said).toEqual(['1234.5|undefined|undefined|undefined|31', '1.234,5|function|function|function|31']);
    expect([(1234.5).toLocaleString('de'), 'a'.localeCompare('B', 'en')]).toEqual(own);
    expect(own).toEqual(['1.234,5', -1]);
    expect([(Number as unknown as { fromLocaleString?: unknown }).fromLocaleString, (1 as unknown as { toLocaleCurrencyString?: unknown }).toLocaleCurrencyString]).toEqual([undefined, undefined]);
  });

  it('runs My Dates: the texts of its dates in the script, in the bindings and from its ListModel in a later run, as the prototype', async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
    document.body.replaceChildren();
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const qml = readFileSync(`${fixtures}/My Dates/mydates.qml`, 'utf8');
    let root: Record<string, unknown> = {};
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let back: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
      root = ((back as Record<string, unknown> | null)?.__root as Record<string, unknown>) ?? root;
      return back;
    };
    const settle = async () => {
      for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    openQmlWindow(qml, 'My Dates', run, 'dates', async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')).toBeNull();
    const button = (text: string) => [...dialog.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
    const [seen, later, info, summer] = prototype()[0].split(' | ');
    const showing = (text: string) => [...dialog.querySelectorAll<HTMLElement>('.pw-qml-body *')].filter((e) => e.children.length === 0 && e.textContent === text).length;
    expect(dialog.textContent).toContain('Made: Sat Dec 5 09:30:07 2026 GMT-0300');
    expect(dialog.textContent).toContain('Kept: none');
    button('Run').click();
    await settle();
    expect([root.seen, root.info]).toEqual([seen, info]);
    // (as the prototype's window showed it, .cache/leve/l10q14/oracle/s8.png)
    expect(dialog.textContent).toContain('Kept: Tue Dec 15 09:30:00 2026 GMT-0300');
    expect(showing(summer)).toBe(1);
    button('Later').click();
    await settle();
    expect(String(root.later).split(';')).toEqual(later.split(';'));
    // (the date the script gave a label's text: the label shows its text, as the one bound to the ListModel's date)
    expect(showing(summer)).toBe(2);
    expect(quiet.error).not.toHaveBeenCalled();
  });

  it("runs My Root Dates: a date in the root object's and an item's properties, in the same run and in the next ones, as the prototype (item L10q17)", async () => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const ask = (request: string): string => (request === 'enums' ? '{"v": {}}' : '{"v": null}');
    document.body.replaceChildren();
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const qml = readFileSync(`${fixtures}/My Root Dates/myrootdates.qml`, 'utf8');
    let root: Record<string, unknown> = {};
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let back: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
      root = ((back as Record<string, unknown> | null)?.__root as Record<string, unknown>) ?? root;
      return back;
    };
    const settle = async () => {
      for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    openQmlWindow(qml, 'My Root Dates', run, 'root-dates', async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    const click = async (text: string) => {
      [...dialog.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!.click();
      await settle();
    };
    const mscx = readFileSync('tests/fixtures/plugins/root-dates-flute-proto.mscx', 'utf8');
    const [seen, later, last, changes] = /<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(mscx)![1].replace(/&quot;/g, '"').split(' | ').map((s) => s.split(';'));
    const now = (name: string) => String(root[name]).split(';');
    // (as the prototype's window when it opens, .cache/leve/l10q17/oracle/s1.png)
    for (const shown of ['When: none', 'Day: Invalid Date', 'Year: none', 'Holder: undefined, none']) expect(dialog.textContent).toContain(shown);
    await click('Run');
    expect(now('seen')).toEqual(seen);
    await click('Pick Thu Feb 29 12:00:00 2024 GMT-0300');
    await click('Later');
    expect(now('later')).toEqual(later);
    expect(dialog.textContent).toContain('Day: Tue Jun 6 00:00:00 2006 GMT-0300');
    await click('Apply');
    expect(now('last')).toEqual(last);
    expect(now('changes')).toEqual(changes);
  });

  it('keeps the values JSON changes between the page and the worker, a property by its type, and a date in Settings (item L10q17)', async () => {
    const { asProperty, packValues, QmlDate, QmlUrl, unpackValues } = await import('../../leve/src/qmlValues');
    const through = (v: unknown) => unpackValues(JSON.parse(JSON.stringify(packValues(v, true))));
    const back = through({ a: undefined, n: [NaN, -Infinity, 1], d: new QmlDate(NaN), u: new QmlUrl('file:///a.png') }) as Record<string, unknown>;
    expect(['a' in back, back.a, back.n, String(back.d), back.u instanceof QmlUrl, String(back.u)]).toEqual([true, undefined, [NaN, -Infinity, 1], 'Invalid Date', true, 'file:///a.png']);
    expect([asProperty('int', 7.9), asProperty('string', 12.5), asProperty('string', null)]).toEqual([7, '12.5', '']);
    expect(() => asProperty('date', 'x')).toThrow('Cannot assign QString to QDateTime');

    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const qml = 'import QtQuick 2.15\nimport QtQuick.Controls 2.15\nimport Qt.labs.settings 1.0\nimport MuseScore 3.0\nMuseScore {\n  Settings { id: kept; category: "L10q17"; property date at; property var any }\n  Label { text: "At: " + kept.at + " " + kept.any }\n  Button { text: "Keep"; onClicked: { kept.at = new Date(2026, 11, 15); kept.any = new Date(2025, 0, 1) } }\n}';
    const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let got: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], (r) => (r === 'enums' ? '{"v": {}}' : '{"v": null}'), quiet, () => {}, (b) => (got = JSON.parse(JSON.stringify(b))));
      return got;
    };
    const settle = async () => {
      for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    const open = async (): Promise<HTMLElement> => {
      document.body.replaceChildren();
      openQmlWindow(qml, 'Kept', run, 'kept-dates', async () => null);
      await settle();
      return document.querySelector<HTMLElement>('dialog.pw-qml')!;
    };
    const first = await open();
    expect(first.textContent).toContain('At: Invalid Date undefined');
    [...first.querySelectorAll('button')].find((b) => b.textContent === 'Keep')!.click();
    await settle();
    const shown = 'At: Tue Dec 15 00:00:00 2026 GMT-0300 Wed Jan 1 00:00:00 2025 GMT-0300';
    expect(first.textContent).toContain(shown);
    expect((await open()).textContent).toContain(shown);
    expect(quiet.error).not.toHaveBeenCalled();
  });

  // Item L10q19: a window opened with its runs, as the app's: what goes to the worker and back is JSON
  const opened = async (qml: string, name: string) => {
    const { openQmlWindow } = await import('../../leve/src/qmlWindow');
    const quiet = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
    document.body.replaceChildren();
    const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
    proto.show = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const root: Record<string, unknown> = {};
    const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
      let back: Record<string, unknown> | null = null;
      const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
      runPlugin(args as Parameters<typeof runPlugin>[0], (r) => (r === 'enums' ? '{"v": {}}' : '{"v": null}'), quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
      Object.assign(root, (back as Record<string, unknown> | null)?.__root);
      return back;
    };
    const settle = async () => {
      for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    };
    openQmlWindow(qml, name, run, name, async () => null);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    const click = async (text: string) => {
      const label = [...dialog.querySelectorAll<HTMLElement>('label')].find((e) => e.textContent?.trim() === text);
      (label?.querySelector<HTMLElement>('input') ?? [...dialog.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!).click();
      await settle();
    };
    return { dialog, root, quiet, click };
  };

  it('runs My Live Bindings: the bindings and the handlers during the script, and the objects two properties hold, as the prototype (item L10q19)', async () => {
    const { root, click } = await opened(readFileSync(`${fixtures}/My Live Bindings/mylivebindings.qml`, 'utf8'), 'My Live Bindings');
    const mscx = readFileSync('tests/fixtures/plugins/live-bindings-flute-proto.mscx', 'utf8');
    const [seen, again, last] = /<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(mscx)![1].split(' | ').map((s) => s.split(';'));
    const now = (name: string) => String(root[name]).split(';');
    await click('Run');
    expect(now('seen')).toEqual(seen);
    await click('Inside');
    expect(now('again')).toEqual(again);
    await click('Ticked');
    await click('Bound');
    await click('Apply');
    expect(now('last')).toEqual(last);
  });

  it('keeps following a binding after the user changes its property, and not after the script does (item L10q19)', async () => {
    const qml = 'import QtQuick 2.15\nimport QtQuick.Controls 2.15\nimport MuseScore 3.0\nMuseScore {\n  id: plugin\n  property int n: 1\n  property var items: ["a"]\n  TextField { id: field; text: "n" + n }\n  Label { id: shown; text: field.text + "!" }\n  Repeater { model: items; Label { text: "(" + modelData + n + ")" } }\n  Button { text: "Next"; onClicked: { n++; items = items.concat(["b"]) } }\n  Button { text: "Mine"; onClicked: shown.text = "mine" }\n  Button { text: "Again"; onClicked: { var by = 2; shown.text = Qt.binding(function () { return "by " + n * 2 }) } }\n}';
    const { dialog, click, quiet } = await opened(qml, 'Follow');
    const field = dialog.querySelector<HTMLInputElement>('input')!;
    const labels = () => dialog.textContent!;
    expect([field.value, labels().includes('n1!'), labels().includes('(a1)')]).toEqual(['n1', true, true]);
    field.value = 'typed';
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('change'));
    expect(labels()).toContain('typed!');
    await click('Next');
    expect([field.value, labels().includes('n2!'), labels().includes('(a2)'), labels().includes('(b2)')]).toEqual(['n2', true, true, true]);
    await click('Mine');
    await click('Next');
    expect([field.value, labels().includes('mine'), labels().includes('n3!')]).toEqual(['n3', true, false]);
    await click('Again');
    expect(labels()).toContain('by 6');
    await click('Next');
    expect(labels()).toContain('by 8');
    expect(quiet.error).not.toHaveBeenCalled();
  });

  it('packs values that hold the same object, a date in two places and one that holds itself (item L10q19)', async () => {
    const { Packer, QmlDate, unpacker } = await import('../../leve/src/qmlValues');
    const day = new QmlDate(5);
    const a = { list: [1], day };
    const ring: Record<string, unknown> = { name: 'ring', days: [day, day] };
    ring.self = ring;
    const packer = new Packer((o) => 'handle' in o);
    const out: Record<string, unknown> = {};
    const given: Record<string, unknown> = { one: a, two: { a, list: a.list }, ring, f: () => 1, inside: { f: () => 1 }, element: [{ handle: 1 }], alike: [{ list: [1] }, { list: [1] }] };
    for (const [name, v] of Object.entries(given)) packer.put(out, name, v);
    expect(Object.keys(out)).toEqual(['one', 'two', 'ring', 'alike']);
    const [sent, refs] = JSON.parse(JSON.stringify([out, packer.refs])) as [Record<string, unknown>, unknown[]];
    const open = unpacker(refs);
    const back = Object.fromEntries(Object.entries(sent).map(([name, v]) => [name, open(v)])) as Record<string, any>;
    expect([back.one === back.two.a, back.one.list === back.two.list, back.ring.self === back.ring, back.ring.days[0] === back.one.day, back.ring.days[1].getTime()]).toEqual([true, true, true, true, 5]);
    expect(back.alike[0]).not.toBe(back.alike[1]);
  });
});
