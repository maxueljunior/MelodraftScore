// The scores the simulated pianist plays for "Play and write" (item L71): tunes in the public domain and studies of our
// own, each with what is hard in it. `ajuste` is what the reader was tuned on; `prova` is only for the final numbers.
// A measure ends at "|"; a note is its names joined by "+", ":" and its figure (w h q e s, with a dot; te and tq an eighth
// and a quarter of a triplet), which stays until another; "r" is a rest; "~" ties it to the next.
export const AJUSTE = [
  { name: 'ode', about: 'one hand, quarters, a dotted quarter', meter: [4, 4], staves: ['E4:q E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:q. D4:e D4:h | E4:q E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:q. C4:e C4:h'] },
  { name: 'minuet', about: '3/4, eighths, two hands', meter: [3, 4], staves: ['D5:q G4:e A4 B4 C5 | D5:q G4 G4 | E5 C5:e D5 E5 F#5 | G5:q G4 G4 | C5 D5:e C5 B4 A4 | B4:q C5:e B4 A4 G4 | F#4:q G4:e A4 B4 G4 | A4:h.', 'G3:h A3:q | B3:h. | C4 | B3 | A3 | G3 | D4:q B3 G3 | D4 D3:e C4 B3 A3'] },
  { name: 'sixteens', about: 'sixteenths, one hand', meter: [4, 4], staves: ['C4:s D4 E4 F4 G4:e E4 C5:q G4 | A4:s G4 F4 E4 F4:e D4 E4:q C4 | E4:e G4 C5:s B4 A4 G4 A4:e F4 D4:q | G4:s A4 B4 C5 D5 C5 B4 A4 G4:h | C5:e. B4:s A4:e G4 F4:e. E4:s D4:q | E4:s F4 G4:e F4:s E4 D4:e C4:q r | G4:e G4:s A4 B4:e B4:s C5 D5:q B4 | C5:h r'] },
  { name: 'chords', about: 'chords in the left hand, a tune in the right', meter: [4, 4], staves: ['E5:q D5 C5:h | D5:q E5 F5:h | E5:e F5 G5:q E5 C5 | D5:h. r:q | G5:q F5:e E5 D5:q C5 | A4 B4 C5 D5 | E5:h D5 | C5:w', 'C3+E3+G3:h A2+C3+E3 | D3+F3+A3 G2+B2+D3 | C3+E3+G3 A2+C3+E3 | G2+B2+D3:w | C3+E3+G3:h F2+A2+C3 | F2+A2+C3 G2+B2+D3 | C3+E3+G3 G2+B2+D3 | C3+E3+G3:w'] },
  { name: 'syncopes', about: 'syncopation', meter: [4, 4], staves: ['C4:e E4:q G4 E4 C4:e | D4 F4:q A4 F4 D4:e | E4:q. G4 E4:q | C4:e C4:q E4:e~ E4 G4:q. | A4:e G4:q E4:e G4:h | F4:q. E4:e~ E4:q D4 | C4:e E4:q G4:q. r:q | C4:w'] },
  { name: 'jig', about: '6/8', meter: [6, 8], staves: ['G4:e B4 D5 G5:q D5:e | E5 D5 C5 B4:q. | A4:e B4 C5 D5 C5 A4 | B4:q G4:e G4:q. | G4:e B4 D5 G5:q D5:e | E5 F#5 G5 D5:q B4:e | C5 B4 A4 D4 E4 F#4 | G4:q. G4', 'G3:q. B3 | C4 G3 | D3 F#3 | G3:h. | G3:q. B3 | C4 G3 | D3 D3 | G3:h.'] },
  { name: 'triplets', about: 'triplets of eighths', meter: [4, 4], staves: ['C4:te E4 G4 C5:q G4:te E4 C4 D4:q | D4:te F4 A4 D5:q A4:te F4 D4 E4:q | E4:q F4 G4:te A4 G4 F4 E4 D4 | C4:h r | G4:tq E4:te C4:q G4:tq E4:te C4:q | A4:te G4 F4 E4:q D4 G4 | C5:te B4 A4 G4 F4 E4 D4 C4 B3 C4:q | C4:w'] },
  { name: 'ties', about: 'ties over the barline', meter: [4, 4], staves: ['C4:q E4 G4:h~ | G4:q F4 E4 D4~ | D4:h E4:q F4~ | F4:e E4 D4 C4 D4:h | G4:h. A4:q~ | A4:q G4 F4:h~ | F4:h E4:q D4 | C4:w'] },
  { name: 'waltz', about: '3/4, a waltz bass', meter: [3, 4], staves: ['E5:h. | G5:h F5:q | E5:h D5:q | C5:h. | A4:q B4 C5 | D5:h E5:q | D5:q C5 B4 | C5:h.', 'C3:q E3+G3 E3+G3 | C3 E3+G3 E3+G3 | G2 F3+B3 F3+B3 | C3 E3+G3 E3+G3 | F2 A3+C4 A3+C4 | G2 F3+B3 F3+B3 | G2 F3+B3 F3+B3 | C3 E3+G3 r'] },
  { name: 'rests', about: 'short notes and rests', meter: [4, 4], staves: ['C4:q r E4 r | G4 r r G4 | A4:e r A4 r G4:h | r:q F4 E4 D4 | r:h G4:q G4 | C5:q. r:e G4:h | E4:e D4 r:q C4:e D4 r:q | C4:q r:h.'] },
  { name: 'march', about: 'dotted eighths, two hands', meter: [4, 4], staves: ['G4:q G4:e. G4:s C5:q C5 | D5 D5:e. D5:s G5:q E5 | F5 E5:e. D5:s C5:q A4 | G4:h. r:q | A4:q C5:e. A4:s G4:q E4 | G4 E4 C5 E5 | D5:e. C5:s B4:e. A4:s G4:q B4 | C5:h r', 'C3:q G3 C3 G3 | B2 G3 C3 G3 | F2 A3 F2 A3 | G2 D3 G2 r | F2 A3 C3 G3 | C3 G3 C3 G3 | G2 F3 G2 F3 | C3 G2 C3 r'] },
  { name: 'alberti', about: 'eighths in the left hand under a long tune', meter: [4, 4], staves: ['C5:h E5:q G5 | B4:q. C5:s D5 C5:q r | A5:h G5:q C6 | G5 F5 E5:h | C5:h E5:q G5 | A5:q G5 F5 E5 | D5:e E5 F5 D5 C5:q B4 | C5:w', 'C4:e G4 E4 G4 C4 G4 E4 G4 | D4 G4 F4 G4 C4 G4 E4 G4 | C4 A4 F4 A4 C4 G4 E4 G4 | B3 G4 D4 G4 C4 G4 E4 G4 | C4 G4 E4 G4 C4 G4 E4 G4 | F3 C4 A3 C4 F3 C4 A3 C4 | G3 D4 B3 D4 G3 D4 B3 D4 | C3:h C3'] },
];

