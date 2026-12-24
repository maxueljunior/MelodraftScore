// Item L26b: talk near the microphone is told apart from dictated music by how alike the recognizer's two writings are.
import { describe, expect, it } from 'vitest';
import { alike, isMusic, isNoise } from '../../leve/src/voice/talk';
import type { Heard } from '../../leve/src/voice/whisper';

const heard = (free: string, music: string, behind = 0): Heard =>
  ({ free: { text: free, score: 0, count: 10 }, music: [{ text: music, score: -behind * 10, count: 10 }] }) as unknown as Heard;

describe('music or talk', () => {
  it('takes the short ways of writing for the words that were said', () => {
    expect(alike('F#, G, A.', 'F sharp, G, A.')).toBe(1);
    expect(alike('4/16 notes, G, F, E, D.', 'Four sixteenth notes, G, F, E, D.')).toBe(1);
    expect(alike('Dó 2 tempos.', 'Dó dois tempos.')).toBe(1);
    expect(alike('1/2 note C', 'Half note C.')).toBe(1);
    // An octave, in every way it was seen written
    for (const [free, music] of [
      ['8.3', 'oitava três'],
      ['Oitava 3', 'oitava três'],
      ['4/8', 'quarta oitava'],
      ['4th octave', 'fourth octave'],
    ])
      expect(alike(free, music), free).toBe(1);
    expect(alike('Oitava-treze.', 'oitava três')).toBeGreaterThan(0.6);
  });
  it('writes music likelier than what it would write freely, whatever the letters', () => {
    expect(alike('Aca cinco.', 'ré cinco')).toBeLessThan(0.35);
    const said = (behind: number, far = false) => isMusic(heard('Aca cinco.', 'ré cinco', behind), far);
    expect([said(-0.1), said(0.1), said(-0.1, true)]).toEqual([true, false, false]);
  });
  it('writes what reads as Whisper would write it by itself, however much likelier that is', () => {
    for (const [free, music] of [
      ['Restacato', 'ré staccato'],
      ['Switched her eighth notes.', 'switch to eighth notes'],
      ['Não será lá bemol.', 'não era lá bemol'],
    ]) {
      expect(isMusic(heard(free, music, 1.9)), free).toBe(true);
      expect(isMusic(heard(free, music, 1.9), true), `${free} (far)`).toBe(false);
    }
  });
  it('writes what was dictated', () => {
    for (const [free, music] of [
      ['Dó, ré, mi, fá, sol.', 'Dó, ré, mi, fá, sol.'],
      ['A pai daíso.', 'Apaga isso.'],
      ['No, F#', 'No, that was F sharp.'],
      ['Faça o Tenido, sol, lá.', 'Fá, sustenido, sol, lá.'],
    ])
      expect(isMusic(heard(free, music)), free).toBe(true);
  });
  it('leaves talk alone', () => {
    for (const [free, music] of [
      ['Ele montou uma companhia sem fio, disse.', 'Lá, em si, em si, em si'],
      ['Scientists find animals by smell.', 'C, C, D, A, B'],
      ['A maior parte da vida familiar acontecia ao ar livre.', 'A semibreve, mi, fá, sol.'],
    ])
      expect(isMusic(heard(free, music)), free).toBe(false);
    // (short words of every day sound like notes)
    expect(isMusic(heard('Dó ré mi', 'Dó ré mi', 2))).toBe(false);
    expect(isMusic(heard('Fala!', 'fá lá', 2))).toBe(false);
    expect(isMusic({ free: { text: '', score: 0, count: 0 }, music: [] } as unknown as Heard)).toBe(false);
  });
  it('takes what Whisper hardly believes for the street', () => {
    const street = { free: { text: 'E aí,', score: -8, count: 5 }, music: [{ text: 'Vem lá', score: -9.2, count: 5 }] } as unknown as Heard;
    expect(isNoise(street)).toBe(true);
    expect(isMusic(street)).toBe(false);
    expect(isNoise({ free: { text: 'Dó, ré.', score: -6, count: 5 } })).toBe(false);
  });
  it('asks for more of what sounds far', () => {
    const [free, music] = ['O local está bem latinho.', 'Lá, em lá, em lá.'];
    expect(alike(free, music)).toBeGreaterThan(0.35);
    expect(alike(free, music)).toBeLessThan(0.5);
    expect(isMusic(heard(free, music))).toBe(true);
    expect(isMusic(heard(free, music), true)).toBe(false);
    expect(isMusic(heard('Dó, ré, mi.', 'Dó, ré, mi.'), true)).toBe(true);
  });
});
