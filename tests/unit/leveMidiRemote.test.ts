// Preferences > MIDI mappings (leve/src/midiRemote.ts, item L5r3 of docs/LEVE.md), as the desktop's MidiRemote: the
// file written byte for byte as the real app writes midi_mappings.xml (tests/fixtures/midi/mappings, kept by
// tools/engine-probe/keys/midimap-real.ps1), read as it reads it, and each message of the keyboard taken by a mapping
// or passed on to the note input, with "Advance to next note on key release".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MidiDevices, NONE_DEVICE } from '../../leve/src/midiDevices';
import { MidiRemote, pageMappings, readMappings, remoteEventOf, writeMappings, type MappingsStore, type MidiMapping } from '../../leve/src/midiRemote';

const fixture = (name: string) => readFileSync(join(__dirname, '../fixtures/midi/mappings', name), 'utf8');
const on = (note: number, velocity = 100) => 0x90 | (note << 8) | (velocity << 16);
const off = (note: number) => 0x80 | (note << 8);
const cc = (index: number, value: number) => 0xb0 | (index << 8) | (value << 16);

function memoryStore(xml: string | null = null) {
  const store = { xml, writes: 0 } as { xml: string | null; writes: number } & MappingsStore;
  store.get = () => store.xml;
  store.set = (text) => {
    store.xml = text;
    store.writes += 1;
    return true;
  };
  store.remove = () => {
    store.xml = null;
  };
  return store;
}

/** The page's list with `set` applied (the action's event). */
function page(list: MidiMapping[], set: Record<string, [0 | 1 | 2, number]>): MidiMapping[] {
  const all = pageMappings(list);
  for (const m of all) if (set[m.action]) m.event = { type: set[m.action][0], value: set[m.action][1] };
  return all;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the mappings file', () => {
  it('is written as the real app writes it: OK with none, two assigned, one cleared, all cleared', () => {
    expect(writeMappings(pageMappings([]))).toBe(fixture('ok/midi_mappings.after.xml'));
    expect(writeMappings(page([], { play: [1, 60], loop: [2, 64] }))).toBe(fixture('mapped/midi_mappings.after.xml'));
    const mapped = readMappings(fixture('mapped.xml'));
    expect(writeMappings(page(mapped, { play: [0, -1] }))).toBe(fixture('clear/midi_mappings.after.xml'));
    expect(writeMappings(page(mapped, { play: [0, -1], loop: [0, -1] }))).toBe(fixture('clearall/midi_mappings.after.xml'));
  });

  it('is read as the real app reads it: only the valid mappings, nothing from another root or no file', () => {
    expect(readMappings(fixture('mapped.xml'))).toEqual([
      { action: 'loop', event: { type: 2, value: 64 } },
      { action: 'play', event: { type: 1, value: 60 } },
    ]);
    expect(readMappings(fixture('ok/midi_mappings.after.xml'))).toEqual([]);
    expect(readMappings('<Other><Event><key>play</key><EventType>1</EventType><EventValue>60</EventValue></Event></Other>')).toEqual([]);
    expect(readMappings(null)).toEqual([]);
    // the page shows the 19 actions in allMidiActions's order, the mapped ones with their event
    const shown = pageMappings(readMappings(fixture('mapped.xml')));
    expect(shown).toHaveLength(19);
    expect(shown[0]).toEqual({ action: 'rewind', event: { type: 0, value: -1 } });
    expect(shown[2]).toEqual({ action: 'play', event: { type: 1, value: 60 } });
  });

  it('is written only when the mappings changed, and removed by reset', () => {
    const store = memoryStore(fixture('mapped.xml'));
    const remote = new MidiRemote(store);
    // the page's 19 differ from the 2 read: written, as on the desktop's OK
    expect(remote.set(pageMappings(remote.list()))).toBe(true);
    expect(store.writes).toBe(1);
    expect(store.xml).toBe(fixture('mapped/midi_mappings.after.xml'));
    expect(remote.set(pageMappings(remote.list()))).toBe(true);
    expect(store.writes).toBe(1);
    remote.reset();
    expect(store.xml).toBeNull();
    expect(remote.list()).toEqual([]);
  });
});

