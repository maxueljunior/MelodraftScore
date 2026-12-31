// "What do you want to do?" (item L48): the dictionary. It compares the person's words with the phrases of each function
// (askData.ts), forgiving typing mistakes, on this device and at once: the search works with it alone, before the small
// model is here, without it, or offline. Plain logic, so tests/unit drives it.
import type { AskEntry, AskItem } from './askCatalog';
import { fold } from './askFold';

export type AskKind = 'empty' | 'sure' | 'unsure' | 'cannot' | 'none';
export interface AskAnswer {
  kind: AskKind;
  found: AskEntry[];
  /** Beside a sure answer: "Not this?" */
  others?: AskEntry[];
  /** The person asked to delete something: Delete comes with what they named */
  deleting?: boolean;
  /** Only a guess: the dictionary knows none of it, and the model is far from sure */
  weak?: boolean;
  /** The model took part */
  model?: boolean;
}

/** From here up a match answers alone; from MAYBE up it is offered; LEAD is what it needs over the next one. */
const SURE = 0.74;
const MAYBE = 0.52;
const LEAD = 0.07;

/** What a language's words need: each one's own, so no language changes the answers of another */
export interface WordRules {
  /** Words that do not say what the person wants */
  empty: Set<string>;
  /** They say with what or for whom, not what: little weight where the function does not know them */
  around: Set<string>;
  deletes: RegExp;
  /** The part of a word that its other forms have too */
  stem(word: string): string;
  /** For a language written without spaces (askCut.ts) */
  cut?(text: string): string[];
}
const set = (text: string) => new Set(text.split(' '));
const EMPTY = set(
  'a o as os um uma uns umas de do da dos das em no na nos nas num numa e ou que qual quais com para pra pro por pelo pela ' +
    'ao aos se eu me meu minha meus minhas seu sua voce quero queria preciso gostaria como faco fazer faz posso consigo tem ter ha onde fica cade ' +
    'colocar coloco botar boto bota adicionar adiciono inserir escrever escrevo usar uso cima isso esse essa este esta aqui ' +
    'the an of in on at to for and or with my your i me how do does can could is are be it its this that there where want need would like ' +
    'please add put insert write make use what which ' +
    // (how people ask in a forum: item L48c)
    'alguem sabe possivel jeito forma maneira problema duvida consegue any anyone know possible way proper problem trouble issue',
);
const AROUND = set(
  'nota notas note notes partitura score musica music piano violao guitarra guitar violino violin flauta flute teclado keyboard ' +
    'aluno alunos aluna student students crianca criancas kids mao hand direita esquerda right left jeito',
);
const DELETES = /^(apag|tir[aeo]|remov|delet|exclu|limp|eras|clear)/;

const stem = (word: string): string =>
  word.length < 4
    ? word
    : word
        .replace(/(z?inh[oa]s?)$/, 'o')
        .replace(/(coes|cao)$/, 'ca')
        .replace(/(oes|ao)$/, 'a')
        .replace(/ns$/, 'm')
        .replace(/([^s])s$/, '$1')
        .replace(/(ando|endo|indo|ings?)$/, '')
        .replace(/[aeio]r?$/, '') || word;
/** Portuguese and English, which the app keeps together */
const RULES: WordRules = { empty: EMPTY, around: AROUND, deletes: DELETES, stem };
/** Words written with the Chinese characters: one other character is another word, not a mistake ("高音", "低音") */
const SIGNS = /[\u3400-\u9fff]/;

/** The edits between two words, neighbours swapped counting as one (Damerau); past `most` it stops */
function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j += 1) {
      let v = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
      next.push(v);
      least = Math.min(least, v);
    }
    if (least > most) return most + 1;
    before = row;
    row = next;
  }
  return row[b.length];
}
const consonants = (word: string): string => word.replace(/[aeiou]/g, '');

interface Known {
  entry: AskEntry;
  phrases: { text: string; words: string[] }[];
  words: Set<string>;
  /** The words its phrases keep coming back to ("finger", in Fingering) */
  core: Set<string>;
}

export class AskWords {
  private readonly known: Known[];
  private readonly weights: Map<string, number>;
  private readonly vocabulary: string[];
  private readonly alikes = new Map<string, number>();
  private readonly rules: WordRules;

