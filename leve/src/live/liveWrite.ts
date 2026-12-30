// What "Play and write" (item L71) asks the engine and writes in the score, by the plugins' interface (pluginRuntime.ts),
// as the pen mode does (ink/inkWrite.ts): nothing new in the engine. Ticks are 480 to a quarter; places on the page are in
// the page's units.
import type { Op } from './liveFigures';

/** The plugins' interface measures in 1/1200 of an inch, by line spaces; the pages' draw commands, in 1/360 */
const UNIT = 360 / 1200;

export interface LiveStaff {
  staff: number;
  /** Its top line, the space between two lines, its clef, its key */
  y: number;
  sp: number;
  clef: number;
  key: number;
  /** It has notes */
  full: boolean;
  /** Why nothing can be played into it */
  no: '' | 'tab' | 'drums' | 'lines' | 'rests';
  /** Its instrument, by its first staff and how many it has */
  part: number;
  count: number;
}
export interface LiveBar {
  /** The number it shows */
  number: number;
  page: number;
  tick: number;
  ticks: number;
  num: number;
  den: number;
  /** Quarters a minute */
  tempo: number;
  x0: number;
  x1: number;
  /** Where its first note goes, after a clef, a key and a time signature */
  start: number;
  last: boolean;
  staves: LiveStaff[];
}

const BARS = `
const bars = [];
const staves = curScore.staves;
const parts = [];
for (const p of curScore.parts) for (let t = p.startTrack; t < p.endTrack; t += 4) parts.push([p.startTrack / 4, (p.endTrack - p.startTrack) / 4]);
const c = curScore.newCursor();
const bar_ = (m, only) => {
  const T = m.tick;
  const first = staves[0];
  const unit = first.spatium(T) / (first.staffMag(T) || 1) * ${UNIT};
  const x = m.pagePos.x * unit;
  const time = m.timesigNominal || m.ticks;
  c.staffIdx = 0; c.rewindToTick(T.ticks);
  const list = [];
  let start = x;
  for (let i = 0; i < staves.length; i += 1) {
    if (only && !only.includes(i)) continue;
    const st = staves[i];
    if (!st.show) continue;
    const sp = st.spatium(T) * ${UNIT};
    const no = st.isTabStaff(T) ? 1 : st.isDrumStaff(T) ? 2 : st.lines(T) !== 5 ? 3 : m.isMMRestStart || m.mmRest ? 4 : 0;
    let y = null, full = 0, seen = false;
    for (let s = m.firstSegment; s; s = s.nextInMeasure) {
      if (s.segmentType !== Segment.ChordRest) {
        const e = seen ? null : s.elementAt(i * 4);
        if (e && s.tick === T.ticks && s.segmentType !== Segment.EndBarLine) start = Math.max(start, (e.pagePos.x + e.bbox.x + e.bbox.width) * sp);
        continue;
      }
      seen = true;
      const e = s.elementAt(i * 4);
      if (!e) continue;
      if (y === null) y = (e.pagePos.y - e.posY) * sp;
      if (e.type === Element.CHORD) { full = 1; break; }
    }
    if (y !== null) list.push([i, y, sp, st.clefType(T), st.key(T), full, no, parts[i][0], parts[i][1]]);
  }
  return [m.no + 1, m.parent && m.parent.parent ? m.parent.parent.pageNumber : 0, T.ticks, m.ticks.ticks, time.numerator, time.denominator, c.tempo * 60, x, x + m.bbox.width * unit, start, m.nextMeasure ? 0 : 1, list];
};
`;
/** The measures of a page */
export const PAGE = (page: number): string => `${BARS}
for (let m = curScore.firstMeasureMM; m; m = m.nextMeasureMM) {
  const p = m.parent && m.parent.parent ? m.parent.parent.pageNumber : 0;
  if (p > ${page}) break;
  if (p === ${page}) bars.push(bar_(m));
}
out.value = bars;`;
/** The measure at a tick and the ones after it, `count` in all or as many as there are */
export const AHEAD = (tick: number, count: number, staves: number[] | null): string => `${BARS}
let m = curScore.tick2measure(fraction(${tick}, 1920));
if (m && ${tick} >= m.tick.ticks + m.ticks.ticks) m = null;
for (let n = 0; m && n < ${count}; n += 1, m = m.nextMeasure) bars.push(bar_(m.mmRest || m, ${JSON.stringify(staves)}));
out.value = bars;`;
/** Where the selection is, as [tick, staff], or the first measure */
export const WHERE = `
const e = curScore.selection.elements[0];
let p = e;
while (p && p.type !== Element.MEASURE && p.parent) p = p.parent;
const range = curScore.selection.isRange;
out.value = p && p.type === Element.MEASURE ? [p.tick.ticks, range ? curScore.selection.startStaff : Math.max(0, e.staffIdx)] : null;`;

