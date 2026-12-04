// Quiálteras > Outro... (item L9f2): MuseScore's "Create tuplet" dialog (TupletDialog, tupletdialog.ui), opened by the
// action "tuplet-dialog" (NotationActionController::openTupletOtherDialog). Its Type group has the ratio, two spin boxes
// (1 to 9999; 3 and 2 at first); its Format group has the number (Number, Ratio or None) and the bracket (Auto, Bracket
// or None), which start as the score's style has them (defaultToStyleSettings). OK does "custom-tuplet" with the
// choice (TupletDialog::apply) and closes it; Cancel and Esc close it. The desktop dialog has no Apply button.
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';

/** What the engine's action gives for the dialog: "othertupletdialog <number> <bracket>", the style's tuplet number
 *  and bracket types as the enums' values (TupletNumberType, TupletBracketType). */
export type TupletDefaults = { number: number; bracket: number };

export function parseTupletDialog(dialog: string): TupletDefaults | null {
  const found = /^othertupletdialog ([0-2]) ([0-2])$/.exec(dialog);
  return found ? { number: Number(found[1]), bracket: Number(found[2]) } : null;
}

const MIN = 1;
const MAX = 9999;

let counter = 0;

/** Opens the dialog; `apply` gets the args of "custom-tuplet": "<actual> <normal> <number> <bracket>" (leveedit.cpp).
 *  Focus goes back to where it was (the score) when it closes. */
export async function openTupletDialog(defaults: TupletDefaults, apply: (args: string) => void): Promise<void> {
  const { TUPLET_DIALOG: text } = await import('./tupletData');
  const word = (key: keyof typeof text): string => text[key][lang];
  const id = `tuplet-${++counter}`;
  document.getElementById('tuplet-dlg')?.remove();

  const dialog = makeDialog('tuplet-dlg', word('title'));
  const radios = (name: string, labelledBy: string[], choices: [string, string][], value: number): HTMLElement => {
    const group = document.createElement('div');
    group.className = 'dlg-field';
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', labelledBy.join(' '));
    const head = document.createElement('span');
    head.id = labelledBy[labelledBy.length - 1];
    head.textContent = name;
    group.append(head);
    choices.forEach(([key, label], at) => {
      const row = document.createElement('label');
      row.className = 'dlg-check';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `${id}-${key.replace(/\d+$/, '')}`;
      input.dataset.tuplet = key;
      input.checked = at === value;
      const span = document.createElement('span');
      span.textContent = label;
      row.append(input, span);
      group.append(row);
    });
    return group;
  };

  const section = (title: string, titleId: string, ...content: HTMLElement[]): HTMLElement => {
    const sec = document.createElement('section');
    sec.className = 'dlg-sec';
    sec.setAttribute('aria-labelledby', titleId);
    const h3 = document.createElement('h3');
    h3.id = titleId;
    h3.textContent = title;
    sec.append(h3, ...content);
    return sec;
  };

  // Type: the ratio, "3 / 2"
  const number = (value: number, label: string): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = String(MIN);
    input.max = String(MAX);
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = String(value);
    input.setAttribute('aria-label', label);
    return input;
  };
  const actual = number(3, word('ratio').replace(/:\s*$/, ''));
  actual.id = `${id}-actual`;
  const normal = number(2, `${word('ratio').replace(/:\s*$/, '')} /`);
  const ratioLabel = document.createElement('label');
  ratioLabel.htmlFor = actual.id;
  ratioLabel.textContent = word('ratio');
  const slash = document.createElement('span');
  slash.className = 'dlg-unit';
  slash.setAttribute('aria-hidden', 'true');
  slash.textContent = '/';
  const ratio = document.createElement('div');
  ratio.className = 'dlg-num dlg-ratio';
  ratio.append(ratioLabel, actual, slash, normal);

  // Format: the number and the bracket, side by side
  const numbers = radios(
    word('number'),
    [`${id}-format`, `${id}-number`],
    [
      ['number0', word('number')],
      ['number1', word('numberRatio')],
      ['number2', word('numberNone')],
    ],
    defaults.number,
  );
  const brackets = radios(
    word('bracket'),
    [`${id}-format`, `${id}-bracket`],
    [
      ['bracket0', word('bracketAuto')],
      ['bracket1', word('bracket')],
      ['bracket2', word('bracketNone')],
    ],
    defaults.bracket,
  );
  const formats = document.createElement('div');
  formats.className = 'dlg-tuplet-formats';
  formats.append(numbers, brackets);

  dialog.body.append(section(word('type'), `${id}-type`, ratio), section(word('format'), `${id}-format`, formats));

  const ok = button(t('ok'), 'btn primary');
  ok.id = 'tuplet-ok';
  dialog.foot.append(dialog.cancel, ok);

  /** A spin box keeps its value in range, and the last one it had when it is not a number (QSpinBox). */
  const inRange = (input: HTMLInputElement, was: number): number => {
    const value = Math.round(Number(input.value));
    return input.value.trim() === '' || Number.isNaN(value) ? was : Math.min(MAX, Math.max(MIN, value));
  };
  const last = new Map<HTMLInputElement, number>([
    [actual, 3],
    [normal, 2],
  ]);
  for (const input of [actual, normal]) {
    input.addEventListener('change', () => {
      const value = inRange(input, last.get(input)!);
      last.set(input, value);
      input.value = String(value);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        ok.click();
      }
    });
  }
  const chosen = (kind: 'number' | 'bracket'): number => {
    const input = dialog.el.querySelector<HTMLInputElement>(`input[data-tuplet^="${kind}"]:checked`);
    return Number(input?.dataset.tuplet?.slice(kind.length) ?? 0);
  };
  ok.addEventListener('click', () => {
    const args = [inRange(actual, last.get(actual)!), inRange(normal, last.get(normal)!), chosen('number'), chosen('bracket')].join(' ');
    dialog.el.close();
    apply(args);
  });

  dialog.el.addEventListener('close', () => dialog.el.remove());
  document.body.append(dialog.el);
  dialog.el.showModal();
  actual.focus();
  actual.select();
}
