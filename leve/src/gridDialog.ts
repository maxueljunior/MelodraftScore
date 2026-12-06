// "Configure grid" > Edit grid (item L9r19): MuseScore's EditGridSizeDialog, which the Inspector's Appearance section
// opens (the Inspector, item L10h, calls it by the page command "edit-grid-size"). Two spin boxes, "1 / N sp", 1 to 20
// in whole numbers, for the horizontal and the vertical grid: the least an element or a grip moves by, by the keys or by
// the mouse with "Snap to grid" (NotationConfiguration::gridSizeSpatium). OK keeps them (EditGridSizeDialogModel::apply)
// and closes; Cancel and Esc close it.
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';

export const GRID_MIN = 1;
export const GRID_MAX = 20;

export type GridSize = { horizontal: number; vertical: number };

/** Opens the dialog on the grid kept now; `apply` gets the one OK keeps. Focus goes back to where it was when it closes. */
export async function openGridDialog(current: GridSize, apply: (size: GridSize) => void): Promise<void> {
  const { GRID_DIALOG: text } = await import('./gridData');
  const word = (key: keyof typeof text): string => text[key][lang];
  document.getElementById('grid-dlg')?.remove();
  const dialog = makeDialog('grid-dlg', word('title'));

  const row = (key: 'horizontal' | 'vertical', value: number): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `grid-${key}`;
    input.min = String(GRID_MIN);
    input.max = String(GRID_MAX);
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = String(value);
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = word(key);
    const slash = document.createElement('span');
    slash.className = 'dlg-unit';
    slash.textContent = '1 /';
    const unit = document.createElement('span');
    unit.className = 'dlg-unit';
    unit.textContent = word('sp');
    const line = document.createElement('div');
    line.className = 'dlg-num dlg-grid-row';
    const control = document.createElement('div');
    control.className = 'dlg-grid-control';
    control.append(slash, input, unit);
    line.append(label, control);
    dialog.body.append(line);
    return input;
  };
  const horizontal = row('horizontal', current.horizontal);
  const vertical = row('vertical', current.vertical);
  const ok = button(t('ok'), 'btn primary');
  ok.id = 'grid-ok';
  dialog.foot.append(dialog.cancel, ok);

  /** A spin box keeps its value in range, and the last one it had when it is not a number (QSpinBox). */
  const last = new Map<HTMLInputElement, number>([
    [horizontal, current.horizontal],
    [vertical, current.vertical],
  ]);
  const inRange = (input: HTMLInputElement): number => {
    const value = Math.round(Number(input.value));
    return input.value.trim() === '' || Number.isNaN(value) ? last.get(input)! : Math.min(GRID_MAX, Math.max(GRID_MIN, value));
  };
  for (const input of [horizontal, vertical]) {
    input.addEventListener('change', () => {
      const value = inRange(input);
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
  ok.addEventListener('click', () => {
    const size = { horizontal: inRange(horizontal), vertical: inRange(vertical) };
    dialog.el.close();
    apply(size);
  });

  dialog.el.addEventListener('close', () => dialog.el.remove());
  document.body.append(dialog.el);
  dialog.el.showModal();
  horizontal.focus();
  horizontal.select();
}
