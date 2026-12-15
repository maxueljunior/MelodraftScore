// Item L10q20: the window of a user's plugin in the engine's worker, kept from its opening to its closing, as the desktop's
// QML engine keeps it: the script is evaluated once, and each run (the window's opening, a handler) goes on from there. So
// a function, a closure, an element of the score or a delegate's item in a `property var` is there in the next run, and
// a Qt.binding still reads the local variables it was made with. The page (qmlWindow.ts) draws the window and says what
// the user changed; what the script changes goes back to it.
// The items of a Repeater and a ListView are made and removed here, while the script runs, in QML's order (qtdeclarative
// 6.10.2: QQuickRepeater::regenerate and modelUpdated, QQuickItemView::setModel, componentComplete, applyModelChanges and
// updateCurrent, QQmlObjectCreator::finalize); the page makes the same ones after the run, by their numbers.
// A property a control has not is an error to set, as in QML (QObjectWrapper::virtualPut, QQmlContextWrapper::virtualPut).
import { controlMethods, listModel, models, setImageWriters, type Change } from './pluginControls';
import { pluginApi, textArea, type PluginHost, type PluginRun, type PluginWrite } from './pluginRuntime';
import { LIST_VIEW, QML_TYPES } from './qmlGlobals';
import { Live, QmlBindingFunction, type Scope } from './qmlLive';
import { inQml, setQmlLanguage } from './qmlLocale';
import { PROPERTIES } from './qmlProperties.data';
import { qmlScript } from './qmlScript';
import { emptyProperty, isListModel, listItems, packedText, Packer, packValues, unpacker, unpackValues } from './qmlValues';

export { setImageWriters };

/** An object of the window, as the page tells it: its type ("muse:" for Muse.UiComponents'), the control it is in, its
 *  delegate (a place in `templates`) when it is a view, and the view's item it is in: the view, the item's number, its
 *  key, and its id in the delegate */
export interface WindowPart {
  type: string;
  kind: string;
  parent: string | null;
  template?: number;
  /** A ComboBox's or a view's currentIndex is given by the QML */
  indexed?: true;
  item?: [view: string, uid: number, key: string];
  id?: string;
  /** The functions the QML declares in it, as written */
  functions?: [name: string, code: string][];
}
/** An object of a delegate: the same, with its place in the delegate, its values and what it does */
export interface TemplatePart {
  id: string | null;
  type: string;
  kind: string;
  parent: number;
  state: Record<string, unknown>;
  types: Record<string, string>;
  bindings: [name: string, expr: string][];
  handlers: [name: string, code: string][];
  completed?: string;
  destroyed?: string;
  template?: number;
  indexed?: true;
  /** A radio button's ButtonGroup */
  group?: string;
  functions?: [name: string, code: string][];
}
/** A view's delegate, and its onItemAdded and onItemRemoved (functions' texts) */
export interface Template {
  list: boolean;
  added?: string;
  removed?: string;
  parts: TemplatePart[];
}
/** A view's items after a run, for the page: their numbers in order, and where its ListModel is */
export type ViewBack = [items: number[], model: unknown[] | null];

// --- The properties each type has
const known = new Map<string, Map<string, string> | null>();
/** A type's properties: "" one to set, "!" a read-only one, "." a group; null for a type that is not known */
const propertiesOf = (type: string): Map<string, string> | null => {
  const name = type.replace('muse:Dropdown', 'muse:StyledDropdown');
  let of = known.get(name);
  if (of === undefined) {
    const text = PROPERTIES[name] ?? PROPERTIES[`muse:${name}`] ?? PROPERTIES[name.replace('muse:', '')];
    of = null;
    if (text !== undefined) {
      const [base, ...own] = text.split(' ');
      of = new Map(base ? propertiesOf(base) : []);
      for (const p of own) if (p) of.set(p.replace(/[!.]$/, ''), /[!.]$/.exec(p)?.[0] ?? '');
    }
    known.set(name, of);
  }
  return of;
};
/** What QML's JavaScript has of its own (QV4::ExecutionEngine's global object): other names of the worker's are not there */
const GLOBAL = new Set(
  (
    'Object String Symbol Number Boolean Array Function RegExp Error EvalError RangeError ReferenceError SyntaxError TypeError URIError Promise URLSearchParams ' +
    'ArrayBuffer SharedArrayBuffer DataView WeakSet Set WeakMap Map WeakRef Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array ' +
    'Float32Array Float64Array BigInt Atomics JSON Math Proxy Reflect NaN Infinity undefined globalThis eval arguments parseInt parseFloat isNaN isFinite ' +
    'decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape XMLHttpRequest'
  ).split(' '),
);
const missing = (name: string): Error => new Error(`Cannot assign to non-existent property "${name}"`);
const readOnly = (name: string): Error => new TypeError(`Cannot assign to read-only property "${name}"`);

/** The requests a run makes to the engine, kept to be made again when the score opens again: the ones that change
 *  something, or that give an element its handle. An element held from an earlier run is found in the score first */
class Journal {
  log: string[] = [];
  base = 0;
  private placed = new Set<number>();
  /** How each new element that is not in the score was made, by its handle */
  private readonly made = new Map<number, string[]>();
  private readonly ask: (request: string) => string | null;
  constructor(ask: (request: string) => string | null) {
    this.ask = ask;
  }
  start(window: string, { released, held } = { released: [] as number[], held: 0 }): void {
    this.log = [];
    this.placed = new Set();
    for (const h of released) this.made.delete(h);
    const kept = window ? this.ask(`keep\n${window}\n${held}${released.map((h) => `\n${h}`).join('')}`) : null;
    this.base = (JSON.parse(kept ?? '{}') as { v?: number }).v ?? 0;
  }
  private place(h: number): void {
    if (h >= this.base || this.placed.has(h)) return;
    this.placed.add(h);
    const at = (JSON.parse(this.ask(`locate\n${h}`) ?? '{}') as { v?: string }).v;
    if (at) this.log.push(`place\n${h}\n${at}`);
    else this.log.push(...(this.made.get(h) ?? []));
  }
  request(text: string): string | null {
    const lines = text.split('\n');
    const op = lines[0];
    const reads = ['get', 'sel', 'selection', 'score', 'enums', 'same'].includes(op) || (op === 'style' && lines[1] === 'value');
    const of = op === 'get' || op === 'set' || op === 'call' ? [Number(lines[1])] : [];
    if (!reads) for (const h of [...of, ...lines.filter((line) => /^h:\d+$/.test(line)).map((line) => Number(line.slice(2)))]) this.place(h);
    const answer = this.ask(text);
    const given = [...(answer ?? '').matchAll(/"h": ?(\d+)/g)].map((m) => Number(m[1]));
    if (reads && !given.length) return answer;
    for (const h of [...of, ...given]) this.place(h);
    this.log.push(text);
    if (op === 'new' && given.length) this.made.set(given[0], [`${text}\n${given[0]}`]);
    else if (op === 'set') this.made.get(of[0])?.push(text);
    return answer;
  }
}

