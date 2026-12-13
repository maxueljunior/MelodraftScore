// Item L10i8: the element popups besides the dynamics' (AbstractElementPopup and its models), downloaded with the first
// one shown: the harp pedal diagram's (HarpPedalPopup.qml, HarpPedalPopupModel), the capo's (CapoPopup.qml,
// CapoSettingsModel), item L10i10, the string tunings' (StringTuningsPopup.qml, StringTuningsSettingsModel, whose
// decisions are stringTunings.ts's) and, item L10i11, the staff visibility indicator's (StaffVisibilityPopup.qml,
// StaffVisibilityPopupModel, EmptyStavesVisibilityModel) and, item L10i12, the sound flag's (SoundFlagPopup.qml,
// SoundFlagSettingsModel) and the partial tie's (PartialTiePopup.qml, PartialTiePopupModel). One is shown while its element is selected alone (NotationViewInputController: selectionChanged),
// "notation-popup-menu" (F2 on one, a click again on it) shows or hides it, and it closes when the view is scrolled or
// zoomed (AbstractNotationPaintView::moveCanvas and setScaling) and with Esc, until the element is selected again. Each
// control is one change of the score ("element-popup <what> <value>"), and the engine's reply shows the popup again
// from the score. Like the desktop's popups, a press on it takes no focus from the score.
import './elementPopup.css';
import { HARP_LETTERS, HARP_NOTES, POPUP_TEXTS, STRINGS_COUNT } from './elementPopupData';
import { countedForm, lang } from './i18n';
import type {
  CapoPopupState,
  ElementPopupState,
  HarpPopupState,
  SoundPopupState,
  StavesPopupState,
  TiePopupState,
  TuningsPopupState,
} from './protocol';
import {
  countChange,
  currentPreset,
  numbersOfStrings,
  presetChange,
  presetList,
  stepText,
  valueChange,
  valueText,
  visibleChange,
} from './stringTunings';

export interface ElementPopupHost {
  /** "element-popup" with these args */
  apply: (args: string) => void;
  /** Esc in the popup: the keyboard back to the score */
  leave: () => void;
  /** Item L10i12: the partial tie popup of tie `tie` closed with no place left on (PartialTiePopupModel::onClosed) */
  tieClosed: (tie: string) => void;
}

/** Where its element is, in the pages' pixels, and the harp's staves (top and height), when it has them */
export interface ElementPlace {
  left: number;
  top: number;
  width: number;
  height: number;
  staff: { top: number; height: number } | null;
  /** Item L10i12: the partial tie popup's corner (dialogPosition), in the pages' pixels */
  at: { left: number; top: number } | null;
}

const say = (key: keyof typeof POPUP_TEXTS): string => POPUP_TEXTS[key][lang];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

