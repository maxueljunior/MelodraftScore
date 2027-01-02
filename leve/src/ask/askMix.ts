// "What do you want to do?" (item L48): the dictionary's answer (askWords.ts) and the small model's (askModel.ts), made
// into one. Neither does anything to the score: they only choose what to show. Measured in tools/leve/busca/.
import type { AskEntry } from './askCatalog';
import type { AskAnswer, AskWords } from './askWords';

/** The model's kinds with their probability, the likeliest first */
export type Guess = [id: string, p: number][];
/** What the model answers for a text that is not about the app */
export const NOTHING = 'nada';

/** From here up the model answers alone */
const SURE = 0.7;
/** The text is not about the app: "nothing" weighs this much, or the best function no more than this */
const OFF = 0.1;
const WEAK = 0.12;
/** Below this, with nothing from the dictionary, what is shown is only the nearest there is */
const GUESS = 0.4;

/** What the models learned and the app no longer has, with the functions that help instead: the guide "Your first score" (item
 *  L72), and "Melodraft keeps no scores online", until it opened and saved in Google Drive and OneDrive (item L84d). It goes when
 *  the models are taught again (tools/leve/busca/LEIA.md). */
export const GONE: Record<string, readonly string[]> = {
  'a-guia': ['file-new', 'online-handbook'],
  'x-nuvem': ['file-save-to-cloud', 'a-nuvem-abrir', 'a-nuvem-como'],
};
/** Whoever names the cloud means the function of there, and the models know only the one of the device (item L84d) */
const CLOUD = /\bdrive\b|onedrive|\bcloud\b|\bnuvem\b|\bnube\b|グーグルドライブ|ドライブ|クラウド|云盘|云端/i;
const THERE: Record<string, string> = { 'file-open': 'a-nuvem-abrir', 'menu-file-open': 'a-nuvem-abrir', 'file-save': 'file-save-to-cloud', 'file-save-as': 'file-save-to-cloud' };
/** The guesses with those functions in the place of what is gone: the one the dictionary found first, the others after it */
function here(said: Guess, byWords: AskAnswer, text: string): Guess {
  const guess = CLOUD.test(text) ? said.map(([id, p]): Guess[number] => [THERE[id] ?? id, p]) : said;
  if (guess === said && !guess.some(([id]) => id in GONE)) return guess;
  const sum = new Map<string, number>();
  const add = (id: string, p: number) => sum.set(id, (sum.get(id) ?? 0) + p);
  for (const [id, p] of guess) {
    const instead = GONE[id] ?? [id];
    const first = instead.find((one) => one === byWords.found[0]?.id) ?? instead[0];
    for (const one of instead) add(one, one === first ? p : p / 4);
  }
  return [...sum].sort((a, b) => b[1] - a[1]);
}

/** Sounds from outside: whoever names a VST, a soundfont or Kontakt asks for what a browser does not open, whatever the rest of
 *  the phrase says ("where can I find a strings soundfont": item L48c) */
const OUTSIDE_SOUNDS = 'x-vst';

export function mix(text: string, words: AskWords, byWords: AskAnswer, said: Guess | null): AskAnswer {
  const outside = words.named(OUTSIDE_SOUNDS, text);
  if (outside) return { kind: 'cannot', found: [outside], model: !!said?.length };
  let answer = byWords;
  if (!said?.length || answer.kind === 'empty' || answer.deleting) return answer;
  const guess = here(said, byWords, text);
  const top = guess[0][0];
  // (one of the functions in the place of what is gone is the answer alone only if the dictionary found it too: "learn music
  // theory" is not a new score)
  const p = GONE[said[0][0]]?.includes(top) && !GONE[said[0][0]].includes(answer.found[0]?.id) ? Math.min(guess[0][1], SURE - 0.01) : guess[0][1];
  let own: string | undefined = answer.found[0]?.id;
  const same = words.exact(text);
  if (same && (answer.kind === 'sure' || answer.kind === 'cannot') && same.id === own) return answer;
  const nothing = guess.find(([id]) => id === NOTHING)?.[1] ?? 0;
  const best = guess.find(([id]) => id !== NOTHING)?.[1] ?? 0;
  // Only a clear match of the dictionary holds an answer the model takes for another subject, and only if the model does not
  // say so first ("cake recipe": a word was like one of the app's)
  if ((top === NOTHING && !same) || (answer.kind !== 'sure' && (nothing >= OFF || best < WEAK))) return { kind: 'none', found: [], model: true };
  // "line" is not "link": what the app does not do is said only when the model sees it too
  if (answer.kind === 'cannot' && !guess.slice(0, 4).some(([id]) => id === own)) {
    answer = { kind: 'none', found: [] };
    own = undefined;
  }
  const entry = words.byId(top);
  if (entry?.cannot && (p >= SURE || (answer.kind === 'cannot' && own === top))) return { kind: 'cannot', found: [entry], model: true };
  if (answer.kind === 'cannot' && p < SURE) return answer;
  // (the three of the cloud are one to the models: said in other words than the dictionary's, all three are shown)
  const three = GONE['x-nuvem'];
  if (said[0][0] === 'x-nuvem' && three.includes(top)) return { kind: 'unsure', found: [top, ...three.filter((id) => id !== top)].map((id) => words.byId(id)).filter((e) => !!e), model: true };
  const list = guess.map(([id]) => words.byId(id)).filter((e): e is AskEntry => !!e && !e.cannot);
  const firm = answer.kind === 'sure' || answer.kind === 'cannot';
  if (entry && ((p >= SURE && (!firm || own === top)) || (firm && own === top))) {
    return { kind: 'sure', found: [entry], others: list.filter((e) => e !== entry).slice(0, 3), model: true };
  }
  const mine = answer.found.filter((e) => !e.cannot);
  const order = firm ? [list[0], mine[0], ...list.slice(1)] : [list[0], mine[0], list[1], mine[1], ...list.slice(2)];
  return { kind: 'unsure', found: [...new Set(order.filter(Boolean))].slice(0, 4), weak: byWords.kind === 'none' && best < GUESS, model: true };
}