/** An item of a view */
interface Item {
  uid: number;
  key: string;
  view: View;
  /** Its place in the model: -1 for one whose row is gone */
  index: number;
  current: boolean;
  /** Its objects' keys, the delegate's first, and their ids */
  parts: string[];
  ids: Map<string, string>;
  scope: object;
  /** What its script changed of a JavaScript list's item */
  over: { modelData?: unknown; roles?: Record<string, unknown> };
}

class Session {
  readonly ids: Record<string, unknown> = {};
  private readonly raws = new Map<string, Record<string, unknown>>();
  readonly parts = new Map<string, WindowPart>();
  private readonly items = new Map<string, Item>();
  private readonly views = new Map<string, View>();
  private readonly states = new Map<string, () => unknown>();
  /** The objects given to the script, and the ones that are gone */
  private readonly objects = new WeakSet<object>();
  private readonly gone = new WeakSet<object>();
  readonly live: Live;
  private readonly api: ReturnType<typeof pluginApi>;
  private readonly host: PluginHost;
  private readonly journal: Journal;
  private readonly rootProps: Record<string, unknown> = {};
  private readonly rootTypes: Record<string, string>;
  private readonly rootNames: string[];
  private rootKey = '';
  private rootObject: object | null = null;
  private readonly window = { ids: this.ids, files: {} as Record<string, string>, writes: [] as PluginWrite[] };
  private templates: Template[] = [];
  private evaluate: (code: string) => unknown = () => undefined;
  /** The name whose type is being asked */
  private soft = '';
  private packer = new Packer();
  readonly loaded: boolean;

  constructor(run: PluginRun, host: PluginHost, opening: boolean) {
    this.host = { ...host };
    this.journal = new Journal((request) => this.host.ask(request));
    this.journal.start(run.session ?? '');
    this.api = pluginApi(
      {
        ask: (request) => this.journal.request(request),
        log: { log: (...a) => this.host.log.log(...a), warn: (...a) => this.host.log.warn(...a), error: (...a) => this.host.log.error(...a) },
        show: (message) => this.host.show(message),
      },
      { title: run.title, window: true, keeps: true },
    );
    this.templates = run.templates ?? [];
    const types = [...Object.values(run.types ?? {}), ...this.templates.flatMap((of) => of.parts.map((part) => part.types))];
    const dates = [...new Set(types.flatMap((of) => Object.keys(of).filter((name) => of[name] === 'date')))];
    this.live = new Live((...args) => this.host.log.warn('[plugin]', ...args), dates);
    this.rootTypes = run.types?.[''] ?? {};
    this.rootNames = (run.rootNames ?? []).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
    setQmlLanguage(run.lang, true);
    this.sync(run, opening);
    for (const n of this.rootNames) this.rootProps[n] = emptyProperty(this.rootTypes[n] ?? '');
    this.live.adopt(this.rootProps, '', this.rootTypes);
    const open = unpacker(run.refs ?? []);
    for (const [n, v] of Object.entries(open(run.root ?? {}) as Record<string, unknown>)) this.live.restore(`\n${n}`, v);
    this.loaded = this.load(run, opening);
  }

  // --- The script, evaluated once
  private load(run: PluginRun, opening: boolean): boolean {
    const bound = (run.live?.bindings ?? []).filter(([id]) => id.startsWith('\n')).map(([id]) => id.slice(1));
    const read = qmlScript(run.source, '__leveOnRun', run.completed !== false, new Set([...Object.keys(run.root ?? {}), ...bound]), '__leveRootObject');
    if (read === null) {
      this.host.log.error('[plugin] not a plugin: no MuseScore object');
      return false;
    }
    const globals: Record<string, unknown> = {
      // (item L10q19: the names of QML's types that a window's binding or handler reads: Text.WordWrap)
      ...QML_TYPES,
      ...this.api.globals,
      // (item L10q19: and Qt.binding, which binds the property it is given to)
      Qt: { ...(this.api.globals.Qt as object), binding: (fn: () => unknown) => new QmlBindingFunction(fn) },
      // (item L10q17: a signal's arguments, with the dates and addresses in them made again)
      __leveUnpack: unpackValues,
      __leveScope: (key: string) => this.items.get(key)?.scope ?? {},
      __leveSoft: (name: string) => void (this.soft = name),
      __leveRootObject: (of: object) => this.rootGuard(of),
      __leveProps: this.rootProps,
      __leveIds: this.idScope(),
      __leveFollow: (evaluate: (code: string) => unknown) => {
        this.evaluate = evaluate;
        this.live.begin(run.live, evaluate, false);
        if (opening) for (const key of this.parts.keys()) this.startIncomplete(key);
      },
    };
    const names = Object.keys(globals);
    try {
      const loaded = new Function(
        '__leveGuard',
        `with (__leveGuard) { return function (${names.join(', ')}) {\n${run.libs ? `${this.live.text(run.libs)}\n` : ''}with (__leveIds) { with (__leveProps) {
__leveFollow(function (__leveCode) { return eval(__leveCode); });\n${this.live.text(read)}\n} }\n}; }`,
      )(this.guard()) as (...given: unknown[]) => void;
      inQml(() => loaded(...names.map((n) => globals[n])));
      return true;
    } catch (error) {
      this.host.log.error('[plugin] failed evaluate js script:', error);
      return false;
    }
  }
  /** The window's objects by their ids, and curScore, another wrapper each time (PluginAPI::curScore) */
  private idScope(): object {
    return new Proxy(this.ids, {
      has: (ids, name) => name === 'curScore' || (typeof name === 'string' && Object.hasOwn(ids, name)),
      get: (ids, name) => (name === 'curScore' ? this.api.score() : name === this.rootKey && this.rootObject ? this.rootObject : typeof name === 'string' ? ids[name] : undefined),
      set: (_, name) => {
        // (the script's own declaration of the root object: rootGuard)
        if (name === this.rootKey) return true;
        throw readOnly(String(name));
      },
    });
  }
  /** Outside all the script names: the root object's own properties of QtQuick's and MuseScore's, then nothing: reading
   *  another name is an error, and giving it a value too */
  private guard(): object {
    const root = (): Record<string, unknown> => (this.ids[this.rootKey] as Record<string, unknown> | undefined) ?? {};
    return new Proxy({}, {
      has: (_, name) => typeof name === 'string' && !GLOBAL.has(name) && !name.startsWith('__leve'),
      get: (_, name) => {
        if (typeof name !== 'string') return undefined;
        if (name in root()) return root()[name];
        const soft = this.soft === name;
        this.soft = '';
        if (soft) return undefined;
        throw new ReferenceError(`${name} is not defined`);
      },
      set: (_, name, value) => {
        if (!(name in root())) throw new Error(`Invalid write to global property "${String(name)}"`);
        root()[String(name)] = value;
        return true;
      },
    });
  }
  /** The root object by its id: its QML's properties and functions, then QtQuick's and MuseScore's */
  private rootGuard(of: object): object {
    const control = (): object => (this.ids[this.rootKey] as object | undefined) ?? {};
    return (this.rootObject = new Proxy(of, {
      has: (o, name) => name in o || name in control(),
      get: (o, name) => (name in o ? Reflect.get(o, name) : name === 'curScore' ? this.api.score() : Reflect.get(control(), name)) as unknown,
      set: (o, name, value) => {
        if (!(name in o)) return Reflect.set(control(), name, value);
        if (!Reflect.set(o, name, value)) throw readOnly(String(name));
        return true;
      },
    }));
  }

