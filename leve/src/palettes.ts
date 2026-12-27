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
// Item L10g5: the user's palette tree, edited (UserPaletteController, PaletteProvider: the engine's
// leve_action_palette_edit) and kept in this browser as the workspace keeps it (PaletteTree::write's XML,
// leve.paletteTree): the rest of each palette's menu (Insert new palette, Enable editing, Reset palette, Save and Load
// palette, Palette properties), Create custom palette, the cells' menu (Delete, Properties) and Delete, and the
// palettes moved by their headers ("Allow reordering palettes"). Until the tree is first edited the panel shows the
// default tree with the palettes shown kept as before (leve.palettesShown), with no engine.
// Item L10g8: drags into the palettes (PaletteGridView's DropArea): a cell moved to another place of its palette, a cell
// of the "More" popup or of another palette put in (moved, or copied with Ctrl as a custom cell), and anything else
// dragged there (Insert special characters, the Master palette, an element dragged out of the score with Ctrl+Shift)
// copied as a custom cell; a place held for it shows where it goes.
// Item L10g11: the drops into a palette's "More" popup (its grid hides the cell in the palette: the pool's
// UserPaletteController, _visible false; its "Custom" list, the custom elements' controller), the panel that rolls with
// a drag near its edge, and a closed palette that opens under a drag held over its header.
import './palettes.css';
import { t } from './i18n';
import { openMenu, type MenuNode } from './menus';
import type { EngineClient } from './engineClient';
import type { PageFont, PaletteData, PaletteEdit } from './protocol';
import { PALETTE_ACTIONS } from './paletteData';
import { searchPalettes } from './paletteSearch';
import { addDropZone, dragMoved, pressCell, setCellDragHost, type CellDragHost } from './cellDrag';
import { scrollerOf } from './edgeScroll';
import { setAccept } from './fileAccept';
import { pressHeader } from './paletteDrag';
import { ask, button } from './dialog';
import { download, escapeFileName, pickFile, writeOrDownload } from './saving';
import { openPropertiesDialog } from './paletteProperties';
import { paletteScaling, paletteSprite, paletteTexts, paletteTextsSource } from './paletteCommon';
export { PALETTE_SCALE_STORE, paletteScaling, paletteTexts } from './paletteCommon';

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
  /** Item L10g6: the key or the time signatures' editor opened alone (PaletteElementEditor::open, masterPalette.ts's
   *  EditorWindow); `added` after its Add, with the signature made waiting in the engine (its "custom") */
  sigEditor(kind: 'key' | 'time', added: () => Promise<void>): void;
}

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
 *  "application/useSinglePalette" (false) and "application/paletteScale" (1; 0.5 to 5, Preferences > Advanced:
 *  paletteCommon.ts's PALETTE_SCALE_STORE) */
const SINGLE_CLICK_STORE = 'leve.paletteSingleClick';
const SINGLE_PALETTE_STORE = 'leve.paletteSingle';
/** Item L10g5: "application/paletteDragEnabled" ("Allow reordering palettes", true by default) */
const DRAG_STORE = 'leve.paletteDrag';
/** Item L10g5: the user's palette tree, as the workspace keeps it (its "palettes": PaletteTree::write's XML), once
 *  edited; it then holds which palettes are shown and in what order, in place of leve.palettesShown */
const TREE_STORE = 'leve.paletteTree';

/** Item L10g5: a palette of the user's tree as the panel's header needs it */
interface Head {
  name: string;
  visible: boolean;
  custom: boolean;
  editable: boolean;
}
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
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // (nothing kept)
  }
}

/** Item L10g5: the palettes of a tree kept (PaletteTree::write's XML: each <Palette name> with its <type>, and
 *  <visible> and <editable> written when false), or null when it cannot be read */
export function headsOfTree(xml: string, tr: (name: string) => string): Head[] | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || doc.documentElement.tagName !== 'PaletteBox') return null;
  const off = (palette: Element, tag: string) => {
    const value = [...palette.children].find((child) => child.tagName === tag)?.textContent?.trim();
    return value === '0' || value === 'false';
  };
  return [...doc.documentElement.children]
    .filter((palette) => palette.tagName === 'Palette')
    .map((palette) => ({
      name: tr(palette.getAttribute('name') ?? ''),
      visible: !off(palette, 'visible'),
      editable: !off(palette, 'editable'),
      custom: [...palette.children].find((child) => child.tagName === 'type')?.textContent?.trim() === 'Custom',
    }));
}

/** Item L45: the palettes in the panel, by their English names, as kept (load does the same with their translations) */
export function palettesShown(): string[] {
  const xml = stored(TREE_STORE);
  const kept = xml ? headsOfTree(xml, (name) => name) : null;
  if (kept?.length) return kept.filter((head) => head.visible).map((head) => head.name);
  const list = loadList(SHOWN_STORE);
  return DEFAULT_PALETTES.filter(([, visible], index) => list?.includes(index) ?? visible).map(([name]) => name);
}

/** Item L10g5: an index of the tree after an edit, for the palettes kept open: null for a palette gone */
type Remap = (index: number) => number | null;
/** PaletteTreeModel::moveRows: the palette `from` put at `to` */
const movedRemap = (from: number, to: number): Remap => (i) =>
  i === from ? to : from < to && i > from && i <= to ? i - 1 : from > to && i >= to && i < from ? i + 1 : i;
const insertedRemap = (at: number): Remap => (i) => (i >= at ? i + 1 : i);
const deletedRemap = (at: number): Remap => (i) => (i === at ? null : i > at ? i - 1 : i);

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
  /** Item L10g5: a grid of a palette's "More" popup (MoreElementsPopup): the element its width is measured in, the
   *  user's palette whose cells' size it takes, and the cells picked to add (the popup's selection, several with Ctrl
   *  and Shift) */
  pool?: { within: HTMLElement; like: number; picked: Set<number>; changed: () => void };
}

/** Item L10g11: the grids that take a drop: a palette of the panel (mainPaletteController), the "More" popup's grid of the
 *  master palette (poolPaletteController) and its "Custom" list (customElementsPaletteController) */
type DropWhere = 'palette' | 'pool' | 'custom';
const whereOf = (shown: Shown): DropWhere => (!shown.pool ? 'palette' : shown.master ? 'pool' : 'custom');
/** Item L10g11: how long a drag stays over a closed palette's header before it opens */
const SPRING_MS = 700;

const svgIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;

