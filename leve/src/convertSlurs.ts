// File > Convert file…: the slurs of the score that the converter gives, written so that each begins and ends where it was
// read (item L51c of docs/LEVE.md). homr numbers a slur by its staff alone, so two that overlap in one staff, or one whose
// other end it did not see, share a number. MuseScore's importer (importmusicxmlpass2.cpp, addSlur) keeps one slur open per
// number, in the order of the file: a second beginning is ignored, its end is then left alone and waits for a beginning,
// and from there on every slur of that number is taken from its end to the next beginning, backwards, and thrown away.
// MuseScore Studio does the same, so the file is what is put right here, not how files are read:
// - an end is of the last that began before it in its own voice, or else in the staff;
// - a beginning or an end without the other is left out: nothing is made up for it;
// - slurs open at the same time, in the order of the file, get numbers of their own.
// It is done on the whole score, after its pieces are joined (convertJoin.ts), as a slur may go from one to the next.
// Plain text in and out, with no page: tests/unit/leveConvertSlurs.test.ts.

/** MuseScore's MAX_NUMBER_LEVEL: a number after it is not read. */
const MOST = 16;
/** Measures: one still open after these, with others begun since, has lost its end (homr_patch.py's LONGEST_SLUR). */
const LONGEST = 8;

interface End {
  /** its place among the ends of the part, in the order of the file */
  at: number;
  start: boolean;
  number: string;
  measure: number;
  /** where its chord is in the measure */
  time: number;
  grace: boolean;
  voice: string;
  /** its chord, by the place of the first note */
  chord: number;
}

const SLUR = /<slur\b[^>]*?(?:\/>|>\s*<\/slur>)/g;
const TIMED = /<measure\b|<note\b[\s\S]*?<\/note>|<(backup|forward)\b[\s\S]*?<\/\1>/g;

const said = (xml: string, name: string): string => new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`).exec(xml)?.[1] ?? '';
const attribute = (tag: string, name: string): string => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1] ?? '';

function endsOf(part: string): End[] {
  const ends: End[] = [];
  let [at, measure, time, onset, chord] = [0, 0, 0, 0, 0];
  let place = 0;
  for (const [text, moves] of part.matchAll(TIMED)) {
    place += 1;
    if (text.startsWith('<measure')) {
      measure += 1;
      time = onset = 0;
      continue;
    }
    const duration = Number(said(text, 'duration')) || 0;
    if (moves) {
      time += moves === 'backup' ? -duration : duration;
      continue;
    }
    if (!/<chord\b/.test(text)) {
      onset = time;
      chord = place;
      time += duration;
    }
    for (const [tag] of text.matchAll(SLUR)) {
      const type = attribute(tag, 'type');
      if (type === 'start' || type === 'stop') {
        ends.push({ at, start: type === 'start', number: attribute(tag, 'number') || '1', measure, time: onset, grace: /<grace\b/.test(text), voice: said(text, 'voice'), chord });
      }
      at += 1;
    }
  }
  return ends;
}

/** In the order of the music: of what sounds together, the grace notes first, one after the other, and an end before a beginning. */
const inTime = (a: End, b: End): number =>
  a.measure - b.measure || a.time - b.time || Number(b.grace) - Number(a.grace) || (a.grace ? a.chord - b.chord : 0) || Number(a.start) - Number(b.start) || a.at - b.at;

/** The slurs with both ends, one for each pair of chords. */
function pairs(ends: End[]): [End, End][] {
  const open = new Map<string, End[]>(); // by number, in the order they began
  const last = new Map<string, End>(); // by number, the last that began, open or not
  const found: [End, End][] = [];
  const music = [...ends].sort(inTime);
  music.forEach((end, i) => {
    let begun = open.get(end.number) ?? [];
    if (end.start) {
      open.set(end.number, [...begun, end]);
      last.set(end.number, end);
      return;
    }
    begun = begun.filter((one) => end.measure - one.measure <= LONGEST || one === last.get(end.number));
    // The voices of a staff may change places from one measure to the next, so the slur of another voice can be the one that
    // ends; not one that its own voice ends in this measure
    const endsItself = (one: End) => {
      const next = music.slice(i + 1).find((other) => other.number === one.number && other.voice === one.voice);
      return !!next && !next.start && next.measure === end.measure;
    };
    const start = begun.findLast((one) => one.voice === end.voice) ?? begun.findLast((one) => !endsItself(one));
    open.set(end.number, begun.filter((one) => one !== start));
    if (start) found.push([start, end]);
  });
  const seen = new Set<string>();
  // (two notes of a chord may both have it)
  return found.filter(([start, end]) => {
    const said = `${start.chord} ${end.chord}`;
    return start.chord !== end.chord && !seen.has(said) && seen.add(said);
  });
}

function inPart(part: string): string {
  const slurs = pairs(endsOf(part)).map((ends) => ({ ends, first: Math.min(ends[0].at, ends[1].at), last: Math.max(ends[0].at, ends[1].at) }));
  const numbers = new Map<number, number>();
  const busy: number[] = []; // by number, the last end of the slur that has it
  for (const { ends, first, last } of slurs.sort((a, b) => a.first - b.first)) {
    const free = (n: number) => n >= 1 && n <= MOST && (busy[n] ?? -1) < first;
    let number = Number(ends[0].number);
    if (!free(number)) number = Array.from({ length: MOST }, (_, i) => i + 1).find(free) ?? 0;
    if (!number) continue;
    busy[number] = last;
    ends.forEach((end) => numbers.set(end.at, number));
  }
  let at = 0;
  let emptied = false;
  const written = part.replace(SLUR, (tag) => {
    const number = numbers.get(at);
    at += 1;
    if (!/^(?:start|stop)$/.test(attribute(tag, 'type'))) return tag;
    if (number === undefined) {
      emptied = true;
      return '';
    }
    if (attribute(tag, 'number') === String(number)) return tag;
    return tag.replace(/\snumber\s*=\s*["'][^"']*["']/, '').replace('<slur', `<slur number="${number}"`);
  });
  return emptied ? written.replace(/<notations>\s*<\/notations>\s*/g, '') : written;
}

/** The score with its slurs each from its beginning to its own end; as it came when they are so already. */
export const pairSlurs = (xml: string): string => xml.replace(/<part\s[^>]*>[\s\S]*?<\/part>/g, inPart);

/** The same of a file; one that is not plain MusicXML is given back as it is. */
export async function withSlursPaired(file: File): Promise<File> {
  if (!/\.musicxml$/i.test(file.name)) return file;
  const xml = await file.text();
  const paired = pairSlurs(xml);
  return paired === xml ? file : new File([paired], file.name, { type: file.type });
}
