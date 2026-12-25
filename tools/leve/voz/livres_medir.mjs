// Item L26h: how many of the free phrases (livres.mjs) are understood: as they were written, or as a recognizer heard them.
//   node tools/leve/voz/livres_medir.mjs <pt|en> <ajuste|guarda|conversa> [heard.json] [--all]
// A heard file has rows {i, say, heard, voice, place}. --all also shows the ones that are right.
import { readFileSync } from 'node:fs';
import { meant } from '../../../leve/src/voice/free.ts';
import { LIVRES } from './livres.mjs';

const [lang, group, ...more] = process.argv.slice(2);
const file = more.find((one) => !one.startsWith('--'));
const phrases = LIVRES[lang][group];
const rows = file ? JSON.parse(readFileSync(file, 'utf8')) : phrases.map(({ say }, i) => ({ i, heard: say }));
let right = 0;
const by = {};
for (const { i, heard, voice = '', place = '' } of rows) {
  const { say, written, events } = phrases[i];
  const got = meant(heard, lang, { written, octave: 4, length: '4' }).join(' ');
  const plain = (text) => {
    // (a note with no length said has that of the one before it, which is a quarter at first; and one over the octave worked in is the fifth)
    let length = '4';
    const events = text.split(' ').map((one) => {
      if (one.startsWith('@')) return one;
      length = /^(?:R|[A-G][#bn]*)(\d+\.?)/.exec(one)?.[1] ?? length;
      return one.replace('_', length).replace('@>', '@5').replace('@<', '@3').replace(/([A-G])n/g, '$1');
    });
    if (events.at(-1) === '@duration:4' && events.length > 1) events.pop();
    return events.join(' ');
  };
  const ok = events.some((one) => plain(one) === plain(got));
  right += ok;
  const key = `${voice} ${place}`;
  by[key] ??= [0, 0];
  by[key][0] += ok;
  by[key][1] += 1;
  if (!ok || more.includes('--all')) console.log(`${ok ? 'ok ' : 'NO '}${i} ${say}${file ? `\n      heard ${heard}` : ''}${written.length ? `   (${written.join(' ')})` : ''}\n      ${got || '-'}${ok ? '' : `   not   ${events.join(' // ') || '-'}`}`);
}
console.log(lang, group, `${right} of ${rows.length}`, file ? Object.entries(by).map(([key, [a, b]]) => `${key}: ${a}/${b}`).join(', ') : '');
