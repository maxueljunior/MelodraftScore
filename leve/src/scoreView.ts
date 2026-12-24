// The score's pages in a scrolling row or column (the stylesheet decides). Only the pages in view and their
// neighbours are drawn; a page that scrolls far away gives its pixels back. A page small enough is drawn whole on its
// own canvas; a bigger one (from 400% on a computer, item L2c) only in the piece of it around the view, on a canvas laid
// over the page, drawn again as the view scrolls past it. Zooming redraws at the new size.
import { sheetFill, watchPaper } from './appearance';
import { drawPage, loadImages, makeTextMasks, type DrawPage } from './draw';
import type { ContinuousPanel, GripsState, LassoRect, LoopMarker, PageSize, PlayCursor, SelectionState, ShadowNote, TextEditState } from './protocol';

/** CSS pixels per engine unit at 100%: the engine's unit is 1/360 inch, CSS has 96 pixels per inch. */
export const CSS_PX_PER_UNIT = 96 / 360;
/** Item L9r12: a grip's size on the screen (NotationInteraction::drawGripPoints' DEFAULT_GRIP_SIZE), in CSS pixels. */
const GRIP_SIZE = 8;
/** Item L10i6: the share of the view PgUp and PgDown scroll (NotationViewInputController's scrollStep) */
const SCROLL_STEP = 0.8;
/** Item L10i6: the pages' margin and the gap between them (.pages in style.css), in CSS pixels */
const PAGE_GAP = 24;
/** The most pixels a page drawn whole may take (16 MB of memory). A bigger page is drawn by pieces (item L2c). */
const WHOLE_PAGE_PIXELS = 4_000_000;
/** Item L10m2: the longest side a page drawn whole may have (browsers refuse a canvas much longer: 16384 pixels and up). */
const WHOLE_PAGE_SIDE = 16_000;
/** A piece reaches this share of the view past each side of it, so what scrolls in is drawn already; it is drawn
 *  again once the view comes within half of that of its edge. */
const PIECE_MARGIN = 0.25;
/** Item L10m5: a page asked for by regions (the one page of a continuous view) is asked for this share of the view past
 *  each side of it, and asked again once a piece to draw is not all in what it got. */
const REGION_MARGIN = 0.5;
/** How many pages' draw commands are kept, so scrolling back or zooming doesn't ask the engine again. */
const KEPT_PAGES = 12;
/** How many pages are asked from the engine at once. */
const IN_FLIGHT = 2;
/** The milliseconds a page's drawing may spend making its texts' masks (item L2h2): the rest are made between frames
 *  and the page drawn again, so zooming and scrolling go as fast as with the canvas's own text. */
const MASK_BUDGET_MS = 1;

/** A piece of a page, in canvas pixels from the page's corner: x, y, width, height. */
type Rect = [number, number, number, number];
/** Item L10m5: a part of a page in its units (the engine's): x, y, width, height. */
export type Region = [number, number, number, number];

/** Item L10n: what changed in the pages, told to watch(): another notation shown (or the view cleared), pages to draw
 *  again (all without `pages`), new sizes, or their places (the zoom, or new sizes). */
export type PagesChange = { kind: 'show' } | { kind: 'clear' } | { kind: 'reload'; pages?: number[] } | { kind: 'resize' } | { kind: 'layout' };

/** Item L10n: a page's box in the scroller's content, in CSS pixels. */
export interface PageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Item L10m6: whether two parts of a page are the same (none: the whole page). */
function sameRegion(a?: Region, b?: Region): boolean {
  return a === b || (!!a && !!b && a.every((v, i) => v === b[i]));
}

interface Slot {
  index: number;
  size: PageSize;
  /** The page's box (and its canvas when it is drawn whole). */
  canvas: HTMLCanvasElement;
  /** The canvas over the page that holds the piece of it in view, when the page is drawn by pieces. */
  piece: HTMLCanvasElement | null;
  pieceRect: Rect | null;
  near: boolean;
  /** Canvas pixels per engine unit of what is drawn now, or 0 when nothing is. */
  drawnScale: number;
  loading: boolean;
}

/** What drawing took, for tools/leve/measure-app.mjs (item L2c). */
export interface DrawStats {
  draws: number;
  pieces: number;
  totalMs: number;
  maxMs: number;
  /** Canvas pixels the pages hold now. */
  pixels: number;
}

export class ScoreView {
  readonly pages: HTMLElement;
  private slots: Slot[] = [];
  private readonly kept = new Map<number, DrawPage>();
  /** Item L10m5: the part of the page a kept page's draw commands are of, when they are not of the whole page. */
  private readonly regions = new Map<number, Region>();
  /** Item L10m5: whether the notation shown is in a continuous view, whose one page is asked for by the part of it
   *  near the view (as the desktop's view paints only what it shows: ScorePaintOptions::frameRect). */
  regionWanted: () => boolean = () => false;
  private observer: IntersectionObserver | null = null;
  private inFlight = 0;
  private scheduled = false;
  private generation = 0;
  private zoomValue = 1;
  /** Some page is drawn by pieces: scrolling may have to draw again. */
  private byPieces = false;
  private readonly stats: DrawStats = { draws: 0, pieces: 0, totalMs: 0, maxMs: 0, pixels: 0 };
  /** The playback cursor: a bar over the page it is on, shown while the score plays. */
  private readonly cursorEl = document.createElement('div');
  private cursor: PlayCursor | null = null;
  /** Item L5u: where the cursor is drawn, in CSS pixels inside the pages, and its size as last written: it moves by a
   *  transform (the compositor's, without laying the page out or painting it again, up to 60 times a second while
   *  playing), and following it reads these numbers instead of the element's offsets (which would lay it out). */
  private cursorBox = { left: 0, top: 0, width: '', height: '' };
  /** When the user last scrolled by hand: the view does not follow the cursor right after. */
  private userScrolled = 0;
  /** Item L10i8: when the wheel or a finger last moved the view, and whether a scroll bar is held */
  private userIntent = 0;
  private intentHeld = false;
  /** Item L10i8: told when the user scrolls the view (AbstractNotationPaintView::moveCanvas hides the element popups) */
  onUserScroll: (() => void) | null = null;
  /** The view follows the cursor (MuseScore's "Pan score automatically"). */
  follow = true;
  /** The loop's two markers, shown while the loop is on. */
  private readonly loopEls = (['in', 'out'] as const).map((side) => {
    const el = document.createElement('div');
    el.className = `loop-mark ${side}`;
    el.hidden = true;
    return el;
  });
  private loop: (LoopMarker | null)[] = [null, null];
  /** The selection (item L5j): the pages with selected elements, drawn again over each page in their selection colors
   *  (null for a page that turned out to have none), and the range's outline, laid over the pages. */
  private selection: SelectionState | null = null;
  private input: SelectionState['input'] = null;
  /** Item L10m6: each with the part of the page it was asked for (as the page's draw commands, `regions`), none for
   *  the whole page; one being asked for is in `overlayLoading`, and only its answer is kept. */
  private readonly overlays = new Map<number, { page: DrawPage | null; region?: Region }>();
  private readonly overlayLoading = new Map<number, { region?: Region }>();
  private selectionGeneration = 0;
  private rangeEls: HTMLElement[] = [];
  /** The note input cursor (item L3f2: NoteInputCursor::paint), laid over the page it is on. */
  private readonly inputEl = Object.assign(document.createElement('div'), { className: 'input-cursor', hidden: true });
  /** The lasso (item L5j2), laid over the pages, in the units of the page where it started (item L5j3). */
  private readonly lassoEl = Object.assign(document.createElement('div'), { className: 'sel-lasso', hidden: true });
  private lasso: { page: number; x1: number; y1: number; x2: number; y2: number } | null = null;
  /** The note input's shadow note (item L9h: NotationInteraction::paint's ShadowNote), drawn on a canvas of its own
   *  over the page it is on, so the mouse moving draws only it. */
  private readonly shadowEl = Object.assign(document.createElement('canvas'), { className: 'shadow-note', hidden: true });
  private shadow: ShadowNote | null = null;
  /** The note input's preview by duration (item L9r8: NotationInteraction::drawInputPreview), the input's notes at the
   *  cursor, drawn by the engine as the shadow note is, on a canvas of its own. */
  private readonly previewEl = Object.assign(document.createElement('canvas'), { className: 'shadow-note input-preview', hidden: true });
  private preview: ShadowNote | null = null;
  /** The ruler of the note input by duration (item L9r14: NotationRuler::paint), drawn by the engine on a canvas of its
   *  own; while it is wanted (`rulerMode`), the note input cursor is not shown, as AbstractNotationPaintView::paint
   *  draws one or the other. */
  private readonly rulerEl = Object.assign(document.createElement('canvas'), { className: 'shadow-note input-ruler', hidden: true });
  private ruler: ShadowNote | null = null;
  private rulerWanted = false;
  /** Item L10g4: what a palette's cell dragged over the score shows (NotationInteraction::drawDrop, the drop target in
   *  the highlight color and drawAnchorLines), drawn by the engine on a canvas of its own. */
  private readonly dropEl = Object.assign(document.createElement('canvas'), { className: 'shadow-note drop-target', hidden: true });
  private drop: ShadowNote | null = null;
  /** Item L9r12: the grips of the element edited (NotationInteraction::drawGripPoints and drawAnchorLines), drawn over
   *  its page in screen pixels, as the desktop draws them at any zoom. */
  private readonly gripsEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private grips: GripsState | null = null;
  /** A grip being dragged: its index and where it is now, in page units (the engine moves it when the drag ends). */
  private gripDrag: { index: number; x: number; y: number } | null = null;
  /** Item L10c: the text edited (EditModeRenderer::drawTextBase: its frame, the selection and the cursor), drawn over its
   *  page as the grips are; and the box the keyboard types in (textEdit.ts), laid at the cursor so that an input
   *  method's window and a phone's keyboard come up there. */
  private readonly textEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private text: TextEditState | null = null;
  readonly textInput = Object.assign(document.createElement('textarea'), { className: 'text-edit-input' });
  /** Item L10m4: the panel of the horizontal continuous view (ContinuousPanel), drawn by the engine on a canvas that
   *  sticks to the view's left edge (`position: sticky`, so scrolling moves it with no frame late) inside a box laid
   *  over the page, as the desktop paints it over the score: the names, clef, key and time signature of the measure
   *  there. Asked again only when the view's left edge leaves the range where the engine said it stays the same. */
  private readonly panelBox = Object.assign(document.createElement('div'), { className: 'continuous-panel' });
  private readonly panelEl = Object.assign(document.createElement('canvas'), { className: 'continuous-panel-canvas' });
  private panel: (ContinuousPanel & { none?: undefined }) | null = null;
  /** The engine's width of the panel (ContinuousPanel::m_width), kept while it is hidden too, in page units. */
  private panelWidth = 0;
  private panelKeep: [number, number] | null = null;
  private panelAsked: number | null = null;
  private panelGeneration = 0;
  /** Item L10m4: whether the notation shown is in the horizontal continuous view, and how its panel is asked for. */
  panelWanted: () => boolean = () => false;
  panelLoad: ((x: number, width: number) => Promise<ContinuousPanel | null>) | null = null;

