// View > Timeline's sums (items L10n2 and L10n3 of docs/LEVE.md), apart from the band (timeline.ts) so the unit tests
// reach them: which meta rows are shown and in what order (Timeline::_metas, getMetaRow, nmetas, swapMeta and the
// collapsed meta rows), where the meta rows' values go (Timeline::addMetaValue), which measures the Measures row numbers
// (measureMeta), what a point of the band is on (Timeline::mousePressEvent), the cells a lasso takes
// (mouseReleaseEvent) and the selection's outline (drawSelection's path, simplified). The sizes are the desktop's, in
// CSS pixels (timeline.h: _gridWidth and _gridHeight 20, _spacing 5); a measure's width is the zoom (5 to 50).
import type { TimelineData } from './protocol';

/** Timeline::_gridHeight, and _gridWidth before a zoom. */
export const GRID = 20;
/** Timeline::_spacing: the step between two values of a row in one measure. */
export const SPACING = 5;
/** Timeline::_minZoom and _maxZoom: the widths of a measure (Ctrl and the wheel), whose middle picks the numbers. */
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 50;
/** The meta rows (Timeline::_metas, in its first order): Tempo, Time signature, Rehearsal mark, Key signature, Barlines,
 *  Jumps and markers, Measures; the engine names a value's row by this place (levetimeline.h, TimelineRow). */
export const META_KINDS = 7;
export const KEY_ROW = 3;
export const JUMP_ROW = 5;
export const MEASURES_ROW = 6;
/** The gap under the meta rows, where their separator is (getMeasureRect's 3). */
export const SEPARATOR = 3;
/** QGraphicsTextItem's document margin, on each side of a value's text. */
export const TEXT_MARGIN = 4;
/** BarLineType's values (types.h) that the band reads. */
export const START_REPEAT = 4;
export const END_REPEAT = 8;
/** A barline drawn as its picture is this wide (addMetaValue). */
const BARLINE_WIDTH = 10;

/** The meta rows as the user left them (Timeline::_metas and _collapsedMeta): the rows in their order (the Measures row
 *  stays the last), which are shown (the context menu's checks; Measures always), and whether they are collapsed into
 *  one row over the Measures row. */
export interface MetaView {
  order: number[];
  shown: boolean[];
  collapsed: boolean;
}
export const defaultMetaView = (): MetaView => ({
  order: Array.from({ length: META_KINDS }, (_, kind) => kind),
  shown: new Array<boolean>(META_KINDS).fill(true),
  collapsed: false,
});

/** Timeline::nmetas: the meta rows drawn (2 when collapsed: all the values in one, then the Measures row). */
export const metaCount = (view: MetaView): number => (view.collapsed ? 2 : view.shown.filter(Boolean).length);

/** Timeline::getMetaRow: the row a kind of value is drawn in; metaCount for a row not shown. */
export function metaRowOf(view: MetaView, kind: number): number {
  if (view.collapsed) return kind === MEASURES_ROW ? 1 : 0;
  let row = 0;
  for (const other of view.order) {
    if (!view.shown[other]) continue;
    if (other === kind) return row;
    row += 1;
  }
  return row;
}

/** Timeline::getLabels's meta rows: the kind named in each row drawn, in order (-1 for the collapsed row's, unnamed). */
export const metaLabels = (view: MetaView): number[] =>
  view.collapsed ? [-1, MEASURES_ROW] : view.order.filter((kind) => view.shown[kind]);

/** TRowLabels::updateLabels: the arrows a meta row's name offers (on the Measures row, to collapse or expand the rows;
 *  on the others, to move them up or down). */
export function metaArrows(view: MetaView, row: number): { up: boolean; down: boolean; collapse: boolean } {
  const count = metaCount(view);
  const none = { up: false, down: false, collapse: false };
  if (row === count - 1) return { ...none, collapse: count > 2 || view.collapsed };
  if (view.collapsed || row >= count - 1) return none;
  return { up: row !== 0, down: row + 1 <= count - 2, collapse: false };
}

/** Timeline::swapMeta: the row drawn at `row` moved up or down one, past the rows not shown (the Measures row stays the
 *  last). The same view when it cannot move. */
export function swapMeta(view: MetaView, row: number, up: boolean): MetaView {
  const count = metaCount(view);
  if (view.collapsed || (up ? row === 0 : row >= count - 2)) return view;
  const shown = view.order.filter((kind) => view.shown[kind]);
  const from = view.order.indexOf(shown[row]);
  const to = view.order.indexOf(shown[up ? row - 1 : row + 1]);
  if (from < 0 || to < 0) return view;
  const order = [...view.order];
  [order[from], order[to]] = [order[to], order[from]];
  return { ...view, order };
}

