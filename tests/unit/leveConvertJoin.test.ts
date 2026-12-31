// Item L43c: the scores of the pieces of a long PDF made into one (leve/src/convertJoin.ts), with small scores written as
// homr writes them. Real ones, against the whole score, are tools/leve/conversao/emenda_eval.mjs.
import { describe, expect, it } from 'vitest';
import { joinPieces, timesAfter, type Piece } from '../../leve/src/convertJoin';

const G = '<clef number="1"><sign>G</sign><line>2</line></clef>';
const F = '<clef number="1"><sign>F</sign><line>4</line></clef>';
const F2 = '<clef number="2"><sign>F</sign><line>4</line></clef>';
const key = (fifths: number) => `<key>\n<fifths>${fifths}</fifths></key>`;
const time = (said: string) => `<time><beats>${said.split('/')[0]}</beats><beat-type>${said.split('/')[1]}</beat-type></time>`;
const note = (duration: number, step = 'C') => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${duration}</duration><voice>1</voice></note><!-- sure: 90 -->`;

interface PartOf {
  /** the measures of each page: their notes */
  pages: string[][];
  attributes: string;
  staves?: number;
  /** what the first measure has besides */
  first?: string;
}
/** A score as homr writes it: a mark where each page begins, and what is in force written at the start. */
const homr = (parts: PartOf[], head = ''): string => {
  const list = parts.map((_, i) => `<score-part id="P${i + 1}"><part-name>${i ? 'Voice' : 'Piano'}</part-name><score-instrument id="P${i + 1}-I1" /><midi-instrument id="P${i + 1}-I1"><midi-channel>${i + 1}</midi-channel></midi-instrument></score-part>`);
  const body = parts.map(({ pages, attributes, staves, first = '' }, i) => {
    let n = 0;
    const measures = pages.flatMap((page, p) =>
      page.map((notes, m) => {
        n += 1;
        const mark = m ? '' : `<!-- imgpage: ${p} 1 2 3 4 -->`;
        const start = n === 1 ? `<attributes><divisions>4</divisions>${attributes}${staves ? `<staves>${staves}</staves>` : ''}</attributes>${first}` : '';
        return `<measure number="${n}">${mark}${start}${notes}</measure>`;
      }));
    return `<part id="P${i + 1}">${measures.join('')}</part>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">${head}<part-list>${list.join('')}</part-list>${body.join('')}</score-partwise>`;
};
const piece = (xml: string | null, pages = 1, told = true): Piece => ({ xml, pages, told });

const partsOf = (xml: string) => [...xml.matchAll(/<part id="(\w+)">([\s\S]*?)<\/part>/g)].map(([, id, body]) => ({ id, measures: body.match(/<measure [\s\S]*?<\/measure>/g) ?? [] }));
const has = (measure: string | undefined, name: string) => new RegExp(`<${name}[ >]`).test(measure ?? '');
const pagesIn = (measures: string[]) => measures.flatMap((m, i) => [...m.matchAll(/imgpage: (\d+)/g)].map((found) => `${i + 1}:${found[1]}`)).join(' ');
const full = note(16);

