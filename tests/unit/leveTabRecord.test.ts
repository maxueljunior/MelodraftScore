// Item L23f of docs/LEVE.md: the sound of a tab, kept as a WAV file (leve/src/tabRecorder.ts): the rate that fits the
// service's longest audio in its largest file, the file, and what is kept of the sound (from a quarter of a second
// before the first sound to a quarter of a second after the last, never more than the longest audio).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUIET, Takes, clock, recordRate, recordTab, wavFile } from '../../leve/src/tabRecorder';

const MiB = 1024 * 1024;
const block = (n: number, value: number) => new Float32Array(n).fill(value);

describe('the recording of a tab', () => {
  it('takes the highest usual rate at which the longest audio fits in the largest file', () => {
    // (the service's 10 minutes and 50 MB: 44100 Hz would need 52.9 MB)
    expect(recordRate(50 * MiB, 600)).toBe(32000);
    expect(recordRate(50 * MiB, 300)).toBe(44100);
    expect(recordRate(20 * MiB, 600)).toBe(16000);
    expect(44 + recordRate(50 * MiB, 600) * 2 * 600).toBeLessThanOrEqual(50 * MiB);
  });

  it('writes a 16-bit mono WAV file', () => {
    const wav = wavFile(new Int16Array([0, 1000, -1000, 32767]), 32000);
    const view = new DataView(wav.buffer);
    const text = (at: number, n: number) => String.fromCharCode(...wav.subarray(at, at + n));
    expect(wav.length).toBe(44 + 8);
    expect([text(0, 4), text(8, 8), text(36, 4)]).toEqual(['RIFF', 'WAVEfmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(36 + 8);
    expect([view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint32(28, true), view.getUint16(34, true)]).toEqual([1, 1, 32000, 64000, 16]);
    expect(view.getUint32(40, true)).toBe(8);
    expect([view.getInt16(46, true), view.getInt16(48, true), view.getInt16(50, true)]).toEqual([1000, -1000, 32767]);
  });

  it('keeps nothing of a silence', () => {
    const takes = new Takes(1000, 10_000);
    for (let i = 0; i < 20; i += 1) expect(takes.add(block(100, QUIET / 2))).toBeCloseTo(QUIET / 2);
    expect(takes.started).toBe(false);
    expect(takes.samples).toBe(0);
    expect(takes.result()).toBeNull();
  });

  it('starts a quarter of a second before the first sound and ends a quarter after the last', () => {
    const takes = new Takes(1000, 10_000);
    // 2 s of silence, 1 s of sound, 2 s of silence (at 1000 samples a second, in blocks of 100)
    for (let i = 0; i < 20; i += 1) takes.add(block(100, 0));
    for (let i = 0; i < 10; i += 1) takes.add(block(100, 0.5));
    for (let i = 0; i < 20; i += 1) takes.add(block(100, 0));
    expect(takes.started).toBe(true);
    const kept = takes.result()!;
    // (the 300 samples of silence before: the blocks of a quarter of a second, whole; and 250 after)
    expect(kept.length).toBe(300 + 1000 + 250);
    expect(kept[299]).toBe(0);
    expect(kept[300]).toBe(Math.round(0.5 * 0x7fff));
    expect(kept[1299]).toBe(Math.round(0.5 * 0x7fff));
    expect(kept[1300]).toBe(0);
  });

  it('stops at the longest audio, and clips what goes past full scale', () => {
    const takes = new Takes(1000, 1500);
    for (let i = 0; i < 10; i += 1) takes.add(block(100, 2));
    expect(takes.full).toBe(false);
    for (let i = 0; i < 10; i += 1) takes.add(block(100, -2));
    expect(takes.full).toBe(true);
    expect(takes.samples).toBe(1500);
    const kept = takes.result()!;
    expect(kept.length).toBe(1500);
    expect([kept[0], kept[1499]]).toEqual([32767, -32768]);
  });

  it('says the time as minutes and seconds', () => {
    expect([clock(0), clock(9.9), clock(62), clock(600)]).toEqual(['0:00', '0:09', '1:02', '10:00']);
  });
});

describe('the recording of a tab that cannot go on (item L23u)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const track = (readyState: string) => Object.assign(new EventTarget(), { readyState, stop: () => {} });
  const browser = (readyState: string, AudioContextGiven?: unknown) => {
    const tracks = [track(readyState)];
    const asked: string[] = [];
    vi.stubGlobal('navigator', { mediaDevices: {
      getDisplayMedia: async () => (asked.push('tab'), { getTracks: () => tracks, getAudioTracks: () => tracks }),
      getUserMedia: async () => asked.push('microphone'),
    } });
    vi.stubGlobal('MediaStream', class {});
    vi.stubGlobal('AudioWorkletNode', class { port = {}; connect() {} });
    vi.stubGlobal('AudioContext', AudioContextGiven ?? class {
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = async () => {};
      createMediaStreamSource = () => ({ connect() {} });
    });
    return asked;
  };

  it('ends when the sharing had stopped before the recorder was ready, once the caller has it', async () => {
    const asked = browser('ended');
    const said: string[] = [];
    const recorder = await recordTab(16000, 10, { block: () => {}, ended: (why) => said.push(why) });
    expect(said).toEqual([]);
    await new Promise((r) => setTimeout(r, 5));
    expect(said).toEqual(['tab']);
    expect(recorder.stop()).toBeNull();
    expect(asked).toEqual(['tab']);
  });

  it('is refused, and not broken, where the browser gives no sound context', async () => {
    const asked = browser('live', class { constructor() { throw new DOMException('no', 'NotSupportedError'); } });
    await expect(recordTab(16000, 10, { block: () => {}, ended: () => {} })).rejects.toBe('failed');
    expect(asked).toEqual([]);
  });
});
