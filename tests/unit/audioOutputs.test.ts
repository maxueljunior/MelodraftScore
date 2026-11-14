import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAudioOutputs, listOutputs } from '../../tools/engine-probe/overlay/src/web/appjs/distr/audiooutputs.js';

// Item 2e4d: the browser's audio outputs for Preferences > Audio & MIDI > "Audio device", as the real app's
// WasapiAudioDriver lists them ("System default", which the app adds, then each endpoint by its name).

// What Chrome on Windows gives a page with the microphone permission (seen 2026-11-12 on this computer)
const NAMED = [
  { kind: 'audioinput', deviceId: 'default', label: 'Default - Microphone Array (AMD Audio Device)', groupId: 'g1' },
  { kind: 'audioinput', deviceId: 'mic-1', label: 'Microphone Array (AMD Audio Device)', groupId: 'g1' },
  { kind: 'videoinput', deviceId: '', label: '', groupId: '' },
  { kind: 'audiooutput', deviceId: 'default', label: 'Default - Alto-falantes (Realtek(R) Audio)', groupId: 'g1' },
  { kind: 'audiooutput', deviceId: 'communications', label: 'Communications - Alto-falantes (Realtek(R) Audio)', groupId: 'g1' },
  { kind: 'audiooutput', deviceId: 'out-1', label: 'Alto-falantes (Realtek(R) Audio)', groupId: 'g1' },
];
// ... and without it: one of each kind, with no id and no name
const UNNAMED = [
  { kind: 'audioinput', deviceId: '', label: '', groupId: '' },
  { kind: 'videoinput', deviceId: '', label: '', groupId: '' },
  { kind: 'audiooutput', deviceId: '', label: '', groupId: '' },
];

