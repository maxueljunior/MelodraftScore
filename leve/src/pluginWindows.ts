// Item L10q3: the windows of the plugins with one (a QML plugin's pluginType "dialog", an extension's "form" action),
// downloaded when one first opens. The desktop shows the plugin's own QML; here each window is drawn in the app's
// style, with the plugin's texts as they are (in English, as on the desktop: the plugins have no translations) and its
// controls' starting values. Its button that acts gives the controls, by their QML ids, to the plugin's script, which
// runs its onClicked (pluginRuntime.ts, PluginRun.accept); Cancel, Esc and the cross close it, as its quit().
// - Mirror Intervals (plugins/intervals/mirror-intervals-3.qml): "Pivot" and its list of notes, C at first each time
//   (the QML keeps nothing); Apply and Cancel.
// - Courtesy Accidentals > Configure (extensions/courtesy_accidentals/configure.qml): "Add courtesy accidentals for"
//   with its four choices, "Put accidentals in parenthesis" (off with the dodecaphonic style), "Add accidentals" and
//   Cancel. Its Settings (category "CourtesyAccidentalPlugin") are kept in the browser, as each control changes.
// - Item L10q6: Lilypond Lyrics (plugins/lilyrics/lilyrics.qml), a window that is not modal and stays open, each of
//   whose buttons runs its own onClicked (openPluginPanel).
// - Item L10q7: Tuning and temperaments (plugins/tuning/tuning.qml), a window that is not modal either, whose own
//   commands (the list, the notes, the offsets, Save, Reset, Undo and Redo) are the plugin's code run here (tuningPanel).
import './propertyDialogs.css';
import './pluginWindows.css';
import { button, makeDialog } from './dialog';
import { action as actionOf, t } from './i18n';
import { make, newId, number, open } from './dialogFields';
import type { Plugin, PluginAction } from './pluginCatalog';
import { qmlScript } from './qmlScript';

/** What the button that acts gives the script: each control by its QML id, with the properties the script reads */
export type PluginIds = Record<string, Record<string, unknown>>;

type Dialog = ReturnType<typeof makeDialog>;

function choice(type: 'radio' | 'checkbox', name: string, title: string, checked: boolean): { el: HTMLLabelElement; input: HTMLInputElement } {
  const el = make('label', 'dlg-check');
  const input = document.createElement('input');
  input.type = type;
  if (name) input.name = name;
  input.checked = checked;
  el.append(input, make('span', '', title));
  return { el, input };
}

/** The dialog's two buttons: Cancel, then the one that acts (the app's order). `cancel`: the plugin's own Cancel text
 *  (a plugin's qsTranslate("PrefsDialogBase", …), which the desktop has no translation of); else the app's Cancel (a
 *  ButtonBox's standard button, translated). */
function actions(dialog: Dialog, title: string, act: () => void, cancel?: string): HTMLButtonElement {
  const ok = button(title, 'btn primary');
  ok.addEventListener('click', () => {
    dialog.el.close();
    act();
  });
  if (cancel) dialog.cancel.textContent = cancel;
  dialog.foot.append(dialog.cancel, ok);
  return ok;
}

// --- Mirror Intervals

/** The pivot's list (pivotNote's model): G to F♯, C chosen at first */
const PIVOTS: { text: string; note: number }[] = [
  { text: 'G', note: 7 },
  { text: 'G♯', note: 8 },
  { text: 'A', note: 9 },
  { text: 'B♭', note: 10 },
  { text: 'B', note: 11 },
  { text: 'C', note: 0 },
  { text: 'C♯', note: 1 },
  { text: 'D', note: 2 },
  { text: 'E♭', note: 3 },
  { text: 'E', note: 4 },
  { text: 'F', note: 5 },
  { text: 'F♯', note: 6 },
];

function mirrorIntervals(dialog: Dialog, apply: (ids: PluginIds) => void): void {
  const list = document.createElement('select');
  list.id = newId();
  for (const [index, pivot] of PIVOTS.entries()) list.add(new Option(pivot.text, String(index)));
  list.selectedIndex = 5;
  const label = make('label', 'pd-label', 'Pivot');
  label.htmlFor = list.id;
  dialog.el.classList.add('pw-narrow');
  const line = make('div', 'pd-row pw-pivot');
  line.append(label, list);
  dialog.body.append(line);
  // (its message box: MessageDialog { id: errorDialog; title: "Error" })
  const ok = actions(dialog, 'Apply', () => apply({ pivotNote: { model: PIVOTS, currentIndex: list.selectedIndex }, errorDialog: { title: 'Error' } }), 'Cancel');
  open(dialog, ok, list);
}

