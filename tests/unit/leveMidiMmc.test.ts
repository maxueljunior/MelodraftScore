// MIDI Machine Control (leve/src/midiRemote.ts and midiDevices.ts, item L5r4 of docs/LEVE.md), as the desktop's
// MMCDecoder (src/framework/midiremote/internal/mmcdecoder.cpp) and MidiRemote::processMMC: the system exclusive
// messages F0 7F <device> 06 <command> ... F7 of a keyboard's transport buttons run play, pause, stop and rewind to the
// Locate's SMPTE time; they need Web MIDI's "sysex" permission, asked only when the user chooses to.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MidiDevices, NONE_DEVICE, sysexMessages } from '../../leve/src/midiDevices';
import { MidiRemote, MmcDecoder, locateToSeconds, mmcAction, type MappingsStore } from '../../leve/src/midiRemote';

const mmc = (command: number, ...data: number[]) => [0xf0, 0x7f, 0x7f, 0x06, command, ...data, 0xf7];
const noStore: MappingsStore = { get: () => null, set: () => true, remove() {} };

describe('MMCDecoder', () => {
  it('decodes the commands that processMMC runs, and only MMC messages', () => {
    const decoder = new MmcDecoder();
    const action = (bytes: number[]) => {
      const msg = decoder.decode(bytes);
      return msg && mmcAction(msg);
    };
    expect(action(mmc(0x02))).toEqual({ code: 'play' });
    expect(action(mmc(0x09))).toEqual({ code: 'pause' });
    expect(action(mmc(0x01))).toEqual({ code: 'stop' });
    // the other commands (deferred play, record strobe...) do nothing, as on the desktop
    expect(action(mmc(0x03))).toBeNull();
    expect(action(mmc(0x06))).toBeNull();
    expect(decoder.decode(mmc(0x02))).toEqual({ deviceId: 0x7f, command: 0x02, data: [] });
    // not real-time universal (7E), or not MMC (sub-ID 06), or too short
    expect(decoder.decode([0xf0, 0x7e, 0x7f, 0x06, 0x02, 0xf7])).toBeNull();
    expect(decoder.decode([0xf0, 0x7f, 0x7f, 0x07, 0x02, 0xf7])).toBeNull();
    expect(decoder.decode([0xf0, 0x7f, 0x7f, 0xf7])).toBeNull();
    expect(decoder.decode([])).toBeNull();
  });

  it('joins a message that comes in pieces (SysExAssembler)', () => {
    const decoder = new MmcDecoder();
    expect(decoder.decode([0xf0, 0x7f, 0x10])).toBeNull();
    expect(decoder.decode([0x06])).toBeNull();
    expect(decoder.decode([0x02, 0xf7])).toEqual({ deviceId: 0x10, command: 0x02, data: [] });
    // an end with nothing in progress is dropped; a piece with neither end is a whole message
    expect(decoder.decode([0x02, 0xf7])).toBeNull();
    expect(decoder.decode([0x7f, 0x7f, 0x06, 0x01])).toEqual({ deviceId: 0x7f, command: 0x01, data: [] });
  });

  it('reads a Locate as locateToSeconds: SMPTE with its frame rate, other formats not', () => {
    const decoder = new MmcDecoder();
    // 06 01: the information field "target", then hours (with the rate in bits 5 and 6), minutes, seconds, frames, subframes
    const at = (...time: number[]) => {
      const msg = decoder.decode(mmc(0x44, 0x06, 0x01, ...time));
      return msg && mmcAction(msg);
    };
    expect(at(0x21, 2, 3, 4, 5)).toEqual({ code: 'rewind', secs: 3600 + 120 + 3 + 4 / 25 + 5 / 2500 });
    expect(at(0x00, 0, 10, 12, 0)).toEqual({ code: 'rewind', secs: 10.5 });
    expect(at(0x60, 0, 1, 15, 0)).toEqual({ code: 'rewind', secs: 1.5 });
    const ntsc = decoder.decode(mmc(0x44, 0x06, 0x01, 0x40, 0, 0, 0, 50))!;
    expect(locateToSeconds(ntsc)).toBeCloseTo(50 / 2997, 12);
    // another format, or too short a message: nothing
    expect(at(0x21, 2, 3)).toBeNull();
    expect(locateToSeconds(decoder.decode(mmc(0x44, 0x06, 0x02, 0, 0, 0, 0, 0))!)).toBeNull();
    // with six bytes there is no format byte (the desktop reads the hours from the second)
    expect(locateToSeconds(decoder.decode(mmc(0x44, 0x05, 0x00, 1, 2, 3, 0))!)).toBe(62 + 3 / 24);
  });

  it('MidiRemote runs it, but not while the Assign dialog waits for a key', () => {
    const remote = new MidiRemote(noStore);
    const run = vi.fn();
    remote.processSysex(mmc(0x02), run);
    remote.settingMode = true;
    remote.processSysex(mmc(0x01), run);
    remote.settingMode = false;
    remote.processSysex([0xf0, 0x43, 0x10, 0x4c, 0xf7], run);
    expect(run.mock.calls).toEqual([[{ code: 'play' }]]);
  });

  it('finds each system exclusive message of a Web MIDI message', () => {
    expect(sysexMessages(new Uint8Array([0x90, 60, 100]))).toEqual([]);
    expect(sysexMessages(mmc(0x02))).toEqual([mmc(0x02)]);
    expect(sysexMessages([...mmc(0x02), 0x90, 60, 1, ...mmc(0x01)])).toEqual([mmc(0x02), mmc(0x01)]);
    expect(sysexMessages([0xf0, 0x7f, 0x7f])).toEqual([[0xf0, 0x7f, 0x7f]]);
  });
});

