// The Master palette (item L10g6), downloaded when it first opens: MuseScore's MasterPalette
// (src/palette/widgets/masterpalette.cpp), "masterpalette" (Shift+F9). A window that leaves the score usable (the
// desktop's modal=false): the list of its palettes (the master tree's, PaletteCreator::newMasterPaletteTree, in
// MasterPalette's order, with the key and time signatures' editors in their places) and the one chosen. A palette's
// cells are read only (PaletteWidget::setReadOnly): a click applies the cell to the selection (applyElementAtIndex, with
// the keys held), a cell dragged to the score is dropped there.
// Key signatures (KeyEditor, keyedit.cpp): its palette (the built-in key signatures, read only, and the user's own), and
// "Create key signature": a staff with a treble clef (KeyCanvas) where the accidentals of the palette under it are
// dragged, moved, snapped and deleted, Clear, and Add, which puts the key signature made at the palette's end. Time
// signatures (TimeDialog, timedialog.cpp): its palette (a cell clicked fills the fields), and "Create time signature":
// Value (the numerator and the denominator), Text (what the signature shows in their places), the beams' groups (item
// L10g10: NoteGroups, noteGroups.ts), and Add. The palettes the
// editors change are kept in this browser as the desktop keeps their files (keySignaturesDirPath and
// timeSignaturesDirPath). "Create key signature" and "Create time signature" of a palette's "More" (PaletteElementEditor)
// open the editor alone (EditorWindow), whose Add puts the signature made in that palette.
import './palettes.css';
import './masterPalette.css';
import { t } from './i18n';
import { closeMenus, menusOpen, openMenu } from './menus';
import { ask, button } from './dialog';
import { drawPage } from './draw';
import type { EngineClient } from './engineClient';
import type { KeyCanvas, PageFont, PaletteData } from './protocol';
import { PALETTE_ACTIONS } from './paletteData';

/** The palettes' actions' names (English), by their codes: the Beam selector's icons' (item L10g10) */
const PALETTE_ACTION_NAMES = new Map(
  PALETTE_ACTIONS.split('\n').map((line) => {
    const [code, , name] = line.split('\t');
    return [code, name] as const;
  }),
);
import { pressCell, setCellDragHost, type CellDragHost, type ScorePoint } from './cellDrag';
import { paletteScaling, paletteSprite, paletteTexts, paletteTextsSource } from './paletteCommon';
import { BEAM_ICONS, NoteGroups } from './noteGroups';

export interface MasterHost {
  engine: EngineClient;
  /** The engine is started (the palettes need no score) */
  ready(): Promise<boolean>;
  /** The fonts of a drawing made ready on the page */
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** NotationInteraction::applyPaletteElement: "palette-apply" with `args` ("master P C M" or "editor P C M") */
  apply(args: string): void;
  /** Where a cell dragged is dropped (cellDrag.ts) */
  drag: CellDragHost;
}

/** Where the editors' palettes the user changed are kept (their .mpal files, in base64) */
const KEYS_STORE = 'leve.keySignatures';
const TIMES_STORE = 'leve.timeSignatures';

/** MasterPalette's list, by the palettes' types: the master tree's palettes, the editors in place of its key and time
 *  signatures; then its Symbols (item L10g9, masterSymbols.ts) */
const ORDER = [
  'Clef', 'KeySig', 'TimeSig', 'Bracket', 'Accidental', 'Articulation', 'Ornament', 'Breath', 'GraceNote', 'NoteHead',
  'Line', 'BarLine', 'Arpeggio', 'Tremolo', 'Text', 'Tempo', 'Dynamic', 'Fingering', 'Repeat', 'FretboardDiagram',
  'Accordion', 'BagpipeEmbellishment', 'Layout', 'Beam',
] as const;
/** The editors' palettes in the engine's tree of them (leve::editorPaletteTree) */
const KEYS = 0;
const TIMES = 1;
const ACCIDENTALS = 2;
/** Item L10g10: NoteGroups' Beam selector */
const BEAMS = 3;
/** TimeDialog's nNominal: the denominators */
const DENOMINATORS = [1, 2, 4, 8, 16, 32, 64, 128];
/** KeyCanvas' height (its minimum, 80, and a little room above and below the staff) */
const CANVAS_HEIGHT = 96;
/** Under a finger the cells are larger than the palettes' scale, to be hit (as the panel's) */
const TOUCH_SCALE = 1.25;

const coarse = matchMedia('(pointer: coarse)');
const svgIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;

function stored(key: string): Uint8Array | null {
  try {
    const text = localStorage.getItem(key);
    if (!text) return null;
    const raw = atob(text);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}
function keep(key: string, bytes: Uint8Array): void {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    localStorage.setItem(key, btoa(raw));
  } catch {
    // (kept for this visit only)
  }
}

/** The texts of the palettes and of the three windows' own (their .ui files' contexts), in the app's language */
interface Texts {
  palette: Map<string, string>;
  master: Map<string, string>;
  keys: Map<string, string>;
  times: Map<string, string>;
  /** Item L10g9: SymbolDialog's (SymbolDialogBase) */
  symbols: Map<string, string>;
  /** Item L10g10: NoteGroups' own, and the palettes' actions' names (the Beam selector's) */
  groups: Map<string, string>;
  actions: Map<string, string>;
}

/** What both windows share: the texts, the master tree and the editors' palettes, asked of the engine once (the
 *  editors' again after a change) */
class Shared {
  readonly host: MasterHost;
  private textsAsked: Promise<Texts> | null = null;
  private masterAsked: Promise<PaletteData[] | null> | null = null;
  private editorsAsked: Promise<PaletteData[] | null> | null = null;
  /** The editors' palettes changed: their cells drawn again */
  version = 0;
  private readonly sprites = new Map<string, Promise<string | null>>();

  constructor(host: MasterHost) {
    this.host = host;
  }

