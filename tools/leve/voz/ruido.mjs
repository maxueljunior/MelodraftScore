// Item L26d: noise beside the voice. Makes sittings at the microphone (one voice dictating phrase after phrase, with a noise that never stops
// under it) and gives them to leve/src/voice/phrases.ts as the microphone does: does it know when each phrase ends, what does it lose of it,
// and what else does it send to the recognizer?
//   node ruido.mjs <pt|en> <index.json of falar.py> <index.json of people talking> [folder: the phrases as they were cut, for ouvir_app.mjs]
// SO=<regular expression> on the file name; EM=8: phrases in a sitting; RUIDO=<regular expression> on the noise's name; DB=20,12,6: how much louder
// than the noise the voice is; CODIGO=<another phrases.ts>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const RATE = 16000;
const env = process.env;
const { Phrases } = await import(env.CODIGO ? pathToFileURL(env.CODIGO).href : '../../../leve/src/voice/phrases.ts');
const [lang, index, talkIndex, folder] = process.argv.slice(2);

const read = (file) => {
  const bytes = readFileSync(file);
  return Float32Array.from(new Int16Array(bytes.buffer.slice(bytes.byteOffset + 44, bytes.byteOffset + bytes.length - ((bytes.length - 44) % 2))), (v) => v / 32768);
};
const write = (file, sound) => {
  const bytes = Buffer.alloc(44 + sound.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + sound.length * 2, 4);
  bytes.write('WAVEfmt ', 8);
  [16, 1 | (1 << 16), RATE, RATE * 2, 2 | (16 << 16)].forEach((v, i) => bytes.writeUInt32LE(v, 16 + i * 4));
  bytes.write('data', 36);
  bytes.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  writeFileSync(file, bytes);
};
/** How loud a sound is where there is any. */
const level = (sound) => {
  let sum = 0;
  let many = 0;
  for (const v of sound)
    if (Math.abs(v) > 1e-3) {
      sum += v * v;
      many += 1;
    }
  return Math.sqrt(sum / Math.max(1, many));
};

/** The same noise each time the tool runs. */
let seed = 7;
const chance = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const people = JSON.parse(readFileSync(talkIndex, 'utf8')).map(({ file }) => file);
const talking = (length, from) => {
  const out = new Float32Array(length);
  for (let at = 0; at < length; from += 1) {
    const one = read(people[from % people.length]);
    const scale = 0.1 / level(one);
    for (let i = 0; i < one.length && at + i < length; i += 1) out[at + i] = one[i] * scale;
    at += one.length + Math.round(chance() * RATE);
  }
  return out;
};
const NOISES = {
  silencio: null,
  ventilador: (length) => {
    const out = new Float32Array(length);
    let low = 0;
    for (let i = 0; i < length; i += 1) out[i] = low = 0.97 * low + (chance() * 2 - 1) * 0.1;
    return out;
  },
  // Cars go by: the noise swells and falls
  rua: (length) => {
    const out = NOISES.ventilador(length);
    for (let i = 0; i < length; i += 1) out[i] *= 0.35 + 0.65 * Math.sin((i / RATE) * 0.7) ** 2;
    return out;
  },
  teclas: (length) => {
    const out = new Float32Array(length);
    for (let at = 0; at < length; at += Math.round(RATE * (0.12 + chance() * 0.6))) {
      const loud = 0.4 + chance() * 0.6;
      for (let i = 0; i < RATE * 0.06 && at + i < length; i += 1) out[at + i] += (chance() * 2 - 1) * loud * Math.exp(-i / (RATE * 0.012));
    }
    return out;
  },
  pessoa: (length, i) => talking(length, i * 5),
  // Several at once: a television, a room full of people
  gente: (length, i) => {
    const all = [0, 1, 2, 3].map((one) => talking(length, i * 7 + one * 31));
    return all[0].map((_, at) => all.reduce((sum, one) => sum + one[at], 0));
  },
};

