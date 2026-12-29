// Correcting without leaving the pen (docs/CANETA.md): the note's head taken and moved, the loop around notes, and the
// zigzag and the eraser that take them out. What is here finds what the pen is at; no engine and no DOM.
import type { NoteAt, LookCell, LookEl, LookNote } from './inkWrite';
import { inside, type Pt } from './inkShapes';
import { spell, altOf, type Near } from './inkPitch';

export interface HeadHit {
  cell: LookCell;
  el: LookEl;
  note: LookNote;
}

const centre = (n: LookNote): number => n.x + n.w / 2;
const heightOf = (cell: LookCell, n: LookNote): number => cell.y + (n.line / 2) * cell.sp;

/** The head under a point (in the page's units): only the head itself, so that a dot, an accidental, a stem or a tie, which
 *  start beside it, are still ink. `more` spaces around it, for a finger. */
export function headAt(cells: LookCell[], x: number, y: number, more = 0): HeadHit | null {
  let best: HeadHit | null = null;
  let far = 1;
  for (const cell of cells) {
    const { sp } = cell;
    if (cell.no || x < cell.x0 - 2 * sp || x > cell.x1 + 2 * sp || y < cell.y - 9 * sp || y > cell.y + 13 * sp) continue;
    for (const el of cell.els) {
      for (const note of el.notes) {
        const dx = (x - centre(note)) / (note.w * 0.5 + more * sp);
        const dy = (y - heightOf(cell, note)) / ((0.5 + more) * sp);
        const d = dx * dx + dy * dy;
        if (d < far) [far, best] = [d, { cell, el, note }];
      }
    }
  }
  return best;
}

/** The pitch a note would have at another line, to hear it while it moves */
export function pitchAt(hit: HeadHit, line: number): number {
  const { cell, el, note } = hit;
  if (line === note.line) return note.pitch;
  const near: Near[] = cell.els.flatMap((e) => e.notes.filter((n) => n !== note).map((n) => ({ tick: e.tick, line: n.line, alt: altOf(n.tpc) })));
  return spell({ line: note.line, tpc: note.tpc, pitch: note.pitch }, cell.key, near, el.tick, line, null).pitch;
}

/** Notes chosen by a loop: whole chords, one after the other, on one staff */
export interface Picked {
  staff: number;
  page: number;
  from: number;
  to: number;
  notes: NoteAt[];
  heads: { x: number; y: number; w: number; sp: number; open: boolean }[];
  box: { x0: number; y0: number; x1: number; y1: number };
}

export function pick(cells: LookCell[], loop: Pt[]): Picked | null {
  const around = cells.map((cell) => ({ cell, els: cell.els.filter((el) => el.voice === 0 && el.notes.some((n) => inside(loop, centre(n), heightOf(cell, n)))) })).filter((c) => c.els.length);
  if (!around.length) return null;
  // The staff with the most chords in the loop
  const count = new Map<number, number>();
  for (const { cell, els } of around) count.set(cell.staff, (count.get(cell.staff) ?? 0) + els.length);
  const staff = [...count].sort((a, b) => b[1] - a[1])[0][0];
  const of = around.filter((c) => c.cell.staff === staff).sort((a, b) => a.cell.tick - b.cell.tick);
  const from = of[0].els[0].tick;
  const last = of[of.length - 1].els;
  const to = last[last.length - 1].tick + last[last.length - 1].ticks;
  return span(cells, staff, from, to);
}

