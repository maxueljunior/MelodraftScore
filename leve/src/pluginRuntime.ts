// Items L10q and L10q2: the plugins' runtime, in the engine's worker. The desktop runs a plugin's script in a QJSEngine
// (ScriptEngine, src/framework/extensions/internal/scriptengine.cpp; a QML plugin in a QQmlEngine) whose global object
// has the plugin API of version 1 (ExtApiV1 and EngravingApiV1::setup: `api`, `curScore`, `cmd`, `newElement`,
// `removeElement`, `fraction`, the enums `Element`, `Accidental`, `NoteType`...), with the score's elements wrapped as
// QObjects (src/engraving/api/v1). Here the script runs in this worker and each wrapper (an element, the score, a part,
// a staff, a cursor) is a proxy of a handle that the engine answers about (leve_action_plugin,
// tools/leve/engine/leveplugins.cpp), synchronously, while the engine's action "plugin-run" waits for the script
// (Module.leveRunPlugin). A fraction (apiv1::Fraction) is a value here, with the same arithmetic as the engine's. A QML
// plugin without a window (Note Names) is read as a script: its properties, its functions and its onRun (qmlScript).

import { CANVAS_DEFAULTS, decodePixels, encodePixels, replay, type PixelData, type Pixels } from './qmlCanvas';

/** Item L10q12: Canvas.toDataURL's writers (qmlImageWriters.ts), loaded by the worker before a run whose plugin calls
 *  toDataURL (engine.worker.ts), so that the first screen does not download them */
let imageWriters: { imageDataUrl: (image: PixelData | null, mime: unknown) => string } | null = null;
export const setImageWriters = (writers: typeof imageWriters): void => {
  imageWriters = writers;
};
import { qmlScript } from './qmlScript';
import { buttonBoxModel } from './qmlTree';
import { inQml, QML_LOCALE_ENUMS, QT_DATES, setQmlLanguage } from './qmlLocale';
import { QML_TYPES, QT_VALUES } from './qmlGlobals';
import { Live, QmlBindingFunction, writeBackDates, type LiveRun } from './qmlLive';
import { emptyProperty, isListModel, isoDate, listItems, Packer, packValues, QmlDate, QmlUrl, unpacker, unpackValues } from './qmlValues';

/** What the page sends the action "plugin-run" (its args), and the engine gives back to the worker to run. */
export interface PluginRun {
  /** The script (an extension's .js: ExtensionRunner evaluates it, then calls the action's function; or a QML plugin). */
  source: string;
  /** The function to call (Action::func, "main" by default); a QML plugin's onRun when `qml`. */
  func: string;
  /** The source is a QML plugin (MuseScore { ... onRun: { ... } }), read as a script by qmlScript. */
  qml?: boolean;
  /** Item L10q3: a plugin with a window: the code of the window's button that acts (its onClicked), called as `func`
   *  instead of the onRun, ... */
  accept?: string;
  /** ... with the window's controls as the page's window left them, by their ids (`pivotNote.currentIndex`,
   *  `optUseBracket.checked`...). A window's message box (its `errorDialog`) is made here. */
  ids?: Record<string, unknown>;
  /** The plugin's title: the title of a message box that has none */
  title?: string;
  /** Item L10q6: false for a button of a window that stays open (Lilypond Lyrics): the QML's Component.onCompleted ran
   *  when the window was made, not at each button. A control of `ids` with `textArea: true` is a TextArea (its text,
   *  cursorPosition, select, insert, remove...), and the controls as the script left them go back to the page. */
  completed?: false;
  /** Item L10q7: the root object's properties as the page's window left them (Tuning and temperaments: the tuning
   *  chosen, its root and pure tone, its offsets...), set before the button's code runs */
  root?: Record<string, unknown>;
  /** Item L10q4: the JavaScript files a user's QML plugin imports (import "lib.js" as Lib), each as code that makes its
   *  object (qmlScript.ts's jsLibrary), run before the plugin's own script */
  libs?: string;
  /** Item L10q8: the window of a user's plugin, drawn from its QML (qmlWindow.ts): the root object's properties to give
   *  back as the script left them (`__root` among the controls given back, each value that is plain data), and whether
   *  it called quit() (`__quit`). A control of `ids` with `messageDialog: true` is a message box (as `errorDialog`). */
  rootNames?: string[];
  /** Item L10q17: the types of the properties the window's QML declares, by control (the root object's under ''), by
   *  name: each is kept by its type (asProperty), and a date, an address, undefined or NaN comes as it was (packValues) */
  types?: Record<string, Record<string, string>>;
  /** Item L10q19: the window's bindings and on…Changed handlers, for the script to run them as it changes what they
   *  read (qmlLive.ts), and the objects that are in more than one place in `ids` and `root` (Packer's table) */
  live?: LiveRun;
  refs?: unknown[];
  /** Item L10q9: the files the window's FileIO objects read, by their local path ("/notes.txt"): the ones the user
   *  chose in its FileDialog, and the ones its script wrote before */
  files?: Record<string, string>;
  /** Item L10q16: the app's language by MuseScore's code ("pt_BR"), for the texts of the script's dates */
  lang?: string;
}

/** Item L10q9: what a FileIO writes (its local path, the text, and whether it is writeBinary's), given back to the page */
export type PluginWrite = [path: string, data: string, binary: boolean];

