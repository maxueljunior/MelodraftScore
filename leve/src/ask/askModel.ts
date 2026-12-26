// "What do you want to do?" (item L45): the small model, multilingual-e5-small (MIT, Microsoft) taught with phrases about
// the app and made smaller (6 layers, the pieces of words that Portuguese and English use, 8 bits: tools/leve/busca/). It
// tells which function a phrase is about. It runs here, in ask.worker.ts, on this device: no phrase is sent anywhere.
// Its sums are plain JavaScript but the heaviest, the product of matrices, in 339 bytes of WebAssembly with SIMD
// (tools/leve/busca/lin.wat), so nothing of a machine-learning library is downloaded with it.
import type { Guess } from './askMix';

const LIN =
  'AGFzbQEAAAABCwFgB39/f39/f38AAwIBAAUDAQABBw0CA21lbQIAA2xpbgAACpMCAZACAgV/BHsDQCACIQpBACEIA0AgACEJIAAgBEECdGohC/0MAAAAAAAAAAAAAAAAAAAAACEMIAwhDSAMIQ4gDCEPA0AgDCAK/QAEACAJ/QAEAP3mAf3kASEMIA0gCv0ABBAgCf0ABBD95gH95AEhDSAOIAr9AAQgIAn9AAQg/eYB/eQBIQ4gDyAK/QAEMCAJ/QAEMP3mAf3kASEPIApBwABqIQogCUHAAGoiCSALSQ0ACyAMIA395AEgDiAP/eQB/eQBIQwgBiADIAhBAnRqKgIAIAz9HwAgDP0fAZIgDP0fAiAM/R8DkpKSOAIAIAZBBGohBiAIQQFqIgggBUkNAAsgCyEAIAdBAWoiByABSQ0ACws=';

interface Meta {
  /** Each tensor: its name, its shape, "q" (8 bits, with a scale for each row before them) or "f" (32 bits), and where it is */
  tensors: [name: string, shape: number[], type: 'q' | 'f', at: number][];
  kinds: string[];
  layers: number;
  /** The pieces of words, and how likely each is (a unigram tokenizer, as SentencePiece's) */
  pieces: string[];
  scores: number[];
}
type Lin = (x: number, rows: number, w: number, b: number, inputs: number, outputs: number, y: number) => void;

const WIDTH = 384;
const HEADS = 12;
const HEAD = WIDTH / HEADS;
const LONGEST = 90;

const erf = (value: number): number => {
  const x = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return value < 0 ? -y : y;
};

export class AskModel {
  private readonly meta: Meta;
  private readonly mem: WebAssembly.Memory;
  private readonly lin: Lin;
  private readonly weights = new Map<string, Float32Array>();
  private readonly words: { scale: Float32Array; values: Int8Array };
  private readonly pieces: Map<string, [id: number, score: number]>;
  private readonly longestPiece: number;
  private readonly unknown: number;
  /** Where the sums are written, after the weights */
  private free = 1024;

  private constructor(meta: Meta, data: ArrayBuffer, start: number, exports: { mem: WebAssembly.Memory; lin: Lin }) {
    this.meta = meta;
    this.mem = exports.mem;
    this.lin = exports.lin;
    const size = (shape: number[]) => shape.reduce((a, b) => a * b, 1);
    const kept = meta.tensors.reduce((sum, [name, shape]) => sum + (name.includes('embeddings') ? 0 : size(shape) * 4 + 16), 0);
    this.mem.grow(Math.ceil((kept + 2 ** 21) / 65536));
    let words: { scale: Float32Array; values: Int8Array } | null = null;
    for (const [name, shape, type, at] of meta.tensors) {
      const n = size(shape);
      let values: Float32Array;
      if (type === 'f') values = new Float32Array(data, start + at, n);
      else {
        const [rows, columns] = shape;
        const scale = new Float32Array(data, start + at, rows);
        const small = new Int8Array(data, start + at + 4 * rows, n);
        if (name.includes('word_embeddings')) {
          words = { scale, values: small };
          continue;
        }
        values = new Float32Array(n);
        for (let i = 0; i < rows; i += 1) for (let j = 0; j < columns; j += 1) values[i * columns + j] = small[i * columns + j] * scale[i];
      }
      this.weights.set(name, name.includes('embeddings') ? values : this.keep(values));
    }
    if (!words) throw new Error('ask-small.bin: no words');
    this.words = words;
    this.pieces = new Map(meta.pieces.map((piece, i) => [piece, [i, meta.scores[i]]]));
    this.longestPiece = meta.pieces.reduce((most, piece) => Math.max(most, piece.length), 0);
    this.unknown = meta.scores.reduce((least, score) => Math.min(least, score), 0) - 10;
  }