  texts(): Promise<Texts> {
    this.textsAsked ??= paletteTextsSource().then((source) => ({
      palette: paletteTexts(source, ['palette', 'global']),
      master: paletteTexts(source, ['MasterPalette']),
      keys: paletteTexts(source, ['KeyEdit']),
      times: paletteTexts(source, ['TimeDialogBase']),
      symbols: paletteTexts(source, ['SymbolDialogBase']),
      groups: paletteTexts(source, ['NoteGroups']),
      actions: paletteTexts(source, ['action']),
    }));
    return this.textsAsked;
  }

  master(): Promise<PaletteData[] | null> {
    this.masterAsked ??= (async () => {
      if (!(await this.host.ready())) return null;
      // (with the actions' icons and names, which the master tree's ActionIcons take)
      const tree = await this.host.engine.request('palettes', { actions: PALETTE_ACTIONS, texts: await paletteTextsSource(), master: true });
      return tree?.length ? tree : null;
    })().catch((error: unknown) => {
      console.error('master palette:', error);
      this.masterAsked = null;
      return null;
    });
    return this.masterAsked;
  }

  /** KeyEditor's and TimeDialog's palettes (and KeyEditor's accidentals, and NoteGroups' Beam selector); first with the user's files kept here */
  editors(): Promise<PaletteData[] | null> {
    this.editorsAsked ??= (async () => {
      if (!(await this.master())) return null;
      const first = this.version === 0;
      const tree = await this.host.engine.request('palettes', {
        actions: '',
        texts: null,
        editors: true,
        ...(first ? { sigFiles: { keys: stored(KEYS_STORE), times: stored(TIMES_STORE) } } : {}),
      });
      return tree?.length === 4 ? tree : null;
    })().catch((error: unknown) => {
      console.error('master palette editors:', error);
      this.editorsAsked = null;
      return null;
    });
    return this.editorsAsked;
  }

  /** The editors' palettes changed (a cell added or deleted): asked again, kept in this browser (MasterPalette's
   *  closeEvent saves them; here at once, so that nothing is lost when the page closes) */
  async changed(): Promise<void> {
    this.version += 1;
    this.editorsAsked = null;
    for (const key of [...this.sprites.keys()]) if (key.startsWith('e')) this.sprites.delete(key);
    const saved = await this.host.engine.request('sigEditor', { command: 'save' }).catch(() => null);
    if (saved?.keys) keep(KEYS_STORE, saved.keys);
    if (saved?.times) keep(TIMES_STORE, saved.times);
    await this.editors();
  }

  sigEditor(command: string): Promise<Record<string, unknown> | null> {
    return this.host.engine
      .request('sigEditor', { command })
      .then((result) => result.answer)
      .catch(() => null);
  }

  sprite(editors: boolean, palette: number, width: number, height: number, scale: number): Promise<string | null> {
    const key = `${editors ? 'e' : 'm'}${palette}:${width}x${height}x${scale}`;
    let asked = this.sprites.get(key);
    if (!asked) {
      asked = paletteSprite(this.host.engine, this.host.fontsReady, { palette, width, height, scale, master: !editors, editors }).catch(
        (error: unknown) => {
          console.error('master palette cells:', error);
          this.sprites.delete(key);
          return null;
        },
      );
      this.sprites.set(key, asked);
    }
    return asked;
  }
}

let shared: Shared | null = null;
function sharedOf(host: MasterHost): Shared {
  shared ??= new Shared(host);
  return shared;
}

/** A palette's cells shown read only (PaletteWidget in a PaletteScrollArea), or of an editor */
class Grid {
  readonly el: HTMLElement;
  private readonly shared: Shared;
  private readonly editors: boolean;
  readonly palette: number;
  private readonly within: HTMLElement;
  private data: PaletteData | null = null;
  private columns = 1;
  private focus = 0;
  selected = -1;
  /** A cell clicked (after it is applied); `deletable`: the editors' palettes delete their cells (not read only) */
  private readonly options: {
    label: string;
    selectable?: boolean;
    deletable?: boolean;
    /** Item L10g10: a click does not apply the cell to the score (PaletteWidget::setApplyingElementsDisabled) */
    noApply?: boolean;
    clicked?: (cell: number) => void;
    dropHost?: CellDragHost;
    tr: (source: string, arg?: string) => string;
  };

