// Item L10g5: MuseScore's PalettePropertiesDialog and PaletteCellPropertiesDialog: the name, a group of numbers (each
// a spin box with its range and step: PalettePropertyItem, two to a row) and a check box. As on the desktop, each change
// shows at once in the palette (the models' setConfig); Cancel, Esc and the close cross put back what there was
// (reject), OK keeps it.
import { button, makeDialog } from './dialog';
import { t } from './i18n';

export interface PropertyNumber {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The unit after the box ("sp") */
  unit?: string;
}

export interface PropertyValues {
  name: string;
  numbers: number[];
  checked: boolean;
}

export interface PropertiesDialog {
  id: string;
  title: string;
  nameLabel: string;
  name: string;
  groupLabel: string;
  numbers: PropertyNumber[];
  checkLabel: string;
  checked: boolean;
  /** Each change, and the first values again on Cancel */
  apply: (values: PropertyValues) => void;
  /** The dialog closed */
  closed?: () => void;
}

/** A number in the spin box's range, rounded to its step's decimals; the last one it had when it is not a number */
function inRange(input: HTMLInputElement, spec: PropertyNumber, last: number): number {
  const value = Number(input.value.replace(',', '.'));
  if (input.value.trim() === '' || Number.isNaN(value)) return last;
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  const factor = 10 ** Math.max(decimals, 2);
  return Math.min(spec.max, Math.max(spec.min, Math.round(value * factor) / factor));
}

export function openPropertiesDialog(spec: PropertiesDialog): void {
  document.getElementById(spec.id)?.remove();
  const dialog = makeDialog(spec.id, spec.title);
  dialog.el.classList.add('pal-props');
  const first: PropertyValues = { name: spec.name, numbers: spec.numbers.map((n) => n.value), checked: spec.checked };
  let current: PropertyValues = { ...first, numbers: [...first.numbers] };
  let kept = false;
  const changed = () => JSON.stringify(current) !== JSON.stringify(first);

  const nameLabel = document.createElement('label');
  nameLabel.className = 'pal-props-label';
  nameLabel.htmlFor = `${spec.id}-name`;
  nameLabel.textContent = spec.nameLabel;
  const name = document.createElement('input');
  name.type = 'text';
  name.id = `${spec.id}-name`;
  name.className = 'pal-props-name';
  name.autocomplete = 'off';
  name.value = spec.name;

  const group = document.createElement('fieldset');
  group.className = 'pal-props-group';
  const legend = document.createElement('legend');
  legend.className = 'pal-props-label';
  legend.textContent = spec.groupLabel;
  group.append(legend);
  const inputs = spec.numbers.map((number, i) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `${spec.id}-n${i}`;
    input.min = String(number.min);
    input.max = String(number.max);
    input.step = String(number.step);
    input.inputMode = Number.isInteger(number.step) && number.min >= 0 ? 'numeric' : 'decimal';
    input.value = String(number.value);
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = number.label;
    const box = document.createElement('div');
    box.className = 'dlg-num';
    box.append(input);
    if (number.unit) {
      const unit = document.createElement('span');
      unit.className = 'dlg-unit';
      unit.textContent = number.unit;
      box.append(unit);
    }
    const item = document.createElement('div');
    item.className = 'pal-props-item';
    item.append(label, box);
    group.append(item);
    return input;
  });

  const check = document.createElement('label');
  check.className = 'dlg-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = `${spec.id}-check`;
  box.checked = spec.checked;
  const text = document.createElement('span');
  text.textContent = spec.checkLabel;
  check.append(box, text);
  dialog.body.append(nameLabel, name, group, check);

  const ok = button(t('ok'), 'btn primary');
  ok.id = `${spec.id}-ok`;
  dialog.foot.append(dialog.cancel, ok);

  const update = () => {
    const next: PropertyValues = {
      name: name.value,
      numbers: inputs.map((input, i) => inRange(input, spec.numbers[i], current.numbers[i])),
      checked: box.checked,
    };
    inputs.forEach((input, i) => {
      if (Number(input.value) !== next.numbers[i]) input.value = String(next.numbers[i]);
    });
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    current = next;
    spec.apply(current);
  };
  name.addEventListener('change', update);
  for (const input of inputs) {
    input.addEventListener('change', update);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        ok.click();
      }
    });
  }
  name.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      ok.click();
    }
  });
  box.addEventListener('change', update);
  ok.addEventListener('click', () => {
    update();
    kept = true;
    dialog.el.close();
  });
  dialog.el.addEventListener('close', () => {
    // (PalettePropertiesModel::reject: what there was, put back)
    if (!kept && changed()) spec.apply(first);
    dialog.el.remove();
    spec.closed?.();
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  name.focus();
  name.select();
}
