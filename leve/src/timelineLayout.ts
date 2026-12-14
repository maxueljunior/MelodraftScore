// View > Timeline's sums (item L10n2 of docs/LEVE.md), apart from the band (timeline.ts) so the unit tests reach them:
// where the meta rows' values go (Timeline::addMetaValue), which measures the Measures row numbers (measureMeta), what
// a point of the band is on (Timeline::mousePressEvent) and the selection's outline (drawSelection's path, simplified).
// The sizes are the desktop's, in CSS pixels (timeline.h: _gridWidth and _gridHeight 20, _spacing 5).
import type { TimelineData } from './protocol';

/** Timeline::_gridWidth and _gridHeight. */
export const GRID = 20;
/** Timeline::_spacing: the step between two values of a row in one measure. */
export const SPACING = 5;
/** Timeline::_minZoom and _maxZoom: the widths of a measure (Ctrl and the wheel), whose middle picks the numbers. */
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 50;
/** The meta rows (Timeline::_metas): Tempo, Time signature, Rehearsal mark, Key signature, Barlines, Jumps and markers,
 *  Measures. */
export const META_ROWS = 7;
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

/** A value of a meta row, placed. */
export interface MetaBox {
  /** Its place in the engine's list (what a press on it sends). */
  index: number;
  row: number;
  x: number;
  width: number;
  text: string;
  tip: string;
  /** The barline's type, for its picture (only when it has its whole width), or 0. */
  bar: number;
  selected: boolean;
  pressable: boolean;
}

/** Timeline::drawGrid and addMetaValue: the values in the order the engine gives them, each at its measure, the next
 *  of a row in the same measure 5 pixels on, the end barlines, jumps and the markers that end a section at the
 *  measure's end; none past the last measure. `textWidth`: a text's advance in the band's font. */
export function layoutMetas(data: TimelineData, gridWidth: number, textWidth: (text: string) => number): MetaBox[] {
  const total = data.measures.length * gridWidth;
  const boxes: MetaBox[] = [];
  const stagger = new Array<number>(META_ROWS).fill(0);
  let column = -1;
  let markers = 0;
  let repeats = 0;
  let repeatWidth = 0;
  let startRepeat = false;
  data.metas.forEach(([row, at, text, tip, end, from, bar, selected, pressable], index) => {
    if (at !== column) {
      column = at;
      stagger.fill(0);
      markers = 0;
      repeats = 0;
      startRepeat = false;
    }
    const pos = at * gridWidth;
    let x = pos + (from === 0 ? stagger[row] : from === 1 ? markers : repeats) * SPACING;
    let width = textWidth(text) + 2 * TEXT_MARGIN;
    if (bar) {
      width = BARLINE_WIDTH;
      if (width > gridWidth) {
        width = gridWidth;
        if (bar === END_REPEAT && startRepeat) width /= 2;
      }
    }
    if (width + x > total) width = total - x;
    if (end) {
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
    if (x >= total) return;
    if (bar === START_REPEAT) startRepeat = true;
    boxes.push({ index, row, x, width, text, tip, bar: bar && width === BARLINE_WIDTH ? bar : 0, selected: !!selected, pressable: !!pressable });
    if (from === 0) stagger[row] += 1;
    else if (from === 1) markers += 1;
    else repeats += 1;
    if (bar === END_REPEAT) repeats += 1;
  });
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

/** The band's content: the meta rows on top (they stay there as the grid scrolls), then the grid of measures by staff. */
export const contentHeight = (staves: number): number => (META_ROWS + staves) * GRID + SEPARATOR;
/** The top of a staff's row in the content (getMeasureRect). */
export const staffTop = (staff: number): number => GRID * (staff + META_ROWS) + SEPARATOR;

/** What a point is on (Timeline::mousePressEvent), in the content's pixels with the grid scrolled down by `scrollTop`
 *  (the meta rows do not scroll): a meta value (the last one drawn, on top), the Measures row (a measure to show), a
 *  measure of a staff, the rest of the meta rows (nothing), or off the grid (the selection cleared). */
export type TimelineHit =
  | { kind: 'meta'; index: number; pressable: boolean }
  | { kind: 'measures'; column: number }
  | { kind: 'cell'; column: number; staff: number }
  | { kind: 'metaRows' }
  | { kind: 'none' };
export function hitAt(x: number, y: number, scrollTop: number, data: TimelineData, boxes: MetaBox[], gridWidth: number): TimelineHit {
  const columns = data.measures.length;
  const metaBottom = META_ROWS * GRID;
  if (y < metaBottom) {
    const row = Math.floor(y / GRID);
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const box = boxes[i];
      if (box.row === row && x >= box.x && x <= box.x + box.width) return { kind: 'meta', index: box.index, pressable: box.pressable };
    }
    const column = Math.floor(x / gridWidth);
    if (row === MEASURES_ROW && column >= 0 && column < columns) return { kind: 'measures', column };
    return { kind: 'metaRows' };
  }
  const contentY = y + scrollTop;
  const staff = Math.floor((contentY - staffTop(0)) / GRID);
  const column = Math.floor(x / gridWidth);
  if (contentY >= staffTop(0) && staff >= 0 && staff < data.cells.length && column >= 0 && column < columns) {
    return { kind: 'cell', column, staff };
  }
  return { kind: 'none' };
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
