// From symbols to places (docs/CANETA.md, "Regras de lugar"): what the reader read on a staff, and what is printed there,
// give what to write and where. No DOM and no engine. Lengths are in the page's units; ticks are 480 to a quarter.
//
//  - A note goes right after what is at its left, over rests only: nothing printed is pushed nor taken out.
//  - A note at a chord's column goes in the chord.
//  - What does not fit its measure stays as ink, and says why.
//  - A beam, a flag, a dot, an accidental or a tie drawn at printed notes changes them.
import type { Base, Printed, ReadItem, ReadNote, ReadRest, Reading } from './inkRead';
import { snap } from './inkRead';
import type { Head, LookCell, LookEl, Op } from './inkWrite';

/** A measure of the staff the ink is on: where it is on the page, and what of it is under the open measure's paper */
export interface Slot {
  cell: LookCell;
  x0: number;
  x1: number;
  /** From here on, the rests are under the paper: nobody sees them, so nothing is after them. Null: they are all seen */
  open: number | null;
  /** The measure is as long as what is written in it, up to this, until its barline is drawn (ticks) */
  cap?: number;
}

/** Why some ink was not written: no room in its measure; between two notes with no room there; not where it can be; or it
 *  waits for ink at its left that was not read, whose time is not known */
export type Why = 'full' | 'between' | 'where' | 'after';
export interface Left {
  strokes: number[];
  why: Why;
  /** What was read there, and how much time is free where it goes: for the person to see why it does not fit */
  item?: ReadNote | ReadRest;
  room?: number;
}
export interface Placed {
  ops: Op[];
  /** For each symbol written: its strokes, and the chord or rest it became */
  made: { strokes: number[]; staff: number; tick: number; heads: number[]; rest: boolean; ticks: number }[];
  left: Left[];
}

const WHOLE = 1920;
export const ticksOf = (base: Base, dots: number): number => ((WHOLE / base) * (2 ** (dots + 1) - 1)) / 2 ** dots;
const lengthOf = (base: Base, dots: number): { num: number; den: number } => ({ num: 2 ** (dots + 1) - 1, den: base * 2 ** dots });

/** The printed chords of a staff as the reader sees them: `id` is their place in `els` */
export function printedOf(cells: LookCell[], origin: { x: number; y: number; sp: number }): { printed: Printed[]; els: { cell: LookCell; el: LookEl }[] } {
  const els: { cell: LookCell; el: LookEl }[] = [];
  const printed: Printed[] = [];
  for (const cell of cells) {
    for (const el of cell.els) {
      if (el.rest || el.voice !== 0) continue;
      const at = (x: number): number => (x - origin.x) / origin.sp;
      const first = el.notes.reduce((a, n) => (el.stem && Math.abs(n.x + n.w / 2 - el.stem[0]) < Math.abs(a.x + a.w / 2 - el.stem[0]) ? n : a));
      printed.push({
        id: els.length,
        x: at(first.x + first.w / 2),
        heads: el.notes.map((n) => n.line / 2),
        up: el.up,
        stem: el.stem ? { x: at(el.stem[0]), tip: (el.stem[1] - origin.y) / origin.sp } : null,
        base: Math.min(32, Math.max(1, el.base)) as Base,
        dots: el.dots,
      });
      els.push({ cell, el });
    }
  }
  return { printed, els };
}

/** One staff's reading placed. `x` in the reading is in spaces from `origin.x`. `mine` says whether a rest at a tick is one
 *  the person wrote: those are never written over nor taken as empty. */
