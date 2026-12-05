// "Customize toolbar" of the note input toolbar (item L9r7 of docs/LEVE.md): MuseScore Studio's NoteInputBarCustomisePopup
// (NoteInputBarCustomiseModel, CustomiseControlPanel.qml, CustomiseView.qml). A list of every button the toolbar can
// have, each with a box to show or hide it, and over it "Add separator line", Delete (the separator lines only), Move up and
// Move down. A change is kept at once and the toolbar follows it, as in MuseScore (no OK). It is a popover, not a modal:
// the toolbar behind it shows the change while it is open. Downloaded the first time it opens.
import { action, t } from './i18n';
import { addSeparator, canAddSeparator, canMoveDown, canMoveUp, canRemove, moveRows, removeRows, type BarItem } from './toolbarConfig';

export interface CustomizeHost {
  /** The button that opens it: the popup stands under it and the focus goes back to it (found again each time: the
   *  toolbar is drawn again with every change). */
  anchor: () => HTMLElement;
  /** The configuration now (a copy is changed). */
  items: BarItem[];
  /** The icon a button has on the toolbar: a symbol's id, or the text it shows (the voices' number). */
  icon(code: string): { symbol?: string; text?: string };
  /** A change: kept, and the toolbar drawn again. */
  changed(items: BarItem[]): void;
}

let opened: HTMLElement | null = null;
/** When it last closed: a press on the button that opens it closes it (light dismiss) before the click comes, which
 *  must not open it again. */
let closedAt = 0;

