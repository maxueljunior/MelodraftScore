// Item L78: a score of three movements as the converter writes them, made for the tests: a flute and a piano, with a final
// barline at the end of each, the tempo over the next, a line of the page begun there, and no section break.
//   Allegro, 4/4: a pickup, 5 measures, one cut in two by a repeat, 3, and the last one short of the pickup: 10 counted
//   Grave, 3/4, one flat: 6
//   Presto, 4/4: a pickup that its end does not complete, and 7
const END = '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
const BACK = '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>';
const START = '<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>';
const note = (step, octave, staff = '') => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><voice>${staff === '<staff>2</staff>' ? 5 : 1}</voice><type>quarter</type>${staff}</note>`;
const quarters = (n, m, piano) => {
  const run = (octave, staff) => Array.from({ length: n }, (_, i) => note('CDEFGAB'[(m + i) % 7], octave, staff)).join('');
  return piano ? `${run(5, '<staff>1</staff>')}<backup><duration>${n}</duration></backup>${run(3, '<staff>2</staff>')}` : run(5);
};
const tempo = (words, number) => `<direction placement="above"><direction-type><words>${words}</words></direction-type><sound tempo="${number}"/></direction>`;
/** The measures: how many quarters, and what is written before and after them */
export const MOVEMENTS = [
  { words: 'Allegro', number: 120, time: 4, flats: 0, bars: [1, 4, 4, 4, 4, 4, [3, BACK], [1, '', START], 4, 4, 4, 3] },
  { words: 'Grave', number: 40, time: 3, flats: -1, bars: [3, 3, 3, 3, 3, 3] },
  { words: 'Presto', number: 160, time: 4, flats: 0, bars: [1, 4, 4, 4, 4, 4, 4, 4] },
];
export function movementsScore({ movements = MOVEMENTS, end = END, title = 'Três movimentos' } = {}) {
  const part = (id, piano) => {
    let m = 0;
    return `<part id="${id}">${movements.flatMap(({ words, number, time, flats, bars }, k) => bars.map((bar, i) => {
      const [has, after = '', before = ''] = Array.isArray(bar) ? bar : [bar];
      const first = i ? '' : `${k ? '<print new-system="yes"/>' : ''}<attributes>${k ? '' : '<divisions>1</divisions>'}<key><fifths>${flats}</fifths></key><time><beats>${time}</beats><beat-type>4</beat-type></time>${k ? '' : piano ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>'}</attributes>${piano || !words ? '' : tempo(words, number)}`;
      m += 1;
      return `<measure number="${m}">${first}${before}${quarters(has, m, piano)}${after}${i === bars.length - 1 ? end : ''}</measure>`;
    })).join('')}</part>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${title}</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Piano</part-name></score-part></part-list>${part('P1', false)}${part('P2', true)}</score-partwise>`;
}
