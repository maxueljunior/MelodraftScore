// Item L26b: Whisper made to choose among phrases of dictated music. A general recognizer writes "sou, sou, lá", because
// nothing tells it that only notes can come; here each next piece of a word is one that such a phrase goes on with
// (grammar.ts). What it would have written with no such rule is kept too: when the two are far apart, the person was not
// dictating (isMusic).
//
// The model's files are put together by tools/leve/voz/montar_modelo.py. Also imported by the Node tools in
// tools/leve/voz/, which measure this very code: only erasable TypeScript here.
import { alike, isNoise, isTalk } from './talk.ts';
import { isNote, understand } from './understand.ts';
import { INSTRUMENTS } from './instruments.ts';
import { Grammar, type States, type VoiceLang } from './grammar.ts';
import { BANDS, HOP, RATE, melOf } from './mel.ts';

/** What is used of onnxruntime-web, which the worker and the tools load each their own way. */
export interface Runtime {
  Tensor: new (type: 'float32' | 'int64', data: Float32Array | BigInt64Array, dims: number[]) => Value;
}
export interface Value {
  readonly data: unknown;
  readonly dims: readonly number[];
}
export interface Session {
  readonly outputNames: readonly string[];
  run(feeds: Record<string, Value>): Promise<Record<string, Value>>;
}

/** pieces.json: how Whisper cuts the words of the grammar. */
export interface Pieces {
  end: number;
  /** The comma and the full stop. */
  breaks: number[];
  /** What Whisper is told before the sound: the language, and that music is being dictated. */
  start: Record<VoiceLang, number[]>;
  hint: Record<VoiceLang, number[]>;
  words: Record<VoiceLang, Record<string, number[][]>>;
}

/** vocabulary.json, next to the model: the pieces that stay in it (Whisper's numbers) and the text of each. */
export interface Vocabulary {
  ids: number[];
  text: string[];
}

export interface Phrase {
  text: string;
  /** The logarithm of its likelihood, whole. */
  score: number;
  /** How many pieces it has, with the end. */
  count: number;
}

export interface Heard {
  /** The phrases of music that fit the sound, the best first; none of talk that was told from music before its end. */
  music: Phrase[];
  /** What Whisper writes with no rule. */
  free: Phrase;
  /** Seconds of sound with a voice. */
  voiced: number;
  /** Milliseconds: the first half of the model, and the second. */
  times: [number, number];
  /** Rows the decoder worked out: what its time goes by. */
  rows: number;
  /** And how many times it was run. */
  steps: number;
  /** As pieces, the phrase heard and the next likeliest ones: drafts for a better model. */
  drafts: number[][];
}

/** What a piece may not look at, before the softmax. */
const FAR = -1e9;

export interface Options {
  /** How many hypotheses go on at each step, at most. */
  beams?: number;
  /** How far behind the first (in the logarithm of the likelihood) one may be and still go on. */
  lead?: number;
  /** Seconds of silence after the sound that are heard as they are. */
  tail?: number;
  /** How many pieces of the rest of the silence one stands for (0: the rest is left out). */
  stride?: number;
  /** One stands for its distance to the nearer edge of the silence divided by this, up to `stride` (0: always `stride`). */
  grade?: number;
  /** How far behind the best whole phrase the first unfinished one may be before the search ends. */
  margin?: number;
  /** Whether to tell Whisper beforehand that music is dictated. */
  hint?: boolean;
  /** The phrases of a lighter model, as pieces, the likeliest first. They are read all at once, and this one searches from them. */
  drafts?: number[][] | Promise<number[][]>;
  /** The names of the instruments in the score (`namesIn`): where one of them sounds much like another word, it is what was meant.
   *  (Left out: not known.) */
  played?: readonly string[];
  /** Asked before each step: whether nobody waits for the answer any more. */
  stop?: () => boolean;
}

/** How many phrases a lighter model gives a better one to choose from. */
const DRAFTS = 10;
/** As likely as this by piece, what was found from the drafts is what was said, and music whatever would be written freely: of 450
 *  recordings (tools/leve/voz) nearly half were, for one note lost. */