const rows = JSON.parse(readFileSync(index, 'utf8')).filter(({ file, group }) => new RegExp(env.SO ?? '').test(basename(file)) && !group.startsWith('conversa'));
const each = Number(env.EM ?? 8);
const out = [];
if (folder) mkdirSync(folder, { recursive: true });
const shown = (n, digits = 1) => n.toFixed(digits).padStart(5);
console.log('noise       voice   end told: middle   90% | within 1 s | cut   split | sent besides | recognizer works on');
for (const [noise, make] of Object.entries(NOISES)) {
  if (!new RegExp(env.RUIDO ?? '').test(noise)) continue;
  for (const db of make ? (env.DB ?? '20,12,6').split(',').map(Number) : [0]) {
    const waits = [];
    let cut = 0;
    let split = 0;
    let besides = 0;
    let worked = 0;
    let voiceSeconds = 0;
    for (let s = 0; s * each < rows.length; s += 1) {
      seed = 7 + s;
      const said = rows.slice(s * each, (s + 1) * each).map((row) => ({ row, sound: read(row.file) }));
      const usual = level(said[0].sound);
      // A person does not speak as evenly as these voices: some phrases are softer, and most fade towards their end
      for (const { sound } of said) {
        const whole = 0.6 + chance() * 0.4;
        const fades = 0.4 + chance() * 0.6;
        for (let i = 0; i < sound.length; i += 1) sound[i] *= whole * (1 + (fades - 1) * (i / sound.length) ** 2);
      }
      let length = 2 * RATE;
      for (const one of said) {
        one.at = length;
        let [first, last] = [0, one.sound.length - 1];
        const least = one.sound.reduce((a, v) => Math.max(a, Math.abs(v)), 0) * 0.08;
        while (Math.abs(one.sound[first]) < least) first += 1;
        while (Math.abs(one.sound[last]) < least) last -= 1;
        Object.assign(one, { first: one.at + first, last: one.at + last, got: [] });
        voiceSeconds += (last - first) / RATE;
        length = one.at + one.sound.length + Math.round((1.6 + chance() * 1.8) * RATE);
      }
      const all = new Float32Array(length + 3 * RATE);
      for (const one of said) all.set(one.sound, one.at);
      if (make) {
        const other = make(all.length, s);
        const scale = (usual / level(other)) * 10 ** (-db / 20);
        for (let i = 0; i < all.length; i += 1) all[i] = Math.max(-1, Math.min(1, all[i] + other[i] * scale));
      }

      const phrases = new Phrases(RATE);
      // (as the microphone's worklet sends it)
      const piece = 2048;
      let sent = 0;
      const verdicts = [];
      const told = (event, now) => {
        if (event.type === 'pause') {
          worked += event.sound.length / RATE;
          sent = 1;
        }
        if (event.type === 'resume') sent = 0;
        if (event.type !== 'end') return;
        if (!sent) worked += event.sound.length / RATE;
        sent = 0;
        // Where in the sitting it is: its frames are pieces of the whole
        let from = Math.max(0, now - Math.ceil(25 * RATE));
        from -= from % 320;
        const { sound } = event;
        // (known by its loudest moment: silence is the same everywhere)
        let top = 0;
        for (let i = 0; i < sound.length; i += 1) if (Math.abs(sound[i]) > Math.abs(sound[top])) top = i;
        top = Math.max(0, Math.min(sound.length - 40, top - 20));
        const there = () => {
          for (let i = 0; i < 40; i += 1) if (all[from + top + i] !== sound[top + i]) return false;
          return true;
        };
        while (from < all.length && !there()) from += 320;
        const to = from + sound.length;
        const whose = said.filter((one) => one.first < to && one.last > from);
        // (what the panel tells of it once it was understood)
        verdicts.push({ at: now + 1.5 * RATE, loud: event.loud, music: whose.length > 0 });
        if (!whose.length) {
          besides += 1;
          if (folder) {
            const file = join(folder, `${noise}-${db}-${s}-sobra-${besides}.wav`);
            write(file, sound);
            out.push({ file, group: 'humana', i: 0, speed: 1, voice: rows[0].voice, place: `${noise}-${db}`, far: event.far });
          }
        }
        for (const one of whose) one.got.push({ from, to, now, sound, far: event.far });
      };
      for (let at = 0; at < all.length; at += piece) {
        const now = Math.min(all.length, at + piece);
        for (const event of phrases.push(all.slice(at, now))) told(event, now);
        while (verdicts.length && verdicts[0].at <= now) {
          const { loud, music } = verdicts.shift();
          phrases.judge?.(loud, music);
        }
      }
      for (const event of phrases.finish()) told(event, all.length);

      for (const [i, one] of said.entries()) {
        const end = one.got.at(-1);
        waits.push(end ? (end.now - one.last) / RATE : 99);
        const lost = !end || one.got[0].from > one.first + 0.05 * RATE || end.to < one.last - 0.05 * RATE;
        cut += lost;
        split += one.got.length > 1;
        if (!folder) continue;
        // What the recognizer gets, a phrase cut in two put together again as its events would be
        for (const [part, { sound, far }] of one.got.entries()) {
          const file = join(folder, `${noise}-${db}-${s}-${i}-${part}.wav`);
          write(file, sound);
          out.push({ ...one.row, file, place: `${noise}-${db}`, part, far });
        }
        if (!one.got.length) out.push({ ...one.row, file: null, place: `${noise}-${db}`, part: 0 });
      }
    }
    waits.sort((a, b) => a - b);
    const many = waits.length;
    console.log(
      `${noise.padEnd(11)} ${make ? `+${db} dB`.padEnd(7) : '       '} ${shown(waits[many >> 1])} s        ${shown(waits[Math.floor(many * 0.9)])} s | ${shown((100 * waits.filter((one) => one <= 1).length) / many, 0)}%     | ${shown((100 * cut) / many, 0)}% ${shown((100 * split) / many, 0)}% | ${shown(besides / many, 2)} a phrase | ${shown(worked / voiceSeconds, 2)} s a second said`,
    );
  }
}
if (folder) writeFileSync(join(folder, 'index.json'), JSON.stringify(out.filter(({ file }) => file)));
