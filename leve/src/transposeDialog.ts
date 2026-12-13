// Item L10l: Tools > Transpose (the desktop's TransposeDialog, musescore://notation/transpose), downloaded when first
// used. The engine selected the whole score as it opened, without a selection ("transpose" with no args), and says
// whether the selection is a range (To key and Transpose key signatures are only for one) and has a chord symbol or a
// fretboard diagram ("transpose <range> <chord names>"); OK is "transpose" with TransposeOptions' values: "<mode>
// <direction> <key> <interval> <keys> <chord names> <double accidentals>". Each choice is kept for the next time in the
// session, as TransposeDialog::previousState.
import './propertyDialogs.css';
import './transposeDialog.css';
import { button, makeDialog } from './dialog';
import { make, newId, open } from './dialogFields';
import { lang, t } from './i18n';
import { PROPERTY_DIALOGS, TRANSPOSE_DEGREES, TRANSPOSE_INTERVALS, TRANSPOSE_KEYS } from './propertyDialogsData';

const text = (key: keyof typeof PROPERTY_DIALOGS): string => PROPERTY_DIALOGS[key][lang].trim();
const bare = (value: string): string => value.replace(/\s*[:：]\s*$/, '');

/** TransposeDialogState, with its defaults */
const state = {
  chromatic: true,
  byKey: true,
  closestKey: true,
  upKey: false,
  key: 7,
  upInterval: true,
  interval: 0,
  upDiatonic: true,
  degree: 0,
  keepDegreeAlterations: true,
  keys: true,
  chordNames: true,
  doubles: 1,
};

/** "transpose <range> <chord names>" from the engine, or null for another dialog */
export function parseTransposeDialog(dialog: string | undefined): { range: boolean; chordNames: boolean } | null {
  const match = /^transpose ([01]) ([01])$/.exec(dialog ?? '');
  return match ? { range: match[1] === '1', chordNames: match[2] === '1' } : null;
}

interface Choice {
  el: HTMLElement;
  input: HTMLInputElement;
}
function choice(type: 'radio' | 'checkbox', name: string, title: string, checked: boolean, className = 'dlg-check'): Choice {
  const el = make('label', className);
  const input = document.createElement('input');
  input.type = type;
  if (name) input.name = name;
  input.checked = checked;
  el.append(input, make('span', '', title));
  return { el, input };
}
function list(items: (typeof TRANSPOSE_KEYS)[number][], at: number, label: string): HTMLSelectElement {
  const el = document.createElement('select');
  for (const [index, item] of items.entries()) el.add(new Option(item[lang], String(index)));
  el.selectedIndex = at;
  el.setAttribute('aria-label', label);
  return el;
}
/** Up and Down (and Closest for a key), side by side */
function directions(choices: [string, boolean][], label: string): { el: HTMLElement; inputs: HTMLInputElement[] } {
  const el = make('fieldset', 'pd-radios pd-inline tr-dirs');
  el.setAttribute('aria-label', label);
  const name = newId();
  const inputs = choices.map(([title, checked]) => {
    const one = choice('radio', name, title, checked);
    el.append(one.el);
    return one.input;
  });
  return { el, inputs };
}

