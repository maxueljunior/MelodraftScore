// The Master palette's Symbols (item L10g9), downloaded when the entry is first chosen: MuseScore's SymbolDialog
// (src/palette/widgets/symboldialog.cpp) in MasterPalette's stack. The SMuFL ranges (Smufl::smuflRanges: "All symbols"
// first, then the others, as MasterPalette's tree lists them under "Symbols"), each a dialog of its own: Search and
// Clear, the symbols of the range in a palette of 64 by 64 with its grid drawn (createSymbols: a Symbol in the font
// chosen for each symbol whose name, in the app's language, contains the text searched), "System flag" (the symbols
// applied as system symbols) and "Font:" (the music fonts, the score's own chosen at first). A click applies the cell to
// the selection with the keys held, and a cell dragged to the score is dropped there, as any palette's. The list of the
// symbols comes from the engine when a range, a font or a search changes, and only the rows in view are drawn, a piece of
// the palette at a time (All symbols has nearly 3,000).
import './masterSymbols.css';
import { drawPage } from './draw';
import type { EngineClient } from './engineClient';
import type { PageFont, SymbolFonts } from './protocol';
import { pressCell } from './cellDrag';
import { inkColor, paletteScaling } from './paletteCommon';

export interface SymbolsHost {
  engine: EngineClient;
  /** The palettes' files ready in the engine (the Master palette's tree asked) */
  ready(): Promise<boolean>;
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** "palette-apply" with `args` ("msym <SMuFL name> <font> <system> M") */
  apply(args: string): void;
  /** SymbolDialog's texts (its .ui's context, SymbolDialogBase), and the palettes' ("palette" and "global") */
  tr(source: string): string;
  paletteTr(source: string): string;
}

/** The cells drawn at a time (a picture each piece; at most 64 cells of 80 pixels at 3 pixels a pixel, under a
 *  canvas' 32,767) */
const CHUNK = 64;
/** Under a finger the cells are larger, to be hit (as the panel's) */
const TOUCH_SCALE = 1.25;
const ALL_SYMBOLS = 'All symbols';
const coarse = matchMedia('(pointer: coarse)');

/** What each range's dialog keeps (each SymbolDialog has its own fields) */
interface RangeState {
  font: number;
  search: string;
  system: boolean;
}

/** The picture of a piece of the palette */
interface Piece {
  url: string | null;
}

export class SymbolsPage {
  readonly el: HTMLElement;
  private readonly host: SymbolsHost;
  private readonly rangeSelect: HTMLSelectElement;
  private readonly search: HTMLInputElement;
  private readonly scroller: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly none: HTMLElement;
  private readonly system: HTMLInputElement;
  private readonly fontSelect: HTMLSelectElement;
  private fonts: SymbolFonts | null = null;
  private ranges: [string, number][] = [];
  private range = -1;
  private readonly states = new Map<number, RangeState>();
  /** The palette the engine made last: its number, and its cells ([SMuFL name, name]) */
  private build = 0;
  private builtFor = -1;
  private cells: [string, string][] = [];
  private gridSize: [number, number] = [64, 64];
  private columns = 1;
  private cellWidth = 64;
  private cellHeight = 64;
  private scale = 1;
  private focusIndex = 0;
  private selected = -1;
  private readonly pieces = new Map<string, Promise<Piece>>();
  private readonly loaded = new Map<string, Piece>();
  private frame = 0;
  private searchTimer = 0;
  private started: Promise<boolean> | null = null;

