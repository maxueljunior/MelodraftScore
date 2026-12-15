// @vitest-environment jsdom
// Item L10q20 of docs/LEVE.md: the window of a user's plugin kept in the worker between its runs (leve/src/pluginSession.ts):
// the items of its Repeaters and ListViews made while the script runs, its functions and elements in the next run, and the
// errors of a property that does not exist. My Live Delegates wrote its texts in a score in the prototype.
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPlugin, setPluginWindows } from '../../leve/src/pluginRuntime';
import * as windows from '../../leve/src/pluginSession';
import { openQmlWindow } from '../../leve/src/qmlWindow';

vi.mock('../../leve/src/i18n', () => ({ lang: 'en', t: (key: string, ...args: string[]) => (args.length ? `${key}: ${args.join()}` : key) }));

const HEAD = 'import QtQuick 2.15\nimport QtQuick.Controls 2.15\nimport MuseScore 3.0\n';

/** An engine with what My Live Delegates asks: a score of two chords, its cursors and new texts, by handles kept between
 *  the runs (leveplugins.cpp's tables) */
function engine() {
  type Thing = { t: number; n: string; props: Record<string, unknown>; note?: Thing; gone?: true };
  const chord = (pitch: number, tick: number): Thing => ({ t: 124, n: 'Chord', props: { tick }, note: { t: 20, n: 'Note', props: { pitch } } });
  const chords = [chord(73, 0), chord(74, 480)];
  const segments = chords.map((_, i): Thing => ({ t: 107, n: 'Segment', props: { tick: i * 480 } }));
  const score: Thing = { t: 1, n: 'Score', props: {} };
  let handles: (Thing | null)[] = [];
  let index = new Map<Thing, number>();
  const asked: string[] = [];
  const h = (thing: Thing): object => {
    if (!index.has(thing)) index.set(thing, handles.push(thing) - 1);
    return { h: index.get(thing), t: thing.t, n: thing.n };
  };
  const ask = (text: string): string => {
    asked.push(text);
    const [op, a, b, c] = text.split('\n');
    const v = (value: unknown) => JSON.stringify({ v: value });
    if (op === 'keep') {
      index = new Map();
      while (handles.length < Number(b)) handles.push(null);
      return v(handles.length);
    }
    if (op === 'enums') return v({ Element: { CHORD: 124, STAFF_TEXT: 50 }, Cursor: { SELECTION_START: 1 } });
    if (op === 'score') return v(h(score));
    if (op === 'new') return v(h({ t: 50, n: 'StaffText', props: {} }));
    if (op === 'same') return v(handles[Number(a)] === handles[Number(b)]);
    if (op === 'locate') return v('');
    if (op === 'remove') {
      const thing = handles[Number(a.slice(2))]!;
      thing.gone = true;
      return '{}';
    }
    const thing = handles[Number(a)];
    if (!thing) return '{}';
    if (op === 'get') {
      if (thing.n === 'Cursor') {
        const at = Number(thing.props.at ?? 0);
        if (b === 'element') return v(h(chords[at]));
        if (b === 'segment') return v(h(segments[at]));
        if (b === 'tick') return v(at * 480);
        return ['rewind', 'next', 'add'].includes(b) ? '{"m": true}' : '{"absent": true}';
      }
      if (b === 'notes' && thing.note) return v([h(thing.note)]);
      if (b === 'type') return v(thing.t);
      if (thing === score && b === 'newCursor') return '{"m": true}';
      return b in thing.props ? v(thing.props[b]) : b === 'text' ? v('') : '{"absent": true}';
    }
    if (op === 'set') thing.props[b] = c.startsWith('n:') ? Number(c.slice(2)) : c.slice(2);
    if (op === 'call' && b === 'newCursor') return v(h({ t: -1, n: 'Cursor', props: { at: 0 } }));
    if (op === 'call' && b === 'next') {
      thing.props.at = Number(thing.props.at) + 1;
      return v(true);
    }
    return '{}';
  };
  return { ask, asked, forget: () => (handles = []) };
}