/** A value of a meta row, placed. */
export interface MetaBox {
  /** Its place in the engine's list (what a press on it sends). */
  index: number;
  row: number;
  x: number;
  width: number;
  text: string;
  tip: string;
  /** A barline's type, or 0. */
  bar: number;
  /** A barline with its whole width, drawn as its picture (narrower, it has none). */
  picture: boolean;
  selected: boolean;
  pressable: boolean;
}

/** Timeline::drawGrid and addMetaValue: the values in the order the desktop adds them (each go of the engine's list in
 *  the meta rows' order), each at its measure, the next of a row in the same measure 5 pixels on, the end barlines,
 *  jumps and the markers that end a section at the measure's end; none past the last measure, none of a row not shown.
 *  Collapsed, all go in one row, one after the other, none at the measure's end, and the first key signature added, the
 *  markers and the jumps are there even when their rows are not shown (getMetaRow is then never "not shown").
 *  `textWidth`: a text's advance in the band's font. */
export function layoutMetas(data: TimelineData, gridWidth: number, textWidth: (text: string) => number, view = defaultMetaView()): MetaBox[] {
  const total = data.measures.length * gridWidth;
  const place = (kind: number) => view.order.indexOf(kind);
  const metas = data.metas
    .map((meta, index) => ({ meta, index }))
    .sort((a, b) => (a.meta[9] ?? 0) - (b.meta[9] ?? 0) || place(a.meta[0]) - place(b.meta[0]) || a.index - b.index);
  const boxes: MetaBox[] = [];
  const stagger = new Array<number>(META_KINDS).fill(0);
  let column = -1;
  let shared = 0;
  let markers = 0;
  let repeats = 0;
  let repeatWidth = 0;
  let startRepeat = false;
  for (const { meta, index } of metas) {
    const [kind, at, text, tip, end, from, bar, selected, pressable] = meta;
    if (at !== column) {
      column = at;
      stagger.fill(0);
      shared = 0;
      markers = 0;
      repeats = 0;
      startRepeat = false;
    }
    const firstKey = kind === KEY_ROW && !pressable;
    if (!view.shown[kind] && !(view.collapsed && (kind === JUMP_ROW || firstKey))) continue;
    const row = metaRowOf(view, kind);
    const pos = at * gridWidth;
    const step = view.collapsed ? shared : from === 0 ? stagger[row] : from === 1 ? markers : repeats;
    let x = pos + step * SPACING;
    let width = textWidth(text) + 2 * TEXT_MARGIN;
    if (bar) {
      width = BARLINE_WIDTH;
      if (width > gridWidth) {
        width = gridWidth;
        if (bar === END_REPEAT && startRepeat) width /= 2;
      }
    }
    if (width + x > total) width = total - x;
    if (end && !view.collapsed) {
      if (repeats > 0) x = pos + gridWidth - repeatWidth + repeats * SPACING;
      else {
        x = pos + gridWidth - width;
        repeatWidth = width;
      }
      if (x < 0) {
        width += x;
        x = 0;
      }
    }
    if (x >= total) continue;
    if (bar === START_REPEAT) startRepeat = true;
    boxes.push({ index, row, x, width, text, tip, bar, picture: !!bar && width === BARLINE_WIDTH, selected: !!selected, pressable: !!pressable });
    if (view.collapsed) shared += 1;
    else if (from === 0) stagger[row] += 1;
    else if (from === 1) markers += 1;
    else repeats += 1;
    if (bar === END_REPEAT) repeats += 1;
  }
  return boxes;
}

/** Timeline::measureMeta: the measures the Measures row numbers, by the measure's width: each one when wide, then 1
 *  and every 5th, then 1 and every 10th. */
export function numberedEvery(gridWidth: number): number {
  const halfway = Math.trunc((MAX_ZOOM + MIN_ZOOM) / 2);
  if (gridWidth <= MAX_ZOOM && gridWidth > halfway) return 1;
  if (gridWidth <= halfway && gridWidth > MIN_ZOOM) return 5;
  return 10;
}
export const isNumbered = (column: number, every: number): boolean => column === 0 || (column + 1) % every === 0;

/** The band's content (Timeline::getHeight): the `metas` meta rows on top (they stay there as the grid scrolls), then
 *  the grid of measures by staff. */