  private readonly scroller: HTMLElement;
  private readonly load: (index: number, region?: Region) => Promise<DrawPage>;
  private readonly onDrawn: (index: number, canvas: HTMLCanvasElement | null) => void;

  private readonly label: (index: number, count: number) => string;
  private readonly loadSelection: (index: number, region?: Region) => Promise<DrawPage | null>;

  /** `onDrawn` is given the page's canvas when it was drawn whole, null when a piece of it was. `loadSelection` gives
   *  a page's selected elements drawn in their selection colors (item L5j), and `load` a page's draw commands, or
   *  with a region (items L10m5 and L10m6) those of its elements there. */
  constructor(
    scroller: HTMLElement,
    load: (index: number, region?: Region) => Promise<DrawPage>,
    onDrawn: (index: number, canvas: HTMLCanvasElement | null) => void = () => {},
    label: (index: number, count: number) => string = (index, count) => `Page ${index + 1} of ${count}`,
    loadSelection: (index: number, region?: Region) => Promise<DrawPage | null> = () => Promise.resolve(null),
  ) {
    watchPaper(this);
    this.scroller = scroller;
    this.loadSelection = loadSelection;
    this.label = label;
    this.load = load;
    this.onDrawn = onDrawn;
    this.pages = document.createElement('div');
    this.pages.className = 'pages';
    scroller.append(this.pages);
    this.cursorEl.className = 'play-cursor';
    this.cursorEl.hidden = true;
    this.panelBox.hidden = true;
    this.panelBox.setAttribute('aria-hidden', 'true');
    this.panelBox.append(this.panelEl);
    for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const) {
      scroller.addEventListener(type, () => (this.userScrolled = performance.now()), { passive: true });
    }
    // Item L10i8: a scroll the user makes (the wheel, a finger, the scroll bars), and not the view following the
    // selection or the playback, is told to onUserScroll
    scroller.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey) this.userIntent = performance.now();
      },
      { passive: true },
    );
    scroller.addEventListener('touchmove', () => (this.userIntent = performance.now()), { passive: true });
    scroller.addEventListener('pointerdown', (event) => {
      if (event.target === scroller) this.intentHeld = true;
    });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, () => (this.intentHeld = false));
    const moved = () => {
      if (this.byPieces || this.panelWanted()) this.schedule();
      if (this.intentHeld || performance.now() - this.userIntent < 400) this.onUserScroll?.();
    };
    scroller.addEventListener('scroll', moved, { passive: true });
    addEventListener('resize', moved);
    // Item L23z: the stylesheet centers the pages, so they also move with no zoom when the view changes size (the window,
    // a phone turned, a panel opened): what lies over them goes with them, before the frame is painted
    const sizes = new ResizeObserver(() => this.followPages());
    sizes.observe(scroller);
    sizes.observe(this.pages);
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => this.redrawAll(), { once: true });
  }

  get zoom(): number {
    return this.zoomValue;
  }

  get pageCount(): number {
    return this.slots.length;
  }

  /** Item L10n: the pages' sizes, in the units of their draw commands. */
  get sizes(): PageSize[] {
    return this.slots.map((slot) => slot.size);
  }

  /** Item L26g: told when the note input's cursor is placed, or taken away. */
  onInput: (() => void) | null = null;

  /** Item L26g: the note input's cursor in the scroller's content, in CSS pixels: the element it is in, its box, and its `place` in the
   *  score, the same at every zoom; null while there is none. */
  get inputBox(): { place: string; layer: HTMLElement; left: number; top: number; width: number; height: number } | null {
    if (!this.input || this.inputEl.hidden) return null;
    const { style } = this.inputEl;
    const [left, top, width, height] = [style.left, style.top, style.width, style.height].map(parseFloat);
    return { place: this.input.slice(0, 6).join(' '), layer: this.pages, left, top, width, height };
  }

  /** Item L10n: the scroller the pages scroll in. */
  get scrollBox(): HTMLElement {
    return this.scroller;
  }

  /** Item L10n: each page's box in the scroller's content (its scrolled corner), in CSS pixels. */
  pageBoxes(): PageBox[] {
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    const x = this.pages.offsetLeft;
    const y = this.pages.offsetTop;
    return this.slots.map((slot) => ({
      left: x + slot.canvas.offsetLeft,
      top: y + slot.canvas.offsetTop,
      width: slot.size.width * css,
      height: slot.size.height * css,
    }));
  }

  private readonly watchers = new Set<(change: PagesChange) => void>();
  /** Item L10n: `watcher` is told each change of the pages (the Navigator follows them); the function returned stops it. */
  watch(watcher: (change: PagesChange) => void): () => void {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  }
  private tellWatchers(change: PagesChange): void {
    for (const watcher of this.watchers) watcher(change);
  }

  drawStats(): DrawStats {
    let pixels = 0;
    for (const slot of this.slots) pixels += slot.canvas.width * slot.canvas.height + (slot.piece ? slot.piece.width * slot.piece.height : 0);
    return { ...this.stats, pixels };
  }

  /** Shows a new score, with the size of each page; its pages are asked from `load` as they come into view. */
  show(sizes: PageSize[], zoom = this.zoomValue): void {
    this.clear();
    this.zoomValue = zoom;
    const generation = this.generation;
    this.observer = new IntersectionObserver(
      (entries) => {
        if (generation !== this.generation) return;
        for (const entry of entries) {
          const slot = this.slots[Number((entry.target as HTMLElement).dataset.index)];
          if (slot) slot.near = entry.isIntersecting;
        }
        this.schedule();
      },
      // Half a screen on every side (pages lie in a row on wide screens, in a column on narrow ones): the
      // neighbours are ready before they scroll in, and the pages far away hold no pixels.
      { root: this.scroller, rootMargin: '50% 50%' },
    );
    sizes.forEach((size, index) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'page';
      canvas.dataset.index = String(index);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', this.label(index, sizes.length));
      canvas.width = 0;
      canvas.height = 0;
      this.pages.append(canvas);
      this.slots.push({ index, size, canvas, piece: null, pieceRect: null, near: false, drawnScale: 0, loading: false });
      this.observer!.observe(canvas);
    });
    this.layout();
    this.tellWatchers({ kind: 'show' });
  }

  clear(): void {
    this.generation += 1;
    this.observer?.disconnect();
    this.observer = null;
    this.slots = [];
    this.kept.clear();
    this.regions.clear();
    this.inFlight = 0;
    this.byPieces = false;
    this.pages.replaceChildren();
    this.cursor = null;
    this.cursorEl.hidden = true;
    this.loop = [null, null];
    for (const el of this.loopEls) el.hidden = true;
    this.selection = null;
    this.overlays.clear();
    this.overlayLoading.clear();
    this.selectionGeneration += 1;
    for (const el of this.rangeEls) el.remove();
    this.rangeEls = [];
    this.input = null;
    this.inputEl.hidden = true;
    this.lasso = null;
    this.lassoEl.hidden = true;
    this.preview = null;
    this.ruler = null;
    this.shadow = null;
    this.drop = null;
    this.placeShadow();
    this.grips = null;
    this.gripDrag = null;
    this.placeGrips();
    this.text = null;
    this.placeText();
    // (ContinuousPanel::setNotation: its width starts again)
    this.resetPanel();
    this.tellWatchers({ kind: 'clear' });
  }

  /** Item L10c: shows the text edited, or hides it with null. */
  setTextEdit(text: TextEditState | null): void {
    this.text = text;
    this.placeText();
  }

  get textShown(): TextEditState | null {
    return this.text;
  }

  /** Item L10c: whether a point of the screen is on the text edited (its rectangle, grown by `grow` CSS pixels for a
   *  finger). */
  onText(clientX: number, clientY: number, grow = 0): boolean {
    const text = this.text;
    const slot = text ? this.slots[text.page] : undefined;
    if (!text || !slot) return false;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const r = slot.canvas.getBoundingClientRect();
    const [x, y, w, h] = text.box;
    return (
      clientX >= r.left + x * scale - grow &&
      clientX <= r.left + (x + w) * scale + grow &&
      clientY >= r.top + y * scale - grow &&
      clientY <= r.top + (y + h) * scale + grow
    );
  }

  /** The text edited as EditModeRenderer::drawTextBase draws it: the selection's rectangles filled in the selection's
   *  color (HardLight), the cursor filled in the text's color, and the frame a spatium around it, 2 pixels wide in the
   *  frame's color. The typing box goes to the cursor (or to the selection's end). */
  private placeText(): void {
    const text = this.text;
    const slot = text ? this.slots[text.page] : undefined;
    const svg = this.textEl;
    const input = this.textInput;
    if (input.parentElement !== this.pages) this.pages.append(input);
    if (!text || !slot) {
      svg.style.display = 'none';
      svg.replaceChildren();
      input.hidden = true;
      return;
    }
    if (svg.parentElement !== this.pages) {
      svg.setAttribute('class', 'edit-text');
      svg.setAttribute('aria-hidden', 'true');
      this.pages.append(svg);
    }
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const width = slot.size.width * scale;
    const height = slot.size.height * scale;
    svg.style.left = `${slot.canvas.offsetLeft}px`;
    svg.style.top = `${slot.canvas.offsetTop}px`;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const ns = 'http://www.w3.org/2000/svg';
    const rect = ([x, y, w, h]: number[], attrs: Record<string, string>): SVGElement => {
      const el = document.createElementNS(ns, 'rect');
      el.setAttribute('x', (x * scale).toFixed(2));
      el.setAttribute('y', (y * scale).toFixed(2));
      el.setAttribute('width', Math.max(w * scale, 1).toFixed(2));
      el.setAttribute('height', (h * scale).toFixed(2));
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      return el;
    };
    const children = text.selection.map((r) => rect(r, { class: 'text-selection', fill: text.selectionColor }));
    if (text.cursor) children.push(rect(text.cursor, { class: 'text-cursor', fill: text.color }));
    children.push(rect(text.frame, { class: 'text-frame', stroke: text.frameColor }));
    svg.replaceChildren(...children);
    svg.style.display = '';
    const at = text.cursor ?? text.selection[text.selection.length - 1] ?? text.box;
    input.hidden = false;
    input.style.left = `${slot.canvas.offsetLeft + (at[0] + (text.cursor ? 0 : at[2])) * scale}px`;
    input.style.top = `${slot.canvas.offsetTop + at[1] * scale}px`;
    input.style.height = `${Math.max(at[3] * scale, 16)}px`;
  }

  /** Item L9r12: shows the grips of the element edited, or hides them with null. */
  setGrips(grips: GripsState | null): void {
    this.grips = grips;
    this.gripDrag = null;
    this.placeGrips();
  }

  get gripsShown(): GripsState | null {
    return this.grips;
  }

  /** Item L9r12: the grip under a point of the screen (NotationInteraction::isHitGrip: the grip's square grown by half
   *  its size on each side, `grow` times larger for a finger), or -1. */
  gripAt(clientX: number, clientY: number, grow = 1): number {
    const grips = this.grips;
    const slot = grips ? this.slots[grips.page] : undefined;
    if (!grips || !slot) return -1;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const r = slot.canvas.getBoundingClientRect();
    const half = GRIP_SIZE * grow;
    for (let i = 0; i < grips.points.length; i++) {
      const [x, y] = grips.points[i];
      if (Math.abs(clientX - (r.left + x * scale)) <= half && Math.abs(clientY - (r.top + y * scale)) <= half) return i;
    }
    return -1;
  }

  /** Item L9r12: a grip dragged to a point (page units of the grips' page) is drawn there until the engine answers;
   *  null puts it back. */
  setGripDrag(drag: { index: number; x: number; y: number } | null): void {
    this.gripDrag = drag;
    this.placeGrips();
  }

  /** The grips as EditModeRenderer draws them: squares of 8 screen pixels with the score's black pen, the current one
   *  filled in scoreGreyColor; for a slur or a tie, the line through its grips in scoreGreyColor first; and the anchor
   *  lines, dotted 2 pixels wide in formattingColor, with a dot of 4 pixels at each end. */
  private placeGrips(): void {
    const grips = this.grips;
    const slot = grips ? this.slots[grips.page] : undefined;
    const svg = this.gripsEl;
    if (!grips || !slot || !grips.points.length) {
      svg.style.display = 'none';
      svg.replaceChildren();
      return;
    }
    if (svg.parentElement !== this.pages) {
      svg.setAttribute('class', 'edit-grips');
      svg.setAttribute('aria-hidden', 'true');
      this.pages.append(svg);
    }
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const width = slot.size.width * scale;
    const height = slot.size.height * scale;
    svg.style.left = `${slot.canvas.offsetLeft}px`;
    svg.style.top = `${slot.canvas.offsetTop}px`;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const points = grips.points.map(([x, y], i): [number, number] =>
      this.gripDrag?.index === i ? [this.gripDrag.x * scale, this.gripDrag.y * scale] : [x * scale, y * scale],
    );
    const ns = 'http://www.w3.org/2000/svg';
    const make = (name: string, attrs: Record<string, string | number>): SVGElement => {
      const el = document.createElementNS(ns, name);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
      return el;
    };
    const children: SVGElement[] = [];
    for (const [x1, y1, x2, y2] of grips.lines) {
      const [a, b, c, d] = [x1 * scale, y1 * scale, x2 * scale, y2 * scale];
      children.push(make('line', { x1: a, y1: b, x2: c, y2: d, class: 'anchor-line' }));
      children.push(make('circle', { cx: a, cy: b, r: 4, class: 'anchor-dot' }));
      children.push(make('circle', { cx: c, cy: d, r: 4, class: 'anchor-dot' }));
    }
    if (grips.slur && points.length >= 6) {
      // START, BEZIER1, SHOULDER, BEZIER2, END, DRAG and back to START
      const order = [0, 2, 3, 4, 1, 5, 0];
      children.push(make('polyline', { points: order.map((i) => points[i].map((v) => v.toFixed(2)).join(',')).join(' '), class: 'grip-line' }));
    }
    points.forEach(([x, y], i) => {
      // Half a pixel off, so the 1-pixel pen lies on whole pixels
      const left = Math.round(x - GRIP_SIZE / 2) + 0.5;
      const top = Math.round(y - GRIP_SIZE / 2) + 0.5;
      children.push(make('rect', { x: left, y: top, width: GRIP_SIZE, height: GRIP_SIZE, class: i === grips.cur ? 'grip current' : 'grip' }));
    });
    svg.replaceChildren(...children);
    svg.style.display = '';
  }

  /** Shows the note input's shadow note (item L9h), or hides it with null. */
  setShadow(shadow: ShadowNote | null): void {
    this.shadow = shadow;
    this.placeOverlay(this.shadowEl, () => this.shadow);
  }

  get shadowShown(): boolean {
    return !this.shadowEl.hidden;
  }

  /** Item L9r22: a rectangle of page `index`, in its units, in CSS pixels of the pages' box (where the shadow note is
   *  laid), or null when the page is not there. */
  pageBox(index: number, [x, y, w, h]: [number, number, number, number]): { left: number; top: number; width: number; height: number } | null {
    const slot = this.slots[index];
    if (!slot) return null;
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    return { left: slot.canvas.offsetLeft + x * css, top: slot.canvas.offsetTop + y * css, width: w * css, height: h * css };
  }

  /** Item L23o: an element over the pages, whose content is placed by pageBox; it stays until the view shows other pages. */
  layOver(el: HTMLElement): void {
    if (el.parentElement !== this.pages) this.pages.append(el);
  }

  /** Item L9k2: the point of the window at (x, y) of page `index`, in the units of its draw commands (pointAt's
   *  inverse), null when the page has no place. */
  clientPoint(index: number, x: number, y: number): { x: number; y: number } | null {
    const slot = this.slots[index];
    if (!slot) return null;
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    const box = slot.canvas.getBoundingClientRect();
    return { x: box.left + x * css, y: box.top + y * css };
  }

  /** Shows the note input's preview by duration (item L9r8: NotationInteraction::drawInputPreview), or hides it with
   *  null. */
  setPreview(preview: ShadowNote | null): void {
    this.preview = preview;
    this.placeOverlay(this.previewEl, () => this.preview);
  }

  get previewShown(): boolean {
    return !this.previewEl.hidden;
  }

  /** Item L9r14: whether the note input by duration shows its ruler above the staff instead of the note input cursor
   *  (Preferences > Note input > "Input by duration cursor": "Above staff"). */
  set rulerMode(on: boolean) {
    if (on === this.rulerWanted) return;
    this.rulerWanted = on;
    if (!on) this.setRuler(null);
    this.placeInput();
  }

  get rulerMode(): boolean {
    return this.rulerWanted;
  }

  /** Shows the ruler of the note input by duration (item L9r14), or hides it with null. */
  setRuler(ruler: ShadowNote | null): void {
    this.ruler = ruler;
    this.placeOverlay(this.rulerEl, () => this.ruler);
  }

  get rulerShown(): boolean {
    return !this.rulerEl.hidden;
  }

  /** Item L10g4: shows what a palette's cell dragged over the score would do there, or hides it with null. */
  setDrop(drop: ShadowNote | null): void {
    this.drop = drop;
    this.placeOverlay(this.dropEl, () => this.drop);
  }

  /** Item L10g8: a drawing of the engine as setDrop's (the element dragged out of the score) on a canvas of its own, at
   *  the zoom `zoom`, its size in its style; drawn again once the texts' masks are made. */
  picture(shadow: ShadowNote, zoom = 1): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    const scale = CSS_PX_PER_UNIT * zoom * devicePixelRatio;
    const [x, y, w, h] = shadow.rect;
    const left = Math.floor(x * scale);
    const top = Math.floor(y * scale);
    canvas.width = Math.max(1, Math.ceil((x + w) * scale) - left);
    canvas.height = Math.max(1, Math.ceil((y + h) * scale) - top);
    canvas.style.width = `${canvas.width / devicePixelRatio}px`;
    canvas.style.height = `${canvas.height / devicePixelRatio}px`;
    const draw = (): boolean => {
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return drawPage(ctx, shadow.page, scale, left, top, scale, false, MASK_BUDGET_MS);
    };
    if (!draw()) void makeTextMasks().then(draw);
    return canvas;
  }

  /** Item L26b: something just written by voice in fresh ink over the page, which dries to what is under it. */
  inkFresh(shadow: ShadowNote): void {
    const place = this.pageBox(shadow.index, shadow.rect);
    if (!place) return;
    const canvas = this.picture(shadow, this.zoomValue);
    canvas.className = 'speech-ink';
    // (the picture begins on a whole pixel of the page, as the page's own drawing)
    const whole = (at: number, from: number): number => at - from * CSS_PX_PER_UNIT * this.zoomValue + Math.floor(from * CSS_PX_PER_UNIT * this.zoomValue * devicePixelRatio) / devicePixelRatio;
    canvas.style.left = `${whole(place.left, shadow.rect[0])}px`;
    canvas.style.top = `${whole(place.top, shadow.rect[1])}px`;
    this.pages.append(canvas);
    const dry = canvas.animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: 2200, easing: 'linear' });
    const gone = (): void => canvas.remove();
    dry.finished.then(gone, gone);
  }

  /** The shadow note, the preview and the ruler at the zoom and the pages' places now. */
  private placeShadow(): void {
    this.placeOverlay(this.shadowEl, () => this.shadow);
    this.placeOverlay(this.previewEl, () => this.preview);
    this.placeOverlay(this.rulerEl, () => this.ruler);
    this.placeOverlay(this.dropEl, () => this.drop);
  }

  /** TDraw's ShadowNote, as the engine drew it, at the pixels of the page under it (`now` gives the one to show, which
   *  may change while the text masks are made). */
  private placeOverlay(canvas: HTMLCanvasElement, now: () => ShadowNote | null): void {
    const shadow = now();
    const slot = shadow ? this.slots[shadow.index] : undefined;
    if (!shadow || !slot) {
      canvas.hidden = true;
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    if (canvas.parentElement !== this.pages) this.pages.append(canvas);
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    const scale = css * devicePixelRatio;
    const [x, y, w, h] = shadow.rect;
    // Whole pixels of the page's canvas, so the shadow note lies on the page's pixel grid
    const left = Math.floor(x * scale);
    const top = Math.floor(y * scale);
    canvas.width = Math.max(1, Math.ceil((x + w) * scale) - left);
    canvas.height = Math.max(1, Math.ceil((y + h) * scale) - top);
    const style = canvas.style;
    style.left = `${slot.canvas.offsetLeft + left / devicePixelRatio}px`;
    style.top = `${slot.canvas.offsetTop + top / devicePixelRatio}px`;
    style.width = `${canvas.width / devicePixelRatio}px`;
    style.height = `${canvas.height / devicePixelRatio}px`;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!drawPage(ctx, shadow.page, scale, left, top, scale, false, MASK_BUDGET_MS)) {
      void makeTextMasks().then(() => {
        if (now() === shadow) this.placeOverlay(canvas, now);
      });
    }
    canvas.hidden = false;
  }

  /** The selection changed (item L5j): the pages it was or is on are drawn again with it, and the range's outline moves. */
  setSelection(selection: SelectionState | null): void {
    const before = new Set(this.selection?.pages ?? []);
    this.selection = selection && !selection.none ? selection : null;
    this.selectionGeneration += 1;
    this.input = selection?.input ?? null;
    this.placeInput();
    for (const index of [...before, ...(this.selection?.pages ?? [])]) {
      this.overlays.delete(index);
      this.overlayLoading.delete(index);
      const slot = this.slots[index];
      if (slot?.drawnScale) slot.drawnScale = 0;
    }
    this.placeRange();
    this.schedule();
  }

  /** The page under a point of the screen, and the point in the page's units (those of its draw commands), or null
   *  between the pages. */
  pointAt(clientX: number, clientY: number): { page: number; x: number; y: number } | null {
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    for (const slot of this.slots) {
      const r = slot.canvas.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
      return { page: slot.index, x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
    }
    return null;
  }

  /** Item L10g4: the point under a point of the screen, in the units of the page under it or, between the pages, of the
   *  nearest one (NotationInteraction::point2page with useNearestPage, as a drop takes it); null outside the scroller's
   *  view. */
  pointNear(clientX: number, clientY: number): { page: number; x: number; y: number } | null {
    const view = this.scroller.getBoundingClientRect();
    if (clientX < view.left || clientX > view.right || clientY < view.top || clientY > view.bottom || !this.slots.length) return null;
    // (over the score itself, not over a panel or a window above it)
    const under = document.elementFromPoint(clientX, clientY);
    if (!under || !this.scroller.contains(under)) return null;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    let best: { page: number; x: number; y: number } | null = null;
    let distance = Infinity;
    for (const slot of this.slots) {
      const r = slot.canvas.getBoundingClientRect();
      const dx = Math.max(r.left - clientX, 0, clientX - r.right);
      const dy = Math.max(r.top - clientY, 0, clientY - r.bottom);
      const d = Math.hypot(dx, dy);
      if (d < distance) {
        distance = d;
        best = { page: slot.index, x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
      }
    }
    return best;
  }

  /** Item L10i: the point of the screen of a point of page `page` (in its units), or null when the page is not laid out. */
  clientOf(page: number, x: number, y: number): { x: number; y: number } | null {
    const slot = this.slots[page];
    if (!slot) return null;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const r = slot.canvas.getBoundingClientRect();
    return { x: r.left + x * scale, y: r.top + y * scale };
  }

  /** The size of a pixel of the screen in the pages' units at the zoom now */
  get pixelUnits(): number {
    return 1 / (CSS_PX_PER_UNIT * this.zoomValue);
  }

  /** A point of the screen in page `page`'s units, also past the page's edges (item L5j3: the lasso goes from one page
   *  to another), kept inside the pages' area. */
  pointOnPage(page: number, clientX: number, clientY: number): { x: number; y: number } {
    const slot = this.slots[page];
    if (!slot) return { x: 0, y: 0 };
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const r = slot.canvas.getBoundingClientRect();
    const area = this.pages.getBoundingClientRect();
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    return { x: (clamp(clientX, area.left, area.right) - r.left) / scale, y: (clamp(clientY, area.top, area.bottom) - r.top) / scale };
  }

  /** The lasso (in the units of page `lasso.page`) on each page it covers, in each page's units, in the page order.
   *  Score::lassoSelect takes one rectangle of the canvas to each page it covers (item L5j3); the pages are laid out
   *  here, so this view is the canvas. */
  lassoRects(lasso: LassoRect): LassoRect[] {
    const from = this.slots[lasso.page];
    if (!from) return [];
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const f = from.canvas.getBoundingClientRect();
    const left = f.left + Math.min(lasso.x1, lasso.x2) * scale;
    const right = f.left + Math.max(lasso.x1, lasso.x2) * scale;
    const top = f.top + Math.min(lasso.y1, lasso.y2) * scale;
    const bottom = f.top + Math.max(lasso.y1, lasso.y2) * scale;
    const rects: LassoRect[] = [];
    for (const slot of this.slots) {
      const r = slot.canvas.getBoundingClientRect();
      if (r.right < left || r.left > right || r.bottom < top || r.top > bottom) continue;
      const dx = (f.left - r.left) / scale;
      const dy = (f.top - r.top) / scale;
      rects.push({ page: slot.index, x1: lasso.x1 + dx, y1: lasso.y1 + dy, x2: lasso.x2 + dx, y2: lasso.y2 + dy });
    }
    return rects;
  }

  /** Where the note input starts without a selection (item L3f4), as NotationNoteInput::resolveNoteInputStartPosition
   *  takes the view (m_getViewRectFunc): the page at the first of its five points of the view that is on one (the
   *  middle of the view's top left quarter, the top left, bottom left, top right and bottom right corners; Score::
   *  searchPage), and the part of the view on that page, in the page's units: "<page> <x> <y> <w> <h>", or "" when no
   *  point is on a page. The view is the scroller's area without its scroll bars; the pages are laid out here, so this
   *  view is the desktop's canvas. */
  noteInputView(): string {
    const s = this.scroller;
    const box = s.getBoundingClientRect();
    const left = box.left + s.clientLeft;
    const top = box.top + s.clientTop;
    const right = left + s.clientWidth;
    const bottom = top + s.clientHeight;
    if (right <= left || bottom <= top) return '';
    const points: [number, number][] = [
      [left + (right - left) * 0.25, top + (bottom - top) * 0.25],
      [left, top],
      [left, bottom],
      [right, top],
      [right, bottom],
    ];
    for (const [x, y] of points) {
      for (const slot of this.slots) {
        const r = slot.canvas.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        const scale = CSS_PX_PER_UNIT * this.zoomValue;
        const x1 = Math.max(left, r.left);
        const y1 = Math.max(top, r.top);
        const x2 = Math.min(right, r.right);
        const y2 = Math.min(bottom, r.bottom);
        return [slot.index, (x1 - r.left) / scale, (y1 - r.top) / scale, (x2 - x1) / scale, (y2 - y1) / scale].join(' ');
      }
    }
    return '';
  }

  /** The lasso of Shift and a drag (item L5j2, TDraw::draw(Lasso)): a rectangle 2 screen pixels wide in the
   *  selection color, with the lasso color's fill (transparent); null hides it. In the units of page `lasso.page`,
   *  where it started; it reaches over the other pages (item L5j3). */
  setLasso(lasso: { page: number; x1: number; y1: number; x2: number; y2: number } | null): void {
    this.lasso = lasso;
    this.placeLasso();
  }

  private placeLasso(): void {
    const lasso = this.lasso;
    const slot = lasso ? this.slots[lasso.page] : undefined;
    if (!lasso || !slot) {
      this.lassoEl.hidden = true;
      return;
    }
    if (this.lassoEl.parentElement !== this.pages) this.pages.append(this.lassoEl);
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const style = this.lassoEl.style;
    style.left = `${slot.canvas.offsetLeft + Math.min(lasso.x1, lasso.x2) * scale}px`;
    style.top = `${slot.canvas.offsetTop + Math.min(lasso.y1, lasso.y2) * scale}px`;
    style.width = `${Math.abs(lasso.x2 - lasso.x1) * scale}px`;
    style.height = `${Math.abs(lasso.y2 - lasso.y1) * scale}px`;
    this.lassoEl.hidden = false;
  }

  /** NotationInteraction::showItem (item L5j2): scrolls as little as it takes to show the rectangle (page units),
   *  its top left corner first when it does not fit. */
  showRect(page: number, x: number, y: number, w: number, h: number): void {
    const slot = this.slots[page];
    if (!slot) return;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const s = this.scroller;
    const left = slot.canvas.offsetLeft + x * scale;
    const top = slot.canvas.offsetTop + y * scale;
    const right = left + w * scale;
    const bottom = top + h * scale;
    // Item L10m4: in the horizontal continuous view, not under the panel at the left (adjustCanvasPosition's
    // continuousPanelWidth)
    const panel = this.panelShownWidth();
    if (right > s.scrollLeft + s.clientWidth) s.scrollLeft = right - s.clientWidth;
    if (left < s.scrollLeft + panel) s.scrollLeft = left - panel;
    if (bottom > s.scrollTop + s.clientHeight) s.scrollTop = bottom - s.clientHeight;
    if (top < s.scrollTop) s.scrollTop = top;
  }

  // Item L10i6: the view's keys (NotationViewInputController), in the page view. The desktop's notationScreenPadding is
  // the pages' own margin here (24 CSS pixels, style.css), and its scrollStep 80% of the view.

  /** moveScreen (PgDown with -1, PgUp with 1): 80% of the view down or up; at the bottom, 80% of its width to the right
   *  and back to the top (at the top, to the left and to the bottom), when the pages go on that way. */
  moveScreen(direction: 1 | -1, horizontal = false): void {
    const s = this.scroller;
    // Item L10m2: in the horizontal continuous view, 80% of the view's width to the left or right
    if (horizontal) {
      s.scrollLeft -= direction * s.clientWidth * SCROLL_STEP;
      return;
    }
    const maxTop = s.scrollHeight - s.clientHeight;
    const maxLeft = s.scrollWidth - s.clientWidth;
    const dx = s.clientWidth * SCROLL_STEP;
    if (direction > 0 && s.scrollTop <= 0) {
      if (s.scrollLeft > 0) s.scrollTo(s.scrollLeft - dx, maxTop);
    } else if (direction < 0 && s.scrollTop >= maxTop - 1) {
      if (s.scrollLeft < maxLeft - 1) s.scrollTo(s.scrollLeft + dx, 0);
    } else {
      s.scrollTop -= direction * s.clientHeight * SCROLL_STEP;
    }
  }

  /** movePage (Ctrl+PgDown with -1, Ctrl+PgUp with 1): the last page's width and the gap to the right or left, or its
   *  height down or up when the pages lie in a column (the canvas orientation). */
  movePage(direction: 1 | -1): void {
    const last = this.slots[this.slots.length - 1];
    if (!last) return;
    const s = this.scroller;
    const box = last.canvas.getBoundingClientRect();
    if (getComputedStyle(this.pages).flexDirection === 'column') s.scrollTop -= direction * (box.height + PAGE_GAP);
    else s.scrollLeft -= direction * (box.width + PAGE_GAP);
  }

  /** startOfScore (Home): the top left corner of the first page, with its margin. */
  toStart(): void {
    this.scroller.scrollTo(0, 0);
  }

  /** endOfScore (End): the last measure's rectangle (page units) at the view's right edge with the margin, and its bottom
   *  with 5 spaces (`space`, page units) at the view's bottom, or the start of the pages when it fits. */
  toEnd(page: number, x: number, y: number, w: number, h: number, space: number): void {
    const slot = this.slots[page];
    if (!slot) return;
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const s = this.scroller;
    const right = slot.canvas.offsetLeft + (x + w) * scale;
    const bottom = slot.canvas.offsetTop + (y + h + space) * scale;
    s.scrollTo(Math.max(0, right + PAGE_GAP - s.clientWidth), Math.max(0, bottom - s.clientHeight));
  }

  /** NotationInteraction::drawSelectionRange: a rounded outline in the selection color, 3 screen pixels or 0.2 spatium
   *  wide, over a fill of the same color at alpha 10. */
  private placeRange(): void {
    const rects = this.selection?.rects ?? [];
    while (this.rangeEls.length > rects.length) this.rangeEls.pop()!.remove();
    while (this.rangeEls.length < rects.length) {
      const el = document.createElement('div');
      el.className = 'sel-range';
      this.rangeEls.push(el);
    }
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const pen = Math.max(3, (this.selection?.pen ?? 0) * scale);
    rects.forEach(([page, x, y, w, h], i) => {
      const el = this.rangeEls[i];
      const slot = this.slots[page];
      if (!slot) {
        el.hidden = true;
        return;
      }
      if (el.parentElement !== this.pages) this.pages.append(el);
      const style = el.style;
      // The outline is centered on the rectangle's edge, as a stroked path is.
      style.left = `${slot.canvas.offsetLeft + x * scale - pen / 2}px`;
      style.top = `${slot.canvas.offsetTop + y * scale - pen / 2}px`;
      style.width = `${w * scale + pen}px`;
      style.height = `${h * scale + pen}px`;
      style.borderWidth = `${pen}px`;
      // addRoundedRect(rect, 4, 4): 4 of the score's units (1/1200 inch)
      style.borderRadius = `${(4 * 360) / 1200 * scale + pen / 2}px`;
      el.hidden = false;
    });
  }

  /** NoteInputCursor::paint (item L3f2): the cursor's rectangle filled in the selection color of the input's voice at
   *  the cursor's opacity (50 of 255), with a line of that color on its left (the color is style.css's, by voice). */
  private placeInput(): void {
    const input = this.input;
    const slot = input ? this.slots[input[0]] : undefined;
    // (item L9r14: the ruler is drawn instead of the cursor)
    if (!input || !slot || this.rulerWanted) {
      this.inputEl.hidden = true;
      this.onInput?.();
      return;
    }
    const [, x, y, w, h, voice, line] = input;
    if (this.inputEl.parentElement !== this.pages) this.pages.append(this.inputEl);
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const style = this.inputEl.style;
    style.left = `${slot.canvas.offsetLeft + x * scale}px`;
    style.top = `${slot.canvas.offsetTop + y * scale}px`;
    style.width = `${w * scale}px`;
    style.height = `${h * scale}px`;
    style.borderLeftWidth = `${Math.max(1, line * scale)}px`;
    this.inputEl.dataset.voice = String(voice + 1);
    this.inputEl.hidden = false;
    this.onInput?.();
  }

  /** Shows the loop's markers (LoopMarker), or hides them with nulls. */
  setLoop(loopIn: LoopMarker | null, loopOut: LoopMarker | null): void {
    this.loop = [loopIn, loopOut];
    this.placeLoop();
  }

  private placeLoop(): void {
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    this.loop.forEach((marker, i) => {
      const el = this.loopEls[i];
      const slot = marker ? this.slots[marker.page] : undefined;
      if (!marker || !slot) {
        el.hidden = true;
        return;
      }
      if (el.parentElement !== this.pages) this.pages.append(el);
      const line = Math.max(1.5, marker.line * scale);
      const style = el.style;
      style.left = `${slot.canvas.offsetLeft + marker.x * scale - line / 2}px`;
      style.top = `${slot.canvas.offsetTop + marker.y * scale}px`;
      style.width = `${line}px`;
      style.height = `${marker.h * scale}px`;
      style.setProperty('--size', `${Math.max(6, marker.size * scale)}px`);
      el.hidden = false;
    });
  }

  /** Shows the playback cursor at its place (or hides it, with null), scrolling to it when it leaves the view. */
  setCursor(cursor: PlayCursor | null): void {
    this.cursor = cursor;
    this.placeCursor();
    if (!cursor || !this.follow || this.cursorEl.hidden || performance.now() - this.userScrolled < 2500) return;
    // MuseScore pans the score so the cursor stays in view; here the view jumps to it when it is outside.
    const s = this.scroller;
    const { left, top } = this.cursorBox;
    const width = parseFloat(this.cursorBox.width);
    const height = parseFloat(this.cursorBox.height);
    const marginX = Math.min(48, s.clientWidth / 8);
    // (item L10m4: and not under the panel of the horizontal continuous view)
    const panel = this.panelShownWidth();
    if (left < s.scrollLeft + panel + marginX || left + width > s.scrollLeft + s.clientWidth - marginX) {
      s.scrollLeft = left - panel - s.clientWidth * 0.15;
    }
    if (top < s.scrollTop || top + height > s.scrollTop + s.clientHeight) {
      // The whole system when it fits; its top otherwise.
      s.scrollTop = height < s.clientHeight ? top - (s.clientHeight - height) / 2 : top - 16;
    }
  }

  private placeCursor(): void {
    const slot = this.cursor ? this.slots[this.cursor.page] : undefined;
    if (!this.cursor || !slot) {
      this.cursorEl.hidden = true;
      return;
    }
    if (this.cursorEl.parentElement !== this.pages) this.pages.append(this.cursorEl);
    const scale = CSS_PX_PER_UNIT * this.zoomValue;
    const style = this.cursorEl.style;
    const box = this.cursorBox;
    box.left = slot.canvas.offsetLeft + this.cursor.x * scale;
    box.top = slot.canvas.offsetTop + this.cursor.y * scale;
    style.transform = `translate(${box.left}px, ${box.top}px)`;
    // (the size changes only with the system or the zoom: written only then)
    const width = `${Math.max(2, this.cursor.w * scale)}px`;
    const height = `${this.cursor.h * scale}px`;
    if (width !== box.width) style.width = box.width = width;
    if (height !== box.height) style.height = box.height = height;
    this.cursorEl.hidden = false;
  }

  /** Changes the zoom (1 is 100%), keeping the point `at` of the view (its middle by default) where it was. */
  setZoom(zoom: number, at?: { x: number; y: number }): void {
    if (zoom === this.zoomValue) return;
    const s = this.scroller;
    const ax = at?.x ?? s.clientWidth / 2;
    const ay = at?.y ?? s.clientHeight / 2;
    const fx = (s.scrollLeft + ax) / Math.max(1, s.scrollWidth);
    const fy = (s.scrollTop + ay) / Math.max(1, s.scrollHeight);
    // Item L13: the point of the page nearest to `at` stays under it (the margins and the gaps between the pages do
    // not grow with the zoom, so the share of the whole scroll is only near)
    const box = s.getBoundingClientRect();
    const x = box.left + ax;
    const y = box.top + ay;
    let anchor: Slot | null = null;
    let nearest = Infinity;
    for (const slot of this.slots) {
      const r = slot.canvas.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < nearest) [anchor, nearest] = [slot, d];
    }
    const before = anchor?.canvas.getBoundingClientRect();
    this.zoomValue = zoom;
    this.layout();
    s.scrollLeft = fx * s.scrollWidth - ax;
    s.scrollTop = fy * s.scrollHeight - ay;
    if (anchor && before && before.width > 0 && before.height > 0) {
      const after = anchor.canvas.getBoundingClientRect();
      s.scrollLeft += after.left + ((x - before.left) * after.width) / before.width - x;
      s.scrollTop += after.top + ((y - before.top) * after.height) / before.height - y;
    }
    this.schedule();
  }

  /** The page that shows the most in the view (0 is the first), or -1 with no score. */
  currentPage(): number {
    const view = this.scroller.getBoundingClientRect();
    let best = -1;
    let bestArea = 0;
    for (const slot of this.slots) {
      if (!slot.near) continue;
      const r = slot.canvas.getBoundingClientRect();
      const w = Math.min(r.right, view.right) - Math.max(r.left, view.left);
      const h = Math.min(r.bottom, view.bottom) - Math.max(r.top, view.top);
      if (w > 0 && h > 0 && w * h > bestArea) {
        bestArea = w * h;
        best = slot.index;
      }
    }
    return best === -1 && this.slots.length ? 0 : best;
  }

  private layout(): void {
    for (const slot of this.slots) {
      slot.canvas.style.width = `${slot.size.width * CSS_PX_PER_UNIT * this.zoomValue}px`;
      slot.canvas.style.height = `${slot.size.height * CSS_PX_PER_UNIT * this.zoomValue}px`;
    }
    this.placeOver();
  }

  /** Item L23z: where the pages were when what lies over them was last placed. */
  private placedAt: number[] = [];
  private pagePlaces(): number[] {
    return this.slots.flatMap(({ canvas }) => [canvas.offsetLeft, canvas.offsetTop]);
  }

  /** Item L23z: the pages may have moved, at the same zoom: what lies over them is placed again if they did. */
  private followPages(): void {
    const now = this.pagePlaces();
    if (now.length === this.placedAt.length && now.every((at, i) => at === this.placedAt[i])) return;
    for (const slot of this.slots) this.placePiece(slot);
    this.placeOver();
    this.schedule();
  }

  /** Everything that lies over the pages, at the zoom and the pages' places now. */
  private placeOver(): void {
    this.placedAt = this.pagePlaces();
    this.placeCursor();
    this.placeLoop();
    this.placeRange();
    this.placeInput();
    this.placeLasso();
    this.placeShadow();
    this.placeGrips();
    this.placeText();
    this.placePanel();
    this.onLayout?.();
    this.tellWatchers({ kind: 'layout' });
  }

  /** Item L10c5: told after the pages took a new size (the zoom) or moved, for what the page lays over them by pageBox. */
  onLayout: (() => void) | null = null;

  /** The engine laid the score out again (as after a video export, item L6g): each page is asked for again. Item L9b:
   *  with `pages`, only those (the ones its layouts laid out, as many and as large as before): the others keep their
   *  drawings. The engine answers in order, so what comes after this was drawn after the change. */
  reload(pages?: number[]): void {
    this.tellWatchers({ kind: 'reload', pages });
    // Item L10m4: the panel is asked for again (what it shows may have changed), and shows the one before meanwhile
    this.panelGeneration += 1;
    this.panelKeep = null;
    this.panelAsked = null;
    if (this.panelWanted()) this.schedule();
    if (pages) {
      for (const index of pages) {
        this.kept.delete(index);
        this.regions.delete(index);
        // (the selection drawn over it too, and one asked for before the change)
        this.overlays.delete(index);
        this.overlayLoading.delete(index);
        const slot = this.slots[index];
        if (slot?.drawnScale) slot.drawnScale = 0;
      }
      if (pages.length) this.schedule();
      return;
    }
    this.kept.clear();
    this.regions.clear();
    // (the selection drawn over each page was of the layout before: item L3f2)
    this.overlays.clear();
    this.overlayLoading.clear();
    this.selectionGeneration += 1;
    for (const slot of this.slots) slot.drawnScale = 0;
    this.schedule();
  }

  /** Item L10m5: the pages (as many as before) have these sizes now: the one page of a continuous view takes the size
   *  of its music after an edit. What they show stays until they are drawn again (reload). */
  resize(sizes: PageSize[]): void {
    sizes.forEach((size, index) => {
      const slot = this.slots[index];
      if (slot) slot.size = size;
    });
    this.layout();
    this.schedule();
    this.tellWatchers({ kind: 'resize' });
  }

  /** Preferences > Appearance changed the paper's color: every page is drawn again on it */
  paperChanged(): void {
    for (const slot of this.slots) slot.drawnScale = 0;
    this.schedule();
  }

  private redrawAll(): void {
    for (const slot of this.slots) slot.drawnScale = 0;
    this.schedule();
    this.placeShadow();
    this.placePanel();
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => this.redrawAll(), { once: true });
  }

  /** Canvas pixels per engine unit at this zoom. */
  private scale(): number {
    return CSS_PX_PER_UNIT * this.zoomValue * devicePixelRatio;
  }

  private whole(slot: Slot, scale: number): boolean {
    // (item L10m2: and no side longer than a canvas may be: the one page of a long score in the horizontal continuous
    // view is far wider than high)
    const width = slot.size.width * scale;
    const height = slot.size.height * scale;
    return width * height <= WHOLE_PAGE_PIXELS && width <= WHOLE_PAGE_SIDE && height <= WHOLE_PAGE_SIDE && !this.regionOf(slot);
  }

  /** Item L10m5: the part of the page to ask for, REGION_MARGIN of the view past each side of it (or `margin`), in
   *  the page's units: null when the page is not asked for by regions (not in a continuous view, or that part is the
   *  whole page) or is that far out of the view. */
  private regionOf(slot: Slot, margin = REGION_MARGIN): Region | null {
    if (!this.regionWanted()) return null;
    const s = this.scroller;
    const view = s.getBoundingClientRect();
    const box = slot.canvas.getBoundingClientRect();
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    const left = view.left + s.clientLeft - box.left - s.clientWidth * margin;
    const top = view.top + s.clientTop - box.top - s.clientHeight * margin;
    const x0 = Math.max(0, Math.floor(left / css));
    const y0 = Math.max(0, Math.floor(top / css));
    const x1 = Math.min(slot.size.width, Math.ceil((left + s.clientWidth * (1 + 2 * margin)) / css));
    const y1 = Math.min(slot.size.height, Math.ceil((top + s.clientHeight * (1 + 2 * margin)) / css));
    if (x1 <= x0 || y1 <= y0) return null;
    if (x0 === 0 && y0 === 0 && x1 === slot.size.width && y1 === slot.size.height) return null;
    return [x0, y0, x1 - x0, y1 - y0];
  }

  /** Item L10m5: whether the kept draw commands of the page draw what it is to be drawn now: those of the whole page
   *  for a page drawn whole, or of a region that holds the piece to draw. */
  private covers(slot: Slot, scale: number): boolean {
    const region = this.regions.get(slot.index);
    if (!region) return true;
    if (this.whole(slot, scale)) return false;
    const piece = this.pieceOf(slot, scale, PIECE_MARGIN);
    if (!piece) return true;
    const [x, y, w, h] = piece.map((v) => v / scale);
    const [rx, ry, rw, rh] = region;
    // (a side of the piece past the region's is fine at the page's edge, where there is nothing more to ask for)
    return (
      (x >= rx || rx <= 0) &&
      (y >= ry || ry <= 0) &&
      (x + w <= rx + rw || rx + rw >= slot.size.width) &&
      (y + h <= ry + rh || ry + rh >= slot.size.height)
    );
  }

  /** The piece of the page around the view, `margin` of the view past each side, in canvas pixels; null when the page
   *  is that far out of the view. */
  private pieceOf(slot: Slot, scale: number, margin: number): Rect | null {
    const s = this.scroller;
    const view = s.getBoundingClientRect();
    const box = slot.canvas.getBoundingClientRect();
    const ratio = devicePixelRatio;
    const left = view.left + s.clientLeft - box.left - s.clientWidth * margin;
    const top = view.top + s.clientTop - box.top - s.clientHeight * margin;
    const x0 = Math.max(0, Math.floor(left * ratio));
    const y0 = Math.max(0, Math.floor(top * ratio));
    const x1 = Math.min(Math.ceil(slot.size.width * scale), Math.ceil((left + s.clientWidth * (1 + 2 * margin)) * ratio));
    const y1 = Math.min(Math.ceil(slot.size.height * scale), Math.ceil((top + s.clientHeight * (1 + 2 * margin)) * ratio));
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }

  /** Whether the slot needs drawing (again) at `scale`. A page drawn by pieces is, when the view has come near the
   *  edge of its piece; one that is near but far enough from the view gives its piece back. */
  private stale(slot: Slot, scale: number): boolean {
    if (this.whole(slot, scale)) return slot.drawnScale !== scale || slot.piece !== null;
    // Two fingers stretch the pages (main.ts): their boxes are not where they will be; drawn once the fingers let go.
    if (this.pages.style.transform) return false;
    const needed = this.pieceOf(slot, scale, PIECE_MARGIN / 2);
    if (!needed) {
      if (slot.drawnScale) this.free(slot);
      return false;
    }
    const r = slot.pieceRect;
    if (slot.drawnScale !== scale || !r) return true;
    const [x, y, w, h] = needed;
    return x < r[0] || y < r[1] || x + w > r[0] + r[2] || y + h > r[1] + r[3];
  }

  /** The slot gives its pixels back. */
  private free(slot: Slot): void {
    slot.canvas.width = 0;
    slot.canvas.height = 0;
    this.freePiece(slot);
    slot.drawnScale = 0;
    delete slot.canvas.dataset.drawn;
  }

  /** The page's piece at its place over the page's canvas. */
  private placePiece({ canvas, piece, pieceRect }: Slot): void {
    if (!piece || !pieceRect || this.pages.style.transform) return;
    const pages = this.pages.getBoundingClientRect();
    const box = canvas.getBoundingClientRect();
    piece.style.left = `${box.left - pages.left - this.pages.clientLeft + pieceRect[0] / devicePixelRatio}px`;
    piece.style.top = `${box.top - pages.top - this.pages.clientTop + pieceRect[1] / devicePixelRatio}px`;
  }

  private freePiece(slot: Slot): void {
    if (!slot.piece) return;
    slot.piece.width = 0;
    slot.piece.height = 0;
    slot.piece.remove();
    slot.piece = null;
    slot.pieceRect = null;
  }

  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.update();
    });
  }

  private update(): void {
    // Pages far from the view give their pixels back.
    for (const slot of this.slots) {
      if (!slot.near && slot.drawnScale) this.free(slot);
    }
    // Pages near the view are drawn, the ones nearest the middle first.
    const s = this.scroller;
    const mx = s.scrollLeft + s.clientWidth / 2;
    const my = s.scrollTop + s.clientHeight / 2;
    const distance = (c: HTMLCanvasElement) =>
      Math.hypot(c.offsetLeft + c.offsetWidth / 2 - mx, c.offsetTop + c.offsetHeight / 2 - my);
    const scale = this.scale();
    this.byPieces = this.slots.some((slot) => slot.near && !this.whole(slot, scale));
    const wanted = this.slots.filter((slot) => slot.near && this.stale(slot, scale)).sort((a, b) => distance(a.canvas) - distance(b.canvas));
    for (const slot of wanted) {
      // (item L10m5: the draw commands of a region that does not hold the piece to draw are asked for again; the page
      // shows what it showed meanwhile)
      const page = this.covers(slot, scale) ? this.kept.get(slot.index) : undefined;
      if (page && this.selection?.pages.includes(slot.index) && !this.overlayFits(slot.index)) {
        // Drawn once its selection is here too, of the same part of the page (item L10m6): until then the page keeps
        // what it showed.
        const region = this.regions.get(slot.index);
        if (!this.overlayAsked(slot.index, region)) this.fetchOverlay(slot.index, region);
      } else if (page) {
        this.draw(slot, page);
      } else if (!slot.loading && this.inFlight < IN_FLIGHT) {
        this.fetch(slot);
      }
    }
    this.updatePanel();
  }

  /** Item L10m4: the width the panel of the horizontal continuous view keeps at the view's left, in CSS pixels
   *  (ContinuousPanel::width, kept while the panel is hidden too), 0 out of that view. */
  private panelShownWidth(): number {
    return this.panelWanted() ? this.panelWidth * CSS_PX_PER_UNIT * this.zoomValue : 0;
  }

  /** Item L10m4: where the view's left edge is on the page (the one page of the horizontal view), in its units. */
  private panelX(): number | null {
    const slot = this.slots[0];
    return slot ? (this.scroller.scrollLeft - slot.canvas.offsetLeft) / (CSS_PX_PER_UNIT * this.zoomValue) : null;
  }

  /** Item L10m4: asks the engine for the panel when the view's left edge left the range where it stays the same, one
   *  request at a time (the answer asks again when the view moved meanwhile). */
  private updatePanel(): void {
    if (!this.panelLoad || !this.slots.length || !this.panelWanted()) {
      if (this.panel || this.panelWidth || this.panelKeep || this.panelAsked !== null) this.resetPanel();
      return;
    }
    // (two fingers stretch the pages: asked once they let go)
    if (this.pages.style.transform) return;
    const x = this.panelX()!;
    const keep = this.panelKeep;
    if ((keep && x >= keep[0] && x < keep[1]) || this.panelAsked !== null) return;
    const generation = this.panelGeneration;
    this.panelAsked = x;
    this.panelLoad(x, this.panelWidth)
      .then((panel) => {
        if (generation !== this.panelGeneration) return;
        if (panel) this.panelWidth = panel.width;
        // (null: not in the horizontal view, as far as the engine knows: asked again after a change)
        this.panelKeep = panel ? panel.keep : [-Infinity, Infinity];
        this.panel = panel && !panel.none ? panel : null;
        this.placePanel();
      })
      .catch((error: unknown) => console.error('continuous panel:', error))
      .finally(() => {
        if (generation !== this.panelGeneration) return;
        const asked = this.panelAsked;
        this.panelAsked = null;
        if (this.panelX() !== asked) this.updatePanel();
      });
  }

  /** Item L10m4: no panel, and its width starts again (ContinuousPanel::setNotation). */
  private resetPanel(): void {
    this.panelGeneration += 1;
    this.panel = null;
    this.panelWidth = 0;
    this.panelKeep = null;
    this.panelAsked = null;
    this.placePanel();
  }

  /** Item L10m4: the panel drawn at the zoom now, over the page in a box of its size, its canvas at the view's left
   *  edge (style.css: sticky), the background filled in the page's paper as the desktop fills it in its own
   *  (NotationConfiguration::foregroundColor; here the page's white, .page in style.css). */
  private placePanel(): void {
    const panel = this.panel;
    const slot = this.slots[0];
    const canvas = this.panelEl;
    if (!panel || !slot) {
      this.panelBox.hidden = true;
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    if (this.panelBox.parentElement !== this.pages) this.pages.append(this.panelBox);
    const css = CSS_PX_PER_UNIT * this.zoomValue;
    const ratio = devicePixelRatio;
    const scale = css * ratio;
    const box = this.panelBox.style;
    box.left = `${slot.canvas.offsetLeft}px`;
    box.top = `${slot.canvas.offsetTop}px`;
    box.width = `${slot.size.width * css}px`;
    box.height = `${slot.size.height * css}px`;
    const [, y, w, h] = panel.rect;
    // Whole pixels of the page's canvas, so its staff lines lie on the page's pixel rows
    const top = Math.floor(y * scale);
    canvas.width = Math.max(1, Math.ceil(w * scale));
    canvas.height = Math.max(1, Math.ceil((y + h) * scale) - top);
    const style = canvas.style;
    style.marginTop = `${top / ratio}px`;
    style.width = `${canvas.width / ratio}px`;
    style.height = `${canvas.height / ratio}px`;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const [bx, by, bw, bh] = panel.bg;
    // (the paper's color, Preferences > Appearance; a picture is the page's own background, seen through)
    if (sheetFill()) {
      ctx.fillStyle = sheetFill()!;
      ctx.fillRect(Math.floor(bx * scale), Math.floor(by * scale) - top, Math.ceil(bw * scale), Math.ceil(bh * scale));
    }
    if (!drawPage(ctx, panel.page, scale, 0, top, scale, false, MASK_BUDGET_MS)) {
      void makeTextMasks().then(() => {
        if (this.panel === panel) this.placePanel();
      });
    }
    this.panelBox.hidden = false;
  }

  private fetch(slot: Slot): void {
    const generation = this.generation;
    const region = this.regionOf(slot) ?? undefined;
    slot.loading = true;
    this.inFlight += 1;
    // (item L10m6: the selection of the same part asked for with it, so that the two come together)
    const overlay = this.overlays.get(slot.index);
    if (this.selection?.pages.includes(slot.index) && !(overlay && sameRegion(overlay.region, region)) && !this.overlayAsked(slot.index, region)) {
      this.fetchOverlay(slot.index, region);
    }
    this.load(slot.index, region)
      .then((page) => {
        if (generation !== this.generation) return;
        this.keep(slot.index, page, region);
      })
      .catch((error: unknown) => console.error(`page ${slot.index + 1}:`, error))
      .finally(() => {
        if (generation !== this.generation) return;
        slot.loading = false;
        this.inFlight -= 1;
        this.schedule();
      });
  }

  /** Item L10m6: whether the selection kept for the page is of the part of it its kept draw commands are. */
  private overlayFits(index: number): boolean {
    const overlay = this.overlays.get(index);
    return overlay !== undefined && sameRegion(overlay.region, this.regions.get(index));
  }

  /** Item L10m6: whether the selection of that part of the page is being asked for. */
  private overlayAsked(index: number, region?: Region): boolean {
    const asked = this.overlayLoading.get(index);
    return asked !== undefined && sameRegion(asked.region, region);
  }

  private fetchOverlay(index: number, region?: Region): void {
    const generation = this.generation;
    const selectionGeneration = this.selectionGeneration;
    const asked = { region };
    this.overlayLoading.set(index, asked);
    this.loadSelection(index, region)
      .catch((error: unknown) => {
        console.error(`selection on page ${index + 1}:`, error);
        return null;
      })
      .then((overlay) => {
        if (generation !== this.generation || selectionGeneration !== this.selectionGeneration) return;
        // (one asked for after it, of another part or after a change, is the one kept)
        if (this.overlayLoading.get(index) !== asked) return;
        this.overlayLoading.delete(index);
        this.overlays.set(index, { page: overlay, region });
        this.schedule();
      });
  }

  private keep(index: number, page: DrawPage, region?: Region): void {
    this.kept.delete(index);
    this.kept.set(index, page);
    if (region) this.regions.set(index, region);
    else this.regions.delete(index);
    for (const old of this.kept.keys()) {
      if (this.kept.size <= KEPT_PAGES) break;
      if (!this.slots[old]?.near) {
        this.kept.delete(old);
        this.regions.delete(old);
      }
    }
  }

  /** `again`: the second drawing, after what the first left (its images' tiles and its texts' masks) was made. */
  private draw(slot: Slot, page: DrawPage, again = false): void {
    // Most recently used goes last, so it is the last to be dropped.
    this.kept.delete(slot.index);
    this.kept.set(slot.index, page);
    const scale = this.scale();
    const started = performance.now();
    let canvas: HTMLCanvasElement;
    let left = 0;
    let top = 0;
    if (this.whole(slot, scale)) {
      this.freePiece(slot);
      canvas = slot.canvas;
      canvas.width = Math.round(slot.size.width * scale);
      canvas.height = Math.round(slot.size.height * scale);
    } else {
      // Item L2c: only the piece around the view, on a canvas over the page, at the page's own pixels (`left` and
      // `top` whole canvas pixels from its corner), so a piece drawn again after a scroll matches the one before.
      const rect = this.pieceOf(slot, scale, PIECE_MARGIN);
      if (!rect) return;
      slot.canvas.width = 0;
      slot.canvas.height = 0;
      if (!slot.piece) {
        slot.piece = document.createElement('canvas');
        slot.piece.className = 'piece';
        slot.piece.setAttribute('aria-hidden', 'true');
        slot.piece.dataset.index = String(slot.index);
        // First in the row, so the cursor and the loop's markers (also laid over the pages) stay above it
        this.pages.prepend(slot.piece);
      }
      canvas = slot.piece;
      [left, top] = rect;
      const ratio = devicePixelRatio;
      const style = canvas.style;
      style.width = `${rect[2] / ratio}px`;
      style.height = `${rect[3] / ratio}px`;
      canvas.width = rect[2];
      canvas.height = rect[3];
      canvas.dataset.rect = rect.join(' ');
      slot.pieceRect = rect;
      this.placePiece(slot);
    }
    const ctx = canvas.getContext('2d')!;
    if (sheetFill()) {
      ctx.fillStyle = sheetFill()!;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else ctx.clearRect(0, 0, canvas.width, canvas.height);
    // The selected elements drawn again over the page, in their selection colors (item L5j)
    const overlay = this.selection?.pages.includes(slot.index) ? this.overlays.get(slot.index)?.page : null;
    const drawn = drawPage(ctx, page, scale, left, top, scale, false, again ? Infinity : MASK_BUDGET_MS);
    const overlayDrawn = !overlay || drawPage(ctx, overlay, scale, left, top, scale, false, again ? Infinity : MASK_BUDGET_MS);
    if (!drawn || !overlayDrawn) {
      // An SVG image's pattern tiles made at this zoom (item L4w3), and the texts' masks (item L2h2), then the page
      // drawn again with them.
      const rect = slot.pieceRect;
      void Promise.all([loadImages(page, scale, scale, left, top), ...(overlay ? [loadImages(overlay, scale, scale, left, top)] : []), makeTextMasks()]).then(() => {
        if (slot.drawnScale === scale && slot.pieceRect === rect && this.kept.get(slot.index) === page) this.draw(slot, page, true);
      });
    }
    const ms = performance.now() - started;
    this.stats.draws += 1;
    if (canvas !== slot.canvas) this.stats.pieces += 1;
    this.stats.totalMs += ms;
    this.stats.maxMs = Math.max(this.stats.maxMs, ms);
    slot.drawnScale = scale;
    slot.canvas.dataset.drawn = String(scale);
    this.onDrawn(slot.index, canvas === slot.canvas ? canvas : null);
  }
}
