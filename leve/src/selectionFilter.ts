// The Selection filter panel (View > Selection filter, item L10i4), downloaded when the panel first opens. It is
// MuseScore's SelectionFilterPanel over the score's SelectionFilter (the engine's leve_selection_filter): the voices a
// range takes, as four toggle buttons; for a range with chords of several notes, which notes of each chord it takes
// (a button per note from the top one down, those under the largest chord's top note shown) and "Include single
// notes"; and the kinds of element it takes, as checkboxes under "All". Each change selects the range again as the
// filter lets it (NotationSelectionFilter::setSelectionTypeFiltered), and copying, deleting and the other actions on
// the range then leave out what it took out. Clear all and Select all, pinned under the list, change the chords' and
// the elements' (by design not the voices).
import './selectionFilter.css';
import { CHORD_ROWS, ELEMENT_ROWS, FILTER_TEXTS } from './selectionFilterData';
import { lang } from './i18n';
import type { SelectionFilterState } from './protocol';

export interface SelectionFilterHost {
  /** The filter of the notation shown, once the engine has its score open; null when no score is shown. */
  load(): Promise<SelectionFilterState | null>;
  /** A change of the filter (leve_select_action's "filter <what>"), applied to the selection; resolves once shown. */
  set(what: string): Promise<void>;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};

/** A toggle button of the voices or the chords' notes (the desktop's FlatButton with accentButton when on). */
function toggle(): HTMLButtonElement {
  const button = make('button', 'btn sf-toggle');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  return button;
}

/** A checkbox with its name (the desktop's CheckBox); `role` "switch" for "Include single notes" (a ToggleButton). */
function check(role?: string): { el: HTMLLabelElement; input: HTMLInputElement; name: HTMLSpanElement } {
  const el = make('label', 'sf-check');
  const input = document.createElement('input');
  input.type = 'checkbox';
  if (role) input.setAttribute('role', role);
  const name = make('span', 'sf-name');
  el.append(input, name);
  return { el, input, name };
}

export class SelectionFilter {
  readonly el: HTMLElement;
  private readonly host: SelectionFilterHost;
  private readonly titles: { voices: HTMLElement; chords: HTMLElement; elements: HTMLElement };
  private readonly voiceButtons: HTMLButtonElement[] = [];
  private readonly chordsSection: HTMLElement;
  private readonly chordButtons: HTMLButtonElement[] = [];
  private readonly single: ReturnType<typeof check>;
  private readonly elementChecks: ReturnType<typeof check>[] = [];
  private readonly clearButton: HTMLButtonElement;
  private readonly allButton: HTMLButtonElement;
  private asked = 0;
  /** One change at a time, in order, each shown before the next is sent. */
  private changing: Promise<void> = Promise.resolve();

