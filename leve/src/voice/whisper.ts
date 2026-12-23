// Item L26b: Whisper made to choose among phrases of dictated music. A general recognizer writes "sou, sou, lá", because
// nothing tells it that only notes can come; here each next piece of a word is one that such a phrase goes on with
// (grammar.ts). What it would have written with no such rule is kept too: when the two are far apart, the person was not
// dictating (isMusic).
//
// The model's files are put together by tools/leve/voz/montar_modelo.py. Also imported by the Node tools in
// tools/leve/voz/, which measure this very code: only erasable TypeScript here.
import { alike, isNoise, isTalk } from './talk.ts';
import { isNote, understand } from './understand.ts';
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
  /** Asked before each step: whether nobody waits for the answer any more. */
  stop?: () => boolean;
}

/** Letters a second (their logarithm, and how much it varies), measured on the phrases of `treino` (tools/leve/voz). */
const PACE: Record<VoiceLang, [number, number]> = { pt: [2.6, 0.35], en: [2.5, 0.6] };
const PACE_WEIGHT = 0.075;
/** Whisper leaves out a note said twice ("lá, lá"), which tunes are full of: how much each one said again is helped along, in the
 *  logarithm of the likelihood, and how many of a run count, so that a note repeated for ever gains nothing (tools/leve/voz). */
const AGAIN = 1.5;
const RUN = { helped: 5, counted: 4 };
/** "Si, dó cinco", where every scale ends, sounds like "si sustenido", which is hardly ever written: how much it loses. */
const RARE = { words: /^(?:(?:si|mi) sustenido|(?:fá|dó) bemol|[be] sharp|[cf] flat)$/, loses: 4 };
/** A longer run is a slip of the model's, unless what it writes by itself is as like it as this (0 to 1). */
const ALIKE = 0.5;

/** From this step on, what is clearly talk is not worked on any more: in 60 recordings of talk it saves seven rows in ten, and none of 539
 *  dictated phrases is lost (tools/leve/voz). */
const PARTED = 6;

