// View > Timeline (item L10n2 of docs/LEVE.md): where the meta rows' values go (Timeline::addMetaValue), which measures
// the Measures row numbers (measureMeta), what a point is on (mousePressEvent) and the selection's outline
// (leve/src/timelineLayout.ts).
import { describe, expect, it } from 'vitest';
import type { TimelineData } from '../../leve/src/protocol';
import { GRID, hitAt, isNumbered, layoutMetas, numberedEvery, selectionEdges, staffTop } from '../../leve/src/timelineLayout';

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
        [0, 1, 'Allegro', '', 0, 0, 0, 0, 1],
        [0, 1, 'Presto', '', 0, 0, 0, 0, 1],
        [1, 1, '3/4', '', 0, 0, 0, 0, 1],
        [0, 2, 'Lento', '', 0, 0, 0, 1, 1],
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
        [4, 0, 'End repeat', 'End repeat', 1, 0, 8, 0, 1],
        [5, 0, 'D.C.', '', 1, 2, 0, 0, 1],
        // a start repeat at the measure's start
        [4, 2, 'Start repeat', 'Start repeat', 0, 0, 4, 0, 1],
      ]),
      GRID,
      width,
    );
    expect(boxes.map((b) => [b.row, b.x, b.width, b.bar])).toEqual([
      [4, 10, 10, 8],
      // (one end repeat placed: 20 - 10 + 1 × 5)
      [5, 15, 18, 0],
      [4, 40, 10, 4],
    ]);
  });

  it('cuts a value at the grid end, and drops one past it', () => {
    const boxes = layoutMetas(data([[2, 3, 'A', '', 0, 0, 0, 0, 1]], 4), GRID, (text) => (text === 'A' ? 40 : 10));
    expect(boxes.map((b) => [b.x, b.width])).toEqual([[60, 20]]);
  });

  it('numbers 1 and every 5th measure at the width of 20, each one when wide, every 10th when narrow', () => {
    expect(numberedEvery(20)).toBe(5);
    expect(numberedEvery(40)).toBe(1);
    expect(numberedEvery(5)).toBe(10);
    expect([0, 1, 3, 4, 9].map((c) => isNumbered(c, 5))).toEqual([true, false, false, true, true]);
  });
});

describe('a press', () => {
  const timeline = data([[0, 1, 'Allegro', '', 0, 0, 0, 0, 1], [3, 0, '2♯', 'D major', 0, 0, 0, 0, 0]]);
  const boxes = layoutMetas(timeline, GRID, width);
  it('is on a value, on the Measures row, on a measure of a staff, or off the grid', () => {
    expect(hitAt(25, 5, 0, timeline, boxes, GRID)).toEqual({ kind: 'meta', index: 0, pressable: true });
    // (the first key signature, when the score has none: nothing to select)
    expect(hitAt(5, 65, 0, timeline, boxes, GRID)).toEqual({ kind: 'meta', index: 1, pressable: false });
    expect(hitAt(70, 125, 0, timeline, boxes, GRID)).toEqual({ kind: 'measures', column: 3 });
    expect(hitAt(70, 25, 0, timeline, boxes, GRID)).toEqual({ kind: 'metaRows' });
    expect(hitAt(45, staffTop(1) + 2, 0, timeline, boxes, GRID)).toEqual({ kind: 'cell', column: 2, staff: 1 });
    // (the grid scrolled down by a row: the second staff where the first was)
    expect(hitAt(45, staffTop(0) + 2, GRID, timeline, boxes, GRID)).toEqual({ kind: 'cell', column: 2, staff: 1 });
    expect(hitAt(45, staffTop(2) + 2, 0, timeline, boxes, GRID)).toEqual({ kind: 'none' });
    expect(hitAt(100, staffTop(0) + 2, 0, timeline, boxes, GRID)).toEqual({ kind: 'none' });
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
