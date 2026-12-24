// Item L10q8: the window of a user's plugin (a QML plugin whose pluginType is "dialog" or "dock", or an extension's
// "form" action), drawn from its own QML, as the desktop shows it in its ExtensionViewerDialog: not modal, over the
// score (alwaysAboveApp), titled with the action's title or the plugin's. The QML is read as a tree (qmlTree.ts) and
// each control of QtQuick.Controls and Muse.UiComponents that the plugins use is drawn in the app's style (buttons,
// check boxes, radio buttons, lists, spin boxes, number fields, text fields and areas, sliders, labels, group boxes,
// the layouts, the ButtonBox); a control it cannot draw is named in a note at the top, and the rest works.
// What the controls hold is kept here, by their QML ids (`state`): a property's binding is evaluated here and again
// after a change of what it read, until the script sets the property (then it is no longer followed, as in QML). The
// plugin's code runs in the engine's worker with the score (pluginRuntime.ts): when the window opens, the bindings
// that need the plugin's functions or the score, the Component.onCompleted handlers and the plugin's onRun; and each
// handler of a control (onClicked, onToggled, onActivated, onValueEdited...) when the user acts on it, with the
// controls and the root object's properties as the window holds them, which come back as the script left them. A
// handler that only sets the control's own value (checked = !checked, currentIndex = index...) is done here. The
// script's quit() closes the window. Its Settings (Qt.labs.settings, by category) are kept in the browser, as the
// app's own plugins' (leve.plugin.<category>).
// Item L10q9: a Repeater's and a ListView's delegate is made once for each item of the model (with index, modelData
// and the model's roles, and its own ids), again when the model changes; an Image shows a file of the plugin; a
// Canvas's onPaint runs in the worker, whose drawing is drawn again here (pluginRuntime.ts's canvasContext); a
// MouseArea makes its parent clickable; a FileDialog is the browser's own (to open a file, or to save one, downloaded
// where the browser cannot ask), and a FileIO reads the file chosen and writes the file to save. A control's
// on…Changed handlers run when the script, a binding or the user changes the property.
// Item L10q19: each binding has a note of what it read (`notes`). While the script runs, the worker evaluates the
// bindings as what they read changes (qmlLive.ts), and gives back their values and notes; the page evaluates the ones
// that a change made here reaches (the user's, or a list made again), and asks the worker for the ones it cannot (the
// plugin's functions, the score).
// Item L10q20: the worker keeps the window's script, its functions and the elements it holds, from the opening to the
// closing (pluginSession.ts, by `session`). It makes and removes the items of a Repeater and a ListView while the script
// runs, as QML does, and the page then has the same ones, by their numbers (`views`): an item that stays keeps its
// controls. Until the worker's first answer the page makes the items itself, for the window to be drawn at once.
import './propertyDialogs.css';
import './pluginWindows.css';
import { button } from './dialog';
import { make, newId } from './dialogFields';
import { setAccept } from './fileAccept';
import { encodePixels, replay, type Picture, type Pixels, type Replay } from './qmlCanvas';
import { t } from './i18n';
import type { PluginRun, PluginWrite } from './pluginRuntime';
import type { Template, TemplatePart, ViewBack, WindowPart } from './pluginSession';
import { BUTTON_TYPES, parseQml, typeName, type QmlNode } from './qmlTree';
import { LIST_VIEW, QML_TYPES, QT_VALUES } from './qmlGlobals';
import type { Deps, LiveBack, LiveRun, Scope } from './qmlLive';
import { inQml, QML_LOCALE_ENUMS, QT_DATES } from './qmlLocale';
import { asKept, emptyProperty, isTyped, itemText, itemValue, listItems, packedText, Packer, packValues, QmlDate, unpacker, unpackValues } from './qmlValues';

/** Runs `accept` (the code of a handler, or what the window runs when it opens) in the worker with the controls, by
 *  their ids; gives the controls back as the script left them (with `__root`, `__quit`, `__live` and `__writes`), or
 *  null when it did not run */
export type WindowRun = (
  accept: string,
  ids: Record<string, unknown>,
  more: Pick<PluginRun, 'completed' | 'root' | 'types' | 'files' | 'live' | 'refs' | 'session' | 'dirty' | 'parts' | 'templates' | 'rootGiven'> & { rootNames: string[] },
) => Promise<Record<string, unknown> | null>;
/** Item L10q9: a file of the plugin (an Image's source), by its path relative to the plugin's QML, as an address the
 *  page can show; null when there is none */
export type PluginFile = (relative: string) => Promise<string | null>;

type Kind =
  | 'button' | 'check' | 'radio' | 'combo' | 'spin' | 'number' | 'field' | 'area' | 'slider' | 'label' | 'group' | 'column' | 'row' | 'grid' | 'box'
  | 'separator' | 'message' | 'settings' | 'repeat' | 'list' | 'image' | 'canvas' | 'mouse' | 'filedialog' | 'fileio' | 'none';

/** The types drawn, by their name (QtQuick, QtQuick.Controls, QtQuick.Layouts, QtQuick.Dialogs, Muse.UiComponents) */
const KINDS: Record<string, Kind> = {
  Button: 'button', FlatButton: 'button', ToolButton: 'button', RoundButton: 'button', DelayButton: 'button',
  CheckBox: 'check', Switch: 'check', ToggleButton: 'check',
  RadioButton: 'radio', RoundedRadioButton: 'radio', FlatRadioButton: 'radio',
  ComboBox: 'combo', StyledDropdown: 'combo', Dropdown: 'combo',
  SpinBox: 'spin', IncrementalPropertyControl: 'number',
  TextField: 'field', TextInputField: 'field', SearchField: 'field',
  TextArea: 'area', TextInputArea: 'area',
  Slider: 'slider', StyledSlider: 'slider',
  Label: 'label', Text: 'label', StyledTextLabel: 'label',
  GroupBox: 'group', StyledGroupBox: 'group', Frame: 'column', Pane: 'column',
  ColumnLayout: 'column', Column: 'column', Item: 'column', Rectangle: 'column', ScrollView: 'column', Flickable: 'column',
  StyledFlickable: 'column', Page: 'column', MuseScore: 'column', FocusScope: 'column',
  RowLayout: 'row', Row: 'row', Flow: 'row',
  GridLayout: 'grid', Grid: 'grid',
  ButtonBox: 'box',
  SeparatorLine: 'separator', ToolSeparator: 'separator', MenuSeparator: 'separator',
  MessageDialog: 'message',
  Settings: 'settings',
  Repeater: 'repeat', ListView: 'list', StyledListView: 'list',
  Image: 'image', AnimatedImage: 'image',
  Canvas: 'canvas',
  MouseArea: 'mouse',
  FileDialog: 'filedialog',
  FileIO: 'fileio',
};
/** The types that are not drawn (not visual), left out without a note */
const NOT_DRAWN = new Set([
  'ButtonGroup', 'QtObject', 'Timer', 'Component', 'ListModel', 'ListElement', 'Connections', 'Shortcut', 'Binding',
  'NavigationPanel', 'NavigationSection', 'NavigationControl', 'ToolTip', 'StyledToolTip', 'Behavior', 'NumberAnimation',
  'PropertyAnimation', 'ColorAnimation', 'State', 'Transition', 'FontMetrics', 'TextMetrics', 'DropShadow',
  'Accessible', 'IntValidator', 'DoubleValidator', 'RegularExpressionValidator', 'RegExpValidator', 'Keys',
]);
/** The controls of Muse.UiComponents that do not change their own value: their handler does (checked = !checked) */
const MUSE_ONLY = new Set(['FlatButton', 'ToggleButton', 'FlatRadioButton', 'StyledDropdown', 'Dropdown', 'IncrementalPropertyControl', 'TextInputField', 'TextInputArea', 'StyledTextLabel', 'StyledGroupBox', 'StyledSlider', 'SearchField']);

/** ButtonBoxModel's standard buttons (buttonboxmodel.h) and their texts */
const STANDARD: Record<number, () => string> = {
  1: () => t('ok'), 4: () => t('reset'), 5: () => 'Apply', 8: () => t('cancel'), 9: () => t('close'), 14: () => t('no'),
  16: () => t('yes'), 20: () => t('save'), 25: () => 'Done',
};

/** The properties of each kind that the window reads (besides visible and enabled), and their values when not set */
const DEFAULTS: Record<Kind, Record<string, unknown>> = {
  button: { text: '', checked: false, checkable: false, accentButton: false, highlighted: false, toolTipTitle: '' },
  check: { text: '', checked: false },
  radio: { text: '', checked: false },
  combo: { model: [], currentIndex: 0, textRole: '', valueRole: '', count: 0, currentText: '', currentValue: undefined },
  spin: { value: 0, from: 0, to: 99, stepSize: 1 },
  number: { currentValue: 0, minValue: 0, maxValue: 999, step: 1, decimals: 0, measureUnitsSymbol: '' },
  field: { text: '', currentText: '', placeholderText: '', hint: '', readOnly: false },
  area: { text: '', currentText: '', placeholderText: '', readOnly: false },
  slider: { value: 0, from: 0, to: 1, stepSize: 0 },
  label: { text: '' },
  group: { title: '' },
  column: { spacing: 8 },
  row: { spacing: 8 },
  grid: { columns: -1, spacing: 8, rowSpacing: NaN, columnSpacing: NaN },
  box: { buttons: [] },
  separator: {},
  message: { title: '', text: '' },
  settings: { category: '' },
  repeat: { model: 0, count: 0 },
  list: {
    model: 0, count: 0, currentIndex: -1, spacing: 0, orientation: 2, width: NaN, height: NaN, implicitHeight: NaN, highlightFollowsCurrentItem: true,
    // (item L10q11: QQuickListView's speeds of its highlight, in pixels a second, and its durations, -1 for none)
    highlightMoveVelocity: 400, highlightMoveDuration: -1, highlightResizeVelocity: 400, highlightResizeDuration: -1,
    // (item L10q12: the section at the view's start)
    currentSection: '',
  },
  image: { __image: true, source: '', fillMode: 0, width: NaN, height: NaN, 'sourceSize.width': NaN, 'sourceSize.height': NaN },
  canvas: { width: NaN, height: NaN, available: true, canvas: true },
  mouse: { hoverEnabled: false },
  // (QtQuick.Dialogs' FileDialog of Qt 6, with the names of Qt 5's too: fileUrl, selectExisting...)
  filedialog: {
    title: '', nameFilters: [], fileMode: 0, selectedFile: '', selectedFiles: [], currentFile: '', currentFiles: [], defaultSuffix: '',
    currentFolder: '', folder: '', fileUrl: '', fileUrls: [], selectExisting: true, selectMultiple: false, visible: false, fileDialog: true,
  },
  fileio: { source: '', fileIO: true },
  none: {},
};

/** The parameters of the signals the handlers get (QtQuick.Controls' and Muse.UiComponents') */
const PARAMS: Record<string, string[]> = {
  onActivated: ['index', 'value'],
  onValueEdited: ['newValue'],
  onValueEditingFinished: ['newValue'],
  onTextChanged: ['newTextValue'],
  onTextEdited: ['newTextValue'],
  onTextEditingFinished: ['newTextValue'],
  onStandardButtonClicked: ['buttonId'],
  onPaint: ['region'],
  onItemAdded: ['index', 'item'],
  onItemRemoved: ['index', 'item'],
};
/** A MouseArea's handlers get the mouse event */
const paramsOf = (c: { kind: Kind }, name: string): string[] => (c.kind === 'mouse' ? ['mouse'] : (PARAMS[name] ?? []));

/** Item L10q11: how long a ListView's highlight takes to move or resize `distance` pixels (QSmoothedAnimation::recalc,
 *  qtdeclarative 6.10.2 src/quick/util/qquicksmoothedanimation.cpp): at `velocity` pixels a second, but at most
 *  `duration` ms when both are set; none (a jump) when neither is */
export function smoothedMs(distance: number, velocity: unknown, duration: unknown): number {
  const s = Math.abs(distance);
  const v = Number(velocity);
  const d = Number(duration);
  let tf = 0;
  if (d >= 0 && v > 0) tf = Math.min(s / v, d / 1000);
  else if (d >= 0) tf = d / 1000;
  else if (v > 0) tf = s / v;
  return s ? Math.ceil(tf * 1000) : 0;
}
/** Its easing, from rest to rest (maximumEasingTime -1: speeding up for half the time, then slowing down) */
const SMOOTHED = 'cubic-bezier(0.455, 0.03, 0.515, 0.955)';

