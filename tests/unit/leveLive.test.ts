// "Play and write" (item L71): how what was played is read, split in figures and placed (leve/src/live/).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beatOf, figures, pieces, readBeat, type Op } from '../../leve/src/live/liveFigures';
import { Rhythm, type Bar, type Key } from '../../leve/src/live/liveRhythm';
import { LIVE_TEXTS } from '../../leve/src/live/liveTexts';
import { placeOf } from '../../leve/src/live/liveWrite';
import { MidiDevices } from '../../leve/src/midiDevices';

// Quarter = 120: a tick is a little over a millisecond
const FOUR: Bar = { ticks: 1920, beat: 480, ms: 500 / 480 };
const key = (pitch: number, on: number, length: number | null, staff = 0): Key => ({ pitch, on, off: length === null ? null : on + length, staff });
const read = (keys: Key[], bar = FOUR, choices = { least: 16, triplets: true }, staves = 1) => new Rhythm(choices).read(keys, bar, staves);
const said = (keys: Key[], bar = FOUR, choices = { least: 16, triplets: true }) => read(keys, bar, choices).staves[0].map((s) => `${s.at}:${s.pitches.join('+')}/${s.ticks}${s.from.length ? '~' : ''}`);

describe('reading what was played', () => {
  it('a first note a little before the barline is on it, and short gaps between notes are no rests', () => {
    expect(said([key(60, -30, 440), key(62, 492, 430), key(64, 950, 460), key(65, 1455, 420)])).toEqual(['0:60/480', '480:62/480', '960:64/480', '1440:65/480']);
  });
  it('keys of a chord pressed one after another are one chord', () => {
    expect(said([key(60, 5, 900), key(64, 22, 890), key(67, 34, 870), key(65, 958, 900)])).toEqual(['0:60+64+67/960', '960:65/960']);
  });
  it('notes that overlap a little are one after the other', () => {
    expect(said([key(60, 0, 520), key(62, 480, 525), key(64, 960, 960)])).toEqual(['0:60/480', '480:62/480', '960:64/960']);
  });
  it('a silence that was meant is a rest', () => {
    expect(said([key(60, 0, 450), key(64, 960, 440)])).toEqual(['0:60/480', '960:64/480']);
  });
  it('a triplet, only when they are chosen', () => {
    const keys = [key(60, 0, 150), key(62, 160, 150), key(64, 320, 150), key(65, 480, 460), key(67, 960, 940)];
    const got = read(keys);
    expect(got.staves[0].map((s) => s.at)).toEqual([0, 160, 320, 480, 960]);
    expect(got.thirds).toEqual([[0]]);
    expect(read(keys, FOUR, { least: 16, triplets: false }).thirds).toEqual([[]]);
  });
  it('nothing is written shorter than the shortest note chosen', () => {
    const keys = [key(60, 0, 100), key(62, 120, 100), key(64, 240, 200), key(65, 480, 460)];
    for (const least of [4, 8, 16]) {
      for (const { at, ticks } of read(keys, FOUR, { least, triplets: false }).staves[0]) {
        expect(at % (1920 / least)).toBe(0);
        expect(ticks % (1920 / least)).toBe(0);
      }
    }
  });
  it('a note held over the barline is tied in the next measure; one let go a little late is not', () => {
    const rhythm = new Rhythm({ least: 16, triplets: true });
    const first = rhythm.read([key(60, 0, 940), key(62, 960, null)], FOUR, 1);
    expect(first.next).toEqual([expect.objectContaining({ pitch: 62, on: -Infinity })]);
    expect(rhythm.read([{ ...first.next[0], off: 470 }, key(64, 480, 1400)], FOUR, 1).staves[0]).toEqual([
      { at: 0, ticks: 480, pitches: [62], from: [62] },
      { at: 480, ticks: 1440, pitches: [64], from: [] },
    ]);
    const late = new Rhythm({ least: 16, triplets: true });
    const again = late.read([key(60, 0, 940), key(62, 960, null)], FOUR, 1);
    expect(late.read([{ ...again.next[0], off: 40 }, key(64, 3, 1900)], FOUR, 1).staves[0].map((s) => s.pitches)).toEqual([[64]]);
  });
  it('a key pressed just before the next measure is that one’s', () => {
    const got = read([key(60, 0, 1880), key(62, 1890, null)]);
    expect(got.staves[0]).toHaveLength(1);
    expect(got.next).toEqual([expect.objectContaining({ pitch: 62, on: -30 })]);
  });
  it('each hand by itself', () => {
    const got = read([key(72, 0, 460), key(48, 4, 1880, 1), key(74, 480, 460), key(76, 962, 900)], FOUR, { least: 16, triplets: true }, 2);
    expect(got.staves.map((s) => s.map((o) => o.ticks))).toEqual([[480, 480, 960], [1920]]);
  });
  it('6/8, by its dotted beats, and 5/8, by its eighths', () => {
    const six: Bar = { ticks: 1440, beat: 720, ms: 500 / 480 };
    expect(said([key(60, 0, 450), key(62, 480, 230), key(64, 725, 230), key(65, 960, 230), key(67, 1200, 230)], six)).toEqual(['0:60/480', '480:62/240', '720:64/240', '960:65/240', '1200:67/240']);
    const five: Bar = { ticks: 1200, beat: readBeat({ ticks: 1200, num: 5, den: 8 }), ms: 500 / 480 };
    expect(said([key(60, 0, 450), key(62, 480, 230), key(64, 725, 460)], five)).toEqual(['0:60/480', '480:62/240', '720:64/480']);
  });
});

