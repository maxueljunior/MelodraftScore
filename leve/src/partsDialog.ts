// File > Parts (item L7 of docs/LEVE.md): MuseScore's PartsDialog (PartsDialog.qml, PartListModel), in the app's
// dialog style. It lists the score's parts and, for each instrument that has none, the part MuseScore would make
// (potentialExcerpts), in MuseScore's order (sortExcerpts); "Open selected" and "Open all" open them, each in a tab.
// Making, renaming, duplicating, resetting and deleting parts is editing, which the engine cannot do yet: shown, off,
// with the reason. Downloaded the first time the dialog opens.
import { button, makeDialog } from './dialog';
import { t } from './i18n';
import type { PartsState } from './protocol';

/** Opens the dialog for the parts `parts`; `open` gets the parts chosen, by their indices in `parts.excerpts`, in
 *  the order of the dialog's rows. The keyboard goes back to `opener` when it closes. */
export function showPartsDialog(parts: PartsState, opener: HTMLElement | null, open: (excerpts: number[]) => void): void {
  if (document.getElementById('parts-dlg')) return;
  const dialog = makeDialog('parts-dlg', t('partsTitle'));
  dialog.el.classList.add('dlg-parts');

  const help = document.createElement('p');
  help.className = 'dlg-text dlg-lead';
  help.textContent = t('partsHelp');

  const sec = document.createElement('section');
  sec.className = 'dlg-sec';
  sec.setAttribute('aria-labelledby', 'parts-name');
  const head = document.createElement('div');
  head.className = 'dlg-sec-head';
  const h = document.createElement('h3');
  h.id = 'parts-name';
  h.textContent = t('partName');
  // PartsTopPanel's "Create new part": editing, not yet
  const create = button(t('createNewPart'), 'b link');
  create.setAttribute('aria-disabled', 'true');
  create.title = t('notYet');
  create.addEventListener('click', () => {
    note.textContent = t('notYet');
  });
  head.append(h, create);

  const list = document.createElement('div');
  list.className = 'dlg-list';
  const boxes: { input: HTMLInputElement; excerpt: number }[] = [];
  for (const row of parts.dialog) {
    const label = document.createElement('label');
    label.className = 'dlg-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    const name = document.createElement('span');
    const icon = '<svg class="i" aria-hidden="true"><use href="#i-page"/></svg>';
    name.innerHTML = icon;
    const strong = document.createElement('b');
    strong.textContent = row.name;
    name.append(strong);
    if (row.excerpt < 0) {
      input.disabled = true;
      label.setAttribute('aria-disabled', 'true');
      const why = document.createElement('small');
      why.textContent = t('partNotMade');
      name.append(why);
    } else {
      if (parts.excerpts[row.excerpt]?.open) {
        const state = document.createElement('small');
        state.textContent = t('partOpen');
        name.append(state);
      }
      boxes.push({ input, excerpt: row.excerpt });
    }
    label.append(input, name);
    list.append(label);
  }
  if (!parts.dialog.length) {
    const empty = document.createElement('p');
    empty.className = 'dlg-text';
    empty.textContent = t('noParts');
    list.append(empty);
  }
  const note = document.createElement('p');
  note.className = 'dlg-text';
  note.setAttribute('role', 'status');
  const potential = parts.dialog.some((row) => row.excerpt < 0);
  sec.append(head, list, note);
  dialog.body.append(help, sec);

  // ButtonBox: Close on the left, Open all, then Open selected (the accent button, on with a selection)
  const close = button(t('close'), 'btn dlg-left');
  close.addEventListener('click', () => dialog.el.close());
  const openAll = button(t('openAll'), 'btn');
  const openSelected = button(t('openSelected'), 'btn primary');
  const update = () => {
    openSelected.disabled = !boxes.some((box) => box.input.checked);
  };
  for (const box of boxes) box.input.addEventListener('change', update);
  update();
  // "Open all" would make the parts not made yet as well (PartListModel::openAllParts)
  openAll.disabled = potential || !boxes.length;
  if (potential) {
    const why = boxes.length ? t('openAllWhy') : t('partsNoneMade');
    openAll.title = why;
    note.textContent = why;
  }
  const done = (excerpts: number[]) => {
    dialog.el.close();
    if (excerpts.length) open(excerpts);
  };
  openSelected.addEventListener('click', () => done(boxes.filter((box) => box.input.checked).map((box) => box.excerpt)));
  openAll.addEventListener('click', () => done(boxes.map((box) => box.excerpt)));
  dialog.foot.append(close, openAll, openSelected);

  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    opener?.focus({ preventScroll: true });
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  (boxes[0]?.input ?? close).focus();
}
