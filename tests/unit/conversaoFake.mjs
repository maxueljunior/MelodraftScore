// Item L23b: a stand-in for the programs of the conversion service (tools/leve/conversao/servico), for
// conversaoServico.test.ts. What it does is written in the test files themselves:
//   probe <kind> <file>...       pdf: "pages=N", or the pages a real PDF has (item L43: tests/manyPages.mjs); image: "w=W h=H"; audio: "seconds=S" ("broken" gives an error; "otherformat", the one of a format not taken)
//                                ("slowprobe=MS": it waits first)
//   run <engine> <dir> <input>.. waits "sleep=MS", exits "exit=N" (0 writes out/result.<ext> and stats.txt); "env=NAME"
//                                writes that variable in the result, "says" an error as homr's, with a title in it; "music" gives
//                                a score that opens (item L23u): a MusicXML with a measure for each input, as homr marks
//                                them (with a tempo, item L33: "notempo" for one without, "range" for "(♪ = 96 - 126)"), or a MIDI with one note ("crowded": one too full to read, as a band's with drums, item L75); "tells" says how far it is, as homr does (item L27); "heardby=NAME why=SOME_WORDS" says who heard the notes (items L40b and L41); "rhythmby=NAME why=SOME_WORDS", whose beats they are on (item L34);
//                                "chose=used out=N" or "chose=aside", what came of the instruments chosen (item L41b)
//                                "oddbars" gives the score of tests/fixtures/odd-measures, whose measures don't all add up (item L42b);
//                                "dotted=N", ten measures of four quarters, the first N of them with a staccato (item L50c), and one quarter before them with "pickup" (item L49), and the fifth cut in two by a repeat with "halfway" (item L49b);
//                                "partsfrom=N", told of HOMR_SCORE, leaves out the pages from the one numbered N on, as the parts after a score, and says so (item L59);
//                                "quiet" in a page of such a PDF: that one gives no measure, and homr does not say so (item L80);
//                                "movements", three of them, each ended by a final barline (item L78: tests/movementsScore.mjs);
//                                "longrests", one with a rest of 4 measures and another whose number could not be read (item L44b)
import fs from 'node:fs';
import path from 'node:path';
import { opened, pagesOf } from '../manyPages.mjs';
import { movementsScore } from '../movementsScore.mjs';

const [mode, ...args] = process.argv.slice(2);
const read = f => opened(fs.readFileSync(f, 'latin1'));
const num = (text, key, fallback) => Number((new RegExp(key + '=(\\d+(?:\\.\\d+)?)').exec(text) || [])[1] ?? fallback);

// (the first note is a doubtful one, above others of its chord that are not: a page of doubtful ones only is one read badly)
const SURE = ['A', 'F', 'D', 'B'].map((step, k) => `<note><chord/><pitch><step>${step}</step><octave>${k === 3 ? 3 : 4}</octave></pitch><duration>4</duration><type>whole</type><!-- sure: 990 --></note>`).join('');
const MEASURE = i => `<measure number="${i + 1}"><!-- imgpage: ${i} 0 0 0 0 -->${i ? '<print new-system="yes"/>' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><sound tempo="120"/>'}<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type><!-- imgpos: 300, 600 --><!-- sure: ${i ? 990 : 300} --></note>${i ? '' : SURE}</measure>`;
const XML = (n, quiet = []) => `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1">${Array.from({ length: n }, (_, i) => i).filter(i => !quiet.includes(i)).map((i, k) => (k ? MEASURE(i) : MEASURE(0).replace('imgpage: 0', `imgpage: ${i}`))).join('')}</part></score-partwise>`;
/** The pages with "quiet" in them, by their place in the file (each page says what it does and its number). */
const QUIET = text => [...text.matchAll(/\/([\w=]*?)_number=\d+/g)].flatMap((m, i) => (m[1].includes('quiet') ? [i] : []));
// (the direction homr_patch.py writes for a range, item L33)
const TEMPO = '<sound tempo="120"/>';
const RANGE = '<direction placement="above"><direction-type><metronome parentheses="yes"><beat-unit>eighth</beat-unit><per-minute>96 - 126</per-minute></metronome></direction-type><sound tempo="55.5"/></direction>';
const ODD = tempo => fs.readFileSync(new URL('../fixtures/odd-measures/odd-measures.musicxml', import.meta.url), 'utf8').replace('</attributes>', '$&' + tempo);
// (item L44b: nine measures, as homr_patch.py writes them: 2 to 5 are one rest, 7 is one with its number unread, 8 has a
// quarter too few and 9 begins with a doubtful note)
const QUARTERS = n => Array.from({ length: n }, (_, k) => `<note><pitch><step>${'GABA'[k]}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff><!-- sure: 990 --></note>`).join('');
const REST = unread => `<note><rest measure="yes"/><duration>4</duration><voice>1</voice><staff>1</staff>${unread ? '<!-- rest: unread -->' : ''}</note>`;
const RESTS = tempo => `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1">${[
    `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${tempo}${QUARTERS(4)}`,
    `<attributes><measure-style><multiple-rest>4</multiple-rest></measure-style></attributes>${REST()}`, REST(), REST(), REST(),
    QUARTERS(4), REST(true), QUARTERS(3), QUARTERS(4).replace('sure: 990', 'sure: 100')].map((m, i) => `<measure number="${i + 1}">${i ? '' : '<!-- imgpage: 0 0 0 0 0 -->'}${m}</measure>`).join('')}</part></score-partwise>`;
