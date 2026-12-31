// File > Convert file…, a PDF of more pages than one conversion takes (item L43c of docs/LEVE.md): the scores that came of
// its pieces, a few pages each, made into one. homr joins the pages of one conversion by their order alone; here the score
// is put together page by page, so that nothing drifts apart along a book:
// - what is in force (key, meter, clefs) is written again only when it changes, and the measures count on;
// - a part is found again on each page by its staves, by the name printed beside it (which homr writes in its score-part:
//   homr_patch.py, L32b) and by its clef. One that a page does not have rests there, and one that appears only later rests
//   before: no music is left out, and no part runs ahead of the others;
// - a part that takes two staves in some systems and one in the others ("div.", which homr marks: L51) is one part of two
//   staves, also when only some of the pieces have it so; the second rests, and is hidden, where the page does not have it;
// - the title and the names are the first piece's; a tempo printed later on, as another movement's, stays (L50).
// The converter's marks (which page, where each note is, how sure) stay, with the pages counted along all the pieces.
// Plain text in and out, with no page: tests/unit/leveConvertJoin.test.ts.

/** A piece of the PDF, converted. */
export interface Piece {
  /** what homr gave; null for pages where it found no music */
  xml: string | null;
  /** how many pages it had */
  pages: number;
  /** It was told the meter the piece before ended in (timesAfter). When it was not (an older service), a page that prints
   *  none got one guessed from the lengths of its measures. */
  told: boolean;
}

/** What is in force in a part. */
interface Force {
  divisions: number;
  key: string;
  time: string;
  clefs: Map<string, string>;
}
/** A page of a part of one piece: its measures, and what is in force where they begin and end. */
interface PagePart {
  measures: string[];
  staves: number;
  /** its second stave is there only in some systems */
  divided: boolean;
  start: Force;
  end: Force;
}
interface Page {
  /** by the part's place in its piece */
  parts: Map<number, PagePart>;
  /** where each part came from, for one that is new */
  about: string[];
}
/** A measure as the parts silent in it need it: the meter, and what is written there for all. */
interface Bar {
  time: string;
  /** in quarters */
  length: number;
  signs: string;
  breaks: string;
}
interface Joined {
  about: string;
  /** the names seen beside it, to compare */
  names: Set<string>;
  staves: number;
  divided: boolean;
  force: Force;
  measures: string[];
}

const PART = /<part\s[^>]*>([\s\S]*?)<\/part>/g;
const MEASURE = /<measure\b[^>]*?(?:\/>|>[\s\S]*?<\/measure>)/g;
const ATTRIBUTES = /<attributes>[\s\S]*?<\/attributes>/g;
const PAGE_MARK = /<!--\s*imgpage:\s*(\d+)/;
// (not the second stave of a part that has one only in some systems: homr says that one with its space, L51)
const HIDDEN = /<staff-details\b(?![^>]*print-spacing)[^>]*print-object="no"/;
const SECOND_HIDDEN = '<staff-details number="2" print-object="no" print-spacing="yes" /><staff-details number="2" />';
const DIVIDED = /<!--\s*divided\s*-->/;
const NOTE = /<note\b[\s\S]*?<\/note>/g;
const TIMED = /<(?:note|backup|forward)\b/;

const inside = (xml: string, name: string): string | undefined => new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(xml)?.[1].trim();
/** An element in one way of writing it, to compare and to write again. */
const plain = (xml: string): string => xml.replace(/>\s+</g, '><').trim();

const none = (): Force => ({ divisions: 1, key: '', time: '', clefs: new Map() });
const copy = (force: Force): Force => ({ ...force, clefs: new Map(force.clefs) });