const NO = ['', 'tab', 'drums', 'lines', 'rests'] as const;
export function readBars(answer: unknown): LiveBar[] | null {
  if (!Array.isArray(answer)) return null;
  return (answer as [...number[], number[][]][]).map((v) => {
    const [number, page, tick, ticks, num, den, tempo, x0, x1, start, last] = v as unknown as number[];
    const staves = (v[11] as unknown as number[][]).map(([staff, y, sp, clef, key, full, no, part, count]) => ({ staff, y, sp, clef, key, full: !!full, no: NO[no], part, count }));
    return { number, page, tick, ticks, num, den, tempo, x0, x1, start: Math.min(start, x0 + (x1 - x0) / 2), last: !!last, staves };
  });
}

/** How many semitones a staff sounds from what is written in it: a note put there, looked at and taken back */
export const SOUNDS = (staves: number[], tick: number): string => `
const all = [];
curScore.startCmd('Play and write');
try {
  for (const staff of ${JSON.stringify(staves)}) {
    const c = curScore.newCursor(); c.staffIdx = staff; c.voice = 0; c.rewindToTick(${tick}); c.setDuration(1, 4); c.addNote(60, false);
  }
  const m = curScore.tick2measure(fraction(${tick}, 1920));
  curScore.doLayout(m.tick, fraction(m.tick.ticks + m.ticks.ticks, 1920));
  for (const staff of ${JSON.stringify(staves)}) {
    const c = curScore.newCursor(); c.staffIdx = staff; c.voice = 0; c.rewindToTick(${tick});
    const n = c.element.notes[0];
    all.push([Math.round(n.posY * 2), n.tpc]);
  }
} finally { curScore.endCmd(true); }
out.value = all;`;

const PUT = `
const put_ = (ops) => {
  const at_ = (staff, tick) => { const c = curScore.newCursor(); c.staffIdx = staff; c.voice = 0; c.rewindToTick(tick); if (c.tick !== tick || !c.element) throw new Error('no place at ' + tick); return c; };
  for (const [k, staff, at, a, b, pitches] of ops) {
    if (k === 't') continue;
    if (k === 'x') {
      const c = curScore.newCursor(); c.staffIdx = staff; c.voice = 0;
      for (let tick = at, turns = 0; tick < a && turns < 999; turns += 1) {
        c.rewindToTick(tick);
        const e = c.element;
        if (!e || c.tick >= a) break;
        let old = e.tuplet || null;
        while (old && old.tuplet) old = old.tuplet;
        if (old) { removeElement(old); continue; }
        if (e.type === Element.CHORD) { removeElement(e); continue; }
        tick = c.tick + e.actualDuration.ticks;
      }
      continue;
    }
    const c = at_(staff, at);
    if (k === '3') { c.setDuration(a, b); c.addTuplet(fraction(3, 2), fraction(a, b)); continue; }
    c.setDuration(a, b);
    if (pitches.length) pitches.forEach((p, i) => c.addNote(p, i > 0)); else c.addRest();
  }
  const ties = ops.filter(([k]) => k === 't');
  if (!ties.length) return;
  // (a note is tied to the next one of the measures as laid out)
  const ticks = ops.filter(([k]) => k === 'n').map((o) => o[2]);
  const end = curScore.tick2measure(fraction(Math.max(...ticks), 1920));
  curScore.doLayout(curScore.tick2measure(fraction(Math.min(...ticks), 1920)).tick, fraction(end.tick.ticks + end.ticks.ticks, 1920));
  for (const [, staff, from, to, pitch] of ties) {
    const e = at_(staff, from).element, next = at_(staff, to).element;
    const n = e.type === Element.CHORD ? e.notes.find((o) => o.pitch === pitch) : null;
    if (!n || n.tieForward || next.type !== Element.CHORD || !next.notes.some((o) => o.pitch === pitch)) continue;
    curScore.selection.select(n); cmd('tie');
  }
};
const more_ = (tick) => { const last = curScore.lastMeasure; const end = last.tick.ticks + last.ticks.ticks; if (tick >= end) curScore.appendMeasures(Math.floor((tick - end) / last.ticks.ticks) + 1); };
`;
const short = (ops: Op[]): unknown[] =>
  ops.map((op) => {
    if (op.k === 'tie') return ['t', op.staff, op.from, op.to, op.pitch];
    if (op.k === 'clear') return ['x', op.staff, op.at, op.to];
    return op.k === 'three' ? ['3', op.staff, op.at, op.ticks / 480, 4] : ['n', op.staff, op.at, op.num, op.den, op.pitches];
  });

