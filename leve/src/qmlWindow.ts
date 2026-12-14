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
import './propertyDialogs.css';
import './pluginWindows.css';
import { button } from './dialog';
import { make, newId } from './dialogFields';
import { t } from './i18n';
import { BUTTON_TYPES, buttonBoxModel, parseQml, typeName, type QmlNode } from './qmlTree';

/** Runs `accept` (the code of a handler, or what the window runs when it opens) in the worker with the controls, by
 *  their ids; gives the controls back as the script left them (with `__root` and `__quit`), or null when it did not run */
export type WindowRun = (
  accept: string,
  ids: Record<string, unknown>,
  more: { completed?: false; root?: Record<string, unknown>; rootNames: string[] },
) => Promise<Record<string, unknown> | null>;

type Kind = 'button' | 'check' | 'radio' | 'combo' | 'spin' | 'number' | 'field' | 'area' | 'slider' | 'label' | 'group' | 'column' | 'row' | 'grid' | 'box' | 'separator' | 'message' | 'settings' | 'none';

/** The types drawn, by their name (QtQuick, QtQuick.Controls, QtQuick.Layouts, Muse.UiComponents) */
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
};
/** The types that are not drawn (not visual), left out without a note */
const NOT_DRAWN = new Set([
  'ButtonGroup', 'QtObject', 'Timer', 'Component', 'ListModel', 'ListElement', 'Connections', 'Shortcut', 'Binding',
  'NavigationPanel', 'NavigationSection', 'NavigationControl', 'ToolTip', 'StyledToolTip', 'Behavior', 'NumberAnimation',
  'PropertyAnimation', 'ColorAnimation', 'State', 'Transition', 'FontMetrics', 'TextMetrics', 'DropShadow', 'MouseArea',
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
  button: { text: '', checked: false, checkable: false, accentButton: false, toolTipTitle: '' },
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
};

/** Names the bindings may read here (QML's global objects, as far as a binding of a plugin uses them) */
const QT = {
  AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, AlignCenter: 132, AlignBaseline: 256,
  Horizontal: 1, Vertical: 2, LeftToRight: 0, RightToLeft: 1, Checked: 2, Unchecked: 0, PartiallyChecked: 1,
  rgba: (r: number, g: number, b: number, a = 1) => `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})`,
  resolvedUrl: (url: unknown) => String(url),
  platform: { os: 'wasm' },
  formatDate: (date: unknown) => String(date),
};
const GLOBALS: Record<string, unknown> = {
  qsTr: (text: unknown) => String(text),
  qsTranslate: (_context: unknown, text: unknown) => String(text),
  Qt: QT,
  Text: { AlignLeft: 1, AlignRight: 2, AlignHCenter: 4, AlignJustify: 8, AlignTop: 32, AlignBottom: 64, AlignVCenter: 128, WordWrap: 1, Wrap: 4, NoWrap: 0, WrapAnywhere: 3, ElideRight: 1, ElideNone: 3, PlainText: 0, RichText: 1, AutoText: 2, StyledText: 4, MarkdownText: 3 },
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
  try {
    return fn(scope, self);
  } catch {
    return FAILED;
  }
}
/** A text written as a value (not reading anything): a number, a text, true... */
const isLiteral = (expr: string): boolean => {
  const scope = new Proxy({}, { has: () => true, get: () => { throw new Error('reads'); } });
  return evaluate(expr, scope, {}) !== FAILED;
};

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
}

