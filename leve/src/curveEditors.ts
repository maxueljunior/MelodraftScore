// Item L10h6: the curves of the Properties panel: a bend's, whose points are dragged (bendgridcanvas.cpp), and a tremolo
// bar's, whose points a click adds or removes (gridcanvas.cpp). Both are drawings with what the pointer, the finger and
// the keyboard do; the panel (properties.ts) gives them their points and does the changes.
import type { InspectorBend } from './protocol';

export type BendPoint = InspectorBend['curve'][number];

const MAX_TIME = 60;
const COLUMNS = 13;
const COLUMN_STEP = MAX_TIME / (COLUMNS - 1);

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
  return el;
}

/** bendAmountToString, of a pitch in hundredths of a whole tone. */
export function bendText(pitch: number): string {
  const whole = Math.trunc(pitch / 100);
  const quarters = Math.abs(Math.trunc((pitch % 100) / 25));
  return `${whole || (pitch < 0 && quarters ? '-' : '')}${['', '¼', '½', '¾'][quarters]}` || '0';
}

/** BendGridCanvas::movePoint: the points with the one at `at` moved to a time and a pitch, as far as its neighbors let
 *  it; null when it does not move. */
export function moveBendPoint(points: readonly BendPoint[], at: number, time: number, pitch: number): BendPoint[] | null {
  const next = points.map((point) => ({ ...point }));
  const point = next[at];
  if (!point.moves || (point.time === time && point.pitch === pitch)) return null;
  const left: BendPoint | undefined = next[at - 1];
  const right: BendPoint | undefined = next[at + 1];
  let moved = false;
  if (point.moves !== 'h') {
    let can = true;
    if (point.limited) {
      const up = point.pitch < pitch;
      if (left && (up ? left.pitch > point.pitch : left.pitch <= point.pitch)) can = left.generated || (up ? left.pitch > pitch : left.pitch < pitch);
      if (!can) return null;
      if (right && (up ? right.pitch >= point.pitch : right.pitch <= point.pitch)) can = right.generated || (up ? right.pitch > pitch : right.pitch < pitch);
    }
    if (can) {
      point.pitch = pitch;
      if (point.dashed && left) left.pitch = pitch;
      if (right?.dashed) right.pitch = pitch;
      moved = true;
    }
  }
  if (point.moves !== 'v') {
    const can = point.time > time ? !left || left.generated || left.time < time : !right || right.generated || right.time > time;
    if (can) {
      point.time = time;
      moved = true;
    }
  }
  return moved ? next : null;
}

/** A tremolo bar's point: its time and its pitch (and the vibrato, kept as it came). */
export type BarPoint = number[];
const BAR_ROWS = 33;
const rounded = (value: number): number => Math.sign(value) * Math.round(Math.abs(value));
const columnOf = (point: BarPoint): number => rounded(point[0] / COLUMN_STEP);
const rowOf = (point: BarPoint): number => rounded((point[1] / 400) * (BAR_ROWS - 1));

export const parsePoints = (text: string): BarPoint[] => (text ? text.split(';').map((point) => point.split(',').map(Number)) : []);
export const pointsText = (points: readonly BarPoint[]): string => points.map((point) => point.join(',')).join(';');

/** GridCanvas::mousePressEvent: the points after a click in a column (from 0) and a row (from the middle, up). */
export function clickBarPoint(points: readonly BarPoint[], column: number, row: number): BarPoint[] {
  const next = points.map((point) => [...point]);
  const time = Math.trunc(column * COLUMN_STEP);
  const pitch = Math.trunc((row * 100) / 8);
  for (let i = 0; i < next.length; i++) {
    if (columnOf(next[i]) > column) {
      next.splice(i, 0, [time, pitch]);
      return next;
    }
    if (columnOf(next[i]) === column) {
      if (rowOf(next[i]) === row && i > 0 && i < next.length - 1) next.splice(i, 1);
      else next[i][1] = pitch;
      return next;
    }
  }
  next.push([time, pitch]);
  return next;
}

