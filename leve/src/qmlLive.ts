// Item L10q19: the bindings of a user's plugin's window while its script runs, in the engine's worker, as QML has them
// (qtdeclarative 6.10.2: QQmlNotifier::emitNotify, QQmlPropertyCapture, QQmlBinding::update,
// QQmlVMEMetaObject::writeVarProperty and QObjectWrapper::setProperty). Each property of the window's controls and of the
// root object has an id, "control\nproperty" (the root object's control is ""). A binding remembers the properties it
// read, in the order it first read each; a property set to another value runs its on…Changed handlers, then the
// bindings that read it, at once. What changes inside a value (list.push) tells nobody. An assignment undoes the
// property's binding; Qt.binding makes another. Between runs the page keeps what each binding read (qmlWindow.ts).
// Item L10q20: the window's session (pluginSession.ts) keeps the properties and the functions Qt.binding was given; a
// view's model and a ListView's current item have their own way to be set (`own`).
import { asKept, isListModel, itemText, itemValue, listItems, liveDate, packedText } from './qmlValues';

/** What a binding read: each property's id, and when it first read it (the order the bindings of one property run in) */
export type Deps = [id: string, order: number][];

/** What the page sends with a run */
export interface LiveRun {
  /** The window opens: its controls are not complete until their bindings are evaluated */
  opening?: true;
  /** The last order given */
  order: number;
  /** The bindings, in the order QML evaluates them: the id of the property, its text, where it is evaluated (a place in
   *  `scopes`, -1 for the root object's), what it read (null: to be evaluated when the run starts), and how:
   *  "hold" evaluates it without setting the property (Settings gave it), "quiet" sets it without telling, when the
   *  worker no longer has the value (then what it read, for when it has) */
  bindings: [id: string, expr: string, scope: number, deps: Deps | null, how?: 'hold' | 'quiet', read?: Deps][];
  /** The on…Changed handlers: the property's id, a function's text, where it runs */
  handlers: [id: string, code: string, scope: number][];
  /** The `with` statements around a binding or a handler, as "with (a) { with (b) { ", and how many */
  scopes: [text: string, depth: number][];
  /** The properties the user (or the window) changed since the last run, whose handlers and bindings run first */
  acts: string[];
  /** The radio buttons' groups, by control */
  groups: Record<string, string>;
}
/** What goes back to the page */
export interface LiveBack {
  order: number;
  /** The properties set, and the ones whose binding an assignment undid */
  set: string[];
  unbound: string[];
  /** The bindings evaluated, with what they read now; and the ones Qt.binding made, with their text */
  bound: Record<string, Deps>;
  made: Record<string, string>;
  /** Every property that told the ones that read it */
  told: string[];
}

/** The `with` statements a text runs in, and how many */
export type Scope = readonly [text: string, depth: number];
interface Guard {
  id: string;
  order: number;
  /** In a notification still to be given (a binding evaluated again meanwhile needs it no longer) */
  pending: boolean;
  live: boolean;
  run: () => void;
}
interface Bound {
  id: string;
  expr: string;
  scope: Scope | null;
  value: (() => unknown) | null;
  guards: Guard[];
  updating: boolean;
  how?: 'hold' | 'quiet';
}
interface Prop {
  get: () => unknown;
  put: (v: unknown) => void;
  type: string;
  /** The control's other properties, for a number kept between its from and to */
  of: Record<string, unknown>;
}

/** What Qt.binding gives: a property set to it is bound to the function */
export class QmlBindingFunction {
  readonly fn: () => unknown;
  constructor(fn: () => unknown) {
    this.fn = fn;
  }
}