  // --- Its objects
  /** The window's objects and values as the page has them: the new ones, the ones that are no more, and what the user
   *  changed */
  private sync(run: PluginRun, opening: boolean): void {
    const open = unpacker(run.refs ?? []);
    const given = run.ids ?? {};
    const parts = run.parts ?? {};
    for (const key of Object.keys(this.ids)) if (!(key in given) && this.states.has(key)) this.remove(key);
    const added = Object.keys(given).filter((key) => !(key in this.ids) && !(opening && parts[key]?.item));
    // (the ListModels with an id first, which a list's model may be)
    const isModel = (key: string) => (given[key] as { listModel?: unknown } | null)?.listModel === true;
    for (const key of [...added.filter(isModel), ...added.filter((k) => !isModel(k))]) {
      const start = given[key];
      if (typeof start !== 'object' || start === null) continue;
      this.add(key, (isModel(key) ? start : open(start)) as Record<string, unknown>, parts[key] ?? null, run.types?.[key] ?? {});
    }
    this.ids.errorDialog ??= this.api.messageBox(undefined);
    this.rootKey ||= Object.keys(parts).find((key) => parts[key].parent === null && !parts[key].item) ?? '';
    const root = this.raws.get(this.rootKey);
    for (const [name, v] of Object.entries(run.rootGiven ?? {})) if (root && !(name in root)) root[name] = v;
    const fresh = new Set(added);
    for (const [key, raw] of this.raws) {
      const start = given[key] as Record<string, unknown> | undefined;
      // (the window's own: the pictures it loaded, what it drew)
      if (start && !fresh.has(key)) {
        for (const name of Object.keys(raw)) if (name.startsWith('__') && !(name in start) && name !== '__ctx') delete raw[name];
        for (const [name, v] of Object.entries(start)) if (name.startsWith('__') && !['__paint', '__ctx', '__items', '__model'].includes(name)) raw[name] = v;
      }
      if (raw.canvas !== true) continue;
      // (what the page has still to draw; the array and the properties stay the context's)
      if (!fresh.has(key) && Array.isArray(raw.__paint)) raw.__paint.splice(0, raw.__paint.length, ...(Array.isArray(start?.__paint) ? (start.__paint as unknown[]) : []));
      Object.defineProperty(raw, '__start', { value: { ...(raw.__ctx as object) }, configurable: true, enumerable: false });
    }
    for (const id of run.dirty ?? []) {
      const [key, name] = id.split('\n');
      const start = given[key] as Record<string, unknown> | undefined;
      if (!this.raws.has(key) || fresh.has(key) || !start || !(name in start)) continue;
      const v = open(start[name]);
      const own = this.live.own.get(id);
      if (own) this.live.user.set(id, () => own(v));
      else this.live.restore(id, v);
    }
    if (!this.items.size && !opening) this.adopt(parts);
  }
  /** One object: what the script sees of it, and what goes back to the page */
  private add(key: string, start: Record<string, unknown>, part: WindowPart | null, types: Record<string, string>): void {
    if (part) this.parts.set(key, part);
    if (start.listModel === true) {
      // (item L10q12: its dynamicRoles, and the roles it has, kept by the page between runs)
      const dynamic = start.dynamicRoles === true;
      const told = {
        read: (what: string) => this.live.read(`${key}\n${what}`),
        changed: (model: object, change: Change) => this.modelChanged(key, model, change),
      };
      const made = listModel(start.items, (text) => this.host.log.warn('[plugin]', `ListModel: ${text}`), dynamic, start.roles, told, key);
      this.ids[key] = made.model;
      this.states.set(key, () => ({ listModel: true, items: made.items(), roles: made.roles(), dynamicRoles: dynamic }));
      return;
    }
    let raw = start;
    let state = (): Record<string, unknown> => this.stateOf(key, Object.keys(raw));
    const area = start.textArea === true ? textArea(start) : null;
    if (start.messageDialog === true) {
      // (item L10q8: a MessageDialog of a user's plugin's window)
      raw = this.api.messageBox(start) as Record<string, unknown>;
      state = () => ({ title: this.live.valueOf(`${key}\ntitle`), text: this.live.valueOf(`${key}\ntext`) });
    } else if (area) {
      raw = area.control as Record<string, unknown>;
      const more = Object.fromEntries(Object.entries(start).filter(([name]) => !(name in raw) && name !== 'textArea' && name !== 'focused'));
      Object.assign(raw, more);
      state = () => ({ ...this.stateOf(key, Object.keys(raw).filter((name) => typeof raw[name] !== 'function')), ...area.state() });
    } else {
      for (const [name, type] of Object.entries(types)) if (!(name in raw)) raw[name] = emptyProperty(type);
      // (item L10q11: a list whose model is a ListModel with an id, `__model`)
      const linked = typeof raw.__model === 'string' ? this.ids[raw.__model] : undefined;
      if (isListModel(linked)) raw.model = linked;
      delete raw.__model;
      controlMethods(raw, this.window);
    }
    for (const [name, code] of part?.functions ?? []) {
      let f: ((...args: unknown[]) => unknown) | null = null;
      const value = (...args: unknown[]): unknown => (f ??= (this.live.compile(`function () { return (${code}\n); }`, this.scopeOf(key)) as () => (...args: unknown[]) => unknown)())(...args);
      Object.defineProperty(raw, name, { value, enumerable: false, configurable: true });
    }
    this.raws.set(key, raw);
    this.objects.add((this.ids[key] = this.control(key, raw, part, types)) as object);
    if (part?.template !== undefined) {
      this.views.set(key, new View(this, key, raw, part, this.templates[part.template]));
    }
    this.live.adopt(raw, key, types);
    if (area) this.live.area(raw, key);
    this.states.set(key, state);
  }
  /** An object that is gone: its script may still hold it, until the next run */
  private remove(key: string): void {
    const object = this.ids[key];
    if (typeof object === 'object' && object !== null) this.gone.add(object);
    this.live.forget(key, Object.keys(this.raws.get(key) ?? {}));
    delete this.ids[key];
    for (const of of [this.raws, this.parts, this.views, this.states]) of.delete(key);
  }
  private itemOf(key: string): Item | undefined {
    const of = this.parts.get(key)?.item;
    return of ? this.items.get(of[2]) : undefined;
  }
  /** Whether a name in an object's handler or binding is an id first (QQmlContextWrapper: the context's ids, then the
   *  object's own properties) */
  private isId(key: string, name: string): boolean {
    const item = this.itemOf(key);
    return item ? item.ids.has(name) : Object.hasOwn(this.ids, name) && name !== 'errorDialog';
  }
  private scopeOf(key: string): Scope {
    const item = this.itemOf(key);
    return item ? [`with (__leveScope(${JSON.stringify(item.key)})) { with (${key}) { `, 2] : [`with (${key}) { `, 1];
  }
  /** The items in an object: a Repeater's are its parent's, before it */
  private childrenOf(key: string): unknown[] {
    const item = this.itemOf(key)?.key;
    return [...this.parts]
      .filter(([child, part]) => part.parent === key && this.itemOf(child)?.key === item && !/^(settings|message|filedialog|fileio)$/.test(part.kind))
      .flatMap(([child]) => {
        const view = this.views.get(child);
        return [...(view && !view.list ? view.shown() : []), this.ids[child]];
      });
  }
  private parentOf(key: string): unknown {
    const up = this.parts.get(key)?.parent;
    if (!up) return null;
    const view = this.views.get(up);
    return (view && !view.list ? this.parentOf(up) : up === this.rootKey ? (this.rootObject ?? this.ids[up]) : this.ids[up]) ?? null;
  }
  /** An object as its script sees it: its values, and errors for what it has not */
  private control(key: string, raw: Record<string, unknown>, part: WindowPart | null, types: Record<string, string>): object {
    const properties = part ? propertiesOf(part.type) : null;
    const groups = new Map<string, object>();
    const put = (name: string, value: unknown): void => {
      if (!(name in raw)) {
        raw[name] = undefined;
        this.live.adopt(raw, key, {}, [name]);
      }
      raw[name] = value;
    };
    /** A group of properties (font, border, anchors): one it has not is left without a word, as the prototype does */
    const group = (name: string): object => {
      const made = groups.get(name) ?? new Proxy({}, {
        get: (_, sub) => (typeof sub === 'string' ? raw[`${name}.${sub}`] : undefined),
        set: (_, sub, value) => {
          put(`${name}.${String(sub)}`, value);
          return true;
        },
        has: (_, sub) => `${name}.${String(sub)}` in raw,
      });
      groups.set(name, made);
      return made;
    };
    return new Proxy(raw, {
      has: (_, name) => typeof name === 'string' && (Object.hasOwn(raw, name) || !!properties?.has(name)) && !this.isId(key, name),
      get: (_, name) => {
        if (typeof name !== 'string') return undefined;
        if (Object.hasOwn(raw, name)) return raw[name];
        if (name === 'toString') return () => `${(part?.type ?? 'QObject').replace('muse:', '')}(${key})`;
        if (!properties?.has(name)) return undefined;
        if (name === 'parent') return this.parentOf(key);
        if (name === 'children') return this.childrenOf(key);
        if (name === 'visibleChildren') return this.childrenOf(key).filter((child) => (child as { visible?: unknown }).visible !== false);
        return properties.get(name) === '.' ? group(name) : undefined;
      },
      set: (_, name, value) => {
        if (typeof name !== 'string') return false;
        const there = Object.hasOwn(raw, name);
        if (properties) {
          const how = properties.get(name);
          if (how === undefined && !there) throw missing(name);
          if (how === '!' && !(name in types && part?.kind === 'none')) throw readOnly(name);
        }
        if (there && typeof raw[name] === 'function' && !(name in types)) throw readOnly(name);
        put(name, value);
        return true;
      },
    });
  }
  /** A control as the script left it, for the page (item L10q11: not the ListModel it shows, which goes by itself) */
  private stateOf(key: string, names: string[]): Record<string, unknown> {
    const raw = this.raws.get(key)!;
    const model = this.live.valueOf(`${key}\nmodel`);
    const linked = isListModel(model);
    const out: Record<string, unknown> = {};
    // (a ComboBox's: a view's is told with its items)
    if (linked && !this.views.has(key)) out.__model = models.get(model)?.path()?.[0];
    for (const name of names) {
      if (linked && name === 'model') continue;
      if (name.startsWith('__')) out[name] = packValues(raw[name]);
      else this.packer.put(out, name, Object.getOwnPropertyDescriptor(raw, name)?.get ? this.live.valueOf(`${key}\n${name}`) : raw[name], true);
    }
    return out;
  }

