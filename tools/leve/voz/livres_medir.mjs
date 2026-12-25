// Item L26h: how many of the free phrases (livres.mjs) are understood: as they were written, or as a recognizer heard them.
//   node tools/leve/voz/livres_medir.mjs <pt|en> <ajuste|guarda|guarda2|conversa|partitura> [heard.json] [--all]
// A heard file has rows {i, say, heard, voice, place}. --all also shows the ones that are right. Each phrase comes word by word, as while it
// is being said; what went in the score and had to come out again is counted too.
import { readFileSync } from 'node:fs';
import { isRight, LIVRES, live } from './livres.mjs';

const [lang, group, ...more] = process.argv.slice(2);
const file = more.find((one) => !one.startsWith('--'));
const phrases = LIVRES[lang][group];
const rows = file ? JSON.parse(readFileSync(file, 'utf8')) : phrases.map(({ say }, i) => ({ i, heard: say }));
let right = 0;
const by = {};
let out = 0;
const doubts = { right: 0, wrong: 0, lost: 0 };
for (const { i, heard, voice = '', place = '' } of rows) {
  const { say, written, events } = phrases[i];
  const { notes, then, doubt, lost, back } = live(heard, lang, { written, octave: 4, length: '4' });
  const got = [...notes, ...then].join(' ');
  out += back;
  const ok = isRight(got, events);
  right += ok;
  if (doubt) doubts[ok ? 'right' : 'wrong'] += 1;
  if (lost) doubts.lost += 1;
  const key = `${voice} ${place}`;
  by[key] ??= [0, 0];
  by[key][0] += ok;
  by[key][1] += 1;
  if (!ok || more.includes('--all')) console.log(`${ok ? 'ok ' : 'NO '}${i} ${say}${file ? `\n      heard ${heard}` : ''}${written.length ? `   (${written.join(' ')})` : ''}\n      ${got || '-'}${doubt ? ' (?)' : ''}${ok ? '' : `   not   ${events.join(' // ') || '-'}`}`);
}
console.log(lang, group, `${right} of ${rows.length}, notes taken out ${out}, in doubt ${doubts.right} right and ${doubts.wrong} wrong, lost ${doubts.lost}`, file ? Object.entries(by).map(([key, [a, b]]) => `${key}: ${a}/${b}`).join(', ') : '');