/** `force` after some attributes. */
function after(force: Force, attributes: string): void {
  const divisions = Number(inside(attributes, 'divisions'));
  if (divisions > 0) force.divisions = divisions;
  const keys = attributes.match(/<key\b[\s\S]*?<\/key>/g);
  if (keys) force.key = plain(keys.join(''));
  const time = attributes.match(/<time\b[\s\S]*?<\/time>/g);
  if (time) force.time = plain(time.at(-1)!);
  for (const [clef, number] of attributes.matchAll(/<clef\b(?:[^>]*?\bnumber="(\d+)")?[^>]*>[\s\S]*?<\/clef>/g)) force.clefs.set(number ?? '1', plain(clef));
}

/** The length of a measure of this meter, in quarters; 4 when it does not say. */
function lengthOf(time: string): number {
  const [beats, beat] = [Number(inside(time, 'beats')), Number(inside(time, 'beat-type'))];
  return beats > 0 && beat > 0 ? (beats * 4) / beat : 4;
}
/** Where a measure's music ends, and the furthest it goes, in the measure's own divisions. */
function ends(measure: string): [number, number] {
  let at = 0;
  let end = 0;
  for (const [, name, body] of measure.matchAll(/<(note|backup|forward)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const long = Number(inside(body, 'duration') ?? 0);
    if (name === 'backup') at -= long;
    else if (!/<chord\s*\/>/.test(body)) at += long;
    end = Math.max(end, at);
  }
  return [at, end];
}
/** How long a measure's music lasts, in quarters. */
const lasts = (measure: string, divisions: number): number => ends(measure)[1] / divisions;

/** Where a measure's music begins: what is written before it holds from its start. */
function split(measure: string): { open: string; before: string; rest: string } {
  const whole = measure.endsWith('/>') ? `${measure.slice(0, -2).trimEnd()}></measure>` : measure;
  const from = whole.indexOf('>') + 1;
  const music = whole.slice(from).search(TIMED);
  const to = music < 0 ? whole.length - '</measure>'.length : from + music;
  return { open: whole.slice(0, from), before: whole.slice(from, to), rest: whole.slice(to) };
}

/** The pages of a piece, each part's own, by the converter's marks. `meters`: the ones in force before it, of the parts in
 *  their order, for a piece whose converter was not told them: a guessed one as long as it stands for it. */
function pagesOf(piece: Piece, meters: string[] | null): Page[] {
  const pages: Page[] = Array.from({ length: piece.pages }, () => ({ parts: new Map(), about: [] }));
  if (!piece.xml) return pages;
  const about = piece.xml.match(/<score-part\b[\s\S]*?<\/score-part>/g) ?? [];
  let index = 0;
  for (const [, body] of piece.xml.matchAll(PART)) {
    const force = none();
    let guess: string | null = null;
    let page = 0;
    let first = true;
    for (const [measure] of body.matchAll(MEASURE)) {
      const mark = PAGE_MARK.exec(measure);
      if (mark) page = Math.min(Number(mark[1]), piece.pages - 1);
      const blocks = split(measure).before.match(ATTRIBUTES) ?? [];
      for (const block of blocks) after(force, block);
      if (first && meters?.[index] && lengthOf(meters[index]) === lengthOf(force.time)) guess = force.time;
      first = false;
      if (guess !== null && force.time !== guess) guess = null;
      const real = (f: Force): Force => ({ ...copy(f), time: f.time === guess ? meters![index] : f.time });
      const { parts, about: from } = pages[page];
      from[index] = about[index] ?? '';
      if (!parts.has(index)) parts.set(index, { measures: [], staves: 1, divided: DIVIDED.test(about[index] ?? ''), start: real(force), end: force });
      const at = parts.get(index)!;
      at.measures.push(measure);
      for (const block of split(measure).rest.match(ATTRIBUTES) ?? []) after(force, block);
      at.end = real(force);
    }
    index += 1;
  }
  // (the converter pairs the parts of its pages by their order alone: one of its parts can be a voice on a page and a piano
  // on the next, so its staves are the ones of this page)
  for (const page of pages) {
    for (const part of page.parts.values()) {
      part.staves = Math.max(1, ...part.measures.flatMap((m) => [...m.matchAll(/<staff>\s*(\d+)/g)].map((found) => Number(found[1]))));
      for (const force of [part.start, part.end]) for (const number of force.clefs.keys()) if (Number(number) > part.staves) force.clefs.delete(number);
    }
  }
  return pages;
}

/** The measures of a part of one stave with a second one, which rests (L51). `force`: what is in force before them; `clef`:
 *  the second's; `begins`: whether the part's first measure is among them. */
function onTwoStaves(measures: string[], force: Force, clef: string, begins: boolean): string[] {
  const now = copy(force);
  return measures.map((measure, i) => {
    const { open, before, rest } = split(measure);
    for (const block of before.match(ATTRIBUTES) ?? []) after(now, block);
    const [at, long] = ends(measure);
    const own = (text: string) =>
      text
        .replace(NOTE, (note) => (note.includes('<staff>') ? note : note.replace(/<(?:beam|notations|lyric|play|listen)\b|<\/note>/, '<staff>1</staff>$&')))
        .replace(/<direction\b[\s\S]*?<\/direction>/g, (one) => (one.includes('<staff>') ? one : one.replace(/<sound\b|<\/direction>/, '<staff>1</staff>$&')))
        .replace(/<clef>/g, '<clef number="1">');
    const two = (block: string) => {
      const clefs = block.search(/<clef\b/);
      const to = clefs < 0 ? block.length - '</attributes>'.length : clefs;
      const last = block.lastIndexOf('</clef>') + '</clef>'.length;
      return clefs < 0 ? `${block.slice(0, to)}<staves>2</staves>${clef}${block.slice(to)}` : `${block.slice(0, to)}<staves>2</staves>${block.slice(to, last)}${clef}${block.slice(last)}`;
    };
    const head = begins && !i ? own(before).replace(/<attributes>[\s\S]*?<\/attributes>/, two) : own(before);
    const music = own(rest);
    const close = music.search(/<barline\b(?![^>]*location="left")|<\/measure>/);
    const duration = Math.round(long || lengthOf(now.time) * now.divisions);
    const second = `${at ? `<backup><duration>${at}</duration></backup>` : ''}<note><rest measure="yes" /><duration>${duration}</duration><voice>5</voice><staff>2</staff></note>`;
    for (const block of rest.match(ATTRIBUTES) ?? []) after(now, block);
    return `${open}${head}${music.slice(0, close)}${second}${music.slice(close)}`;
  });
}
/** The clefs of a part of one stave, as those of the first of two. */
function clefsOnTwo(force: Force, clef: string): void {
  force.clefs = new Map([['1', (force.clefs.get('1') ?? '').replace('<clef>', '<clef number="1">')], ['2', clef]]);
}
/** One of the two, a part of the score and its music on a page, may have a second stave where the other has one: both have it then. */
function asManyStaves(own: Joined, part: PagePart): void {
  if (own.staves === part.staves) return;
  const second = (force: Force) => force.clefs.get('2') ?? (force.clefs.get('1') ?? '').replace(/<clef(?: number="1")?>/, '<clef number="2">');
  if (own.staves === 1) {
    const clef = second(part.start);
    own.measures = onTwoStaves(own.measures, none(), clef, true);
    clefsOnTwo(own.force, clef);
    own.staves = 2;
    own.divided = true;
  } else {
    const clef = second(own.force);
    part.measures = onTwoStaves(part.measures, part.start, clef, false);
    clefsOnTwo(part.start, clef);
    clefsOnTwo(part.end, clef);
    part.staves = 2;
  }
}

const NAMES = /<!--\s*beside:([\s\S]*?)-->/;
/** What homr read beside a part's staves, without what is read one way or the other ("Vln. I", "VIn. 1"). */
const namesOf = (about: string): string[] =>
  (NAMES.exec(about)?.[1] ?? '')
    .split('|')
    .map((name) => name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/[ij1]/g, 'l').replace(/0/g, 'o'))
    .filter((name) => name);
