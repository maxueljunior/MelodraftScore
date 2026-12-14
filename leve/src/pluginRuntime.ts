// Items L10q and L10q2: the plugins' runtime, in the engine's worker. The desktop runs a plugin's script in a QJSEngine
// (ScriptEngine, src/framework/extensions/internal/scriptengine.cpp; a QML plugin in a QQmlEngine) whose global object
// has the plugin API of version 1 (ExtApiV1 and EngravingApiV1::setup: `api`, `curScore`, `cmd`, `newElement`,
// `removeElement`, `fraction`, the enums `Element`, `Accidental`, `NoteType`...), with the score's elements wrapped as
// QObjects (src/engraving/api/v1). Here the script runs in this worker and each wrapper (an element, the score, a part,
// a staff, a cursor) is a proxy of a handle that the engine answers about (leve_action_plugin,
// tools/leve/engine/leveplugins.cpp), synchronously, while the engine's action "plugin-run" waits for the script
// (Module.leveRunPlugin). A fraction (apiv1::Fraction) is a value here, with the same arithmetic as the engine's. A QML
// plugin without a window (Note Names) is read as a script: its properties, its functions and its onRun (qmlScript).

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

/**
 * A QML plugin (MuseScore { ... }) as a script: the root object's own properties ("property var x: value") as
 * variables, its functions as they are, its onRun as the function `func`, and its Component.onCompleted called first.
 * Its other properties (title, version...) and its child objects (a window's controls) are left out: a plugin with a
 * window gets them from the page (item L10q3: PluginRun.ids). Null when the text has no MuseScore object.
 */
export function qmlScript(qml: string, func: string): string | null {
  // (the root object: a line that starts with it, not a comment that names it)
  const root = /^[ \t]*MuseScore\s*\{/m.exec(qml);
  if (!root) return null;
  const body = qml.slice(root.index + root[0].length);
  // Walks the text as JavaScript: strings, comments, regular expressions and template texts are not brackets
  let i = 0;
  let last = '{';
  const skipString = (quote: string) => {
    for (i++; i < body.length && body[i] !== quote; i++) if (body[i] === '\\') i++;
  };
  const skipRegex = () => {
    let inClass = false;
    for (i++; i < body.length; i++) {
      const c = body[i];
      if (c === '\\') i++;
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      else if (c === '\n') return;
    }
  };
  /** Moves i past the end of a value or a block starting at i, at depth 0: the matching "}" of a block, or the end of
   *  the line (or of a bracketed expression that goes on); with `closing`, past the bracket that closes the one at i */
  const skipValue = (closing = false): void => {
    let depth = 0;
    for (; i < body.length; i++) {
      const c = body[i];
      if (c === '"' || c === "'" || c === '`') {
        skipString(c);
        last = 'a';
        continue;
      }
      if (c === '/' && body[i + 1] === '/') {
        while (i < body.length && body[i] !== '\n') i++;
        i--;
        continue;
      }
      if (c === '/' && body[i + 1] === '*') {
        i = body.indexOf('*/', i + 2) + 1 || body.length;
        continue;
      }
      if (c === '/' && /[(,=:[!&|?{};+\-*%<>~^]/.test(last)) {
        skipRegex();
        last = 'a';
        continue;
      }
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        depth--;
        if (depth === 0 && (c === '}' || closing)) {
          last = c;
          i++;
          return;
        }
        if (depth < 0) return;
      } else if ((c === '\n' || c === ';') && depth === 0) {
        i++;
        return;
      }
      if (!/\s/.test(c)) last = c;
    }
  };
  const out: string[] = [];
  let completed = '';
  while (i < body.length) {
    const rest = body.slice(i);
    const space = /^(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
    if (space) {
      i += space[0].length;
      continue;
    }
    if (rest[0] === '}') break;
    const property = /^(?:readonly\s+)?property\s+[\w.<>]+\s+(\w+)\s*(:)?/.exec(rest);
    const fn = /^function\s+\w+\s*\(/.exec(rest);
    const handler = /^(onRun|Component\.onCompleted)\s*:\s*/.exec(rest);
    const start = i;
    if (property) {
      i += property[0].length;
      const at = i;
      if (property[2]) skipValue();
      const value = body.slice(at, i).trim().replace(/;$/, '');
      out.push(`var ${property[1]}${value ? ` = ${value}` : ''};`);
    } else if (fn) {
      // its parameters, then its body
      i += fn[0].length - 1;
      skipValue(true);
      while (i < body.length && body[i] !== '{') i++;
      skipValue(true);
      out.push(body.slice(start, i));
    } else if (handler) {
      i += handler[0].length;
      const at = i;
      skipValue();
      let code = body.slice(at, i).trim();
      if (!code.startsWith('{')) code = `{ ${code} }`;
      if (handler[1] === 'onRun') out.push(`function ${func}() ${code}`);
      else completed = `(function () ${code})();`;
    } else {
      // Another property (title: "…", id: x), a signal, or a child object (Type { … }): left out
      const child = /^[\w.]+\s*\{/.exec(rest);
      if (child) i += child[0].length - 1;
      skipValue();
      if (i === start) i++;
    }
  }
  return `${out.join('\n')}\n${completed}`;
}

type Ask = (request: string) => string | null;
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
  // PluginAPI::quit: the plugin's window closes (a macro has none)
  const quit = () => {};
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
  const ids: Record<string, unknown> = run.accept ? { ...(run.ids ?? {}), errorDialog: messageBox(run.ids?.errorDialog) } : {};

  const globals: Record<string, unknown> = {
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
    division: DIVISION,
    mscoreVersion: 40706,
    mscoreMajorVersion: 4,
    mscoreMinorVersion: 7,
    mscoreUpdateVersion: 6,
  };

  // (the function's name comes from the plugin's manifest: a name, nothing else)
  if (!/^[A-Za-z_$][\w$]*$/.test(run.func)) return 0;
  // (a window's button: the QML's own functions and properties, then its onClicked as the function called)
  const read = run.qml ? qmlScript(run.source, run.accept === undefined ? run.func : '__leveOnRun') : run.source;
  const source = read !== null && run.accept !== undefined ? `${read}\nfunction ${run.func}() {\n${run.accept}\n}` : read;
  if (source === null) {
    log.error('[plugin] not a plugin: no MuseScore object');
    return 0;
  }
  const names = Object.keys(globals).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  let main: () => unknown;
  try {
    // ScriptEngine::evaluate, then call(func): the script's own declarations, and its function called by name
    main = new Function(...names, `${source}\n;return typeof ${run.func} === 'function' ? ${run.func} : null;`)(
      ...names.map((n) => globals[n]),
    ) as () => unknown;
  } catch (error) {
    log.error('[plugin] failed evaluate js script:', error);
    return 0;
  }
  if (typeof main !== 'function') {
    log.error(`[plugin] no function ${run.func}`);
    return 0;
  }
  try {
    main();
  } catch (error) {
    log.error('[plugin] failed call main function of script:', error);
  }
  return 1;
}
