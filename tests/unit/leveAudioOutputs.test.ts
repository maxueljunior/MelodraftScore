// Preferences > Audio & MIDI > "Audio device" (leve/src/audioOutputs.ts, item L3k of docs/LEVE.md), as the prototype
// lists the outputs (item 2e4d, distr/audiooutputs.js): real devices only, with a name; the microphone asked for only
// when the box opens and the outputs have no names yet.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioOutputs, listOutputs } from '../../leve/src/audioOutputs';

const out = (deviceId: string, label: string) => ({ kind: 'audiooutput' as MediaDeviceKind, deviceId, label });

describe('listOutputs', () => {
  it('keeps the named outputs, without Chrome’s Default and Communications entries nor the inputs', () => {
    expect(
      listOutputs([
        out('default', 'Default - Alto-falantes (Realtek(R) Audio)'),
        out('communications', 'Communications - Alto-falantes (Realtek(R) Audio)'),
        out('a1', 'Alto-falantes (Realtek(R) Audio)'),
        { kind: 'audioinput', deviceId: 'm1', label: 'Microfone' },
        out('h1', 'Fones (USB)'),
      ]),
    ).toEqual([
      { id: 'a1', name: 'Alto-falantes (Realtek(R) Audio)' },
      { id: 'h1', name: 'Fones (USB)' },
    ]);
  });

  it('gives nothing for the one nameless output a browser shows without the microphone permission', () => {
    expect(listOutputs([out('', '')])).toEqual([]);
    expect(listOutputs(null)).toEqual([]);
  });
});

/** A browser with setSinkId, its devices and the microphone permission, all made up. */
function fakeBrowser(permission: PermissionState, named: boolean) {
  let state = permission;
  const devices = [out('a1', 'Alto-falantes'), out('h1', 'Fones')];
  const listeners: (() => void)[] = [];
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => {
    state = 'granted';
    return { getTracks: () => [{ stop }] } as unknown as MediaStream;
  });
  const nav = {
    mediaDevices: {
      enumerateDevices: async () => (state === 'granted' || named ? devices : [out('', '')]),
      getUserMedia,
      addEventListener: (_: string, listener: () => void) => listeners.push(listener),
    },
    permissions: { query: async () => ({ state, addEventListener() {} }) },
  } as unknown as Navigator;
  return { nav, getUserMedia, stop, devices, change: () => listeners.forEach((l) => l()) };
}

describe('AudioOutputs', () => {
  afterEach(() => vi.unstubAllGlobals());
  const withSinkId = () => vi.stubGlobal('window', { AudioContext: class { setSinkId() {} } });

  it('asks for the microphone when the box opens and the outputs have no names, and stops the stream at once', async () => {
    withSinkId();
    const browser = fakeBrowser('prompt', false);
    const outputs = new AudioOutputs(browser.nav);
    await outputs.watch();
    expect(outputs.list()).toEqual([]);
    expect(outputs.willAsk()).toBe(true);
    await outputs.request();
    expect(browser.getUserMedia).toHaveBeenCalledTimes(1);
    expect(browser.stop).toHaveBeenCalledTimes(1);
    expect(outputs.list().map((d) => d.name)).toEqual(['Alto-falantes', 'Fones']);
    // Named now: nothing more is asked
    expect(outputs.willAsk()).toBe(false);
    await outputs.request();
    expect(browser.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('asks nothing when the permission was refused, nor where the sound cannot go to a chosen output', async () => {
    withSinkId();
    const refused = fakeBrowser('denied', false);
    const outputs = new AudioOutputs(refused.nav);
    await outputs.watch();
    expect(outputs.willAsk()).toBe(false);
    await outputs.request();
    expect(refused.getUserMedia).not.toHaveBeenCalled();

    vi.stubGlobal('window', { AudioContext: class {} });
    const firefox = fakeBrowser('prompt', false);
    const none = new AudioOutputs(firefox.nav);
    await none.watch();
    expect(none.willAsk()).toBe(false);
    await none.request();
    expect(firefox.getUserMedia).not.toHaveBeenCalled();
  });

  it('tells its listeners when a device is plugged in or out', async () => {
    withSinkId();
    const browser = fakeBrowser('granted', true);
    const outputs = new AudioOutputs(browser.nav);
    await outputs.watch();
    const told = vi.fn();
    outputs.onChange(told);
    browser.devices.pop();
    browser.change();
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
    expect(outputs.has('h1')).toBe(false);
    expect(outputs.has('a1')).toBe(true);
  });
});
