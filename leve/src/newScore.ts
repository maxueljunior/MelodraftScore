// File > New (item L10a): MuseScore's NewScoreDialog. Its first page chooses the instruments (the Instruments dialog,
// instrumentsDialog.ts, in its New score mode: ChooseInstrumentsAndTemplatesPage's "Choose instruments"); its second,
// "Additional score information" (ScoreInfoPage), is made here: the score options of AdditionalInfoView (key
// signature, time signature, tempo, measures) with AdditionalInfoModel's defaults and ranges, and the general info of
// GeneralInfoView (title, composer, subtitle, lyricist, copyright). Done gives the options as NewScoreModel::
// parseOptions reads them, in the JSON the engine's leve_new_score takes. The desktop shows each score option as a
// button that opens a popup; here they are open on the page (decision of item L10a). Item L10a2: the first page's tab
// "Create from template" (newScoreTemplates.ts) gives a template instead of the instruments, and the dialog opens on the
// tab the last new score was made from. Downloaded the first time it opens.
import './newScore.css';
import { lang } from './i18n';
import { showInstrumentsDialog, type InstrumentsChoice, type TemplateChoice } from './instrumentsDialog';
import { templatePage, type TemplateSource } from './newScoreTemplates';
import { NEW_SCORE_KEYS, NEW_SCORE_TEMPO, NEW_SCORE_TEXTS } from './newScoreData';
import type { InstrumentsCatalog } from './protocol';

/** What Done gives: the score's title (its name until saved), the options for the engine, and (item L10a2) whether it
 *  is made from a template (NewScoreModel::createScore: isScoreCreatedFromInstruments). */
export interface NewScoreChoice {
  title: string;
  options: string;
  fromTemplate: boolean;
}

/** AdditionalInfoModel's ranges and lists */
const TIMESIG_NUMERATOR = [1, 63] as const;
const DENOMINATORS = [1, 2, 4, 8, 16, 32, 64, 128];
const TEMPO_RANGE = [20, 400] as const;
const MEASURES_RANGE = [1, 9999] as const;
/** AdditionalInfoModel::tempoNotes, in its order: the engine's beat (0 a whole note to 4 a 16th), the dot, the icon */
const TEMPO_NOTES: { beat: number; dot: boolean; icon: string; name: keyof typeof NEW_SCORE_TEMPO }[] = [
  { beat: 4, dot: false, icon: 'i-n16', name: '16th note' },
  { beat: 4, dot: true, icon: 'i-n16', name: 'Dotted 16th note' },
  { beat: 3, dot: false, icon: 'i-n8', name: 'Eighth note' },
  { beat: 3, dot: true, icon: 'i-n8', name: 'Dotted eighth note' },
  { beat: 2, dot: false, icon: 'i-n4', name: 'Quarter note' },
  { beat: 2, dot: true, icon: 'i-n4', name: 'Dotted quarter note' },
  { beat: 1, dot: false, icon: 'i-n2', name: 'Half note' },
  { beat: 1, dot: true, icon: 'i-n2', name: 'Dotted half note' },
  { beat: 0, dot: false, icon: 'i-n1', name: 'Whole note' },
];
/** TimeSignatureType: Fraction, Common (4/4) and Cut (2/2), as the model gives their fractions */
const TIMESIG_TYPES = [
  { type: 0, name: '' },
  { type: 1, name: 'common', fraction: [4, 4] },
  { type: 2, name: 'cut', fraction: [2, 2] },
] as const;

let serial = 0;