  constructor(catalog: AskEntry[], rules = RULES) {
    this.rules = rules;
    const { stem, around } = rules;
    this.known = catalog.map((entry) => {
      const phrases = entry.phrases.map((text) => ({ text: fold(text), words: this.useful(text) }));
      const times = new Map<string, number>();
      for (const phrase of phrases) for (const word of new Set(phrase.words.filter((w) => !around.has(w)).map(stem))) times.set(word, (times.get(word) ?? 0) + 1);
      return { entry, phrases, words: new Set(phrases.flatMap((p) => p.words)), core: new Set([...times].filter(([, n]) => n >= 4).map(([word]) => word)) };
    });
    const count = new Map<string, number>();
    for (const k of this.known) for (const word of new Set([...k.words].map(stem))) count.set(word, (count.get(word) ?? 0) + 1);
    for (const k of this.known) for (const word of k.core) if (count.get(word)! > 2) k.core.delete(word);
    const top = Math.log(1 + this.known.length);
    this.weights = new Map([...count].map(([word, n]) => [word, Math.max(0.25, Math.log(1 + this.known.length / n) / top)]));
    this.vocabulary = [...new Set(this.known.flatMap((k) => [...k.words]))];
  }

  private weight(word: string): number | null {
    return this.weights.get(this.rules.stem(word)) ?? null;
  }

  private parts(text: string): string[] {
    return this.rules.cut?.(text) ?? fold(text).split(' ').filter(Boolean);
  }

  /** The words that say something; all of them when none does */
  private useful(text: string): string[] {
    const all = this.parts(text);
    const some = all.filter((word) => !this.rules.empty.has(word));
    return some.length ? some : all;
  }

  /** How alike the person's word and the dictionary's are, 0 to 1; `last`: it may still be being typed */
  private alike(said: string, known: string, last: boolean): number {
    if (said === known) return 1;
    const key = `${said}|${known}${last ? '|' : ''}`;
    let v = this.alikes.get(key);
    if (v !== undefined) return v;
    v = 0;
    if (SIGNS.test(said)) v = last && said.length >= 2 && known.startsWith(said) ? 0.8 : 0;
    else if (!/^\d/.test(said) && !/^\d/.test(known)) {
      if (this.rules.stem(said) === this.rules.stem(known) && this.rules.stem(said).length > 2) v = 0.96;
      else {
        const shorter = Math.min(said.length, known.length);
        const most = shorter >= 8 ? 2 : shorter >= 4 ? 1 : 0;
        const d = most ? distance(said, known, most) : 9;
        if (d <= most) v = d === 1 ? 0.88 : 0.76;
        else if (last && said.length >= 3 && known.startsWith(said)) v = 0.8;
        // Written without its vowels, as in a message: "numrs"
        else if (said.length >= 3 && said.length < known.length && said[0] === known[0] && consonants(said).length >= 3 && consonants(said) === consonants(known)) v = 0.8;
        if (v && said[0] !== known[0]) v -= 0.12;
      }
    }
    if (this.alikes.size > 200_000) this.alikes.clear();
    this.alikes.set(key, v);
    return v;
  }

