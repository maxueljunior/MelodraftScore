// View > Timeline (F12), items L10n2 and L10n3 of docs/LEVE.md: MuseScore's Timeline (src/notationscene/widgets/
// timeline.cpp, a QGraphicsView in the dock at the bottom), downloaded when it first opens. A band under the score: the
// names of the rows on the left (the meta rows, then a row for each staff, named by its part), and the rows: the meta
// rows on top, which stay there as the grid scrolls (Tempo, Time signature, Rehearsal mark, Key signature, Barlines,
// Jumps and markers, and Measures, the measures' numbers), then the grid of measures by staff, darker where a measure
// has notes. The selection marks its measures and values; a press selects as the desktop's does (Timeline::
// mousePressEvent: a measure of a staff, Shift a range to it, Ctrl the whole measure, a value its elements, the Measures
// row shows the measure, off the grid clears the selection), shows it in the score and moves the playback there. The
// rows come from the engine (leve_timeline_json) when the band opens, after each edit and each change of the selection;
// the band draws only the part of them in view, on a canvas.
// Item L10n3, the rest: a drag scrolls the rows and Shift and a drag draws a lasso that selects the measures it meets
// (mouseMoveEvent, mouseReleaseEvent); Ctrl and the wheel (a trackpad's pinch, two fingers) zoom the measures' width
// from 5 to 50 pixels (wheelEvent); the value under the mouse comes to the top, lighter (mouseOver); the names' arrows
// move a meta row up or down and the Measures row's collapses them into one (TRowLabels); the eye of a staff's row hides
// or shows its instrument (toggleShow); the context menu (contextMenuEvent) of the meta rows checks which are shown, with
// Hide all and Show all, and of a staff's name has Edit instruments; and the band's height changes by its top edge.
// Departures (docs/LEVE-REGISTRO.md, L10n2 and L10n3): the Melodraft's inks rather than Qt's greys; the column of names
// has a width of its own (the desktop's splitter starts it at 70 pixels); the grid is not covered by the desktop's grey
// of "the part not in view" (updateView's rectangle of the view is empty there, a FIXME, so it greys the whole grid);
// the context menu's items are also under the head's More options (a finger has no right button); the eyes and arrows
// stay shown on a screen without a mouse.
import './timeline.css';
import { lang, t } from './i18n';
import { closeMenus, openMenu, type MenuNode } from './menus';
import type { TimelineData } from './protocol';
import type { PagesChange, ScoreView } from './scoreView';
import { TIMELINE_ROWS, TIMELINE_TEXTS } from './timelineData';
import {
  GRID,
  MAX_ZOOM,
  MEASURES_ROW,
  META_KINDS,
  MIN_ZOOM,
  SEPARATOR,
  TEXT_MARGIN,
  contentHeight,
  defaultMetaView,
  hitAt,
  isNumbered,
  lassoCells,
  layoutMetas,
  metaArrows,
  metaCount,
  metaLabels,
  numberedEvery,
  selectionEdges,
  staffTop,
  swapMeta,
  type MetaBox,
  type MetaView,
  type TimelineHit,
} from './timelineLayout';

export interface TimelineHost {
  /** The score's view: a notation shown anew or an edit reads the rows again. */
  main: ScoreView;
  /** The rows of the notation shown (null without one). */
  load(): Promise<TimelineData | null>;
  /** A press (leve::selectionTimeline's `what`), with 1 for Shift and 2 for Ctrl. */
  press(what: string, modifiers: number): void;
  /** The eye of a staff's row: its instrument hidden or shown (Timeline::toggleShow, leve_timeline_show). */
  toggleShow(staff: number): void;
  /** "Edit instruments" (Timeline::requestInstrumentDialog): the Instruments dialog, given the element to go back to. */
  editInstruments(opener: HTMLElement): void;
  /** The band closed by its own button (toggle-timeline). */
  close(): void;
}

/** The inks (style.css): the band is card stock; a measure is the ink lightly, darker with notes, and the cobalt
 *  marks the selection (the desktop keeps a cell's red and green and makes its blue full); the values are white
 *  slips with an ink rule, cobalt with white text when selected, a cobalt tint under the mouse (the desktop's lighter
 *  grey); the lasso is cobalt (the desktop's blue, 2 pixels, over a fifth of it). */
const CARD = '#f7f5ee';
const INK = '#0d1120';
const INK_SOFT = '#3c4256';
const JACKET = '#1f3e9e';
const RULE = 'rgb(13 17 32 / 22%)';
const CELL = 'rgb(13 17 32 / 8%)';
const CELL_NOTES = 'rgb(13 17 32 / 40%)';
const CELL_SELECTED = 'rgb(31 62 158 / 26%)';
const CELL_NOTES_SELECTED = 'rgb(31 62 158 / 72%)';
const VALUE_HOVER = '#e1e6f4';
const LASSO = 'rgb(31 62 158 / 20%)';
/** A hidden part's staves (its part is not shown: a press on them does nothing) are drawn faint. */
const HIDDEN_ALPHA = 0.4;
// (the symbols of a text, a tempo's note or a marker's coda, as the score draws them: the score's music text fonts are
// the page's once it is drawn)
const FONT = "12px 'Archivo Variable', Archivo, 'Leland Text', 'Bravura Text', 'Arial Narrow', sans-serif";
const NUMBER_FONT = "600 10px 'Archivo Variable', Archivo, 'Arial Narrow', sans-serif";
/** The rows' area under the meta rows and the staves: the scroll bar (16) and the rule (1). */
const BODY_EXTRA = 17;
/** Where the band's height is kept (the desktop keeps its docks' sizes in the workspace). */
const HEIGHT_KEY = 'leve.timelineHeight';
const narrow = window.matchMedia('(max-width: 600px)');

