// Items L10q8 to L10q20: the objects of a user's plugin's window as its script sees them, in the engine's worker (loaded
// with pluginSession.ts, when such a window runs its code): a Canvas's 2D context, a ListModel, and the methods of the
// controls (a FileIO's read, a FileDialog's open, a ComboBox's find…).
import { CANVAS_DEFAULTS, decodePixels, encodePixels, replay, type PixelData, type Pixels } from './qmlCanvas';
import { localIso, type PluginWrite } from './pluginRuntime';
import { isoDate, listItems, packValues, QmlDate, QmlUrl, unpackValues } from './qmlValues';

/** Item L10q12: Canvas.toDataURL's writers (qmlImageWriters.ts), loaded by the worker before a run whose plugin calls
 *  toDataURL (engine.worker.ts), so that the first screen does not download them */
let imageWriters: { imageDataUrl: (image: PixelData | null, mime: unknown) => string } | null = null;
export const setImageWriters = (writers: typeof imageWriters): void => {
  imageWriters = writers;
};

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
  /** Its properties when the run started (what the page drew them with) */
  start: () => Record<string, unknown>,
  control: Record<string, unknown>,
  keyOf: (value: unknown) => string | undefined,
  byKey: (key: string) => Record<string, unknown> | undefined,
): object {
  const DEFAULTS = CANVAS_DEFAULTS;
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
    const set = Object.entries(start()).filter(([name]) => name in DEFAULTS).map(([name, v]) => ['=', name, v]);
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

/** Item L10q20: what changed in a ListModel, for the views that show it: items put in, taken out or moved, or the roles of
 *  an item that have other values */
export type Change =
  | { op: 'insert' | 'remove'; at: number; n: number }
  | { op: 'move'; from: number; to: number; n: number }
  | { op: 'set'; at: number; roles: string[] };
/** Item L10q19: what a ListModel tells the window's bindings: that one read it ("*" its count, "@" its items), and what the
 *  script changed */
interface Told {
  read: (what: '*' | '@') => void;
  changed: (model: object, change: Change) => void;
}
/** What the window knows of a ListModel besides what its script sees: its roles, and where it is (its path: a ListModel's
 *  id, then for one in a role of an item, the item's index and the role…) */
export const models = new WeakMap<object, { roles: () => string[]; path: () => unknown[] | null }>();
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
  id = '',
): { model: object; items: () => Record<string, unknown>[]; roles: () => unknown[] } {
  const layout = layoutOf(startRoles);
  const model = modelOf(unpackValues(start), warn, dynamicRoles, layout, false, told, () => [id]);
  return { model, items: () => packValues(model) as Record<string, unknown>[], roles: () => rolesOf(layout) };
}

/** A ListModel, or the one in an item's role that is a list (item L10q13: made from an array, `loose`, where an item that
 *  is not an object is an empty item, as ListModel::resolveSubModel appends it) */
