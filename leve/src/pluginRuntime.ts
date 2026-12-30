// Items L10q and L10q2: the plugins' runtime, in the engine's worker. The desktop runs a plugin's script in a QJSEngine
// (ScriptEngine, src/framework/extensions/internal/scriptengine.cpp; a QML plugin in a QQmlEngine) whose global object
// has the plugin API of version 1 (ExtApiV1 and EngravingApiV1::setup: `api`, `curScore`, `cmd`, `newElement`,
// `removeElement`, `fraction`, the enums `Element`, `Accidental`, `NoteType`...), with the score's elements wrapped as
// QObjects (src/engraving/api/v1). Here the script runs in this worker and each wrapper (an element, the score, a part,
// a staff, a cursor) is a proxy of a handle that the engine answers about (leve_action_plugin,
// tools/leve/engine/leveplugins.cpp), synchronously, while the engine's action "plugin-run" waits for the script
// (Module.leveRunPlugin). A fraction (apiv1::Fraction) is a value here, with the same arithmetic as the engine's. A QML
// plugin without a window (Note Names) is read as a script: its properties, its functions and its onRun (qmlScript).

import { qmlScript } from './qmlScript';
import { buttonBoxModel } from './qmlTree';
import { inQml, QML_LOCALE_ENUMS, QT_DATES, setQmlLanguage } from './qmlLocale';
import { QT_VALUES } from './qmlGlobals';
import type { LiveRun } from './qmlLive';
import type { Template, WindowPart } from './pluginSession';
import { packValues, QmlDate } from './qmlValues';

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
  /** Item L10q20: the window, whose functions, elements and delegates stay in the worker between its runs
   *  (pluginSession.ts); the properties the page changed since the last run; the window's objects, by their keys, and its
   *  views' delegates */
  session?: string;
  dirty?: string[];
  parts?: Record<string, WindowPart>;
  templates?: Template[];
  /** The root object's own properties of QtQuick's and MuseScore's that its QML gives (title, width…) */
  rootGiven?: Record<string, unknown>;
  /** Item L10q20: instead of a script, the requests a window's run made, to make again when the score opens again: how
   *  many handles it had before them, and the requests */
  replay?: [number, string[]];
  /** Item L10q9: the files the window's FileIO objects read, by their local path ("/notes.txt"): the ones the user
   *  chose in its FileDialog, and the ones its script wrote before */
  files?: Record<string, string>;
  /** Item L10q16: the app's language by MuseScore's code ("pt_BR"), for the texts of the script's dates */
  lang?: string;
}

/** Item L10q9: what a FileIO writes (its local path, the text, and whether it is writeBinary's), given back to the page */
export type PluginWrite = [path: string, data: string, binary: boolean];

/** Item L10q6: a TextArea of a plugin's window (`textArea: true` in PluginRun.ids), as the script sees it: its text
 *  (a value that is not a text leaves it, as QML refuses it), its cursor and selection (QTextCursor's: a text set puts
 *  the cursor at 0, an insert at or before it moves it), and its methods; `state` is what goes back to the page. */
