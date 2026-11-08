import { describe, expect, it } from 'vitest';
import { LOCKED_KEYS, installFullScreen } from '../../tools/engine-probe/overlay/src/web/appjs/distr/fullscreen.js';

// A document with the Fullscreen API, as Chrome's: requestFullscreen and exitFullscreen change
// fullscreenElement and send "fullscreenchange".
function fakeDoc({ refuse = false, prefixed = false } = {}) {
  const listeners: Record<string, Array<() => void>> = {};
  const calls: string[] = [];
  const doc: any = {
    fullscreenElement: null,
    addEventListener: (type: string, fn: () => void) => { (listeners[type] ??= []).push(fn); },
    fire: (type: string) => (listeners[type] ?? []).forEach((fn) => fn()),
    listeners,
    calls,
  };
  const element: any = {};
  const request = function (this: any, options: any) {
    calls.push(`request ${options?.navigationUI}`);
    if (refuse) return Promise.reject(Object.assign(new Error('no'), { name: 'TypeError' }));
    doc[prefixed ? 'webkitFullscreenElement' : 'fullscreenElement'] = this;
    doc.fire(prefixed ? 'webkitfullscreenchange' : 'fullscreenchange');
    return Promise.resolve();
  };
  const exit = function () {
    calls.push('exit');
    doc[prefixed ? 'webkitFullscreenElement' : 'fullscreenElement'] = null;
    doc.fire(prefixed ? 'webkitfullscreenchange' : 'fullscreenchange');
    return Promise.resolve();
  };
  if (prefixed) {
    delete doc.fullscreenElement;
    element.webkitRequestFullscreen = request;
    doc.webkitExitFullscreen = exit;
  } else {
    element.requestFullscreen = request;
    doc.exitFullscreen = exit;
  }
  doc.documentElement = element;
  return doc;
}

function fakeKeyboard(calls: string[], { refuse = false } = {}) {
  return {
    lock: (codes: string[]) => {
      calls.push(`lock ${codes.length}`);
      return refuse ? Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })) : Promise.resolve();
    },
    unlock: () => { calls.push('unlock'); },
  };
}

const quiet = { warn: () => {} };

describe('full screen (View > Full screen, item 2f2)', () => {
  it('locks the keys first, then asks for full screen, and tells the app', async () => {
    const doc = fakeDoc();
    const changes: boolean[] = [];
    const fs = installFullScreen({ doc, keyboard: fakeKeyboard(doc.calls), onChange: (on) => changes.push(on), log: quiet });
    expect(fs.isFullScreen()).toBe(false);
    expect(await fs.toggle()).toBe(true);
    expect(doc.calls).toEqual([`lock ${LOCKED_KEYS.length}`, 'request hide']);
    expect(fs.isFullScreen()).toBe(true);
    expect(fs.locked).toBe(true);
    expect(changes).toEqual([true]);

    expect(await fs.toggle()).toBe(true);
    expect(doc.calls.slice(2)).toEqual(['exit', 'unlock']);
    expect(fs.locked).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('follows the browser when the user leaves full screen there (holding Esc)', async () => {
    const doc = fakeDoc();
    const changes: boolean[] = [];
    const fs = installFullScreen({ doc, keyboard: fakeKeyboard(doc.calls), onChange: (on) => changes.push(on), log: quiet });
    await fs.enter();
    doc.fullscreenElement = null;
    doc.fire('fullscreenchange');
    expect(changes).toEqual([true, false]);
    expect(doc.calls).toContain('unlock');
    expect(fs.isFullScreen()).toBe(false);
  });

  it('locks the keys the browser keeps for itself, but not Tab (Alt+Tab)', () => {
    for (const code of ['KeyT', 'KeyN', 'KeyW', 'Escape', 'PageUp', 'PageDown', 'Digit1', 'Digit9']) {
      expect(LOCKED_KEYS).toContain(code);
    }
    expect(LOCKED_KEYS).not.toContain('Tab');
    expect(new Set(LOCKED_KEYS).size).toBe(LOCKED_KEYS.length);
  });

  it('goes to full screen without the lock (an insecure page, or a browser without it)', async () => {
    const doc = fakeDoc();
    const changes: boolean[] = [];
    const fs = installFullScreen({ doc, keyboard: undefined, onChange: (on) => changes.push(on), log: quiet });
    expect(await fs.toggle()).toBe(true);
    expect(fs.locked).toBe(false);
    expect(changes).toEqual([true]);
  });

  it('goes to full screen when the lock is refused', async () => {
    const doc = fakeDoc();
    const fs = installFullScreen({ doc, keyboard: fakeKeyboard(doc.calls, { refuse: true }), log: quiet });
    expect(await fs.toggle()).toBe(true);
    await Promise.resolve();
    expect(fs.isFullScreen()).toBe(true);
    expect(fs.locked).toBe(false);
  });

  it('releases the lock when full screen is refused (no key press or click)', async () => {
    const doc = fakeDoc({ refuse: true });
    const changes: boolean[] = [];
    const fs = installFullScreen({ doc, keyboard: fakeKeyboard(doc.calls), onChange: (on) => changes.push(on), log: quiet });
    expect(await fs.toggle()).toBe(false);
    expect(doc.calls).toEqual([`lock ${LOCKED_KEYS.length}`, 'request hide', 'unlock']);
    expect(changes).toEqual([]);
  });

  it('uses the prefixed names of older Safari', async () => {
    const doc = fakeDoc({ prefixed: true });
    const changes: boolean[] = [];
    const fs = installFullScreen({ doc, keyboard: undefined, onChange: (on) => changes.push(on), log: quiet });
    await fs.toggle();
    expect(fs.isFullScreen()).toBe(true);
    await fs.toggle();
    expect(changes).toEqual([true, false]);
    expect(Object.keys(doc.listeners)).toEqual(['webkitfullscreenchange']);
  });

  it('does nothing in a browser without full screen for a page (iPhone)', async () => {
    const doc = fakeDoc();
    delete doc.documentElement.requestFullscreen;
    const fs = installFullScreen({ doc, keyboard: fakeKeyboard(doc.calls), log: quiet });
    expect(await fs.toggle()).toBe(false);
    expect(doc.calls).toEqual([]);
  });
});