/** The name of the change in Edit > Undo (main.ts, undoName) */
export const LIVE_NAME = 'Play and write';
/** Writes the steps, each in its place, one after the other, then the ties; the score first gets measures until it has one
 *  at `tick`. One change to undo, whole or not at all */
export const WRITE_LIVE = (ops: Op[], tick: number): string => `${PUT}
curScore.startCmd(${JSON.stringify(LIVE_NAME)});
try {
  more_(${tick});
  put_(${JSON.stringify(short(ops))});
  curScore.selection.clear();
  curScore.endCmd();
  out.value = { ok: true };
} catch (error) {
  curScore.endCmd(true);
  out.value = { failed: String(error && error.message || error) };
}`;

// --- The place of a key on a staff, for the head shown at once (the engine spells what is written)

/** The step on each clef's top line, by the engine's ClefType (ClefInfo::clefTable) */
const TOP = [45, 31, 38, 52, 59, 38, 45, 47, 43, 41, 39, 37, 35, 45, 43, 39, 37, 43, 39, 37, 33, 19, 26, 40, 47, 35, 31, 33, 33, 45, 45, 45, 45, 45, 45, 30, 38];
const FIFTH_STEP = [3, 0, 4, 1, 5, 2, 6];
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const altOf = (tpc: number): number => Math.floor((tpc + 1) / 7) - 2;
const stepOf = (tpc: number): number => FIFTH_STEP[(tpc + 1) % 7];

/** How a written pitch is spelt in a key (pitch2tpc, Prefer::NEAREST) and the line it is on, in half spaces from the top */
export function placeOf(written: number, key: number, clef: number): { line: number; alt: number; shown: boolean } {
  const tpc = ((written * 7 + 26 - (11 + key)) % 12) + 11 + key;
  const alt = altOf(tpc);
  const step = stepOf(tpc) + 7 * Math.floor((written - alt) / 12);
  // (F C G D A E B, by their place in the circle of fifths: altered by the key already, or shown)
  const fifth = (tpc + 1) % 7;
  const byKey = key > 0 && fifth < key ? 1 : key < 0 && fifth >= 7 + key ? -1 : 0;
  return { line: (TOP[clef] ?? 45) - step, alt, shown: alt !== byKey };
}
/** What SOUNDS answered: the semitones the staff sounds from what is written */
export function transposeOf([line, tpc]: number[], clef: number): number {
  const step = (TOP[clef] ?? 45) - line;
  return 60 - (12 * Math.floor(step / 7) + SEMI[((step % 7) + 7) % 7] + altOf(tpc));
}