export class Palettes {
  readonly el: HTMLElement;
  private readonly host: PalettesHost;
  private readonly removeZone: () => void;
  private readonly observer: ResizeObserver;
  private readonly onCoarse: () => void;
  private readonly list: HTMLElement;
  private readonly status: HTMLElement;
  private shown: Shown[] = [];
  private readonly open = new Set(loadList(OPEN_STORE) ?? []);
  private loading: Promise<void> | null = null;
  private width = 0;
  /** The palettes of the user's tree (item L10g5), in its order: their names in the app's language */
  private heads: Head[] = [];
  /** Item L10g5: the tree is the default one with the palettes shown kept in leve.palettesShown (its indices are the
   *  default tree's); the first edit keeps the whole tree (leve.paletteTree) */
  private legacy = true;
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
  private dragEnabled = setting(DRAG_STORE, true);
  /** Item L10g5: the palette whose "More" popup is open, and the master palette it shows (-1: of the palette's type);
   *  and the control of the popup to put the keyboard on when it is made again */
  private pool: { index: number; master: number } | null = null;
  private poolFocus: string | null = null;
  /** Item L10g5: one edit at a time, in order */
  private editing: Promise<unknown> = Promise.resolve();
  /** Item L10g8: the cell of the panel last pressed (the drag's source, when it is that cell's), where a drag over a
   *  palette would go (the palette, the place among its cells shown, whether the cell moves in its own palette, and
   *  whether it is copied), and the place held for it */
  private pressedCell: { shown: Shown; place: number; source: string } | null = null;
  /** Item L10g11: `where`, which grid takes it (a palette, its "More" popup's grid or its "Custom" list), and `element`,
   *  a cell of a window that drags only its element (the Master palette's) */
  private dropTarget: {
    shown: Shown;
    at: number;
    internal: boolean;
    copy: boolean;
    from: number;
    where: DropWhere;
    element: boolean;
  } | null = null;
  private placeholder: HTMLElement | null = null;
  /** Item L10g11: the closed palette under the drag, opened once it stays there */
  private spring: { index: number; timer: number } | null = null;

  constructor(host: PalettesHost) {
    this.host = host;
    setCellDragHost(host.drag);
    this.removeZone = addDropZone({
      over: (x, y, source, keys) => this.dropOver(x, y, source, keys),
      leave: () => this.dropLeave(),
      drop: (source) => this.dropOn(source),
      scroller: (x, y) => this.dropScroller(x, y),
      end: () => this.springStop(),
    });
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
    this.observer = new ResizeObserver(() => this.resized());
    this.observer.observe(this.list);
    this.observer.observe(this.results);
    this.onCoarse = () => this.layoutAll();
    coarse.addEventListener('change', this.onCoarse);
  }

  /** Item L10s: the panel is made again (another workspace's palettes are kept now): this one stops listening */
  dispose(): void {
    this.removeZone();
    this.observer.disconnect();
    coarse.removeEventListener('change', this.onCoarse);
    this.springStop();
    this.el.remove();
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
    return paletteTextsSource();
  }

  private async load(): Promise<void> {
    this.texts = paletteTexts(await this.textsOf());
    const xml = stored(TREE_STORE);
    const kept = xml ? headsOfTree(xml, (name) => this.tr(name)) : null;
    if (kept?.length) {
      this.legacy = false;
      this.heads = kept;
      this.order = kept.flatMap((head, index) => (head.visible ? [index] : []));
    } else {
      const count = DEFAULT_PALETTES.length;
      const shown = loadList(SHOWN_STORE)?.filter((index, at, list) => index < count && list.indexOf(index) === at);
      this.order = shown ?? DEFAULT_PALETTES.flatMap(([, visible], index) => (visible ? [index] : []));
      this.heads = DEFAULT_PALETTES.map(([name], index) => ({
        name: this.tr(name),
        visible: this.order.includes(index),
        custom: false,
        editable: true,
      }));
    }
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
      // (item L10g5: with the user's tree kept, which the engine reads; else the default one)
      const kept = this.legacy ? null : stored(TREE_STORE);
      const tree = await this.host.engine.request('palettes', { actions: PALETTE_ACTIONS, texts: await this.textsOf(), tree: kept });
      if (!tree?.length || (this.legacy && tree.length !== DEFAULT_PALETTES.length)) throw new Error('no palettes');
      this.tree = tree;
      if (!this.legacy && tree.length !== this.heads.length) this.takeTree(tree);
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
    this.shown = this.shown.filter((shown) => shown.master && !shown.pool);
    this.list.replaceChildren(...this.order.map((index) => this.section(index)));
    this.layoutAll();
  }

  // --- Item L10g5: the user's tree edited

  /** The engine's tree after an edit: the headers, the palettes shown (Palette::isVisible, in the tree's order) */
  private takeTree(tree: PaletteData[]): void {
    this.tree = tree;
    this.heads = tree.map((palette) => ({ name: palette.name, visible: palette.visible, custom: palette.custom, editable: palette.editable }));
    this.order = this.heads.flatMap((head, index) => (head.visible ? [index] : []));
  }

  /** The default tree with the palettes shown before kept as the user's: those shown first, in their order, the
   *  others hidden after them (the engine's "arrange"); the palettes open follow */
  private async keepTree(): Promise<((index: number) => number) | null> {
    if (!this.legacy) return (index) => index;
    const order = [...this.order];
    const arranged = [...order, ...DEFAULT_PALETTES.map((_, index) => index).filter((index) => !order.includes(index))];
    const result = await this.host.engine.request('paletteEdit', { command: `arrange ${order.join(' ')}` });
    if (!result.done || !result.palettes || !result.xml) return null;
    this.legacy = false;
    keep(TREE_STORE, result.xml);
    forget(SHOWN_STORE);
    const at = (index: number) => arranged.indexOf(index);
    this.remapOpen(at);
    this.takeTree(result.palettes);
    return at;
  }

  private remapOpen(remap: Remap): void {
    const open = [...this.open].map(remap).filter((index): index is number => index !== null && index >= 0);
    this.open.clear();
    for (const index of open) this.open.add(index);
    keepList(OPEN_STORE, open);
  }

  /** An edit of the user's tree by the engine (leve_action_palette_edit), one at a time: `build` gives the command and
   *  how the palettes open follow it, with `at`, a palette's index of now in the tree the edit is done on (they differ
   *  when the default tree is first kept). The tree after it is kept and shown. "save" changes nothing of the tree.
   *  Null when the engine could not. */
  private edit(
    build: (at: (index: number) => number) => { command: string; remap?: Remap },
    file?: Uint8Array,
  ): Promise<PaletteEdit | null> {
    const run = async (): Promise<PaletteEdit | null> => {
      if (!(await this.cells())) return null;
      const { command: probe } = build((index) => index);
      const saving = probe.startsWith('save ');
      // (the palettes' indices are the default tree's until it is kept, which "save" does not need)
      const wasLegacy = this.legacy;
      const at = saving ? (index: number) => index : await this.keepTree();
      if (!at) return null;
      if (this.pool && wasLegacy && !this.legacy) this.pool.index = at(this.pool.index);
      const { command, remap } = build(at);
      const result = await this.host.engine.request('paletteEdit', { command, ...(file ? { file } : {}) });
      if (!result.done || saving) {
        // (the headers' indices are the kept tree's now)
        if (wasLegacy && !this.legacy) this.render();
        return result;
      }
      if (result.xml) keep(TREE_STORE, result.xml);
      if (remap) this.remapOpen(remap);
      if (this.pool && remap) {
        const place = remap(this.pool.index);
        if (place === null) this.pool = null;
        else this.pool.index = place;
      }
      if (result.palettes) this.takeTree(result.palettes);
      // (the cells drawn again: the palettes' places and contents changed)
      for (const key of [...this.sprites.keys()]) if (key.startsWith('d')) this.sprites.delete(key);
      if (!this.more.hidden) this.showMore(true);
      this.render();
      return result;
    };
    const next = this.editing.then(run, run).catch((error: unknown) => {
      console.error('palette edit:', error);
      return null;
    });
    this.editing = next;
    return next;
  }

