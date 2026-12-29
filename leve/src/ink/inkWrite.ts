// What the pen mode asks the engine and writes in the score (docs/CANETA.md), by the plugins' interface (pluginRuntime.ts),
// as a plugin would: nothing new in the engine. What reads changes nothing; what writes is one step to undo, whole or not
// at all. Ticks are 480 to a quarter; lines are half spaces from the top line down.
import { spell } from './inkPitch';
import type { Sign } from './inkRead';

/** The plugins' interface measures in 1/1200 of an inch, by line spaces; the pages' draw commands, in 1/360. */
const UNIT = 360 / 1200;

const COMMON = `
const at_ = (staff, tick, voice) => { const c = curScore.newCursor(); c.staffIdx = staff; c.voice = voice || 0; c.rewindToTick(tick); return c.element && c.tick === tick ? c.element : null; };
const lineOf_ = (n) => Math.round(n.posY * 2);
const altOf_ = (tpc) => Math.floor((tpc + 1) / 7) - 2;
const measure_ = (tick) => { for (let m = curScore.firstMeasure; m; m = m.nextMeasure) if (tick < m.tick.ticks + m.ticks.ticks) return m; return null; };
const spell_ = ${spell.toString()};
`;

// --- Reading

export interface LookNote {
  line: number;
  x: number;
  w: number;
  pitch: number;
  tpc: number;
  sign: boolean;
  tied: boolean;
}
export interface LookEl {
  voice: number;
  tick: number;
  ticks: number;
  /** The duration as written: 1 a whole, 4 a quarter…; 0 for a rest of the whole measure */
  base: number;
  dots: number;
  rest: boolean;
  tuplet: boolean;
  x: number;
  w: number;
  up: boolean;
  /** Its stem's place and its free end, in the page's units */
  stem: [x: number, tip: number] | null;
  notes: LookNote[];
}
/** A measure of a staff, as it is on the page: the lengths in the page's units */
export interface LookCell {
  measure: number;
  staff: number;
  page: number;
  tick: number;
  ticks: number;
  x0: number;
  x1: number;
  /** Where its first note could go: after the clef, the key and the time signature */
  start: number;
  /** Its top line */
  y: number;
  /** The space between two lines */
  sp: number;
  clef: number;
  key: number;
  /** A quarter's, or a dotted quarter's in a compound time, in ticks: for the space each beat is given */
  beats: number;
  /** Why the pen can't write here */
  no: '' | 'tab' | 'drums' | 'lines' | 'rests';
  els: LookEl[];
}

const CELL = 14;
const EL = 13;
const NOTE = 7;

/** The measures of a page from `x0` to `x1` (the page's units), and the ones in `also` wherever they are, each staff, a list
 *  of numbers each */