  // --- A ListModel changed: the views that show it, then who read it
  private modelChanged(id: string, model: object, change: Change): void {
    for (const view of [...this.views.values()].reverse()) if (this.views.has(view.key) && view.model === model) view.changed(change);
    for (const [key, raw] of this.raws) if ('textRole' in raw && this.live.valueOf(`${key}\nmodel`) === model) this.live.quietly(() => this.live.derive(key, raw));
    if (change.op === 'insert' || change.op === 'remove') this.live.tell(`${id}\n*`);
    this.live.tell(`${id}\n@`);
  }

  // --- A view's items
  /** Makes the item of a row: its objects, their bindings (the last object's first), then each complete, then their
   *  Component.onCompleted (QQmlObjectCreator::create and finalize) */
  make(view: View, index: number): Item {
    const item = this.item(view, view.next++, index);
    const { parts } = view.template;
    parts.forEach((part, i) => {
      const key = `${item.key}_${i + 1}`;
      const parent = part.parent < 0 ? view.key : item.parts[part.parent];
      item.parts.push(key);
      if (part.id) item.ids.set(part.id, key);
      this.add(
        key,
        unpackValues(part.state) as Record<string, unknown>,
        { type: part.type, kind: part.kind, parent, item: [view.key, item.uid, item.key], ...(part.template === undefined ? {} : { template: part.template }), ...(part.indexed ? { indexed: true } : {}), ...(part.functions ? { functions: part.functions } : {}) },
        part.types,
      );
      if (part.kind === 'radio') this.live.group(key, part.group ?? `p:${parent}`);
      this.startIncomplete(key);
    });
    for (const [i, part] of [...parts.entries()].reverse()) {
      const scope = this.scopeOf(item.parts[i]);
      for (const [name, code] of part.handlers) this.live.handle(`${item.parts[i]}\n${name}`, code, scope);
      for (const [name, expr] of part.bindings) this.live.bind(`${item.parts[i]}\n${name}`, expr, scope, null);
    }
    this.live.settle();
    for (const key of [...item.parts].reverse()) this.complete(key);
    const inside = (i: number): number[] => [i, ...[...parts.keys()].filter((k) => parts[k].parent === i).reverse().flatMap(inside)];
    if (parts.length) for (const i of inside(0)) this.handler(item.parts[i], parts[i].completed);
    return item;
  }
  private item(view: View, uid: number, index: number): Item {
    const item: Item = { uid, key: `__i${view.key}_${uid}`, view, index, current: false, parts: [], ids: new Map(), scope: {}, over: {} };
    item.scope = this.itemScope(item);
    this.items.set(item.key, item);
    return item;
  }
  /** Runs a handler's code (a function's text), an error in it told in the log */
  handler(key: string, code: string | undefined, args: unknown[] = []): void {
    if (code === undefined) return;
    const [around, depth] = this.scopeOf(key);
    try {
      const run = this.evaluate(`(function (__leveArgs) { ${around}return (${this.live.text(code)}).apply(null, __leveArgs);${' }'.repeat(depth)} })`) as (args: unknown[]) => void;
      this.live.quietly(() => run(args));
    } catch (error) {
      this.host.log.warn('[plugin]', error);
    }
  }
  unmake(item: Item): void {
    item.parts.forEach((key, i) => this.handler(key, item.view.template.parts[i]?.destroyed));
    for (const key of item.parts) {
      this.views.get(key)?.clear();
      this.remove(key);
    }
    this.items.delete(item.key);
  }
  /** What an item's bindings and handlers name, besides the window's: its ids, its delegate's own properties, its
   *  index, modelData, roles and ListView; then the ones of the item its view is in */
  private itemScope(item: Item): object {
    const { view } = item;
    const { live } = this;
    const outer = (): object => this.itemOf(view.key)?.scope ?? {};
    const root = (): Record<string, unknown> => (this.ids[item.parts[0]] as Record<string, unknown> | undefined) ?? {};
    const row = (): unknown => (item.index < 0 ? undefined : view.row(item.index));
    const roles = (): string[] => {
      if (isListModel(view.model)) return models.get(view.model)?.roles() ?? [];
      const data = row();
      return typeof data === 'object' && data !== null && !Array.isArray(data) && !(data instanceof Date) ? Object.keys(data) : [];
    };
    const names = (): string[] => [...new Set([...roles(), 'index', 'modelData'])];
    const value = (name: string): unknown => {
      live.read(`${item.key}\n#${name}`);
      return live.quietly(() => {
        if (name === 'index') return item.index;
        if (name !== 'modelData') return item.over.roles && name in item.over.roles ? item.over.roles[name] : (row() as Record<string, unknown> | undefined)?.[name];
        if ('modelData' in item.over) return item.over.modelData;
        const only = isListModel(view.model) ? roles() : [];
        return only.length === 1 ? (row() as Record<string, unknown> | undefined)?.[only[0]] : row();
      });
    };
    const give = (name: string, v: unknown): void => {
      if (name === 'index') throw readOnly(name);
      if (name !== 'modelData' && isListModel(view.model)) return (view.model as unknown as { setProperty(i: number, name: string, v: unknown): void }).setProperty(item.index, name, v);
      if (name === 'modelData') item.over.modelData = v;
      else (item.over.roles ??= {})[name] = v;
      live.tell(`${item.key}\n#${name}`);
    };
    const model = new Proxy({} as Record<string, unknown>, {
      has: (_, name) => names().includes(String(name)),
      get: (_, name) => (typeof name === 'string' && names().includes(name) ? value(name) : undefined),
      set: (_, name, v) => {
        if (!names().includes(String(name))) throw missing(String(name));
        give(String(name), v);
        return true;
      },
      ownKeys: names,
      getOwnPropertyDescriptor: (_, name) => (names().includes(String(name)) ? { value: live.quietly(() => value(String(name))), enumerable: true, configurable: true, writable: true } : undefined),
    });
    const view_ = () => this.ids[view.key];
    const attached = {
      ...LIST_VIEW,
      get isCurrentItem() {
        live.read(`${item.key}\n#current`);
        return item.current;
      },
      get view() { return view_(); },
      get section() { return view.sectionAt(item.index); },
      get previousSection() { return view.sectionAt(item.index - 1); },
      get nextSection() { return view.sectionAt(item.index + 1); },
    };
    const own = (name: string): boolean => name === 'model' || (view.list && name === 'ListView') || names().includes(name);
    return new Proxy({}, {
      has: (_, name) => typeof name === 'string' && (item.ids.has(name) || name in root() || own(name) || name in outer()),
      get: (_, name) => {
        if (typeof name !== 'string') return undefined;
        const id = item.ids.get(name);
        if (id) return this.ids[id];
        if (name in root()) return root()[name];
        if (name === 'model') return model;
        if (name === 'ListView' && view.list) return attached;
        return own(name) ? value(name) : Reflect.get(outer(), name);
      },
      set: (_, name, v) => {
        const n = String(name);
        if (item.ids.has(n) || n === 'model') throw readOnly(n);
        if (n in root()) root()[n] = v;
        else if (own(n)) give(n, v);
        else Reflect.set(outer(), n, v);
        return true;
      },
    });
  }

