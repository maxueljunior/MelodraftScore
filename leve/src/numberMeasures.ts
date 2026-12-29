// "Number every measure" of a converted score (item L49 of docs/LEVE.md), asked for while it is converted (convertFile.ts)
// or in the band under it (numberBar.ts): the style of Format > Style > Measure numbers, from 1 to the last measure, as
// one step to undo, by scripts of the plugins' interface (pluginRuntime.ts). The style is the score's: it is saved,
// printed and exported with it. A pickup is out of the count, as MuseScore's own (Measure::irregular): number 1 is the
// first whole measure. Plain text in and out: tests/unit/leveNumberMeasures.test.ts.

/** The style's four values, in this order. */
const KEYS = ['showMeasureNumber', 'showMeasureNumberOne', 'measureNumberInterval', 'measureNumberSystem'] as const;
export type NumberStyle = [shown: boolean, one: boolean, every: number, bySystem: boolean];
/** On every measure, the first too; and as a score begins (styledef.cpp): at the start of each line but the first. */
const EVERY: NumberStyle = [true, true, 1, false];
export const AS_BEGUN: NumberStyle = [true, false, 5, true];

export const NUMBERS = `out.value = ${JSON.stringify(KEYS)}.map((key) => curScore.style.value(key));`;
export function readNumbers(answer: unknown): NumberStyle | null {
  if (!Array.isArray(answer) || answer.length !== KEYS.length) return null;
  const [shown, one, every, bySystem] = answer;
  return [!!shown, !!one, Number(every), !!bySystem];
}
export const onEvery = (style: NumberStyle): boolean => style.every((value, i) => value === EVERY[i]);

/** Numbers every measure, or puts the style back to `before`. */
export const setNumbers = (on: boolean, before: NumberStyle = AS_BEGUN): string => `
curScore.startCmd('Edit style');
${(on ? EVERY : before).map((value, i) => `curScore.style.setValue('${KEYS[i]}', ${value});`).join('\n')}
curScore.endCmd();
${NUMBERS}`;

const PART = /<part\s[^>]*>[\s\S]*?<\/part>/g;
// (not <measure-style>, of a rest of many measures)
const MEASURE = /<measure(?=[\s>])[^>]*(?<!\/)>[\s\S]*?<\/measure>/g;
const number = (xml: string, name: string): number => Number(new RegExp(`<${name}>\\s*(\\d+)`).exec(xml)?.[1] ?? 0);

/** How long the music of a part's first two measures lasts, and what their time signature asks for, in quarters. */
function lengths(part: string): { has: number; asked: number }[] {
  let [divisions, asked] = [1, 0];
  return [...part.matchAll(MEASURE)].slice(0, 2).map(([measure]) => {
    divisions = number(measure, 'divisions') || divisions;
    const beat = number(measure, 'beat-type');
    if (beat) asked = (number(measure, 'beats') * 4) / beat;
    let [at, end] = [0, 0];
    for (const [, name, body] of measure.matchAll(/<(note|backup|forward)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      if (name === 'backup') at -= number(body, 'duration');
      else if (!/<chord\s*\/>/.test(body)) at += number(body, 'duration');
      end = Math.max(end, at);
    }
    return { has: end / divisions, asked };
  });
}

/** The converter's MusicXML with its measures counted from 1 to the last (MusicXmlParserPass2::measure takes their numbers
 *  as they are written), and its first one out of the count when it is a pickup, which the converter does not say: shorter
 *  than its time signature in every part, before one that is not. (Two short ones are a page read badly: the first is
 *  counted, and measureBar.ts asks about both.) */
export function countMeasures(xml: string): string {
  const parts = (xml.match(PART) ?? []).map(lengths);
  const short = (measure: number): boolean => {
    const all = parts.flatMap((part) => part[measure] ?? []);
    const asked = Math.max(0, ...all.map((one) => one.asked));
    return all.some(({ has }) => has > 0) && all.every(({ has }) => has < asked);
  };
  const pickup = short(0) && !short(1);
  return xml.replace(PART, (part) => {
    let count = pickup ? 0 : 1;
    return part.replace(/<measure(?=[\s>/])([^>]*?)(\/?)>/g, (_tag, given: string, end: string) => {
      const others = given.replace(/\s(?:number|implicit)="[^"]*"/g, '');
      const tag = `<measure number="${count}"${count ? '' : ' implicit="yes"'}${others}${end}>`;
      count += 1;
      return tag;
    });
  });
}