const SURE = -0.5;
/** Besides the drafts, what this model would rather go on with: how many ways at once, how far behind the drafts (in the logarithm), and how
 *  far behind the best whole phrase where the drafts have ended. */
const ASIDE = { many: 2, near: 1, over: 2 };

/** Letters a second (their logarithm, and how much it varies), measured on the phrases of `treino` (tools/leve/voz). */
const PACE: Record<VoiceLang, [number, number]> = { pt: [2.6, 0.35], en: [2.5, 0.6] };
const PACE_WEIGHT = 0.075;
/** Whisper leaves out a note said twice ("lá, lá"), which tunes are full of: how much each one said again is helped along, in the
 *  logarithm of the likelihood, and how many of a run count, so that a note repeated for ever gains nothing (tools/leve/voz). */
const AGAIN = 1.5;
const RUN = { helped: 5, counted: 4 };
/** What a phrase may end with that is hardly ever meant, and how much it loses: "si, dó cinco", where every scale ends, sounds like "si
 *  sustenido"; "semicolcheias", like "cinco colcheias" or "semibreve a colcheias"; "em semínima", like "em si mínima". */
const RARE = {
  words: /(?:^| )(?:(?:si|mi) sustenido|(?:fá|dó) bemol|[be] sharp|[cf] flat|(?:cinco|seis|sete) (?:semi)?(?:colcheia|mínima)s|semibreves? (?:(?:a|e|mi) )+colcheias?|em si mínimas?)$/,
  loses: 4,
};
/** The name of an instrument that is in the score gains this much, and one that is not loses this much, as nobody goes where nothing is
 *  ("baixo" and "bass" are said of octaves and clefs too). It loses it from its first piece that is of no other word: there are many names, and
 *  until their end they took the places of the notes in the search (of 618 recordings of notes, one in a hundred was lost for it). */
const PLAYED = { here: 2, elsewhere: 5, others: /^(?:baixo|bass)$/ };
/** A longer run is a slip of the model's, unless what it writes by itself is as like it as this (0 to 1). */
const ALIKE = 0.5;

/** From this step on, what is clearly talk is not worked on any more: in 60 recordings of talk it saves seven rows in ten, and none of 539
 *  dictated phrases is lost (tools/leve/voz). */
const PARTED = 6;

/** A word's pieces, as a tree: `word` where one ends. */
interface Node {
  next: Map<number, Node>;
  word: string | null;
  /** The instruments it may be, where it can be nothing else. */
  names: string[] | null;
}
interface Beam {
  score: number;
  ids: number[];
  /** Where it is in the word; null after a comma. */
  node: Node | null;
  states: States;
  comma: boolean;
  /** The words so far, as the grammar spells them ("5" is "cinco"). */
  words: string;
  /** The last whole word, how many times over it was said, and what `score` has for it (AGAIN). */
  last: string;
  run: number;
  helped: number;
}

/** The logarithm of the sum of the exponentials of one row. */
function whole(row: Float32Array): number {
  let top = -Infinity;
  for (let i = 0; i < row.length; i += 1) if (row[i] > top) top = row[i];
  let sum = 0;
  for (let i = 0; i < row.length; i += 1) {
    const d = row[i] - top;
    if (d > -30) sum += Math.exp(d);
  }
  return top + Math.log(sum);
}

/** What a phrase loses for having too few letters, or too many, for the time spoken. */
function pace(text: string, voiced: number, lang: VoiceLang): number {
  const letters = text.replace(/[^\p{L}\p{N}_]/gu, '').length;
  const [mean, spread] = PACE[lang];
  return -0.5 * ((Math.log(Math.max(letters, 1) / Math.max(voiced, 0.1)) - mean) / spread) ** 2 * PACE_WEIGHT;
}