export function place(
  reading: Reading,
  slots: Slot[],
  origin: { x: number; y: number; sp: number },
  els: { cell: LookCell; el: LookEl }[],
  mine: (staff: number, tick: number, ticks: number) => boolean,
  /** Where there is ink not read (doubts, heads with no stem yet), in the reading's x: what is at its right waits */
  unread: number[] = [],
  skip: ReadonlyMap<number, Why> = new Map(),
): Placed {
  const ops: Op[] = [];
  const made: Placed['made'] = [];
  const left: Left[] = [];
  const pageX = (x: number): number => origin.x + x * origin.sp;
  const slotAt = (x: number): Slot | undefined => slots.find((s) => x >= s.x0 && x < s.x1) ?? slots.filter((s) => x >= s.x0 - origin.sp && x < s.x1 + origin.sp)[0];
  const headsOf = (note: ReadNote): Head[] => {
    const heads = new Map<number, Head>();
    for (const h of note.heads) heads.set(Math.round(snap(h.y) * 2), { line: Math.round(snap(h.y) * 2), ...(h.sign ? { sign: h.sign } : {}) });
    return [...heads.values()].sort((a, b) => a.line - b.line);
  };

  /** Where each symbol went, by its place in the reading: for the ties */
  const where = new Map<number, { staff: number; tick: number; lines: number[] }>();
  /** The printed chords whose own time or place changed */
  const moved = new Map<number, { staff: number; tick: number }>();

  // Printed chords changed: beams first, all of a beam together
  const changes = reading.items.map((item, at) => ({ item, at })).filter((i): i is { item: ReadNote; at: number } => i.item.type === 'note' && i.item.printed !== undefined);
  const beamed = new Set<ReadNote>();
  const out = new Set<ReadNote>();
  for (const { item } of changes) {
    if (item.beam === undefined || beamed.has(item)) continue;
    const mates = changes.map((c) => c.item).filter((o) => o.beam === item.beam);
    mates.forEach((o) => beamed.add(o));
    const drawnToo = reading.items.some((o) => o.type === 'note' && o.printed === undefined && o.beam === item.beam);
    const of = mates.map((o) => ({ o, ...els[o.printed!] })).sort((a, b) => a.el.tick - b.el.tick);
    const strokes = [...new Set(mates.flatMap((o) => o.strokes))];
    const staff = of[0].cell.staff;
    const same = of.every((c) => c.cell === of[0].cell && c.o.base === of[0].o.base && !c.el.tuplet && c.el.notes.every((n) => !n.tied));
    // (one after the other, with nothing but the rests of their own time between them)
    const row = of[0].cell.els.filter((e) => e.voice === 0 && !e.rest && e.tick >= of[0].el.tick && e.tick <= of[of.length - 1].el.tick);
    const shorter = of.every((c) => ticksOf(c.o.base, 0) <= c.el.ticks);
    if (!same || drawnToo || row.length !== of.length || !shorter || of.length < 2) {
      left.push({ strokes, why: 'where' });
      mates.forEach((o) => out.add(o));
      continue;
    }
    const last = of[of.length - 1].el;
    // Nothing gets shorter: they only had no beam
    const d = ticksOf(of[0].o.base, 0);
    ops.push({ k: 'beam', staff, ticks: of.map((c) => c.el.tick), ...lengthOf(of[0].o.base, 0), end: last.tick + last.ticks });
    of.forEach((c, i) => {
      const tick = of[0].el.tick + i * d;
      moved.set(c.o.printed!, { staff, tick });
      made.push({ strokes: i ? [] : strokes, staff, tick, heads: c.el.notes.map((n) => n.line), rest: false, ticks: d });
    });
  }
  for (const { item } of changes) {
    if (out.has(item)) continue;
    const { cell, el } = els[item.printed!];
    const at = moved.get(item.printed!) ?? { staff: cell.staff, tick: el.tick };
    const add = headsOf(item).filter((h) => !el.notes.some((n) => n.line === h.line));
    const signs = headsOf(item).filter((h) => h.sign && el.notes.some((n) => n.line === h.line));
    let ticks = el.ticks;
    if (!beamed.has(item) && (item.base !== el.base || (item.dots && !el.dots))) {
      const dots = item.base === el.base ? Math.max(item.dots, el.dots) : item.dots;
      ticks = ticksOf(item.base, dots);
      // Longer: over the rest that follows, and nothing else
      const room = roomAfter(cell, el.tick, el.tick, mine);
      if (el.tuplet || el.tick + ticks > room) {
        left.push({ strokes: item.strokes, why: 'full', item, room: room - el.tick });
        continue;
      }
      ops.push({ k: 'len', staff: at.staff, tick: at.tick, voice: 0, ...lengthOf(item.base, dots) });
    }
    if (add.length) ops.push({ k: 'add', staff: at.staff, tick: at.tick, voice: 0, heads: add });
    for (const h of signs) ops.push({ k: 'sign', staff: at.staff, tick: at.tick, voice: 0, line: h.line, sign: h.sign! });
    if (!beamed.has(item)) made.push({ strokes: item.strokes, staff: at.staff, tick: at.tick, heads: [...el.notes.map((n) => n.line), ...add.map((h) => h.line)], rest: false, ticks });
  }

  // The notes and rests written now, measure by measure, from the left
  const news = reading.items
    .map((item, at) => ({ item, at }))
    .filter((i): i is { item: ReadNote | ReadRest; at: number } => i.item.type === 'rest' || (i.item.type === 'note' && i.item.printed === undefined))
    .sort((a, b) => a.item.x - b.item.x);
  const bySlot = new Map<Slot, typeof news>();
  for (const n of news) {
    const slot = slotAt(pageX(n.item.x));
    const why = skip.get(n.at);
    if (why) left.push({ strokes: n.item.strokes, why });
    else if (!slot || slot.cell.no) left.push({ strokes: n.item.strokes, why: 'where' });
    else bySlot.set(slot, [...(bySlot.get(slot) ?? []), n]);
  }
  for (const [slot, list] of bySlot) {
    const { cell } = slot;
    const end = cell.tick + (slot.cap ?? cell.ticks);
    // What is seen in the measure, in its time: the chords, and the rests not under the paper
    const seen = cell.els.filter((e) => e.voice === 0 && (!e.rest || slot.open === null || e.x + e.w / 2 < slot.open || mine(cell.staff, e.tick, e.ticks)) && !(e.rest && !e.base && !mine(cell.staff, e.tick, e.ticks)));
    /** What this conversion wrote, and what was there: nothing new goes over it */
    const busy = cell.els.filter((e) => e.voice === 0 && (!e.rest || e.tuplet)).map((e) => [e.tick, e.tick + e.ticks]);
    /** The rests the person wrote: what is drawn right on one takes its place */
    const own = cell.els.filter((e) => e.voice === 0 && e.rest && !e.tuplet && mine(cell.staff, e.tick, e.ticks)).map((e) => [e.tick, e.tick + e.ticks]);
    let after = -1;
    let onto: { beam?: number } | null = null;
    // (a symbol that did not fit: the ones after it would fall before it, so they wait with it, up to the next thing printed)
    let stop: { why: Why; until: number } | null = null;
    for (const { item, at } of list) {
      const x = pageX(item.x);
      if (unread.some((u) => pageX(u) < x && slotAt(pageX(u)) === slot && !seen.some((e) => e.x + e.w / 2 > pageX(u) && e.x + e.w / 2 < x))) {
        left.push({ strokes: item.strokes, why: 'after' });
        continue;
      }
      const before = seen.filter((e) => e.x + e.w / 2 < x).pop();
      const next = seen.find((e) => e.x + e.w / 2 >= x);
      if (item.type === 'note') {
        const column = seen.find((e) => !e.rest && Math.abs(e.x + e.w / 2 - x) < 0.75 * cell.sp);
        const add = column && headsOf(item).filter((h) => !column.notes.some((n) => n.line === h.line));
        if (column && add!.length && item.base === column.base) {
          ops.push({ k: 'add', staff: cell.staff, tick: column.tick, voice: 0, heads: add! });
          made.push({ strokes: item.strokes, staff: cell.staff, tick: column.tick, heads: [...column.notes.map((n) => n.line), ...add!.map((h) => h.line)], rest: false, ticks: column.ticks });
          where.set(at, { staff: cell.staff, tick: column.tick, lines: add!.map((h) => h.line) });
          continue;
        }
      }
      if (stop && x < stop.until) {
        left.push({ strokes: item.strokes, why: stop.why });
        continue;
      }
      stop = null;
      const whole = item.type === 'rest' && item.base === 1 && !item.dots;
      const ticks = whole && cell.ticks !== WHOLE ? cell.ticks : ticksOf(item.base, item.dots);
      const target = seen.find((e) => e.rest && e.base && !e.tuplet && e.ticks < cell.ticks && Math.abs(e.x + e.w / 2 - x) < 0.8 * cell.sp && e.tick + e.ticks > after);
      const beam = item.type === 'note' ? item.beam : undefined;
      const lax: boolean = !!target || (!!onto && beam !== undefined && onto.beam === beam);
      const fits = (from: number, over: boolean): boolean => from + ticks <= end && ![...busy, ...(over ? [] : own)].some(([a, b]) => a < from + ticks && b > from);
      const from = Math.max(after, before ? (before.rest && before.tick < after ? after : before.tick + before.ticks) : cell.tick);
      // (a rest seen at its left that is in the way of what fits over it)
      const over = before?.rest && !mine(cell.staff, before.tick, before.ticks) && !before.tuplet ? Math.max(after, before.tick) : from;
      const on = target ? Math.max(after, target.tick) : from;
      const tick: number | null = lax && fits(on, true) ? on : fits(from, false) ? from : fits(over, false) ? over : null;
      if (tick === null) {
        const why = next && !next.rest ? 'between' : 'full';
        const start = lax ? on : Math.min(from, over);
        const until = Math.min(end, ...[...busy, ...(lax ? [] : own)].filter(([, b]) => b > start).map(([a]) => a));
        left.push({ strokes: item.strokes, why, item, room: Math.max(0, until - start) });
        stop = { why, until: next ? next.x + next.w / 2 : Infinity };
        onto = null;
        continue;
      }
      onto = lax && tick === on ? { beam } : null;
      after = tick + ticks;
      busy.push([tick, after]);
      const length = whole && cell.ticks !== WHOLE ? { num: cell.ticks, den: WHOLE } : lengthOf(item.base, item.dots);
      if (item.type === 'rest') {
        ops.push({ k: 'rest', staff: cell.staff, tick, ...length });
        made.push({ strokes: item.strokes, staff: cell.staff, tick, heads: [], rest: true, ticks });
      } else {
        const heads = headsOf(item);
        ops.push({ k: 'note', staff: cell.staff, tick, ...length, heads, ...(item.beam !== undefined ? { beam: item.beam } : {}) });
        made.push({ strokes: item.strokes, staff: cell.staff, tick, heads: heads.map((h) => h.line), rest: false, ticks });
        where.set(at, { staff: cell.staff, tick, lines: heads.map((h) => h.line) });
      }
    }
  }

  // Notes under one beam go in together or not at all
  const parted = new Map(skip);
  for (const { item, at } of news) {
    if (item.type !== 'note' || item.beam === undefined || where.has(at)) continue;
    const why = left.find((l) => l.strokes === item.strokes)?.why ?? 'full';
    for (const o of news) if (o.item.type === 'note' && o.item.beam === item.beam) parted.set(o.at, why);
  }
  if (parted.size > skip.size) return place(reading, slots, origin, els, mine, unread, parted);

  // The ties, when both their notes are there and nothing is between them
  const spot = (ref: { item?: number; printed?: number }, line: number): { staff: number; tick: number } | null => {
    if (ref.item !== undefined) {
      const w = where.get(ref.item);
      return w && w.lines.includes(line) ? w : null;
    }
    const known = els[ref.printed!];
    return known && known.el.notes.some((n) => n.line === line) ? (moved.get(ref.printed!) ?? { staff: known.cell.staff, tick: known.el.tick }) : null;
  };
  for (const item of reading.items) {
    if (item.type === 'slur') {
      const at = (ref: typeof item.from): { staff: number; tick: number; lines: number[] } | undefined => {
        if (ref.item !== undefined) return where.get(ref.item);
        const { cell, el } = els[ref.printed!];
        return { ...(moved.get(ref.printed!) ?? { staff: cell.staff, tick: el.tick }), lines: el.notes.map((n) => n.line) };
      };
      const [from, to] = [at(item.from), at(item.to)];
      if (!from || !to || to.tick <= from.tick) left.push({ strokes: item.strokes, why: 'where' });
      else {
        ops.push({ k: 'slur', staff: from.staff, tick: from.tick, to: to.tick });
        const known = made.find((m) => m.tick === from.tick && m.staff === from.staff);
        if (known) known.strokes.push(...item.strokes);
        else made.push({ strokes: item.strokes, staff: from.staff, tick: from.tick, heads: from.lines, rest: false, ticks: 0 });
      }
      continue;
    }
    if (item.type !== 'tie') continue;
    const line = Math.round(item.y * 2);
    const from = spot(item.from, line);
    const to = spot(item.to, line);
    if (!from || !to || to.tick <= from.tick) {
      left.push({ strokes: item.strokes, why: 'where' });
      continue;
    }
    ops.push({ k: 'tie', staff: from.staff, tick: from.tick, line, to: to.tick });
    const known = made.find((m) => m.tick === from.tick && m.staff === from.staff);
    if (known) known.strokes.push(...item.strokes);
    else made.push({ strokes: item.strokes, staff: from.staff, tick: from.tick, heads: [line], rest: false, ticks: 0 });
  }
  return { ops: order(ops), made, left };
}