export const contentHeight = (staves: number, metas: number): number => (metas + staves) * GRID + SEPARATOR;
/** The top of a staff's row in the content (getMeasureRect). */
export const staffTop = (staff: number, metas: number): number => GRID * (staff + metas) + SEPARATOR;

/** What a point is on (Timeline::mousePressEvent), in the content's pixels with the grid scrolled down by `scrollTop`
 *  (the meta rows do not scroll): a meta value (the last one drawn, on top), the Measures row (a measure to show), a
 *  measure of a staff, the rest of the meta rows (nothing), or off the grid (the selection cleared). */
export type TimelineHit =
  | { kind: 'meta'; index: number; pressable: boolean }
  | { kind: 'measures'; column: number }
  | { kind: 'cell'; column: number; staff: number }
  | { kind: 'metaRows' }
  | { kind: 'none' };
export function hitAt(x: number, y: number, scrollTop: number, data: TimelineData, boxes: MetaBox[], gridWidth: number, metas: number): TimelineHit {
  const columns = data.measures.length;
  const metaBottom = metas * GRID;
  if (y < metaBottom) {
    const row = Math.floor(y / GRID);
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const box = boxes[i];
      if (box.row === row && x >= box.x && x <= box.x + box.width) return { kind: 'meta', index: box.index, pressable: box.pressable };
    }
    const column = Math.floor(x / gridWidth);
    if (row === metas - 1 && column >= 0 && column < columns) return { kind: 'measures', column };
    return { kind: 'metaRows' };
  }
  const contentY = y + scrollTop;
  const staff = Math.floor((contentY - staffTop(0, metas)) / GRID);
  const column = Math.floor(x / gridWidth);
  if (contentY >= staffTop(0, metas) && staff >= 0 && staff < data.cells.length && column >= 0 && column < columns) {
    return { kind: 'cell', column, staff };
  }
  return { kind: 'none' };
}

/** Timeline::mouseReleaseEvent's lasso: the cells the rectangle from (x1, y1) to (x2, y2) touches, in the content's
 *  pixels (the grid's, not the meta rows'), as the top left one and the bottom right one: [column, staff, column,
 *  staff]; null when it touches none. */
export function lassoCells(x1: number, y1: number, x2: number, y2: number, data: TimelineData, gridWidth: number, metas: number): [number, number, number, number] | null {
  const columns = data.measures.length;
  const staves = data.cells.length;
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2) - staffTop(0, metas);
  const bottom = Math.max(y1, y2) - staffTop(0, metas);
  // (a cell's edge counts: QGraphicsView::items takes the items its rectangle meets, their pen too)
  const c1 = Math.max(0, Math.ceil(left / gridWidth) - 1);
  const c2 = Math.min(columns - 1, Math.floor(right / gridWidth));
  const s1 = Math.max(0, Math.ceil(top / GRID) - 1);
  const s2 = Math.min(staves - 1, Math.floor(bottom / GRID));
  if (c1 > c2 || s1 > s2 || right < 0 || bottom < 0) return null;
  return [c1, s1, c2, s2];
}

/** A line of the selection's outline, in the grid's cells: from (x1, y1) to (x2, y2), in columns and staves. */
export type Edge = [number, number, number, number];
/** drawSelection's path of the selected measures, simplified: the sides of the selected cells that no other selected
 *  cell shares, joined along each line. */
export function selectionEdges(cells: string[]): Edge[] {
  const on = (column: number, staff: number) => {
    const row = cells[staff];
    return !!row && column >= 0 && column < row.length && (Number(row[column]) & 2) !== 0;
  };
  const edges: Edge[] = [];
  const staves = cells.length;
  const columns = cells[0]?.length ?? 0;
  // the horizontal sides: above each staff's row (and under the last)
  for (let staff = 0; staff <= staves; staff += 1) {
    let start = -1;
    for (let column = 0; column <= columns; column += 1) {
      const side = column < columns && on(column, staff) !== on(column, staff - 1);
      if (side && start < 0) start = column;
      if (!side && start >= 0) {
        edges.push([start, staff, column, staff]);
        start = -1;
      }
    }
  }
  // the vertical sides: left of each column (and right of the last)
  for (let column = 0; column <= columns; column += 1) {
    let start = -1;
    for (let staff = 0; staff <= staves; staff += 1) {
      const side = staff < staves && on(column, staff) !== on(column - 1, staff);
      if (side && start < 0) start = staff;
      if (!side && start >= 0) {
        edges.push([column, start, column, staff]);
        start = -1;
      }
    }
  }
  return edges;
}