  /** The model from its file (leve/src/models/ask-small.bin): a gzip of its description's length, the description (JSON)
   *  and the weights. */
  static async from(file: Blob): Promise<AskModel> {
    const code = Uint8Array.from(atob(LIN), (c) => c.charCodeAt(0));
    const { instance } = await WebAssembly.instantiate(code);
    const data = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const length = new DataView(data).getUint32(0, true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as Meta;
    return new AskModel(meta, data, (4 + length + 3) & ~3, instance.exports as unknown as { mem: WebAssembly.Memory; lin: Lin });
  }

  private keep(values: Float32Array): Float32Array {
    const kept = new Float32Array(this.mem.buffer, this.free, values.length);
    kept.set(values);
    this.free += (values.length * 4 + 15) & ~15;
    return kept;
  }

  private weight(name: string): Float32Array {
    const values = this.weights.get(name);
    if (!values) throw new Error(`ask-small.bin: no ${name}`);
    return values;
  }

  /** The text cut into the model's pieces: the cut with the best sum of scores (Viterbi) */
  private cut(text: string): number[] {
    const t = `\u2581${`query: ${text}`.normalize('NFKC').split(/\s+/).filter(Boolean).join('\u2581')}`;
    const best: [score: number, from: number, id: number][] = [[0, 0, 0]];
    for (let i = 0; i < t.length; i += 1) best.push([-1e18, 0, 0]);
    for (let a = 0; a < t.length; a += 1) {
      for (let e = a + 1; e <= Math.min(t.length, a + this.longestPiece); e += 1) {
        const piece = this.pieces.get(t.slice(a, e));
        if (!piece && e > a + 1) continue;
        const [id, score] = piece ?? [2, this.unknown];
        if (best[a][0] + score > best[e][0]) best[e] = [best[a][0] + score, a, id];
      }
    }
    const ids: number[] = [];
    for (let a = t.length; a; a = best[a][1]) ids.push(best[a][2]);
    return [0, ...ids.reverse(), 1].slice(0, LONGEST);
  }

  /** x · w + b, for `rows` rows of x */
  private dense(x: Float32Array, rows: number, name: string, inputs: number, outputs: number): Float32Array {
    const w = this.weight(`${name}.weight`);
    const b = this.weight(`${name}.bias`);
    const at = this.free;
    const to = (at + x.length * 4 + 15) & ~15;
    new Float32Array(this.mem.buffer, at, x.length).set(x);
    this.lin(at, rows, w.byteOffset, b.byteOffset, inputs, outputs, to);
    return new Float32Array(this.mem.buffer, to, rows * outputs).slice();
  }

  private norm(x: Float32Array, rows: number, name: string): void {
    const w = this.weight(`${name}.weight`);
    const b = this.weight(`${name}.bias`);
    for (let t = 0; t < rows; t += 1) {
      const o = t * WIDTH;
      let mean = 0;
      let spread = 0;
      for (let i = 0; i < WIDTH; i += 1) mean += x[o + i];
      mean /= WIDTH;
      for (let i = 0; i < WIDTH; i += 1) spread += (x[o + i] - mean) ** 2;
      spread = Math.sqrt(spread / WIDTH + 1e-12);
      for (let i = 0; i < WIDTH; i += 1) x[o + i] = ((x[o + i] - mean) / spread) * w[i] + b[i];
    }
  }

  private attention(x: Float32Array, rows: number, layer: string): Float32Array {
    const q = this.dense(x, rows, `${layer}attention.self.query`, WIDTH, WIDTH);
    const k = this.dense(x, rows, `${layer}attention.self.key`, WIDTH, WIDTH);
    const v = this.dense(x, rows, `${layer}attention.self.value`, WIDTH, WIDTH);
    const out = new Float32Array(rows * WIDTH);
    const weights = new Float32Array(rows);
    for (let h = 0; h < HEADS; h += 1) {
      for (let t = 0; t < rows; t += 1) {
        let most = -Infinity;
        for (let u = 0; u < rows; u += 1) {
          let s = 0;
          for (let i = 0; i < HEAD; i += 1) s += q[t * WIDTH + h * HEAD + i] * k[u * WIDTH + h * HEAD + i];
          weights[u] = s / Math.sqrt(HEAD);
          most = Math.max(most, weights[u]);
        }
        let sum = 0;
        for (let u = 0; u < rows; u += 1) sum += weights[u] = Math.exp(weights[u] - most);
        for (let u = 0; u < rows; u += 1) {
          const part = weights[u] / sum;
          for (let i = 0; i < HEAD; i += 1) out[t * WIDTH + h * HEAD + i] += part * v[u * WIDTH + h * HEAD + i];
        }
      }
    }
    return out;
  }

  /** The eight kinds the text is likeliest about, with their probabilities */
  guess(text: string): Guess {
    const ids = this.cut(text);
    const rows = ids.length;
    const place = this.weight('m.embeddings.position_embeddings.weight');
    const type = this.weight('m.embeddings.token_type_embeddings.weight');
    let x: Float32Array = new Float32Array(rows * WIDTH);
    for (let t = 0; t < rows; t += 1) {
      for (let i = 0; i < WIDTH; i += 1) x[t * WIDTH + i] = this.words.values[ids[t] * WIDTH + i] * this.words.scale[ids[t]] + place[t * WIDTH + i] + type[i];
    }
    this.norm(x, rows, 'm.embeddings.LayerNorm');
    for (let l = 0; l < this.meta.layers; l += 1) {
      const layer = `m.encoder.layer.${l}.`;
      const seen = this.dense(this.attention(x, rows, layer), rows, `${layer}attention.output.dense`, WIDTH, WIDTH);
      for (let i = 0; i < seen.length; i += 1) seen[i] += x[i];
      this.norm(seen, rows, `${layer}attention.output.LayerNorm`);
      const wide = this.dense(seen, rows, `${layer}intermediate.dense`, WIDTH, 4 * WIDTH);
      for (let i = 0; i < wide.length; i += 1) wide[i] *= 0.5 * (1 + erf(wide[i] / Math.SQRT2));
      const out = this.dense(wide, rows, `${layer}output.dense`, 4 * WIDTH, WIDTH);
      for (let i = 0; i < out.length; i += 1) out[i] += seen[i];
      this.norm(out, rows, `${layer}output.LayerNorm`);
      x = out;
    }
    const mean = new Float32Array(WIDTH);
    for (let t = 0; t < rows; t += 1) for (let i = 0; i < WIDTH; i += 1) mean[i] += x[t * WIDTH + i] / rows;
    const scores = this.dense(mean, 1, 'h', WIDTH, this.meta.kinds.length);
    const most = scores.reduce((a, b) => Math.max(a, b), -Infinity);
    let sum = 0;
    const all = Array.from(scores, (score) => {
      const e = Math.exp(score - most);
      sum += e;
      return e;
    });
    return all
      .map((e, i): [string, number] => [this.meta.kinds[i], e / sum])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }
}