// --- Courtesy Accidentals > Configure

const COURTESY_STORE = 'leve.plugin.CourtesyAccidentalPlugin';
/** The Settings' properties (configure.qml), with the controls' starting values */
const COURTESY_DEFAULTS = {
  typeNextMeasure: true,
  typeNumMeasures: false,
  valueNumMeasure: 2,
  typeEvent: false,
  typeFullRest: false,
  typeDoubleBar: false,
  typeRehearsalM: false,
  typeEndScore: true,
  valueDodecaphonic: false,
  valueUseBracket: false,
};
type CourtesySettings = typeof COURTESY_DEFAULTS;

function courtesySettings(): CourtesySettings {
  const settings = { ...COURTESY_DEFAULTS };
  try {
    const kept = JSON.parse(localStorage.getItem(COURTESY_STORE) ?? '{}') as Record<string, unknown>;
    for (const key of Object.keys(settings) as (keyof CourtesySettings)[]) {
      if (typeof kept[key] === typeof settings[key]) (settings as Record<string, unknown>)[key] = kept[key];
    }
  } catch {
    // (none kept, or not readable: the starting values)
  }
  return settings;
}

function courtesyConfigure(dialog: Dialog, apply: (ids: PluginIds) => void): void {
  const settings = courtesySettings();
  const name = newId();
  const nextMeasure = choice('radio', name, 'notes up to the next measure', settings.typeNextMeasure);
  const numMeasures = choice('radio', name, 'notes up to the next', settings.typeNumMeasures);
  let count = Math.min(99, Math.max(2, Math.round(settings.valueNumMeasure)));
  const countField = number(count, { min: 2, max: 99 }, (value) => {
    count = value;
    keep();
  });
  countField.input.setAttribute('aria-label', 'notes up to the next … measures');
  const numRow = make('div', 'pw-line');
  numRow.append(numMeasures.el, countField.el, make('span', '', 'measures'));

  const event = choice('radio', name, 'notes up to the', settings.typeEvent);
  // (the first three are off in the plugin: "this option hasn't worked since MuseScore 3")
  const fullRest = choice('checkbox', '', 'next full measure rest', false);
  const doubleBar = choice('checkbox', '', 'next double bar line', false);
  const rehearsal = choice('checkbox', '', 'next rehearsal mark', false);
  const endScore = choice('checkbox', '', 'end of the score', settings.typeEndScore);
  for (const off of [fullRest, doubleBar, rehearsal]) off.input.disabled = true;
  const events = make('div', 'pw-events');
  events.setAttribute('role', 'group');
  events.setAttribute('aria-label', 'notes up to the');
  events.append(fullRest.el, doubleBar.el, rehearsal.el, endScore.el);
  const eventRow = make('div', 'pw-line pw-top');
  eventRow.append(event.el, events);

  const dodecaphonic = choice('radio', name, 'all notes (dodecaphonic style)', settings.valueDodecaphonic);

  const group = make('fieldset', 'dlg-sec pw-group');
  const legend = make('legend', '', 'Add courtesy accidentals for');
  group.append(legend, nextMeasure.el, numRow, eventRow, dodecaphonic.el);
  // (one of the four is always chosen, as the ButtonGroup keeps one)
  if (![nextMeasure, numMeasures, event, dodecaphonic].some((c) => c.input.checked)) nextMeasure.input.checked = true;

  const bracket = choice('checkbox', '', 'Put accidentals in parenthesis', settings.valueUseBracket);
  bracket.el.classList.add('pw-bracket');
  const update = (): void => {
    bracket.input.disabled = dodecaphonic.input.checked;
  };

  const keep = (): void => {
    const kept: CourtesySettings = {
      typeNextMeasure: nextMeasure.input.checked,
      typeNumMeasures: numMeasures.input.checked,
      valueNumMeasure: count,
      typeEvent: event.input.checked,
      typeFullRest: fullRest.input.checked,
      typeDoubleBar: doubleBar.input.checked,
      typeRehearsalM: rehearsal.input.checked,
      typeEndScore: endScore.input.checked,
      valueDodecaphonic: dodecaphonic.input.checked,
      valueUseBracket: bracket.input.checked,
    };
    try {
      localStorage.setItem(COURTESY_STORE, JSON.stringify(kept));
    } catch {
      // (storage full or blocked: kept for this window only)
    }
  };
  for (const input of [nextMeasure, numMeasures, event, dodecaphonic, endScore, bracket].map((c) => c.input)) {
    input.addEventListener('change', () => {
      update();
      keep();
    });
  }
  update();
  dialog.body.append(group, bracket.el);

  const checked = (c: { input: HTMLInputElement }) => ({ checked: c.input.checked });
  const ok = actions(dialog, 'Add accidentals', () =>
    apply({
      optNextMeasure: checked(nextMeasure),
      optNumMeasures: checked(numMeasures),
      valNumMeasures: { currentValue: count },
      optEvent: checked(event),
      optFullRest: checked(fullRest),
      optDoubleBar: checked(doubleBar),
      optRehearsalMark: checked(rehearsal),
      optEndScore: checked(endScore),
      optDodecaphonic: checked(dodecaphonic),
      optUseBracket: checked(bracket),
    }),
  );
  const first = [nextMeasure, numMeasures, event, dodecaphonic].find((c) => c.input.checked) ?? nextMeasure;
  open(dialog, ok, first.input);
}

