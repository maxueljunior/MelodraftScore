// Item L26h of docs/LEVE.md: what the server says a phrase asks for, and the rules' part in it (leve/src/voice/intent.ts).
import { expect, test } from 'vitest';
import { follow } from '../../leve/src/voice/free';
import { decide, type Kind } from '../../leve/src/voice/intent';

type Lang = 'pt' | 'en';
const come = (say: string, lang: Lang, kind: Kind | undefined, written: string[] = []): string => {
  const about = { written, octave: 4, length: '4' };
  const step = decide(follow(say, lang, about, [], true), kind, say, lang, about);
  return [...step.notes, ...step.then, step.lost ? '(lost)' : '', step.doubt ? '(?)' : ''].filter(Boolean).join(' ');
};

test('what the rules have no words for is done when the server knows what it is', () => {
  const said: [Lang, string, string[], Kind, string][] = [
    ['pt', 'nossa, isso aí tá se arrastando demais', [], ['faster', 0.95], '@tempo:+'],
    ['en', 'this thing is dragging its feet', [], ['faster', 0.95], '@tempo:+'],
    ['en', 'nah, I hate it, get that out of my face', ['C4', 'D4'], ['drop', 0.9], '@drop'],
    ['pt', 'esse aí merecia respirar mais', ['C4', 'D4'], ['longer', 0.9], '@fix:2'],
    ['pt', 'agora faz descer do si pro sol', [], ['run', 0.97], 'B_ A_ G_'],
  ];
  for (const [lang, say, written, kind, event] of said) expect([say, come(say, lang, kind, written)]).toEqual([say, event]);
});

test('what the rules found by its name stays, whatever the server thinks', () => {
  expect(come('dó ré mi', 'pt', ['drop', 0.5])).toBe('C_ D_ E_');
  expect(come('dó ré mi', 'pt', undefined)).toBe('C_ D_ E_');
  expect(come('três por quatro', 'pt', ['undo', 0.9])).toBe('@time:3/4');
  // (the hand, or the octave, was said of the notes that come with it)
  expect(come('na mão esquerda um dó', 'pt', ['low', 0.99])).toBe('@staff:low C_');
  // (a kind this page does not know: the service may be newer)
  expect(come('dó ré mi', 'pt', ['something new', 0.99])).toBe('C_ D_ E_');
});

test('it says it is in doubt when the server is, and that it did not understand when what is asked for cannot be told', () => {
  expect(come('this thing is dragging its feet', 'en', ['faster', 0.5])).toBe('@tempo:+ (?)');
  expect(come('this thing is dragging its feet', 'en', ['faster', 0.3])).toBe('(lost)');
  expect(come('troca aquilo ali', 'pt', ['fix_name', 0.9], ['C4'])).toBe('(lost)');
  // (a note to put right, with none written)
  expect(come('esse aí merecia respirar mais', 'pt', ['longer', 0.9])).toBe('(lost)');
});