/** Whether two parts are the same one by those names: null when they do not tell, also for a letter read as another. */
function sameName(own: string[], known: Set<string>): boolean | null {
  if (!own.length || !known.size) return null;
  if (own.some((name) => known.has(name))) return true;
  const near = (a: string, b: string) => {
    const other = a.length === b.length && a.length > 3 ? [...a].flatMap((letter, i) => (letter === b[i] ? [] : [letter + b[i]])) : [];
    return other.length === 1 && !/\d/.test(other[0]);
  };
  return own.some((name) => [...known].some((one) => near(name, one))) ? null : false;
}

/** Which part of the score each part of a page is, by its place, or null for a new one: in order when the page has them
 *  all; otherwise the ones with as many staves that keep the order, as many as can be, and of those the ones with the
 *  names, and then with the clefs. A part with another name printed beside it is another one. */
function matched(page: PagePart[], names: string[][], score: Joined[]): (number | null)[] {
  const same = page.map((_, i) => score.map((own) => sameName(names[i], own.names)));
  // (one of two staves only in some systems, L51, may be on one here)
  const asMany = (a: PagePart, b: Joined) => a.staves === b.staves || (a.staves === 2 && a.divided && b.staves === 1) || (b.staves === 2 && b.divided && a.staves === 1);
  if (page.length === score.length && page.every((part, i) => asMany(part, score[i]) && same[i][i] !== false)) return page.map((_, i) => i);
  const clefs = (force: Force) => [...force.clefs].sort().join();
  const like = (i: number, j: number) =>
    !asMany(page[i], score[j]) || same[i][j] === false ? 0 : 1000 + (same[i][j] ? 10 : 0) + (clefs(page[i].start) === clefs(score[j].force) ? 1 : 0);
  // (best[i][j]: of the page's parts from i on with the score's from j on)
  const best = Array.from({ length: page.length + 1 }, () => new Array<number>(score.length + 1).fill(0));
  for (let i = page.length - 1; i >= 0; i -= 1) {
    for (let j = score.length - 1; j >= 0; j -= 1) {
      const both = like(i, j);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], both && both + best[i + 1][j + 1]);
    }
  }
  const out: (number | null)[] = page.map(() => null);
  for (let i = 0, j = 0; i < page.length && j < score.length; ) {
    const both = like(i, j);
    if (both && best[i][j] === both + best[i + 1][j + 1]) out[i++] = j++;
    else if (best[i][j] === best[i][j + 1]) j += 1;
    else i += 1;
  }
  return out;
}