export function textArea(start: Record<string, unknown>): { control: object; state: () => Record<string, unknown> } {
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

/** Item L10q13: URL as a plugin's script has it in QML: `new URL(…)` makes one, but `x instanceof URL` throws Qt's
 *  TypeError ("Type error") when x is an object, and is false otherwise (the prototype, also for a URL just made) */
export const qmlUrlConstructor = function QmlURL(...args: [string | URL, (string | URL)?]) {
  return new URL(...args);
} as unknown as typeof URL;
Object.defineProperty(qmlUrlConstructor, Symbol.hasInstance, {
  value: (o: unknown) => {
    if ((typeof o === 'object' && o !== null) || typeof o === 'function') throw new TypeError('Type error');
    return false;
  },
});

/** A date as QVariant converts a QDateTime to a QString (Qt::ISODateWithMs, local time, no offset) */
export const localIso = (d: Date): string => {
  if (Number.isNaN(d.getTime())) return '';
  const two = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${two(d.getFullYear(), 4)}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`;
};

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
/** The page's own scripts (the pen mode, item L71's "Play and write"): no window, every action */
const OURS = new Set(['__leveInk', '__leveLive']);
/** Item L10q8: ButtonBoxModel's standard buttons and roles (Muse.UiComponents' buttonboxmodel.h) */
const BUTTON_BOX = Object.freeze(buttonBoxModel());
/** The enums of the plugin API (PluginAPI's DECLARE_API_ENUM), as the engine gives them; the same in every run. */
let enumsKept: Record<string, Record<string, number>> | null = null;

/** What a run of a plugin has outside it: the engine's answers, the log, and the page's message boxes */
export interface PluginHost {
  ask: Ask;
  log: Pick<Console, 'log' | 'warn' | 'error'>;
  show: (message: PluginMessage) => void;
}
/** The plugin API of version 1 for one plugin: what its script names, and how values go to the engine and back. A user's
 *  plugin's window (`keeps`, item L10q20) keeps it between its runs: as in the desktop, each element read is another
 *  wrapper (`===` tells them apart), which takes properties of the script's own. */
export function pluginApi(host: PluginHost, options: { title?: string; window: boolean; keeps: boolean }) {
  const request = (text: string): Answer => {
    const answer = host.ask(text);
    return answer ? (JSON.parse(answer) as Answer) : {};
  };
  // The selection's elements, asked once until something may change the selection
  let selection: unknown[] | null = null;
  const changed = () => (selection = null);

  // (item L10q20: a window's elements: how many wrappers each handle has, and the handles the script holds no more)
  const held = new Map<number, number>();
  const gone = options.keeps && typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry<number>((h) => {
        const n = (held.get(h) ?? 1) - 1;
        if (n) held.set(h, n);
        else {
          held.delete(h);
          left.add(h);
        }
      })
    : null;
  const left = new Set<number>();
  /** Whether a type's wrapper has a property (asked once for each) */
  const has = new Map<string, boolean>();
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
    /** The properties of the script's own (a window's) */
    const more = new Map<string, unknown>();
    const proxy: object = new Proxy({}, {
      get(_, key) {
        if (typeof key !== 'string') return undefined;
        if (key in own) return own[key];
        if (more.has(key)) return more.get(key);
        // A wrapper shown as a text (console.log, a + ""): QObject's "Note(0x…)"
        if (key === 'toString') return () => `${handle.n}(${handle.h})`;
        // ScoreElement::is: the same element (the engine gives an element always the same handle)
        if (key === 'is') {
          return (other: unknown) => {
            if (!options.keeps || other === proxy || typeof other !== 'object' || other === null) return other === proxy;
            const h = handleOf(other);
            return h !== undefined && request(`same\n${handle.h}\n${h}`).v === true;
          };
        }
        if (key === 'valueOf' || key === 'then') return undefined;
        const answer = request(`get\n${handle.h}\n${key}`);
        if (answer.m) return (...args: unknown[]) => call(handle.h, key, args);
        return 'v' in answer ? fromEngine(answer.v, handle.h, key) : undefined;
      },
      set(_, key, value) {
        if (typeof key !== 'string') return false;
        if (options.keeps && !(key in own)) {
          const name = `${handle.n}\n${key}`;
          let there = has.get(name);
          if (there === undefined) has.set(name, (there = !request(`get\n${handle.h}\n${key}`).absent));
          if (!there) {
            more.set(key, value);
            return true;
          }
        }
        const encoded = encodeValue(value, handleOf);
        if (encoded !== null) request(`set\n${handle.h}\n${key}\n${encoded}`);
        // (a property the wrapper has not, or a read-only one: the QJSEngine ignores the assignment too)
        return true;
      },
      has(_, key) {
        return typeof key === 'string' && (key in own || more.has(key) || !request(`get\n${handle.h}\n${key}`).absent);
      },
    });
    if (options.keeps) {
      left.delete(handle.h);
      held.set(handle.h, (held.get(handle.h) ?? 0) + 1);
      gone?.register(proxy, handle.h);
    } else wrappers.set(handle.h, proxy);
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
  let scoreHandle: unknown;
  const score = (): object | null => {
    scoreHandle ??= request('score').v;
    return isHandle(scoreHandle)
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
  };
  const cmd = (code: string) => {
    if (options.window && NOT_FROM_WINDOW.has(COMPAT_CMD[String(code)] ?? String(code))) return;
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
  const say = (...args: unknown[]) => host.log.log('[plugin]', ...args);
  const api = { log: { info: say, debug: say, warn: (...a: unknown[]) => host.log.warn('[plugin]', ...a), error: (...a: unknown[]) => host.log.error('[plugin]', ...a) } };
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
    const open = () => host.show({ title: title || options.title || '', text: text.trim().replace(/\s*\n\s*/g, ' ') });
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
  const globals: Record<string, unknown> = {
    ...enums,
    api,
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
    Qt: { ...QT_VALUES, ...QT_DATES, quit },
    Locale: QML_LOCALE_ENUMS,
    URL: qmlUrlConstructor,
    // (item L10q14: QML's Date, whose texts are Qt's; the worker's own Date stays the browser's)
    Date: QmlDate,
    division: DIVISION,
    FileDialog: { OpenFile: 0, OpenFiles: 1, SaveFile: 2 },
    mscoreVersion: 40706,
    mscoreMajorVersion: 4,
    mscoreMinorVersion: 7,
    mscoreUpdateVersion: 6,
  };
  return {
    globals,
    /** curScore: in a window, another wrapper each time it is read */
    score,
    messageBox,
    handleOf,
    quitted: () => quitted,
    /** Item L10q20: another run of the same window starts: the handles its script holds no more, and how many it may
     *  still name */
    next: (): { released: number[]; held: number } => {
      changed();
      scoreHandle = undefined;
      quitted = false;
      const released = [...left];
      left.clear();
      let names = 0;
      for (const h of held.keys()) names = Math.max(names, h + 1);
      return { released, held: names };
    },
  };
}

/** Item L10q20: the windows of users' plugins (pluginSession.ts), which the worker loads before one runs its code */
let windows: { runWindow(run: PluginRun, host: PluginHost, done: (ids: Record<string, unknown>) => void): number } | null = null;
export const setPluginWindows = (given: typeof windows): void => {
  windows = given;
};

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
  if (run.replay) {
    ask(`keep\n\n${run.replay[0]}`);
    run.replay[1].forEach(ask);
    return 1;
  }
  if (run.rootNames) return windows ? windows.runWindow(run, { ask, log, show }, done) : 0;
  const api = pluginApi({ ask, log, show }, { title: run.title, window: run.accept !== undefined && !OURS.has(run.func), keeps: false });
  const ids: Record<string, unknown> = run.accept ? { ...(run.ids ?? {}), errorDialog: api.messageBox(run.ids?.errorDialog) } : {};
  // Item L10q6: a window's TextArea, and what goes back to the page (its controls as the script left them)
  const states: Record<string, () => unknown> = {};
  for (const [id, start] of Object.entries(ids)) {
    if (id === 'errorDialog' || typeof start !== 'object' || start === null) continue;
    if ((start as { textArea?: unknown }).textArea === true) {
      const area = textArea(start as Record<string, unknown>);
      ids[id] = area.control;
      states[id] = area.state;
    } else states[id] = () => packValues(start);
  }
  const globals: Record<string, unknown> = { ...ids, ...api.globals, curScore: api.score() };

  setQmlLanguage(run.lang, run.qml === true);
  // (the function's name comes from the plugin's manifest: a name, nothing else)
  if (!/^[A-Za-z_$][\w$]*$/.test(run.func)) return 0;
  // (a window's button: the QML's own functions and properties, then its onClicked as the function called)
  const read = run.qml ? qmlScript(run.source, run.accept === undefined ? run.func : '__leveOnRun', run.completed !== false) : run.source;
  // (item L10q7: the root's properties from the page first, each a property the QML declares)
  const rootValues = Object.keys(run.root ?? {})
    .filter((n) => /^[A-Za-z_$][\w$]*$/.test(n) && read !== null && new RegExp(String.raw`^var ${n}\b`, 'm').test(read))
    .map((n) => `${n} = __leveRoot[${JSON.stringify(n)}];\n`)
    .join('');
  globals.__leveRoot = run.root ?? {};
  const own = read !== null && run.accept !== undefined ? `${read}\nfunction ${run.func}() {\n${rootValues}${run.accept}\n}` : read;
  if (own === null) {
    log.error('[plugin] not a plugin: no MuseScore object');
    return 0;
  }
  const names = Object.keys(globals).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
  let main: () => unknown;
  try {
    // ScriptEngine::evaluate, then call(func): the script's own declarations, and its function called by name
    const script = `${own}\n;return typeof ${run.func} === 'function' ? ${run.func} : null;`;
    const loaded = new Function(...names, `${run.libs ? `${run.libs}\n` : ''}${script}`);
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
  done(Object.fromEntries(Object.entries(states).map(([id, state]) => [id, state()])));
  return 1;
}