export function openCustomizeToolbar(host: CustomizeHost): void {
  if (opened?.matches(':popover-open') || performance.now() - closedAt < 250) {
    opened?.hidePopover();
    return;
  }
  opened?.remove();
  let items = host.items.map((item) => ({ ...item }));
  let selected: number[] = [];
  let anchorRow = 0;
  let active = 0;

  const pop = document.createElement('div');
  pop.className = 'pop cust';
  pop.id = 'cust-pop';
  pop.setAttribute('popover', '');
  pop.setAttribute('role', 'dialog');
  const title = document.createElement('h2');
  title.className = 'cust-title';
  title.id = 'cust-title';
  title.textContent = action('customize-toolbar').title;
  pop.setAttribute('aria-labelledby', title.id);

  const tools = document.createElement('div');
  tools.className = 'cust-tools';
  tools.setAttribute('role', 'toolbar');
  tools.setAttribute('aria-label', t('customizeActions'));
  const tool = (label: string, symbol: string | null, text?: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = symbol ? 'b ic' : 'btn';
    // (the focus stays in the list: the arrows go on moving through it)
    b.addEventListener('mousedown', (event) => event.preventDefault());
    if (symbol) {
      b.setAttribute('aria-label', label);
      b.title = label;
      b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${symbol}"/></svg>`;
    } else b.textContent = text ?? label;
    return b;
  };
  const addButton = tool(t('addSeparatorLine'), null);
  const removeButton = tool(t('delete'), 'i-del');
  const upButton = tool(t('moveUp'), 'i-up');
  const downButton = tool(t('moveDown'), 'i-down');
  tools.append(addButton, removeButton, upButton, downButton);

  const lead = document.createElement('p');
  lead.className = 'cust-lead';
  lead.textContent = t('customizeLead');

  const list = document.createElement('ul');
  list.className = 'cust-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-multiselectable', 'true');
  list.setAttribute('aria-labelledby', title.id);
  list.tabIndex = 0;
  pop.append(title, tools, lead, list);

  const rowId = (row: number) => `cust-row-${row}`;
  const keep = () => host.changed(items.map((item) => ({ ...item })));

  function draw(): void {
    list.replaceChildren();
    items.forEach((item, row) => {
      const li = document.createElement('li');
      li.id = rowId(row);
      li.setAttribute('role', 'option');
      li.dataset.row = String(row);
      li.setAttribute('aria-selected', String(selected.includes(row)));
      li.classList.toggle('active', row === active);
      if (item.action) {
        li.dataset.code = item.action;
        li.setAttribute('aria-checked', String(item.show));
        const box = document.createElement('span');
        box.className = 'cust-box';
        box.setAttribute('aria-hidden', 'true');
        box.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-check"/></svg>';
        const icon = host.icon(item.action);
        const mark = document.createElement('span');
        mark.className = 'cust-icon';
        mark.setAttribute('aria-hidden', 'true');
        if (icon.symbol) mark.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon.symbol}"/></svg>`;
        else mark.textContent = icon.text ?? '';
        const name = document.createElement('span');
        name.className = 'cust-name';
        name.textContent = action(item.action).title;
        li.append(box, mark, name);
      } else {
        li.classList.add('cust-sep');
        li.textContent = `-------  ${t('separatorLine')}  -------`;
      }
      list.append(li);
    });
    list.setAttribute('aria-activedescendant', rowId(active));
    addButton.setAttribute('aria-disabled', String(!canAddSeparator(items, selected)));
    removeButton.setAttribute('aria-disabled', String(!canRemove(items, selected)));
    upButton.setAttribute('aria-disabled', String(!canMoveUp(selected)));
    downButton.setAttribute('aria-disabled', String(!canMoveDown(selected, items.length)));
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }

  /** NoteInputBarCustomiseModel's operations: each only when available, kept at once. */
  const run = (button: HTMLElement, change: () => void) => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      change();
      draw();
    });
  };
  run(addButton, () => {
    const row = selected[0];
    items = addSeparator(items, row);
    // (the button stays selected, one row down)
    selected = [row + 1];
    active = row + 1;
    anchorRow = active;
    keep();
  });
  run(removeButton, () => {
    items = removeRows(items, selected);
    selected = [];
    active = Math.min(active, items.length - 1);
    keep();
  });
  const move = (direction: -1 | 1) => () => {
    const moved = moveRows(items, selected, direction);
    items = moved.items;
    selected = moved.rows;
    active = Math.max(0, Math.min(items.length - 1, active + direction));
    anchorRow = selected[0];
    keep();
  };
  run(upButton, move(-1));
  run(downButton, move(1));

  const toggle = (row: number) => {
    if (!items[row]?.action) return;
    items[row] = { ...items[row], show: !items[row].show };
    keep();
  };
  const select = (row: number, extend: boolean, add: boolean) => {
    active = row;
    if (extend) {
      const [from, to] = [Math.min(anchorRow, row), Math.max(anchorRow, row)];
      selected = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    } else if (add) {
      selected = selected.includes(row) ? selected.filter((r) => r !== row) : [...selected, row].sort((a, b) => a - b);
      anchorRow = row;
    } else {
      selected = [row];
      anchorRow = row;
    }
  };

  list.addEventListener('click', (event) => {
    const li = (event.target as HTMLElement).closest<HTMLElement>('li[data-row]');
    if (!li) return;
    const row = Number(li.dataset.row);
    // The box shows or hides the button; the rest of the row selects it
    if ((event.target as HTMLElement).closest('.cust-box')) toggle(row);
    select(row, event.shiftKey, event.ctrlKey || event.metaKey);
    draw();
    list.focus({ preventScroll: true });
  });
  list.addEventListener('keydown', (event) => {
    let row = active;
    if (event.key === 'ArrowDown') row = Math.min(items.length - 1, active + 1);
    else if (event.key === 'ArrowUp') row = Math.max(0, active - 1);
    else if (event.key === 'Home') row = 0;
    else if (event.key === 'End') row = items.length - 1;
    else if (event.key === ' ' || event.key === 'Enter') {
      toggle(active);
      if (!selected.includes(active)) select(active, false, false);
      draw();
      event.preventDefault();
      return;
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (canRemove(items, selected)) removeButton.click();
      event.preventDefault();
      return;
    } else return;
    event.preventDefault();
    select(row, event.shiftKey, false);
    draw();
  });

  // Under the button, at its right edge; on a phone the page's bottom edge (style.css)
  pop.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open') return;
    const r = host.anchor().getBoundingClientRect();
    pop.style.top = `${r.bottom + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(r.right - 340, innerWidth - 8 - 340))}px`;
  });
  pop.addEventListener('toggle', (event) => {
    if ((event as ToggleEvent).newState === 'open') {
      draw();
      list.focus({ preventScroll: true });
      return;
    }
    const inside = pop.contains(document.activeElement);
    closedAt = performance.now();
    pop.remove();
    if (opened === pop) opened = null;
    if (inside || document.activeElement === document.body) host.anchor().focus();
  });

  opened = pop;
  document.body.append(pop);
  pop.showPopover();
}
