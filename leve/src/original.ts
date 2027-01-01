// The original next to the score (item L23n of docs/LEVE.md): the photos or the PDF a score was converted from, in a
// pane beside the score (under it on a tablet held upright and on a phone), to compare and correct. The measure selected
// in the score is marked in the image and brought into view, and a measure pressed in the image is selected in the
// score, by the positions the converter wrote (originalPlaces.ts); a score without them shows the pages alone.
// Downloaded when a photo or a PDF has been converted; the pages are read or drawn only near what is in view, and the
// files live with the score's tab, in memory.
import './original.css';
import { pagesText } from './convertRules';
import { ot } from './originalTexts';
import type { FollowedData, Links } from './followed';
import { placeAt, readPlaces, shapesOf, type Places, type Quad } from './originalPlaces';
import type { PdfAnswer, PdfRequest } from './pdfPages.worker';
import { pieceMissing } from './pieces';

/** The original of a score, kept with its tab. */
export interface Original {
  files: File[];
  kind: 'pdf' | 'image';
  /** The pages these are in the longer PDF they were chosen from, from 0 (item L43). */
  pages?: number[];
  /** The pages, by their place in the file, that gave the score no music (item L80). */
  empty?: number[];
  open: boolean;
  zoom: number;
  scroll: [left: number, top: number];
  /** Read from the MusicXML the first time; null when it has no positions. */
  places?: Places | null;
}
const placesOf = (xml: ArrayBuffer, kind: 'pdf' | 'image', count: number): Places | null =>
  readPlaces(new TextDecoder().decode(xml), kind === 'image' && count === 1);
/** `xml`: the score as the converter wrote it, before fitSystems.ts changed its line breaks, which say where the systems
 *  of the original begin. */
export const makeOriginal = (files: File[], kind: 'pdf' | 'image', xml?: ArrayBuffer, pages?: number[], empty?: number[]): Original => ({
  files,
  kind,
  pages,
  empty,
  places: xml && placesOf(xml, kind, files.length),
  open: true,
  zoom: 1,
  scroll: [0, 0],
});

export interface OriginalHost {
  /** The score's measures and what is selected (the Timeline's), or null when it is not the one shown. */
  load(): Promise<FollowedData | null>;
  press(measure: number, staff: number): void;
  close(): void;
}

interface Sheet {
  el: HTMLElement;
  marks: SVGSVGElement;
  shown: boolean;
  url?: string;
  canvas?: HTMLCanvasElement;
  /** The width it was drawn at. */
  drawn: number;
  /** Quarters it is turned, counterclockwise (item L23o3), and its width by its height as it came. */
  turn: number;
  shape: number;
}

/** The pane's part of the space it shares with the score, in percent. */
const SHARE_KEY = 'leve.originalShare';
const [LEAST, MOST] = [25, 75];
const [MIN_ZOOM, MAX_ZOOM] = [1, 6];
const STEP = 1.25;
/** Where the pane is under the score, and not beside it (original.css has the same). */
const stacked = matchMedia('(max-width: 600px), (max-width: 1100px) and (orientation: portrait)');
const SVG = 'http://www.w3.org/2000/svg';
/** The mouse moved less than this is a press and not a drag. */
const STILL = 5;

export class OriginalPane {
  readonly el = document.createElement('section');
  private readonly name = document.createElement('span');
  private readonly hint = document.createElement('p');
  private readonly note = document.createElement('p');
  private readonly view = document.createElement('div');
  private readonly grip = document.createElement('div');
  private readonly less: HTMLButtonElement;
  private readonly fit: HTMLButtonElement;
  private readonly more: HTMLButtonElement;
  private original: Original | null = null;
  /** Which measure of the original each measure of the score is, when it was last marked. */
  private links: Links | null = null;
  /** The score had the staves of the image then, in their order. */
  private same = false;
  private sheets: Sheet[] = [];
  private near: IntersectionObserver | null = null;
  private worker: Worker | null = null;
  /** The pages asked of the worker, by their number. */
  private readonly asked = new Map<number, Sheet>();
  private count = 0;
  private share = 50;
  private redraw = 0;
  private loading = false;
  private again = false;
  /** The press that asked for the selection was in the image: it does not move. */
  private pressed = false;
  private marked = '';
  private taught = false;
  /** The page to go to once they are there (item L80). */
  private wanted: number | null = null;
  private readonly host: OriginalHost;