/** The box of a rest, that hangs or sits: in a measure with anything else in it, it can only be a half rest */
export function settleRests(reading: Reading, slots: Slot[], origin: { x: number; y: number; sp: number }, mine: (staff: number, tick: number, ticks: number) => boolean): void {
  const slotOf = (x: number): Slot | undefined => slots.find((s) => origin.x + x * origin.sp >= s.x0 && origin.x + x * origin.sp < s.x1);
  const shared = (x: number, self: unknown): boolean => {
    const slot = slotOf(x);
    if (!slot || slot.cell.no) return false;
    return slot.cell.els.some((e) => e.voice === 0 && (!e.rest || e.tuplet || mine(slot.cell.staff, e.tick, e.ticks))) || reading.items.some((i) => i !== self && (i.type === 'note' || i.type === 'rest') && slotOf(i.x) === slot);
  };
  for (const item of reading.items) if (item.type === 'rest' && item.base === 1 && shared(item.x, item)) item.base = 2;
  reading.doubts = reading.doubts.filter((d) => {
    const half = d.choices.find((c): c is ReadRest => c.type === 'rest' && c.base === 2);
    if (!half || d.mates.length || d.choices.some((c) => c.type !== 'rest' || c.base > 2) || !shared(d.x, null)) return true;
    reading.items.push({ ...half, strokes: d.strokes });
    return false;
  });
}

