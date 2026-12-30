// Preferences > Audio & MIDI > "MIDI input" and "MIDI output" (leve/src/midiDevices.ts, item L5r of docs/LEVE.md), as
// the prototype's distr/webmidi.js and the desktop's MidiInputOutputController: the messages packed as WinMM gives
// them, the devices connected at start and when they change, and a keyboard's keys in batches of 20 ms.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MidiDevices, NONE_DEVICE, checkConnection, isSoftwareSynth, packChannelMessages, unpackChannelMessage } from '../../leve/src/midiDevices';

describe('the messages', () => {
  it('packs the channel messages as WinMM, leaving out system messages, and unpacks them', () => {
    expect(packChannelMessages([0x90, 60, 100])).toEqual([0x90 | (60 << 8) | (100 << 16)]);
    // a program change has one data byte; sysex, clock and active sensing are left out
    expect(packChannelMessages([0xf0, 1, 2, 0xf7, 0xc1, 5, 0xf8, 0xfe, 0x80, 60, 0])).toEqual([0xc1 | (5 << 8), 0x80 | (60 << 8)]);
    expect(unpackChannelMessage(0x90 | (60 << 8) | (100 << 16))).toEqual([0x90, 60, 100]);
    expect(unpackChannelMessage(0xc1 | (5 << 8))).toEqual([0xc1, 5]);
    expect(unpackChannelMessage(0xf8)).toBeNull();
  });

  it('knows the system’s software synthesizer by its name', () => {
    expect(isSoftwareSynth('Microsoft GS Wavetable Synth')).toBe(true);
    expect(isSoftwareSynth('Microsoft GS Wavetable SW Synth')).toBe(true);
    expect(isSoftwareSynth('Test Synth')).toBe(false);
  });
});

describe('checkConnection', () => {
  const list = [NONE_DEVICE, 'a', 'b'];
  it('connects the setting’s device when it is there, else keeps the one connected, else the first or "No device"', () => {
    expect(checkConnection('b', '', list)).toBe('b');
    expect(checkConnection('b', 'b', list)).toBeNull();
    // "" (the input's default): the first device at start; then what is connected stays, also "No device"
    expect(checkConnection('', '', list)).toBe('a');
    expect(checkConnection('', NONE_DEVICE, list)).toBeNull();
    // the setting's device gone: the one connected, if still there
    expect(checkConnection('c', 'a', list)).toBeNull();
    expect(checkConnection('c', 'c', list)).toBe('a');
    expect(checkConnection('c', 'c', [NONE_DEVICE])).toBe(NONE_DEVICE);
    // the output's default
    expect(checkConnection(NONE_DEVICE, '', list)).toBe(NONE_DEVICE);
  });
});

type Port = { id: string; name: string; state: string; onmidimessage?: ((e: { data: Uint8Array }) => void) | null; open(): Promise<void>; close(): Promise<void>; send?(d: number[]): void };

