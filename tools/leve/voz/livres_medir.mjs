// Item L26h: how many of the free phrases (livres.mjs) are understood: as they were written, or as a recognizer heard them.
//   node tools/leve/voz/livres_medir.mjs <pt|en> <ajuste|guarda|conversa> [heard.json] [--all]
// A heard file has rows {i, say, heard, voice, place}. --all also shows the ones that are right. Each phrase comes word by word, as while it
// is being said; what went in the score and had to come out again is counted too.
import { readFileSync } from 'node:fs';
import { follow, settled } from '../../../leve/src/voice/free.ts';
import { LIVRES } from './livres.mjs';

const [lang, group, ...more] = process.argv.slice(2);
const file = more.find((one) => !one.startsWith('--'));
const phrases = LIVRES[lang][group];
const rows = file ? JSON.parse(readFileSync(file, 'utf8')) : phrases.map(({ say }, i) => ({ i, heard: say }));
let right = 0;
const by = {};
let out = 0;
const doubts = { right: 0, wrong: 0, lost: 0 };
/** A phrase as it is said: what it comes to, whether it was in doubt, and how many notes were written and taken out again. */
function live(heard, about) {
  const words = heard.split(' ');
  let mine = [];
  let before = [];
  let back = 0;
  const cut = (to) => {
    let same = 0;
    while (same < mine.length && mine[same] === to[same]) same += 1;
    back += mine.slice(same).filter((one) => !one.startsWith('@')).length;
    mine = to;
  };
  for (let n = 1; n < words.length; n += 1) {
    const { notes } = follow(words.slice(0, n).join(' '), lang, about, mine, false);
    if (notes !== mine) cut(settled(notes, before));
    before = notes;
  }
  const whole = follow(heard, lang, about, mine, true);
  cut(whole.notes);
  return { ...whole, back };
}
for (const { i, heard, voice = '', place = '' } of rows) {
  const { say, written, events } = phrases[i];
  const { notes, then, doubt, lost, back } = live(heard, { written, octave: 4, length: '4' });
  const got = [...notes, ...then].join(' ');
  out += back;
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
  if (doubt) doubts[ok ? 'right' : 'wrong'] += 1;
  if (lost) doubts.lost += 1;
  const key = `${voice} ${place}`;
  by[key] ??= [0, 0];
  by[key][0] += ok;
  by[key][1] += 1;
  if (!ok || more.includes('--all')) console.log(`${ok ? 'ok ' : 'NO '}${i} ${say}${file ? `\n      heard ${heard}` : ''}${written.length ? `   (${written.join(' ')})` : ''}\n      ${got || '-'}${doubt ? ' (?)' : ''}${ok ? '' : `   not   ${events.join(' // ') || '-'}`}`);
}
console.log(lang, group, `${right} of ${rows.length}, notes taken out ${out}, in doubt ${doubts.right} right and ${doubts.wrong} wrong, lost ${doubts.lost}`, file ? Object.entries(by).map(([key, [a, b]]) => `${key}: ${a}/${b}`).join(', ') : '');