/** Names the bindings may read here (QML's global objects, as far as a binding of a plugin uses them) */
const GLOBALS: Record<string, unknown> = {
  qsTr: (text: unknown) => String(text),
  qsTranslate: (_context: unknown, text: unknown) => String(text),
  // (item L10q16: with Qt.formatDate, Qt.formatTime, Qt.formatDateTime, Qt.locale and Qt's formats of dates)
  Qt: { ...QT_VALUES, ...QT_DATES },
  ...QML_TYPES,
  // (item L10q14: QML's Date, whose texts are Qt's, "Tue Dec 15 09:30:00 2026 GMT-0300"; the page's own Date stays)
  Date: QmlDate,
  Locale: QML_LOCALE_ENUMS,
  // (not the page's own window.parent)
  parent: null,
  mscoreVersion: 40706,
  mscoreMajorVersion: 4,
  mscoreMinorVersion: 7,
  mscoreUpdateVersion: 6,
};
const FAILED = Symbol('failed');
const compiled = new Map<string, ((scope: object, self: object) => unknown) | null>();
/** A binding's value, read with the controls, the root object's properties and the control's own properties in scope */
function evaluate(expr: string, scope: object, self: object): unknown {
  let fn = compiled.get(expr);
  if (fn === undefined) {
    const body = expr.startsWith('{') ? `(function () ${expr})()` : `(${expr})`;
    try {
      fn = new Function('__scope', '__self', `with (__scope) { with (__self) { return ${body}; } }`) as (scope: object, self: object) => unknown;
    } catch {
      fn = null;
    }
    compiled.set(expr, fn);
  }
  if (!fn) return FAILED;
  const value = fn;
  try {
    return inQml(() => value(scope, self));
  } catch {
    return FAILED;
  }
}
/** A property's value that QML sets as it is, with no binding: a number, a text, true, false or null */
const CONSTANT = /^(?:[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|true|false|null|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')$/i;

/** Item L10q19: the types of a control's own properties (the script's and the bindings' values are kept by them, as a
 *  QString, a bool, an int or a number), by the kind of control */
const WHOLE = new Set(['currentIndex', 'count', 'from', 'to', 'stepSize']);
const ownTypes = (kind: Kind): Record<string, string> => {
  const types: Record<string, string> = { visible: 'bool', enabled: 'bool' };
  for (const [name, value] of Object.entries(DEFAULTS[kind])) {
    if (name === 'model' || name.startsWith('__') || /width|height/i.test(name)) continue;
    if (typeof value === 'string') types[name] = 'string';
    else if (typeof value === 'boolean') types[name] = 'bool';
    else if (typeof value === 'number') types[name] = WHOLE.has(name) && kind !== 'slider' ? 'int' : 'real';
  }
  if (kind === 'spin' || kind === 'slider') types.value = kind === 'spin' ? 'range int' : 'range real';
  return types;
};

/** The extensions of the files a FileDialog's name filters ask for ("Text files (*.txt *.md)": .txt, .md); none for
 *  a filter of every file */
const filterSuffixes = (filters: unknown): string[] => {
  const list = Array.isArray(filters) ? filters.map(String) : typeof filters === 'string' ? [filters] : [];
  const suffixes: string[] = [];
  for (const filter of list) {
    const patterns = /\(([^)]*)\)/.exec(filter)?.[1] ?? filter;
    for (const pattern of patterns.split(/\s+/)) {
      if (pattern === '*' || pattern === '*.*') return [];
      const m = /^\*\.([\w.-]+)$/.exec(pattern);
      if (m) suffixes.push(`.${m[1]}`);
    }
  }
  return suffixes;
};
/** A file's address as a FileDialog gives it (QUrl::fromLocalFile) */
const fileUrl = (name: string): string => `file:///${name}`;
const baseName = (url: unknown): string => String(url ?? '').replace(/^file:\/*/i, '').split(/[\\/]/).pop() ?? '';

/** Item L10q20: an item of a view: its number (the worker's, which keeps it when its row moves), its key and its row,
 *  what it names (index, modelData, the roles, ListView), and the item its view is in */
interface Item {
  view: string;
  uid: number;
  key: string;
  index: number;
  own: () => Record<string, unknown>;
  up: Item | null;
}
/** What an object of the QML is, before it is a control of the window */
interface Description {
  type: string;
  kind: Kind;
  types: Record<string, string>;
  state: Record<string, unknown>;
  bindings: Map<string, string>;
}
/** A delegate's instance being made: what it reads (index, modelData, the roles), its ids, and its controls' keys */
interface Instance {
  item: Item | null;
  ctx: () => Record<string, unknown>;
  locals: Map<string, string>;
  prefix: string;
  count: number;
}

/** A control of the window */
interface Control {
  node: QmlNode;
  kind: Kind;
  key: string;
  type: string;
  parent: Control | null;
  /** The types of its properties: its kind's and the ones its QML declares */
  types: Record<string, string>;
  /** Its bindings: property, its text; not followed once the script sets it */
  bindings: Map<string, string>;
  /** The element drawn, and what writes the state to it */
  el: HTMLElement | null;
  paint: () => void;
  /** The element that takes the keyboard (for enabled) */
  inputs: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement)[];
  /** Item L10q9: in a delegate's instance, what its bindings and handlers read (index, modelData...) and its ids */
  ctx: (() => Record<string, unknown>) | null;
  locals: Map<string, string> | null;
  /** The view's item it is in (not a ListView's header, section label…) */
  item: Item | null;
  /** A Repeater's or a ListView's instances (their top controls), and the model they were made from; their items, and
   *  how many times they were made again */
  instances: Control[];
  made: string | null;
  items: Item[];
  version: number;
  /** Item L10q10: a ListView's header, footer and highlight, and its sections' labels (by the item they start at) */
  header?: Control;
  footer?: Control;
  highlight?: Control;
  sections?: Map<number, Control>;
  /** Item L10q11: the section labels kept at the view's start (CurrentLabelAtStart) and end (NextLabelAtEnd), by
   *  section */
  sticky?: { current: Map<string, Control>; next: Map<string, Control>; of: string[]; flags: number };
  /** Item L10q13: a Repeater's or a ListView's items whose delegate's script changed its modelData or its roles (a
   *  JavaScript list or a number as the model), by index; forgotten when the model changes */
  rows?: Map<number, { modelData?: unknown; roles?: Record<string, unknown> }>;
}

/** Opens the window of a user's plugin (`qml`: its file). `store`: where its Settings without a category are kept.
 *  `file`: the plugin's other files (its pictures). `closed`: the window closed, and the worker forgets it (item L10q20:
 *  `session`, what the worker knows it by). */
export function openQmlWindow(qml: string, title: string, run: WindowRun, store: string, file: PluginFile = async () => null, closed: (session: string) => void = () => {}): void {
  const shown = [...document.querySelectorAll<HTMLDialogElement>('dialog.pw-qml')].find((d) => d.dataset.plugin === store);
  if (shown) {
    shown.querySelector<HTMLElement>('input, select, textarea, button:not(.ic)')?.focus();
    return;
  }
  const parsed = parseQml(qml);
  if (!parsed) return;
  const qmlFile = parsed;
  // (a name is Muse.UiComponents' when that module comes after QtQuick.Controls in the imports, as QML resolves it)
  const lastImport = (names: RegExp): number => qmlFile.imports.reduce((at, name, i) => (names.test(name) ? i : at), -1);
  const museWins = lastImport(/^(Muse|MuseScore)\.UiComponents$/) > lastImport(/^QtQuick\.Controls/);

  const state: Record<string, Record<string, unknown>> = {};
  const controls: Control[] = [];
  const byKey = new Map<string, Control>();
  const unknown = new Set<string>();
  let counter = 0;
  const session = `${store}#${newId()}#${Date.now()}`;
  /** The worker makes the views' items (it answered with them); and the page's `clock` when it last had the window's values */
  let theirs = false;
  let synced = 0;
  /** The root object's properties, as the script last left them */
  let root: Record<string, unknown> = {};
  // --- Item L10q19: who reads what. Each property has an id, "control\nproperty" (the root object's control is "")
  /** What each binding read when it was last evaluated, and when (-1: it could not be, here: the worker is to) */
  interface Note {
    deps: Deps;
    at: number;
    /** Only the worker can evaluate it */
    there: boolean;
  }
  const notes = new Map<string, Note>();
  /** When each property last changed here, and the count of those changes; the last order given to a Note's deps */
  const changedAt = new Map<string, number>();
  let clock = 0;
  let order = 0;
  /** The properties with an on…Changed handler */
  const watched = new Set<string>();
  /** The properties changed here since the last run, whose handlers (and bindings, for the user's changes) the next runs */
  const acts = new Set<string>();
  /** What the binding being evaluated reads */
  let reading: Set<string> | null = null;
  /** The properties whose value is the Settings', not their binding's; the values before their binding; the bindings that
   *  Qt.binding made, evaluated in the root object's scope */
  const held = new Set<string>();
  const firsts = new Map<string, unknown>();
  const freed = new Set<string>();
  const told = (id: string): void => {
    changedAt.set(id, ++clock);
    if (watched.has(id)) acts.add(id);
  };
  /** A control's properties, as the window reads and sets them (`raws`: with nothing told) */
  const raws: Record<string, Record<string, unknown>> = {};
  const followed = (key: string, o: Record<string, unknown>): Record<string, unknown> => {
    raws[key] = o;
    return new Proxy(o, {
      get: (target, name) => {
        if (reading && typeof name === 'string' && !name.startsWith('__') && name in target) reading.add(`${key}\n${name}`);
        return target[name as string];
      },
      set: (target, name, value) => {
        const before = target[name as string];
        target[name as string] = value;
        if (typeof name !== 'string' || name.startsWith('__') || Object.is(before, value)) return true;
        const equal = typeof value === 'object' && value !== null && typeof before === 'object' && before !== null && packedText(value) === packedText(before);
        if (!equal) told(`${key}\n${name}`);
        return true;
      },
    });
  };
  /** Whether a binding is to be evaluated again: something it read changed here since (not only `but`) */
  const due = (note: Note, but?: ReadonlySet<string>): boolean => note.at < 0 || note.deps.some(([id]) => (changedAt.get(id) ?? 0) > note.at && !but?.has(id));
  const rootNames = qmlFile.root.declared.filter((d) => !d.alias).map((d) => d.name);
  /** The root object's properties that have a binding, with its text */
  const rootBindings = new Map(qmlFile.root.declared.flatMap((d): [string, string][] => (d.alias || d.expr === null || CONSTANT.test(d.expr) ? [] : [[d.name, d.expr]])));
  /** The names the plugin gives its functions: the worker's, and not the page's own (find, print…) */
  const functions = new Set([...qml.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  // Item L10q17: the types of the properties the QML declares (the worker keeps each by its type)
  const typesOf = (node: QmlNode): Record<string, string> => Object.fromEntries(node.declared.filter((d) => isTyped(d.type)).map((d) => [d.name, d.type]));
  /** Item L10q9: the files the window's FileIO objects read and wrote (by their local path), and where a file chosen
   *  in a FileDialog to save goes */
  const files: Record<string, string> = {};
  const saveTargets = new Map<string, FileSystemFileHandle | 'download'>();

  /** The names a binding reads: the controls by their ids, then the root object's properties, then QML's globals */
  const names = new Proxy({} as Record<string, unknown>, {
    has: (_, name) => typeof name === 'string' && (!!topOf(name) || rootNames.includes(name) || functions.has(name) || Object.hasOwn(listModels, name) || Object.hasOwn(GLOBALS, name)),
    get: (_, name) => {
      if (typeof name !== 'string') return undefined;
      const c = topOf(name);
      if (c) return c.parent ? state[c.key] : rootSelf;
      if (rootNames.includes(name)) return rootValue(name);
      if (Object.hasOwn(listModels, name)) {
        reading?.add(`${name}\n*`);
        reading?.add(`${name}\n@`);
        return listModels[name];
      }
      if (Object.hasOwn(GLOBALS, name)) return GLOBALS[name];
      throw new ReferenceError(`${name} is not defined`);
    },
  });
  /** The control with an id (not one in a delegate, which only its instance names) */
  function topOf(name: string): Control | undefined {
    const c = byKey.get(name);
    return c && c.node.id === name && !c.locals ? c : undefined;
  }
  function rootValue(name: string): unknown {
    reading?.add(`\n${name}`);
    if (!(name in root)) throw new ReferenceError(`${name} is not given back yet`);
    return root[name];
  }
  /** The root object, by its id: its own properties, and the ones its QML declares */
  const rootSelf = new Proxy({} as Record<string, unknown>, {
    has: (_, name) => typeof name === 'string' && (rootNames.includes(name) || name in state[rootControl.key]),
    get: (_, name) => (typeof name !== 'string' ? undefined : rootNames.includes(name) ? rootValue(name) : state[rootControl.key][name]),
  });
  /** A control's names: in a delegate's instance, also its index, modelData, roles and ids */
  const scopeOf = (c: Control): object => {
    if (!c.ctx && !c.locals) return names;
    const given = c.ctx?.() ?? {};
    /** The delegate's own object, whose properties its other objects name too */
    const top = (item: Item | null, name: string): string | null => (!item ? null : name in (raws[`${item.key}_1`] ?? {}) ? `${item.key}_1` : top(item.up, name));
    return new Proxy({} as Record<string, unknown>, {
      has: (_, name) => typeof name === 'string' && (!!c.locals?.has(name) || Object.hasOwn(given, name) || name in names || top(c.item, name) !== null),
      get: (_, name) => {
        if (typeof name !== 'string') return undefined;
        const key = c.locals?.get(name) ?? top(c.item, name);
        if (key) return c.locals?.has(name) ? state[key] : state[key][name];
        if (!Object.hasOwn(given, name)) return names[name];
        for (let item = c.item; item; item = item.up) {
          const own = item.own();
          if (!(name in own)) continue;
          for (const read of name === 'ListView' ? ['current'] : name === 'model' ? Object.keys(own.model as object) : [name]) reading?.add(`${item.key}\n#${read}`);
          break;
        }
        return given[name];
      },
    });
  };

  // Components with an id (Component { id: row; … }), which a delegate may name
  const components = new Map<string, QmlNode>();
  const findComponents = (node: QmlNode): void => {
    if (typeName(node) === 'Component' && node.id) components.set(node.id, node);
    for (const child of [...node.children, ...node.objects.values()]) findComponents(child);
  };
  findComponents(qmlFile.root);
  // ListModels with an id (ListModel { id: notes; ListElement { … } }), which a model may name: their items
  const listModels: Record<string, Record<string, unknown>[]> = {};
  /** Item L10q12: each ListModel's dynamicRoles, and the roles the worker gave it (their types), for the next run */
  const listModelRoles: Record<string, { dynamicRoles: boolean; roles: unknown }> = {};
  const findModels = (node: QmlNode): void => {
    if (typeName(node) === 'ListModel' && node.id) {
      listModels[node.id] = asListModel(elementsOf(node));
      listModelRoles[node.id] = { dynamicRoles: evaluate(node.props.get('dynamicRoles') ?? 'false', GLOBALS, {}) === true, roles: [] };
    }
    for (const child of [...node.children, ...node.objects.values()]) findModels(child);
  };
  /** Item L10q11: a ListModel's items as a binding reads them: its `count` and get(i) too (the script changes the
   *  ListModel in the worker: pluginRuntime.ts's listModel) */
  function asListModel(items: Record<string, unknown>[]): Record<string, unknown>[] {
    Object.defineProperties(items, {
      count: { get: () => items.length, configurable: true },
      get: { value: (index: unknown) => items[Math.trunc(Number(index))], configurable: true },
    });
    // (item L10q13: a role that is a list is a ListModel in the item, with its count and get(i) too)
    for (const item of items) {
      if (typeof item !== 'object' || item === null) continue;
      for (const v of Object.values(item)) if (Array.isArray(v)) asListModel(v as Record<string, unknown>[]);
    }
    return items;
  }
  /** A ListModel's ListElements, each as its properties (item L10q13: a property that is a list of ListElements, or
   *  `[]`, is a ListModel in the item, with the same roles in every item, as QQmlListModelParser makes them; a role an
   *  element was not given reads as its type's empty value) */
  function elementsOf(model: QmlNode): Record<string, unknown>[] {
    type Roles = Map<string, { empty: unknown; sub?: Roles }>;
    const made: [Record<string, unknown>[], Roles][] = [];
    const read = (elements: QmlNode[], roles: Roles): Record<string, unknown>[] => {
      const items = elements.map((element) => {
        const item: Record<string, unknown> = {};
        // (its properties last to first: the order Qt makes the roles in, and a script reads them, as Object.keys and
        // JSON.stringify of get(i) show in the prototype)
        for (const [name, expr] of [...element.props].reverse()) {
          const nested = /^\[\s*[A-Z][\w.]*\s*\{/.test(expr) ? parseQml(`ListModel {${expr.slice(1, expr.lastIndexOf(']'))}}`)?.root.children : null;
          const v = nested ? nested : evaluate(expr, GLOBALS, {});
          if (v === FAILED) continue;
          const role = roles.get(name) ?? { empty: typeof v === 'string' ? '' : typeof v === 'number' ? 0 : typeof v === 'boolean' ? false : undefined };
          roles.set(name, role);
          if (Array.isArray(v)) item[name] = read(nested ?? [], (role.sub ??= new Map()));
          else item[name] = v;
        }
        return item;
      });
      made.push([items, roles]);
      return items;
    };
    const items = read(model.children, new Map());
    for (const [list, roles] of made) {
      for (const item of list) for (const [name, role] of roles) if (!(name in item) && role.empty !== undefined) item[name] = role.empty;
    }
    return items;
  }
  findModels(qmlFile.root);
  /** A Repeater's or ListView's delegate: its `delegate` (an object, or a Component's id), or its first child */
  const delegateOf = (node: QmlNode): QmlNode | null => componentOf(node, 'delegate') ?? node.children[0] ?? null;
  /** Item L10q10: a property of `node` that is a Component (header, footer, highlight, section.delegate): the object
   *  it makes, given there or by a Component's id */
  function componentOf(node: QmlNode, name: string): QmlNode | null {
    let d: QmlNode | null = node.objects.get(name) ?? components.get(node.props.get(name)?.trim() ?? '') ?? null;
    if (d && typeName(d) === 'Component') d = d.children[0] ?? null;
    return d;
  }

  // --- The tree read: each object's kind, state and bindings
  const describe = (node: QmlNode, isRoot: boolean): Description | null => {
    const name_ = typeName(node);
    const kind = KINDS[name_];
    if (!kind) return null;
    // (CheckBox is QtQuick.Controls' unless Muse.UiComponents comes later in the imports)
    const type = MUSE_ONLY.has(name_) || (name_ === 'CheckBox' && museWins) ? `muse:${name_}` : name_;
    const types = { ...ownTypes(kind), ...(isRoot ? {} : typesOf(node)) };
    const bindings = new Map<string, string>();
    const s: Record<string, unknown> = { visible: true, enabled: true, ...DEFAULTS[kind] };
    if (kind === 'area') s.textArea = true;
    // (item L10q10: a Rectangle's color, radius and border, drawn when the QML gives them, and its size when a number)
    if (type === 'Rectangle') Object.assign(s, { color: '', radius: 0, 'border.color': '', 'border.width': 1, width: NaN, height: NaN });
    if (type === 'Rectangle') Object.assign(types, { radius: 'real', 'border.width': 'real' });
    if (kind === 'message') s.messageDialog = true;
    for (const [name, expr] of node.props) {
      if (name.includes('.') && !name.startsWith('Layout.') && !(name in s)) {
        if (name === 'ButtonGroup.group') bindings.set(name, expr);
        continue;
      }
      if (name.startsWith('Layout.') || name in s || kind === 'settings' || name === 'icon') bindings.set(name, expr);
    }
    // (the root object's own properties are the script's: `root`)
    for (const d of isRoot ? [] : node.declared) {
      if (d.alias) continue;
      s[d.name] = d.expr === null || s[d.name] === undefined ? emptyProperty(d.type) : s[d.name];
      if (d.expr !== null) bindings.set(d.name, d.expr);
    }
    // (a ListModel as the model: its ListElements' properties)
    // (item L10q11: a ListModel with an id, given there or named, is followed: the script may change it)
    const model = node.objects.get('model');
    if (model && model.id && listModels[model.id]) bindings.set('model', model.id);
    else if (model) {
      bindings.delete('model');
      s.model = asListModel(elementsOf(model));
    }
    return { type, kind, types, state: s, bindings };
  };
  /** The objects whose children are not controls of the window (a Repeater's and a ListView's are their delegate, made for
   *  each item of the model) */
  const CLOSED = new Set<Kind>(['settings', 'message', 'filedialog', 'fileio', 'repeat', 'list']);
  const walk = (node: QmlNode, parent: Control | null, inst: Instance | null = null): void => {
    const made = describe(node, !parent);
    if (!made) {
      const type = typeName(node);
      if (!NOT_DRAWN.has(type)) unknown.add(type);
      // (a ButtonGroup with an id: what the radio buttons point to, kept for exclusivity)
      if (type === 'ButtonGroup' && node.id) state[node.id] = followed(node.id, { buttonGroup: true });
      return;
    }
    const { type, kind, types, state: s, bindings } = made;
    const key = inst ? `${inst.prefix}_${++inst.count}` : (node.id ?? `__c${++counter}`);
    if (inst && node.id) inst.locals.set(node.id, key);
    const c: Control = {
      node, kind, key, type, parent, types, bindings, el: null, paint: () => {}, inputs: [],
      ctx: inst?.ctx ?? null, locals: inst?.locals ?? null, item: inst?.item ?? null, instances: [], made: null, items: [], version: 0,
    };
    controls.push(c);
    byKey.set(key, c);
    state[key] = followed(key, s);
    for (const [, prop] of watchedOf(c)) watched.add(`${key}\n${prop}`);
    const modelId = bindings.get('model')?.trim() ?? '';
    if (modelId in listModels) {
      s.__model = modelId;
      s.model = listModels[modelId];
    }
    if (CLOSED.has(kind)) return;
    for (const child of node.children) walk(child, c, inst);
  };
  // --- Item L10q20: a view's delegate as the worker makes it: its objects in the order of walk(), each with its constant
  // values, its bindings and its handlers
  const templates: Template[] = [];
  const templatePlaces = new Map<QmlNode, number>();
  const templateOf = (view: QmlNode): number => {
    const known = templatePlaces.get(view);
    if (known !== undefined) return known;
    const list = KINDS[typeName(view)] === 'list';
    const signal = (name: string): string | undefined => (view.handlers.has(name) ? functionOf({ kind: 'repeat' }, name, view.handlers.get(name)!) : undefined);
    const template: Template = { list, added: signal('onItemAdded'), removed: signal('onItemRemoved'), parts: [] };
    const at = templates.push(template) - 1;
    templatePlaces.set(view, at);
    const read = (node: QmlNode, parent: number): void => {
      const made = describe(node, false);
      if (!made) return;
      const { type, kind, types, state: s, bindings } = made;
      const part: TemplatePart = { id: node.id, type, kind, parent, state: {}, types, bindings: [], handlers: [], ...functionsOf(node) };
      for (const [name, expr] of bindings) {
        if (name === 'ButtonGroup.group') part.group = `g:${expr}`;
        else if (CONSTANT.test(expr)) {
          try {
            s[name] = asKept(types[name] ?? 'var', evaluate(expr, GLOBALS, {}), s);
          } catch {
            // (a value its type does not take: as it was)
          }
        } else part.bindings.push([name, expr]);
      }
      part.state = packValues(s, true) as Record<string, unknown>;
      for (const [name, prop] of watchedIn(node, type, kind, s)) part.handlers.push([prop, functionOf({ kind }, name, node.handlers.get(name)!)]);
      for (const [name, of] of [['Component.onCompleted', 'completed'], ['Component.onDestruction', 'destroyed']] as const) {
        const code = node.handlers.get(name);
        if (code !== undefined) part[of] = functionOf({ kind }, name, code);
      }
      if (node.props.has('currentIndex')) part.indexed = true;
      const i = template.parts.push(part) - 1;
      if (kind === 'repeat' || kind === 'list') part.template = templateOf(node);
      if (!CLOSED.has(kind)) for (const child of node.children) read(child, i);
    };
    const delegate = delegateOf(view);
    if (delegate) read(delegate, -1);
    return at;
  };
  /** An object's own functions, which its script calls */
  const functionsOf = (node: QmlNode): Pick<WindowPart, 'functions'> => (node.functions.size ? { functions: [...node.functions] } : {});
  /** The window's objects as the worker knows them */
  const partsNow = (): Record<string, WindowPart> =>
    Object.fromEntries(
      controls.map((c): [string, WindowPart] => [
        c.key,
        {
          type: c.type,
          kind: c.kind,
          parent: c.parent?.key ?? null,
          ...(c.kind === 'repeat' || c.kind === 'list' ? { template: templateOf(c.node) } : {}),
          ...(c.node.props.has('currentIndex') || held.has(`${c.key}\ncurrentIndex`) ? { indexed: true as const } : {}),
          ...(c.item ? { item: [c.item.view, c.item.uid, c.item.key] as [string, number, string] } : {}),
          ...(c.node.id ? { id: c.node.id } : {}),
          // (the root object's are the script's)
          ...(c.parent ? functionsOf(c.node) : {}),
        },
      ]),
    );
  walk(qmlFile.root, null);
  const rootControl = controls[0];

  // --- A Repeater's and a ListView's instances: its delegate made for each item, again when its model changes (its
  // old instances go, with the controls inside them)
  /** Item L10q10: each item's section (QQuickViewSection::sectionString: the role section.property names, or its
   *  first character with ViewSection.FirstCharacter) */
  const sectionsOf = (c: Control, list: unknown[]): string[] => {
    const property = evaluate(c.node.props.get('section.property') ?? "''", GLOBALS, {});
    if (c.kind !== 'list' || typeof property !== 'string' || !property) return list.map(() => '');
    const criteria = evaluate(c.node.props.get('section.criteria') ?? '0', GLOBALS, {});
    return list.map((item) => {
      const v = typeof item === 'object' && item !== null ? (item as Record<string, unknown>)[property] : undefined;
      const text = v === undefined || v === null ? '' : String(v);
      return criteria === 1 ? text.slice(0, 1) : text;
    });
  };
  /** Item L10q11: a ListView's section.labelPositioning (ViewSection's flags: 1 InlineLabels, 2 CurrentLabelAtStart,
   *  4 NextLabelAtEnd) */
  const labelPositioningOf = (c: Control): number => {
    const v = evaluate(c.node.props.get('section.labelPositioning') ?? '1', GLOBALS, {});
    return typeof v === 'number' ? v : 1;
  };
  /** Item L10q19: the controls made since the last run, whose Component.onCompleted is still to run */
  const born: Control[] = [];
  /** Makes the items again; `uids` (item L10q20): the worker's, the ones with the same number as before kept */
  const instantiate = (c: Control, uids?: number[]): boolean => {
    const list = items(c);
    const made = packedText(list);
    if (made === c.made && (!uids || (uids.length === c.items.length && uids.every((uid, i) => c.items[i].uid === uid)))) return false;
    c.made = made;
    c.version++;
    c.rows = new Map();
    const before_ = new Map(uids ? c.items.map((item, i) => [item.uid, [item, c.instances[i]] as const]) : []);
    /** The controls of an item that stays, the first its delegate's */
    const staying = new Map<number, Control[]>();
    for (const uid of uids ?? []) {
      const item = before_.get(uid)?.[0];
      const within = (o: Control): boolean => o.item === item || (!!o.parent && o.parent !== c && within(o.parent));
      if (item) staying.set(uid, controls.filter((o) => o !== c && within(o)));
    }
    const stay = new Set([...staying.values()].flat());
    const old = new Set<Control>();
    const inside = (p: Control): void => {
      for (const o of controls) {
        if (o.parent !== p || old.has(o)) continue;
        old.add(o);
        inside(o);
      }
    };
    inside(c);
    for (const o of stay) old.delete(o);
    for (const o of old) {
      for (const name of [...o.bindings.keys(), ...watchedOf(o).map(([, prop]) => prop)]) {
        for (const kept of [notes, firsts, held, freed, watched, acts]) kept.delete(`${o.key}\n${name}`);
      }
      byKey.delete(o.key);
      delete state[o.key];
      delete raws[o.key];
    }
    const before = controls.filter((o) => !old.has(o) && !stay.has(o));
    controls.splice(0, controls.length, ...before);
    c.instances = [];
    c.items = [];
    const delegate = delegateOf(c.node);
    const s = state[c.key];
    // (item L10q10: a ListView's header, footer, highlight and section labels, made again with its items)
    const list_ = c.kind === 'list';
    const made_ = (node: QmlNode | null, prefix: string, more: Record<string, unknown> = {}): Control | undefined => {
      if (!node) return undefined;
      const at = controls.length;
      walk(node, c, { item: null, ctx: () => ({ ...(c.ctx?.() ?? {}), ...more }), locals: new Map(c.locals ?? []), prefix: `${prefix}${c.key}`, count: 0 });
      return controls.length > at ? controls[at] : undefined;
    };
    c.header = list_ ? made_(componentOf(c.node, 'header'), '__h') : undefined;
    c.sections = new Map();
    const sectionOf = sectionsOf(c, list);
    const sectionBy = evaluate(c.node.props.get('section.property') ?? "''", GLOBALS, {});
    if (list_ && sectionBy) s.__section = [sectionBy, evaluate(c.node.props.get('section.criteria') ?? '0', GLOBALS, {})];
    const sectionLabel = list_ ? componentOf(c.node, 'section.delegate') : null;
    // (item L10q11: section.labelPositioning, ViewSection.InlineLabels by default)
    const positioning = labelPositioningOf(c);
    const differs = (a: string, b: string) => a.toLowerCase() !== b.toLowerCase();
    // (the labels kept at the start and at the end of the view: one for each section, made as Qt's sets its one)
    c.sticky = { current: new Map(), next: new Map(), of: sectionOf, flags: positioning };
    if (sectionLabel && positioning & 6) {
      [...new Set(sectionOf.filter(Boolean))].forEach((section, i) => {
        if (positioning & 2) {
          const label = made_(sectionLabel, `__S${i}_`, { section });
          if (label) c.sticky!.current.set(section, label);
        }
        if (positioning & 4) {
          const label = made_(sectionLabel, `__N${i}_`, { section });
          if (label) c.sticky!.next.set(section, label);
        }
      });
    }
    if (delegate) {
      list.forEach((_, index) => {
        const section = sectionOf[index];
        const previous = index > 0 ? sectionOf[index - 1] : '';
        // (a section's label before its first item, as Qt's InlineLabels: where the section changes (in any case), and
        // not empty; with CurrentLabelAtStart and no InlineLabels, only the first item's)
        if (sectionLabel && section && differs(section, previous) && (positioning & 1 || (index === 0 && positioning & 2))) {
          const label = made_(sectionLabel, `__s${index}_`, { section });
          if (label) c.sections!.set(index, label);
        }
        // (item L10q13: what the delegate's script changed, when the model is a JavaScript list: its modelData, its roles)
        // (item L10q20: of its row now: an item that stays may have another)
        const uid = uids?.[index] ?? index;
        const kept = before_.get(uid);
        if (kept) {
          kept[0].index = index;
          controls.push(...staying.get(uid)!);
          c.items.push(kept[0]);
          if (kept[1]) c.instances.push(kept[1]);
          return;
        }
        const own = (): Record<string, unknown> => {
          const row = items(c)[self.index];
          const over = c.rows?.get(self.index);
          const roles = { ...(typeof row === 'object' && row !== null && !Array.isArray(row) ? (row as Record<string, unknown>) : {}), ...over?.roles };
          const data = over && 'modelData' in over ? over.modelData : row;
          const of = c.sticky?.of ?? [];
          return {
            ...roles,
            index: self.index,
            modelData: data,
            model: { ...roles, index: self.index, modelData: data },
            ...(list_
              ? { ListView: { ...LIST_VIEW, isCurrentItem: Number(s.currentIndex) === self.index, view: s, section: of[self.index] ?? '', previousSection: of[self.index - 1] ?? '', nextSection: of[self.index + 1] ?? '' } }
              : {}),
          };
        };
        const self: Item = { view: c.key, uid, key: `__i${c.key}_${uid}`, index, own, up: c.item };
        const at = controls.length;
        walk(delegate, c, { item: self, ctx: () => ({ ...(c.ctx?.() ?? {}), ...own() }), locals: new Map(c.locals ?? []), prefix: self.key, count: 0 });
        c.items.push(self);
        if (controls.length > at) c.instances.push(controls[at]);
      });
    }
    c.footer = list_ ? made_(componentOf(c.node, 'footer'), '__f') : undefined;
    c.highlight = list_ ? made_(componentOf(c.node, 'highlight'), '__l') : undefined;
    // (item L10q20: the worker ran the ones of the items it made)
    born.push(...controls.slice(before.length).filter((o) => !stay.has(o) && !(uids && o.item)));
    raws[c.key].count = list.length;
    // (item L10q11: its headerItem, footerItem and highlightItem: the controls' keys for the worker, and here)
    if (list_) {
      for (const [name, at, made] of [['headerItem', '__header', c.header], ['footerItem', '__footer', c.footer], ['highlightItem', '__highlight', c.highlight]] as const) {
        if (made) s[at] = made.key;
        else delete s[at];
        Object.defineProperty(s, name, { get: () => (made ? (state[made.key] ?? null) : null), enumerable: false, configurable: true });
      }
    }
    // (ListView: the first item is the current one once there are items, as Qt's)
    if (c.kind === 'list' && !uids) {
      const now = Number(s.currentIndex);
      if (now >= list.length) s.currentIndex = list.length - 1;
      else if (now < 0 && list.length && !c.bindings.has('currentIndex')) s.currentIndex = 0;
    }
    return true;
  };

  /** Whether a binding is the page's only: a list whose model is a ListModel, which the page links */
  const isLocal = (c: Control, name: string, expr: string): boolean =>
    name === 'ButtonGroup.group' || (name === 'model' && (Object.keys(listModels).some((id) => new RegExp(String.raw`(?<![\w$.])${id.replace(/\$/g, '\\$')}(?![\w$])`).test(expr)) || modelPath(c) !== null));
  const isViewModel = (c: Control, name: string): boolean => name === 'model' && (c.kind === 'repeat' || c.kind === 'list');
  /** The bindings not evaluated yet, or that read something changed here since, evaluated; then the instances of the
   *  models that changed, and their bindings */
  const followBindings = (): void => {
    for (let round = 0; round < 4; round++) {
      // (again while one changes what another reads; a few times, for the ones that go round in a loop)
      for (let pass = 0, more = true; more && pass < 8; pass++) {
        more = false;
        for (const c of controls) {
          for (const [name, expr] of c.bindings) {
            const id = `${c.key}\n${name}`;
            const note = notes.get(id);
            if (name === 'ButtonGroup.group' || (note && (note.there || !due(note)))) continue;
            // (item L10q20: the worker's: a view's model, whose items it makes, and a function Qt.binding was given, which
            // reads the variables it was made with)
            if (note && ((theirs && isViewModel(c, name)) || freed.has(id))) {
              note.there = true;
              continue;
            }
            more = true;
            const at = clock;
            const read = (reading = new Set<string>());
            const v = evaluate(expr, scopeOf(c), state[c.key]);
            reading = null;
            const before = new Map(note?.deps);
            notes.set(id, { deps: [...read].map((dep) => [dep, before.get(dep) ?? ++order]), at: v === FAILED ? -1 : at, there: v === FAILED });
            if (!note && !CONSTANT.test(expr)) firsts.set(id, raws[c.key][name]);
            if (v === FAILED) continue;
            // (a ComboBox goes back to its first item when its model is another one)
            const first = !!note && c.kind === 'combo' && name === 'model' && !isLocal(c, name, expr) && packedText(v) !== packedText(raws[c.key].model);
            try {
              state[c.key][name] = asKept(c.types[name] ?? 'var', v, raws[c.key]);
              if (first) state[c.key].currentIndex = items(c).length ? 0 : -1;
            } catch {
              // (a value its type does not take: the property stays as it was, as in QML)
            }
          }
        }
        for (const c of controls) derive(c);
      }
      if (theirs) break;
      let made = false;
      for (const c of [...controls]) if ((c.kind === 'repeat' || c.kind === 'list') && byKey.get(c.key) === c) made = instantiate(c) || made;
      if (!made) break;
    }
  };
  /** A property changed by the user, as the control itself sets it: its binding is still followed (the prototype) */
  const put = (c: Control, name: string, value: unknown): void => {
    state[c.key][name] = value;
    acts.add(`${c.key}\n${name}`);
  };
  /** A property set by the script (a handler run here): its binding no longer followed */
  const set = (c: Control, name: string, value: unknown): void => {
    put(c, name, value);
    undo(`${c.key}\n${name}`);
  };
  const undo = (id: string): void => {
    const [key, name] = id.split('\n');
    if (!key) rootBindings.delete(name);
    byKey.get(key)?.bindings.delete(name);
    notes.delete(id);
    freed.delete(id);
  };

  // --- A list's items and its current text and value (ComboBox's currentText, currentValue, count)
  const items = (c: Control): unknown[] => listItems(state[c.key].model);
  const textOf = (c: Control, item: unknown): string => itemText(item, state[c.key].textRole);
  const valueOf = (c: Control, item: unknown): unknown => itemValue(item, state[c.key].valueRole);
  const derive = (c: Control): void => {
    if (c.kind !== 'combo') return;
    const s = raws[c.key];
    const list = items(c);
    const i = Number(s.currentIndex);
    s.count = list.length;
    s.currentText = i >= 0 && i < list.length ? textOf(c, list[i]) : '';
    s.currentValue = i >= 0 && i < list.length ? valueOf(c, list[i]) : undefined;
  };

  // --- Radio buttons: one checked in a group (a ButtonGroup, or the radio buttons of the same parent)
  const groupOf = (c: Control): string => {
    const g = c.node.props.get('ButtonGroup.group');
    return g ? `g:${g}` : `p:${c.parent?.key ?? ''}`;
  };
  const exclusive = (checked: Control): void => {
    const group = groupOf(checked);
    for (const other of controls) if (other !== checked && other.kind === 'radio' && groupOf(other) === group && state[other.key].checked) put(other, 'checked', false);
  };

  // --- Settings (Qt.labs.settings): the properties kept by category; an alias is a control's property
  const settings = controls.filter((c) => c.kind === 'settings');
  const settingsKey = (c: Control): string => {
    const category = state[c.key].category;
    return `leve.plugin.${typeof category === 'string' && category ? category : store}`;
  };
  const loadSettings = (): void => {
    for (const c of settings) {
      let kept: Record<string, unknown> = {};
      try {
        kept = unpackValues(JSON.parse(localStorage.getItem(settingsKey(c)) ?? '{}')) as Record<string, unknown>;
      } catch {
        // (none kept, or not readable)
      }
      for (const d of c.node.declared) {
        if (!(d.name in kept)) continue;
        const [target, prop] = d.alias ? splitAlias(d.alias) : [c.key, d.name];
        const t = byKey.get(target);
        if (!t || !prop) continue;
        const now = state[t.key][prop];
        if (now === undefined || typeof now === typeof kept[d.name]) {
          state[t.key][prop] = kept[d.name];
          held.add(`${t.key}\n${prop}`);
        }
        if (t.kind === 'radio' && kept[d.name] === true) exclusive(t);
      }
    }
  };
  const keepSettings = (): void => {
    for (const c of settings) {
      const kept: Record<string, unknown> = {};
      for (const d of c.node.declared) {
        const [target, prop] = d.alias ? splitAlias(d.alias) : [c.key, d.name];
        const t = byKey.get(target);
        if (t && prop && state[t.key][prop] !== undefined) kept[d.name] = state[t.key][prop];
      }
      try {
        localStorage.setItem(settingsKey(c), JSON.stringify(packValues(kept)));
      } catch {
        // (storage full or blocked: kept for this window only)
      }
    }
  };
  const splitAlias = (alias: string): [string, string] => {
    const dot = alias.indexOf('.');
    return dot < 0 ? [alias, ''] : [alias.slice(0, dot), alias.slice(dot + 1)];
  };

  // --- The window
  const el = document.createElement('dialog');
  el.className = 'dlg pw-panel pw-qml';
  el.dataset.plugin = store;
  const headingId = newId();
  el.setAttribute('aria-labelledby', headingId);
  const head = make('header', 'dlg-head');
  const h = make('h2', '', title);
  h.id = headingId;
  const close = button('', 'b ic');
  close.setAttribute('aria-label', t('close'));
  close.title = t('close');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  head.append(h, close);
  const body = make('div', 'pw-qml-body');
  if (unknown.size) {
    const note = make('p', 'pw-qml-note', t('pluginUnshown', [...unknown].join(', ')));
    note.setAttribute('role', 'note');
    body.append(note);
  }
  el.append(head, body);

  // --- Running the plugin's code
  /** Item L10q17: a value as the code the worker runs names it: JSON, its dates and addresses made again there */
  const literal = (value: unknown): string => {
    const text = JSON.stringify(packValues(value));
    return text === JSON.stringify(value) ? text : `__leveUnpack(${text})`;
  };
  /** The code run in the delegate's instance of `c` (its index, modelData, roles and ids), with its own properties */
  const within = (c: Control, code: string): string => {
    const [around, depth] = scopeText(c);
    return `${around}${code}${' }'.repeat(depth)}`;
  };
  const scopeText = (c: Control): Scope => {
    // (item L10q20: an item's names, as the worker has them)
    if (c.item) return [`with (__leveScope(${JSON.stringify(c.item.key)})) { with (${c.key}) { `, 2];
    const inner = `with (${c.key}) { `;
    if (!c.ctx && !c.locals?.size) return [inner, 1];
    const ctx = { ...(c.ctx?.() ?? {}) };
    if (ctx.ListView && typeof ctx.ListView === 'object') ctx.ListView = { ...LIST_VIEW, isCurrentItem: (ctx.ListView as { isCurrentItem: boolean }).isCurrentItem };
    const locals = [...(c.locals ?? [])].map(([id, key]) => `${id}: ${key}`).join(', ');
    const given = `Object.assign(${literal(ctx)}, { ${locals} })`;
    return [`with (${given}) { ${inner}`, 2];
  };
  /** The Repeater or ListView whose delegate `c` is in */
  const viewOf = (c: Control): Control | null => {
    let view = c.parent;
    while (view && view.kind !== 'list' && view.kind !== 'repeat') view = view.parent;
    return view;
  };
  /** Item L10q13: where a view's ListModel is, for the worker: a ListModel's id, then for a ListModel in a role of
   *  an item, that item's index and the role (`model: members` or `model: model.members` in a delegate); null when
   *  the model is not a ListModel */
  const modelPath = (view: Control): unknown[] | null => {
    const id = state[view.key]?.__model;
    if (typeof id === 'string') return [id];
    const role = /^(?:model\.)?([A-Za-z_$][\w$]*)$/.exec(view.bindings.get('model')?.trim() ?? '')?.[1];
    const outer = viewOf(view);
    const ctx = view.ctx?.() ?? {};
    if (!role || !outer || !Array.isArray(ctx[role]) || typeof ctx.index !== 'number') return null;
    const up = modelPath(outer);
    return up ? [...up, ctx.index, role] : null;
  };
  /** A handler as a function, with the signal's parameters */
  function functionOf(c: { kind: Kind }, name: string, code: string): string {
    return /^function\b/.test(code) ? code : `function (${paramsOf(c, name).join(', ')}) ${code.startsWith('{') ? code : `{ ${code}; }`}`;
  }
  /** The code that runs a control's handlers, with its own properties in scope and the signal's arguments */
  const handlerCode = (c: Control, handlers: string[], args: unknown[]): string =>
    handlers
      .map((name) => {
        const code = c.node.handlers.get(name);
        return code === undefined ? '' : within(c, `(${functionOf(c, name, code)}).apply(null, ${literal(args)});`);
      })
      .filter(Boolean)
      .join('\n');
  /** A control's on…Changed handlers, by the property each one follows (not Muse's text signals, which have arguments) */
  function watchedOf(c: Control): [string, string][] {
    return c.parent ? watchedIn(c.node, c.type, c.kind, raws[c.key] ?? {}) : [];
  }
  function watchedIn(node: QmlNode, type: string, kind: Kind, s: Record<string, unknown>): [string, string][] {
    return [...node.handlers.keys()].flatMap((name): [string, string][] => {
      const m = /^on([A-Z]\w*)Changed$/.exec(name);
      if (!m || (type.startsWith('muse:') && name in PARAMS)) return [];
      const prop = m[1][0].toLowerCase() + m[1].slice(1);
      return prop in s || (kind === 'list' && prop === 'currentItem') ? [[name, prop]] : [];
    });
  }
  /** The root object's on…Changed handlers, each as a function, by the property it follows */
  const rootHandlers = [...qmlFile.root.handlers].flatMap(([name, code]): [string, string][] => {
    const m = /^on([A-Z]\w*)Changed$/.exec(name);
    const prop = m ? m[1][0].toLowerCase() + m[1].slice(1) : '';
    return rootNames.includes(prop) ? [[prop, /^function\b/.test(code) ? code : `function () ${code.startsWith('{') ? code : `{ ${code}; }`}`]] : [];
  });
  /** Item L10q19: the controls in the order QML evaluates their bindings (QQmlObjectCreator::finalize: the last made
   *  first), then the delegates' instances as they were made, each in that order too */
  const bindingOrder = (): Control[] => {
    const instances = new Map<unknown, Control[]>();
    for (const c of controls) if (c.ctx && (theirs || !c.item)) instances.set(c.ctx, [c, ...(instances.get(c.ctx) ?? [])]);
    return [...controls.filter((c) => !c.ctx).reverse(), ...[...instances.values()].flat()];
  };
  /** What the worker follows during a run: when the window opens, every binding, to be evaluated; then the ones that read
   *  something, and the ones the page could not evaluate and that something changed here reaches */
  const liveRun = (opening: boolean): LiveRun => {
    const scopes: [text: string, depth: number][] = [];
    const places = new Map<Control, number>();
    const place = (c: Control): number => {
      if (!places.has(c)) places.set(c, scopes.push([...scopeText(c)]) - 1);
      return places.get(c)!;
    };
    const sent = new Set(opening ? [] : acts);
    const bindings: LiveRun['bindings'] = [];
    const roots = (): void => {
      for (const [name, expr] of rootBindings) {
        const id = `\n${name}`;
        const note = notes.get(id);
        // (a value that does not go between runs, as a score's element, is evaluated again)
        // (item L10q20: unless the worker still has it)
        const reached = !!note && due(note, sent);
        if (!opening && !(name in root) && !reached) bindings.push([id, expr, -1, null, 'quiet', note?.deps ?? []]);
        else if (opening || reached) bindings.push([id, expr, -1, null]);
        else if (note?.deps.length) bindings.push([id, expr, -1, note.deps]);
      }
    };
    let rooted = false;
    for (const c of bindingOrder()) {
      if (c.ctx && !rooted) {
        rooted = true;
        roots();
      }
      for (const [name, expr] of c.bindings) {
        const id = `${c.key}\n${name}`;
        const note = notes.get(id);
        if (name === 'ButtonGroup.group' || (opening && CONSTANT.test(expr))) continue;
        const where = () => (freed.has(id) ? -1 : place(c));
        if (opening) bindings.push(held.has(id) ? [id, expr, where(), null, 'hold'] : [id, expr, where(), null]);
        else if (note && due(note, sent)) bindings.push([id, expr, where(), null]);
        else if (note?.deps.length) bindings.push([id, expr, where(), note.deps]);
      }
    }
    if (!rooted) roots();
    const handlers: LiveRun['handlers'] = rootHandlers.map(([prop, code]) => [`\n${prop}`, code, -1]);
    for (const c of controls) if (!opening || !c.item) for (const [name, prop] of watchedOf(c)) handlers.push([`${c.key}\n${prop}`, functionOf(c, name, c.node.handlers.get(name)!), place(c)]);
    const groups = Object.fromEntries(controls.filter((c) => c.kind === 'radio' && !(opening && c.item)).map((c) => [c.key, groupOf(c)]));
    return { ...(opening ? { opening } : {}), order, bindings, handlers, scopes, acts: [...sent], groups };
  };
  /** What a run gave back, put in the window with nothing told: the worker has followed it all. `sentAt`: what the user
   *  changed after it was sent stays */
  const apply = (sentAt: number, back: Record<string, unknown>): boolean => {
    const live = back.__live as LiveBack | undefined;
    const open = unpacker(Array.isArray(back.__refs) ? back.__refs : []);
    const given = new Set(live?.set);
    order = Math.max(order, live?.order ?? 0);
    const isFresh = new Set<string>();
    const views = back.__views as Record<string, ViewBack> | undefined;
    const states = Object.entries(back);
    // (the ListModels first, which the views' items are of)
    for (const [key, value] of states) {
      // (item L10q11: a ListModel as the script left it; the lists that show it are made again)
      const model = value as { listModel?: unknown; items?: unknown } | null;
      if (key in listModels && model?.listModel === true && Array.isArray(model.items)) {
        // (item L10q13: its dates and addresses made again, and the ListModels in its items)
        listModels[key] = asListModel(unpackValues(model.items) as Record<string, unknown>[]);
        listModelRoles[key].roles = (model as { roles?: unknown }).roles ?? [];
      }
    }
    if (views) {
      const before = theirs ? new Set(controls) : new Set(controls.filter((c) => !c.item));
      theirs = true;
      for (const [id, note] of notes) if (id.endsWith('\nmodel') && note.at >= 0 && note.there) note.there = false;
      // (a view in an item of another one is there once that one's items are)
      const done = new Set<string>();
      for (let c: Control | undefined; (c = controls.find((o) => o.key in views && !done.has(o.key))); ) {
        done.add(c.key);
        const [uids, path] = views[c.key];
        const given_ = back[c.key] as Record<string, unknown>;
        const o = raws[c.key];
        delete o.__model;
        if (path) {
          o.model = modelAt(path);
          if (path.length === 1) o.__model = path[0];
        } else if ('model' in given_) o.model = open(given_.model);
        if (c.kind === 'list' && 'currentIndex' in given_ && (changedAt.get(`${c.key}\ncurrentIndex`) ?? 0) <= sentAt) o.currentIndex = given_.currentIndex;
        instantiate(c, uids);
      }
      for (const c of controls) if (!before.has(c)) isFresh.add(c.key);
    }
    for (const [key, value] of states) {
      if (key in listModels) continue;
      const o = byKey.has(key) ? raws[key] : undefined;
      if (!live || !o || typeof value !== 'object' || value === null) continue;
      for (const [name, v] of Object.entries(value as Record<string, unknown>)) {
        const id = `${key}\n${name}`;
        // (a list or an object may have changed inside)
        const inside = typeof v === 'object' && v !== null;
        if (views && key in views && (name === 'model' || name === 'count')) continue;
        if (name.startsWith('__') || ((given.has(id) || inside || isFresh.has(key) || !(name in o)) && (changedAt.get(id) ?? 0) <= sentAt)) o[name] = open(v);
      }
      // (item L10q11: a model set is no longer its ListModel)
      if (given.has(`${key}\nmodel`) && !(views && key in views)) {
        const id = (value as { __model?: string }).__model;
        if (id && id in listModels) o.model = listModels[id];
        else delete o.__model;
      }
    }
    for (const id of live?.unbound ?? []) undo(id);
    for (const [id, expr] of Object.entries(live?.made ?? {})) {
      const [key, name] = id.split('\n');
      if (key) byKey.get(key)?.bindings.set(name, expr);
      else rootBindings.set(name, expr);
      freed.add(id);
    }
    for (const [id, deps] of Object.entries(live?.bound ?? {})) notes.set(id, { deps, at: sentAt, there: false });
    // (the page's own bindings, which the worker does not follow)
    const changes = new Set(live?.told);
    for (const c of theirs ? [] : controls) {
      const id = `${c.key}\nmodel`;
      const expr = c.bindings.get('model');
      if (expr !== undefined && isLocal(c, 'model', expr) && notes.get(id)?.deps.some(([dep]) => changes.has(dep))) notes.delete(id);
    }
    // (item L10q13: what a delegate of a JavaScript list changed: its modelData, its row's roles)
    const rows = (typeof back.__rows === 'object' && back.__rows !== null ? Object.fromEntries(Object.entries(back.__rows).map(([at, row]) => [at, open(row)])) : {}) as Record<string, { modelData?: unknown; roles?: Record<string, unknown> }>;
    if (views) for (const c of controls) c.rows?.clear();
    for (const [at, row] of Object.entries(rows)) {
      const [key, index] = at.split('\n');
      const view = byKey.get(key);
      if (!view) continue;
      const over = (view.rows ??= new Map()).get(Number(index)) ?? {};
      if ('modelData' in row) over.modelData = row.modelData;
      if (row.roles) over.roles = { ...over.roles, ...row.roles };
      view.rows.set(Number(index), over);
    }
    if (back.__root && typeof back.__root === 'object') root = Object.fromEntries(Object.entries(back.__root).map(([name, v]) => [name, open(v)]));
    // (what its FileIO objects wrote: kept for the next read, and saved where its FileDialog said)
    for (const write of Array.isArray(back.__writes) ? (back.__writes as PluginWrite[]) : []) {
      const [path, data, binary] = write;
      files[path] = data;
      const target = saveTargets.get(path);
      if (target) void saveFile(target, path, data, binary);
    }
    return back.__quit === true;
  };
  /** Item L10q20: the items of a ListModel, where the worker says it is: its id, then for one in a role of an item, the
   *  item's index and the role… */
  function modelAt(path: unknown[]): unknown {
    let model: unknown = listModels[String(path[0])];
    for (let i = 1; i + 1 < path.length; i += 2) model = (model as Record<string, unknown>[] | undefined)?.[Number(path[i])]?.[String(path[i + 1])];
    return model ?? [];
  }
  /** Whether the worker has something to do: a handler of what changed here, or a binding only it can evaluate */
  const worker = (): boolean =>
    [...acts].some((id) => watched.has(id) || (theirs && /\ncurrentIndex$/.test(id) && byKey.get(id.split('\n')[0])?.kind === 'list')) ||
    [...notes].some(([id, note]) => (note.there || id.startsWith('\n') || freed.has(id) || (theirs && id.endsWith('\nmodel') && isViewModel(byKey.get(id.split('\n')[0]) ?? rootControl, 'model'))) && due(note));
  /** The Component.onCompleted of the controls made, each on its own (one that fails does not stop the others) */
  const completedCode = (made: Control[]): string =>
    made
      .flatMap((c) => {
        const code = c.node.handlers.get('Component.onCompleted');
        if (code === undefined) return [];
        const call = `(${/^function\b/.test(code) ? code : `function () ${code.startsWith('{') ? code : `{ ${code}; }`}`})();`;
        return [`try { ${c === rootControl ? call : within(c, call)} } catch (e) { console.error(e); }`];
      })
      .join('\n');
  /** The root object's own values of QtQuick's and MuseScore's (title, version, width…), which a script may read */
  const rootGiven = Object.fromEntries(
    [...qmlFile.root.props].flatMap(([name, expr]): [string, unknown][] => {
      const v = name.includes('.') || name in raws[rootControl.key] || name === 'menuPath' ? FAILED : evaluate(expr, GLOBALS, {});
      return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? [[name, v]] : [];
    }),
  );
  // (one run at a time, in the order the user acted; what the user changes meanwhile stays, as only what the script
  // changed comes back)
  type How = 'open' | 'run' | 'auto' | 'paint';
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;
  /** The runs that followed one another without the user (on…Changed handlers that change more): at most a few */
  let chain = 0;
  const runOne = async (accept: string, how: How): Promise<void> => {
    if (!el.isConnected) return;
    const opening = how === 'open';
    const live = liveRun(opening);
    const sentAt = clock;
    acts.clear();
    const dirty = [...changedAt].flatMap(([id, at]) => (at > synced ? [id] : []));
    synced = sentAt;
    // (item L10q19: what is in two places is one; when the window opens, what a binding gives is still to come)
    const packer = new Packer();
    const sent: Record<string, Record<string, unknown>> = {};
    for (const [key, o] of Object.entries(raws)) {
      const out: Record<string, unknown> = (sent[key] = {});
      for (const [name, value] of Object.entries(o)) {
        const id = `${key}\n${name}`;
        const v = opening && firsts.has(id) && !held.has(id) ? firsts.get(id) : value;
        if (name.startsWith('__')) out[name] = v;
        else if (v !== undefined) packer.put(out, name, v, true);
      }
    }
    const rootOut: Record<string, unknown> = {};
    for (const [name, v] of Object.entries(root)) packer.put(rootOut, name, v);
    // (item L10q11: the ListModels with an id, which the script may change)
    for (const [id, items] of Object.entries(listModels)) if (!(id in sent)) sent[id] = { listModel: true, items: packValues(items), ...listModelRoles[id] };
    // (item L10q10: each canvas's pixels and the pictures it loaded, for getImageData)
    if (reads) {
      for (const [key, canvas] of canvases) {
        if (!sent[key]) continue;
        const pixels = canvas.pixels();
        if (pixels) sent[key].__pixels = pixels;
        const images: Record<string, Pixels> = {};
        for (const [url, image] of canvasImages.get(key) ?? []) if (image.ok) images[url] = (image.pixels ??= pixelsOfImage(image.img));
        if (Object.keys(images).length) sent[key].__images = images;
      }
    }
    // (item L10q17: the properties' types, the root object's under '')
    const types: Record<string, Record<string, string>> = { ...Object.fromEntries(controls.map((c) => [c.key, c.types])), '': typesOf(qmlFile.root) };
    const more = {
      completed: false as const,
      // (item L10q20: the window's objects, its views' delegates, and what changed here since the last run)
      session,
      dirty,
      parts: partsNow(),
      templates,
      rootGiven,
      ...(Object.keys(rootOut).length ? { root: rootOut } : {}),
      rootNames,
      types,
      live,
      ...(packer.refs.length ? { refs: packer.refs } : {}),
      ...(Object.keys(files).length ? { files: { ...files } } : {}),
    };
    // (what could not be evaluated here is the worker's now: not asked again until what it read changes)
    for (const note of notes.values()) if (note.there && due(note)) note.at = sentAt;
    const back = await run(accept || ';', sent, more).catch(() => null);
    if (!el.isConnected) return;
    const quit = back ? apply(sentAt, back) : false;
    followBindings();
    keepSettings();
    paintAll();
    wireMice();
    if (quit) return shut();
    // (what the page changed after it, as a list made again: its handlers, and its bindings that are the worker's)
    const made = completedCode(born.splice(0));
    if ((made || worker()) && chain < 8) {
      chain++;
      void runCode(made, 'auto');
    }
    for (const c of controls) {
      const s = state[c.key];
      // (a Canvas's requestPaint(): its onPaint, but not from its own onPaint)
      if (c.kind === 'canvas' && s.__requestPaint) {
        delete s.__requestPaint;
        if (how !== 'paint') requestPaint(c);
      }
      // (item L10q10: the pictures its loadImage asked for)
      if (c.kind === 'canvas') for (const url of urlsOf(s, '__load')) loadImage(c, url);
      // (a FileDialog's open(), or visible set: the browser's file dialog)
      if (c.kind === 'filedialog' && (s.__open || s.visible === true)) {
        s.__open = false;
        s.visible = false;
        openFileDialog(c);
      }
    }
  };
  const runCode = (accept: string, how: How): Promise<void> => {
    pending++;
    el.setAttribute('aria-busy', 'true');
    queue = queue.then(() => runOne(accept, how)).finally(() => {
      if (--pending === 0) el.removeAttribute('aria-busy');
    });
    return queue;
  };
  /** A handler that only sets the control's own value, done here (the property and the argument it is set to) */
  const simple = (code: string): [string, number | 'not'] | null => {
    const inner = code
      .replace(/^function\s*\([^)]*\)\s*/, '')
      .replace(/^\{([\s\S]*)\}$/, '$1')
      .trim()
      .replace(/;$/, '')
      .trim();
    const not = /^(\w+)\s*=\s*!\s*\1$/.exec(inner);
    if (not) return [not[1], 'not'];
    const arg = /^(\w+)\s*=\s*(\w+)$/.exec(inner);
    const params = /^function\s*\(([^)]*)\)/.exec(code)?.[1].split(',').map((p) => p.trim()) ?? null;
    if (arg) {
      const at = params ? params.indexOf(arg[2]) : -1;
      if (at >= 0) return [arg[1], at];
    }
    return null;
  };
  /** The control a handler names by an id (in a delegate, its own ids first) */
  const named = (c: Control, id: string): Control | undefined => byKey.get(c.locals?.get(id) ?? id);
  /** After the page changed controls: the bindings, the Settings, the window drawn; with `code`, or a handler of what
   *  changed, the worker does it all, the handlers before the bindings, as QML does */
  const changed = (code: string): void => {
    let there = !!code || worker();
    if (!there) {
      acts.clear();
      followBindings();
      there = worker();
    }
    keepSettings();
    paintAll();
    wireMice();
    if (there) void runCode(code, 'run');
  };
  /** The user acted on a control: its handlers (`handlers`, in the order the control emits them) with `args` */
  const fire = (c: Control, handlers: string[], args: unknown[]): void => {
    chain = 0;
    // (not the on…Changed of what the user changed: the worker runs it with the bindings)
    const changes = new Set(watchedOf(c).filter(([, prop]) => acts.has(`${c.key}\n${prop}`)).map(([name]) => name));
    const own = handlers.filter((n) => c.node.handlers.has(n) && !changes.has(n));
    if (own.length === 1) {
      const code = c.node.handlers.get(own[0])!;
      const done = simple(functionOf(c, own[0], code));
      // (not a name of its delegate's model, as modelData = …: item L10q13, the worker's)
      if (done && done[0] in state[c.key]) {
        const [name, from] = done;
        set(c, name, from === 'not' ? !state[c.key][name] : args[from]);
        if (c.kind === 'radio' && name === 'checked' && state[c.key].checked === true) exclusive(c);
        return changed('');
      }
      const body = code.trim().replace(/^\{\s*([\s\S]*?)\s*;?\s*\}$/, '$1').replace(/;$/, '');
      // (a handler that only closes the window)
      if (/^quit\(\)$/.test(body)) return shut();
      // (a handler that only opens a FileDialog: the browser's file dialog right away, while the click counts)
      const opens = /^(\w+)\.open\(\)$/.exec(body);
      const dialog = opens ? named(c, opens[1]) : undefined;
      if (dialog?.kind === 'filedialog') {
        changed('');
        return openFileDialog(dialog);
      }
    }
    changed(own.length ? handlerCode(c, own, args) : '');
  };

  // --- Item L10q9: a FileDialog: the browser's file dialog to open a file (read here, for its FileIO), or its save
  // dialog (where it has one; else the file is downloaded), then its onAccepted, or its onRejected when cancelled
  const openFileDialog = (c: Control): void => {
    const s = state[c.key];
    const suffixes = filterSuffixes(s.nameFilters);
    const accepted = (urls: string[]) => {
      for (const [name, value] of [['selectedFile', urls[0]], ['currentFile', urls[0]], ['fileUrl', urls[0]], ['selectedFiles', urls], ['currentFiles', urls], ['fileUrls', urls]] as const) put(c, name, value);
      fire(c, ['onAccepted'], []);
    };
    if (Number(s.fileMode) === 2 || s.selectExisting === false) {
      const suffix = String(s.defaultSuffix || '').replace(/^\.?/, '.').replace(/^\.$/, '') || suffixes[0] || '.txt';
      const given = baseName(s.selectedFile || s.currentFile || s.fileUrl);
      const name = given || `${title.replace(/[<>:"/\\|?*]/g, '_')}${suffix}`;
      const description = String((Array.isArray(s.nameFilters) ? s.nameFilters[0] : s.nameFilters) ?? '').replace(/\s*\(.*$/, '') || suffix.slice(1).toUpperCase();
      void import('./saving').then(async ({ pickFile }) => {
        const picked = await pickFile(name, [{ description, mime: 'text/plain', suffix: suffix.slice(1) }], 'notavia-plugin');
        if (picked === 'cancel') return fire(c, ['onRejected'], []);
        const chosen = picked === 'download' ? name : picked.handle.name;
        saveTargets.set(`/${chosen}`, picked === 'download' ? 'download' : picked.handle);
        accepted([fileUrl(chosen)]);
      });
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = Number(s.fileMode) === 1 || s.selectMultiple === true;
    if (suffixes.length) setAccept(input, suffixes.map((suffix) => suffix.slice(1)));
    input.addEventListener('change', async () => {
      const picked = [...(input.files ?? [])];
      if (!picked.length) return fire(c, ['onRejected'], []);
      for (const f of picked) files[`/${f.name}`] = await f.text();
      accepted(picked.map((f) => fileUrl(f.name)));
    });
    input.addEventListener('cancel', () => fire(c, ['onRejected'], []));
    input.click();
  };
  /** A file a FileIO wrote, to where its FileDialog said: the file the user chose, or a download */
  const saveFile = async (target: FileSystemFileHandle | 'download', path: string, data: string, binary: boolean): Promise<void> => {
    const bytes = binary ? Uint8Array.from(data, (ch) => ch.charCodeAt(0) & 0xff) : new TextEncoder().encode(data);
    const { download, writeOrDownload } = await import('./saving');
    const mime = binary ? 'application/octet-stream' : 'text/plain';
    if (target === 'download') download(path.slice(1), bytes, mime);
    // (a FileIO may write the file again: the next writes go to the downloads too, once the browser refused this one)
    else if ((await writeOrDownload(target, bytes, mime, false).catch((error: unknown) => console.error('[plugin]', error))) === 'downloaded') saveTargets.set(path, 'download');
  };

  // --- Item L10q9: a Canvas: its onPaint in the worker, whose drawing comes back to be drawn here; once the window has
  // run its opening code (Qt paints the canvas on the frame after it is made)
  let opened = false;
  const paintWanted = new Set<Control>();
  const painting = new Set<Control>();
  const requestPaint = (c: Control): void => {
    if (!opened) return void paintWanted.add(c);
    if (painting.has(c) || !c.node.handlers.has('onPaint')) return;
    painting.add(c);
    const s = state[c.key];
    void runCode(handlerCode(c, ['onPaint'], [{ x: 0, y: 0, width: s.width, height: s.height }]), 'paint').finally(() => painting.delete(c));
  };
  // --- Item L10q10: a Canvas's pictures (drawImage, loadImage) and the pixels getImageData reads. A file is loaded
  // once for each canvas (QQuickCanvasItem::loadImage, by the address given); its imageLoaded comes when it is loaded
  // or failed, and drawImage draws it only once it is loaded, as Qt's (a drawImage before loads it)
  /** The plugin reads a canvas's pixels: each canvas keeps a copy at one pixel per unit, sent with each run */
  const reads = /\b(getImageData|toDataURL)\b/.test(qml);
  const canvases = new Map<string, { el: HTMLCanvasElement; copy: HTMLCanvasElement | null; ratio: () => number; pixels: () => Pixels | null }>();
  const canvasImages = new Map<string, Map<string, { img: HTMLImageElement; ok: boolean | null; pixels?: Pixels }>>();
  const pixelsOfImage = (img: HTMLImageElement): Pixels => {
    const made = scratch(img.naturalWidth, img.naturalHeight);
    if (!made) return [0, 0, ''];
    try {
      made.context.drawImage(img, 0, 0);
      return encodePixels(made.context.getImageData(0, 0, img.naturalWidth, img.naturalHeight));
    } catch {
      // (a picture of another site, which the browser will not read)
      return [0, 0, ''];
    }
  };
  const scratch = (w: number, h: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | null => {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const context = el.getContext('2d');
    return context ? { canvas: el, context } : null;
  };
  const urlsOf = (s: Record<string, unknown>, name: string): string[] => (Array.isArray(s[name]) ? (s[name] as string[]) : []);
  const loadImage = (c: Control, url: string): void => {
    const images = canvasImages.get(c.key) ?? new Map<string, { img: HTMLImageElement; ok: boolean | null; pixels?: Pixels }>();
    canvasImages.set(c.key, images);
    if (images.has(url)) return;
    const entry = { img: new Image(), ok: null as boolean | null };
    images.set(url, entry);
    const s = state[c.key];
    if (!urlsOf(s, '__load').includes(url)) s.__load = [...urlsOf(s, '__load'), url];
    const done = (ok: boolean): void => {
      entry.ok = ok;
      const now = state[c.key];
      if (!now || byKey.get(c.key) !== c || !el.isConnected) return;
      now.__load = urlsOf(now, '__load').filter((u) => u !== url);
      if (ok) now.__loaded = [...urlsOf(now, '__loaded'), url];
      else now.__failed = [...urlsOf(now, '__failed'), url];
      if (c.node.handlers.has('onImageLoaded')) fire(c, ['onImageLoaded'], []);
    };
    entry.img.addEventListener('load', () => done(true));
    entry.img.addEventListener('error', () => done(false));
    void pictureOf(url).then((src) => {
      if (src) entry.img.src = src;
      else done(false);
    });
  };
  /** A drawImage's picture for the canvas `c` (on its copy: the other canvas's copy) */
  const pictureFor = (c: Control, source: unknown, onCopy: boolean): Picture | null => {
    if (typeof source !== 'object' || source === null) return null;
    const { __url: url, __item: item } = source as { __url?: unknown; __item?: unknown };
    if (typeof url === 'string') {
      const loaded = canvasImages.get(c.key)?.get(url);
      if (!loaded) loadImage(c, url);
      return loaded?.ok ? { image: loaded.img, width: loaded.img.naturalWidth, height: loaded.img.naturalHeight, scale: 1 } : null;
    }
    const other = typeof item === 'string' ? canvases.get(item) : undefined;
    const s = typeof item === 'string' ? state[item] : undefined;
    if (!other || !s || !(Number(s.width) > 0 && Number(s.height) > 0)) return null;
    if (onCopy && other.copy) return { image: other.copy, width: other.copy.width, height: other.copy.height, scale: 1 };
    return { image: other.el, width: Number(s.width), height: Number(s.height), scale: other.ratio() };
  };

  /** A number of the control's size: its own, else its Layout's */
  const sizeOf = (s: Record<string, unknown>, name: 'width' | 'height'): number => {
    const Name = name === 'width' ? 'Width' : 'Height';
    for (const v of [s[name], s[`Layout.preferred${Name}`], s[`implicit${Name}`], s[`Layout.minimum${Name}`]]) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
    return NaN;
  };

  // --- Item L10q9: a MouseArea: its parent is clicked (with the keyboard too, where it is not an item of a list)
  const wired = new WeakSet<HTMLElement>();
  const wireMice = (): void => {
    for (const m of controls) {
      const target = m.kind === 'mouse' ? m.parent?.el : null;
      if (!target || wired.has(target)) continue;
      wired.add(target);
      target.classList.add('pw-qml-press');
      const press = (handlers: string[], event: MouseEvent | null): void => {
        // (the MouseArea of this element now: its instance may have been made again)
        const area = controls.find((o) => o.kind === 'mouse' && o.parent?.el === target);
        if (!area || !usable(area)) return;
        const box = target.getBoundingClientRect();
        const x = event ? event.clientX - box.left : box.width / 2;
        const y = event ? event.clientY - box.top : box.height / 2;
        fire(area, handlers, [{ x, y, button: 1, buttons: 1, modifiers: 0, accepted: true, wasHeld: false, source: 0 }]);
      };
      target.addEventListener('click', (event) => press(['onPressed', 'onReleased', 'onClicked'], event));
      target.addEventListener('dblclick', (event) => press(['onDoubleClicked'], event));
      if (target.closest('.pw-qml-list') || target instanceof HTMLButtonElement) continue;
      target.tabIndex = 0;
      target.setAttribute('role', 'button');
      target.addEventListener('keydown', (event) => {
        if (event.target !== target || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        press(['onPressed', 'onReleased', 'onClicked'], null);
      });
    }
  };
  /** Shown and usable, with its parents */
  const usable = (c: Control): boolean => {
    for (let p: Control | null = c; p; p = p.parent) if (state[p.key]?.enabled === false || state[p.key]?.visible === false) return false;
    return true;
  };

  // --- Drawing each control
  /** An element's children, with the keyboard's place kept when its control stays */
  const put_ = (box: HTMLElement, children: HTMLElement[]): void => {
    const focused = box.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    box.replaceChildren(...children);
    if (focused && document.activeElement !== focused && box.contains(focused)) focused.focus({ preventScroll: true });
  };
  const draw = (c: Control): HTMLElement | null => {
    const s = state[c.key];
    const muse = c.type.startsWith('muse:');
    switch (c.kind) {
      case 'column':
      case 'row':
      case 'grid':
      case 'group': {
        const box = c.kind === 'group' ? make('fieldset', 'dlg-sec pw-group pw-qml-group') : make('div', `pw-qml-${c.kind}`);
        const legend = c.kind === 'group' ? make('legend', '') : null;
        if (legend) box.append(legend);
        const inner = c.kind === 'group' ? make('div', 'pw-qml-column') : box;
        if (c.kind === 'group') box.append(inner);
        let label: HTMLElement | null = null;
        for (const child of controls.filter((o) => o.parent === c)) {
          const drawn = draw(child);
          if (!drawn) continue;
          inner.append(drawn);
          // (a label or a choice just before a field names it, as "Pivot" names its list, and "notes up to the next" its
          // number of measures)
          const input = child.inputs[0];
          if (label && input && !(input instanceof HTMLButtonElement) && !(input instanceof HTMLInputElement && (input.type === 'checkbox' || input.type === 'radio'))) {
            label.id ||= newId();
            input.setAttribute('aria-labelledby', label.id);
          }
          label = child.kind === 'label' || child.kind === 'check' || child.kind === 'radio' ? drawn : null;
        }
        c.paint = () => {
          if (c.type === 'Rectangle') {
            // (item L10q10: QML's "#AARRGGBB" is CSS's "#RRGGBBAA")
            const css = (v: unknown): string => {
              // (Qt.rgba's parts)
              const c = v as { r?: unknown; g: number; b: number; a?: number } | null;
              if (typeof c === 'object' && c !== null && typeof c.r === 'number') return `rgba(${c.r * 255}, ${c.g * 255}, ${c.b * 255}, ${c.a ?? 1})`;
              const text = String(v ?? '');
              return /^#[0-9a-f]{8}$/i.test(text) ? `#${text.slice(3)}${text.slice(1, 3)}` : text;
            };
            box.style.background = css(s.color);
            for (const name of ['width', 'height'] as const) {
              const size = Number(s[name]);
              box.style[name] = Number.isFinite(size) && size > 0 ? `${size}px` : '';
            }
            box.style.borderRadius = Number(s.radius) > 0 ? `${Number(s.radius)}px` : '';
            const border = Number(s['border.width']);
            // (Qt's pen: 1 wide and black, drawn once the QML gives either)
            const pen = c.node.props.has('border.color') || c.node.props.has('border.width');
            box.style.border = pen && border > 0 ? `${border}px solid ${css(s['border.color'] || 'black')}` : '';
          }
          if (legend) {
            legend.textContent = String(s.title ?? '');
            legend.hidden = !s.title;
          }
          const gap = Number(s.spacing);
          if (Number.isFinite(gap)) inner.style.gap = `${Math.max(0, gap)}px`;
          if (c.kind === 'grid') {
            const rowGap = Number(s.rowSpacing);
            const columnGap = Number(s.columnSpacing);
            if (Number.isFinite(rowGap)) box.style.rowGap = `${rowGap}px`;
            if (Number.isFinite(columnGap)) box.style.columnGap = `${columnGap}px`;
            const columns = Number(s.columns);
            box.style.gridTemplateColumns = columns > 0 ? `repeat(${Math.trunc(columns)}, auto)` : '';
            box.style.gridAutoFlow = columns > 0 ? '' : 'column';
          }
        };
        c.el = box;
        return box;
      }
      case 'repeat': {
        // (its instances are its parent's children: the box is not a box of its own)
        const box = make('div', 'pw-qml-repeat');
        let shownVersion = -1;
        c.paint = () => {
          if (shownVersion === c.version) return;
          shownVersion = c.version;
          put_(box, c.instances.map((o) => o.el ?? draw(o)).filter((d): d is HTMLElement => !!d));
        };
        c.el = box;
        return box;
      }
      case 'list': {
        // (Qt's ListView: the arrow keys move its current item; a click does what the delegate's MouseArea does)
        const box = make('div', 'pw-qml-list');
        box.tabIndex = 0;
        box.setAttribute('role', 'list');
        let shownVersion = -1;
        let rows: HTMLElement[] = [];
        let shownCurrent = -1;
        box.addEventListener('keydown', (event) => {
          const horizontal = Number(s.orientation) === 1;
          const step = event.key === (horizontal ? 'ArrowRight' : 'ArrowDown') ? 1 : event.key === (horizontal ? 'ArrowLeft' : 'ArrowUp') ? -1 : 0;
          if (event.target !== box) return;
          if (event.key === 'Enter' || event.key === ' ') {
            const row = rows[Number(s.currentIndex)];
            const target = row?.querySelector<HTMLElement>('.pw-qml-press') ?? null;
            if (target) {
              event.preventDefault();
              target.click();
            }
            return;
          }
          if (!step || !usable(c)) return;
          event.preventDefault();
          const now = Number(s.currentIndex);
          const to = Math.max(0, Math.min(c.instances.length - 1, now + step));
          if (to === now) return;
          put(c, 'currentIndex', to);
          fire(c, [], []);
        });
        // (item L10q10: its header and footer, before and after the items; a section's label before the section's
        // first item; its highlight behind the current item, in place of the app's mark)
        let highlight: HTMLElement | null = null;
        const part = (control: Control | undefined, className: string): HTMLElement | null => {
          const drawn = control ? draw(control) : null;
          if (!drawn) return null;
          const wrap = make('div', className);
          wrap.append(drawn);
          return wrap;
        };
        // (item L10q11: the section labels kept at the start and the end of the view, and the inline ones, as Qt's
        // QQuickListViewPrivate::updateStickySections places them)
        let head: HTMLElement | null = null;
        let foot: HTMLElement | null = null;
        let labels: HTMLElement[] = [];
        let atStart = new Map<string, HTMLElement>();
        let atEnd = new Map<string, HTMLElement>();
        const placeLabels = (): void => {
          const flags = c.sticky?.flags ?? 1;
          if (!(flags & 6) || !rows.length) return;
          const vertical = Number(s.orientation) !== 1;
          const pos = (e: HTMLElement) => (vertical ? e.offsetTop : e.offsetLeft);
          const size = (e: HTMLElement) => (vertical ? e.offsetHeight : e.offsetWidth);
          const viewPos = vertical ? box.scrollTop : box.scrollLeft;
          let endPos = viewPos + (vertical ? box.clientHeight : box.clientWidth);
          let first: HTMLElement | null = null;
          let last: HTMLElement | null = null;
          for (const label of labels) {
            const visTop = !(flags & 2) || pos(label) >= viewPos;
            const visBot = !(flags & 4) || pos(label) + size(label) < endPos;
            label.style.visibility = visTop && visBot ? '' : 'hidden';
            if (visTop && !first) first = label;
            if (pos(label) + size(label) < endPos) last = label;
          }
          const of = c.sticky?.of ?? [];
          // (the current section: the first item's that ends after the view's start)
          const top = rows.findIndex((row) => pos(row) + size(row) > viewPos);
          const current = of[top < 0 ? 0 : top] ?? '';
          for (const [section, label] of atStart) {
            const shown = section === current && viewPos > 0 && (!head || pos(head) + size(head) < viewPos);
            label.hidden = !shown;
            if (!shown) continue;
            let at = viewPos;
            if (head) at = Math.max(pos(head) + size(head), at);
            if (first) at = Math.min(at, pos(first) - size(label));
            if (foot) at = Math.min(pos(foot) - size(label), at);
            label.style.transform = vertical ? `translateY(${at}px)` : `translateX(${at}px)`;
          }
          if (!atEnd.size) return;
          // (the next section: the first one after the last item in view)
          const shownEnd = [...atEnd.values()].find((label) => !label.hidden);
          if (!(flags & 1) && shownEnd) endPos -= size(shownEnd);
          let lastIn = -1;
          rows.forEach((row, i) => {
            if (pos(row) < endPos) lastIn = i;
          });
          const lastSection = of[Math.max(0, lastIn)] ?? '';
          const next = of.slice(lastIn + 1).find((section) => section.toLowerCase() !== lastSection.toLowerCase()) ?? '';
          for (const [section, label] of atEnd) {
            const shown = !!next && section === next;
            label.hidden = !shown;
            if (!shown) continue;
            let at = endPos - size(label);
            if (foot) at = Math.min(pos(foot) - size(label), at);
            if (last) at = Math.max(at, pos(last) + size(last));
            label.style.transform = vertical ? `translateY(${at}px)` : `translateX(${at}px)`;
          }
        };
        // (item L10q12: its currentSection, the section of the first item that ends after the view's start, as
        // QQuickListViewPrivate::updateCurrentSection, from "" once the list is laid out; when it changes, the
        // bindings and onCurrentSectionChanged, as the prototype runs it when the window opens)
        const syncSection = (): void => {
          if (!el.isConnected || byKey.get(c.key) !== c) return;
          const vertical = Number(s.orientation) !== 1;
          const viewPos = vertical ? box.scrollTop : box.scrollLeft;
          const top = rows.findIndex((row) => (vertical ? row.offsetTop + row.offsetHeight : row.offsetLeft + row.offsetWidth) > viewPos);
          const now = rows.length ? (c.sticky?.of[top < 0 ? 0 : top] ?? '') : '';
          if (now === s.currentSection) return;
          s.currentSection = now;
          changed('');
        };
        let placing = false;
        const place = (): void => {
          if (placing) return;
          placing = true;
          const frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: () => void) => setTimeout(f, 16);
          frame(() => {
            placing = false;
            placeLabels();
            syncSection();
          });
        };
        box.addEventListener('scroll', place, { passive: true });
        /** Where the highlight was last put (its move and resize are animated from there) */
        let highlightAt: [number, number, number, number] | null = null;
        c.paint = () => {
          if (shownVersion !== c.version) {
            shownVersion = c.version;
            shownCurrent = -1;
            highlightAt = null;
            const all: HTMLElement[] = [];
            head = part(c.header, 'pw-qml-list-part');
            if (head) all.push(head);
            labels = [];
            rows = c.instances.map((instance, i) => {
              const label = part(c.sections?.get(i), 'pw-qml-list-part pw-qml-section');
              if (label) {
                all.push(label);
                labels.push(label);
              }
              const row = make('div', 'pw-qml-item');
              row.setAttribute('role', 'listitem');
              const drawn = instance.el ?? draw(instance);
              if (drawn) row.append(drawn);
              all.push(row);
              return row;
            });
            foot = part(c.footer, 'pw-qml-list-part');
            if (foot) all.push(foot);
            const kept = (labels_: Map<string, Control> | undefined): Map<string, HTMLElement> => {
              const out = new Map<string, HTMLElement>();
              for (const [section, label] of labels_ ?? []) {
                const drawn = part(label, 'pw-qml-list-part pw-qml-section pw-qml-sticky');
                if (!drawn) continue;
                drawn.hidden = true;
                drawn.setAttribute('aria-hidden', 'true');
                out.set(section, drawn);
              }
              return out;
            };
            atStart = kept(c.sticky?.current);
            atEnd = kept(c.sticky?.next);
            highlight = part(c.highlight, 'pw-qml-highlight');
            highlight?.setAttribute('aria-hidden', 'true');
            box.classList.toggle('pw-qml-highlit', !!highlight);
            put_(box, [...all, ...atStart.values(), ...atEnd.values(), ...(highlight ? [highlight] : [])]);
            place();
          }
          const current = Number(s.currentIndex);
          rows.forEach((row, i) => {
            row.classList.toggle('pw-qml-current', i === current);
            if (i === current) row.setAttribute('aria-current', 'true');
            else row.removeAttribute('aria-current');
          });
          if (highlight) {
            const row = rows[current];
            highlight.hidden = !row;
            if (row && s.highlightFollowsCurrentItem !== false) {
              // (item L10q11: moved and resized at the list's speeds, as Qt's SmoothedAnimation: easing in and out)
              const to: [number, number, number, number] = [row.offsetLeft, row.offsetTop, row.offsetWidth, row.offsetHeight];
              const from = highlightAt;
              highlightAt = to;
              const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
              if (from && !still) {
                const move = Math.max(smoothedMs(to[0] - from[0], s.highlightMoveVelocity, s.highlightMoveDuration), smoothedMs(to[1] - from[1], s.highlightMoveVelocity, s.highlightMoveDuration));
                const width = smoothedMs(to[2] - from[2], s.highlightResizeVelocity, s.highlightResizeDuration);
                const height = smoothedMs(to[3] - from[3], s.highlightResizeVelocity, s.highlightResizeDuration);
                highlight.style.transition = `transform ${move}ms ${SMOOTHED}, width ${width}ms ${SMOOTHED}, height ${height}ms ${SMOOTHED}`;
              } else highlight.style.transition = 'none';
              highlight.style.transform = `translate(${to[0]}px, ${to[1]}px)`;
              highlight.style.width = `${to[2]}px`;
              highlight.style.height = `${to[3]}px`;
            }
          }
          placeLabels();
          if (current !== shownCurrent) {
            shownCurrent = current;
            rows[current]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          }
          box.classList.toggle('pw-qml-horizontal', Number(s.orientation) === 1);
          box.style.gap = `${Math.max(0, Number(s.spacing) || 0)}px`;
          const height = sizeOf(s, 'height');
          box.style.height = Number.isFinite(height) && height > 0 ? `${height}px` : '';
          const width = sizeOf(s, 'width');
          box.style.width = Number.isFinite(width) && width > 0 ? `${width}px` : '';
        };
        c.el = box;
        return box;
      }
      case 'image': {
        const img = document.createElement('img');
        img.className = 'pw-qml-image';
        img.alt = '';
        img.decoding = 'async';
        let shownSource: string | null = null;
        const FIT = ['fill', 'contain', 'cover', 'none', 'none', 'none', 'none'];
        c.paint = () => {
          const source = String(s.source ?? '');
          if (source !== shownSource) {
            shownSource = source;
            img.removeAttribute('src');
            void pictureOf(source).then((url) => {
              if (shownSource === source && url) img.src = url;
            });
          }
          const width = sizeOf(s, 'width');
          const height = sizeOf(s, 'height');
          const w = Number.isFinite(width) && width > 0 ? width : Number(s['sourceSize.width']);
          const h = Number.isFinite(height) && height > 0 ? height : Number(s['sourceSize.height']);
          img.style.width = Number.isFinite(w) && w > 0 ? `${w}px` : '';
          img.style.height = Number.isFinite(h) && h > 0 ? `${h}px` : '';
          img.style.objectFit = FIT[Number(s.fillMode)] ?? 'fill';
        };
        c.el = img;
        return img;
      }
      case 'canvas': {
        const canvas = document.createElement('canvas');
        canvas.className = 'pw-qml-canvas';
        let size = '';
        let context: CanvasRenderingContext2D | null = null;
        const replayed: Replay = { gradients: new Map(), ratio: 1, texts: [], picture: (source) => pictureFor(c, source, false), scratch };
        // (item L10q10: where the plugin reads its pixels, a copy at one pixel per unit, which getImageData reads)
        const copy = reads ? document.createElement('canvas') : null;
        let copyContext: CanvasRenderingContext2D | null = null;
        const copied: Replay = { gradients: new Map(), ratio: 1, texts: [], picture: (source) => pictureFor(c, source, true), scratch };
        const pixels = (): Pixels | null => {
          try {
            return copyContext && copy?.width && copy.height ? encodePixels(copyContext.getImageData(0, 0, copy.width, copy.height)) : null;
          } catch {
            // (a canvas the browser will not read: none)
            return null;
          }
        };
        canvases.set(c.key, { el: canvas, copy, ratio: () => replayed.ratio, pixels });
        c.paint = () => {
          let width = sizeOf(s, 'width');
          if (!Number.isFinite(width) && s['Layout.fillWidth'] === true) width = canvas.parentElement?.clientWidth ?? 0;
          const w = Math.max(0, Math.round(Number.isFinite(width) ? width : 0));
          const height = sizeOf(s, 'height');
          const h = Math.max(0, Math.round(Number.isFinite(height) ? height : 0));
          const now = `${w}x${h}`;
          if (now !== size) {
            // (a new size: the canvas empty again, and its onPaint, as Qt's)
            size = now;
            const ratio = (replayed.ratio = window.devicePixelRatio || 1);
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
            canvas.style.width = `${w}px`;
            canvas.style.height = `${h}px`;
            context = canvas.getContext('2d');
            context?.setTransform(ratio, 0, 0, ratio, 0, 0);
            replayed.texts = [];
            if (copy) {
              copy.width = w;
              copy.height = h;
              copyContext = copy.getContext('2d', { willReadFrequently: true });
              copied.texts = [];
            }
            s.width = w;
            s.height = h;
            if (w && h) requestPaint(c);
          }
          const drawing = s.__paint;
          if (Array.isArray(drawing) && drawing.length) {
            if (context) replay(context, drawing as unknown[][], replayed);
            if (copyContext) replay(copyContext, drawing as unknown[][], copied);
            s.__paint = [];
          }
        };
        c.el = canvas;
        return canvas;
      }
      case 'separator': {
        c.el = make('hr', 'pw-qml-separator');
        return c.el;
      }
      case 'label': {
        const p = make('p', 'pw-qml-label');
        // (item L10q13: a plain text keeps its spaces and line ends; one with tags is read as Qt's StyledText: its
        // spaces and line ends are one space, <br> a line end, and the entities their characters)
        const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
        c.paint = () => {
          const raw = String(s.text ?? '');
          p.textContent = /<\/?[a-z][^>]*>/i.test(raw)
            ? raw.replace(/\s+/g, ' ').trimStart().replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|nbsp);/g, (_, e: string) => ENTITIES[e])
            : raw;
        };
        c.el = p;
        return p;
      }
      case 'button': {
        const b = button('', 'btn');
        b.addEventListener('click', () => {
          if (!state[c.key].enabled) return;
          if (state[c.key].checkable && !muse) put(c, 'checked', !state[c.key].checked);
          fire(c, ['onToggled', 'onClicked'], []);
        });
        c.paint = () => {
          const text = String(s.text || s.toolTipTitle || '');
          b.textContent = text;
          b.className = s.accentButton || s.highlighted ? 'btn primary' : 'btn';
          if (s.toolTipTitle && s.toolTipTitle !== text) b.title = String(s.toolTipTitle);
          if (s.checkable) b.setAttribute('aria-pressed', String(!!s.checked));
        };
        c.inputs = [b];
        c.el = b;
        return b;
      }
      case 'check':
      case 'radio': {
        const label = make('label', 'dlg-check');
        const input = document.createElement('input');
        input.type = c.kind === 'radio' ? 'radio' : 'checkbox';
        if (c.kind === 'radio') input.name = `qml-${groupOf(c)}`;
        const text = make('span', '');
        label.append(input, text);
        input.addEventListener('change', () => {
          const wanted = input.checked;
          input.checked = !!state[c.key].checked;
          if (!state[c.key].enabled) return paintAll();
          if (!muse && !(c.kind === 'radio' && state[c.key].checked)) {
            put(c, 'checked', c.kind === 'radio' ? true : wanted);
            if (c.kind === 'radio' && !watched.size) exclusive(c);
            fire(c, ['onCheckedChanged', 'onToggled', 'onClicked'], [state[c.key].checked]);
          } else fire(c, ['onToggled', 'onClicked'], [wanted]);
        });
        c.paint = () => {
          text.textContent = String(s.text ?? '');
          input.checked = !!s.checked;
        };
        c.inputs = [input];
        c.el = label;
        return label;
      }
      case 'combo': {
        const select = document.createElement('select');
        select.addEventListener('change', () => {
          const index = select.selectedIndex;
          select.selectedIndex = Number(state[c.key].currentIndex);
          if (!state[c.key].enabled) return;
          if (!muse) {
            put(c, 'currentIndex', index);
          }
          fire(c, muse ? ['onActivated'] : ['onCurrentIndexChanged', 'onActivated'], [index, valueOf(c, items(c)[index])]);
        });
        let shownItems = '';
        c.paint = () => {
          const list = items(c).map((item) => textOf(c, item));
          const joined = JSON.stringify(list);
          if (joined !== shownItems) {
            shownItems = joined;
            select.replaceChildren(...list.map((text, i) => new Option(text, String(i))));
          }
          select.selectedIndex = Number(s.currentIndex);
        };
        c.inputs = [select];
        c.el = select;
        return select;
      }
      case 'spin':
      case 'number':
      case 'slider': {
        const input = document.createElement('input');
        input.type = c.kind === 'slider' ? 'range' : 'number';
        const valueName = c.kind === 'number' ? 'currentValue' : 'value';
        const range = (): [number, number, number, number] =>
          c.kind === 'number'
            ? [Number(s.minValue), Number(s.maxValue), Number(s.step) || 1, Math.max(0, Math.trunc(Number(s.decimals)) || 0)]
            : [Number(s.from), Number(s.to), Number(s.stepSize) || (c.kind === 'spin' ? 1 : 0), c.kind === 'spin' ? 0 : 6];
        const kept = (n: number): number => {
          const [from, to, , decimals] = range();
          return Number(Math.min(Math.max(from, to), Math.max(from, n)).toFixed(decimals));
        };
        // (what is typed stays until it is given: Enter, the field left, an arrow; then the control shows its value)
        let typing = false;
        let given = '';
        input.addEventListener('input', () => (typing = true));
        const commit = (n: number): void => {
          typing = false;
          given = input.value;
          if (!state[c.key].enabled || !Number.isFinite(n) || input.value.trim() === '') return paintAll();
          const next = kept(n);
          if (c.kind === 'number') return fire(c, ['onValueEdited'], [next]);
          if (next === state[c.key].value) return paintAll();
          put(c, 'value', next);
          fire(c, c.kind === 'spin' ? ['onValueChanged', 'onValueModified'] : ['onValueChanged', 'onMoved'], []);
        };
        // (the field left after Enter gave its value: not given twice)
        input.addEventListener('change', () => input.value !== given && commit(Number(input.value)));
        if (c.kind !== 'slider') {
          input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') return commit(Number(input.value));
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            commit(Number(state[c.key][valueName]) + (event.key === 'ArrowUp' ? 1 : -1) * range()[2]);
          });
        }
        const wrap = make('span', c.kind === 'slider' ? 'pw-qml-slider' : 'dlg-num pw-qml-num');
        wrap.append(input);
        const unit = c.kind === 'number' ? make('span', 'dlg-unit') : null;
        if (unit) wrap.append(unit);
        c.paint = () => {
          const [from, to, step] = range();
          input.min = String(from);
          input.max = String(Math.max(from, to));
          input.step = c.kind === 'slider' && step ? String(step) : 'any';
          if (!typing) given = input.value = String(s[valueName]);
          if (unit) unit.textContent = String(s.measureUnitsSymbol ?? '');
        };
        c.inputs = [input];
        c.el = wrap;
        return wrap;
      }
      case 'field':
      case 'area': {
        const input = c.kind === 'area' ? document.createElement('textarea') : document.createElement('input');
        input.className = c.kind === 'area' ? 'pd-text pw-qml-area' : 'pw-qml-field';
        input.spellcheck = false;
        input.setAttribute('autocomplete', 'off');
        const textName = muse ? 'currentText' : 'text';
        // (QtQuick's fields hold what is typed; a Muse field's currentText is set by its handler)
        input.addEventListener('input', () => {
          if (!muse) put(c, 'text', input.value);
        });
        input.addEventListener('change', () => {
          if (!state[c.key].enabled) return;
          fire(c, muse ? ['onTextChanged', 'onTextEdited', 'onTextEditingFinished'] : ['onTextChanged', 'onTextEdited', 'onEditingFinished', 'onAccepted'], [input.value]);
        });
        // (what is typed stays until the property changes)
        let shownText: string | null = null;
        c.paint = () => {
          const text = String(s[textName] ?? '');
          if (text !== shownText) {
            if (input.value !== text) input.value = text;
            shownText = text;
          }
          input.placeholder = String(s.placeholderText || s.hint || '');
          input.readOnly = !!s.readOnly;
        };
        c.inputs = [input];
        c.el = input;
        return input;
      }
      case 'box': {
        const box = make('div', 'pw-qml-box');
        const children = controls.filter((o) => o.parent === c);
        const standard = (Array.isArray(s.buttons) ? s.buttons : []).filter((n): n is number => typeof n === 'number');
        // (the app's order: the standard buttons, Cancel among them, then the box's own buttons)
        for (const id of standard) {
          const b = button(STANDARD[id]?.() ?? BUTTON_TYPES[id] ?? '', 'btn');
          b.addEventListener('click', () => fire(c, ['onStandardButtonClicked'], [id]));
          box.append(b);
        }
        for (const child of children) {
          const drawn = draw(child);
          if (drawn) box.append(drawn);
          if (child.kind === 'button' && Number(evaluate(child.node.props.get('buttonRole') ?? '-1', GLOBALS, {})) === 0) state[child.key].accentButton = true;
        }
        c.el = box;
        return box;
      }
      default:
        return null;
    }
  };
  /** An Image's source as an address the page shows: one of the web, or a file of the plugin */
  const pictureOf = async (source: string): Promise<string | null> => {
    if (!source) return null;
    if (/^(data:|blob:|https?:)/i.test(source)) return source;
    if (/^(qrc:|image:)/i.test(source)) return null;
    return file(source.replace(/^file:(\/\/)?/i, '').replace(/^\.\//, '')).catch(() => null);
  };

  /** Each control as the state says: shown or not, usable or not (also through its parents) */
  const paintAll = (): void => {
    for (const c of controls) {
      c.paint();
      if (!c.el) continue;
      const s = state[c.key];
      c.el.hidden = s.visible === false;
      let on = true;
      for (let p: Control | null = c; p; p = p.parent) if (state[p.key].enabled === false) on = false;
      for (const input of c.inputs) input.disabled = !on;
      if (c.el.tagName === 'LABEL') c.el.classList.toggle('pw-qml-off', !on);
      if (c.kind === 'list' || c.el.classList.contains('pw-qml-press')) c.el.setAttribute('aria-disabled', String(!on));
      // (Layout.alignment: Qt's flags, vertical in a row, horizontal in a column, both in a grid; a Repeater's items
      // are its parent's)
      let parent = c.parent;
      while (parent?.kind === 'repeat') parent = parent.parent;
      const align = Number(s['Layout.alignment']) || 0;
      const vertical = align & 32 ? 'start' : align & 64 ? 'end' : align & 128 ? 'center' : '';
      const horizontal = align & 1 ? 'start' : align & 2 ? 'end' : align & 4 ? 'center' : '';
      if (parent && (parent.kind === 'row' || parent.kind === 'grid' || parent.kind === 'box')) {
        c.el.style.flexGrow = s['Layout.fillWidth'] === true ? '1' : '';
        const span = Number(s['Layout.columnSpan']);
        c.el.style.gridColumn = span > 1 ? `span ${Math.trunc(span)}` : '';
        c.el.style.alignSelf = vertical;
        if (parent.kind === 'grid') c.el.style.justifySelf = horizontal;
      } else if (parent && parent.kind !== 'list') {
        // (anchors.fill: parent fills its parent's width too)
        const fills = s['Layout.fillWidth'] === true || c.node.props.get('anchors.fill') === 'parent';
        c.el.style.alignSelf = horizontal || (fills ? 'stretch' : '');
      }
    }
  };

  // --- Closing: Cancel's quit(), the cross and Esc
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const shut = (): void => {
    if (!el.isConnected) return;
    keepSettings();
    const inside = el.contains(document.activeElement);
    el.close();
    el.remove();
    // (after the run it may be in)
    void queue.then(() => closed(session));
    if (inside && opener?.isConnected) opener.focus({ preventScroll: true });
  };
  close.addEventListener('click', shut);
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    shut();
  });

  // --- Made: the bindings, the Settings, the window drawn; then the plugin's code that runs when it opens
  followBindings();
  loadSettings();
  // (radio buttons: one checked per group, the first of a group when the QML checked several)
  for (const c of controls) if (c.kind === 'radio' && state[c.key].checked) exclusive(c);
  followBindings();
  const drawn = rootControl ? draw(rootControl) : null;
  if (drawn) body.append(drawn);
  // (the QML's width when it is a number; a binding of the layout's size is the window's own)
  const given = evaluate(qmlFile.root.props.get('width') ?? 'NaN', GLOBALS, {});
  const width = typeof given === 'number' ? given : NaN;
  if (Number.isFinite(width) && width > 0) el.style.setProperty('--qml-width', `${Math.round(width)}px`);
  document.body.append(el);
  el.show();
  paintAll();
  wireMice();
  el.querySelector<HTMLElement>('.pw-qml-body :is(input, select, textarea, button):not(:disabled)')?.focus({ preventScroll: true });

  // When the window opens: its bindings, then the Component.onCompleted of the delegates' instances and of the others (each
  // before the ones inside it, and the last of them first, as the prototype runs them), then the plugin's onRun
  // (ExtensionBuilder::load: made, then runPlugin)
  const inside = (c: Control): Control[] => [c, ...controls.filter((o) => o.parent === c && !o.ctx).reverse().flatMap(inside)];
  born.length = 0;
  acts.clear();
  const opening = [completedCode([...controls.filter((c) => c.ctx && !c.item), ...inside(rootControl)]), "if (typeof __leveOnRun === 'function') __leveOnRun();"];
  void runCode(opening.join('\n'), 'open');
  opened = true;
  for (const c of paintWanted) requestPaint(c);
  paintWanted.clear();
}