export const PROVA = [
  { name: 'twinkle', about: 'one hand, quarters', meter: [4, 4], staves: ['C4:q C4 G4 G4 | A4 A4 G4:h | F4:q F4 E4 E4 | D4 D4 C4:h | G4:q G4 F4 F4 | E4 E4 D4:h | G4:q F4 E4 D4 | C4:w'] },
  { name: 'greens', about: '6/8, dotted, two hands', meter: [6, 8], staves: ['r:q. r:q A4:e | C5:q D5:e E5:e. F5:s E5:e | D5:q B4:e G4:e. A4:s B4:e | C5:q A4:e A4:e. G#4:s A4:e | B4:q G#4:e E4:q A4:e | C5:q D5:e E5:e. F5:s E5:e | D5:q B4:e G4:e. A4:s B4:e | A4:h.', 'r:h. | A3:q. C4 | G3 B3 | A3 A3 | E3 E3 | A3 C4 | G3 E3 | A3:h.'] },
  { name: 'allegro', about: 'sixteenths, a run and a chord', meter: [4, 4], staves: ['G4:e C5:s D5 E5:e C5 A4:q D5 | B4:s C5 D5 B4 G4:e G4 C5:q E5 | F5:e E5:s D5 C5:e B4 A4:s B4 C5 A4 F4:q | G4:s F4 E4 D4 C4:q C4+E4+G4:h | E5:e D5:s C5 B4:e A4 G4:s A4 B4 G4 E4:q | A4:e. G4:s F4:e E4 D4:q G4 | C5:s G4 E4 G4 C5 G4 E4 G4 A4 F4 D4 F4 B4:q | C5:w'] },
  { name: 'hymn', about: 'chords in both hands', meter: [4, 4], staves: ['C4+E4:q C4+E4 D4+F4 E4+G4 | E4+G4 D4+F4 C4+E4 B3+D4 | A3+C4 A3+C4 B3+D4 C4+E4 | C4+E4:q. B3+D4:e B3+D4:h | D4+F4:q C4+E4 D4+F4 E4+G4 | F4+A4:h E4+G4 | D4+F4:q E4+G4 C4+E4 B3+D4 | C4+E4:w', 'C3+G3:h B2+G3 | C3+G3 G2+G3 | F2+F3 G2+G3 | G2+G3:w | B2+G3:h C3+G3 | F2+C3 C3+G3 | G2+B2:q G2+B2 G2+B2 G2+B2 | C2+C3:w'] },
  { name: 'bossa', about: 'syncopation, ties inside and over the barline', meter: [4, 4], staves: ['E4:e G4:q A4:e~ A4 G4:q E4:e~ | E4:q. D4:e E4:h | r:e A4 C5 A4~ A4 G4:q. | E4:q D4:e C4~ C4:h | G4:e G4:q G4:e E4:q. A4:e~ | A4:h G4:q r:e E4 | D4:e E4:q G4 E4 D4:e | C4:h. r:q'] },
  { name: 'three', about: '3/4, dotted quarters and eighths', meter: [3, 4], staves: ['G4:q. A4:e B4:q | D5:h B4:q | C5:q. B4:e A4:q | G4:h. | E4:e F#4 G4:q E4 | D4:h G4:q | A4:q. G4:e A4:q | G4:h r:q', 'G3:h. | B2+D3+G3 | A2+E3 | B2:h D3:q | C3:h. | B2+G3 | D3+C4:h D3:q | G2+D3:h.'] },
  { name: 'turns', about: 'triplets among eighths and quarters', meter: [4, 4], staves: ['G4:q G4:te A4 B4 C5:q B4:e A4 | G4:te F4 E4 D4:q E4:e F4 G4:q | A4:te B4 C5 D5:q C5:te B4 A4 G4:q | F4:q E4 D4:h | C5:tq B4:te A4:q B4:tq A4:te G4:q | E4:e G4 F4:te E4 D4 C4:q D4 | E4:te F4 G4 A4 B4 C5 D5:q G4 | C5:h r', 'C3:h F3 | G3 C3 | F3 E3 | D3 G3 | F3 E3 | C3 A2 | G2 G3 | C3:w'] },
  { name: 'over', about: 'ties over the barline in 3/4, two hands', meter: [3, 4], staves: ['E4:q G4 C5~ | C5 B4 A4~ | A4 G4 F4 | E4:h.~ | E4:q F4 G4 | A4:h B4:q~ | B4:q C5 D5 | C5:h.', 'C3:h. | F3 | D3:h B2:q | C3:h. | A2 | F2 | G2 | C3'] },
  { name: 'broken', about: 'quarters and eighths with rests between', meter: [4, 4], staves: ['E4:q r G4:h | r:q A4 r A4 | G4:e r E4 r C4:q r | D4:h r | G4:q G4:e G4 G4:q r | A4:q r:h C5:q | B4:q. r:e A4:q. r:e | G4:h. r:q'] },
  { name: 'ballad', about: 'a slow tune over broken chords', meter: [4, 4], staves: ['G4:q. A4:e G4:q E4 | C5:h. B4:q | A4:q. B4:e C5:q D5 | B4:w | E5:q. D5:e C5:q B4 | A4:h C5 | B4:q A4:e G4 A4:q B4 | C5:w', 'C3:e G3 E4 G3 C3 G3 E4 G3 | A2 E3 C4 E3 A2 E3 C4 E3 | F2 C3 A3 C3 F2 C3 A3 C3 | G2 D3 B3 D3 G2 D3 B3 D3 | A2 E3 C4 E3 E2 B2 G3 B2 | F2 C3 A3 C3 D3 A3 F4 A3 | G2 D3 F3 D3 G2 D3 F3 D3 | C3:w'] },
  { name: 'stride', about: 'dotted eighth and sixteenth, a bass and chords', meter: [4, 4], staves: ['E5:e. D5:s C5:q A4 G4 | C5:e. D5:s E5:q D5:h | F5:e. E5:s D5:q B4 A4 | G4:e. A4:s B4:q C5 r | E5:e. E5:s E5:e. G5:s E5:q C5 | A4:q C5 G4:h | A4:e. B4:s C5:e. A4:s G4:q D5 | C5:h. r:q', 'C3:q E3+G3 G2 E3+G3 | A2 C3+E3 G2 B2+F3 | D3 F3+A3 F2 A3+D4 | G2 B2+F3 C3 E3+G3 | C3 E3+G3 G2 E3+G3 | F2 A3+C4 C3 E3+G3 | F2 A3+C4 G2 B2+F3 | C3 G2 C3 r'] },
  { name: 'gavotte', about: 'eighths in both hands', meter: [4, 4], staves: ['D5:e C5 B4 A4 G4:q B4 | A4:e G4 F#4 E4 D4:q F#4 | G4:e A4 B4 C5 D5 E5 D5 C5 | B4:q A4 G4:h | B4:e C5 D5:q E5:e D5 C5:q | A4:e B4 C5:q D5:e C5 B4:q | G4:e B4 A4 C5 B4 D5 C5 A4 | G4:h. r:q', 'G3:q D3 G3:e A3 B3 G3 | C4:q A3 D3:e E3 F#3 D3 | G3:q G2 B2 D3 | G3 D3 G2:h | G3:e F#3 G3 B3 C4:q A3 | F#3:e E3 F#3 A3 B3:q G3 | E3 A3 G3 D3 | G2:h. r:q'] },
  { name: 'tarantella', about: 'a fast 6/8 of eighths', meter: [6, 8], staves: ['E5:e E5 E5 E5 F5 E5 | D5 C5 D5 E5:q. | A4:e B4 C5 D5 C5 B4 | A4:q. A4:q r:e | C5:e C5 C5 C5 D5 C5 | B4 A4 B4 C5:q A4:e | G#4 A4 B4 E4 F#4 G#4 | A4:h.', 'A3:q. A3 | B3 C4 | D3 E3 | A2 A2 | F3 F3 | G3 A3 | E3 E3 | A2:h.'] },
  { name: 'pickup', about: 'long notes and a last beat that leads', meter: [4, 4], staves: ['r:h. G4:q | C5:h E5:q. D5:e | C5:q E5:q. D5:e C5:q | G4:h. A4:e B4 | C5:h. D5:q | E5:q. D5:e D5:q C5 | A4:h C5:q A4 | G4:w', 'r:w | C3+E3:w | A2+C3 | E3+G3 | A2+E3 | C3+G3:h G2+D3 | F2+C3:w | C3+G3'] },
];

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FIGURE = { w: 1920, h: 960, q: 480, e: 240, s: 120, te: 160, tq: 320 };
const pitchOf = (name) => {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`not a note: ${name}`);
  return 12 * (Number(octave) + 1) + STEP[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
};
/** A piece as notes: `at` and `ticks` from its start, those tied joined; `beat` is the metronome's */
export function notesOf({ name, meter, staves }) {
  const bar = (1920 * meter[0]) / meter[1];
  const notes = [];
  staves.forEach((text, staff) => {
    let figure = 'q';
    let open = new Map();
    let end = 0;
    text.split('|').forEach((measure, m) => {
      let at = m * bar;
      for (const token of measure.trim().split(/\s+/)) {
        const [, names, kind, tie] = /^([^:~]+)(?::([a-z.]+))?(~?)$/.exec(token);
        if (kind) figure = kind;
        const base = FIGURE[figure.replace('.', '')];
        const ticks = figure.endsWith('.') ? base * 1.5 : base;
        const now = new Map();
        for (const n of names === 'r' ? [] : names.split('+')) {
          const pitch = pitchOf(n);
          const before = open.get(pitch);
          const note = before ?? { staff, pitch, at, ticks: 0 };
          note.ticks += ticks;
          if (!before) notes.push(note);
          if (tie) now.set(pitch, note);
        }
        open = now;
        at += ticks;
      }
      if (Math.abs(at - (m + 1) * bar) > 0.01) throw new Error(`${name}: measure ${m + 1} of staff ${staff + 1} has ${at - m * bar} ticks, not ${bar}`);
      end = m + 1;
    });
    if (end * bar !== text.split('|').length * bar) throw new Error(name);
  });
  return { notes: notes.sort((a, b) => a.at - b.at || a.pitch - b.pitch), bar, measures: staves[0].split('|').length, beat: meter[1] === 8 ? 720 : 480 };
}
