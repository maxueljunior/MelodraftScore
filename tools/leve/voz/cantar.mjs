// Item L26e1: from the sound of one voice or one instrument to notes, as the page would do it: every step looks only at what
// was already heard. `PitchDetector` is pitchy's (MIT), given by the caller, as the page would download it on first use.

export const STEP = 0.01;
/** Which wave length is the note's: the shortest whose likeness is this part of the best one's. Lower, and a bassoon is heard an
 *  octave up; higher, and a voice is heard an octave down. */
export const PICK = 0.92;

/** The pitch (in semitones, MIDI's numbers), how clear it is (0 to 1) and how loud (dB), each 10 ms. */
export function makeEar(PitchDetector, rate, pick = PICK) {
  // Two windows: 46 ms, quick, and 93 ms for the low sounds, whose waves are too long for the first
  const windows = [2048, 4096].map((size) => ({ size, detector: PitchDetector.forFloat32Array(size) }));
  for (const { detector } of windows) detector.clarityThreshold = pick;
  /** `at`: the last sample heard. */
  return (audio, at) => {
    let heard = null;
    for (const { size, detector } of windows) {
      if (at < size) break;
      const piece = audio.subarray(at - size, at);
      const [hertz, clarity] = detector.findPitch(piece, rate);
      const fine = hertz > (size === 2048 ? 90 : 30) && hertz < 4200;
      const midi = fine ? 69 + 12 * Math.log2(hertz / 440) : 0;
      if (!heard || (fine && clarity > heard.clarity + 0.05)) {
        let sum = 0;
        for (let i = size - 1024; i < size; i++) sum += piece[i] * piece[i];
        heard = { time: at / rate, midi, clarity: fine ? clarity : 0, db: heard?.db ?? 10 * Math.log10(sum / 1024 + 1e-12) };
      }
      if (fine && clarity > 0.9) break;
    }
    return heard ?? { time: at / rate, midi: 0, clarity: 0, db: -120 };
  };
}

/** Everything heard in a recording. */
export function listen(PitchDetector, audio, rate, pick) {
  const ear = makeEar(PitchDetector, rate, pick);
  const heard = [];
  for (let at = 1024; at <= audio.length; at += Math.round(rate * STEP)) heard.push(ear(audio, at));
  return heard;
}

/** Adjusted on the singers and instruments of `treino` (provar_canto.mjs). Times in steps of 10 ms, pitches in semitones. */
export const RULES = {
  clear: 0.6, // how clear a pitch has to be
  quiet: -50, // dB: under this it is silence
  range: 40, // dB under the loudest of late: under this it is echo, or breath
  steady: 10, // steps a pitch has to hold still to be a note
  still: 1, // how much it may move in them
  leap: 0.75, // how far from the note it has to go to be another one
  gap: 3, // steps without a pitch that end a note
  dip: 7, // dB: a fall and a rise of this much is the same note said again
  shortest: 7, // steps: what is shorter is no note
  slide: 8, // steps: a note shorter than this that slides into another one was only the way to it
  step: 0, // steps more that a new note has to hold still when it is less than 1.5 semitones away (vibrato)
  skip: 0.15, // the part of a note, at its start, that does not count for its pitch
};

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};

/** Follows what is heard and calls `write(note)` when a note is sure and `change(note)` when it ends. */
export class NoteFollower {
  constructor(rules = {}, write = () => {}) {
    this.rules = { ...RULES, ...rules };
    this.write = write;
    this.notes = [];
    this.note = null;
    this.recent = [];
    this.silent = 0;
    this.loudest = -120;
  }

  push({ time, midi, clarity, db }) {
    const r = this.rules;
    this.loudest = Math.max(this.loudest - 0.05, db);
    if (clarity < r.clear || db < Math.max(r.quiet, this.loudest - r.range)) {
      if (++this.silent >= r.gap) this.end();
      return;
    }
    if (this.silent >= r.gap) this.recent = [];
    this.silent = 0;
    this.recent.push({ time, midi, db });
    if (this.recent.length > r.steady) this.recent.shift();
    const middle = median(this.recent.map((one) => one.midi));
    const still = this.recent.length === r.steady && this.recent.every((one) => Math.abs(one.midi - middle) <= r.still);

    if (this.note) {
      const note = this.note;
      const away = Math.abs(middle - note.midi);
      this.moved = still && away > r.leap ? (this.moved ?? 0) + 1 : 0;
      if (this.moved > (away < 1.5 ? r.step : 0)) {
        const start = this.recent[0].time - (this.moved - 1) * STEP;
        if (note.sure && start - note.start < r.slide * STEP && away < 2.5) this.notes.pop();
        this.end(start);
        this.begin(middle);
        return;
      }
      if (db > note.top) (note.top = db), (note.low = db);
      if (db < note.low) (note.low = db), (note.lowAt = time);
      if (note.top - note.low >= r.dip && db - note.low >= r.dip) {
        this.end(note.lowAt);
        this.recent = this.recent.filter((one) => one.time >= note.lowAt);
        return;
      }
      if (Math.abs(midi - note.midi) < 1.5) note.pitches.push(midi);
      note.midi = median(note.pitches.slice(Math.floor(note.pitches.length * r.skip)));
      note.until = time;
      this.settle();
    } else if (still) this.begin(middle);
  }

  begin(midi) {
    this.moved = 0;
    const top = Math.max(...this.recent.map((one) => one.db));
    this.note = { start: this.recent[0].time, until: this.recent.at(-1).time, midi, pitches: this.recent.map((one) => one.midi), top, low: top, lowAt: 0, sure: 0 };
    this.settle();
  }

  /** Long enough to be a note: written now. */
  settle() {
    const note = this.note;
    if (note.sure || note.until - note.start < (this.rules.shortest - 1) * STEP) return;
    note.sure = note.until;
    note.first = note.midi;
    this.notes.push(note);
    this.write(note);
  }

  end(at) {
    if (this.note && at) this.note.until = Math.min(this.note.until, at);
    this.note = null;
  }
}

/** The notes of what was heard: { start, until, midi (with cents), first (when written), sure (when written) }. */
export function follow(heard, rules) {
  const follower = new NoteFollower(rules);
  for (const one of heard) follower.push(one);
  return follower.notes;
}

/** How far from the piano's tuning the person sings, in semitones (-0.5 to 0.5). */
export function tuning(notes) {
  let x = 0;
  let y = 0;
  for (const { midi, long } of notes) {
    x += long * Math.cos(2 * Math.PI * midi);
    y += long * Math.sin(2 * Math.PI * midi);
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}