/** The words of a phrase; of one said over and over, the first few. */
function wordsOf(text: string): { counted: number; longest: number } {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  let run = 0;
  let longest = 0;
  const counted = words.filter((word, i) => {
    run = word === words[i - 1] ? run + 1 : 1;
    longest = Math.max(longest, run);
    return run <= RUN.counted;
  }).length;
  return { counted: Math.max(1, counted), longest };
}

/** A fan is not a voice: how much louder than what never stops under the voice (its quietest tenth) it has to be to count. */
const OVER = 1.5;

/** Seconds of the sound that are louder than a small part of its loudest, and than the noise under it. */
export function voicedSeconds(audio: Float32Array): number {
  const loud: number[] = [];
  let sum = 0;
  for (let i = 0; i < Math.min(200, audio.length); i += 1) sum += audio[i] ** 2;
  for (let i = 0; i < audio.length; i += 1) {
    if (i % HOP === 0) loud.push(Math.sqrt(Math.max(sum, 0) / 400));
    if (i + 200 < audio.length) sum += audio[i + 200] ** 2;
    if (i - 200 >= 0) sum -= audio[i - 200] ** 2;
  }
  const top = loud.reduce((a, b) => Math.max(a, b), 0);
  const under = [...loud].sort((a, b) => a - b)[Math.floor(loud.length / 10)] ?? 0;
  const least = Math.max(0.06 * top, Math.min(OVER * under, 0.5 * top));
  return loud.filter((one) => one > least).length / 100;
}

/** Whisper's byte alphabet: each character of its vocabulary is one byte. */
function byteOf(): Map<string, number> {
  const map = new Map<string, number>();
  let extra = 0;
  for (let byte = 0; byte < 256; byte += 1) {
    const plain = (byte >= 33 && byte <= 126) || (byte >= 161 && byte <= 172) || byte >= 174;
    map.set(String.fromCharCode(plain ? byte : 256 + extra), byte);
    if (!plain) extra += 1;
  }
  return map;
}

export class Whisper {
  private readonly grammars = new Map<VoiceLang, Grammar>();
  private readonly trees = new Map<string, Node>();
  private readonly bytes = byteOf();
  private readonly layers: number;
  private readonly runtime: Runtime;
  private readonly encoder: Session;
  private readonly decoder: Session;
  private readonly heads: number;
  private readonly text: string[];
  private readonly pieces: Pieces;

  constructor(runtime: Runtime, encoder: Session, decoder: Session, heads: number, vocabulary: Vocabulary, pieces: Pieces) {
    this.runtime = runtime;
    this.encoder = encoder;
    this.decoder = decoder;
    this.heads = heads;
    this.text = vocabulary.text;
    // Each piece by its place in this model's table
    const place = new Map(vocabulary.ids.map((id, i) => [id, i]));
    const to = (id: number): number => place.get(id)!;
    const all = (ids: number[]): number[] => ids.map(to);
    this.pieces = {
      end: to(pieces.end),
      breaks: all(pieces.breaks),
      start: { pt: all(pieces.start.pt), en: all(pieces.start.en) },
      hint: { pt: all(pieces.hint.pt), en: all(pieces.hint.en) },
      words: { pt: {}, en: {} },
    };
    // (a way to write a word with a piece that is not in the model is left out: "17" is, "dezessete" is not)
    for (const lang of ['pt', 'en'] as const) for (const [word, cuts] of Object.entries(pieces.words[lang])) this.pieces.words[lang][word] = cuts.filter((ids) => ids.every((id) => place.has(id))).map(all);
    this.layers = encoder.outputNames.length / 2;
  }

  private write(ids: number[]): string {
    const bytes: number[] = [];
    for (const id of ids) for (const c of this.text[id] ?? '') bytes.push(this.bytes.get(c) ?? 32);
    return new TextDecoder().decode(Uint8Array.from(bytes)).trim();
  }

  private grammar(lang: VoiceLang): Grammar {
    let found = this.grammars.get(lang);
    if (!found) this.grammars.set(lang, (found = new Grammar(lang)));
    return found;
  }