  // --- Made, and complete
  private startIncomplete(key: string): void {
    const part = this.parts.get(key);
    const raw = this.raws.get(key);
    if (!raw || !part || (part.kind !== 'area' && part.kind !== 'combo' && !this.views.has(key))) return;
    this.live.incomplete.add(key);
    const view = this.views.get(key);
    if (view) return view.incomplete();
    if (part.kind !== 'combo') return;
    // (what the page made of its model is still to come)
    const first: [string, unknown][] = [['count', 0], ['currentText', ''], ['currentValue', undefined]];
    if (!part.indexed && !part.type.startsWith('muse:')) first.push(['currentIndex', -1]);
    for (const [name, v] of first) {
      if (!Object.hasOwn(raw, name)) {
        raw[name] = v;
        this.live.adopt(raw, key, { count: 'int', currentText: 'string' }, [name]);
      } else this.live.restore(`${key}\n${name}`, v);
    }
  }
  /** Component complete (QQmlParserStatus::componentComplete): a TextArea tells its text, a ComboBox takes its first
   *  item, a view makes its items */
  private complete(key: string): void {
    if (!this.live.incomplete.delete(key)) return;
    const raw = this.raws.get(key)!;
    const view = this.views.get(key);
    if (view) return view.complete();
    if ('textRole' in raw) {
      const n = listItems(this.live.valueOf(`${key}\nmodel`)).length;
      this.live.write(`${key}\ncount`, n);
      if (n && this.live.valueOf(`${key}\ncurrentIndex`) === -1 && !this.parts.get(key)!.indexed) this.live.write(`${key}\ncurrentIndex`, 0);
      else this.live.quietly(() => this.live.derive(key, raw));
    } else if (this.live.valueOf(`${key}\ntext`)) this.live.changed(`${key}\ntext`);
  }
  /** The items the page has, after a worker that had the window is gone */
  private adopt(parts: Record<string, WindowPart>): void {
    for (const [key, part] of Object.entries(parts)) {
      const view = part.item ? this.views.get(part.item[0]) : undefined;
      if (!part.item || !view || !(key in this.ids)) continue;
      let item = this.items.get(part.item[2]);
      if (!item) view.take((item = this.item(view, part.item[1], view.rows.length)));
      item.parts.push(key);
      if (part.id) item.ids.set(part.id, key);
    }
    for (const view of this.views.values()) view.taken();
  }