describe('MidiRemote::process', () => {
  const mapped = () => new MidiRemote(memoryStore(writeMappings(page([], { play: [1, 60], loop: [2, 64], 'realtime-advance': [1, 21] }))));

  it('runs the action of a mapped key or control, and passes the rest on', () => {
    const remote = mapped();
    const run = vi.fn();
    expect(remote.process(on(60), true, run)).toBe(true);
    expect(remote.process(cc(64, 127), true, run)).toBe(true);
    expect(run.mock.calls).toEqual([['play'], ['loop']]);
    expect(remote.process(on(62), true, run)).toBe(false);
    // (a program change or a pitch bend is never a mapping)
    expect(remote.process(0xe0 | (64 << 16), true, run)).toBe(false);
    expect(remote.process(0xc0 | (60 << 8), true, run)).toBe(false);
    expect(remote.eventOf('loop')).toEqual({ type: 2, value: 64 });
    expect(remoteEventOf(on(60))).toEqual({ type: 1, value: 60 });
  });

  it('ignores the releases, but for the key of "Real-time advance" with "Advance to next note on key release"', () => {
    const remote = mapped();
    const run = vi.fn();
    // note off, note on of velocity 0, control at 0: releases, passed on
    expect(remote.process(off(60), true, run)).toBe(false);
    expect(remote.process(on(60, 0), true, run)).toBe(false);
    expect(remote.process(cc(64, 0), true, run)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    // the real-time advance's key advances when pressed and when released
    expect(remote.process(on(21), true, run)).toBe(true);
    expect(remote.process(off(21), true, run)).toBe(true);
    expect(remote.process(on(21, 0), true, run)).toBe(true);
    expect(run.mock.calls).toEqual([['realtime-advance'], ['realtime-advance'], ['realtime-advance']]);
    // with the option off, only when pressed
    run.mockClear();
    expect(remote.process(off(21), false, run)).toBe(false);
    expect(remote.process(on(21), false, run)).toBe(true);
    expect(run.mock.calls).toEqual([['realtime-advance']]);
  });

  it('passes everything on while the Assign dialog waits for a key', () => {
    const remote = mapped();
    const run = vi.fn();
    remote.settingMode = true;
    expect(remote.process(on(60), true, run)).toBe(false);
    remote.settingMode = false;
    expect(remote.process(on(60), true, run)).toBe(true);
  });
});

describe('the keyboard', () => {
  it('asks MidiRemote first for each message: a mapped one is not given to the note input; the listeners get them all', async () => {
    vi.useFakeTimers();
    const inputs = new Map<string, { id: string; name: string; state: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null; open(): Promise<void>; close(): Promise<void> }>();
    inputs.set('k1', { id: 'k1', name: 'Keyboard', state: 'connected', onmidimessage: null, open: () => Promise.resolve(), close: () => Promise.resolve() });
    const access = { inputs, outputs: new Map(), onstatechange: null };
    const nav = { requestMIDIAccess: () => Promise.resolve(access), permissions: { query: () => Promise.resolve({ state: 'granted' }) } } as unknown as Navigator;
    const batches: number[][] = [];
    const heard: number[] = [];
    const remote = new MidiRemote(memoryStore(writeMappings(page([], { play: [1, 60] }))));
    const run = vi.fn();
    const devices = new MidiDevices(nav, {
      preferred: () => ({ input: '', output: NONE_DEVICE }),
      onInput: (m) => batches.push(m),
      onOutputOpen() {},
      remote: (packed) => remote.process(packed, true, run),
    });
    await devices.start();
    expect(devices.inputName()).toBe('Keyboard');
    const stop = devices.onMessage((packed) => heard.push(packed));
    const key = inputs.get('k1')!.onmidimessage!;
    key({ data: new Uint8Array([0x90, 60, 100]) });
    key({ data: new Uint8Array([0x90, 62, 100]) });
    key({ data: new Uint8Array([0x80, 60, 0]) });
    expect(run.mock.calls).toEqual([['play']]);
    vi.advanceTimersByTime(20);
    // the mapped key's release goes on to the note input, as on the desktop
    expect(batches).toEqual([[on(62), off(60)]]);
    expect(heard).toEqual([on(60), on(62), off(60)]);
    stop();
    key({ data: new Uint8Array([0x90, 64, 100]) });
    expect(heard).toHaveLength(3);
  });
});
