// View > Navigator (item L10n of docs/LEVE.md), downloaded when it first opens: the desktop's NotationNavigator, the
// whole notation small in a band under the score (or, with the pages in a column, beside it: the desktop follows
// Preferences > Canvas > Scroll pages, NotationView.qml's SplitView; here the continuous views go by their own way, a
// row or a column, on any screen), with the part of it the score's view shows in a
// rectangle (NotationNavigatorCursorView). Pressing outside the rectangle brings the view's middle there, and dragging
// moves the view (NotationNavigator::mousePressEvent and mouseMoveEvent); the wheel does nothing. The band scrolls by
// itself only to keep the rectangle in sight (moveCanvasToRect). Its pages are drawn as the desktop paints them there,
// as printing (its view is read-only), by a ScoreView of its own: only the pages near its view, and the one page of a
// continuous view by the part of it near its view (item L10m5); in the page view each page has its number over it, in
// big grey figures (paintPageNumbers).
import './navigator.css';
import { CSS_PX_PER_UNIT, type PagesChange, type Region, ScoreView } from './scoreView';
import type { DrawPage } from './draw';
import { mapPoint, scrollToShow, type Point } from './navigatorLayout';

/** NotationView.qml: the navigator's SplitView.preferredHeight and preferredWidth, in pixels. */
const NAVIGATOR_SIZE = 100;
/** NotationNavigator::paintPageNumbers: a QFont of 2000 points, in the page's units (1/360 inch at the painter's 96 dpi). */
const PAGE_NUMBER_UNITS = (2000 * 96) / 72;
/** A change of the score's pages is drawn in the band once the edits stop for this long: the band is small, and the
 *  one page of a continuous view drawn again would slow each note typed (item L10m5). */
const RELOAD_DELAY_MS = 250;

export interface NavigatorHost {
  /** The score's view, whose pages and view the band follows. */
  main: ScoreView;
  /** A page's draw commands as the Navigator draws them (as printing), or of `region` of it. */
  load: (index: number, region?: Region) => Promise<DrawPage>;
  /** Whether the notation is in a continuous view whose one page is asked for by parts (as the score's view). */
  regionWanted: () => boolean;
  /** Whether the notation is in the page view (only there the pages have their numbers). */
  pageView: () => boolean;
  /** Whether the notation goes down a column (the band is then beside the score) rather than along a row. */
  column: () => boolean;
  /** The band's name (the action's title). */
  name: string;
}

export class Navigator {
  readonly el = document.createElement('div');
  private readonly box = document.createElement('div');
  private readonly cursorEl = document.createElement('div');
  private readonly numbers = document.createElement('div');
  private readonly view: ScoreView;
  private readonly host: NavigatorHost;
  private stopWatching: (() => void) | null = null;
  private open = false;
  /** The rectangle in the band's content, in CSS pixels; null when the view shows none of the pages. */
  private cursor: { left: number; top: number; width: number; height: number } | null = null;
  private drag: { id: number; last: Point } | null = null;
  private scheduled = false;
  private reloadTimer = 0;
  private reloadPages: Set<number> | 'all' | null = null;
  private readonly resizeWatch = new ResizeObserver(() => this.fit());
  private readonly onMainScroll = () => this.schedule();