describe('the figures', () => {
  const FULL = { ticks: 1920, num: 4, den: 4 };
  const at = (from: number, ticks: number, rest = false, meter = FULL, thirds: number[] = []) => pieces(from, ticks, meter, rest, thirds).map((p) => p.ticks);
  it('a note hides no beat it should show', () => {
    expect(at(0, 1920)).toEqual([1920]);
    expect(at(0, 1440)).toEqual([1440]);
    expect(at(240, 480)).toEqual([480]);
    // over the middle of the measure
    expect(at(720, 480)).toEqual([240, 240]);
    // (a half on the second beat, between two quarters, is how it is always written)
    expect(at(480, 960)).toEqual([960]);
    expect(at(480, 1440)).toEqual([1440]);
    expect(at(0, 1200)).toEqual([960, 240]);
  });
  it('rests are split at the beats', () => {
    expect(at(240, 480, true)).toEqual([240, 240]);
    expect(at(480, 960, true)).toEqual([480, 480]);
    expect(at(960, 960, true)).toEqual([960]);
  });
  it('6/8 and 3/4', () => {
    const six = { ticks: 1440, num: 6, den: 8 };
    expect(at(0, 1440, false, six)).toEqual([1440]);
    expect(at(0, 720, false, six)).toEqual([720]);
    expect(at(480, 480, false, six)).toEqual([240, 240]);
    expect(at(0, 1440, false, { ticks: 1440, num: 3, den: 4 })).toEqual([1440]);
    expect(at(480, 960, false, { ticks: 1440, num: 3, den: 4 })).toEqual([960]);
    expect([beatOf(six), readBeat(six), beatOf({ ticks: 1920, num: 2, den: 2 }), readBeat({ ticks: 1920, num: 2, den: 2 })]).toEqual([720, 720, 960, 480]);
  });
  it('every stretch of a measure is filled, by figures there are', () => {
    for (const meter of [FULL, { ticks: 1440, num: 3, den: 4 }, { ticks: 1440, num: 6, den: 8 }, { ticks: 960, num: 2, den: 4 }, { ticks: 1200, num: 5, den: 8 }, { ticks: 2160, num: 9, den: 8 }, { ticks: 1920, num: 2, den: 2 }]) {
      for (let from = 0; from < meter.ticks; from += 60) {
        for (let ticks = 60; from + ticks <= meter.ticks; ticks += 60) {
          for (const rest of [false, true]) {
            const made = pieces(from, ticks, meter, rest, []);
            expect(made.reduce((sum, p) => sum + p.ticks, 0)).toBe(ticks);
            for (const p of made) expect([60, 90, 120, 180, 240, 360, 480, 720, 960, 1440, 1920], `${meter.num}/${meter.den} ${from}+${ticks}`).toContain(p.ticks);
          }
        }
      }
    }
  });
  it('a triplet is opened before its first note, and ties go from piece to piece', () => {
    const { ops } = figures(1, 1920, [{ at: 0, ticks: 160, pitches: [60], from: [] }, { at: 160, ticks: 800, pitches: [62], from: [] }], [0], FULL, 960, null);
    expect(ops.map((o) => o.k)).toEqual(['clear', 'three', 'put', 'put', 'put', 'tie']);
    expect(ops[1]).toEqual({ k: 'three', staff: 1, at: 1920, ticks: 480 });
    expect(ops[2]).toMatchObject({ num: 1, den: 8 });
    expect(ops[3]).toMatchObject({ num: 1, den: 4 });
    expect(ops[5]).toEqual({ k: 'tie', staff: 1, from: 2080, to: 2400, pitch: 62 });
  });
  it('a note held from the measure before is tied to its last figure', () => {
    const first = figures(0, 0, [{ at: 960, ticks: 960, pitches: [60, 64], from: [] }], [], FULL, 1920, null);
    expect(first.last).toBe(960);
    const next = figures(0, 1920, [{ at: 0, ticks: 480, pitches: [60], from: [60] }], [], FULL, 1920, first.last);
    expect(next.ops.filter((o): o is Extract<Op, { k: 'tie' }> => o.k === 'tie')).toEqual([{ k: 'tie', staff: 0, from: 960, to: 1920, pitch: 60 }]);
    expect(next.last).toBeNull();
  });
});

