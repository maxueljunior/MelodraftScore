// View > Timeline (F12), item L10n2 of docs/LEVE.md: MuseScore's Timeline (src/notationscene/widgets/timeline.cpp, a
// QGraphicsView in the dock at the bottom), downloaded when it first opens. A band under the score: the names of the
// rows on the left (the meta rows, then a row for each staff, named by its part), and the rows: the meta rows on top,
// which stay there as the grid scrolls (Tempo, Time signature, Rehearsal mark, Key signature, Barlines, Jumps and
// markers, and Measures, the measures' numbers), then the grid of measures by staff, darker where a measure has notes.
// The selection marks its measures and values; a press selects as the desktop's does (Timeline::mousePressEvent: a
// measure of a staff, Shift a range to it, Ctrl the whole measure, a value its elements, the Measures row shows the
// measure, off the grid clears the selection), shows it in the score and moves the playback there. The rows come from
// the engine (leve_timeline_json) when the band opens, after each edit and each change of the selection; the band
// draws only the part of them in view, on a canvas.
// Departures (docs/LEVE-REGISTRO.md, L10n2): the Notavia's inks rather than Qt's greys; the column of names has a
// width of its own (the desktop's splitter starts it at 70 pixels); the grid is not covered by the desktop's grey of
// "the part not in view" (updateView's rectangle of the view is empty there, a FIXME, so it greys the whole grid).
import './timeline.css';
import { lang, t } from './i18n';
import type { TimelineData } from './protocol';
import type { PagesChange, ScoreView } from './scoreView';
import { TIMELINE_ROWS, TIMELINE_TEXTS } from './timelineData';
import {
  GRID,
  MEASURES_ROW,
  META_ROWS,
  SEPARATOR,
  TEXT_MARGIN,
  contentHeight,
  hitAt,
  isNumbered,
  layoutMetas,
  numberedEvery,
  selectionEdges,
  staffTop,
  type MetaBox,
  type TimelineHit,
} from './timelineLayout';

export interface TimelineHost {
  /** The score's view: a notation shown anew or an edit reads the rows again. */
  main: ScoreView;
  /** The rows of the notation shown (null without one). */
  load(): Promise<TimelineData | null>;
  /** A press (leve::selectionTimeline's `what`), with 1 for Shift and 2 for Ctrl. */
  press(what: string, modifiers: number): void;
  /** The band closed by its own button (toggle-timeline). */
  close(): void;
}

/** The inks (style.css): the band is card stock; a measure is the ink lightly, darker with notes, and the cobalt
 *  marks the selection (the desktop keeps a cell's red and green and makes its blue full); the values are white
 *  slips with an ink rule, cobalt with white text when selected. */
const CARD = '#f7f5ee';
const INK = '#0d1120';
const INK_SOFT = '#3c4256';
const JACKET = '#1f3e9e';
const RULE = 'rgb(13 17 32 / 22%)';
const CELL = 'rgb(13 17 32 / 8%)';
const CELL_NOTES = 'rgb(13 17 32 / 40%)';
const CELL_SELECTED = 'rgb(31 62 158 / 26%)';
const CELL_NOTES_SELECTED = 'rgb(31 62 158 / 72%)';
/** A hidden part's staves (its part is not shown: a press on them does nothing) are drawn faint. */
const HIDDEN_ALPHA = 0.4;
// (the symbols of a text, a tempo's note or a marker's coda, as the score draws them: the score's music text fonts are
// the page's once it is drawn)
const FONT = "12px 'Archivo Variable', Archivo, 'Leland Text', 'Bravura Text', 'Arial Narrow', sans-serif";
const NUMBER_FONT = "600 10px 'Archivo Variable', Archivo, 'Arial Narrow', sans-serif";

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

export class Timeline {
  readonly el: HTMLElement;
  private readonly host: TimelineHost;
  private readonly names: HTMLElement;
  private readonly staffNames: HTMLElement;
  private readonly view: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly scroller: HTMLElement;
  private readonly size: HTMLElement;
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