/** The flat, natural and sharp drawn as the pedal rows' heads (the popup's IconCode.FLAT, NATURAL and SHARP) */
const ACCIDENTALS = [
  'M7 2.5v12c3.6-1.2 5.6-3 5.6-4.9 0-2-2.4-2.6-5.6-.4',
  'M6 2.5v10l6-1.6M12 15.5v-10L6 7.1',
  'M7 2.5v13M11 1.5v13M4 7.6l10-2.4M4 12.4l10-2.4',
].map(
  (path) =>
    `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
);

/** Item L10i10: the eye open and closed (VisibilityBox's EYE_OPEN and EYE_CLOSED, drawn as the Layout panel's), and the
 *  arrows up and down of a value's buttons (ValueAdjustControl) */
const stroke = (inner: string, size = 18) =>
  `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const EYE_OPEN = stroke('<path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.3"/>');
const EYE_CLOSED = stroke('<path d="M2.5 9s2.8 5 7.5 5 7.5-5 7.5-5M5.2 12.4 3.8 14.3M10 14v2.4M14.8 12.4l1.4 1.9"/>');
const ARROW_UP = stroke('<path d="M6 12l4-4 4 4"/>', 14);
const ARROW_DOWN = stroke('<path d="M6 8l4 4 4-4"/>', 14);
/** Item L10i11: the tree's arrows (SMALL_ARROW_RIGHT and SMALL_ARROW_DOWN) and Reset all's (UNDO) */
const ARROW_RIGHT = stroke('<path d="M8 6l4 4-4 4"/>', 16);
const ARROW_OPEN = stroke('<path d="M6 8l4 4 4-4"/>', 16);
const UNDO = stroke('<path d="M7.5 4.5 4 8l3.5 3.5"/><path d="M4.5 8h7a4.5 4.5 0 0 1 0 9H9"/>');
/** Item L10i12: the sound flag's icon (AUDIO, a speaker), its menu's (the three dots of MenuButton) and a row's check */
const AUDIO = stroke('<path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z"/><path d="M13.5 7.2a4 4 0 0 1 0 5.6M15.8 5a7 7 0 0 1 0 10"/>', 20);
const MORE = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="currentColor"><circle cx="4.5" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="15.5" cy="10" r="1.6"/></svg>`;
const CHECK = stroke('<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', 16);

/** Item L10i12: a partial tie popup's row as the app's language says it: the engine's English title (TieJumpPoint::
 *  menuTitle), "Tie to <place> (m. <measure>)", its place one of precedingJumpItemName's */
export function tieTitle(english: string): string {
  const found = /^Tie to (.*) \(m\. (\d+)\)$/.exec(english);
  if (!found) return english;
  const PLACES: Record<string, keyof typeof POPUP_TEXTS> = {
    'start of score': 'tieStart',
    coda: 'tieCoda',
    segno: 'tieSegno',
    'start repeat': 'tieRepeat',
    'next note': 'tieNext',
    invalid: 'tieInvalid',
  };
  const volta = /^“(.*)” volta$/.exec(found[1]);
  const place = PLACES[found[1]] ? say(PLACES[found[1]]) : volta ? POPUP_TEXTS.tieVolta[lang].replace('%1', volta[1]) : found[1];
  return POPUP_TEXTS.tieTo[lang].replace(/%([12])/g, (_: string, n: string) => (n === '1' ? place : found[2]));
}

export class ElementPopup {
  readonly el = make('div', 'el-popup');
  private readonly host: ElementPopupHost;
  private state: ElementPopupState | null = null;
  /** The state drawn last, as text: a reply that changed nothing leaves the popup as it is (and a field being typed in) */
  private drawn = '';
  private place: ElementPlace | null = null;
  /** Closed (Esc, the view scrolled, "notation-popup-menu") until the element is selected again */
  private dismissed = false;
  /** Item L10i11: the staff visibility popup's parts opened (closed in a new popup, as the TreeView's rows are) */
  private readonly expanded = new Set<number>();
  /** Item L10i12: the tie whose partial tie popup is open, and whether no place of it is on */
  private openTie: { tie: string; empty: boolean } | null = null;

  constructor(host: ElementPopupHost) {
    this.host = host;
    this.el.hidden = true;
    this.el.setAttribute('role', 'group');
    // A press here is not a click on the score (the desktop's popup is a window of its own); a press on a control
    // other than a text field takes no focus from the score (the popups' NoActivateFocus)
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'dblclick'] as const) {
      this.el.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type === 'pointerdown' && !(event.target as HTMLElement).closest('input, select, label')) event.preventDefault();
      });
    }
    this.el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.dismiss();
    });
  }

  get shown(): boolean {
    return !this.el.hidden;
  }

  /** Shown for `state` at `place` (null: hidden). `fresh`: another element than the last one, which a closed popup
   *  shows again for (a new popup in the desktop app). */
  show(state: ElementPopupState | null, place: ElementPlace | null, fresh: boolean): void {
    // Item L10i12: the partial tie popup closes when another element is selected (or the tie is gone), not when the same
    // tie is replaced by a control of it (a tie to the next note made partial)
    if (this.openTie && (!state || state.type !== 'tie' || (fresh && state.tie !== this.openTie.tie))) this.closeTie();
    if (fresh) {
      this.dismissed = false;
      this.expanded.clear();
    }
    this.state = state;
    this.place = place;
    if (!state || !place || this.dismissed) {
      this.hide();
      return;
    }
    if (state.type === 'tie') this.openTie = { tie: state.tie, empty: state.items.every(([, , on]) => !on) };
    const text = JSON.stringify({ ...state, page: 0, box: 0, staff: 0, at: 0 });
    if (text !== this.drawn || this.el.hidden) this.render(state, text);
    this.el.hidden = false;
    this.position();
  }

  hide(): void {
    if (this.el.contains(document.activeElement)) this.host.leave();
    this.el.hidden = true;
    this.drawn = '';
  }

  /** Esc, a scroll or a zoom of the view: closed until its element is selected again */
  dismiss(): void {
    if (this.el.hidden) return;
    this.dismissed = true;
    this.hide();
    this.closeTie();
  }

  /** PartialTiePopupModel::onClosed: a tie with no place left on is removed (the engine checks it again) */
  private closeTie(): void {
    const open = this.openTie;
    this.openTie = null;
    if (open?.empty) this.host.tieClosed(open.tie);
  }

  /** "notation-popup-menu" (AbstractNotationPaintView::toggleElementPopup): hidden when it is shown, else shown for its
   *  element (also after it was closed). */
  toggle(state: ElementPopupState | null, place: ElementPlace | null): void {
    if (!this.el.hidden) {
      this.dismiss();
      return;
    }
    this.dismissed = false;
    this.show(state, place, false);
  }

  /** Placed again where its element is now (the pages took another size) */
  replace(place: ElementPlace | null): void {
    if (this.el.hidden) return;
    this.place = place;
    if (!place) this.hide();
    else this.position();
  }

  private render(state: ElementPopupState, text: string): void {
    // The control that had the keyboard keeps it (by its key), as the desktop's popup keeps its controls
    const focused = (document.activeElement as HTMLElement | null)?.closest?.<HTMLElement>('[data-key]');
    const key = focused && this.el.contains(focused) ? focused.dataset.key : null;
    this.drawn = text;
    this.el.dataset.type = state.type;
    // (the partial tie popup has no name of its own in the app: its rows say what they do)
    const NAMES = { harp: 'harpName', capo: 'capo', tunings: 'tuningsSettings', staves: 'stavesPopup', sound: 'soundSettings', tie: null } as const;
    const name = NAMES[state.type];
    if (name) this.el.setAttribute('aria-label', say(name));
    else this.el.removeAttribute('aria-label');
    this.el.replaceChildren(
      state.type === 'harp'
        ? this.harp(state)
        : state.type === 'capo'
          ? this.capo(state)
          : state.type === 'tunings'
            ? this.tunings(state)
            : state.type === 'staves'
              ? this.staves(state)
              : state.type === 'sound'
                ? this.sound(state)
                : this.tie(state),
    );
    if (key) this.el.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  // --- The harp pedal diagram's popup: a column for each string (D C B, then E F G A after a line), a row for the flat,
  // the natural and the sharp, and the diagram or the text under them

  private harp(state: HarpPopupState): HTMLElement {
    const body = make('div', 'ep-harp');
    const grid = make('div', 'ep-pedals');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', say('pedalButtons'));
    // (the heads: the strings' letters, and the accidentals at the left of the rows)
    grid.append(make('span', 'ep-corner'));
    HARP_LETTERS.forEach((letter, string) => {
      const head = make('span', 'ep-letter', letter[lang]);
      head.setAttribute('aria-hidden', 'true');
      head.style.gridColumn = String(string + 2 + (string > 2 ? 1 : 0));
      grid.append(head);
    });
    const line = make('span', 'ep-split');
    line.setAttribute('aria-hidden', 'true');
    grid.append(line);
    const radios: HTMLButtonElement[][] = [];
    for (let position = 0; position < 3; position++) {
      const head = make('span', 'ep-accidental');
      head.innerHTML = ACCIDENTALS[position];
      head.style.gridRow = String(position + 2);
      grid.append(head);
    }
    HARP_LETTERS.forEach((letter, string) => {
      const column = make('div', 'ep-string');
      column.setAttribute('role', 'radiogroup');
      column.setAttribute('aria-label', letter[lang]);
      column.style.gridColumn = String(string + 2 + (string > 2 ? 1 : 0));
      radios.push(
        [0, 1, 2].map((position) => {
          const radio = make('button', 'ep-pedal');
          radio.type = 'button';
          radio.setAttribute('role', 'radio');
          radio.setAttribute('aria-checked', String(state.pedals[string] === position));
          radio.setAttribute('aria-label', HARP_NOTES[string][position][lang]);
          radio.title = HARP_NOTES[string][position][lang];
          radio.dataset.key = `pedal-${string}-${position}`;
          radio.tabIndex = -1;
          radio.addEventListener('click', () => {
            const pedals = [...state.pedals];
            pedals[string] = position;
            this.host.apply(`pedals ${pedals.join(' ')}`);
          });
          column.append(radio);
          return radio;
        }),
      );
      grid.append(column);
    });
    // One stop of Tab for the whole grid, on the string's pedal that is set (the first string's natural when none is);
    // the arrows go up and down a string and across the strings (the popup's navigation panel, vertical)
    const start = state.pedals[0] >= 0 && state.pedals[0] < 3 ? state.pedals[0] : 1;
    radios[0][start].tabIndex = 0;
    grid.addEventListener('keydown', (event) => {
      const at = (event.target as HTMLElement).dataset.key?.match(/^pedal-(\d)-(\d)$/);
      if (!at) return;
      let [string, position] = [Number(at[1]), Number(at[2])];
      if (event.key === 'ArrowUp') position = (position + 2) % 3;
      else if (event.key === 'ArrowDown') position = (position + 1) % 3;
      else if (event.key === 'ArrowLeft') string = (string + 6) % 7;
      else if (event.key === 'ArrowRight') string = (string + 1) % 7;
      else if (event.key === 'Home') string = 0;
      else if (event.key === 'End') string = 6;
      else if (event.key === 'Enter' || event.key === ' ') {
        // (not the score's shortcuts: Enter edits the element selected there)
        event.preventDefault();
        event.stopPropagation();
        (event.target as HTMLButtonElement).click();
        return;
      } else return;
      event.preventDefault();
      event.stopPropagation();
      for (const row of radios) for (const radio of row) radio.tabIndex = -1;
      radios[string][position].tabIndex = 0;
      radios[string][position].focus();
    });
    body.append(
      grid,
      this.choices('typeButtons', 'diagram', [
        [1, say('diagram')],
        [0, say('text')],
      ], state.diagram ? 1 : 0, 'ep-kind'),
    );
    return body;
  }

  // --- The capo's popup: on or off, and when on the transposition, the fret and the strings; the text given by hand,
  // and above or below

  private capo(state: CapoPopupState): HTMLElement {
    const body = make('div', 'ep-capo');
    const title = make('span', 'ep-title', say('capo'));
    title.id = 'ep-capo-title';
    body.append(title, this.choices('capo', 'on', [[1, say('on')], [0, say('off')]], state.on ? 1 : 0, 'ep-seg'));
    if (state.on) {
      const mode = make('select', 'ep-select');
      mode.dataset.key = 'mode';
      mode.setAttribute('aria-label', say('capo'));
      [say('openPosition'), say('soundingPitches'), say('noTransposition')].forEach((text, index) => mode.add(new Option(text, String(index))));
      mode.value = String(state.mode);
      mode.addEventListener('change', () => this.host.apply(`mode ${mode.value}`));
      body.append(mode);

      const fretLabel = make('label', 'ep-label', say('fret'));
      const fret = make('input', 'ep-number');
      fret.type = 'number';
      fret.min = '1';
      fret.max = '12';
      fret.step = '1';
      fret.inputMode = 'numeric';
      fret.value = String(state.fret);
      fret.id = 'ep-capo-fret';
      fret.dataset.key = 'fret';
      fretLabel.htmlFor = fret.id;
      // (IncrementalPropertyControl: each value edited is set, from 1 to 12)
      fret.addEventListener('change', () => {
        const value = Math.round(Number(fret.value));
        if (!Number.isFinite(value) || fret.value.trim() === '') {
          fret.value = String(state.fret);
          return;
        }
        const kept = Math.min(12, Math.max(1, value));
        fret.value = String(kept);
        if (kept !== state.fret) this.host.apply(`fret ${kept}`);
      });
      fret.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          fret.dispatchEvent(new Event('change'));
        }
      });
      body.append(fretLabel, fret);

      if (state.strings.length) {
        const applyTo = make('span', 'ep-label', say('applyTo'));
        applyTo.id = 'ep-capo-strings';
        const strings = make('div', 'ep-strings');
        strings.setAttribute('role', 'group');
        strings.setAttribute('aria-labelledby', applyTo.id);
        // (two columns, the strings down the first and then the second: GridLayout.TopToBottom)
        strings.style.gridTemplateRows = `repeat(${Math.ceil(state.strings.length / 2)}, auto)`;
        state.strings.forEach((on, index) => {
          const toggle = make('button', 'ep-toggle', POPUP_TEXTS.stringOf[lang].replace('%1', String(index + 1)));
          toggle.type = 'button';
          toggle.setAttribute('aria-pressed', String(on));
          toggle.dataset.key = `string-${index}`;
          toggle.addEventListener('click', () => this.host.apply(`string ${index}`));
          strings.append(toggle);
        });
        body.append(applyTo, strings);
      }
    }

    const manual = make('label', 'ep-check');
    const box = make('input', '');
    box.type = 'checkbox';
    box.checked = state.user;
    box.dataset.key = 'user';
    box.addEventListener('change', () => this.host.apply(`user ${box.checked ? 1 : 0}`));
    manual.append(box, make('span', '', say('manualText')));
    body.append(manual);
    if (state.user) {
      const text = make('input', 'ep-text');
      text.type = 'text';
      text.maxLength = 40;
      text.value = state.text;
      text.dataset.key = 'text';
      text.setAttribute('aria-label', say('manualText'));
      // (TextInputField's textEditingFinished: Enter, or the field left)
      const finish = () => {
        if (text.value !== state.text) this.host.apply(`text ${text.value.replace(/[\r\n]+/g, ' ')}`);
      };
      text.addEventListener('change', finish);
      text.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        event.stopPropagation();
        finish();
      });
      body.append(text);
    }

    body.append(make('span', 'ep-label', say('position')));
    body.append(this.choices('capoPosition', 'placement', [[0, say('above')], [1, say('below')]], state.placement, 'ep-seg'));
    return body;
  }

  // --- Item L10i10: the string tunings' popup: the presets and the number of strings, then each string from the highest
  // ("1") in two columns, down the first and then the second: the eye that shows it in the score, its number in a
  // circle, and its pitch, typed or a semitone up and down

  private tunings(state: TuningsPopupState): HTMLElement {
    const body = make('div', 'ep-tunings');
    const custom = say('custom');
    const presetLabel = make('label', 'ep-label', say('presets'));
    const presets = make('select', 'ep-select');
    presets.id = 'ep-tunings-preset';
    presets.dataset.key = 'preset';
    presetLabel.htmlFor = presets.id;
    const list = presetList(state, custom);
    for (const preset of list) presets.add(new Option(preset.name, preset.name));
    // (indexOfText: none chosen when the element's preset is not in the list)
    presets.selectedIndex = list.findIndex((preset) => preset.name === currentPreset(state, custom));
    presets.disabled = !list.length;
    presets.addEventListener('change', () => {
      const args = presetChange(state, presets.value, custom);
      if (args) this.host.apply(args);
    });
    const count = make('select', 'ep-select ep-count');
    count.dataset.key = 'count';
    count.setAttribute('aria-label', say('numberOfStrings'));
    const counts = numbersOfStrings(state);
    for (const n of counts) count.add(new Option(countedForm(STRINGS_COUNT[lang], n).replace('%n', String(n)), String(n)));
    count.selectedIndex = counts.indexOf(state.count);
    count.disabled = !counts.length;
    count.addEventListener('change', () => {
      const args = countChange(state, Number(count.value));
      if (args) this.host.apply(args);
    });
    const choices = make('div', 'ep-tuning-row');
    choices.append(presets, count);
    body.append(presetLabel, choices);

    const strings = make('div', 'ep-tuning-strings');
    strings.setAttribute('role', 'group');
    strings.setAttribute('aria-label', say('strings'));
    const total = state.strings.length;
    strings.style.gridTemplateRows = `repeat(${Math.ceil(total / 2)}, auto)`;
    for (let row = 0; row < total; row++) {
      const [pitch, flat, shown] = state.strings[total - row - 1];
      const name = POPUP_TEXTS.stringOf[lang].replace('%1', String(row + 1));
      const cell = make('div', 'ep-tuning');
      const eye = make('button', 'ep-eye');
      eye.type = 'button';
      eye.dataset.key = `eye-${row}`;
      eye.innerHTML = shown ? EYE_OPEN : EYE_CLOSED;
      eye.setAttribute('aria-label', `${name}, ${say(shown ? 'visible' : 'hidden')}`);
      eye.title = eye.getAttribute('aria-label')!;
      eye.addEventListener('click', () => this.host.apply(visibleChange(state, row)));
      const number = make('span', 'ep-string-number', String(row + 1));
      number.setAttribute('aria-hidden', 'true');
      cell.append(eye, number, this.pitchField(state, row, name, pitch, flat, custom));
      strings.append(cell);
    }
    body.append(strings);
    return body;
  }

  /** A string's pitch (IncrementalPropertyControl): typed and kept with Enter or when left, a semitone up or down by its
   *  buttons and by the arrows up and down; a text that is not a pitch shows the string's pitch again */
  private pitchField(state: TuningsPopupState, row: number, name: string, pitch: number, flat: boolean, custom: string): HTMLElement {
    const field = make('div', 'ep-pitch');
    const input = make('input', 'ep-pitch-text');
    input.type = 'text';
    input.value = valueText(pitch, flat);
    input.dataset.key = `value-${row}`;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('role', 'spinbutton');
    input.setAttribute('aria-label', name);
    input.setAttribute('aria-valuenow', String(pitch));
    input.setAttribute('aria-valuetext', input.value);
    input.setAttribute('aria-valuemin', '0');
    input.setAttribute('aria-valuemax', '127');
    // (Enter and then the change event of the same text: one change; the reply draws the field again)
    let sent = '';
    const set = (text: string) => {
      const args = valueChange(state, row, text, custom);
      if (!args) input.value = valueText(pitch, flat);
      else if (args && args !== sent) {
        sent = args;
        this.host.apply(args);
      }
    };
    input.addEventListener('change', () => set(input.value));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') set(input.value);
      else if (event.key === 'ArrowUp' && pitch < 127) set(stepText(pitch, true));
      else if (event.key === 'ArrowDown' && pitch > 0) set(stepText(pitch, false));
      else return;
      // (not the score's shortcuts)
      event.preventDefault();
      event.stopPropagation();
    });
    const steps = make('span', 'ep-steps');
    for (const up of [true, false]) {
      const step = make('button', 'ep-step');
      step.type = 'button';
      step.tabIndex = -1;
      step.setAttribute('aria-hidden', 'true');
      step.innerHTML = up ? ARROW_UP : ARROW_DOWN;
      step.disabled = up ? pitch >= 127 : pitch <= 0;
      step.addEventListener('click', () => set(stepText(pitch, up)));
      steps.append(step);
    }
    field.append(input, steps);
    return field;
  }

  // --- Item L10i11: the staff visibility popup: "Hide empty staves" and the system's number, with Reset all at their
  // right; then each part with its eye, opened by its arrow (a part of more than one staff) to its staves, each with its
  // eye. An eye that cannot change (a staff its notes show, or the system's only one) is off.

  private staves(state: StavesPopupState): HTMLElement {
    const body = make('div', 'ep-staves');
    const head = make('div', 'ep-staves-head');
    const titles = make('div', 'ep-staves-titles');
    const title = make('span', 'ep-title', say('hideEmptyStaves'));
    title.id = 'ep-staves-title';
    titles.append(title, make('span', 'ep-sub', POPUP_TEXTS.systemOf[lang].replace('%1', String(state.system))));
    const reset = make('button', 'ep-icon');
    reset.type = 'button';
    reset.dataset.key = 'reset';
    reset.innerHTML = UNDO;
    reset.setAttribute('aria-label', say('resetAll'));
    reset.title = say('resetAll');
    reset.disabled = !state.canResetAll;
    reset.addEventListener('click', () => this.host.apply('reset'));
    head.append(titles, reset);

    const list = make('ul', 'ep-tree');
    list.setAttribute('aria-labelledby', title.id);
    let staffIndex = 0;
    state.parts.forEach(([name, shown, canChange, staves], part) => {
      const many = staves.length > 1;
      const open = many && this.expanded.has(part);
      const toggle = () => {
        if (open) this.expanded.delete(part);
        else this.expanded.add(part);
        this.render(state, this.drawn);
        this.position();
      };
      const item = make('li', '');
      item.append(this.visibilityRow(name, shown, canChange, `part-${part}`, `part ${part}`, many ? { open, toggle } : null));
      const first = staffIndex;
      staffIndex += staves.length;
      if (open) {
        const group = make('ul', 'ep-tree-staves');
        staves.forEach(([staffName, staffShown, staffChange], at) => {
          const row = make('li', '');
          row.append(this.visibilityRow(staffName, staffShown, staffChange, `staff-${first + at}`, `staff ${first + at}`, null, true));
          group.append(row);
        });
        item.append(group);
      }
      list.append(item);
    });
    body.append(head, list);
    return body;
  }

  /** A row of the tree (VisibilityControls): the eye, which shows or hides it in the system ("<what> 0|1"), the arrow
   *  that opens or closes a part (`expand` null: none, its room kept), and its name, a part's bold while shown */
  private visibilityRow(
    name: string,
    shown: boolean,
    canChange: boolean,
    key: string,
    what: string,
    expand: { open: boolean; toggle: () => void } | null,
    staff = false,
  ): HTMLElement {
    const row = make('div', staff ? 'ep-row ep-row-staff' : 'ep-row');
    if (!shown) row.classList.add('ep-row-hidden');
    const eye = make('button', 'ep-eye');
    eye.type = 'button';
    eye.dataset.key = `eye-${key}`;
    eye.innerHTML = shown ? EYE_OPEN : EYE_CLOSED;
    eye.setAttribute('aria-label', `${name}, ${say(shown ? 'visible' : 'hidden')}`);
    eye.title = eye.getAttribute('aria-label')!;
    eye.disabled = !canChange;
    // (EmptyStavesVisibilityModel::setData is given the visibility the eye shows, VisibilityBox's: a staff shown is set to
    // be hidden when empty, 1, and a hidden one to be always shown, 0)
    eye.addEventListener('click', () => this.host.apply(`${what} ${shown ? 1 : 0}`));
    const arrow = make(expand ? 'button' : 'span', 'ep-arrow');
    if (expand && arrow instanceof HTMLButtonElement) {
      arrow.type = 'button';
      arrow.dataset.key = `arrow-${key}`;
      arrow.innerHTML = expand.open ? ARROW_OPEN : ARROW_RIGHT;
      arrow.setAttribute('aria-expanded', String(expand.open));
      arrow.setAttribute('aria-label', `${say(expand.open ? 'collapse' : 'expand')}: ${name}`);
      arrow.title = say(expand.open ? 'collapse' : 'expand');
      arrow.addEventListener('click', expand.toggle);
    } else arrow.setAttribute('aria-hidden', 'true');
    row.append(eye, arrow, make('span', 'ep-row-name', name));
    return row;
  }

  // --- Item L10i12: the sound flag popup: the speaker, the track's sound and the menu (Reset to default sound, Allow
  // multiple selection, Apply selection to all staves), off with no option; then the sound's presets ("Modify sound")
  // and playing techniques, which MS Basic has not: the text that says so (MuseSoundsParams' noOptionsLabel)

  private sound(state: SoundPopupState): HTMLElement {
    const body = make('div', 'ep-sound');
    const head = make('div', 'ep-sound-head');
    const icon = make('span', 'ep-sound-icon');
    icon.innerHTML = AUDIO;
    const title = make('span', 'ep-title ep-sound-title', state.title);
    title.title = state.title;
    const menu = make('button', 'ep-icon');
    menu.type = 'button';
    menu.innerHTML = MORE;
    menu.setAttribute('aria-label', say('soundMenu'));
    menu.title = say('soundMenu');
    menu.disabled = true;
    head.append(icon, title, menu);
    body.append(head, make('p', 'ep-sound-none', say('soundNoOptions')));
    return body;
  }

  // --- Item L10i12: the partial tie popup: a row for each place the tie goes to (the next note, a repeat's start, a
  // volta, a coda...), its check on when the tie goes there; a row toggles it

  private tie(state: TiePopupState): HTMLElement {
    const list = make('div', 'ep-tie');
    list.setAttribute('role', 'menu');
    const rows = state.items.map(([id, title, on], index) => {
      const row = make('button', 'ep-tie-row');
      row.type = 'button';
      row.setAttribute('role', 'menuitemcheckbox');
      row.setAttribute('aria-checked', String(on));
      row.dataset.key = `jump-${id}`;
      row.tabIndex = index === 0 ? 0 : -1;
      const check = make('span', 'ep-tie-check');
      if (on) check.innerHTML = CHECK;
      row.append(check, make('span', 'ep-tie-title', tieTitle(title)));
      row.addEventListener('click', () => this.host.apply(`jump ${id}`));
      return row;
    });
    // (one stop of Tab, the arrows up and down along the rows, Enter and Space toggle: the list's navigation panel)
    list.addEventListener('keydown', (event) => {
      const at = rows.indexOf(event.target as HTMLButtonElement);
      if (at < 0) return;
      let next = at;
      if (event.key === 'ArrowUp') next = (at + rows.length - 1) % rows.length;
      else if (event.key === 'ArrowDown') next = (at + 1) % rows.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = rows.length - 1;
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        rows[at].click();
        return;
      } else return;
      event.preventDefault();
      event.stopPropagation();
      for (const row of rows) row.tabIndex = -1;
      rows[next].tabIndex = 0;
      rows[next].focus();
    });
    list.append(...rows);
    return list;
  }

  /** A row of radio buttons as one switch (FlatRadioButtonList, and the harp's RoundedRadioButtons): one stop of Tab, the
   *  arrows move along it, Enter and Space choose */
  private choices(
    label: keyof typeof POPUP_TEXTS,
    what: string,
    list: [number, string][],
    value: number,
    className: string,
  ): HTMLElement {
    const group = make('div', className);
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', say(label));
    const buttons = list.map(([choice, text]) => {
      const button = make('button', 'ep-choice', text);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(choice === value));
      button.tabIndex = choice === value ? 0 : -1;
      button.dataset.key = `${what}-${choice}`;
      button.addEventListener('click', () => {
        if (choice !== value) this.host.apply(`${what} ${choice}`);
      });
      return button;
    });
    if (!buttons.some((button) => button.tabIndex === 0)) buttons[0].tabIndex = 0;
    group.addEventListener('keydown', (event) => {
      const at = buttons.indexOf(event.target as HTMLButtonElement);
      if (at < 0) return;
      let next = at;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (at + buttons.length - 1) % buttons.length;
      else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % buttons.length;
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        buttons[at].click();
        return;
      } else return;
      event.preventDefault();
      event.stopPropagation();
      for (const button of buttons) button.tabIndex = -1;
      buttons[next].tabIndex = 0;
      buttons[next].focus();
    });
    group.append(...buttons);
    return group;
  }

  /** The harp's above its staves (or below them, when there is no room in the view above: HarpPedalPopup's
   *  updatePosition, 12 pixels away), centred on it; item L10i11: the staff visibility indicator's below it, 4 pixels
   *  away (above it without room in the view: PreferBelow), centred on it; the capo's and the string tunings' at its right (PreferRight; at its
   *  left without room), centred on it at the height the capo's has when on (360) or off (160) at least, and the string
   *  tunings' 360 (their updatePosition), so it does not jump as it grows; item L10i12, the sound flag's above its icon
   *  (under it without room), centred on it, and the partial tie's from the start note's left, above or under the point
   *  dialogPosition gives as the tie is up or down. Inside the
   *  pages, and inside the view where it fits. */
  private position(): void {
    const place = this.place;
    const pages = this.el.parentElement;
    if (!place || !pages || !this.state) return;
    const scroller = pages.parentElement;
    // (no taller than the view, a phone's: its controls scroll inside it then)
    // (the staff visibility popup's at most 600: its contentHeight)
    const most = this.state.type === 'staves' ? 600 : Infinity;
    this.el.style.maxHeight = scroller ? `${Math.min(most, Math.max(120, scroller.clientHeight - 8))}px` : '';
    const { offsetWidth: width, offsetHeight: height } = this.el;
    const viewLeft = scroller ? scroller.scrollLeft - pages.offsetLeft : 0;
    const viewTop = scroller ? scroller.scrollTop - pages.offsetTop : 0;
    const viewWidth = scroller ? scroller.clientWidth : pages.scrollWidth;
    const viewHeight = scroller ? scroller.clientHeight : pages.scrollHeight;
    const gap = 12;
    let left: number;
    let top: number;
    if (this.state.type === 'tie') {
      // (PartialTiePopup's updatePosition: from the start note's left, above the point for a tie up, else under it)
      const at = place.at ?? { left: place.left, top: place.top + place.height };
      left = at.left;
      top = this.state.up ? at.top - height : at.top;
    } else if (this.state.type === 'sound') {
      // (SoundFlagPopup: centred on the icon, PreferAbove: under it without room in the view above)
      const above = place.top - 4 - height;
      top = above < viewTop ? place.top + place.height + 4 : above;
      left = place.left + place.width / 2 - width / 2;
    } else if (this.state.type === 'staves') {
      const below = place.top + place.height + 4;
      const above = place.top - 4 - height;
      top = below + height > viewTop + viewHeight && above >= viewTop ? above : below;
      left = place.left + place.width / 2 - width / 2;
    } else if (this.state.type === 'harp') {
      const staff = place.staff ?? { top: place.top, height: place.height };
      const above = Math.min(place.top, staff.top) - gap - height;
      const below = Math.max(place.top + place.height, staff.top + staff.height) + gap;
      top = above < viewTop ? below : above;
      left = place.left + place.width / 2 - width / 2;
    } else {
      // (the string tunings' as tall as 360 at least too: StringTuningsPopup's updatePosition)
      const tall = Math.max(height, this.state.type === 'capo' && !this.state.on ? 160 : 360);
      top = place.top + place.height / 2 - tall / 2;
      left = place.left + place.width + gap;
      if (left + width > viewLeft + viewWidth && place.left - gap - width >= viewLeft) left = place.left - gap - width;
      // (inside the view, top first)
      top = Math.max(viewTop + 4, Math.min(top, viewTop + viewHeight - height - 4));
    }
    // Inside the view where it fits (repositionWindowIfNeed), and inside the pages
    left = Math.max(viewLeft + 4, Math.min(left, viewLeft + viewWidth - width - 4));
    left = Math.min(Math.max(0, left), Math.max(0, pages.scrollWidth - width));
    top = Math.max(0, top);
    this.el.style.left = `${Math.round(left)}px`;
    this.el.style.top = `${Math.round(top)}px`;
  }
}