/** A word's pieces, as a tree: `word` where one ends. */
interface Node {
  next: Map<number, Node>;
  word: string | null;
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
    for (const lang of ['pt', 'en'] as const) for (const [word, cuts] of Object.entries(pieces.words[lang])) this.pieces.words[lang][word] = cuts.map(all);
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
      root = { next: new Map(), word: null };
      for (const word of this.grammar(lang).allowed(states)) {
        for (const ids of this.pieces.words[lang][word]) {
          let node = root;
          for (const id of ids) {
            let under = node.next.get(id);
            if (!under) node.next.set(id, (under = { next: new Map(), word: null }));
            node = under;
          }
          node.word = word;
        }
      }
      this.trees.set(key, root);
    }
    return root;
  }

  /**
   * @param audio one phrase, mono, 16,000 samples a second, at most 30 s
   * @returns null when `stop` said so
   */
  async hear(audio: Float32Array, lang: VoiceLang, options: Options = {}): Promise<Heard | null> {
    const { beams: width = 8, lead = 99, tail = 1, stride = 20, grade = 4, margin = 6, hint = true, stop } = options;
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
    const step = async (ids: number[], places: number[], mask: Float32Array, asked: number): Promise<Float32Array[]> => {
      const many = ids.length;
      const all = length + many;
      const feeds: Record<string, Value> = {
        ...cross,
        input_ids: new Tensor('int64', BigInt64Array.from(ids, (id) => BigInt(id)), [1, many]),
        places: whole64(places),
        mask: new Tensor('float32', mask, [many, all]),
        asked: whole64([-asked]),
      };
      names.forEach((name, i) => (feeds[`past_key_values.${name}`] = new Tensor('float32', past[i], [1, heads, length, depth])));
      const got = await this.decoder.run(feeds);
      const before = length * depth;
      const added = many * depth;
      past = names.map((name, i) => {
        const fresh = got[`new.${name}`].data as Float32Array;
        const joined = new Float32Array(heads * (before + added));
        for (let head = 0; head < heads; head += 1) {
          joined.set(past[i].subarray(head * before, (head + 1) * before), head * (before + added));
          joined.set(fresh.subarray(head * added, (head + 1) * added), head * (before + added) + before);
        }
        return joined;
      });
      length = all;
      const logits = got.logits.data as Float32Array;
      const size = logits.length / asked;
      return Array.from({ length: asked }, (_, row) => logits.subarray(row * size, (row + 1) * size));
    };

    // The first step: the hint and the beginning, each piece after the one before. (The hint takes a third of a second each time; read once
    // and kept, it loses five notes in a hundred: what is remembered of it goes by the sound)
    const opening = [...(hint ? pieces.hint[lang] : []), ...pieces.start[lang]];
    const back = new Float32Array(opening.length ** 2);
    for (let row = 0; row < opening.length; row += 1) back.fill(FAR, row * opening.length + row + 1, (row + 1) * opening.length);
    let logs = await step(opening, [...opening.keys()], back, 1);
    /** The branch of each row: where its pieces are in what is remembered. */
    let branches: number[][] = [[]];
    let totals = logs.map(whole);

    const grammar = this.grammar(lang);
    const longest = 60;
    let beams: Beam[] = [{ score: 0, ids: [], node: null, states: Grammar.START, comma: false, words: '', last: '', run: 0, helped: 0 }];
    const done = new Map<string, Phrase & { helped: number }>();
    const free: Phrase = { text: '', score: 0, count: 0 };
    const freeIds: number[] = [];
    let writing = true;
    let worked = 0;
    // The free writing goes on in the row after the hypotheses' (in the first step, all read the same row)
    let freeRow = 0;
    let rowOf = beams.map(() => 0);

    for (let turn = 0; turn < longest && (writing || beams.length); turn += 1) {
      const grown: (Beam & { row: number; piece: number })[] = [];
      beams.forEach((beam, b) => {
        const row = logs[rowOf[b]];
        const total = beam.score - totals[rowOf[b]];
        if (beam.node) for (const [piece, under] of beam.node.next) grown.push({ ...beam, score: total + row[piece], node: under, comma: false, row: rowOf[b], piece });
        const word = beam.node?.word ?? null;
        if (beam.node && !word) return;
        const after = word ? grammar.after(beam.states, word) : beam.states;
        if (!after) return;
        const last = word ?? beam.last;
        const words = word ? `${beam.words} ${word}` : beam.words;
        const run = !word ? beam.run : word === beam.last ? beam.run + 1 : 1;
        const help = word && run > 1 && run <= RUN.helped && isNote(word, lang) ? AGAIN : word && RARE.words.test(`${beam.last} ${word}`) ? -RARE.loses : 0;
        const helped = beam.helped + help;
        const grow = (piece: number, node: Node | null, states: States, comma: boolean): void => {
          grown.push({ score: total + help + row[piece], ids: beam.ids, node, states, comma, words, last, run, helped, row: rowOf[b], piece });
        };
        for (const [piece, under] of this.tree(lang, after).next) grow(piece, under, after, false);
        if (word) for (const piece of pieces.breaks) grow(piece, null, after, piece === pieces.breaks[0]);
        if (beam.ids.length && grammar.endsAt(after) && !beam.comma) {
          const text = this.write(beam.ids);
          const score = total + help + row[pieces.end];
          if (score > (done.get(text)?.score ?? -Infinity)) done.set(text, { text: words.trim(), score, count: beam.ids.length + 1, helped });
        }
      });
      grown.sort((a, b) => b.score - a.score);
      grown.length = Math.min(grown.length, width);
      // Most phrases are clear: what is far behind the first never wins, and each hypothesis costs a row of the step
      while (grown.length > 1 && grown[grown.length - 1].score < grown[0].score - lead) grown.pop();
      const best = [...done.values()].reduce((a, one) => Math.max(a, one.score), -Infinity);
      if (turn > 4 + voiced * 9 || (grown.length && done.size && grown[0].score < best - margin)) grown.length = 0;

      let last = -1;
      if (writing) {
        const row = logs[freeRow];
        last = 0;
        for (let id = 1; id <= pieces.end; id += 1) if (row[id] > row[last]) last = id;
        free.score += row[last] - totals[freeRow];
        free.count += 1;
        if (last === pieces.end || free.count >= longest) writing = false;
        else freeIds.push(last);
      }
      beams = grown.map(({ row: _, piece, ids, ...beam }) => ({ ...beam, ids: [...ids, piece] }));
      if (!beams.length && !writing) break;
      const parted = (best: Beam): boolean => isTalk({ ...free, text: this.write(freeIds) }, { text: this.write(best.ids), score: best.score, count: best.ids.length });
      if (writing ? turn >= PARTED && beams.length > 0 && parted(beams[0]) : isNoise({ free })) {
        done.clear();
        break;
      }
      // (the free writing often is one of the hypotheses: the same pieces so far are the same row)
      const from: number[] = [];
      const next: number[] = [];
      const rows = new Map<string, number>();
      const rowFor = (row: number, piece: number, written: number[]): number => {
        const key = written.join();
        let found = rows.get(key);
        if (found === undefined) {
          rows.set(key, (found = from.length));
          from.push(row);
          next.push(piece);
        }
        return found;
      };
      rowOf = grown.map((one, i) => rowFor(one.row, one.piece, beams[i].ids));
      if (writing) freeRow = rowFor(freeRow, last, freeIds);
      if (await over()) return null;
      worked += from.length;
      branches = from.map((row, i) => [...branches[row], length + i]);
      const mask = new Float32Array(next.length * (length + next.length)).fill(FAR);
      branches.forEach((branch, row) => {
        const start = row * (length + next.length);
        mask.fill(0, start, start + opening.length);
        for (const at of branch) mask[start + at] = 0;
      });
      logs = await step(next, next.map(() => opening.length + turn), mask, next.length);
      totals = logs.map(whole);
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
    return { music, free, voiced, times: [middle - began, performance.now() - middle], rows: worked };
  }
}
