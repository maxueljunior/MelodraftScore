// The pitch of a line or space (docs/CANETA.md): as the engine's own "Enter note" gives it for a click there, by the clef,
// the key and the accidentals before it in the measure. Nothing here knows clefs nor transpositions: a note already on the
// staff (`Ref`), whose line, spelling and pitch the engine gave, says it all, and the others are counted from it.
//
// `spell` is used here, to hear a note while it is moved, and inside the scripts the engine runs (inkWrite.ts), which take
// its source: it must use nothing from outside its own body.

/** A note the engine placed: its line in half spaces from the top line down, its spelling as shown, and its pitch */
export interface Ref {
  line: number;
  tpc: number;
  pitch: number;
}
/** A note in the same measure: when, where, and what its accidental makes of it (-2 to 2) */
export interface Near {
  tick: number;
  line: number;
  alt: number;
}

export function spell(ref: Ref, key: number, near: Near[], tick: number, line: number, sign: number | null): { pitch: number; tpc: number; alt: number } {
  // Steps from C, and each one's place in the circle of fifths from F
  const STEP = [3, 0, 4, 1, 5, 2, 6];
  const FIFTH = [1, 3, 5, 0, 2, 4, 6];
  const SEMI = [0, 2, 4, 5, 7, 9, 11];
  const at = STEP[(ref.tpc + 1) % 7] + 35;
  const refAlt = Math.floor((ref.tpc + 1) / 7) - 2;
  const to = at + ref.line - line;
  const step = ((to % 7) + 7) % 7;
  let alt = sign;
  if (alt === null) {
    const fifth = FIFTH[step];
    alt = key > 0 && fifth < key ? 1 : key < 0 && fifth >= 7 + key ? -1 : 0;
    let last = -1;
    for (const n of near) {
      if (n.line !== line || n.tick > tick || n.tick < last) continue;
      last = n.tick;
      alt = n.alt;
    }
  }
  const semis = (d: number): number => Math.floor(d / 7) * 12 + SEMI[((d % 7) + 7) % 7];
  return { pitch: ref.pitch + semis(to) + alt - semis(at) - refAlt, tpc: FIFTH[step] + 7 * (alt + 2) - 1, alt };
}

/** What an accidental makes of a note: its semitones, from its spelling */
export const altOf = (tpc: number): number => Math.floor((tpc + 1) / 7) - 2;
