// File > Convert file… (item L75 of docs/LEVE.md): the score of a finished track, a band with drums, comes out so full of
// notes that nobody can read it, with most of them wrong. What tells it from the MIDI the service gives, for the app to say
// so. Plain logic, driven by tests/unit/leveConvertCrowded.test.ts.

/** Notes a second, without the drums, and drum notes a second, from which the score is told as too full. Measured on 367
 *  recordings with their truth (docs/LEVE-REGISTRO.md, L75): 21 are told, none of them good; the fullest good one with drums
 *  has 12.4. Both are needed: an orchestra, or a piano played fast, has as many notes and may be right. */
export const CROWDED = { notes: 14, drums: 2 } as const;

const DRUMS = 9;

/** The notes a second of a MIDI file, from its first note to the end of the last one: the ones of the drums apart. */
export function notesPerSecond(file: ArrayBuffer): { notes: number; drums: number } {
  const bytes = new Uint8Array(file);
  const view = new DataView(file);
  const none = { notes: 0, drums: 0 };
  if (bytes.length < 14 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'MThd') return none;
  const quarter = view.getUint16(12);
  // (over 0x7fff it counts frames of film, which no converter here writes)
  if (!quarter || quarter > 0x7fff) return none;
  let notes = 0;
  let drums = 0;
  let first = Infinity;
  let last = 0;
  const tempos: [tick: number, micros: number][] = [];
  for (let p = 8 + view.getUint32(4); p + 8 <= bytes.length; ) {
    const end = Math.min(bytes.length, p + 8 + view.getUint32(p + 4));
    let i = p + 8;
    p = end;
    let tick = 0;
    let running = 0;
    const number = () => {
      let value = 0;
      while (i < end) {
        const byte = bytes[i++];
        value = value * 128 + (byte & 127);
        if (byte < 128) break;
      }
      return value;
    };
    while (i < end) {
      tick += number();
      const status = bytes[i] >= 128 ? bytes[i++] : running;
      if (status >= 0xf0) {
        const kind = status === 0xff ? bytes[i++] : -1;
        const size = number();
        if (kind === 0x51 && size === 3) tempos.push([tick, bytes[i] * 65536 + bytes[i + 1] * 256 + bytes[i + 2]]);
        i += size;
        continue;
      }
      // (a file that is not a MIDI after all)
      if (status < 128) break;
      running = status;
      const type = status >> 4;
      if (type === 9 && bytes[i + 1] > 0) {
        if ((status & 15) === DRUMS) drums += 1;
        else notes += 1;
        first = Math.min(first, tick);
      }
      if (type === 8 || type === 9) last = Math.max(last, tick);
      i += type === 0xc || type === 0xd ? 1 : 2;
    }
  }
  if (!(last > first)) return none;
  tempos.sort((a, b) => a[0] - b[0]);
  let micros = 0;
  let from = first;
  let speed = 500_000;
  for (const [tick, next] of tempos) {
    if (tick >= last) break;
    if (tick > from) {
      micros += (tick - from) * speed;
      from = tick;
    }
    speed = next;
  }
  const seconds = (micros + (last - from) * speed) / quarter / 1e6;
  // (a handful of notes says nothing)
  return seconds < 1 ? none : { notes: notes / seconds, drums: drums / seconds };
}

export const tooFull = (file: ArrayBuffer): boolean => {
  const { notes, drums } = notesPerSecond(file);
  return notes >= CROWDED.notes && drums >= CROWDED.drums;
};
