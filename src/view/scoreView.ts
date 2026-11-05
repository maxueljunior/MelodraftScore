import type { ScoreElement, ScoreModel } from '../score/model';
import type { Selection } from '../search/selection';
import type { Rect } from './showItem';
import { adjustCanvasPosition, fitShowRect, showRectForMeasure } from './showItem';

/** Logical page size at 100% zoom. Matches the engine's page options. */
const PAGE_WIDTH = 840;
const PAGE_HEIGHT = 1188;
const PAGE_GAP = 24;
const CANVAS_PADDING = 24;

interface PageSlot {
  element: HTMLElement;
  rendering?: Promise<void>;
  rendered: boolean;
}

/** Engine coordinates inside one rendered page, mapped to logical score units. */
interface PageGeometry {
  scale: number;
  offsetX: number;
  offsetY: number;
  layer: SVGGElement;
}

function parseViewBox(svg: Element): { width: number } {
  const parts = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  return { width: parts[2] || 1 };
}

function parseTranslate(element: Element): { x: number; y: number } {
  const match = /translate\(\s*(-?[\d.]+)[,\s]+(-?[\d.]+)/.exec(element.getAttribute('transform') ?? '');
  return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 };
}

function directChildren(element: Element, className: string): Element[] {
  return Array.from(element.children).filter((child) => child.classList.contains(className));
}

