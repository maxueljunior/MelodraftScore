// The Layout panel (MuseScore's LayoutPanel, the "Instruments" panel of older versions), downloaded when the panel
// first opens (item L5l). What it lists is LayoutPanelTreeModel::load and PartTreeItem (leve_layout in
// tools/leve/engine/main.cpp): the score's instruments in its order, or in a part the part's, with the score's other
// instruments shown hidden. Each has its eye (VisibilityBox): showing or hiding the instrument is an undoable change
// of the notation shown (NotationParts::setPartVisible), and may mute its tracks (PlaybackController::onPartChanged,
// Preferences > Audio & MIDI); in a part, the eye of an instrument the part has not adds it to the part (item L5l3,
// PartTreeItem::createAndAddPart). An instrument the notation has opens (its arrow, VisibilityControls' expand button)
// to its staves (item L5l2): each with its eye (StaffTreeItem) and, last, "Add staff" (StaffControlTreeItem). Rows are
// selected as in the desktop's tree (ItemMultiSelectionModel: a click, Ctrl to add or take away, Shift for a range),
// and the control bar (LayoutControlPanel, item L5l3) moves the selection up or down and removes it, with the
// availability LayoutPanelTreeModel gives (updateRearrangementAvailability, updateRemovingAvailability). Not here yet,
// shown off and saying so: Add (the Instruments dialog), the settings (InstrumentSettingsPopup, StaffSettingsPopup)
// and the system markings.
import './layout.css';
import { ask } from './dialog';
import type { EngineClient } from './engineClient';
import { lang, t } from './i18n';
import { CLEF_NAMES, REMOVE_ASK } from './layoutData';
import type { LayoutPart, LayoutState, LayoutStaff } from './protocol';

export interface LayoutHost {
  engine: EngineClient;
  /** Waits until the engine has the score of the tab shown open; false when no score is shown. */
  ready(): Promise<boolean>;
  /** The eye of the instrument `part` (its index in the score): shown or hidden in the notation shown. */
  setVisible(part: number, visible: boolean): Promise<void>;
  /** The eye of the staff `staff` (its index in the score) of the instrument `part`. */
  setStaffVisible(staff: number, visible: boolean, part: number): Promise<void>;
  /** "Add staff" under the instrument `part`. */
  addStaff(part: number): Promise<void>;
  /** Move up or down: the staves or instruments at `list` (indices in the score) before `destination` (an index in
   *  the score), or after it. */
  move(staves: boolean, list: number[], destination: number, after: boolean): Promise<void>;
  /** Remove: the staves or instruments at `list` (indices in the score), from the score and its parts. */
  remove(staves: boolean, list: number[]): Promise<void>;
  /** In a part, the instrument `part` (its index in the score) added to it at `index` among its instruments. */
  addToPart(part: number, index: number): Promise<void>;
  /** Whether the score has parts (removing an instrument asks first then). */
  hasParts(): boolean;
  tell(text: string): void;
}

