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
// availability LayoutPanelTreeModel gives (updateRearrangementAvailability, updateRemovingAvailability). The cog of an
// instrument or a staff opens its settings (item L5l4: InstrumentSettingsPopup, StaffSettingsPopup), each change an
// undoable change of the notation shown, as the desktop's. In the score, the system markings' rows (item L5l5,
// SystemObjectsLayerTreeItem: "Tempo", or the kinds of system markings on that staff) come above their instrument, or
// below the last one: Add > System markings puts one more (LayoutPanelTreeModel::addSystemMarkings), the arrows move
// them (RootTreeItem::buildSystemObjectsMoveParams, also when instruments move past one), Remove takes them away, and
// their cog shows or hides each kind (SystemObjectsLayerSettingsPopup). Add > New instrument and an instrument's
// "Replace instrument" open the Instruments dialog (item L5l6, instrumentsDialog.ts, downloaded when it first opens).
import { ChordSoundPicker, type SoundHost } from './chordSound';
import './layout.css';
import { ask } from './dialog';
import type { EngineClient } from './engineClient';
import { lang, t, type MessageKey } from './i18n';
import { giveInstrumentTexts } from './instrumentTexts';
import { CLEF_NAMES, REMOVE_ASK, STAFF_TYPE_NAMES, SYSTEM_NAMES } from './layoutData';
import { menuButton, type MenuNode } from './menus';
import type {
  InstrumentSettings,
  LayoutGroup,
  LayoutLayer,
  LayoutPart,
  LayoutState,
  LayoutStaff,
  PartOp,
  ScoreOrderData,
  StaffSettings,
} from './protocol';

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
  /** A change of the settings (item L5l4): 'instrumentSet', 'partFormat', 'staffSet' or 'staffLinked'; and of the
   *  system markings (item L5l5): 'sysAdd', 'sysRemove', 'sysMove' or 'sysVisible'. */
  change(op: PartOp): Promise<void>;
  /** Whether the score has parts (removing an instrument asks first then). */
  hasParts(): boolean;
  /** The notation shown: a number that changes each time another one is shown (another tab, or the score or one of
   *  its parts), and whether it is the score; null when none is shown. */
  notation(): { serial: number; main: boolean } | null;
  tell(text: string): void;
  /** Item L55: for the sound of an instrument's chord symbols. */
  sounds: SoundHost;
}

/** The panel's icons, drawn as the app's (20 px, a 1.6 stroke), here because only the panel uses them. */
const ICONS = `<svg xmlns="http://www.w3.org/2000/svg" display="none">
<symbol id="i-eye" viewBox="0 0 20 20"><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.3"/></symbol>
<symbol id="i-eye-off" viewBox="0 0 20 20"><path d="M2.5 9s2.8 5 7.5 5 7.5-5 7.5-5M5.2 12.4 3.8 14.3M10 14v2.4M14.8 12.4l1.4 1.9"/></symbol>
<symbol id="i-up" viewBox="0 0 20 20"><path d="M10 16V4.5M5 9.5l5-5 5 5"/></symbol>
<symbol id="i-down" viewBox="0 0 20 20"><path d="M10 4v11.5M5 10.5l5 5 5-5"/></symbol>
<symbol id="i-del" viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2M5.8 6l.9 10.5h6.6L14.2 6"/></symbol>
<symbol id="i-dash" viewBox="0 0 20 20"><path d="M5 10h10"/></symbol>
<symbol id="i-multi" viewBox="0 0 20 20"><path d="M3 5.8l1.7 1.7L8 4.2M3 13.8l1.7 1.7L8 12.2M11 6h6M11 14h6"/></symbol>
</svg>`;

/** The settings popup open (item L5l4): an instrument's or a staff's, by its index in the score, the data-ly key of
 *  its cog, and its title; or (item L5l5) a system markings' row's, by its staff's id (`layer`), its groups the
 *  panel's. */
interface OpenSettings {
  staff: boolean;
  index: number;
  cog: string;
  title: string;
  settings: InstrumentSettings | StaffSettings | LayoutLayer;
  layer?: string;
}

/** A plural message of MuseScore's translations: Qt's form for `count` in the app's language (the first for one, and
 *  in French and Brazilian Portuguese for none too). */
function plural(forms: Record<string, string[]>, count: number): string {
  const list = forms[lang] ?? forms.en;
  const one = lang === 'fr' || lang === 'pt' ? count <= 1 : count === 1;
  return list[one ? 0 : Math.min(1, list.length - 1)];
}

/** TConv's name of a kind of system markings (translated(n)): `source` is its English ("Tempo(s)"). */
function systemName(source: string, n: number): string {
  const forms = SYSTEM_NAMES[source];
  return forms ? plural(forms, n) : source.replace('(s)', n === 1 ? '' : 's');
}

/** formatLayerTitle (SystemObjectsLayerTreeItem): "System markings" with none, "System markings hidden" with none
 *  shown, or the kinds shown: the first capitalized, then "<list>, <next>" and "<list> & <last>". */
function layerTitle(groups: LayoutGroup[]): string {
  if (!groups.length) return t('layoutSystem');
  const shown = groups.filter((group) => group.visible);
  if (!shown.length) return t('layoutSystemHidden');
  let title = systemName(shown[0].title, shown[0].n);
  if (shown.length === 1) return title;
  for (const group of shown.slice(1, -1)) title = t('layoutListNext', title, systemName(group.name, group.n));
  const last = shown[shown.length - 1];
  return t('layoutListLast', title, systemName(last.name, last.n));
}

const icon = (id: string) => `<svg class="i" aria-hidden="true"><use href="#${id}" /></svg>`;

/** A drag on a touch screen: how long a row is held still before it lifts, and how far the finger may move before
 *  that (more is the list's scrolling). */
const DRAG_HOLD = 300;
const DRAG_SLOP = 8;

/** Staff::staffName in the app's language (its clef's user name, which the engine gives in English), and "[LINK] …"
 *  before a staff linked to another (StaffTreeItem::init). */
function staffTitle(staff: LayoutStaff): string {
  const at = CLEF_NAMES.en.indexOf(staff.name);
  const name = at < 0 ? staff.name : (CLEF_NAMES[lang] ?? CLEF_NAMES.en)[at];
  return staff.linked ? t('layoutLinked', name) : name;
}

/** A row of the tree: an instrument or a system markings' row (`layer`, item L5l5), their parent the tree's root, or a
 *  staff (its parent the instrument). */
interface Row {
  key: string;
  staff: boolean;
  parent: string;
  /** Its row among its parent's rows, and how many rows the parent has (without "Add staff"). */
  index: number;
  count: number;
  /** AbstractLayoutPanelTreeItem::isRemovable: an instrument the notation has (PartTreeItem), a staff, or a system
   *  markings' row but the top one. */
  removable: boolean;
  /** isSelectable: every row but the top system markings' (SystemObjectsLayerTreeItem::init). */
  selectable: boolean;
  /** The instrument, or the one whose staff has the system markings. */
  part: LayoutPart;
  item?: LayoutStaff;
  layer?: LayoutLayer;
}

/** What moving a system markings' row does (RootTreeItem::buildSystemObjectsMoveParams): the system markings of the
 *  staff `source` go to `destination` (-1 for none), then below the bottom staff (`place` 1) or above it (2). */
interface SystemMove {
  source: number;
  destination: number;
  place: number;
}

/** MoveParams: staves or instruments (indices in the score) put before `destination` (-1 for none), or after it; or
 *  the system markings moved, by the row `layer` (its key) when that row is the one moved. */
type MoveOp =
  | { kind: 'staves' | 'parts'; list: number[]; destination: number; after: boolean }
  | { kind: 'system'; move: SystemMove; layer?: string };

/** A drag in the panel (item L5l7, LayoutPanelItemDelegate's drag and LayoutPanelTreeModel::startActiveDrag): the row
 *  pressed (`key`), which follows the pointer; each row its centre enters moves it there in the list (moveRows), and
 *  the drop does on the score only the last of those moves (endActiveDrag). With a mouse it starts once the pointer
 *  has moved; on a touch screen, after the row is held still. */
