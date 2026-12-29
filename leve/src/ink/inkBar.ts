// The open measure (docs/CANETA.md, "Compasso aberto"): where one writes is marked, and gets room to write by hand, over the
// rests the engine fills it with. It is a strip of the staff drawn over the page: the score does not change. The strip goes
// on over the empty measures that follow, each as wide as writing needs, so a whole line can be written before it is
// converted; it never covers what is written after them, but for a little when there is no other room.
import { sheetFill } from '../appearance';
import { svg } from './inkLayer';
import { freeFrom, type Slot } from './inkPlace';
import type { LookCell } from './inkWrite';

type Mine = (staff: number, tick: number, ticks: number) => boolean;

export interface PaperCell {
  cell: LookCell;
  x0: number;
  x1: number;
  /** The tick its paper starts at */
  tick: number;
}
export interface Paper {
  staff: number;
  page: number;
  y: number;
  sp: number;
  cells: PaperCell[];
  x0: number;
  x1: number;
  /** It goes over the start of what is written next, as a slip of paper, while there is no other room */
  flap: boolean;
  /** Its barline is for the person to draw: it has none, and goes on as far as one writes */
  open: boolean;
}

/** What a whole note's time of handwriting takes: a measure of sixteenths, 16 notes a little over two spaces apart */
const WHOLE_SPACES = 36;
const LEAST_SPACES = 9;
/** What the strip may have at least, even over the start of what is written next */
const TIGHT_SPACES = 16;
/** What a measure with no end has: a good deal more than one of four quarters takes */
const OPEN_SPACES = 56;

const spanOf = (ticks: number, sp: number): number => Math.max(LEAST_SPACES, (WHOLE_SPACES * ticks) / 1920 + 2) * sp;

/** The strip that starts in this measure of this staff, over at most `many` measures; null when it has no room to write.
 *  With `open`, it is one measure with no end, that goes at least to that place */
export function layPaper(cells: LookCell[], staff: number, measure: number, many: number, mine: Mine, edge = Infinity, open = 0): Paper | null {
  const row = cells.filter((c) => c.staff === staff).sort((a, b) => a.measure - b.measure);
  const at = row.findIndex((c) => c.measure === measure);
  if (at < 0) return null;
  const first = row[at];
  const free = freeFrom(first, mine);
  if (!free) return null;
  // The next thing written on the same line of music, which the strip does not cover
  const sameLine = (c: LookCell): boolean => c.page === first.page && Math.abs(c.y - first.y) < first.sp;
  const next = row.slice(at + 1).find((c) => sameLine(c) && freeFrom(c, mine)?.tick !== c.tick);
  const limit = Math.min(next ? next.x0 : Infinity, edge);
  // (over the ink of another strip, never)
  const hard = edge > free.x + 4 * first.sp ? edge : Infinity;
  const { sp } = first;
  const out: PaperCell[] = [];
  let x = free.x;
  for (let i = at; i < row.length && out.length < many; i += 1) {
    const cell = row[i];
    const from = i === at ? free : freeFrom(cell, mine);
    if (!from || (i > at && (from.tick !== cell.tick || !sameLine(cell)))) break;
    const x1 = Math.max(cell.x1, x + spanOf(cell.tick + cell.ticks - from.tick, sp));
    if (i > at && x1 > limit) break;
    out.push({ cell, x0: x, x1, tick: from.tick });
    x = x1;
  }
  const only = out[0];
  if (open) only.x1 = Math.max(only.x1, only.x0 + OPEN_SPACES * sp, open);
  if (out.length === 1 && only.x1 > limit) only.x1 = Math.max(limit, Math.min(only.x1, Math.max(open, only.x0 + TIGHT_SPACES * sp), hard));
  return { staff, page: first.page, y: first.y, sp, cells: out, x0: out[0].x0, x1: out[out.length - 1].x1, flap: !!next && out[out.length - 1].x1 > next.x0 + 0.1 * sp, open: open > 0 };
}

/** The measures of a staff as places to write: the ones of the strips where they put them, the others where they are.
 *  `cells` are the staff's, on one line of music. */
