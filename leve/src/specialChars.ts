// Insert special characters (item L10c4), downloaded when it first opens: MuseScore's SpecialCharactersDialog
// (src/palette/widgets/specialcharactersdialog.cpp), "show-keys" (Shift+F2) while a text is edited. A window that leaves
// the score usable (the desktop's Qt::Tool, modal=false), with its three tabs: "Common symbols" (populateCommon: the
// Unicode accidentals, the music font's common symbols, then the text's common characters), "Musical symbols"
// (populateSmufl: the SMuFL ranges, the first chosen) and "Unicode symbols" (populateUnicode: the Unicode blocks, sorted by
// name, "Basic Latin" chosen). A click on a cell, or Enter on it, applies it to the text edited (item L10g2: the window
// stays open when the editing ends, and then applies it to the selection, as a palette's cell)
// (PaletteWidget::applyElementAtIndex: a music symbol as <sym>, a character as itself) and gives the keyboard back to the
// text (mainWindow()->requestActivate()). The characters are shown in the text's font (setFont(editedText->font())), the
// music symbols in the palette's music font, drawn by the engine (leve_action_symbol_icons), a piece of the list at a time:
// only the rows in view are made, since a block can have 65,534 characters.
import './specialChars.css';
import { drawPage } from './draw';
import { lang, t } from './i18n';
import type { EngineClient } from './engineClient';
import type { PageFont } from './protocol';
import { pressCell, setCellDragHost, type CellDragHost } from './cellDrag';
import { COMMON_TEXT_SYMBOLS, SPECIAL_TEXTS, UNICODE_ACCIDENTALS, UNICODE_RANGES } from './specialCharsData';

export interface SpecialHost {
  engine: EngineClient;
  /** The fonts of a drawing made ready on the page. */
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** The cell applied to the text edited: "sym <SMuFL name>" or "char <code in hexadecimal>" (the engine's text-insert);
   *  item L10g2: with no text edited, to the selection, with the keys held (`modifiers`: Shift 1, Ctrl 2) */
  insert(args: string, modifiers: number): void;
  /** The font family of the text edited ("" when unknown) */
  family(): string;
  /** Gives the keyboard back to the text edited */
  backToText(): void;
  /** Item L10g4: where a cell dragged is dropped (cellDrag.ts) */
  drag: CellDragHost;
}

/** A cell: a character (its code) or a music symbol (its number in the list `list` of the engine) */
type Cell = { kind: 'char'; code: number } | { kind: 'sym'; list: number; index: number };

/** The palette's cells (PaletteWidget::setGridSize(33, 60) at mag 0.8): here square, wider under a finger */
const CELL = 40;
const TOUCH_CELL = 44;
/** The music symbols asked of the engine at a time */
const CHUNK = 128;
const COMMON_SYMBOLS = 44;

const coarse = matchMedia('(pointer: coarse)');
const word = (key: keyof typeof SPECIAL_TEXTS): string => SPECIAL_TEXTS[key][lang];
const hex = (code: number) => code.toString(16);

/** The theme's ink, as #rrggbb (the icons' color) */
function inkColor(): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--ink)';
  document.body.append(probe);
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  probe.remove();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A piece of a list's icons: one picture, one icon under the other, and their names */
interface Chunk {
  sprite: string;
  names: [string, string][];
}

export class SpecialCharacters {
  readonly el: HTMLElement;
  private readonly host: SpecialHost;
  private readonly tabs: HTMLButtonElement[] = [];
  private readonly rangeSelect: HTMLSelectElement;
  private readonly scroller: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly grid: HTMLElement;
  private tab = 0;
  private cells: Cell[] = [];
  private focusIndex = 0;
  private columns = 1;
  private ranges: [string, number][] | null = null;
  private smuflRange = 0;
  private unicodeRange = 0;
  private readonly chunks = new Map<string, Promise<Chunk | null>>();
  private readonly loaded = new Map<string, Chunk>();
  private chunkSize = CELL;
  private frame = 0;

  constructor(host: SpecialHost) {
    setCellDragHost(host.drag);
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'spc';
    this.el.id = 'special-chars';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'false');
    this.el.setAttribute('aria-labelledby', 'spc-title');
    this.el.hidden = true;

