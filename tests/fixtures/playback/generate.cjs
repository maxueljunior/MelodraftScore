// Generates the scores used to compare playback with the real app: repeats and jumps, tempo
// changes, and a drum kit. Each bar of the pitched scores has its own pitch, so the order in which
// bars sound can be read from the audio. The real app makes the .mscz:
//   node tests/fixtures/playback/generate.cjs
//   MuseScore4.exe -o tempo.mscz tempo.musicxml        (the same for drums)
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

for (const [name, xml] of Object.entries({ repeats, tempo: tempi, drums })) {
  fs.writeFileSync(path.join(__dirname, `${name}.musicxml`), xml);
}
