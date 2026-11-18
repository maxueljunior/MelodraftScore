// File > Parts (items L7 and L7a of docs/LEVE.md): MuseScore's PartsDialog (PartsDialog.qml, PartsView.qml,
// PartDelegate.qml, PartListModel), in the app's dialog style. It lists the score's parts and, for each instrument
// that has none, the part MuseScore would make (potentialExcerpts), in MuseScore's order (sortExcerpts). Create new
// part, and each row's … menu (Duplicate, Rename, Reset, Delete), change the score at once, as in the desktop; a row
// made or duplicated goes where the desktop puts it and is named at once. "Open selected" and "Open all" open the
// rows chosen, each in a tab (one not made yet is made then). Downloaded the first time the dialog opens.
import { ask, button, makeDialog } from './dialog';
import { t } from './i18n';
import { closeMenus, menusOpen, openMenu, type MenuNode } from './menus';
import type { PartOp, PartsState, ShownNotation } from './protocol';

/** What the dialog asks of the page: the names it makes parts with, in the app's language; each action, done by the
 *  engine on the score (null when it failed); and the rows to open, by their indices, once the dialog closes. */
export interface PartsDialogHost {
  baseName: string;
  copyWord: string;
  act(op: PartOp): Promise<(ShownNotation & { value: number }) | null>;
  open(rows: number[]): void;
}

/** PartDelegate's TextInputField: at most 40 letters. */
const MAX_NAME = 40;