/** Until when nothing but rests nobody wrote follows a chord, in its measure */
function roomAfter(cell: LookCell, tick: number, self: number, mine: (staff: number, tick: number, ticks: number) => boolean): number {
  const next = cell.els.find((e) => e.voice === 0 && e.tick > tick && e.tick !== self && (!e.rest || e.tuplet || mine(cell.staff, e.tick, e.ticks)));
  return next ? next.tick : cell.tick + cell.ticks;
}

const PLACE = { beam: 0, len: 1, add: 2, sign: 2, note: 2, rest: 2, tie: 3, slur: 3, erase: 4, meter: 0, size: 5, next: 6 };
/** Changes of what is printed first, then what is new from the left, then the ties */
const order = (ops: Op[]): Op[] => ops.map((op, i) => ({ op, i })).sort((a, b) => PLACE[a.op.k] - PLACE[b.op.k] || tickOf(a.op) - tickOf(b.op) || a.i - b.i).map(({ op }) => op);
const tickOf = (op: Op): number => (op.k === 'beam' ? op.ticks[0] : op.tick);
export type { ReadItem };

/** The free part of a measure: from the end of the last thing written in it. Null when it has none, or can't be written. */
export function freeFrom(cell: LookCell, mine: (staff: number, tick: number, ticks: number) => boolean): { tick: number; x: number } | null {
  if (cell.no) return null;
  let last: LookEl | null = null;
  for (const e of cell.els) if (e.voice === 0 && (!e.rest || e.tuplet || mine(cell.staff, e.tick, e.ticks))) last = e;
  const tick = last ? last.tick + last.ticks : cell.tick;
  if (tick >= cell.tick + cell.ticks) return null;
  return { tick, x: last ? last.x + last.w + (last.dots ? 1.1 : 0.55) * cell.sp : cell.start + 0.5 * cell.sp };
}
