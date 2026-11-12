import { describe, expect, it } from 'vitest';
import {
  channelMessageLength,
  createWebMidi,
  listInputs,
  packChannelMessages,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/webmidi.js';

// A fake MIDIInput and MIDIAccess, as Chrome gives them
function fakeInput(id: string, name: string) {
  return {
    id, name, state: 'connected', connection: 'closed',
    onmidimessage: null as null | ((e: { data: Uint8Array; timeStamp: number }) => void),
    opened: 0, closed: 0,
    open() { this.opened++; this.connection = 'open'; return Promise.resolve(this); },
    close() { this.closed++; this.connection = 'closed'; return Promise.resolve(this); },
  };
}
function fakeAccess(inputs: ReturnType<typeof fakeInput>[]) {
  const map = new Map(inputs.map((p) => [p.id, p]));
  return { inputs: map, outputs: new Map(), onstatechange: null as null | (() => void) };
}
function fakeNavigator(access: ReturnType<typeof fakeAccess>, permission = 'granted', deny = false) {
  const nav = {
    asked: 0,
    permissions: { query: async () => ({ state: permission }) },
    requestMIDIAccess(options: unknown) {
      nav.asked++;
      nav.options = options;
      if (deny) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
      return Promise.resolve(access);
    },
    options: null as unknown,
  };
  return nav;
}
function fakeApp() {
  const app = {
    changed: [] as number[],
    messages: [] as [number, number][],
    _parityMidiDevicesChanged(first: number) { app.changed.push(first); },
    _parityMidiMessage(packed: number, ms: number) { app.messages.push([packed, ms]); },
  };
  return app;
}

describe('channel messages, packed as WinMM gives them', () => {
  it('knows the length of each channel message', () => {
    expect(channelMessageLength(0x90)).toBe(3);
    expect(channelMessageLength(0x8F)).toBe(3);
    expect(channelMessageLength(0xB0)).toBe(3);
    expect(channelMessageLength(0xC3)).toBe(2);
    expect(channelMessageLength(0xD0)).toBe(2);
    expect(channelMessageLength(0xE0)).toBe(3);
    expect(channelMessageLength(0xF0)).toBe(0);
    expect(channelMessageLength(0xF8)).toBe(0);
    expect(channelMessageLength(0x40)).toBe(0);
  });

  it('packs status | data1 << 8 | data2 << 16', () => {
    // note on, middle C, velocity 100, channel 1
    expect(packChannelMessages([0x90, 60, 100])).toEqual([0x90 | (60 << 8) | (100 << 16)]);
    // a program change has one data byte
    expect(packChannelMessages([0xC0, 5])).toEqual([0xC0 | (5 << 8)]);
    // note off on channel 16
    expect(packChannelMessages(new Uint8Array([0x8F, 61, 0]))).toEqual([0x8F | (61 << 8)]);
  });

  it('splits several messages and leaves out system messages, as Event::fromMidi10Package does', () => {
    const data = [0xF8, 0x90, 60, 100, 0xF0, 1, 2, 3, 0xF7, 0x80, 60, 0, 0xFE, 0xF2, 1, 2, 0xB0, 64, 127];
    expect(packChannelMessages(data)).toEqual([
      0x90 | (60 << 8) | (100 << 16),
      0x80 | (60 << 8),
      0xB0 | (64 << 8) | (127 << 16),
    ]);
    expect(packChannelMessages([])).toEqual([]);
    expect(packChannelMessages(null)).toEqual([]);
  });
});

describe('the browser\'s MIDI inputs', () => {
  it('lists the connected ones, in the browser\'s order', () => {
    const a = fakeInput('a', 'Keyboard A');
    const b = fakeInput('b', 'Keyboard B');
    b.state = 'disconnected';
    expect(listInputs(fakeAccess([a, b]))).toEqual([{ id: 'a', name: 'Keyboard A' }]);
    expect(listInputs(null)).toEqual([]);
  });

  it('opens the devices at start only when the site already has the permission', async () => {
    const access = fakeAccess([fakeInput('a', 'Keyboard A')]);
    const nav = fakeNavigator(access, 'prompt');
    const app = fakeApp();
    const midi = createWebMidi({ navigator: nav, app: () => app });
    expect(await midi.start()).toBe(false);
    expect(nav.asked).toBe(0);
    expect(midi.state()).toBe('prompt');
    expect(midi.inputs()).toEqual([]);
    // Preferences > Audio & MIDI opens: the page asks, and the app is told it is the first list
    expect(await midi.request()).toBe(true);
    expect(nav.asked).toBe(1);
    expect(nav.options).toEqual({ sysex: false });
    expect(midi.inputs()).toEqual([{ id: 'a', name: 'Keyboard A' }]);
    expect(app.changed).toEqual([1]);
    // asking again doesn't ask the browser again
    expect(await midi.request()).toBe(true);
    expect(nav.asked).toBe(1);
  });

  it('with the permission, has the devices from the start', async () => {
    const nav = fakeNavigator(fakeAccess([fakeInput('a', 'Keyboard A')]), 'granted');
    const app = fakeApp();
    const midi = createWebMidi({ navigator: nav, app: () => app });
    expect(await midi.start()).toBe(true);
    expect(midi.state()).toBe('granted');
    expect(midi.inputs()).toEqual([{ id: 'a', name: 'Keyboard A' }]);
  });

  it('without Web MIDI (Safari) or when the user says no, has no device', async () => {
    const app = fakeApp();
    const safari = createWebMidi({ navigator: { permissions: { query: async () => ({ state: 'prompt' }) } }, app: () => app });
    expect(await safari.start()).toBe(false);
    expect(safari.state()).toBe('unsupported');
    expect(await safari.request()).toBe(false);
    const denied = createWebMidi({ navigator: fakeNavigator(fakeAccess([]), 'prompt', true), app: () => app });
    expect(await denied.request()).toBe(false);
    expect(denied.state()).toBe('denied');
    expect(denied.inputs()).toEqual([]);
    expect(denied.connectInput('a')).toBe(false);
    expect(app.changed).toEqual([]);
  });

  it('tells the app when a keyboard is plugged in or out, and not for a port only opened', async () => {
    const a = fakeInput('a', 'Keyboard A');
    const access = fakeAccess([a]);
    const app = fakeApp();
    const midi = createWebMidi({ navigator: fakeNavigator(access), app: () => app });
    await midi.start();
    expect(app.changed).toEqual([1]);
    a.connection = 'open';
    access.onstatechange!();
    expect(app.changed).toEqual([1]);
    const b = fakeInput('b', 'Keyboard B');
    access.inputs.set('b', b);
    access.onstatechange!();
    expect(app.changed).toEqual([1, 0]);
    expect(midi.inputs().map((d) => d.name)).toEqual(['Keyboard A', 'Keyboard B']);
    b.state = 'disconnected';
    access.onstatechange!();
    expect(app.changed).toEqual([1, 0, 0]);
    expect(midi.inputs().map((d) => d.name)).toEqual(['Keyboard A']);
  });

  it('listens only to the connected input, and gives the app its channel messages', async () => {
    const a = fakeInput('a', 'Keyboard A');
    const b = fakeInput('b', 'Keyboard B');
    const app = fakeApp();
    let clock = 1000;
    const midi = createWebMidi({ navigator: fakeNavigator(fakeAccess([a, b])), app: () => app, now: () => clock });
    await midi.start();
    expect(midi.connectInput('nope')).toBe(false);
    expect(midi.connectInput('a')).toBe(true);
    expect(midi.connectedInput()).toBe('a');
    expect(a.opened).toBe(1);
    a.onmidimessage!({ data: new Uint8Array([0x90, 64, 90]), timeStamp: 1250.4 });
    a.onmidimessage!({ data: new Uint8Array([0xF8]), timeStamp: 1260 });
    expect(app.messages).toEqual([[0x90 | (64 << 8) | (90 << 16), 250]]);
    // another device: the first is no longer listened to
    expect(midi.connectInput('b')).toBe(true);
    expect(a.onmidimessage).toBe(null);
    expect(a.closed).toBe(1);
    midi.disconnectInput();
    expect(b.onmidimessage).toBe(null);
    expect(midi.connectedInput()).toBe('');
  });
});