interface CurveTexts {
  /** "Start point", "Midpoint" and "End point". */
  names: [string, string, string];
  /** "Time: %2, value: %3". */
  at: string;
}

const spoken = (texts: CurveTexts, time: number, pitch: number): string => texts.at.replace('%2', String(time)).replace('%3', bendText(pitch));

// --- A bend's

const WIDTH = 288;
const FRAME = { left: 36, top: 12, right: WIDTH - 12 };

export class BendCurve {
  readonly el = svg('svg', { class: 'prop-curve', role: 'group' });
  private points: BendPoint[] = [];
  private dive = false;
  private readonly texts: CurveTexts;
  private readonly set: (text: string) => void;
  private readonly line = svg('g', { class: 'curve-line' });
  private readonly grid = svg('g', { class: 'curve-grid' });
  private handles: SVGGElement[] = [];
  private drag: { was: BendPoint[]; moved: boolean } | null = null;

  constructor(texts: CurveTexts, set: (text: string) => void) {
    this.texts = texts;
    this.set = set;
    this.el.append(this.grid, this.line);
  }

  show(label: string, points: BendPoint[], dive: boolean): void {
    this.el.setAttribute('aria-label', label);
    if (!this.grid.firstChild || dive !== this.dive) {
      this.dive = dive;
      this.drawGrid();
    }
    // (a point being dragged keeps where it is)
    if (this.drag && points.length === this.points.length) return;
    this.drag = null;
    const kinds = (list: BendPoint[]): string => list.map((point) => point.moves + point.name).join();
    if (kinds(points) !== kinds(this.points)) this.makeHandles(points);
    this.points = points;
    this.draw();
  }

  private get rows(): number {
    return this.dive ? 50 : 13;
  }
  private get top(): number {
    return this.dive ? 4 : 3;
  }
  private get height(): number {
    return this.dive ? 400 : 200;
  }
  private get rowHeight(): number {
    return (this.height - 2 * FRAME.top) / (this.rows - 1);
  }
  private get lowest(): number {
    return this.top * 100 - (this.rows - 1) * 25;
  }
  private x(time: number): number {
    return FRAME.left + (time * (FRAME.right - FRAME.left)) / MAX_TIME;
  }
  private y(pitch: number): number {
    const y = FRAME.top + (this.top * 4 - pitch / 25) * this.rowHeight;
    return Math.min(this.height - FRAME.top, Math.max(FRAME.top, y));
  }

  private drawGrid(): void {
    const { height, rowHeight } = this;
    this.el.setAttribute('viewBox', `0 0 ${WIDTH} ${height}`);
    this.grid.replaceChildren();
    for (let i = 1; i < COLUMNS - 1; i++) {
      const x = this.x(i * COLUMN_STEP);
      this.grid.append(svg('line', { x1: x, x2: x, y1: FRAME.top, y2: height - FRAME.top, class: i % 3 ? '' : 'main' }));
    }
    for (let i = 1; i < this.rows - 1; i++) {
      const y = FRAME.top + i * rowHeight;
      const main = i % 4 === 0;
      this.grid.append(svg('line', { x1: FRAME.left, x2: FRAME.right, y1: y, y2: y, class: main ? 'main' : '' }));
      if (!main && (this.dive || i % 2)) continue;
      const text = svg('text', { x: FRAME.left - 8, y, 'text-anchor': 'end', 'dominant-baseline': 'central' });
      text.textContent = bendText(this.top * 100 - i * 25);
      this.grid.append(text);
    }
    this.grid.append(
      svg('rect', { x: FRAME.left, y: FRAME.top, width: FRAME.right - FRAME.left, height: height - 2 * FRAME.top, class: 'frame' }),
    );
  }

