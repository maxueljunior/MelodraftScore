// The same mark on almost every note of a converted score (item L50c of docs/LEVE.md): a user's concerto came with a
// staccato on each of its 5216 chords, and nothing said so. Which mark it is, and taking it out of all of them, by
// scripts of the plugins' interface (pluginRuntime.ts). Whether it is suspicious is told here by the numbers alone, so
// it is the same for every converter and for a command given to the whole score by mistake: tests/unit/leveSameMark.test.ts.

/** The share of the chords from which a mark is asked about: in the 1170 pages converted to measure the Converter, the
 *  most that one mark has is 66%, on a page of staccato exercises. */
export const ALMOST = 0.9;
/** The fewest chords: a line of an exercise may well have it on all. */
export const FEWEST = 30;

/** The marks told by their names; any other is "the same mark". */
export const NAMED = ['Staccato', 'Staccatissimo', 'Tenuto', 'Accent', 'Marcato'] as const;
export type MarkName = (typeof NAMED)[number];

export interface SameMark {
  /** The mark's symbol, above or under the note alike: "articStaccato". */
  symbol: string;
  name: MarkName | null;
  /** The chords with it, and all of them. */
  has: number;
  chords: number;
}

/** Every chord, the grace notes too, as `c`. */
const EACH_CHORD = (then: string): string => `
const tracks = curScore.nstaves * 4;
const symbols = Object.fromEntries(Object.entries(SymId).map(([name, id]) => [id, name.replace(/(Above|Below)$/, '')]));
for (let m = curScore.firstMeasure; m; m = m.nextMeasure) for (let s = m.firstSegment; s; s = s.nextInMeasure) {
  if (s.segmentType !== Segment.ChordRest) continue;
  for (let track = 0; track < tracks; track += 1) {
    const chord = s.elementAt(track);
    if (!chord || chord.type !== Element.CHORD) continue;
    for (const c of [...chord.graceNotes, chord]) { ${then} }
  }
}`;

/** How many chords there are, and how many have each mark; nothing once more than `bare` of them have none, as no mark
 *  can be on almost all then (most scores are answered in their first pages). */
export const COUNT = (bare: number): string => `
let chords = 0, none = 0;
const marks = {};
const count = () => {${EACH_CHORD(`
  chords += 1;
  const of = new Set([...c.articulations].map((a) => symbols[a.symbol]));
  if (!of.size && ++none > ${bare}) return false;
  for (const symbol of of) marks[symbol] = (marks[symbol] ?? 0) + 1;`)}
  return true;
};
out.value = count() ? [chords, ...Object.entries(marks).flat()] : [];`;

/** The chords that may have no mark for one to be on almost all of so many. */
export const bareIn = (chords: number): number => chords - Math.ceil(chords * ALMOST);

/** The chords of a MusicXML file, the grace notes too. */
export const chordsOf = (xml: string): number => (xml.match(/<(pitch|unpitched)\b/g)?.length ?? 0) - (xml.match(/<chord\b/g)?.length ?? 0);

/** What the count says: how many chords there are (null when it stopped before the end), and the mark on almost all. */
export function readCount(answer: unknown): { chords: number | null; mark: SameMark | null } | null {
  if (!Array.isArray(answer)) return null;
  if (!answer.length) return { chords: null, mark: null };
  const chords = Number(answer[0]);
  let most: [string, number] | null = null;
  for (let i = 1; i + 1 < answer.length; i += 2) if (!most || Number(answer[i + 1]) > most[1]) most = [String(answer[i]), Number(answer[i + 1])];
  if (!most || chords < FEWEST || most[1] < chords * ALMOST) return { chords, mark: null };
  const [symbol, has] = most;
  return { chords, mark: { symbol, name: NAMED.find((name) => symbol === `artic${name}`) ?? null, has, chords } };
}

/** Takes it out of every chord, in one step to undo; answers how many it took. */
export const TAKE_OUT = (symbol: string): string => `
curScore.startCmd('Toggle articulation');
let taken = 0;
${EACH_CHORD(`for (const a of [...c.articulations]) if (symbols[a.symbol] === ${JSON.stringify(symbol)}) { removeElement(a); taken += 1; }`)}
curScore.endCmd();
out.value = taken;`;
