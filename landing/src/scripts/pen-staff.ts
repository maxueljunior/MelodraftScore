// The staff of the "write online" plate (task L69), drawn from the app's own glyphs (assets/plates/glyphs.json): fifteen
// places, four quarters to a bar and a half note at the end, on one line for a computer and on two for a phone. Used by the
// component, for the page as it arrives, and by scripts/plate-pen.ts, to write in it.
import glyphs from '../assets/plates/glyphs.json';

const SP = glyphs.space;
const r = Math.round;
/** "Ode to Joy" (Beethoven, public domain): the pale notes to follow. */
export const TUNE = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60];
export const PLACES = TUNE.length;
export const LOWEST = 60;
export const HIGHEST = 84;

const STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARP = new Set([1, 3, 6, 8, 10]);
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const isSharp = (midi: number) => SHARP.has(midi % 12);
export const letterOf = (midi: number) => LETTERS[STEPS[midi % 12]];
export const nameOf = (midi: number, names: readonly string[] = LETTERS) =>
  `${names[STEPS[midi % 12]]}${isSharp(midi) ? '♯' : ''}${Math.floor(midi / 12) - 1}`;
/** How far under the staff's top line a note's middle is, in the engraving's units. */
const depth = (midi: number) => {
  const step = (Math.floor(midi / 12) - 5) * 7 + STEPS[midi % 12]; // steps above C4
  return (5 - step / 2) * SP;
};

export type StaffKind = 'wide' | 'narrow';
const SHAPE = {
  wide: { width: 84, bars: 4, systems: 1, step: 4.35, first: 2.3 },
  narrow: { width: 43, bars: 2, systems: 2, step: 4.05, first: 2.0 },
} as const;
const HEIGHT = 11.6;
const START = 7.2;
const TOP = 3.5;

/** Where a place is: its x and the top line of its system. */
export function placeAt(kind: StaffKind, i: number) {
  const { width, bars, step, first } = SHAPE[kind];
  const bar = Math.floor(i / 4);
  const x = START + ((width - START) / bars) * (bar % bars) + first + (i % 4) * step;
  return { x: r(x * SP), y: r((TOP + Math.floor(bar / bars) * HEIGHT) * SP) };
}

/** One note, from the left edge of its head and the staff's top line. */
export function noteMarks(midi: number, i: number) {
  const y = depth(midi);
  const head = i === PLACES - 1 ? glyphs.half : glyphs.head;
  let marks = '';
  for (let line = 5; line * SP <= y + 1; line += 1) marks += `<path class="l" stroke-width="13" d="M-30 ${r(line * SP)}h${head.w + 60}"/>`;
  for (let line = -1; line * SP >= y - 1; line -= 1) marks += `<path class="l" stroke-width="13" d="M-30 ${r(line * SP)}h${head.w + 60}"/>`;
  if (isSharp(midi)) marks += `<path transform="translate(${-glyphs.sharp.w - glyphs.sharp.gap} ${r(y + glyphs.sharp.dy)})" d="${glyphs.sharp.d}"/>`;
  marks += `<path transform="translate(0 ${r(y + head.dy)})" d="${head.d}"/>`;
  const up = y > 2 * SP;
  marks += `<path class="l" stroke-width="${r(glyphs.stem)}" d="M${up ? head.w - 5 : 5} ${r(y + (up ? -12 : 12))}v${r(up ? -3.4 * SP : 3.4 * SP)}"/>`;
  return marks;
}

/** The staff as the page arrives: clef, time signature, barlines, and the tune in pale notes. */
export function staffSvg(kind: StaffKind) {
  const { width, bars, systems } = SHAPE[kind];
  let still = '';
  for (let s = 0; s < systems; s += 1) {
    const top = (TOP + s * HEIGHT) * SP;
    for (let line = 0; line < 5; line += 1) still += `<path class="l" stroke-width="${r(glyphs.lines)}" d="M0 ${r(top + line * SP)}H${r(width * SP)}"/>`;
    still += `<path transform="translate(${r(0.7 * SP)} ${r(top + glyphs.clef.dy)})" d="${glyphs.clef.d}"/>`;
    if (!s) for (const digit of glyphs.time) still += `<path transform="translate(${r(4.6 * SP)} ${r(top + digit.dy)})" d="${digit.d}"/>`;
    for (let b = 1; b <= bars; b += 1) {
      const x = (START + ((width - START) / bars) * b) * SP;
      const end = b === bars && s === systems - 1;
      still += `<path class="l" stroke-width="${end ? 41 : r(glyphs.bar)}" d="M${r(x - (end ? 20 : 7))} ${r(top)}v${r(4 * SP)}"/>`;
      if (end) still += `<path class="l" stroke-width="${r(glyphs.bar)}" d="M${r(x - 85)} ${r(top)}v${r(4 * SP)}"/>`;
    }
  }
  const places = TUNE.map((midi, i) => {
    const { x, y } = placeAt(kind, i);
    return `<g class="place${i ? '' : ' is-next'}" data-place="${i}" transform="translate(${x} ${y})">${noteMarks(midi, i)}</g>`;
  }).join('');
  const first = placeAt(kind, 0);
  const cursor = `<rect class="pen__cursor" data-cursor x="${first.x - 45}" y="${r(first.y - 0.9 * SP)}" width="${glyphs.head.w + 90}" height="${r(5.8 * SP)}"/>`;
  return `<svg class="score score--${kind}" data-score="${kind}" aria-hidden="true" focusable="false" viewBox="0 0 ${r(width * SP)} ${r(systems * HEIGHT * SP)}">${cursor}<g>${still}</g>${places}</svg>`;
}