/** Item L10q9: a FileIO's path as a local file (FileIO::read: QUrl::toLocalFile when it is a file: URL) */
export const localPath = (source: unknown): string => {
  const text = String(source ?? '');
  if (!/^file:/i.test(text)) return text;
  try {
    return decodeURIComponent(new URL(text).pathname);
  } catch {
    return text.replace(/^file:\/\//i, '');
  }
};

/** Item L10q9: what FileIO::read gives for a file's text: each line read by QTextStream::readLine with "\n" after it,
 *  and the last (null) line's "\n" too */
export const fileIoText = (text: string): string => {
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  return `${lines.map((line) => `${line}\n`).join('')}\n`;
};

/** Item L10q9: a Canvas's 2D context in the worker, which keeps what the script draws (each call and each property
 *  set) for the page to draw again on the window's canvas; its properties read back what was set. Gradients are
 *  numbered (`{ __g: n }`); measureText measures with the worker's own canvas when it has one.
 *  Item L10q10: drawImage's picture is sent as `{ __url }` (a file's address, or an Image's source: Qt draws the
 *  canvas's own copy of the Image's file), `{ __item }` (another Canvas, by its key) or `{ __data }` (a
 *  CanvasImageData); createImageData makes a CanvasImageData (its `data` the RGBA bytes); getImageData reads the
 *  canvas as the page last drew it (`control.__pixels`) with what this run drew since, on the worker's own canvas
 *  (with the pictures the page loaded, `control.__images`, and the other canvases as the page drew them). */
function canvasContext(
  paint: unknown[][],
  kept: Record<string, unknown>,
  control: Record<string, unknown>,
  keyOf: (value: unknown) => string | undefined,
  byKey: (key: string) => Record<string, unknown> | undefined,
): object {
  const DEFAULTS = CANVAS_DEFAULTS;
  const start = { ...kept };
  let gradients = Number(kept.__gradients) || 0;
  const color = (v: unknown): unknown => {
    if (typeof v === 'object' && v !== null && 'r' in v && 'g' in v && 'b' in v) {
      const c = v as { r: number; g: number; b: number; a?: number };
      return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${c.a ?? 1})`;
    }
    return v;
  };
  const imageData = (w: unknown, h: unknown): PixelData => {
    const width = Math.max(0, Math.round(Number(w) || 0));
    const height = Math.max(0, Math.round(Number(h) || 0));
    return { width, height, data: new Uint8ClampedArray(width * height * 4) };
  };
  const isImageData = (v: unknown): v is PixelData => typeof v === 'object' && v !== null && (v as PixelData).data instanceof Uint8ClampedArray;
  /** A drawImage's picture, as it goes to the page */
  const picture = (image: unknown): unknown => {
    if (isImageData(image)) return { __data: encodePixels(image) };
    if (typeof image === 'string') return { __url: image };
    if (typeof image === 'object' && image !== null) {
      const o = image as Record<string, unknown>;
      if (o.canvas === true) {
        const key = keyOf(o);
        return key ? { __item: key } : null;
      }
      if (o.__image === true) return { __url: String(o.source ?? '') };
    }
    return null;
  };
  type Off = new (w: number, h: number) => { getContext(type: '2d'): OffscreenCanvasRenderingContext2D | null };
  const Offscreen = (globalThis as { OffscreenCanvas?: Off }).OffscreenCanvas;
  const scratch = (w: number, h: number) => {
    const c = Offscreen ? new Offscreen(w, h).getContext('2d') : null;
    return c ? { canvas: c.canvas as unknown as CanvasImageSource, context: c } : null;
  };
  /** The canvas as the page drew it, with what this run drew since: getImageData's */
  const read = (x: number, y: number, w: number, h: number): PixelData => {
    const out = imageData(w, h);
    const width = Math.round(Number(control.width) || 0);
    const height = Math.round(Number(control.height) || 0);
    const context = Offscreen && width > 0 && height > 0 ? new Offscreen(width, height).getContext('2d') : null;
    if (!context) return out;
    const base = control.__pixels;
    if (Array.isArray(base)) {
      const shown = decodePixels(base as Pixels);
      if (shown.width && shown.height) {
        const data = context.createImageData(shown.width, shown.height);
        data.data.set(shown.data);
        context.putImageData(data, 0, 0);
      }
    }
    const set = Object.entries(start).filter(([name]) => name in DEFAULTS).map(([name, v]) => ['=', name, v]);
    replay(context, [...set, ...paint], {
      gradients: new Map(),
      ratio: 1,
      texts: [],
      picture: (source) => {
        // (a file the page loaded, or another canvas as the page drew it; else left out of what is read)
        const { __url: url, __item: item } = (source ?? {}) as { __url?: unknown; __item?: unknown };
        const images = (control.__images ?? {}) as Record<string, unknown>;
        const pixels = typeof url === 'string' ? images[url] : typeof item === 'string' ? byKey(item)?.__pixels : undefined;
        if (!Array.isArray(pixels)) return null;
        const image = decodePixels(pixels as Pixels);
        const made = image.width && image.height ? scratch(image.width, image.height) : null;
        if (!made) return null;
        const data = made.context.createImageData(image.width, image.height);
        data.data.set(image.data);
        made.context.putImageData(data, 0, 0);
        return { image: made.canvas, width: image.width, height: image.height, scale: 1 };
      },
      scratch,
    });
    const got = context.getImageData(x, y, out.width, out.height);
    out.data.set(got.data);
    return out;
  };
  let measurer: { font: string; measureText(text: string): { width: number } } | null | undefined;
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(_, name) {
      if (typeof name !== 'string') return undefined;
      if (name in kept) return kept[name];
      if (name in DEFAULTS) return DEFAULTS[name];
      if (name === 'canvas') return null;
      // (item L10q11: what toDataURL reads)
      if (name === '__read') return read;
      if (name === 'measureText') {
        return (text: unknown) => {
          if (measurer === undefined) measurer = Offscreen ? new Offscreen(1, 1).getContext('2d') : null;
          const font = String(kept.font ?? DEFAULTS.font);
          if (!measurer) return { width: String(text).length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '10') * 0.55) };
          measurer.font = font;
          return { width: measurer.measureText(String(text)).width };
        };
      }
      if (name === 'createLinearGradient' || name === 'createRadialGradient' || name === 'createConicalGradient' || name === 'createConicGradient') {
        return (...args: unknown[]) => {
          const n = ++gradients;
          kept.__gradients = n;
          paint.push(['__gradient', n, name, ...args.map(Number)]);
          return { __g: n, addColorStop: (offset: unknown, c: unknown) => void paint.push(['__stop', n, Number(offset), color(c)]) };
        };
      }
      // (Qt's: createImageData(w, h), or of another's size, empty; getImageData(x, y, w, h))
      if (name === 'createImageData') return (w: unknown, h?: unknown) => (isImageData(w) ? imageData(w.width, w.height) : imageData(w, h));
      if (name === 'getImageData') {
        return (x: unknown, y: unknown, w: unknown, h: unknown) => {
          const n = [x, y, w, h].map(Number);
          if (!n.every(Number.isFinite) || n[2] <= 0 || n[3] <= 0) throw new Error('getImageData(): Invalid arguments');
          return read(n[0], n[1], n[2], n[3]);
        };
      }
      if (name === 'drawImage' || name === 'putImageData') {
        return (image: unknown, ...args: unknown[]) => {
          const source = name === 'putImageData' ? (isImageData(image) ? { __data: encodePixels(image) } : null) : picture(image);
          if (source) paint.push([name, source, ...args.map(Number)]);
        };
      }
      if (name === 'isPointInPath' || name === 'isPointInStroke') return () => false;
      if (name === 'getLineDash') return () => (Array.isArray(kept.__dash) ? kept.__dash : []);
      return (...args: unknown[]) => {
        if (name === 'setLineDash') kept.__dash = args[0];
        if (name === 'reset') for (const k of Object.keys(kept)) if (k !== '__gradients') delete kept[k];
        paint.push([name, ...args.map((a) => (typeof a === 'object' && a !== null && '__g' in a ? { __g: (a as { __g: number }).__g } : color(a)))]);
      };
    },
    set(_, name, value) {
      if (typeof name !== 'string') return true;
      const v = typeof value === 'object' && value !== null && '__g' in value ? { __g: (value as { __g: number }).__g } : color(value);
      kept[name] = v;
      paint.push(['=', name, v]);
      return true;
    },
  });
}

/** Item L10q6: a TextArea of a plugin's window (`textArea: true` in PluginRun.ids), as the script sees it: its text
 *  (a value that is not a text leaves it, as QML refuses it), its cursor and selection (QTextCursor's: a text set puts
 *  the cursor at 0, an insert at or before it moves it), and its methods; `state` is what goes back to the page. */
function textArea(start: Record<string, unknown>): { control: object; state: () => Record<string, unknown> } {
  let text = typeof start.text === 'string' ? start.text : '';
  const clamp = (n: unknown) => Math.max(0, Math.min(text.length, Math.trunc(Number(n)) || 0));
  let anchor = clamp(start.selectionStart ?? start.cursorPosition ?? 0);
  let cursor = clamp(start.selectionEnd ?? start.cursorPosition ?? 0);
  let focused = false;
  const control = {
    get text() { return text; },
    set text(value: unknown) {
      if (typeof value !== 'string') return;
      text = value;
      anchor = cursor = 0;
    },
    get length() { return text.length; },
    get cursorPosition() { return cursor; },
    set cursorPosition(value: unknown) { anchor = cursor = clamp(value); },
    get selectionStart() { return Math.min(anchor, cursor); },
    get selectionEnd() { return Math.max(anchor, cursor); },
    get selectedText() { return text.slice(Math.min(anchor, cursor), Math.max(anchor, cursor)); },
    select(from: unknown, to: unknown) {
      anchor = clamp(from);
      cursor = clamp(to);
    },
    selectAll() {
      anchor = 0;
      cursor = text.length;
    },
    deselect() { anchor = cursor; },
    insert(at: unknown, more: unknown) {
      const position = clamp(at);
      const added = String(more);
      text = text.slice(0, position) + added + text.slice(position);
      if (anchor >= position) anchor += added.length;
      if (cursor >= position) cursor += added.length;
    },
    remove(from: unknown, to: unknown) {
      const [a, b] = [clamp(from), clamp(to)].sort((x, y) => x - y);
      text = text.slice(0, a) + text.slice(b);
      const moved = (n: number) => (n <= a ? n : n >= b ? n - (b - a) : a);
      anchor = moved(anchor);
      cursor = moved(cursor);
      return text.slice(a, b);
    },
    getText(from: unknown, to: unknown) { return text.slice(clamp(from), clamp(to)); },
    forceActiveFocus() { focused = true; },
  };
  return { control, state: () => ({ text, cursorPosition: cursor, selectionStart: Math.min(anchor, cursor), selectionEnd: Math.max(anchor, cursor), focused, textArea: true }) };
}

/** Item L10q13: a ListModel's roles, by name, with their types; a role that is a list has the roles of the ListModels
 *  in it, shared by all the items (ListLayout, and a Role's subLayout) */
interface Layout {
  roles: Map<string, string>;
  subs: Map<string, Layout>;
}
const newLayout = (): Layout => ({ roles: new Map(), subs: new Map() });
/** A layout as the page keeps it between runs: [name, type], and [name, "List", its roles] for a list */
const layoutOf = (given: unknown): Layout => {
  const layout = newLayout();
  for (const r of Array.isArray(given) ? given : []) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string') continue;
    layout.roles.set(r[0], r[1]);
    if (r[1] === 'List') layout.subs.set(r[0], layoutOf(r[2]));
  }
  return layout;
};
const rolesOf = (layout: Layout): unknown[] =>
  [...layout.roles].map(([name, type]) => (type === 'List' ? [name, type, rolesOf(layout.subs.get(name) ?? newLayout())] : [name, type]));

/** Item L10q13: URL as a plugin's script has it in QML: `new URL(…)` makes one, but `x instanceof URL` throws Qt's
 *  TypeError ("Type error") when x is an object, and is false otherwise (the prototype, also for a URL just made) */
const qmlUrlConstructor = function QmlURL(...args: [string | URL, (string | URL)?]) {
  return new URL(...args);
} as unknown as typeof URL;
Object.defineProperty(qmlUrlConstructor, Symbol.hasInstance, {
  value: (o: unknown) => {
    if ((typeof o === 'object' && o !== null) || typeof o === 'function') throw new TypeError('Type error');
    return false;
  },
});

/** A date as QVariant converts a QDateTime to a QString (Qt::ISODateWithMs, local time, no offset) */
const localIso = (d: Date): string => {
  if (Number.isNaN(d.getTime())) return '';
  const two = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${two(d.getFullYear(), 4)}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`;
};

/** Item L10q19: what a ListModel tells the window's bindings: that one read it, and that the script changed it */
interface Told {
  read: () => void;
  changed: () => void;
}
const UNTOLD: Told = { read: () => {}, changed: () => {} };

/** Item L10q11: a ListModel of a user's plugin's window, as the script sees it (QQmlListModel, qtdeclarative 6.10.2
 *  src/qmlmodels/qqmllistmodel.cpp): `count`, and get, set, setProperty, append, insert, remove, move, clear and sync.
 *  get(i) is the item itself, so that what the script sets on it changes the model; a bad index does nothing but the
 *  warning Qt gives. `items` is what goes back to the page (item L10q13: its dates and addresses marked, packValues). */
export function listModel(
  start: unknown,
  warn: (text: string) => void = () => {},
  dynamicRoles = false,
  startRoles: unknown = [],
  told: Told = UNTOLD,
): { model: object; items: () => Record<string, unknown>[]; roles: () => unknown[] } {
  const layout = layoutOf(startRoles);
  const model = modelOf(unpackValues(start), warn, dynamicRoles, layout, false, told);
  return { model, items: () => packValues(model) as Record<string, unknown>[], roles: () => rolesOf(layout) };
}

/** A ListModel, or the one in an item's role that is a list (item L10q13: made from an array, `loose`, where an item that
 *  is not an object is an empty item, as ListModel::resolveSubModel appends it) */
function modelOf(start: unknown, warn: (text: string) => void, dynamicRoles: boolean, layout: Layout, loose: boolean, told: Told): object {
  const isItem = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const int = (v: unknown): number => Math.trunc(Number(v));
  // Item L10q12: the roles. Without dynamicRoles (the default), a role's type is fixed when it is first set
  // (ListLayout::getRoleOrCreate): a value of another type is refused with Qt's warning (from an object: set, append,
  // insert), converted (a single value: setProperty, a delegate's model.<role> = …) or left out with no warning (a
  // property of get(i)); an item reads a role it was not given as the type's empty value. With dynamicRoles, any value.
  // (the roles of the run before: the page keeps them between runs)
  const roles = layout.roles;
  /** A value's role type, as ListModel::set and ListLayout::getRoleOrCreate(QVariant) name it (null: none) */
  const typeOf = (v: unknown): string | null =>
    typeof v === 'string' ? 'String'
    : typeof v === 'number' ? 'Number'
    : typeof v === 'boolean' ? 'Bool'
    : Array.isArray(v) ? 'List'
    : v instanceof Date ? 'DateTime'
    : v instanceof QmlUrl || v instanceof URL ? 'Url'
    : typeof v === 'function' ? 'Function'
    : isItem(v) ? 'VariantMap'
    : null;
  const EMPTY: Record<string, unknown> = { String: '', Number: 0, Bool: false };
  /** The role, made with `type` the first time; Qt's warning when it has another type */
  const roleOf = (name: string, type: string): string => {
    const now = roles.get(name);
    if (now === undefined) roles.set(name, type);
    else if (now !== type) warn(`Can't assign to existing role '${name}' of different type [${type} -> ${now}]`);
    return now ?? type;
  };
  /** Item L10q13: an array given to a role that is a list: a ListModel in the item, with the role's roles (with
   *  dynamicRoles, its own: DynamicRoleModelNode makes one with dynamic roles) */
  const sub = (name: string, array: unknown[]): object => {
    let inner = dynamicRoles ? newLayout() : layout.subs.get(name);
    if (!inner) layout.subs.set(name, (inner = newLayout()));
    return modelOf(array, warn, dynamicRoles, inner, true, told);
  };
  /** A value as the item keeps it: an address as QML reads it back (a url, not a JavaScript URL) */
  const kept = (v: unknown): unknown => (typeof URL === 'function' && v instanceof URL ? new QmlUrl(v.href) : v);
  /** With dynamicRoles, a value as the item keeps it: an array is a ListModel */
  const loosely = (name: string, v: unknown): unknown => (Array.isArray(v) ? sub(name, v) : kept(v));
  /** An object's values set on an item (ListModel::set): `inserted`, an item just made (append, insert) */
  const assign = (item: Record<string, unknown>, value: Record<string, unknown>, inserted: boolean): void => {
    for (const [name, v] of Object.entries(value)) {
      if (dynamicRoles) {
        item[name] = loosely(name, v);
        continue;
      }
      const type = typeOf(v);
      if (type === null) {
        if (inserted) warn(`${name} is ${v === null ? 'null' : 'undefined'}. Adding an object with a ${v === null ? 'null' : 'undefined'} member does not create a role for it.`);
        else if (roles.has(name)) delete item[name];
        continue;
      }
      if (roleOf(name, type) === type) item[name] = type === 'List' ? sub(name, v as unknown[]) : kept(v);
    }
  };
  /** A value of another type made the role's (ListElement::setVariantProperty: QVariant's conversions) */
  const converted = (role: string, v: unknown): unknown => {
    const url = v instanceof QmlUrl || (typeof URL === 'function' && v instanceof URL);
    if (role === 'Number') return typeof v === 'boolean' ? Number(v) : typeof v === 'string' ? Number(v.trim()) || 0 : 0;
    if (role === 'String') return v instanceof Date ? localIso(v) : url ? String(v) : typeof v === 'object' ? '' : String(v);
    if (role === 'Bool') return typeof v === 'string' ? !['', '0', 'false'].includes(v.toLowerCase()) : typeof v === 'number' ? v !== 0 : false;
    if (role === 'VariantMap') return {};
    if (role === 'DateTime') return typeof v === 'string' ? isoDate(v) : new QmlDate(NaN);
    if (role === 'Url') return new QmlUrl(typeof v === 'string' || url ? String(v) : '');
    return undefined;
  };
  /** One value set (ListModel::setOrCreateProperty, ListElement::setVariantProperty): made the role's type. Item
   *  L10q13: an array or an object comes as a QJSValue, a role of type List (ListLayout::getRoleOrCreate(QVariant):
   *  a user type), and the role that is a list is left with no ListModel (QVariant::value<ListModel *> of it is null):
   *  it reads undefined (the prototype: setProperty(0, "tags", ["x"]) and (1, "extra", { a: 1 }), with no warning) */
  const setOne = (item: Record<string, unknown>, name: string, v: unknown): void => {
    if (dynamicRoles) {
      item[name] = loosely(name, v);
      return;
    }
    let type = typeOf(v);
    if (type === null) return warn("Can't create role for unsupported data type");
    if (type === 'VariantMap') type = 'List';
    const role = roleOf(name, type);
    if (role === 'List') delete item[name];
    else if (role === type) item[name] = kept(v);
    else if (role !== 'Function') item[name] = converted(role, v);
  };
  /** An item as it reads: each role, the type's empty value where it has none (a date, a copy, as a QDateTime is) */
  const read = (item: Record<string, unknown>): Record<string, unknown> => {
    if (dynamicRoles) return item;
    const out: Record<string, unknown> = {};
    for (const [name, type] of roles) {
      const v = name in item ? item[name] : EMPTY[type];
      out[name] = v instanceof Date ? new QmlDate(v.getTime()) : v;
    }
    return out;
  };
  const items: Record<string, unknown>[] = [];
  for (const start_ of Array.isArray(start) ? start : []) {
    if (!loose && !isItem(start_)) continue;
    const item: Record<string, unknown> = {};
    if (isItem(start_)) assign(item, start_, true);
    items.push(item);
  }
  /** get(i): what the script reads and sets (ModelObject: a role it has; a value of the role's type; item L10q13: an
   *  array to a role that is a list, its new ListModel; null or undefined, no value: ListElement::setJsProperty) */
  const views = new WeakMap<Record<string, unknown>, object>();
  const view = (item: Record<string, unknown>): object => {
    let v = views.get(item);
    if (!v && dynamicRoles) {
      v = new Proxy(item, {
        set: (target, name, value) => {
          if (typeof name === 'string') target[name] = loosely(name, value);
          told.changed();
          return true;
        },
      });
    } else if (!v) {
      v = new Proxy(item, {
        get: (target, name) => (typeof name === 'string' && roles.has(name) ? read(target)[name] : undefined),
        set: (target, name, value) => {
          const role = typeof name === 'string' ? roles.get(name) : undefined;
          if (role === undefined) return true;
          const type = typeOf(value);
          if (value === null || value === undefined) delete target[name as string];
          else if (type === 'List' && role !== 'List') warn(`Can't assign to existing role '${String(name)}' of different type [${role} -> List]`);
          else if (type === role) target[name as string] = type === 'List' ? sub(name as string, value as unknown[]) : kept(value);
          told.changed();
          return true;
        },
        has: (_, name) => typeof name === 'string' && roles.has(name),
        ownKeys: () => [...roles.keys()],
        getOwnPropertyDescriptor: (target, name) =>
          typeof name === 'string' && roles.has(name) ? { value: read(target)[name], writable: true, enumerable: true, configurable: true } : undefined,
      });
    }
    views.set(item, v);
    return v;
  };
  /** The items an append or insert adds: an object, or an array of objects */
  const added = (what: string, value: unknown): Record<string, unknown>[] | null => {
    const made = (v: Record<string, unknown>) => {
      const item: Record<string, unknown> = {};
      assign(item, v, true);
      return item;
    };
    if (Array.isArray(value)) return value.filter(isItem).map(made);
    if (isItem(value)) return [made(value)];
    warn(`${what}: value is not an object`);
    return null;
  };
  const model = {
    get count() {
      told.read();
      return items.length;
    },
    get(index: unknown) {
      told.read();
      const i = int(index);
      return i >= 0 && i < items.length ? view(items[i]) : undefined;
    },
    set(index: unknown, value: unknown) {
      const i = int(index);
      if (!isItem(value)) return warn('set: value is not an object');
      if (i > items.length || i < 0) return warn(`set: index ${i} out of range`);
      if (i === items.length) items.push(added('set', value)![0]);
      else assign(items[i], value, false);
      told.changed();
    },
    setProperty(index: unknown, property: unknown, value: unknown) {
      const i = int(index);
      if (i >= items.length || i < 0) return warn(`set: index ${i} out of range`);
      setOne(items[i], String(property), value);
      told.changed();
    },
    append(value: unknown) {
      const more = added('append', value);
      if (!more) return;
      items.push(...more);
      told.changed();
    },
    insert(index: unknown, value: unknown) {
      const i = int(index);
      if (i < 0 || i > items.length) return warn(`insert: index ${i} out of range`);
      const more = added('insert', value);
      if (!more) return;
      items.splice(i, 0, ...more);
      told.changed();
    },
    remove(index: unknown, count: unknown = 1) {
      const i = int(index);
      const n = int(count);
      if (i < 0 || n <= 0 || i + n > items.length) return warn(`remove: indices [${i} - ${i + n}] out of range [0 - ${items.length}]`);
      items.splice(i, n);
      told.changed();
    },
    move(from: unknown, to: unknown, count: unknown) {
      const [f, t, n] = [int(from), int(to), int(count)];
      if (n === 0 || f === t) return;
      if (n < 0 || f < 0 || f + n > items.length || t < 0 || t + n > items.length) return warn('move: out of range');
      items.splice(t, 0, ...items.splice(f, n));
      told.changed();
    },
    clear() {
      items.length = 0;
      told.changed();
    },
    sync: () => warn('List sync() can only be called from a WorkerScript'),
    toJSON: () => {
      told.read();
      return items.map(read);
    },
  };
  Object.defineProperty(model, 'toJSON', { enumerable: false });
  return model;
}

/** Item L10q8: the methods a script calls on a control of a user's plugin's window (QtQuick.Controls' and
 *  Muse.UiComponents'), not given back to the page: focus does nothing here; a list's find, textAt and indexOfValue
 *  read its model as the page gave it. */
function controlMethods(control: Record<string, unknown>, window: { ids: Record<string, unknown>; files: Record<string, string>; writes: PluginWrite[] }): void {
  // Item L10q11: a list whose model is a ListModel with an id (`__model`, its id): its model is that ListModel, and its
  // count follows it (neither goes back to the page, which makes the items again from the ListModel); a ListView's
  // headerItem, footerItem and highlightItem (`__header`, `__footer`, `__highlight`: their controls' keys)
  // (item L10q19: qmlLive.ts follows both, until the script or a binding gives the list another model)
  const linked = typeof control.__model === 'string' ? window.ids[control.__model] : undefined;
  if (isListModel(linked)) control.model = linked;
  if ('model' in control && 'count' in control) {
    let count = control.count;
    Object.defineProperty(control, 'count', {
      get: () => (isListModel(control.model) ? control.model.count : count),
      set: (v: unknown) => void (count = v),
      enumerable: true,
      configurable: true,
    });
  }
  for (const [name, at] of [['headerItem', '__header'], ['footerItem', '__footer'], ['highlightItem', '__highlight']] as const) {
    if (at in control) Object.defineProperty(control, name, { get: () => window.ids[String(control[at])] ?? null, enumerable: false, configurable: true });
  }
  const items = (): unknown[] => listItems(control.model);
  const role = (item: unknown, name: unknown, fallback: string): unknown =>
    typeof item === 'object' && item !== null ? (item as Record<string, unknown>)[typeof name === 'string' && name ? name : fallback] : item;
  const methods: Record<string, (...args: unknown[]) => unknown> = {
    forceActiveFocus: () => undefined,
    find: (text) => items().findIndex((item) => String(role(item, control.textRole, 'text')) === String(text)),
    textAt: (index) => {
      const item = items()[Number(index)];
      return item === undefined ? '' : String(role(item, control.textRole, 'text'));
    },
    indexOfValue: (value) => items().findIndex((item) => role(item, control.valueRole, 'value') === value),
  };
  // Item L10q9: a Repeater's or a ListView's items (itemAt), a ListView's moves, a Canvas's context and repaint, a
  // FileDialog's open() (the page shows the browser's file dialog after the script) and a FileIO's file
  if (Array.isArray(control.__items)) {
    const keys = control.__items as string[];
    methods.itemAt = (index) => window.ids[keys[Number(index)]] ?? null;
    methods.positionViewAtIndex = () => undefined;
    methods.positionViewAtBeginning = () => undefined;
    methods.positionViewAtEnd = () => undefined;
    methods.incrementCurrentIndex = () => void (Number(control.currentIndex) < keys.length - 1 && (control.currentIndex = Number(control.currentIndex) + 1));
    methods.decrementCurrentIndex = () => void (Number(control.currentIndex) > 0 && (control.currentIndex = Number(control.currentIndex) - 1));
  }
  if (control.canvas === true) {
    const paint = (Array.isArray(control.__paint) ? control.__paint : (control.__paint = [])) as unknown[][];
    const kept = (typeof control.__ctx === 'object' && control.__ctx !== null ? control.__ctx : (control.__ctx = {})) as Record<string, unknown>;
    let context: object | null = null;
    const keyOf = (value: unknown): string | undefined => Object.keys(window.ids).find((key) => window.ids[key] === value);
    methods.getContext = (type) => (String(type).toLowerCase() === '2d' ? (context ??= canvasContext(paint, kept, control, keyOf, (key) => window.ids[key] as Record<string, unknown> | undefined)) : null);
    methods.requestPaint = () => void (control.__requestPaint = true);
    methods.markDirty = methods.requestPaint;
    // Item L10q11: the canvas's picture as a file's data URL (QQuickCanvasItem::toDataURL: the canvas as the page drew
    // it, with what this run drew; "data:," for a canvas never painted, as Qt's without a context)
    methods.toDataURL = (mime) => {
      const width = Math.round(Number(control.width) || 0);
      const height = Math.round(Number(control.height) || 0);
      const painted = Array.isArray(control.__pixels) || paint.length > 0;
      const context = methods.getContext('2d') as { __read: (x: number, y: number, w: number, h: number) => PixelData } | null;
      if (!imageWriters) return 'data:,';
      return imageWriters.imageDataUrl(painted && context && width > 0 && height > 0 ? context.__read(0, 0, width, height) : null, mime ?? 'image/png');
    };
    // Item L10q10: the canvas's pictures (QQuickCanvasItem::loadImage): the page loads them after the script, and
    // emits imageLoaded when one is loaded; the ones loaded (`__loaded`) and failed (`__failed`) come from the page
    const list = (name: string): string[] => (Array.isArray(control[name]) ? (control[name] as string[]) : []);
    const url = (image: unknown): string => String(typeof image === 'object' && image !== null && (image as { __image?: unknown }).__image ? (image as { source?: unknown }).source : image);
    methods.loadImage = (image) => {
      const u = url(image);
      if (!list('__loaded').includes(u) && !list('__load').includes(u)) control.__load = [...list('__load'), u];
    };
    methods.unloadImage = (image) => {
      const u = url(image);
      control.__load = list('__load').filter((x) => x !== u);
      control.__loaded = list('__loaded').filter((x) => x !== u);
    };
    methods.isImageLoaded = (image) => list('__loaded').includes(url(image));
    methods.isImageLoading = (image) => list('__load').includes(url(image));
    methods.isImageError = (image) => list('__failed').includes(url(image));
  }
  if (control.fileDialog === true) {
    methods.open = () => void (control.__open = true);
    methods.close = () => void (control.__open = false);
  }
  if (control.fileIO === true) {
    const path = () => localPath(control.source);
    const write = (data: unknown, binary: boolean): boolean => {
      if (!path()) return false;
      window.files[path()] = String(data);
      window.writes.push([path(), String(data), binary]);
      return true;
    };
    methods.read = () => {
      const text = window.files[path()];
      return text === undefined ? '' : fileIoText(text);
    };
    methods.write = (data) => write(data, false);
    methods.writeBinary = (data) => write(data, true);
    methods.exists = () => path() in window.files;
    methods.remove = () => (path() in window.files ? delete window.files[path()] : false);
    methods.homePath = () => '/home';
    methods.tempPath = () => '/tmp';
    methods.modifiedTime = () => 0;
  }
  for (const [name, method] of Object.entries(methods)) {
    if (!(name in control)) Object.defineProperty(control, name, { value: method, enumerable: false });
  }
}

/** What a plugin's message box says (the desktop's MessageDialog: shown by open() or by visible = true) */
export interface PluginMessage {
  title: string;
  text: string;
}

/** A handle as the engine gives it: its number, the element's type (ElementType's number, API 1) and type name. */
interface Handle {
  h: number;
  t: number;
  n: string;
}
/** An answer of the engine: {v} the value, {} undefined, {absent} a property the wrapper has not, {m} a method. */
interface Answer {
  v?: unknown;
  absent?: boolean;
  m?: boolean;
}

const isHandle = (value: unknown): value is Handle =>
  typeof value === 'object' && value !== null && 'h' in value && 't' in value && 'n' in value && Object.keys(value).length === 3;

const DIVISION = 480;
const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** apiv1::Fraction over mu::engraving::Fraction (src/engraving/types/fraction.h): the same sign rule, reductions and
 *  rounding of ticks, so that a script computes the ticks the desktop computes. */
export class Fraction {
  readonly numerator: number;
  readonly denominator: number;
  constructor(z: number, n: number) {
    this.numerator = n < 0 ? -z : z;
    this.denominator = n < 0 ? -n : n;
  }
  private static of(z: number, n: number, reduce: boolean): Fraction {
    if (!reduce) return new Fraction(z, n);
    const g = gcd(z, n);
    return g ? new Fraction(z / g, n / g) : new Fraction(z, n);
  }
  static fromTicks(ticks: number): Fraction {
    return ticks === -1 ? new Fraction(-1, 1) : Fraction.of(ticks, DIVISION * 4, true);
  }
  get ticks(): number {
    if (this.numerator === -1 && this.denominator === 1) return -1;
    const sgn = this.numerator < 0 ? -1 : 1;
    return sgn * Math.trunc((sgn * this.numerator * DIVISION * 4 + Math.trunc(this.denominator / 2)) / this.denominator);
  }
  get str(): string {
    return `${this.numerator}/${this.denominator}`;
  }
  get real(): number {
    return this.numerator / this.denominator;
  }
  get reduced(): Fraction {
    return Fraction.of(this.numerator, this.denominator, true);
  }
  get inverse(): Fraction {
    return new Fraction(this.denominator, this.numerator);
  }
  get absValue(): Fraction {
    return new Fraction(Math.abs(this.numerator), this.denominator);
  }
  private sum(o: Fraction, sign: number): Fraction {
    if (this.denominator === o.denominator) return new Fraction(this.numerator + sign * o.numerator, this.denominator);
    const g = gcd(this.denominator, o.denominator);
    if (!g) return this;
    const m1 = o.denominator / g;
    return new Fraction(this.numerator * m1 + sign * o.numerator * (this.denominator / g), m1 * this.denominator);
  }
  plus(o: Fraction): Fraction {
    return this.sum(o, 1);
  }
  minus(o: Fraction): Fraction {
    return this.sum(o, -1);
  }
  times(o: Fraction | number): Fraction {
    if (typeof o === 'number') return new Fraction(this.numerator * o, this.denominator);
    return Fraction.of(this.numerator * o.numerator, this.denominator * o.denominator, o.denominator > 1 || o.denominator < -1);
  }
  dividedBy(o: Fraction | number): Fraction {
    if (typeof o === 'number') {
      let z = this.numerator;
      let n = this.denominator * o;
      if (n < 0) [z, n] = [-z, -n];
      return Fraction.of(z, n, true);
    }
    const sign = o.numerator >= 0 ? 1 : -1;
    // (built as the engine's operator/= does: no sign rule of the constructor on the way)
    const f = Object.create(Fraction.prototype) as { numerator: number; denominator: number };
    let z = this.numerator * sign * o.denominator;
    let n = this.denominator * sign * o.numerator;
    if (o.numerator !== sign) {
      const g = gcd(z, n);
      if (g) [z, n] = [z / g, n / g];
    }
    f.numerator = z;
    f.denominator = n;
    return f as Fraction;
  }
  greaterThan(o: Fraction): boolean {
    return this.numerator * o.denominator > o.numerator * this.denominator;
  }
  lessThan(o: Fraction): boolean {
    return this.numerator * o.denominator < o.numerator * this.denominator;
  }
  equals(o: Fraction): boolean {
    return this.numerator * o.denominator === o.numerator * this.denominator;
  }
  identical(o: Fraction): boolean {
    return this.numerator === o.numerator && this.denominator === o.denominator;
  }
}

const escapeText = (text: string): string => text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');

/** A value as the engine reads it, on one line: a boolean, a number, a text, a point (spatium units), a fraction, an
 *  element (its handle) or nothing. Null for a value it cannot take. */
export function encodeValue(value: unknown, handleOf: (value: object) => number | undefined = () => undefined): string | null {
  if (value === null || value === undefined) return value === null ? 'u:' : null;
  if (typeof value === 'boolean') return `b:${value ? 1 : 0}`;
  if (typeof value === 'number') return Number.isFinite(value) ? `n:${value}` : null;
  if (typeof value === 'string') return `s:${escapeText(value)}`;
  if (value instanceof Fraction) return `f:${value.numerator}/${value.denominator}`;
  // (item L10q14: a date given to an element's text is QVariant's QDateTime as a QString, as the prototype writes it:
  // "2026-12-15T09:30:00.000", the local time; an invalid date, an empty text)
  if (value instanceof Date) return `s:${escapeText(localIso(value))}`;
  if (typeof value === 'object') {
    const handle = handleOf(value);
    if (handle !== undefined) return `h:${handle}`;
    if ('x' in value && 'y' in value) {
      const { x, y } = value as { x: unknown; y: unknown };
      if (typeof x === 'number' && typeof y === 'number') return `p:${x},${y}`;
    }
    // Another value (a color read from another element) is its text
    return `s:${escapeText(String(value))}`;
  }
  return null;
}

// (item L10q7: in qmlScript.ts, which the page also uses)
export { qmlScript };

type Ask = (request: string) => string | null;

/** PluginAPI::cmd's old names (qmlpluginapi.cpp's COMPAT_CMD_MAP), as the engine maps them */
const COMPAT_CMD: Record<string, string> = {
  escape: 'action://notation/cancel',
  cut: 'action://notation/cut',
  copy: 'action://notation/copy',
  paste: 'action://notation/paste',
  'paste-half': 'notation-paste-half',
  'paste-double': 'notation-paste-double',
  'select-all': 'notation-select-all',
  delete: 'action://notation/delete',
  'next-chord': 'notation-move-right',
  'prev-chord': 'notation-move-left',
  'prev-measure': 'notation-move-left-quickly',
};
/**
 * Item L10q6: the actions the desktop does not do while a plugin's window is open: NotationActionController's whose
 * enabler is isNotationPage (written so, or the overload's default; notationactioncontroller.cpp of 4.7.6), which asks
 * for the UI context "project opened", and a plugin's window is another context (UiContextResolver: its address is not
 * the extensions' viewer's, so UiCtxDialogOpened). Their cmd() from a window's button does nothing there (Lilypond
 * Lyrics' Untie: "inc-duration-dotted", checked in the prototype); "delete" (hasSelection) and the others are done.
 */
const NOT_FROM_WINDOW = new Set([
  'action://notation/cancel', 'note-action', 'flat2', 'flat', 'nat', 'sharp', 'sharp2', 'rest', 'add-marcato',
  'add-sforzato', 'add-tenuto', 'add-staccato', 'duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet',
  'septuplet', 'octuplet', 'nonuplet', 'custom-tuplet', 'tuplet-dialog', 'put-note', 'remove-note',
  'double-duration', 'half-duration', 'inc-duration-dotted', 'dec-duration-dotted', 'action://notation/paste',
  'notation-paste-half', 'notation-paste-double', 'notation-paste-special', 'tie', 'chord-tie', 'lv', 'add-slur',
  'hammer-on-pull-off', 'notation-select-all', 'notation-select-section', 'first-element', 'last-element',
  'next-segment-element', 'prev-segment-element', 'apply-system-lock', 'move-measure-to-prev-system',
  'move-measure-to-next-system', 'toggle-system-lock', 'toggle-score-lock', 'make-into-system', 'split-measure',
  'join-measures', 'insert-measures-at-start-of-score', 'append-measure', 'append-measures', 'insert-hbox',
  'insert-vbox', 'insert-textframe', 'insert-fretframe', 'append-hbox', 'append-vbox', 'append-textframe',
  'append-fretframe', 'edit-style', 'page-settings', 'staff-properties', 'edit-strings', 'measures-per-system',
  'transpose', 'parts', 'staff-text-properties', 'system-text-properties', 'measure-properties', 'config-raster',
  'realize-chord-symbols', 'add-fretboard-diagram', 'load-style', 'save-style', 'voice-x12', 'voice-x13',
  'voice-x14', 'voice-x23', 'voice-x24', 'voice-x34', 'add-8va', 'add-8vb', 'add-dynamic', 'add-hairpin',
  'add-hairpin-reverse', 'add-noteline', 'add-image', 'title-text', 'subtitle-text', 'composer-text', 'poet-text',
  'part-text', 'frame-text', 'system-text', 'staff-text', 'expression-text', 'rehearsalmark-text',
  'instrument-change-text', 'fingering-text', 'sticking-text', 'chord-text', 'roman-numeral-text',
  'nashville-number-text', 'lyrics', 'tempo', 'figured-bass', 'stretch-', 'stretch+', 'reset-stretch',
  'reset-text-style-overrides', 'reset-beammode', 'reset-to-default-layout', 'show-invisible', 'show-unprintable',
  'show-frames', 'show-pageborders', 'show-soundflags', 'show-irregular', 'concert-pitch', 'explode', 'implode',
  'extend-to-next-note', 'time-delete', 'del-empty-measures', 'slash-fill', 'slash-rhythm', 'pitch-spell',
  'pitch-spell-sharps', 'pitch-spell-flats', 'reset-groupings', 'resequence-rehearsal-marks', 'unroll-repeats',
  'copy-lyrics-to-clipboard', 'acciaccatura', 'appoggiatura', 'grace4', 'grace16', 'grace32', 'grace8after',
  'grace16after', 'grace32after', 'beam-auto', 'beam-none', 'beam-break-left', 'beam-break-inner-8th',
  'beam-break-inner-16th', 'beam-join', 'add-brackets', 'add-parentheses', 'add-braces', 'enh-both', 'enh-current',
  'edit-element', 'edit-text', 'top-staff', 'empty-trailing-measure', 'pitch-up-diatonic', 'pitch-down-diatonic',
  'repeat-sel', 'add-turn', 'add-turn-inverted', 'add-turn-slash', 'add-turn-up', 'add-turn-inverted-up',
  'add-trill', 'add-short-trill', 'add-mordent', 'add-haydn', 'add-tremblement', 'add-prall-mordent', 'add-shake',
  'add-shake-muffat', 'add-tremblement-couperin', 'add-up-bow', 'add-down-bow', 'transpose-up', 'transpose-down',
  'get-location', 'toggle-mmrest', 'toggle-hide-empty', 'mirror-note', 'clef-violin', 'clef-bass', 'sharp2-post',
  'sharp-post', 'nat-post', 'flat-post', 'flat2-post', 'pitch-up-diatonic-alterations',
  'pitch-down-diatonic-alterations', 'full-measure-rest', 'set-visible', 'unset-visible', 'toggle-autoplace',
  'autoplace-enabled', 'interval', 'voice-', 'voice-assignment-all-in-instrument', 'voice-assignment-all-in-staff',
  'rest-TAB', 'standard-bend', 'pre-bend', 'grace-note-bend', 'slight-bend', 'dive', 'pre-dive', 'dip', 'scoop',
]);
/** Item L10q8: ButtonBoxModel's standard buttons and roles (Muse.UiComponents' buttonboxmodel.h) */
const BUTTON_BOX = Object.freeze(buttonBoxModel());
/** The enums of the plugin API (PluginAPI's DECLARE_API_ENUM), as the engine gives them; the same in every run. */
let enumsKept: Record<string, Record<string, number>> | null = null;

/**
 * Runs `run` against the engine (`ask`: one request of leve_action_plugin, its JSON answer, or null with no plugin
 * running). Returns 1 when the script ran (also when it threw, as the desktop's runner only logs it), 0 when it could
 * not be evaluated or has not the function.
 */
export function runPlugin(
  run: PluginRun,
  ask: Ask,
  log: Pick<Console, 'log' | 'warn' | 'error'> = console,
  show: (message: PluginMessage) => void = () => {},
  done: (ids: Record<string, unknown>) => void = () => {},
): number {
  const request = (text: string): Answer => {
    const answer = ask(text);
    return answer ? (JSON.parse(answer) as Answer) : {};
  };
  // The selection's elements, asked once until something may change the selection
  let selection: unknown[] | null = null;
  const changed = () => (selection = null);

  const wrappers = new Map<number, object>();
  const handles = new WeakMap<object, number>();
  const handleOf = (value: object): number | undefined => handles.get(value);
  const encode = (value: unknown): string => encodeValue(value, handleOf) ?? 'u:';
  const fromEngine = (value: unknown, owner?: number, property?: string): unknown => {
    if (Array.isArray(value)) return value.map((v) => fromEngine(v));
    if (value === null || typeof value !== 'object') return value;
    if (isHandle(value)) return wrap(value);
    const o = value as { f?: [number, number]; pt?: [number, number]; rect?: [number, number, number, number] };
    if (o.f) return new Fraction(o.f[0], o.f[1]);
    if (o.rect) return { x: o.rect[0], y: o.rect[1], width: o.rect[2], height: o.rect[3] };
    if (o.pt) {
      // A QPointF property read from a wrapper: a QML value type, whose x and y written back change the property
      let [x, y] = o.pt;
      const writeBack = () => owner !== undefined && property && request(`set\n${owner}\n${property}\np:${x},${y}`);
      return {
        get x() { return x; },
        set x(v: number) { x = Number(v); writeBack(); },
        get y() { return y; },
        set y(v: number) { y = Number(v); writeBack(); },
        toString: () => `QPointF(${x}, ${y})`,
      };
    }
    return value;
  };
  const call = (h: number, name: string, args: unknown[]): unknown => {
    changed();
    const answer = request(`call\n${h}\n${name}${args.map((a) => `\n${encode(a)}`).join('')}`);
    return 'v' in answer ? fromEngine(answer.v) : undefined;
  };
  const wrap = (handle: Handle, own: Record<string, unknown> = {}): object => {
    const known = wrappers.get(handle.h);
    if (known) return known;
    const proxy: object = new Proxy({}, {
      get(_, key) {
        if (typeof key !== 'string') return undefined;
        if (key in own) return own[key];
        // A wrapper shown as a text (console.log, a + ""): QObject's "Note(0x…)"
        if (key === 'toString') return () => `${handle.n}(${handle.h})`;
        // ScoreElement::is: the same element (the engine gives an element always the same handle)
        if (key === 'is') return (other: unknown) => other === proxy;
        if (key === 'valueOf' || key === 'then') return undefined;
        const answer = request(`get\n${handle.h}\n${key}`);
        if (answer.m) return (...args: unknown[]) => call(handle.h, key, args);
        return 'v' in answer ? fromEngine(answer.v, handle.h, key) : undefined;
      },
      set(_, key, value) {
        if (typeof key !== 'string') return false;
        const encoded = encodeValue(value, handleOf);
        if (encoded !== null) request(`set\n${handle.h}\n${key}\n${encoded}`);
        // (a property the wrapper has not, or a read-only one: the QJSEngine ignores the assignment too)
        return true;
      },
      has(_, key) {
        return typeof key === 'string' && (key in own || !request(`get\n${handle.h}\n${key}`).absent);
      },
    });
    wrappers.set(handle.h, proxy);
    handles.set(proxy, handle.h);
    return proxy;
  };

  const selectionApi = {
    get elements() {
      return (selection ??= (fromEngine(request('selection').v ?? []) as unknown[]));
    },
    get isRange() { return fromEngine(request('sel\nisRange').v); },
    get startSegment() { return fromEngine(request('sel\nstartSegment').v); },
    get endSegment() { return fromEngine(request('sel\nendSegment').v); },
    get startStaff() { return fromEngine(request('sel\nstartStaff').v); },
    get endStaff() { return fromEngine(request('sel\nendStaff').v); },
    select: (e: unknown, add?: boolean) => selectionCall('select', [e, !!add]),
    selectRange: (...a: unknown[]) => selectionCall('selectRange', a),
    deselect: (e: unknown) => selectionCall('deselect', [e]),
    clear: () => selectionCall('clear', []),
  };
  const selectionCall = (name: string, args: unknown[]): unknown => {
    changed();
    return fromEngine(request(`selcall\n${name}${args.map((a) => `\n${encode(a)}`).join('')}`).v);
  };
  const style = {
    value: (key: string) => fromEngine(request(`style\nvalue\n${String(key)}`).v),
    setValue: (key: string, value: unknown) => void request(`style\nsetValue\n${String(key)}\n${encode(value)}`),
    resetValue: (key: string) => void request(`style\nresetValue\n${String(key)}`),
  };
  const scoreHandle = request('score').v;
  const curScore = isHandle(scoreHandle)
    ? wrap(scoreHandle, {
        selection: selectionApi,
        style,
        /** apiv1::Score::startCmd(actionName) */
        startCmd(name?: string) {
          request(`start\n${typeof name === 'string' ? name.replace(/\n/g, ' ') : ''}`);
          changed();
        },
        /** apiv1::Score::endCmd(rollback) */
        endCmd(rollback?: boolean) {
          request(`end\n${rollback ? 1 : 0}`);
          changed();
        },
      })
    : null;
  const cmd = (code: string) => {
    if (run.accept !== undefined && NOT_FROM_WINDOW.has(COMPAT_CMD[String(code)] ?? String(code))) return;
    request(`cmd\n${String(code)}`);
    changed();
  };
  /** PluginAPI::newElement: an element the plugin owns until it adds it to the score */
  const newElement = (type: number) => fromEngine(request(`new\n${Number(type)}`).v) ?? null;
  /** PluginAPI::removeElement */
  const removeElement = (e: unknown) => {
    changed();
    request(`remove\n${encode(e)}`);
  };
  // PluginAPI::quit: the plugin's window closes (a macro has none; item L10q8: the page closes the window of a user's
  // plugin when its script called it)
  let quitted = false;
  const quit = () => void (quitted = true);
  // ExtApiV1: api.log (muse::api::LogApi); the script's console goes to the same log
  const say = (...args: unknown[]) => log.log('[plugin]', ...args);
  const api = { log: { info: say, debug: say, warn: (...a: unknown[]) => log.warn('[plugin]', ...a), error: (...a: unknown[]) => log.error('[plugin]', ...a) } };
  const consoleApi = { log: say, info: say, debug: say, warn: api.log.warn, error: api.log.error };
  // qsTr and qsTranslate: the plugins' texts as they are (their translations are not in the app)
  const qsTr = (text: unknown) => String(text);
  const qsTranslate = (_context: unknown, text: unknown) => String(text);
  enumsKept ??= (request('enums').v as Record<string, Record<string, number>> | undefined) ?? null;
  const enums = Object.fromEntries(Object.entries(enumsKept ?? {}).map(([name, keys]) => [name, Object.freeze({ ...keys })]));

  // Item L10q3: a window's message box (MessageDialog { id: errorDialog }): its text, shown by open() or visible = true
  // (one line of the text for each of its lines, as a paragraph here); the page gives its title and text in the QML
  // (`ids.errorDialog`), the plugin's title when it has none
  const messageBox = (start: unknown): object => {
    const given = (typeof start === 'object' && start !== null ? start : {}) as { title?: unknown; text?: unknown };
    let title = typeof given.title === 'string' ? given.title : '';
    let text = typeof given.text === 'string' ? given.text : '';
    const open = () => show({ title: title || run.title || '', text: text.trim().replace(/\s*\n\s*/g, ' ') });
    return {
      get title() { return title; },
      set title(v: unknown) { title = String(v); },
      get text() { return text; },
      set text(v: unknown) { text = String(v); },
      get visible() { return false; },
      set visible(v: unknown) { if (v) open(); },
      open,
      close: () => {},
    };
  };
  // (item L10q17: the dates and addresses in the controls' properties made again; a ListModel makes its own; item L10q19:
  // what is in two places is one)
  const open = unpacker(run.refs ?? []);
  const controls = Object.fromEntries(
    Object.entries(run.ids ?? {}).map(([id, start]) => [id, run.rootNames && (start as { listModel?: unknown } | null)?.listModel !== true ? open(start) : start]),
  );
  // Item L10q19: the window's properties and its bindings, followed as the script changes them
  const dates = Object.values(run.types ?? {}).flatMap((of) => Object.keys(of).filter((name) => of[name] === 'date'));
  const live = new Live((...args) => log.warn('[plugin]', ...args), dates);
  /** What goes back to the page, where a value in two places is one, and one that is not plain data is left out */
  const packer = new Packer((o) => handleOf(o) !== undefined);
  // (item L10q19: a user's plugin's own control with that id is one of the window's)
  const ownErrorDialog = !!run.rootNames && !!controls.errorDialog;
  const ids: Record<string, unknown> = run.accept ? { ...controls, errorDialog: ownErrorDialog ? controls.errorDialog : messageBox(run.ids?.errorDialog) } : {};
  // Item L10q6: a window's TextArea, and what goes back to the page (its controls as the script left them)
  const states: Record<string, () => unknown> = {};
  // (item L10q9: the files the window's FileIO objects read and write)
  const window = { ids, files: { ...(run.files ?? {}) }, writes: [] as PluginWrite[] };
  // (item L10q11: the window's ListModels with an id, first, which a list's model may be)
  for (const [id, start] of Object.entries(ids)) {
    if (typeof start !== 'object' || start === null || (start as { listModel?: unknown }).listModel !== true) continue;
    // (item L10q12: its dynamicRoles, and the roles it has, kept by the page between runs)
    const given = start as { items?: unknown; dynamicRoles?: unknown; roles?: unknown };
    const dynamic = given.dynamicRoles === true;
    const made = listModel(given.items, (text) => log.warn('[plugin]', `ListModel: ${text}`), dynamic, given.roles, { read: () => live.read(`${id}\n*`), changed: () => live.tell(`${id}\n*`) });
    ids[id] = made.model;
    states[id] = () => ({ listModel: true, items: made.items(), roles: made.roles(), dynamicRoles: dynamic });
  }
  for (const [id, start] of Object.entries(ids)) {
    if ((id === 'errorDialog' && !ownErrorDialog) || typeof start !== 'object' || start === null || id in states) continue;
    if ((start as { messageDialog?: unknown }).messageDialog === true) {
      // (item L10q8: a MessageDialog of a user's plugin's window)
      const box = messageBox(start) as Record<string, unknown>;
      ids[id] = box;
      live.adopt(box, id, run.types?.[id] ?? {});
      if (run.live) states[id] = () => ({ title: box.title, text: box.text });
    } else if ((start as { textArea?: unknown }).textArea === true) {
      const area = textArea(start as Record<string, unknown>);
      ids[id] = area.control;
      states[id] = area.state;
      if (run.rootNames) {
        const more = Object.fromEntries(Object.entries(start).filter(([name]) => !(name in area.control) && name !== 'textArea' && name !== 'focused'));
        Object.assign(area.control, more);
        live.adopt(area.control as Record<string, unknown>, id, run.types?.[id] ?? {});
        live.area(area.control as Record<string, unknown>, id);
        states[id] = () => ({ ...controlState(id, Object.keys(more)), ...area.state() });
      }
    } else if (run.rootNames) {
      const control = start as Record<string, unknown>;
      const types = run.types?.[id] ?? {};
      for (const [name, type] of Object.entries(types)) if (!(name in control)) control[name] = emptyProperty(type);
      controlMethods(control, window);
      live.adopt(control, id, types);
      states[id] = () => controlState(id, Object.keys(control));
    } else {
      states[id] = () => packValues(start);
    }
  }
  /** A control as the script left it, for the page (item L10q11: not the ListModel it shows, which goes by itself) */
  const controlState = (id: string, names: string[]): Record<string, unknown> => {
    const control = ids[id] as Record<string, unknown>;
    const linked = isListModel(live.valueOf(`${id}\nmodel`));
    const out: Record<string, unknown> = {};
    for (const name of names) {
      if (linked && (name === 'model' || name === 'count')) continue;
      if (name.startsWith('__')) out[name] = packValues(control[name]);
      else packer.put(out, name, Object.getOwnPropertyDescriptor(control, name)?.get ? live.valueOf(`${id}\n${name}`) : control[name], true);
    }
    return out;
  };
  // (item L10q8: the root object's properties, read after the script ran; item L10q17: each kept by its type; item L10q19:
  // all of them are live's, and the script runs in the scope of the object that has them, so that its "when = …" sets it)
  const isName = (n: string): boolean => /^[A-Za-z_$][\w$]*$/.test(n);
  const rootTypes = run.types?.[''] ?? {};
  const rootProps = run.rootNames ? (Object.fromEntries(run.rootNames.filter(isName).map((n) => [n, emptyProperty(rootTypes[n] ?? '')])) as Record<string, unknown>) : null;
  if (rootProps) {
    live.adopt(rootProps, '', rootTypes);
    const kept = open(run.root ?? {}) as Record<string, unknown>;
    for (const n of Object.keys(kept)) live.restore(`\n${n}`, kept[n]);
  }
  // (item L10q13: what the delegates of a JavaScript list changed, by "view key\nindex": __leveData)
  const rows: Record<string, { modelData?: unknown; roles?: Record<string, unknown> }> = {};
  const rowsBack = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [at, row] of Object.entries(rows)) if (Object.keys(row).length) packer.put(out, at, row, true);
    return out;
  };
  let reported: string[] = [];
  const report = () => {
    const rootBack: Record<string, unknown> = {};
    const back: Record<string, unknown> = Object.fromEntries(Object.entries(states).map(([id, state]) => [id, state()]));
    if (rootProps) {
      for (const n of reported) packer.put(rootBack, n, live.valueOf(`\n${n}`));
      Object.assign(back, { __root: rootBack, __quit: quitted });
    }
    const changedRows = rowsBack();
    if (Object.keys(changedRows).length) back.__rows = changedRows;
    if (window.writes.length) back.__writes = window.writes;
    if (run.live) back.__live = live.back();
    if (packer.refs.length) back.__refs = packer.refs;
    done(back);
  };

  const globals: Record<string, unknown> = {
    // (item L10q19: the names of QML's types that a window's binding or handler reads: Text.WordWrap)
    ...(run.rootNames ? QML_TYPES : {}),
    ...ids,
    ...enums,
    api,
    curScore,
    cmd,
    quit,
    newElement,
    removeElement,
    fraction: (z: number, n: number) => new Fraction(Math.trunc(z), Math.trunc(n)),
    fractionFromTicks: (ticks: number) => Fraction.fromTicks(Math.trunc(ticks)),
    console: consoleApi,
    qsTr,
    qsTranslate,
    // (item L10q8: what a window's handler may name: ButtonBox's standard buttons and roles, and Qt.quit())
    ButtonBoxModel: BUTTON_BOX,
    // (item L10q16: and the texts of dates in the language: Qt.formatDate, Qt.locale…, with Locale's enums)
    // (item L10q19: and Qt.binding, which binds the property it is given to)
    Qt: { ...QT_VALUES, ...QT_DATES, quit, binding: (fn: () => unknown) => new QmlBindingFunction(fn) },
    Locale: QML_LOCALE_ENUMS,
    URL: qmlUrlConstructor,
    // (item L10q14: QML's Date, whose texts are Qt's; the worker's own Date stays the browser's)
    Date: QmlDate,
    division: DIVISION,
    // (item L10q17: a delegate's names and a signal's arguments, with the dates and addresses in them made again)
    __leveUnpack: unpackValues,
    // (item L10q12: a delegate's names, its model's roles written back to its ListModel: model.<role> = … and
    // <role> = …, as QQmlDMAbstractItemModelData's properties, through QQmlListModel::setData)
    // (item L10q13: `modelId` may be a path to a ListModel in a role of an item: [id, index, role, index, role…])
    __leveRow: (scope: Record<string, unknown>, modelId: unknown) => {
      type Model = { get?: (i: number) => Record<string, unknown> | undefined; setProperty?: (i: number, name: string, v: unknown) => void } | undefined;
      const path = Array.isArray(modelId) ? modelId : [modelId];
      let m = ids[String(path[0])] as Model;
      for (let k = 1; k + 1 < path.length; k += 2) m = m?.get?.(Number(path[k]))?.[String(path[k + 1])] as Model;
      const given = scope.model;
      if (!m?.get || !m.setProperty || typeof given !== 'object' || given === null) return scope;
      const index = Number(scope.index);
      const row: Record<string, unknown> = {};
      for (const name of Object.keys(given)) {
        if (name === 'index' || name === 'modelData') {
          row[name] = (given as Record<string, unknown>)[name];
          continue;
        }
        const role = {
          // (item L10q19: not followed: the page makes the items again when their ListModel changes)
          get: () => live.quietly(() => m.get!(index)?.[name]),
          set: (v: unknown) => m.setProperty!(index, name, v),
          enumerable: true,
          configurable: true,
        };
        Object.defineProperty(row, name, role);
        if (name in scope) Object.defineProperty(scope, name, role);
      }
      scope.model = row;
      return scope;
    },
    // (item L10q13: a delegate's names when its view's model is a JavaScript list or a number: modelData = … and
    // model.modelData = … change the delegate's modelData, and model.<role> = … (and <role> = …) its row's role, as
    // QQmlDMListAccessorData's setModelData and VDMListDelegateDataType's WriteProperty; the list itself stays as it
    // was. What changed goes back to the page (`__rows`), by the view's key and the item's index)
    __leveData: (scope: Record<string, unknown>, viewKey: unknown) => {
      const given = scope.model;
      if (typeof given !== 'object' || given === null || !('modelData' in given)) return scope;
      const at = `${String(viewKey)}\n${Number(scope.index)}`;
      const changed = (rows[at] ??= {});
      // (item L10q19: a binding of the item that reads them is evaluated again when its script changes them)
      const id = `${String(viewKey)}\n#${Number(scope.index)}`;
      const first = (given as Record<string, unknown>).modelData;
      const row: Record<string, unknown> = {};
      const modelData = {
        get: () => {
          live.read(id);
          return 'modelData' in changed ? changed.modelData : first;
        },
        set: (v: unknown) => {
          changed.modelData = v;
          live.tell(id);
        },
        enumerable: true,
        configurable: true,
      };
      Object.defineProperty(row, 'modelData', modelData);
      Object.defineProperty(scope, 'modelData', modelData);
      for (const name of Object.keys(given)) {
        if (name === 'modelData') continue;
        let value = (given as Record<string, unknown>)[name];
        const role = {
          get: () => {
            if (name === 'index') return value;
            live.read(id);
            return changed.roles && name in changed.roles ? changed.roles[name] : value;
          },
          set: (v: unknown) => {
            value = v;
            if (name === 'index') return;
            (changed.roles ??= {})[name] = v;
            live.tell(id);
          },
          enumerable: true,
          configurable: true,
        };
        Object.defineProperty(row, name, role);
        if (name !== 'index' && name in scope) Object.defineProperty(scope, name, role);
      }
      scope.model = row;
      return scope;
    },
    FileDialog: { OpenFile: 0, OpenFiles: 1, SaveFile: 2 },
    mscoreVersion: 40706,
    mscoreMajorVersion: 4,
    mscoreMinorVersion: 7,
    mscoreUpdateVersion: 6,
  };

  setQmlLanguage(run.lang, run.qml === true);
  // (the function's name comes from the plugin's manifest: a name, nothing else)
  if (!/^[A-Za-z_$][\w$]*$/.test(run.func)) return 0;
  // (item L10q19: a property of the root object whose value comes from the run before, or from its binding, is declared
  // without one)
  const omitted = new Set(run.rootNames ? [...Object.keys(run.root ?? {}), ...(run.live?.bindings ?? []).filter(([id]) => id.startsWith('\n')).map(([id]) => id.slice(1))] : []);
  // (a window's button: the QML's own functions and properties, then its onClicked as the function called)
  const read = run.qml ? qmlScript(run.source, run.accept === undefined ? run.func : '__leveOnRun', run.completed !== false, omitted) : run.source;
  // (item L10q7: the root's properties from the page first, each a property the QML declares)
  const rootValues = Object.keys(run.rootNames ? {} : (run.root ?? {}))
    .filter((n) => /^[A-Za-z_$][\w$]*$/.test(n) && read !== null && new RegExp(String.raw`^var ${n}\b`, 'm').test(read))
    .map((n) => `${n} = __leveRoot[${JSON.stringify(n)}];\n`)
    .join('');
  globals.__leveRoot = run.root ?? {};
  globals.__leveProps = rootProps;
  globals.__leveFollow = (evaluate: (code: string) => unknown) => live.follow(run.live, evaluate);
  globals.__leveStart = () => live.start();
  const code = (text: string) => (rootProps ? writeBackDates(text, dates) : text);
  const own = read !== null && run.accept !== undefined ? `${code(read)}\nfunction ${run.func}() {\n${rootValues}${rootProps ? '__leveStart();\n' : ''}${code(run.accept)}\n}` : read;
  if (own === null) {
    log.error('[plugin] not a plugin: no MuseScore object');
    return 0;
  }
  // (item L10q8: the root object's properties the page asked for, each one the QML declares)
  reported = (run.rootNames ?? []).filter((n) => isName(n) && read !== null && new RegExp(String.raw`^var ${n}\b`, 'm').test(read));
  const names = Object.keys(globals).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  let main: () => unknown;
  try {
    // ScriptEngine::evaluate, then call(func): the script's own declarations, and its function called by name
    const script = `${own}\n;return typeof ${run.func} === 'function' ? ${run.func} : null;`;
    const loaded = new Function(...names, `${run.libs ? `${run.libs}\n` : ''}${rootProps ? `with (__leveProps) {\n__leveFollow(function (__leveCode) { return eval(__leveCode); });\n${script}\n}` : script}`);
    main = inQml(() => loaded(...names.map((n) => globals[n]))) as () => unknown;
  } catch (error) {
    log.error('[plugin] failed evaluate js script:', error);
    return 0;
  }
  if (typeof main !== 'function') {
    log.error(`[plugin] no function ${run.func}`);
    return 0;
  }
  try {
    inQml(main);
  } catch (error) {
    log.error('[plugin] failed call main function of script:', error);
  }
  report();
  return 1;
}