// (item L50c)
const HALVES = [`${QUARTERS(3)}<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>`, `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>${QUARTERS(1)}`];
const DOTTED = (dots, tempo, pickup, halves = []) => `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><part id="P1">${[...Array(pickup ? 5 : 4).fill(''), ...halves, ...Array(halves.length ? 5 : 6).fill('')].map((half, i) => `<measure number="${i + 1}">${i ? '' : `<!-- imgpage: 0 0 0 0 0 --><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${tempo}`}${(half || QUARTERS(pickup && !i ? 1 : 4)).replace(/<staff>1<\/staff>/g, (all, at, text) => (i * 4 + text.slice(0, at).split('<note>').length - 1 <= dots ? `${all}<notations><articulations><staccato/></articulations></notations>` : all))}</measure>`).join('')}</part></score-partwise>`;
const MIDI = Buffer.from('4d546864000000060000000101e04d54726b0000000d00903c508f00803c0000ff2f00', 'hex');

// (item L75: 20 notes a second and 5 of the drums, for 10 seconds)
const FULL = () => {
    const track = Array.from({ length: 50 }, (_, i) => [0, 0x99, 38, 80, ...[60, 64, 67, 72].flatMap(p => [0, 0x90, p + (i % 5), 80]), 0x81, 0x40, 0x89, 38, 0, ...[60, 64, 67, 72].flatMap(p => [0, 0x80, p + (i % 5), 0])]).flat().concat(0, 0xff, 0x2f, 0);
    const head = Buffer.from('4d546864000000060000000101e04d54726b00000000', 'hex');
    head.writeUInt32BE(track.length, 18);
    return Buffer.concat([head, Buffer.from(track)]);
};

// (item L59: the score of the pages kept, or none, with what homr says of the ones left out)
const WITHOUT_PARTS = (text, xml) => {
    const from = num(text, 'partsfrom', 0);
    const [said, , into] = (process.env.HOMR_SCORE ?? '').replace('+', '').split(':');
    if (!from || !said) return xml(Math.max(1, pagesOf(text)));
    const numbers = [...text.matchAll(/_number=(\d+)/g)].map(m => Number(m[1]));
    const [kept, out] = [numbers.filter(n => n < from), numbers.flatMap((n, i) => (n < from ? [] : [i]))];
    const told = `${out.length ? `<!-- parts: ${out.join(' ')} -->` : ''}<!-- score: ${Number(said) + kept.length}:4${out.length || into ? ':1' : ''} -->`;
    return (kept.length ? xml(kept.length, QUIET(text)) : '<score-partwise version="4.0"><part-list/></score-partwise>').replace(/<score-partwise[^>]*>/, `$&${told}`);
};

