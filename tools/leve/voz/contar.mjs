// Item L26a1: scores what ouvir.py heard against frases.mjs, through leve/src/voice/understand.ts.
//   node contar.mjs <pt|en> <heard.json ...> [--voices a,b] [--group treino|prova|conversa] [--show] [--corte: what the app takes for talk writes nothing]
//   node contar.mjs --texto        (the phrases as written, with no recognizer: the interpreter alone)
import { readFileSync } from 'node:fs';
import { FRASES } from './frases.mjs';
import { understand } from '../../../leve/src/voice/understand.ts';
import { compare } from './comparar.mjs';
import { isMusic } from '../../../leve/src/voice/talk.ts';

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
  const cuts = args.includes('--corte') && args.splice(args.indexOf('--corte'), 1);
  const [lang, ...files] = args;
  const rows = files.flatMap((file) => JSON.parse(readFileSync(file, 'utf8'))).filter((row) => row.group !== 'ritmo' && (!voices || voices.some((v) => row.voice.includes(v))) && (!only || row.group === only));
  const table = new Map();
  const isTalk = ({ musica, livre, livre_nota: score, livre_n: count, far }) => cuts && !isMusic({ music: musica.map(([text, score, count]) => ({ text, score, count })), free: { text: livre, score, count } }, far);
  // (a phrase that ruido.mjs saw cut in two is one phrase here)
  const parts = new Map();
  for (const row of rows) if (row.part) parts.get([row.voice, row.place, row.group, row.i, row.speed].join()).push(row);
    else if (row.part === 0) parts.set([row.voice, row.place, row.group, row.i, row.speed].join(), [row]);
  for (const row of rows) {
    if (row.part) continue;
    const all = row.part === 0 ? parts.get([row.voice, row.place, row.group, row.i, row.speed].join()) : [row];
    const { say, events } = FRASES[lang][row.group]?.[row.i] ?? { say: '(human talk)', events: [] };
    const texts = all.map((one) => (isTalk(one) ? '' : one.heard.map(([word]) => word).join(' ')));
    const heard = texts.join(' / ');
    const got = texts.flatMap((text) => (text ? understand(text, lang) : []));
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