/** The panel's icons, drawn as the app's (20 px, a 1.6 stroke), here because only the panel uses them. */
const ICONS = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
<symbol id="i-eye" viewBox="0 0 20 20"><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.3"/></symbol>
<symbol id="i-eye-off" viewBox="0 0 20 20"><path d="M2.5 9s2.8 5 7.5 5 7.5-5 7.5-5M5.2 12.4 3.8 14.3M10 14v2.4M14.8 12.4l1.4 1.9"/></symbol>
<symbol id="i-up" viewBox="0 0 20 20"><path d="M10 16V4.5M5 9.5l5-5 5 5"/></symbol>
<symbol id="i-down" viewBox="0 0 20 20"><path d="M10 4v11.5M5 10.5l5 5 5-5"/></symbol>
<symbol id="i-del" viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2M5.8 6l.9 10.5h6.6L14.2 6"/></symbol>
</svg>`;

const icon = (id: string) => `<svg class="i" aria-hidden="true"><use href="#${id}" /></svg>`;

/** Staff::staffName in the app's language (its clef's user name, which the engine gives in English), and "[LINK] …"
 *  before a staff linked to another (StaffTreeItem::init). */
function staffTitle(staff: LayoutStaff): string {
  const at = CLEF_NAMES.en.indexOf(staff.name);
  const name = at < 0 ? staff.name : (CLEF_NAMES[lang] ?? CLEF_NAMES.en)[at];
  return staff.linked ? t('layoutLinked', name) : name;
}

/** A selectable row of the tree: an instrument (its parent the tree's root) or a staff (its parent the instrument). */
interface Row {
  key: string;
  staff: boolean;
  parent: string;
  /** Its row among its parent's rows, and how many rows the parent has (without "Add staff"). */
  index: number;
  count: number;
  /** AbstractLayoutPanelTreeItem::isRemovable: an instrument the notation has (PartTreeItem), or a staff. */
  removable: boolean;
  part: LayoutPart;
  item?: LayoutStaff;
}

/** A plural message of MuseScore's translations: Qt's form for `count` (one, or the others) in the app's language. */
function plural(forms: Record<string, string[]>, count: number): string {
  const list = forms[lang] ?? forms.en;
  return list[count === 1 ? 0 : Math.min(1, list.length - 1)];
}

export class Layout {
  readonly el = document.createElement('div');
  private host: LayoutHost;
  private state: LayoutState = { parts: [] };
  private hasScore = false;
  private busy = false;
  /** The instruments open to their staves, by their ids (the tree's expanded rows). */
  private expanded = new Set<string>();
  /** The rows selected, by their keys ("p<id>", "s<id>"), in the order they were selected (the last one is where a
   *  Shift range starts, as QItemSelectionModel's last selected index). */
  private selected: string[] = [];

  constructor(host: LayoutHost) {
    this.host = host;
    this.el.className = 'ly';
    if (!document.getElementById('i-eye')) document.body.insertAdjacentHTML('beforeend', ICONS);
    // LayoutControlPanel and LayoutPanelItemDelegate: Delete (and Backspace on a row) removes the selection
    this.el.addEventListener('keydown', (event) => {
      const onRow = (event.target as HTMLElement).closest('.ly-sel');
      if (event.key !== 'Delete' && !(event.key === 'Backspace' && onRow)) return;
      if (!this.selected.length || (event.target as HTMLElement).closest('input, textarea')) return;
      event.preventDefault();
      void this.removeSelection();
    });
    // A click on the panel's empty space clears the selection (LayoutPanel's background MouseArea)
    this.el.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target === this.el || target.classList.contains('ly-list') || target.classList.contains('ly-hint')) this.select(null);
    });
  }

  /** Reads the instruments again from the engine (another score or part, or a change of the score). */
  async refresh(): Promise<void> {
    try {
      this.hasScore = await this.host.ready();
      this.state = this.hasScore ? await this.host.engine.request('layout', {}) : { parts: [] };
    } catch {
      this.hasScore = false;
      this.state = { parts: [] };
    }
    // What is no longer there leaves the selection (LayoutPanelTreeModel::load clears it on another notation)
    const known = new Set(this.rows().map((row) => row.key));
    this.selected = this.selected.filter((key) => known.has(key));
    this.render();
  }

  /** Every selectable row: the instruments, and the staves of the open ones. */
  private rows(): Row[] {
    const rows: Row[] = [];
    const parts = this.state.parts;
    parts.forEach((part, index) => {
      rows.push({ key: `p${part.id}`, staff: false, parent: '', index, count: parts.length, removable: part.exists, part });
      if (!part.exists || !this.expanded.has(part.id)) return;
      part.staves.forEach((item, at) => {
        rows.push({ key: `s${item.id}`, staff: true, parent: part.id, index: at, count: part.staves.length, removable: true, part, item });
      });
    });
    return rows;
  }

  /** The rows selected, in the tree's order. */
  private selection(): Row[] {
    return this.rows().filter((row) => this.selected.includes(row.key));
  }

  /** ItemMultiSelectionModel::select: a row alone; with Ctrl (or ⌘) added or taken away; with Shift the rows from
   *  the last one selected to it (of the same instrument, or instruments). null clears the selection. */
  private select(row: Row | null, event?: MouseEvent | KeyboardEvent): void {
    if (!row) {
      if (!this.selected.length) return;
      this.selected = [];
      this.render();
      return;
    }
    const ctrl = !!event && (event.ctrlKey || event.metaKey);
    const shift = !!event && event.shiftKey && !ctrl;
    if (ctrl) {
      this.selected = this.selected.includes(row.key) ? this.selected.filter((key) => key !== row.key) : [...this.selected, row.key];
    } else if (shift && this.selected.length) {
      const rows = this.rows();
      const start = rows.find((r) => r.key === this.selected[this.selected.length - 1]);
      if (start && start.staff === row.staff && start.parent === row.parent) {
        const [from, to] = start.index < row.index ? [start.index, row.index] : [row.index, start.index];
        const range = rows.filter((r) => r.staff === row.staff && r.parent === row.parent && r.index >= from && r.index <= to).map((r) => r.key);
        this.selected = [...this.selected.filter((key) => !range.includes(key)), ...range.filter((key) => key !== row.key), row.key];
      } else {
        this.selected = [row.key];
      }
    } else {
      this.selected = [row.key];
    }
    this.render();
  }

  /** Why the selection cannot move up or down (updateRearrangementAvailability: rows next to each other, of one
   *  kind; here of one instrument too; not above the first row nor below the last), or '' when it can. */
  private cannotMove(down: boolean): string {
    const rows = this.selection();
    if (!rows.length) return t('layoutSelectFirst');
    const first = rows[0];
    const together = rows.every((row, i) => row.staff === first.staff && row.parent === first.parent && row.index === first.index + i);
    if (!together) return t('layoutNotTogether');
    const last = rows[rows.length - 1];
    if (!down && first.index <= 0) return t('layoutAtTop');
    if (down && last.index >= last.count - 1) return t('layoutAtBottom');
    return '';
  }

  /** Why the selection cannot be removed (updateRemovingAvailability: every row removable, of one parent, and not
   *  every staff of an instrument), or '' when it can. */
  private cannotRemove(): string {
    const rows = this.selection();
    if (!rows.length) return t('layoutSelectFirst');
    const missing = rows.find((row) => !row.removable);
    if (missing) return t('layoutNotInPart', missing.part.name);
    if (rows.some((row) => row.staff !== rows[0].staff || row.parent !== rows[0].parent)) return t('layoutNotTogether');
    if (rows[0].staff && rows.length >= rows[0].count) return t('layoutKeepOneStaff');
    return '';
  }

  /** moveSelectedRowsUp and moveSelectedRowsDown: moveRows to the row before the first or after the last, as
   *  RootTreeItem::buildPartsMoveParams (the instruments the notation has, before the first one it has from there, or
   *  after the last) and PartTreeItem::buildMoveParams (before a staff, or after the last one) give it. */
  private async moveSelection(down: boolean): Promise<void> {
    const why = this.cannotMove(down);
    if (why) {
      this.host.tell(why);
      return;
    }
    const rows = this.selection();
    const sourceRow = rows[0].index;
    const count = rows.length;
    const sourceLast = sourceRow + count - 1;
    const destinationChild = down ? sourceLast + 1 : sourceRow - 1;
    const destinationRow = sourceLast > destinationChild ? destinationChild : destinationChild + 1;
    if (rows[0].staff) {
      const staves = rows[0].part.staves;
      // The instrument's rows end with "Add staff": a move onto it goes after the last staff
      const after = destinationRow === staves.length;
      const destination = staves[after ? destinationRow - 1 : destinationRow];
      await this.act(() => this.host.move(true, rows.map((row) => row.item!.staff), destination.staff, after));
      return;
    }
    const parts = this.state.parts;
    const list = rows.filter((row) => row.part.exists).map((row) => row.part.part);
    let at = destinationRow;
    let after = false;
    let destination: LayoutPart | undefined;
    do {
      const item = parts[at];
      if (item?.exists) {
        destination = item;
        break;
      }
      if (down) {
        at--;
        after = true;
      } else {
        at++;
        after = false;
      }
    } while (at >= 0 && at < parts.length && !(at >= sourceRow && at < sourceRow + count));
    // Instruments the part has not move only in the desktop's list, until it is drawn again: nothing changes here
    if (!destination || !list.length) return;
    await this.act(() => this.host.move(false, list, destination.part, after));
  }

  /** removeSelectedRows: removing instruments asks first when the score has parts
   *  (warnAboutRemovingInstrumentsIfNecessary); the selection is cleared. */
  private async removeSelection(): Promise<void> {
    const why = this.cannotRemove();
    if (why) {
      this.host.tell(why);
      return;
    }
    const rows = this.selection();
    const staves = rows[0].staff;
    if (!staves && this.host.hasParts()) {
      const answer = await ask(plural(REMOVE_ASK.title, rows.length), plural(REMOVE_ASK.text, rows.length), [
        { label: t('yes'), value: 'yes', primary: true },
        { label: t('no'), value: 'no' },
      ]);
      if (answer !== 'yes') return;
    }
    this.selected = [];
    await this.act(() => this.host.remove(staves, rows.map((row) => (staves ? row.item!.staff : row.part.part))));
  }

  /** A control shown off, which says why when pressed. */
  private off(button: HTMLButtonElement, label: string): HTMLButtonElement {
    button.setAttribute('aria-disabled', 'true');
    button.title = t('notYetOf', label);
    button.addEventListener('click', () => this.host.tell(t('notYetOf', label)));
    return button;
  }

  private button(className: string, label: string, iconId: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    button.innerHTML = icon(iconId);
    return button;
  }

  /** A control bar button: its name by what is selected (LayoutControlPanel's toolTipTitle), off when the selection
   *  cannot do it, and then it says why. */
  private barButton(key: string, label: string, iconId: string, why: string, run: () => void): HTMLButtonElement {
    const button = this.button('b ic', label, iconId);
    button.dataset.ly = key;
    button.title = why ? `${label}: ${why}` : label;
    if (why) button.setAttribute('aria-disabled', 'true');
    button.addEventListener('click', () => (why ? this.host.tell(why) : run()));
    return button;
  }

  /** VisibilityBox: the accessible name "<title>, Visible" or "…, Hidden"; the tooltip, what a press does. */
  private eye(title: string, visible: boolean, key: string, tip: string): HTMLButtonElement {
    const eye = this.button('b ic ly-eye', `${title}, ${t(visible ? 'layoutVisible' : 'layoutHidden')}`, visible ? 'i-eye' : 'i-eye-off');
    eye.dataset.ly = key;
    eye.title = tip;
    return eye;
  }

  /** The settings button (LayoutPanelItemDelegate's cog: InstrumentSettingsPopup, StaffSettingsPopup), not here yet. */
  private settings(key: string): HTMLButtonElement {
    const cog = this.off(this.button('b ic ly-cog', t('layoutSettings'), 'i-cog'), t('layoutSettings'));
    cog.dataset.ly = key;
    return cog;
  }

  /** The row's name, which selects it (LayoutPanelItemDelegate's click): a toggle pressed while selected. */
  private name(row: Row, title: string, key: string): HTMLButtonElement {
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'ly-sel';
    name.dataset.ly = key;
    name.setAttribute('aria-pressed', String(this.selected.includes(row.key)));
    const text = document.createElement('span');
    text.className = 'ly-name';
    text.textContent = title;
    name.append(text);
    name.addEventListener('click', (event) => this.select(row, event));
    return name;
  }

  private render(): void {
    // The control that had the focus keeps it when the list is drawn again
    const focused = (document.activeElement as HTMLElement | null)?.dataset.ly;
    this.el.replaceChildren();
    if (!this.state.parts.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      if (this.hasScore) {
        // LayoutPanel: a score with no instruments; its Add is the Instruments dialog, not here yet
        const [before, bold, after] = t('layoutEmpty').split(/<\/?b>/);
        const strong = document.createElement('b');
        strong.textContent = bold ?? '';
        empty.append(before ?? '', strong, after ?? '');
      } else {
        empty.textContent = t('layoutNoScore');
      }
      this.el.append(empty);
      return;
    }
    const rows = this.rows();
    const rowOf = (key: string) => rows.find((row) => row.key === key)!;
    const kind = this.selection()[0]?.staff;

    // LayoutControlPanel: "Add" (the Instruments dialog, not here yet) and the selection's Move up, Move down, Remove
    const bar = document.createElement('div');
    bar.className = 'ly-bar';
    const add = t('layoutAdd');
    const addButton = this.off(this.button('b ly-add', add, 'i-plus'), add);
    addButton.append(add);
    bar.append(
      addButton,
      this.barButton('up', t(kind ? 'layoutMoveUpStaves' : 'layoutMoveUp'), 'i-up', this.cannotMove(false), () => void this.moveSelection(false)),
      this.barButton('down', t(kind ? 'layoutMoveDownStaves' : 'layoutMoveDown'), 'i-down', this.cannotMove(true), () => void this.moveSelection(true)),
      this.barButton('rm', t(kind ? 'layoutRemoveStaves' : 'layoutRemove'), 'i-del', this.cannotRemove(), () => void this.removeSelection()),
    );
    this.el.append(bar);

    const list = document.createElement('ul');
    list.className = 'ly-list';
    list.setAttribute('aria-label', t('layout'));
    for (const part of this.state.parts) {
      const partRow = rowOf(`p${part.id}`);
      const item = document.createElement('li');
      item.className = 'ly-part';
      const row = document.createElement('div');
      row.className = 'ly-row';
      row.classList.toggle('hidden', !part.visible);
      row.classList.toggle('selected', this.selected.includes(partRow.key));
      const key = `p${part.part}`;
      const eye = this.eye(part.name, part.visible, key, '');
      if (part.exists) {
        eye.title = t(part.visible ? 'hideInstrument' : 'showInstrument');
        eye.addEventListener('click', () => void this.act(() => this.host.setVisible(part.part, !part.visible)));
      } else {
        // In a part, an instrument it has not: its eye adds it to the part (PartTreeItem::createAndAddPart), before
        // the first instrument shown below it in the list, or last (resolveNewPartIndex)
        eye.title = t('addInstrument');
        eye.addEventListener('click', () => {
          const shown = this.state.parts.filter((p) => p.exists);
          const below = this.state.parts.slice(this.state.parts.indexOf(part) + 1).find((p) => p.exists && p.visible);
          const index = below ? shown.indexOf(below) : shown.length;
          void this.act(() => this.host.addToPart(part.part, index));
        });
      }
      row.append(eye);

      const open = part.exists && this.expanded.has(part.id);
      const staves = document.createElement('ul');
      staves.className = 'ly-staves';
      staves.id = `ly-staves-${part.part}`;
      if (part.exists) {
        // The arrow opens and closes the instrument's staves (VisibilityControls' expand button: "Expand", "Collapse")
        const disclosure = document.createElement('button');
        disclosure.type = 'button';
        disclosure.className = 'b ic ly-disc';
        disclosure.dataset.ly = `d${part.part}`;
        disclosure.setAttribute('aria-expanded', String(open));
        disclosure.setAttribute('aria-controls', staves.id);
        disclosure.setAttribute('aria-label', t(open ? 'layoutCollapse' : 'layoutExpand'));
        disclosure.title = t(open ? 'layoutCollapse' : 'layoutExpand');
        disclosure.innerHTML = icon('i-chevr');
        disclosure.addEventListener('click', () => {
          if (this.expanded.has(part.id)) {
            this.expanded.delete(part.id);
            // Staves no longer listed leave the selection
            this.selected = this.selected.filter((key) => !part.staves.some((s) => key === `s${s.id}`));
          } else {
            this.expanded.add(part.id);
          }
          this.render();
        });
        row.append(disclosure, this.name(partRow, part.name, `n${part.part}`), this.settings(`s${part.part}`));
      } else {
        const name = this.name(partRow, part.name, `n${part.part}`);
        name.classList.add('ly-name-only');
        row.append(name);
      }
      item.append(row);

      if (open) {
        for (const staff of part.staves) {
          const staffRow = rowOf(`s${staff.id}`);
          const staffItem = document.createElement('li');
          staffItem.className = 'ly-row ly-staff';
          staffItem.classList.toggle('hidden', !staff.visible);
          staffItem.classList.toggle('selected', this.selected.includes(staffRow.key));
          const title = staffTitle(staff);
          const staffEye = this.eye(title, staff.visible, `t${staff.staff}`, t(staff.visible ? 'hideStaff' : 'showStaff'));
          staffEye.addEventListener('click', () => void this.act(() => this.host.setStaffVisible(staff.staff, !staff.visible, part.part)));
          staffItem.append(staffEye, this.name(staffRow, title, `m${staff.staff}`), this.settings(`c${staff.staff}`));
          staves.append(staffItem);
        }
        // LayoutPanelItemControl: "Add staff", the last row under the instrument
        const addItem = document.createElement('li');
        addItem.className = 'ly-staff ly-add-staff';
        const addStaff = this.button('b ly-add-row', t('layoutAddStaff'), 'i-plus');
        addStaff.removeAttribute('aria-label');
        addStaff.dataset.ly = `a${part.part}`;
        addStaff.append(t('layoutAddStaff'));
        addStaff.addEventListener('click', () => void this.act(() => this.host.addStaff(part.part)));
        addItem.append(addStaff);
        staves.append(addItem);
        item.append(staves);
      }
      list.append(item);
    }
    this.el.append(list);

    const hint = document.createElement('p');
    hint.className = 'ly-hint';
    hint.textContent = t('layoutHint');
    this.el.append(hint);

    if (focused !== undefined) this.el.querySelector<HTMLElement>(`[data-ly="${focused}"]`)?.focus();
  }

  /** One change at a time: the engine's answer redraws the panel (refresh) before the next. */
  private async act(change: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await change();
    } finally {
      this.busy = false;
    }
  }
}
