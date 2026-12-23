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

// Item L26c: the octave
test('a phrase says the octave of its notes, of one note, or of all from there on', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  // As the recognizer writes it, or a general one
  expect(pt('dó 5')).toBe('@octave:6');
  expect(pt('lá, si, dó 5')).toBe('A_ B_ C_@6');
  expect(pt('dó, ré, oitava 3, mi')).toBe('C_ D_ @octave:4 E_');
  expect(pt('dó central')).toBe('@octave:4');
  expect(pt('muda para o dó cinco')).toBe('@octave:6');
  // The middle C is "dó 3" in Brazil and C4 in English; the events have MuseScore's number
  expect(pt('oitava três dó')).toBe('@octave:4 C_');
  expect(pt('terceira oitava')).toBe('@octave:4');
  expect(pt('sol dois')).toBe('G_@3');
  expect(understand('octave four c', 'en')).toEqual(['@octave:4', 'C_']);
  // "Mi uma" sounds like "mínima"; with a note before, it is one
  expect(pt('mínima oitava abaixo')).toBe('E_@<');
  expect(pt('não era mínima oitava acima')).toBe('@fix:E@>');
  // A number of notes is no octave
  expect(pt('três colcheias dó ré mi')).toBe('C8 D8 E8');
  expect(pt('sol três colcheias lá si dó')).toBe('G_ A8 B8 C8');
  expect(pt('dó de dois tempos')).toBe('C2');
  expect(understand('c d e octave five f g', 'en')).toEqual(['C_', 'D_', 'E_', '@octave:5', 'F_', 'G_']);
  expect(understand('b an octave up', 'en')).toEqual(['B_@>']);
  expect(understand('g in octave up', 'en')).toEqual(['G_@>']);
  expect(understand('eight notes c d', 'en')).toEqual(['C8', 'D8']);
  expect(understand('middle c', 'en')).toEqual(['@octave:4']);
});