/** The chords of a staff between two ticks, with the rests between them */
export function span(cells: LookCell[], staff: number, from: number, to: number): Picked | null {
  const notes: NoteAt[] = [];
  const heads: Picked['heads'] = [];
  let page = 0;
  for (const cell of cells) {
    if (cell.staff !== staff) continue;
    for (const el of cell.els) {
      if (el.voice !== 0 || el.rest || el.tick < from || el.tick >= to) continue;
      page = cell.page;
      for (const n of el.notes) {
        notes.push({ staff, tick: el.tick, voice: 0, line: n.line });
        heads.push({ x: centre(n), y: heightOf(cell, n), w: n.w, sp: cell.sp, open: el.base > 0 && el.base < 4 });
      }
    }
  }
  if (!notes.length) return null;
  const box = {
    x0: Math.min(...heads.map((h) => h.x - h.w)),
    x1: Math.max(...heads.map((h) => h.x + h.w)),
    y0: Math.min(...heads.map((h) => h.y - 1.6 * h.sp)),
    y1: Math.max(...heads.map((h) => h.y + 1.6 * h.sp)),
  };
  return { staff, page, from, to, notes, heads, box };
}

/** What a zigzag takes out: the heads in the middle of what it covers; a rest the person wrote too (`mine`) */
export function under(cells: LookCell[], path: Pt[], mine: (staff: number, tick: number, ticks: number) => boolean): { cell: LookCell; el: LookEl; lines: number[] | null }[] {
  const x0 = Math.min(...path.map((p) => p.x));
  const x1 = Math.max(...path.map((p) => p.x));
  const y0 = Math.min(...path.map((p) => p.y));
  const y1 = Math.max(...path.map((p) => p.y));
  const out: { cell: LookCell; el: LookEl; lines: number[] | null }[] = [];
  for (const cell of cells) {
    if (cell.no) continue;
    for (const el of cell.els) {
      if (el.rest) {
        const x = el.x + el.w / 2;
        if (mine(cell.staff, el.tick, el.ticks) && x > x0 && x < x1 && y0 < cell.y + 3 * cell.sp && y1 > cell.y + cell.sp) out.push({ cell, el, lines: null });
        continue;
      }
      const lines = el.notes.filter((n) => centre(n) > x0 && centre(n) < x1 && heightOf(cell, n) > y0 - 0.3 * cell.sp && heightOf(cell, n) < y1 + 0.3 * cell.sp).map((n) => n.line);
      if (lines.length) out.push({ cell, el, lines: lines.length === el.notes.length ? null : lines });
    }
  }
  return out;
}

/** The heads an eraser passed over */
export function rubbed(cells: LookCell[], path: Pt[], reach: number, mine: (staff: number, tick: number, ticks: number) => boolean = () => false): { cell: LookCell; el: LookEl; lines: number[] | null }[] {
  const out: { cell: LookCell; el: LookEl; lines: number[] | null }[] = [];
  for (const cell of cells) {
    if (cell.no) continue;
    for (const el of cell.els) {
      if (el.rest) {
        // (only the ones written: the others are what fills the measure)
        if (mine(cell.staff, el.tick, el.ticks) && path.some((p) => p.x > el.x - reach && p.x < el.x + el.w + reach && p.y > cell.y + 0.3 * cell.sp - reach && p.y < cell.y + 3.7 * cell.sp + reach)) out.push({ cell, el, lines: null });
        continue;
      }
      const lines = el.notes.filter((n) => path.some((p) => Math.abs(p.x - centre(n)) < n.w / 2 + reach && Math.abs(p.y - heightOf(cell, n)) < cell.sp / 2 + reach)).map((n) => n.line);
      // Its stem, away from the heads, is all of it
      const { stem } = el;
      const ys = el.notes.map((n) => heightOf(cell, n));
      const [a, b] = stem ? (el.up ? [stem[1], Math.min(...ys) - 0.6 * cell.sp] : [Math.max(...ys) + 0.6 * cell.sp, stem[1]]) : [0, 0];
      const onStem = !!stem && !lines.length && path.some((p, i) => p.y > a - reach && p.y < b + reach && (Math.abs(p.x - stem[0]) < reach || (i > 0 && (path[i - 1].x - stem[0]) * (p.x - stem[0]) < 0)));
      if (lines.length || onStem) out.push({ cell, el, lines: onStem || lines.length === el.notes.length ? null : lines });
    }
  }
  return out;
}