type FakeInput = { id: string; name: string; state: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null; open(): Promise<void>; close(): Promise<void> };

/** A browser with one keyboard: its permissions ("midi" and "midi" with sysex) and what requestMIDIAccess was asked. */
function browser(permissions: { midi: string; sysex: string }, sysexAnswer: 'grant' | 'deny' = 'grant') {
  const asked: boolean[] = [];
  const accesses: { inputs: Map<string, FakeInput> }[] = [];
  const nav = {
    requestMIDIAccess: (options: { sysex: boolean }) => {
      asked.push(options.sysex);
      if (options.sysex && sysexAnswer === 'deny') return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
      const inputs = new Map<string, FakeInput>();
      inputs.set('k1', { id: 'k1', name: 'Keyboard', state: 'connected', onmidimessage: null, open: () => Promise.resolve(), close: () => Promise.resolve() });
      const access = { inputs, outputs: new Map(), onstatechange: null };
      accesses.push(access);
      return Promise.resolve(access);
    },
    permissions: { query: (d: { sysex: boolean }) => Promise.resolve({ state: d.sysex ? permissions.sysex : permissions.midi }) },
  } as unknown as Navigator;
  return { nav, asked, accesses };
}

describe('the "sysex" permission', () => {
  afterEach(() => vi.useRealTimers());

  const devicesOf = (nav: Navigator, sysex: number[][], batches: number[][]) =>
    new MidiDevices(nav, {
      preferred: () => ({ input: '', output: NONE_DEVICE }),
      onInput: (m) => batches.push(m),
      onOutputOpen() {},
      sysex: (bytes) => sysex.push(bytes),
    });

  it('is not asked at start; given before, the devices open with it and the MMC messages reach MidiRemote, not the note input', async () => {
    vi.useFakeTimers();
    const plain = browser({ midi: 'granted', sysex: 'prompt' });
    const devices = devicesOf(plain.nav, [], []);
    await devices.start();
    expect(plain.asked).toEqual([false]);
    expect(devices.sysex).toBe(false);

    const given = browser({ midi: 'granted', sysex: 'granted' });
    const sysex: number[][] = [];
    const batches: number[][] = [];
    const withIt = devicesOf(given.nav, sysex, batches);
    await withIt.start();
    expect(given.asked).toEqual([true]);
    expect(withIt.sysex).toBe(true);
    const key = given.accesses[0].inputs.get('k1')!.onmidimessage!;
    key({ data: new Uint8Array(mmc(0x02)) });
    key({ data: new Uint8Array([0x90, 60, 100]) });
    vi.advanceTimersByTime(20);
    expect(sysex).toEqual([mmc(0x02)]);
    expect(batches).toEqual([[0x90 | (60 << 8) | (100 << 16)]]);
  });

  it('asked by the user, the devices open again with it and the same keyboard stays connected', async () => {
    const b = browser({ midi: 'granted', sysex: 'prompt' });
    const sysex: number[][] = [];
    const devices = devicesOf(b.nav, sysex, []);
    await devices.start();
    expect(await devices.requestSysex()).toBe(true);
    expect(b.asked).toEqual([false, true]);
    expect(devices.sysex).toBe(true);
    expect(devices.sysexState).toBe('granted');
    expect(devices.inputName()).toBe('Keyboard');
    // the old port is let go, the new one listened to
    expect(b.accesses[0].inputs.get('k1')!.onmidimessage).toBeNull();
    b.accesses[1].inputs.get('k1')!.onmidimessage!({ data: new Uint8Array(mmc(0x01)) });
    expect(sysex).toEqual([mmc(0x01)]);
    // asked again: nothing more
    expect(await devices.requestSysex()).toBe(true);
    expect(b.asked).toHaveLength(2);
  });

  it('refused, the devices stay open without it', async () => {
    const b = browser({ midi: 'granted', sysex: 'prompt' }, 'deny');
    const devices = devicesOf(b.nav, [], []);
    await devices.start();
    expect(await devices.requestSysex()).toBe(false);
    expect(devices.sysexState).toBe('denied');
    expect(devices.state).toBe('granted');
    expect(devices.sysex).toBe(false);
    expect(devices.inputName()).toBe('Keyboard');
    // refused before any device was open: MIDI itself is not marked refused
    const first = browser({ midi: 'prompt', sysex: 'prompt' }, 'deny');
    const fresh = devicesOf(first.nav, [], []);
    await fresh.start();
    expect(await fresh.requestSysex()).toBe(false);
    expect(fresh.state).toBe('prompt');
    expect(await fresh.request()).toBe(true);
    expect(first.asked).toEqual([true, false]);
  });
});
