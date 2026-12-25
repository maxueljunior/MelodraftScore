// Item L26h: is a phrase cut in the middle? Makes sittings at the microphone (the recordings of a voice, one after the other) and gives them
// to leve/src/voice/phrases.ts as the microphone does, in a quiet room and with others around.
//   node tools/leve/voz/cortes.mjs <folder of 16 kHz .npy> <how a voice's files begin,another> [how the files of people talking begin] [another phrases.ts]
// Files: <voice>-<number>-limpo.npy. "cut": ended while the person was still saying it. "in time": its end known within 1.1 s of its last
// sound (and the middle wait, in seconds). Voices that a machine makes all alike hide the cuts: use people, or voices that rise and fall.
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [folder, voices, others, code] = process.argv.slice(2);
const { Phrases } = await import(code ? pathToFileURL(code).href : '../../../leve/src/voice/phrases.ts');
const RATE = 16000;
const F = RATE / 50;
const GAP = Math.round(RATE * 2.3);
const FIRST = RATE * 3;

const load = (name) => {
  const raw = readFileSync(`${folder}/${name}`);
  const at = 10 + raw.readUInt16LE(8);
  return Float32Array.from({ length: (raw.length - at) >> 2 }, (_, i) => raw.readFloatLE(at + 4 * i));
};
const number = (name) => Number(/-(\d+)-limpo\.npy$/.exec(name)[1]);
const files = (voice) => readdirSync(folder).filter((one) => one.startsWith(`${voice}-`) && one.endsWith('-limpo.npy')).sort((a, b) => number(a) - number(b));
const part = (values, p) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * p)] ?? 0;
const loudness = (sound) =>
  Array.from({ length: Math.floor(sound.length / F) }, (_, k) => Math.sqrt(sound.subarray(k * F, k * F + F).reduce((sum, v) => sum + v * v, 0) / F));

let seed = 7;
const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5;
const talk = others
  ? files(others).slice(-60).map((name) => {
      const sound = load(name);
      const loud = part(loudness(sound), 0.8);
      return sound.map((v) => v / loud);
    })
  : [];
/** People talking without a stop, from one of the recordings on, this loud. */
const people = (length, from, loud) => {
  const out = new Float32Array(length);
  for (let at = 0, k = from; at < length; k += 1) for (const v of talk[k % talk.length]) if (at < length) out[at++] = v * loud;
  return out;
};
const sum = (all) => all[0].map((_, i) => all.reduce((total, one) => total + one[i], 0));
const AROUND = {
  silence: (length) => new Float32Array(length).map(() => random() * 0.0012),
  ...(talk.length && {
    'one person, 12 dB lower': (length, loud) => people(length, 0, loud * 0.25),
    'four people, 12 dB lower': (length, loud) => sum([5, 21, 40, 52].map((from) => people(length, from, loud * 0.125))),
    'four people, 6 dB lower': (length, loud) => sum([5, 21, 40, 52].map((from) => people(length, from, loud * 0.25))),
  }),
};

for (const [around, make] of Object.entries(AROUND))
  for (const voice of voices.split(',')) {
    const names = files(voice).slice(0, 60);
    const sounds = names.map(load);
    const all = make(FIRST + sounds.reduce((total, one) => total + one.length + GAP, 0), part(sounds.map((one) => part(loudness(one), 0.8)), 0.5));
    let at = FIRST;
    const said = sounds.map((sound) => {
      sound.forEach((v, i) => (all[at + i] += v));
      const loud = loudness(sound);
      const voiced = loud.map((one) => one > part(loud, 0.85) * 0.12);
      const phrase = { at: at / F, voiced, from: at / F + voiced.indexOf(true), to: at / F + voiced.lastIndexOf(true) };
      at += sound.length + GAP;
      return phrase;
    });
    const phrases = new Phrases(RATE);
    const ends = [];
    for (let k = 0; (k + 1) * F <= all.length; k += 1)
      for (const event of phrases.push(all.subarray(k * F, k * F + F)))
        if (event.type === 'end') {
          ends.push(k);
          phrases.judge(event.loud, said.some(({ from, to }) => k > from && k < to + 110));
        }
    // (an end is in the middle if there was still voice in most of the half second before it, and more comes)
    const cut = names.filter((_, i) => {
      const { from, to, voiced, at: start } = said[i];
      return ends.some((k) => k > from && k < to && voiced.slice(Math.max(0, Math.round(k - 26 - start)), Math.round(k - start) + 1).filter(Boolean).length > 6);
    });
    const waits = said.map(({ to }) => ((ends.find((k) => k >= to) ?? Infinity) - to) / 50);
    const share = (many) => `${((many / names.length) * 100).toFixed(0)}%`;
    console.log(`${around.padEnd(25)} ${voice.padEnd(28)} cut ${share(cut.length)}, in time ${share(waits.filter((one) => one <= 1.1).length)} (${part(waits, 0.5).toFixed(2)} s) ${cut.map(number).join(' ')}`);
  }