  constructor(host: OriginalHost) {
    this.host = host;
    this.el.className = 'original score-only';
    this.el.id = 'original';
    this.el.hidden = true;
    this.el.setAttribute('aria-labelledby', 'original-title');
    const head = document.createElement('div');
    head.className = 'or-head';
    const title = document.createElement('h2');
    title.id = 'original-title';
    title.textContent = ot('original');
    this.name.className = 'or-name';
    this.less = button('i-minus', ot('zoomOut'), () => this.setZoom(this.original!.zoom / STEP));
    this.fit = button('i-fit-width', ot('fit'), () => this.setZoom(1));
    this.more = button('i-plus', ot('zoomIn'), () => this.setZoom(this.original!.zoom * STEP));
    head.append(title, this.name, this.less, this.fit, this.more, button('i-close', ot('close'), () => this.host.close()));
    this.hint.className = 'or-hint';
    this.hint.textContent = ot('hint');
    this.note.className = 'or-note';
    this.note.setAttribute('role', 'status');
    this.view.className = 'or-view';
    this.view.tabIndex = 0;
    this.view.setAttribute('role', 'region');
    this.view.setAttribute('aria-labelledby', 'original-title');
    this.grip.className = 'or-grip';
    this.grip.tabIndex = 0;
    this.grip.title = ot('resize');
    const about = { role: 'separator', 'aria-label': ot('resize'), 'aria-valuemin': LEAST, 'aria-valuemax': MOST, 'aria-controls': 'original' };
    for (const [key, value] of Object.entries(about)) this.grip.setAttribute(key, String(value));
    this.el.append(this.grip, head, this.hint, this.note, this.view);
    this.setShare(Number(localStorage.getItem(SHARE_KEY)) || 50);
    this.turned();
    stacked.addEventListener('change', () => this.turned());
    this.gripEvents(head);
    this.viewEvents();
    // The pages keep the pane's width; a PDF's are drawn again at their new size
    new ResizeObserver(() => this.drawSoon()).observe(this.view);
  }

  /** Shows a score's original, or none: the one before gives back its images, and the PDF its worker. */
  show(original: Original | null, xml?: ArrayBuffer): void {
    if (original === this.original) {
      if (original) this.refresh();
      return;
    }
    this.release();
    this.original = original;
    this.el.hidden = !original;
    document.querySelector<HTMLElement>('.app')!.toggleAttribute('data-original', !!original);
    if (!original) return;
    if (original.places === undefined) {
      original.places = xml ? placesOf(xml, original.kind, original.files.length) : null;
    }
    const others = original.files.length - 1;
    const { name } = original.files[0];
    const some = original.pages && ot('somePages', name, pagesText(original.pages));
    this.name.textContent = some ?? (others ? `${name} +${others}` : name);
    this.name.title = some ?? original.files.map((f) => f.name).join('\n');
    this.hint.hidden = !original.places || this.taught;
    this.el.dataset.state = 'opening';
    this.say(ot('loading'));
    void (original.kind === 'pdf' ? this.openPdf(original) : this.openImages(original)).catch((error: unknown) => this.fail(original, error));
  }

  /** The selection changed, or the score: the marks again. */
  refresh(): void {
    if (!this.original?.places) return;
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    const { original } = this;
    this.host
      .load()
      .then(
        (data) => {
          if (data && original === this.original) this.mark(data);
        },
        (error: unknown) => console.error('original:', error),
      )
      .finally(() => {
        this.loading = false;
        if (this.again) {
          this.again = false;
          this.refresh();
        }
      });
  }

  // --- The pages

  private async openImages(original: Original): Promise<void> {
    const sizes = await Promise.all(
      original.files.map(async (file): Promise<[number, number]> => {
        const url = URL.createObjectURL(file);
        try {
          const image = new Image();
          await new Promise((done, failed) => {
            image.onload = done;
            image.onerror = () => failed(new Error('an image the browser does not read'));
            image.src = url;
          });
          return [image.naturalWidth, image.naturalHeight];
        } finally {
          URL.revokeObjectURL(url);
        }
      }),
    );
    if (original === this.original) this.lay(original, sizes);
  }

