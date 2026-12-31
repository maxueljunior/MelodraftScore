// The measures counted from 1 in each movement (item L78 of docs/LEVE.md), or from the beginning of the score to its end,
// chosen under a converted score (numberBar.ts) and in Format > Number measures by movement. The restart is MuseScore's own,
// "Start new section with measure number one" of a section break, so the score saved counts the same there, in its parts, in
// the PDF and in MusicXML. The break this puts in changes nothing else: no pause in playback, no long names nor indent again,
// and the courtesy signs still there. By scripts of the plugins' interface (pluginRuntime.ts); what they read is plain, and
// what is a movement is decided here: tests/unit/leveMovements.test.ts, and tools/leve/check-movements.mjs with the engine.

/** What the script reads of a measure. */
export interface MeasureRead {
  /** What is added to its number, and whether it is out of the count (a pickup) */
  offset?: number;
  out?: 1;
  /** The section break after it: 1, the count goes on; 2, it begins again */
  section?: 1 | 2;
  line?: 1;
  /** The barline that ends it: 1, the final one; 2, one that repeats */
  ends?: 1 | 2;
  /** The texts of the frames after it */
  frame?: string[];
  /** Where it begins, only when a movement may: the tempo's text, and the others */
  tempo?: string[];
  words?: string[];
  /** The texts anywhere in a measure that ends something */
  last?: string[];
  /** Its markers (their labels) and its jumps (where to, until, and then from) */
  marks?: string[];
  jumps?: [to: string, until: string, then: string][];
}

/** One line a measure, in the score's order. */
export const READ_MOVEMENTS = `
const TEXTS = [Element.STAFF_TEXT, Element.SYSTEM_TEXT, Element.REHEARSAL_MARK, Element.EXPRESSION, Element.TEXT];
const list = [];
let now = null;
for (let mb = curScore.firstMeasure; mb; mb = mb.next) {
  const measure = mb.type === Element.MEASURE;
  const before = now;
  if (measure) list.push(now = {});
  for (const e of mb.elements) {
    const type = e.type;
    if (type === Element.LAYOUT_BREAK) {
      const kind = e.layoutBreakType;
      if (kind === LayoutBreak.SECTION) now.section = e.startWithMeasureOne ? 2 : 1;
      else if (kind === LayoutBreak.LINE && measure) now.line = 1;
    } else if (!measure) {
      if (e.text) (now.frame ??= []).push(e.text);
    } else if (type === Element.MARKER) (now.marks ??= []).push(e.label);
    else if (type === Element.JUMP) (now.jumps ??= []).push([e.jumpTo, e.playUntil, e.continueAt]);
  }
  if (!measure) continue;
  const offset = mb.noOffset;
  if (offset) now.offset = offset;
  if (mb.irregular) now.out = 1;
  if (mb.repeatEnd) now.ends = 2;
  let end = mb.lastSegment;
  while (end && end.segmentType !== Segment.EndBarLine && end.segmentType !== Segment.ChordRest) end = end.prevInMeasure;
  if (end && end.segmentType === Segment.EndBarLine && end.elementAt(0) && end.elementAt(0).barlineType === 32) now.ends = 1;
  if (before && (before.ends || before.section || before.frame)) {
    let s = mb.firstSegment;
    while (s && s.segmentType !== Segment.ChordRest) s = s.nextInMeasure;
    for (const a of s ? s.annotations : []) {
      if (a.type === Element.TEMPO_TEXT) (now.tempo ??= []).push(a.text);
      else if (TEXTS.includes(a.type)) (now.words ??= []).push(a.text);
    }
  }
  if (now.ends) for (let s = mb.firstSegment; s; s = s.nextInMeasure) {
    if (s.segmentType === Segment.ChordRest) for (const a of s.annotations) if (TEXTS.includes(a.type)) (now.last ??= []).push(a.text);
  }
}
out.value = JSON.stringify(list);`;
export function readMeasures(answer: unknown): MeasureRead[] | null {
  return typeof answer === 'string' ? (JSON.parse(answer) as MeasureRead[]) : null;
}

