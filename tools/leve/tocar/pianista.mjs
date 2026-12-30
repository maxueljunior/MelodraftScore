// A simulated pianist (item L71): plays a score as a person does along with a metronome. What people do, and the numbers
// put for it at three levels: keys early or late (a spread for each hand's moment and a smaller one for each finger), a
// hand that goes ahead or drags for a while and comes back to the click, chords whose keys do not go down together, notes
// let go early (detached) or a little late (legato), the left hand a little ahead of the right, and a wrong length here
// and there. Nothing here is known to the reader (leve/src/live/liveRhythm.ts).
export const NIVEIS = {
  // (milliseconds; `held` is how much of a note's time the key is down, and `spread` how much that changes)
  bem: { time: 12, finger: 5, sway: 10, roll: 6, hands: 4, held: 0.9, spread: 0.07, legato: 0.35, over: 25, bias: 6 },
  medio: { time: 22, finger: 9, sway: 20, roll: 12, hands: 8, held: 0.84, spread: 0.1, legato: 0.3, over: 40, bias: 15 },
  mal: { time: 34, finger: 14, sway: 32, roll: 20, hands: 14, held: 0.76, spread: 0.14, legato: 0.25, over: 60, bias: 25 },
};

export function random(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return next;
}

/** The keys a pianist presses for `notes` at `bpm` quarters a minute: { pitch, staff, on, off } in milliseconds */
export function play({ notes }, bpm, level, seed) {
  const p = NIVEIS[level];
  const rnd = random(seed);
  const ms = 60000 / bpm / 480;
  // (one plays everything a little early or a little late, all the way)
  const bias = rnd.normal() * p.bias;
  let sway = 0;
  let last = 0;
  const keys = [];
  const moments = new Map();
  for (const note of notes) {
    const id = `${note.at} ${note.staff}`;
    if (!moments.has(id)) moments.set(id, { notes: [], at: note.at, staff: note.staff });
    moments.get(id).notes.push(note);
  }
  const starts = [0, 1].map((staff) => [...new Set(notes.filter((n) => n.staff === staff).map((n) => n.at))].sort((a, b) => a - b));
  for (const m of [...moments.values()].sort((a, b) => a.at - b.at || a.staff - b.staff)) {
    // The sway is pulled back to the click: about half of it is left after two beats
    const beats = (m.at - last) / 480;
    if (beats) {
      const keep = 0.7 ** beats;
      sway = sway * keep + rnd.normal() * p.sway * Math.sqrt(1 - keep * keep);
    }
    last = m.at;
    const on = m.at * ms + bias + sway + rnd.normal() * p.time * 0.8 + (m.staff ? -p.hands : 0) * rnd();
    const after = starts[m.staff].find((t) => t > m.at);
    const legato = rnd() < p.legato;
    // (a chord rolled a little, from the bottom)
    const roll = m.notes.length > 1 ? Math.abs(rnd.normal()) * p.roll : 0;
    m.notes.sort((a, b) => a.pitch - b.pitch).forEach((note, i) => {
      const down = on + roll * i + rnd.normal() * p.finger;
      const length = note.ticks * ms;
      let held = length * Math.min(1.02, Math.max(0.45, p.held + rnd.normal() * p.spread));
      // (a long note is let go by the clock, not by its part: at most some 200 ms before)
      held = Math.max(held, length - 220 * (1 + (1 - p.held)));
      if (legato && after === note.at + note.ticks) held = length + Math.abs(rnd.normal()) * p.over;
      keys.push({ pitch: note.pitch, staff: note.staff, on: down, off: down + Math.max(45, held) });
    });
  }
  // The same key can't go down again before it is up
  keys.sort((a, b) => a.on - b.on);
  const by = new Map();
  for (const key of keys) {
    const before = by.get(key.pitch);
    if (before && before.off > key.on - 20) before.off = Math.max(before.on + 30, key.on - 20 - rnd() * 25);
    by.set(key.pitch, key);
  }
  return keys;
}