  private makeHandles(points: BendPoint[]): void {
    for (const handle of this.handles) handle.remove();
    this.handles = points.map((point, at) => {
      const handle = svg('g', { class: 'curve-point' });
      if (!point.moves) return handle;
      handle.tabIndex = 0;
      handle.setAttribute('role', 'slider');
      handle.setAttribute('aria-label', this.texts.names[point.name - 1] ?? '');
      // (the finger's area, wider than the point)
      handle.append(svg('circle', { r: 18, class: 'reach' }), svg('circle', { r: 10, class: 'ring' }), svg('circle', { r: 5, class: 'dot' }));
      handle.addEventListener('pointerdown', (event) => this.down(event, at));
      handle.addEventListener('keydown', (event) => this.key(event, at));
      return handle;
    });
    this.el.append(...this.handles.filter((handle) => handle.firstChild));
  }

  private draw(): void {
    this.line.replaceChildren();
    let from: BendPoint | null = null;
    for (const [at, point] of this.points.entries()) {
      const x = this.x(point.time);
      const y = this.y(point.pitch);
      if (from) {
        const [x0, y0] = [this.x(from.time), this.y(from.pitch)];
        const to = this.dive ? `L${x} ${y}` : `Q${x} ${y0} ${x} ${y}`;
        this.line.append(svg('path', { d: `M${x0} ${y0}${to}`, class: point.dashed ? 'dashed' : '' }));
      }
      from = point;
      const handle = this.handles[at];
      handle.setAttribute('transform', `translate(${x} ${y})`);
      if (!point.moves) continue;
      const vertical = point.moves !== 'h';
      handle.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
      handle.setAttribute('aria-valuemin', String(vertical ? this.lowest : 0));
      handle.setAttribute('aria-valuemax', String(vertical ? this.top * 100 : MAX_TIME));
      handle.setAttribute('aria-valuenow', String(vertical ? point.pitch : point.time));
      handle.setAttribute('aria-valuetext', spoken(this.texts, point.time, point.pitch));
    }
  }

  private move(at: number, time: number, pitch: number): boolean {
    const next = moveBendPoint(this.points, at, time, pitch);
    if (!next) return false;
    this.points = next;
    this.draw();
    return true;
  }

  private send(): void {
    this.set(pointsText(this.points.map(({ time, pitch }) => [time, pitch])));
  }

  private down(event: PointerEvent, at: number): void {
    if (event.button !== 0 || this.drag) return;
    event.preventDefault();
    const handle = this.handles[at];
    handle.focus({ preventScroll: true });
    const { pointerId } = event;
    handle.setPointerCapture(pointerId);
    const drag: NonNullable<BendCurve['drag']> = { was: this.points, moved: false };
    this.drag = drag;
    const over = new AbortController();
    const { signal } = over;
    const end = (cancel: boolean): void => {
      over.abort();
      if (this.drag !== drag) return;
      this.drag = null;
      if (cancel) {
        this.points = drag.was;
        this.draw();
      } else if (drag.moved) this.send();
    };
    handle.addEventListener(
      'pointermove',
      (move) => {
        if (move.pointerId !== pointerId || this.drag !== drag) return;
        const box = this.el.getBoundingClientRect();
        const x = ((move.clientX - box.left) * WIDTH) / box.width;
        const y = ((move.clientY - box.top) * this.height) / box.height;
        const time = Math.trunc(((x - FRAME.left) * MAX_TIME) / (FRAME.right - FRAME.left));
        const row = Math.min(this.rows - 1, Math.max(0, Math.round((y - FRAME.top) / this.rowHeight)));
        if (this.move(at, Math.min(MAX_TIME, Math.max(0, time)), this.top * 100 - row * 25)) drag.moved = true;
      },
      { signal },
    );
    handle.addEventListener('pointerup', () => end(false), { signal });
    handle.addEventListener('pointercancel', () => end(true), { signal });
    handle.addEventListener('lostpointercapture', () => end(true), { signal });
    handle.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape') return;
        key.preventDefault();
        key.stopImmediatePropagation();
        end(true);
      },
      { signal, capture: true },
    );
  }

  private key(event: KeyboardEvent, at: number): void {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 25], ArrowDown: [0, -25] }[event.key];
    if (!by || event.ctrlKey || event.metaKey || this.drag) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.altKey) {
      // (the point before or after it)
      if (by[0] && this.points[at + by[0]]?.moves) this.handles[at + by[0]].focus();
      return;
    }
    const { time, pitch } = this.points[at];
    const toTime = Math.min(MAX_TIME, Math.max(0, time + by[0]));
    const toPitch = Math.min(this.top * 100, Math.max(this.lowest, pitch + by[1]));
    if (this.move(at, toTime, toPitch)) this.send();
  }
}