// --- Item L10q6: Lilypond Lyrics (plugins/lilyrics/lilyrics.qml), a window that stays open over the score and leaves it
// usable (a "dialog" plugin is not modal: ExtensionViewerDialog, alwaysAboveApp). "Example: …", the text (empty when it
// opens: the QML keeps it by curScore.filePath, which the 4.7.6 API has not, so nothing is kept), its eight buttons
// (each runs its own onClicked with the controls; Paste, Untie and Untie all change the score, as one change each), and
// its bottom bar: Staff, Voice and Verse (read from the selection when it opens), Above or Below, Skip ties, Extender
// and the elision's character ("~", whose button only shows its tooltip: here it is the list's name), then Cancel.

/** What a button of the window runs: `button`, its id (null: the bindings read when the window opens); the controls
 *  as the script left them, or null when it did not run (no score) */
export type PanelRun = (button: string | null, ids: PluginIds) => Promise<Record<string, unknown> | null>;

/** A spin box of the window (QML's SpinBox: its value kept between from and to, which the script may change) */
function spin(id: string, title: string, from: number, to: number): { el: HTMLElement; input: HTMLInputElement; value: () => number; to: () => number; show: (state: unknown) => void } {
  const input = document.createElement('input');
  input.type = 'number';
  input.id = newId();
  input.min = String(from);
  input.step = '1';
  input.dataset.qmlId = id;
  let value = from;
  let top = to;
  const kept = (n: number): number => Math.max(from, Math.min(Math.max(from, top), Math.round(n)));
  const write = (): void => {
    input.max = String(Math.max(from, top));
    input.value = String(value);
  };
  input.addEventListener('input', () => {
    const n = Number(input.value);
    if (input.value.trim() !== '' && Number.isFinite(n)) value = kept(n);
  });
  input.addEventListener('change', write);
  write();
  const label = make('label', 'pw-spin');
  label.htmlFor = input.id;
  label.append(make('span', '', title), input);
  return {
    el: label,
    input,
    value: () => value,
    to: () => top,
    show(state: unknown) {
      const s = (typeof state === 'object' && state !== null ? state : {}) as { value?: unknown; to?: unknown };
      if (typeof s.to === 'number' && Number.isFinite(s.to)) top = Math.trunc(s.to);
      if (typeof s.value === 'number' && Number.isFinite(s.value)) value = kept(s.value);
      write();
    },
  };
}