/** The same meter; one that is only told, in digits, also goes on from the C printed on a page before (homr_patch.py, L42c). */
const goesOnIn = (from: string, to: string): boolean => from === to || from.replace(/(<time\b[^>]*?) symbol="[^"]*"/, '$1') === to;

/** The attributes that change from one to the other. */
function changes(from: Force, to: Force): string {
  return [
    from.divisions === to.divisions ? '' : `<divisions>${to.divisions}</divisions>`,
    to.key && from.key !== to.key ? to.key : '',
    to.time && !goesOnIn(from.time, to.time) ? to.time : '',
    ...[...to.clefs].map(([number, clef]) => (from.clefs.get(number) === clef ? '' : clef)),
  ].join('');
}

/** A measure of rest in a part, where the others go on. */
function silent(part: Joined, bar: Bar): string {
  const to = copy(part.force);
  to.time = bar.time || to.time;
  if (!Number.isInteger(bar.length * to.divisions)) to.divisions *= 32;
  const begins = !part.measures.length;
  if (begins && part.staves > 1) for (const [number, sign, line] of [['1', 'G', 2], ['2', 'F', 4]] as const) if (!to.clefs.has(number)) to.clefs.set(number, `<clef number="${number}"><sign>${sign}</sign><line>${line}</line></clef>`);
  const inner = begins
    ? `<divisions>${to.divisions}</divisions>${to.key}${to.time}${part.staves > 1 ? `<staves>${part.staves}</staves>` : ''}${[...to.clefs.values()].join('')}`
    : changes(part.force, to);
  part.force = to;
  const duration = `<duration>${Math.round(bar.length * to.divisions)}</duration>`;
  const rests = Array.from({ length: part.staves }, (_, i) => `<note><rest measure="yes" />${duration}<voice>${i * 4 + 1}</voice><staff>${i + 1}</staff></note>`);
  const [left, right] = [bar.signs.match(/<barline\b[^>]*location="left"[\s\S]*?<\/barline>/g) ?? [], bar.signs.match(/<barline\b(?![^>]*location="left")[\s\S]*?<\/barline>/g) ?? []];
  return `<measure number="0">${bar.breaks}${left.join('')}${inner && `<attributes>${inner}</attributes>`}${rests.join(`<backup>${duration}</backup>`)}${right.join('')}</measure>`;
}