  constructor(host: SymbolsHost, label: string) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'mps';
    // The range (MasterPalette's tree under "Symbols"), Search and Clear
    const bar = document.createElement('div');
    bar.className = 'mps-bar';
    this.rangeSelect = document.createElement('select');
    this.rangeSelect.className = 'inp mps-range';
    this.rangeSelect.setAttribute('aria-label', label);
    this.rangeSelect.addEventListener('change', () => void this.showRange(Number(this.rangeSelect.value)));
    this.search = document.createElement('input');
    this.search.type = 'search';
    this.search.className = 'inp mps-search';
    this.search.placeholder = host.tr('Search');
    this.search.setAttribute('aria-label', host.tr('Search'));
    this.search.autocomplete = 'off';
    this.search.spellcheck = false;
    // (on_search_textChanged: the palette made again with each letter; here once the typing pauses)
    this.search.addEventListener('input', () => {
      const state = this.state();
      if (!state) return;
      state.search = this.search.value;
      clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => void this.make(), 150);
    });
    this.search.addEventListener('keydown', (event) => {
      // (Esc in the field clears it first, as a search field; empty, the window closes)
      if (event.key === 'Escape' && this.search.value) {
        event.preventDefault();
        event.stopPropagation();
        this.clear();
      }
    });
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'btn mps-clear';
    clear.textContent = host.tr('Clear');
    clear.addEventListener('click', () => {
      this.clear();
      this.search.focus();
    });
    bar.append(this.rangeSelect, this.search, clear);

    // The palette (PaletteWidget in a PaletteScrollArea): only the rows in view are made
    this.scroller = document.createElement('div');
    this.scroller.className = 'mps-scroll';
    this.spacer = document.createElement('div');
    this.spacer.className = 'mps-spacer';
    this.grid = document.createElement('div');
    this.grid.className = 'pal-grid pal-lines mps-grid';
    this.grid.setAttribute('role', 'listbox');
    this.none = document.createElement('p');
    this.none.className = 'pal-none mps-none';
    this.none.hidden = true;
    this.spacer.append(this.grid);
    this.scroller.append(this.spacer, this.none);
    this.scroller.addEventListener('scroll', () => this.schedule());
    // (the cells keep the score's focus under the mouse: applyElementAtIndex gives the keyboard back to the score)
    this.grid.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 0) event.preventDefault();
      const item = (event.target as HTMLElement).closest<HTMLElement>('.pal-cell');
      if (!item) return;
      const index = Number(item.dataset.cell);
      pressCell(event, item, () => this.source(index));
    });
    this.grid.addEventListener('click', (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>('.pal-cell');
      if (item) this.apply(Number(item.dataset.cell), event);
    });
    this.grid.addEventListener('keydown', (event) => this.key(event));

    // System flag, and Font:
    const foot = document.createElement('div');
    foot.className = 'mps-foot';
    const systemLabel = document.createElement('label');
    systemLabel.className = 'dlg-check';
    this.system = document.createElement('input');
    this.system.type = 'checkbox';
    this.system.id = 'mps-system';
    // (systemFlagChanged: the cells' symbols get the flag; nothing to draw again)
    this.system.addEventListener('change', () => {
      const state = this.state();
      if (state) state.system = this.system.checked;
    });
    const systemText = document.createElement('span');
    systemText.textContent = host.tr('System flag');
    systemLabel.append(this.system, systemText);
    const fontLabel = document.createElement('label');
    fontLabel.className = 'mps-font';
    this.fontSelect = document.createElement('select');
    this.fontSelect.className = 'inp';
    this.fontSelect.id = 'mps-font';
    fontLabel.htmlFor = this.fontSelect.id;
    fontLabel.textContent = host.tr('Font:');
    // (systemFontChanged: the palette made again in that font)
    this.fontSelect.addEventListener('change', () => {
      const state = this.state();
      if (!state) return;
      state.font = Number(this.fontSelect.value);
      void this.make();
    });
    const fontRow = document.createElement('div');
    fontRow.className = 'mps-font-row';
    fontRow.append(fontLabel, this.fontSelect);
    foot.append(systemLabel, fontRow);

    this.el.append(bar, this.scroller, foot);
    new ResizeObserver(() => this.layout()).observe(this.scroller);
    coarse.addEventListener('change', () => this.layout());
  }

  /** Shown: the fonts and the ranges asked of the engine the first time, then "All symbols" (MasterPalette's first
   *  SymbolDialog, made with it) */
  start(): Promise<boolean> {
    this.started ??= (async () => {
      if (!(await this.host.ready())) return false;
      const [fonts, ranges] = await Promise.all([
        this.host.engine.request('symbolFonts', {}).catch(() => null),
        this.host.engine.request('symbolRanges', {}).catch(() => [] as [string, number][]),
      ]);
      if (!fonts?.fonts.length || !ranges.length) return false;
      this.fonts = fonts;
      this.ranges = ranges;
      this.fontSelect.replaceChildren(...fonts.fonts.map(([name], i) => new Option(name, String(i))));
      // (MasterPalette's tree: "All symbols" first, then each range in Smufl::smuflRanges' order)
      const all = ranges.findIndex(([name]) => name === ALL_SYMBOLS);
      const order = [all, ...ranges.map((_, i) => i).filter((i) => i !== all)].filter((i) => i >= 0);
      this.rangeSelect.replaceChildren(...order.map((i) => new Option(ranges[i][0], String(i))));
      await this.showRange(order[0]);
      return true;
    })().catch((error: unknown) => {
      console.error('master palette symbols:', error);
      this.started = null;
      return false;
    });
    return this.started;
  }

  private state(): RangeState | undefined {
    return this.states.get(this.range);
  }

  /** MasterPalette::currentChanged to a range: its dialog (made the first time, with the score's font) */
  private async showRange(range: number): Promise<void> {
    this.range = range;
    this.rangeSelect.value = String(range);
    let state = this.states.get(range);
    if (!state) {
      state = { font: this.fonts?.score ?? 0, search: '', system: false };
      this.states.set(range, state);
    }
    this.grid.setAttribute('aria-label', this.ranges[range]?.[0] ?? '');
    this.search.value = state.search;
    this.system.checked = state.system;
    this.fontSelect.value = String(state.font);
    await this.make();
  }

  /** on_clearSearch_clicked */
  private clear(): void {
    const state = this.state();
    clearTimeout(this.searchTimer);
    this.search.value = '';
    if (!state || !state.search) return;
    state.search = '';
    void this.make();
  }

  /** createSymbols: the palette made by the engine for the range, the font and the search */
  private async make(): Promise<void> {
    const state = this.state();
    if (!state || this.range < 0) return;
    clearTimeout(this.searchTimer);
    const build = ++this.build;
    this.grid.setAttribute('aria-busy', 'true');
    const made = await this.host.engine
      .request('symbolPalette', { range: this.range, font: state.font, search: state.search, system: state.system })
      .catch(() => null);
    if (build !== this.build) return;
    this.grid.removeAttribute('aria-busy');
    this.builtFor = build;
    this.cells = made?.cells ?? [];
    this.gridSize = made?.grid ?? [64, 64];
    this.pieces.clear();
    this.retire();
    this.focusIndex = 0;
    this.selected = -1;
    this.scroller.scrollTop = 0;
    this.none.hidden = this.cells.length > 0;
    this.none.textContent = state.search ? this.host.paletteTr('No results found') : this.host.paletteTr('No elements');
    this.el.dataset.cells = String(this.cells.length);
    this.layout();
  }

  /** PaletteWidget: the cells of the scaled grid size, as many as fit in a row, stretched to fill it (rectForCellAt) */
  layout(): void {
    const width = this.scroller.clientWidth;
    if (!width || this.builtFor < 0) return;
    const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
    const cw = Math.max(1, Math.round(this.gridSize[0] * scale));
    const ch = Math.max(1, Math.round(this.gridSize[1] * scale));
    const columns = Math.max(1, Math.floor(width / cw));
    const cellWidth = width < cw ? cw : Math.floor(cw + (width % cw) / columns);
    if (cellWidth !== this.cellWidth || ch !== this.cellHeight || scale !== this.scale) {
      // (another size: the pieces drawn again)
      this.pieces.clear();
      this.retire();
    }
    this.columns = columns;
    this.cellWidth = cellWidth;
    this.cellHeight = ch;
    this.scale = scale;
    this.grid.style.gridTemplateColumns = `repeat(${columns}, ${cellWidth}px)`;
    this.grid.style.setProperty('--pal-h', `${ch}px`);
    this.spacer.style.height = `${Math.ceil(this.cells.length / columns) * ch}px`;
    this.render();
  }

  private schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  /** The rows in view (and one more each side), and the cell with the keyboard's place always among them */
  private render(): void {
    const ch = this.cellHeight;
    const top = Math.max(0, Math.floor(this.scroller.scrollTop / ch) - 1);
    const bottom = Math.ceil((this.scroller.scrollTop + this.scroller.clientHeight) / ch) + 1;
    const first = top * this.columns;
    const end = Math.min(this.cells.length, bottom * this.columns);
    this.grid.style.transform = `translateY(${top * ch}px)`;
    const focused = this.grid.contains(document.activeElement);
    const items: HTMLElement[] = [];
    for (let i = first; i < end; i++) items.push(this.cellItem(i));
    this.grid.replaceChildren(...items);
    if (focused) this.grid.querySelector<HTMLElement>(`[data-cell="${this.focusIndex}"]`)?.focus({ preventScroll: true });
    // (the keyboard's way in: the cell with its place, or the first in view)
    if (!this.grid.querySelector('[tabindex="0"]')) items[0]?.setAttribute('tabindex', '0');
  }

  private cellItem(index: number): HTMLElement {
    const [, name] = this.cells[index];
    const item = document.createElement('div');
    item.className = 'pal-cell';
    item.setAttribute('role', 'option');
    item.id = `mps-${index}`;
    item.dataset.cell = String(index);
    item.tabIndex = index === this.focusIndex ? 0 : -1;
    item.setAttribute('aria-selected', String(index === this.selected));
    item.title = name;
    item.setAttribute('aria-label', name);
    const icon = document.createElement('span');
    icon.className = 'pal-icon';
    icon.setAttribute('aria-hidden', 'true');
    item.append(icon);
    const piece = Math.floor(index / CHUNK);
    const at = index % CHUNK;
    const key = this.pieceKey(piece);
    const loaded = this.loaded.get(key);
    if (loaded) this.paint(icon, loaded, at);
    else {
      item.setAttribute('aria-busy', 'true');
      void this.piece(piece).then((drawn) => {
        if (!item.isConnected) return;
        item.removeAttribute('aria-busy');
        this.paint(icon, drawn, at);
      });
    }
    return item;
  }

  /** The pictures drawn so far forgotten, and freed once the cells that show them are gone */
  private retire(): void {
    const urls = [...this.loaded.values()].flatMap((piece) => (piece.url ? [piece.url] : []));
    this.loaded.clear();
    if (urls.length) window.setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), 2000);
  }

  private pieceKey(piece: number): string {
    return `${this.builtFor}:${piece}:${this.cellWidth}x${this.cellHeight}x${this.scale}`;
  }

  private paint(icon: HTMLElement, piece: Piece, at: number): void {
    if (!piece.url) return;
    icon.style.width = `${this.cellWidth}px`;
    icon.style.backgroundImage = `url(${piece.url})`;
    icon.style.backgroundSize = `${this.cellWidth}px auto`;
    icon.style.backgroundPosition = `0 ${-at * this.cellHeight}px`;
  }

  /** A piece of the palette's cells drawn by the engine (leve_action_palette_cells of the Symbols), asked once */
  private piece(piece: number): Promise<Piece> {
    const key = this.pieceKey(piece);
    let asked = this.pieces.get(key);
    if (asked) return asked;
    const [build, width, height, scale] = [this.builtFor, this.cellWidth, this.cellHeight, this.scale];
    asked = this.host.engine
      .request('paletteCells', { palette: 0, width, height, scale, color: inkColor(), symbols: true, first: piece * CHUNK, count: CHUNK })
      .then(async (data): Promise<Piece> => {
        // (a palette made since: the engine drew that one, not this)
        if (!data || build !== this.build) return { url: null };
        await this.host.fontsReady(data.fonts);
        const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
        const canvas = document.createElement('canvas');
        canvas.width = width * ratio;
        canvas.height = Math.max(1, height * data.cells[2] * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return { url: null };
        drawPage(ctx, data.page, ratio, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
        const drawn = { url: blob ? URL.createObjectURL(blob) : null };
        // (drawn for a palette or a size gone since: not shown)
        if (this.pieces.get(key) !== asked) {
          if (drawn.url) URL.revokeObjectURL(drawn.url);
          return { url: null };
        }
        this.loaded.set(key, drawn);
        return drawn;
      })
      .catch((error: unknown) => {
        console.error('master palette symbols:', error);
        this.pieces.delete(key);
        return { url: null };
      });
    this.pieces.set(key, asked);
    return asked;
  }

  /** What "palette-apply" and "palette-drop" take for the cell: the symbol in the font, with the system flag */
  private source(index: number): string | null {
    const cell = this.cells[index];
    const state = this.state();
    if (!cell || !state) return null;
    return `msym ${cell[0]} ${state.font} ${state.system ? 1 : 0}`;
  }

  /** PaletteWidget's click: the cell selected (setSelectable(true)) and applied with the keys held */
  private apply(index: number, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
    const source = this.source(index);
    if (!source) return;
    const modifiers = (keys.shiftKey ? 1 : 0) | (keys.ctrlKey || keys.metaKey ? 2 : 0);
    this.host.apply(`${source} ${modifiers}`);
    this.focusIndex = index;
    this.selected = index;
    for (const item of this.grid.querySelectorAll<HTMLElement>('.pal-cell')) {
      const cell = Number(item.dataset.cell);
      item.tabIndex = cell === index ? 0 : -1;
      item.setAttribute('aria-selected', String(cell === index));
    }
  }

  /** The arrows move in the grid, Home and End to the ends, Page Up and Down by a view; Enter and Space apply */
  private key(event: KeyboardEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>('.pal-cell');
    if (!target || event.altKey) return;
    const index = Number(target.dataset.cell);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.apply(index, event);
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    const rowsInView = Math.max(1, Math.floor(this.scroller.clientHeight / this.cellHeight));
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index + this.columns,
      ArrowUp: index - this.columns,
      Home: 0,
      End: this.cells.length - 1,
      PageDown: index + rowsInView * this.columns,
      PageUp: index - rowsInView * this.columns,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    event.stopPropagation();
    const next = Math.min(this.cells.length - 1, Math.max(0, moves[event.key]));
    this.focusIndex = next;
    const row = Math.floor(next / this.columns);
    const ch = this.cellHeight;
    if (row * ch < this.scroller.scrollTop) this.scroller.scrollTop = row * ch;
    else if ((row + 1) * ch > this.scroller.scrollTop + this.scroller.clientHeight) this.scroller.scrollTop = (row + 1) * ch - this.scroller.clientHeight;
    this.render();
    this.grid.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus({ preventScroll: true });
  }
}