export const LOOK = (page: number, x0: number, x1: number, also: number[] = []): string => `${COMMON}
const also = ${JSON.stringify(also)};
const cells = [];
const staves = curScore.staves;
let i = -1;
let was = null;
for (let m = curScore.firstMeasureMM; m; m = m.nextMeasureMM) {
  i += 1;
  const T = m.tick;
  const first = staves[0];
  const unit = first.spatium(T) / (first.staffMag(T) || 1) * ${UNIT};
  const mx = m.pagePos.x * unit;
  const mw = m.bbox.width * unit;
  if (!also.includes(i) && (mx > ${x1} || mx + mw < ${x0})) continue;
  const page = m.parent && m.parent.parent ? m.parent.parent.pageNumber : 0;
  if (!also.includes(i) && page !== ${page}) continue;
  const time = m.timesigActual || m.ticks;
  for (let staff = 0; staff < staves.length; staff += 1) {
    const st = staves[staff];
    if (!st.show) continue;
    const sp = st.spatium(T) * ${UNIT};
    const no = st.isTabStaff(T) ? 1 : st.isDrumStaff(T) ? 2 : st.lines(T) !== 5 ? 3 : m.isMMRestStart || m.mmRest ? 4 : 0;
    let y = null;
    let start = mx;
    const els = [];
    for (let s = m.firstSegment; s; s = s.nextInMeasure) {
      if (s.segmentType !== Segment.ChordRest) {
        const e = s.elementAt(staff * 4);
        if (e && s.tick === T.ticks && s.segmentType !== Segment.EndBarLine && !els.length) start = Math.max(start, (e.pagePos.x + e.bbox.x + e.bbox.width) * sp);
        continue;
      }
      for (let voice = 0; voice < 4; voice += 1) {
        const e = s.elementAt(staff * 4 + voice);
        if (!e || (e.type !== Element.CHORD && e.type !== Element.REST)) continue;
        const rest = e.type === Element.REST;
        const p = e.pagePos;
        if (y === null) y = (p.y - e.posY) * sp;
        const d = e.duration;
        const whole = rest && e.isFullMeasureRest;
        const dots = whole ? 0 : [1, 3, 7, 15].indexOf(d.numerator);
        const notes = [];
        let x = 1e9, right = -1e9, stem = null, up = false;
        if (rest) { x = (p.x + e.bbox.x) * sp; right = x + e.bbox.width * sp; }
        else {
          for (const n of e.notes) {
            const nx = (n.pagePos.x + n.bbox.x) * sp, nw = n.bbox.width * sp;
            x = Math.min(x, nx); right = Math.max(right, nx + nw);
            notes.push(lineOf_(n), nx, nw, n.pitch, n.tpc, n.accidental ? 1 : 0, n.tieForward || n.tieBack ? 1 : 0);
          }
          const t = e.stem;
          if (t) {
            const a = (t.pagePos.y + t.bbox.y) * sp, b = a + t.bbox.height * sp;
            const heads = e.notes.map((n) => n.pagePos.y * sp);
            up = Math.min(...heads) - a > b - Math.max(...heads);
            stem = [(t.pagePos.x + t.bbox.x + t.bbox.width / 2) * sp, up ? a : b];
          }
        }
        els.push(voice, s.tick, e.actualDuration.ticks, whole ? 0 : Math.round(d.denominator / (dots < 1 ? 1 : 2 ** dots)), Math.max(0, dots), rest ? 1 : 0, e.tuplet ? 1 : 0, x, right - x, up ? 1 : 0, stem ? stem[0] : -1, stem ? stem[1] : -1, notes.length / ${NOTE}, ...notes);
      }
    }
    if (y === null) continue;
    cells.push([i, staff, page, T.ticks, m.ticks.ticks, mx, mx + mw, start, y, sp, st.clefType(T), st.key(T), time.denominator === 8 && time.numerator % 3 === 0 ? 720 : 1920 / time.denominator, no, ...els]);
  }
}
out.value = cells;`;

const NO = ['', 'tab', 'drums', 'lines', 'rests'] as const;
export function readLook(answer: unknown): LookCell[] | null {
  if (!Array.isArray(answer)) return null;
  return (answer as number[][]).map((v) => {
    const [measure, staff, page, tick, ticks, x0, x1, start, y, sp, clef, key, beats, no] = v;
    const els: LookEl[] = [];
    let i = CELL;
    while (i < v.length) {
      const [voice, t, d, base, dots, rest, tuplet, x, w, up, sx, tip, count] = v.slice(i, i + EL);
      i += EL;
      const notes: LookNote[] = [];
      for (let n = 0; n < count; n += 1, i += NOTE) {
        const [line, nx, nw, pitch, tpc, sign, tied] = v.slice(i, i + NOTE);
        notes.push({ line, x: nx, w: nw, pitch, tpc, sign: !!sign, tied: !!tied });
      }
      els.push({ voice, tick: t, ticks: d, base, dots, rest: !!rest, tuplet: !!tuplet, x, w, up: !!up, stem: sx < 0 ? null : [sx, tip], notes });
    }
    return { measure, staff, page, tick, ticks, x0, x1, start, y, sp, clef, key, beats, no: NO[no], els };
  });
}

// --- Writing

