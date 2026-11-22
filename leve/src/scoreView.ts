// The score's pages, one canvas each, in a scrolling row or column (the stylesheet decides). Only the pages in view
// and their neighbours are drawn; a page that scrolls far away gives its canvas memory back. Zooming redraws at
// the new size.
import { drawPage, loadImages, type DrawPage } from './draw';
import type { LoopMarker, PageSize, PlayCursor } from './protocol';

/** CSS pixels per engine unit at 100%: the engine's unit is 1/360 inch, CSS has 96 pixels per inch. */
export const CSS_PX_PER_UNIT = 96 / 360;
/** The most pixels one page's canvas may hold (64 MB of memory); past that the page is drawn a little coarser. */
const MAX_CANVAS_PIXELS = 16_000_000;
/** How many pages' draw commands are kept, so scrolling back or zooming doesn't ask the engine again. */
const KEPT_PAGES = 12;
/** How many pages are asked from the engine at once. */
const IN_FLIGHT = 2;

interface Slot {
  index: number;
  size: PageSize;
  canvas: HTMLCanvasElement;
  near: boolean;
  /** Canvas pixels per engine unit of what is drawn now, or 0 when nothing is. */
  drawnScale: number;
  loading: boolean;
}

export class ScoreView {
  readonly pages: HTMLElement;
  private slots: Slot[] = [];
  private readonly kept = new Map<number, DrawPage>();
  private observer: IntersectionObserver | null = null;
  private inFlight = 0;
  private scheduled = false;
  private generation = 0;
  private zoomValue = 1;
  /** The playback cursor: a bar over the page it is on, shown while the score plays. */
  private readonly cursorEl = document.createElement('div');
  private cursor: PlayCursor | null = null;
  /** When the user last scrolled by hand: the view does not follow the cursor right after. */
  private userScrolled = 0;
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

  private readonly scroller: HTMLElement;
  private readonly load: (index: number) => Promise<DrawPage>;
  private readonly onDrawn: (index: number, canvas: HTMLCanvasElement) => void;

  private readonly label: (index: number, count: number) => string;

