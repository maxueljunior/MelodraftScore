// The Palettes panel (item L10g), downloaded when it first opens: MuseScore's PalettesPanel with the default palette
// tree (PaletteCreator::newDefaultPaletteTree, built by the engine from MuseScore's own palettecreator.cpp:
// leve_action_palettes), the palettes the tree shows (the visibility filter: Palette::isVisible), each a header that
// opens and closes it (TreePaletteHeader; closed at first, m_isExpanded false; a single click opens it,
// isSingleClickToOpenPalette) and its cells (PaletteGridView): cells of the palette's grid size at the palettes' scale,
// stretched to fill the row (PaletteUtils.stretched), with the grid's lines where the palette draws them, each drawn by
// the engine as PaletteCellIconEngine paints it (leve_action_palette_cells), its name as the tooltip. A click on a cell
// applies it to the selection (UserPaletteController::applyPaletteElement with the keys held: "palette-apply"), and the
// cell is the palette's selected one. As on the desktop, the cells take no focus from the score under the mouse; the
// keyboard reaches them with Tab, the arrows move, Enter and Space apply.
import './palettes.css';
import { drawPage } from './draw';
import { lang, t } from './i18n';
import type { EngineClient } from './engineClient';
import type { PageFont, PaletteData } from './protocol';
import { PALETTE_ACTIONS } from './paletteData';

export interface PalettesHost {
  engine: EngineClient;
  /** The engine is started (the palettes need no score). */
  ready(): Promise<boolean>;
  /** The fonts of a drawing made ready on the page. */
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** NotationInteraction::applyPaletteElement: "palette-apply" with `args` ("cell P C M"). */
  apply(args: string): void;
}

/** The palettes' texts in the app's language (locales/palette.<code>.data.ts, tools/leve/menus.mjs); English needs none. */
const TEXTS: Partial<Record<typeof lang, () => Promise<{ default: string }>>> = {
  pt: () => import('./locales/palette.pt.data'),
  es: () => import('./locales/palette.es.data'),
  fr: () => import('./locales/palette.fr.data'),
  de: () => import('./locales/palette.de.data'),
  ja: () => import('./locales/palette.ja.data'),
  zh: () => import('./locales/palette.zh.data'),
};

/** The default palette tree's palettes, in its order (PaletteCreator::newDefaultPaletteTree), with whether it shows them
 *  (Palette::isVisible): the panel's headers and "More palettes" need no engine, so a panel open at start (on a computer)
 *  downloads neither the engine's part "edit" nor the fonts the palettes' cells use until a palette is opened.
 *  tools/leve/check-palettes.mjs checks this list against the engine's tree (leve_action_palettes), in every language. */
export const DEFAULT_PALETTES: readonly (readonly [string, boolean])[] = [
  ['Clefs', true], ['Key signatures', true], ['Time signatures', true], ['Tempo', true], ['Pitch', true],
  ['Accidentals', true], ['Dynamics', true], ['Articulations', true], ['Text', true], ['Keyboard', true],
  ['Repeats & jumps', true], ['Barlines', true], ['Layout', true], ['Brackets', false], ['Ornaments', false],
  ['Breaths & pauses', false], ['Grace notes', false], ['Noteheads', false], ['Arpeggios & glissandos', false],
  ['Tremolos', false], ['Harp', false], ['Guitar', false], ['Fingerings', false], ['Fretboard diagrams', false],
  ['Accordion', false], ['Bagpipe embellishments', false], ['Handbells', false], ['Beam properties', false], ['Lines', false],
];

/** The palettes opened, kept as the desktop keeps them with the workspace (PaletteTreeModel: Palette::isExpanded) */
const OPEN_STORE = 'leve.palettesOpen';
/** The palettes shown, in their order, kept as the workspace keeps the user's palette tree: the default tree's visible
 *  ones at first; one added (AddPalettesPopup: PaletteProvider::addPalette) is shown and moved to the top */
const SHOWN_STORE = 'leve.palettesShown';
/** PaletteConfiguration::paletteScaling, 1 by default. Under a finger the cells are larger, to be hit. */
const SCALE = 1;
const TOUCH_SCALE = 1.25;

