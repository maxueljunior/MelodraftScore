// Item L26b: the app's own recognizer (leve/src/voice/whisper.ts), with the runtime a browser uses (onnxruntime-web, one thread), over the
// wav files of falar.py. Gives rows as ouvir_gramatica.py does, for contar.mjs.
//   node ouvir_app.mjs <model folder> <pt|en> <index.json> <out.json>
// SO=<regular expression> on the file name; PARTE=0/4; FEIXE: hypotheses kept; FOLGA: how far behind one may be; CAUDA: seconds of silence after; PASSO and GRAU: `stride` and `grade`; FIM: `margin`; DICA=0: without telling it is music;
// ORT=<folder of montar_ort.sh>: with that runtime in place of the package's;
// NATIVO=<folder of onnxruntime-node>: for counting only, ten times faster (its time is not a browser's)
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Whisper } from '../../../leve/src/voice/whisper.ts';

const [folder, lang, index, out] = process.argv.slice(2);
const env = process.env;
const module = env.NATIVO ? await import(pathToFileURL(join(env.NATIVO, 'dist/index.js'))) : await import('onnxruntime-web');
const ort = env.NATIVO ? module.default : module;
if (!env.NATIVO) ort.env.wasm.numThreads = 1;
if (env.ORT) ort.env.wasm.wasmPaths = { wasm: pathToFileURL(join(env.ORT, 'ort-wasm-relaxedsimd-threaded.wasm')).href, mjs: pathToFileURL(join(env.ORT, 'ort-wasm-relaxedsimd-threaded.mjs')).href };
ort.env.logLevel = 'error';
const read = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8'));
const open = (name) => ort.InferenceSession.create(readFileSync(join(folder, name)), { executionProviders: [env.NATIVO ? 'cpu' : 'wasm'], logSeverityLevel: 3, intraOpNumThreads: 1 });
const pieces = JSON.parse(readFileSync(new URL('../../../leve/src/voice/pieces.json', import.meta.url), 'utf8'));
const { heads } = read('model.json');
const started = performance.now();
const whisper = new Whisper(ort, await open('encoder.onnx'), await open('decoder.onnx'), heads, read('vocabulary.json'), pieces);
const opened = performance.now();
const [part, parts] = (env.PARTE ?? '0/1').split('/').map(Number);
const rows = JSON.parse(readFileSync(index, 'utf8')).filter((row) => new RegExp(env.SO ?? '').test(basename(row.file))).filter((_, i) => i % parts === part);
const options = { beams: Number(env.FEIXE ?? 8), lead: Number(env.FOLGA ?? 99), tail: Number(env.CAUDA ?? 1), stride: Number(env.PASSO ?? 20), grade: Number(env.GRAU ?? 4), margin: Number(env.FIM ?? 6), hint: env.DICA !== '0' };
for (const row of rows) {
  const file = readFileSync(row.file);
  const data = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + file.length - ((file.length - 44) % 2)));
  const heard = await whisper.hear(Float32Array.from(data.subarray(0, 480000), (v) => v / 32768), lang, options);
  const best = heard.music[0];
  Object.assign(row, { livre: heard.free.text, livre_nota: heard.free.score, livre_n: heard.free.count, voz: heard.voiced, musica: heard.music.map((m) => [m.text, m.score, m.count]), tempo: heard.times.map((t) => t / 1000), som: data.length / 16000, linhas: heard.rows });
  row.heard = (best?.text ?? '').split(/\s+/).filter(Boolean).map((word) => [word, 1, 0, 0]);
}
writeFileSync(out, JSON.stringify(rows));
const mean = (i) => (rows.reduce((sum, row) => sum + row.tempo[i], 0) / rows.length).toFixed(2);
console.log(`${basename(out)}: ${rows.length} files, opened in ${((opened - started) / 1000).toFixed(1)} s, each ${mean(0)} + ${mean(1)} s, ${(rows.reduce((sum, row) => sum + row.linhas, 0) / rows.length).toFixed(0)} rows`);