function lilypondLyrics(title: string, run: PanelRun): void {
  const el = document.createElement('dialog');
  el.className = 'dlg pw-panel';
  el.id = 'plugin-panel';
  el.setAttribute('aria-labelledby', 'plugin-panel-title');
  const head = make('header', 'dlg-head');
  const h = make('h2', '', title);
  h.id = 'plugin-panel-title';
  const close = button('', 'b ic');
  close.setAttribute('aria-label', t('close'));
  close.title = t('close');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  head.append(h, close);

  const body = make('div', 'pw-lily');
  const example = make('p', 'pw-example', 'Example: Ky -- _ ri -- e~e -- lei -- son __ _ _');
  example.id = newId();
  const text = document.createElement('textarea');
  text.className = 'pd-text pw-text';
  text.spellcheck = false;
  text.setAttribute('autocapitalize', 'off');
  text.setAttribute('autocomplete', 'off');
  text.setAttribute('aria-label', title);
  text.setAttribute('aria-describedby', example.id);
  const words = make('div', 'pw-words');
  words.append(example, text);

  // The buttons, in the QML's three groups, each with its tooltip
  const BUTTONS: [string, string, string][][] = [
    [
      ['buttonPaste', 'Paste', 'Copy the text to the score'],
      ['buttonDump', 'Dump', 'Copy the lyrics of the score to the text area'],
      ['buttonMerge', 'Merge', 'Combines several lyrics sections into one'],
      ['buttonClean', 'Clean', 'Delete comments and lilypond commands'],
    ],
    [
      ['buttonTies', 'Untie', 'Transform tied notes into dotted notes'],
      ['buttonTiesAll', 'Untie all', 'Transform tied notes into dotted notes in all the voices'],
    ],
    [
      ['buttonCondense', 'Condense', 'Convert the text to a more readable format.\n(it is necessary to expand it again in order to paste it into the score)'],
      ['buttonExpand', 'Expand', 'Convert the text back to lilypond format'],
    ],
  ];
  const tools = make('div', 'pw-tools');
  const acting: HTMLButtonElement[] = [];
  for (const group of BUTTONS) {
    const box = make('div', 'pw-tool-group');
    for (const [id, label, tip] of group) {
      const b = button(label, id === 'buttonPaste' ? 'btn primary' : 'btn');
      b.dataset.qmlId = id;
      b.title = tip;
      b.addEventListener('click', () => void press(id));
      acting.push(b);
      box.append(b);
    }
    tools.append(box);
  }
  body.append(words, tools);

  // The bottom bar
  const staff = spin('spinStaff', 'Staff: ', 1, 1);
  const voice = spin('spinVoice', 'Voice: ', 1, 4);
  const verse = spin('spinVerse', 'Verse: ', 1, 8);
  const POSITIONS = ['Above', 'Below'];
  const position = document.createElement('select');
  for (const [i, name] of POSITIONS.entries()) position.add(new Option(name, String(i)));
  position.selectedIndex = 1;
  position.setAttribute('aria-label', POSITIONS.join(' / '));
  const skipTies = choice('checkbox', '', 'Skip ties', true);
  const extender = choice('checkbox', '', 'Extender', true);
  const elision = document.createElement('select');
  elision.id = newId();
  for (const n of ['1', '2', '3']) elision.add(new Option(n, n));
  const elisionLabel = make('label', 'pw-spin pw-elision');
  elisionLabel.htmlFor = elision.id;
  elisionLabel.title = 'Character to use in synalepha:\n1: MuseScore elision\n2: Unicode undertie\n3: ASCII underscore';
  elisionLabel.append(make('span', '', '~'), elision);
  const bar = make('div', 'pw-bar');
  bar.append(staff.el, voice.el, verse.el, position, skipTies.el, extender.el, elisionLabel);
  const foot = make('footer', 'dlg-foot pw-foot');
  const cancel = button('Cancel', 'btn');
  foot.append(bar, cancel);
  el.append(head, body, foot);

  /** The controls as the script sees them, by their QML ids */
  const ids = (): PluginIds => ({
    textLily: { textArea: true, text: text.value, cursorPosition: text.selectionEnd, selectionStart: text.selectionStart, selectionEnd: text.selectionEnd },
    spinStaff: { value: staff.value(), from: 1, to: staff.to() },
    spinVoice: { value: voice.value(), from: 1, to: 4 },
    spinVerse: { value: verse.value(), from: 1, to: 8 },
    comboPos: { currentIndex: position.selectedIndex, model: POSITIONS },
    checkTie: { checked: skipTies.input.checked },
    checkExtender: { checked: extender.input.checked },
    buttonElision: { text: '~' },
    comboElision: { currentIndex: elision.selectedIndex, model: ['1', '2', '3'] },
    // (its Settings: nothing kept, as the QML keys the text by curScore.filePath, which the API has not)
    lyricsSettings: {},
  });
  /** The controls as the script left them */
  const show = (state: Record<string, unknown>): void => {
    const area = state.textLily as { text?: unknown; selectionStart?: unknown; selectionEnd?: unknown; focused?: unknown } | undefined;
    if (area && typeof area.text === 'string') {
      if (text.value !== area.text) text.value = area.text;
      const n = (v: unknown) => (typeof v === 'number' ? v : 0);
      text.setSelectionRange(n(area.selectionStart), n(area.selectionEnd));
      if (area.focused) text.focus();
    }
    staff.show(state.spinStaff);
    voice.show(state.spinVoice);
    verse.show(state.spinVerse);
    const index = (v: unknown) => (v as { currentIndex?: unknown } | undefined)?.currentIndex;
    const checked = (v: unknown) => (v as { checked?: unknown } | undefined)?.checked;
    if (typeof index(state.comboPos) === 'number') position.selectedIndex = index(state.comboPos) as number;
    if (typeof index(state.comboElision) === 'number') elision.selectedIndex = index(state.comboElision) as number;
    if (typeof checked(state.checkTie) === 'boolean') skipTies.input.checked = checked(state.checkTie) as boolean;
    if (typeof checked(state.checkExtender) === 'boolean') extender.input.checked = checked(state.checkExtender) as boolean;
  };
  /** One run at a time: the buttons wait, and the text is not typed into, until the script gave its controls back */
  let busy = false;
  const press = async (id: string | null): Promise<void> => {
    if (busy) return;
    busy = true;
    el.setAttribute('aria-busy', 'true');
    text.readOnly = true;
    // (marked, not disabled: a button that is disabled loses the keyboard, and Esc would leave the window)
    for (const b of acting) b.setAttribute('aria-disabled', 'true');
    try {
      const state = await run(id, ids());
      if (state && el.isConnected) show(state);
    } finally {
      busy = false;
      el.removeAttribute('aria-busy');
      text.readOnly = false;
      for (const b of acting) b.removeAttribute('aria-disabled');
    }
  };

  // Cancel, the cross and Esc: its quit()
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const shut = (): void => {
    if (!el.isConnected) return;
    const inside = el.contains(document.activeElement);
    el.close();
    el.remove();
    if (inside && opener?.isConnected) opener.focus({ preventScroll: true });
  };
  close.addEventListener('click', shut);
  cancel.addEventListener('click', shut);
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    shut();
  });
  document.body.append(el);
  el.show();
  text.focus();
  void press(null);
}