  search(text: string): AskAnswer {
    const { stem, around } = this.rules;
    const whole = fold(text);
    const said = this.useful(text);
    if (!whole) return { kind: text.trim() ? 'none' : 'empty', found: [] };
    const last = said.length - 1;
    // What each word weighs: as the dictionary's most like it; one nothing is like weighs a lot
    const weights = said.map((word, i) => {
      if (around.has(word)) return 0.2;
      const own = this.weight(word);
      if (own !== null) return own;
      let best = 0;
      let w = 1.3;
      for (const other of this.vocabulary) {
        const s = this.alike(word, other, i === last);
        if (s > best) {
          best = s;
          w = this.weight(other)!;
        }
      }
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    const scored = this.known
      .map((k) => {
        let covered = 0;
        said.forEach((word, i) => {
          let m = 0;
          for (const other of k.words) m = Math.max(m, this.alike(word, other, i === last));
          covered += weights[i] * m;
        });
        covered /= total;
        // Less than half of what was said is known: an answer would be a guess, unless the function's own word is there
        const core = [...k.core].some((c) => said.some((word) => stem(word) === c || this.alike(word, c, false) >= 0.88));
        let score = core ? SURE : 0;
        if (core || covered >= 0.42) {
          for (const phrase of k.phrases) {
            if (phrase.text === whole || (phrase.words.join(' ') === said.join(' ') && phrase.text === phrase.words.join(' '))) {
              // (the very words win over the same useful ones: "save as" is not "save")
              score = k.phrases.some((p) => p.text === whole) ? 1.1 : 1.05;
              break;
            }
            let c = 0;
            let s = 0;
            for (const other of phrase.words) {
              const w = this.weight(other)!;
              s += w;
              let m = 0;
              said.forEach((word, i) => (m = Math.max(m, this.alike(word, other, i === last))));
              c += w * m;
            }
            score = Math.max(score, (c / s) ** 0.45 * covered ** 0.55);
          }
        }
        return { k, entry: k.entry, score };
      })
      .filter((x) => x.score > 0.3)
      .sort((a, b) => b.score - a.score);
    const [one, two] = scored;
    const near = scored.filter((x) => !x.entry.cannot);
    if (!one || one.score < MAYBE) return { kind: 'none', found: [] };
    const deletes = (word: string) => this.rules.deletes.test(word);
    // "Delete the finger numbers": it names Fingering, but asks to delete. Both are shown.
    if (said.some(deletes) && said.length > 1 && one.score <= 1 && !one.entry.cannot && !one.k.phrases.some((p) => p.words.some(deletes))) {
      const del = this.known.find((k) => k.entry.id === 'action://notation/delete')?.entry;
      const found = near.map((x) => x.entry).filter((entry) => entry !== del).slice(0, 2);
      return { kind: 'unsure', found: del ? [del, ...found] : found, deleting: true };
    }
    // One word that three functions or more go by ("measure"): the choice is the person's
    const several = said.length === 1 && one.score <= 1 && this.known.filter((k) => !k.entry.cannot && [...k.words].some((word) => stem(word) === stem(said[0]))).length >= 3;
    if (!several && one.score >= SURE && (one.score - (two?.score ?? 0) >= LEAD || one.score > 1)) {
      const others = near
        .filter((x) => x.entry !== one.entry && x.score >= MAYBE && said.some((word) => !around.has(word) && [...x.k.words].some((other) => this.alike(word, other, false) >= 0.95)))
        .slice(0, 2)
        .map((x) => x.entry);
      return { kind: one.entry.cannot ? 'cannot' : 'sure', found: [one.entry], others };
    }
    const found = near.filter((x) => x.score >= Math.max(MAYBE, one.score * 0.72)).slice(0, 4).map((x) => x.entry);
    return found.length ? { kind: 'unsure', found } : { kind: 'none', found: [] };
  }

  /** The function, or what the app does not do, that goes by exactly what was said */
  exact(text: string): AskEntry | undefined {
    const whole = fold(text);
    return this.known.find((k) => (!k.entry.cannot && [k.entry.name.pt, k.entry.name.en, k.entry.name.own ?? ''].some((name) => fold(name) === whole)) || k.phrases.some((p) => p.text === whole))?.entry;
  }

  /** The function, when one of the words said is by itself one of its phrases */
  named(id: string, text: string): AskEntry | undefined {
    const { stem } = this.rules;
    const said = new Set(this.parts(text).map(stem));
    return this.known.find((k) => k.entry.id === id && k.phrases.some((p) => !p.text.includes(' ') && said.has(stem(p.text))))?.entry;
  }

  byId(id: string): AskEntry | undefined {
    return this.known.find((k) => k.entry.id === id)?.entry;
  }

  /** The item of a function the person named: every word of its name was said, and the longest name wins. */
  itemSaid(entry: AskEntry, text: string): AskItem | undefined {
    const { stem } = this.rules;
    const said = new Set(this.parts(text).map(stem));
    const size = (item: AskItem) =>
      Math.max(
        ...(item.name.own ? [item.name.own] : [item.name.pt, item.name.en]).map((name) => {
          const words = this.useful(name.replace(/[(（].*[)）]/, ''));
          return words.every((word) => said.has(stem(word))) ? words.length : 0;
        }),
      );
    const [one, two] = (entry.items ?? [])
      .map((item) => [item, size(item)] as const)
      .filter(([, n]) => n)
      .sort((a, b) => b[1] - a[1]);
    // (two as long: which one was not said)
    return one && (!two || two[1] < one[1]) ? one[0] : undefined;
  }
}
