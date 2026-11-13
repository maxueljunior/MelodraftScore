// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  TOUCH_TITLE_BAR_CSS,
  TOUCH_TITLE_BAR_STYLE_ID,
  addTitleBarStyle,
  installTouchTitleBars,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7a: the dialogs' title bars, which Qt for WebAssembly draws in the page with its own CSS (22 px high,
// a close button of 18), at a finger's size on a touch screen
describe('the title bars at a finger\'s size (item 7a)', () => {
  it('makes the bar 44 px high and its buttons 44 wide, with the title in a sans-serif', () => {
    const height = Number(TOUCH_TITLE_BAR_CSS.match(/\.title-bar \{ height: (\d+)px; padding-bottom: (\d+)px; \}/)?.slice(1).reduce((a, b) => Number(a) + Number(b), 0));
    expect(height).toBe(44);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.image-button\.action-button \{ width: 44px; \}/);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.image-button \{ height: 40px; \}/);
    expect(TOUCH_TITLE_BAR_CSS).toMatch(/\.window-name \{ font-family: system-ui, sans-serif; font-size: 16px; \}/);
  });

  it('puts its style into a shadow root once, after what is there (Qt\'s own style)', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const qt = document.createElement('style');
    root.appendChild(qt);
    expect(addTitleBarStyle(root, document)).toBe(true);
    expect(addTitleBarStyle(root, document)).toBe(false);
    const styles = root.querySelectorAll('style');
    expect(styles.length).toBe(2);
    expect(styles[0]).toBe(qt);
    expect(styles[1].id).toBe(TOUCH_TITLE_BAR_STYLE_ID);
    expect(styles[1].textContent).toBe(TOUCH_TITLE_BAR_CSS);
  });

  it('waits for the shadow root Qt attaches to a <div> in the page\'s container when the app starts', () => {
    vi.useFakeTimers();
    try {
      const container = document.createElement('div');
      document.body.appendChild(container);
      installTouchTitleBars(window, document, container);
      vi.advanceTimersByTime(500);
      // Qt's screen: an intermediate <div> with the shadow root, and Qt's style in it
      const host = document.createElement('div');
      container.appendChild(host);
      const root = host.attachShadow({ mode: 'open' });
      root.appendChild(document.createElement('style'));
      expect(root.getElementById(TOUCH_TITLE_BAR_STYLE_ID)).toBeNull();
      vi.advanceTimersByTime(60);
      expect(root.getElementById(TOUCH_TITLE_BAR_STYLE_ID)).not.toBeNull();
      // and only once
      vi.advanceTimersByTime(1000);
      expect(root.querySelectorAll(`#${TOUCH_TITLE_BAR_STYLE_ID}`).length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
