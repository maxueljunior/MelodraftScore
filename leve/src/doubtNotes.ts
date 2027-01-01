// What the notes to check (doubtBar.ts, item L23o) ask the engine: where the notes of the score are, and to select one.
// Both are scripts of the plugins' interface (pluginRuntime.ts), run by the engine's action "plugin-run" as a plugin's
// are; they change nothing in the score, so they leave nothing to undo nor to save.
import type { ScoreNote } from './doubts';

/** Runs `see` (with the measure `i`, `staff`, the voice `track & 3`, the chord `c`, its note `n` and the measure's `start`) for the notes of these measures (all without them) that are not tied to one
 *  before, the grace notes too. Ticks are 480 to a quarter. */
const walk = (measures: number[] | null, see: string): string => `
const wanted = ${measures ? `new Set(${JSON.stringify(measures)})` : 'null'};
const tracks = curScore.nstaves * 4;
let i = 0;
for (let m = curScore.firstMeasure; m; m = m.nextMeasure, i += 1) {
  if (wanted && !wanted.has(i)) continue;
  const start = m.tick;
  for (let s = m.firstSegment; s; s = s.nextInMeasure) {
    if (s.segmentType !== Segment.ChordRest) continue;
    for (let track = 0; track < tracks; track += 1) {
      const chord = s.elementAt(track);
      if (!chord || chord.type !== Element.CHORD) continue;
      const staff = track >> 2;
      for (const c of [...chord.graceNotes, chord]) for (const n of c.notes) if (!n.tieBack) { ${see} }
    }
  }
}`;

/** The plugins' interface measures in 1/1200 of an inch, by line spaces; the pages' draw commands, in 1/360. */
const UNIT = 360 / 1200;

/** The notes, thirteen numbers each. */
export const NOTES = (measures: number[] | null): string => `
const out_ = [];
const spaces = [];
let page = 0, of = -1;
${walk(
  measures,
  `if (of !== i) { of = i; page = m.parent.parent.pageNumber; spaces.length = 0; }
   const sp = (spaces[staff] ??= curScore.staves[staff].spatium(start) * ${UNIT});
   const at = n.pagePos, box = n.bbox;
   out_.push(i, staff, s.tick - start.ticks, s.tick, n.pitch, track & 3, c === chord ? 0 : 1, page, (at.x + box.x) * sp, (at.y + box.y) * sp, box.width * sp, box.height * sp, sp);`,
)}
out.value = out_;`;

const FIELDS = 13;
export function readNotes(answer: unknown): ScoreNote[] | null {
  if (!Array.isArray(answer)) return null;
  const notes: ScoreNote[] = [];
  const seen = new Map<string, number>();
  for (let i = 0; i + FIELDS <= answer.length; i += FIELDS) {
    const [measure, staff, at, time, pitch, voice, grace, page, x, y, w, h, space] = answer.slice(i, i + FIELDS) as number[];
    const key = [measure, staff, at, pitch, voice, grace].join(' ');
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    notes.push({ measure, staff, at: at / 480, time: time / 480, pitch, voice, grace: !!grace, nth, page, x, y, w, h, space });
  }
  return notes;
}

/** Selects a note: that one, not another of its pitch in another voice, a grace note before it or its like in the chord. */
export const noteScript = ({ measure, staff, at, pitch, voice, grace, nth }: ScoreNote): string =>
  `let nth = ${nth};${walk([measure], `if (staff === ${staff} && (track & 3) === ${voice} && (c !== chord) === ${grace} && n.pitch === ${pitch} && Math.abs(s.tick - start.ticks - ${Math.round(at * 480)}) < 1 && !nth--) { curScore.selection.select(n); return; }`)}`;