/** The first measure of a page, with only what changes from what the score had. */
function goesOn(measure: string, from: Force, to: Force, guessed: boolean): string {
  const { open, before, rest } = split(measure);
  // (what else there is in the attributes, as the count of a rest of several measures)
  const others = (before.match(ATTRIBUTES) ?? []).join('').match(/<measure-style\b[\s\S]*?<\/measure-style>/g)?.join('') ?? '';
  let head = before.replace(ATTRIBUTES, '');
  // (an older service reads one over the first staff of each piece, whatever is there; one that was told where it goes on,
  // L50, writes only a tempo that is printed)
  if (guessed) head = head.replace(/<direction\b(?:(?!<\/direction>)[\s\S])*<metronome[\s\S]*?<\/direction>|<sound\b[^>]*\btempo=[^>]*\/>/g, '');
  const inner = changes(from, to) + others;
  return `${open}${head}${inner && `<attributes>${inner}</attributes>`}${rest}`;
}

/** A tie from the last note of a piece to the first of the next: its two ends come as a slur's, as the converter makes ties of
 *  slurs only inside a piece (homr_patch.py's tie_pages, L50). A measure of more than one voice stays as it is. */
function tied(before: string, after: string): [string, string] {
  const cut = [before, after].map((measure) => measure.indexOf('<backup'));
  if (cut.every((at, i) => at > 0 && !/<staff>1</.test([before, after][i].slice(at)) && !/<staff>2</.test([before, after][i].slice(0, at)))) {
    const [one, other] = tied(before.slice(0, cut[0]), after.slice(0, cut[1])); // (of a part of two staves, the first)
    return [one + before.slice(cut[0]), other + after.slice(cut[1])];
  }
  if (before.includes('<backup') || after.includes('<backup')) return [before, after];
  const [last, first] = [before.match(NOTE)?.at(-1), after.match(NOTE)?.[0]];
  const pitch = (note?: string) => plain(/<pitch>[\s\S]*?<\/pitch>/.exec(note ?? '')?.[0] ?? '');
  const slur = (type: string) => new RegExp(`<slur\\b[^>]*type="${type}"[^>]*/>`);
  if (!last || !first || !pitch(last) || pitch(last) !== pitch(first) || /<chord/.test(last) || !slur('start').test(last) || !slur('stop').test(first)) return [before, after];
  const tie = (note: string, type: string) =>
    note.replace(slur(type), '').replace('<notations>', `<notations><tied type="${type}" />`).replace('</duration>', `</duration><tie type="${type}" />`);
  const at = before.lastIndexOf(last);
  return [before.slice(0, at) + tie(last, 'start') + before.slice(at + last.length), after.replace(first, () => tie(first, 'stop'))];
}

/** The first line of a page begins a line of the score too, as its others do (L50). */
const newLine = (measure: string): string => (/<print\b/.test(measure) ? measure : measure.replace(/<measure\b[^>]*>(?:\s*<!--[\s\S]*?-->)*/, '$&<print new-system="yes" />'));