  /** The pieces of the words that may come in these states. */
  private tree(lang: VoiceLang, states: States): Node {
    const key = `${lang} ${states}`;
    let root = this.trees.get(key);
    if (!root) {
      root = { next: new Map(), word: null, names: null };
      for (const word of this.grammar(lang).allowed(states)) {
        for (const ids of this.pieces.words[lang][word]) {
          let node = root;
          for (const id of ids) {
            let under = node.next.get(id);
            if (!under) node.next.set(id, (under = { next: new Map(), word: null, names: null }));
            node = under;
          }
          node.word = word;
        }
      }
      const name = (node: Node): string[] | null => {
        const all = [node.word ? (node.word in INSTRUMENTS[lang] ? [node.word] : null) : [], ...[...node.next.values()].map(name)];
        return (node.names = all.some((one) => !one) ? null : all.flatMap((one) => one!));
      };
      name(root);
      this.trees.set(key, root);
    }
    return root;
  }

  /**
   * @param audio one phrase, mono, 16,000 samples a second, at most 30 s
   * @returns null when `stop` said so
   */
  async hear(audio: Float32Array, lang: VoiceLang, options: Options = {}): Promise<Heard | null> {
    const { beams: width = 8, lead = 99, tail = 1, stride = 20, grade = 4, margin = 6, hint = true, drafts: awaited = [], played, stop } = options;
    const { runtime, layers, heads, pieces } = this;
    const { Tensor } = runtime;
    const began = performance.now();
    const voiced = voicedSeconds(audio);
    // Whisper hears 30 s, 50 pieces a second: the phrase and `tail` seconds as they are, and of the silence after it one
    // piece in `stride`, which stands for all of them
    const frames = Math.min(3000, Math.floor((audio.length + Math.max(tail, 0.5) * RATE) / (2 * HOP)) * 2);
    const near = frames / 2;
    const taken: number[] = [];
    const places: number[] = [];
    const weights: number[] = [];
    for (let i = 0; i < near; i += 1) {
      taken.push(i);
      places.push(i);
      weights.push(0);
    }
    for (let from = near, many = 1; stride && from < 1500; from += many) {
      // (few near the phrase and at the very end, where they differ the most)
      const edge = Math.min(from - near, 1500 - from);
      many = Math.min(grade ? Math.max(1, Math.min(stride, Math.floor(edge / grade))) : stride, 1500 - from);
      taken.push(Math.max(near - 5, 0));
      places.push(from + (many >> 1));
      weights.push(Math.log(many));
    }
    const whole64 = (values: number[]): Value => new Tensor('int64', BigInt64Array.from(values, (v) => BigInt(v)), [values.length]);
    const weight = new Tensor('float32', Float32Array.from(weights), [weights.length]);
    const sound = await this.encoder.run({
      input_features: new Tensor('float32', melOf(audio, frames), [1, BANDS, frames]),
      frames: whole64(taken),
      places: whole64(places),
      weights: weight,
    });
    const middle = performance.now();
    // (the messages that say so only arrive while nothing runs)
    const over = async (): Promise<boolean> => {
      if (stop) await new Promise((resolve) => setTimeout(resolve));
      return !!stop?.();
    };
    if (await over()) return null;
    const cross: Record<string, Value> = { weights: weight };
    const names: string[] = [];
    for (let layer = 0; layer < layers; layer += 1) {
      for (const what of ['key', 'value']) {
        cross[`past_key_values.${layer}.encoder.${what}`] = sound[`${layer}.encoder.${what}`];
        names.push(`${layer}.decoder.${what}`);
      }
    }
    const depth = sound['0.encoder.key'].dims[3];

    // What the decoder remembers of every piece tried, one after the other: [1, heads, length, depth], one array for each
    // name. The hypotheses are the branches of a tree: each new piece looks only at the ones of its own branch
    let past = names.map(() => new Float32Array(0));
    let length = 0;
    /** What is known after each run of pieces read: the logarithms of what may come next, their sum, and where its pieces are in what is
     *  remembered. */
    const known = new Map<string, { logs: Float32Array; total: number; branch: number[] }>();
    // The first step reads the hint and the beginning, each piece after the one before. (The hint takes a third of a second each time; read once
    // and kept, it loses five notes in a hundred: what is remembered of it goes by the sound)
    const opening = [...(hint ? pieces.hint[lang] : []), ...pieces.start[lang]];
    /** Reads one more piece of each phrase, all at once. The start of each is known, or is among the ones before it. */
    const read = async (phrases: number[][]): Promise<void> => {
      const before = length ? 0 : opening.length;
      const many = before + phrases.length;
      const all = length + many;
      const branches = new Map<string, number[]>([['', []]]);
      for (const [i, ids] of phrases.entries()) {
        const start = ids.slice(0, -1).join();
        branches.set(ids.join(), [...(known.get(start)?.branch ?? branches.get(start)!), length + before + i]);
      }
      const mask = new Float32Array(many * all).fill(FAR);
      for (let row = 0; row < before; row += 1) mask.fill(0, row * all, row * all + row + 1);
      const rows = phrases.map((ids) => branches.get(ids.join())!);
      rows.forEach((branch, i) => {
        const start = (before + i) * all;
        mask.fill(0, start, start + opening.length);
        for (const at of branch) mask[start + at] = 0;
      });
      // (what the hint is followed by is not asked for, but for its last piece)
      const asked = phrases.length + (before ? 1 : 0);
      const feeds: Record<string, Value> = {
        ...cross,
        input_ids: new Tensor('int64', BigInt64Array.from([...(before ? opening : []), ...phrases.map((ids) => ids.at(-1)!)], (id) => BigInt(id)), [1, many]),
        places: whole64([...(before ? opening.keys() : []), ...phrases.map((ids) => opening.length + ids.length - 1)]),
        mask: new Tensor('float32', mask, [many, all]),
        asked: whole64([-asked]),
      };
      names.forEach((name, i) => (feeds[`past_key_values.${name}`] = new Tensor('float32', past[i], [1, heads, length, depth])));
      const got = await this.decoder.run(feeds);
      const old = length * depth;
      const added = many * depth;
      past = names.map((name, i) => {
        const fresh = got[`new.${name}`].data as Float32Array;
        const joined = new Float32Array(heads * (old + added));
        for (let head = 0; head < heads; head += 1) {
          joined.set(past[i].subarray(head * old, (head + 1) * old), head * (old + added));
          joined.set(fresh.subarray(head * added, (head + 1) * added), head * (old + added) + old);
        }
        return joined;
      });
      length = all;
      worked += phrases.length;
      steps += 1;
      const logits = got.logits.data as Float32Array;
      const size = logits.length / asked;
      [...(before ? [[]] : []), ...phrases].forEach((ids, row) => {
        const logs = logits.subarray(row * size, (row + 1) * size);
        known.set(ids.join(), { logs, total: whole(logs), branch: branches.get(ids.join())! });
      });
    };

    /** What a hypothesis loses for being in the middle of the name of an instrument that is not in the score. */
    const absent = (node: Node | null): number =>
      played && node?.names?.every((name) => !played.includes(name) && !PLAYED.others.test(name)) ? -PLAYED.elsewhere : 0;
    const grammar = this.grammar(lang);
    const longest = 60;
    let worked = 0;
    let steps = 0;
    await read([]);
    const opened = { past, length, known: known.get('')! };
    // (a note said twice in a row is what both models leave out, however sure they are: drafts are of no use there)
    const twice = (text: string): boolean => wordsOf(text).longest > 1;
    const given = await awaited;
    if (await over()) return null;
    const drafts = given.length && !twice(this.write(given[0])) ? given : [];
    // Each beginning that the drafts share is read only once
    const starts = new Map<string, number[]>();
    for (const draft of drafts) for (let i = 1; i <= draft.length; i += 1) starts.set(draft.slice(0, i).join(), draft.slice(0, i));
    if (starts.size) await read([...starts.values()].sort((a, b) => a.length - b.length));
    let done = new Map<string, Phrase & { helped: number; ids: number[] }>();
    let free: Phrase = { text: '', score: 0, count: 0 };
    let freeIds: number[] = [];

    // With drafts, what they have is looked through first, and besides it only what this model would rather go on with; that is enough where it is
    // sure of what comes out. Everywhere else the search is the whole one, so that a draft hardly ever costs a note
    let drafted = drafts.length > 0;
    const plain = (ids: number[]): string => this.write(ids).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const plains = drafts.map(plain);
    for (;;) {
      let beams: Beam[] = [{ score: 0, ids: [], node: null, states: Grammar.START, comma: false, words: '', last: '', run: 0, helped: 0 }];
      let writing = !drafted;
      let talk = false;
      done = new Map();
      free = { text: '', score: 0, count: 0 };
      freeIds = [];
      for (let turn = 0; turn < longest && (writing || beams.length); turn += 1) {
        const grown: (Beam & { from: number[]; piece: number })[] = [];
        for (const beam of beams) {
          const { logs: row, total: sum } = known.get(beam.ids.join())!;
          const total = beam.score - sum;
          for (const [piece, under] of beam.node?.next ?? []) {
            const help = absent(under) - absent(beam.node);
            grown.push({ ...beam, score: total + help + row[piece], helped: beam.helped + help, node: under, comma: false, from: beam.ids, piece });
          }
          const word = beam.node?.word ?? null;
          if (beam.node && !word) continue;
          const after = word ? grammar.after(beam.states, word) : beam.states;
          if (!after) continue;
          const last = word ?? beam.last;
          const words = word ? `${beam.words} ${word}` : beam.words;
          const run = !word ? beam.run : word === beam.last ? beam.run + 1 : 1;
          const named = word && played && word in INSTRUMENTS[lang] ? (played.includes(word) ? PLAYED.here : PLAYED.others.test(word) ? 0 : -PLAYED.elsewhere - absent(beam.node)) : 0;
          const help = named || (word && run > 1 && run <= RUN.helped && isNote(word, lang) ? AGAIN : word && RARE.words.test(words) ? -RARE.loses : 0);
          const helped = beam.helped + help;
          const grow = (piece: number, node: Node | null, states: States, comma: boolean): void => {
            const less = absent(node);
            grown.push({ score: total + help + less + row[piece], ids: beam.ids, node, states, comma, words, last, run, helped: helped + less, from: beam.ids, piece });
          };
          for (const [piece, under] of this.tree(lang, after).next) grow(piece, under, after, false);
          if (word) for (const piece of pieces.breaks) grow(piece, null, after, piece === pieces.breaks[0]);
          if (beam.ids.length && grammar.endsAt(after) && !beam.comma) {
            const text = this.write(beam.ids);
            const score = total + help + row[pieces.end];
            if (score > (done.get(text)?.score ?? -Infinity)) done.set(text, { text: words.trim(), score, count: beam.ids.length + 1, helped, ids: beam.ids });
          }
        }
        grown.sort((a, b) => b.score - a.score);
        grown.length = Math.min(grown.length, width);
        // Most phrases are clear: what is far behind the first never wins, and each hypothesis costs a row of the step
        while (grown.length > 1 && grown[grown.length - 1].score < grown[0].score - lead) grown.pop();
        const best = [...done.values()].reduce((a, one) => Math.max(a, one.score), -Infinity);
        if (turn > 4 + voiced * 9 || (grown.length && done.size && grown[0].score < best - margin)) grown.length = 0;

        if (writing) {
          const { logs: row, total } = known.get(freeIds.join())!;
          let last = 0;
          for (let id = 1; id <= pieces.end; id += 1) if (row[id] > row[last]) last = id;
          free.score += row[last] - total;
          free.count += 1;
          if (last === pieces.end || free.count >= longest) writing = false;
          else freeIds.push(last);
        }
        beams = grown.map(({ from, piece, ...beam }) => ({ ...beam, ids: [...from, piece] }));
        if (!beams.length && !writing) break;
        if (drafted) {
          const theirs = beams.filter(({ ids }) => known.has(ids.join()));
          const ended = [...done.values()].reduce((a, one) => Math.max(a, one.score), -Infinity);
          const top = Math.max(theirs[0]?.score ?? -Infinity, ended - ASIDE.over);
          // (a draft written another way, with other commas, is no other music)
          const same = (text: string): boolean => plains.some((one) => one.length > text.length && one.startsWith(text));
          const aside = beams.filter(({ ids, score }) => !known.has(ids.join()) && score > top - ASIDE.near && !same(plain(ids))).slice(0, ASIDE.many);
          if (aside.length) {
            if (await over()) return null;
            await read(aside.map(({ ids }) => ids));
          }
          beams = [...theirs, ...aside];
          continue;
        }
        const parted = (best: Beam): boolean => isTalk({ ...free, text: this.write(freeIds) }, { text: this.write(best.ids), score: best.score, count: best.ids.length });
        if (writing ? turn >= PARTED && beams.length > 0 && parted(beams[0]) : isNoise({ free })) {
          talk = true;
          break;
        }
        // (the free writing often is one of the hypotheses: the same pieces so far are the same row)
        const next = new Map<string, number[]>();
        for (const ids of [...beams.map((beam) => beam.ids), ...(writing ? [freeIds] : [])]) if (!known.has(ids.join())) next.set(ids.join(), [...ids]);
        if (await over()) return null;
        await read([...next.values()]);
      }
      if (talk) done.clear();
      if (!drafted) break;
      const worth = (one: Phrase): number => one.score / wordsOf(one.text).counted + pace(one.text, voiced, lang);
      const best = [...done.values()].reduce<(Phrase & { helped: number; ids: number[] }) | null>((a, one) => (a && worth(a) >= worth(one) ? a : one), null);
      if (best && best.score - best.helped > best.count * SURE && !twice(best.text)) {
        // (what it would write freely only tells music from talk)
        [free, freeIds] = [{ text: '', score: best.score - best.helped, count: best.count }, best.ids];
        break;
      }
      if (await over()) return null;
      // (all over again: the numbers of a step are rounded by the largest of all its rows, so what was read with the drafts is a little off)
      drafted = false;
      known.clear();
      known.set('', opened.known);
      ({ past, length } = opened);
    }
    free.text = this.write(freeIds);
    // The same music may be written in several ways ("dó, ré" and "dó ré"): their likelihoods add up. Then by word: a phrase
    // cut short is always the likelier one as a whole (and by piece, the commas would make the one that has them win). The pace is
    // of the whole phrase
    const same = new Map<string, (Phrase & { helped: number })[]>();
    for (const one of done.values()) {
      const events = understand(one.text, lang).join(' ');
      same.set(events, [...(same.get(events) ?? []), one]);
    }
    const music = [...same.values()]
      .map((ways) => {
        const first = ways.reduce((a, one) => (one.score > a.score ? one : a));
        const likely = first.score + Math.log(ways.reduce((sum, one) => sum + Math.exp(one.score - first.score), 0));
        const { counted, longest } = wordsOf(first.text);
        const slip = longest > RUN.counted && alike(free.text, first.text) < ALIKE;
        return { first, worth: likely / counted + pace(first.text, voiced, lang) - (slip ? 100 : 0) };
      })
      .sort((a, b) => b.worth - a.worth)
      .slice(0, 10)
      .map(({ first: { text, score, count, helped } }) => ({ text, score: score - helped, count }));
    const others = [...done.values()].sort((a, b) => b.score - a.score).slice(0, DRAFTS);
    const first = done.size ? others.sort((a, b) => Number(b.text === music[0].text) - Number(a.text === music[0].text)) : [];
    return { music, free, voiced, times: [middle - began, performance.now() - middle], rows: worked, steps, drafts: first.map(({ ids }) => ids) };
  }
}