export interface Head {
  line: number;
  sign?: Sign;
}
export type Op =
  | { k: 'note'; staff: number; tick: number; num: number; den: number; heads: Head[]; beam?: number }
  | { k: 'rest'; staff: number; tick: number; num: number; den: number }
  /** Heads added to a chord */
  | { k: 'add'; staff: number; tick: number; voice: number; heads: Head[] }
  | { k: 'sign'; staff: number; tick: number; voice: number; line: number; sign: Sign }
  /** A chord or a rest made longer or shorter */
  | { k: 'len'; staff: number; tick: number; voice: number; num: number; den: number }
  /** Chords one after the other made of this duration and put together, in their own time */
  | { k: 'beam'; staff: number; ticks: number[]; num: number; den: number; end: number }
  | { k: 'tie'; staff: number; tick: number; line: number; to: number }
  | { k: 'slur'; staff: number; tick: number; to: number }
  /** The measure at `tick` made this long, as its barline was drawn: with a time signature from it on, or it alone */
  | { k: 'size'; staff: number; tick: number; ticks: number; meter: [num: number, den: number]; once: boolean }
  /** A time signature */
  | { k: 'meter'; staff: number; tick: number; meter: [num: number, den: number] }
  /** The measure at `tick` was closed: there is one after it */
  | { k: 'next'; staff: number; tick: number }
  /** Notes of a chord (all of them without `lines`) or a rest taken out */
  | { k: 'erase'; staff: number; tick: number; voice: number; lines?: number[] };

export interface Written {
  /** Each chord or rest written or changed: its staff, tick and pitches */
  at: [staff: number, tick: number, pitches: number[]][];
}

/** One command of the score: all of it, or none when something in it fails */
const one = (name: string, body: string): string => `${COMMON}
curScore.startCmd(${JSON.stringify(name)});
try {
${body}
curScore.endCmd();
} catch (error) {
curScore.endCmd(true);
out.value = { failed: String(error && error.message || error) };
}`;

/** What is around in a measure, kept in step with what is written: the notes with their accidentals, and one the engine
 *  placed, to count the others from */
const PITCHES = `
const SIGN = { sharp: 1, natural: 0, flat: -1, sharp2: 2, flat2: -2 };
const KIND = { sharp: Accidental.SHARP, natural: Accidental.NATURAL, flat: Accidental.FLAT, sharp2: Accidental.SHARP2, flat2: Accidental.FLAT2 };
const seen_ = new Map();
const lay_ = (tick) => { const m = measure_(tick); curScore.doLayout(m.tick, fraction(m.tick.ticks + m.ticks.ticks, 1920)); };
const around_ = (staff, tick) => {
  const m = measure_(tick);
  const id = staff + ' ' + m.tick.ticks;
  let known = seen_.get(id);
  if (known) return known;
  known = { near: [], refs: new Map() };
  for (let s = m.firstSegment; s; s = s.nextInMeasure) {
    if (s.segmentType !== Segment.ChordRest) continue;
    for (let v = 0; v < 4; v += 1) {
      const e = s.elementAt(staff * 4 + v);
      if (!e || e.type !== Element.CHORD) continue;
      for (const n of e.notes) see_(known, staff, s.tick, n);
    }
  }
  seen_.set(id, known);
  return known;
};
const see_ = (known, staff, tick, n) => {
  known.refs.set(curScore.staves[staff].clefType(fraction(tick, 1920)), { line: lineOf_(n), tpc: n.tpc, pitch: n.pitch });
  // (a note tied from the measure before does not give its accidental to the ones after it)
  if (n.tieBack && !n.accidental && n.tieBack.startNote && measure_(n.tieBack.startNote.parent.parent.tick).tick.ticks !== measure_(tick).tick.ticks) return;
  known.near.push({ tick, line: lineOf_(n), alt: altOf_(n.tpc) });
};
const pitch_ = (staff, tick, line, sign, probe) => {
  const known = around_(staff, tick);
  const clef = curScore.staves[staff].clefType(fraction(tick, 1920));
  if (!known.refs.has(clef)) {
    probe();
    lay_(tick);
    const n = at_(staff, tick).notes[0];
    known.refs.set(clef, { line: lineOf_(n), tpc: n.tpc, pitch: n.pitch });
  }
  return spell_(known.refs.get(clef), curScore.staves[staff].key(fraction(tick, 1920)), known.near, tick, line, sign === undefined ? null : SIGN[sign]);
};
const cursor_ = (staff, tick, voice) => {
  const go = () => { const c = curScore.newCursor(); c.staffIdx = staff; c.voice = voice || 0; c.rewindToTick(tick); return c; };
  let c = go();
  if (c.tick === tick && c.element) return c;
  // (in the middle of a rest: the rest is written up to there)
  const m = measure_(tick);
  let rest = null;
  for (let s = m.firstSegment; s && s.tick < tick; s = s.nextInMeasure) if (s.segmentType === Segment.ChordRest) rest = s.elementAt(staff * 4 + (voice || 0)) || rest;
  if (!rest || rest.type !== Element.REST) throw new Error('no place at ' + tick);
  rests_(staff, rest.parent.tick, tick);
  c = go();
  if (c.tick !== tick || !c.element) throw new Error('no place at ' + tick);
  return c;
};
const note_ = (e, line) => e && e.type === Element.CHORD ? e.notes.find((n) => lineOf_(n) === line) : null;
const rests_ = (staff, from, to) => {
  const zero = measure_(from).tick.ticks;
  while (from < to) {
    let d = 960;
    while (d > 15 && ((from - zero) % d || from + d > to)) d /= 2;
    const c = cursor_(staff, from); c.setDuration(d, 1920); c.addRest();
    from += d;
  }
};
const drop_ = (e) => { (e.type === Element.CHORD ? e.notes : [e]).forEach((n, i) => curScore.selection.select(n, i > 0)); cmd('delete'); };
`;

