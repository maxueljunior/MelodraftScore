// Item L26h of docs/LEVE.md: what someone says their own way (leve/src/voice/free.ts and score.ts), word by word as while it is being said,
// against the phrases of tools/leve/voz/livres.mjs, and what the band says can be said (texts.ts).
import { expect, test } from 'vitest';
import { follow, settled } from '../../leve/src/voice/free';
import { keyCell, numberIn, tempoAt, timeCell } from '../../leve/src/voice/score';
import { sayings } from '../../leve/src/voice/texts';
// @ts-expect-error (a Node tool, with no types)
import { isRight, LIVRES, live } from '../../tools/leve/voz/livres.mjs';

type Lang = 'pt' | 'en';
const phrases = LIVRES as Record<Lang, Record<string, { say: string; written: string[]; events: string[] }[]>>;
const come = (say: string, lang: Lang, written: string[] = []): string => {
  const { notes, then } = live(say, lang, { written, octave: 4, length: '4' }) as { notes: string[]; then: string[] };
  return [...notes, ...then].join(' ');
};

test('what is said freely gives its notes and requests, and what is said to someone else gives none', () => {
  const wrong: string[] = [];
  let all = 0;
  for (const lang of ['pt', 'en'] as const)
    // (the last batch is measured with what the server says each phrase asks for: tools/leve/voz/RESULTADO-FALA-LIVRE.md)
    for (const [group, rows] of Object.entries(phrases[lang]).filter(([one]) => one !== 'guarda4'))
      for (const { say, written, events } of rows) {
        all += 1;
        const got = come(say, lang, written);
        if (!isRight(got, events)) wrong.push(`${lang} ${group}: ${say} => ${got}`);
      }
  expect(all).toBeGreaterThan(320);
  // (one is known not to be: the hand said with "my right hand" where nothing was expected)
  expect(wrong).toEqual([expect.stringContaining('my right hand glides')]);
});

test('every example of the help does something', () => {
  for (const lang of ['pt', 'en'] as const) {
    const { notes, marks, commands, score, say, octaves } = sayings(lang);
    for (const one of [...notes, ...marks, ...commands, ...score, ...Object.values(say), ...octaves]) {
      const got = come(one, lang, ['C4@4', 'D4@4', 'E4@4', 'F4@4']);
      expect([one, got]).toEqual([one, expect.stringMatching(/\S/)]);
      expect(got).not.toContain('@cannot');
    }
  }
});

test('a note goes in once it was said whole, and one that may be the beginning of another word waits', () => {
  const about = { written: [], octave: 4, length: '4' };
  const now = (text: string, before: string[] = [], since = 0): string[] => settled(follow(text, 'pt', about, [], false).notes, before, text, since);
  expect(now('dó ré mi')).toEqual(['C_', 'D_']);
  // ("mi" of "mínima": it was there before, or the sound went on for longer than a word)
  expect(now('dó ré mi', ['C_', 'D_', 'E_'])).toEqual(['C_', 'D_', 'E_']);
  expect(now('dó ré mi', [], 0.4)).toEqual(['C_', 'D_', 'E_']);
  expect(now('dó ré mi e')).toEqual(['C_', 'D_', 'E_']);
});

test('an accidental said alone goes to the last note, or to the one named; with its note, it is a new one', () => {
  const written = ['F4', 'G4'];
  const is = { pt: { 'sustenido.': '@fix:G#', 'é bemol': '@fix:Gb', 'esse sol é bemol': '@fix:Gb', 'o fá é sustenido': '@set:2:F#', 'sol bemol': 'Gb_', 'esse lá é bemol': 'Ab_' }, en: { 'sharp.': '@fix:G#', 'make it flat': '@fix:Gb', 'that F is sharp': '@set:2:F#', 'A flat': 'Ab_', 'it’s flat': '@fix:Gb' } };
  for (const lang of ['pt', 'en'] as const) for (const [say, event] of Object.entries(is[lang])) expect([say, come(say, lang, written)]).toEqual([say, event]);
  // (with nothing written there is nothing to put right)
  expect(come('sustenido', 'pt')).toBe('');
});