describe('the pieces of a long PDF made into one score (L43c)', () => {
  it('gives a single piece back as it came', () => {
    const xml = homr([{ pages: [[full], [full]], attributes: key(1) + time('4/4') + G }]);
    expect(joinPieces([piece(xml, 2)])).toBe(xml);
    expect(joinPieces([piece(null), piece(null, 2)])).toBeNull();
    expect(joinPieces([])).toBeNull();
  });

  it('counts on every mark of a sheet with two pages (item L60)', () => {
    const two = (xml: string) => xml.replace(/(<measure number="2">)(?=<note)/g, '$1<!-- imgpage: 0 9 2 3 4 -->');
    const sheet = two(homr([{ pages: [[full, full]], attributes: key(1) + time('4/4') + G }]));
    const [part] = partsOf(joinPieces([piece(sheet), piece(sheet)])!);
    expect(pagesIn(part.measures)).toBe('1:0 2:0 3:1 4:1');
  });

  it('writes again only what changes at the seam, counts the measures and the pages on, and keeps the marks', () => {
    const tempo = '<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type><sound tempo="90" /></direction>';
    const soft = '<direction><direction-type><dynamics><p /></dynamics></direction-type></direction>';
    const one = homr([{ pages: [[full, full], [full]], attributes: key(1) + time('4/4') + G, first: tempo }], '<work><work-title>Valsa</work-title></work>');
    const same = homr([{ pages: [[full, full]], attributes: key(1) + time('4/4') + G, first: tempo + soft }], '<work><work-title>Outra</work-title></work>');
    const [part] = partsOf(joinPieces([piece(one, 2), piece(same, 1, false)])!);
    expect(part.measures.map((m) => /number="(\d+)"/.exec(m)![1])).toEqual(['1', '2', '3', '4', '5']);
    expect(pagesIn(part.measures)).toBe('1:0 3:1 4:2');
    for (const name of ['attributes', 'metronome', 'sound']) expect(has(part.measures[3], name), name).toBe(false);
    expect(part.measures[3]).toContain(soft);
    expect(part.measures[3]).toContain('<!-- sure: 90 -->');
    expect(has(part.measures[0], 'metronome')).toBe(true);
    // (a tempo printed over a later piece, which was told where it goes on, is another movement's: L50)
    expect(has(partsOf(joinPieces([piece(one, 2), piece(same)])!)[0].measures[3], 'metronome')).toBe(true);
    const joined = joinPieces([piece(one, 2), piece(same)])!;
    expect(joined).toContain('Valsa');
    expect(joined).not.toContain('Outra');

    const other = homr([{ pages: [[note(12)]], attributes: key(-2) + time('3/4') + F }]);
    const changed = partsOf(joinPieces([piece(one, 2), piece(other)])!)[0].measures[3];
    for (const [name, value] of [['fifths', '-2'], ['beats', '3'], ['sign', 'F']]) expect(changed).toContain(`<${name}>${value}</${name}>`);
    expect(has(changed, 'divisions')).toBe(false);
  });

  it('says the meter each part ends in, and leaves out a meter guessed because nobody told it', () => {
    const one = homr([{ pages: [[note(12)]], attributes: key(0) + time('6/8') + G }, { pages: [[note(12)]], attributes: key(0) + G }]);
    expect(timesAfter(one)).toBe('6/8,-');
    const guessed = homr([{ pages: [[note(12), note(12)]], attributes: key(0) + time('3/4') + G }]);
    const alone = homr([{ pages: [[note(12)]], attributes: key(0) + time('6/8') + G }]);
    const told = partsOf(joinPieces([piece(alone), piece(guessed)])!)[0].measures;
    expect(has(told[1], 'time')).toBe(true);
    const untold = partsOf(joinPieces([piece(alone), piece(guessed, 1, false), piece(guessed, 1, false)])!)[0].measures;
    expect(untold.slice(1).some((m) => has(m, 'time'))).toBe(false);
    // (of another length it was not only guessed: the notes say so)
    const longer = homr([{ pages: [[full]], attributes: key(0) + time('4/4') + G }]);
    expect(has(partsOf(joinPieces([piece(alone), piece(longer, 1, false)])!)[0].measures[1], 'time')).toBe(true);
  });

  it('goes on in a C where the next piece has it in digits, only told (L42c)', () => {
    const sign = time('4/4').replace('<time>', '<time symbol="common">');
    const [c, digits, three] = [sign, time('4/4'), time('3/4')].map((t) => homr([{ pages: [[full]], attributes: key(0) + t + G }]));
    const times = (...xml: string[]) => partsOf(joinPieces(xml.map((x) => piece(x)))!)[0].measures.map((m) => (/<time\b[^>]*>/.exec(m)?.[0] ?? '-'));
    expect(times(c, digits, c)).toEqual(['<time symbol="common">', '-', '-']);
    expect(times(digits, c)).toEqual(['<time>', '<time symbol="common">']);
    expect(times(c, three)).toEqual(['<time symbol="common">', '<time>']);
    expect(timesAfter(c)).toBe('4/4');
  });

  it('rests a part that a page does not have, and gives a new one rests from the beginning', () => {
    const all = key(0) + time('4/4');
    const two = homr([{ pages: [[full, full]], attributes: all + G }, { pages: [[full, full]], attributes: all + F }]);
    const low = homr([{ pages: [[full]], attributes: all + F }]);
    const three = homr([{ pages: [[full]], attributes: all + G }, { pages: [[full]], attributes: all + F }, { pages: [[full + full.replace('</note>', '<staff>2</staff></note>')]], attributes: all + G + F2, staves: 2 }]);
    const joined = joinPieces([piece(two), piece(low), piece(three)])!;
    const parts = partsOf(joined);
    expect(parts.map((p) => p.id)).toEqual(['P1', 'P2', 'P3']);
    expect(parts.map((p) => p.measures.length)).toEqual([4, 4, 4]);
    const sounds = parts.map((p) => p.measures.map((m) => (has(m, 'pitch') ? 'x' : '-')).join(''));
    expect(sounds).toEqual(['xx-x', 'xxxx', '---x']);
    // Nothing is written again after the rests, and the piano begins with its two staves
    expect(parts[0].measures.slice(1).some((m) => has(m, 'divisions') || has(m, 'key') || has(m, 'clef'))).toBe(false);
    // (L50: the page did not show the ones with nothing, and one measure says so, in an empty staff)
    expect(joined.match(/<staff-details number="1" print-object="no" \/>/g)).toHaveLength(1);
    expect(parts[0].measures[2]).toContain('print-object="no" /></attributes><note><rest ');
    expect(joinPieces([piece(two), piece(two)])).not.toContain('staff-details');
    expect(parts[2].measures[0]).toContain('<staves>2</staves>');
    expect(parts[2].measures[0]!.match(/<rest /g)).toHaveLength(2);
    expect(parts[2].measures[3]).not.toContain('<attributes>');
    for (const part of parts) expect(pagesIn(part.measures)).toBe('1:0 3:1 4:2');
    expect([...joined.matchAll(/<score-part id="(\w+)"/g)].map((m) => m[1])).toEqual(['P1', 'P2', 'P3']);
    expect(joined).toContain('<midi-instrument id="P3-I1">');
  });

  it('puts a page whose parts have not as many measures together again, page by page', () => {
    const all = key(0) + time('6/8');
    const eighths = note(12);
    const uneven = homr([{ pages: [[eighths, eighths, eighths], [eighths]], attributes: all + G }, { pages: [[eighths, eighths], [eighths]], attributes: all + F }]);
    const parts = partsOf(joinPieces([piece(uneven, 2), piece(uneven, 2)])!);
    expect(parts.map((p) => p.measures.map((m) => (has(m, 'pitch') ? 'x' : '-')).join(''))).toEqual(['xxxxxxxx', 'xx-xxx-x']);
    expect(parts[1].measures[2]).toContain('<duration>12</duration>');
    for (const part of parts) expect(pagesIn(part.measures)).toBe('1:0 4:1 5:2 8:3');
  });

  it('finds each part again by its clef and its staves, also when the converter put another one in its place', () => {
    // (a page of the quartet's outer parts alone: homr gives the cello as the second part, with a change of clef)
    const all = key(2) + time('4/4');
    const C = '<clef number="1"><sign>C</sign><line>3</line></clef>';
    const four = homr([G, G, C, F].map((clef) => ({ pages: [[full, full]], attributes: all + clef })));
    const outer = homr([{ pages: [[full]], attributes: all + G }, { pages: [[full]], attributes: all + F }]);
    const parts = partsOf(joinPieces([piece(four), piece(outer), piece(four)])!);
    expect(parts.map((p) => p.measures.map((m) => (has(m, 'pitch') ? 'x' : '-')).join(''))).toEqual(['xxxxx', 'xx-xx', 'xx-xx', 'xxxxx']);
    for (const part of parts) expect(part.measures.slice(1).join('')).not.toContain('<clef');
  });

  it('finds each part again by the name printed beside it, before its clef (L32b)', () => {
    const all = key(0) + time('4/4') + G;
    const named = (names: string[]) =>
      names.reduce((xml, name, i) => xml.replace(`<score-part id="P${i + 1}">`, `$&<!-- beside: ${name} -->`), homr(names.map(() => ({ pages: [[full]], attributes: all }))));
    const sounds = (...pieces: string[][]) => partsOf(joinPieces(pieces.map((names) => piece(named(names))))!).map((p) => p.measures.map((m) => (has(m, 'pitch') ? 'x' : '-')).join(''));
    // (one alone, two of three, and as many as the score has, but one of them new)
    expect(sounds(['Vln. 1', 'Vln. 2', 'Vln. 3'], ['Vln. 3'], ['Vln. 1', 'Vln. 3'], ['Vln. 2'])).toEqual(['x-x-', 'x--x', 'xxx-']);
    expect(sounds(['Vln. I', 'Vln. II'], ['VIn. l', 'VIn. ll'], ['Fl.', 'Vln. II'])).toEqual(['--x', 'xx-', 'xxx']);
    // A letter read as another, a part without its name, and one with two of them
    expect(sounds(['Oboe', 'Viola'], ['Obce', 'Viola'])).toEqual(['xx', 'xx']);
    expect(sounds(['Oboe', 'Viola'], ['', 'Viola'], ['Viola'])).toEqual(['xx-', 'xxx']);
    expect(sounds(['Oboe', 'Viola | Vla.'], ['Vla.'])).toEqual(['x-', 'xx']);
    expect(joinPieces([piece(named(['Oboe'])), piece(named(['Oboe']))])).not.toContain('beside');
  });

  it('begins a line where a page begins (L50)', () => {
    const all = key(0) + time('4/4') + G;
    const two = homr([{ pages: [[full, full], [full]], attributes: all }, { pages: [[full, full], [full]], attributes: all }]);
    const parts = partsOf(joinPieces([piece(two, 2), piece(homr([{ pages: [[full, full]], attributes: all }]))])!);
    for (const part of parts) expect(part.measures.map((m) => m.match(/<print /g)?.length ?? 0)).toEqual([0, 0, 1, 1, 0]);
  });

  it('makes a tie of a slur from the last note of a piece to the same note in the next (L50)', () => {
    const all = key(0) + time('4/4') + G;
    const slurred = (type: string, step = 'C') => note(16, step).replace('</voice>', `</voice><notations><slur type="${type}" number="1" /></notations>`);
    const seam = (to: string) => partsOf(joinPieces([piece(homr([{ pages: [[full, slurred('start')]], attributes: all }])), piece(homr([{ pages: [[slurred('stop', to), full]], attributes: all }]))])!)[0].measures;
    const held = seam('C');
    expect(held[1]).toContain('</duration><tie type="start" />');
    expect(held[1]).toContain('<tied type="start" />');
    expect(held[2]).toContain('<tie type="stop" />');
    expect(held.join('')).not.toContain('<slur');
    expect(seam('D').join('').match(/<slur /g)).toHaveLength(2);
  });

  it('keeps nothing of what the converter said of the parts after a score, page by page of one piece (L59)', () => {
    const xml = homr([{ pages: [[full]], attributes: key(0) + time('4/4') + G }], '<!-- parts: 1 2 --><!-- score: 1:4:1 -->');
    const joined = joinPieces([piece(xml, 3), piece(xml)])!;
    expect(joined).not.toMatch(/parts:|score:/);
    expect(pagesIn(partsOf(joined)[0].measures)).toBe('1:0 2:3');
  });

  it('keeps the words that are sung, each verse at its note, also where a second stave comes in (L23y)', () => {
    const word = (verse: number, syllabic: string, text: string, more = '') => `<lyric number="${verse}" placement="below"><syllabic>${syllabic}</syllabic><text>${text}</text>${more}</lyric>`;
    const sung = (...words: string[]) => note(16).replace('</note>', `<notations><fermata /></notations>${words.join('')}</note>`);
    const attributes = key(0) + time('4/4') + G;
    const first = [sung(word(1, 'begin', 'Can'), word(2, 'single', 'mar')), sung(word(1, 'end', 'ção', '<extend type="start" />'))];
    const second = [sung('<lyric number="1"><extend type="stop" /></lyric>'), sung(word(1, 'single', 'que</text><elision>‿</elision><text>é'))];
    const all = joinPieces([piece(homr([{ pages: [first], attributes }])), piece(homr([{ pages: [second], attributes }]))])!;
    const lyrics = (text: string) => text.match(/<lyric[\s\S]*?<\/lyric>/g) ?? [];
    expect(partsOf(all)[0].measures.map(lyrics)).toEqual([...first, ...second].map(lyrics));
    // (a part of one stave which has two in the next piece: the stave is said before the words, as MusicXML orders them)
    const two = homr([{ pages: [second.map((one) => one.replace('<notations>', '<staff>1</staff><notations>'))], attributes: key(0) + time('4/4') + G + F2, staves: 2 }]).replace('</score-part>', '<!-- divided --></score-part>');
    const divided = joinPieces([piece(homr([{ pages: [first], attributes }]).replace('</score-part>', '<!-- divided --></score-part>')), piece(two)])!;
    expect(lyrics(divided)).toEqual([...first, ...second].flatMap(lyrics));
    expect(divided).not.toMatch(/<lyric(?:(?!<\/note>)[\s\S])*<staff>/);
  });

  it('counts the pages of a piece without music', () => {
    const xml = homr([{ pages: [[full]], attributes: key(0) + time('4/4') + G }]);
    expect(pagesIn(partsOf(joinPieces([piece(null, 2), piece(xml), piece(null, 3), piece(xml)])!)[0].measures)).toBe('1:2 2:6');
  });

  describe('a part that takes two staves only in some systems (L51)', () => {
    const G1 = '<clef><sign>G</sign><line>2</line></clef>';
    const G2 = '<clef number="2"><sign>G</sign><line>2</line></clef>';
    const second = (inner: string) => `<backup><duration>16</duration></backup>${inner.replace('<voice>1</voice>', '<voice>5</voice><staff>2</staff>')}`;
    const resting = second('<note><rest measure="yes" /><duration>16</duration><voice>1</voice></note>');
    const own = (inner: string) => inner.replace(/<voice>1<\/voice>/g, '$&<staff>1</staff>');
    const viola = { attributes: key(0) + time('4/4') + '<clef><sign>C</sign><line>3</line></clef>' };
    const beside = (xml: string, divided: boolean) =>
      xml.replace(/<score-part id="P1">/, `$&<!-- beside: Vio. I -->${divided ? '<!-- divided -->' : ''}`).replace(/<score-part id="P2">/, '$&<!-- beside: Vla. -->');
    const one = (pages: string[][]) => beside(homr([{ pages, attributes: key(0) + time('4/4') + G1 }, { pages: pages.map((page) => page.map(() => full)), ...viola }]), false);
    const two = (pages: string[][]) => beside(homr([{ pages, attributes: key(0) + time('4/4') + G + G2, staves: 2 }, { pages: pages.map((page) => page.map(() => full)), ...viola }]), true);
    const divided = two([[own(full) + second(note(16, 'E')), own(full) + resting]]);
    const staff2 = (measures: string[]) => measures.map((m) => (m.match(/<note\b[\s\S]*?<\/note>/g) ?? []).filter((n) => n.includes('<staff>2</staff>')).map((n) => (n.includes('<rest') ? 'rest' : 'note')).join());

    it('gets its second stave where a piece before had one only', () => {
      const joined = joinPieces([piece(one([[full, full]])), piece(divided)])!;
      const parts = partsOf(joined);
      expect(parts).toHaveLength(2);
      expect(staff2(parts[0].measures)).toEqual(['rest', 'rest', 'note', 'rest']);
      expect(parts[0].measures[0]).toContain(`<staves>2</staves>${G}${G2}`);
      expect(parts[0].measures[0]).toContain('<staff-details number="2" print-object="no" print-spacing="yes" /><staff-details number="2" />');
      expect(parts[0].measures.join('').match(/<staves>/g)).toHaveLength(1);
      expect(parts[0].measures[2]).not.toContain('<clef');
      expect(joined).toMatch(/<part-group type="start" number="1"><group-symbol>square<\/group-symbol>[\s\S]*?<part-group type="stop" number="1" \/><score-part id="P2"/);
    });

    it('keeps it, resting, where a later piece has one only, and a pickup is as short in both', () => {
      const parts = partsOf(joinPieces([piece(two([[own(note(4)) + second(note(16, 'E')).replace(/16/g, '4')]])), piece(one([[full, full]])), piece(divided)])!);
      expect(parts).toHaveLength(2);
      expect(staff2(parts[0].measures)).toEqual(['note', 'rest', 'rest', 'note', 'rest']);
      expect(parts[0].measures[1]).toContain('<staff>1</staff>');
      expect(parts[0].measures.slice(1).join('')).not.toMatch(/<clef|<staves>/);
      expect(parts[0].measures.join('').match(/print-object="no"/g)).toHaveLength(1);
    });

    it('is not a piano, which goes on being another part', () => {
      const piano = beside(homr([{ pages: [[own(full) + second(note(16, 'E'))]], attributes: key(0) + time('4/4') + G + F2, staves: 2 }, { pages: [[full]], ...viola }]), false).replace('Vio. I', 'Pno.');
      expect(partsOf(joinPieces([piece(one([[full]])), piece(piano)])!)).toHaveLength(3);
    });
  });
});