const DATE_SETTER = 'set(?:UTC)?(?:FullYear|Month|Date|Hours|Minutes|Seconds|Milliseconds)|setTime|setYear';
/** A name's type, asked of one that does not exist, is "undefined" (`typeof x`), where reading it is an error */
const TYPEOF = /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<![\w$.])typeof\s+(?!__leve)([A-Za-z_$][\w$]*)(?!\s*[\w$.([])/g;
export const softTypeof = (code: string): string => code.replace(TYPEOF, (all, _text, name?: string) => (name ? `typeof (__leveSoft("${name}"), ${name})` : all));
/** A date read from a `property date` and changed in the same statement (day.setFullYear(1999)) is written back to the
 *  property, and only then (QV4's ReferenceObject): those calls, in a script's text, through the date's __live */
export const writeBackDates = (code: string, names: string[]): string =>
  names.length ? code.replace(new RegExp(String.raw`(?<![\w$])((?:${names.join('|')})\s*\.\s*)(${DATE_SETTER})(\s*\()`, 'g'), '$1__live("$2")$3') : code;

export class Live {
  readonly set = new Set<string>();
  readonly unbound = new Set<string>();
  readonly told = new Set<string>();
  private readonly evaluated = new Set<string>();
  private readonly made = new Map<string, string>();
  /** Item L10q20: the functions Qt.binding was given, kept between the runs, with their text */
  private readonly given = new Map<string, { expr: string; fn: () => unknown }>();
  /** The properties set in a way of their own */
  readonly own = new Map<string, (v: unknown) => void>();
  /** The controls not complete yet (the window, or their delegate, is being made) */
  readonly incomplete = new Set<string>();
  /** The script's values are set: from here on a property set tells, and a value its type does not take is an error */
  started = false;
  private readonly props = new Map<string, Prop>();
  private readonly guards = new Map<string, Guard[]>();
  private readonly handlers = new Map<string, Guard[]>();
  private readonly bindings = new Map<string, Bound>();
  /** The bindings still to be evaluated: a property read before its binding was evaluates it first */
  private readonly waiting = new Map<string, Bound>();
  private reading: { old: Guard[]; now: Guard[]; ids: Set<string> } | null = null;
  private order = 0;
  private depth = 0;
  private acts: string[] = [];
  private groups: Record<string, string> = {};
  private evaluate: (code: string) => unknown = () => undefined;
  readonly dates: string[];
  private readonly warn: (...args: unknown[]) => void;

  constructor(warn: (...args: unknown[]) => void, dates: string[]) {
    this.warn = warn;
    this.dates = dates;
  }

  /** The object's properties followed from here on, as accessors (the names with "__" are the window's own) */
  adopt(o: Record<string, unknown>, key: string, types: Record<string, string>, names = Object.keys(o)): void {
    for (const name of names) {
      const own = Object.getOwnPropertyDescriptor(o, name);
      if (name.startsWith('__') || typeof own?.value === 'function') continue;
      let value = own?.value as unknown;
      const id = `${key}\n${name}`;
      const type = types[name] ?? 'var';
      const prop: Prop = {
        get: own?.get ? () => own.get!.call(o) as unknown : () => value,
        put: own?.get ? (v) => own.set?.call(o, v) : (v) => void (value = v),
        type,
        of: o,
      };
      this.props.set(id, prop);
      Object.defineProperty(o, name, {
        get: () => {
          this.read(id);
          const v = prop.get();
          return type === 'date' && v instanceof Date ? liveDate(v, (changed) => this.write(id, changed)) : v;
        },
        // (item L10q20: a control that is gone keeps what it is given until its script forgets it)
        set: (v: unknown) => (this.props.get(id) === prop ? this.assign(id, v) : prop.put(this.quietly(() => asKept(type, v, o)))),
        enumerable: true,
        configurable: true,
      });
    }
  }
  /** A TextArea's methods that change its text or its selection, which tell its properties */
  area(o: Record<string, unknown>, key: string): void {
    const names = ['text', 'length', 'cursorPosition', 'selectionStart', 'selectionEnd', 'selectedText'].map((name) => `${key}\n${name}`);
    for (const method of ['select', 'selectAll', 'deselect', 'insert', 'remove']) {
      const f = o[method] as (...args: unknown[]) => unknown;
      o[method] = (...args: unknown[]) => {
        const before = names.map((id) => this.valueOf(id));
        const given = this.quietly(() => f(...args));
        if (before[0] !== this.valueOf(names[0])) this.set.add(names[0]);
        names.forEach((id, i) => before[i] !== this.valueOf(id) && this.tell(id));
        return given;
      };
    }
  }
  /** A property's value as it is kept, read by nobody */
  valueOf(id: string): unknown {
    return this.props.get(id)?.get();
  }
  /** A property's value from the run before, as it was kept */
  restore(id: string, v: unknown): void {
    this.props.get(id)?.put(v);
  }

  /** A run starts: the window's bindings and handlers as the page has them. `evaluate` gives a text's value in the
   *  script's scope; `kept`: the values are the worker's own, from the run before */
  begin(run: LiveRun | undefined, evaluate: (code: string) => unknown, kept: boolean): void {
    this.evaluate = evaluate;
    for (const of of [this.set, this.unbound, this.told, this.evaluated, this.made, this.guards, this.handlers, this.bindings, this.waiting, this.incomplete]) of.clear();
    this.depth = 0;
    this.reading = this.evaluating = null;
    this.acts = [];
    this.groups = {};
    if (!run) return;
    this.order = run.order;
    this.groups = run.groups;
    const scope = (at: number): Scope | null => (at < 0 ? null : run.scopes[at]);
    for (const [id, code, at] of run.handlers) this.handle(id, code, scope(at));
    for (const [id, expr, at, deps, how, read] of run.bindings) {
      if (kept && how === 'quiet') this.bind(id, expr, scope(at), read ?? []);
      else this.bind(id, expr, scope(at), deps, how);
    }
    for (const list of this.guards.values()) list.sort((a, b) => a.order - b.order);
    this.acts = run.acts;
  }
  /** An on…Changed handler (a function's text) of the property `id` */
  handle(id: string, code: string, scope: Scope | null): void {
    let fn: (() => void) | null = null;
    const guard = { id, order: -1, pending: false, live: true, run: () => (fn ??= this.compile(code, scope) as () => void)() };
    this.handlers.set(id, [...(this.handlers.get(id) ?? []), guard]);
  }
  /** A binding of the property `id`: with no `deps`, to be evaluated (a property read before its binding was evaluates
   *  it first) */
  bind(id: string, expr: string, scope: Scope | null, deps: Deps | null, how?: 'hold' | 'quiet'): void {
    const given = this.given.get(id);
    const b: Bound = { id, expr, scope, value: given?.expr === expr ? given.fn : null, guards: [], updating: false, how };
    this.bindings.set(id, b);
    if (!deps) this.waiting.set(id, b);
    else b.guards = deps.map(([dep, order]) => this.guard(dep, order, b));
  }
  /** Evaluates the bindings still to be evaluated, in their order */
  settle(): void {
    for (const b of [...this.waiting.values()]) if (this.waiting.has(b.id)) this.update(b);
  }
  group(key: string, group: string): void {
    this.groups[key] = group;
  }
  /** A control that is gone: nothing of it is followed any more */
  forget(key: string, names: string[]): void {
    for (const name of names) {
      const id = `${key}\n${name}`;
      this.bindings.get(id)?.guards.forEach((g) => this.drop(g));
      this.handlers.get(id)?.forEach((g) => (g.pending = false));
      for (const of of [this.props, this.bindings, this.waiting, this.handlers, this.own, this.given, this.made, this.evaluated, this.set]) of.delete(id);
    }
    delete this.groups[key];
  }
  /** Starts the run: the bindings still to be evaluated, then what the user changed */
  start(): void {
    this.settle();
    for (const id of this.acts) {
      const given = this.user.get(id);
      if (given) given();
      else this.changed(id);
    }
    this.user.clear();
  }
  /** What the user set of the properties with a way of their own: given when the run starts */
  readonly user = new Map<string, () => void>();
  back(): LiveBack {
    const bound: Record<string, Deps> = {};
    for (const id of this.evaluated) {
      const b = this.bindings.get(id);
      if (b) bound[id] = b.guards.map((g) => [g.id, g.order]);
    }
    return { order: this.order, set: [...this.set], unbound: [...this.unbound], bound, made: Object.fromEntries(this.made), told: [...this.told] };
  }

  /** A property read: its binding first, when it is still to be evaluated; then the binding being evaluated reads it */
  read(id: string): void {
    const first = this.waiting.get(id);
    if (first) this.update(first);
    const r = this.reading;
    if (!r || r.ids.has(id)) return;
    r.ids.add(id);
    while (r.old.length && r.old[0].id !== id) this.drop(r.old.shift()!);
    const kept = r.old.shift();
    if (kept) kept.pending = false;
    r.now.push(kept ?? this.guard(id, ++this.order, this.evaluating!));
  }
  /** Runs `f` with nothing it reads followed */
  quietly<T>(f: () => T): T {
    const { reading } = this;
    this.reading = null;
    try {
      return f();
    } finally {
      this.reading = reading;
    }
  }
  /** Tells the ones that read a property that it changed: its handlers, then its bindings, in the order they read it */
  tell(id: string): void {
    this.told.add(id);
    const list = [...(this.handlers.get(id) ?? []), ...(this.guards.get(id) ?? [])];
    const mine = list.map((g) => !g.pending && (g.pending = true));
    if (this.depth > 64) {
      list.forEach((g, i) => mine[i] && (g.pending = false));
      return;
    }
    this.depth++;
    list.forEach((g, i) => {
      if (!g.pending) return;
      try {
        this.quietly(g.run);
      } catch (error) {
        this.warn(error);
      }
      if (mine[i]) g.pending = false;
    });
    this.depth--;
  }
  /** A property set by the script: its binding undone (or made, by Qt.binding), then the value */
  assign(id: string, v: unknown): void {
    if (!this.started) {
      // (the values the QML declares, where one its type does not take is left out)
      const p = this.props.get(id)!;
      try {
        p.put(asKept(p.type, v, p.of));
      } catch {
        // (as it was)
      }
      return;
    }
    this.unbind(id);
    if (v instanceof QmlBindingFunction) {
      const b: Bound = { id, expr: `(${v.fn.toString()})()`, scope: null, value: v.fn, guards: [], updating: false };
      this.bindings.set(id, b);
      this.made.set(id, b.expr);
      this.given.set(id, { expr: b.expr, fn: v.fn });
      this.update(b);
      return;
    }
    this.write(id, v);
  }

  private unbind(id: string): void {
    const b = this.bindings.get(id);
    b?.guards.forEach((g) => this.drop(g));
    this.bindings.delete(id);
    this.waiting.delete(id);
    this.made.delete(id);
    this.given.delete(id);
    this.unbound.add(id);
  }
  write(id: string, given: unknown, quiet = false): void {
    const p = this.props.get(id);
    if (!p) return;
    const own = this.own.get(id);
    if (own) return own(this.quietly(() => asKept(p.type, given, p.of)));
    const now = p.get();
    if (p.type === 'var' && given === now) return;
    const v = this.quietly(() => asKept(p.type, given, p.of));
    if (v === now) return;
    if (p.type === 'date' && v instanceof Date && now instanceof Date && (v.getTime() === now.getTime() || (Number.isNaN(v.getTime()) && Number.isNaN(now.getTime())))) return;
    // (a ComboBox goes back to its first item when its model is another one: QQuickComboBox::setModel)
    const [key, name] = id.split('\n');
    const first = !this.incomplete.has(key) && name === 'model' && 'currentText' in p.of && !this.quietly(() => isListModel(v) || isListModel(now) ? false : packedText(v) === packedText(now));
    p.put(v);
    this.set.add(id);
    if (first) {
      this.write(`${key}\ncount`, listItems(v).length);
      this.write(`${key}\ncurrentIndex`, listItems(v).length ? 0 : -1);
    }
    if (!quiet && p.get() !== now) this.changed(id);
  }
  /** The property's value, set in its own way: kept, and told to the page, with nobody told here */
  put(id: string, v: unknown): void {
    this.props.get(id)?.put(v);
    this.set.add(id);
  }
  /** What follows a change: the other radio buttons of the group first (ButtonGroup), then who read it, then a
   *  ComboBox's texts (QQuickComboBoxPrivate::setCurrentIndex: after currentIndexChanged) and a list's count */
  changed(id: string): void {
    const p = this.props.get(id);
    const [key, name] = id.split('\n');
    const making = this.incomplete.has(key);
    // (item L10q20: a TextArea's text is told when it is complete: QQuickTextEdit::componentComplete)
    if (making && p && name === 'text' && 'selectedText' in p.of) return;
    if (name === 'checked' && p?.get() && this.groups[key]) {
      for (const [other, group] of Object.entries(this.groups)) if (other !== key && group === this.groups[key]) this.write(`${other}\nchecked`, false);
    }
    this.tell(id);
    // (item L10q20: a ComboBox tells its count when its model is another one, also before it is complete)
    if (making && p && name === 'model' && 'currentText' in p.of) this.tell(`${key}\ncount`);
    if (p && name === 'text' && 'selectedText' in p.of) this.tell(`${key}\nlength`);
    if (p && !making && (name === 'model' || name === 'currentIndex' || name === 'textRole' || name === 'valueRole')) this.quietly(() => this.derive(key, p.of));
  }
  derive(key: string, o: Record<string, unknown>): void {
    if (!('textRole' in o) || !('currentIndex' in o)) return;
    if ('count' in o) this.write(`${key}\ncount`, listItems(o.model).length);
    const item = listItems(o.model)[Number(o.currentIndex)];
    this.write(`${key}\ncurrentText`, item === undefined ? '' : itemText(item, o.textRole));
    this.write(`${key}\ncurrentValue`, item === undefined ? undefined : itemValue(item, o.valueRole));
  }

  private evaluating: Bound | null = null;
  private guard(id: string, order: number, b: Bound): Guard {
    const g: Guard = { id, order, pending: false, live: true, run: () => this.update(b) };
    const list = this.guards.get(id);
    if (list) list.push(g);
    else this.guards.set(id, [g]);
    return g;
  }
  private drop(g: Guard): void {
    g.pending = g.live = false;
    const list = this.guards.get(g.id);
    const at = list ? list.indexOf(g) : -1;
    if (at >= 0) list!.splice(at, 1);
  }
  compile(code: string, scope: Scope | null): unknown {
    const [around, depth] = scope ?? ['', 0];
    return this.evaluate(`(function () { ${around}return (${this.text(code)}).apply(null, []);${' }'.repeat(depth)} })`);
  }
  /** A script's text as it runs here: its dates written back, its `typeof` of a name that may not exist */
  text(code: string): string {
    return softTypeof(writeBackDates(code, this.dates));
  }
  private update(b: Bound): void {
    this.waiting.delete(b.id);
    if (b.updating) return this.warn(`Binding loop detected for property "${b.id.split('\n')[1]}"`);
    b.updating = true;
    const { reading, evaluating } = this;
    const mine = (this.reading = { old: b.guards, now: [] as Guard[], ids: new Set<string>() });
    this.evaluating = b;
    let value: unknown;
    let done = false;
    try {
      b.value ??= this.compile(b.expr.startsWith('{') ? `function () ${b.expr}` : `function () { return (${b.expr}\n); }`, b.scope) as () => unknown;
      value = b.value();
      done = true;
    } catch (error) {
      this.warn(error);
    }
    this.reading = reading;
    this.evaluating = evaluating;
    mine.old.forEach((g) => this.drop(g));
    b.guards = mine.now;
    // (an assignment while it was evaluated undid it)
    if (this.bindings.get(b.id) !== b) return b.guards.forEach((g) => this.drop(g));
    this.evaluated.add(b.id);
    if (done && b.how !== 'hold') {
      try {
        this.write(b.id, value, b.how === 'quiet');
      } catch (error) {
        this.warn(error);
      }
    }
    b.how = undefined;
    b.updating = false;
  }
}