  constructor(host: NavigatorHost) {
    this.host = host;
    this.el.className = 'navigator score-only';
    // (a picture of the score moved by the pointer: the score's own view reads the same, and its keys move it; the
    // name says what it is under the pointer)
    this.el.setAttribute('aria-hidden', 'true');
    this.el.title = host.name;
    this.el.hidden = true;
    this.box.className = 'nav-view';
    this.cursorEl.className = 'nav-cursor';
    this.cursorEl.hidden = true;
    this.numbers.className = 'nav-numbers';
    this.el.append(this.box);
    this.view = new ScoreView(this.box, (index, region) => host.load(index, region));
    this.view.pages.classList.add('nav-pages');
    this.view.regionWanted = host.regionWanted;
    this.box.append(this.numbers, this.cursorEl);
    this.box.addEventListener('pointerdown', (event) => this.press(event));
    this.box.addEventListener('pointermove', (event) => this.move(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.box.addEventListener(type, (event) => {
        if (this.drag?.id === event.pointerId) this.endDrag();
      });
    }
    // (NotationNavigator::wheelEvent does nothing: the band's box is not scrolled by the user, navigator.css's overflow)
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Whether the band is open under the score (and not beside it). */
  get under(): boolean {
    return this.open && this.el.dataset.orientation === 'horizontal';
  }

  /** Shows or hides the band. Hidden, it lets go its pages' drawings and stops following the score. */
  setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.el.hidden = !open;
    this.orientationChanged();
    if (!open) {
      this.stopWatching?.();
      this.stopWatching = null;
      this.host.main.scrollBox.removeEventListener('scroll', this.onMainScroll);
      this.resizeWatch.disconnect();
      clearTimeout(this.reloadTimer);
      this.reloadPages = null;
      this.endDrag();
      this.view.clear();
      this.placeNumbers();
      this.cursor = null;
      this.cursorEl.hidden = true;
      document.documentElement.style.removeProperty('--nav-size');
      return;
    }
    document.documentElement.style.setProperty('--nav-size', `${NAVIGATOR_SIZE}px`);
    this.stopWatching = this.host.main.watch((change) => this.followMain(change));
    this.host.main.scrollBox.addEventListener('scroll', this.onMainScroll, { passive: true });
    this.resizeWatch.observe(this.box);
    this.resizeWatch.observe(this.host.main.scrollBox);
    this.showPages();
  }

  /** The pages lie in a row or a column now (Preferences > Canvas, or the screen's width): the band goes under the
   *  score or beside it (NotationNavigator::initOrientation: and its view starts at the first page). */
  orientationChanged(): void {
    // (on the root: the score's box makes room for the band, navigator.css)
    const root = document.documentElement;
    if (!this.open) {
      delete root.dataset.navigator;
      return;
    }
    const orientation = this.host.column() ? 'vertical' : 'horizontal';
    root.dataset.navigator = orientation;
    if (this.el.dataset.orientation === orientation) return;
    this.el.dataset.orientation = orientation;
    this.view.pages.dataset.orientation = orientation;
    this.box.scrollLeft = 0;
    this.box.scrollTop = 0;
    this.fit();
  }

  private followMain(change: PagesChange): void {
    switch (change.kind) {
      case 'show':
        this.showPages();
        break;
      case 'clear':
        clearTimeout(this.reloadTimer);
        this.reloadPages = null;
        this.view.clear();
        this.placeNumbers();
        this.schedule();
        break;
      case 'reload':
        this.reloadLater(change.pages);
        break;
      case 'resize':
        this.view.resize(this.host.main.sizes);
        this.fit();
        break;
      case 'layout':
        this.schedule();
        break;
    }
  }

  /** The score's pages again (another notation, or the view mode): all drawn anew at the band's scale. */
  private showPages(): void {
    clearTimeout(this.reloadTimer);
    this.reloadPages = null;
    // (the view mode may have changed: the band under or beside the score)
    this.orientationChanged();
    const sizes = this.host.main.sizes;
    this.box.scrollLeft = 0;
    this.box.scrollTop = 0;
    if (!sizes.length) {
      this.view.clear();
    } else {
      this.view.show(sizes, this.scaling());
    }
    this.placeNumbers();
    this.schedule();
  }

  /** Pages to draw again (all without `pages`), once the edits stop for RELOAD_DELAY_MS. */
  private reloadLater(pages?: number[]): void {
    if (!pages) this.reloadPages = 'all';
    else if (this.reloadPages !== 'all') {
      this.reloadPages ??= new Set();
      for (const page of pages) this.reloadPages.add(page);
    }
    clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      const pages = this.reloadPages;
      this.reloadPages = null;
      if (!pages || !this.open) return;
      this.view.reload(pages === 'all' ? undefined : [...pages]);
    }, RELOAD_DELAY_MS);
  }

  /** NotationNavigator::rescaleIfVisible: the last page as high as the band (pages in a row) or as wide (in a column). */
  private scaling(): number {
    const sizes = this.host.main.sizes;
    const last = sizes[sizes.length - 1];
    if (!last) return 1;
    const column = this.host.column();
    const room = column ? this.box.clientWidth : this.box.clientHeight;
    const extent = (column ? last.width : last.height) * CSS_PX_PER_UNIT;
    return room > 0 && extent > 0 ? room / extent : 1;
  }

  /** The band changed size, or the pages theirs: the scale again. */
  private fit(): void {
    if (!this.open || !this.view.pageCount) {
      this.schedule();
      return;
    }
    const scaling = this.scaling();
    if (Math.abs(scaling - this.view.zoom) > 1e-9) this.view.setZoom(scaling, { x: 0, y: 0 });
    this.placeNumbers();
    this.schedule();
  }

  /** NotationNavigator::paintPageNumbers: in the page view, each page's number in the middle of it, grey. */
  private placeNumbers(): void {
    const boxes = this.open && this.host.pageView() ? this.view.pageBoxes() : [];
    while (this.numbers.childElementCount > boxes.length) this.numbers.lastElementChild!.remove();
    const size = PAGE_NUMBER_UNITS * CSS_PX_PER_UNIT * this.view.zoom;
    boxes.forEach((box, index) => {
      const number = (this.numbers.children[index] as HTMLElement | undefined) ?? this.numbers.appendChild(document.createElement('span'));
      number.textContent = String(index + 1);
      const style = number.style;
      style.left = `${box.left}px`;
      style.top = `${box.top}px`;
      style.width = `${box.width}px`;
      style.height = `${box.height}px`;
      style.fontSize = `${size}px`;
    });
  }

  private schedule(): void {
    if (this.scheduled || !this.open) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.placeCursor();
    });
  }

  /** NotationNavigator::setCursorRect: the score's view on the band's pages, and the band's view moved to show it. */
  private placeCursor(): void {
    const main = this.host.main;
    const from = main.pageBoxes();
    const to = this.view.pageBoxes();
    if (!from.length || from.length !== to.length) {
      this.cursor = null;
      this.cursorEl.hidden = true;
      return;
    }
    const column = this.host.column();
    const s = main.scrollBox;
    const a = mapPoint(s.scrollLeft, s.scrollTop, from, to, column);
    const b = mapPoint(s.scrollLeft + s.clientWidth, s.scrollTop + s.clientHeight, from, to, column);
    // (notationContentRect: the pages' boxes together)
    const left = Math.min(...to.map((box) => box.left));
    const top = Math.min(...to.map((box) => box.top));
    const right = Math.max(...to.map((box) => box.left + box.width));
    const bottom = Math.max(...to.map((box) => box.top + box.height));
    const x0 = Math.max(a.x, left);
    const y0 = Math.max(a.y, top);
    const x1 = Math.min(b.x, right);
    const y1 = Math.min(b.y, bottom);
    if (x1 <= x0 || y1 <= y0) {
      this.cursor = null;
      this.cursorEl.hidden = true;
      return;
    }
    this.cursor = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
    const style = this.cursorEl.style;
    style.transform = `translate(${x0}px, ${y0}px)`;
    style.width = `${x1 - x0}px`;
    style.height = `${y1 - y0}px`;
    this.cursorEl.hidden = false;
    const box = this.box;
    if (column) {
      const dy = scrollToShow(box.scrollTop, box.clientHeight, y0, y1, top, bottom);
      if (dy) box.scrollTop += dy;
    } else {
      const dx = scrollToShow(box.scrollLeft, box.clientWidth, x0, x1, left, right);
      if (dx) box.scrollLeft += dx;
    }
  }

  /** A point of the event in the band's content (toLogical, in CSS pixels). */
  private pointOf(event: PointerEvent): Point {
    const rect = this.box.getBoundingClientRect();
    return { x: event.clientX - rect.left - this.box.clientLeft + this.box.scrollLeft, y: event.clientY - rect.top - this.box.clientTop + this.box.scrollTop };
  }

  private press(event: PointerEvent): void {
    if (event.button !== 0 || !this.view.pageCount) return;
    event.preventDefault();
    this.box.setPointerCapture(event.pointerId);
    const point = this.pointOf(event);
    this.drag = { id: event.pointerId, last: point };
    this.box.classList.add('dragging');
    const cursor = this.cursor;
    if (cursor && point.x >= cursor.left && point.x <= cursor.left + cursor.width && point.y >= cursor.top && point.y <= cursor.top + cursor.height) return;
    // The view's middle at the point pressed
    const s = this.host.main.scrollBox;
    const target = mapPoint(point.x, point.y, this.view.pageBoxes(), this.host.main.pageBoxes(), this.host.column());
    s.scrollTo({ left: target.x - s.clientWidth / 2, top: target.y - s.clientHeight / 2, behavior: 'instant' });
  }

  private move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const point = this.pointOf(event);
    // (moveNotationRequested: the pointer's move, in the score's units, moves the view as much)
    const ratio = this.host.main.zoom / this.view.zoom;
    const s = this.host.main.scrollBox;
    s.scrollBy({ left: (point.x - drag.last.x) * ratio, top: (point.y - drag.last.y) * ratio, behavior: 'instant' });
    drag.last = point;
  }

  private endDrag(): void {
    if (!this.drag) return;
    if (this.box.hasPointerCapture(this.drag.id)) this.box.releasePointerCapture(this.drag.id);
    this.drag = null;
    this.box.classList.remove('dragging');
  }
}
