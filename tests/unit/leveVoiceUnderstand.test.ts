// Item L26b of docs/LEVE.md: what a dictated phrase means (leve/src/voice/understand.ts), against every phrase of tools/leve/voz/frases.mjs.
import { expect, test } from 'vitest';
import { understand } from '../../leve/src/voice/understand';
// @ts-expect-error (a Node tool, with no types)
import { FRASES } from '../../tools/leve/voz/frases.mjs';

const phrases = FRASES as Record<'pt' | 'en', Record<string, { say: string; events: string[] }[]>>;

test('every phrase gives its notes and commands', () => {
  for (const lang of ['pt', 'en'] as const)
    for (const { say, events } of Object.values(phrases[lang]).flat()) expect([say, ...understand(say.toLowerCase().replace(/[.,]/g, ''), lang)]).toEqual([say, ...events]);
});

test('a duration said of one note is of the last one, said of many is of them all', () => {
  expect(understand('dó dó sol sol lá lá sol mínima', 'pt')).toEqual(['C_', 'C_', 'G_', 'G_', 'A_', 'A_', 'G2']);
  expect(understand('sol lá si colcheias', 'pt')).toEqual(['G8', 'A8', 'B8']);
  expect(understand('c c g g half note', 'en')).toEqual(['C_', 'C_', 'G_', 'G2']);
  expect(understand('c c g g half notes', 'en')).toEqual(['C2', 'C2', 'G2', 'G2']);
  expect(understand('acorde de dó mi sol mínima', 'pt')).toEqual(['C2+E+G']);
});

test('the score is asked for by its name too, and plays from its start', () => {
  for (const say of ['toca', 'toca a partitura', 'toca a música']) expect(understand(say, 'pt')).toEqual(['@start']);
  for (const say of ['play', 'play the score', 'play the song']) expect(understand(say, 'en')).toEqual(['@start']);
  expect(understand('toca desde aqui', 'pt')).toEqual(['@play']);
  expect(understand('play from here', 'en')).toEqual(['@play']);
});
