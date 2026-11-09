import { afterEach, describe, expect, it, vi } from 'vitest';

// Item 4c: Playwright's WebKit for Windows has no Web Audio (no AudioContext). The driver used to throw there,
// an error on the page; now it says so and the app goes on without sound.
const g = globalThis as Record<string, unknown>;

afterEach(() => {
  delete g.window;
  delete g.AudioWorkletNode;
  vi.resetModules();
  vi.restoreAllMocks();
});

async function freshDriver() {
  return (await import('../../tools/engine-probe/overlay/src/web/appjs/distr/audiodriver.js')).default;
}

describe('the audio driver without Web Audio (item 4c)', () => {
  it('goes on without sound instead of throwing when the browser has no AudioContext', async () => {
    g.window = {};
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const driver = await freshDriver();
    await expect(driver.setup({}, {})).resolves.toBeUndefined();
    expect(driver.unavailable).toBe(true);
    expect(driver.inited).toBe(false);
    expect(log).toHaveBeenCalledWith('[js] no Web Audio in this browser (AudioContext): the app goes on without sound');
    // Nothing else throws afterwards: the sound font messages, resume, suspend, open and close
    expect(() => driver.postToEngine({ type: 'ADD_SOUND_FONT' })).not.toThrow();
    expect(() => driver.resume()).not.toThrow();
    expect(() => driver.suspend()).not.toThrow();
    expect(() => driver.open()).not.toThrow();
    expect(() => driver.close()).not.toThrow();
  });

  it('also without AudioWorklet (an AudioContext alone cannot run the engine)', async () => {
    g.window = { AudioContext: class {} };
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const driver = await freshDriver();
    await driver.setup({}, {});
    expect(driver.unavailable).toBe(true);
  });
});