/** Opens the window of a user's plugin (`qml`: its file). `store`: where its Settings without a category are kept. */
export function openQmlWindow(qml: string, title: string, run: WindowRun, store: string): void {
  const shown = [...document.querySelectorAll<HTMLDialogElement>('dialog.pw-qml')].find((d) => d.dataset.plugin === store);
  if (shown) {
    shown.querySelector<HTMLElement>('input, select, textarea, button:not(.ic)')?.focus();
    return;
  }
  const file = parseQml(qml);
  if (!file) return;
  // (a name is Muse.UiComponents' when that module comes after QtQuick.Controls in the imports, as QML resolves it)
  const lastImport = (names: RegExp): number => file.imports.reduce((at, name, i) => (names.test(name) ? i : at), -1);
  const museWins = lastImport(/^(Muse|MuseScore)\.UiComponents$/) > lastImport(/^QtQuick\.Controls/);

  const state: Record<string, Record<string, unknown>> = {};
  const controls: Control[] = [];
  const byKey = new Map<string, Control>();
  const unknown = new Set<string>();
  let counter = 0;
  /** The root object's properties, as the script last left them */
  let root: Record<string, unknown> = {};
  const rootNames = file.root.declared.filter((d) => !d.alias).map((d) => d.name);

  /** The names a binding reads: the root object's properties, then the controls by their ids, then QML's globals */
  const scope = (): object => {
    const out: Record<string, unknown> = { ...GLOBALS, ...root };
    for (const c of controls) if (c.node.id) out[c.node.id] = c.parent ? state[c.key] : { ...state[c.key], ...root };
    return out;
  };
  const selfOf = (c: Control): object => state[c.key];

  // --- The tree read: each object's kind, state and bindings
  const walk = (node: QmlNode, parent: Control | null): void => {
    const type = typeName(node);
    let kind = KINDS[type];
    if (!kind) {
      if (!NOT_DRAWN.has(type)) unknown.add(type);
      // (a ButtonGroup with an id: what the radio buttons point to, kept for exclusivity)
      if (type === 'ButtonGroup' && node.id) state[node.id] = { buttonGroup: true };
      return;
    }
    // (CheckBox is QtQuick.Controls' unless Muse.UiComponents comes later in the imports)
    const muse = MUSE_ONLY.has(type) || (type === 'CheckBox' && museWins);
    const key = node.id ?? `__c${++counter}`;
    const c: Control = { node, kind, key, type: muse ? `muse:${type}` : type, parent, bindings: new Map(), el: null, paint: () => {}, inputs: [] };
    controls.push(c);
    byKey.set(key, c);
    const s: Record<string, unknown> = { ...DEFAULTS[kind], visible: true, enabled: true };
    if (kind === 'area') s.textArea = true;
    if (kind === 'message') s.messageDialog = true;
    state[key] = s;
    for (const [name, expr] of node.props) {
      if (name.includes('.') && !name.startsWith('Layout.')) {
        if (name === 'ButtonGroup.group') c.bindings.set(name, expr);
        continue;
      }
      if (name.startsWith('Layout.') || name in s || kind === 'settings' || name === 'icon') c.bindings.set(name, expr);
    }
    // (the root object's own properties are the script's: `root`)
    for (const d of parent ? node.declared : []) {
      if (d.alias) continue;
      s[d.name] = d.expr === null ? undefined : s[d.name];
      if (d.expr !== null) c.bindings.set(d.name, d.expr);
    }
    // (a ListModel as the model: its ListElements' properties)
    const model = node.objects.get('model');
    if (model) {
      c.bindings.delete('model');
      s.model = model.children.map((element) => {
        const item: Record<string, unknown> = {};
        for (const [name, expr] of element.props) {
          const v = evaluate(expr, GLOBALS, {});
          if (v !== FAILED) item[name] = v;
        }
        return item;
      });
    }
    if (kind === 'settings' || kind === 'message') return;
    for (const child of node.children) walk(child, c);
  };
  walk(file.root, null);
  const rootControl = controls[0];

  /** The bindings evaluated: `all`, also the ones that read nothing (when the window is made) */
  const followBindings = (all: boolean): void => {
    const names = scope();
    // (twice, so that a binding that reads another control's binding sees its value)
    for (let pass = 0; pass < 2; pass++) {
      for (const c of controls) {
        for (const [name, expr] of c.bindings) {
          if (!all && literal.has(expr)) continue;
          const v = evaluate(expr, names, selfOf(c));
          if (v !== FAILED) state[c.key][name] = v;
        }
      }
      for (const c of controls) if (c.node.id) (names as Record<string, unknown>)[c.node.id] = state[c.key];
    }
    for (const c of controls) derive(c);
  };
  const literal = new Set<string>();
  for (const c of controls) for (const expr of c.bindings.values()) if (isLiteral(expr)) literal.add(expr);
  /** A property set by the user or the script: its binding no longer followed */
  const set = (c: Control, name: string, value: unknown): void => {
    state[c.key][name] = value;
    c.bindings.delete(name);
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
        kept = JSON.parse(localStorage.getItem(settingsKey(c)) ?? '{}') as Record<string, unknown>;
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
        localStorage.setItem(settingsKey(c), JSON.stringify(kept));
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
  const idsOf = (): Record<string, unknown> => JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  const apply = (sent: Record<string, unknown>, back: Record<string, unknown>): boolean => {
    for (const [key, value] of Object.entries(back)) {
      const c = byKey.get(key);
      if (!c || typeof value !== 'object' || value === null) continue;
      const before = (sent[key] ?? {}) as Record<string, unknown>;
      for (const [name, v] of Object.entries(value as Record<string, unknown>)) {
        if (JSON.stringify(before[name]) === JSON.stringify(v)) continue;
        set(c, name, v);
        if (c.kind === 'radio' && name === 'checked' && v === true) exclusive(c);
      }
    }
    if (back.__root && typeof back.__root === 'object') root = back.__root as Record<string, unknown>;
    return back.__quit === true;
  };
  // (one run at a time, in the order the user acted; what the user changes meanwhile stays, as only what the script
  // changed comes back)
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;
  const runOne = async (accept: string, completed: boolean): Promise<void> => {
    if (!el.isConnected) return;
    const sent = idsOf();
    const back = await run(accept, sent, { ...(completed ? {} : { completed: false as const }), ...(Object.keys(root).length ? { root } : {}), rootNames }).catch(() => null);
    if (!el.isConnected) return;
    const quit = back ? apply(sent, back) : false;
    followBindings(false);
    keepSettings();
    paintAll();
    if (quit) shut();
  };
  const runCode = (accept: string, completed: boolean): Promise<void> => {
    pending++;
    el.setAttribute('aria-busy', 'true');
    queue = queue.then(() => runOne(accept, completed)).finally(() => {
      if (--pending === 0) el.removeAttribute('aria-busy');
    });
    return queue;
  };
  /** The code that runs a control's handlers, with its own properties in scope and the signal's arguments */
  const handlerCode = (c: Control, handlers: string[], args: unknown[]): string =>
    handlers
      .map((name) => {
        const code = c.node.handlers.get(name);
        if (code === undefined) return '';
        const params = (PARAMS[name] ?? []).join(', ');
        const fn = /^function\b/.test(code) ? code : `function (${params}) ${code.startsWith('{') ? code : `{ ${code}; }`}`;
        return `with (${c.key}) { (${fn}).apply(null, ${JSON.stringify(args)}); }`;
      })
      .filter(Boolean)
      .join('\n');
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
  /** The user acted on a control: its handlers (`handlers`, in the order the control emits them) with `args` */
  const fire = (c: Control, handlers: string[], args: unknown[]): void => {
    const own = handlers.filter((n) => c.node.handlers.has(n));
    if (own.length === 1) {
      const code = c.node.handlers.get(own[0])!;
      const params = PARAMS[own[0]] ?? [];
      const done = simple(/^function\b/.test(code) ? code : `function (${params.join(', ')}) ${code.startsWith('{') ? code : `{ ${code} }`}`);
      if (done) {
        const [name, from] = done;
        set(c, name, from === 'not' ? !state[c.key][name] : args[from]);
        if (c.kind === 'radio' && name === 'checked' && state[c.key].checked === true) exclusive(c);
        followBindings(false);
        keepSettings();
        paintAll();
        return;
      }
    }
    // (a handler that only closes the window)
    if (own.length === 1 && /^\{?\s*quit\(\)\s*;?\s*\}?$/.test(c.node.handlers.get(own[0])!.trim())) {
      shut();
      return;
    }
    followBindings(false);
    keepSettings();
    paintAll();
    if (own.length) void runCode(handlerCode(c, own, args), false);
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
      case 'separator': {
        c.el = make('hr', 'pw-qml-separator');
        return c.el;
      }
      case 'label': {
        const p = make('p', 'pw-qml-label');
        c.paint = () => (p.textContent = String(s.text ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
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
        let shown: string | null = null;
        c.paint = () => {
          const text = String(s[textName] ?? '');
          if (text !== shown) {
            if (input.value !== text) input.value = text;
            shown = text;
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
      // (Layout.alignment: Qt's flags, vertical in a row, horizontal in a column, both in a grid)
      const align = Number(s['Layout.alignment']) || 0;
      const vertical = align & 32 ? 'start' : align & 64 ? 'end' : align & 128 ? 'center' : '';
      const horizontal = align & 1 ? 'start' : align & 2 ? 'end' : align & 4 ? 'center' : '';
      if (c.parent && (c.parent.kind === 'row' || c.parent.kind === 'grid' || c.parent.kind === 'box')) {
        c.el.style.flexGrow = s['Layout.fillWidth'] === true ? '1' : '';
        const span = Number(s['Layout.columnSpan']);
        c.el.style.gridColumn = span > 1 ? `span ${Math.trunc(span)}` : '';
        c.el.style.alignSelf = vertical;
        if (c.parent.kind === 'grid') c.el.style.justifySelf = horizontal;
      } else if (c.parent) c.el.style.alignSelf = horizontal || (s['Layout.fillWidth'] === true ? 'stretch' : '');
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
  const given = evaluate(file.root.props.get('width') ?? 'NaN', GLOBALS, {});
  const width = typeof given === 'number' ? given : NaN;
  if (Number.isFinite(width) && width > 0) el.style.setProperty('--qml-width', `${Math.round(width)}px`);
  paintAll();
  document.body.append(el);
  el.show();
  el.querySelector<HTMLElement>('.pw-qml-body :is(input, select, textarea, button):not(:disabled)')?.focus({ preventScroll: true });

  // When the window opens: the bindings that read the score or the plugin's functions, each control's
  // Component.onCompleted, the root object's, then its onRun (ExtensionBuilder::load: made, then runPlugin)
  const opening: string[] = [];
  for (const c of controls) {
    for (const [name, expr] of c.bindings) {
      if (literal.has(expr) || name.includes('.')) continue;
      if (evaluate(expr, scope(), selfOf(c)) !== FAILED) continue;
      opening.push(`try { with (${c.key}) { ${c.key}[${JSON.stringify(name)}] = ${expr.startsWith('{') ? `(function () ${expr})()` : `(${expr})`}; } } catch (e) {}`);
    }
  }
  for (const c of [...controls.slice(1), ...controls.slice(0, 1)]) {
    const code = c.node.handlers.get('Component.onCompleted');
    if (code === undefined) continue;
    const fn = /^function\b/.test(code) ? code : `function () ${code.startsWith('{') ? code : `{ ${code}; }`}`;
    opening.push(c === rootControl ? `(${fn})();` : `try { with (${c.key}) { (${fn})(); } } catch (e) { console.error(e); }`);
  }
  opening.push("if (typeof __leveOnRun === 'function') __leveOnRun();");
  void runCode(opening.join('\n'), false);
}