  // --- A run
  /** The next run of the window starts */
  next(run: PluginRun, host: PluginHost): void {
    Object.assign(this.host, host);
    this.journal.start(run.session ?? '', this.api.next());
    setQmlLanguage(run.lang, true);
    this.templates = run.templates ?? this.templates;
    // (a property that held an item that went reads null: its QObject is deleted)
    for (const [key, raw] of [['', this.rootProps] as const, ...this.raws]) {
      for (const name of Object.keys(raw)) {
        const held = this.live.valueOf(`${key}\n${name}`);
        if (typeof held === 'object' && held !== null && this.gone.has(held)) this.live.restore(`${key}\n${name}`, null);
      }
    }
    this.sync(run, false);
    this.live.begin(run.live, this.evaluate, true);
  }
  run(run: PluginRun, opening: boolean): Record<string, unknown> {
    this.window.files = { ...(run.files ?? {}) };
    this.window.writes = [];
    try {
      inQml(() => {
        const main = this.evaluate(`(function () {\n${this.live.text(run.accept ?? '')}\n})`) as () => void;
        this.live.started = true;
        this.live.start();
        if (opening) for (const key of [...this.parts.keys()].reverse()) this.complete(key);
        main();
      });
    } catch (error) {
      this.host.log.error('[plugin] failed call main function of script:', error);
    }
    // (the views lay out what changed on the next frame: QQuickItemView::updatePolish)
    inQml(() => [...this.views.values()].forEach((view) => view.layout()));
    return this.back(run);
  }
  private back(run: PluginRun): Record<string, unknown> {
    this.packer = new Packer((o) => this.api.handleOf(o) !== undefined || this.objects.has(o) || o === this.rootObject);
    const back: Record<string, unknown> = Object.fromEntries([...this.states].map(([id, state]) => [id, state()]));
    const root: Record<string, unknown> = {};
    for (const n of this.rootNames) this.packer.put(root, n, this.live.valueOf(`\n${n}`));
    Object.assign(back, { __root: root, __quit: this.api.quitted() });
    // (item L10q13: what the delegates of a JavaScript list changed, by "view's key\nindex")
    const rows: Record<string, unknown> = {};
    const views: Record<string, ViewBack> = {};
    for (const view of this.views.values()) {
      views[view.key] = [view.rows.map((item) => item?.uid ?? -1), isListModel(view.model) ? (models.get(view.model)?.path() ?? null) : null];
      for (const item of view.rows) if (item && Object.keys(item.over).length) this.packer.put(rows, `${view.key}\n${item.index}`, item.over, true);
    }
    if (run.parts) back.__views = views;
    if (Object.keys(rows).length) back.__rows = rows;
    if (this.window.writes.length) back.__writes = this.window.writes;
    if (run.live) back.__live = this.live.back();
    if (this.packer.refs.length) back.__refs = this.packer.refs;
    if (run.session) back.__replay = [this.journal.base, this.journal.log];
    return back;
  }
}

/** A list as a view's model keeps it: a copy (a QVariantList), and what is in it, but for elements and dates; one that
 *  holds itself is empty there */
