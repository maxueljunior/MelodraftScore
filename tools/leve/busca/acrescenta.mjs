// Acrescenta uma função nova a um modelo já pronto da busca (item L53): node tools/leve/busca/acrescenta.mjs <função> [es|fr|de|ja|zh] [prova]
// Só entra uma linha na última camada, a da função nova. O resto do modelo fica como está, número por número, e por isso uma
// frase só muda de resposta se passar a parecer mais com a função nova. Não precisa do modelo original, nem de torch:
// leva uns 2 minutos por língua. Se a função nova tomar frases das outras, acrescenta.py (LEIA.md). As frases vêm de treino.json (ou o da língua); as de provas.json nunca entram.
// Com "prova": não grava; mede em cinco partes do próprio treino, cada uma fora do ajuste.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '../../..');
const [kind, ...rest] = process.argv.slice(2);
const own = ['es', 'fr', 'de', 'ja', 'zh'].find((l) => rest.includes(l));
const here = (name) => JSON.parse(readFileSync(join(import.meta.dirname, `${name}${own ? `.${own}` : ''}.json`), 'utf8'));
const file = join(root, `leve/src/models/ask-small${own ? `-${own}` : ''}.bin`);
const WIDTH = 384;
/** Quanto pesa uma frase da função nova (cada uma entra oito vezes) e uma de assunto de fora; e o freio dos números grandes.
 *  Com mais peso, a função nova é achada mais vezes, mas toma frases das outras. */
const WEIGHT = 0.5;
const OUTSIDE = 5;
const DECAY = 5e-5;

const vite = await createServer({ configFile: false, root: join(root, 'leve'), server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { AskModel } = await vite.ssrLoadModule('/src/ask/askModel.ts');
const model = await AskModel.from(new Blob([readFileSync(file)]));
await vite.close();
const plain = gunzipSync(readFileSync(file));
const length = plain.readUInt32LE(0);
const meta = JSON.parse(plain.subarray(4, 4 + length).toString('utf8'));
const start = (4 + length + 3) & ~3;
if (!kind || meta.kinds.includes(kind)) throw new Error(`a função falta, ou o modelo já a conhece: ${kind}`);

// O que chega à última camada, e o que ela diz de cada função, para uma frase
let last;
const dense = model.dense.bind(model);
model.dense = (x, rows, name, inputs, outputs) => {
  const y = dense(x, rows, name, inputs, outputs);
  if (name === 'h') last = { x: Float32Array.from(x), y };
  return y;
};
const read = (text) => {
  model.guess(text);
  const most = Math.max(...last.y);
  return { x: last.x, others: most + Math.log(last.y.reduce((sum, v) => sum + Math.exp(v - most), 0)) };
};

// As frases como as pessoas escrevem: com um começo de pedido, sem maiúscula, sem acento, com uma letra trocada
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(random() * list.length)];
const BEFORE = {
  pt: ['quero ', 'como eu ', 'como faço pra ', 'dá pra ', 'onde fica ', 'how do i ', 'i want to ', 'can i ', 'where is '],
  es: ['quiero ', 'cómo ', 'se puede ', 'dónde está '],
  fr: ['je veux ', 'comment ', 'on peut ', 'où est '],
  de: ['ich will ', 'wie kann ich ', 'kann man ', 'wo ist '],
  ja: ['楽譜で', 'どうやって'],
  zh: ['我想', '怎么', '能不能'],
}[own ?? 'pt'];
const rough = (text) => {
  let t = text;
  if (random() < 0.35) t = pick(BEFORE) + t;
  if (random() < 0.5) t = t.toLowerCase();
  if (random() < 0.3 && own !== 'ja' && own !== 'zh') t = t.normalize('NFD').replace(/\p{M}/gu, '');
  if (random() < 0.2 && t.length > 5) {
    const i = 1 + Math.floor(random() * (t.length - 3));
    t = random() < 0.5 ? t.slice(0, i) + t.slice(i + 1) : t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2);
  }
  return random() < 0.15 ? `${t}?` : t;
};
const proof = new Set(here('provas').map(([text]) => text.toLowerCase()));
const phrases = here('treino').filter(([text]) => !proof.has(text.toLowerCase()));
const rows = [];
const count = [0, 0];
for (const [text, id] of phrases) {
  const is = id === kind;
  const part = (count[+is] += 1) % 5;
  for (const said of is ? [text, ...Array.from({ length: 7 }, () => rough(text))] : [text, rough(text)]) rows.push({ ...read(said), is, part, text: said, id, weight: is ? WEIGHT : id === 'nada' ? OUTSIDE : 1 });
}

