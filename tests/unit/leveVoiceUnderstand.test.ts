// Item L26b of docs/LEVE.md: what a dictated phrase means (leve/src/voice/understand.ts), against every phrase of tools/leve/voz/frases.mjs.
import { expect, test } from 'vitest';
import { namesIn } from '../../leve/src/voice/instruments';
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

// Item L26f: how long the notes are, and the rest of the note input
test('a length by itself is of the next notes, and after "não, era" of the last', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  expect(pt('semínima')).toBe('@duration:4');
  expect(pt('agora semicolcheias')).toBe('@duration:16');
  expect(pt('semínima pontuada')).toBe('@duration:4.');
  expect(pt('muda para colcheia, dó ré')).toBe('C8 D8');
  expect(pt('dó ré, muda para colcheia, mi')).toBe('C_ D_ E8');
  expect(pt('não, era colcheia')).toBe('@fix:8');
  expect(pt('não, era dó colcheia')).toBe('@fix:C8');
  expect(pt('semínima, não, colcheia')).toBe('@duration:8');
  // (a general recognizer writes them with numbers)
  expect(understand('32nd notes', 'en')).toEqual(['@duration:32']);
  expect(understand('no, it was an 8th note', 'en')).toEqual(['@fix:8']);
});

test('"ligada" is a tie between notes of one name, a slur between others', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  expect(pt('dó mínima ligada com dó colcheia')).toBe('C2 C8~=');
  expect(pt('semínima dó ligada com colcheia, ré mi')).toBe('C4 C8~= D8 E8');
  expect(pt('dó ligado com ré')).toBe('C_~( D_~)');
  expect(pt('dó ligado')).toBe('C_ C_~=');
});

test('a chord by its name is spelled as it is written', () => {
  const chord = (name: string): string => understand(`acorde de ${name}`, 'pt').join(' ');
  expect(['sol maior', 'si bemol maior', 'mi menor', 'fá menor', 'si maior', 'ré bemol maior'].map(chord)).toEqual(['G_+B+D', 'Bb_+D+F', 'E_+G+B', 'F_+Ab+C', 'B_+D#+F#', 'Db_+F+Ab']);
});

test('the voice and the hand change by themselves or in a phrase', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  expect(pt('mão esquerda, semínimas')).toBe('@staff:low @duration:4');
  expect(pt('dó ré, na mão esquerda, dó')).toBe('C_ D_ @staff:low C_');
  expect(pt('na voz dois, oitava quatro, sol')).toBe('@voice:2 @octave:5 G_');
});

test('what is asked for and the notes after it may come in one breath', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  const en = (text: string): string => understand(text, 'en').join(' ');
  expect(pt('apaga isso dó ré mi')).toBe('@undo C_ D_ E_');
  expect(pt('apaga a última nota sol')).toBe('@drop G_');
  expect(pt('próximo compasso colcheias sol lá si')).toBe('@goto:+ G8 A8 B8');
  expect(pt('vai para o compasso três então dó mi sol')).toBe('@goto:3 C_ E_ G_');
  expect(en('undo that c d e')).toBe('@undo C_ D_ E_');
  expect(en('go to measure three c e g')).toBe('@goto:3 C_ E_ G_');
  expect([en('g a'), en('undo that g a'), en('be a')]).toEqual(['G_ A_', '@undo G_ A_', '']);
  // (the note is the one to be taken out)
  expect([pt('apaga esse sol'), en('delete that c')]).toEqual(['@undo', '@undo']);
});

test('a measure is gone to by any number', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  const en = (text: string): string => understand(text, 'en').join(' ');
  expect(['três', 'doze', 'dezesseis', '16', 'vinte', 'vinte e um', '120'].map((one) => pt(`vai para o compasso ${one}`))).toEqual([3, 12, 16, 16, 20, 21, 120].map((one) => `@goto:${one}`));
  expect(['three', 'sixteen', 'twenty', 'twenty one', '32'].map((one) => en(`go to measure ${one}`))).toEqual([3, 16, 20, 21, 32].map((one) => `@goto:${one}`));
  expect(pt('compasso vinte e três dó ré')).toBe('@goto:23 C_ D_');
});

test('the names of the instruments of a score, for the recognizer to prefer them', () => {
  const score = [['flute', 'Flauta'], ['bb-clarinet', 'Clarinete em Sib'], ['piano', 'Piano'], ['piano', 'Piano'], ['drumset', 'Bateria'], ['', 'Oboé 1']].map(([instrument, name]) => ({ instrument, name }));
  expect(namesIn(score, 'pt')).toEqual(['flauta', 'flautas', 'oboé', 'clarinete', 'clarinetes', 'piano', 'teclado', 'bateria']);
  expect(namesIn(score, 'en')).toEqual(['flute', 'flutes', 'oboe', 'clarinet', 'clarinets', 'piano', 'keyboard', 'drums']);
  expect(namesIn([], 'pt')).toEqual([]);
});

test('an instrument is asked for by its name, its number, or as the next one', () => {
  const pt = (text: string): string => understand(text, 'pt').join(' ');
  const en = (text: string): string => understand(text, 'en').join(' ');
  expect(['vai pro violão', 'no contrabaixo', 'para as flautas', 'muda para a viola', 'volta ao piano'].map(pt)).toEqual(['guitar', 'contrabass', 'flute', 'viola', 'piano'].map((one) => `@part:${one}`));
  expect(['violino um', 'segundo violino', 'primeira flauta', 'instrumento três', 'terceiro instrumento'].map(pt)).toEqual(['@part:violin:1', '@part:violin:2', '@part:flute:1', '@part::3', '@part::3']);
  // (a number of notes is not the instrument's)
  expect(pt('flauta duas colcheias sol lá')).toBe('@part:flute G8 A8');
  expect(pt('dó ré vai para o oboé mi fá')).toBe('C_ D_ @part:oboe E_ F_');
  expect(pt('trompa em semínimas dó sol')).toBe('@part:horn C4 G4');
  expect(['switch to the clarinet', 'in the bass', 'go back to the piano', 'first violin', 'trumpet two', 'to the next instrument'].map(en)).toEqual(['clarinet', 'bass', 'piano', 'violin:1', 'trumpet:2', '+'].map((one) => `@part:${one}`));
  expect(en('cello eighth notes c g')).toBe('@part:cello C8 G8');
});