/** Opens the dialog on the rows of `parts` (after leve_parts_load). The keyboard goes back to `opener` when it closes. */
export function showPartsDialog(parts: PartsState, opener: HTMLElement | null, host: PartsDialogHost): void {
  if (document.getElementById('parts-dlg')) return;
  const dialog = makeDialog('parts-dlg', t('partsTitle'));
  dialog.el.classList.add('dlg-parts');
  let state = parts;
  /** The rows chosen (the desktop's selection), by their indices. */
  let chosen = new Set<number>();
  let busy = false;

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
  // PartsTopPanel's "Create new part": a part without instruments, as the last row, named at once
  const create = button(t('createNewPart'), 'b link');
  create.addEventListener('click', () => {
    void run(['create', host.baseName], (result) => {
      chosen = new Set([result.value]);
      return { rename: result.value };
    });
  });
  head.append(h, create);

  const list = document.createElement('div');
  list.className = 'dlg-list';
  const note = document.createElement('p');
  note.className = 'dlg-text';
  note.setAttribute('role', 'status');
  sec.append(head, list, note);
  dialog.body.append(help, sec);

  // ButtonBox: Close on the left, Open all, then Open selected (the accent button, on with a selection)
  const close = button(t('close'), 'btn dlg-left');
  close.addEventListener('click', () => dialog.el.close());
  const openAll = button(t('openAll'), 'btn');
  const openSelected = button(t('openSelected'), 'btn primary');
  const done = (rows: number[]) => {
    dialog.el.close();
    if (rows.length) host.open(rows);
  };
  openSelected.addEventListener('click', () => done([...chosen].sort((a, b) => a - b)));
  openAll.addEventListener('click', () => done(state.dialog.map((_, row) => row)));
  dialog.foot.append(close, openAll, openSelected);

  const update = () => {
    openSelected.disabled = busy || chosen.size === 0;
    openAll.disabled = busy || state.dialog.length === 0;
    create.disabled = busy;
    dialog.el.toggleAttribute('aria-busy', busy);
  };

  /** Does one action on the engine, then shows the rows it left. `after` says which row to name at once, or which
   *  to give the keyboard to. */
  async function run(op: PartOp, after?: (result: ShownNotation & { value: number }) => { rename?: number; focus?: number }): Promise<void> {
    if (busy) return;
    busy = true;
    // A rename starts when the field is left, also for a click on Open selected: that click still counts
    if (op[0] !== 'rename') update();
    const result = await host.act(op);
    busy = false;
    if (!dialog.el.open) return;
    if (!result) {
      update();
      return;
    }
    state = result.parts;
    const next = after?.(result) ?? {};
    render(next.rename);
    if (next.focus !== undefined) focusRow(next.focus);
  }

  /** The keyboard on a row's … button, or on Create new part when there is no row there. */
  const focusRow = (row: number) => {
    const rows = list.querySelectorAll<HTMLElement>('.dlg-part');
    const at = rows[Math.min(row, rows.length - 1)];
    (at?.querySelector<HTMLElement>('.dlg-part-more') ?? create).focus();
  };

  /** Indices after `row` move by `by` (a row inserted or removed there). */
  const shift = (row: number, by: 1 | -1) =>
    new Set([...chosen].filter((i) => !(by < 0 && i === row)).map((i) => (i > row || (by > 0 && i === row) ? i + by : i)));

  async function remove(row: number): Promise<void> {
    if (!state.dialog[row].empty && (await askYesNo(t('deletePartAsk'))) !== 'yes') return;
    chosen = shift(row, -1);
    await run(['remove', row], () => ({ focus: row }));
  }

  async function reset(row: number): Promise<void> {
    if (!state.dialog[row].empty && (await askYesNo(t('resetPartAsk'))) !== 'yes') return;
    await run(['reset', row], () => ({ focus: row }));
  }

  const askYesNo = (question: string) =>
    ask(question, '', [
      { label: t('yes'), value: 'yes', primary: true },
      { label: t('no'), value: 'no' },
    ]);

  /** PartDelegate's title field: the name ready to be typed over, "Name already exists" while it is another row's;
   *  Enter or leaving the field renames, Esc keeps the name. */
  function startRename(row: number, nameEl: HTMLElement): void {
    const current = state.dialog[row].name;
    const field = document.createElement('span');
    field.className = 'dlg-part-edit';
    const input = document.createElement('input');
    input.type = 'text';
    input.value = current;
    input.maxLength = MAX_NAME;
    input.setAttribute('aria-label', t('partNameLabel'));
    const warning = document.createElement('small');
    warning.className = 'dlg-part-warn';
    warning.setAttribute('aria-live', 'polite');
    field.append(input, warning);
    nameEl.replaceWith(field);
    // PartListModel::doValidatePartTitle
    const taken = (name: string) =>
      state.dialog.some((other, i) => i !== row && other.name.toLowerCase() === name.toLowerCase());
    input.addEventListener('input', () => {
      warning.textContent = input.value && taken(input.value) ? t('nameExists') : '';
      input.toggleAttribute('aria-invalid', !!warning.textContent);
    });
    let finished = false;
    const finish = (keep: boolean) => {
      if (finished) return;
      finished = true;
      const name = input.value;
      if (keep && name && name !== current && !taken(name)) {
        void run(['rename', row, name], () => ({ focus: row }));
      } else {
        render();
        focusRow(row);
      }
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        finish(true);
      } else if (event.key === 'Escape') {
        // Esc leaves the name as it was, and the dialog open
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    // A click on the field is not a click on the row's checkbox
    field.addEventListener('click', (event) => event.preventDefault());
    input.focus();
    input.select();
  }

  /** The rows, as PartsView shows them: the box that chooses it, the page mark, the name and its state, and the …
   *  menu. `rename`: the row whose name is ready to be typed (a part just made). */
  function render(rename?: number): void {
    list.replaceChildren();
    state.dialog.forEach((row, index) => {
      const item = document.createElement('div');
      item.className = 'dlg-part';
      const label = document.createElement('label');
      label.className = 'dlg-check';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = chosen.has(index);
      input.addEventListener('change', () => {
        if (input.checked) chosen.add(index);
        else chosen.delete(index);
        update();
      });
      const name = document.createElement('span');
      name.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-page"/></svg>';
      const strong = document.createElement('b');
      strong.textContent = row.name;
      name.append(strong);
      const open = row.excerpt >= 0 && state.excerpts[row.excerpt]?.open;
      if (row.excerpt < 0 || open) {
        const small = document.createElement('small');
        small.textContent = row.excerpt < 0 ? t('partNotMade') : t('partOpen');
        name.append(small);
      }
      label.append(input, name);
      // PartDelegate: a double click starts renaming
      strong.addEventListener('dblclick', (event) => {
        event.preventDefault();
        if (!busy) startRename(index, strong);
      });

      const more = button('', 'b ic dlg-part-more');
      more.setAttribute('aria-haspopup', 'menu');
      more.setAttribute('aria-expanded', 'false');
      more.setAttribute('aria-label', t('partActions', row.name));
      more.title = t('partActions', row.name);
      more.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-more"/></svg>';
      // PartDelegate's MenuButton: Duplicate, Rename, Reset (a part made), and Delete (a part the user made)
      const nodes = (): MenuNode[] => [
        {
          label: t('duplicate'),
          run: () =>
            void run(['duplicate', index, host.copyWord], (result) => {
              chosen = new Set([result.value]);
              return { rename: result.value };
            }),
        },
        { label: t('rename'), run: () => startRename(index, strong) },
        { label: t('reset'), disabled: !row.inited, hint: row.inited ? undefined : t('resetWhy'), run: () => void reset(index) },
        ...(row.custom ? [{ label: t('delete'), run: () => void remove(index) }] : []),
      ];
      const show = (focus: 'first' | 'last' | 'none') => {
        if (!busy) openMenu(nodes(), more, { label: t('partActions', row.name), focus });
      };
      more.addEventListener('click', (event) => show((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first'));
      more.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          show(event.key === 'ArrowDown' ? 'first' : 'last');
        }
      });
      item.append(label, more);
      list.append(item);
      if (index === rename) {
        item.scrollIntoView({ block: 'nearest' });
        startRename(index, strong);
      }
    });
    if (!state.dialog.length) {
      const empty = document.createElement('p');
      empty.className = 'dlg-text';
      empty.textContent = t('noParts');
      list.append(empty);
    }
    update();
  }

  render();
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    opener?.focus({ preventScroll: true });
  });
  // An action on its way finishes before the dialog closes (the score is changed once it is done)
  // and Esc with a row's menu open closes the menu only.
  dialog.el.addEventListener('cancel', (event) => {
    if (menusOpen()) {
      event.preventDefault();
      closeMenus(true);
    } else if (busy) event.preventDefault();
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  (list.querySelector<HTMLElement>('input') ?? create).focus();
}