const coarse = matchMedia('(pointer: coarse)');

/** The ink of the cells: the theme's elementsColor, the app's ink */
function inkColor(): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--ink)';
  document.body.append(probe);
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  probe.remove();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function loadList(key: string): number[] | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
    return Array.isArray(kept) ? kept.filter((n): n is number => Number.isInteger(n)) : null;
  } catch {
    return null;
  }
}
function keepList(key: string, list: number[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // (kept for this visit only)
  }
}

/** The texts of the context "palette" of the palettes' texts (the panel's own: "Add palettes"..., and the palettes'
 *  names, as the engine translates them: muse::mtrc("palette", name)), source to translation */
export function paletteTexts(texts: string | null): Map<string, string> {
  const map = new Map<string, string>();
  let context = '';
  for (const line of texts?.split('\n') ?? []) {
    if (line.startsWith('\u0001')) {
      context = line.slice(1);
      continue;
    }
    const [, source, translation] = line.split('\t');
    if (context === 'palette' && source && translation && !map.has(source)) map.set(source, translation);
  }
  return map;
}

interface Shown {
  /** The palette's place in the engine's tree (and in DEFAULT_PALETTES) */
  index: number;
  section: HTMLElement;
  header: HTMLButtonElement;
  grid: HTMLElement;
  /** The cells' sprite for a cell size "w×h", asked once */
  sprites: Map<string, Promise<string | null>>;
  columns: number;
  /** The cell selected (PaletteGridView's selectionModel), and the keyboard's place */
  selected: number;
  focus: number;
}

export class Palettes {
  readonly el: HTMLElement;
  private readonly host: PalettesHost;
  private readonly list: HTMLElement;
  private readonly status: HTMLElement;
  private shown: Shown[] = [];
  private readonly open = new Set(loadList(OPEN_STORE) ?? []);
  private loading: Promise<void> | null = null;
  private width = 0;
  /** The palettes' names in the app's language */
  private names: string[] = [];
  /** The engine's tree (the cells), asked when a palette is first opened */
  private tree: PaletteData[] | null = null;
  private treeLoading: Promise<PaletteData[] | null> | null = null;
  private order: number[] = [];
  private texts = new Map<string, string>();
  private readonly addButton: HTMLButtonElement;
  private readonly more: HTMLElement;