function fakeNavigator(permission: string) {
  const inputs = new Map<string, Port>();
  const outputs = new Map<string, Port>();
  const sent: number[][] = [];
  const port = (id: string, name: string, output = false): Port => ({
    id, name, state: 'connected', onmidimessage: null,
    open: () => Promise.resolve(),
    close: () => Promise.resolve(),
    ...(output ? { send: (d: number[]) => void sent.push(d) } : {}),
  });
  inputs.set('k1', port('k1', 'Keyboard'));
  outputs.set('s1', port('s1', 'Synth', true));
  outputs.set('gs', port('gs', 'Microsoft GS Wavetable Synth', true));
  const access = { inputs, outputs, onstatechange: null as null | (() => void) };
  const nav = {
    requestMIDIAccess: vi.fn(() => Promise.resolve(access)),
    permissions: { query: vi.fn(() => Promise.resolve({ state: permission })) },
  };
  return { nav: nav as unknown as Navigator, access, inputs, outputs, sent, port };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('MidiDevices', () => {
  it('asks nothing at start without the permission, and connects as the desktop once the page asks', async () => {
    const b = fakeNavigator('prompt');
    const devices = new MidiDevices(b.nav, { preferred: () => ({ input: '', output: NONE_DEVICE }), onInput() {}, onOutputOpen() {} });
    expect(await devices.start()).toBe(false);
    expect(b.nav.requestMIDIAccess).not.toHaveBeenCalled();
    expect(devices.state).toBe('prompt');
    expect(await devices.request()).toBe(true);
    expect(b.nav.requestMIDIAccess).toHaveBeenCalledWith({ sysex: false });
    expect(devices.inputList()).toEqual([{ id: 'k1', name: 'Keyboard' }]);
    expect(devices.outputList()).toEqual([{ id: 's1', name: 'Synth' }]);
    expect(devices.inputDevice()).toBe('k1');
    expect(devices.outputDevice()).toBe(NONE_DEVICE);
    expect(b.inputs.get('k1')!.onmidimessage).toBeTypeOf('function');
  });

  it('gives the keys in batches of 20 ms, only the kinds the desktop takes, and sends to the output chosen', async () => {
    vi.useFakeTimers();
    const b = fakeNavigator('granted');
    const batches: number[][] = [];
    const opened: boolean[] = [];
    const devices = new MidiDevices(b.nav, { preferred: () => ({ input: '', output: 's1' }), onInput: (m) => batches.push(m), onOutputOpen: (o) => opened.push(o) });
    await devices.start();
    expect(devices.outputDevice()).toBe('s1');
    expect(opened).toEqual([true]);
    const key = b.inputs.get('k1')!.onmidimessage!;
    key({ data: new Uint8Array([0x90, 60, 90]) });
    key({ data: new Uint8Array([0x90, 64, 80]) });
    key({ data: new Uint8Array([0xc0, 3]) });
    expect(batches).toEqual([]);
    vi.advanceTimersByTime(20);
    expect(batches).toEqual([[0x90 | (60 << 8) | (90 << 16), 0x90 | (64 << 8) | (80 << 16)]]);
    expect(devices.send([0x90 | (60 << 8) | (90 << 16), 0xf8])).toBe(true);
    expect(b.sent).toEqual([[0x90, 60, 90]]);
    // "No device": closed, nothing sent
    devices.choose('output', NONE_DEVICE);
    expect(opened).toEqual([true, false]);
    expect(devices.send([0x90 | (60 << 8)])).toBe(false);
  });

  it('an unplugged keyboard falls back to "No device" and stays there; the output chosen comes back by itself', async () => {
    const b = fakeNavigator('granted');
    const devices = new MidiDevices(b.nav, { preferred: () => ({ input: '', output: 's1' }), onInput() {}, onOutputOpen() {} });
    await devices.start();
    const unplug = (map: Map<string, Port>, id: string) => {
      map.get(id)!.state = 'disconnected';
      map.delete(id);
      b.access.onstatechange!();
    };
    unplug(b.inputs, 'k1');
    expect(devices.inputDevice()).toBe(NONE_DEVICE);
    b.inputs.set('k1', b.port('k1', 'Keyboard'));
    b.access.onstatechange!();
    expect(devices.inputDevice()).toBe(NONE_DEVICE);
    unplug(b.outputs, 's1');
    expect(devices.outputDevice()).toBe(NONE_DEVICE);
    b.outputs.set('s1', b.port('s1', 'Synth', true));
    b.access.onstatechange!();
    expect(devices.outputDevice()).toBe('s1');
  });

  it('Play and write (L71) takes a keyboard plugged in again, and leaves "No device" as it was chosen', async () => {
    const b = fakeNavigator('granted');
    let input = '';
    const devices = new MidiDevices(b.nav, { preferred: () => ({ input, output: NONE_DEVICE }), onInput() {}, onOutputOpen() {} });
    await devices.start();
    b.inputs.delete('k1');
    devices.look(); // (no statechange, as in Firefox)
    expect(devices.inputName()).toBe('');
    b.inputs.set('k2', b.port('k2', 'Other keyboard'));
    devices.look();
    expect(devices.inputName()).toBe('');
    devices.takeAnInput();
    expect(devices.inputName()).toBe('Other keyboard');
    devices.leaveInput();
    expect(devices.inputDevice()).toBe('k2');
    input = NONE_DEVICE;
    devices.leaveInput();
    expect(devices.inputDevice()).toBe(NONE_DEVICE);
  });

  it('says when the browser has no Web MIDI, or refuses it', async () => {
    const none = new MidiDevices({ permissions: { query: () => Promise.resolve({ state: 'granted' }) } } as unknown as Navigator, {
      preferred: () => ({ input: '', output: NONE_DEVICE }),
      onInput() {},
      onOutputOpen() {},
    });
    expect(none.state).toBe('unsupported');
    expect(await none.request()).toBe(false);
    const b = fakeNavigator('prompt');
    b.nav.requestMIDIAccess = vi.fn(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })));
    const refused = new MidiDevices(b.nav, { preferred: () => ({ input: '', output: NONE_DEVICE }), onInput() {}, onOutputOpen() {} });
    expect(await refused.request()).toBe(false);
    expect(refused.state).toBe('denied');
  });
});