  private async openPdf(original: Original): Promise<void> {
    const bytes = await original.files[0].arrayBuffer();
    if (original !== this.original) return;
    const worker = new Worker(new URL('./pdfPages.worker.ts', import.meta.url), { type: 'module', name: 'pdf-pages' });
    this.worker = worker;
    worker.onerror = (event) => {
      // (with nothing to say, its script did not come: item L29)
      if (!event.message) pieceMissing();
      this.fail(original, event.message);
    };
    worker.onmessage = ({ data }: MessageEvent<PdfAnswer>) => {
      if (worker !== this.worker) return;
      if (data.type === 'pages') this.lay(original, data.sizes);
      else if (data.type === 'error') this.fail(original, data.message);
      else if (data.type === 'drawn') this.drawn(data);
    };
    worker.postMessage({ type: 'open', bytes } satisfies PdfRequest, [bytes]);
  }

  private lay(original: Original, sizes: [number, number][]): void {
    this.el.dataset.state = 'ready';
    this.say('');
    this.near = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const sheet = this.sheets.find((s) => s.el === entry.target);
          if (!sheet || sheet.shown === entry.isIntersecting) continue;
          if (entry.isIntersecting) this.fill(sheet);
          else empty(sheet);
        }
      },
      { root: this.view, rootMargin: '60%' },
    );
    this.sheets = sizes.map(([wide, high], i) => {
      let [width, height] = [wide, high];
      const el = document.createElement('div');
      el.className = 'or-page';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', ot('page', (original.pages?.[i] ?? i) + 1));
      const marks = document.createElementNS(SVG, 'svg');
      // (the size the positions of the page count in)
      const size = original.places?.pages.get(i);
      // Item L23o3: a photo on its side or upside down is shown as it was read
      const turn = size?.turn ?? 0;
      if (turn % 2) [width, height] = [height, width];
      el.style.aspectRatio = `${width} / ${height}`;
      marks.setAttribute('viewBox', `0 0 ${size?.width || width} ${size?.height || height}`);
      marks.setAttribute('preserveAspectRatio', 'none');
      marks.setAttribute('aria-hidden', 'true');
      el.append(marks);
      return { el, marks, shown: false, drawn: 0, turn, shape: wide / high };
    });
    this.view.replaceChildren(
      ...this.sheets.flatMap(({ el }, i) => {
        if (!original.empty?.includes(i)) return [el];
        const said = document.createElement('p');
        said.className = 'or-empty';
        said.textContent = ot('empty', (original.pages?.[i] ?? i) + 1);
        return [said, el];
      }),
    );
    for (const sheet of this.sheets) this.near.observe(sheet.el);
    this.view.scrollTo(...original.scroll);
    if (this.wanted !== null) this.goTo(this.wanted);
    this.refresh();
  }

  /** Item L80: goes to a page, with the keyboard, now or as soon as the pages are there. */
  goTo(page: number): void {
    const el = this.sheets[page]?.el;
    this.wanted = el ? null : page;
    if (!el) return;
    const said = el.previousElementSibling;
    const top = said instanceof HTMLElement && said.classList.contains('or-empty') ? said : el;
    this.view.scrollTo({ left: 0, top: top.offsetTop - 8, behavior: 'instant' });
    this.view.focus({ preventScroll: true });
  }

  private fill(sheet: Sheet): void {
    sheet.shown = true;
    if (this.worker) {
      this.ask(sheet);
      return;
    }
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.src = sheet.url = URL.createObjectURL(this.original!.files[this.sheets.indexOf(sheet)]);
    turned(image, sheet);
    sheet.el.prepend(image);
  }

  private ask(sheet: Sheet): void {
    const width = Math.round((sheet.turn % 2 ? sheet.el.clientHeight : sheet.el.clientWidth) * devicePixelRatio);
    if (!width || width === sheet.drawn) return;
    sheet.drawn = width;
    this.count += 1;
    this.asked.set(this.count, sheet);
    this.worker!.postMessage({ type: 'draw', id: this.count, page: this.sheets.indexOf(sheet), width } satisfies PdfRequest);
  }

  private drawn({ id, width, height, rgba }: Extract<PdfAnswer, { type: 'drawn' }>): void {
    const sheet = this.asked.get(id);
    this.asked.delete(id);
    if (!sheet?.shown) return;
    if (!sheet.canvas) {
      sheet.canvas = document.createElement('canvas');
      turned(sheet.canvas, sheet);
      sheet.el.prepend(sheet.canvas);
    }
    sheet.canvas.width = width;
    sheet.canvas.height = height;
    sheet.canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }

  /** The PDF's pages in view again, once their size has stopped changing. */
  private drawSoon(): void {
    clearTimeout(this.redraw);
    if (this.worker) this.redraw = window.setTimeout(() => this.sheets.forEach((s) => s.shown && this.ask(s)), 160);
  }

  private fail(original: Original, error: unknown): void {
    if (original !== this.original) return;
    console.warn('original:', error);
    this.release();
    this.original = original;
    this.hint.hidden = true;
    this.el.dataset.state = 'error';
    this.say(ot('failed'));
  }

  private release(): void {
    if (this.original && this.sheets.length) this.original.scroll = [this.view.scrollLeft, this.view.scrollTop];
    this.near?.disconnect();
    this.near = null;
    this.worker?.terminate();
    this.worker = null;
    clearTimeout(this.redraw);
    this.asked.clear();
    for (const sheet of this.sheets) empty(sheet);
    this.sheets = [];
    this.view.replaceChildren();
    this.marked = '';
    this.pressed = false;
    this.wanted = null;
    this.original = null;
    this.links = null;
  }

  /** A line in the pages' place, or the pages. */
  private say(text: string): void {
    this.note.textContent = text;
    this.view.hidden = !!text;
    this.showZoom();
  }

  // --- The link with the score

  private mark(data: FollowedData): void {
    const original = this.original!;
    const places = original.places!;
    if (!this.sheets.length) return;
    const total = data.measures.length;
    const digit = (row: string, m: number) => Number(row[m] ?? 0);
    const { links } = data;
    this.links = links;

    // The staves are the image's own while the score has them as they were; otherwise the whole measure is marked
    const same = data.staves.length === places.staves && !data.arranged;
    this.same = same;
    const shapes = new Map<number, Quad[]>();
    let first: { page: number; quad: Quad } | null = null;
    for (let m = 0; m < total; m += 1) {
      const staves = new Set(data.cells.flatMap((row, s) => (digit(row, m) & 2 ? [s] : [])));
      if (!staves.size) continue;
      const at = links[m];
      const shape = at === null || at === undefined ? null : shapesOf(places, at, same ? staves : undefined);
      if (!shape?.quads.length) continue;
      first ??= { page: shape.page, quad: shape.quads[0] };
      shapes.set(shape.page, [...(shapes.get(shape.page) ?? []), ...shape.quads]);
    }
    const { pressed } = this;
    this.pressed = false;
    const now = JSON.stringify([...shapes]);
    if (now === this.marked) return;
    this.marked = now;
    this.sheets.forEach((sheet, i) => {
      sheet.marks.querySelectorAll('.or-mark').forEach((e) => e.remove());
      for (const quad of shapes.get(i) ?? []) sheet.marks.append(polygon(quad, 'or-mark'));
    });
    if (first && !pressed) this.bring(first.page, first.quad);
  }

  /** Scrolls to a shape, unless it is whole in view already. */
  private bring(page: number, quad: Quad): void {
    const sheet = this.sheets[page];
    if (!sheet) return;
    const scale = sheet.el.clientWidth / sheet.marks.viewBox.baseVal.width;
    const xs = quad.map(([x]) => x * scale + sheet.el.offsetLeft);
    const ys = quad.map(([, y]) => y * scale + sheet.el.offsetTop);
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = this.view;
    const along = (low: number, high: number, at: number, size: number) => {
      if (low >= at + 8 && high <= at + size - 8) return at;
      return high - low > size - 16 ? low - 8 : (low + high - size) / 2;
    };
    this.view.scrollTo({
      left: along(Math.min(...xs), Math.max(...xs), scrollLeft, clientWidth),
      top: along(Math.min(...ys), Math.max(...ys), scrollTop, clientHeight),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  /** The measure of the score and the staff at a point of the window. */
  private at(x: number, y: number): { measure: number; staff: number; page: number; place: number } | null {
    const { original } = this;
    if (!original?.places || !this.links) return null;
    const page = this.sheets.findIndex(({ el }) => {
      const box = el.getBoundingClientRect();
      return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    });
    if (page < 0) return null;
    const { el, marks } = this.sheets[page];
    const box = el.getBoundingClientRect();
    const size = marks.viewBox.baseVal;
    const found = placeAt(original.places, page, ((x - box.left) / box.width) * size.width, ((y - box.top) / box.height) * size.height);
    const measure = found ? this.links.indexOf(found.measure) : -1;
    return found && measure >= 0 ? { measure, staff: found.staff, page, place: found.measure } : null;
  }

  private hover(x: number, y: number): void {
    const at = this.at(x, y);
    const quad = at && shapesOf(this.original!.places!, at.place, new Set([at.staff]))?.quads[0];
    this.view.classList.toggle('or-over', !!at);
    this.sheets.forEach((sheet, i) => {
      sheet.marks.querySelector('.or-hover')?.remove();
      if (at?.page === i && quad) sheet.marks.append(polygon(quad, 'or-hover'));
    });
  }

  // --- The view: scrolled as any other; zoomed by the buttons, Ctrl and the wheel, or two fingers

  private showZoom(): void {
    const zoom = this.original?.zoom ?? 1;
    const off = !!this.view.hidden;
    this.view.style.setProperty('--or-zoom', String(zoom));
    this.less.disabled = off || zoom <= MIN_ZOOM;
    this.fit.disabled = off || zoom === 1;
    this.more.disabled = off || zoom >= MAX_ZOOM;
  }

  /** Zooms, holding the point of the window given (the view's middle without one). */
  private setZoom(zoom: number, x?: number, y?: number): void {
    const { original } = this;
    if (!original || !this.sheets.length) return;
    const to = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.abs(zoom - 1) < 0.02 ? 1 : zoom));
    if (to === original.zoom) return;
    const box = this.view.getBoundingClientRect();
    const px = x ?? box.left + box.width / 2;
    const py = y ?? box.top + box.height / 2;
    // (by the page under the point: the gaps between the pages do not grow)
    const sheet = this.sheets.find(({ el }) => el.getBoundingClientRect().bottom > py) ?? this.sheets.at(-1)!;
    const before = sheet.el.getBoundingClientRect();
    const fx = (px - before.left) / before.width;
    const fy = (py - before.top) / before.height;
    original.zoom = to;
    this.showZoom();
    const after = sheet.el.getBoundingClientRect();
    this.view.scrollBy({ left: after.left + fx * after.width - px, top: after.top + fy * after.height - py, behavior: 'instant' });
    this.drawSoon();
  }

  private viewEvents(): void {
    const { view } = this;
    view.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 100 : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 3 : 1;
        if (this.original) this.setZoom(this.original.zoom * STEP ** (-event.deltaY / unit), event.clientX, event.clientY);
      },
      { passive: false },
    );
    let pinch: { distance: number; zoom: number } | null = null;
    let pinched = false;
    const apart = (t: TouchList) => Math.max(1, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY));
    const fingers = (event: TouchEvent) => {
      if (event.type === 'touchstart' && event.touches.length === 1) pinched = false;
      if (event.touches.length !== 2 || !this.original) return;
      if (event.cancelable) event.preventDefault();
      pinched = true;
      pinch ??= { distance: apart(event.touches), zoom: this.original.zoom };
      const [a, b] = [event.touches[0], event.touches[1]];
      this.setZoom((pinch.zoom * apart(event.touches)) / pinch.distance, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    };
    view.addEventListener('touchstart', fingers, { passive: false });
    view.addEventListener('touchmove', fingers, { passive: false });
    for (const type of ['touchend', 'touchcancel'] as const) view.addEventListener(type, () => (pinch = null));
    // (Safari's own pinch, which would zoom the whole page)
    for (const type of ['gesturestart', 'gesturechange']) view.addEventListener(type, (event) => event.preventDefault());

    // The mouse drags the pages, as it drags the score; a press without a drag selects the measure
    let drag: { x: number; y: number; left: number; top: number; moved: boolean } | null = null;
    let dragged = false;
    view.addEventListener('pointerdown', (event) => {
      dragged = false;
      const box = view.getBoundingClientRect();
      const onBar = event.clientX - box.left >= view.clientWidth || event.clientY - box.top >= view.clientHeight + view.clientTop;
      if (event.pointerType !== 'mouse' || event.button !== 0 || onBar) return;
      drag = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop, moved: false };
    });
    view.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      if (!drag) {
        this.hover(event.clientX, event.clientY);
        return;
      }
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.moved && Math.hypot(dx, dy) < STILL) return;
      if (!drag.moved) view.setPointerCapture(event.pointerId);
      drag.moved = true;
      dragged = true;
      view.classList.add('or-dragging');
      view.scrollTo({ left: drag.left - dx, top: drag.top - dy, behavior: 'instant' });
    });
    const end = () => {
      drag = null;
      view.classList.remove('or-dragging');
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    view.addEventListener('pointerleave', () => {
      if (!drag?.moved) {
        end();
        this.hover(-1, -1);
      }
    });
    view.addEventListener('click', (event) => {
      if (dragged || pinched) return;
      const at = this.at(event.clientX, event.clientY);
      if (!at) return;
      this.pressed = true;
      this.taught = true;
      this.hint.hidden = true;
      this.host.press(at.measure, this.same ? at.staff : 0);
    });
  }

  // --- Its size: the edge it shares with the score is dragged, or moved by the arrows

  private turned(): void {
    this.grip.setAttribute('aria-orientation', stacked.matches ? 'horizontal' : 'vertical');
  }

  private setShare(percent: number): void {
    this.share = Math.min(MOST, Math.max(LEAST, Math.round(percent)));
    this.grip.setAttribute('aria-valuenow', String(this.share));
    const { style } = document.documentElement;
    style.setProperty('--or-score', `${100 - this.share}fr`);
    style.setProperty('--or-size', `${this.share}fr`);
  }

  private gripEvents(head: HTMLElement): void {
    const keep = () => localStorage.setItem(SHARE_KEY, String(this.share));
    const start = (event: PointerEvent, from: HTMLElement) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const desk = document.querySelector<HTMLElement>('#score')!.getBoundingClientRect();
      const mine = this.el.getBoundingClientRect();
      const down = stacked.matches;
      const high = down ? mine.bottom : mine.right;
      const room = high - (down ? desk.top : desk.left);
      const grabbed = down ? event.clientY - mine.top : event.clientX - mine.left;
      from.setPointerCapture(event.pointerId);
      document.documentElement.classList.add('or-resizing');
      const move = (e: PointerEvent) => this.setShare(((high - (down ? e.clientY : e.clientX) + grabbed) / room) * 100);
      const end = () => {
        document.documentElement.classList.remove('or-resizing');
        from.removeEventListener('pointermove', move);
        from.removeEventListener('pointerup', end);
        from.removeEventListener('pointercancel', end);
        keep();
      };
      from.addEventListener('pointermove', move);
      from.addEventListener('pointerup', end);
      from.addEventListener('pointercancel', end);
    };
    this.grip.addEventListener('pointerdown', (event) => start(event, this.grip));
    // (a finger or a pen also by the head when it is the edge, the grip being thin)
    head.addEventListener('pointerdown', (event) => {
      if (stacked.matches && event.pointerType !== 'mouse' && !(event.target as HTMLElement).closest('button')) start(event, head);
    });
    this.grip.addEventListener('keydown', (event) => {
      const { share } = this;
      const to = { ArrowLeft: share + 5, ArrowUp: share + 5, ArrowRight: share - 5, ArrowDown: share - 5, Home: LEAST, End: MOST }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      this.setShare(to);
      keep();
    });
  }
}

