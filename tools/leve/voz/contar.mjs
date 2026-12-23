// Item L26a1: scores what ouvir.py heard against frases.mjs, through leve/src/voice/understand.ts.
//   node contar.mjs <pt|en> <heard.json ...> [--voices a,b] [--group treino|prova|conversa] [--show]
//   node contar.mjs --texto        (the phrases as written, with no recognizer: the interpreter alone)
import { readFileSync } from 'node:fs';
import { FRASES } from './frases.mjs';
import { understand } from '../../../leve/src/voice/understand.ts';
import { compare } from './comparar.mjs';

const spoken = (lang) => (say) => say.toLowerCase().replace(/[.,]/g, '');
const args = process.argv.slice(2);
if (args[0] === '--texto') {
  for (const lang of ['pt', 'en'])
    for (const group of Object.keys(FRASES[lang]))
      for (const { say, events } of FRASES[lang][group]) {
        const got = understand(spoken(lang)(say), lang);
        if (got.join(' ') !== events.join(' ')) console.log(`${lang} ${group}: "${say}"\n   want ${events.join(' ') || '(nothing)'}\n   got  ${got.join(' ') || '(nothing)'}`);
      }
} else if (args.length) {
  const option = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
  const voices = option('--voices')?.split(',');
  const only = option('--group');
  const show = args.includes('--show') && args.splice(args.indexOf('--show'), 1);
  const [lang, ...files] = args;
  const rows = files.flatMap((file) => JSON.parse(readFileSync(file, 'utf8'))).filter((row) => row.group !== 'ritmo' && (!voices || voices.some((v) => row.voice.includes(v))) && (!only || row.group === only));
  const table = new Map();
  for (const row of rows) {
    const { say, events } = FRASES[lang][row.group]?.[row.i] ?? { say: '(human talk)', events: [] };
    const heard = row.heard.map(([word]) => word).join(' ');
    const got = understand(heard, lang);
    const c = compare(events, got);
    for (const key of [`${row.group} ${row.place}`, `${row.group} tudo`]) {
      const t = table.get(key) ?? table.set(key, { right: 0, duration: 0, wrong: 0, missed: 0, extra: 0, notes: 0, phrases: 0, whole: 0, touched: 0 }).get(key);
      for (const k of Object.keys(c)) t[k] += c[k];
      t.notes += events.length;
      t.phrases++;
      t.whole += got.join(' ') === events.join(' ');
      t.touched += got.length > 0;
    }
    if (show && got.join(' ') !== events.join(' ')) console.log(`${row.voice.slice(6)} ${row.speed} ${row.place} | ${say} | heard: ${heard} | want ${events.join(' ')} | got ${got.join(' ')}`);
  }
  const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
  for (const [key, t] of [...table].sort())
    console.log(
      key.startsWith('conversa') || key.startsWith('humana')
        ? `${key.padEnd(16)} ${t.phrases} phrases, ${t.touched} wrote something (${pct(t.touched, t.phrases)}), ${t.extra} notes or commands`
        : `${key.padEnd(16)} right ${pct(t.right, t.notes)}  duration only wrong ${pct(t.duration, t.notes)}  wrong ${pct(t.wrong, t.notes)}  missed ${pct(t.missed, t.notes)}  extra ${pct(t.extra, t.notes)}  whole phrases ${pct(t.whole, t.phrases)}  (${t.notes} notes)`,
    );
}