/** The meter each part ends in, to go on from there: "6/8,6/8,-" (homr_patch.py's times_before). `before`: the one it was
 *  told to begin in, which stands in a part that writes none. */
export function timesAfter(xml: string, before = ''): string {
  const begun = before.split(',');
  return [...xml.matchAll(PART)]
    .map(([, body], i) => {
      const time = body.match(/<time\b[\s\S]*?<\/time>/g)?.at(-1) ?? '';
      const [beats, beat] = [inside(time, 'beats') ?? '', inside(time, 'beat-type') ?? ''];
      return /^\d{1,3}$/.test(beats) && /^\d{1,3}$/.test(beat) ? `${beats}/${beat}` : begun[i] || '-';
    })
    .join(',');
}

/** One score of all the pieces, in their order; null when none has music. A single piece is given back as it came. */
export function joinPieces(pieces: Piece[]): string | null {
  const withMusic = pieces.filter((p) => p.xml !== null);
  if (!withMusic.length) return null;
  if (pieces.length === 1) return pieces[0].xml;
  let score: Joined[] = [];
  const bars: Bar[] = [];
  let at = 0;
  let names = 0;
  let last: string[] | null = null;
  // (homr says that the page hides the staves with nothing in a system by one measure whose staff is not printed; a part
  // that a page does not have is hidden there too)
  let hides = withMusic.some((piece) => HIDDEN.test(piece.xml!));
  for (const piece of pieces) {
    const later = piece.xml !== null && piece !== withMusic[0];
    let starts = later && !piece.told;
    let begins = later;
    for (const page of pagesOf(piece, later && !piece.told ? last : null)) {
      const number = at;
      at += 1;
      const places = [...page.parts.keys()].sort((a, b) => a - b);
      const parts = places.map((place) => page.parts.get(place)!);
      if (!parts.length) continue;
      const named = places.map((place) => namesOf(page.about[place]));
      const own = matched(parts, named, score);
      // The new ones, each after the one above it on the page
      const next: Joined[] = [];
      const now: Joined[] = [];
      let from = 0;
      parts.forEach((part, i) => {
        const j = own[i];
        if (j !== null) {
          for (; from <= j; from += 1) next.push(score[from]);
          asManyStaves(score[j], part);
          now.push(score[j]);
          named[i].forEach((name) => score[j].names.add(name));
          return;
        }
        names += 1;
        const about = page.about[places[i]].replace(NAMES, '').replace(DIVIDED, '').replace(/(\bid=")[^"-]*/g, `$1P${names}`).replace(/<midi-channel>\d+/, `<midi-channel>${((names - 1) % 16) + 1}`);
        const added: Joined = { about, names: new Set(named[i]), staves: part.staves, divided: part.divided, force: { ...copy(part.start), time: '' }, measures: [] };
        for (const bar of bars) added.measures.push(silent(added, bar));
        hides ||= bars.length > 0;
        next.push(added);
        now.push(added);
      });
      next.push(...score.slice(from));
      score = next;
      hides ||= now.length < score.length;

      // The page's measures, by the part that has the most of them
      const most = parts.reduce((a, b) => (b.measures.length > a.measures.length ? b : a));
      const mark = most.measures[0].match(/<!--\s*img(?:page|turn):[\s\S]*?-->/g)?.map((m) => m.replace(/(imgpage:\s*)\d+/, `$1${number}`)).join('') ?? '';
      const force = copy(most.start);
      most.measures.forEach((measure, i) => {
        const { before, rest } = split(measure);
        const page = !i && bars.length ? newLine(measure) : measure;
        if (i) for (const block of before.match(ATTRIBUTES) ?? []) after(force, block);
        const full = lengthOf(force.time);
        const music = bars.length ? full : lasts(measure, force.divisions);
        bars.push({
          time: force.time,
          // (a pickup, at the very beginning, is as short for all)
          length: music > 0 ? Math.min(full, music) : full,
          signs: (measure.match(/<barline\b[\s\S]*?<\/barline>/g) ?? []).join(''),
          breaks: (i ? '' : mark) + (page.match(/<print\b[^>]*\/>|<print\b[\s\S]*?<\/print>/g) ?? []).join(''),
        });
        for (const block of rest.match(ATTRIBUTES) ?? []) after(force, block);
      });
      score.forEach((joined) => {
        const part = parts[now.indexOf(joined)];
        part?.measures.forEach((measure, i) => {
          // (every mark of it: a sheet with two pages has one in the middle too, item L60)
          let text = measure.replace(/(<!--\s*imgpage:\s*)\d+/g, `$1${number}`);
          if (!i) {
            if (joined.measures.length) {
              text = newLine(goesOn(text, joined.force, part.start, starts));
              if (begins) [joined.measures[joined.measures.length - 1], text] = tied(joined.measures.at(-1)!, text);
            }
          }
          joined.measures.push(text);
        });
        if (part) joined.force = { ...copy(part.end), time: goesOnIn(joined.force.time, part.end.time) ? joined.force.time : part.end.time };
        for (let i = joined.measures.length; i < bars.length; i += 1) joined.measures.push(silent(joined, bars[i]));
      });
      starts = false;
      begins = false;
      last = parts.map((part) => part.end.time);
    }
  }
  if (hides && !score.some((part) => part.measures.some((measure) => HIDDEN.test(measure)))) {
    const resting = (measure: string) => /<rest measure="yes"\s*\/>/.test(measure) && !/<pitch>/.test(measure);
    const part = score.find((one) => one.measures.some(resting));
    const at = part ? part.measures.findIndex(resting) : -1;
    if (part) {
      const { open, before, rest } = split(part.measures[at]);
      const staves = Array.from({ length: part.staves }, (_, i) => `<staff-details number="${i + 1}" print-object="no" />`);
      part.measures[at] = `${open}${before}<attributes>${staves.join('')}</attributes>${rest}`;
    }
  }
  // The second stave of a part that has one only in some systems is hidden where it has nothing (L51), and only that one:
  // written so, MuseScore's engine leaves the other staves that rest where they are
  for (const part of score.filter((one) => one.divided && one.staves === 2)) {
    if (part.measures.some((measure) => /<staff-details\b[^>]*print-spacing/.test(measure))) continue;
    const at = part.measures.findIndex((measure) => {
      const its = (measure.match(NOTE) ?? []).filter((note) => note.includes('<staff>2</staff>'));
      return its.length === 1 && /<rest measure="yes"/.test(its[0]);
    });
    if (at < 0) continue;
    const { open, before, rest } = split(part.measures[at]);
    part.measures[at] = `${open}${before}<attributes>${SECOND_HIDDEN}</attributes>${rest}`;
  }
  const whole = withMusic[0].xml!;
  // (without the brace of a piano)
  const list = score
    .map((part, i) =>
      part.divided && part.staves === 2
        ? `<part-group type="start" number="${i + 1}"><group-symbol>square</group-symbol><group-barline>yes</group-barline></part-group>${part.about}<part-group type="stop" number="${i + 1}" />`
        : part.about)
    .join('');
  const written = score.map((part) => {
    const id = /\bid="([^"]*)"/.exec(part.about)?.[1] ?? 'P1';
    return `<part id="${id}">${part.measures.map((measure, i) => measure.replace(/(<measure\b[^>]*?\bnumber=")[^"]*/, `$1${i + 1}`)).join('')}</part>`;
  });
  // (what the converter said of the pages of this piece alone, item L59, is not of the whole)
  const head = whole.slice(0, whole.search(/<part\s/)).replace(/<!--\s*(?:parts|score):[^>]*-->/g, '').replace(/<part-list>[\s\S]*<\/part-list>/, () => `<part-list>${list}</part-list>`);
  return `${head}${written.join('')}</score-partwise>`;
}