    const head = document.createElement('header');
    head.className = 'spc-head';
    const title = document.createElement('h2');
    title.id = 'spc-title';
    title.textContent = word('title');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'b ic';
    close.setAttribute('aria-label', t('close'));
    close.title = t('close');
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close"/></svg>';
    close.addEventListener('mousedown', (event) => event.preventDefault());
    close.addEventListener('click', () => this.close(true));
    head.append(title, close);

    const tablist = document.createElement('div');
    tablist.className = 'spc-tabs';
    tablist.setAttribute('role', 'tablist');
    (['common', 'musical', 'unicode'] as const).forEach((key, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'spc-tab';
      tab.id = `spc-tab-${index}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', 'spc-panel');
      tab.textContent = word(key);
      tab.addEventListener('mousedown', (event) => event.preventDefault());
      tab.addEventListener('click', () => this.showTab(index));
      tab.addEventListener('keydown', (event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const next = (index + step + 3) % 3;
        this.showTab(next);
        this.tabs[next].focus();
      });
      this.tabs.push(tab);
      tablist.append(tab);
    });

    const panel = document.createElement('div');
    panel.className = 'spc-panel';
    panel.id = 'spc-panel';
    panel.setAttribute('role', 'tabpanel');
    this.rangeSelect = document.createElement('select');
    this.rangeSelect.className = 'inp spc-range';
    this.rangeSelect.addEventListener('change', () => {
      const value = Number(this.rangeSelect.value);
      if (this.tab === 1) this.smuflRange = value;
      else this.unicodeRange = value;
      this.fill();
    });
    this.scroller = document.createElement('div');
    this.scroller.className = 'spc-scroll';
    this.spacer = document.createElement('div');
    this.spacer.className = 'spc-spacer';
    this.grid = document.createElement('div');
    this.grid.className = 'spc-grid';
    this.grid.setAttribute('role', 'group');
    this.spacer.append(this.grid);
    this.scroller.append(this.spacer);
    panel.append(this.rangeSelect, this.scroller);
    this.el.append(head, tablist, panel);

    this.scroller.addEventListener('scroll', () => this.schedule());
    new ResizeObserver(() => this.layout()).observe(this.scroller);
    // A press on a cell leaves the keyboard where it is (in the text, for a phone's keyboard too)
    this.grid.addEventListener('mousedown', (event) => {
      if (document.activeElement && this.el.contains(document.activeElement)) return;
      event.preventDefault();
    });
    // Item L10g4: a cell dragged to the score is dropped there (PaletteWidget's drag, as a palette's cell)
    this.grid.addEventListener('pointerdown', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.spc-cell');
      if (button) pressCell(event, button, () => this.sourceOf(Number(button.dataset.index)));
    });
    this.grid.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.spc-cell');
      if (button) this.apply(Number(button.dataset.index), event);
    });
    this.grid.addEventListener('keydown', (event) => this.key(event));
    this.el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  /** Opens the window (on the tab it was on), with the text's font */
  show(): void {
    this.el.hidden = false;
    this.el.style.setProperty('--spc-family', this.familyCss());
    this.showTab(this.tab);
  }

  /** Closes it; with `toText` the keyboard goes back to the text edited */
  close(toText = false): void {
    if (this.el.hidden) return;
    const inside = this.el.contains(document.activeElement);
    this.el.hidden = true;
    if (toText || inside) this.host.backToText();
  }

  /** The text edited's font changed (setFont): the characters shown in it */
  setFamily(): void {
    this.el.style.setProperty('--spc-family', this.familyCss());
  }

  private familyCss(): string {
    const family = this.host.family().replace(/["\\]/g, '');
    return family ? `"${family}", var(--spc-fallback)` : 'var(--spc-fallback)';
  }

  private async showTab(index: number): Promise<void> {
    this.tab = index;
    this.tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    this.scroller.setAttribute('aria-labelledby', `spc-tab-${index}`);
    this.grid.setAttribute('aria-labelledby', `spc-tab-${index}`);
    this.rangeSelect.hidden = index === 0;
    this.rangeSelect.setAttribute('aria-label', word(index === 1 ? 'musical' : 'unicode'));
    if (index === 1) {
      if (!this.ranges) {
        this.rangeSelect.replaceChildren();
        this.ranges = await this.host.engine.request('symbolRanges', {}).catch(() => []);
        if (this.tab !== 1) return;
      }
      this.rangeSelect.replaceChildren(
        ...this.ranges.map(([name], i) => {
          const option = new Option(name, String(i));
          option.selected = i === this.smuflRange;
          return option;
        }),
      );
    } else if (index === 2) {
      // (m_lwu->setSortingEnabled(true): the blocks by their names; "Basic Latin" chosen at first)
      const sorted = UNICODE_RANGES.map((range, i) => [range[2][lang], i] as const).sort((a, b) => a[0].localeCompare(b[0], lang));
      this.rangeSelect.replaceChildren(
        ...sorted.map(([name, i]) => {
          const option = new Option(name, String(i));
          option.selected = i === this.unicodeRange;
          return option;
        }),
      );
    }
    this.fill();
  }

  /** The cells of the tab and of its range (populateCommon, populateSmufl, populateUnicode) */
  private fill(): void {
    const cells: Cell[] = [];
    if (this.tab === 0) {
      for (const code of UNICODE_ACCIDENTALS) cells.push({ kind: 'char', code });
      for (let index = 0; index < COMMON_SYMBOLS; index++) cells.push({ kind: 'sym', list: -1, index });
      for (const code of COMMON_TEXT_SYMBOLS) cells.push({ kind: 'char', code });
    } else if (this.tab === 1) {
      const count = this.ranges?.[this.smuflRange]?.[1] ?? 0;
      for (let index = 0; index < count; index++) cells.push({ kind: 'sym', list: this.smuflRange, index });
    } else {
      const [first, last] = UNICODE_RANGES[this.unicodeRange];
      for (let code = first; code <= last; code++) cells.push({ kind: 'char', code });
    }
    this.cells = cells;
    this.focusIndex = 0;
    this.scroller.scrollTop = 0;
    this.layout();
  }

  private get cellSize(): number {
    return coarse.matches ? TOUCH_CELL : CELL;
  }

  private layout(): void {
    if (this.el.hidden) return;
    const size = this.cellSize;
    this.columns = Math.max(1, Math.floor(this.scroller.clientWidth / size));
    const rows = Math.ceil(this.cells.length / this.columns);
    this.spacer.style.height = `${rows * size}px`;
    // (the cells centred in the width)
    this.grid.style.left = `${Math.max(0, Math.floor((this.scroller.clientWidth - this.columns * size) / 2))}px`;
    this.el.style.setProperty('--spc-cell', `${size}px`);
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
    const size = this.cellSize;
    const top = Math.max(0, Math.floor(this.scroller.scrollTop / size) - 1);
    const bottom = Math.ceil((this.scroller.scrollTop + this.scroller.clientHeight) / size) + 1;
    const first = top * this.columns;
    const end = Math.min(this.cells.length, bottom * this.columns);
    this.grid.style.transform = `translateY(${top * size}px)`;
    this.grid.style.gridTemplateColumns = `repeat(${this.columns}, ${size}px)`;
    const focused = this.el.contains(document.activeElement) && document.activeElement?.classList.contains('spc-cell');
    const buttons: HTMLButtonElement[] = [];
    for (let i = first; i < end; i++) buttons.push(this.cellButton(i));
    this.grid.replaceChildren(...buttons);
    if (focused) this.grid.querySelector<HTMLButtonElement>(`[data-index="${this.focusIndex}"]`)?.focus({ preventScroll: true });
    // The keyboard's way in: the cell with its place, or the first in view
    if (!this.grid.querySelector('[tabindex="0"]')) buttons[0]?.setAttribute('tabindex', '0');
  }

  private cellButton(index: number): HTMLButtonElement {
    const cell = this.cells[index];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'spc-cell';
    button.dataset.index = String(index);
    button.tabIndex = index === this.focusIndex ? 0 : -1;
    if (cell.kind === 'char') {
      const text = String.fromCodePoint(cell.code);
      // (the names the desktop's cells have: the character in Common symbols, its code in Unicode symbols)
      const name = this.tab === 2 ? `0x${hex(cell.code).padStart(5, '0')}` : text;
      button.title = name;
      button.setAttribute('aria-label', this.tab === 2 ? `${name} ${text}` : name);
      const glyph = document.createElement('span');
      glyph.className = 'spc-char';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = text;
      button.append(glyph);
    } else {
      const key = `${cell.list}:${Math.floor(cell.index / CHUNK)}`;
      const chunk = this.loaded.get(key);
      const at = cell.index % CHUNK;
      if (chunk) this.paintSym(button, chunk, at);
      else {
        button.setAttribute('aria-busy', 'true');
        void this.chunk(cell.list, Math.floor(cell.index / CHUNK)).then((loaded) => {
          if (loaded && button.isConnected) this.paintSym(button, loaded, at);
        });
      }
    }
    return button;
  }

  private paintSym(button: HTMLButtonElement, chunk: Chunk, at: number): void {
    const name = chunk.names[at];
    if (!name) return;
    button.removeAttribute('aria-busy');
    button.title = name[1];
    button.setAttribute('aria-label', name[1]);
    button.dataset.sym = name[0];
    const icon = document.createElement('span');
    icon.className = 'spc-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.style.backgroundImage = `url(${chunk.sprite})`;
    icon.style.backgroundSize = `${this.chunkSize}px auto`;
    icon.style.backgroundPosition = `0 ${-at * this.chunkSize}px`;
    button.replaceChildren(icon);
  }

  /** A piece of the list's icons, asked of the engine once (leve_action_symbol_icons) */
  private chunk(list: number, piece: number): Promise<Chunk | null> {
    const key = `${list}:${piece}`;
    let asked = this.chunks.get(key);
    if (asked) return asked;
    const size = (this.chunkSize = CELL);
    asked = this.host.engine
      .request('symbolIcons', { range: list, first: piece * CHUNK, count: CHUNK, size, color: inkColor() })
      .then(async (data) => {
        if (!data) return null;
        await this.host.fontsReady(data.fonts);
        const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
        const [, count] = data.icons;
        const canvas = document.createElement('canvas');
        canvas.width = size * ratio;
        canvas.height = Math.max(1, size * count * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        drawPage(ctx, data.page, ratio, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
        const loaded = { sprite: blob ? URL.createObjectURL(blob) : '', names: data.syms };
        this.loaded.set(key, loaded);
        return loaded;
      })
      .catch((error) => {
        console.error('special characters:', error);
        this.chunks.delete(key);
        return null;
      });
    this.chunks.set(key, asked);
    return asked;
  }

  /** What a cell gives the engine ("char <hex>" or "sym <name>"; null while its symbol's name has not come) */
  private sourceOf(index: number): string | null {
    const cell = this.cells[index];
    if (!cell) return null;
    if (cell.kind === 'char') return `char ${hex(cell.code)}`;
    const name = this.loaded.get(`${cell.list}:${Math.floor(cell.index / CHUNK)}`)?.names[cell.index % CHUNK]?.[0];
    return name ? `sym ${name}` : null;
  }

  /** PaletteWidget::applyElementAtIndex, with the keys held (applyElementAtPosition's modifiers) */
  private apply(index: number, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
    const cell = this.cells[index];
    if (!cell) return;
    this.focusIndex = index;
    const modifiers = (keys.shiftKey ? 1 : 0) | (keys.ctrlKey || keys.metaKey ? 2 : 0);
    const source = this.sourceOf(index);
    if (!source) return;
    this.host.insert(source, modifiers);
    this.host.backToText();
  }

  /** The arrows move in the grid, Home and End to the ends, Page Up and Down by a view; Enter and Space apply */
  private key(event: KeyboardEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>('.spc-cell');
    if (!target) return;
    const index = Number(target.dataset.index);
    const rowsInView = Math.max(1, Math.floor(this.scroller.clientHeight / this.cellSize));
    let next = index;
    switch (event.key) {
      case 'ArrowRight':
        next = index + 1;
        break;
      case 'ArrowLeft':
        next = index - 1;
        break;
      case 'ArrowDown':
        next = index + this.columns;
        break;
      case 'ArrowUp':
        next = index - this.columns;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = this.cells.length - 1;
        break;
      case 'PageDown':
        next = index + rowsInView * this.columns;
        break;
      case 'PageUp':
        next = index - rowsInView * this.columns;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.apply(index, event);
        return;
      default:
        return;
    }
    event.preventDefault();
    next = Math.min(this.cells.length - 1, Math.max(0, next));
    this.focusIndex = next;
    const size = this.cellSize;
    const row = Math.floor(next / this.columns);
    if (row * size < this.scroller.scrollTop) this.scroller.scrollTop = row * size;
    else if ((row + 1) * size > this.scroller.scrollTop + this.scroller.clientHeight)
      this.scroller.scrollTop = (row + 1) * size - this.scroller.clientHeight;
    this.render();
    this.grid.querySelector<HTMLButtonElement>(`[data-index="${next}"]`)?.focus({ preventScroll: true });
  }
}
