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
import './propertyDialogs.css';
import './pluginWindows.css';
import { button, makeDialog } from './dialog';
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