async function opened(qml: string, name: string) {
  const { ask, asked } = engine();
  const quiet = { log: vi.fn(), warn: vi.fn((...a: unknown[]) => process.env.SHOW && console.log(a)), error: vi.fn((...a: unknown[]) => process.env.SHOW && console.log(a)) };
  document.body.replaceChildren();
  const proto = HTMLDialogElement.prototype as unknown as { show: () => void; close: () => void };
  proto.show = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  const root: Record<string, unknown> = {};
  const replays: [number, string[]][] = [];
  const run = async (accept: string, ids: Record<string, unknown>, more: object) => {
    let back: Record<string, unknown> | null = null;
    const args = JSON.parse(JSON.stringify({ source: qml, qml: true, func: '__leveAccept', accept, ids, title: 'T', ...more }));
    runPlugin(args as Parameters<typeof runPlugin>[0], ask, quiet, () => {}, (b) => (back = JSON.parse(JSON.stringify(b))));
    const got = back as Record<string, unknown> | null;
    Object.assign(root, got?.__root);
    if (got) replays.push(got.__replay as [number, string[]]);
    return got;
  };
  const settle = async () => {
    for (let i = 0; i < 40; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };
  openQmlWindow(qml, name, run, name, async () => null, windows.forgetWindow);
  await settle();
  const dialog = document.querySelector<HTMLDialogElement>('dialog.pw-qml')!;
  const click = async (text: string) => {
    const label = [...dialog.querySelectorAll<HTMLElement>('label')].find((e) => e.textContent?.trim() === text);
    (label?.querySelector<HTMLElement>('input') ?? [...dialog.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!).click();
    await settle();
  };
  return { dialog, root, quiet, click, settle, asked, replays };
}

describe('the window of a user\'s plugin kept between its runs (item L10q20)', () => {
  beforeAll(() => setPluginWindows(windows));
  beforeEach(() => localStorage.clear());

  it('runs My Live Delegates: its items during the script, what is kept between the runs, and the errors, as the prototype', async () => {
    const { root, click, quiet, dialog } = await opened(readFileSync('tests/fixtures/plugins/user-windows/My Live Delegates/mylivedelegates.qml', 'utf8'), 'My Live Delegates');
    const mscx = readFileSync('tests/fixtures/plugins/live-delegates-flute-proto.mscx', 'utf8');
    const text = /<StaffText>[\s\S]*?<text>([\s\S]*?)<\/text>/.exec(mscx)![1].replace(/&quot;/g, '"');
    const [seen, again, last] = text.split(' | ').map((s) => s.split(';'));
    const now = (name: string) => String(root[name]).split(';');
    await click('Run');
    expect(now('seen')).toEqual(seen);
    expect(dialog.textContent).toContain('0Fia8');
    await click('Keep');
    expect(now('again')).toEqual(again);
    await click('Change');
    await click('Stop');
    expect([root.last, last[0]]).toEqual(['before', 'before']);
    expect(String(quiet.error.mock.calls.at(-1)?.[1])).toBe('Error: Cannot assign to non-existent property "nothing"');
  });

  it('runs My View Items: a ListView\'s layout, the delegates\' functions and the models of each kind, as the prototype', async () => {
    const { root, click } = await opened(readFileSync('tests/fixtures/plugins/user-windows/My View Items/myviewitems.qml', 'utf8'), 'My View Items');
    for (const button of ['Run', 'Keep', 'Change']) await click(button);
    // (not the texts of an item and of JavaScript's own error, which are each engine's)
    const read = (text: string) => text.trim().split(';').map((s) => s.trim().replace(/^object Label.*/, 'object Label').replace(/^(error TypeError: Cannot read propert).*/, '$1'));
    expect(read(`${String(root.one)} | ${String(root.two)}`)).toEqual(read(readFileSync('tests/fixtures/plugins/view-items-proto.txt', 'utf8')));
  });

  it('keeps functions, closures, Qt.binding\'s variables and elements, and lets them go when the window closes', async () => {
    const qml = `${HEAD}MuseScore {
  id: plugin
  property int n: 1
  property var add
  property var note
  property var item
  property string out: ""
  Button { text: "Keep"; onClicked: {
    var by = 10; var sum = 0
    add = function (a) { sum += a * by; return sum }
    shown.text = Qt.binding(function () { return "by " + by * n })
    var c = curScore.newCursor(); c.rewind(1); note = c.element.notes[0]; note.mine = "own"
    item = rows.itemAt(1)
    by = 100
  } }
  Button { text: "Use"; onClicked: { n++; out = [add(1), add(2), shown.text, note.pitch, note.mine, note.is(curScore), item === rows.itemAt(1), item.text].join() } }
  Button { text: "Fewer"; onClicked: { rows.model = 1; out = [item === null, item.text].join() } }
  Button { text: "Gone"; onClicked: out = String(item) }
  Label { id: shown; text: "none" }
  Repeater { id: rows; model: 2; Label { text: "row " + index } }
}`;
    const { root, click, dialog, quiet } = await opened(qml, 'Keeper');
    expect(windows.windowsKept()).toBeGreaterThan(0);
    const kept = windows.windowsKept();
    await click('Keep');
    await click('Use');
    expect(root.out).toBe('100,300,by 200,73,own,false,true,row 1');
    expect(dialog.textContent).toContain('by 200');
    await click('Fewer');
    expect(root.out).toBe('false,row 1');
    await click('Gone');
    expect(root.out).toBe('null');
    expect(quiet.error).not.toHaveBeenCalled();
    dialog.querySelector<HTMLElement>('header button')!.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(windows.windowsKept()).toBe(kept - 1);
  });

  it('makes a view\'s items in the worker when the user changes what its model reads, and an item that stays keeps its element', async () => {
    const qml = `${HEAD}MuseScore {
  property string log: ""
  ListModel { id: people; ListElement { name: "Ana" } ListElement { name: "Bia" } }
  CheckBox { id: many; text: "Many"; checked: false }
  Repeater { id: rows; model: many.checked ? 3 : 1; onItemAdded: function (index, item) { log += "+" + item.text }; onItemRemoved: log += "-" + index; Label { text: "r" + index } }
  Repeater { model: people; Label { text: index + name } }
  Button { text: "First"; onClicked: people.insert(0, { name: "Cid" }) }
}`;
    const { root, click, dialog } = await opened(qml, 'Views');
    expect(root.log).toBe('+r0');
    await click('Many');
    expect(root.log).toBe('+r0-0+r0+r1+r2');
    expect(dialog.textContent).toContain('r0r1r20Ana1Bia');
    const ana = [...dialog.querySelectorAll('p')].find((p) => p.textContent === '0Ana')!;
    await click('First');
    expect(dialog.textContent).toContain('0Cid1Ana2Bia');
    expect(ana.textContent).toBe('1Ana');
    expect(ana.isConnected).toBe(true);
  });

  it('goes on from what the page has when the engine was another: the values and the items stay, the functions do not', async () => {
    const qml = `${HEAD}MuseScore {
  property int n: 1
  property var f
  property string out: ""
  Button { text: "Keep"; onClicked: { f = function () { return 1 }; n = 5; rows.model = 3; rows.itemAt(1).text = "mine" } }
  Button { text: "Use"; onClicked: { n++; rows.model; out = [n, typeof f, rows.count, rows.itemAt(1).text, rows.itemAt(2).text].join(); box.say("hi") } }
  Label { id: shown; text: "n" + n }
  Item { id: box; property string said: ""; function say(text) { said = text + n } }
  Label { text: box.said }
  Repeater { id: rows; model: 2; Label { text: "r" + index + n } }
}`;
    const { root, click, dialog, quiet } = await opened(qml, 'Again');
    await click('Keep');
    expect(dialog.textContent).toContain('r05miner25');
    windows.forgetWindows();
    await click('Use');
    expect(root.out).toBe('6,undefined,3,mine,r26');
    for (const text of ['n6', 'hi6', 'r06miner26']) expect(dialog.textContent).toContain(text);
    expect(quiet.error).not.toHaveBeenCalled();
  });

  it('gives the requests that do a run again, with the elements held from an earlier one', async () => {
    const qml = `${HEAD}MuseScore {
  property var made
  Button { text: "Make"; onClicked: { made = newElement(Element.STAFF_TEXT); made.text = "hello"; var p = curScore.newCursor().tick } }
  Button { text: "Add"; onClicked: { curScore.startCmd(); made.text += "!"; curScore.endCmd() } }
}`;
    const { click, replays } = await opened(qml, 'Replay');
    await click('Make');
    expect(replays.at(-1)![1]).toContain('new\n50');
    expect(replays.at(-1)![1].some((r) => r.includes('tick'))).toBe(false);
    await click('Add');
    const [base, log] = replays.at(-1)!;
    expect(base).toBeGreaterThan(0);
    const at = log.findIndex((r) => r.startsWith('new\n50\n'));
    const handle = log[at].split('\n')[2];
    expect(log.slice(at)).toEqual([`new\n50\n${handle}`, `set\n${handle}\ntext\ns:hello`, `set\n${handle}\ntext\ns:hello!`, 'end\n0']);
    const done: string[] = [];
    expect(runPlugin({ source: '', func: '', replay: [base, log] }, (r) => (done.push(r), '{}'))).toBe(1);
    expect(done).toEqual([`keep\n\n${base}`, ...log]);
  });

  it('refuses what does not exist, and takes what exists and is not drawn', async () => {
    const qml = `${HEAD}import QtQuick.Layouts 1.15
MuseScore {
  id: plugin
  title: "Errors"
  width: 300
  property string out: ""
  function tried(f) { try { return String(f()) } catch (e) { return String(e) } }
  Label { id: label; text: "x" }
  Button { id: b; text: "Try"; onClicked: {
    out = [
      tried(function () { label.horizontalAlignment = 2; return label.horizontalAlignment }), tried(function () { b.font.pixelSize = 9; return b.font.pixelSize }),
      tried(function () { label.lineCount = 2 }), tried(function () { plugin.title = "New"; return title }), tried(function () { return plugin.width }),
      tried(function () { return "typeof nope" + typeof nope }), tried(function () { name = 3 }), tried(function () { return label.parent === plugin }),
    ].join("|")
  } }
}`;
    const { root, click } = await opened(qml, 'Errors');
    await click('Try');
    expect(root.out).toBe('2|9|TypeError: Cannot assign to read-only property "lineCount"|New|300|typeof nopeundefined|Error: Invalid write to global property "name"|true');
  });
});
