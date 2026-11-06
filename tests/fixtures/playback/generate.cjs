// Generates the scores used to compare playback with the real app: repeats and jumps, tempo
// changes, a drum kit, chord symbols, and rests for the metronome. Each bar of the pitched scores has its own pitch, so the order in which
// bars sound can be read from the audio. The real app makes the .mscz:
//   node tests/fixtures/playback/generate.cjs
//   MuseScore4.exe -o tempo.mscz tempo.musicxml        (the same for drums, chords, metronome and mixer)
//   MuseScore4.exe -o repeats.mscx repeats.musicxml
//   node tests/fixtures/playback/generate.cjs patch
//   MuseScore4.exe -o repeats.mscz repeats.mscx
// The patch step exists because the MusicXML import turns "Fine" and "D.C. al Fine" into plain
// staff text: it recognises jumps from words only with the "infer text type" option, which is off
// (MusicXmlParserDirection::handleRepeats). So the patch writes them as a Marker and a Jump.
const fs = require('fs');
const path = require('path');

if (process.argv[2] === 'patch') {
  const file = path.join(__dirname, 'repeats.mscx');
  let mscx = fs.readFileSync(file, 'utf8');
  // Markers and jumps belong to the measure, before its <voice> (as in compat206_data/markers-ref.mscx).
  const toMeasure = (text, element) => {
    const found = new RegExp(String.raw`<StaffText>\s*<eid>[^<]*</eid>\s*<text>${text}</text>\s*</StaffText>\s*`).exec(mscx);
    if (!found) throw new Error(`${text} not found`);
    mscx = mscx.slice(0, found.index) + mscx.slice(found.index + found[0].length);
    const measure = mscx.lastIndexOf('<Measure>', found.index);
    const afterEid = mscx.indexOf('</eid>', measure) + '</eid>'.length;
    mscx = `${mscx.slice(0, afterEid)}\n${element}${mscx.slice(afterEid)}`;
  };
  toMeasure('Fine', '<Marker><style>repeat_right</style><text>Fine</text><label>fine</label></Marker>');
  toMeasure(String.raw`D\.C\. al Fine`,
    '<Jump><style>repeat_right</style><text>D.C. al Fine</text><jumpTo>start</jumpTo><playUntil>fine</playUntil><continueAt></continueAt></Jump>');
  fs.writeFileSync(file, mscx);
  process.exit(0);
}

const DIV = 2; // divisions per quarter

function part(name, attributes, measures, instrument = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${name}</work-title></work>
<part-list><score-part id="P1"><part-name>${instrument ? 'Drumset' : 'Piano'}</part-name>${instrument}</score-part></part-list>
<part id="P1">
${measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? attributes : ''}${m}</measure>`).join('\n')}
</part>
</score-partwise>
`;
}

const pitched = (clef = '<clef><sign>G</sign><line>2</line></clef>') =>
  `<attributes><divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>${clef}</attributes>`;
const quarter = (step, octave) => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${DIV}</duration><voice>1</voice><type>quarter</type></note>`;
const bar = (step, octave = 4) => quarter(step, octave).repeat(4);
const tempo = (bpm) => `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
const words = (text, sound) => `<direction placement="above"><direction-type><words>${text}</words></direction-type>${sound}</direction>`;

// Repeats: |C| |: D | E (1.) :| F (2.) | G D.C. al Fine. Expected order: C D E D F G C, 14 s at 120.
const repeats = part('Repeats', pitched(), [
  tempo(120) + bar('C') + `<barline location="right"><bar-style>light-light</bar-style></barline>` + words('Fine', '<sound fine="yes"/>'),
  `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>` + bar('D'),
  `<barline location="left"><ending number="1" type="start">1.</ending></barline>` + bar('E') +
    `<barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="stop"/><repeat direction="backward"/></barline>`,
  `<barline location="left"><ending number="2" type="start">2.</ending></barline>` + bar('F') +
    `<barline location="right"><ending number="2" type="discontinue"/></barline>`,
  bar('G') + words('D.C. al Fine', '<sound dacapo="yes"/>') + `<barline location="right"><bar-style>light-heavy</bar-style></barline>`,
]);

// Tempo changes: 2 bars at 120, 2 at 60, 2 at 180: 4 + 8 + 2.67 = 14.67 s.
const tempi = part('Tempo changes', pitched(), [
  tempo(120) + bar('C'), bar('D'), tempo(60) + bar('E'), bar('F'), tempo(180) + bar('G'),
  bar('A') + `<barline location="right"><bar-style>light-heavy</bar-style></barline>`,
]);