// --- Item L10q7: Tuning and temperaments (plugins/tuning/tuning.qml), a window that stays open over the score (a
// "dialog" plugin, not modal), as on the desktop. What the window does without the score is the plugin's own code,
// run here: the QML read as a script (qmlScript) gives the root object's properties and functions (readDefaults,
// temperamentClicked, changeRootNote, refresh, formatCurrentValues...) and its command history (QtObject
// commandHistory: the window's own Undo and Redo). The page gives it its Settings (options), the twelve pitch offset
// fields (finalValueRepeater), the annotate checkbox and the message box, and does what the window's controls bind or
// do in their own QML (each field's onValueEdited, the chromatic checkbox's onClicked). Apply gives the controls and
// the root's properties to the plugin's Apply (its onClicked: applyTemperament() in the worker, with the score).

const TUNING_STORE = 'leve.plugin.Tuning Plugin';
/** The Settings of the plugin (category "Tuning Plugin"): its aliases and its data, the tunings as JSON */
interface TuningSettings {
  chromatic?: boolean;
  annotate?: boolean;
  currentTemperament?: number;
  data?: string;
}
/** A tuning of the plugin's list (readDefaults()) */
interface Tuning {
  id: string;
  name: string;
  offsets?: number[];
}
/** The root object of the QML, as qmlScript makes it: its properties and its functions */
type TuningRoot = Record<string, unknown> & {
  tuningModel: Tuning[];
  currentTemperament: number;
  currentRoot: number;
  currentPureTone: number;
  currentGlobalOffset: number;
  chromatic: boolean;
  pitchOffsets: number[];
  fifthsOffsets: number[];
  chromaticOffsets: number[];
  notesStringModel: string[];
  saveIsAvailable: boolean;
  resetIsAvailable: boolean;
  undoIndex: number;
  undoLength: number;
  roundValue(value: unknown): number;
  temperamentClicked(index: number): void;
  changeRootNote(index: number): void;
  changePureTone(index: number): void;
  changeGlobalOffset(value: number): void;
  editingFinishedFor(index: number, value: number, old: number): void;
  resetCurrentPage(): void;
  formatCurrentValues(): string;
  refresh(): void;
  refreshTextFields(): void;
};
/** The root's properties Apply gives the worker (what applyTemperament and formatCurrentValues read) */
const TUNING_STATE = ['tuningModel', 'currentTemperament', 'currentRoot', 'currentPureTone', 'currentGlobalOffset', 'chromatic'] as const;

function tuningSettings(): TuningSettings {
  try {
    const kept = JSON.parse(localStorage.getItem(TUNING_STORE) ?? '{}') as Record<string, unknown>;
    return {
      ...(typeof kept.chromatic === 'boolean' ? { chromatic: kept.chromatic } : {}),
      ...(typeof kept.annotate === 'boolean' ? { annotate: kept.annotate } : {}),
      ...(Number.isInteger(kept.currentTemperament) ? { currentTemperament: kept.currentTemperament as number } : {}),
      ...(typeof kept.data === 'string' ? { data: kept.data } : {}),
    };
  } catch {
    return {};
  }
}