  constructor(host: SelectionFilterHost) {
    this.host = host;
    this.el = make('div', 'sf');
    const section = (id: string): { el: HTMLElement; title: HTMLElement } => {
      const el = make('section', 'sf-sec');
      const title = make('h3', 'sf-title');
      title.id = `sf-${id}`;
      el.setAttribute('aria-labelledby', title.id);
      el.append(title);
      return { el, title };
    };

    // Voices: a row of four buttons
    const voices = section('voices');
    const voiceRow = make('div', 'sf-voices');
    for (let i = 0; i < 4; i++) {
      const button = toggle();
      button.addEventListener('click', () => this.change(`voice ${i} ${button.getAttribute('aria-pressed') === 'true' ? 0 : 1}`));
      this.voiceButtons.push(button);
      voiceRow.append(button);
    }
    voices.el.append(voiceRow);

    // Chords: shown for a range with chords of several notes
    const chords = section('chords');
    this.chordsSection = chords.el;
    const chordColumn = make('div', 'sf-chords');
    CHORD_ROWS.forEach((_, row) => {
      const button = toggle();
      button.addEventListener('click', () => this.change(`chord ${row} ${button.getAttribute('aria-pressed') === 'true' ? 0 : 1}`));
      this.chordButtons.push(button);
      chordColumn.append(button);
    });
    this.single = check('switch');
    this.single.el.classList.add('sf-single');
    this.single.input.addEventListener('change', () => this.change(`single ${this.single.input.checked ? 1 : 0}`));
    chordColumn.append(this.single.el);
    chords.el.append(chordColumn);

    // Notation elements: "All", then each kind
    const elements = section('elements');
    const list = make('div', 'sf-elements');
    ELEMENT_ROWS.forEach((_, row) => {
      const box = check();
      if (row === 0) box.el.classList.add('sf-all');
      box.input.addEventListener('change', () => this.change(`element ${row} ${box.input.checked ? 1 : 0}`));
      this.elementChecks.push(box);
      list.append(box.el);
    });
    elements.el.append(list);

    // Clear all and Select all, under the list
    const foot = make('div', 'sf-foot');
    this.clearButton = make('button', 'btn');
    this.clearButton.type = 'button';
    this.clearButton.addEventListener('click', () => this.change('clear'));
    this.allButton = make('button', 'btn');
    this.allButton.type = 'button';
    this.allButton.addEventListener('click', () => this.change('all'));
    foot.append(this.clearButton, this.allButton);

    this.titles = { voices: voices.title, chords: chords.title, elements: elements.title };
    this.el.append(voices.el, chords.el, elements.el, foot);
    this.chordsSection.hidden = true;
    this.texts();
  }

  /** The texts, in the app's language. */
  private texts(): void {
    this.titles.voices.textContent = FILTER_TEXTS.voices[lang];
    this.titles.chords.textContent = FILTER_TEXTS.chords[lang];
    this.titles.elements.textContent = FILTER_TEXTS.elements[lang];
    this.voiceButtons.forEach((button, i) => (button.textContent = FILTER_TEXTS.voice[lang].replace('%1', String(i + 1))));
    this.chordButtons.forEach((button, i) => (button.textContent = CHORD_ROWS[i][lang]));
    this.single.name.textContent = FILTER_TEXTS.single[lang];
    this.elementChecks.forEach((box, i) => (box.name.textContent = ELEMENT_ROWS[i][lang]));
    this.clearButton.textContent = FILTER_TEXTS.clear[lang];
    this.allButton.textContent = FILTER_TEXTS.all[lang];
  }

  /** The filter asked for again (when the panel opens, after each selection and each change of the score). */
  async refresh(): Promise<void> {
    const ask = ++this.asked;
    const state = await this.host.load().catch(() => null);
    if (ask !== this.asked) return;
    // (without a score, as the desktop's panel without a notation: every control disabled)
    this.el.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((control) => (control.disabled = !state));
    if (state) this.show(state);
  }

  private show(state: SelectionFilterState): void {
    this.voiceButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(state.voices[i])));
    this.chordsSection.hidden = !state.chords;
    if (state.chords) {
      state.chords.rows.forEach(([shown, on], i) => {
        this.chordButtons[i].hidden = !shown;
        this.chordButtons[i].setAttribute('aria-pressed', String(on));
      });
      this.single.input.checked = state.chords.single;
    }
    this.elementChecks.forEach((box, i) => {
      box.input.checked = state.elements[i];
      box.input.indeterminate = i === 0 && state.mixed;
    });
    // (a button pressed that turns itself off gives the keyboard to the other one, not to the page)
    if (state.none && document.activeElement === this.clearButton) this.allButton.focus();
    if (state.all && document.activeElement === this.allButton) this.clearButton.focus();
    this.clearButton.disabled = state.none;
    this.allButton.disabled = state.all;
  }

  private change(what: string): void {
    this.changing = this.changing.then(() => this.host.set(what)).then(
      () => this.refresh(),
      () => this.refresh(),
    );
  }
}
