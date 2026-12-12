// Select > More… (item L10i5), downloaded when it first opens: MuseScore's two dialogs of NotationActionController::
// openSelectionMoreOptions, over the context item (NotationInteraction::contextItem: the element selected alone, or else
// the one the last press hit). A note opens SelectNoteDialog ("Select notes": the same notehead, pitch, string, type,
// note type, duration and note name as it), another element SelectDialog ("Select": the same subtype, and for a rest the
// same duration); both then the same staff, voice, system, beat and measure, "In selection" (off and disabled for a
// single selection), and the Action: replace the selection, add to it or subtract from it. OK selects (the engine's
// SelectDialog::apply, leve_select_action's "more"); Cancel, Esc and the close cross leave the selection as it was.
import './selectDialog.css';
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import type { SelectDialogData } from './protocol';
import { SELECT_DIALOG, SELECT_NOTE_DIALOG } from './selectDialogData';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};

let counter = 0;

/** Opens the dialog for `data`; `apply` gets what OK sends: "<replace|add|subtract> <flag>..." (the boxes checked). The
 *  focus goes back where it was when it closes. */
export function openSelectDialog(data: SelectDialogData, apply: (what: string) => void): void {
  document.getElementById('select-dlg')?.remove();
  const id = `sd-${++counter}`;
  const texts: Record<string, Record<typeof lang, string>> = data.note ? SELECT_NOTE_DIALOG : SELECT_DIALOG;
  const word = (key: string): string => texts[key][lang];
  const dialog = makeDialog('select-dlg', word('title'));
  dialog.el.classList.add('sd');
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const flags = new Map<string, HTMLInputElement>();
  /** A checkbox of the Select group: its name and, for the ones about the element itself, what it is (a value the
   *  screen reader says with the name, as the desktop's accessibleName) */
  const box = (flag: string, key: string, value?: string, wide = false): HTMLLabelElement => {
    const el = make('label', wide ? 'dlg-check sd-wide' : 'dlg-check');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.flag = flag;
    const name = make('span', '');
    name.append(word(key));
    if (value !== undefined) name.append(make('b', 'sd-value', value));
    el.append(input, name);
    flags.set(flag, input);
    return el;
  };
  /** An empty cell where the desktop's grid has none */
  const gap = (): HTMLElement => {
    const el = make('span', 'sd-gap');
    el.setAttribute('aria-hidden', 'true');
    return el;
  };

  const grid = make('div', 'sd-grid');
  if (data.note) {
    // SelectNoteDialog's grid: the note's own properties, one a line, then the place in two columns
    grid.append(
      box('notehead', 'sameNotehead', data.notehead, true),
      box('pitch', 'samePitch', data.pitch, true),
      box('string', 'sameString', String(data.string), true),
      box('type', 'sameType', data.type, true),
      box('notetype', 'sameNoteType', word('noteOf').replace('%1', data.durationType), true),
      box('duration', 'sameDuration', data.duration, true),
      box('name', 'sameName', data.name, true),
      box('staff', 'sameStaff'),
      box('selection', 'inSelection'),
      box('voice', 'sameVoice'),
      box('system', 'sameSystem'),
      box('beat', 'sameBeat'),
      box('measure', 'sameMeasure'),
    );
  } else {
    // SelectDialog's grid: the element's type over a rule, its subtype, then the place in two columns
    const type = make('p', 'sd-type');
    type.append(make('span', '', word('elementType')), make('b', 'sd-value', data.type));
    grid.append(
      type,
      box('subtype', 'sameSubtype', data.subtype, true),
      box('staff', 'sameStaff'),
      gap(),
      box('voice', 'sameVoice'),
      box('selection', 'inSelection'),
      box('duration', 'sameDuration'),
      box('system', 'sameSystem'),
      box('beat', 'sameBeat'),
      box('measure', 'sameMeasure'),
    );
    const subtype = flags.get('subtype')!;
    subtype.disabled = !data.hasSubtype;
    subtype.checked = data.sameSubtype;
    flags.get('duration')!.disabled = !data.rest;
  }
  const inSelection = flags.get('selection')!;
  inSelection.checked = !data.single;
  inSelection.disabled = data.single;

  const section = (key: string, ...content: HTMLElement[]): HTMLElement => {
    const el = make('section', 'dlg-sec');
    const heading = make('h3', '', word(key));
    heading.id = `${id}-${key}`;
    el.setAttribute('aria-labelledby', heading.id);
    el.append(heading, ...content);
    return el;
  };

  // The Action: Replace selection (checked at first), Add to selection, Subtract from selection
  const actions = make('div', 'sd-actions');
  actions.setAttribute('role', 'radiogroup');
  actions.setAttribute('aria-labelledby', `${id}-action`);
  for (const mode of ['replace', 'add', 'subtract']) {
    const el = make('label', 'dlg-check');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `${id}-mode`;
    input.value = mode;
    input.checked = mode === 'replace';
    el.append(input, make('span', '', word(mode)));
    actions.append(el);
  }

  dialog.body.append(section('select', grid), section('action', actions));
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'select-ok';
  dialog.foot.append(dialog.cancel, ok);
  ok.addEventListener('click', () => {
    const mode = actions.querySelector<HTMLInputElement>('input:checked')?.value ?? 'replace';
    const on = [...flags].filter(([, input]) => input.checked && !input.disabled).map(([flag]) => flag);
    dialog.el.close();
    apply([mode, ...on].join(' '));
  });
  // (Enter on a box or a choice is OK, as the desktop's default button)
  dialog.el.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    ok.click();
  });
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  grid.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
}