function modelOf(start: unknown, warn: (text: string) => void, dynamicRoles: boolean, layout: Layout, loose: boolean, told: Told, path: () => unknown[] | null): object {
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
  const sub = (name: string, array: unknown[], item: Record<string, unknown>): object => {
    let inner = dynamicRoles ? newLayout() : layout.subs.get(name);
    if (!inner) layout.subs.set(name, (inner = newLayout()));
    return modelOf(array, warn, dynamicRoles, inner, true, told, () => {
      const up = path();
      const at = items.indexOf(item);
      return up && at >= 0 ? [...up, at, name] : null;
    });
  };
  /** A value as the item keeps it: an address as QML reads it back (a url, not a JavaScript URL) */
  const kept = (v: unknown): unknown => (typeof URL === 'function' && v instanceof URL ? new QmlUrl(v.href) : v);
  /** With dynamicRoles, a value as the item keeps it: an array is a ListModel */
  const loosely = (name: string, v: unknown, item: Record<string, unknown>): unknown => (Array.isArray(v) ? sub(name, v, item) : kept(v));
  /** An object's values set on an item (ListModel::set): `inserted`, an item just made (append, insert) */
  const assign = (item: Record<string, unknown>, value: Record<string, unknown>, inserted: boolean): void => {
    for (const [name, v] of Object.entries(value)) {
      if (dynamicRoles) {
        item[name] = loosely(name, v, item);
        continue;
      }
      const type = typeOf(v);
      if (type === null) {
        if (inserted) warn(`${name} is ${v === null ? 'null' : 'undefined'}. Adding an object with a ${v === null ? 'null' : 'undefined'} member does not create a role for it.`);
        else if (roles.has(name)) delete item[name];
        continue;
      }
      if (roleOf(name, type) === type) item[name] = type === 'List' ? sub(name, v as unknown[], item) : kept(v);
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
      item[name] = loosely(name, v, item);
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
  /** Runs `f`, which changes an item, and tells the roles that have other values */
  const changing = (item: Record<string, unknown>, f: () => void): void => {
    const before = { ...read(item) };
    f();
    const after = read(item);
    const same = (a: unknown, b: unknown) => Object.is(a, b) || (a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime()));
    const changed = Object.keys({ ...before, ...after }).filter((name) => !same(before[name], after[name]));
    const at = items.indexOf(item);
    if (changed.length && at >= 0) told.changed(model, { op: 'set', at, roles: changed });
  };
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
          if (typeof name === 'string') changing(target, () => (target[name] = loosely(name, value, target)));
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
          changing(target, () => {
            if (value === null || value === undefined) delete target[name as string];
            else if (type === 'List' && role !== 'List') warn(`Can't assign to existing role '${String(name)}' of different type [${role} -> List]`);
            else if (type === role) target[name as string] = type === 'List' ? sub(name as string, value as unknown[], target) : kept(value);
          });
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
  const own = {
    get count() {
      told.read('*');
      return items.length;
    },
    get(index: unknown) {
      told.read('@');
      const i = int(index);
      return i >= 0 && i < items.length ? view(items[i]) : undefined;
    },
    set(index: unknown, value: unknown) {
      const i = int(index);
      if (!isItem(value)) return warn('set: value is not an object');
      if (i > items.length || i < 0) return warn(`set: index ${i} out of range`);
      if (i < items.length) return changing(items[i], () => assign(items[i], value, false));
      items.push(added('set', value)![0]);
      told.changed(model, { op: 'insert', at: i, n: 1 });
    },
    setProperty(index: unknown, property: unknown, value: unknown) {
      const i = int(index);
      if (i >= items.length || i < 0) return warn(`set: index ${i} out of range`);
      changing(items[i], () => setOne(items[i], String(property), value));
    },
    append(value: unknown) {
      const more = added('append', value);
      if (!more) return;
      const at = items.length;
      items.push(...more);
      if (more.length) told.changed(model, { op: 'insert', at, n: more.length });
    },
    insert(index: unknown, value: unknown) {
      const i = int(index);
      if (i < 0 || i > items.length) return warn(`insert: index ${i} out of range`);
      const more = added('insert', value);
      if (!more) return;
      items.splice(i, 0, ...more);
      if (more.length) told.changed(model, { op: 'insert', at: i, n: more.length });
    },
    remove(index: unknown, count: unknown = 1) {
      const i = int(index);
      const n = int(count);
      if (i < 0 || n <= 0 || i + n > items.length) return warn(`remove: indices [${i} - ${i + n}] out of range [0 - ${items.length}]`);
      items.splice(i, n);
      told.changed(model, { op: 'remove', at: i, n });
    },
    move(from: unknown, to: unknown, count: unknown) {
      const [f, t, n] = [int(from), int(to), int(count)];
      if (n === 0 || f === t) return;
      if (n < 0 || f < 0 || f + n > items.length || t < 0 || t + n > items.length) return warn('move: out of range');
      items.splice(t, 0, ...items.splice(f, n));
      told.changed(model, { op: 'move', from: f, to: t, n });
    },
    clear() {
      const n = items.length;
      items.length = 0;
      if (n) told.changed(model, { op: 'remove', at: 0, n });
    },
    sync: () => warn('List sync() can only be called from a WorkerScript'),
    toJSON: () => {
      told.read('@');
      return items.map(read);
    },
  };
  Object.defineProperty(own, 'toJSON', { enumerable: false });
  // (item L10q20: a property it has not, or its count, is not to be set)
  const model: object = new Proxy(own, {
    set: (_, name) => {
      if (name === 'dynamicRoles') return true;
      throw name === 'count' ? new TypeError('Cannot assign to read-only property "count"') : new Error(`Cannot assign to non-existent property "${String(name)}"`);
    },
  });
  models.set(model, { roles: () => (dynamicRoles ? [...new Set(items.flatMap((item) => Object.keys(item)))] : [...roles.keys()]), path });
  return model;
}

/** Item L10q8: the methods a script calls on a control of a user's plugin's window (QtQuick.Controls' and
 *  Muse.UiComponents'), not given back to the page: focus does nothing here; a list's find, textAt and indexOfValue
 *  read its model as the page gave it. */
export function controlMethods(control: Record<string, unknown>, window: { ids: Record<string, unknown>; files: Record<string, string>; writes: PluginWrite[] }): void {
  // Item L10q11: a ListView's headerItem, footerItem and highlightItem (`__header`, `__footer`, `__highlight`: their
  // controls' keys)
  for (const [name, at] of [['headerItem', '__header'], ['footerItem', '__footer'], ['highlightItem', '__highlight']] as const) {
    if (control.highlightFollowsCurrentItem !== undefined) Object.defineProperty(control, name, { get: () => window.ids[String(control[at])] ?? null, enumerable: false, configurable: true });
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
  // Item L10q9: a Canvas's context and repaint, a FileDialog's open() (the page shows the browser's file dialog after the
  // script) and a FileIO's file
  if (control.canvas === true) {
    const paint = (Array.isArray(control.__paint) ? control.__paint : (control.__paint = [])) as unknown[][];
    const kept = (typeof control.__ctx === 'object' && control.__ctx !== null ? control.__ctx : (control.__ctx = {})) as Record<string, unknown>;
    let context: object | null = null;
    const keyOf = (value: unknown): string | undefined => Object.keys(window.ids).find((key) => window.ids[key] === value);
    methods.getContext = (type) => (String(type).toLowerCase() === '2d' ? (context ??= canvasContext(paint, kept, () => (control.__start ?? {}) as Record<string, unknown>, control, keyOf, (key) => window.ids[key] as Record<string, unknown> | undefined)) : null);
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
