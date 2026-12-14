// View > Timeline (items L10n2 and L10n3 of docs/LEVE.md): where the meta rows' values go (Timeline::addMetaValue),
// which measures the Measures row numbers (measureMeta), what a point is on (mousePressEvent), the meta rows' order,
// shown and collapsed (getMetaRow, swapMeta, nmetas), the lasso's cells (mouseReleaseEvent) and the selection's outline
// (leve/src/timelineLayout.ts).
import { describe, expect, it } from 'vitest';
import type { TimelineData } from '../../leve/src/protocol';
import {
  GRID,
  defaultMetaView,
  hitAt,
  isNumbered,
  lassoCells,
  layoutMetas,
  metaArrows,
  metaCount,
  metaLabels,
  metaRowOf,
  numberedEvery,
  selectionEdges,
  staffTop,
  swapMeta,
} from '../../leve/src/timelineLayout';

type Meta = TimelineData['metas'][number];
const data = (metas: Meta[], measures = 4, cells = ['0000', '0000']): TimelineData => ({
  measures: Array.from({ length: measures }, (_, i) => i + 1),
  irregular: [],
  staves: cells.map((_, i) => [`Staff ${i + 1}`, true] as [string, boolean]),
  cells,
  metas,
  range: false,
});
// (every text 10 pixels wide: a value is 18 with its margins)
const width = () => 10;

describe('the meta rows', () => {
  it('puts a value at its measure, and the next of its row in the same measure 5 pixels on', () => {
    const boxes = layoutMetas(
      data([
        [0, 1, 'Allegro', '', 0, 0, 0, 0, 1, 2],
        [0, 1, 'Presto', '', 0, 0, 0, 0, 1, 3],
        [1, 1, '3/4', '', 0, 0, 0, 0, 1, 3],
        [0, 2, 'Lento', '', 0, 0, 0, 1, 1, 5],
      ]),
      GRID,
      width,
    );
    expect(boxes.map((b) => [b.row, b.x, b.width, b.selected])).toEqual([
      [0, 20, 18, false],
      [0, 25, 18, false],
      [1, 20, 18, false],
      [0, 40, 18, true],
    ]);
  });

  it('puts an end barline and a jump at the measure end, the next ones 5 pixels on', () => {
    const boxes = layoutMetas(
      data([
        // an end repeat (its picture, 10 wide), then a jump: the jump at the end too, after the repeat
        [4, 0, 'End repeat', 'End repeat', 1, 0, 8, 0, 1, 1],
        [5, 0, 'D.C.', '', 1, 2, 0, 0, 1, 3],
        // a start repeat at the measure's start
        [4, 2, 'Start repeat', 'Start repeat', 0, 0, 4, 0, 1, 4],
      ]),
      GRID,
      width,
    );
    expect(boxes.map((b) => [b.row, b.x, b.width, b.bar, b.picture])).toEqual([
      [4, 10, 10, 8, true],
      // (one end repeat placed: 20 - 10 + 1 × 5)
      [5, 15, 18, 0, false],
      [4, 40, 10, 4, true],
    ]);
  });

  it('cuts a value at the grid end, and drops one past it', () => {
    const boxes = layoutMetas(data([[2, 3, 'A', '', 0, 0, 0, 0, 1, 1]], 4), GRID, (text) => (text === 'A' ? 40 : 10));
    expect(boxes.map((b) => [b.x, b.width])).toEqual([[60, 20]]);
  });

  it('numbers 1 and every 5th measure at the width of 20, each one when wide, every 10th when narrow', () => {
    expect(numberedEvery(20)).toBe(5);
    expect(numberedEvery(40)).toBe(1);
    expect(numberedEvery(5)).toBe(10);
    expect([0, 1, 3, 4, 9].map((c) => isNumbered(c, 5))).toEqual([true, false, false, true, true]);
  });

  it('places the values at a zoomed width, a barline narrower than its picture drawn without it', () => {
    const timeline = data([
      [0, 1, 'Allegro', '', 0, 0, 0, 0, 1, 1],
      [4, 2, 'Start repeat', 'Start repeat', 0, 0, 4, 0, 1, 2],
    ]);
    expect(layoutMetas(timeline, 40, width).map((b) => [b.x, b.width, b.picture])).toEqual([
      [40, 18, false],
      [80, 10, true],
    ]);
    expect(layoutMetas(timeline, 8, width).map((b) => [b.x, b.width, b.picture])).toEqual([
      [8, 18, false],
      [16, 8, false],
    ]);
  });
});