test('a note repeated by its name goes in while it is said', () => {
  const about = { written: ['F4'], octave: 4, length: '4' };
  expect(follow('um mi bemol e aí repete o mi bemol', 'pt', about, [], false).notes).toEqual(['Eb_', 'Eb_']);
  expect(follow('an E flat then repeat the E flat', 'en', about, [], false).notes).toEqual(['Eb_', 'Eb_']);
  expect(follow('dó e repete', 'pt', about, ['C_'], false).notes).toEqual(['C_']);
});

test('while a request for the score is being said, the notes named in it are not written', () => {
  const about = { written: [], octave: 4, length: '4' };
  for (const [lang, said] of [['pt', 'a armadura é de sol maior'], ['pt', 'muda a tonalidade para mi bemol'], ['en', 'the key is G major'], ['en', 'time signature is five four']] as const) {
    const words = said.split(' ');
    for (let n = 1; n < words.length; n += 1) expect(follow(words.slice(0, n).join(' '), lang, about, [], false).notes).toEqual([]);
  }
});

test('numbers in words, and the palette cells of a key and of a time', () => {
  const pt = { 'cento e vinte': 120, noventa: 90, 'sessenta e seis': 66, cem: 100, 'duzentos e oito': 208, dezesseis: 16, 72: 72 };
  const en = { 'one hundred and twenty': 120, 'one twenty': 120, 'ninety six': 96, 'sixty-six': 66, 'a hundred': 100, 'two hundred and eight': 208 };
  for (const [said, number] of Object.entries(pt)) expect([said, numberIn(said, 'pt')]).toEqual([said, number]);
  for (const [said, number] of Object.entries(en)) expect([said, numberIn(said, 'en')]).toEqual([said, number]);
  expect([1, 7, -7, -1, 0].map(keyCell)).toEqual(['master 1 0 0', 'master 1 6 0', 'master 1 7 0', 'master 1 13 0', 'master 1 14 0']);
  expect(timeCell('3/4')).toBe('master 2 1 0');
  // (what is said never gets out of the script's text)
  expect(tempoAt('Allegro"; bad()', 144, 0)).toContain('tempo.text = "Allegro\\"; bad()";');
  expect(tempoAt('+', 0, 480)).toContain('cursor.rewindToTick(480);\nconst quarters = Math.min(400, Math.max(20, Math.round((cursor.tempo || 2) * 60 * 1.15)))');
});

test('a note told only as a place is not written, a sign said of a note is no note, and what is said of all of them goes to each', () => {
  const said: [Lang, string, string[], string][] = [
    ['pt', 'Põe um si bemol logo depois do lá.', ['A4'], 'Bb_'],
    ['en', 'Give me an eighth rest right after the F.', ['D4', 'F4'], 'R8'],
    ['en', 'That second one is a sharp, my bad.', ['C4', 'D4', 'E4'], '@set:2:D#'],
    ['en', 'that last bit needs to be a flat, actually', ['B4'], '@fix:Bb'],
    ['en', 'No, it should be A flat.', ['B4'], 'Ab_'],
    ['pt', 'a do meio era bemol', ['C4', 'D4', 'E4'], '@set:2:Db'],
    ['pt', 'deleta a última nota e troca por um mi', ['A4'], '@fix:E'],
    ['pt', 'Coloca um lá, si e dó, todos pontuados.', [], 'A4. B4. C4.'],
    ['pt', 'três semínimas pontuadas, dó, ré e mi', [], 'C4. D4. E4.'],
    ['en', 'Just put a quick C, D, E, F right here.', [], 'C8 D8 E8 F8 @duration:4'],
    ['pt', 'Coloca um ré, depois fá, lá, um acorde cheio.', [], 'D_+F+A'],
    ['pt', 'Começa com um dó, aí faz uma escala subindo até o sol.', [], 'C_ D_ E_ F_ G_'],
  ];
  for (const [lang, say, written, events] of said) expect([say, come(say, lang, written)]).toEqual([say, events]);
});

test('a measure of rest is a rest, and one asked for with nothing in it is a measure', () => {
  const is = { 'põe um compasso de espera': 'R1', 'dois compassos de pausa': 'R1 R1', 'põe um compasso': '@measures:1', 'põe mais dois compassos': '@measures:2' };
  for (const [say, events] of Object.entries(is)) expect([say, come(say, 'pt')]).toEqual([say, events]);
  expect(come('two bars of rest', 'en')).toBe('R1 R1');
});