/** A text without its formatting */
const plain = (text: string): string => text.replace(/<sym>[^<]*<\/sym>/g, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const FINE = /^fine\b/i;
/** Back to an earlier place, to end there: "D.C. al Fine", "Da Capo", "Dal Segno" */
const BACK = /\bd\. ?[cs]\.|\bda capo\b|\bdal segno\b/i;
/** An exercise of a book, by its number */
const EXERCISE = /^\(?(?:n[.ºo°]* ?|ex[a-zà-ú]*\.? ?)?\d+[.)]*$/i;
/** The names of movements: a number in Roman numerals, or a dance of a suite */
const NAMED = /^(?:[IVX]+\s*(?:$|[.:–—-])|(?:[IVX]+\.? )?(?:allemand[ae]|courante|corrente|saraband[ae]|gigue|giga|bourr[ée]e|gavott?[ae]|menuett?o?|minuett?o?|passepied|loure|rond[oó]|rondeau|scherzo|finale|preludio|prelude|prel[úu]dio|pr[ée]lude|fug[aue]+e?)\b)/i;

/** Where a movement begins, after the first: the places of their first measures. A section break the score has is one, as
 *  is a count that begins again there. Without it, the measure before has to end with the final barline, and the next one to
 *  begin as a movement does: with a tempo, or a title. A final barline in the middle is also where a "Fine" is, and where an
 *  exercise of a book ends: neither is a movement, nor is a part that sends the music back to end in the one before it. */
export function movementStarts(measures: MeasureRead[]): number[] {
  const sure = (m: number): boolean => !!measures[m - 1].section || countsFromOne(measures, m);
  const looks = (m: number): boolean => {
    const before = measures[m - 1];
    if (!before.ends) return false;
    const words = (texts?: string[]): string[] => (texts ?? []).map(plain).filter(Boolean);
    const title = words(before.frame);
    const over = [...title, ...words(measures[m].words)];
    if ((before.marks ?? []).includes('fine') || words(before.last).some((text) => FINE.test(text))) return false;
    if (over.some((text) => EXERCISE.test(text))) return false;
    if ([...over, ...words(measures[m].tempo)].some((text) => NAMED.test(text))) return true;
    return before.ends === 1 && (title.length > 0 || !!measures[m].tempo?.length);
  };
  const starts = measures.flatMap((_, m) => (m && (sure(m) || looks(m)) ? [m] : []));
  // (from the last: one that is left out joins the one before)
  for (let i = starts.length - 1; i >= 0; i -= 1) {
    if (sure(starts[i])) continue;
    const own = measures.slice(starts[i], starts[i + 1]);
    const marks = new Set(own.flatMap((one) => one.marks ?? []));
    const fine = marks.has('fine') || own.some((one) => one.last?.some((text) => FINE.test(plain(text))));
    const away = own.some((one) => (one.jumps ?? []).some(([to, until]) => (to !== 'start' && to !== '' && !marks.has(to)) || !(until === 'end' || until === '' ? false : marks.has(until))));
    if (away || (!fine && own.some((one) => one.last?.some((text) => BACK.test(plain(text)))))) starts.splice(i, 1);
  }
  return starts;
}

/** Whether the count begins again at a measure, by its section break or by the number it was given (as MusicXML's). */
function countsFromOne(measures: MeasureRead[], at: number): boolean {
  if (measures[at - 1].section === 2) return true;
  if (!((measures[at].offset ?? 0) < 0)) return false;
  let no = 0;
  for (let m = 0; m <= at; m += 1) {
    if (m && measures[m - 1].section === 2) no = 0;
    no += measures[m].offset ?? 0;
    if (m < at && !measures[m].out) no += 1;
  }
  return no === 0;
}

/** How one movement's count is written in the score: its section break (none, 1 and 2, as above), the number added to its
 *  first measure, and the line break that a section break takes the place of. */
type Written = [section: 0 | 1 | 2, offset: number, line: 0 | 1];
export interface Movements {
  /** The first measure of each movement after the first */
  starts: number[];
  /** Whether each one is counted from 1: all of them, none, or only some (null) */
  each: boolean | null;
  written: Written[];
}
export function movementsOf(measures: MeasureRead[]): Movements {
  const starts = movementStarts(measures);
  const from = starts.map((m) => countsFromOne(measures, m));
  return {
    starts,
    each: from.every(Boolean) ? from.length > 0 : from.some(Boolean) ? null : false,
    written: starts.map((m) => [measures[m - 1].section ?? 0, measures[m].offset ?? 0, measures[m - 1].line ?? 0]),
  };
}

/** What the score had before each choice, to go back to it whole: without the breaks put in, and with the ones it had. */
export interface MovementsBefore {
  each?: Written[];
  whole?: Written[];
}
/** What to write for a choice. */
export function writtenFor({ starts, written, each }: Movements, wanted: boolean, before: MovementsBefore): Written[] {
  if (each !== null) before[each ? 'each' : 'whole'] = written;
  const had = before[wanted ? 'each' : 'whole'];
  if (had?.length === starts.length) return had;
  return written.map(([section, offset, line]) => (wanted ? (section === 2 ? [2, offset, line] : [2, 0, 0]) : [section ? 1 : 0, section === 2 ? offset : Math.max(0, offset), line]));
}
/** Writes it, as one step to undo. */
export const writeMovements = (starts: number[], to: Written[]): string => `
const to = new Map(${JSON.stringify(starts.map((m, i) => [m, to[i]]))});
const breakOf = (mb, kind) => [...mb.elements].find((e) => e.type === Element.LAYOUT_BREAK && e.layoutBreakType === kind);
const put = (mb, kind, values) => {
  const e = newElement(Element.LAYOUT_BREAK);
  e.layoutBreakType = kind;
  Object.assign(e, values);
  mb.add(e);
};
curScore.startCmd('Number measures by movement');
let at = 0;
for (let m = curScore.firstMeasure.nextMeasure; m; m = m.nextMeasure) {
  at += 1;
  if (!to.has(at)) continue;
  const [section, offset, line] = to.get(at);
  const last = m.prevMeasure;
  let there;
  for (let mb = last; !there && mb && !mb.is(m); mb = mb.next) there = breakOf(mb, LayoutBreak.SECTION);
  const own = breakOf(last, LayoutBreak.LINE);
  if (section && there) {
    if (there.startWithMeasureOne !== (section === 2)) there.startWithMeasureOne = section === 2;
  } else if (section) {
    if (own) removeElement(own);
    put(last, LayoutBreak.SECTION, { startWithMeasureOne: section === 2, startWithLongNames: false, firstSystemIndentation: false, showCourtesy: true, pause: 0 });
  } else if (there) removeElement(there);
  if (line && !breakOf(last, LayoutBreak.LINE)) put(last, LayoutBreak.LINE, {});
  if (m.noOffset !== offset) m.noOffset = offset;
}
curScore.endCmd();
${READ_MOVEMENTS}`;

/** A script on the score shown; null when it can't be run now: a part shown, a text being edited. */
type Run = (source: string, changes?: boolean) => Promise<unknown>;
export const lookAtMovements = async (run: Run): Promise<Movements | null> => {
  const measures = readMeasures(await run(READ_MOVEMENTS).catch(() => null));
  return measures && movementsOf(measures);
};
/** Counts each movement from 1, or the whole score; how it is then, or null when it could not. */
export async function countByMovement(run: Run, wanted: boolean, before: MovementsBefore): Promise<Movements | null> {
  const now = await lookAtMovements(run);
  if (!now?.starts.length || now.each === wanted) return now;
  const measures = readMeasures(await run(writeMovements(now.starts, writtenFor(now, wanted, before)), true).catch(() => null));
  return measures && movementsOf(measures);
}