  /** The keyboard on the header of the palette `index`, else on the one at its place, else "Add palettes" */
  private focusHeader(index: number | undefined): void {
    const at = index === undefined ? -1 : this.order.indexOf(index);
    const target = this.order[at >= 0 ? at : Math.min(Math.max(0, this.order.length - 1), index ?? 0)];
    (target === undefined ? this.addButton : document.getElementById(`pal-head-${target}`))?.focus();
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
    // (item L10g5: Create custom palette, which asks its name)
    const create = button(this.tr('Create custom palette'), 'btn pal-create');
    create.id = 'pal-create';
    create.addEventListener('click', () => this.nameCustomPalette());
    const hidden = this.heads.flatMap((head, index) => (head.visible ? [] : [[head.name, index] as const]));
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
      add.addEventListener('click', async () => {
        // PaletteProvider::addPalette: shown, and moved to the top; the row says it was added. (Item L10g5: in the
        // user's tree kept, by the engine)
        if (this.legacy) {
          this.order = [index, ...this.order.filter((i) => i !== index)];
          this.heads[index].visible = true;
          keepList(SHOWN_STORE, this.order);
          this.render();
        } else {
          const result = await this.edit((at) => ({ command: `top ${at(index)}`, remap: movedRemap(at(index), 0) }));
          if (!result?.done) return;
        }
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
    if (rows.length) this.more.replaceChildren(title, create, list);
    else {
      const none = document.createElement('p');
      none.className = 'empty';
      none.textContent = this.tr('All palettes were added');
      this.more.replaceChildren(title, create, none);
    }
  }

  /** Item L10g5: CreateCustomPalettePopup, in the list's place: "Name your custom palette", Cancel and Create (once
   *  there is a name); the palette is put at the top (PalettesPanel's insertCustomPalette(0)) and opened */
  private nameCustomPalette(): void {
    const form = document.createElement('form');
    form.className = 'pal-name-form';
    const label = document.createElement('label');
    label.htmlFor = 'pal-new-name';
    label.textContent = this.tr('Name your custom palette');
    const field = document.createElement('input');
    field.type = 'text';
    field.id = 'pal-new-name';
    field.className = 'pal-name-field';
    field.autocomplete = 'off';
    const cancel = button(t('cancel'), 'btn');
    const create = button(this.tr('Create'), 'btn primary', 'submit');
    create.disabled = true;
    field.addEventListener('input', () => (create.disabled = !field.value));
    const row = document.createElement('div');
    row.className = 'pal-name-buttons';
    row.append(cancel, create);
    form.append(label, field, row);
    const close = () => {
      this.showMore(false);
      this.addButton.focus();
    };
    cancel.addEventListener('click', close);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = field.value;
      if (!name) return;
      close();
      const first = this.order[0] ?? 0;
      let made = 0;
      void this.edit((at) => {
        made = at(first);
        return { command: `insert ${made}\t${name}`, remap: insertedRemap(made) };
      }).then((result) => {
        if (result?.done) this.openNew(made);
      });
    });
    this.more.replaceChildren(form);
    field.focus();
  }

  /** A palette just made (PaletteTreeModel::insertRows: expanded), opened, the keyboard on its header */
  private openNew(index: number): void {
    const shown = this.mainShown().find((s) => s.index === index);
    if (shown) this.setExpanded(shown, true);
    this.focusHeader(index);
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
    name.textContent = this.heads[index].name;
    header.append(name);
    // TreePaletteHeader's menu button (and the same menu on a right click on the header)
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'b ic pal-menu';
    menu.id = `pal-menu-${index}`;
    menu.innerHTML = svgIcon('more');
    menu.title = t('panelOptions');
    menu.setAttribute('aria-label', `${t('panelOptions')}: ${this.heads[index].name}`);
    menu.setAttribute('aria-haspopup', 'menu');
    menu.setAttribute('aria-expanded', 'false');
    row.append(header, menu);
    const grid = document.createElement('div');
    grid.className = 'pal-grid';
    grid.id = `pal-grid-${index}`;
    grid.setAttribute('role', 'listbox');
    grid.setAttribute('aria-labelledby', header.id);
    header.setAttribute('aria-controls', grid.id);
    // Item L10g5: PaletteGridView's "More" button (not while searching), which opens the palette's MoreElementsPopup
    // under it
    const foot = document.createElement('div');
    foot.className = 'pal-foot';
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'b pal-more-btn';
    more.id = `pal-morebtn-${index}`;
    more.textContent = this.tr('More');
    more.setAttribute('aria-label', `${this.tr('More')}: ${this.heads[index].name}`);
    more.setAttribute('aria-expanded', String(this.pool?.index === index));
    more.setAttribute('aria-controls', `pal-pool-${index}`);
    more.addEventListener('click', () => this.togglePool(index));
    foot.append(more);
    section.append(row, grid, foot);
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
    // Item L10g5: the palette moved by its header ("Allow reordering palettes")
    header.addEventListener('pointerdown', (event) => {
      if (!this.dragEnabled || this.searching) return;
      pressHeader(event, section, () => this.mainShown().map((s) => s.section), (to) => this.movePalette(index, to));
    });
    const showMenu = (focus: 'first' | 'none') =>
      openMenu(this.paletteMenu(shown), menu, { label: `${t('panelOptions')}: ${this.heads[index].name}`, focus });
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
    if (this.pool?.index === index && this.open.has(index)) void this.showPool(section);
    return section;
  }

  // --- Item L10g5: the "More" popup of each palette (MoreElementsPopup, PaletteTree's palettePopup)

  /** The palette's "More" button: the popup opened under it, or closed (one at a time) */
  private togglePool(index: number): void {
    const open = this.pool?.index !== index;
    this.closePool();
    if (!open) {
      document.getElementById(`pal-morebtn-${index}`)?.focus();
      return;
    }
    this.pool = { index, master: -1 };
    const section = document.getElementById(`pal-head-${index}`)?.closest<HTMLElement>('.pal-pal');
    document.getElementById(`pal-morebtn-${index}`)?.setAttribute('aria-expanded', 'true');
    if (section) void this.showPool(section, true);
  }

  private closePool(): void {
    if (!this.pool) return;
    document.getElementById(`pal-morebtn-${this.pool.index}`)?.setAttribute('aria-expanded', 'false');
    document.getElementById(`pal-pool-${this.pool.index}`)?.remove();
    this.shown = this.shown.filter((shown) => !shown.pool);
    this.pool = null;
  }