/** The page's image turned as it was read, filling its sheet. */
function turned(el: HTMLElement, { turn, shape }: Sheet): void {
  if (!turn) return;
  // (on its side, its width is the sheet's height)
  if (turn % 2) Object.assign(el.style, { inset: 'auto', left: '50%', top: '50%', width: `${shape * 100}%`, height: `${100 / shape}%`, translate: '-50% -50%' });
  el.style.rotate = `${turn * -90}deg`;
}

function empty(sheet: Sheet): void {
  if (sheet.url) URL.revokeObjectURL(sheet.url);
  sheet.url = undefined;
  // (a canvas gives its memory back when it has no size)
  if (sheet.canvas) sheet.canvas.width = sheet.canvas.height = 0;
  sheet.canvas = undefined;
  sheet.drawn = 0;
  sheet.shown = false;
  sheet.el.querySelectorAll('img, canvas').forEach((e) => e.remove());
}

function polygon(quad: Quad, name: string): SVGPolygonElement {
  const el = document.createElementNS(SVG, 'polygon');
  el.setAttribute('points', quad.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
  el.setAttribute('class', name);
  return el;
}

function button(icon: string, label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'b ic';
  el.title = label;
  el.setAttribute('aria-label', label);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#${icon}`);
  svg.append(use);
  el.append(svg);
  el.addEventListener('click', run);
  return el;
}