export function slotsOf(cells: LookCell[], papers: Paper[]): Slot[] {
  if (!cells.length) return [];
  const { staff, page, y, sp } = cells[0];
  const mine = papers.filter((p) => p.staff === staff && p.page === page && Math.abs(p.y - y) < sp);
  const slots: Slot[] = mine.flatMap((paper) => paper.cells.map((p, i) => ({ cell: p.cell, x0: i ? p.x0 : p.cell.x0, x1: p.x1, open: p.x0 })));
  for (const cell of cells) {
    if (slots.some((s) => s.cell === cell)) continue;
    let { x0 } = cell;
    for (const p of mine) if (cell.x0 >= p.x0) x0 = Math.max(x0, p.x1);
    if (x0 < cell.x1) slots.push({ cell, x0, x1: cell.x1, open: null });
  }
  return slots;
}

/** The measure to start in: of what the screen shows (`seen`, in the page's units), the first with room as one reads, the
 *  upper staff first; with none there, the nearest after it */
export function firstOpen(cells: LookCell[], mine: Mine, seen: { x0: number; y0: number; x1: number; y1: number }): { staff: number; measure: number } | null {
  let best: { staff: number; measure: number } | null = null;
  let cost = Infinity;
  for (const c of cells) {
    const free = freeFrom(c, mine);
    if (!free || c.x1 < seen.x0) continue;
    const inside = free.x < seen.x1 && c.y > seen.y0 - c.sp && c.y + 4 * c.sp < seen.y1;
    const right = Math.max(0, free.x - seen.x0);
    // (inside, a line of music costs more than all the width)
    const d = inside ? (c.y - seen.y0) * 1e3 + right : 1e9 + Math.abs(c.y - seen.y0) * 3 + right;
    if (d < cost) [cost, best] = [d, { staff: c.staff, measure: c.measure }];
  }
  return best;
}

/** The strip as shapes, in the page's units: the paper over the rests, the measure one is in, the staff and its barlines */
export function drawPaper(paper: Paper, active: boolean, size: { width: number; height: number }): SVGElement[] {
  const { x0, x1, y, sp, cells, flap } = paper;
  const line = 0.11 * sp;
  const pad = 0.22 * sp;
  const open = cells[0];
  // (a rest's edge goes a little out at its left)
  const left = x0 - 0.35 * sp;
  const fill = sheetFill() ?? '#ffffff';
  let staff = '';
  for (let i = 0; i < 5; i += 1) staff += `M${left} ${y + i * sp}H${x1}`;
  let bars = '';
  if (!paper.open) for (const c of cells) bars += `M${c.x1 - 0.09 * sp} ${y - line / 2}V${y + 4 * sp + line / 2}`;
  const out: SVGElement[] = [];
  // Past the page's end, the page goes on
  if (x1 > size.width - 2 * sp) out.push(svg('rect', { class: 'ink-sheet', x: size.width - 1, y: 0, width: x1 + 3 * sp - size.width, height: size.height, fill }));
  // A slip over the next music is as high as the notes it covers, so that no part of them is left out of it
  const [up, down] = flap ? [4.5 * sp, 4.5 * sp] : [pad, pad];
  out.push(svg('rect', { class: 'ink-sheet', x: left, y: y - pad, width: x1 - left + 0.3 * sp, height: 4 * sp + 2 * pad, fill }));
  if (flap) {
    const from = Math.max(left, cells[cells.length - 1].cell.x1 - 0.3 * sp);
    out.push(svg('rect', { class: 'ink-sheet', x: from, y: y - up, width: x1 + 0.5 * sp - from, height: 4 * sp + up + down, fill }));
    out.push(svg('path', { class: 'ink-edge', d: `M${x1 + 0.5 * sp} ${y - up}V${y + 4 * sp + down}`, 'stroke-width': 0.12 * sp, 'stroke-dasharray': `${0.6 * sp} ${0.45 * sp}` }));
  }
  if (active) out.push(svg('rect', { class: 'ink-open', x: open.x0, y: y - 1.6 * sp, width: open.x1 - open.x0, height: 7.2 * sp }));
  out.push(svg('path', { class: 'ink-line', d: staff, 'stroke-width': line }), svg('path', { class: 'ink-line', d: bars, 'stroke-width': 0.18 * sp }));
  return out;
}