// Drums: closed hi-hat in eighths, bass drum on 1 and 3, snare on 2 and 4, for 4 bars at 120.
// General MIDI numbers; MusicXML's midi-unpitched counts from 1, so it gets these plus one.
const KIT = { kick: [36, 'Bass Drum 1', 'F', 4], snare: [38, 'Acoustic Snare', 'C', 5], hat: [42, 'Closed Hi-Hat', 'G', 5] };
const drumInstruments = Object.entries(KIT).map(([id, [midi, name]]) =>
  `<score-instrument id="P1-${id}"><instrument-name>${name}</instrument-name></score-instrument>`).join('') +
  Object.entries(KIT).map(([id, [midi]]) =>
    `<midi-instrument id="P1-${id}"><midi-channel>10</midi-channel><midi-unpitched>${midi + 1}</midi-unpitched></midi-instrument>`).join('');
const hit = (id, chord, voice, stem) => {
  const [, , step, octave] = KIT[id];
  return `<note>${chord ? '<chord/>' : ''}<unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched>` +
    `<duration>${DIV / 2}</duration><instrument id="P1-${id}"/><voice>${voice}</voice><type>eighth</type><stem>${stem}</stem>` +
    `${id === 'hat' ? '<notehead>x</notehead>' : ''}</note>`;
};
const drumBar = Array.from({ length: 8 }, (_, i) => {
  const lower = i % 2 === 0 ? (i % 4 === 0 ? 'kick' : 'snare') : null;
  return hit('hat', false, 1, 'up') + (lower ? hit(lower, true, 1, 'up') : '');
}).join('');
const drums = part('Drums', pitched('<clef><sign>percussion</sign></clef>'), [
  tempo(120) + drumBar, drumBar, drumBar, drumBar + `<barline location="right"><bar-style>light-heavy</bar-style></barline>`,
], drumInstruments);

// Chord symbols: the melody repeats E5, and each bar has a chord without E (D, Bb, Ab, F#), so the
// chord symbols' own track can be told apart in the audio. 4 bars at 120: 8 s.
const harmony = (step, alter = 0) =>
  `<harmony><root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind>major</kind></harmony>`;
const chordBar = (h) => h + quarter('E', 5).repeat(4);
const chords = part('Chord symbols', pitched(), [
  tempo(120) + chordBar(harmony('D')), chordBar(harmony('B', -1)), chordBar(harmony('A', -1)),
  chordBar(harmony('F', 1)) + `<barline location="right"><bar-style>light-heavy</bar-style></barline>`,
]);

// Metronome: only rests, so the metronome is all that sounds. 2 bars of 4/4 and 2 of 3/4 at 120,
// so the accented first beat shows where each bar starts: 4 + 3 = 7 s.
const restBar = (beats) => `<note><rest measure="yes"/><duration>${DIV * beats}</duration><voice>1</voice></note>`;
const metronome = part('Metronome', pitched(), [
  tempo(120) + restBar(4), restBar(4),
  `<attributes><time><beats>3</beats><beat-type>4</beat-type></time></attributes>` + restBar(3),
  restBar(3) + `<barline location="right"><bar-style>light-heavy</bar-style></barline>`,
]);

// Mixer: two instruments, each with its own pitch class, so muting, soloing, volume and pan of one
// channel can be read from the audio. Flute plays G5 in quarters, cello C3 in whole notes; 4 bars
// at 120: 8 s. The instrument-sound picks each instrument in the import.
const whole = (step, octave) => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${DIV * 4}</duration><voice>1</voice><type>whole</type></note>`;
const mixerParts = [
  ['P1', 'Flute', 'wind.flutes.flute', pitched(), () => bar('G', 5)],
  ['P2', 'Violoncello', 'strings.cello', pitched('<clef><sign>F</sign><line>4</line></clef>'), () => whole('C', 3)],
];
const mixer = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>Mixer</work-title></work>
<part-list>${mixerParts.map(([id, name, sound]) =>
  `<score-part id="${id}"><part-name>${name}</part-name><score-instrument id="${id}-I1"><instrument-name>${name}</instrument-name><instrument-sound>${sound}</instrument-sound></score-instrument></score-part>`).join('')}</part-list>
${mixerParts.map(([id, , , attributes, music]) => `<part id="${id}">
${[0, 1, 2, 3].map((i) => `<measure number="${i + 1}">${i === 0 ? attributes + (id === 'P1' ? tempo(120) : '') : ''}${music()}${i === 3 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ''}</measure>`).join('\n')}
</part>`).join('\n')}
</score-partwise>
`;

for (const [name, xml] of Object.entries({ repeats, tempo: tempi, drums, chords, metronome, mixer })) {
  fs.writeFileSync(path.join(__dirname, `${name}.musicxml`), xml);
}