function fakeNavigator(devices: object[], permission = 'granted') {
  const listeners: Record<string, (() => void)[]> = {};
  const status = { state: permission, onchange: null as null | (() => void) };
  const nav = {
    devices,
    enumerated: 0,
    mediaDevices: {
      enumerateDevices: async () => { nav.enumerated++; return nav.devices; },
      addEventListener: (type: string, f: () => void) => { (listeners[type] ??= []).push(f); },
    },
    permissions: { query: async () => status },
    fire: (type: string) => (listeners[type] ?? []).forEach((f) => f()),
    status,
  };
  return nav;
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('listOutputs', () => {
  it('keeps the named outputs, without Chrome\'s "Default" and "Communications" entries, which are not devices', () => {
    expect(listOutputs(NAMED)).toEqual([{ id: 'out-1', name: 'Alto-falantes (Realtek(R) Audio)' }]);
  });
  it('has nothing when the browser doesn\'t name the outputs (no microphone permission)', () => {
    expect(listOutputs(UNNAMED)).toEqual([]);
    expect(listOutputs(undefined)).toEqual([]);
  });
});

describe('createAudioOutputs', () => {
  it('lists the outputs at start, without asking for anything, and tells the app', async () => {
    const nav = fakeNavigator(NAMED);
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const log: string[] = [];
    const outputs = createAudioOutputs({ navigator: nav, app: () => app, log: (t) => log.push(t) });
    await outputs.start();
    expect(outputs.outputs()).toEqual([{ id: 'out-1', name: 'Alto-falantes (Realtek(R) Audio)' }]);
    expect(outputs.has('out-1')).toBe(true);
    expect(outputs.has('default')).toBe(false);
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(1);
    expect(log).toContain('[js] audio outputs: Alto-falantes (Realtek(R) Audio)');
  });

  it('without the permission, an empty list and the app not told (it has "System default" already)', async () => {
    const nav = fakeNavigator(UNNAMED, 'prompt');
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const outputs = createAudioOutputs({ navigator: nav, app: () => app });
    await outputs.start();
    expect(outputs.outputs()).toEqual([]);
    expect(app._parityAudioOutputsChanged).not.toHaveBeenCalled();
  });

  it('a device plugged in or out: a new list, and the app told once per change', async () => {
    const nav = fakeNavigator(NAMED);
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const outputs = createAudioOutputs({ navigator: nav, app: () => app });
    await outputs.start();
    nav.devices = [...NAMED, { kind: 'audiooutput', deviceId: 'out-2', label: 'Headphones (USB)', groupId: 'g2' }];
    nav.fire('devicechange');
    await flush();
    await flush();
    expect(outputs.outputs().map((d) => d.id)).toEqual(['out-1', 'out-2']);
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(2);
    // a change that isn't an output (a microphone): nothing new
    nav.devices = [...nav.devices, { kind: 'audioinput', deviceId: 'mic-2', label: 'USB mic', groupId: 'g3' }];
    nav.fire('devicechange');
    await flush();
    await flush();
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(2);
    nav.devices = NAMED;
    nav.fire('devicechange');
    await flush();
    await flush();
    expect(outputs.outputs().map((d) => d.id)).toEqual(['out-1']);
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(3);
  });

  it('the microphone permission given later: the outputs get their names', async () => {
    const nav = fakeNavigator(UNNAMED, 'prompt');
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const outputs = createAudioOutputs({ navigator: nav, app: () => app });
    await outputs.start();
    await flush();
    nav.devices = NAMED;
    nav.status.state = 'granted';
    nav.status.onchange?.();
    await flush();
    await flush();
    expect(outputs.has('out-1')).toBe(true);
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(1);
  });

  it('a change during a read is read again after it', async () => {
    const nav = fakeNavigator(UNNAMED);
    const outputs = createAudioOutputs({ navigator: nav, app: () => null });
    const first = outputs.start();
    nav.devices = NAMED;
    const second = outputs.refresh();
    await first;
    await second;
    expect(outputs.has('out-1')).toBe(true);
    expect(nav.enumerated).toBe(2);
  });

  it('a browser without mediaDevices: nothing, and no error', async () => {
    const outputs = createAudioOutputs({ navigator: {}, app: () => null });
    await expect(outputs.start()).resolves.toBe(false);
    expect(outputs.outputs()).toEqual([]);
    await expect(outputs.request()).resolves.toBe(false);
  });
});

// Item 7g: the microphone permission asked for only when the user opens the Audio device box (the user's decision of
// 2026-11-13), and the list completed after the answer
describe('request (the Audio device box opened)', () => {
  // A browser that asks: getUserMedia answers when the test says, as a person clicking Allow or Block
  function askingNavigator(permission = 'prompt') {
    const nav = fakeNavigator(UNNAMED, permission) as ReturnType<typeof fakeNavigator> & Record<string, unknown>;
    const stopped: string[] = [];
    let answer: (allow: boolean) => void = () => {};
    const asked = vi.fn(() => new Promise((resolve, reject) => {
      answer = (allow) => {
        if (allow) {
          nav.devices = NAMED;
          nav.status.state = 'granted';
          resolve({ getTracks: () => [{ stop: () => stopped.push('mic') }] });
        } else {
          nav.status.state = 'denied';
          reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
        }
      };
    }));
    (nav.mediaDevices as Record<string, unknown>).getUserMedia = asked;
    return { nav, asked, stopped, answer: (allow: boolean) => answer(allow) };
  }

  it('nothing is asked at start; opening the box asks once, and Allow completes the list and stops the microphone', async () => {
    const { nav, asked, stopped, answer } = askingNavigator();
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const log: string[] = [];
    const outputs = createAudioOutputs({ navigator: nav, app: () => app, log: (t) => log.push(t) });
    await outputs.start();
    expect(asked).not.toHaveBeenCalled();
    const first = outputs.request();
    // opened again while the browser asks: no second question
    const second = outputs.request();
    expect(second).toBe(first);
    await flush();
    await flush();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledWith({ audio: true });
    answer(true);
    await expect(first).resolves.toBe(true);
    expect(outputs.outputs()).toEqual([{ id: 'out-1', name: 'Alto-falantes (Realtek(R) Audio)' }]);
    expect(app._parityAudioOutputsChanged).toHaveBeenCalledTimes(1);
    expect(stopped).toEqual(['mic']);
    expect(log).toContain('[js] audio outputs: the microphone permission given');
    // opened again: the outputs are named, nothing is asked
    await outputs.request();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('Block: the list stays "System default" alone, no error, and the browser isn\'t asked again', async () => {
    const { nav, asked, answer } = askingNavigator();
    const app = { _parityAudioOutputsChanged: vi.fn() };
    const log: string[] = [];
    const outputs = createAudioOutputs({ navigator: nav, app: () => app, log: (t) => log.push(t) });
    await outputs.start();
    const first = outputs.request();
    await flush();
    await flush();
    answer(false);
    await expect(first).resolves.toBe(false);
    expect(outputs.outputs()).toEqual([]);
    expect(app._parityAudioOutputsChanged).not.toHaveBeenCalled();
    expect(log).toContain('[js] audio outputs: the microphone permission not given (NotAllowedError)');
    await outputs.request();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('the question closed without an answer (still "prompt"): opening the box again asks again', async () => {
    const { nav, asked } = askingNavigator();
    (nav.mediaDevices as Record<string, unknown>).getUserMedia = asked.mockImplementation(() => Promise.reject(Object.assign(new Error('dismissed'), { name: 'NotAllowedError' })));
    const outputs = createAudioOutputs({ navigator: nav, app: () => null });
    await outputs.start();
    await outputs.request();
    await outputs.request();
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('the permission given already: the outputs are named from the start, and opening the box asks nothing', async () => {
    const { nav, asked } = askingNavigator('granted');
    nav.devices = NAMED;
    const outputs = createAudioOutputs({ navigator: nav, app: () => null });
    await outputs.start();
    await outputs.request();
    expect(asked).not.toHaveBeenCalled();
    expect(outputs.has('out-1')).toBe(true);
  });
});

// The driver plays to the chosen output with AudioContext.setSinkId
const g = globalThis as Record<string, unknown>;
afterEach(() => {
  delete g.window;
  vi.resetModules();
  vi.restoreAllMocks();
});

async function freshDriver() {
  return (await import('../../tools/engine-probe/overlay/src/web/appjs/distr/audiodriver.js')).default;
}

describe('the audio driver and the chosen output (item 2e4d)', () => {
  const list = { outputs: () => [{ id: 'out-1', name: 'Speakers' }], has: (id: string) => id === 'out-1' };

  it('lists nothing and refuses an output where the browser has no setSinkId (Firefox, Safari)', async () => {
    g.window = { AudioContext: class {} };
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const driver = await freshDriver();
    driver.outputs = list;
    expect(driver.canChooseOutput()).toBe(false);
    expect(driver.outputDevices()).toEqual([]);
    expect(driver.setOutputDevice('out-1')).toBe(false);
    expect(driver.setOutputDevice('default')).toBe(true);
    expect(driver.sinkId).toBe('');
    // item 7g: the Audio device box opened asks nothing where no output can be chosen
    const request = vi.fn();
    driver.outputs = { ...list, request };
    expect(driver.requestOutputNames()).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it('with setSinkId: the outputs, the chosen one set on the context, and the default as ""', async () => {
    const sinks: string[] = [];
    class Context {
      sinkId = '';
      sampleRate = 48000;
      baseLatency = 0.01;
      destination = { channelCount: 2 };
      audioWorklet = { addModule: async () => {} };
      setSinkId(id: string) { sinks.push(id); this.sinkId = id; return Promise.resolve(); }
      resume() {}
    }
    g.window = { AudioContext: Context };
    g.AudioWorkletNode = class { port = { postMessage() {}, onmessage: null }; connect() {} disconnect() {} };
    g.fetch = async () => ({ text: async () => '' });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const driver = await freshDriver();
    driver.outputs = list;
    expect(driver.outputDevices()).toEqual([{ id: 'out-1', name: 'Speakers' }]);
    // chosen before the context exists: set when it is made
    expect(driver.setOutputDevice('out-1')).toBe(true);
    await driver.setup({}, {});
    expect(sinks).toEqual(['out-1']);
    // an output that isn't there is refused, and nothing changes
    expect(driver.setOutputDevice('gone')).toBe(false);
    expect(driver.sinkId).toBe('out-1');
    // back to the system's default
    expect(driver.setOutputDevice('default')).toBe(true);
    expect(sinks).toEqual(['out-1', '']);
    // the same output again: no new call
    expect(driver.setOutputDevice('')).toBe(true);
    expect(sinks).toEqual(['out-1', '']);
    // item 7g: the Audio device box opened asks the browser for the outputs' names
    const request = vi.fn();
    driver.outputs = { ...list, request };
    expect(driver.requestOutputNames()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    delete g.AudioWorkletNode;
    delete g.fetch;
  });
});