const copied = (v: unknown, inside: unknown[] = []): unknown => {
  if (typeof v !== 'object' || v === null || models.has(v)) return v;
  const list = Array.isArray(v);
  if (!list && Object.getPrototypeOf(v) !== Object.prototype) return v;
  if (inside.includes(v)) return list ? [] : {};
  const path = [...inside, v];
  return list ? v.map((item) => copied(item, path)) : Object.fromEntries(Object.entries(v).map(([name, item]) => [name, copied(item, path)]));
};

/** A Repeater or a ListView */
class View {
  readonly list: boolean;
  /** Its items by their rows (a ListView's: null for one to be made when it lays them out) */
  rows: (Item | null)[] = [];
  /** A ListView's items by their rows when it last laid them out, which itemAtIndex gives (QQuickItemView: FxViewItem's
   *  index) */
  private laid: (Item | null)[] = [];
  next = 0;
  readonly key: string;
  readonly template: Template;
  private readonly session: Session;
  private readonly raw: Record<string, unknown>;
  private readonly part: WindowPart;
  private completed = false;
  private pending = false;
  private removed: Item[] = [];
  private currentItem: Item | null = null;
  /** The row the current item will have when the changes are laid out (null: as it is) */
  private to: number | null = null;
  /** A JavaScript list's items, as they were when it was given (QQmlListAccessor copies it) */
  private data: unknown[] = [];

  constructor(session: Session, key: string, raw: Record<string, unknown>, part: WindowPart, template: Template) {
    this.session = session;
    this.key = key;
    this.raw = raw;
    this.part = part;
    this.template = template;
    this.list = template.list;
    const { live } = session;
    live.own.set(`${key}\nmodel`, (v) => this.setModel(v));
    const at = (...args: unknown[]): unknown => {
      if (!args.length) throw new Error('Insufficient arguments');
      return this.objectOf((this.list ? this.laid : this.rows)[Math.trunc(Number(args[0])) || 0] ?? null);
    };
    const methods: Record<string, (...args: unknown[]) => unknown> = { [this.list ? 'itemAtIndex' : 'itemAt']: at };
    if (this.list) {
      live.own.set(`${key}\ncurrentIndex`, (v) => this.setCurrent(Number(v)));
      const step = (by: number) => () => {
        const to = this.index() + by;
        const n = this.count();
        if (to >= 0 && to < n) this.setCurrent(to);
        else if (n && this.raw.keyNavigationWraps === true) this.setCurrent(to < 0 ? n - 1 : 0);
      };
      const layout = () => this.layout();
      Object.assign(methods, { forceLayout: layout, positionViewAtIndex: layout, positionViewAtBeginning: layout, positionViewAtEnd: layout, incrementCurrentIndex: step(1), decrementCurrentIndex: step(-1) });
      const get = () => {
        live.read(`${key}\ncurrentItem`);
        return this.objectOf(this.currentItem);
      };
      Object.defineProperty(raw, 'currentItem', { get, enumerable: false, configurable: true });
    }
    for (const [name, value] of Object.entries(methods)) Object.defineProperty(raw, name, { value, enumerable: false, configurable: true });
  }
  get model(): unknown {
    return this.session.live.valueOf(`${this.key}\nmodel`);
  }
  private count(): number {
    const { model } = this;
    return isListModel(model) ? this.session.live.quietly(() => model.count) : this.data.length;
  }
  row(index: number): unknown {
    const { model } = this;
    return isListModel(model) ? (model as unknown as { get(i: number): unknown }).get(index) : this.data[index];
  }
  private objectOf(item: Item | null): unknown {
    return (item && this.session.ids[item.parts[0]]) ?? null;
  }
  /** The items a Repeater puts in its parent */
  shown(): unknown[] {
    return this.rows.flatMap((item) => (item ? [this.objectOf(item)] : []));
  }
  /** Item L10q10: a row's section (the page tells them) */
  sectionAt(index: number): string {
    const of = this.raw.__sections;
    return Array.isArray(of) ? String(of[index] ?? '') : '';
  }
  private index(): number {
    return Number(this.session.live.valueOf(`${this.key}\ncurrentIndex`));
  }
  private tell(name: string): void {
    this.session.live.tell(`${this.key}\n${name}`);
  }
  private put(name: string, v: unknown): void {
    this.session.live.put(`${this.key}\n${name}`, v);
  }
  private tellItem(item: Item, name: string): void {
    this.session.live.tell(`${item.key}\n#${name}`);
  }
  private makeCurrent(item: Item | null, current: boolean): void {
    if (!item) return;
    item.current = current;
    this.tellItem(item, 'current');
  }
  private signal(code: string | undefined, item: Item, index: number): void {
    this.session.handler(this.key, code, [index, this.objectOf(item)]);
  }
  private load(): void {
    const { model } = this;
    this.data = isListModel(model) ? [] : [...listItems(model)];
    this.put('count', this.count());
  }
  /** The item of the row \`index\`, made now if it is not yet */
  private at(index: number): Item | null {
    return index >= 0 && index < this.rows.length ? (this.rows[index] ??= this.session.make(this, index)) : null;
  }
  private add(index: number): void {
    this.rows[index] = this.session.make(this, index);
    this.signal(this.template.added, this.rows[index], index);
  }

  /** Not complete yet: no items, and a ListView with no current one */
  incomplete(): void {
    this.put('count', 0);
    if (this.list && !this.part.indexed) this.put('currentIndex', -1);
  }
  complete(): void {
    this.completed = true;
    this.load();
    const n = this.count();
    if (!this.list) {
      for (let i = 0; i < n; i++) this.add(i);
      return n ? this.tell('count') : undefined;
    }
    this.rows = Array.from({ length: n }, () => null);
    this.tell('count');
    this.at(0);
    const first = this.index();
    if (first < 0 && !this.part.indexed) this.setCurrent(0);
    else if ((this.currentItem = this.at(first))) {
      this.makeCurrent(this.currentItem, true);
      this.tell('currentItem');
    }
    this.tell('count');
    this.pending = n > 1;
    this.laid = [...this.rows];
  }
  /** An item the page has, after a worker that had the window is gone; then all of them */
  take(item: Item): void {
    this.rows.push(item);
    this.next = Math.max(this.next, item.uid + 1);
    if (!this.list || item.index !== this.index()) return;
    item.current = true;
    this.currentItem = item;
  }
  taken(): void {
    this.completed = true;
    this.load();
    this.laid = [...this.rows];
  }
  /** Its items go with it */
  clear(): void {
    for (const item of [...this.rows, ...this.removed]) if (item) this.session.unmake(item);
    this.rows = this.laid = [];
    this.removed = [];
    this.currentItem = null;
  }

