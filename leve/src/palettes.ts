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
// Item L10g2: the search (PalettesPanelHeader's field, Ctrl+F9: the master palette tree filtered, paletteSearch.ts), the
// panel's menu (PalettesPanelContextMenuModel: single click to open, one palette at a time, collapse and expand all),
// each palette's menu (TreePaletteHeader's: Hide palette) and the palettes' scale (PaletteConfiguration::paletteScaling).
import './palettes.css';
import { drawPage } from './draw';
import { lang, t } from './i18n';
import { openMenu, type MenuNode } from './menus';
import type { EngineClient } from './engineClient';
import type { PageFont, PaletteData } from './protocol';
import { PALETTE_ACTIONS } from './paletteData';
import { searchPalettes } from './paletteSearch';
import { pressCell, setCellDragHost, type CellDragHost } from './cellDrag';

export interface PalettesHost {
  engine: EngineClient;
  /** The engine is started (the palettes need no score). */
  ready(): Promise<boolean>;
  /** The fonts of a drawing made ready on the page. */
  fontsReady(fonts: PageFont[]): Promise<void>;
  /** NotationInteraction::applyPaletteElement: "palette-apply" with `args` ("cell P C M", or "master P C M"). */
  apply(args: string): void;
  /** Item L10g4: where a cell dragged is dropped (cellDrag.ts) */
  drag: CellDragHost;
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
/** Item L10g2: PaletteConfiguration's settings: "application/singleClickToOpenPalette" (true by default),
 *  "application/useSinglePalette" (false) and "application/paletteScale" (1; 0.5 to 5, Preferences > Advanced) */
const SINGLE_CLICK_STORE = 'leve.paletteSingleClick';
const SINGLE_PALETTE_STORE = 'leve.paletteSingle';
export const PALETTE_SCALE_STORE = 'leve.paletteScale';
/** Under a finger the cells are larger than the palettes' scale, to be hit */
const TOUCH_SCALE = 1.25;

const coarse = matchMedia('(pointer: coarse)');

function setting(key: string, fallback: boolean): boolean {
  try {
    const kept = localStorage.getItem(key);
    return kept === null ? fallback : kept === 'true';
  } catch {
    return fallback;
  }
}
function keep(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // (kept for this visit only)
  }
}
/** PaletteConfiguration::paletteScaling: the value kept, within the setting's 0.5 to 5, else 1 */
export function paletteScaling(): number {
  let kept = NaN;
  try {
    kept = Number(localStorage.getItem(PALETTE_SCALE_STORE) ?? NaN);
  } catch {
    // (the default)
  }
  return kept >= 0.5 && kept <= 5 ? kept : 1;
}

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
  keep(key, JSON.stringify(list));
}

/** The texts of the contexts "palette" and "global" of the palettes' texts (the panel's own: "Add palettes"..., and
 *  the palettes' names, as the engine translates them: muse::mtrc("palette", name)), source to translation */
export function paletteTexts(texts: string | null): Map<string, string> {
  const map = new Map<string, string>();
  let context = '';
  for (const line of texts?.split('\n') ?? []) {
    if (line.startsWith('\u0001')) {
      context = line.slice(1);
      continue;
    }
    const [, source, translation] = line.split('\t');
    if ((context === 'palette' || context === 'global') && source && translation && !map.has(source)) map.set(source, translation);
  }
  return map;
}

interface Shown {
  /** The palette's place in the engine's tree (and in DEFAULT_PALETTES) */
  index: number;
  /** A palette of the master tree, found by the search: its cells found, by their numbers in the palette */
  master: boolean;
  only: number[] | null;
  section: HTMLElement;
  header: HTMLButtonElement | null;
  grid: HTMLElement;
  /** The cells shown, by their numbers in the palette */
  order: number[];
  columns: number;
  /** The cell selected (PaletteGridView's selectionModel), and the keyboard's place: places in `order` */
  selected: number;
  focus: number;
}

const svgIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;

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
  /** Item L10g2: the master tree, which the search filters, asked when the search first has a text */
  private master: PaletteData[] | null = null;
  private masterLoading: Promise<PaletteData[] | null> | null = null;
  /** The cells drawn, by tree, palette and size, asked once */
  private readonly sprites = new Map<string, Promise<string | null>>();
  private order: number[] = [];
  private texts = new Map<string, string>();
  private readonly addButton: HTMLButtonElement;
  private readonly searchButton: HTMLButtonElement;
  private readonly searchBox: HTMLElement;
  private readonly searchField: HTMLInputElement;
  private readonly results: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly more: HTMLElement;
  private searching = false;
  private singleClick = setting(SINGLE_CLICK_STORE, true);
  private singlePalette = setting(SINGLE_PALETTE_STORE, false);

  constructor(host: PalettesHost) {
    this.host = host;
    setCellDragHost(host.drag);
    this.el = document.createElement('section');
    this.el.className = 'pal';
    this.el.setAttribute('aria-label', t('palettes'));
    this.status = document.createElement('p');
    this.status.className = 'empty pal-status';
    this.status.hidden = true;
    this.list = document.createElement('div');
    this.list.className = 'pal-list';
    // PalettesPanelHeader: "Add palettes", which opens the list of the palettes not shown (AddPalettesPopup), and the
    // search's button; while searching, the search field in their place
    const bar = document.createElement('div');
    bar.className = 'pal-bar';
    bar.hidden = true;
    this.addButton = document.createElement('button');
    this.addButton.type = 'button';
    this.addButton.className = 'b pal-add';
    this.addButton.id = 'pal-add';
    this.addButton.setAttribute('aria-expanded', 'false');
    this.addButton.setAttribute('aria-controls', 'pal-more');
    this.addButton.addEventListener('click', () => this.showMore(this.more.hidden === true));
    this.searchButton = document.createElement('button');
    this.searchButton.type = 'button';
    this.searchButton.className = 'b ic';
    this.searchButton.id = 'pal-search-start';
    this.searchButton.innerHTML = svgIcon('search');
    this.searchButton.addEventListener('click', () => this.startSearch());
    this.searchBox = document.createElement('div');
    this.searchBox.className = 'pal-search';
    this.searchBox.hidden = true;
    this.searchField = document.createElement('input');
    this.searchField.type = 'search';
    this.searchField.id = 'pal-search';
    this.searchField.className = 'pal-search-field';
    this.searchField.autocomplete = 'off';
    this.searchField.spellcheck = false;
    this.searchField.addEventListener('input', () => this.filter());
    this.searchField.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.endSearch();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        this.applyCurrent();
      }
    });
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'b ic pal-search-clear';
    clear.innerHTML = svgIcon('close');
    // (SearchField's clear button: the text cleared, which ends the search)
    clear.addEventListener('click', () => {
      this.searchField.value = '';
      this.endSearch();
    });
    this.searchBox.append(this.searchField, clear);
    bar.append(this.addButton, this.searchButton, this.searchBox);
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
    // The search's hints ("Start typing...", "No results found") and its results
    this.hint = document.createElement('p');
    this.hint.className = 'empty pal-hint';
    this.hint.setAttribute('role', 'status');
    this.hint.hidden = true;
    this.results = document.createElement('div');
    this.results.className = 'pal-list';
    this.results.id = 'pal-results';
    this.results.hidden = true;
    this.el.append(bar, this.more, this.status, this.hint, this.results, this.list);
    const observer = new ResizeObserver(() => this.resized());
    observer.observe(this.list);
    observer.observe(this.results);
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
    (this.addButton.parentElement as HTMLElement).hidden = false;
    this.addButton.innerHTML = svgIcon('plus');
    this.addButton.append(this.tr('Add palettes'));
    const search = this.tr('Search palettes');
    this.searchButton.title = search;
    this.searchButton.setAttribute('aria-label', search);
    this.searchField.placeholder = search;
    this.searchField.setAttribute('aria-label', search);
    this.searchField.setAttribute('aria-controls', this.results.id);
    const clear = this.searchBox.querySelector<HTMLButtonElement>('.pal-search-clear')!;
    clear.title = t('close');
    clear.setAttribute('aria-label', t('close'));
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

  /** Item L10g2: the master tree (leve_action_palettes with master), after the default one, asked once */
  private masterCells(): Promise<PaletteData[] | null> {
    this.masterLoading ??= (async () => {
      if (!(await this.cells())) return null;
      const tree = await this.host.engine.request('palettes', { actions: '', texts: await this.textsOf(), master: true });
      if (!tree || !tree.length) throw new Error('no master palettes');
      this.master = tree;
      return tree;
    })().catch((error: unknown) => {
      this.masterLoading = null;
      this.failed(error);
      return null;
    });
    return this.masterLoading;
  }

  /** The palette's own texts in the app's language (qsTrc("palette", ...)) */
  private tr(source: string, arg = ''): string {
    return (this.texts.get(source) ?? source).replace('%1', arg);
  }

  private render(): void {
    this.shown = this.shown.filter((shown) => shown.master);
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
      add.innerHTML = svgIcon('plus');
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

  /** A palette of the panel: its header (TreePaletteHeader, with its menu) and its cells */
  private section(index: number): HTMLElement {
    const section = document.createElement('section');
    section.className = 'pal-pal';
    const row = document.createElement('div');
    row.className = 'pal-headrow';
    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'pal-head';
    header.id = `pal-head-${index}`;
    header.innerHTML = svgIcon('chevr');
    const name = document.createElement('span');
    name.className = 'pal-name';
    name.textContent = this.names[index];
    header.append(name);
    // TreePaletteHeader's menu button (and the same menu on a right click on the header)
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'b ic pal-menu';
    menu.id = `pal-menu-${index}`;
    menu.innerHTML = svgIcon('more');
    menu.title = t('panelOptions');
    menu.setAttribute('aria-label', `${t('panelOptions')}: ${this.names[index]}`);
    menu.setAttribute('aria-haspopup', 'menu');
    menu.setAttribute('aria-expanded', 'false');
    row.append(header, menu);
    const grid = document.createElement('div');
    grid.className = 'pal-grid';
    grid.id = `pal-grid-${index}`;
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-labelledby', header.id);
    header.setAttribute('aria-controls', grid.id);
    section.append(row, grid);
    const shown: Shown = { index, master: false, only: null, section, header, grid, order: [], columns: 1, selected: -1, focus: 0 };
    this.shown.push(shown);
    // TreePaletteHeader's click: with "Single-click to open a palette" the click opens or closes it; without, a double
    // click does (a click selects it). The keyboard's Enter and Space always do (the navigation's trigger).
    header.addEventListener('click', (event) => {
      if (this.singleClick || event.detail === 0) this.toggle(shown);
    });
    header.addEventListener('dblclick', () => {
      if (!this.singleClick) this.toggle(shown);
    });
    const showMenu = (focus: 'first' | 'none') =>
      openMenu(this.paletteMenu(shown), menu, { label: `${t('panelOptions')}: ${this.names[index]}`, focus });
    menu.addEventListener('click', (event) => {
      if (menu.getAttribute('aria-expanded') === 'true') return;
      showMenu((event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first');
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      showMenu('first');
    });
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      showMenu('none');
    });
    this.gridEvents(shown);
    this.setOpen(shown, this.open.has(index));
    return section;
  }

  /** TreePaletteHeader's menu. Item L10g2: Hide palette (the palette goes back to "Add palettes"); the menu's editing
   *  items are item L10g5's. */
  private paletteMenu(shown: Shown): MenuNode[] {
    return [{ label: this.tr('Hide palette'), run: () => this.hidePalette(shown) }];
  }

  /** UserPaletteController::remove of a palette of the default tree: no longer shown (PaletteTreeModel's visible) */
  private hidePalette(shown: Shown): void {
    const at = this.order.indexOf(shown.index);
    this.order = this.order.filter((index) => index !== shown.index);
    keepList(SHOWN_STORE, this.order);
    this.open.delete(shown.index);
    keepList(OPEN_STORE, [...this.open]);
    this.render();
    // (the keyboard goes on to the next palette's header, or the one before, or "Add palettes")
    const next = this.order[Math.min(at, this.order.length - 1)];
    (next === undefined ? this.addButton : document.getElementById(`pal-head-${next}`))?.focus();
    if (!this.more.hidden) this.showMore(true);
  }

  /** The panel's "More options" (PalettesPanelContextMenuModel) */
  menu(): MenuNode[] {
    return [
      {
        label: this.tr('Single-click to open a palette'),
        checked: this.singleClick,
        run: () => {
          this.singleClick = !this.singleClick;
          keep(SINGLE_CLICK_STORE, String(this.singleClick));
        },
      },
      {
        label: this.tr('Open only one palette at a time'),
        checked: this.singlePalette,
        run: () => {
          this.singlePalette = !this.singlePalette;
          keep(SINGLE_PALETTE_STORE, String(this.singlePalette));
          // (PaletteTree's onIsSinglePaletteChanged: all but the first palette opened closed)
          if (this.singlePalette) {
            const first = this.order.find((index) => this.open.has(index));
            for (const shown of this.mainShown()) if (shown.index !== first && !shown.grid.hidden) this.setExpanded(shown, false);
          }
        },
      },
      'sep',
      { label: this.tr('Collapse all palettes'), run: () => this.expandCollapseAll(false) },
      { label: this.tr('Expand all palettes'), disabled: this.singlePalette, run: () => this.expandCollapseAll(true) },
    ];
  }

  private mainShown(): Shown[] {
    return this.shown.filter((shown) => !shown.master);
  }

  /** PaletteTree.expandCollapseAll */
  private expandCollapseAll(expand: boolean): void {
    for (const shown of this.mainShown()) this.setExpanded(shown, expand);
  }

  private setOpen(shown: Shown, open: boolean): void {
    shown.header?.setAttribute('aria-expanded', String(open));
    shown.section.classList.toggle('pal-open', open);
    shown.grid.hidden = !open;
    if (open) this.layout(shown);
  }

  /** The palette opened or closed (PaletteTreeModel's expanded, kept) */
  private setExpanded(shown: Shown, open: boolean): void {
    if (open) this.open.add(shown.index);
    else this.open.delete(shown.index);
    keepList(OPEN_STORE, [...this.open]);
    this.setOpen(shown, open);
  }

  /** TreePaletteHeader's click: the palette opened or closed; with "Open only one palette at a time", the others closed */
  private toggle(shown: Shown): void {
    const open = shown.grid.hidden === true;
    if (open && this.singlePalette) for (const other of this.mainShown()) if (other !== shown && !other.grid.hidden) this.setExpanded(other, false);
    this.setExpanded(shown, open);
  }

  // --- Item L10g2: the search (PalettesPanelHeader.startSearch and endSearch, PaletteTree's filter)

  /** "palette-search" (Ctrl+F9) and the search's button: the field shown, focused, its text selected */
  startSearch(): void {
    void this.refresh().then(() => {
      this.showMore(false);
      this.searching = true;
      this.addButton.hidden = true;
      this.searchButton.hidden = true;
      this.searchBox.hidden = false;
      this.searchField.focus();
      this.searchField.select();
      this.filter();
    });
  }

  /** Esc in the field, or its text cleared: the palettes again, the keyboard on "Add palettes" */
  private endSearch(): void {
    this.searching = false;
    this.addButton.hidden = false;
    this.searchButton.hidden = false;
    this.searchBox.hidden = true;
    this.hint.hidden = true;
    this.results.hidden = true;
    this.results.replaceChildren();
    this.shown = this.mainShown();
    this.list.hidden = false;
    this.addButton.focus();
    this.layoutAll();
  }

  get isSearching(): boolean {
    return this.searching;
  }

  /** The search's text changed: "Start typing to search all palettes" while empty; else the palettes found, opened,
   *  each with its cells found, or "No results found" */
  private filter(): void {
    if (!this.searching) return;
    const text = this.searchField.value;
    this.list.hidden = true;
    this.shown = this.mainShown();
    if (!text) {
      this.results.hidden = true;
      this.results.replaceChildren();
      this.hint.textContent = this.tr('Start typing to search all palettes');
      this.hint.hidden = false;
      return;
    }
    if (!this.master) {
      this.results.setAttribute('aria-busy', 'true');
      void this.masterCells().then((tree) => {
        this.results.removeAttribute('aria-busy');
        if (tree && this.searchField.value === text) this.filter();
      });
      return;
    }
    const found = searchPalettes(this.master, text);
    this.hint.textContent = this.tr('No results found');
    this.hint.hidden = found.length > 0;
    this.results.hidden = !found.length;
    this.results.replaceChildren(...found.map(({ palette, cells }) => this.resultSection(palette, cells)));
    this.layoutAll();
  }

  /** A palette found: its name (opened while searching: PaletteTree's expanded) and its cells found */
  private resultSection(index: number, cells: number[]): HTMLElement {
    const section = document.createElement('section');
    section.className = 'pal-pal pal-open';
    const title = document.createElement('h3');
    title.className = 'pal-found';
    title.id = `pal-found-${index}`;
    title.textContent = this.master![index].name;
    const grid = document.createElement('div');
    grid.className = 'pal-grid';
    grid.id = `pal-sgrid-${index}`;
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-labelledby', title.id);
    section.append(title, grid);
    const shown: Shown = { index, master: true, only: cells, section, header: null, grid, order: [], columns: 1, selected: -1, focus: 0 };
    this.shown.push(shown);
    this.gridEvents(shown);
    return section;
  }

  /** PaletteTree.applyCurrentElement ("apply-current-palette-element", and Enter in the search's field): the cell
   *  selected; while searching with none, the first found */
  applyCurrent(): void {
    let shown = this.shown.find((s) => s.selected >= 0 && s.master === this.searching);
    let place = shown?.selected ?? -1;
    if (!shown && this.searching) {
      shown = this.shown.find((s) => s.master);
      place = 0;
    }
    if (shown && place >= 0 && shown.order.length) this.apply(shown, place, { shiftKey: false, ctrlKey: false, metaKey: false });
  }

  // --- The cells

  private gridEvents(shown: Shown): void {
    // (the cells keep the score's focus under the mouse, as the desktop's palette, which takes none)
    shown.grid.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 0) event.preventDefault();
      // Item L10g4: a cell dragged to the score (PaletteGridView's drag: the element's MIME data) is dropped there
      const place = this.cellOf(shown, event.target);
      const item = shown.grid.querySelector<HTMLElement>(`.pal-cell[data-cell="${place}"]`);
      if (place >= 0 && item) pressCell(event, item, `${shown.master ? 'master' : 'cell'} ${shown.index} ${shown.order[place]}`);
    });
    shown.grid.addEventListener('click', (event) => {
      const cell = this.cellOf(shown, event.target);
      if (cell >= 0) this.apply(shown, cell, event);
    });
    shown.grid.addEventListener('keydown', (event) => this.key(shown, event));
  }

  private resized(): void {
    const width = (this.searching ? this.results : this.list).clientWidth;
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
    const width = (shown.master ? this.results : this.list).clientWidth - 2;
    if (width <= 0) return;
    const data = (shown.master ? this.master : this.tree)?.[shown.index];
    if (!data) {
      // (the cells come with the engine's tree, asked now; the grid waits, busy)
      shown.grid.setAttribute('aria-busy', 'true');
      void this.cells().then((tree) => {
        if (tree && !shown.grid.hidden) this.layout(shown);
      });
      return;
    }
    shown.grid.classList.toggle('pal-lines', data.drawGrid);
    const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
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
    shown.order = shown.only ?? data.cells.map((_, i) => i);
    if (shown.focus >= shown.order.length) shown.focus = 0;
    const prefix = shown.master ? `pal-s${shown.index}` : `pal-${shown.index}`;
    const cells = shown.order.map((number, place) => {
      const cell = data.cells[number];
      const item = document.createElement('div');
      item.className = 'pal-cell';
      item.setAttribute('role', 'option');
      item.id = `${prefix}-${place}`;
      item.dataset.cell = String(place);
      item.tabIndex = place === shown.focus ? 0 : -1;
      item.setAttribute('aria-selected', String(place === shown.selected));
      // the cell's tooltip and its accessible text (PaletteCellRole's toolTip and accessibleText: translatedName)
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
    const key = `${shown.master ? 'm' : 'd'}${shown.index}:${width}x${height}x${scale}`;
    let asked = this.sprites.get(key);
    if (asked) return asked;
    asked = this.host.engine
      .request('paletteCells', { palette: shown.index, width, height, scale, color: inkColor(), master: shown.master })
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
        this.sprites.delete(key);
        return null;
      });
    this.sprites.set(key, asked);
    return asked;
  }

  private cellOf(shown: Shown, target: EventTarget | null): number {
    const item = (target as HTMLElement | null)?.closest?.<HTMLElement>('.pal-cell');
    return item && shown.grid.contains(item) ? Number(item.dataset.cell) : -1;
  }

  /** PaletteGridView's cell clicked: applyPaletteElement with the keys held (Shift 1, Ctrl 2), and the cell selected */
  private apply(shown: Shown, place: number, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void {
    const modifiers = (keys.shiftKey ? 1 : 0) | (keys.ctrlKey || keys.metaKey ? 2 : 0);
    this.host.apply(`${shown.master ? 'master' : 'cell'} ${shown.index} ${shown.order[place]} ${modifiers}`);
    this.select(shown, place);
  }

  private select(shown: Shown, place: number): void {
    for (const other of this.shown) {
      if (other !== shown && other.selected >= 0) {
        other.grid.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
        other.selected = -1;
      }
    }
    shown.selected = place;
    shown.focus = place;
    for (const item of shown.grid.querySelectorAll<HTMLElement>('.pal-cell')) {
      const i = Number(item.dataset.cell);
      item.setAttribute('aria-selected', String(i === place));
      item.tabIndex = i === place ? 0 : -1;
    }
  }

  /** The arrows move in the grid, Home and End to the ends; Enter and Space apply the cell (the navigation's trigger) */
  private key(shown: Shown, event: KeyboardEvent): void {
    const count = shown.order.length;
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
    const item = shown.grid.querySelector<HTMLElement>(`[data-cell="${to}"]`);
    item?.focus();
    item?.scrollIntoView({ block: 'nearest' });
  }
}