/** A field of a value in cents (the QML's IncrementalPropertyControl: one decimal, from -99.9 to 99.9); `edited`
 *  gets the value typed or stepped, when the field is left, Enter is pressed or an arrow steps it */
function cents(label: string, edited: (value: number) => void): { el: HTMLElement; input: HTMLInputElement; show: (value: number) => void } {
  const el = make('span', 'dlg-num pw-cents');
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '-99.9';
  input.max = '99.9';
  input.step = '0.1';
  input.inputMode = 'decimal';
  input.setAttribute('aria-label', label);
  let shown = 0;
  const show = (value: number): void => {
    shown = value;
    input.value = String(Number(value.toFixed(1)));
  };
  input.addEventListener('change', () => {
    const typed = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(typed)) return show(shown);
    edited(Math.max(-99.9, Math.min(99.9, typed)));
  });
  el.append(input);
  return { el, input, show };
}

function tuningPanel(title: string, source: string, apply: (ids: PluginIds, root: Record<string, unknown>) => void): void {
  const kept = tuningSettings();
  // The plugin's Settings, its message box, its annotate checkbox and its twelve pitch offset fields, as its script
  // sees them
  const options = { data: kept.data ?? '' };
  const annotateBox = { checked: kept.annotate ?? false };
  const message = make('p', 'pw-message');
  message.setAttribute('role', 'alert');
  const errorDialog = {
    title: 'Error',
    text: '',
    open() {
      message.textContent = this.text.trim().replace(/\s*\n\s*/g, ' ');
    },
    close() {},
  };
  // (a field's underlyingIndex is its QML binding: the offset it shows, counted from the root note in fifths)
  const fields = Array.from({ length: 12 }, (_, i) => ({
    control: {
      currentValue: 0,
      underlyingValue: 0,
      get underlyingIndex() {
        return (root.fifthsOffsets[root.pitchOffsets[i]] - root.currentRoot + 12) % 12;
      },
    },
  }));
  const finalValueRepeater = { itemAt: (i: number | string) => fields[Number(i)] };
  const script = qmlScript(source, '__leveOnRun');
  if (!script) return;
  const qsTr = (text: unknown) => String(text);
  const qsTranslate = (_context: unknown, text: unknown) => String(text);
  const made = new Function(
    'qsTr', 'qsTranslate', 'options', 'annotateBox', 'errorDialog', 'finalValueRepeater', 'curScore',
    `${script}\nreturn { root: root, history: commandHistory, run: __leveOnRun };`,
  )(qsTr, qsTranslate, options, annotateBox, errorDialog, finalValueRepeater, {}) as { root: TuningRoot; history: { undo(): void; redo(): void }; run(): void };
  const { root, history } = made;
  // pitchOffsets is a binding of chromatic (read once by the script, where it is declared)
  const bind = (): void => {
    root.pitchOffsets = root.chromatic ? root.chromaticOffsets : root.fifthsOffsets;
  };
  // The Settings' aliases, then its onRun
  if (kept.chromatic !== undefined) root.chromatic = kept.chromatic;
  if (kept.currentTemperament !== undefined && kept.currentTemperament >= 0 && kept.currentTemperament < root.tuningModel.length) {
    root.currentTemperament = kept.currentTemperament;
  }
  bind();
  made.run();

  const el = document.createElement('dialog');
  el.className = 'dlg pw-panel pw-tuning';
  el.id = 'plugin-tuning';
  el.setAttribute('aria-labelledby', 'plugin-tuning-title');
  const head = make('header', 'dlg-head');
  const h = make('h2', '', title);
  h.id = 'plugin-tuning-title';
  const close = button('', 'b ic');
  close.setAttribute('aria-label', t('close'));
  close.title = t('close');
  close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
  head.append(h, close);

  // "Tuning systems and temperaments": the list, under the headings of its separator lines
  const list = make('fieldset', 'pw-tunings');
  list.append(make('legend', '', 'Tuning systems and temperaments'));
  const scroller = make('div', 'pw-tuning-list');
  const listName = newId();
  const tuningInputs: (HTMLInputElement | null)[] = root.tuningModel.map((tuning, index) => {
    if (tuning.id === 'separatorLine') {
      scroller.append(make('h3', 'pw-tuning-head', tuning.name));
      return null;
    }
    const c = choice('radio', listName, tuning.name, false);
    c.input.addEventListener('change', () => {
      if (!c.input.checked) return;
      root.temperamentClicked(index);
      render();
    });
    scroller.append(c.el);
    return c.input;
  });
  list.append(scroller);

  // "Configure tuning": the root note, the pure tone, the pitch offsets, the global offset, and the window's commands
  const notes = (legend: string, pick: (note: number) => void) => {
    const box = make('fieldset', 'pw-notes');
    box.append(make('legend', '', legend));
    const name = newId();
    const inputs = Array.from({ length: 12 }, (_, k) => {
      const label = make('label', 'pw-note');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      const text = make('span', '');
      label.append(input, text);
      // (the QML's onClicked: also on the note already chosen)
      input.addEventListener('click', () => {
        pick(root.fifthsOffsets[root.pitchOffsets[k]]);
        render();
      });
      box.append(label);
      return { input, text };
    });
    return { box, inputs };
  };
  const rootNote = notes('Root note', (note) => root.changeRootNote(note));
  const pureTone = notes('Pure tone', (note) => root.changePureTone(note));
  const noteRow = make('div', 'pw-note-row');
  noteRow.append(rootNote.box, pureTone.box);

  const offsets = make('fieldset', 'pw-offsets');
  offsets.append(make('legend', '', 'Pitch offsets'));
  const offsetFields = fields.map((field) => {
    const line = make('label', 'pw-offset');
    const name = make('span', 'pw-offset-name');
    // (its onValueEdited: the change from what it shows, made to the tuning's offset under it)
    const input = cents('', (value) => {
      const n = root.roundValue(value);
      const c = root.roundValue(field.control.currentValue);
      if (n !== c) root.editingFinishedFor(field.control.underlyingIndex, root.roundValue(n - c + field.control.underlyingValue), field.control.underlyingValue);
      render();
    });
    line.append(name, input.el);
    offsets.append(line);
    return { name, input };
  });

  const globalId = newId();
  const globalLabel = make('label', 'pw-global-label', 'Global tuning offset:');
  globalLabel.htmlFor = globalId;
  const global = cents('', (value) => {
    const n = root.roundValue(value);
    if (n !== root.roundValue(root.currentGlobalOffset)) root.changeGlobalOffset(n);
    render();
  });
  global.input.id = globalId;
  global.input.removeAttribute('aria-label');
  const chromatic = choice('checkbox', '', 'Display pitches chromatically', root.chromatic);
  chromatic.input.addEventListener('change', () => {
    root.chromatic = !root.chromatic;
    bind();
    root.refreshTextFields();
    render();
  });
  const globalRow = make('div', 'pw-global');
  globalRow.append(globalLabel, global.el, chromatic.el);

  const save = button('Save', 'btn');
  save.addEventListener('click', () => {
    options.data = root.formatCurrentValues();
    root.refresh();
    render();
  });
  const reset = button('Reset', 'btn');
  reset.addEventListener('click', () => {
    root.resetCurrentPage();
    render();
  });
  const iconButton = (icon: string, label: string, act: () => void): HTMLButtonElement => {
    const b = button('', 'btn pw-icon');
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}"/></svg>`;
    b.addEventListener('click', () => {
      act();
      render();
    });
    return b;
  };
  const undo = iconButton('i-undo', actionOf('action://notation/undo').title, () => history.undo());
  const redo = iconButton('i-redo', actionOf('action://notation/redo').title, () => history.redo());
  const commands = make('div', 'pw-commands');
  commands.append(save, make('span', 'grow'), reset, undo, redo);

  const configure = make('fieldset', 'pw-configure');
  configure.append(make('legend', '', 'Configure tuning'), noteRow, offsets, globalRow, commands);
  const body = make('div', 'pw-tuning-body');
  body.append(list, configure);

  const annotate = choice('checkbox', '', 'Annotate tunings in score', annotateBox.checked);
  annotate.el.classList.add('pw-annotate');
  annotate.input.addEventListener('change', () => {
    annotateBox.checked = annotate.input.checked;
    keep();
  });
  const cancel = button('Cancel', 'btn');
  const ok = button('Apply', 'btn primary');
  const foot = make('footer', 'dlg-foot pw-foot');
  foot.append(annotate.el, message, cancel, ok);
  el.append(head, body, foot);

  /** The Settings, kept as the desktop's Settings keeps them (its aliases and its data) */
  const keep = (): void => {
    try {
      localStorage.setItem(TUNING_STORE, JSON.stringify({ chromatic: root.chromatic, annotate: annotateBox.checked, currentTemperament: root.currentTemperament, data: options.data }));
    } catch {
      // (storage full or blocked: kept for this window only)
    }
  };
  /** The controls, from the plugin's properties (the QML's bindings) */
  const render = (): void => {
    tuningInputs.forEach((input, index) => {
      if (input) input.checked = index === root.currentTemperament;
    });
    for (const [notesOf, current] of [[rootNote, root.currentRoot], [pureTone, root.currentPureTone]] as const) {
      notesOf.inputs.forEach(({ input, text }, k) => {
        const note = root.pitchOffsets[k];
        text.textContent = root.notesStringModel[note];
        input.checked = current === root.fifthsOffsets[note];
      });
    }
    offsetFields.forEach(({ name, input }, k) => {
      const note = root.notesStringModel[root.pitchOffsets[k]];
      name.textContent = note;
      input.input.setAttribute('aria-label', `Pitch offsets: ${note}`);
      input.show(Number(fields[k].control.currentValue) || 0);
    });
    global.show(Number(root.currentGlobalOffset) || 0);
    chromatic.input.checked = root.chromatic;
    save.disabled = !root.saveIsAvailable;
    reset.disabled = !root.resetIsAvailable;
    undo.disabled = !(root.undoIndex > -1);
    redo.disabled = !(root.undoIndex + 1 < root.undoLength);
    keep();
  };
  render();

  // Cancel, the cross and Esc: its quit(); Apply: its onClicked, with the score
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const shut = (): void => {
    if (!el.isConnected) return;
    keep();
    const inside = el.contains(document.activeElement);
    el.close();
    el.remove();
    if (inside && opener?.isConnected) opener.focus({ preventScroll: true });
  };
  close.addEventListener('click', shut);
  cancel.addEventListener('click', shut);
  ok.addEventListener('click', () => {
    options.data = root.formatCurrentValues();
    const state = Object.fromEntries(TUNING_STATE.map((name) => [name, JSON.parse(JSON.stringify(root[name])) as unknown]));
    shut();
    apply({ annotateBox: { checked: annotateBox.checked }, options: { data: options.data }, errorDialog: { title: 'Error' } }, state);
  });
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    shut();
  });
  document.body.append(el);
  el.show();
  tuningInputs[root.currentTemperament]?.focus({ preventScroll: true });
  tuningInputs[root.currentTemperament]?.scrollIntoView({ block: 'nearest' });
}

