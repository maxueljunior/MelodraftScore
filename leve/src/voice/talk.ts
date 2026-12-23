// Item L26b: whether a phrase was dictated music or talk near the microphone. The grammar always finds some music in what it hears; so what
// Whisper writes by itself, in the same pass, is compared with it: for dictated music the two are alike.
//
// Also imported by the Node tools: only erasable TypeScript here.
import type { Heard, Phrase } from './whisper.ts';

/** How alike the two must be (0 to 1), and how much less likely the music may be than the free writing, by piece. */
const ALIKE = 0.35;
const LESS = 1.5;
/** The same of what sounds farther than the one who dictates (phrases.ts). */
const FAR = { alike: 0.5, less: 1.2 };
/** In noise alone Whisper writes "E aí" or "Tchau", and hardly believes it: this likely, by piece (in the logarithm), or less. */
const NOISE = -1.4;

const NUMBERS = [
  ['zero', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'],
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
];
/** Whisper by itself writes "F#", "4/8 notes" and "16th" for what the music says in words: both go to the short way. */
const SHORT = new Map([
  ...NUMBERS.flatMap((words) => words.map((word, number): [string, string] => [word, String(number)])),
  ...['sharp', 'sharps', 'sustenido', 'sustenidos'].map((word): [string, string] => [word, '#']),
  ...['half', 'halves'].map((word): [string, string] => [word, '12']),
  ...['quarter', 'quarters'].map((word): [string, string] => [word, '14']),
  ...['eighth', 'eighths', '8th', '8ths'].map((word): [string, string] => [word, '8']),
  ...['sixteenth', 'sixteenths', '16th', '16ths'].map((word): [string, string] => [word, '16']),
]);
const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[a-z0-9]+/g, (word) => SHORT.get(word) ?? word)
    .replace(/[^a-z0-9#]/g, '');

/** How many letters of `a` and `b` go together: the longest piece they share, and the same on each side of it. */
function shared(a: string, b: string): number {
  if (!a || !b) return 0;
  let best = 0;
  let endA = 0;
  let endB = 0;
  let row = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    const next = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] !== b[j - 1]) continue;
      next[j] = row[j - 1] + 1;
      if (next[j] > best) [best, endA, endB] = [next[j], i, j];
    }
    row = next;
  }
  if (!best) return 0;
  return best + shared(a.slice(0, endA - best), b.slice(0, endB - best)) + shared(a.slice(endA), b.slice(endB));
}

/** How alike two writings are, from 0 to 1, by their letters alone. */
export function alike(a: string, b: string): number {
  const [x, y] = [plain(a), plain(b)];
  return x.length + y.length ? (2 * shared(x, y)) / (x.length + y.length) : 1;
}

/** Whether nobody spoke. */
export const isNoise = ({ free }: Pick<Heard, 'free'>): boolean => free.score < free.count * NOISE;

/** How much likelier than the music the free writing is, by piece. */
const likelier = (free: Phrase, music: Phrase): number => free.score / Math.max(free.count, 1) - music.score / Math.max(music.count, 1);

/** Whether talk is told from music before its end: both signs of it at once. */
export const isTalk = (free: Phrase, music: Phrase): boolean => likelier(free, music) > LESS && alike(free.text, music.text) < ALIKE;

export function isMusic({ music, free }: Pick<Heard, 'music' | 'free'>, far = false): boolean {
  const [best] = music;
  if (!best || isNoise({ free })) return false;
  return alike(free.text, best.text) >= (far ? FAR.alike : ALIKE) && likelier(free, best) <= (far ? FAR.less : LESS);
}