describe('where a key is on the staff', () => {
  it('by the clef and the key', () => {
    expect(placeOf(60, 0, 0)).toEqual({ line: 10, alt: 0, shown: false });
    // F sharp in G major is in the key; F is not
    expect(placeOf(66, 1, 0)).toMatchObject({ line: 7, shown: false });
    expect(placeOf(65, 1, 0)).toMatchObject({ line: 7, alt: 0, shown: true });
    // B flat in F, on the bass clef (20)
    expect(placeOf(58, -1, 20)).toMatchObject({ alt: -1, shown: false });
  });
});

describe('the keyboard', () => {
  it('what the mode takes, with the time it came, goes no further; the rest goes on as before', async () => {
    const taken: [number, number][] = [];
    const heard: number[][] = [];
    let on = true;
    const port = { id: 'k', name: 'Keys', state: 'connected', onmidimessage: null as null | ((e: { data: Uint8Array; timeStamp: number }) => void), open: async () => {}, close: async () => {} };
    const inputs = new Map([['k', port]]);
    const midi = new MidiDevices({ requestMIDIAccess: async () => ({ inputs, outputs: new Map(), onstatechange: null }) } as unknown as Navigator, {
      preferred: () => ({ input: '', output: '-1' }),
      onInput: (messages) => heard.push(messages),
      take: (packed, time) => (on ? (taken.push([packed, time]), true) : false),
      onOutputOpen: () => {},
    });
    await midi.request();
    port.onmidimessage!({ data: new Uint8Array([0x90, 60, 80]), timeStamp: 1234.5 });
    on = false;
    port.onmidimessage!({ data: new Uint8Array([0x80, 60, 0]), timeStamp: 1300 });
    await new Promise((done) => setTimeout(done, 40));
    expect(taken).toEqual([[0x90 | (60 << 8) | (80 << 16), 1234.5]]);
    expect(heard).toEqual([[0x80 | (60 << 8)]]);
    // Firefox: a keyboard unplugged is found by looking
    inputs.delete('k');
    expect(midi.inputName()).toBe('Keys');
    midi.look();
    expect(midi.inputName()).toBe('');
  });
});

describe('its texts', () => {
  it('are in the seven languages, with the same places for values, and name neither program', () => {
    const places = (text: string) => (text.match(/%\d/g) ?? []).sort().join();
    for (const [lang, texts] of Object.entries(LIVE_TEXTS)) {
      expect(Object.keys(texts)).toEqual(Object.keys(LIVE_TEXTS.en));
      for (const [name, text] of Object.entries(texts)) {
        expect(text, `${lang} ${name}`).toBeTruthy();
        expect(places(text), `${lang} ${name}`).toBe(places(LIVE_TEXTS.en[name as keyof typeof LIVE_TEXTS.en]));
        expect(text).not.toMatch(/MuseScore|Finale|HyperScribe/i);
      }
    }
  });
  it('the mode is downloaded only when chosen', () => {
    const main = readFileSync('leve/src/main.ts', 'utf8');
    expect(main).toContain("await import('./live/liveMode')");
    expect(main).not.toMatch(/^import (?!type).*live\/live/m);
  });
});
