// Item L10q8: the window of a user's plugin (a QML plugin whose pluginType is "dialog" or "dock", or an extension's
// "form" action), drawn from its own QML, as the desktop shows it in its ExtensionViewerDialog: not modal, over the
// score (alwaysAboveApp), titled with the action's title or the plugin's. The QML is read as a tree (qmlTree.ts) and
// each control of QtQuick.Controls and Muse.UiComponents that the plugins use is drawn in the app's style (buttons,
// check boxes, radio buttons, lists, spin boxes, number fields, text fields and areas, sliders, labels, group boxes,
// the layouts, the ButtonBox); a control it cannot draw is named in a note at the top, and the rest works.
// What the controls hold is kept here, by their QML ids (`state`): a property's binding is evaluated here and again
// after each change, until the user or the script sets the property (then it is no longer followed, as in QML). The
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
// where the browser cannot ask), and a FileIO reads the file chosen and writes the file to save. The bindings that
// need the worker are evaluated there after every run, and a control's on…Changed handlers run when the script, a
// binding or the user changes the property (the root object's when the script changes its property).
import './propertyDialogs.css';
import './pluginWindows.css';
import { button } from './dialog';
import { make, newId } from './dialogFields';
import { encodePixels, replay, type Picture, type Pixels, type Replay } from './qmlCanvas';
import { t } from './i18n';
import type { PluginWrite } from './pluginRuntime';
import { BUTTON_TYPES, buttonBoxModel, parseQml, typeName, type QmlNode } from './qmlTree';
import { inQml, QML_LOCALE_ENUMS, QT_DATES } from './qmlLocale';
import { asProperty, emptyProperty, isTyped, packedText, packValues, QmlDate, qtDateString, unpackValues } from './qmlValues';

/** Runs `accept` (the code of a handler, or what the window runs when it opens) in the worker with the controls, by
 *  their ids; gives the controls back as the script left them (with `__root`, `__quit`, `__bound` and `__writes`), or
 *  null when it did not run */
export type WindowRun = (
  accept: string,
  ids: Record<string, unknown>,
  more: { completed?: false; root?: Record<string, unknown>; rootNames: string[]; types?: Record<string, Record<string, string>>; files?: Record<string, string> },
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
  combo: { model: [], currentIndex: 0, textRole: '', valueRole: '' },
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
};
/** A MouseArea's handlers get the mouse event */
const paramsOf = (c: Control, name: string): string[] => (c.kind === 'mouse' ? ['mouse'] : (PARAMS[name] ?? []));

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