/** Tools > Transpose: `apply` does its OK */
export function openTransposeDialog(start: { range: boolean; chordNames: boolean }, apply: (args: string) => void): void {
  if (document.querySelector('#transpose-dlg')) return;
  const dialog = makeDialog('transpose-dlg', text('trTitle'));

  // A group box with a radio button in its title (the desktop's RadioButtonGroupBox): what is inside it works only
  // while it is chosen
  const box = (name: string, title: string, checked: boolean, className: string, tip = ''): { el: HTMLElement; head: Choice; body: HTMLElement } => {
    const el = make('section', className);
    const head = choice('radio', name, title, checked, `dlg-check ${className}-head`);
    if (tip) head.el.title = tip;
    const body = make('div', `${className}-body`);
    el.append(head.el, body);
    return { el, head, body };
  };

  const kind = newId();
  const chromatic = box(kind, text('trChromatic'), state.chromatic, 'tr-group');
  const diatonic = box(kind, text('trDiatonic'), !state.chromatic, 'tr-group');

  const way = newId();
  const toKey = box(way, text('trToKey'), state.byKey, 'tr-way', text('trToKeyTip'));
  const keyList = list(TRANSPOSE_KEYS, state.key, bare(text('trToKey')));
  const keyDirections = directions(
    [
      [text('trClosest'), state.closestKey],
      [text('trUp'), !state.closestKey && state.upKey],
      [text('trDown'), !state.closestKey && !state.upKey],
    ],
    text('trToKey'),
  );
  toKey.body.append(keyList, keyDirections.el);

  const byInterval = box(way, text('trByInterval'), !state.byKey, 'tr-way', text('trByIntervalTip'));
  const intervalList = list(TRANSPOSE_INTERVALS, state.interval, text('trIntervalType'));
  const intervalDirections = directions(
    [
      [text('trUp'), state.upInterval],
      [text('trDown'), !state.upInterval],
    ],
    text('trByInterval'),
  );
  byInterval.body.append(intervalList, intervalDirections.el);
  const keys = choice('checkbox', '', text('trKeys'), state.keys);
  chromatic.body.append(toKey.el, byInterval.el, keys.el);

  const degreeList = list(TRANSPOSE_DEGREES, state.degree, text('trDegreeType'));
  const degreeDirections = directions(
    [
      [text('trUp'), state.upDiatonic],
      [text('trDown'), !state.upDiatonic],
    ],
    text('trDiatonic'),
  );
  const keepDegree = choice('checkbox', '', text('trKeepDegree'), state.keepDegreeAlterations);
  diatonic.body.append(degreeList, degreeDirections.el, keepDegree.el);

  const chordNames = choice('checkbox', '', text('trChordNames'), state.chordNames);
  const accidentals = document.createElement('select');
  accidentals.add(new Option(text('trSingle'), '0'));
  accidentals.add(new Option(text('trDouble'), '1'));
  accidentals.selectedIndex = state.doubles;
  const accidentalsRow = make('label', 'pd-row tr-accidentals');
  accidentalsRow.append(make('span', 'pd-label', text('trAccidentals')), accidentals);
  const options = make('section', 'dlg-sec tr-options');
  const optionsTitle = make('h3', '', text('trOptions'));
  optionsTitle.id = newId();
  options.setAttribute('role', 'group');
  options.setAttribute('aria-labelledby', optionsTitle.id);
  options.append(optionsTitle, chordNames.el, accidentalsRow);

  dialog.body.append(chromatic.el, diatonic.el, options);

  // What is on (TransposeDialog's constructor: To key and the key signatures with a range only, the chord symbols with
  // one selected; a group box not chosen turns off what is inside it)
  const update = (): void => {
    const chromaticOn = chromatic.head.input.checked;
    toKey.head.input.disabled = !chromaticOn || !start.range;
    byInterval.head.input.disabled = !chromaticOn;
    const keyOn = chromaticOn && start.range && toKey.head.input.checked;
    const intervalOn = chromaticOn && byInterval.head.input.checked;
    keyList.disabled = !keyOn;
    for (const input of keyDirections.inputs) input.disabled = !keyOn;
    intervalList.disabled = !intervalOn;
    for (const input of intervalDirections.inputs) input.disabled = !intervalOn;
    keys.input.disabled = !chromaticOn || !start.range;
    const diatonicOn = diatonic.head.input.checked;
    degreeList.disabled = !diatonicOn;
    for (const input of degreeDirections.inputs) input.disabled = !diatonicOn;
    keepDegree.input.disabled = !diatonicOn;
    chordNames.input.disabled = !start.chordNames;
  };
  for (const input of [chromatic.head.input, diatonic.head.input, toKey.head.input, byInterval.head.input]) input.addEventListener('change', update);
  update();

  const ok = button(t('ok'), 'btn primary');
  ok.addEventListener('click', () => {
    const isChromatic = chromatic.head.input.checked;
    const isByKey = toKey.head.input.checked;
    // TransposeDialog::mode and direction (TransposeMode: TO_KEY 0, BY_INTERVAL 1, DIATONICALLY 2; TransposeDirection:
    // UP 0, DOWN 1, CLOSEST 2)
    const mode = isChromatic ? (isByKey ? 0 : 1) : 2;
    const up = (inputs: HTMLInputElement[]): number => (inputs[0].checked ? 0 : 1);
    const direction = mode === 0 ? (keyDirections.inputs[0].checked ? 2 : keyDirections.inputs[1].checked ? 0 : 1) : up(mode === 1 ? intervalDirections.inputs : degreeDirections.inputs);
    const interval = isChromatic ? intervalList.selectedIndex : degreeList.selectedIndex + 1;
    const transposeKeys = isChromatic ? keys.input.checked : keepDegree.input.checked;
    // (TransposeDialog::saveState)
    Object.assign(state, {
      chromatic: isChromatic,
      byKey: isByKey,
      closestKey: keyDirections.inputs[0].checked,
      upKey: keyDirections.inputs[1].checked,
      key: keyList.selectedIndex,
      upInterval: intervalDirections.inputs[0].checked,
      interval: intervalList.selectedIndex,
      upDiatonic: degreeDirections.inputs[0].checked,
      degree: degreeList.selectedIndex,
      keepDegreeAlterations: keepDegree.input.checked,
      keys: keys.input.checked,
      chordNames: chordNames.input.checked,
      doubles: accidentals.selectedIndex,
    });
    dialog.el.close();
    const flag = (on: boolean): string => (on ? '1' : '0');
    apply([mode, direction, keyList.selectedIndex - 7, interval, flag(transposeKeys), flag(chordNames.input.checked), String(accidentals.selectedIndex)].join(' '));
  });
  dialog.foot.append(dialog.cancel, ok);
  // (the first control that is on: a list, or else By interval's button)
  open(dialog, ok, [keyList, intervalList, degreeList, byInterval.head.input, chromatic.head.input].find((el) => !el.disabled));
}
