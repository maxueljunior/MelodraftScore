// The systems of a score converted from a photo or a PDF (item L23x of docs/LEVE.md). The converter writes a line break
// where each system of the original ends. A system that does not fit in our page's width goes on in the next line, and the
// break then leaves its last measure or two alone there, stretched over the whole line. So the score is laid out, and when
// that happened it is laid out again with a smaller staff, down to the smallest that still reads well; and when not even
// that one is enough, without the original's breaks, as a score that never had them. Nothing here touches the page:
// tests/unit/leveFitSystems.test.ts.

/** The staff's sizes tried after the score's own (1.75 mm between two lines), as shares of it. The last, 1.4 mm, is a
 *  staff 5.6 mm tall, as printed choral scores have. */
export const SIZES = [0.94, 0.88, 0.84, 0.8];

/** Asks the engine where each measure of the score open was laid out: the space of its staff lines, in 1/1200 of an
 *  inch, then a number for the system of each measure (a script of the plugins' interface, as doubtNotes.ts's). */
export const SYSTEMS = `
const out_ = [curScore.staves[0].spatium(curScore.firstMeasure.tick)];
let last = '', system = -1;
for (let m = curScore.firstMeasure; m; m = m.nextMeasure) {
  const at = m.parent.parent.pageNumber + ' ' + m.parent.pagePos.y;
  if (at !== last) { last = at; system += 1; }
  out_.push(system);
}
out.value = out_;`;

const BREAK = /<print\b[^>]*\bnew-(?:system|page)="yes"[^>]*?(?:\/>|>[\s\S]*?<\/print>)/;
const PAGE = /<!--\s*imgpage:/;

/** The measures of the first part where a system of the original begins, after the first one; a page begins one too. */
export function systemStarts(xml: string): number[] {
  const starts: number[] = [];
  const part = /<part\s[\s\S]*?<\/part>/.exec(xml)?.[0] ?? '';
  let i = 0;
  for (const [measure] of part.matchAll(/<measure\b[\s\S]*?<\/measure>/g)) {
    if (i > 0 && (BREAK.test(measure) || PAGE.test(measure))) starts.push(i);
    i += 1;
  }
  return starts;
}

/** Whether a system of the original takes more than one line of our page. */
export function overflows(starts: number[], lines: number[]): boolean {
  const begins = new Set(starts);
  return lines.some((line, i) => i > 0 && line !== lines[i - 1] && !begins.has(i));
}

/** The score with its staff lines `space` millimeters apart, and a break where each page of the original begins (the
 *  converter writes none there); without `space`, with no break at all. */
export function laidOut(xml: string, space: number | null): string {
  if (space === null) return xml.replace(new RegExp(BREAK, 'g'), '');
  const scaling = `<scaling><millimeters>${(space * 4).toFixed(3)}</millimeters><tenths>40</tenths></scaling>`;
  return xml.replace(/<defaults\s*\/>|<defaults>/, (tag) => `<defaults>${scaling}${tag.endsWith('/>') ? '</defaults>' : ''}`);
}

/** The breaks of the pages' beginnings, which the converter leaves out: only in measures after the first. */
export function withPageBreaks(xml: string): string {
  return xml.replace(/<part\s[\s\S]*?<\/part>/g, (part) => {
    let i = 0;
    return part.replace(/(<measure\b[^>]*>)([\s\S]*?<\/measure>)/g, (whole, open: string, rest: string) =>
      i++ > 0 && PAGE.test(rest) && !BREAK.test(rest) ? `${open}<print new-system="yes"/>${rest}` : whole);
  });
}

/** The converted score as it shows best. `lay` opens a version of it in the engine and answers SYSTEMS' question; null
 *  when it could not. The last version opened is the one returned. */
export async function fitSystems(original: string, lay: (xml: string) => Promise<number[] | null>): Promise<string> {
  const starts = systemStarts(original);
  const xml = withPageBreaks(original);
  const first = await lay(xml);
  if (!first || first.length < 2 || !overflows(starts, first.slice(1))) return xml;
  const own = (first[0] / 1200) * 25.4;
  for (const share of SIZES) {
    const smaller = laidOut(xml, own * share);
    const answer = await lay(smaller);
    if (!answer) break;
    if (!overflows(starts, answer.slice(1))) return smaller;
  }
  // Without the breaks only the last line can be left with one measure: a little smaller, it may go to the line before
  const free = laidOut(xml, null);
  const lone = (answer: number[] | null) => !!answer && answer.length > 3 && answer.at(-1) !== answer.at(-2);
  if (!lone(await lay(free))) return free;
  for (const share of SIZES.slice(0, 2)) {
    const smaller = laidOut(free, own * share);
    const answer = await lay(smaller);
    if (answer && !lone(answer)) return smaller;
  }
  await lay(free);
  return free;
}
