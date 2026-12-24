// Item L26f: the two recognizers together, as the app has them: the light one's phrases are drafts that the full one checks all at once,
// and it searches alone where they do not write the same (whisper.ts, `drafts`). Rows as ouvir_app.mjs gives them, for contar.mjs, with the time of each part.
//   node conferir.mjs <full model> <light model> <pt|en> <index.json> <out.json>
// SO=<regular expression> on the file name; PARTE=0/4; ORT=<folder of montar_ort.sh>
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as ort from 'onnxruntime-web';
import { Whisper } from '../../../leve/src/voice/whisper.ts';

const [full, light, lang, index, out] = process.argv.slice(2);
const { env } = process;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';
if (env.ORT) ort.env.wasm.wasmPaths = { wasm: pathToFileURL(join(env.ORT, 'ort-wasm-relaxedsimd-threaded.wasm')).href, mjs: pathToFileURL(join(env.ORT, 'ort-wasm-relaxedsimd-threaded.mjs')).href };
const pieces = JSON.parse(readFileSync(new URL('../../../leve/src/voice/pieces.json', import.meta.url), 'utf8'));
const model = async (folder) => {
  const read = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8'));
  const open = (name) => ort.InferenceSession.create(readFileSync(join(folder, name)), { executionProviders: ['wasm'], logSeverityLevel: 3 });
  return new Whisper(ort, await open('encoder.onnx'), await open('decoder.onnx'), read('model.json').heads, read('vocabulary.json'), pieces);
};
const [one, two] = [await model(light), await model(full)];
const [part, parts] = (env.PARTE ?? '0/1').split('/').map(Number);
const rows = JSON.parse(readFileSync(index, 'utf8')).filter((row) => new RegExp(env.SO ?? '').test(basename(row.file))).filter((_, i) => i % parts === part);
for (const row of rows) {
  const file = readFileSync(row.file);
  const data = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + file.length - ((file.length - 44) % 2)));
  const sound = Float32Array.from(data.subarray(0, 480000), (v) => v / 32768);
  const draft = await one.hear(sound, lang);
  const heard = await two.hear(sound, lang, { drafts: draft.drafts });
  const texts = (found) => found.music.map((m) => [m.text, m.score, m.count]);
  Object.assign(row, { livre: heard.free.text, livre_nota: heard.free.score, livre_n: heard.free.count, voz: heard.voiced, musica: texts(heard), leve: texts(draft), leve_livre: draft.free, tempo: [...draft.times, ...heard.times].map((t) => t / 1000), som: data.length / 16000, linhas: heard.rows, passos: heard.steps });
  row.heard = (heard.music[0]?.text ?? '').split(/\s+/).filter(Boolean).map((word) => [word, 1, 0, 0]);
}
writeFileSync(out, JSON.stringify(rows));
const mean = (i) => (rows.reduce((sum, row) => sum + row.tempo[i], 0) / rows.length).toFixed(2);
console.log(`${basename(out)}: ${rows.length} files, light ${mean(0)} + ${mean(1)} s, full ${mean(2)} + ${mean(3)} s`);