if (mode === 'probe') {
    const [kind, ...files] = args;
    const text = read(files[0]);
    await new Promise(r => setTimeout(r, num(text, 'slowprobe', 0)));
    if (text.includes('broken')) { console.log(JSON.stringify({ error: 'invalid' })); process.exit(0); }
    if (text.includes('otherformat')) { console.log(JSON.stringify({ error: 'unsupported_format' })); process.exit(0); }
    if (kind === 'pdf') console.log(JSON.stringify({ pages: num(text, 'pages', pagesOf(text) || 1) }));
    if (kind === 'image') console.log(JSON.stringify({ images: files.map(f => ({ width: num(read(f), 'w', 100), height: num(read(f), 'h', 100) })) }));
    if (kind === 'audio') console.log(JSON.stringify({ seconds: num(text, 'seconds', 30) }));
} else {
    const [engine, dir, ...inputs] = args;
    const text = read(inputs[0]);
    if (text.includes('says')) console.error(`Found title: Minha Valsa\nAn error occurred while processing ${inputs[0]}: Minha Valsa\nValueError at writer.py:12`);
    if (text.includes('tells')) {
        const say = o => process.stderr.write('melodraft: ' + JSON.stringify(o) + '\n');
        const outline = y => [0.1, y, 0.3, y, 0.5, y, 0.7, y, 0.9, y, 0.9, y + 0.05, 0.7, y + 0.05, 0.5, y + 0.05, 0.3, y + 0.05, 0.1, y + 0.05];
        say({ step: 'page', page: 1, pages: 1 });
        say({ step: 'turn', turn: 1 });
        say({ step: 'staffs', count: [1, 1, 1], at: [outline(0.2), outline(0.4), outline(0.6)] });
        say({ step: 'read', staff: 0 });
        say({ step: 'read', staff: 1 });
        // (item L51: "again=MS", it goes on saying it until it ends)
        if (text.includes('again=')) setInterval(() => say({ step: 'read', staff: 1 }), num(text, 'again', 0));
    }
    const by = /heardby=(\w+)(?: why=(\w+))?/.exec(text);
    if (by) process.stderr.write(`melodraft: ${JSON.stringify({ by: by[1], why: by[2]?.replaceAll('_', ' ') })}\n`);
    const rhythm = /rhythmby=(\w+)(?: why=(\w+))?/.exec(text);
    if (rhythm) process.stderr.write(`melodraft: ${JSON.stringify({ beats: rhythm[1], why: rhythm[2]?.replaceAll('_', ' ') })}\n`);
    // (item L41b: "chose=used out=N" or "chose=aside", what came of the instruments chosen, when some were)
    const chose = /chose=(\w+)(?: out=(\d+))?/.exec(text);
    if (chose && process.env.INSTRUMENTS) process.stderr.write(`melodraft: ${JSON.stringify({ choice: chose[1], left_out: chose[2] ? Number(chose[2]) : undefined })}\n`);
    const name = /env=(\w+)/.exec(text)?.[1];
    setTimeout(() => {
        const code = num(text, 'exit', 0);
        if (code === 0) {
            fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
            const ext = { homr: 'musicxml', audiveris: 'mxl', transkun: 'mid', mt3: 'mid', basicpitch: 'mid' }[engine];
            fs.writeFileSync(path.join(dir, 'out', 'result.' + ext), text.includes('partsfrom=') ? WITHOUT_PARTS(text, XML) : text.includes('dotted=') ? DOTTED(num(text, 'dotted', 0), text.includes('notempo') ? '' : TEMPO, text.includes('pickup'), text.includes('halfway') ? HALVES : []) : text.includes('movements') ? movementsScore() : text.includes('longrests') ? RESTS(text.includes('notempo') ? '' : TEMPO) : text.includes('oddbars') ? ODD(text.includes('notempo') ? '' : TEMPO) : text.includes('music') ? (ext === 'mid' ? (text.includes('crowded') ? FULL() : MIDI) : XML(Math.max(inputs.length, pagesOf(text)), QUIET(text)).replace(TEMPO, text.includes('notempo') ? '' : text.includes('range') ? RANGE : TEMPO)) : `<score engine="${engine}" inputs="${inputs.length}"${name ? ` env="${process.env[name] ?? ''}"` : ''}/>`);
        }
        fs.writeFileSync(path.join(dir, 'stats.txt'), '51200 0.50 0.40 0.10\n');
        process.exit(code);
    }, num(text, 'sleep', 0));
}