export const WRITE = (ops: Op[]): string => one('Draw with the pen', `${PITCHES}
const ops = ${JSON.stringify(ops)};
const done = new Map();
// (the measures are others from there on: a layout of a part of them would go by the ones that are gone, and the engine stops)
const all_ = () => { seen_.clear(); curScore.doLayout(fraction(0, 1), fraction(-1, 1)); };
const meter_ = (tick, [num, den]) => {
  const c = curScore.newCursor(); c.staffIdx = 0; c.voice = 0; c.rewindToTick(tick);
  const t = newElement(Element.TIMESIG); t.timesig = fraction(num, den); c.add(t);
  all_();
};
const size_ = (op) => {
  if (!op.once) return meter_(op.tick, op.meter);
  const m = measure_(op.tick);
  // (what is written past the barline, in a staff that is not shown, say, is never taken out)
  for (let s = m.firstSegment; s; s = s.nextInMeasure) {
    if (s.segmentType !== Segment.ChordRest) continue;
    for (let track = 0; track < curScore.ntracks; track += 1) { const e = s.elementAt(track); if (e && e.type === Element.CHORD && s.tick + e.actualDuration.ticks > op.tick + op.ticks) throw new Error('a note goes past the barline'); }
  }
  m.timesigActual = fraction(op.meter[0], op.meter[1]);
  all_();
};
const longer_ = (op) => op.k === 'size' && op.ticks > measure_(op.tick).ticks.ticks;
for (const op of ops) if (op.k === 'meter') meter_(op.tick, op.meter);
const grown_ = ops.filter(longer_);
grown_.forEach(size_);
const mark = (staff, tick) => done.set(staff + ' ' + tick, [staff, tick]);
const put = [];
const chord = (op, c, more) => {
  for (const h of op.heads) {
    const p = pitch_(op.staff, op.tick, h.line, h.sign, () => { const t = cursor_(op.staff, op.tick); t.setDuration(op.num, op.den); t.addNote(60, false); });
    put.push({ op, h, p });
  }
  op.heads.forEach((h, i) => {
    const p = put[put.length - op.heads.length + i].p;
    if (more && i === 0) c.rewindToTick(op.tick);
    c.addNote(p.pitch, more || i > 0);
    around_(op.staff, op.tick).near.push({ tick: op.tick, line: h.line, alt: p.alt });
  });
  mark(op.staff, op.tick);
};
for (const op of ops) {
  if (op.k === 'note') {
    if (op.heads.length) pitch_(op.staff, op.tick, op.heads[0].line, undefined, () => { const t = cursor_(op.staff, op.tick); t.setDuration(op.num, op.den); t.addNote(60, false); });
    const c = cursor_(op.staff, op.tick); c.setDuration(op.num, op.den);
    chord(op, c, false);
  } else if (op.k === 'rest') {
    const c = cursor_(op.staff, op.tick); c.setDuration(op.num, op.den); c.addRest(); mark(op.staff, op.tick);
  } else if (op.k === 'add') {
    const c = cursor_(op.staff, op.tick, op.voice); const d = c.element.duration; c.setDuration(d.numerator, d.denominator);
    chord(op, c, true);
  } else if (op.k === 'len') {
    at_(op.staff, op.tick, op.voice).duration = fraction(op.num, op.den); mark(op.staff, op.tick);
  } else if (op.k === 'beam') {
    const d = 1920 * op.num / op.den;
    const from = op.ticks[0];
    for (const tick of [...op.ticks].reverse()) {
      const e = at_(op.staff, tick);
      if (e.duration.ticks > d) e.duration = fraction(op.num, op.den);
    }
    op.ticks.forEach((tick, i) => {
      const to = from + i * d;
      if (to !== tick) {
        const e = at_(op.staff, tick);
        const notes = e.notes.map((n) => [n.pitch, n.tpc]);
        const c = cursor_(op.staff, to); c.setDuration(op.num, op.den);
        notes.forEach(([p], j) => c.addNote(p, j > 0));
        const made = at_(op.staff, to);
        notes.forEach(([p, tpc]) => { const n = made.notes.find((o) => o.pitch === p); if (n && n.tpc !== tpc) n.tpc = tpc; });
        drop_(at_(op.staff, tick));
      }
      mark(op.staff, to);
    });
    if (from + op.ticks.length * d < op.end) rests_(op.staff, from + op.ticks.length * d, op.end);
  }
}
// The lines the engine gave, and the accidentals drawn: the ones it would not show are shown, as they were written
for (const m of new Set(ops.map((op) => measure_(op.tick === undefined ? op.ticks[0] : op.tick).tick.ticks))) lay_(m);
for (const { op, h, p } of put) {
  const e = at_(op.staff, op.tick, op.voice);
  const n = e.notes.find((o) => o.pitch === p.pitch && lineOf_(o) === h.line) || e.notes.find((o) => o.pitch === p.pitch);
  if (!n) throw new Error('no note at ' + op.tick);
  if (lineOf_(n) !== h.line) { n.tpc = p.tpc; lay_(op.tick); if (lineOf_(n) !== h.line) throw new Error('the note at ' + op.tick + ' is on line ' + lineOf_(n) + ', not ' + h.line); }
}
for (const { op, h } of put) if (h.sign) note_(at_(op.staff, op.tick, op.voice), h.line).accidentalType = KIND[h.sign];
for (const op of ops) if (op.k === 'sign') { const n = note_(at_(op.staff, op.tick, op.voice), op.line); if (!n) throw new Error('no note for the accidental'); n.accidentalType = KIND[op.sign]; mark(op.staff, op.tick); }
for (const op of ops) {
  if (op.k !== 'tie') continue;
  const a = note_(at_(op.staff, op.tick), op.line);
  let b = note_(at_(op.staff, op.to), op.line);
  if (!a || !b) throw new Error('no notes for the tie');
  if (a.tieForward) continue;
  if (b.pitch !== a.pitch) { b.accidentalType = { '1': Accidental.SHARP, '0': Accidental.NATURAL, '-1': Accidental.FLAT }[altOf_(a.tpc)]; }
  curScore.selection.select(a); cmd('tie');
  if (!note_(at_(op.staff, op.tick), op.line).tieForward) throw new Error('not tied');
  mark(op.staff, op.tick); mark(op.staff, op.to);
}
for (const op of ops) {
  if (op.k !== 'slur') continue;
  const a = at_(op.staff, op.tick), b = at_(op.staff, op.to);
  if (!a || !b || a.type !== Element.CHORD || b.type !== Element.CHORD) throw new Error('no notes for the slur');
  curScore.selection.select(a.notes[0]); curScore.selection.select(b.notes[0], true); cmd('add-slur');
  mark(op.staff, op.tick); mark(op.staff, op.to);
}
for (const op of ops) {
  if (op.k !== 'erase') continue;
  const e = at_(op.staff, op.tick, op.voice);
  if (!e) continue;
  if (!op.lines || e.type !== Element.CHORD || op.lines.length >= e.notes.length) drop_(e);
  else for (const line of op.lines) { const n = note_(at_(op.staff, op.tick, op.voice), line); if (n) drop_(n); }
}
for (const op of ops) if (op.k === 'size' && !grown_.includes(op)) size_(op);
for (const op of ops) if (op.k === 'next' && !measure_(op.tick).nextMeasure) curScore.appendMeasures(1);
// Notes drawn under one beam that the time signature would part
const beams = new Map();
for (const op of ops) if (op.k === 'note' && op.beam !== undefined) beams.set(op.staff + ' ' + op.beam, [...(beams.get(op.staff + ' ' + op.beam) || []), op]);
if (beams.size) {
  for (const m of new Set(ops.map((op) => measure_(op.tick === undefined ? op.ticks[0] : op.tick).tick.ticks))) lay_(m);
  for (const group of beams.values()) {
    for (let i = 1; i < group.length; i += 1) {
      const a = at_(group[i - 1].staff, group[i - 1].tick), b = at_(group[i].staff, group[i].tick);
      if (group[i].tick !== group[i - 1].tick + 1920 * group[i - 1].num / group[i - 1].den) continue;
      if (!a.beam || !b.beam || !a.beam.is(b.beam)) b.beamMode = Beam.MID;
    }
  }
}
curScore.selection.clear();
out.value = { at: [...done.values()].map(([staff, tick]) => { const e = at_(staff, tick); return [staff, tick, e && e.type === Element.CHORD ? e.notes.map((n) => n.pitch) : []]; }) };`);

