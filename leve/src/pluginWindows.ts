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
import './propertyDialogs.css';
import './pluginWindows.css';
import { button, makeDialog } from './dialog';
import { t } from './i18n';
import { make, newId, number, open } from './dialogFields';
import type { Plugin, PluginAction } from './pluginCatalog';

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
 *  plugin's (Mirror Intervals); `apply` gets its controls when its button that acts is pressed. One window at a time. */
export function openPluginWindow(plugin: Plugin, action: PluginAction, apply: (ids: PluginIds) => void): void {
  const build = WINDOWS[`${plugin.uri}#${action.code}`];
  if (!build || document.querySelector('#plugin-dlg')) return;
  build(makeDialog('plugin-dlg', action.title || plugin.title), apply);
}
