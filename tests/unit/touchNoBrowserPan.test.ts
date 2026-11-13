// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cancelsBrowserPan, installNoBrowserPan } from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7a2: a quick drag of a finger over the app is no fling of the page (Chrome took the next tap to stop the
// fling, without a click, and a dialog's close button did nothing); outside Qt's screen nothing changes
describe('no fling of the page under a finger (item 7a2)', () => {
  const page = () => {
    const screen = document.createElement('div');
    const host = document.createElement('div');
    screen.appendChild(host);
    const bar = document.createElement('button');
    document.body.append(screen, bar);
    return { screen, host, bar };
  };
  const move = (target: Element, cancelable = true) => {
    const event = new Event('touchmove', { bubbles: true, cancelable, composed: true });
    target.dispatchEvent(event);
    return event;
  };

  it('cancels a cancelable move inside Qt\'s screen only', () => {
    const { screen, host, bar } = page();
    expect(cancelsBrowserPan({ cancelable: true, target: host }, screen)).toBe(true);
    expect(cancelsBrowserPan({ cancelable: false, target: host }, screen)).toBe(false);
    expect(cancelsBrowserPan({ cancelable: true, target: bar }, screen)).toBe(false);
    expect(cancelsBrowserPan(null, screen)).toBe(false);
    expect(cancelsBrowserPan({ cancelable: true, target: host }, null)).toBe(false);
  });

  it('listens to the window\'s touchmove, not passive, and prevents the default inside the screen', () => {
    const { screen, host, bar } = page();
    const added: [string, AddEventListenerOptions | boolean | undefined][] = [];
    const win = {
      addEventListener: (type: string, listener: EventListener, options?: AddEventListenerOptions | boolean) => {
        added.push([type, options]);
        window.addEventListener(type, listener, options);
      },
    };
    const onMove = installNoBrowserPan(win, screen);
    try {
      expect(added).toEqual([['touchmove', { passive: false, capture: true }]]);
      expect(move(host).defaultPrevented).toBe(true);
      expect(move(bar).defaultPrevented).toBe(false);
      expect(move(host, false).defaultPrevented).toBe(false);
    } finally {
      window.removeEventListener('touchmove', onMove, { capture: true });
    }
  });
});