  private setModel(given: unknown): void {
    const v = isListModel(given) ? given : typeof given === 'number' ? Math.round(given) : copied(given);
    const { model } = this;
    const { live } = this.session;
    // (a binding's model, which the page already had)
    if (!this.completed && v === model) {
      this.tell('model');
      return this.tell('count');
    }
    if (v === model || (!isListModel(v) && !isListModel(model) && live.quietly(() => packedText(v) === packedText(model)))) return;
    if (!this.completed) {
      this.put('model', v);
      this.tell('model');
      return this.tell('count');
    }
    if (!this.list) {
      for (let i = this.rows.length - 1; i >= 0; i--) {
        const item = this.rows[i];
        if (!item) continue;
        this.signal(this.template.removed, item, i);
        this.session.unmake(item);
      }
      this.rows = [];
      this.put('model', v);
      this.load();
      for (let i = 0; i < this.count(); i++) this.add(i);
      this.tell('model');
      return this.tell('count');
    }
    const had = this.currentItem;
    this.currentItem = null;
    if (had) this.tell('currentItem');
    this.clear();
    this.pending = false;
    this.to = null;
    this.put('model', v);
    this.load();
    const n = this.count();
    this.rows = Array.from({ length: n }, () => null);
    for (let i = 0; i < n; i++) this.at(i);
    this.laid = [...this.rows];
    this.tell('count');
    this.put('currentIndex', -2);
    this.setCurrent(n ? 0 : -1);
    this.tell('count');
    this.tell('model');
  }

  /** Its ListModel changed (QQmlDelegateModel's _q_itemsInserted, _q_itemsRemoved, _q_itemsMoved and _q_itemsChanged): the
   *  items it has know their new rows at once; a Repeater's are made and removed then, a ListView's when it lays them
   *  out */
  changed(change: Change): void {
    if (!this.completed) return;
    if (change.op === 'set') {
      const item = this.rows[change.at];
      if (item) for (const role of [...change.roles, 'modelData']) this.tellItem(item, role);
      return;
    }
    this.put('count', this.count());
    const before = [...this.rows];
    let removed: (Item | null)[] = [];
    if (change.op === 'move') this.rows.splice(change.to, 0, ...this.rows.splice(change.from, change.n));
    else if (change.op === 'remove') removed = this.rows.splice(change.at, change.n);
    else this.rows.splice(change.at, 0, ...Array.from({ length: change.n }, () => null));
    for (const item of removed) if (item) item.index = -1;
    for (const item of removed) if (item) this.tellItem(item, 'index');
    for (const item of before) {
      const at = item ? this.rows.indexOf(item) : -1;
      if (!item || at < 0 || at === item.index) continue;
      item.index = at;
      this.tellItem(item, 'index');
    }
    if (this.list) {
      this.removed.push(...removed.filter((item): item is Item => !!item));
      this.moveCurrent(change);
      this.pending = true;
      return;
    }
    if (change.op === 'remove') {
      removed.forEach((item) => {
        if (!item) return;
        this.signal(this.template.removed, item, change.at);
        this.session.unmake(item);
      });
    }
    if (change.op === 'insert') for (let i = change.at; i < change.at + change.n; i++) this.add(i);
    if (change.op !== 'move') this.tell('count');
  }
  private moveCurrent(change: Exclude<Change, { op: 'set' }>): void {
    const now = this.to ?? this.index();
    if (now < 0) return;
    const at = this.currentItem ? this.rows.indexOf(this.currentItem) : -1;
    if (at >= 0) this.to = at;
    else if (change.op === 'insert') this.to = now >= change.at ? now + change.n : now;
    else if (change.op === 'remove') this.to = now >= change.at + change.n ? now - change.n : now >= change.at ? Math.min(change.at, this.count() - 1) : now;
  }
  /** Lays out what changed: the items whose rows went go, the new ones are made, and the current item is its row's */
  layout(): void {
    if (!this.pending) return;
    this.pending = false;
    const gone = this.removed;
    this.removed = [];
    const lost = !!this.currentItem && gone.includes(this.currentItem);
    for (const item of gone) {
      if (item === this.currentItem) this.makeCurrent(item, false);
      this.session.unmake(item);
    }
    if (lost) {
      this.currentItem = null;
      this.tell('currentItem');
    }
    for (let i = 0; i < this.rows.length; i++) this.at(i);
    this.laid = [...this.rows];
    const { to } = this;
    this.to = null;
    if (this.index() < 0 && !this.part.indexed && this.rows.length) this.setCurrent(0);
    else {
      if (to !== null && to !== this.index()) {
        this.put('currentIndex', to);
        this.tell('currentIndex');
      }
      if (!this.currentItem && (this.currentItem = this.at(this.index()))) {
        this.makeCurrent(this.currentItem, true);
        this.tell('currentItem');
      }
    }
    this.tell('count');
  }
  /** Its current item is another row's (QQuickItemViewPrivate::updateCurrent) */
  private setCurrent(index: number): void {
    if (this.completed) this.layout();
    if (index === this.index()) return;
    const had = this.currentItem;
    this.makeCurrent(had, false);
    this.put('currentIndex', index);
    this.currentItem = this.completed ? this.at(index) : null;
    this.makeCurrent(this.currentItem, true);
    this.tell('currentIndex');
    if (this.currentItem !== had) this.tell('currentItem');
  }
}

const sessions = new Map<string, Session>();
/** Runs a window's code; a window not known here (it opens, or this worker is a new one) is made from what the page has */
export function runWindow(run: PluginRun, host: PluginHost, done: (ids: Record<string, unknown>) => void): number {
  const opening = run.live?.opening === true && !!run.parts;
  let session = run.session && !opening ? sessions.get(run.session) : undefined;
  if (session) session.next(run, host);
  else {
    session = new Session(run, host, opening);
    if (!session.loaded) return 0;
    if (run.session) sessions.set(run.session, session);
  }
  done(session.run(run, opening));
  return 1;
}
/** A window closed: nothing of it is kept */
export const forgetWindow = (window: string): boolean => sessions.delete(window);
/** The engine stopped: what the windows held of it is gone */
export const forgetWindows = (): void => sessions.clear();
/** How many windows are kept (for the tests) */
export const windowsKept = (): number => sessions.size;