/** Uma regressão logística contra o que as outras funções já dizem: só a linha nova se move (Newton, com passo conferido) */
function learn(data) {
  const n = WIDTH + 1;
  const total = data.reduce((sum, row) => sum + row.weight, 0);
  const said = (w, row) => {
    let s = w[WIDTH] - row.others;
    for (let i = 0; i < WIDTH; i += 1) s += w[i] * row.x[i];
    return s;
  };
  const goal = (row) => (row.is ? 0.97 : 0);
  const loss = (w) => {
    let sum = 0;
    for (const row of data) {
      const s = said(w, row);
      sum += (row.weight / total) * (Math.max(s, 0) + Math.log1p(Math.exp(-Math.abs(s))) - goal(row) * s);
    }
    for (let i = 0; i < WIDTH; i += 1) sum += (DECAY / 2) * w[i] ** 2;
    return sum;
  };
  let w = new Float64Array(n);
  w[WIDTH] = data.reduce((sum, row) => sum + row.others, 0) / data.length - 3;
  let now = loss(w);
  for (let step = 0; step < 30; step += 1) {
    const g = new Float64Array(n);
    const h = Array.from({ length: n }, () => new Float64Array(n));
    for (const row of data) {
      const p = 1 / (1 + Math.exp(-said(w, row)));
      const e = ((p - goal(row)) * row.weight) / total;
      const c = (p * (1 - p) * row.weight) / total;
      for (let i = 0; i < n; i += 1) {
        const xi = i < WIDTH ? row.x[i] : 1;
        g[i] += e * xi;
        if (c < 1e-12) continue;
        const cx = c * xi;
        const line = h[i];
        for (let j = 0; j <= i; j += 1) line[j] += cx * (j < WIDTH ? row.x[j] : 1);
      }
    }
    for (let i = 0; i < n; i += 1) {
      if (i < WIDTH) g[i] += DECAY * w[i];
      h[i][i] += (i < WIDTH ? DECAY : 0) + 1e-9;
    }
    // h · d = g (Cholesky)
    const d = Float64Array.from(g);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j <= i; j += 1) {
        let s = h[i][j];
        for (let k = 0; k < j; k += 1) s -= h[i][k] * h[j][k];
        h[i][j] = i === j ? Math.sqrt(s) : s / h[j][j];
      }
      for (let k = 0; k < i; k += 1) d[i] -= h[i][k] * d[k];
      d[i] /= h[i][i];
    }
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let k = i + 1; k < n; k += 1) d[i] -= h[k][i] * d[k];
      d[i] /= h[i][i];
    }
    const slope = d.reduce((sum, x, i) => sum + x * g[i], 0);
    let size = 1;
    let next = w.map((x, i) => x - d[i]);
    while (size > 1e-4 && loss(next) > now - 1e-4 * size * slope) {
      size /= 2;
      next = w.map((x, i) => x - size * d[i]);
    }
    const then = loss(next);
    w = next;
    if (now - then < 1e-7) break;
    now = then;
  }
  return w;
}
const chance = (w, row) => 1 / (1 + Math.exp(row.others - w[WIDTH] - row.x.reduce((sum, x, i) => sum + x * w[i], 0)));

if (rest.includes('prova')) {
  let [n, found, sure, stolen] = [0, 0, 0, 0];
  for (let p = 0; p < 5; p += 1) {
    const w = learn(rows.filter((row) => row.part !== p));
    for (const row of rows) if (row.part === p) {
      const c = chance(w, row);
      n += row.is;
      found += row.is && c > 0.35;
      sure += row.is && c >= 0.7;
      stolen += !row.is && c > 0.35;
    }
  }
  console.log(`${own ?? 'pt e en'}: fora do ajuste, ${found} de ${n} acima de 35% e ${sure} acima de 70%; ${stolen} de ${rows.length - n} das outras acima de 35%`);
}
const w = learn(rows);
const taken = rows.filter((row) => !row.is && chance(w, row) > 0.35).map((row) => `${row.text} (${row.id})`);
console.log(`${own ?? 'pt e en'}: ${rows.filter((row) => row.is && chance(w, row) > 0.7).length} de ${rows.filter((row) => row.is).length} frases da função nova acima de 70%; de outras funções, ${taken.length} de ${rows.filter((row) => !row.is).length} acima de 35%${taken.length ? `: ${taken.join('; ')}` : ''}`);
if (rest.includes('prova')) process.exit();

// O arquivo de novo (empacota.py): os mesmos números, e a linha nova no fim da última camada
const blob = [];
let at = 0;
const put = (bytes) => {
  blob.push(bytes);
  at += bytes.length;
};
const tensors = meta.tensors.map(([name, shape, type, from]) => {
  put(Buffer.alloc((4 - (at % 4)) % 4));
  const size = shape.reduce((a, b) => a * b, 1);
  const old = plain.subarray(start + from, start + from + (type === 'q' ? shape[0] * 4 + size : size * 4));
  const here = at;
  if (name === 'h.weight') {
    const most = w.subarray(0, WIDTH).reduce((a, b) => Math.max(a, Math.abs(b)), 1e-8) / 127;
    const scale = Buffer.alloc(4);
    scale.writeFloatLE(most);
    put(old.subarray(0, shape[0] * 4));
    put(scale);
    put(old.subarray(shape[0] * 4));
    put(Buffer.from(Int8Array.from(w.subarray(0, WIDTH), (x) => Math.round(x / most)).buffer));
    return [name, [shape[0] + 1, shape[1]], type, here];
  }
  put(old);
  if (name === 'h.bias') {
    const bias = Buffer.alloc(4);
    bias.writeFloatLE(w[WIDTH]);
    put(bias);
    return [name, [shape[0] + 1], type, here];
  }
  return [name, shape, type, here];
});
const words = Buffer.from(JSON.stringify({ ...meta, tensors, kinds: [...meta.kinds, kind] }), 'utf8');
const head = Buffer.alloc((4 + words.length + 3) & ~3, ' ');
head.writeUInt32LE(words.length);
words.copy(head, 4);
const packed = gzipSync(Buffer.concat([head, ...blob]), { level: 9 });
writeFileSync(file, packed);
console.log(`${file}: ${packed.length} bytes`);