/** The rectangle of a staff's lines, read from the engraved paths (`M x y L x y`). */
function staffLinesRect(staff: Element): Rect | null {
  const lines = Array.from(staff.children).filter((child) => child.tagName.toLowerCase() === 'path');
  const points = lines
    .map((line) => /M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*L\s*(-?[\d.]+)/.exec(line.getAttribute('d') ?? ''))
    .filter((match): match is RegExpExecArray => match !== null);
  if (points.length === 0) return null;
  const ys = points.map((point) => Number(point[2]));
  const x = Number(points[0][1]);
  const y = Math.min(...ys);
  return { x, y, width: Number(points[0][3]) - x, height: Math.max(...ys) - y };
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** Everything drawn for a chord or rest in a layer, in time order. Hidden gaps are not counted. */
function layerEvents(layer: Element): Element[] {
  return Array.from(layer.querySelectorAll('.chord, .note, .rest, .mRest')).filter(
    (item) => !item.closest('.graceGrp') && !item.classList.contains('grace') && !(item.classList.contains('note') && item.closest('.chord')),
  );
}

export interface InputCursor {
  measureIndex: number;
  staff: number;
  /** Which layer of the staff, or -1 if the voice is empty in this bar. */
  layerIndex: number;
  eventIndex: number;
  /** Where the cursor is across the bar, used if there is no event to point at. */
  fraction: number;
}

export class ScoreView {
  readonly element: HTMLElement;
  private readonly canvas: HTMLElement;
  private slots: PageSlot[] = [];
  private zoom = 1;
  private model: ScoreModel | null = null;
  private selection: Selection = { state: 'none' };
  private inputCursor: InputCursor | null = null;
  private observer: IntersectionObserver | null = null;

  constructor(
    private readonly renderPage: (page: number) => Promise<string>,
    /** Called with null for a click away from any staff. */
    private readonly onMeasureClick?: (hit: { renderId: string; staff: number; extend: boolean; clientX: number; clientY: number } | null) => void,
  ) {
    this.element = document.createElement('div');
    this.element.className = 'score-view';
    this.element.tabIndex = 0;
    this.element.setAttribute('role', 'region');
    this.element.setAttribute('aria-label', 'Score');
    this.canvas = document.createElement('div');
    this.canvas.className = 'score-canvas';
    this.element.append(this.canvas);
    this.element.addEventListener('click', (event) => this.handleClick(event));
  }

  /**
   * Hits are worked out from staff geometry, not the clicked element. Only painted
   * shapes receive pointer events in SVG, so the gaps between staff lines and notes
   * would otherwise not count as part of the bar.
   */
  private handleClick(event: MouseEvent): void {
    const hit = this.hitTest(event.clientX, event.clientY);
    this.onMeasureClick?.(hit ? { ...hit, extend: event.shiftKey, clientX: event.clientX, clientY: event.clientY } : null);
  }

  private hitTest(clientX: number, clientY: number): { renderId: string; staff: number } | null {
    const canvasBox = this.canvas.getBoundingClientRect();
    const x = (clientX - canvasBox.left) / this.zoom;
    const y = (clientY - canvasBox.top) / this.zoom;
    const page = this.slots.findIndex((_, index) => {
      const rect = this.pageRect(index);
      return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
    });
    const geometry = page >= 0 ? this.geometry(page) : null;
    if (!geometry) return null;

    for (const measure of Array.from(this.slots[page].element.querySelectorAll('.measure'))) {
      const staves = directChildren(measure, 'staff');
      for (const [index, staff] of staves.entries()) {
        const lines = staffLinesRect(staff);
        if (!lines) continue;
        const rect = this.toLogical(lines, geometry);
        // Half a staff of leeway, so notes above and below the lines count too.
        const margin = rect.height / 2;
        const inside = x >= rect.x && x <= rect.x + rect.width && y >= rect.y - margin && y <= rect.y + rect.height + margin;
        if (inside) return { renderId: measure.id, staff: index };
      }
    }
    return null;
  }

  /** With keepView, stays where the reader was, for reloading after an edit. */
  open(model: ScoreModel, keepView = false): void {
    const viewport = { left: this.element.scrollLeft, top: this.element.scrollTop };
    this.observer?.disconnect();
    this.model = model;
    this.selection = { state: 'none' };
    this.canvas.replaceChildren();
    this.observer = new IntersectionObserver((entries) => this.onVisibilityChanged(entries), {
      root: this.element,
      rootMargin: '100%',
    });
    this.slots = model.pages.map((page) => {
      const element = document.createElement('div');
      element.className = 'score-page';
      element.dataset.page = String(page.index + 1);
      this.canvas.append(element);
      this.observer!.observe(element);
      return { element, rendered: false };
    });
    this.applyZoom();
    this.element.scrollTo(keepView ? viewport.left : 0, keepView ? viewport.top : 0);
  }

  get zoomLevel(): number {
    return this.zoom;
  }

  setZoom(zoom: number): void {
    const viewport = this.viewport();
    this.zoom = zoom;
    this.applyZoom();
    this.element.scrollTo(viewport.x * zoom, viewport.y * zoom);
  }

  private applyZoom(): void {
    this.canvas.style.setProperty('--zoom', String(this.zoom));
    this.canvas.style.setProperty('--page-width', `${PAGE_WIDTH}px`);
    this.canvas.style.setProperty('--page-height', `${PAGE_HEIGHT}px`);
    this.canvas.style.setProperty('--page-gap', `${PAGE_GAP}px`);
    this.canvas.style.setProperty('--canvas-padding', `${CANVAS_PADDING}px`);
  }

  private onVisibilityChanged(entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const page = Number((entry.target as HTMLElement).dataset.page) - 1;
      this.ensureRendered(page).catch(() => this.showPageError(page));
    }
  }

  private ensureRendered(page: number): Promise<void> {
    const slot = this.slots[page];
    if (!slot) return Promise.resolve();
    slot.rendering ??= this.renderPage(page).then((svg) => {
      if (this.slots[page] !== slot) return;
      slot.element.innerHTML = svg;
      slot.rendered = true;
      this.paintSelection(page);
      this.paintInputCursor();
    });
    return slot.rendering;
  }

  /** Shown in place of the page; scrolling back to it tries again. */
  private showPageError(page: number): void {
    const slot = this.slots[page];
    if (!slot) return;
    slot.rendering = undefined;
    slot.element.textContent = `Page ${page + 1} could not be displayed.`;
  }

  private pageRect(page: number): Rect {
    return {
      x: CANVAS_PADDING + page * (PAGE_WIDTH + PAGE_GAP),
      y: CANVAS_PADDING,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
    };
  }

  private viewport(): Rect {
    return {
      x: this.element.scrollLeft / this.zoom,
      y: this.element.scrollTop / this.zoom,
      width: this.element.clientWidth / this.zoom,
      height: this.element.clientHeight / this.zoom,
    };
  }

  private geometry(page: number): PageGeometry | null {
    const root = this.slots[page]?.element.querySelector('svg');
    const inner = root?.querySelector('svg.definition-scale');
    const margin = inner?.querySelector('g.page-margin');
    if (!root || !inner || !margin) return null;
    const translate = parseTranslate(margin);
    const scale = parseViewBox(root).width / parseViewBox(inner).width;
    const rect = this.pageRect(page);
    return {
      scale,
      offsetX: rect.x + translate.x * scale,
      offsetY: rect.y + translate.y * scale,
      layer: margin as SVGGElement,
    };
  }

  private toLogical(rect: Rect, geometry: PageGeometry): Rect {
    return {
      x: geometry.offsetX + rect.x * geometry.scale,
      y: geometry.offsetY + rect.y * geometry.scale,
      width: rect.width * geometry.scale,
      height: rect.height * geometry.scale,
    };
  }

  private findInPage(page: number, id: string): Element | null {
    return this.slots[page]?.element.querySelector(`[id="${CSS.escape(id)}"]`) ?? null;
  }

  private measureEngineRect(page: number, renderId: string): Rect | null {
    const measure = this.findInPage(page, renderId);
    if (!measure) return null;
    return directChildren(measure, 'staff')
      .map(staffLinesRect)
      .filter((rect): rect is Rect => rect !== null)
      .reduce<Rect | null>((all, rect) => (all ? union(all, rect) : rect), null);
  }

  private async measureRect(renderId: string): Promise<{ rect: Rect; spatium: number } | null> {
    const page = this.model?.pageOfRenderId.get(renderId);
    if (page === undefined) return null;
    await this.ensureRendered(page);
    const geometry = this.geometry(page);
    const rect = this.measureEngineRect(page, renderId);
    if (!geometry || !rect) return null;

    // Five staff lines span four spatiums; the fallback is the engine's default unit.
    const staff = directChildren(this.findInPage(page, renderId)!, 'staff')[0];
    const lines = staff && staffLinesRect(staff);
    const spatium = (lines && lines.height > 0 ? lines.height / 4 : 180) * geometry.scale;
    return { rect: this.toLogical(rect, geometry), spatium };
  }

  /** NotationInteraction::showItem. Resolves once any panning is finished. */
  async showItem(element: ScoreElement): Promise<void> {
    const model = this.model;
    if (!model) return;

    let measureRenderId: string | undefined;
    let itemPage: number | undefined;
    if (element.kind === 'measure') measureRenderId = element.measure.renderId;
    else if (element.kind === 'rehearsalMark') measureRenderId = model.measures[element.mark.measureIndex]?.renderId;
    else {
      itemPage = element.page.index;
      const first = element.page.firstMeasureIndex;
      measureRenderId = first === null ? undefined : model.measures[first]?.renderId;
    }
    if (!measureRenderId) return;

    const target = await this.measureRect(measureRenderId).catch(() => null);
    if (!target || this.model !== model) return;

    const viewport = this.viewport();
    const item = itemPage === undefined ? target.rect : this.pageRect(itemPage);
    const showRect = fitShowRect(showRectForMeasure(target.rect, target.spatium), item, viewport);
    const pages = this.slots.map((_, page) => this.pageRect(page));
    const position = adjustCanvasPosition(showRect, viewport, target.spatium, pages);
    if (position) this.element.scrollTo(position.x * this.zoom, position.y * this.zoom);
  }

  /** The page most of the view is on. */
  get visiblePage(): number {
    const { x } = this.viewport();
    return Math.max(0, Math.min(this.slots.length - 1, Math.floor((x + PAGE_WIDTH / 2) / (PAGE_WIDTH + PAGE_GAP))));
  }

  setInputCursor(cursor: InputCursor | null): void {
    this.inputCursor = cursor;
    this.paintInputCursor();
    const renderId = cursor && this.model?.measures[cursor.measureIndex]?.renderId;
    const page = renderId ? this.model?.pageOfRenderId.get(renderId) : undefined;
    if (page !== undefined && !this.slots[page]?.rendered) this.ensureRendered(page).catch(() => this.showPageError(page));
  }

  private paintInputCursor(): void {
    this.slots.forEach((slot) => slot.element.querySelectorAll('.input-cursor').forEach((item) => item.remove()));
    const cursor = this.inputCursor;
    const renderId = cursor && this.model?.measures[cursor.measureIndex]?.renderId;
    const page = renderId ? this.model?.pageOfRenderId.get(renderId) : undefined;
    if (!cursor || !renderId || page === undefined || !this.slots[page]?.rendered) return;

    const geometry = this.geometry(page);
    const measure = this.findInPage(page, renderId);
    const staff = measure && directChildren(measure, 'staff')[cursor.staff];
    const lines = staff && staffLinesRect(staff);
    if (!geometry || !staff || !lines) return;

    const spatium = lines.height / 4;
    const layer = cursor.layerIndex >= 0 ? directChildren(staff, 'layer')[cursor.layerIndex] : undefined;
    const target = layer && layerEvents(layer)[cursor.eventIndex];
    const box = target ? (target as SVGGraphicsElement).getBBox() : null;
    const hasBox = box && box.width > 0;

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('class', 'input-cursor');
    rect.setAttribute('x', String(hasBox ? box.x : lines.x + lines.width * cursor.fraction));
    rect.setAttribute('y', String(lines.y - spatium));
    rect.setAttribute('width', String(hasBox ? box.width : spatium * 1.2));
    rect.setAttribute('height', String(lines.height + spatium * 2));
    geometry.layer.append(rect);
  }

  /** Where a click falls for note input: the nearest event in a layer, and the staff position. */
  staffPosition(renderId: string, staffIndex: number, layerIndex: number, clientX: number, clientY: number): { eventIndex: number | null; stepsFromTopLine: number } | null {
    const page = this.model?.pageOfRenderId.get(renderId);
    if (page === undefined) return null;
    const geometry = this.geometry(page);
    const measure = this.findInPage(page, renderId);
    const staff = measure && directChildren(measure, 'staff')[staffIndex];
    const lines = staff && staffLinesRect(staff);
    if (!geometry || !staff || !lines) return null;

    const canvasBox = this.canvas.getBoundingClientRect();
    const engineX = ((clientX - canvasBox.left) / this.zoom - geometry.offsetX) / geometry.scale;
    const engineY = ((clientY - canvasBox.top) / this.zoom - geometry.offsetY) / geometry.scale;

    const layer = layerIndex >= 0 ? directChildren(staff, 'layer')[layerIndex] : undefined;
    let eventIndex: number | null = null;
    let closest = Infinity;
    (layer ? layerEvents(layer) : []).forEach((item, index) => {
      const box = (item as SVGGraphicsElement).getBBox();
      const distance = Math.abs(box.x + box.width / 2 - engineX);
      if (distance < closest) {
        closest = distance;
        eventIndex = index;
      }
    });
    return { eventIndex, stepsFromTopLine: Math.round((engineY - lines.y) / (lines.height / 8)) };
  }

  setSelection(selection: Selection): void {
    this.selection = selection;
    this.slots.forEach((slot, page) => {
      if (slot.rendered) this.paintSelection(page);
    });
  }

  private paintSelection(page: number): void {
    const slotElement = this.slots[page].element;
    slotElement.querySelectorAll('.selection-box').forEach((box) => box.remove());
    slotElement.querySelectorAll('.is-selected').forEach((item) => item.classList.remove('is-selected'));

    const selection = this.selection;
    const model = this.model;
    if (!model || selection.state === 'none') return;

    if (selection.state === 'single') {
      if (selection.element.kind === 'rehearsalMark') {
        this.findInPage(page, selection.element.mark.id)?.classList.add('is-selected');
      }
      return; // A selected page has no visible highlight, as in the real app.
    }

    const geometry = this.geometry(page);
    if (!geometry) return;

    const boxes = new Map<Element, Rect>();
    const seen = new Set<string>();
    for (let index = selection.first; index <= selection.last; index++) {
      const renderId = model.measures[index].renderId;
      if (seen.has(renderId) || model.pageOfRenderId.get(renderId) !== page) continue;
      seen.add(renderId);

      const measure = this.findInPage(page, renderId);
      const staff = measure && directChildren(measure, 'staff')[selection.staff];
      const rect = staff && staffLinesRect(staff);
      if (!measure || !staff || !rect) continue;

      directChildren(staff, 'layer').forEach((layer) => layer.classList.add('is-selected'));
      directChildren(measure, 'reh').forEach((reh) => reh.classList.add('is-selected'));
      const system = measure.closest('.system') ?? measure;
      const existing = boxes.get(system);
      boxes.set(system, existing ? union(existing, rect) : rect);
    }

    for (const rect of boxes.values()) {
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      box.setAttribute('class', 'selection-box');
      box.setAttribute('x', String(rect.x));
      box.setAttribute('y', String(rect.y));
      box.setAttribute('width', String(rect.width));
      box.setAttribute('height', String(rect.height));
      geometry.layer.prepend(box);
    }
  }
}
