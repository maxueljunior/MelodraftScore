// Item L26b: whether a phrase was dictated music or talk near the microphone. The grammar always finds some music in what it hears; so what
// Whisper writes by itself, in the same pass, is compared with it: for dictated music the two are alike.
//
// Also imported by the Node tools: only erasable TypeScript here.
import type { Heard } from './whisper.ts';

/** How alike the two must be (0 to 1), and how much less likely the music may be than the free writing, by piece. */
const ALIKE = 0.3;
const LESS = 1.5;

const NUMBERS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/\d+/g, (number) => NUMBERS[Number(number)] ?? number)
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');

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

export function isMusic({ music, free }: Heard, least = ALIKE, less = LESS): boolean {
  const [best] = music;
  if (!best) return false;
  return alike(free.text, best.text) >= least && free.score / Math.max(free.count, 1) - best.score / best.count <= less;
}
