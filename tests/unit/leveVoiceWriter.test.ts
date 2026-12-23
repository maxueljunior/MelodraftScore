// Item L26c of docs/LEVE.md: the octave one dictates in (leve/src/voice/writer.ts), with a score that only keeps its notes.
import { expect, test } from 'vitest';
import { understand } from '../../leve/src/voice/understand';
import { Writer } from '../../leve/src/voice/writer';

function dictation() {
  let steps: string[][] = [[]];
  const octaves: number[] = [];
  const drawn: number[] = [];
  const now = (): string[] => steps.at(-1)!;
  const writer = new Writer(
    {
      act: async (code, args) => {
        const note = /^note-([a-g])$/.exec(code);
        if (note) steps.push([...now(), note[1].toUpperCase() + args]);
        if (code.startsWith('pitch-')) steps.push([...now().slice(0, -1), now().at(-1)!.replace(/\d/, (n) => String(Number(n) + (code === 'pitch-up-octave' ? 1 : -1)))]);
        return true;
      },
      checked: () => ['note-input', 'pad-note-4'],
      pitch: () => (now().length ? 60 : null),
      place: () => steps.length,
      edits: () => 0,
      undo: async () => void (steps = steps.slice(0, -1)),
      goTo: async () => {},
      spot: async () => null,
      play: () => {},
    },
    { wrote: (note) => drawn.push(note.steps[0].step), fixed: (note) => drawn.push(note.steps[0].step), tookBack: () => {}, moved: () => {}, octave: (octave) => octaves.push(octave) },
  );
  return { writer, octaves, drawn, say: (text: string) => writer.write(understand(text, 'pt')), score: () => now().join(' ') };
}

test('every note stays in the octave chosen, whatever the leap, until it changes', async () => {
  const { say, score, writer } = dictation();
  await say('dó si dó sol');
  expect(score()).toBe('C4 B4 C4 G4');
  await say('oitava dois');
  await say('sol dó si');
  expect(score()).toBe('C4 B4 C4 G4 G3 C3 B3');
  await say('dó quatro');
  expect([score(), writer.octave]).toEqual(['C4 B4 C4 G4 G3 C3 B3', 5]);
});

test('the octave changes in the middle of a phrase, and for the notes after it', async () => {
  const { say, score } = dictation();
  await say('dó ré mi oitava quatro fá sol');
  await say('lá');
  await say('na oitava do dó dois dó ré');
  expect(score()).toBe('C4 D4 E4 F5 G5 A5 C3 D3');
});

test('a note is said to be of another octave, and the next phrase goes back', async () => {
  const { say, score, writer } = dictation();
  await say('si uma oitava acima');
  await say('dó ré mi fá sol lá si dó quatro');
  await say('dó grave');
  await say('sol quatro lá');
  await say('mi');
  expect(score()).toBe('B5 C4 D4 E4 F4 G4 A4 B4 C5 C3 G5 A5 E4');
  expect(writer.octave).toBe(4);
});

test('what changed the octave is taken back with it, unless it was changed by hand since', async () => {
  const { say, score, writer } = dictation();
  await say('oitava quatro dó ré');
  expect([score(), writer.octave]).toEqual(['C5 D5', 5]);
  await say('apaga isso');
  expect([score(), writer.octave]).toEqual(['', 4]);
  await say('oitava cinco');
  await say('apaga isso');
  expect(writer.octave).toBe(4);
  await say('oitava quatro dó');
  writer.work(2);
  await say('apaga isso');
  expect([score(), writer.octave]).toEqual(['', 2]);
});

test('a note put right stays in the octave it was in', async () => {
  const { say, score } = dictation();
  await say('lá si oitava quatro');
  await say('não era sol');
  expect(score()).toBe('A4 G4');
  await say('não era sol uma oitava acima');
  expect(score()).toBe('A4 G6');
  await say('dó');
  await say('uma oitava acima');
  expect(score()).toBe('A4 G6 C6');
  await say('não era ré');
  expect(score()).toBe('A4 G6 D5');
});

test('with no note to move, an octave up is where the notes go; the ends are held', async () => {
  const { say, writer, octaves } = dictation();
  await say('uma oitava acima');
  await say('uma oitava acima');
  expect(octaves).toEqual([5, 6]);
  writer.work(12);
  expect(writer.octave).toBe(8);
});

test('the staff here draws every octave within its reach', async () => {
  const { say, drawn } = dictation();
  // Steps from the lowest line, 0: with a bass clef that is a G, with a treble clef an E. The middle C, "dó 3", is on the line under the treble one
  for (const octave of ['um', 'dois', 'três', 'quatro', 'cinco']) await say(`oitava ${octave} dó`);
  expect(drawn).toEqual([-4, 3, -2, 5, 5]);
  // (and in the bass clef it is on the line over the staff)
  await say('oitava dois sol');
  await say('dó três');
  await say('oitava dois');
  await say('si, dó três');
  expect(drawn.slice(-2)).toEqual([9, 10]);
});