  /** MoreElementsPopup of the palette `this.pool.index`, under its "More" button: "Add to %1" (the cells picked, at the
   *  palette's end: UserPaletteController::insert), for a custom palette the master palette chosen by its arrows, the
   *  master palette's cells the palette has not got (PaletteProvider::poolPaletteModel), the palette's custom cells
   *  hidden ("Custom", with their Delete), and "Drag items to the palette or directly on your score". A cell clicked is
   *  applied to the score and picked, as in the palette. */
  private async showPool(section: HTMLElement, focus = false): Promise<void> {
    const state = this.pool;
    if (!state) return;
    const { index } = state;
    const [loaded, master] = await Promise.all([this.cells(), this.masterCells()]);
    // (the tree after the last edit: this.cells() keeps the one first read)
    const tree = this.tree ?? loaded;
    const data = await this.host.engine.request('palettePool', { palette: index, master: state.master }).catch(() => null);
    if (this.pool !== state || !tree || !master || !data || !section.isConnected) return;
    document.getElementById(`pal-pool-${index}`)?.remove();
    this.shown = this.shown.filter((shown) => !shown.pool);
    const head = this.heads[index];
    const pool = document.createElement('div');
    pool.className = 'pal-pool';
    pool.id = `pal-pool-${index}`;
    pool.setAttribute('role', 'group');
    pool.setAttribute('aria-label', `${this.tr('More')}: ${head.name}`);
    pool.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.togglePool(index);
    });
    const add = button(this.tr('Add to %1', head.name), 'btn primary pal-pool-add');
    add.id = `pal-pool-add-${index}`;
    const grids: Shown[] = [];
    const update = () => {
      add.disabled = !head.editable || !grids.some((shown) => shown.pool!.picked.size);
      del.disabled = !head.editable || !custom.pool!.picked.size;
    };
    const grid = (id: string, label: string, within: HTMLElement): HTMLElement => {
      const element = document.createElement('div');
      element.className = 'pal-grid';
      element.id = id;
      element.setAttribute('role', 'listbox');
      element.setAttribute('aria-multiselectable', 'true');
      element.setAttribute('aria-label', label);
      within.append(element);
      return element;
    };
    pool.append(add);
    // (a custom palette chooses the master palette it takes from: MoreElementsPopup's masterIndexControls)
    if (head.custom && data.master >= 0) {
      const nav = document.createElement('div');
      nav.className = 'pal-pool-nav';
      const step = (by: number) => {
        state.master = (data.master + by + master.length) % master.length;
        void this.showPool(section).then(() => document.getElementById(`pal-pool-${by < 0 ? 'prev' : 'next'}-${index}`)?.focus());
      };
      const prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'b ic';
      prev.id = `pal-pool-prev-${index}`;
      prev.innerHTML = svgIcon('chevl');
      // (named by the palette each arrow goes to: the desktop's arrows have no text)
      const near = (by: number) => master[(data.master + by + master.length) % master.length].name;
      prev.setAttribute('aria-label', near(-1));
      prev.title = near(-1);
      prev.addEventListener('click', () => step(-1));
      const name = document.createElement('span');
      name.className = 'pal-pool-name';
      name.textContent = master[data.master].name;
      name.setAttribute('aria-live', 'polite');
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'b ic';
      next.id = `pal-pool-next-${index}`;
      next.innerHTML = svgIcon('chevr');
      next.setAttribute('aria-label', near(1));
      next.title = near(1);
      next.addEventListener('click', () => step(1));
      nav.append(prev, name, next);
      pool.append(nav);
    }
    const box = document.createElement('div');
    box.className = 'pal-pool-box';
    pool.append(box);
    const masterName = data.master >= 0 ? master[data.master].name : head.name;
    const poolGrid = grid(`pal-pool-grid-${index}`, masterName, box);
    const poolShown: Shown = {
      // (item L10g11: -1, a palette of no master palette's type: its grid empty, taking no drop)
      index: data.master,
      master: true,
      only: data.master >= 0 ? data.cells : [],
      section,
      header: null,
      grid: poolGrid,
      order: [],
      columns: 1,
      selected: -1,
      focus: 0,
      pool: { within: box, like: index, picked: new Set(), changed: update },
    };
    grids.push(poolShown);
    if (!poolShown.only!.length) {
      poolGrid.classList.add('pal-pool-empty');
      poolGrid.removeAttribute('role');
      poolGrid.textContent = this.tr('No elements');
    }
    // "Custom": the palette's custom cells hidden, with their Delete
    const hidden = tree[index].cells.flatMap((cell, i) => (cell.custom && cell.visible === false ? [i] : []));
    const customRow = document.createElement('div');
    customRow.className = 'pal-pool-custom';
    const customLabel = document.createElement('span');
    customLabel.id = `pal-pool-custom-${index}`;
    customLabel.textContent = this.tr('Custom');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'b ic';
    del.id = `pal-pool-del-${index}`;
    del.innerHTML = svgIcon('del');
    del.title = this.tr('Delete');
    del.setAttribute('aria-label', this.tr('Delete'));
    customRow.append(customLabel, del);
    customRow.hidden = !hidden.length;
    box.append(customRow);
    const customGrid = grid(`pal-pool-cgrid-${index}`, this.tr('Custom'), box);
    customGrid.hidden = !hidden.length;
    const custom: Shown = {
      index,
      master: false,
      only: hidden,
      section,
      header: null,
      grid: customGrid,
      order: [],
      columns: 1,
      selected: -1,
      focus: 0,
      pool: { within: box, like: index, picked: new Set(), changed: update },
    };
    grids.push(custom);
    const hint = document.createElement('p');
    hint.className = 'pal-pool-hint';
    hint.textContent = this.tr('Drag items to the palette or directly on your score');
    pool.append(hint);
    // Item L10g6: a key or time signatures' palette's editor (MoreElementsPopup's "Create key signature" and "Create
    // time signature", on while the palette's editing is: paletteEditingEnabled)
    const kind = tree[index].type === 'KeySig' ? 'key' : tree[index].type === 'TimeSig' ? 'time' : null;
    if (kind) {
      const create = button(this.tr(kind === 'key' ? 'Create key signature' : 'Create time signature'), 'btn pal-pool-create');
      create.id = `pal-pool-create-${index}`;
      create.disabled = !head.editable;
      create.addEventListener('click', () => {
        // (the popup closes: popup.close() before elementEditor.open())
        this.togglePool(index);
        const type = tree[index].type;
        this.host.sigEditor(kind, () => this.customAdded(index, type));
      });
      pool.append(create);
    }
    add.addEventListener('click', () => {
      const cells = [...poolShown.pool!.picked].map((place) => poolShown.order[place]);
      const shownAgain = [...custom.pool!.picked].map((place) => custom.order[place]);
      void this.addToPalette(index, data.master, cells, shownAgain);
    });
    del.addEventListener('click', () => {
      const cells = [...custom.pool!.picked].map((place) => custom.order[place]).sort((a, b) => b - a);
      void this.deleteHidden(index, cells);
    });
    section.querySelector('.pal-foot')?.after(pool);
    for (const shown of grids) {
      this.shown.push(shown);
      if (shown.only?.length) this.gridEvents(shown);
    }
    update();
    for (const shown of grids) if (shown.only?.length) this.layout(shown);
    if (this.poolFocus === 'add') {
      this.poolFocus = null;
      add.focus();
    } else if (focus) (poolGrid.querySelector<HTMLElement>('.pal-cell[tabindex="0"]') ?? add).focus();
    // (the cells are drawn once the grids have their width)
    requestAnimationFrame(() => {
      for (const shown of grids) if (shown.only?.length && !shown.grid.childElementCount) this.layout(shown);
      if (focus && !pool.contains(document.activeElement)) (poolGrid.querySelector<HTMLElement>('.pal-cell[tabindex="0"]') ?? add).focus();
    });
  }

  /** "Add to %1": the master palette's cells picked put at the palette's end, the custom ones shown again */
  private async addToPalette(index: number, master: number, cells: number[], shownAgain: number[]): Promise<void> {
    this.poolFocus = 'add';
    if (cells.length) await this.edit((at) => ({ command: `add ${at(index)} ${master} ${cells.join(' ')}` }));
    for (const cell of shownAgain) await this.edit((at) => ({ command: `cell-visible ${at(index)} ${cell} 1` }));
  }

  /** Item L10g6: PaletteElementEditor::onElementAdded: the signature made in the editor put at the palette's end
   *  (UserPaletteController::insert, a custom cell), unless the palette is hidden or no longer the one of that type */
  private async customAdded(index: number, type: string): Promise<void> {
    await this.cells();
    const tree = this.tree;
    if (!tree?.[index] || tree[index].type !== type || !this.heads[index]?.visible) {
      await ask('', this.tr('The palette was hidden or changed'), [{ label: t('ok'), value: 'ok', primary: true }]);
      return;
    }
    await this.edit((at) => ({ command: `custom ${at(index)}` }));
  }

  /** The popup's Delete: the custom cells picked deleted (PaletteUtils.removeSelectedItems), the last first */
  private async deleteHidden(index: number, cells: number[]): Promise<void> {
    this.poolFocus = 'add';
    for (const cell of cells) await this.edit((at) => ({ command: `cell-delete ${at(index)} ${cell}` }));
  }

  /** TreePaletteHeader's menu. Item L10g2: Hide palette (the palette goes back to "Add palettes"). Item L10g5: the
   *  rest (Hide/Delete palette of a custom palette, Insert new palette, Enable editing, Reset, Save and Load palette,
   *  Palette properties, which needs the palette's editing enabled: UserPaletteController::canEdit) */
  private paletteMenu(shown: Shown): MenuNode[] {
    const index = shown.index;
    const head = this.heads[index];
    return [
      { label: this.tr(head.custom ? 'Hide/Delete palette' : 'Hide palette'), run: () => void this.hidePalette(shown) },
      { label: this.tr('Insert new palette'), run: () => this.insertPalette(index) },
      'sep',
      {
        label: this.tr('Enable editing'),
        checked: head.editable,
        run: () => void this.edit((at) => ({ command: `editable ${at(index)} ${head.editable ? 0 : 1}` })).then(() => this.focusHeader(index)),
      },
      'sep',
      { label: this.tr('Reset palette'), run: () => void this.resetPalette(index) },
      { label: this.tr('Save palette…'), run: () => void this.savePalette(index) },
      { label: this.tr('Load palette…'), run: () => this.loadPalette(index) },
      'sep',
      { label: this.tr('Palette properties…'), disabled: !head.editable, run: () => this.paletteProperties(index) },
    ];
  }

  /** UserPaletteController::remove of a palette: no longer shown (PaletteTreeModel's visible); a custom one asks
   *  whether to hide it or delete it (queryRemove) */
  private async hidePalette(shown: Shown): Promise<void> {
    const index = shown.index;
    const place = this.order.indexOf(index);
    // (the keyboard goes on to the next palette's header, or the one before, or "Add palettes")
    const focusNext = () => {
      const next = this.order[Math.min(place, this.order.length - 1)];
      (next === undefined ? this.addButton : document.getElementById(`pal-head-${next}`))?.focus();
    };
    if (this.legacy) {
      this.order = this.order.filter((i) => i !== index);
      this.heads[index].visible = false;
      keepList(SHOWN_STORE, this.order);
      this.open.delete(index);
      keepList(OPEN_STORE, [...this.open]);
      this.render();
      focusNext();
      if (!this.more.hidden) this.showMore(true);
      return;
    }
    let remove: 'hide' | 'delete' | 'cancel' | null = 'hide';
    if (this.heads[index].custom) {
      remove = await ask(this.tr('Hide/Delete palette'), this.tr('Do you want to hide this custom palette or permanently delete it?'), [
        { label: this.tr('Hide'), value: 'hide' },
        { label: this.tr('Delete permanently'), value: 'delete' },
        { label: t('cancel'), value: 'cancel', primary: true },
      ]);
    }
    if (remove !== 'hide' && remove !== 'delete') {
      this.focusHeader(index);
      return;
    }
    const result = await this.edit((at) =>
      remove === 'delete'
        ? { command: `delete ${at(index)}`, remap: deletedRemap(at(index)) }
        : { command: `visible ${at(index)} 0`, remap: (i) => (i === at(index) ? null : i) },
    );
    if (result?.done) focusNext();
  }

  /** "Insert new palette": an "Untitled palette" before this one, opened (PaletteTree's insertCustomPalette) */
  private insertPalette(index: number): void {
    let made = index;
    void this.edit((at) => {
      made = at(index);
      return { command: `insert ${made}\t${this.tr('Untitled palette')}`, remap: insertedRemap(made) };
    }).then((result) => {
      if (result?.done) this.openNew(made);
    });
  }

  /** A palette moved to the place `to` among those shown (PaletteTree's finishDrag: UserPaletteController::move, to
   *  where the palette shown there was) */
  private movePalette(index: number, to: number): void {
    const target = this.order[to];
    if (target === undefined || target === index) return;
    void this.edit((at) => ({ command: `move ${at(index)} ${at(target)}`, remap: movedRemap(at(index), at(target)) })).then((result) => {
      if (result?.done) this.focusHeader(this.order[to]);
    });
  }

  /** PaletteProvider::resetPalette: asked first */
  private async resetPalette(index: number): Promise<void> {
    const answer = await ask(
      this.tr('Reset palette'),
      this.tr('Do you want to restore this palette to its default state? All changes to this palette will be lost.'),
      [
        { label: t('no'), value: 'no', primary: true },
        { label: t('yes'), value: 'yes' },
      ],
    );
    if (answer === 'yes') await this.edit((at) => ({ command: `reset ${at(index)}` }));
    this.focusHeader(index);
  }

  /** PaletteProvider::savePalette: where to save asked first (the palette's name, .mpal), then Palette::writeToFile */
  private async savePalette(index: number): Promise<void> {
    const name = `${escapeFileName(this.heads[index].name)}.mpal`;
    const kind = { description: this.tr('Palette file'), mime: 'application/octet-stream', suffix: 'mpal' };
    const picked = await pickFile(name, [kind], 'palette');
    if (picked === 'cancel') return;
    const result = await this.edit(() => ({ command: `save ${index}` }));
    if (!result?.done || !result.file) return;
    if (picked === 'download') download(name, result.file, kind.mime);
    else await writeOrDownload(picked.handle, result.file, kind.mime, true);
  }

  /** UserPaletteController::editPaletteProperties: Palette properties (the name, the cells' size, the elements' offset,
   *  the scale and the grid), each change shown at once */
  private paletteProperties(index: number): void {
    void this.cells().then((tree) => {
      const data = tree?.[index];
      if (!data || !this.heads[index]?.editable) return;
      let place = index;
      const opener = document.getElementById(`pal-menu-${index}`);
      openPropertiesDialog({
        id: 'pal-props-dlg',
        title: this.tr('Palette properties'),
        nameLabel: this.tr('Name'),
        name: data.name,
        groupLabel: this.tr('Cell size'),
        numbers: [
          { label: this.tr('Width'), value: data.grid[0], min: 1, max: 500, step: 1 },
          { label: this.tr('Height'), value: data.grid[1], min: 1, max: 500, step: 1 },
          { label: this.tr('Element offset'), value: data.yOffset, min: -10, max: 10, step: 0.1, unit: this.tr('sp') },
          { label: this.tr('Scale'), value: data.mag, min: 0.1, max: 15, step: 0.1 },
        ],
        checkLabel: this.tr('Show grid'),
        checked: data.drawGrid,
        apply: ({ name, numbers: [width, height, offset, scale], checked }) => {
          void this.edit((at) => {
            place = at(place);
            return { command: `props ${place} ${width} ${height} ${scale} ${offset} ${checked ? 1 : 0}\t${name}` };
          });
        },
        closed: () => void this.editing.then(() => (document.getElementById(`pal-menu-${place}`) ?? opener)?.focus()),
      });
    });
  }

  /** UserPaletteController::editCellProperties: Palette cell properties (the name, the content's offset and scale, and
   *  the staff drawn), each change shown at once */
  private cellProperties(shown: Shown, cellPlace: number): void {
    const index = shown.index;
    const cell = shown.order[cellPlace];
    const data = this.tree?.[index]?.cells[cell];
    if (!data || !this.heads[index]?.editable) return;
    let place = index;
    openPropertiesDialog({
      id: 'pal-cell-dlg',
      title: this.tr('Palette cell properties'),
      nameLabel: this.tr('Name'),
      name: data.name,
      groupLabel: this.tr('Content offset'),
      numbers: [
        { label: this.tr('X'), value: data.x, min: -10, max: 10, step: 1, unit: this.tr('sp') },
        { label: this.tr('Y'), value: data.y, min: -10, max: 10, step: 1, unit: this.tr('sp') },
        { label: this.tr('Content scale'), value: data.mag, min: 0.1, max: 10, step: 0.1 },
      ],
      checkLabel: this.tr('Draw staff'),
      checked: data.staff,
      apply: ({ name, numbers: [x, y, scale], checked }) => {
        void this.edit((at) => {
          place = at(place);
          return { command: `cell-props ${place} ${cell} ${x} ${y} ${scale} ${checked ? 1 : 0}\t${name}` };
        });
      },
      closed: () =>
        void this.editing.then(() => {
          const item = document.getElementById(`pal-${place}-${cellPlace}`);
          if (item) item.focus();
          else this.focusHeader(place);
        }),
    });
  }

  /** PaletteProvider::loadPalette: a .mpal chosen, read as a custom palette put before this one */
  private loadPalette(index: number): void {
    const input = document.createElement('input');
    input.type = 'file';
    setAccept(input, ['mpal']);
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      const bytes = new Uint8Array(await file.arrayBuffer());
      let made = index;
      const result = await this.edit((at) => {
        made = at(index);
        return { command: `load ${made}`, remap: insertedRemap(made) };
      }, bytes);
      if (result?.done) this.focusHeader(made);
    });
    input.click();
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
      {
        // Item L10g5: "toggle-palette-drag" (PaletteConfiguration::isPaletteDragEnabled, on by default)
        label: this.tr('Allow reordering palettes'),
        checked: this.dragEnabled,
        run: () => {
          this.dragEnabled = !this.dragEnabled;
          keep(DRAG_STORE, String(this.dragEnabled));
        },
      },
      'sep',
      { label: this.tr('Collapse all palettes'), run: () => this.expandCollapseAll(false) },
      { label: this.tr('Expand all palettes'), disabled: this.singlePalette, run: () => this.expandCollapseAll(true) },
    ];
  }

  private mainShown(): Shown[] {
    return this.shown.filter((shown) => !shown.master && !shown.pool);
  }

  /** PaletteTree.expandCollapseAll */
  private expandCollapseAll(expand: boolean): void {
    for (const shown of this.mainShown()) this.setExpanded(shown, expand);
  }

  private setOpen(shown: Shown, open: boolean): void {
    // (item L10g5: the palette closed closes its "More" popup)
    if (!open && !shown.pool && this.pool?.index === shown.index && !shown.master) this.closePool();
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

  /** Item L45: a palette by its English name, opened and in view; one that is not in the panel is searched by its name. False
   *  when there is no such palette (then the panel alone was shown). */
  async reveal(name: string): Promise<boolean> {
    await this.refresh();
    const title = this.tr(name);
    if (this.searching) this.endSearch();
    const shown = this.mainShown().find((s) => this.heads[s.index]?.name === title);
    if (shown) {
      this.setExpanded(shown, true);
      this.focusHeader(shown.index);
      shown.section.scrollIntoView({ block: 'start' });
      return true;
    }
    if (!DEFAULT_PALETTES.some(([known]) => known === name)) return false;
    this.sought = title;
    this.searchField.value = title;
    this.startSearch();
    return true;
  }

  /** What `reveal` searched for: it comes into view, below others that have its name in their signs ("線", the lines) */
  private sought = '';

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
    if (text === this.sought) [...this.results.children].find((section) => section.querySelector('.pal-found')!.textContent === text)?.scrollIntoView({ block: 'start' });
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
      if (place >= 0 && item) {
        const source = `${shown.master ? 'master' : 'cell'} ${shown.index} ${shown.order[place]}`;
        this.pressedCell = { shown, place, source };
        pressCell(
          event,
          item,
          source,
          shown.master ? undefined : () => this.cellMenu(shown, place, item, 'first'),
          undefined,
          // (item L10g8: on a phone the panel stays while the cell is over its palette, which may take it)
          { stay: shown.section },
        );
        // (item L10g11: the press is the drag's source only until it is let go: a cell of the Master palette's window
        // may have the same name later)
        const pressed = this.pressedCell;
        const clear = (e: PointerEvent) => {
          if (e.pointerId !== event.pointerId) return;
          window.removeEventListener('pointerup', clear);
          window.removeEventListener('pointercancel', clear);
          if (this.pressedCell === pressed) this.pressedCell = null;
        };
        window.addEventListener('pointerup', clear);
        window.addEventListener('pointercancel', clear);
      }
    });
    shown.grid.addEventListener('click', (event) => {
      const cell = this.cellOf(shown, event.target);
      if (cell >= 0) this.apply(shown, cell, event);
    });
    shown.grid.addEventListener('keydown', (event) => this.key(shown, event));
    if (shown.master) return;
    // Item L10g5: PaletteGridView's right click: the cell's menu (Delete, Properties…), with the palette's editing
    // enabled (UserPaletteController::canEdit)
    shown.grid.addEventListener('contextmenu', (event) => {
      // (a finger held on a cell picks it up instead: cellDrag.ts; let go where it was, the menu opens)
      if (event.defaultPrevented) return;
      const place = this.cellOf(shown, event.target);
      const item = shown.grid.querySelector<HTMLElement>(`.pal-cell[data-cell="${place}"]`);
      if (place < 0 || !item) return;
      event.preventDefault();
      this.cellMenu(shown, place, item, (event as PointerEvent).pointerType === 'mouse' || event.button === 2 ? 'none' : 'first');
    });
  }

  /** The cell's menu (PaletteGridView's contextMenuLoader) */
  private cellMenu(shown: Shown, place: number, item: HTMLElement, focus: 'first' | 'none'): void {
    const editable = this.heads[shown.index]?.editable ?? false;
    openMenu(
      [
        { label: this.tr('Delete'), disabled: !editable, run: () => void this.removeCell(shown, place) },
        { label: this.tr('Properties…'), disabled: !editable, run: () => this.cellProperties(shown, place) },
      ],
      item,
      { label: item.title, focus, returnTo: item },
    );
  }

  /** UserPaletteController::remove of a cell: deleted; a custom one asks whether to hide it or delete it */
  private async removeCell(shown: Shown, place: number): Promise<void> {
    const index = shown.index;
    const cell = shown.order[place];
    const data = this.tree?.[index]?.cells[cell];
    if (!data || !this.heads[index]?.editable) return;
    let remove: 'hide' | 'delete' | 'cancel' | null = 'delete';
    if (data.custom) {
      remove = await ask(this.tr('Delete'), this.tr('Do you want to hide this custom palette cell or permanently delete it?'), [
        { label: this.tr('Hide'), value: 'hide' },
        { label: this.tr('Delete permanently'), value: 'delete' },
        { label: t('cancel'), value: 'cancel', primary: true },
      ]);
    }
    if (remove !== 'hide' && remove !== 'delete') return;
    const result = await this.edit((at) => ({ command: remove === 'delete' ? `cell-delete ${at(index)} ${cell}` : `cell-visible ${at(index)} ${cell} 0` }));
    if (!result?.done) return;
    // (the keyboard stays in the palette, on the cell now at that place)
    const grid = document.getElementById(`pal-grid-${index}`);
    const next = grid?.querySelector<HTMLElement>(`.pal-cell[data-cell="${Math.max(0, place - (place >= grid.children.length ? 1 : 0))}"]`);
    if (next) next.focus();
    else this.focusHeader(index);
  }

  // --- Item L10g8: drags into the palettes (PaletteGridView's paletteDropArea)

  /** The grid of the panel under (x, y) that may take a drop: an open palette, or a grid of the "More" popup open (item
   *  L10g11), where it is seen (inside the popup's own scroll); undefined off them */
  private dropGridAt(x: number, y: number): Shown | undefined {
    const inside = (r: DOMRect) => r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    if (this.searching || this.list.hidden || !inside(this.list.getBoundingClientRect())) return undefined;
    return this.shown.find((s) => {
      if (s.master && !s.pool) return false;
      if (s.grid.hidden || getComputedStyle(s.grid).visibility !== 'visible' || !s.grid.isConnected) return false;
      if (s.pool && !inside(s.pool.within.getBoundingClientRect())) return false;
      return inside(s.grid.getBoundingClientRect());
    });
  }

  /** The drag at (x, y): over a grid that takes drops, whether it takes it there (UserPaletteController::dropAction of
   *  its controller) and the place held where it would go (onDrag: the cell under the pointer, else the end); null off
   *  them. A palette takes it with its editing on. Item L10g11: the "More" popup's grid takes only a cell of a palette,
   *  not custom, moved (the pool's controller: it is hidden in the palette); its "Custom" list, with the palette's editing
   *  on, a custom cell moved, or anything copied (the custom elements' controller). */
  private dropOver(x: number, y: number, source: string, keys: number): boolean | null {
    this.springOver(x, y);
    const shown = this.dropGridAt(x, y);
    const data = shown && (shown.master ? this.master : this.tree)?.[shown.index];
    if (!shown || !data) {
      this.dropLeave();
      this.dropTarget = null;
      return null;
    }
    const where = whereOf(shown);
    const [kind, palette, number] = source.split(' ');
    const pressed = this.pressedCell?.source === source ? this.pressedCell : null;
    // (a cell of a palette moves when its palette is editable, a cell of the "More" popup always: the master palettes
    // are; Ctrl copies; anything else has only its element's MIME data, and is copied: Drag.supportedActions. Item
    // L10g11: a cell of the Master palette's window, PaletteWidget, drags only its element)
    const element = kind === 'master' && !pressed;
    const movable = (kind === 'master' && !element) || (kind === 'cell' && (this.heads[Number(palette)]?.editable ?? false));
    const copy = (keys & 2) !== 0 || !movable;
    const sourceCell = kind === 'cell' ? this.tree?.[Number(palette)]?.cells[Number(number)] : undefined;
    // (drag.source.parentModelIndex === paletteRootIndex: the cell is the grid's own)
    const own = !!pressed && whereOf(pressed.shown) === where && pressed.shown.index === shown.index;
    // (the cell dragged in its own grid is taken out while the place for it is held: internalDrag)
    const internal = !copy && own && where !== 'pool';
    if (this.dropTarget && this.dropTarget.shown !== shown) this.dropLeave();
    const dragged = internal ? shown.grid.querySelector<HTMLElement>(`.pal-cell[data-cell="${pressed!.place}"]`) : null;
    for (const item of shown.grid.querySelectorAll<HTMLElement>('.pal-dragged')) if (item !== dragged) item.classList.remove('pal-dragged');
    dragged?.classList.add('pal-dragged');
    const editable = where !== 'pool' && (this.heads[shown.index]?.editable ?? false);
    const takes =
      where === 'palette'
        ? editable
        : where === 'pool'
          ? !own && !copy && !!sourceCell && !sourceCell.custom
          : editable && (copy || !!sourceCell?.custom);
    if (!takes) {
      this.placeholder?.remove();
      this.dropTarget = null;
      return false;
    }
    // PaletteGridView.indexAt over the cells shown with the place held: the cell under the pointer, else the end
    const items = [...shown.grid.querySelectorAll<HTMLElement>('.pal-cell:not(.pal-dragged)')];
    const r = shown.grid.getBoundingClientRect();
    const cw = items[0]?.offsetWidth || 1;
    const ch = items[0]?.offsetHeight || 1;
    const col = Math.floor((x - r.left - shown.grid.clientLeft) / cw);
    const row = Math.floor((y - r.top - shown.grid.clientTop) / ch);
    const slot = col >= 0 && col < shown.columns && row >= 0 ? row * shown.columns + col : -1;
    const count = shown.order.length - (internal ? 1 : 0);
    const at = slot >= 0 && slot < items.length ? slot : count;
    this.dropTarget = { shown, at, internal, copy, from: internal ? pressed!.place : -1, where, element };
    // (an empty grid of the popup, "No elements", has no cells' size for the place held)
    if (!shown.order.length && where !== 'palette') {
      this.placeholder?.remove();
      return true;
    }
    if (!this.placeholder) {
      this.placeholder = document.createElement('div');
      this.placeholder.className = 'pal-cell pal-placeholder';
      this.placeholder.setAttribute('aria-hidden', 'true');
    }
    const holder = this.placeholder;
    const others = items.filter((item) => item !== holder);
    if (holder.parentElement !== shown.grid || items.indexOf(holder) !== at) {
      const before = others[at];
      if (before) shown.grid.insertBefore(holder, before);
      else shown.grid.append(holder);
    }
    return true;
  }

  /** The drag left the palettes, or ended: the place held and the cell taken out are back as they were */
  private dropLeave(): void {
    this.placeholder?.remove();
    for (const item of this.list.querySelectorAll('.pal-dragged')) item.classList.remove('pal-dragged');
  }

  /** Let go over a grid: PaletteGridView's onDropped, then moveCell (the cell in its own grid) or insertCell
   *  (UserPaletteController::insert), done by the engine ("cell-move", "drop"; item L10g11: "pool-drop" for the "More"
   *  popup's grid, "custom-drop" for its "Custom" list, whose rows are the palette's hidden custom cells) */
  private dropOn(source: string): void {
    const target = this.dropTarget;
    this.dropTarget = null;
    this.dropLeave();
    if (!target) return;
    const { shown, at: place, internal, copy, from, where, element } = target;
    const [kind, palette, cell] = source.split(' ');
    if (where === 'pool') {
      void this.edit((at) => ({ command: `pool-drop ${shown.index} cell ${at(Number(palette))} ${cell}` }));
      return;
    }
    const index = shown.index;
    const order = shown.order;
    if (internal) {
      const moved = order[from];
      const to = order[Math.min(place, order.length - 1)];
      if (moved === undefined || to === undefined || moved === to) return;
      void this.edit((at) => ({ command: `cell-move ${at(index)} ${moved} ${to}` }));
      return;
    }
    // (QSortFilterProxyModel::dropMimeData: the row of the cell at that place, or past the palette's last)
    const row = place < order.length ? order[place] : (this.tree?.[index]?.cells.length ?? 0);
    const verb = where === 'custom' ? 'custom-drop' : 'drop';
    void this.edit((at) => ({
      command: `${verb} ${at(index)} ${row} ${copy ? 'copy' : 'move'} ${
        kind === 'cell' ? `cell ${at(Number(palette))} ${cell}` : element ? `element ${source}` : source
      }`,
    }));
  }

  /** Item L10g11: the list that rolls under a drag near its edge: the "More" popup's own, else the panel's (not while a
   *  phone has the panel out of the way) */
  private dropScroller(x: number, y: number): HTMLElement | null {
    if (this.searching || this.list.hidden || getComputedStyle(this.list).visibility !== 'visible') return null;
    const inside = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const box = this.pool ? document.getElementById(`pal-pool-${this.pool.index}`)?.querySelector<HTMLElement>('.pal-pool-box') : null;
    if (box && box.scrollHeight > box.clientHeight && inside(box)) return box;
    const panel = scrollerOf(this.list);
    return panel && inside(panel) ? panel : null;
  }

  /** Item L10g11: a drag over the header of a closed palette opens it once it stays there (the palettes' usual
   *  "spring-loaded" open; the desktop's palettes take no drop while closed) */
  private springOver(x: number, y: number): void {
    const over = this.searching || this.list.hidden
      ? undefined
      : this.mainShown().find((s) => {
          if (!s.grid.hidden) return false;
          const head = s.section.querySelector('.pal-headrow');
          if (!head || getComputedStyle(head).visibility !== 'visible') return false;
          const r = head.getBoundingClientRect();
          return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        });
    if (over && over.index === this.spring?.index) return;
    this.springStop();
    if (!over) return;
    const index = over.index;
    this.spring = {
      index,
      timer: window.setTimeout(() => {
        this.spring = null;
        const shown = this.mainShown().find((s) => s.index === index);
        if (!shown?.section.isConnected || !shown.grid.hidden) return;
        // (opened alone, as kept: the others stay as they are while the drag goes on)
        this.setExpanded(shown, true);
        dragMoved();
      }, SPRING_MS),
    };
  }

  private springStop(): void {
    if (this.spring) clearTimeout(this.spring.timer);
    this.spring = null;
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
    const width = (shown.pool?.within ?? (shown.master ? this.results : this.list)).clientWidth - 2;
    if (width <= 0) return;
    const data = (shown.master ? this.master : this.tree)?.[shown.index];
    if (!data) {
      // (the cells come with the engine's tree, asked now; the grid waits, busy)
      shown.grid.setAttribute('aria-busy', 'true');
      void (shown.master ? this.masterCells() : this.cells()).then((tree) => {
        if (tree && !shown.grid.hidden && shown.grid.isConnected) this.layout(shown);
      });
      return;
    }
    // (item L10g5: a grid of the "More" popup has the cells' size of the palette it is the popup of)
    const like = shown.pool ? (this.tree?.[shown.pool.like] ?? data) : data;
    shown.grid.classList.toggle('pal-lines', like.drawGrid);
    const scale = paletteScaling() * (coarse.matches ? TOUCH_SCALE : 1);
    const [gw, gh] = like.grid;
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
    // (item L10g5: a cell hidden is not shown: the visibility filter of the palettes' cells)
    shown.order = shown.only ?? data.cells.flatMap((cell, i) => (cell.visible === false ? [] : [i]));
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
      item.setAttribute('aria-selected', String(shown.pool ? shown.pool.picked.has(place) : place === shown.selected));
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
    // (item L10g5: a palette with no cells says so, as PaletteGridView; item L10g8: a palette of the panel takes a drop,
    // canDropElements)
    if (!cells.length) {
      const none = document.createElement('p');
      none.className = 'pal-none';
      none.textContent = this.tr(shown.pool ? 'No elements' : 'Drag and drop any element here');
      shown.grid.append(none);
      shown.grid.removeAttribute('aria-busy');
      return;
    }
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
    asked = paletteSprite(this.host.engine, this.host.fontsReady, { palette: shown.index, width, height, scale, master: shown.master }).catch((error: unknown) => {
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
    if (shown.pool) this.pick(shown, place, modifiers);
    else this.select(shown, place);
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

  /** Item L10g5: PaletteGridView.updateSelection in the "More" popup: the cell picked alone; with Ctrl added or taken
   *  away; with Shift, the cells from the last one picked */
  private pick(shown: Shown, place: number, modifiers: number): void {
    const pool = shown.pool!;
    const from = shown.selected;
    if (modifiers & 2) {
      if (pool.picked.has(place)) pool.picked.delete(place);
      else pool.picked.add(place);
    } else {
      pool.picked.clear();
      if (modifiers & 1 && from >= 0) for (let i = Math.min(from, place); i <= Math.max(from, place); i += 1) pool.picked.add(i);
      else pool.picked.add(place);
    }
    // (the other grid of the popup keeps its own selection, as the desktop's two selection models)
    shown.selected = place;
    shown.focus = place;
    for (const item of shown.grid.querySelectorAll<HTMLElement>('.pal-cell')) {
      const i = Number(item.dataset.cell);
      item.setAttribute('aria-selected', String(pool.picked.has(i)));
      item.tabIndex = i === place ? 0 : -1;
    }
    pool.changed();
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
    // Item L10g5: Delete and Backspace remove the cell (the palette's delegate's Keys.onShortcutOverride)
    if ((event.key === 'Delete' || event.key === 'Backspace') && !shown.master) {
      event.preventDefault();
      event.stopPropagation();
      void this.removeCell(shown, at);
      return;
    }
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