  constructor(host: TimelineHost) {
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'timeline score-only';
    this.el.id = 'timeline';
    this.el.setAttribute('aria-labelledby', 'timeline-title');
    this.el.hidden = true;

    const head = document.createElement('div');
    head.className = 'tl-head';
    const title = document.createElement('h2');
    title.id = 'timeline-title';
    title.textContent = t('timeline');
    const close = iconButton('i-close', t('closePanel'));
    close.addEventListener('click', () => host.close());
    head.append(title, close);

    const body = document.createElement('div');
    body.className = 'tl-body';
    // The rows' names: the meta rows stay at the top, the staves' scroll with the grid
    this.names = document.createElement('div');
    this.names.className = 'tl-names';
    const metaNames = document.createElement('ul');
    metaNames.className = 'tl-meta-names';
    for (const name of TIMELINE_ROWS) {
      const item = document.createElement('li');
      item.textContent = name[lang];
      item.title = name[lang];
      metaNames.append(item);
    }
    const staffBox = document.createElement('div');
    staffBox.className = 'tl-staff-box';
    this.staffNames = document.createElement('ul');
    this.staffNames.className = 'tl-staff-names';
    staffBox.append(this.staffNames);
    this.names.append(metaNames, staffBox);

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
    body.append(this.names, this.view);
    this.el.append(head, body);

    this.scroller.addEventListener('scroll', () => this.schedule(), { passive: true });
    this.scroller.addEventListener('pointerdown', (event) => {
      this.pointerType = event.pointerType;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      this.pressAt(event);
    });
    this.scroller.addEventListener('click', (event) => {
      if (this.pointerType !== 'mouse') this.pressAt(event);
    });
    this.scroller.addEventListener('pointermove', (event) => this.hover(event));
    new ResizeObserver(() => this.schedule()).observe(this.view);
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
    let x: number;
    let y: number;
    if ('meta' in target) {
      const box = this.boxes.find((b) => b.text === target.meta);
      if (!box) return null;
      x = box.x + box.width / 2;
      y = box.row * GRID + GRID / 2;
    } else if ('measures' in target) {
      x = target.measures * GRID + GRID / 2;
      y = MEASURES_ROW * GRID + GRID / 2;
    } else {
      x = target.column * GRID + GRID / 2;
      const top = staffTop(target.staff);
      const s = this.scroller;
      if (top - s.scrollTop < staffTop(0) || top + GRID - s.scrollTop > s.clientHeight) s.scrollTop = top - staffTop(0);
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
    metas: { row: number; text: string; selected: boolean }[];
    cells: string[];
    selected: string[];
    range: boolean;
  } | null {
    const data = this.data;
    if (!data) return null;
    return {
      measures: data.measures.length,
      staves: data.staves.map(([name]) => name),
      metas: this.boxes.map((box) => ({ row: box.row, text: box.text, selected: box.selected })),
      cells: data.cells,
      selected: data.cells.map((row) => [...row].map((c) => (Number(c) & 2 ? '1' : '0')).join('')),
      range: data.range,
    };
  }

  private followMain(change: PagesChange): void {
    if (change.kind === 'show' || change.kind === 'reload' || change.kind === 'clear') this.refresh();
  }

  private show(data: TimelineData | null): void {
    this.data = data;
    this.irregular = new Set(data?.irregular ?? []);
    this.boxes = data ? layoutMetas(data, GRID, (text) => this.textWidth(text)) : [];
    // The staves' names (Timeline::getLabels), a hidden part's paler
    const names = data?.staves ?? [];
    const list = this.staffNames;
    while (list.childElementCount > names.length) list.lastElementChild!.remove();
    names.forEach(([name, shown], index) => {
      const item = (list.children[index] as HTMLElement | undefined) ?? list.appendChild(document.createElement('li'));
      item.textContent = name;
      item.title = name;
      item.classList.toggle('off', !shown);
    });
    this.size.style.width = `${(data?.measures.length ?? 0) * GRID}px`;
    this.size.style.height = `${data ? contentHeight(data.staves.length) : 0}px`;
    this.schedule();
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
    const left = s.scrollLeft;
    const top = s.scrollTop;
    const columns = data.measures.length;
    const first = Math.max(0, Math.floor(left / GRID));
    const last = Math.min(columns - 1, Math.floor((left + width) / GRID));
    const metaBottom = META_ROWS * GRID;

    // The grid of measures by staff (Timeline::drawGrid and colorBox), under the meta rows
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, metaBottom, width, height - metaBottom);
    ctx.clip();
    data.cells.forEach((row, staff) => {
      const y = staffTop(staff) - top;
      if (y + GRID < metaBottom || y > height) return;
      ctx.globalAlpha = data.staves[staff]?.[1] === false ? HIDDEN_ALPHA : 1;
      for (let column = first; column <= last; column += 1) {
        const cell = Number(row[column]);
        ctx.fillStyle = cell === 3 ? CELL_NOTES_SELECTED : cell === 2 ? CELL_SELECTED : cell === 1 ? CELL_NOTES : CELL;
        ctx.fillRect(column * GRID - left, y, GRID - 1, GRID - 1);
      }
    });
    ctx.globalAlpha = 1;
    // The selection's outline (drawSelection: a range in the selection's blue, 3 pixels; a list in ink, 1)
    const edges = selectionEdges(data.cells);
    if (edges.length) {
      ctx.strokeStyle = data.range ? JACKET : INK;
      ctx.lineWidth = data.range ? 2 : 1;
      // (on the pixel between the cells)
      const px = (column: number) => column * GRID - left - 0.5;
      const py = (staff: number) => staffTop(staff) - top - 0.5;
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
    for (let row = 1; row < META_ROWS; row += 1) ctx.fillRect(0, row * GRID - 1, width, 1);
    ctx.fillStyle = INK;
    ctx.fillRect(0, metaBottom, Math.min(width, columns * GRID - left), 2);

    // The values (addMetaValue), each a slip of its text's width, the later over the earlier
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    for (const box of this.boxes) {
      const x = box.x - left;
      if (x > width || x + box.width < 0 || box.width <= 0) continue;
      const y = box.row * GRID;
      ctx.fillStyle = box.selected ? JACKET : '#fff';
      ctx.fillRect(x, y + 1, box.width, GRID - 3);
      ctx.strokeStyle = box.selected ? JACKET : INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 1.5, box.width - 1, GRID - 4);
      const picture = box.bar ? BARLINE_PICTURES[box.bar] : undefined;
      ctx.fillStyle = box.selected ? '#fff' : INK;
      if (picture) {
        for (let line = 0; line < picture.length; line += 1) {
          for (let dot = 0; dot < picture[line].length; dot += 1) if (picture[line][dot] === '#') ctx.fillRect(x + 2 + dot, y + 3 + line, 1, 1);
        }
      } else if (!box.bar) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, box.width, GRID);
        ctx.clip();
        ctx.fillText(box.text, x + TEXT_MARGIN, y + GRID / 2);
        ctx.restore();
      }
    }

    // The Measures row: 1 and every 5th measure at this width (measureMeta), in its middle
    ctx.font = NUMBER_FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = INK_SOFT;
    const every = numberedEvery(GRID);
    for (let column = first; column <= last; column += 1) {
      if (!isNumbered(column, every)) continue;
      const text = this.irregular.has(column) ? '( )' : String(data.measures[column]);
      const middle = column * GRID + GRID / 2;
      // (none that would end past the grid)
      if (middle + ctx.measureText(text).width / 2 > columns * GRID) continue;
      ctx.fillText(text, middle - left, MEASURES_ROW * GRID + GRID / 2);
    }
    ctx.textAlign = 'start';
  }

  private hitOf(event: MouseEvent): TimelineHit | null {
    const data = this.data;
    if (!data) return null;
    const rect = this.scroller.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x >= this.scroller.clientWidth || y >= this.scroller.clientHeight) return null;
    return hitAt(x + this.scroller.scrollLeft, y, this.scroller.scrollTop, data, this.boxes, GRID);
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

  /** The tooltip of what the pointer is over: a measure's ("M 12, Flute": drawGrid's), a value's full text or its
   *  tooltip (a key signature's name, a barline's type). */
  private hover(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const hit = this.hitOf(event);
    const data = this.data;
    let tip = '';
    if (hit && data && hit.kind === 'cell') {
      const word = TIMELINE_TEXTS.measure[lang];
      tip = `${word.charAt(0)} ${data.measures[hit.column]}, ${data.staves[hit.staff]?.[0] ?? ''}`;
    } else if (hit && hit.kind === 'meta') {
      const box = this.boxes.find((b) => b.index === hit.index);
      if (box) tip = box.tip || (box.text === '?' && box.row === 3 ? TIMELINE_TEXTS.customKey[lang] : box.text);
    }
    if (this.scroller.title !== tip) this.scroller.title = tip;
  }
}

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