/** Item L10q6: opens a plugin's window that stays open (Lilypond Lyrics), titled with the plugin's title; each of its
 *  buttons runs `run`. Opened again while open, it comes forward with the keyboard in it. */
export function openPluginPanel(plugin: Plugin, action: PluginAction, run: PanelRun): void {
  const shown = document.querySelector<HTMLDialogElement>('#plugin-panel');
  if (shown) {
    shown.querySelector<HTMLElement>('textarea')?.focus();
    return;
  }
  if (`${plugin.uri}#${action.code}` === 'musescore://extensions/v1/lilyrics/lilyrics.qml#main') lilypondLyrics(action.title || plugin.title, run);
}

/** The windows, by the plugin's address and the action's code */
const WINDOWS: Record<string, (dialog: Dialog, apply: (ids: PluginIds) => void) => void> = {
  'musescore://extensions/v1/intervals/mirror-intervals-3.qml#main': mirrorIntervals,
  'musescore://extensions/courtesy_accidentals#configure': courtesyConfigure,
};

/** Opens the plugin's window, titled with the action's title (Courtesy Accidentals > Configure: "Configure") or the
 *  plugin's (Mirror Intervals); `apply` gets its controls when its button that acts is pressed. One window at a time.
 *  Item L10q7: Tuning and temperaments' window (not modal) runs the plugin's `source`, and Apply also gives the root
 *  object's properties; opened again while open, it comes forward with the keyboard in it. */
export function openPluginWindow(plugin: Plugin, action: PluginAction, apply: (ids: PluginIds, root?: Record<string, unknown>) => void, source = ''): void {
  if (`${plugin.uri}#${action.code}` === 'musescore://extensions/v1/tuning/tuning.qml#main') {
    const shown = document.querySelector<HTMLDialogElement>('#plugin-tuning');
    if (shown) shown.querySelector<HTMLInputElement>('.pw-tuning-list input:checked')?.focus();
    else tuningPanel(action.title || plugin.title, source, apply);
    return;
  }
  const build = WINDOWS[`${plugin.uri}#${action.code}`];
  if (!build || document.querySelector('#plugin-dlg')) return;
  build(makeDialog('plugin-dlg', action.title || plugin.title), apply);
}