/** Timeline::Timeline's barline pictures (XPM, 14 pixels high, "#" the ink), by BarLineType. */
const BARLINE_PICTURES: Record<number, string[]> = {
  4: ['##.#...', '##.#...', '##.#...', '##.#...', '##.#.##', '##.#.##', '##.#...', '##.#...', '##.#.##', '##.#.##', '##.#...', '##.#...', '##.#...', '##.#...'],
  8: ['...#.##', '...#.##', '...#.##', '...#.##', '##.#.##', '##.#.##', '...#.##', '...#.##', '##.#.##', '##.#.##', '...#.##', '...#.##', '...#.##', '...#.##'],
  32: Array<string>(14).fill('...#.##'),
  2: Array<string>(14).fill('..#.#..'),
  256: Array<string>(14).fill('##.#...'),
  512: Array<string>(14).fill('..##..'),
  1024: Array<string>(14).fill('.##.##.'),
};

/** The names' icons, drawn as the app's (a 1.6 stroke), here because only the band uses them: TRowLabels's eyes and
 *  arrows (the move arrows as chevrons; the collapse arrows as the desktop's, an arrow to a line). */
const ICONS = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">
<symbol id="tl-eye" viewBox="0 0 20 20"><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.3"/></symbol>
<symbol id="tl-eye-off" viewBox="0 0 20 20"><path d="M2.5 9s2.8 5 7.5 5 7.5-5 7.5-5M5.2 12.4 3.8 14.3M10 14v2.4M14.8 12.4l1.4 1.9"/></symbol>
<symbol id="tl-up" viewBox="0 0 20 20"><path d="M5.5 12.5 10 8l4.5 4.5"/></symbol>
<symbol id="tl-down" viewBox="0 0 20 20"><path d="M5.5 7.5 10 12l4.5-4.5"/></symbol>
<symbol id="tl-collapse" viewBox="0 0 20 20"><path d="M10 16V5M5.5 9.5 10 5l4.5 4.5M5 3h10"/></symbol>
<symbol id="tl-expand" viewBox="0 0 20 20"><path d="M10 4v11M5.5 10.5 10 15l4.5-4.5M5 17h10"/></symbol>
<symbol id="tl-more" viewBox="0 0 20 20"><circle cx="5" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="15" cy="10" r=".9"/></symbol>
</svg>`;

/** A press of the mouse in the rows, until it lets go (Timeline's _mousePressed and its state: NORMAL, DRAG or LASSO). */
interface Press {
  id: number;
  x: number;
  y: number;
  scrollLeft: number;
  scrollTop: number;
  mode: 'press' | 'drag' | 'lasso';
  /** The lasso's corners in the content's pixels (the grid's, scrolled). */
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export class Timeline {
  readonly el: HTMLElement;
  private readonly host: TimelineHost;
  private readonly grip: HTMLElement;
  private readonly body: HTMLElement;
  private readonly names: HTMLElement;
  private readonly metaNames: HTMLElement;
  private readonly staffNames: HTMLElement;
  private readonly view: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly scroller: HTMLElement;
  private readonly size: HTMLElement;
  private readonly more: HTMLButtonElement;
  private data: TimelineData | null = null;
  private boxes: MetaBox[] = [];
  private irregular = new Set<number>();
  private open = false;
  private loading = false;
  private again = false;
  private scheduled = false;
  private stopWatching: (() => void) | null = null;
  /** The last press's pointer: a mouse presses at once, a finger or a pen when it lifts without scrolling (click). */
  private pointerType = 'mouse';
  private readonly measureCanvas = document.createElement('canvas').getContext('2d')!;
  private readonly widths = new Map<string, number>();
  /** A value's text cut to its slip, by the slip's width and the text */
  private readonly fits = new Map<string, string>();
  /** A measure's width (Timeline::_gridWidth, the zoom). */
  private gridWidth = GRID;
  /** The meta rows' order, which are shown, and collapsed or not (kept while the page is open, as the desktop's). */
  private metaView: MetaView = defaultMetaView();
  /** The band's rows' height chosen by its edge, or null for the first one (the meta rows and three staves). */
  private height: number | null = null;
  private pressed: Press | null = null;
  /** The value under the mouse (mouseOver: drawn last, lighter), by its place in `boxes`. */
  private hovered = -1;
  /** Two fingers on the rows, a pinch (the measures' width): their spread sideways and the width when it began; and
   *  when the last one ended (the tap a lifted finger makes then is not a press). */
  private pinch: { distance: number; width: number } | null = null;
  private pinchEnded = 0;
  private menuAnchor: HTMLElement | null = null;

  constructor(host: TimelineHost) {
    this.host = host;
    if (!document.getElementById('tl-eye')) document.body.insertAdjacentHTML('beforeend', ICONS);
    const stored = Number(localStorage.getItem(HEIGHT_KEY));
    if (stored > 0) this.height = stored;
    this.el = document.createElement('section');
    this.el.className = 'timeline score-only';
    this.el.id = 'timeline';
    this.el.setAttribute('aria-labelledby', 'timeline-title');
    this.el.hidden = true;

    // The band's top edge, which changes its height (the desktop's dock splitter)
    this.grip = document.createElement('div');
    this.grip.className = 'tl-grip';
    this.grip.tabIndex = 0;
    this.grip.setAttribute('role', 'separator');
    this.grip.setAttribute('aria-orientation', 'horizontal');
    this.grip.setAttribute('aria-label', `${t('timeline')}: ${t('resizeBand')}`);
    this.grip.title = t('resizeBand');

    const head = document.createElement('div');
    head.className = 'tl-head';
    const title = document.createElement('h2');
    title.id = 'timeline-title';
    title.textContent = t('timeline');
    this.more = iconButton('tl-more', t('panelOptions'));
    this.more.setAttribute('aria-haspopup', 'menu');
    this.more.setAttribute('aria-expanded', 'false');
    this.more.addEventListener('click', (event) => {
      if (this.more.getAttribute('aria-expanded') === 'true') {
        closeMenus();
        return;
      }
      openMenu([...this.metaMenu(), 'sep', this.instrumentsItem(this.more)], this.more, {
        label: t('panelOptions'),
        side: 'above',
        focus: (event as PointerEvent).pointerType === 'mouse' ? 'none' : 'first',
      });
    });
    const close = iconButton('i-close', t('closePanel'));
    close.addEventListener('click', () => host.close());
    head.append(title, this.more, close);

    this.body = document.createElement('div');
    this.body.className = 'tl-body';
    // The rows' names: the meta rows stay at the top, the staves' scroll with the grid
    this.names = document.createElement('div');
    this.names.className = 'tl-names';
    this.metaNames = document.createElement('ul');
    this.metaNames.className = 'tl-meta-names';
    const staffBox = document.createElement('div');
    staffBox.className = 'tl-staff-box';
    this.staffNames = document.createElement('ul');
    this.staffNames.className = 'tl-staff-names';
    staffBox.append(this.staffNames);
    this.names.append(this.metaNames, staffBox);

    // The rows: a canvas under a scroller of the rows' size, which takes the pointer and the wheel (the wheel scrolls
    // the grid, with Shift sideways, as the desktop's QGraphicsView)
    this.view = document.createElement('div');
    this.view.className = 'tl-view';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tl-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.scroller = document.createElement('div');
    this.scroller.className = 'tl-scroll';
    // (the score's own keys select; the scroller is moved by the pointer and the wheel only)
    this.scroller.tabIndex = -1;
    this.size = document.createElement('div');
    this.size.className = 'tl-size';
    this.scroller.append(this.size);
    this.view.append(this.canvas, this.scroller);
    this.body.append(this.names, this.view);
    this.el.append(this.grip, head, this.body);

    this.scroller.addEventListener('scroll', () => this.schedule(), { passive: true });
    this.scroller.addEventListener('pointerdown', (event) => this.pointerDown(event));
    this.scroller.addEventListener('pointermove', (event) => this.pointerMove(event));
    this.scroller.addEventListener('pointerup', (event) => this.pointerUp(event));
    this.scroller.addEventListener('pointercancel', (event) => this.pointerEnd(event));
    this.scroller.addEventListener('pointerleave', () => this.setHovered(-1));
    this.scroller.addEventListener('click', (event) => {
      if (this.pointerType !== 'mouse' && !this.pinch && performance.now() - this.pinchEnded > 400) this.pressAt(event);
    });
    this.scroller.addEventListener('wheel', (event) => this.wheel(event), { passive: false });
    // (touch events, which the browser's own scrolling does not cancel as it does a pointer's)
    this.scroller.addEventListener('touchstart', (event) => {
      if (event.touches.length === 2) this.pinch = { distance: spread(event.touches), width: this.gridWidth };
    }, { passive: true });
    this.scroller.addEventListener('touchmove', (event) => {
      const pinch = this.pinch;
      if (!pinch || event.touches.length < 2) return;
      event.preventDefault();
      const [a, b] = [event.touches[0], event.touches[1]];
      this.zoomTo(Math.round((pinch.width * spread(event.touches)) / pinch.distance), (a.clientX + b.clientX) / 2);
    }, { passive: false });
    const endPinch = (event: TouchEvent) => {
      if (!this.pinch || event.touches.length >= 2) return;
      this.pinch = null;
      this.pinchEnded = performance.now();
    };
    this.scroller.addEventListener('touchend', endPinch);
    this.scroller.addEventListener('touchcancel', endPinch);
    // The context menu: of the meta rows (their names, or the rows themselves), and of a staff's name
    this.scroller.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      const rect = this.scroller.getBoundingClientRect();
      if (event.clientY - rect.top < metaCount(this.metaView) * GRID) this.contextMenu(event, this.metaMenu());
    });
    this.metaNames.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.contextMenu(event, this.metaMenu());
    });
    this.staffNames.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.contextMenu(event, [this.instrumentsItem(this.scroller)]);
    });
    // The names scroll the staves as the rows do: the wheel, and a drag of the mouse (TRowLabels::mouseMoveEvent)
    this.names.addEventListener('wheel', (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      this.scroller.scrollTop += event.deltaY;
    }, { passive: false });
    staffBox.addEventListener('pointerdown', (event) => this.dragNames(event));
    this.resizeEvents(head);
    new ResizeObserver(() => this.schedule()).observe(this.view);
    narrow.addEventListener('change', () => this.applyHeight());
    window.addEventListener('resize', () => this.applyHeight());
    this.renderMetaNames();
    this.applyHeight();
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Shows or hides the band. Hidden, it lets go its rows and stops following the score. */
  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.el.hidden = !open;
    if (!open) {
      this.stopWatching?.();
      this.stopWatching = null;
      this.data = null;
      this.boxes = [];
      this.pressed = null;
      return;
    }
    this.stopWatching = this.host.main.watch((change) => this.followMain(change));
    this.refresh();
  }

  /** The selection changed, or the notation: the rows read again. */
  refresh(): void {
    if (!this.open) return;
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    this.host
      .load()
      .then(
        (data) => {
          if (this.open) this.show(data);
        },
        (error: unknown) => console.error('timeline:', error),
      )
      .finally(() => {
        this.loading = false;
        if (this.again) {
          this.again = false;
          this.refresh();
        }
      });
  }

  /** For the tests: the middle of a measure of a staff, of a meta value (by its text) or of the Measures row, in the
   *  page's pixels, scrolled into view; and what the band shows. */
  pointOf(target: { column: number; staff: number } | { meta: string } | { measures: number }): { x: number; y: number } | null {
    const data = this.data;
    if (!data) return null;
    const metas = metaCount(this.metaView);
    const width = this.gridWidth;
    let x: number;
    let y: number;
    if ('meta' in target) {
      const box = this.boxes.find((b) => b.text === target.meta);
      if (!box) return null;
      x = box.x + box.width / 2;
      y = box.row * GRID + GRID / 2;
    } else if ('measures' in target) {
      x = target.measures * width + width / 2;
      y = (metas - 1) * GRID + GRID / 2;
    } else {
      x = target.column * width + width / 2;
      const top = staffTop(target.staff, metas);
      const s = this.scroller;
      if (top - s.scrollTop < staffTop(0, metas) || top + GRID - s.scrollTop > s.clientHeight) s.scrollTop = top - staffTop(0, metas);
      y = top - s.scrollTop + GRID / 2;
    }
    const s = this.scroller;
    if (x < s.scrollLeft || x > s.scrollLeft + s.clientWidth) s.scrollLeft = x - s.clientWidth / 2;
    const rect = s.getBoundingClientRect();
    return { x: rect.left + x - s.scrollLeft, y: rect.top + y };
  }
  state(): {
    measures: number;
    staves: string[];
    metas: { row: number; text: string; selected: boolean; x: number }[];
    cells: string[];
    selected: string[];
    range: boolean;
    gridWidth: number;
    rows: string[];
    height: number;
    hovered: string | null;
  } | null {
    const data = this.data;
    if (!data) return null;
    return {
      measures: data.measures.length,
      staves: data.staves.map(([name]) => name),
      metas: this.boxes.map((box) => ({ row: box.row, text: box.text, selected: box.selected, x: box.x })),
      cells: data.cells,
      selected: data.cells.map((row) => [...row].map((c) => (Number(c) & 2 ? '1' : '0')).join('')),
      range: data.range,
      gridWidth: this.gridWidth,
      rows: [...this.metaNames.children].map((item) => item.querySelector('.tl-name')?.textContent ?? ''),
      height: this.body.offsetHeight,
      hovered: this.boxes[this.hovered]?.text ?? null,
    };
  }

  private followMain(change: PagesChange): void {
    if (change.kind === 'show' || change.kind === 'reload' || change.kind === 'clear') this.refresh();
  }

  private show(data: TimelineData | null): void {
    this.data = data;
    this.irregular = new Set(data?.irregular ?? []);
    this.hovered = -1;
    this.layout();
    // The staves' names (Timeline::getLabels), a hidden part's paler, each with its eye (TRowLabels: OPEN_EYE and
    // CLOSED_EYE, which toggleShow)
    const names = data?.staves ?? [];
    const list = this.staffNames;
    while (list.childElementCount > names.length) list.lastElementChild!.remove();
    names.forEach(([name, shown], index) => {
      let item = list.children[index] as HTMLElement | undefined;
      if (!item) {
        item = list.appendChild(document.createElement('li'));
        const label = document.createElement('span');
        label.className = 'tl-name';
        const eye = iconButton('tl-eye', '');
        eye.classList.add('tl-eye');
        eye.addEventListener('click', () => this.host.toggleShow(index));
        item.append(label, eye);
      }
      const label = item.firstElementChild as HTMLElement;
      label.textContent = name;
      label.title = name;
      item.classList.toggle('off', !shown);
      const eye = item.lastElementChild as HTMLButtonElement;
      const tip = TIMELINE_TEXTS[shown ? 'hideInstrument' : 'showInstrument'][lang];
      eye.title = tip;
      eye.setAttribute('aria-label', `${tip}: ${name}`);
      eye.querySelector('use')!.setAttribute('href', shown ? '#tl-eye' : '#tl-eye-off');
    });
    this.schedule();
  }

  /** The values placed and the content's size, for the measures' width and the meta rows. */
  private layout(): void {
    const data = this.data;
    this.boxes = data ? layoutMetas(data, this.gridWidth, (text) => this.textWidth(text), this.metaView) : [];
    this.size.style.width = `${(data?.measures.length ?? 0) * this.gridWidth}px`;
    this.size.style.height = `${data ? contentHeight(data.staves.length, metaCount(this.metaView)) : 0}px`;
  }

  /** The meta rows changed (moved, shown or hidden, collapsed): their names, the values and the band's height again. */
  private setMetaView(view: MetaView): void {
    this.metaView = view;
    this.hovered = -1;
    this.renderMetaNames();
    this.layout();
    this.applyHeight();
    this.schedule();
  }

  /** TRowLabels::updateLabels's meta rows: each row's name, and its arrows (to move it, or on the Measures row to
   *  collapse or expand the rows), shown when the mouse is over it. */
  private renderMetaNames(): void {
    const view = this.metaView;
    const list = this.metaNames;
    list.replaceChildren();
    metaLabels(view).forEach((kind, row) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'tl-name';
      label.textContent = kind < 0 ? '' : TIMELINE_ROWS[kind][lang];
      if (kind >= 0) label.title = label.textContent;
      item.append(label);
      const arrows = metaArrows(view, row);
      const arrow = (icon: string, text: string, run: () => void) => {
        const button = iconButton(icon, text);
        button.classList.add('tl-arrow');
        button.setAttribute('aria-label', kind < 0 ? text : `${text}: ${label.textContent}`);
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          run();
        });
        item.append(button);
      };
      if (arrows.up) arrow('tl-up', TIMELINE_TEXTS.moveUp[lang], () => this.moveMeta(row, true));
      if (arrows.down) arrow('tl-down', TIMELINE_TEXTS.moveDown[lang], () => this.moveMeta(row, false));
      if (arrows.collapse) {
        const toggle = () => {
          const focused = item.contains(document.activeElement);
          this.setMetaView({ ...view, collapsed: !view.collapsed });
          // (the keyboard's focus on the new arrow)
          if (focused) this.metaNames.lastElementChild?.querySelector<HTMLElement>('.tl-arrow')?.focus();
        };
        arrow(view.collapsed ? 'tl-expand' : 'tl-collapse', TIMELINE_TEXTS[view.collapsed ? 'expand' : 'collapse'][lang], toggle);
        // (TRowLabels::mousePressEvent: a press anywhere on the Measures row's name)
        item.classList.add('tl-toggle');
        item.addEventListener('click', toggle);
      }
      list.append(item);
    });
  }

  private moveMeta(row: number, up: boolean): void {
    this.setMetaView(swapMeta(this.metaView, row, up));
    // (the arrow pressed stays under the keyboard's focus, on the row moved)
    const to = up ? row - 1 : row + 1;
    const item = this.metaNames.children[to];
    item?.querySelector<HTMLElement>(`.tl-arrow[aria-label^="${CSS.escape(up ? TIMELINE_TEXTS.moveUp[lang] : TIMELINE_TEXTS.moveDown[lang])}"]`)?.focus();
  }

  /** Timeline::contextMenuEvent on the meta rows: each row but Measures, checked when shown, then Hide all and Show
   *  all (toggleMetaRow). */
  private metaMenu(): MenuNode[] {
    const view = this.metaView;
    const label = (text: string) => text.replace(/&/g, '&&');
    const nodes: MenuNode[] = view.order
      .filter((kind) => kind !== MEASURES_ROW)
      .map((kind) => ({
        label: label(TIMELINE_ROWS[kind][lang]),
        checked: view.shown[kind],
        run: () => {
          const shown = [...this.metaView.shown];
          shown[kind] = !shown[kind];
          this.setMetaView({ ...this.metaView, shown });
        },
      }));
    nodes.push(
      'sep',
      {
        label: label(TIMELINE_TEXTS.hideAll[lang]),
        run: () => this.setMetaView({ ...this.metaView, shown: Array.from({ length: META_KINDS }, (_, kind) => kind === MEASURES_ROW) }),
      },
      { label: label(TIMELINE_TEXTS.showAll[lang]), run: () => this.setMetaView({ ...this.metaView, shown: new Array<boolean>(META_KINDS).fill(true) }) },
    );
    return nodes;
  }

  /** The context menu of a staff's name: Edit instruments (requestInstrumentDialog). */
  private instrumentsItem(opener: HTMLElement): MenuNode {
    return { label: TIMELINE_TEXTS.editInstruments[lang].replace(/&/g, '&&'), run: () => this.host.editInstruments(opener) };
  }

  private contextMenu(event: MouseEvent, nodes: MenuNode[]): void {
    if (!this.menuAnchor) {
      this.menuAnchor = document.createElement('span');
      this.menuAnchor.className = 'ctx-anchor';
      this.menuAnchor.setAttribute('aria-hidden', 'true');
      document.body.append(this.menuAnchor);
    }
    this.menuAnchor.style.left = `${event.clientX}px`;
    this.menuAnchor.style.top = `${event.clientY}px`;
    openMenu(nodes, this.menuAnchor, { label: TIMELINE_TEXTS.contextMenu[lang], focus: 'none', returnTo: this.scroller });
  }

  /** A value's text in a slip narrower than it: addMetaValue elides it on the right, then chops a character at a time
   *  (the "…" first) while it and its margins are wider than the slip, so whole characters, with no ellipsis. */
  private fitted(text: string, width: number): string {
    if (this.textWidth(text) + 2 * TEXT_MARGIN <= width) return text;
    const key = `${width} ${text}`;
    let fit = this.fits.get(key);
    if (fit === undefined) {
      const chars = [...text];
      while (chars.length > 0 && this.textWidth(chars.join('')) + 2 * TEXT_MARGIN > width) chars.pop();
      fit = chars.join('');
      this.fits.set(key, fit);
    }
    return fit;
  }

  private textWidth(text: string): number {
    let width = this.widths.get(text);
    if (width === undefined) {
      this.measureCanvas.font = FONT;
      width = Math.ceil(this.measureCanvas.measureText(text).width);
      this.widths.set(text, width);
    }
    return width;
  }

  private schedule(): void {
    if (this.scheduled || !this.open) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.draw();
    });
  }

  private draw(): void {
    const s = this.scroller;
    const width = s.clientWidth;
    const height = s.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    const canvas = this.canvas;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    // (the staves' names follow the grid down)
    this.staffNames.style.transform = `translateY(${-s.scrollTop}px)`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = CARD;
    ctx.fillRect(0, 0, width, height);
    const data = this.data;
    if (!data || !width || !height) return;
    const gw = this.gridWidth;
    const metas = metaCount(this.metaView);
    const left = s.scrollLeft;
    const top = s.scrollTop;
    const columns = data.measures.length;
    const first = Math.max(0, Math.floor(left / gw));
    const last = Math.min(columns - 1, Math.floor((left + width) / gw));
    const metaBottom = metas * GRID;

    // The grid of measures by staff (Timeline::drawGrid and colorBox), under the meta rows
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, metaBottom, width, height - metaBottom);
    ctx.clip();
    data.cells.forEach((row, staff) => {
      const y = staffTop(staff, metas) - top;
      if (y + GRID < metaBottom || y > height) return;
      ctx.globalAlpha = data.staves[staff]?.[1] === false ? HIDDEN_ALPHA : 1;
      for (let column = first; column <= last; column += 1) {
        const cell = Number(row[column]);
        ctx.fillStyle = cell === 3 ? CELL_NOTES_SELECTED : cell === 2 ? CELL_SELECTED : cell === 1 ? CELL_NOTES : CELL;
        ctx.fillRect(column * gw - left, y, gw - 1, GRID - 1);
      }
    });
    ctx.globalAlpha = 1;
    // The selection's outline (drawSelection: a range in the selection's blue, 3 pixels; a list in ink, 1)
    const edges = selectionEdges(data.cells);
    if (edges.length) {
      ctx.strokeStyle = data.range ? JACKET : INK;
      ctx.lineWidth = data.range ? 2 : 1;
      // (on the pixel between the cells)
      const px = (column: number) => column * gw - left - 0.5;
      const py = (staff: number) => staffTop(staff, metas) - top - 0.5;
      ctx.beginPath();
      for (const [x1, s1, x2, s2] of edges) {
        ctx.moveTo(px(x1), py(s1));
        ctx.lineTo(px(x2), py(s2));
      }
      ctx.stroke();
    }
    ctx.restore();

    // The meta rows, on top (handleScroll keeps them there), each ruled under, and the separator under them
    ctx.fillStyle = CARD;
    ctx.fillRect(0, 0, width, metaBottom + SEPARATOR);
    ctx.fillStyle = RULE;
    for (let row = 1; row < metas; row += 1) ctx.fillRect(0, row * GRID - 1, width, 1);
    ctx.fillStyle = INK;
    ctx.fillRect(0, metaBottom, Math.min(width, columns * gw - left), 2);

    // The values (addMetaValue), each a slip of its text's width, the later over the earlier, and the one under the
    // mouse over them all (mouseOver)
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    const order = this.boxes.map((_, index) => index);
    if (this.hovered >= 0 && this.hovered < order.length) order.push(order.splice(this.hovered, 1)[0]);
    for (const index of order) {
      const box = this.boxes[index];
      const x = box.x - left;
      if (x > width || x + box.width < 0 || box.width <= 0) continue;
      const y = box.row * GRID;
      const hovered = index === this.hovered && !box.selected;
      ctx.fillStyle = box.selected ? JACKET : hovered ? VALUE_HOVER : '#fff';
      ctx.fillRect(x, y + 1, box.width, GRID - 3);
      ctx.strokeStyle = box.selected || hovered ? JACKET : INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 1.5, box.width - 1, GRID - 4);
      ctx.fillStyle = box.selected ? '#fff' : INK;
      if (box.bar) {
        // (a barline narrower than its picture has none: addMetaValue's empty QGraphicsPixmapItem)
        const picture = box.picture ? BARLINE_PICTURES[box.bar] : undefined;
        for (let line = 0; picture && line < picture.length; line += 1) {
          for (let dot = 0; dot < picture[line].length; dot += 1) if (picture[line][dot] === '#') ctx.fillRect(x + 2 + dot, y + 3 + line, 1, 1);
        }
      } else {
        ctx.fillText(this.fitted(box.text, box.width), x + TEXT_MARGIN, y + GRID / 2);
      }
    }

    // The Measures row: 1 and every 5th measure at the width of 20 (measureMeta: each one when wider, every 10th when
    // narrower), in its middle
    ctx.font = NUMBER_FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = INK_SOFT;
    const every = numberedEvery(gw);
    for (let column = first; column <= last; column += 1) {
      if (!isNumbered(column, every)) continue;
      const text = this.irregular.has(column) ? '( )' : String(data.measures[column]);
      const middle = column * gw + gw / 2;
      // (none that would end past the grid)
      if (middle + ctx.measureText(text).width / 2 > columns * gw) continue;
      ctx.fillText(text, middle - left, (metas - 1) * GRID + GRID / 2);
    }
    ctx.textAlign = 'start';

    // The lasso (Shift and a drag: a rectangle in the selection's blue)
    const press = this.pressed;
    if (press?.mode === 'lasso') {
      const x = Math.min(press.from.x, press.to.x) - left;
      const y = Math.min(press.from.y, press.to.y) - top;
      const w = Math.abs(press.to.x - press.from.x);
      const h = Math.abs(press.to.y - press.from.y);
      ctx.fillStyle = LASSO;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = JACKET;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
    }
  }

  private local(event: MouseEvent): { x: number; y: number; inside: boolean } {
    const rect = this.scroller.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return { x, y, inside: x >= 0 && y >= 0 && x < this.scroller.clientWidth && y < this.scroller.clientHeight };
  }

  private hitOf(event: MouseEvent): TimelineHit | null {
    const data = this.data;
    if (!data) return null;
    const { x, y, inside } = this.local(event);
    if (!inside) return null;
    return hitAt(x + this.scroller.scrollLeft, y, this.scroller.scrollTop, data, this.boxes, this.gridWidth, metaCount(this.metaView));
  }

  private pressAt(event: MouseEvent): void {
    const hit = this.hitOf(event);
    if (!hit) return;
    // (the modifiers as the desktop reads them: Shift alone or Ctrl alone)
    const ctrl = event.ctrlKey || event.metaKey;
    const modifiers = event.shiftKey && !ctrl ? 1 : ctrl && !event.shiftKey ? 2 : 0;
    switch (hit.kind) {
      case 'meta':
        if (!hit.pressable) return;
        // (Timeline::mousePressEvent: the grid back to its top)
        this.scroller.scrollTop = 0;
        this.host.press(`meta ${hit.index}`, 0);
        break;
      case 'measures':
        this.host.press(`measures ${hit.column}`, 0);
        break;
      case 'cell':
        this.host.press(`cell ${hit.column} ${hit.staff}`, modifiers);
        break;
      case 'metaRows':
        break;
      case 'none':
        this.host.press('none', 0);
        break;
    }
  }

  private pointerDown(event: PointerEvent): void {
    this.pointerType = event.pointerType;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !this.local(event).inside) return;
    this.pressAt(event);
    // (Timeline::_mousePressed: a move then drags the rows, or with Shift draws the lasso)
    const s = this.scroller;
    const at = this.local(event);
    const from = { x: at.x + s.scrollLeft, y: at.y + s.scrollTop };
    this.pressed = { id: event.pointerId, x: event.clientX, y: event.clientY, scrollLeft: s.scrollLeft, scrollTop: s.scrollTop, mode: 'press', from, to: from };
    s.setPointerCapture(event.pointerId);
    this.setHovered(-1);
  }

  private pointerMove(event: PointerEvent): void {
    const press = this.pressed;
    if (!press || press.id !== event.pointerId) {
      this.hover(event);
      return;
    }
    const s = this.scroller;
    if (press.mode === 'press') {
      if (event.shiftKey) {
        // (slight wiggle room for the selection, as the score's)
        if (Math.abs(event.clientX - press.x) <= 2 && Math.abs(event.clientY - press.y) <= 2) return;
        press.mode = 'lasso';
        this.host.press('none', 0);
      } else {
        press.mode = 'drag';
        s.style.cursor = 'move';
      }
    }
    if (press.mode === 'lasso') {
      const at = this.local(event);
      press.to = { x: at.x + s.scrollLeft, y: at.y + s.scrollTop };
      this.schedule();
    } else {
      s.scrollLeft = press.scrollLeft - (event.clientX - press.x);
      s.scrollTop = press.scrollTop - (event.clientY - press.y);
    }
  }

  private pointerUp(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.id === event.pointerId && press.mode === 'lasso' && this.data) {
      // (mouseReleaseEvent: the measures the lasso meets, from its top left one to its bottom right one)
      const cells = lassoCells(press.from.x, press.from.y, press.to.x, press.to.y, this.data, this.gridWidth, metaCount(this.metaView));
      if (cells) this.host.press(`lasso ${cells.join(' ')}`, 0);
    }
    this.pointerEnd(event);
  }

  private pointerEnd(event: PointerEvent): void {
    if (this.pressed?.id !== event.pointerId) return;
    const lasso = this.pressed.mode === 'lasso';
    this.pressed = null;
    this.scroller.style.cursor = '';
    if (lasso) this.schedule();
    this.hover(event);
  }

  /** Ctrl and the wheel (Timeline::wheelEvent): the measures one pixel wider or narrower, the point under the mouse
   *  kept where it is. */
  private wheel(event: WheelEvent): void {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    this.zoomTo(this.gridWidth + (event.deltaY < 0 ? 1 : -1), event.clientX);
  }

  private zoomTo(width: number, clientX: number): void {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, width));
    if (next === this.gridWidth || !this.data) return;
    const s = this.scroller;
    const at = clientX - s.getBoundingClientRect().left;
    const before = s.scrollLeft + at;
    const total = this.data.measures.length * this.gridWidth;
    this.gridWidth = next;
    this.hovered = -1;
    this.layout();
    s.scrollLeft = (total ? (before / total) * this.data.measures.length * next : 0) - at;
    this.schedule();
  }

  /** The mouse over the rows, no button down: the value under it comes on top, lighter (mouseOver); the cursor says a
   *  hidden part's measures take no press (cursorIsOn's "invalid"); the tooltip of what it is over. */
  private hover(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const hit = this.hitOf(event);
    const data = this.data;
    let tip = '';
    let hovered = -1;
    if (hit && data && hit.kind === 'cell') {
      const word = TIMELINE_TEXTS.measure[lang];
      tip = `${word.charAt(0)} ${data.measures[hit.column]}, ${data.staves[hit.staff]?.[0] ?? ''}`;
    } else if (hit && hit.kind === 'meta') {
      hovered = this.boxes.findIndex((b) => b.index === hit.index);
      const box = this.boxes[hovered];
      if (box) tip = box.tip || (box.text === '?' && box.row === 3 ? TIMELINE_TEXTS.customKey[lang] : box.text);
    }
    if (this.scroller.title !== tip) this.scroller.title = tip;
    const invalid = hit?.kind === 'cell' && data?.staves[hit.staff]?.[1] === false;
    this.scroller.style.cursor = invalid ? 'not-allowed' : '';
    this.setHovered(hovered);
  }
  private setHovered(index: number): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.schedule();
  }

  /** A drag of the mouse on the staves' names scrolls them, and the grid (TRowLabels::mouseMoveEvent's _dragging). */
  private dragNames(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
    const box = event.currentTarget as HTMLElement;
    const y = event.clientY;
    const top = this.scroller.scrollTop;
    box.setPointerCapture(event.pointerId);
    box.style.cursor = 'move';
    const move = (e: PointerEvent) => (this.scroller.scrollTop = top - (e.clientY - y));
    const end = () => {
      box.style.cursor = '';
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', end);
      box.removeEventListener('pointercancel', end);
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
  }

  // --- The band's height: its top edge (and, for a finger, its head) dragged, or the edge's arrows

  /** The heights the rows can have: at least the meta rows and a staff (Timeline::drawGrid's setMinimumHeight), at most
   *  three fifths of the window; first the meta rows and three staves (two on a phone). */
  private heights(): { min: number; max: number; first: number } {
    const rows = metaCount(this.metaView) * GRID + SEPARATOR;
    const min = rows + GRID + BODY_EXTRA;
    const max = Math.max(min, Math.round(window.innerHeight * 0.6));
    return { min, max, first: rows + (narrow.matches ? 2 : 3) * GRID + BODY_EXTRA };
  }

  private applyHeight(): void {
    const { min, max, first } = this.heights();
    const height = Math.min(max, Math.max(min, this.height ?? first));
    this.body.style.height = `${height}px`;
    this.grip.setAttribute('aria-valuemin', String(min));
    this.grip.setAttribute('aria-valuemax', String(max));
    this.grip.setAttribute('aria-valuenow', String(height));
  }

  private setHeight(height: number): void {
    this.height = Math.round(height);
    this.applyHeight();
  }

  private resizeEvents(head: HTMLElement): void {
    const start = (event: PointerEvent, from: HTMLElement) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const y = event.clientY;
      const height = this.body.offsetHeight;
      from.setPointerCapture(event.pointerId);
      this.el.classList.add('tl-resizing');
      const move = (e: PointerEvent) => this.setHeight(height - (e.clientY - y));
      const end = () => {
        this.el.classList.remove('tl-resizing');
        from.removeEventListener('pointermove', move);
        from.removeEventListener('pointerup', end);
        from.removeEventListener('pointercancel', end);
        if (this.height !== null) localStorage.setItem(HEIGHT_KEY, String(this.body.offsetHeight));
      };
      from.addEventListener('pointermove', move);
      from.addEventListener('pointerup', end);
      from.addEventListener('pointercancel', end);
    };
    this.grip.addEventListener('pointerdown', (event) => start(event, this.grip));
    // (a finger or a pen also by the head, the grip being thin)
    head.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' && !(event.target as HTMLElement).closest('button')) start(event, head);
    });
    this.grip.addEventListener('keydown', (event) => {
      const { min, max } = this.heights();
      const now = this.body.offsetHeight;
      const to = { ArrowUp: now + GRID, ArrowDown: now - GRID, Home: min, End: max }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      this.setHeight(to);
      localStorage.setItem(HEIGHT_KEY, String(this.body.offsetHeight));
    });
  }
}

/** Two fingers' spread sideways (a pinch sets the measures' width by it, about the point between them). */
const spread = (touches: TouchList): number => Math.max(1, Math.abs(touches[0].clientX - touches[1].clientX));

function iconButton(icon: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'b ic';
  button.title = label;
  button.setAttribute('aria-label', label);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${icon}`);
  svg.append(use);
  button.append(svg);
  return button;
}
