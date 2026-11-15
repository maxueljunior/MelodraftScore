// The score's pages, one canvas each, in a scrolling column. Only the pages in view and their neighbours are
// drawn; a page that scrolls far away gives its canvas memory back. Zooming redraws at the new size.
import { drawPage, type DrawPage } from './draw';
import type { PageSize } from './protocol';

/** CSS pixels per engine unit at 100%: the engine's unit is 1/360 inch, CSS has 96 pixels per inch. */
const CSS_PX_PER_UNIT = 96 / 360;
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

  private readonly scroller: HTMLElement;
  private readonly load: (index: number) => Promise<DrawPage>;
  private readonly onDrawn: (index: number) => void;

  constructor(scroller: HTMLElement, load: (index: number) => Promise<DrawPage>, onDrawn: (index: number) => void = () => {}) {
    this.scroller = scroller;
    this.load = load;
    this.onDrawn = onDrawn;
    this.pages = document.createElement('div');
    this.pages.className = 'pages';
    scroller.append(this.pages);
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => this.redrawAll(), { once: true });
  }

  get zoom(): number {
    return this.zoomValue;
  }

  /** Shows a new score, with the size of each page; its pages are asked from `load` as they come into view. */
  show(sizes: PageSize[]): void {
    this.clear();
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
      // A screen above and below: the neighbours are ready before they scroll in.
      { root: this.scroller, rootMargin: '100% 0px' },
    );
    sizes.forEach((size, index) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'page';
      canvas.dataset.index = String(index);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Página ${index + 1} de ${sizes.length}`);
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
  }

  /** Changes the zoom (1 is 100%), keeping the middle of the view where it was. */
  setZoom(zoom: number): void {
    if (zoom === this.zoomValue) return;
    const s = this.scroller;
    const fx = (s.scrollLeft + s.clientWidth / 2) / Math.max(1, s.scrollWidth);
    const fy = (s.scrollTop + s.clientHeight / 2) / Math.max(1, s.scrollHeight);
    this.zoomValue = zoom;
    this.layout();
    s.scrollLeft = fx * s.scrollWidth - s.clientWidth / 2;
    s.scrollTop = fy * s.scrollHeight - s.clientHeight / 2;
    this.schedule();
  }

  private layout(): void {
    for (const slot of this.slots) {
      slot.canvas.style.width = `${slot.size.width * CSS_PX_PER_UNIT * this.zoomValue}px`;
      slot.canvas.style.height = `${slot.size.height * CSS_PX_PER_UNIT * this.zoomValue}px`;
    }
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
    const middle = this.scroller.scrollTop + this.scroller.clientHeight / 2;
    const wanted = this.slots
      .filter((slot) => slot.near && slot.drawnScale !== this.scaleOf(slot))
      .sort((a, b) => Math.abs(a.canvas.offsetTop - middle) - Math.abs(b.canvas.offsetTop - middle));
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
    drawPage(ctx, page, scale);
    slot.drawnScale = scale;
    canvas.dataset.drawn = String(scale);
    this.onDrawn(slot.index);
  }
}
