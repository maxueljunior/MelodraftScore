// Item L26c of docs/LEVE.md: the octave one dictates in (leve/src/voice/writer.ts), with a score that only keeps its notes.
import { describe, expect, test } from 'vitest';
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
      input: () => ({ track: 0, tick: now().length, measure: 1 }),
      go: async () => true,
      point: async () => true,
      staves: async () => [],
      measure: () => 1,
      spot: async () => null,
      play: () => {},
    },
    { wrote: (note) => drawn.push(note.steps[0].step), fixed: (note) => drawn.push(note.steps[0].step), tookBack: () => {}, moved: () => {}, octave: (octave) => octaves.push(octave), length: () => {} },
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

test('what is asked for in the same breath as the notes, or as an octave, is of what was there before', async () => {
  const { say, score, writer } = dictation();
  await say('dó ré mi');
  await say('fá sol');
  await say('apaga isso lá si');
  expect(score()).toBe('C4 D4 E4 A4 B4');
  await say('oitava quatro agora apaga isso');
  expect([score(), writer.octave]).toEqual(['C4 D4 E4', 5]);
  // (what was said with it is a phrase of its own)
  await say('apaga a última nota sol lá');
  expect(score()).toBe('C4 D4 G5 A5');
  await say('apaga isso');
  expect(score()).toBe('C4 D4');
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

// Item L26f: the rest of the note input. A score that keeps how its notes are too: "C4:8" a quaver, "." staccato, ">" an accent,
// "(" and ")" a slur, "~" tied to the one before, "[3" where a triplet begins, "|2" in the second voice, "_" on the left hand's staff
function whole(lang: 'pt' | 'en' = 'pt') {
  let steps: { notes: string[]; pad: number }[] = [{ notes: [], pad: 4 }];
  const bar = { pad: 4, dot: false, voice: 1, low: false, slur: false, marks: '', sharp: '' };
  const signs: Record<string, string> = { sharp: '#', flat: 'b', nat: 'n', sharp2: '##', flat2: 'bb' };
  const marks: Record<string, string> = { 'add-staccato': '.', 'add-sforzato': '>', 'add-tenuto': '-', 'add-marcato': '^' };
  let measure = 1;
  const now = (): string[] => steps.at(-1)!.notes;
  const put = (notes: string[]): void => void steps.push({ notes, pad: bar.pad });
  const length = (): string => `${bar.pad}${bar.dot ? 'd' : ''}`;
  const lengths: string[] = [];
  const writer = new Writer(
    {
      act: async (code, args) => {
        const pad = /^pad-note-(\d+)$/.exec(code);
        const note = /^note-([a-g])$/.exec(code);
        const more = /^chord-([a-g])$/.exec(code);
        if (pad) Object.assign(bar, { pad: Number(pad[1]), dot: false });
        else if (code === 'pad-dot') bar.dot = !bar.dot;
        else if (note) {
          put([...now(), `${note[1].toUpperCase()}${bar.sharp}${args}:${length()}${bar.marks}${bar.voice > 1 ? `|${bar.voice}` : ''}${bar.low ? '_' : ''}`]);
          bar.sharp = '';
        } else if (more) {
          put([...now().slice(0, -1), `${now().at(-1)}+${more[1].toUpperCase()}${bar.sharp}`]);
          bar.sharp = '';
        } else if (code === 'rest') put([...now(), `R:${length()}`]);
        else if (code in signs) bar.sharp = bar.sharp === signs[code] ? '' : signs[code];
        else if (code in marks) bar.marks = bar.marks.includes(marks[code]) ? bar.marks.replace(marks[code], '') : bar.marks + marks[code];
        else if (code === 'tie') put([...now(), `${now().at(-1)!.split(':')[0]}:${length()}~`]);
        else if (code === 'add-slur') {
          bar.slur = !bar.slur;
          put([...now().slice(0, -1), `${now().at(-1)}${bar.slur ? '(' : ')'}`]);
        } else if (code.startsWith('voice-')) bar.voice = Number(code.slice(6));
        else if (code.endsWith('plet')) put([...now(), `[${{ duplet: 2, triplet: 3, quintuplet: 5, sextuplet: 6 }[code]}:${length()}`]);
        return true;
      },
      checked: () => [
        'note-input',
        `pad-note-${bar.pad}`,
        `voice-${bar.voice}`,
        ...(bar.dot ? ['pad-dot'] : []),
        ...Object.keys(signs).filter((code) => signs[code] === bar.sharp),
        ...Object.keys(marks).filter((code) => bar.marks.includes(marks[code])),
      ],
      pitch: () => (now().length ? 60 : null),
      place: () => steps.length,
      edits: () => 0,
      // (as the engine: the input takes the length of the note it goes back to)
      undo: async () => {
        steps = steps.slice(0, -1);
        Object.assign(bar, { pad: steps.at(-1)!.pad, dot: false });
      },
      input: () => ({ track: (bar.low ? 4 : 0) + bar.voice - 1, tick: 1000 * measure + now().length, measure }),
      go: async (to) => {
        if ('measure' in to) {
          if (to.measure > 32) return false;
          measure = to.measure;
        }
        Object.assign(bar, { low: to.track > 3, voice: (to.track % 4) + 1 });
        return true;
      },
      point: async () => false,
      staves: async () => [0, 0].map((part) => ({ part, name: 'Piano', instrument: 'piano', shown: true })),
      measure: () => measure,
      spot: async () => null,
      play: () => {},
    },
    { wrote: () => {}, fixed: () => {}, tookBack: () => {}, moved: () => {}, octave: () => {}, length: ({ duration, dots }) => lengths.push(`${duration}${dots ? '.' : ''}`) },
  );
  return { writer, bar, lengths, say: (text: string) => writer.write(understand(text, lang)), score: () => now().join(' '), measure: () => measure };
}

test('a length said by itself is that of the next notes, until another', async () => {
  const { say, score, writer, lengths } = whole();
  await say('semicolcheia');
  await say('dó ré');
  await say('muda para semínima pontuada');
  await say('mi');
  await say('fá sol, muda para mínima');
  await say('lá');
  expect(score()).toBe('C4:16 D4:16 E4:4d F4:4d G4:4d A4:2');
  expect(lengths).toEqual(['16', '4.', '2']);
  // Taken back with what followed, one phrase at a time
  await say('apaga isso');
  await say('apaga isso');
  expect([score(), writer.length]).toEqual(['C4:16 D4:16 E4:4d', { duration: 4, dots: 1 }]);
});

test('a length put right is that of the last note, or of all its phrase', async () => {
  const { say, score } = whole();
  await say('dó ré mi');
  await say('não, era colcheia');
  expect(score()).toBe('C4:4 D4:4 E4:8');
  await say('não, eram semicolcheias');
  expect(score()).toBe('C4:16 D4:16 E4:16');
  await say('não, era fá mínima');
  expect(score()).toBe('C4:16 D4:16 F4:2');
});

test('the toolbar changed by hand is seen, and keeps its length', async () => {
  const { say, score, writer, bar } = whole();
  await say('dó');
  bar.pad = 8;
  expect([writer.look(), writer.length.duration, writer.look()]).toEqual([true, 8, false]);
  await say('ré');
  expect(score()).toBe('C4:4 D4:8');
});

test('articulations are of the notes they are said of, and leave the toolbar as it was', async () => {
  const { say, score, bar } = whole();
  await say('dó ré em staccato');
  await say('mi com acento, fá');
  expect([score(), bar.marks]).toEqual(['C4:4. D4:4. E4:4> F4:4', '']);
  await say('staccato');
  expect(score()).toBe('C4:4. D4:4. E4:4.> F4:4.');
  // (one the person turned on by hand stays)
  bar.marks = '-';
  await say('sol lá com acento');
  expect([score(), bar.marks]).toEqual(['C4:4. D4:4. E4:4.> F4:4. G4:4- A4:4->', '-']);
});

test('notes are tied, and slurred', async () => {
  const { say, score } = whole();
  await say('dó mínima ligada com uma colcheia');
  await say('ré mi fá ligadas');
  expect(score()).toBe('C4:2 C4:8~ D4:8( E4:8 F4:8)');
  await say('sol lá');
  await say('liga essas notas');
  await say('prolonga');
  expect(score()).toBe('C4:2 C4:8~ D4:8( E4:8 F4:8) G4:8( A4:8) A4:8~');
});

test('tuplets share the time of fewer notes', async () => {
  const { say, score } = whole();
  await say('tercina de colcheias dó ré mi');
  await say('quintina de semicolcheias dó ré mi fá sol');
  await say('duína de colcheias lá si');
  expect(score()).toBe('[3:4 C4:8 D4:8 E4:8 [5:4 C4:16 D4:16 E4:16 F4:16 G4:16 [2:4d A4:8 B4:8');
});

test('accidentals are written as they are said, whatever is on in the toolbar', async () => {
  const { say, score, bar } = whole();
  await say('fá bequadro dó dobrado sustenido si dobrado bemol');
  expect(score()).toBe('Fn4:4 C##4:4 Bbb4:4');
  bar.sharp = '#';
  await say('sol sustenido');
  bar.sharp = '#';
  await say('lá');
  expect(score()).toBe('Fn4:4 C##4:4 Bbb4:4 G#4:4 A4:4');
});

test('a chord is said by its notes, or by its name', async () => {
  const { say, score } = whole();
  await say('acorde de ré maior');
  await say('acorde de dó menor mínima');
  await say('acorde de fá sustenido maior');
  expect(score()).toBe('D4:4+F#+A C4:2+Eb+G F#4:2+A#+C#');
});

test('the last note alone is deleted, and the phrase goes on', async () => {
  const { say, score } = whole();
  await say('dó ré mi');
  await say('apaga a última nota');
  expect(score()).toBe('C4:4 D4:4');
  await say('não, era si');
  expect(score()).toBe('C4:4 B4:4');
  await say('apaga isso');
  expect(score()).toBe('');
});

test('each voice and each hand has its notes; a hand keeps its octave', async () => {
  const { say, score, writer, bar } = whole();
  await say('dó');
  await say('mão esquerda, sol');
  await say('voz dois, ré');
  await say('voz um');
  await say('mão direita');
  await say('mi');
  expect(score()).toBe('C4:4 G3:4_ D3:4|2_ E4:4');
  await say('mão esquerda');
  await say('apaga isso');
  expect([bar.low, writer.octave]).toEqual([false, 4]);
});

test('one measure on and one back', async () => {
  const { say, measure } = whole();
  await say('vai para o compasso cinco');
  await say('próximo compasso');
  expect(measure()).toBe(6);
  await say('compasso anterior');
  await say('compasso anterior');
  expect(measure()).toBe(4);
  await say('volta para o começo');
  expect(await say('compasso anterior')).toBe(false);
});

test('the length, the voice and the hand go on in another measure', async () => {
  const { say, score } = whole();
  await say('mão esquerda');
  await say('voz dois');
  await say('mínima pontuada');
  await say('sol');
  await say('próximo compasso');
  await say('lá');
  await say('vai para o compasso nove dó');
  expect(score()).toBe('G3:2d|2_ A3:2d|2_ C3:2d|2_');
});

test('a measure the score does not have is not gone to, and the notes said with it are not written', async () => {
  const { say, measure, score } = whole();
  await say('vai para o compasso trinta e dois');
  await say('sol');
  expect([await say('próximo compasso lá'), await say('vai para o compasso 150 dó ré')]).toEqual([false, false]);
  expect([score(), measure()]).toEqual(['G4:4', 32]);
});

test('the same is said in English', async () => {
  const { say, score } = whole('en');
  await say('sixteenth notes');
  await say('c d e slurred');
  await say('in the left hand g with an accent');
  await say('a c major chord');
  await say('half note b tied to a quarter note');
  expect(score()).toBe('C4:16( D4:16 E4:16) G3:16>_ C3:16_+E+G B3:2_ B3:4~');
});

test('a phrase is sketched as it would be written, and nothing is', async () => {
  const { say, score, writer } = whole();
  await say('oitava dois semicolcheia');
  const sketch = (text: string): string[] => writer.sketch(understand(text, 'pt')).map(({ word, duration, dots, steps }) => `${word} ${duration}${dots ? '.' : ''} ${steps.map(({ step }) => step).join('+')}`);
  // (steps from the lowest line, as the bass clef has it)
  expect(sketch('dó mi mínima pontuada')).toEqual(['dó 16 3', 'mi 2. 5']);
  expect(sketch('sol oitava três dó')).toEqual(['sol 16 7', 'dó 16 -2']);
  expect(sketch('acorde de dó maior')).toEqual(['dó mi sol 16 3+5+7']);
  expect(sketch('não era colcheia')).toEqual([]);
  expect([score(), writer.length.duration, writer.octave]).toEqual(['', 16, 3]);
});

// Item L26g: where the notes go in each staff. A score of quarters, each at its place: "C4 D4 . F4", a dot where nothing was put
const PARTS = { piano: ['piano', 'piano'], duo: ['flute', 'oboe'], quartet: ['violins', 'violins', 'viola', 'violoncello'] };
function staves(kind: keyof typeof PARTS, measures = 32) {
  type State = { notes: Map<string, string>; track: number; tick: number; long: number };
  let steps: State[] = [{ notes: new Map(), track: 0, tick: 0, long: measures }];
  let edits = 0;
  let on = false;
  let selected: { track: number; tick: number } = { track: 0, tick: 0 };
  const now = (): State => steps.at(-1)!;
  /** Where the input is, which moves with no step of Undo's. */
  let input = { track: 0, tick: 0 };
  const writer = new Writer(
    {
      act: async (code, args) => {
        const note = /^note-([a-g])$/.exec(code);
        if (note || code === 'rest') {
          const { track, tick } = input;
          steps.push({ ...now(), notes: new Map(now().notes).set(`${track}:${tick}`, note ? note[1].toUpperCase() + args : 'R'), track, tick });
          selected = { track, tick };
          // (as the score's, it stays at the end)
          input = { track, tick: Math.min(tick + 1, now().long * 4 - 1) };
          edits += 1;
        } else if (code === 'append-measure') {
          steps.push({ ...now(), ...input, long: now().long + 1 });
          edits += 1;
        } else if (code === 'note-input') {
          on = !on;
          if (on) input = selected;
        }
        return true;
      },
      checked: () => [...(on ? ['note-input'] : []), 'pad-note-4', `voice-${(input.track % 4) + 1}`],
      pitch: () => (steps.length > 1 ? 60 : null),
      place: () => steps.length - 1,
      edits: () => edits,
      undo: async () => {
        const { track, tick } = steps.pop()!;
        input = selected = { track, tick };
        edits += 1;
      },
      input: () => (on ? { ...input, measure: Math.floor(input.tick / 4) + 1 } : null),
      go: async (to) => {
        if (!('tick' in to) && to.measure > now().long) return false;
        input = selected = { track: to.track, tick: 'tick' in to ? to.tick : (to.measure - 1) * 4 };
        return true;
      },
      point: async (_, x, y) => {
        input = selected = { track: y * 4, tick: x };
        return true;
      },
      staves: async () => PARTS[kind].map((instrument, i) => ({ part: kind === 'piano' ? 0 : i, name: instrument, instrument, shown: true })),
      measure: () => Math.floor(selected.tick / 4) + 1,
      spot: async () => null,
      play: () => {},
    },
    { wrote: () => {}, fixed: () => {}, tookBack: () => {}, moved: () => {}, octave: () => {}, length: () => {} },
  );
  const line = (track: number): string => {
    const at = [...now().notes].flatMap(([key, note]) => (key.startsWith(`${track}:`) ? [[Number(key.split(':')[1]), note] as const] : []));
    const end = Math.max(-1, ...at.map(([tick]) => tick));
    return Array.from({ length: end + 1 }, (_, tick) => at.find(([one]) => one === tick)?.[1] ?? '.').join(' ');
  };
  return {
    writer,
    say: (text: string, lang: 'pt' | 'en' = 'pt') => writer.write(understand(text, lang)),
    staff: (n: number, voice = 1) => line(n * 4 + voice - 1),
    /** By hand: the note input ended, Undo pressed. */
    escape: () => void (on = false),
    undo: () => {
      const { track, tick } = steps.pop()!;
      input = selected = { track, tick };
      edits += 1;
    },
  };
}

test('the other hand begins where the passage began, and each goes on from where it stopped', async () => {
  const { say, staff, writer } = staves('piano');
  await say('dó ré mi fá sol lá si');
  await say('mão esquerda');
  await say('dó sol');
  await say('mão direita');
  await say('dó quatro ré quatro');
  await say('clave de fá, mi');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 E4 F4 G4 A4 B4 C5 D5', 'C3 G3 E3']);
  expect(writer.octave).toBe(3);
  // (another voice of it too, from where the passage began)
  await say('voz dois, si lá');
  await say('voz um, ré');
  expect([staff(1), staff(1, 2)]).toEqual(['C3 G3 E3 D3', 'B3 A3']);
});

test('a hand and a measure in one breath leave the other hand its octave', async () => {
  const { say, staff, writer } = staves('piano');
  await say('dó ré');
  await say('mão esquerda, no compasso três, dó sol');
  expect(writer.octave).toBe(3);
  await say('mão direita, lá');
  expect([staff(0), staff(1), writer.octave]).toEqual(['C4 D4 . . . . . . A4', '. . . . . . . . C3 G3', 4]);
  // (nor does taking something back and going on, all at once)
  await say('mão esquerda');
  await say('apaga isso dó');
  await say('mão esquerda mi');
  expect([staff(0), staff(1), writer.octave]).toEqual(['C4 D4 . . . . . . A4 C4', '. . . . . . . . C3 G3 E3', 3]);
});

test('what the score does not have is refused, and nothing moves', async () => {
  const { say, staff, writer } = staves('duo');
  await say('dó ré mi fá sol');
  expect([await say('mão esquerda'), writer.refused]).toEqual([false, '@staff:low']);
  expect([await say('vai para o violino, lá si'), writer.refused]).toEqual([false, '@part:violin']);
  expect([await say('instrumento anterior'), writer.refused]).toEqual([false, '@part:-']);
  await say('lá');
  expect([staff(0), staff(1), writer.refused]).toEqual(['C4 D4 E4 F4 G4 A4', '', '']);
  // (the notes said before it are written)
  expect([await say('si, mão esquerda, dó'), writer.refused]).toEqual([true, '@staff:low']);
  expect(staff(0)).toBe('C4 D4 E4 F4 G4 A4 B4');
});

test('instruments by their name, their place, and the next one', async () => {
  const { say, staff, writer } = staves('quartet');
  await say('dó ré mi');
  await say('segundo violino, sol lá');
  await say('vai para a viola');
  await say('dó');
  expect(writer.octave).toBe(4);
  await say('próximo instrumento');
  // (a low one begins under the middle C)
  await say('sol');
  await say('violino um');
  await say('fá');
  await say('go to the cello', 'en');
  await say('f b', 'en');
  await say('instrumento dois si');
  expect([0, 1, 2, 3].map((n) => staff(n))).toEqual(['C4 D4 E4 F4', 'G4 A4 B4', 'C4', 'G3 F3 B3']);
  expect(await say('próximo instrumento')).toBe(true);
  expect(await say('instrumento cinco')).toBe(false);
});

test('a measure gone to is where every staff goes on, unless it is past it', async () => {
  const { say, staff } = staves('duo');
  await say('dó ré');
  await say('vai para o compasso dois, mi');
  await say('oboé, sol');
  await say('vai para o compasso um, lá si');
  await say('flauta, fá');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 . . E4 F4', 'A4 B4 . . G4']);
  // (in one breath it is the measure of that staff, even one it is past)
  await say('vai para o oboé compasso um sol');
  await say('vai para o compasso três flauta lá');
  await say('vai para o compasso três no oboé si');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 . . E4 F4 . . A4', 'G4 B4 . . G4 . . . B4']);
  // (the next measure is from where they were)
  await say('próximo compasso flauta sol');
  expect(staff(0)).toBe('C4 D4 . . E4 F4 . . A4 . . . G4');
  expect([await say('violino compasso um dó'), await say('oboé compasso 99 dó')]).toEqual([false, false]);
  // (nothing moved)
  await say('ré');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 . . E4 F4 . . A4 . . . G4 D4', 'G4 B4 . . G4 . . . B4']);
});

test('what is taken back or put right after a change of staff is where it was written, and the notes go on where they were going', async () => {
  const { say, staff, writer } = staves('piano');
  await say('dó ré mi');
  await say('mão esquerda');
  await say('não, era fá');
  expect(staff(0)).toBe('C4 D4 F4');
  await say('dó sol');
  expect([staff(0), staff(1), writer.octave]).toEqual(['C4 D4 F4', 'C3 G3', 3]);
  await say('mão direita');
  await say('apaga a última nota');
  await say('lá');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 F4 A4', 'C3']);
  // (one thing said after another)
  await say('apaga isso');
  await say('mi');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 F4 E4', 'C3']);
  await say('mão esquerda');
  await say('apaga isso');
  await say('si');
  expect(staff(0)).toBe('C4 D4 F4 E4 B4');
  await say('mão esquerda ré');
  expect(staff(1)).toBe('C3 D3');
});

test('a phrase taken back that went to another staff leaves both as they were', async () => {
  const { say, staff, writer } = staves('piano');
  await say('oitava quatro dó ré');
  await say('mão esquerda dó ré');
  await say('apaga isso');
  expect(writer.octave).toBe(5);
  await say('mi');
  await say('mão esquerda sol');
  expect([staff(0), staff(1)]).toEqual(['C5 D5 E5', 'G3']);
});

test('the place changed by hand is where the notes go, and the note input begun again goes on after them', async () => {
  const { say, staff, writer, escape, undo } = staves('duo');
  await say('dó ré');
  await writer.point(0, 8, 1);
  await say('sol lá');
  // (the passage begins there for the others)
  await say('flauta, mi');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 . . . . . . E4', '. . . . . . . . G4 A4']);
  escape();
  await say('fá');
  expect(staff(0)).toBe('C4 D4 . . . . . . E4 F4');
  // Undone by hand, a whole staff: it begins where it did
  undo();
  undo();
  undo();
  undo();
  await say('flauta, si');
  await say('oboé, dó');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 . . . . . . B4', '. . . . . . . . C4']);
});

test('at the end of the score a measure more is made, and no note is written over', async () => {
  const { say, staff } = staves('duo', 2);
  await say('dó ré mi fá sol lá si dó ré');
  expect(staff(0)).toBe('C4 D4 E4 F4 G4 A4 B4 C4 D4');
  // (another staff goes on in it)
  await say('oboé compasso dois dó ré mi fá sol');
  expect(staff(1)).toBe('. . . . C4 D4 E4 F4 G4');
  await say('flauta mi fá sol');
  await say('oboé lá');
  await say('flauta lá');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 E4 F4 G4 A4 B4 C4 D4 E4 F4 G4 A4', '. . . . C4 D4 E4 F4 G4 A4']);
  // Taken back, and put right
  await say('apaga isso');
  await say('oboé si dó ré');
  await say('não era si');
  await say('flauta si');
  await say('não era dó');
  expect([staff(0), staff(1)]).toEqual(['C4 D4 E4 F4 G4 A4 B4 C4 D4 E4 F4 G4 C4', '. . . . C4 D4 E4 F4 G4 A4 B4 C4 B4']);
});

// Item L26h: the notes go in the score while the phrase is being said
describe('a phrase still being said', () => {
  const told = (events: string): string[] => events.split(' ').filter(Boolean);

  test('its notes go in as they come, and only what changed of them is written again', async () => {
    const { writer, score, say } = whole();
    await writer.live(1, told('C_'));
    await writer.live(1, told('C_ E_'));
    expect(score()).toBe('C4:4 E4:4');
    await writer.live(1, told('C_ E_ G_'));
    // ("... num sol mais longo")
    await writer.live(1, told('C_ E_ G2 @duration:4'));
    expect([score(), writer.length]).toEqual(['C4:4 E4:4 G4:2', { duration: 4, dots: 0 }]);
    expect(writer.written()).toEqual(['C4@4', 'E4@4', 'G2@4']);
    // ("... tudo em colcheia")
    await writer.live(1, told('C8 E8 G8'));
    expect([score(), writer.written().join(' ')]).toEqual(['C4:8 E4:8 G4:8', 'C8@4 E8@4 G8@4']);
    await writer.live(2, told('A_'));
    expect(score()).toBe('C4:8 E4:8 G4:8 A4:8');
    // One phrase, however many times it changed
    await say('apaga isso');
    await say('apaga isso');
    expect([score(), writer.length.duration]).toEqual(['', 4]);
  });

  test('its last note can go, or all of them, and the length is what it was', async () => {
    const { writer, score } = whole();
    await writer.live(1, told('C2 D_ E8'));
    await writer.live(1, told('C2 D_'));
    expect([score(), writer.length.duration]).toEqual(['C4:2 D4:2', 2]);
    await writer.live(1, told(''));
    expect([score(), writer.length.duration, writer.written()]).toEqual(['', 4, []]);
    await writer.live(1, told('G_'));
    expect(score()).toBe('G4:4');
  });

  test('a triplet, a slur and a chord change whole', async () => {
    const { writer, score } = whole();
    await writer.live(1, told('C8t D8t'));
    await writer.live(1, told('C8t D8t E8t'));
    expect(score()).toBe('[3:4 C4:8 D4:8 E4:8');
    await writer.live(2, told('C_+E'));
    await writer.live(2, told('C_+E+G'));
    expect([score(), writer.written().at(-1)]).toEqual(['[3:4 C4:8 D4:8 E4:8 C4:8+E+G', 'C8+E+G@4']);
    await writer.live(3, told('C_ D_'));
    await writer.live(3, told('C_~( D_~)'));
    expect(score()).toBe('[3:4 C4:8 D4:8 E4:8 C4:8+E+G C4:8( D4:8)');
  });

  test('the octave said in it is taken back with it', async () => {
    const { writer, score } = whole();
    await writer.live(1, told('@octave:5 C_ D_'));
    expect([score(), writer.octave]).toEqual(['C5:4 D5:4', 5]);
    await writer.live(1, told('@octave:3 C_ D_'));
    expect([score(), writer.octave]).toEqual(['C3:4 D3:4', 3]);
    await writer.live(1, told(''));
    expect([score(), writer.octave]).toEqual(['', 4]);
  });

  test('a hand the score does not have stops nothing', async () => {
    const { writer, staff } = staves('duo');
    expect(await writer.live(1, told('@staff:high C_ D_'))).toBe(true);
    expect(writer.refused).toBe('');
    expect(await writer.live(2, told('@part:harmonica E_'))).toBe(true);
    expect([staff(0), writer.refused]).toEqual(['C4 D4 E4', '@part:harmonica']);
    await writer.live(3, told('F_'));
    await writer.live(3, told('@part:oboe F_'));
    expect([staff(0), staff(1)]).toEqual(['C4 D4 E4', 'F4']);
  });

  test('what was changed by hand meanwhile stays', async () => {
    const { writer, staff, undo } = staves('duo');
    await writer.live(1, told('C_ D_'));
    undo();
    await writer.live(1, told('C_ D_ E_'));
    expect(staff(0)).toBe('C4 E4');
    expect(writer.written()).toEqual(['E4@4']);
  });
});

test('several notes are deleted, and one before the last is put right', async () => {
  const { writer, staff } = staves('duo');
  await writer.write(['C_', 'D_', 'E_']);
  await writer.write(['F_', 'G_']);
  await writer.write(['@set:3:A']);
  expect([staff(0), writer.written().join(' ')]).toEqual(['C4 D4 A4 F4 G4', 'C4@4 D4@4 A4@4 F4@4 G4@4']);
  // (the notes go on where they were going)
  await writer.write(['B_']);
  expect(staff(0)).toBe('C4 D4 A4 F4 G4 B4');
  await writer.write(['@drop:2']);
  expect(staff(0)).toBe('C4 D4 A4 F4');
  await writer.write(['@set:1:Bb']);
  expect(writer.written().at(-1)).toBe('Bb4@4');
  expect(await writer.write(['@set:9:C'])).toBe(false);
});

test('a note put right is as it was when that is taken back', async () => {
  const { writer, staff } = staves('duo');
  await writer.write(['C_', 'D_', 'E_']);
  await writer.write(['@set:3:G']);
  expect(staff(0)).toBe('G4 D4 E4');
  await writer.write(['@undo']);
  expect([staff(0), writer.written().join(' ')]).toEqual(['C4 D4 E4', 'C4@4 D4@4 E4@4']);
  // (and what is put right after it keeps it)
  await writer.write(['@set:3:G']);
  await writer.write(['@set:1:F']);
  expect([staff(0), writer.written().join(' ')]).toEqual(['G4 D4 F4', 'G4@4 D4@4 F4@4']);
});