describe("the meta rows' order, shown and collapsed", () => {
  it('draws the rows shown in their order, the Measures row last', () => {
    const view = defaultMetaView();
    expect(metaCount(view)).toBe(7);
    view.shown[2] = false;
    expect(metaCount(view)).toBe(6);
    expect(metaLabels(view)).toEqual([0, 1, 3, 4, 5, 6]);
    expect(metaRowOf(view, 3)).toBe(2);
    // (a row not shown: past the last, as getMetaRow)
    expect(metaRowOf(view, 2)).toBe(6);
  });

  it('moves a row past the rows not shown, never past the Measures row', () => {
    const view = defaultMetaView();
    view.shown[1] = false;
    // Rehearsal mark (row 1 drawn) up: over Tempo, past the time signature's row not shown
    const moved = swapMeta(view, 1, true);
    expect(moved.order).toEqual([2, 1, 0, 3, 4, 5, 6]);
    expect(metaLabels(moved)).toEqual([2, 0, 3, 4, 5, 6]);
    // the row over Measures cannot go down, the first cannot go up
    expect(swapMeta(view, 4, false)).toBe(view);
    expect(swapMeta(view, 0, true)).toBe(view);
    expect(metaArrows(view, 0)).toEqual({ up: false, down: true, collapse: false });
    expect(metaArrows(view, 2)).toEqual({ up: true, down: true, collapse: false });
    expect(metaArrows(view, 4)).toEqual({ up: true, down: false, collapse: false });
    expect(metaArrows(view, 5)).toEqual({ up: false, down: false, collapse: true });
  });

  it('keeps the values of a go in the rows\' order, and drops those of a row not shown', () => {
    // a segment with a tempo and a rehearsal mark: the rehearsal mark row moved over the tempo's
    const timeline = data([
      [0, 0, 'Allegro', '', 0, 0, 0, 0, 1, 1],
      [2, 0, 'A', '', 0, 0, 0, 0, 1, 1],
      [1, 0, '3/4', '', 0, 0, 0, 0, 1, 1],
    ]);
    const view = { ...defaultMetaView(), order: [2, 0, 1, 3, 4, 5, 6] };
    expect(layoutMetas(timeline, GRID, width, view).map((b) => [b.index, b.row])).toEqual([
      [1, 0],
      [0, 1],
      [2, 2],
    ]);
    view.shown = [true, false, true, true, true, true, true];
    expect(layoutMetas(timeline, GRID, width, view).map((b) => b.text)).toEqual(['A', 'Allegro']);
  });

  it('collapsed, draws all the values in one row, one after the other, and the first key, markers and jumps even hidden', () => {
    const timeline = data([
      // the first key signature added (nothing to select), then a segment's tempo, and the measure's jump
      [3, 0, '♮', 'C major', 0, 0, 0, 0, 0, 1],
      [0, 0, 'Allegro', '', 0, 0, 0, 0, 1, 2],
      [5, 0, 'D.C.', '', 1, 2, 0, 0, 1, 4],
      [3, 1, '1♯', 'G major', 0, 0, 0, 0, 1, 5],
    ]);
    const view = { ...defaultMetaView(), collapsed: true, shown: [true, true, true, false, true, false, true] };
    expect(metaCount(view)).toBe(2);
    expect(metaLabels(view)).toEqual([-1, 6]);
    expect(metaArrows(view, 0)).toEqual({ up: false, down: false, collapse: false });
    expect(metaArrows(view, 1)).toEqual({ up: false, down: false, collapse: true });
    expect(layoutMetas(timeline, GRID, width, view).map((b) => [b.text, b.row, b.x])).toEqual([
      ['♮', 0, 0],
      ['Allegro', 0, 5],
      // (no place at the measure's end when collapsed)
      ['D.C.', 0, 10],
    ]);
  });
});

describe('a press', () => {
  const timeline = data([[0, 1, 'Allegro', '', 0, 0, 0, 0, 1, 1], [3, 0, '2♯', 'D major', 0, 0, 0, 0, 0, 0]]);
  const boxes = layoutMetas(timeline, GRID, width);
  it('is on a value, on the Measures row, on a measure of a staff, or off the grid', () => {
    expect(hitAt(25, 5, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'meta', index: 0, pressable: true });
    // (the first key signature, when the score has none: nothing to select)
    expect(hitAt(5, 65, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'meta', index: 1, pressable: false });
    expect(hitAt(70, 125, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'measures', column: 3 });
    expect(hitAt(70, 25, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'metaRows' });
    expect(hitAt(45, staffTop(1, 7) + 2, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'cell', column: 2, staff: 1 });
    // (the grid scrolled down by a row: the second staff where the first was)
    expect(hitAt(45, staffTop(0, 7) + 2, GRID, timeline, boxes, GRID, 7)).toEqual({ kind: 'cell', column: 2, staff: 1 });
    expect(hitAt(45, staffTop(2, 7) + 2, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'none' });
    expect(hitAt(100, staffTop(0, 7) + 2, 0, timeline, boxes, GRID, 7)).toEqual({ kind: 'none' });
  });
  it('follows the measures\' width and the meta rows drawn', () => {
    // two meta rows (collapsed): the Measures row is the second, the staves under it
    expect(hitAt(70, 25, 0, timeline, [], 40, 2)).toEqual({ kind: 'measures', column: 1 });
    expect(hitAt(85, staffTop(0, 2) + 2, 0, timeline, [], 40, 2)).toEqual({ kind: 'cell', column: 2, staff: 0 });
  });
});

describe('the lasso', () => {
  const timeline = data([], 6, ['000000', '000000', '000000']);
  it('takes the measures it meets, from the top left one to the bottom right one', () => {
    const top = staffTop(0, 7);
    expect(lassoCells(45, top + 5, 25, top + 25, timeline, GRID, 7)).toEqual([1, 0, 2, 1]);
    // (an edge it touches counts)
    expect(lassoCells(40, top + 41, 60, top + 50, timeline, GRID, 7)).toEqual([1, 2, 3, 2]);
    // over the meta rows only, or past the grid: none
    expect(lassoCells(10, 5, 30, 20, timeline, GRID, 7)).toBeNull();
    expect(lassoCells(10, top + 5, 30, top + 10, timeline, 10, 7)).toEqual([0, 0, 3, 0]);
  });
});

describe("the selection's outline", () => {
  it('goes round the selected measures', () => {
    // measures 2 and 3 of both staves
    const edges = selectionEdges(['0220', '0330']);
    expect(edges).toEqual([
      [1, 0, 3, 0],
      [1, 2, 3, 2],
      [1, 0, 1, 2],
      [3, 0, 3, 2],
    ]);
  });
  it('is empty without a selection', () => {
    expect(selectionEdges(['0101', '1100'])).toEqual([]);
  });
});