// --- A tremolo bar's

const CELL = { width: WIDTH / COLUMNS, height: 300 / BAR_ROWS };

export class BarCurve {
  readonly el = svg('svg', { class: 'prop-curve prop-bar-curve', role: 'application', viewBox: `0 0 ${WIDTH} 300`, tabindex: 0 });
  private points: BarPoint[] = [];
  private enabled = false;
  /** Where the keyboard is: a column and a row (from the middle, up). */
  private cursor: [number, number] = [0, 0];
  private readonly texts: CurveTexts;
  private readonly curve = svg('g', { class: 'curve-line' });
  private readonly target = svg('circle', { r: 8, class: 'cursor' });
  private readonly set: (text: string) => void;
  private readonly said: HTMLElement;

  constructor(label: string, texts: CurveTexts, said: HTMLElement, set: (text: string) => void) {
    this.texts = texts;
    this.said = said;
    this.set = set;
    const grid = svg('g', { class: 'curve-grid' });
    for (let i = 0; i < COLUMNS; i++) {
      grid.append(svg('line', { x1: this.x(i), x2: this.x(i), y1: this.y(16), y2: this.y(-16), class: i % 3 ? '' : 'main' }));
    }
    for (let row = -16; row <= 16; row++) {
      const kind = row === 0 ? 'middle' : row % 8 ? '' : 'main';
      grid.append(svg('line', { x1: this.x(0), x2: this.x(COLUMNS - 1), y1: this.y(row), y2: this.y(row), class: kind }));
    }
    this.el.setAttribute('aria-label', label);
    this.el.append(grid, this.curve, this.target);
    this.el.addEventListener('click', (event) => {
      const box = this.el.getBoundingClientRect();
      const column = Math.round(((event.clientX - box.left) / box.width) * COLUMNS - 0.5);
      const row = 16 - Math.round(((event.clientY - box.top) / box.height) * BAR_ROWS - 0.5);
      this.cursor = [Math.min(COLUMNS - 1, Math.max(0, column)), Math.min(16, Math.max(-16, row))];
      this.toggle();
    });
    this.el.addEventListener('keydown', (event) => this.key(event));
    this.placeCursor();
  }

  show(text: string, enabled: boolean): void {
    this.points = enabled ? parsePoints(text) : [];
    this.enabled = enabled;
    this.el.setAttribute('aria-disabled', String(!enabled));
    const at = this.points.map((point) => [this.x(columnOf(point)), this.y(rowOf(point))]);
    this.curve.replaceChildren(
      svg('path', { d: at.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('') }),
      ...at.map(([cx, cy]) => svg('circle', { cx, cy, r: 5 })),
    );
  }

  private x(column: number): number {
    return (column + 0.5) * CELL.width;
  }
  private y(row: number): number {
    return (16 - row + 0.5) * CELL.height;
  }

  private placeCursor(): void {
    this.target.setAttribute('transform', `translate(${this.x(this.cursor[0])} ${this.y(this.cursor[1])})`);
  }

  private toggle(): void {
    if (!this.enabled) return;
    this.placeCursor();
    this.set(pointsText(clickBarPoint(this.points, ...this.cursor)));
  }

  private key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!by && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    if (!by) {
      this.toggle();
      return;
    }
    const [column, row] = this.cursor;
    this.cursor = [Math.min(COLUMNS - 1, Math.max(0, column + by[0])), Math.min(16, Math.max(-16, row + by[1]))];
    this.placeCursor();
    this.said.textContent = spoken(this.texts, this.cursor[0] * COLUMN_STEP, Math.trunc((this.cursor[1] * 100) / 8));
  }
}