/** Opens the dialog; null when it was cancelled. The keyboard goes back to `opener` when it closes. */
export async function showNewScoreDialog(
  catalog: InstrumentsCatalog,
  opener: HTMLElement | null,
  templates: TemplateSource,
  fromTemplate: boolean,
): Promise<NewScoreChoice | null> {
  const word = (key: keyof typeof NEW_SCORE_TEXTS): string => NEW_SCORE_TEXTS[key][lang];
  const id = (name: string) => `ns-${name}-${serial}`;
  serial += 1;

  const page = document.createElement('div');
  const heading = document.createElement('h3');
  heading.className = 'ns-heading';
  heading.textContent = word('additional');
  heading.tabIndex = -1;

  // --- AdditionalInfoView: the score options
  const options = document.createElement('div');
  options.className = 'ns-options';
  options.setAttribute('role', 'group');
  options.setAttribute('aria-label', word('options'));
  const group = (title: string): HTMLFieldSetElement => {
    const set = document.createElement('fieldset');
    set.className = 'ns-group';
    const legend = document.createElement('legend');
    legend.textContent = title;
    set.append(legend);
    options.append(set);
    return set;
  };
  const number = (name: string, label: string, value: number, [min, max]: readonly [number, number]): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'number';
    input.id = id(name);
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = String(value);
    input.setAttribute('aria-label', label);
    // A spin box keeps its value in range, and the last one it had when it is not a number (QSpinBox)
    let last = value;
    input.addEventListener('change', () => {
      const n = Math.round(Number(input.value));
      last = input.value.trim() === '' || Number.isNaN(n) ? last : Math.min(max, Math.max(min, n));
      input.value = String(last);
    });
    return input;
  };
  const select = (name: string, label: string, list: { value: string; text: string }[], chosen: string): HTMLSelectElement => {
    const box = document.createElement('select');
    box.id = id(name);
    box.setAttribute('aria-label', label);
    for (const { value, text } of list) box.add(new Option(text, value, false, value === chosen));
    return box;
  };
  const check = (label: string): [HTMLLabelElement, HTMLInputElement] => {
    const row = document.createElement('label');
    row.className = 'dlg-check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    const text = document.createElement('span');
    text.textContent = label;
    row.append(box, text);
    return [row, box];
  };
  /** TimeSignatureFraction: a numerator (1 to 63) over a denominator of the list */
  const fraction = (name: string, label: string, [n, d]: [number, number]) => {
    const line = document.createElement('div');
    line.className = 'ns-fraction';
    const numerator = number(`${name}-n`, `${label}: ${n}`, n, TIMESIG_NUMERATOR);
    const denominator = select(
      `${name}-d`,
      label,
      DENOMINATORS.map((value) => ({ value: String(value), text: String(value) })),
      String(d),
    );
    const slash = document.createElement('span');
    slash.className = 'ns-slash';
    slash.textContent = '/';
    slash.setAttribute('aria-hidden', 'true');
    line.append(numerator, slash, denominator);
    const sync = () => {
      numerator.setAttribute('aria-label', `${label}, ${numerator.value}/${denominator.value}`);
      denominator.setAttribute('aria-label', `${label}, ${numerator.value}/${denominator.value}`);
    };
    numerator.addEventListener('change', sync);
    denominator.addEventListener('change', sync);
    sync();
    return {
      line,
      value: (): [number, number] => [Number(numerator.value), Number(denominator.value)],
      enable: (on: boolean) => {
        numerator.disabled = !on;
        denominator.disabled = !on;
      },
    };
  };

  // Key signature (KeySignatureSettings): Major and Minor, and the keys of AdditionalInfoModel::keySignatureList
  const keyGroup = group(word('key'));
  const modes = document.createElement('div');
  modes.className = 'ns-seg';
  modes.setAttribute('role', 'radiogroup');
  modes.setAttribute('aria-label', word('key'));
  let minor = false;
  const modeButtons = (['major', 'minor'] as const).map((mode) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.textContent = word(mode);
    b.addEventListener('click', () => {
      minor = mode === 'minor';
      showKeys();
    });
    modes.append(b);
    return b;
  });
  modes.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    minor = !minor;
    showKeys();
    modeButtons[minor ? 1 : 0].focus();
  });
  const keyBox = select('key', word('key'), [], '0');
  keyBox.classList.add('ns-key');
  const showKeys = () => {
    const at = keyBox.selectedIndex < 0 ? 0 : keyBox.selectedIndex;
    keyBox.replaceChildren(...NEW_SCORE_KEYS.map((k, i) => new Option((minor ? k.minor : k.major)[lang], String(i))));
    keyBox.selectedIndex = at;
    modeButtons.forEach((b, i) => {
      const on = (i === 1) === minor;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  };
  showKeys();
  keyGroup.append(modes, keyBox);

  // Time signature (TimeSignatureSettings): its type, and the fraction for the first
  const timeGroup = group(word('timesig'));
  const timeName = id('timetype');
  const timeFraction = fraction('timesig', word('timesig'), [4, 4]);
  const timeRadios = TIMESIG_TYPES.map(({ type, name }) => {
    const row = document.createElement('label');
    row.className = 'dlg-check ns-radio';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = timeName;
    radio.value = String(type);
    radio.checked = type === 0;
    radio.addEventListener('change', () => timeFraction.enable(type === 0));
    row.append(radio);
    if (type === 0) {
      radio.setAttribute('aria-label', word('timesig'));
      row.append(timeFraction.line);
      // (the fraction's own fields choose it, as the popup's does when it is clicked)
      timeFraction.line.addEventListener('focusin', () => {
        if (!radio.checked) {
          radio.checked = true;
          timeFraction.enable(true);
        }
      });
    } else {
      const text = document.createElement('span');
      text.textContent = word(name as 'common' | 'cut');
      row.append(text);
    }
    timeGroup.append(row);
    return radio;
  });

  // Tempo (TempoSettings): off at first, a quarter note = 120
  const tempoGroup = group(word('tempo'));
  const [tempoRow, withTempo] = check(word('showTempo'));
  const tempoNotes = document.createElement('div');
  tempoNotes.className = 'ns-notes';
  tempoNotes.setAttribute('role', 'radiogroup');
  tempoNotes.setAttribute('aria-label', word('tempo'));
  let tempoNote = 4;
  const noteButtons = TEMPO_NOTES.map((note, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'b ic ns-note';
    b.setAttribute('role', 'radio');
    const name = NEW_SCORE_TEMPO[note.name][lang];
    b.setAttribute('aria-label', name);
    b.title = name;
    b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${note.icon}" /></svg>${note.dot ? '<svg class="i ns-dot" aria-hidden="true"><use href="#i-adot" /></svg>' : ''}`;
    b.addEventListener('click', () => {
      tempoNote = i;
      showTempo();
    });
    tempoNotes.append(b);
    return b;
  });
  tempoNotes.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    tempoNote = (tempoNote + step + TEMPO_NOTES.length) % TEMPO_NOTES.length;
    showTempo();
    noteButtons[tempoNote].focus();
  });
  const bpmLine = document.createElement('div');
  bpmLine.className = 'ns-bpm';
  const equals = document.createElement('span');
  equals.className = 'dlg-unit';
  equals.textContent = '=';
  equals.setAttribute('aria-hidden', 'true');
  const bpm = number('bpm', word('tempo'), 120, TEMPO_RANGE);
  bpmLine.append(equals, bpm);
  const showTempo = () => {
    const on = withTempo.checked;
    noteButtons.forEach((b, i) => {
      b.setAttribute('aria-checked', String(i === tempoNote));
      b.tabIndex = i === tempoNote ? 0 : -1;
      b.disabled = !on;
    });
    bpm.disabled = !on;
    bpm.setAttribute('aria-label', `${NEW_SCORE_TEMPO[TEMPO_NOTES[tempoNote].name][lang]} =`);
  };
  withTempo.addEventListener('change', showTempo);
  showTempo();
  tempoGroup.append(tempoRow, tempoNotes, bpmLine);

  // Measures (MeasuresSettings): no pickup (a quarter when it is chosen), 32 measures
  const measuresGroup = group(word('measures'));
  const [pickupRow, withPickup] = check(word('pickup'));
  const pickup = fraction('pickup', word('pickup'), [1, 4]);
  pickup.line.classList.add('ns-indent');
  pickup.enable(false);
  withPickup.addEventListener('change', () => pickup.enable(withPickup.checked));
  const countLabel = document.createElement('label');
  countLabel.className = 'ns-label';
  countLabel.textContent = word('count');
  const count = number('measures', word('count'), 32, MEASURES_RANGE);
  count.removeAttribute('aria-label');
  countLabel.htmlFor = count.id;
  const hint = document.createElement('p');
  hint.className = 'dlg-text ns-hint';
  hint.id = id('hint');
  hint.textContent = word('hint');
  count.setAttribute('aria-describedby', hint.id);
  measuresGroup.append(pickupRow, pickup.line, countLabel, count, hint);

  // --- GeneralInfoView: an empty field is its hint (GeneralInfoItem: info = text || defaultText)
  const general = document.createElement('div');
  general.className = 'ns-general';
  general.setAttribute('role', 'group');
  general.setAttribute('aria-label', word('general'));
  const field = (name: string, label: string, hintText = '', multi = false): HTMLInputElement | HTMLTextAreaElement => {
    const wrap = document.createElement('label');
    wrap.className = `dlg-field ns-field ns-${name}`;
    const caption = document.createElement('span');
    caption.textContent = label;
    const input = multi ? document.createElement('textarea') : document.createElement('input');
    if (input instanceof HTMLInputElement) input.type = 'text';
    else input.rows = 2;
    input.className = 'ns-text';
    input.placeholder = hintText;
    input.spellcheck = false;
    wrap.append(caption, input);
    general.append(wrap);
    return input;
  };
  const title = field('title', word('scoreTitle'), word('untitled'));
  const composer = field('composer', word('composer'), word('composerDefault'));
  const subtitle = field('subtitle', word('subtitle'));
  const lyricist = field('lyricist', word('lyricist'));
  const copyright = field('copyright', word('copyright'), '', true);

  page.append(heading, options, general);
  for (const input of page.querySelectorAll('input:not([type="checkbox"]):not([type="radio"])')) {
    // Enter is Done, as the desktop's dialog takes it
    input.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key !== 'Enter') return;
      event.preventDefault();
      (input as HTMLInputElement).dispatchEvent(new Event('change'));
      page.closest('dialog')?.querySelector<HTMLButtonElement>('.dlg-foot .btn.primary')?.click();
    });
  }

  const choice = await showInstrumentsDialog(catalog, opener, undefined, {
    el: page,
    focus: () => heading.focus(),
    words: {
      title: word('title'),
      choose: word('choose'),
      template: word('template'),
      back: word('back'),
      next: word('next'),
      done: word('done'),
    },
    templates: templatePage(templates),
    fromTemplate,
  });
  if (!choice || typeof choice === 'string') return null;
  return { title: title.value || word('untitled'), options: optionsOf(choice), fromTemplate: 'template' in choice };

  /** NewScoreModel::parseOptions, as leve_new_score takes it; from a template (item L10a2), the template's index in
   *  the list instead of the instruments (the worker gives the engine its file) */
  function optionsOf(chosen: InstrumentsChoice | TemplateChoice): string {
    const instruments: InstrumentsChoice = 'template' in chosen ? { instruments: [], order: '', customized: false } : chosen;
    const type = Number(timeRadios.find((r) => r.checked)?.value ?? 0);
    const key = NEW_SCORE_KEYS[Math.max(0, keyBox.selectedIndex)];
    const note = TEMPO_NOTES[tempoNote];
    const typed = TIMESIG_TYPES.find((t) => t.type === type);
    return JSON.stringify({
      title: title.value || word('untitled'),
      subtitle: subtitle.value,
      composer: composer.value || word('composerDefault'),
      lyricist: lyricist.value,
      copyright: copyright.value,
      instruments: instruments.instruments.map(({ instrument, soloist }) => ({ instrument, soloist })),
      order: instruments.order,
      customized: instruments.customized,
      key: key.key,
      atonal: key.atonal,
      timesig: typed && 'fraction' in typed ? [...typed.fraction] : timeFraction.value(),
      timesigType: type,
      measures: Number(count.value),
      pickup: withPickup.checked ? pickup.value() : null,
      tempo: withTempo.checked ? { bpm: Number(bpm.value), beat: note.beat, dot: note.dot } : null,
      ...('template' in chosen ? { template: chosen.template } : {}),
    });
  }
}