  constructor(
    scroller: HTMLElement,
    load: (index: number) => Promise<DrawPage>,
    onDrawn: (index: number, canvas: HTMLCanvasElement) => void = () => {},
    label: (index: number, count: number) => string = (index, count) => `Page ${index + 1} of ${count}`,
  ) {
    this.scroller = scroller;
    this.label = label;
    this.load = load;
    this.onDrawn = onDrawn;
    this.pages = document.createElement('div');
    this.pages.className = 'pages';
    scroller.append(this.pages);
    this.cursorEl.className = 'play-cursor';
    this.cursorEl.hidden = true;
    for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const) {
      scroller.addEventListener(type, () => (this.userScrolled = performance.now()), { passive: true });
    }
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => this.redrawAll(), { once: true });
  }

  get zoom(): number {
    return this.zoomValue;
  }

  get pageCount(): number {
    return this.slots.length;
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
      this.slots.push({ index, size, canvas, near: false, drawnScale: 0, loading: false });
      this.observer!.observe(canvas);
    });
    this.layout();
  }

  clear(): void {
    this.generation += 1;
    this.observer?.disconnect();
    this.observer = null;
    this.slots = [];
    this.kept.clear();
    this.inFlight = 0;
    this.pages.replaceChildren();
    this.cursor = null;
    this.cursorEl.hidden = true;
    this.loop = [null, null];
    for (const el of this.loopEls) el.hidden = true;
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
    const c = this.cursorEl;
    const left = c.offsetLeft;
    const top = c.offsetTop;
    const marginX = Math.min(48, s.clientWidth / 8);
    if (left < s.scrollLeft + marginX || left + c.offsetWidth > s.scrollLeft + s.clientWidth - marginX) {
      s.scrollLeft = left - s.clientWidth * 0.15;
    }
    if (top < s.scrollTop || top + c.offsetHeight > s.scrollTop + s.clientHeight) {
      // The whole system when it fits; its top otherwise.
      s.scrollTop = c.offsetHeight < s.clientHeight ? top - (s.clientHeight - c.offsetHeight) / 2 : top - 16;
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
    style.left = `${slot.canvas.offsetLeft + this.cursor.x * scale}px`;
    style.top = `${slot.canvas.offsetTop + this.cursor.y * scale}px`;
    style.width = `${Math.max(2, this.cursor.w * scale)}px`;
    style.height = `${this.cursor.h * scale}px`;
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
    this.zoomValue = zoom;
    this.layout();
    s.scrollLeft = fx * s.scrollWidth - ax;
    s.scrollTop = fy * s.scrollHeight - ay;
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
    this.placeCursor();
    this.placeLoop();
  }

  /** The engine laid the score out again (as after a video export, item L6g): each page is asked for again. */
  reload(): void {
    this.kept.clear();
    for (const slot of this.slots) slot.drawnScale = 0;
    this.schedule();
  }

  private redrawAll(): void {
    for (const slot of this.slots) slot.drawnScale = 0;
    this.schedule();
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => this.redrawAll(), { once: true });
  }

  private scaleOf(slot: Slot): number {
    const scale = CSS_PX_PER_UNIT * this.zoomValue * devicePixelRatio;
    const pixels = slot.size.width * slot.size.height * scale * scale;
    return pixels > MAX_CANVAS_PIXELS ? scale * Math.sqrt(MAX_CANVAS_PIXELS / pixels) : scale;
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
      if (!slot.near && slot.drawnScale) {
        slot.canvas.width = 0;
        slot.canvas.height = 0;
        slot.drawnScale = 0;
        delete slot.canvas.dataset.drawn;
      }
    }
    // Pages near the view are drawn, the ones nearest the middle first.
    const s = this.scroller;
    const mx = s.scrollLeft + s.clientWidth / 2;
    const my = s.scrollTop + s.clientHeight / 2;
    const distance = (c: HTMLCanvasElement) =>
      Math.hypot(c.offsetLeft + c.offsetWidth / 2 - mx, c.offsetTop + c.offsetHeight / 2 - my);
    const wanted = this.slots
      .filter((slot) => slot.near && slot.drawnScale !== this.scaleOf(slot))
      .sort((a, b) => distance(a.canvas) - distance(b.canvas));
    for (const slot of wanted) {
      const page = this.kept.get(slot.index);
      if (page) {
        this.draw(slot, page);
      } else if (!slot.loading && this.inFlight < IN_FLIGHT) {
        this.fetch(slot);
      }
    }
  }

  private fetch(slot: Slot): void {
    const generation = this.generation;
    slot.loading = true;
    this.inFlight += 1;
    this.load(slot.index)
      .then((page) => {
        if (generation !== this.generation) return;
        this.keep(slot.index, page);
      })
      .catch((error: unknown) => console.error(`page ${slot.index + 1}:`, error))
      .finally(() => {
        if (generation !== this.generation) return;
        slot.loading = false;
        this.inFlight -= 1;
        this.schedule();
      });
  }

  private keep(index: number, page: DrawPage): void {
    this.kept.delete(index);
    this.kept.set(index, page);
    for (const old of this.kept.keys()) {
      if (this.kept.size <= KEPT_PAGES) break;
      if (!this.slots[old]?.near) this.kept.delete(old);
    }
  }

  private draw(slot: Slot, page: DrawPage): void {
    // Most recently used goes last, so it is the last to be dropped.
    this.kept.delete(slot.index);
    this.kept.set(slot.index, page);
    const scale = this.scaleOf(slot);
    const canvas = slot.canvas;
    canvas.width = Math.round(slot.size.width * scale);
    canvas.height = Math.round(slot.size.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!drawPage(ctx, page, scale)) {
      // An SVG image's pattern tiles made at this zoom (item L4w3), then the page drawn again with them.
      void loadImages(page, scale).then(() => {
        if (slot.drawnScale === scale && this.kept.get(slot.index) === page && slot.canvas === canvas) this.draw(slot, page);
      });
    }
    slot.drawnScale = scale;
    canvas.dataset.drawn = String(scale);
    this.onDrawn(slot.index, canvas);
  }
}