interface Drag {
  key: string;
  pointer: number;
  mouse: boolean;
  x: number;
  y: number;
  /** The pointer's height in the row pressed, from its top. */
  grab: number;
  active: boolean;
  timer: number;
  /** The root's rows (or the staves of the instrument whose staff is dragged) in the drag's order, by their keys. */
  order: string[] | null;
  /** The row the dragged row's centre is over (DropArea's entered), and the last move (m_activeDragMoveParams). */
  over: string | null;
  op: MoveOp | null;
  /** The panel's scrolling box (scrolled when the pointer nears its top or bottom). */
  scroller: HTMLElement | null;
  frame: number;
  /** On a touch screen, the element the touch began on. */
  touched?: HTMLElement;
}

/** An item of "More options" > "Instrument ordering" (item L5l9, LayoutPanelContextMenuModel::
 *  createInstrumentsOrderingItem): an order, its title its name (with "(Customized)" for the score's own copy), and
 *  whether it is checked. */
interface OrderItem {
  order: ScoreOrderData;
  checked: boolean;
}

/** A title's "&" is the menus' keyboard letter: a plain one is doubled. */
const plain = (text: string) => text.replace(/&/g, '&&');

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
  /** The settings popup (the browser's popover: Escape or a press outside closes it), and what it shows. */
  private readonly pop = document.createElement('div');
  private open: OpenSettings | null = null;
  /** Item L55: the sound of the chord symbols, in the settings open; one, so that it shows it at once when they are read again. */
  private chordSound: ChordSoundPicker | null = null;
  /** Whether the press on a cog started with its popup open. */
  private pressedOpen = false;
  /** "Select several" (item L5l7): on a touch screen, where there is no Ctrl nor Shift, each press on a row adds it to
   *  the selection or takes it away. Shown where a pointer is coarse. */
  private multi = false;
  private readonly coarse = matchMedia('(any-pointer: coarse)');
  /** The drag going on (item L5l7), and whether a click must be swallowed (the one a drag's release makes). */
  private drag: Drag | null = null;
  private swallow = false;
  /** "More options" > "Instrument ordering" (item L5l9): built, as the desktop's menu model, when another notation is
   *  shown (updateMenu), only for the score (buildMenu); its checks change when an order is set (updateOrderingMenu),
   *  not with an undo. `serial` is the notation it was built for. */
  private orderMenu: { serial: number; items: OrderItem[] } | null = null;
  private readonly noScroll = (event: TouchEvent) => {
    if (this.drag?.active && event.cancelable) event.preventDefault();
  };
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.drag?.active) return;
    // Escape puts the row back, and does not close the panel
    event.preventDefault();
    event.stopPropagation();
    this.endDrag(false);
  };

  constructor(host: LayoutHost) {
    this.host = host;
    this.el.className = 'ly';
    if (!document.getElementById('i-eye')) document.body.insertAdjacentHTML('beforeend', ICONS);
    this.pop.className = 'pop ly-set';
    this.pop.popover = 'auto';
    this.pop.setAttribute('role', 'dialog');
    document.body.append(this.pop);
    this.pop.addEventListener('toggle', (event) => {
      if ((event as ToggleEvent).newState !== 'closed' || !this.open) return;
      const cog = this.open.cog;
      this.open = null;
      // The focus goes back to the cog, unless it went elsewhere (a press outside)
      const focus = document.activeElement;
      const back = !focus || focus === document.body || this.pop.contains(focus);
      // Not drawn again: the press outside that closed it may be on a row of the panel, whose click must land
      const button = this.el.querySelector<HTMLElement>(`[data-ly="${cog}"]`);
      button?.setAttribute('aria-expanded', 'false');
      button?.classList.remove('on');
      if (back) button?.focus();
    });
    // LayoutControlPanel and LayoutPanelItemDelegate: Delete (and Backspace on a row) removes the selection
    this.el.addEventListener('keydown', (event) => {
      // Escape with the settings open closes them only, not the panel (on a tablet or phone)
      if (event.key === 'Escape' && this.open) {
        this.pop.hidePopover();
        event.stopPropagation();
        return;
      }
      const onRow = (event.target as HTMLElement).closest('.ly-sel');
      if (event.key !== 'Delete' && !(event.key === 'Backspace' && onRow)) return;
      if (!this.selected.length || (event.target as HTMLElement).closest('input, textarea')) return;
      event.preventDefault();
      void this.removeSelection();
    });
    // Dragging a row (item L5l7)
    this.el.addEventListener('pointerdown', (event) => this.pressRow(event));
    this.el.addEventListener('pointermove', (event) => this.moveDrag(event));
    this.el.addEventListener('pointerup', (event) => event.pointerId === this.drag?.pointer && this.endDrag(true, true));
    this.el.addEventListener('pointercancel', (event) => event.pointerId === this.drag?.pointer && this.endDrag(false, true));
    // A drag on a touch screen does not scroll the list, and its hold does not open the browser's menu
    this.el.addEventListener('touchmove', this.noScroll, { passive: false });
    this.el.addEventListener('contextmenu', (event) => this.drag && event.preventDefault());
    // The click a drag's release makes is not a press on a row
    this.el.addEventListener(
      'click',
      (event) => {
        if (!this.swallow) return;
        event.stopPropagation();
        event.preventDefault();
      },
      true,
    );
    // A click on the panel's empty space clears the selection (LayoutPanel's background MouseArea)
    this.el.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target === this.el || target.classList.contains('ly-list') || target.classList.contains('ly-hint')) this.select(null);
    });
  }

  /** Reads the instruments again from the engine (another score or part, or a change of the score). */
  async refresh(): Promise<void> {
    // A change from elsewhere ends a drag going on, which puts its row back
    if (this.drag) this.endDrag(false);
    try {
      this.hasScore = await this.host.ready();
      this.state = this.hasScore ? await this.host.engine.request('layout', {}) : { parts: [] };
    } catch {
      this.hasScore = false;
      this.state = { parts: [] };
    }
    if (this.hasScore) await this.buildOrderMenu();
    // What is no longer there leaves the selection (LayoutPanelTreeModel::load clears it on another notation)
    const known = new Set(this.rows().filter((row) => row.selectable).map((row) => row.key));
    this.selected = this.selected.filter((key) => known.has(key));
    this.render();
    // The settings open show the change (an undo too), or close when their instrument or staff is gone
    if (this.open) await this.loadSettings();
  }

  /** The root's rows (LayoutPanelTreeModel::load): each instrument, with the system markings' rows of its staves above
   *  it, or below it when they are below the bottom staff. */
  private rootRows(): Row[] {
    const rows: Row[] = [];
    const layerRow = (part: LayoutPart, layer: LayoutLayer) =>
      rows.push({ key: `y${layer.id}`, staff: false, parent: '', index: 0, count: 0, removable: !layer.top, selectable: !layer.top, part, layer });
    for (const part of this.state.parts) {
      for (const layer of part.layers ?? []) if (!layer.below) layerRow(part, layer);
      rows.push({ key: `p${part.id}`, staff: false, parent: '', index: 0, count: 0, removable: part.exists, selectable: true, part });
      for (const layer of part.layers ?? []) if (layer.below) layerRow(part, layer);
    }
    // During a drag of one of them, in the drag's order
    const order = this.drag?.order;
    if (order && !this.drag!.key.startsWith('s')) rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    rows.forEach((row, index) => Object.assign(row, { index, count: rows.length }));
    return rows;
  }

  /** An instrument's staves, during a drag of one of them in the drag's order. */
  private stavesOf(part: LayoutPart): LayoutStaff[] {
    const order = this.drag?.order;
    if (!order || !this.drag!.key.startsWith('s') || !part.staves.some((staff) => order.includes(`s${staff.id}`))) return part.staves;
    return [...part.staves].sort((a, b) => order.indexOf(`s${a.id}`) - order.indexOf(`s${b.id}`));
  }

  /** Every row: the root's, and the staves of the open instruments. */
  private rows(): Row[] {
    const rows: Row[] = [];
    for (const row of this.rootRows()) {
      rows.push(row);
      const part = row.part;
      if (row.layer || !part.exists || !this.expanded.has(part.id)) continue;
      const staves = this.stavesOf(part);
      staves.forEach((item, at) => {
        rows.push({ key: `s${item.id}`, staff: true, parent: part.id, index: at, count: staves.length, removable: true, selectable: true, part, item });
      });
    }
    return rows;
  }

  /** The rows selected, in the tree's order. */
  private selection(): Row[] {
    return this.rows().filter((row) => this.selected.includes(row.key));
  }

  /** Whether the score is shown: only there are the system markings listed, the top staff's always
   *  (LayoutPanelTreeModel::shouldShowSystemObjectLayers). */
  private inScore(): boolean {
    return this.state.parts.some((part) => (part.layers ?? []).length > 0);
  }

  /** The score's last staff (Staff::isLastOfScore), in the score, where every instrument is listed. */
  private lastStaff(): number {
    return this.state.parts.reduce((sum, part) => sum + part.staves.length, 0) - 1;
  }

  /** ItemMultiSelectionModel::select: a row alone; with Ctrl (or ⌘), or "Select several" on, added or taken away;
   *  with Shift the rows from the last one selected to it (of the same instrument, or instruments). null clears the
   *  selection. */
  private select(row: Row | null, event?: MouseEvent | KeyboardEvent): void {
    if (row && !row.selectable) return;
    if (!row) {
      if (!this.selected.length) return;
      this.selected = [];
      this.render();
      return;
    }
    // On a touch screen, "Select several" (item L5l7) makes each press add or take away, as Ctrl does
    const ctrl = this.multi || (!!event && (event.ctrlKey || event.metaKey));
    const shift = !!event && event.shiftKey && !ctrl;
    if (ctrl) {
      this.selected = this.selected.includes(row.key) ? this.selected.filter((key) => key !== row.key) : [...this.selected, row.key];
    } else if (shift && this.selected.length) {
      const rows = this.rows();
      const start = rows.find((r) => r.key === this.selected[this.selected.length - 1]);
      if (start && start.staff === row.staff && start.parent === row.parent) {
        const [from, to] = start.index < row.index ? [start.index, row.index] : [row.index, start.index];
        const range = rows
          .filter((r) => r.selectable && r.staff === row.staff && r.parent === row.parent && r.index >= from && r.index <= to)
          .map((r) => r.key);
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
   *  kind; here of one instrument too; not above the first row nor below the last; updateMovingUpAvailability: not
   *  above the top system markings; and those move one row at a time), or '' when it can. */
  private cannotMove(down: boolean): string {
    const rows = this.selection();
    if (!rows.length) return t('layoutSelectFirst');
    const first = rows[0];
    const together = rows.every(
      (row, i) => row.staff === first.staff && !row.layer === !first.layer && row.parent === first.parent && row.index === first.index + i,
    );
    if (!together) return t('layoutNotTogether');
    if (first.layer && rows.length > 1) return t('layoutSysOne');
    const last = rows[rows.length - 1];
    const minRow = !first.staff && this.rootRows()[0]?.layer ? 1 : 0;
    if (!down && first.index <= minRow) return t('layoutAtTop');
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

  /** moveSelectedRowsUp and moveSelectedRowsDown: moveRows to the row before the first or after the last. */
  private async moveSelection(down: boolean): Promise<void> {
    const why = this.cannotMove(down);
    if (why) {
      this.host.tell(why);
      return;
    }
    const rows = this.selection();
    const sourceRow = rows[0].index;
    const count = rows.length;
    const op = this.moveParams(sourceRow, count, down ? sourceRow + count : sourceRow - 1, rows[0].staff ? rows[0].part : undefined);
    // Without a drag the desktop moves the system markings even with no staff to go to (it removes them then:
    // RootTreeItem::moveChildrenOnScore); instruments the part has not move only in the desktop's list, until it is
    // drawn again: nothing changes here
    if (!op || (op.kind === 'parts' && !this.validMove(op))) return;
    await this.act(() => this.applyMove(op));
  }

  /** LayoutPanelTreeModel::moveRows' move on the tree as it is now (during a drag, as the drag left it): `count` rows
   *  from `sourceRow` to `destinationChild`, among the root's rows, or among the staves of the instrument `staffParent`.
   *  What it does on the score is RootTreeItem::buildMoveParams (a system markings' row moves itself; instruments that
   *  only pass one, the instruments' order staying, move it instead; else buildPartsMoveParams: the instruments the
   *  notation has, before the first one it has from there, or after the last) and PartTreeItem::buildMoveParams (before
   *  a staff, or after the last one). null when the desktop builds nothing. */
  private moveParams(sourceRow: number, count: number, destinationChild: number, staffParent?: LayoutPart): MoveOp | null {
    const sourceLast = sourceRow + count - 1;
    const destinationRow = sourceLast > destinationChild ? destinationChild : destinationChild + 1;
    if (staffParent) {
      const staves = this.stavesOf(staffParent);
      // The instrument's rows end with "Add staff": a move onto it goes after the last staff
      const after = destinationRow === staves.length;
      const destination = staves[after ? destinationRow - 1 : destinationRow];
      if (!destination) return null;
      const list = staves.slice(sourceRow, sourceRow + count).map((staff) => staff.staff);
      return { kind: 'staves', list, destination: destination.staff, after };
    }
    const root = this.rootRows();
    const source = root[sourceRow];
    if (!source) return null;
    let system: SystemMove | null | undefined;
    if (source.layer) {
      system = this.systemMove(root, sourceRow, 1, destinationRow);
    } else if (!this.partsOrderChanges(root, sourceRow, count, destinationRow)) {
      const newRow = sourceRow > destinationRow ? destinationRow : destinationRow - 1;
      if (root[newRow]?.layer) system = this.systemMove(root, sourceRow, count, newRow);
    }
    if (system !== undefined) return system && { kind: 'system', move: system, layer: source.layer ? source.key : undefined };
    const down = destinationRow > sourceRow;
    const list = root.slice(sourceRow, sourceRow + count).filter((row) => !row.layer && row.part.exists).map((row) => row.part.part);
    let at = destinationRow;
    let after = false;
    let destination: LayoutPart | undefined;
    do {
      const item = root[at];
      if (item && !item.layer && item.part.exists) {
        destination = item.part;
        break;
      }
      if (down) {
        at--;
        after = true;
      } else {
        at++;
        after = false;
      }
    } while (at >= 0 && at < root.length && !(at >= sourceRow && at < sourceRow + count));
    return { kind: 'parts', list, destination: destination?.part ?? -1, after };
  }

  /** MoveParams::isValid: something to move, and where (or below the bottom staff). */
  private validMove(op: MoveOp): boolean {
    if (op.kind === 'system') return op.move.destination >= 0 || op.move.place === 1;
    return op.list.length > 0 && op.destination >= 0;
  }

  /** moveChildrenOnScore: the move done on the score, an undoable change of the notation shown. */
  private async applyMove(op: MoveOp): Promise<void> {
    if (op.kind !== 'system') {
      await this.host.move(op.kind === 'staves', op.list, op.destination, op.after);
      return;
    }
    const move = op.move;
    // A system markings' row selected keeps its selection, now on the staff its system markings went to
    // (SystemObjectsLayerTreeItem::setStaff)
    const to = this.state.parts.flatMap((part) => part.staves).find((staff) => staff.staff === move.destination);
    if (op.layer && to && this.selected.includes(op.layer)) this.selected = this.selected.map((key) => (key === op.layer ? `y${to.id}` : key));
    await this.host.change(['sysMove', move.source, move.destination, move.place]);
  }

  /** RootTreeItem::partsOrderWillBeChanged: whether an instrument lies between the rows moved and where they go. */
  private partsOrderChanges(root: Row[], sourceRow: number, count: number, destinationRow: number): boolean {
    const between = sourceRow > destinationRow ? root.slice(destinationRow, sourceRow) : root.slice(sourceRow + count, destinationRow);
    return between.some((row) => !row.layer);
  }

  /** RootTreeItem::buildSystemObjectsMoveParams: a system markings' row moved to `destinationRow`, or instruments moved
   *  past one (that row then the one whose system markings move). null when the desktop moves nothing on the score. */
  private systemMove(root: Row[], sourceRow: number, count: number, destinationRow: number): SystemMove | null {
    const src = root[sourceRow];
    const dst = root[destinationRow];
    if (!src) return null;
    const last = this.lastStaff();
    // Past the last row: the system markings go to the score's last staff, below it
    if (src.layer && destinationRow >= root.length) return { source: src.layer.staff, destination: last, place: 1 };
    if (!dst) return null;
    // An instrument's first staff, or a system markings' row's staff
    const staffOf = (row: Row | undefined) => (row ? (row.layer ? row.layer.staff : row.part.staves[0]?.staff) : undefined);
    let layer: LayoutLayer | undefined;
    let destination: number | undefined;
    if (src.layer) {
      layer = src.layer;
      destination = staffOf(dst);
    } else if (dst.layer) {
      layer = dst.layer;
      destination = sourceRow > destinationRow ? staffOf(root[sourceRow + count]) : staffOf(src);
    }
    if (!layer) return null;
    const up = destinationRow < sourceRow;
    let place = 0;
    if (layer.below) {
      if ((src.layer && up) || (!src.layer && destinationRow > sourceRow)) place = 2;
    } else if (!src.layer && layer.staff === last && up) {
      place = 1;
    }
    return { source: layer.staff, destination: destination ?? -1, place };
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
    const parts = staves ? [] : rows.filter((row) => !row.layer);
    const layers = rows.filter((row) => row.layer).map((row) => row.layer!.id);
    // needWarnOnRemoveRows: only when instruments are among the rows (the count is every row's, as the desktop's)
    if (parts.length && this.host.hasParts()) {
      const answer = await ask(plural(REMOVE_ASK.title, rows.length), plural(REMOVE_ASK.text, rows.length), [
        { label: t('yes'), value: 'yes', primary: true },
        { label: t('no'), value: 'no' },
      ]);
      if (answer !== 'yes') return;
    }
    this.selected = [];
    await this.act(async () => {
      if (staves || parts.length) await this.host.remove(staves, (staves ? rows : parts).map((row) => (staves ? row.item!.staff : row.part.part)));
      if (!layers.length) return;
      // RootTreeItem::removeChildren: the instruments, then the system markings' rows, by their staves as they are now
      const state: LayoutState = parts.length ? await this.host.engine.request('layout', {}) : this.state;
      const list = state.parts.flatMap((part) => part.layers ?? []).filter((layer) => layers.includes(layer.id)).map((layer) => layer.staff);
      if (list.length) await this.host.change(['sysRemove', list]);
    });
  }

  /** Why Add > System markings cannot add now (LayoutPanelTreeModel::updateIsAddingSystemMarkingsAvailable: only in
   *  the score, and fewer system markings' rows than half the rows), or '' when it can. */
  private cannotAddSystem(): string {
    if (!this.inScore()) return t('layoutSysInPart');
    const root = this.rootRows();
    return root.filter((row) => row.layer).length < 0.5 * root.length ? '' : t('layoutSysEnough');
  }

  /** LayoutPanelTreeModel::addSystemMarkings on resolveNewSystemObjectStaff: the first staff of the first instrument
   *  selected, or else listed, that has no system markings. */
  private async addSystemMarkings(): Promise<void> {
    const free = (row: Row) => !row.staff && !row.layer && !(row.part.layers ?? []).length && row.part.staves.length > 0;
    // The selected rows in the order they were selected (selectedIndexes)
    const rows = this.rows();
    const selected = this.selected.map((key) => rows.find((row) => row.key === key)).filter((row): row is Row => !!row);
    const chosen = selected.find(free) ?? this.rootRows().find(free);
    if (!chosen) return;
    await this.act(() => this.host.change(['sysAdd', chosen.part.staves[0].staff]));
  }

  /** The Instruments dialog (item L5l6): Add > New instrument (InstrumentsActionsController::selectInstruments: OK sets
   *  the score's instruments, MasterNotationParts::setParts), or with `part` (its index in the score) its "Replace
   *  instrument" (PartTreeItem::replaceInstrument: the settings close, then the dialog chooses one). */
  private async openInstruments(part?: number, from?: HTMLElement): Promise<void> {
    if (this.busy) return;
    this.pop.hidePopover();
    if (!(await this.host.ready())) return;
    const opener =
      from ?? (part === undefined ? this.el.querySelector<HTMLElement>('[data-ly="add"]') : this.el.querySelector<HTMLElement>(`[data-ly="s${part}"]`));
    let catalog;
    try {
      // The names in the app's language (item L5l11), given once: the desktop reads them translated at start
      await giveInstrumentTexts(this.host.engine);
      catalog = await this.host.engine.request('instruments', {});
    } catch {
      return;
    }
    const { showInstrumentsDialog } = await import('./instrumentsDialog');
    const replaced = part === undefined ? undefined : catalog.parts.find((p) => p.part === part);
    if (part !== undefined && !replaced) return;
    const choice = await showInstrumentsDialog(catalog, opener, replaced && { instrument: replaced.instrument, name: replaced.name });
    // (a template is New score's only, item L10a2)
    if (choice === null || (typeof choice !== 'string' && 'template' in choice)) return;
    await this.act(() =>
      typeof choice === 'string' ? this.host.change(['instrumentReplace', part!, choice]) : this.host.change(['partsSet', JSON.stringify(choice)]),
    );
    // MasterNotationParts::setParts sets the score order: the menu's checks follow (scoreOrderChanged)
    if (typeof choice !== 'string') this.orderChanged(choice.order);
  }

  /** Item L10n3: the Instruments dialog asked for from elsewhere (the "instruments" action: the Timeline's Edit
   *  instruments), the focus going back to `opener`; the panel itself need not be shown. */
  addInstruments(opener: HTMLElement): Promise<void> {
    return this.openInstruments(undefined, opener);
  }

  /** LayoutPanelContextMenuModel::updateMenu and loadInstrumentOrders, when another notation is shown: in the score,
   *  the repository's orders, the custom one when they have not it, and the score's own when it is none of them (not
   *  customized); each checked when it is the score's and the instruments follow it, else the score's own copy
   *  "(Customized)" after it, checked. */
  private async buildOrderMenu(): Promise<void> {
    const notation = this.host.notation();
    if (!notation) return;
    if (this.orderMenu?.serial === notation.serial) return;
    this.orderMenu = { serial: notation.serial, items: [] };
    if (!notation.main) return;
    let data;
    try {
      data = await this.host.engine.request('scoreOrders', {});
    } catch {
      this.orderMenu = null;
      return;
    }
    const current = data.current;
    if (!current) return;
    const orders = [...data.orders];
    if (data.custom && !orders.some((order) => order.id === data.custom!.id)) orders.push(data.custom);
    if (!orders.some((order) => order.id === current.id)) orders.push({ ...current, customized: false });
    const items: OrderItem[] = [];
    for (const order of orders) {
      items.push({ order, checked: !current.customized && current.id === order.id });
      if (current.customized && current.id === order.id) items.push({ order: current, checked: true });
    }
    if (this.orderMenu?.serial === notation.serial) this.orderMenu.items = items;
  }

  /** updateOrderingMenu: an order set (by the menu or the Instruments dialog) checks the items with its id. */
  private orderChanged(id: string): void {
    for (const item of this.orderMenu?.items ?? []) item.checked = item.order.id === id;
  }

  /** The panel's "More options" (LayoutPanel's contextMenuModel, LayoutPanelContextMenuModel::buildMenu): in the score
   *  "Instrument ordering", then "Collapse all instruments" and "Expand all instruments". The orders' names are read
   *  when it opens, in the app's language (the instruments' translation, item L5l11, downloaded the first time). */
  async menu(): Promise<MenuNode[]> {
    const nodes: MenuNode[] = [];
    if (this.hasScore) await this.buildOrderMenu();
    const items = this.host.notation()?.main ? (this.orderMenu?.items ?? []) : [];
    if (items.length) {
      const titles = new Map<string, string>();
      let currentId: string | null = null;
      try {
        // Without the translation (no network), the names stay in English, as an import's
        await giveInstrumentTexts(this.host.engine).catch(() => {});
        const data = await this.host.engine.request('scoreOrders', {});
        for (const order of [...data.orders, data.custom, data.current]) if (order) titles.set(order.id, order.title);
        currentId = data.current?.id ?? null;
      } catch {
        // The names the menu was built with
      }
      // ScoreOrder::getName: "%1 (Customized)" for the score's own copy
      const name = (order: ScoreOrderData) => {
        const title = order.id === 'custom' ? t('instCustom') : (titles.get(order.id) ?? order.title);
        return (order.customized ? t('instCustomized', title) : title).trim();
      };
      nodes.push(
        {
          label: plain(t('layoutOrdering')),
          // The score's own order without a name (a score saved with none) is an empty row, which the desktop's menu
          // draws as a separator
          sub: () =>
            items.map((item): MenuNode => {
              const label = name(item.order);
              return label ? { label: plain(label), checked: item.checked, run: () => void this.setOrder(item.order.id, currentId) } : 'sep';
            }),
        },
        'sep',
      );
    }
    nodes.push(
      { label: plain(t('layoutCollapseAll')), run: () => this.expandAll(false) },
      { label: plain(t('layoutExpandAll')), run: () => this.expandAll(true) },
    );
    return nodes;
  }

  /** setInstrumentsOrder: the order set on the score (NotationParts::setScoreOrder: only its id and the brackets and
   *  bar lines; nothing when the score has it already), then the items with its id checked. */
  private async setOrder(id: string, currentId: string | null): Promise<void> {
    if (id !== currentId) await this.act(() => this.host.change(['scoreOrder', id]));
    this.orderChanged(id);
  }

  /** LayoutPanel's expandCollapseAll: every instrument that opens (the notation's) opened or closed; the staves no
   *  longer listed leave the selection. */
  private expandAll(expand: boolean): void {
    for (const part of this.state.parts) {
      if (!part.exists) continue;
      if (expand) this.expanded.add(part.id);
      else this.expanded.delete(part.id);
    }
    if (!expand) this.selected = this.selected.filter((key) => !key.startsWith('s'));
    this.render();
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

  /** The settings button (LayoutPanelItemDelegate's cog): the instrument's or the staff's settings (item L5l4), under
   *  it. Its name says whose they are. */
  private settings(key: string, staff: boolean, index: number, title: string, layer?: LayoutLayer): HTMLButtonElement {
    const cog = this.button('b ic ly-cog', `${t('layoutSettings')}: ${title}`, 'i-cog');
    cog.title = t('layoutSettings');
    cog.dataset.ly = key;
    // A system markings' row with none has its cog off (setSettingsEnabled), and says why
    if (layer && !layer.groups.length) {
      cog.setAttribute('aria-disabled', 'true');
      cog.title = t('layoutSysNone');
      cog.addEventListener('click', () => this.host.tell(t('layoutSysNone')));
      return cog;
    }
    cog.setAttribute('aria-haspopup', 'dialog');
    const isOpen = this.open?.cog === key;
    cog.setAttribute('aria-expanded', String(isOpen));
    cog.classList.toggle('on', isOpen);
    // A press on the cog of the popup open closes it (the browser closes it as a press outside), and does not open it
    // again: whether it was open is known when the press starts
    cog.addEventListener('pointerdown', () => (this.pressedOpen = this.open?.cog === key));
    cog.addEventListener('click', (event) => {
      if (event.detail !== 0 && this.pressedOpen) {
        this.pressedOpen = false;
        if (this.open) this.pop.hidePopover();
        return;
      }
      void this.openSettings(staff, index, key, title, event.detail === 0, layer?.id);
    });
    return cog;
  }

  /** The system markings' row of the staff with that id, in the panel's state. */
  private layerById(id: string): LayoutLayer | undefined {
    return this.state.parts.flatMap((part) => part.layers ?? []).find((layer) => layer.id === id);
  }

  /** Closes the settings popup (the panel closed). */
  closeSettings(): void {
    if (this.open) this.pop.hidePopover();
  }

  /** Opens the settings of an instrument or a staff under its cog (LayoutPanelItemDelegate::openPopup); from the
   *  keyboard, with the focus on its first control (needActiveFirstItem). */
  private async openSettings(staff: boolean, index: number, cog: string, title: string, keyboard: boolean, layer?: string): Promise<void> {
    if (this.open) this.pop.hidePopover();
    const settings = layer ? this.layerById(layer) : await this.request(staff, index);
    if (!settings) return;
    this.open = { staff, index, cog, title, settings, layer };
    this.pop.setAttribute('aria-label', `${t('layoutSettings')}: ${title}`);
    this.fillSettings();
    this.pop.showPopover();
    this.placeSettings();
    const button = this.el.querySelector<HTMLElement>(`[data-ly="${cog}"]`);
    button?.setAttribute('aria-expanded', 'true');
    button?.classList.add('on');
    if (keyboard) {
      const first = this.pop.querySelector<HTMLElement>('input, select:not(:disabled), button:not([aria-disabled="true"])');
      first?.focus();
      // The name selected, as the desktop's field opens
      if (first instanceof HTMLInputElement && first.type === 'text') first.select();
    }
  }

  private async request(staff: boolean, index: number): Promise<InstrumentSettings | StaffSettings | null> {
    try {
      if (!(await this.host.ready())) return null;
      return await this.host.engine.request('layoutSettings', { staff, index });
    } catch {
      return null;
    }
  }

  /** Reads the settings open again (after a change, or an undo), or closes them when the notation shown has not
   *  their instrument or staff any more. */
  private async loadSettings(): Promise<void> {
    const open = this.open;
    if (!open) return;
    // A system markings' row's: from the panel's state, read again before (refresh)
    const layer = open.layer ? this.layerById(open.layer) : undefined;
    const settings = open.layer ? (layer?.groups.length ? layer : null) : await this.request(open.staff, open.index);
    if (this.open !== open) return;
    if (!settings) {
      this.pop.hidePopover();
      return;
    }
    open.settings = settings;
    this.fillSettings();
  }

  /** Under the cog, at its left edge, inside the window; above it when there is no room below. */
  private placeSettings(): void {
    const cog = this.open && this.el.querySelector<HTMLElement>(`[data-ly="${this.open.cog}"]`);
    if (!cog) return;
    const r = cog.getBoundingClientRect();
    const width = this.pop.offsetWidth;
    const height = this.pop.offsetHeight;
    this.pop.style.left = `${Math.max(8, Math.min(r.left - 8, innerWidth - 8 - width))}px`;
    const below = r.bottom + 6;
    this.pop.style.top = `${below + height <= innerHeight - 8 ? below : Math.max(8, r.top - 6 - height)}px`;
  }

  /** A change made in the popup: done by the engine (which draws the pages and the panel again, and reads the
   *  settings again); the control that had the focus keeps it. */
  private async changeSettings(op: PartOp): Promise<void> {
    await this.act(async () => {
      await this.host.change(op);
      await this.loadSettings();
    });
  }

  /** The popup's content: InstrumentSettingsPopup or StaffSettingsPopup, with the values of the notation shown. */
  private fillSettings(): void {
    const open = this.open;
    if (!open) return;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.set;
    this.pop.replaceChildren();
    if (open.layer) this.fillLayer(open.settings as LayoutLayer);
    else if (open.staff) this.fillStaff(open.index, open.settings as StaffSettings);
    else this.fillInstrument(open.index, open.settings as InstrumentSettings);
    if (focused) this.pop.querySelector<HTMLElement>(`[data-set="${focused}"]`)?.focus();
  }

  /** A group of the popup: its controls, set apart from the group before by a hairline (SeparatorLine). */
  private group(...children: (HTMLElement | null)[]): HTMLElement {
    const group = document.createElement('div');
    group.className = 'ly-set-group';
    group.append(...children.filter((child): child is HTMLElement => !!child));
    this.pop.append(group);
    return group;
  }

  private heading(key: MessageKey, id?: string): HTMLElement {
    const h = document.createElement('p');
    h.className = 'ly-set-head';
    h.textContent = t(key);
    if (id) h.id = id;
    return h;
  }

  /** A text field (TextInputField) with its title: the change is made when editing finishes (Enter, or the focus
   *  leaving it), if the text changed. */
  private textField(key: string, title: string, value: string, change: (value: string) => void): HTMLElement {
    const label = document.createElement('label');
    label.className = 'ly-set-field';
    const span = document.createElement('span');
    span.textContent = title;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.dataset.set = key;
    input.spellcheck = false;
    const commit = () => {
      if (input.value !== value) change(input.value);
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') commit();
    });
    label.append(span, input);
    return label;
  }

  /** A checkbox; `why`, when it cannot be changed now. */
  private check(key: string, text: string, checked: boolean, change: (on: boolean) => void, why = ''): HTMLLabelElement {
    const label = document.createElement('label');
    label.className = 'dlg-check ly-set-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.dataset.set = key;
    if (why) {
      input.disabled = true;
      label.title = why;
      label.classList.add('off');
    } else {
      input.addEventListener('change', () => change(input.checked));
    }
    const span = document.createElement('span');
    span.textContent = text;
    label.append(input, span);
    return label;
  }

  /** "Hide empty staves" (a RadioButtonGroup of FlatRadioButtons): its three choices, by AutoOnOff. */
  private hideEmpty(key: string, title: MessageKey, choices: MessageKey[], value: number, change: (value: number) => void): HTMLElement {
    const group = document.createElement('div');
    group.setAttribute('role', 'radiogroup');
    const head = this.heading(title, `ly-set-${key}`);
    group.setAttribute('aria-labelledby', head.id);
    choices.forEach((choice, at) => {
      const label = document.createElement('label');
      label.className = 'dlg-check ly-set-check';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `ly-set-${key}`;
      input.checked = at === value;
      input.dataset.set = `${key}${at}`;
      input.addEventListener('change', () => input.checked && change(at));
      const span = document.createElement('span');
      span.textContent = t(choice);
      label.append(input, span);
      group.append(label);
    });
    const wrap = document.createElement('div');
    wrap.append(head, group);
    return wrap;
  }

  /** A button of the popup, the width of it (FlatButton). */
  private wideButton(key: string, text: string, run: () => void, why = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ly-set-btn';
    b.dataset.set = key;
    b.textContent = text;
    if (why) {
      b.setAttribute('aria-disabled', 'true');
      b.title = why;
    }
    b.addEventListener('click', () => (why ? this.host.tell(why) : run()));
    return b;
  }

  /** InstrumentSettingsPopup: the names (on the score, or on the part shown), "Hide empty staves", and "Replace
   *  instrument" in the score (the Instruments dialog) or "Reset all formatting" in a part. */
  private fillInstrument(part: number, s: InstrumentSettings): void {
    this.group(
      this.textField('name', t(s.mainScore ? 'isNameMain' : 'isNamePart'), s.name, (value) => void this.changeSettings(['instrumentSet', part, 0, value])),
      this.textField('abbr', t('isAbbreviation'), s.abbreviation, (value) => void this.changeSettings(['instrumentSet', part, 1, value])),
    );
    this.group(
      this.hideEmpty('hide', 'isHideEmpty', ['isAuto', 'isAlwaysHide', 'isNeverHide'], s.hideWhenEmpty, (value) =>
        void this.changeSettings(['instrumentSet', part, 2, String(value)]),
      ),
      // Checked when the staves hide together (Part::hideStavesWhenIndividuallyEmpty off), and not with "Never hide"
      s.multipleStaves
        ? this.check(
            'together',
            t('isHideTogether'),
            !s.hideStavesWhenIndividuallyEmpty,
            (on) => void this.changeSettings(['instrumentSet', part, 3, on ? '0' : '1']),
            s.hideWhenEmpty === 2 ? t('isNeverHide') : '',
          )
        : null,
    );
    this.group(
      s.mainScore
        ? this.wideButton('replace', t('isReplace'), () => void this.openInstruments(part))
        : this.wideButton('reset', t('isResetFormatting'), () => void this.resetFormatting(part)),
    );
    // Item L55: the instrument's chord symbols play a sound of their own, which "Replace instrument" does not change
    const { id, chords } = this.state.parts.find((item) => item.part === part) ?? {};
    if (!id || !chords) return;
    this.chordSound ??= new ChordSoundPicker(this.host.sounds);
    const field = document.createElement('div');
    field.className = 'ly-set-field';
    this.chordSound.title.className = 'ly-set-head';
    field.append(this.chordSound.title, this.chordSound.button);
    this.group(field);
    void this.chordSound.show([id]);
  }

  /** In a part, "Reset all formatting" (PartTreeItem::resetAllFormatting): the popup closes, the desktop's question,
   *  and on Yes the part's instrument is the score's again. */
  private async resetFormatting(part: number): Promise<void> {
    this.pop.hidePopover();
    // As the desktop shows it on Windows: Yes (the default), then No
    const answer = await ask(t('resetFormattingAsk'), t('resetFormattingText'), [
      { label: t('yes'), value: 'yes', primary: true },
      { label: t('no'), value: 'no' },
    ]);
    if (answer === 'yes') await this.act(() => this.host.change(['partFormat', part]));
  }

  /** StaffSettingsPopup: the staff type, in a part the voices shown, small and cutaway, "Hide empty staves", and
   *  "Create a linked staff". */
  private fillStaff(staff: number, s: StaffSettings): void {
    const names = STAFF_TYPE_NAMES[lang] ?? STAFF_TYPE_NAMES.en;
    const type = document.createElement('select');
    type.dataset.set = 'type';
    type.setAttribute('aria-labelledby', 'ly-set-type');
    for (const value of s.types) type.add(new Option(names[value] ?? STAFF_TYPE_NAMES.en[value], String(value), false, value === s.type));
    if (s.types.length > 1) {
      type.addEventListener('change', () => void this.changeSettings(['staffSet', staff, 0, Number(type.value)]));
    } else {
      // A dropdown with one choice is off (staffTypesDropdown.count > 1), and says why
      type.disabled = true;
      type.title = t('ssOneType');
    }
    this.group(this.heading('ssType', 'ly-set-type'), type);

    if (!s.mainScore) {
      const voices = document.createElement('div');
      voices.className = 'ly-set-voices';
      voices.setAttribute('role', 'group');
      voices.setAttribute('aria-labelledby', 'ly-set-voices');
      const shown = s.voices.filter(Boolean).length;
      s.voices.forEach((visible, voice) =>
        voices.append(
          this.check(
            `voice${voice}`,
            String(voice + 1),
            visible,
            (on) => void this.changeSettings(['staffSet', staff, 5 + voice, on ? 1 : 0]),
            visible && shown <= 1 ? t('ssOneVoice') : '',
          ),
        ),
      );
      const head = document.createElement('p');
      head.id = 'ly-set-voices';
      head.className = 'ly-set-label';
      head.textContent = t('ssVoices');
      this.group(head, voices);
    }

    this.group(
      this.check('small', t('ssSmall'), s.small, (on) => void this.changeSettings(['staffSet', staff, 1, on ? 1 : 0])),
      this.check('cutaway', t('ssCutaway'), s.cutaway, (on) => void this.changeSettings(['staffSet', staff, 2, on ? 1 : 0])),
    );
    this.group(
      this.hideEmpty('shide', 'ssHideEmpty', ['ssFollow', 'ssAlwaysHide', 'ssNeverHide'], s.hideWhenEmpty, (value) =>
        void this.changeSettings(['staffSet', staff, 3, value]),
      ),
      this.check('show', t('ssShowIfEmpty'), s.showIfEntireSystemEmpty, (on) => void this.changeSettings(['staffSet', staff, 4, on ? 1 : 0])),
    );
    const note = document.createElement('p');
    note.className = 'ly-set-note';
    note.textContent = t('ssLinkedText');
    this.group(
      this.wideButton('linked', t('ssLinked'), () => {
        // The popup closes (root.close()) and the staff is added in the score and its parts
        this.pop.hidePopover();
        void this.act(() => this.host.change(['staffLinked', staff]));
      }),
      note,
    );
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
    // The control bar's names by the kind of the first row selected (LayoutControlPanel's selectedItemsType)
    const first = this.selection()[0];
    const kind = first?.staff ? 'Staves' : first?.layer ? 'System' : '';
    const label = (base: 'layoutMoveUp' | 'layoutMoveDown' | 'layoutRemove') => t(`${base}${kind}` as MessageKey);

    // LayoutControlPanel: Add (LayoutPanelAddButton: a menu, "New instrument" being the Instruments dialog, and "System
    // markings") and the selection's Move up, Move down, Remove
    const bar = document.createElement('div');
    bar.className = 'ly-bar';
    const add = t('layoutAdd');
    const addButton = this.button('b ly-add', t('layoutAddWhat'), 'i-plus');
    addButton.dataset.ly = 'add';
    addButton.setAttribute('aria-haspopup', 'menu');
    addButton.setAttribute('aria-expanded', 'false');
    addButton.append(add);
    menuButton(
      addButton,
      () => t('layoutAddWhat'),
      () => {
        const why = this.cannotAddSystem();
        return [
          { label: plain(t('layoutNewInstrument')), run: () => void this.openInstruments() },
          'sep',
          { label: plain(t('layoutAddSystem')), disabled: !!why, hint: why, run: () => void this.addSystemMarkings() },
        ];
      },
    );
    bar.append(addButton);
    if (this.coarse.matches || this.multi) {
      const multi = this.button('b ic ly-multi', t('layoutMulti'), 'i-multi');
      multi.dataset.ly = 'multi';
      multi.title = t('layoutMultiTip');
      multi.setAttribute('aria-pressed', String(this.multi));
      multi.classList.toggle('on', this.multi);
      multi.addEventListener('click', () => {
        this.multi = !this.multi;
        this.render();
      });
      bar.append(multi);
    }
    bar.append(
      this.barButton('up', label('layoutMoveUp'), 'i-up', this.cannotMove(false), () => void this.moveSelection(false)),
      this.barButton('down', label('layoutMoveDown'), 'i-down', this.cannotMove(true), () => void this.moveSelection(true)),
      this.barButton('rm', label('layoutRemove'), 'i-del', this.cannotRemove(), () => void this.removeSelection()),
    );
    this.el.append(bar);

    const list = document.createElement('ul');
    list.className = 'ly-list';
    list.setAttribute('aria-label', t('layout'));
    for (const rootRow of this.rootRows()) {
      if (rootRow.layer) {
        list.append(this.layerItem(rootRow, rootRow.layer));
        continue;
      }
      const part = rootRow.part;
      const partRow = rowOf(`p${part.id}`);
      const item = document.createElement('li');
      item.className = 'ly-part';
      const row = document.createElement('div');
      row.className = 'ly-row';
      row.classList.toggle('hidden', !part.visible);
      row.classList.toggle('selected', this.selected.includes(partRow.key));
      row.dataset.row = partRow.key;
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
        row.append(disclosure, this.name(partRow, part.name, `n${part.part}`), this.settings(`s${part.part}`, false, part.part, part.name));
      } else {
        const name = this.name(partRow, part.name, `n${part.part}`);
        name.classList.add('ly-name-only');
        row.append(name);
      }
      item.append(row);

      if (open) {
        for (const staff of this.stavesOf(part)) {
          const staffRow = rowOf(`s${staff.id}`);
          const staffItem = document.createElement('li');
          staffItem.className = 'ly-row ly-staff';
          staffItem.classList.toggle('hidden', !staff.visible);
          staffItem.classList.toggle('selected', this.selected.includes(staffRow.key));
          staffItem.dataset.row = staffRow.key;
          const title = staffTitle(staff);
          const staffEye = this.eye(title, staff.visible, `t${staff.staff}`, t(staff.visible ? 'hideStaff' : 'showStaff'));
          staffEye.addEventListener('click', () => void this.act(() => this.host.setStaffVisible(staff.staff, !staff.visible, part.part)));
          staffItem.append(staffEye, this.name(staffRow, title, `m${staff.staff}`), this.settings(`c${staff.staff}`, true, staff.staff, `${part.name}: ${title}`));
          staves.append(staffItem);
        }
        // LayoutPanelItemControl: "Add staff", the last row under the instrument
        const addItem = document.createElement('li');
        addItem.className = 'ly-staff ly-add-staff';
        addItem.dataset.row = `c${part.id}`;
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
    if (this.inScore()) {
      const sysHint = document.createElement('p');
      sysHint.className = 'ly-hint';
      sysHint.textContent = t('layoutSysHint');
      this.el.append(sysHint);
    }

    if (focused !== undefined) this.el.querySelector<HTMLElement>(`[data-ly="${focused}"]`)?.focus();
  }

  /** A system markings' row (SystemObjectsLayerTreeItem in LayoutPanelItemDelegate): a dash where an instrument has its
   *  eye (showDashIcon), the kinds of system markings it has, which select it (but the top one's), and its cog. */
  private layerItem(row: Row, layer: LayoutLayer): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'ly-row ly-layer';
    item.classList.toggle('hidden', !layer.groups.some((group) => group.visible));
    item.classList.toggle('selected', this.selected.includes(row.key));
    item.dataset.row = row.key;
    const dash = document.createElement('span');
    dash.className = 'ly-dash';
    dash.innerHTML = icon('i-dash');
    const title = layerTitle(layer.groups);
    let name: HTMLElement;
    if (row.selectable) {
      name = this.name(row, title, `y${layer.staff}`);
    } else {
      // The top one is neither selected nor moved: its name says so
      name = document.createElement('span');
      name.className = 'ly-sel ly-fixed';
      name.title = t('layoutSysTop');
      const text = document.createElement('span');
      text.className = 'ly-name';
      text.textContent = title;
      name.append(text);
    }
    item.append(dash, name, this.settings(`l${layer.staff}`, false, layer.staff, title, layer));
    return item;
  }

  /** SystemObjectsLayerSettingsPopup: "Display at this position on the score", then each kind with its eye
   *  (VisibilityBox), which shows or hides all of them on this staff. */
  private fillLayer(layer: LayoutLayer): void {
    const list = document.createElement('div');
    list.className = 'ly-set-kinds';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-labelledby', 'ly-set-here');
    layer.groups.forEach((group, index) => {
      const title = systemName(group.title, group.n);
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'ly-set-kind';
      box.dataset.set = `g${index}`;
      box.setAttribute('aria-label', `${title}, ${t(group.visible ? 'layoutVisible' : 'layoutHidden')}`);
      box.title = t(group.visible ? 'sysMakeInvisible' : 'sysMakeVisible');
      box.classList.toggle('off', !group.visible);
      box.innerHTML = icon(group.visible ? 'i-eye' : 'i-eye-off');
      const text = document.createElement('span');
      text.textContent = title;
      box.append(text);
      box.addEventListener('click', () => void this.changeSettings(['sysVisible', layer.staff, index, !group.visible]));
      list.append(box);
    });
    this.group(this.heading('sysDisplayHere', 'ly-set-here'), list);
  }

  /** A press on a row that may become a drag (LayoutPanelItemDelegate's MouseArea, `Drag.active` only on a selectable
   *  row): on its name or its empty space, not on its eye, arrow or cog. */
  private pressRow(event: PointerEvent): void {
    if (this.drag?.active || this.busy || event.button !== 0 || !event.isPrimary) return;
    // A press that never became a drag, whose release was lost, gives way
    if (this.drag) this.endDrag(false);
    const target = event.target as HTMLElement;
    const button = target.closest('button');
    if (button && !button.classList.contains('ly-sel')) return;
    const line = target.closest<HTMLElement>('[data-row]');
    const row = line && this.rows().find((r) => r.key === line.dataset.row);
    if (!line || !row?.selectable) return;
    const mouse = event.pointerType === 'mouse';
    const drag: Drag = {
      key: row.key,
      pointer: event.pointerId,
      mouse,
      x: event.clientX,
      y: event.clientY,
      grab: event.clientY - line.getBoundingClientRect().top,
      active: false,
      timer: 0,
      order: null,
      over: null,
      op: null,
      scroller: null,
      frame: 0,
    };
    this.drag = drag;
    // On a touch screen the row is held still first: a move before that is the list's scrolling
    if (mouse) return;
    drag.timer = window.setTimeout(() => this.startDrag(), DRAG_HOLD);
    // The touch's events go to the element pressed even once the list is drawn again without it, so the drag stops
    // the scrolling there too
    target.addEventListener('touchmove', this.noScroll, { passive: false });
    drag.touched = target;
  }

  private moveDrag(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.active) {
      const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (!drag.mouse) {
        if (far > DRAG_SLOP) this.endDrag(false);
        return;
      }
      if (far < 4) return;
      drag.y = event.clientY;
      this.startDrag();
      return;
    }
    drag.y = event.clientY;
    this.followPointer();
  }

  /** startActiveDrag: the row lifts and follows the pointer; an instrument dragged closes to its row, as the
   *  desktop's (its staves leave the selection). */
  private startDrag(): void {
    const drag = this.drag;
    if (!drag || drag.active) return;
    const row = this.rows().find((r) => r.key === drag.key);
    if (!row || this.busy) {
      this.drag = null;
      return;
    }
    drag.active = true;
    if (this.open) this.pop.hidePopover();
    if (!row.staff && !row.layer && this.expanded.has(row.part.id)) {
      this.expanded.delete(row.part.id);
      this.selected = this.selected.filter((key) => !row.part.staves.some((staff) => key === `s${staff.id}`));
    }
    drag.order = row.staff ? this.stavesOf(row.part).map((staff) => `s${staff.id}`) : this.rootRows().map((r) => r.key);
    drag.over = drag.key;
    for (let box = this.el.parentElement; box; box = box.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(box).overflowY)) {
        drag.scroller = box;
        break;
      }
    }
    try {
      this.el.setPointerCapture(drag.pointer);
    } catch {
      // The pointer is already up: its release ends the drag
    }
    if (!drag.mouse) navigator.vibrate?.(10);
    addEventListener('keydown', this.escape, true);
    this.el.classList.add('ly-drag-on');
    this.render();
    this.placeDragged();
    drag.frame = requestAnimationFrame(() => this.autoScroll());
  }

  /** The row dragged, drawn where the pointer holds it. */
  private placeDragged(): void {
    const drag = this.drag;
    const line = drag?.active && this.el.querySelector<HTMLElement>(`[data-row="${drag.key}"]`);
    if (!drag || !line) return;
    const box = line.closest('li') ?? line;
    box.classList.add('ly-dragging');
    const shift = Number(box.dataset.shift ?? 0);
    const next = drag.y - drag.grab - (line.getBoundingClientRect().top - shift);
    box.dataset.shift = String(next);
    box.style.transform = `translateY(${next}px)`;
  }

  /** The row follows the pointer; when its centre enters another row (DropArea's entered), it moves there if that row
   *  takes it. */
  private followPointer(): void {
    const drag = this.drag;
    if (!drag?.active) return;
    this.placeDragged();
    const line = this.el.querySelector<HTMLElement>(`[data-row="${drag.key}"]`);
    if (!line) return;
    const r = line.getBoundingClientRect();
    const centre = r.top + r.height / 2;
    let over: string | null = null;
    for (const other of this.el.querySelectorAll<HTMLElement>('[data-row]')) {
      if (other === line) continue;
      const box = other.getBoundingClientRect();
      if (centre >= box.top && centre < box.bottom) {
        over = other.dataset.row ?? null;
        break;
      }
    }
    if (over === drag.over) return;
    drag.over = over;
    if (over) this.dropOn(over);
  }

  /** The dragged row entered the row `key`: if that row takes it (canAcceptDrop), moveRows of the dragged row alone to
   *  there, on the list only (m_dragInProgress); its move on the score is kept for the drop, when it is valid. */
  private dropOn(key: string): void {
    const drag = this.drag!;
    const rows = this.rows();
    const dragged = rows.find((row) => row.key === drag.key);
    const target = rows.find((row) => row.key === key);
    if (!dragged || !target || !this.accepts(target, dragged)) return;
    const op = this.moveParams(dragged.index, 1, target.index, dragged.staff ? dragged.part : undefined);
    if (!op || !this.validMove(op)) return;
    drag.op = op;
    // AbstractLayoutPanelTreeItem::moveChildren: the dragged row now where the other was
    const order = drag.order!;
    order.splice(order.indexOf(drag.key), 1);
    order.splice(target.index, 0, drag.key);
    this.render();
    this.placeDragged();
  }

  /** canAcceptDrop: a staff takes a staff of its instrument; an instrument, an instrument or a system markings' row
   *  (PartTreeItem); a system markings' row, any row but a staff, unless it is the top one (SystemObjectsLayerTreeItem:
   *  the desktop takes a staff there too, and then puts it among the instruments in its list, a case without sense
   *  that stays off here). */
  private accepts(target: Row, dragged: Row): boolean {
    if (target.key === dragged.key) return false;
    if (target.layer) return !target.layer.top && !dragged.staff;
    if (!target.staff) return !dragged.staff;
    return dragged.staff && dragged.parent === target.parent;
  }

  /** The list scrolls while the pointer is near its top or bottom, faster nearer the edge. */
  private autoScroll(): void {
    const drag = this.drag;
    if (!drag?.active) return;
    const box = drag.scroller;
    if (box) {
      const r = box.getBoundingClientRect();
      const edge = 40;
      const step = drag.y < r.top + edge ? -Math.ceil((r.top + edge - drag.y) / 4) : drag.y > r.bottom - edge ? Math.ceil((drag.y - r.bottom + edge) / 4) : 0;
      const before = box.scrollTop;
      if (step) box.scrollTop += step;
      if (box.scrollTop !== before) this.followPointer();
    }
    drag.frame = requestAnimationFrame(() => this.autoScroll());
  }

  /** endActiveDrag: the drop does on the score the last move the drag made (only that one, as the desktop's), and
   *  the list stays as the drag left it until the engine's answer draws it again; Escape or a cancelled touch puts
   *  the row back. `released`: the pointer is up (else its release is still to come). */
  private endDrag(drop: boolean, released = false): void {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    clearTimeout(drag.timer);
    drag.touched?.removeEventListener('touchmove', this.noScroll);
    cancelAnimationFrame(drag.frame);
    if (!drag.active) return;
    removeEventListener('keydown', this.escape, true);
    // The click the release makes comes right after it, in the same task: only that one is swallowed
    this.swallow = true;
    const clear = () => setTimeout(() => (this.swallow = false), 0);
    if (released) clear();
    else addEventListener('pointerup', clear, { capture: true, once: true });
    try {
      this.el.releasePointerCapture(drag.pointer);
    } catch {
      // Already released
    }
    this.el.classList.remove('ly-drag-on');
    const op = drop ? drag.op : null;
    if (!op) {
      this.render();
      return;
    }
    const box = this.el.querySelector<HTMLElement>('.ly-dragging');
    box?.classList.remove('ly-dragging');
    box?.style.removeProperty('transform');
    void this.act(() => this.applyMove(op)).then(() => this.refresh());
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