/** A note by where it is */
export interface NoteAt {
  staff: number;
  tick: number;
  voice: number;
  line: number;
}
/** Notes moved this many lines and spaces (up is less than 0), each to what a note written there would be */
export const MOVE = (notes: NoteAt[], by: number): string => one('Move note', `${PITCHES}
const notes = ${JSON.stringify(notes)}.map((o) => ({ ...o, n: note_(at_(o.staff, o.tick, o.voice), o.line) }));
if (notes.some((o) => !o.n)) throw new Error('a note is not there');
notes.forEach((o, i) => curScore.selection.select(o.n, i > 0));
// (the engine counts each step from the line the last layout gave)
for (let i = 0; i < ${Math.abs(by)}; i += 1) {
  cmd('${by < 0 ? 'pitch-up-diatonic' : 'pitch-down-diatonic'}');
  for (const m of new Set(notes.map((o) => measure_(o.tick).tick.ticks))) lay_(m);
}
const at = [];
for (const o of notes) {
  const line = o.line + ${by};
  const n = note_(at_(o.staff, o.tick, o.voice), line);
  if (!n) throw new Error('the note did not go to line ' + line);
  // (as a note written there: an accidental before it in the measure counts)
  const known = around_(o.staff, o.tick);
  const near = known.near.filter((p) => !(p.line === line && p.tick === o.tick));
  const want = spell_({ line, tpc: n.tpc, pitch: n.pitch }, curScore.staves[o.staff].key(fraction(o.tick, 1920)), near, o.tick, line, null);
  if (want.pitch !== n.pitch && want.alt >= -1 && want.alt <= 1) n.accidentalType = [Accidental.FLAT, Accidental.NATURAL, Accidental.SHARP][want.alt + 1];
  at.push([o.staff, o.tick, [note_(at_(o.staff, o.tick, o.voice), line).pitch]]);
}
out.value = { at };`);

/** Selects a range, for the engine's Copy, and answers whether it did */
export const SELECT_RANGE = (staff: number, from: number, to: number): string => `curScore.selection.selectRange(${from}, ${to}, ${staff}, ${staff + 1}); out.value = !!curScore.selection.isRange;`;
/** Selects the rest at a place, for the engine's Paste */
export const SELECT_AT = (staff: number, tick: number): string => `${COMMON}
const e = at_(${staff}, ${tick}); if (e && e.type === Element.REST) curScore.selection.select(e); out.value = !!e && e.type === Element.REST;`;
/** Selects a note, for the toolbar and the palettes to act on; no when it is not there */
export const SELECT_NOTE = ({ staff, tick, voice, line }: NoteAt): string => `${COMMON}
const e = at_(${staff}, ${tick}, ${voice}); const n = e && e.type === Element.CHORD ? e.notes.find((o) => lineOf_(o) === ${line}) : null;
if (n) curScore.selection.select(n); else curScore.selection.clear(); out.value = !!n;`;
export const SELECT_NONE = 'curScore.selection.clear(); out.value = true;';