/** ListView's orientations; in a delegate, also ListView.isCurrentItem and ListView.view */
const LIST_VIEW = { Horizontal: 1, Vertical: 2 };
/** Names the bindings may read here (QML's global objects, as far as a binding of a plugin uses them) */
const QT = {
  AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, AlignCenter: 132, AlignBaseline: 256,
  Horizontal: 1, Vertical: 2, LeftToRight: 0, RightToLeft: 1, Checked: 2, Unchecked: 0, PartiallyChecked: 1,
  PointingHandCursor: 13, ArrowCursor: 0, LeftButton: 1, RightButton: 2,
  rgba: (r: number, g: number, b: number, a = 1) => `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})`,
  resolvedUrl: (url: unknown) => String(url),
  platform: { os: 'wasm' },
  // (item L10q16: Qt.formatDate, Qt.formatTime, Qt.formatDateTime, Qt.locale and Qt's formats of dates)
  ...QT_DATES,
};
const GLOBALS: Record<string, unknown> = {
  qsTr: (text: unknown) => String(text),
  qsTranslate: (_context: unknown, text: unknown) => String(text),
  Qt: QT,
  // (item L10q14: QML's Date, whose texts are Qt's, "Tue Dec 15 09:30:00 2026 GMT-0300"; the page's own Date stays)
  Date: QmlDate,
  Locale: QML_LOCALE_ENUMS,
  Text: { AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, WordWrap: 1, Wrap: 4, NoWrap: 0, WrapAnywhere: 3, ElideRight: 1, ElideNone: 3, PlainText: 0, RichText: 1, AutoText: 2, StyledText: 4, MarkdownText: 3 },
  Image: { Stretch: 0, PreserveAspectFit: 1, PreserveAspectCrop: 2, Tile: 3, TileVertically: 4, TileHorizontally: 5, Pad: 6 },
  ListView: LIST_VIEW,
  // (item L10q10: a ListView's section.criteria and section.labelPositioning)
  ViewSection: { FullString: 0, FirstCharacter: 1, InlineLabels: 1, CurrentLabelAtStart: 2, NextLabelAtEnd: 4 },
  FileDialog: { OpenFile: 0, OpenFiles: 1, SaveFile: 2 },
  ButtonBoxModel: buttonBoxModel(),
  ui: { theme: {} },
  parent: null,
  curScore: null,
  mscoreVersion: 40706,
  mscoreMajorVersion: 4,
  mscoreMinorVersion: 7,
  mscoreUpdateVersion: 6,
};
const FAILED = Symbol('failed');
const compiled = new Map<string, ((scope: object, self: object) => unknown) | null>();
/** Why the last binding could not be evaluated here */
let lastError: unknown = null;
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
  if (!fn) {
    lastError = null;
    return FAILED;
  }
  const value = fn;
  try {
    return inQml(() => value(scope, self));
  } catch (error) {
    lastError = error;
    return FAILED;
  }
}
/** A text written as a value (not reading anything): a number, a text, true... */
const literals = new Map<string, boolean>();
const isLiteral = (expr: string): boolean => {
  let known = literals.get(expr);
  if (known === undefined) {
    const scope = new Proxy({}, { has: () => true, get: () => { throw new Error('reads'); } });
    known = evaluate(expr, scope, {}) !== FAILED;
    literals.set(expr, known);
  }
  return known;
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

/** A delegate's instance being made: what it reads (index, modelData, the roles), its ids, and its controls' keys */
interface Instance {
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
  /** Its bindings: property, its text; not followed once set */
  bindings: Map<string, string>;
  /** The element drawn, and what writes the state to it */
  el: HTMLElement | null;
  paint: () => void;
  /** The element that takes the keyboard (for enabled) */
  inputs: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement)[];
  /** Item L10q9: in a delegate's instance, what its bindings and handlers read (index, modelData...) and its ids */
  ctx: (() => Record<string, unknown>) | null;
  locals: Map<string, string> | null;
  /** A Repeater's or a ListView's instances (their top controls), and the model they were made from */
  instances: Control[];
  made: string | null;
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
 *  `file`: the plugin's other files (its pictures). */
export function openQmlWindow(qml: string, title: string, run: WindowRun, store: string, file: PluginFile = async () => null): void {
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
  /** The root object's properties, as the script last left them */
  let root: Record<string, unknown> = {};
  const rootNames = qmlFile.root.declared.filter((d) => !d.alias).map((d) => d.name);
  // Item L10q17: the types of the properties the QML declares (the worker keeps each by its type), and a value as a
  // control's property keeps it: its declared type's, or the text of a date (item L10q14: a QString in QML)
  const typesOf = (node: QmlNode): Record<string, string> => Object.fromEntries(node.declared.filter((d) => isTyped(d.type)).map((d) => [d.name, d.type]));
  const asGiven = (c: Control, name: string, v: unknown): unknown => {
    const declared = c.node.declared.find((d) => d.name === name);
    return declared ? (isTyped(declared.type) ? asProperty(declared.type, v) : v) : v instanceof Date ? qtDateString(v) : v;
  };
  /** Item L10q9: the files the window's FileIO objects read and wrote (by their local path), and where a file chosen
   *  in a FileDialog to save goes */
  const files: Record<string, string> = {};
  const saveTargets = new Map<string, FileSystemFileHandle | 'download'>();

  /** The names a binding reads: the root object's properties, then the controls by their ids, then QML's globals */
  const scope = (): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...GLOBALS, ...listModels, ...root };
    for (const c of controls) if (c.node.id && !c.locals) out[c.node.id] = c.parent ? state[c.key] : { ...state[c.key], ...root };
    return out;
  };
  /** A control's names: in a delegate's instance, also its index, modelData, roles and ids */
  const scopeOf = (c: Control, names: Record<string, unknown>): object => {
    if (!c.ctx && !c.locals) return names;
    const out: Record<string, unknown> = { ...names, ...(c.ctx?.() ?? {}) };
    for (const [id, key] of c.locals ?? []) out[id] = state[key];
    return out;
  };
  const selfOf = (c: Control): object => state[c.key];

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
  const walk = (node: QmlNode, parent: Control | null, inst: Instance | null = null): void => {
    const type = typeName(node);
    const kind = KINDS[type];
    if (!kind) {
      if (!NOT_DRAWN.has(type)) unknown.add(type);
      // (a ButtonGroup with an id: what the radio buttons point to, kept for exclusivity)
      if (type === 'ButtonGroup' && node.id) state[node.id] = { buttonGroup: true };
      return;
    }
    // (CheckBox is QtQuick.Controls' unless Muse.UiComponents comes later in the imports)
    const muse = MUSE_ONLY.has(type) || (type === 'CheckBox' && museWins);
    const key = inst ? `${inst.prefix}_${++inst.count}` : (node.id ?? `__c${++counter}`);
    if (inst && node.id) inst.locals.set(node.id, key);
    const c: Control = {
      node, kind, key, type: muse ? `muse:${type}` : type, parent, bindings: new Map(), el: null, paint: () => {}, inputs: [],
      ctx: inst?.ctx ?? null, locals: inst?.locals ?? null, instances: [], made: null,
    };
    controls.push(c);
    byKey.set(key, c);
    const s: Record<string, unknown> = { visible: true, enabled: true, ...DEFAULTS[kind] };
    if (kind === 'area') s.textArea = true;
    // (item L10q10: a Rectangle's color, radius and border, drawn when the QML gives them, and its size when a number)
    if (type === 'Rectangle') Object.assign(s, { color: '', radius: 0, 'border.color': '', 'border.width': 1, width: NaN, height: NaN });
    if (kind === 'message') s.messageDialog = true;
    state[key] = s;
    for (const [name, expr] of node.props) {
      if (name.includes('.') && !name.startsWith('Layout.') && !(name in s)) {
        if (name === 'ButtonGroup.group') c.bindings.set(name, expr);
        continue;
      }
      if (name.startsWith('Layout.') || name in s || kind === 'settings' || name === 'icon') c.bindings.set(name, expr);
    }
    // (the root object's own properties are the script's: `root`)
    for (const d of parent ? node.declared : []) {
      if (d.alias) continue;
      s[d.name] = d.expr === null || s[d.name] === undefined ? emptyProperty(d.type) : s[d.name];
      if (d.expr !== null) c.bindings.set(d.name, d.expr);
    }
    // (a ListModel as the model: its ListElements' properties)
    // (item L10q11: a ListModel with an id, given there or named, is followed: the script may change it)
    const model = node.objects.get('model');
    if (model && model.id && listModels[model.id]) c.bindings.set('model', model.id);
    else if (model) {
      c.bindings.delete('model');
      s.model = asListModel(elementsOf(model));
    }
    const modelId = c.bindings.get('model')?.trim() ?? '';
    if (modelId in listModels) {
      s.__model = modelId;
      s.model = listModels[modelId];
    }
    // (a Repeater's and a ListView's children are its delegate, made for each item of its model)
    if (kind === 'settings' || kind === 'message' || kind === 'filedialog' || kind === 'fileio' || kind === 'repeat' || kind === 'list') return;
    for (const child of node.children) walk(child, c, inst);
  };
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
  const instantiate = (c: Control): boolean => {
    const list = items(c);
    const made = packedText(list) ?? '';
    if (made === c.made) return false;
    c.made = made;
    c.rows = new Map();
    const old = new Set<Control>();
    const inside = (p: Control): void => {
      for (const o of controls) {
        if (o.parent !== p || old.has(o)) continue;
        old.add(o);
        inside(o);
      }
    };
    inside(c);
    for (const o of old) {
      byKey.delete(o.key);
      delete state[o.key];
      delete seen[o.key];
    }
    controls.splice(0, controls.length, ...controls.filter((o) => !old.has(o)));
    c.instances = [];
    const delegate = delegateOf(c.node);
    const s = state[c.key];
    // (item L10q10: a ListView's header, footer, highlight and section labels, made again with its items)
    const list_ = c.kind === 'list';
    const made_ = (node: QmlNode | null, prefix: string, more: Record<string, unknown> = {}): Control | undefined => {
      if (!node) return undefined;
      const at = controls.length;
      walk(node, c, { ctx: () => ({ ...(c.ctx?.() ?? {}), ...more }), locals: new Map(c.locals ?? []), prefix: `${prefix}${c.key}`, count: 0 });
      return controls.length > at ? controls[at] : undefined;
    };
    c.header = list_ ? made_(componentOf(c.node, 'header'), '__h') : undefined;
    c.sections = new Map();
    const sectionOf = sectionsOf(c, list);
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
      list.forEach((item, index) => {
        const roles = typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Record<string, unknown>) : {};
        const section = sectionOf[index];
        const previous = index > 0 ? sectionOf[index - 1] : '';
        // (a section's label before its first item, as Qt's InlineLabels: where the section changes (in any case), and
        // not empty; with CurrentLabelAtStart and no InlineLabels, only the first item's)
        if (sectionLabel && section && differs(section, previous) && (positioning & 1 || (index === 0 && positioning & 2))) {
          const label = made_(sectionLabel, `__s${index}_`, { section });
          if (label) c.sections!.set(index, label);
        }
        // (item L10q13: what the delegate's script changed, when the model is a JavaScript list: its modelData, its roles)
        const ctx = (): Record<string, unknown> => {
          const over = c.rows?.get(index);
          const data = over && 'modelData' in over ? over.modelData : item;
          const row = over?.roles ? { ...roles, ...over.roles } : roles;
          return {
            ...(c.ctx?.() ?? {}),
            ...row,
            index,
            modelData: data,
            model: { ...row, index, modelData: data },
            ...(list_
              ? { ListView: { ...LIST_VIEW, isCurrentItem: Number(s.currentIndex) === index, view: s, section, previousSection: previous, nextSection: sectionOf[index + 1] ?? '' } }
              : {}),
          };
        };
        const at = controls.length;
        walk(delegate, c, { ctx, locals: new Map(c.locals ?? []), prefix: `__i${c.key}_${index}`, count: 0 });
        if (controls.length > at) c.instances.push(controls[at]);
      });
    }
    c.footer = list_ ? made_(componentOf(c.node, 'footer'), '__f') : undefined;
    c.highlight = list_ ? made_(componentOf(c.node, 'highlight'), '__l') : undefined;
    s.count = list.length;
    s.__items = c.instances.map((i) => i.key);
    // (item L10q11: its headerItem, footerItem and highlightItem: the controls' keys for the worker, and here)
    if (list_) {
      for (const [name, at, made] of [['headerItem', '__header', c.header], ['footerItem', '__footer', c.footer], ['highlightItem', '__highlight', c.highlight]] as const) {
        if (made) s[at] = made.key;
        else delete s[at];
        Object.defineProperty(s, name, { get: () => (made ? (state[made.key] ?? null) : null), enumerable: false, configurable: true });
      }
    }
    // (ListView: the first item is the current one once there are items, as Qt's)
    if (c.kind === 'list') {
      const now = Number(s.currentIndex);
      if (now >= list.length) s.currentIndex = list.length - 1;
      else if (now < 0 && list.length && !c.bindings.has('currentIndex')) s.currentIndex = 0;
    }
    return true;
  };

  /** The bindings evaluated: `all`, also the ones that read nothing (when the window is made); then the instances of
   *  the models that changed, and their bindings */
  const followBindings = (all: boolean): void => {
    for (let round = 0; round < 4; round++) {
      const names = scope();
      // (twice, so that a binding that reads another control's binding sees its value)
      for (let pass = 0; pass < 2; pass++) {
        for (const c of controls) {
          const own = scopeOf(c, names);
          for (const [name, expr] of c.bindings) {
            if (!all && isLiteral(expr)) continue;
            const v = evaluate(expr, own, selfOf(c));
            if (v === FAILED) continue;
            try {
              state[c.key][name] = asGiven(c, name, v);
            } catch {
              // (a value its type does not take: the property stays as it was, as in QML)
            }
          }
        }
        for (const c of controls) if (c.node.id && !c.locals) names[c.node.id] = c.parent ? state[c.key] : { ...state[c.key], ...root };
      }
      for (const c of controls) derive(c);
      let made = false;
      for (const c of [...controls]) if ((c.kind === 'repeat' || c.kind === 'list') && byKey.get(c.key) === c) made = instantiate(c) || made;
      if (!made) break;
      all = true;
    }
  };
  /** A property set by the user or the script: its binding no longer followed */
  const set = (c: Control, name: string, value: unknown): void => {
    state[c.key][name] = value;
    c.bindings.delete(name);
    // (item L10q11: a model set is no longer its ListModel)
    if (name === 'model') delete state[c.key].__model;
  };

  // --- A list's items and its current text and value (ComboBox's currentText, currentValue, count)
  const items = (c: Control): unknown[] => {
    const m = state[c.key].model;
    if (Array.isArray(m)) return m;
    if (typeof m === 'number' && m >= 0) return Array.from({ length: Math.min(1000, Math.trunc(m)) }, (_, i) => i);
    return [];
  };
  const textOf = (c: Control, item: unknown): string => {
    if (typeof item !== 'object' || item === null) return String(item);
    const role = state[c.key].textRole;
    const o = item as Record<string, unknown>;
    return String(o[typeof role === 'string' && role ? role : 'text'] ?? o.modelData ?? '');
  };
  const valueOf = (c: Control, item: unknown): unknown => {
    if (typeof item !== 'object' || item === null) return item;
    const role = state[c.key].valueRole;
    const o = item as Record<string, unknown>;
    return o[typeof role === 'string' && role ? role : 'value'];
  };
  const derive = (c: Control): void => {
    if (c.kind !== 'combo') return;
    const s = state[c.key];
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
    for (const other of controls) if (other !== checked && other.kind === 'radio' && groupOf(other) === group && state[other.key].checked) set(other, 'checked', false);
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
        if (now === undefined || typeof now === typeof kept[d.name]) set(t, prop, kept[d.name]);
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
  const idsOf = (): Record<string, Record<string, unknown>> => packValues(state) as Record<string, Record<string, unknown>>;
  /** Item L10q17: a value as the code the worker runs names it: JSON, its dates and addresses made again there */
  const literal = (value: unknown): string => {
    const text = JSON.stringify(packValues(value));
    return text === JSON.stringify(value) ? text : `__leveUnpack(${text})`;
  };
  /** What the window last ran its on…Changed handlers for (a copy of the state) */
  let seen: Record<string, Record<string, unknown>> = {};
  /** The code run in the delegate's instance of `c` (its index, modelData, roles and ids), with its own properties */
  const within = (c: Control, code: string): string => {
    const inner = `with (${c.key}) { ${code} }`;
    if (!c.ctx && !c.locals?.size) return inner;
    const ctx = { ...(c.ctx?.() ?? {}) };
    if (ctx.ListView && typeof ctx.ListView === 'object') ctx.ListView = { ...LIST_VIEW, isCurrentItem: (ctx.ListView as { isCurrentItem: boolean }).isCurrentItem };
    const locals = [...(c.locals ?? [])].map(([id, key]) => `${id}: ${key}`).join(', ');
    const names = `Object.assign(${literal(ctx)}, { ${locals} })`;
    // (item L10q12: in a delegate of a ListModel's view, its roles written back to the ListModel; item L10q13: also of
    // a ListModel in a role of another one's item; in a delegate of a JavaScript list or a number, its modelData and
    // its row's roles, for this view)
    const view = viewOf(c);
    const path = view ? modelPath(view) : null;
    const scoped = path ? `__leveRow(${names}, ${JSON.stringify(path)})` : view ? `__leveData(${names}, ${JSON.stringify(view.key)})` : names;
    return `with (${scoped}) { ${inner} }`;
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
  const functionOf = (c: Control, name: string, code: string): string =>
    /^function\b/.test(code) ? code : `function (${paramsOf(c, name).join(', ')}) ${code.startsWith('{') ? code : `{ ${code}; }`}`;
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
  const watchedOf = (c: Control): [string, string][] =>
    !c.parent || !state[c.key]
      ? []
      : [...c.node.handlers.keys()].flatMap((name): [string, string][] => {
          const m = /^on([A-Z]\w*)Changed$/.exec(name);
          if (!m || (c.type.startsWith('muse:') && name in PARAMS)) return [];
          const prop = m[1][0].toLowerCase() + m[1].slice(1);
          return prop in state[c.key] ? [[name, prop]] : [];
        });
  /** The on…Changed handlers of the properties that changed since `seen` (not `except`'s: "key.handler") */
  const changeCode = (except = new Set<string>()): string =>
    controls
      .flatMap((c) =>
        watchedOf(c)
          .filter(([name, prop]) => seen[c.key] && !except.has(`${c.key}.${name}`) && JSON.stringify(seen[c.key][prop]) !== JSON.stringify(packValues(state[c.key][prop])))
          .map(([name]) => handlerCode(c, [name], [])),
      )
      .join('\n');
  /** The root object's on…Changed handlers, each as a function, by the property it follows; item L10q17: `typed`, the
   *  ones of the properties kept by their types, which run in the script when it sets the property (__leveWatch) */
  const rootHandlers = (typed: boolean): [string, string][] => {
    const types = typesOf(qmlFile.root);
    return [...qmlFile.root.handlers].flatMap(([name, code]): [string, string][] => {
      const m = /^on([A-Z]\w*)Changed$/.exec(name);
      if (!m) return [];
      const prop = m[1][0].toLowerCase() + m[1].slice(1);
      return rootNames.includes(prop) && prop in types === typed ? [[prop, /^function\b/.test(code) ? code : `function () ${code.startsWith('{') ? code : `{ ${code}; }`}`]] : [];
    });
  };
  /** The other ones, of the properties the script changed (they are the script's variables) */
  const rootChangeCode = (before: Record<string, unknown>): string =>
    rootHandlers(false)
      .flatMap(([prop, code]) => {
        // (not the first time the root's properties come back: they were made, not changed)
        return prop in root && prop in before && packedText(before[prop]) !== packedText(root[prop]) ? [`(${code})();`] : [];
      })
      .join('\n');
  /** The bindings that need the worker: the ones that read the score, or a name the page has not (a function of the
   *  plugin, a property of its root not given back yet) */
  const workerBindings = (): [Control, string, string][] => {
    const names = scope();
    const out: [Control, string, string][] = [];
    for (const c of controls) {
      for (const [name, expr] of c.bindings) {
        if (name.includes('.') || isLiteral(expr)) continue;
        if (/\bcurScore\b/.test(expr) || (evaluate(expr, scopeOf(c, names), selfOf(c)) === FAILED && lastError instanceof ReferenceError)) out.push([c, name, expr]);
      }
    }
    return out;
  };
  /** The code around a run: when the window opens, the worker's bindings first; the on…Changed handlers watched; and
   *  after the run, the worker's bindings again, but not one whose property the run set (it is no longer followed) */
  const aroundRun = (opening: boolean): [string, string] => {
    const bound = workerBindings();
    const id = (c: Control, name: string) => JSON.stringify(`${c.key}\n${name}`);
    const value = (expr: string) => (expr.startsWith('{') ? `(function () ${expr})()` : `(${expr})`);
    const prop = (c: Control, name: string) => `${c.key}[${JSON.stringify(name)}]`;
    const first = opening ? bound.map(([c, name, expr]) => `try { ${within(c, `__leveBound[${id(c, name)}] = ${prop(c, name)} = ${value(expr)};`)} } catch (e) {}`) : [];
    const watch = controls.flatMap((c) =>
      watchedOf(c).map(([name, p]) => `__leveWatch(${c.key}, ${JSON.stringify(p)}, function () { ${handlerCode(c, [name], [])} });`),
    );
    for (const [prop, code] of rootHandlers(true)) watch.push(`__leveWatch(__leveProps, ${JSON.stringify(prop)}, ${code});`);
    const snap = bound.length ? ['var __leveSnap = {};', ...bound.map(([c, name]) => `try { __leveSnap[${id(c, name)}] = JSON.stringify(${prop(c, name)}); } catch (e) {}`)] : [];
    const after = bound.map(
      ([c, name, expr]) => `try { if (JSON.stringify(${prop(c, name)}) === __leveSnap[${id(c, name)}]) { ${within(c, `__leveBound[${id(c, name)}] = ${prop(c, name)} = ${value(expr)};`)} } } catch (e) {}`,
    );
    return [[...first, ...watch, ...snap].join('\n'), after.join('\n')];
  };
  const apply = (sent: Record<string, unknown>, back: Record<string, unknown>): boolean => {
    // (the bindings evaluated in the worker: their values, the bindings still followed)
    const bound = (typeof back.__bound === 'object' && back.__bound !== null ? back.__bound : {}) as Record<string, unknown>;
    for (const [at, v] of Object.entries(bound)) {
      const [key, name] = at.split('\n');
      const c = byKey.get(key);
      if (!c) continue;
      try {
        state[key][name] = asGiven(c, name, unpackValues(v));
      } catch {
        // (a value its type does not take)
      }
    }
    for (const [key, value] of Object.entries(back)) {
      // (item L10q11: a ListModel as the script left it; the lists that show it are made again)
      const model = value as { listModel?: unknown; items?: unknown } | null;
      if (key in listModels && model?.listModel === true && Array.isArray(model.items)) {
        // (item L10q13: its dates and addresses made again, and the ListModels in its items)
        listModels[key] = asListModel(unpackValues(model.items) as Record<string, unknown>[]);
        listModelRoles[key].roles = (model as { roles?: unknown }).roles ?? [];
        continue;
      }
      const c = byKey.get(key);
      if (!c || typeof value !== 'object' || value === null) continue;
      const before = (sent[key] ?? {}) as Record<string, unknown>;
      for (const [name, v] of Object.entries(value as Record<string, unknown>)) {
        if (JSON.stringify(before[name]) === JSON.stringify(v)) continue;
        if (`${key}\n${name}` in bound && JSON.stringify(packValues(state[key][name])) === JSON.stringify(v)) continue;
        set(c, name, unpackValues(v));
        if (c.kind === 'radio' && name === 'checked' && v === true) exclusive(c);
      }
    }
    // (item L10q13: what a delegate of a JavaScript list changed: its modelData, its row's roles)
    const rows = (typeof back.__rows === 'object' && back.__rows !== null ? Object.fromEntries(Object.entries(back.__rows).map(([at, row]) => [at, unpackValues(row)])) : {}) as Record<string, { modelData?: unknown; roles?: Record<string, unknown> }>;
    for (const [at, row] of Object.entries(rows)) {
      const [key, index] = at.split('\n');
      const view = byKey.get(key);
      if (!view) continue;
      const over = (view.rows ??= new Map()).get(Number(index)) ?? {};
      if ('modelData' in row) over.modelData = row.modelData;
      if (row.roles) over.roles = { ...over.roles, ...row.roles };
      view.rows.set(Number(index), over);
    }
    if (back.__root && typeof back.__root === 'object') root = unpackValues(back.__root) as Record<string, unknown>;
    // (what its FileIO objects wrote: kept for the next read, and saved where its FileDialog said)
    for (const write of Array.isArray(back.__writes) ? (back.__writes as PluginWrite[]) : []) {
      const [path, data, binary] = write;
      files[path] = data;
      const target = saveTargets.get(path);
      if (target) void saveFile(target, path, data, binary);
    }
    return back.__quit === true;
  };
  // (one run at a time, in the order the user acted; what the user changes meanwhile stays, as only what the script
  // changed comes back)
  type How = 'open' | 'run' | 'auto' | 'paint';
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;
  /** The runs that followed one another without the user (on…Changed handlers that change more): at most a few */
  let chain = 0;
  const runOne = async (accept: string, how: How): Promise<void> => {
    if (!el.isConnected) return;
    const [before, after] = aroundRun(how === 'open');
    const code = [before, accept, after].filter(Boolean).join('\n');
    const sent = idsOf();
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
    // (item L10q17: the declared properties' types, the root object's under '')
    const types = Object.fromEntries(controls.map((c) => [c.parent ? c.key : '', typesOf(c.node)] as const).filter(([, t]) => Object.keys(t).length));
    const rootBefore = root;
    const more = { completed: false as const, ...(Object.keys(root).length ? { root: packValues(root, true) as Record<string, unknown> } : {}), rootNames, types, ...(Object.keys(files).length ? { files: { ...files } } : {}) };
    const back = code ? await run(code, sent, more).catch(() => null) : null;
    if (!el.isConnected) return;
    const quit = back ? apply(sent, back) : false;
    seen = idsOf();
    followBindings(false);
    keepSettings();
    paintAll();
    wireMice();
    if (quit) return shut();
    // (what the page's bindings changed after it, and the root's properties the script changed: their on…Changed)
    const next = [changeCode(), rootChangeCode(rootBefore)].filter(Boolean).join('\n');
    seen = idsOf();
    if (next && chain < 8) {
      chain++;
      void runCode(next, 'auto');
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
  /** After the page changed controls: the bindings, the Settings, the window drawn; then, in the worker, the
   *  on…Changed handlers of what changed (not `except`), `code`, and the worker's bindings */
  const changed = (code: string, except = new Set<string>()): void => {
    followBindings(false);
    keepSettings();
    paintAll();
    wireMice();
    const all = [changeCode(except), code].filter(Boolean).join('\n');
    seen = idsOf();
    if (all) void runCode(all, 'run');
    else if (workerBindings().length) void runCode('', 'run');
  };
  /** The user acted on a control: its handlers (`handlers`, in the order the control emits them) with `args` */
  const fire = (c: Control, handlers: string[], args: unknown[]): void => {
    chain = 0;
    const own = handlers.filter((n) => c.node.handlers.has(n));
    const except = new Set(own.map((n) => `${c.key}.${n}`));
    if (own.length === 1) {
      const code = c.node.handlers.get(own[0])!;
      const done = simple(functionOf(c, own[0], code));
      // (not a name of its delegate's model, as modelData = …: item L10q13, the worker's)
      if (done && done[0] in state[c.key]) {
        const [name, from] = done;
        set(c, name, from === 'not' ? !state[c.key][name] : args[from]);
        if (c.kind === 'radio' && name === 'checked' && state[c.key].checked === true) exclusive(c);
        return changed('', except);
      }
      const body = code.trim().replace(/^\{\s*([\s\S]*?)\s*;?\s*\}$/, '$1').replace(/;$/, '');
      // (a handler that only closes the window)
      if (/^quit\(\)$/.test(body)) return shut();
      // (a handler that only opens a FileDialog: the browser's file dialog right away, while the click counts)
      const opens = /^(\w+)\.open\(\)$/.exec(body);
      const dialog = opens ? named(c, opens[1]) : undefined;
      if (dialog?.kind === 'filedialog') {
        changed('', except);
        return openFileDialog(dialog);
      }
    }
    changed(own.length ? handlerCode(c, own, args) : '', except);
  };

  // --- Item L10q9: a FileDialog: the browser's file dialog to open a file (read here, for its FileIO), or its save
  // dialog (where it has one; else the file is downloaded), then its onAccepted, or its onRejected when cancelled
  const openFileDialog = (c: Control): void => {
    const s = state[c.key];
    const suffixes = filterSuffixes(s.nameFilters);
    const accepted = (urls: string[]) => {
      for (const [name, value] of [['selectedFile', urls[0]], ['currentFile', urls[0]], ['fileUrl', urls[0]], ['selectedFiles', urls], ['currentFiles', urls], ['fileUrls', urls]] as const) set(c, name, value);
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
    if (suffixes.length) input.accept = suffixes.join(',');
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
    const { download, writeFile } = await import('./saving');
    if (target === 'download') download(path.slice(1), bytes, binary ? 'application/octet-stream' : 'text/plain');
    else await writeFile(target, bytes).catch((error: unknown) => console.error('[plugin]', error));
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
        let shownModel: string | null = null;
        c.paint = () => {
          if (shownModel === c.made) return;
          shownModel = c.made;
          box.replaceChildren(...c.instances.map(draw).filter((d): d is HTMLElement => !!d));
        };
        c.el = box;
        return box;
      }
      case 'list': {
        // (Qt's ListView: the arrow keys move its current item; a click does what the delegate's MouseArea does)
        const box = make('div', 'pw-qml-list');
        box.tabIndex = 0;
        box.setAttribute('role', 'list');
        let shownModel: string | null = null;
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
          set(c, 'currentIndex', to);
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
          if (shownModel !== c.made) {
            shownModel = c.made;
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
              const drawn = draw(instance);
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
            box.replaceChildren(...all, ...atStart.values(), ...atEnd.values(), ...(highlight ? [highlight] : []));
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
          if (state[c.key].checkable && !muse) set(c, 'checked', !state[c.key].checked);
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
            set(c, 'checked', c.kind === 'radio' ? true : wanted);
            if (c.kind === 'radio') exclusive(c);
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
            set(c, 'currentIndex', index);
            derive(c);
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
          set(c, 'value', next);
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
          if (!muse) set(c, 'text', input.value);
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
    if (inside && opener?.isConnected) opener.focus({ preventScroll: true });
  };
  close.addEventListener('click', shut);
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    shut();
  });

  // --- Made: the bindings, the Settings, the window drawn; then the plugin's code that runs when it opens
  followBindings(true);
  loadSettings();
  // (radio buttons: one checked per group, the first of a group when the QML checked several)
  for (const c of controls) if (c.kind === 'radio' && state[c.key].checked) exclusive(c);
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
  seen = idsOf();

  // When the window opens: the bindings that read the score or the plugin's functions, each control's
  // Component.onCompleted, the root object's, then its onRun (ExtensionBuilder::load: made, then runPlugin)
  const opening: string[] = [];
  for (const c of [...controls.slice(1), ...controls.slice(0, 1)]) {
    const code = c.node.handlers.get('Component.onCompleted');
    if (code === undefined) continue;
    const fn = /^function\b/.test(code) ? code : `function () ${code.startsWith('{') ? code : `{ ${code}; }`}`;
    opening.push(c === rootControl ? `(${fn})();` : `try { ${within(c, `(${fn})();`)} } catch (e) { console.error(e); }`);
  }
  opening.push("if (typeof __leveOnRun === 'function') __leveOnRun();");
  void runCode(opening.join('\n'), 'open');
  opened = true;
  for (const c of paintWanted) requestPaint(c);
  paintWanted.clear();
}