  constructor(host: PalettesHost) {
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'pal';
    this.el.setAttribute('aria-label', t('palettes'));
    this.status = document.createElement('p');
    this.status.className = 'empty pal-status';
    this.status.hidden = true;
    this.list = document.createElement('div');
    this.list.className = 'pal-list';
    // PalettesPanelHeader: "Add palettes", which opens the list of the palettes not shown (AddPalettesPopup)
    const bar = document.createElement('div');
    bar.className = 'pal-bar';
    this.addButton = document.createElement('button');
    this.addButton.type = 'button';
    this.addButton.className = 'b pal-add';
    this.addButton.id = 'pal-add';
    this.addButton.setAttribute('aria-expanded', 'false');
    this.addButton.setAttribute('aria-controls', 'pal-more');
    this.addButton.hidden = true;
    this.addButton.addEventListener('click', () => this.showMore(this.more.hidden === true));
    bar.append(this.addButton);
    this.more = document.createElement('section');
    this.more.className = 'pal-more';
    this.more.id = 'pal-more';
    this.more.hidden = true;
    this.more.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.showMore(false);
      this.addButton.focus();
    });
    this.el.append(bar, this.more, this.status, this.list);
    new ResizeObserver(() => this.resized()).observe(this.list);
    coarse.addEventListener('change', () => this.layoutAll());
  }

  /** The headers, the first time the panel shows (the palettes' texts only; the engine when a palette opens) */
  refresh(): Promise<void> {
    this.loading ??= this.load().catch((error: unknown) => this.failed(error));
    return this.loading;
  }

  private failed(error: unknown): void {
    console.error('palettes:', error);
    this.loading = null;
    this.status.textContent = t('palettesFailed');
    this.status.hidden = false;
  }

  private textsOf(): Promise<string | null> {
    const texts = TEXTS[lang];
    return texts ? texts().then((module) => module.default) : Promise.resolve(null);
  }

  private async load(): Promise<void> {
    this.texts = paletteTexts(await this.textsOf());
    this.names = DEFAULT_PALETTES.map(([name]) => this.tr(name));
    const count = DEFAULT_PALETTES.length;
    const kept = loadList(SHOWN_STORE)?.filter((index, at, list) => index < count && list.indexOf(index) === at);
    this.order = kept ?? DEFAULT_PALETTES.flatMap(([, visible], index) => (visible ? [index] : []));
    this.status.hidden = true;
    this.addButton.hidden = false;
    this.addButton.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-plus" /></svg>';
    this.addButton.append(this.tr('Add palettes'));
    this.render();
  }

  /** The engine's tree with the cells (leve_action_palettes), asked once, when a palette is first opened */
  private cells(): Promise<PaletteData[] | null> {
    this.treeLoading ??= (async () => {
      if (!(await this.host.ready())) throw new Error('the engine has not started');
      const tree = await this.host.engine.request('palettes', { actions: PALETTE_ACTIONS, texts: await this.textsOf() });
      if (!tree || tree.length !== DEFAULT_PALETTES.length) throw new Error('no palettes');
      this.tree = tree;
      return tree;
    })().catch((error: unknown) => {
      this.treeLoading = null;
      this.failed(error);
      return null;
    });
    return this.treeLoading;
  }

  /** The palette's own texts in the app's language (qsTrc("palette", ...)) */
  private tr(source: string, arg = ''): string {
    return (this.texts.get(source) ?? source).replace('%1', arg);
  }

  private render(): void {
    this.shown = [];
    this.list.replaceChildren(...this.order.map((index) => this.section(index)));
    this.layoutAll();
  }

  /** AddPalettesPopup: "More palettes", each palette not shown with its "Add %1 palette" button */
  private showMore(open: boolean): void {
    this.more.hidden = !open;
    this.addButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const title = document.createElement('h3');
    title.className = 'pal-more-title';
    title.id = 'pal-more-title';
    title.textContent = this.tr('More palettes');
    this.more.setAttribute('aria-labelledby', title.id);
    const hidden = this.names.flatMap((name, index) => (this.order.includes(index) ? [] : [[name, index] as const]));
    const rows = hidden.map(([paletteName, index]) => {
      const row = document.createElement('li');
      row.className = 'pal-more-row';
      const name = document.createElement('span');
      name.className = 'pal-more-name';
      name.textContent = paletteName;
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'b ic';
      add.title = this.tr('Add %1 palette', paletteName);
      add.setAttribute('aria-label', add.title);
      add.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-plus" /></svg>';
      add.addEventListener('click', () => {
        // PaletteProvider::addPalette: shown, and moved to the top; the row says it was added
        this.order = [index, ...this.order.filter((i) => i !== index)];
        keepList(SHOWN_STORE, this.order);
        this.render();
        const done = document.createElement('span');
        done.className = 'pal-more-done';
        done.setAttribute('role', 'status');
        done.textContent = this.tr('%1 added', paletteName);
        row.replaceChildren(done);
        // (the keyboard goes on to the next row's button, or to the list's title)
        const next = row.nextElementSibling?.querySelector('button') ?? row.previousElementSibling?.querySelector('button');
        if (next) next.focus();
        else title.focus();
      });
      row.append(name, add);
      return row;
    });
    const list = document.createElement('ul');
    list.className = 'pal-more-list';
    list.append(...rows);
    title.tabIndex = -1;
    if (rows.length) this.more.replaceChildren(title, list);
    else {
      const none = document.createElement('p');
      none.className = 'empty';
      none.textContent = this.tr('All palettes were added');
      this.more.replaceChildren(title, none);
    }
  }

  private section(index: number): HTMLElement {
    const section = document.createElement('section');
    section.className = 'pal-pal';
    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'pal-head';
    header.id = `pal-head-${index}`;
    header.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-chevr" /></svg>';
    const name = document.createElement('span');
    name.className = 'pal-name';
    name.textContent = this.names[index];
    header.append(name);
    const grid = document.createElement('div');
    grid.className = 'pal-grid';
    grid.id = `pal-grid-${index}`;
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-labelledby', header.id);
    header.setAttribute('aria-controls', grid.id);
    section.append(header, grid);
    const shown: Shown = { index, section, header, grid, sprites: new Map(), columns: 1, selected: -1, focus: 0 };
    this.shown.push(shown);
    header.addEventListener('click', () => this.toggle(shown));
    // (the cells keep the score's focus under the mouse, as the desktop's palette, which takes none)
    grid.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 0) event.preventDefault();
    });
    grid.addEventListener('click', (event) => {
      const cell = this.cellOf(shown, event.target);
      if (cell >= 0) this.apply(shown, cell, event);
    });
    grid.addEventListener('keydown', (event) => this.key(shown, event));
    this.setOpen(shown, this.open.has(index));
    return section;
  }

  private setOpen(shown: Shown, open: boolean): void {
    shown.header.setAttribute('aria-expanded', String(open));
    shown.grid.hidden = !open;
    if (open) this.layout(shown);
  }

  /** TreePaletteHeader's click: the palette opened or closed (PaletteTreeModel's expanded, kept) */
  private toggle(shown: Shown): void {
    const open = shown.grid.hidden === true;
    if (open) this.open.add(shown.index);
    else this.open.delete(shown.index);
    keepList(OPEN_STORE, [...this.open]);
    this.setOpen(shown, open);
  }

  private resized(): void {
    const width = this.list.clientWidth;
    if (width === this.width) return;
    this.width = width;
    this.layoutAll();
  }

  private layoutAll(): void {
    for (const shown of this.shown) if (!shown.grid.hidden) this.layout(shown);
  }

  /** PaletteGridView: the cells of the scaled grid size, as many as fit in a row, stretched to fill it */
  private layout(shown: Shown): void {
    // (inside the grid's border)
    const width = this.list.clientWidth - 2;
    if (width <= 0) return;
    const data = this.tree?.[shown.index];
    if (!data) {
      // (the cells come with the engine's tree, asked now; the grid waits, busy)
      shown.grid.setAttribute('aria-busy', 'true');
      void this.cells().then((tree) => {
        if (tree && !shown.grid.hidden) this.layout(shown);
      });
      return;
    }
    shown.grid.classList.toggle('pal-lines', data.drawGrid);
    const scale = coarse.matches ? TOUCH_SCALE : SCALE;
    const [gw, gh] = data.grid;
    const cw = Math.max(1, Math.round(gw * scale));
    const ch = Math.max(1, Math.round(gh * scale));
    const columns = Math.max(1, Math.floor(width / cw));
    const cellWidth = width < cw ? cw : Math.floor(cw + (width % cw) / columns);
    shown.columns = columns;
    shown.grid.style.gridTemplateColumns = `repeat(${columns}, ${cellWidth}px)`;
    shown.grid.style.setProperty('--pal-h', `${ch}px`);
    const key = `${cellWidth}x${ch}x${scale}`;
    if (shown.grid.dataset.size === key) return;
    shown.grid.dataset.size = key;
    if (shown.focus >= data.cells.length) shown.focus = 0;
    const cells = data.cells.map((cell, i) => {
      const item = document.createElement('div');
      item.className = 'pal-cell';
      item.setAttribute('role', 'option');
      item.id = `pal-${shown.index}-${i}`;
      item.dataset.cell = String(i);
      item.tabIndex = i === shown.focus ? 0 : -1;
      item.setAttribute('aria-selected', String(i === shown.selected));
      // the cell's tooltip and its accessible text (PaletteCellRole's toolTip and accessibleText: translatedName)
      item.title = cell.name;
      item.setAttribute('aria-label', cell.name);
      const icon = document.createElement('span');
      icon.className = 'pal-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.style.width = `${cellWidth}px`;
      icon.style.backgroundSize = `${cellWidth}px auto`;
      icon.style.backgroundPosition = `0 ${-i * ch}px`;
      item.append(icon);
      return item;
    });
    shown.grid.replaceChildren(...cells);
    shown.grid.setAttribute('aria-busy', 'true');
    void this.sprite(shown, cellWidth, ch, scale).then((url) => {
      if (shown.grid.dataset.size !== key) return;
      shown.grid.removeAttribute('aria-busy');
      if (!url) return;
      for (const icon of shown.grid.querySelectorAll<HTMLElement>('.pal-icon')) icon.style.backgroundImage = `url(${url})`;
    });
  }

  /** The palette's cells drawn by the engine, one under the other, as a picture (leve_action_palette_cells) */
  private sprite(shown: Shown, width: number, height: number, scale: number): Promise<string | null> {
    const key = `${width}x${height}x${scale}`;
    let asked = shown.sprites.get(key);
    if (asked) return asked;
    asked = this.host.engine
      .request('paletteCells', { palette: shown.index, width, height, scale, color: inkColor() })
      .then(async (data) => {
        if (!data) return null;
        await this.host.fontsReady(data.fonts);
        const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
        const [, , count] = data.cells;
        const canvas = document.createElement('canvas');
        canvas.width = width * ratio;
        canvas.height = Math.max(1, height * count * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        drawPage(ctx, data.page, ratio, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
        return blob ? URL.createObjectURL(blob) : null;
      })
      .catch((error: unknown) => {
        console.error('palette cells:', error);
        shown.sprites.delete(key);
        return null;
      });
    shown.sprites.set(key, asked);
    return asked;
  }

  private cellOf(shown: Shown, target: EventTarget | null): number {
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>('.pal-cell');
    return item && shown.grid.contains(item) ? Number(item.dataset.cell) : -1;
  }

  /** PaletteGridView's cell clicked: applyPaletteElement with the keys held (Shift 1, Ctrl 2), and the cell selected */
  private apply(shown: Shown, cell: number, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
    const modifiers = (keys.shiftKey ? 1 : 0) | (keys.ctrlKey || keys.metaKey ? 2 : 0);
    this.host.apply(`cell ${shown.index} ${cell} ${modifiers}`);
    this.select(shown, cell);
  }

  private select(shown: Shown, cell: number): void {
    for (const other of this.shown) {
      if (other !== shown && other.selected >= 0) {
        other.grid.querySelector(`#pal-${other.index}-${other.selected}`)?.setAttribute('aria-selected', 'false');
        other.selected = -1;
      }
    }
    shown.selected = cell;
    shown.focus = cell;
    for (const item of shown.grid.querySelectorAll<HTMLElement>('.pal-cell')) {
      const i = Number(item.dataset.cell);
      item.setAttribute('aria-selected', String(i === cell));
      item.tabIndex = i === cell ? 0 : -1;
    }
  }

  /** The arrows move in the grid, Home and End to the ends; Enter and Space apply the cell (the navigation's trigger) */
  private key(shown: Shown, event: KeyboardEvent): void {
    const count = this.tree?.[shown.index]?.cells.length ?? 0;
    if (event.altKey || !count) return;
    const last = count - 1;
    const at = shown.focus;
    let to = -1;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.apply(shown, at, event);
      return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowRight') to = Math.min(last, at + 1);
    else if (event.key === 'ArrowLeft') to = Math.max(0, at - 1);
    else if (event.key === 'ArrowDown') to = Math.min(last, at + shown.columns);
    else if (event.key === 'ArrowUp') to = Math.max(0, at - shown.columns);
    else if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = last;
    else return;
    event.preventDefault();
    event.stopPropagation();
    shown.focus = to;
    for (const item of shown.grid.querySelectorAll<HTMLElement>('.pal-cell')) item.tabIndex = Number(item.dataset.cell) === to ? 0 : -1;
    const item = shown.grid.querySelector<HTMLElement>(`#pal-${shown.index}-${to}`);
    item?.focus();
    item?.scrollIntoView({ block: 'nearest' });
  }
}