  constructor(shared: Shared, editors: boolean, palette: number, within: HTMLElement, options: Grid['options']) {
    this.shared = shared;
    this.editors = editors;
    this.palette = palette;
    this.within = within;
    this.options = options;
    this.el = document.createElement('div');
    this.el.className = 'pal-grid mp-grid';
    this.el.setAttribute('role', 'listbox');
    this.el.setAttribute('aria-label', options.label);
    // (the cells keep the score's focus under the mouse: applyElementAtIndex gives the keyboard back to the score)
    this.el.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 0) event.preventDefault();
      const cell = this.cellOf(event.target);
      const item = this.item(cell);
      if (cell < 0 || !item) return;
      pressCell(
        event,
        item,
        `${this.editors ? 'editor' : 'master'} ${this.palette} ${cell}`,
        this.options.deletable ? () => this.menu(cell, item, 'first') : undefined,
        this.options.dropHost,
      );
    });
    this.el.addEventListener('click', (event) => {
      const cell = this.cellOf(event.target);
      if (cell >= 0) this.apply(cell, event);
    });
    this.el.addEventListener('keydown', (event) => this.key(event));
    this.el.addEventListener('contextmenu', (event) => {
      if (!this.options.deletable || event.defaultPrevented) return;
      const cell = this.cellOf(event.target);
      const item = this.item(cell);
      if (cell < 0 || !item) return;
      event.preventDefault();
      this.menu(cell, item, (event as PointerEvent).pointerType === 'mouse' || event.button === 2 ? 'none' : 'first');
    });
  }

  /** The cells of the palette (its data from the engine's tree), laid out in the width of `within` */
  show(data: PaletteData | null): void {
    this.data = data;
    this.el.dataset.size = '';
    this.layout();
  }

  /** PaletteWidget: the cells of the scaled grid size, as many as fit in a row, stretched to fill it */
  layout(): void {
    const data = this.data;
    const width = this.within.clientWidth - 2;
    if (!data || width <= 0) return;
    this.el.classList.toggle('pal-lines', data.drawGrid);
    const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
    const [gw, gh] = data.grid;
    const cw = Math.max(1, Math.round(gw * scale));
    const ch = Math.max(1, Math.round(gh * scale));
    const columns = Math.max(1, Math.floor(width / cw));
    const cellWidth = width < cw ? cw : Math.floor(cw + (width % cw) / columns);
    this.columns = columns;
    this.el.style.gridTemplateColumns = `repeat(${columns}, ${cellWidth}px)`;
    this.el.style.setProperty('--pal-h', `${ch}px`);
    const key = `${cellWidth}x${ch}x${scale}:${this.shared.version}:${data.cells.length}`;
    if (this.el.dataset.size === key) return;
    this.el.dataset.size = key;
    if (this.focus >= data.cells.length) this.focus = Math.max(0, data.cells.length - 1);
    const id = `mp-${this.editors ? 'e' : 'm'}${this.palette}`;
    const cells = data.cells.map((cell, number) => {
      const item = document.createElement('div');
      item.className = 'pal-cell';
      item.setAttribute('role', 'option');
      item.id = `${id}-${number}`;
      item.dataset.cell = String(number);
      item.tabIndex = number === this.focus ? 0 : -1;
      item.setAttribute('aria-selected', String(number === this.selected));
      item.title = cell.name;
      item.setAttribute('aria-label', cell.name);
      const icon = document.createElement('span');
      icon.className = 'pal-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.style.width = `${cellWidth}px`;
      icon.style.backgroundSize = `${cellWidth}px auto`;
      icon.style.backgroundPosition = `0 ${-number * ch}px`;
      item.append(icon);
      return item;
    });
    this.el.replaceChildren(...cells);
    if (!cells.length) {
      const none = document.createElement('p');
      none.className = 'pal-none';
      none.textContent = this.options.tr('No elements');
      this.el.append(none);
      return;
    }
    this.el.setAttribute('aria-busy', 'true');
    void this.shared.sprite(this.editors, this.palette, cellWidth, ch, scale).then((url) => {
      if (this.el.dataset.size !== key) return;
      this.el.removeAttribute('aria-busy');
      if (!url) return;
      for (const icon of this.el.querySelectorAll<HTMLElement>('.pal-icon')) icon.style.backgroundImage = `url(${url})`;
    });
  }

  private item(cell: number): HTMLElement | null {
    return cell < 0 ? null : this.el.querySelector<HTMLElement>(`.pal-cell[data-cell="${cell}"]`);
  }

  private cellOf(target: EventTarget | null): number {
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>('.pal-cell');
    return item && this.el.contains(item) ? Number(item.dataset.cell) : -1;
  }

  /** PaletteWidget's click: the cell applied to the selection with the keys held (mouseReleaseEvent:
   *  applyElementAtPosition); a selectable palette selects it too (TimeDialog's: boxClicked) */
  private apply(cell: number, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
    const modifiers = (keys.shiftKey ? 1 : 0) | (keys.ctrlKey || keys.metaKey ? 2 : 0);
    if (!this.options.noApply) this.shared.host.apply(`${this.editors ? 'editor' : 'master'} ${this.palette} ${cell} ${modifiers}`);
    this.setFocus(cell);
    if (this.options.selectable) this.select(cell);
    this.options.clicked?.(cell);
  }

  select(cell: number): void {
    this.selected = cell;
    for (const item of this.el.querySelectorAll<HTMLElement>('.pal-cell')) item.setAttribute('aria-selected', String(Number(item.dataset.cell) === cell));
  }

  private setFocus(cell: number): void {
    this.focus = cell;
    for (const item of this.el.querySelectorAll<HTMLElement>('.pal-cell')) item.tabIndex = Number(item.dataset.cell) === cell ? 0 : -1;
  }

  /** The cell's menu (PaletteWidget::contextMenuEvent): Delete, off for a read-only cell */
  private menu(cell: number, item: HTMLElement, focus: 'first' | 'none'): void {
    const data = this.data?.cells[cell];
    if (!data) return;
    openMenu([{ label: this.options.tr('Delete'), disabled: data.readOnly, run: () => void this.remove(cell) }], item, {
      label: item.title,
      focus,
      returnTo: item,
    });
  }

  /** PaletteWidget's Delete: asked first ("Delete palette cell"), then the cell taken out and the palette changed */
  private async remove(cell: number): Promise<void> {
    const data = this.data?.cells[cell];
    if (!data || data.readOnly || !this.options.deletable) return;
    const answer = await ask(
      this.options.tr('Delete palette cell'),
      this.options.tr('Are you sure you want to delete palette cell “%1”?', data.name),
      [
        { label: t('yes'), value: 'yes', primary: true },
        { label: t('no'), value: 'no' },
      ],
    );
    if (answer !== 'yes') {
      this.item(cell)?.focus();
      return;
    }
    const done = await this.shared.sigEditor(`cell-delete ${this.palette} ${cell}`);
    if (!done) return;
    if (this.selected === cell) this.selected = -1;
    else if (this.selected > cell) this.selected -= 1;
    await this.shared.changed();
    this.show((await this.shared.editors())?.[this.palette] ?? null);
    this.item(Math.min(cell, (this.data?.cells.length ?? 1) - 1))?.focus();
  }

  /** The arrows move in the grid, Home and End to the ends; Enter and Space apply the cell; Delete deletes it */
  private key(event: KeyboardEvent): void {
    const count = this.data?.cells.length ?? 0;
    if (event.altKey || !count) return;
    const at = this.focus;
    const last = count - 1;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.apply(at, event);
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.options.deletable) {
      event.preventDefault();
      event.stopPropagation();
      void this.remove(at);
      return;
    }
    let to = -1;
    if (event.key === 'ArrowRight') to = Math.min(last, at + 1);
    else if (event.key === 'ArrowLeft') to = Math.max(0, at - 1);
    else if (event.key === 'ArrowDown') to = Math.min(last, at + this.columns);
    else if (event.key === 'ArrowUp') to = Math.max(0, at - this.columns);
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = last;
    else return;
    event.preventDefault();
    event.stopPropagation();
    this.setFocus(to);
    const item = this.item(to);
    item?.focus();
    item?.scrollIntoView({ block: 'nearest' });
  }
}

