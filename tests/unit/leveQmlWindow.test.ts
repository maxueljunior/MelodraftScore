// @vitest-environment jsdom
// Item L10q8 of docs/LEVE.md: the window of a user's plugin, drawn from its own QML (leve/src/qmlWindow.ts, with the
// tree of leve/src/qmlTree.ts), whose handlers run in the worker with the window's controls (pluginRuntime.ts:
// rootNames, __root and __quit). Mirror Intervals and Courtesy Accidentals > Configure, as the app installs them, are
// the plugins: their windows are drawn from their QML, and their buttons give the worker the controls the app's own
// windows give (item L10q3).
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runPlugin } from '../../leve/src/pluginRuntime';
import { parseQml, typeName } from '../../leve/src/qmlTree';

vi.mock('../../leve/src/i18n', () => ({ lang: 'en', t: (key: string, ...args: string[]) => (args.length ? `${key}: ${args.join()}` : key) }));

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
      { name: 'count', alias: null, expr: '3' },
      { name: 'on', alias: 'box.checked', expr: null },
      { name: 'list', alias: null, expr: '[1, 2]' },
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
    const args = { source: qml, qml: true, func: '__leveAccept', accept, ids, root: { clicks: 2, names: ['a', 'z'] }, rootNames: ['clicks', 'names', 'score', 'nothing'], completed: false as const };
    expect(runPlugin(args, ask, quiet, show, (ids) => (back = ids))).toBe(1);
    expect(show).toHaveBeenCalledWith({ title: 'Box', text: 'n: 3' });
    // (the score is not plain data; "nothing" is not the QML's)
    expect(back).toEqual({ field: { text: 'b' }, __root: { clicks: 3, names: ['a', 'z', 'b'] }, __quit: true });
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
    const qml = 'import MuseScore 3.0\nMuseScore {\n  ColumnLayout {\n    Canvas { id: c }\n    Button { text: "Go"; onClicked: go() }\n  }\n}\n';
    openQmlWindow(qml, 'P', async (_, ids) => ({ ...ids }), 'p');
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
    expect(dialog.querySelector('.pw-qml-note')!.textContent).toBe('pluginUnshown: Canvas');
    expect(dialog.querySelector('button.btn')!.textContent).toBe('Go');
  });
});