/** A field with its label, in a row */
function labelled(text: string, field: HTMLElement, id: string): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'mp-label';
  label.htmlFor = id;
  label.textContent = text;
  field.id = id;
  return label;
}

/** "Create key signature" (KeyEditor's group box): the canvas, the accidentals, Clear and Add. `canvas` is the canvas'
 *  number in the engine (0 the Master palette's, 1 the editor alone's). `added`, after Add. */
class KeyCreate {
  readonly el: HTMLElement;
  private readonly shared: Shared;
  private readonly which: number;
  private readonly canvas: HTMLCanvasElement;
  private readonly status: HTMLElement;
  readonly accidentals: Grid;
  private readonly add: HTMLButtonElement;
  private queue: string[] = [];
  private busy = false;
  private pressed = false;
  private overCanvas = false;

  constructor(shared: Shared, texts: Texts, which: number, added: () => Promise<void>, tr: (source: string, arg?: string) => string) {
    this.shared = shared;
    this.which = which;
    const keyTr = (source: string) => texts.keys.get(source) ?? source;
    this.el = document.createElement('section');
    this.el.className = 'mp-create';
    const title = document.createElement('h3');
    title.className = 'mp-create-title';
    title.id = `mp-keycreate-${which}`;
    title.textContent = keyTr('Create key signature');
    this.el.setAttribute('aria-labelledby', title.id);
    // KeyCanvas: the staff where the accidentals are put; focused, Delete takes away the one selected
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mp-canvas';
    this.canvas.id = `mp-canvas-${which}`;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.status = document.createElement('p');
    this.status.className = 'mp-canvas-status';
    this.status.id = `mp-canvas-status-${which}`;
    this.status.setAttribute('role', 'status');
    this.canvas.setAttribute('aria-labelledby', `${title.id} ${this.status.id}`);
    const box = document.createElement('div');
    box.className = 'mp-canvas-box';
    box.append(this.canvas);
    const accidentalsBox = document.createElement('div');
    accidentalsBox.className = 'mp-accidentals';
    // (the accidentals go to the canvas, or to the score as any palette's cells)
    const dropHost: CellDragHost = {
      pointAt: (x, y) => {
        const r = this.canvas.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { page: -1, x: x - r.left, y: y - r.top };
        return shared.host.drag.pointAt(x, y);
      },
      preview: async (at: ScorePoint | null, source: string, keys: number) => {
        const cell = source.split(' ')[2];
        if (at?.page === -1) {
          this.overCanvas = true;
          this.send(`drag ${cell} ${at.x} ${at.y}`);
          return true;
        }
        if (this.overCanvas) {
          this.overCanvas = false;
          this.send('drag-end');
        }
        return shared.host.drag.preview(at, source, keys);
      },
      drop: (at: ScorePoint, source: string, keys: number) => {
        if (at.page === -1) this.send(`drop ${source.split(' ')[2]} ${at.x} ${at.y} ${keys & 2 ? 1 : 0}`);
        else shared.host.drag.drop(at, source, keys);
      },
    };
    this.accidentals = new Grid(shared, true, ACCIDENTALS, accidentalsBox, { label: tr('Accidentals'), dropHost, tr });
    accidentalsBox.append(this.accidentals.el);
    const row = document.createElement('div');
    row.className = 'mp-buttons';
    const clear = button(keyTr('Clear'), 'btn');
    clear.addEventListener('click', () => this.send('clear'));
    this.add = button(keyTr('Add'), 'btn primary');
    this.add.title = keyTr('Add time signature to master palette');
    // (one Add at a time; the button keeps the focus, so that Esc still reaches the window)
    let adding = false;
    this.add.addEventListener('click', async () => {
      if (adding) return;
      adding = true;
      await added();
      adding = false;
    });
    row.append(clear, this.add);
    this.el.append(title, box, this.status, row, accidentalsBox);

    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      this.canvas.focus({ preventScroll: true });
      this.canvas.setPointerCapture(event.pointerId);
      this.pressed = true;
      this.send(`press ${event.offsetX} ${event.offsetY}`);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.pressed) this.send(`move ${event.offsetX} ${event.offsetY}`);
    });
    const release = (event: PointerEvent) => {
      if (!this.pressed) return;
      this.pressed = false;
      this.send(`release ${event.ctrlKey || event.metaKey ? 1 : 0}`);
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('keydown', (event) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      event.stopPropagation();
      this.send('delete');
    });
    new ResizeObserver(() => this.send('draw')).observe(box);
  }

  /** An event of the canvas for the engine, in order; the moves and drags not yet sent are replaced by the last */
  private send(command: string): void {
    const verb = command.split(' ')[0];
    const last = this.queue[this.queue.length - 1];
    if (last !== undefined && last.split(' ')[0] === verb && (verb === 'move' || verb === 'drag' || verb === 'draw')) this.queue.pop();
    this.queue.push(command);
    if (!this.busy) void this.flush();
  }

  private async flush(): Promise<void> {
    this.busy = true;
    while (this.queue.length) {
      const command = this.queue.shift()!;
      const width = Math.max(1, Math.round(this.canvas.parentElement?.clientWidth ?? 0));
      if (width <= 1) continue;
      const result = await this.shared.host.engine
        .request('keyCanvas', { canvas: this.which, command, width, height: CANVAS_HEIGHT })
        .catch(() => null);
      if (result) await this.paint(result, width);
    }
    this.busy = false;
  }

  private async paint(result: KeyCanvas, width: number): Promise<void> {
    await this.shared.host.fontsReady(result.fonts);
    const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
    this.canvas.width = width * ratio;
    this.canvas.height = CANVAS_HEIGHT * ratio;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${CANVAS_HEIGHT}px`;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    drawPage(ctx, result.page, ratio, 0, 0);
    const { count, selected } = result.keyCanvas;
    this.status.textContent = `${count} · ${selected >= 0 ? selected + 1 : '–'}`;
    this.status.dataset.count = String(count);
    this.status.dataset.selected = String(selected);
  }

  /** The accidentals laid out again (the window's width changed) */
  layout(): void {
    this.accidentals.layout();
  }

  start(): void {
    void this.shared.editors().then((tree) => this.accidentals.show(tree?.[ACCIDENTALS] ?? null));
    this.send('draw');
  }
}

/** "Create time signature" (TimeDialog's group box): Value (zNominal and nNominal), Text (zText and nText), the beams'
 *  groups (NoteGroups, item L10g10: noteGroups.ts) and Add, which takes them. `which`: the NoteGroups' number in the
 *  engine (0 the Master palette's, 1 the editor alone's). */
class TimeCreate {
  readonly el: HTMLElement;
  private readonly fields: { z: HTMLInputElement; n: HTMLSelectElement; zText: HTMLInputElement; nText: HTMLInputElement };
  private readonly add: HTMLButtonElement;
  private readonly groups: NoteGroups;
  /** NoteGroups' Beam selector (iconPalette): read only, its icons dragged to a note, or clicked */
  readonly selector: Grid;
  private adding = false;

  constructor(shared: Shared, which: number, texts: Texts, added: (args: string) => Promise<void>) {
    const tr = (source: string) => texts.times.get(source) ?? source;
    this.el = document.createElement('section');
    this.el.className = 'mp-create';
    const title = document.createElement('h3');
    title.className = 'mp-create-title';
    title.id = `mp-timecreate-${which}`;
    title.textContent = tr('Create time signature');
    this.el.setAttribute('aria-labelledby', title.id);
    const z = document.createElement('input');
    z.type = 'number';
    z.className = 'inp mp-num';
    z.min = '1';
    z.max = '999';
    z.step = '1';
    z.value = '4';
    z.inputMode = 'numeric';
    const n = document.createElement('select');
    n.className = 'inp mp-select';
    n.setAttribute('aria-label', `${tr('Value:').replace(/:$/, '')} /`);
    for (const d of DENOMINATORS) n.append(new Option(String(d), String(d), d === 4, d === 4));
    const zText = document.createElement('input');
    zText.type = 'text';
    zText.className = 'inp mp-text';
    zText.value = '4';
    zText.autocomplete = 'off';
    const nText = document.createElement('input');
    nText.type = 'text';
    nText.className = 'inp mp-text';
    nText.value = '4';
    nText.autocomplete = 'off';
    nText.setAttribute('aria-label', `${tr('Text:').replace(/:$/, '')} /`);
    this.fields = { z, n, zText, nText };
    const slash = () => {
      const span = document.createElement('span');
      span.className = 'mp-slash';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = '/';
      return span;
    };
    const value = document.createElement('div');
    value.className = 'mp-row';
    value.append(labelled(tr('Value:'), z, `mp-z-${which}`), z, slash(), n);
    const text = document.createElement('div');
    text.className = 'mp-row';
    text.append(labelled(tr('Text:'), zText, `mp-ztext-${which}`), zText, slash(), nText);
    // NoteGroups: the beams' groups of the signature in the fields
    this.groups = new NoteGroups(
      {
        engine: shared.host.engine,
        fontsReady: shared.host.fontsReady,
        sigEditor: (command) => shared.sigEditor(command),
        drag: shared.host.drag,
        tr: (source) => texts.groups.get(source) ?? source,
        action: (code) => texts.actions.get(PALETTE_ACTION_NAMES.get(code) ?? code) ?? PALETTE_ACTION_NAMES.get(code) ?? code,
      },
      which,
    );
    this.selector = new Grid(shared, true, BEAMS, this.groups.selector, {
      label: texts.groups.get('Beam selector') ?? 'Beam selector',
      noApply: true,
      dropHost: this.groups.dropHost,
      tr: (source) => texts.palette.get(source) ?? source,
      clicked: (cell) => this.groups.applyIcon(cell),
    });
    this.groups.selector.append(this.selector.el);
    void shared.editors().then((tree) => {
      this.selector.show(tree?.[BEAMS] ?? null);
      this.layout();
    });
    // (TimeDialog's zChanged, nChanged and textChanged: the groups are the signature's own, Groups::endings)
    const fieldsChanged = () => {
      const numerator = Math.min(999, Math.max(1, Math.round(Number(z.value) || 1)));
      void this.groups.set(numerator, Number(n.value), -1, zText.value, nText.value);
    };
    z.addEventListener('change', fieldsChanged);
    z.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') fieldsChanged();
    });
    n.addEventListener('change', fieldsChanged);
    zText.addEventListener('input', fieldsChanged);
    nText.addEventListener('input', fieldsChanged);
    const row = document.createElement('div');
    row.className = 'mp-buttons mp-buttons-end';
    this.add = button(tr('Add'), 'btn primary');
    this.add.title = tr('Add time signature to master palette');
    this.add.addEventListener('click', async () => {
      const numerator = Math.min(999, Math.max(1, Math.round(Number(z.value) || 1)));
      z.value = String(numerator);
      // (one Add at a time; the button keeps the focus, so that Esc still reaches the window)
      if (this.adding) return;
      this.adding = true;
      await this.groups.settled();
      await added(`${numerator} ${n.value} ${which}\t${zText.value}\t${nText.value}`);
      this.adding = false;
    });
    row.append(this.add);
    this.el.append(title, value, text, this.groups.el, row);
  }

  /** The Beam selector as wide as its four icons, at the palettes' scale */
  layout(): void {
    const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
    this.groups.selector.style.width = `${BEAM_ICONS.length * Math.round(27 * scale) + 2}px`;
    this.selector.layout();
  }

  /** TimeDialog::paletteChanged: the cell's signature in the fields, or the fields off for a cell that is not one */
  chosen(cell: number, answer: Record<string, unknown> | null): void {
    const timeSig = answer?.timeSig === true;
    for (const field of Object.values(this.fields)) field.disabled = !timeSig;
    this.add.disabled = !timeSig;
    this.groups.setEnabled(timeSig);
    if (!timeSig || !answer) return;
    this.fields.z.value = String(answer.z);
    this.fields.n.value = String(answer.n);
    this.fields.zText.value = String(answer.zText ?? '');
    this.fields.nText.value = String(answer.nText ?? '');
    // (groups->setSig with the cell's groups, or the signature's own when it has none)
    void this.groups.set(Number(answer.z), Number(answer.n), cell, this.fields.zText.value, this.fields.nText.value);
  }
}

/** Item L10h5: the beam groups `which` of the time signature's properties (TimeSignaturePropertiesDialog's NoteGroups), with
 *  their Beam selector; the engine has the signature already */
export async function beamGroups(host: MasterHost, which: number): Promise<{ el: HTMLElement; nodes(): Promise<string>; layout(): void }> {
  setCellDragHost(host.drag);
  const shared = sharedOf(host);
  const [texts, tree] = await Promise.all([shared.texts(), shared.editors()]);
  const groups = new NoteGroups(
    {
      engine: host.engine,
      fontsReady: host.fontsReady,
      sigEditor: (command) => shared.sigEditor(command),
      // (the dialog covers the score: an icon goes to an example only)
      drag: { pointAt: () => null, preview: () => Promise.resolve(false), drop: () => {} },
      tr: (source) => texts.groups.get(source) ?? source,
      action: (code) => texts.actions.get(PALETTE_ACTION_NAMES.get(code) ?? code) ?? PALETTE_ACTION_NAMES.get(code) ?? code,
    },
    which,
  );
  const selector = new Grid(shared, true, BEAMS, groups.selector, {
    label: texts.groups.get('Beam selector') ?? 'Beam selector',
    noApply: true,
    dropHost: groups.dropHost,
    tr: (source) => texts.palette.get(source) ?? source,
    clicked: (cell) => groups.applyIcon(cell),
  });
  groups.selector.append(selector.el);
  selector.show(tree?.[BEAMS] ?? null);
  void groups.refresh();
  return {
    el: groups.el,
    nodes: () => groups.nodes(),
    layout: () => {
      const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
      groups.selector.style.width = `${BEAM_ICONS.length * Math.round(27 * scale) + 2}px`;
      selector.layout();
    },
  };
}

/** The Master palette's window */
export class MasterPalette {
  readonly el: HTMLElement;
  private readonly shared: Shared;
  private readonly tabs: HTMLElement;
  private readonly choose: HTMLSelectElement;
  private readonly page: HTMLElement;
  private readonly title: HTMLElement;
  /** The list's entries: a palette of the master tree, or an editor */
  private entries: { name: string; kind: 'palette' | 'keys' | 'times' | 'symbols'; palette: number }[] = [];
  /** Item L10g9: the Symbols, made when first chosen and kept (each range keeps its search, font and flag) */
  private symbols: import('./masterSymbols').SymbolsPage | null = null;
  private symbolsLoading: Promise<import('./masterSymbols').SymbolsPage> | null = null;
  private current = 0;
  private built: Promise<boolean> | null = null;
  private grids: Grid[] = [];
  /** Item L10g10: the time signatures' Create time signature, when shown (its Beam selector laid out with the grids) */
  private timeCreate: TimeCreate | null = null;
  private texts: Texts | null = null;

  constructor(host: MasterHost) {
    setCellDragHost(host.drag);
    this.shared = sharedOf(host);
    this.el = document.createElement('section');
    this.el.className = 'mp';
    this.el.id = 'master-palette';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'false');
    this.el.setAttribute('aria-labelledby', 'mp-title');
    this.el.hidden = true;
    const head = document.createElement('header');
    head.className = 'mp-head';
    this.title = document.createElement('h2');
    this.title.id = 'mp-title';
    this.title.textContent = 'Master palette';
    const close = button('', 'b ic');
    close.setAttribute('aria-label', t('close'));
    close.title = t('close');
    close.innerHTML = svgIcon('close');
    close.addEventListener('click', () => this.close());
    head.append(this.title, close);
    const body = document.createElement('div');
    body.className = 'mp-body';
    // MasterPalette's treeWidget: the palettes, one chosen at a time (a list of tabs; on a phone, a list to choose from)
    this.tabs = document.createElement('div');
    this.tabs.className = 'mp-tabs';
    this.tabs.setAttribute('role', 'tablist');
    this.tabs.setAttribute('aria-orientation', 'vertical');
    this.tabs.addEventListener('keydown', (event) => this.tabKey(event));
    this.choose = document.createElement('select');
    this.choose.className = 'inp mp-choose';
    this.choose.addEventListener('change', () => this.showEntry(Number(this.choose.value)));
    this.page = document.createElement('div');
    this.page.className = 'mp-page';
    this.page.id = 'mp-page';
    this.page.setAttribute('role', 'tabpanel');
    body.append(this.tabs, this.choose, this.page);
    this.el.append(head, body);
    this.el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      // (a cell's menu open: Esc closes it alone)
      if (menusOpen()) closeMenus(true);
      else this.close();
    });
    new ResizeObserver(() => this.layout()).observe(this.page);
    coarse.addEventListener('change', () => this.layout());
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** Opens the window, on the palette chosen last (or the one named: toggleMasterPalette's selectedPaletteName) */
  async show(): Promise<void> {
    this.el.hidden = false;
    this.built ??= this.build();
    if (!(await this.built)) {
      this.built = null;
      return;
    }
    this.showEntry(this.current, false);
  }

  close(): void {
    if (this.el.hidden) return;
    const inside = this.el.contains(document.activeElement);
    this.el.hidden = true;
    if (inside) (document.querySelector<HTMLElement>('#score-canvas, .view') ?? document.body).focus?.({ preventScroll: true });
  }

  private tr(source: string, arg = ''): string {
    return (this.texts?.palette.get(source) ?? source).replace('%1', arg);
  }

  /** The list of palettes, from the master tree */
  private async build(): Promise<boolean> {
    this.page.setAttribute('aria-busy', 'true');
    const [texts, master] = await Promise.all([this.shared.texts(), this.shared.master()]);
    this.page.removeAttribute('aria-busy');
    this.texts = texts;
    this.title.textContent = texts.master.get('Master palette') ?? 'Master palette';
    if (!master) {
      const failed = document.createElement('p');
      failed.className = 'empty';
      failed.textContent = t('palettesFailed');
      this.page.replaceChildren(failed);
      return false;
    }
    this.entries = ORDER.flatMap((type) => {
      const palette = master.findIndex((p) => p.type === type);
      if (palette < 0) return [];
      const kind = type === 'KeySig' ? 'keys' : type === 'TimeSig' ? 'times' : 'palette';
      return [{ name: master[palette].name, kind, palette } as const];
    });
    // (MasterPalette's last item, "Symbols", over SymbolDialog's ranges)
    this.entries.push({ name: texts.palette.get('Symbols') ?? 'Symbols', kind: 'symbols', palette: -1 });
    this.tabs.replaceChildren(
      ...this.entries.map((entry, index) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'mp-tab';
        tab.id = `mp-tab-${index}`;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', this.page.id);
        tab.textContent = entry.name;
        tab.addEventListener('click', () => this.showEntry(index));
        return tab;
      }),
    );
    this.choose.setAttribute('aria-label', this.title.textContent);
    this.choose.replaceChildren(...this.entries.map((entry, index) => new Option(entry.name, String(index))));
    return true;
  }

  /** ArrowUp and ArrowDown, Home and End move in the list, and show the palette */
  private tabKey(event: KeyboardEvent): void {
    const count = this.entries.length;
    let to = -1;
    if (event.key === 'ArrowDown') to = (this.current + 1) % count;
    else if (event.key === 'ArrowUp') to = (this.current - 1 + count) % count;
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = count - 1;
    else return;
    event.preventDefault();
    this.showEntry(to);
    document.getElementById(`mp-tab-${to}`)?.focus();
  }

  /** MasterPalette::currentChanged: the palette or the editor of the entry `index` in the stack's place */
  private showEntry(index: number, rebuild = true): void {
    const entry = this.entries[index];
    if (!entry || !this.texts) return;
    const same = index === this.current && this.page.childElementCount > 0;
    this.current = index;
    this.choose.value = String(index);
    for (const tab of this.tabs.querySelectorAll<HTMLElement>('.mp-tab')) {
      const on = tab.id === `mp-tab-${index}`;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    this.page.setAttribute('aria-labelledby', `mp-tab-${index}`);
    if (same && !rebuild) {
      this.layout();
      return;
    }
    this.grids = [];
    this.timeCreate = null;
    const texts = this.texts;
    const tr = (source: string, arg?: string) => this.tr(source, arg);
    this.page.classList.toggle('mp-page-symbols', entry.kind === 'symbols');
    if (entry.kind === 'symbols') {
      void this.showSymbols(entry.name, index);
      return;
    }
    const scroll = document.createElement('div');
    scroll.className = 'mp-scroll';
    if (entry.kind === 'palette') {
      const grid = new Grid(this.shared, false, entry.palette, scroll, { label: entry.name, tr });
      scroll.append(grid.el);
      this.grids.push(grid);
      this.page.replaceChildren(scroll);
      void this.shared.master().then((tree) => grid.show(tree?.[entry.palette] ?? null));
      return;
    }
    if (entry.kind === 'keys') {
      // KeyEditor: its palette (cells deleted unless built in), and Create key signature
      const grid = new Grid(this.shared, true, KEYS, scroll, { label: entry.name, deletable: true, tr });
      scroll.append(grid.el);
      this.grids.push(grid);
      const create = new KeyCreate(
        this.shared,
        texts,
        0,
        async () => {
          const answer = await this.shared.sigEditor('key-add 0 1');
          if (!answer) return;
          await this.shared.changed();
          grid.show((await this.shared.editors())?.[KEYS] ?? null);
        },
        tr,
      );
      this.grids.push(create.accidentals);
      this.page.replaceChildren(scroll, create.el);
      void this.shared.editors().then((tree) => grid.show(tree?.[KEYS] ?? null));
      create.start();
      return;
    }
    // TimeDialog: its palette, selectable (a cell clicked fills the fields), and Create time signature
    let create: TimeCreate | null = null;
    const grid = new Grid(this.shared, true, TIMES, scroll, {
      label: entry.name,
      selectable: true,
      deletable: true,
      tr,
      clicked: (cell) => void this.shared.sigEditor(`time-cell ${cell}`).then((answer) => create?.chosen(cell, answer)),
    });
    scroll.append(grid.el);
    this.grids.push(grid);
    create = new TimeCreate(this.shared, 0, texts, async (args) => {
      const answer = await this.shared.sigEditor(`time-add ${args.replace(/^(\S+ \S+ \S+)/, '$1 1')}`);
      if (!answer) return;
      await this.shared.changed();
      const tree = await this.shared.editors();
      grid.show(tree?.[TIMES] ?? null);
      // (sp->setSelected: the cell added selected)
      if (typeof answer.added === 'number' && answer.added >= 0) grid.select(answer.added);
    });
    this.timeCreate = create;
    this.page.replaceChildren(scroll, create.el);
    void this.shared.editors().then(async (tree) => {
      grid.show(tree?.[TIMES] ?? null);
      // (the dialog starts on the third cell, 4/4: sp->setSelected(2) and paletteChanged(2))
      if (grid.selected < 0 && tree?.[TIMES]?.cells.length) {
        grid.select(2);
        create?.chosen(2, await this.shared.sigEditor('time-cell 2'));
      }
    });
  }

  private layout(): void {
    for (const grid of this.grids) grid.layout();
    this.timeCreate?.layout();
    if (this.entries[this.current]?.kind === 'symbols') this.symbols?.layout();
  }

  /** Item L10g9: the Symbols (SymbolDialog), downloaded and made the first time */
  private async showSymbols(name: string, index: number): Promise<void> {
    const texts = this.texts!;
    this.page.setAttribute('aria-busy', 'true');
    this.symbolsLoading ??= import('./masterSymbols').then(
      ({ SymbolsPage }) =>
        new SymbolsPage(
          {
            engine: this.shared.host.engine,
            ready: async () => !!(await this.shared.master()),
            fontsReady: this.shared.host.fontsReady,
            apply: (args) => this.shared.host.apply(args),
            tr: (source) => texts.symbols.get(source) ?? source,
            paletteTr: (source) => this.tr(source),
          },
          name,
        ),
    );
    const symbols = await this.symbolsLoading.catch((error: unknown) => {
      console.error('master palette symbols:', error);
      this.symbolsLoading = null;
      return null;
    });
    if (this.current !== index) return;
    this.page.removeAttribute('aria-busy');
    if (!symbols) return;
    this.symbols = symbols;
    this.page.replaceChildren(symbols.el);
    if (!(await symbols.start()) && this.current === index) {
      const failed = document.createElement('p');
      failed.className = 'empty';
      failed.textContent = t('palettesFailed');
      this.page.replaceChildren(failed);
      this.symbols = null;
      this.symbolsLoading = null;
      return;
    }
    symbols.layout();
  }
}

/** "Create key signature" and "Create time signature" of a palette's "More" (PaletteElementEditor::open): the editor
 *  alone, without its palette (showKeyPalette and showTimePalette false), whose Add gives the signature made to
 *  `added` (PaletteElementEditor::onElementAdded puts it in that palette) */
export class EditorWindow {
  readonly el: HTMLElement;
  private readonly shared: Shared;
  private readonly title: HTMLElement;
  private readonly body: HTMLElement;
  private kind: 'key' | 'time' | null = null;
  private added: (() => Promise<void>) | null = null;
  private keyCreate: KeyCreate | null = null;
  private timeCreate: TimeCreate | null = null;

  constructor(host: MasterHost) {
    setCellDragHost(host.drag);
    this.shared = sharedOf(host);
    this.el = document.createElement('section');
    this.el.className = 'mp mp-alone';
    this.el.id = 'sig-editor';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'false');
    this.el.setAttribute('aria-labelledby', 'sig-editor-title');
    this.el.hidden = true;
    const head = document.createElement('header');
    head.className = 'mp-head';
    this.title = document.createElement('h2');
    this.title.id = 'sig-editor-title';
    const close = button('', 'b ic');
    close.setAttribute('aria-label', t('close'));
    close.title = t('close');
    close.innerHTML = svgIcon('close');
    close.addEventListener('click', () => this.close());
    head.append(this.title, close);
    this.body = document.createElement('div');
    this.body.className = 'mp-page mp-alone-page';
    this.el.append(head, this.body);
    this.el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      // (a cell's menu open: Esc closes it alone)
      if (menusOpen()) closeMenus(true);
      else this.close();
    });
    new ResizeObserver(() => {
      this.keyCreate?.layout();
      this.timeCreate?.layout();
    }).observe(this.body);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** Opened for the key or the time signatures (raised when open already: interactive()->raise) */
  async show(kind: 'key' | 'time', added: () => Promise<void>): Promise<void> {
    this.added = added;
    this.el.hidden = false;
    const [texts, master] = await Promise.all([this.shared.texts(), this.shared.master()]);
    if (!master) return;
    const name = master.find((p) => p.type === (kind === 'key' ? 'KeySig' : 'TimeSig'))?.name ?? '';
    // (the window's title: KeyEditor's and TimeDialog's, the palette's name)
    this.title.textContent = name;
    if (this.kind === kind) return;
    this.kind = kind;
    this.keyCreate = null;
    this.timeCreate = null;
    const tr = (source: string, arg = '') => (texts.palette.get(source) ?? source).replace('%1', arg);
    if (kind === 'key') {
      const create = new KeyCreate(
        this.shared,
        texts,
        1,
        async () => {
          if (await this.shared.sigEditor('key-add 1 0')) await this.added?.();
        },
        tr,
      );
      this.keyCreate = create;
      this.body.replaceChildren(create.el);
      create.start();
    } else {
      const create = new TimeCreate(this.shared, 1, texts, async (args) => {
        if (await this.shared.sigEditor(`time-add ${args.replace(/^(\S+ \S+ \S+)/, '$1 0')}`)) await this.added?.();
      });
      this.timeCreate = create;
      this.body.replaceChildren(create.el);
      // (TimeDialog starts on its palette's third cell, 4/4, hidden here)
      create.chosen(2, await this.shared.sigEditor('time-cell 2'));
    }
    (this.body.querySelector<HTMLElement>('canvas, input') ?? this.el).focus({ preventScroll: true });
  }

  close(): void {
    this.el.hidden = true;
  }
}
