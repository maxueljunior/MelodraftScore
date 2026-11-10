// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  FIELD_MARGIN,
  TEXT_INPUT_ATTRIBUTES,
  installBackAsEscape,
  isDrag,
  DRAG_DISTANCE,
  installSoftKeyboard,
  isAutoFocus,
  isTapOnField,
  keyboardShown,
  pageShiftForField,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

describe('the on-screen keyboard (item 4d)', () => {
  it('tells a keyboard from a small change of the visible height', () => {
    // The emulated Galaxy Tab: 872 CSS px of page, 536 with Gboard up
    expect(keyboardShown(872, 536)).toBe(true);
    expect(keyboardShown(872, 872)).toBe(false);
    expect(keyboardShown(872, 800)).toBe(false);
  });

  it('moves the page up only as far as a field under the keyboard needs, never more than the keyboard', () => {
    // The title of New score at 546 px with 536 visible: up by 66 px
    expect(pageShiftForField(546, 536, 872)).toBe(546 + FIELD_MARGIN - 536);
    expect(pageShiftForField(300, 536, 872)).toBe(0);
    expect(pageShiftForField(860, 536, 872)).toBe(872 - 536);
  });

  it('takes a field focused before any finger lifted in its window as the window\'s own focus', () => {
    expect(isAutoFocus(1000, -Infinity)).toBe(true);
    expect(isAutoFocus(1000, 900)).toBe(true);
    expect(isAutoFocus(1000, 1200)).toBe(false);
    // A window that was there before the page watched (the main window): never
    expect(isAutoFocus(undefined, -Infinity)).toBe(false);
  });

  it('keeps the keyboard down for a new window\'s own focus, brings it on a tap, and turns off capitals and corrections', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const helper = document.createElement('div');
    helper.tabIndex = 0;
    root.append(helper);
    installSoftKeyboard(window, document);
    // The main window's focus helper is focused first (what Qt does at the start): the page starts watching
    helper.focus();
    // A dialog appears with its own <input>, and focuses it before any finger lifted
    const dialog = document.createElement('div');
    const input = document.createElement('input');
    input.className = 'qt-window-input-element';
    dialog.append(input);
    root.append(dialog);
    // Focused in the same task as the window was made, before the observer's callback (as Qt does)
    input.inputMode = 'text';
    input.focus();
    expect(input.inputMode).toBe('none');
    for (const [name, value] of Object.entries(TEXT_INPUT_ATTRIBUTES)) expect(input.getAttribute(name)).toBe(value);
    // A finger lifts on the field, and Qt focuses it again with inputmode "text"
    window.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType: 'touch' }));
    input.inputMode = 'text';
    input.focus();
    expect(input.inputMode).toBe('text');
    host.remove();
  });

  it('keeps the keyboard down for a finger dragged from a field (panning a dialog), and brings it on a tap', async () => {
    vi.useFakeTimers();
    try {
      const host = document.createElement('div');
      document.body.append(host);
      const root = host.attachShadow({ mode: 'open' });
      const helper = document.createElement('div');
      helper.tabIndex = 0;
      root.append(helper);
      installSoftKeyboard(window, document);
      helper.focus();
      const dialog = document.createElement('div');
      dialog.className = 'qt-window';
      const input = document.createElement('input');
      input.className = 'qt-window-input-element';
      dialog.append(input);
      root.append(dialog);
      input.inputMode = 'text';
      input.focus();
      expect(input.inputMode).toBe('none');
      const finger = (type: string, x: number, y: number) =>
        window.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId: 1, clientX: x, clientY: y }));
      // A press on another field (Qt focuses it on the press), then the finger drags the dialog 300 px
      finger('pointerdown', 0, 0);
      input.inputMode = 'text';
      input.focus();
      expect(input.inputMode).toBe('none');
      finger('pointerup', 0, 300);
      vi.advanceTimersByTime(200);
      expect(input.inputMode).toBe('none');
      // A tap: pressed and lifted in place, the field still focused once Qt has taken it
      finger('pointerdown', 0, 0);
      finger('pointerup', 0, 0);
      vi.advanceTimersByTime(100);
      expect(input.inputMode).toBe('text');
      host.remove();
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes a tap on the field\'s row, right of its left edge, as a tap on the field', () => {
    expect(isTapOnField([300, 290], [270, 274])).toBe(true);
    expect(isTapOnField([300, 400], [270, 274])).toBe(false);
    expect(isTapOnField([100, 290], [270, 274])).toBe(false);
  });

  it('tells a drag that started on a field (a finger panning a dialog) from a tap on it', () => {
    expect(isDrag([300, 420], [300, 840])).toBe(true);
    expect(isDrag([300, 420], [300 + DRAG_DISTANCE - 1, 420])).toBe(false);
    expect(isDrag([300, 420], [305, 424])).toBe(false);
    // A lifting without a press seen (the page started watching in between): not a drag
    expect(isDrag(undefined, [300, 840])).toBe(false);
  });
});

describe('Android\'s Back (item 4d)', () => {
  it('gives the app Esc instead of leaving the page while a score is open, armed again by the next tap', () => {
    let score = false;
    const pushed: unknown[] = [];
    const keys: string[] = [];
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const win = {
      history: { pushState: (state: unknown) => pushed.push(state) },
      location: { href: 'https://example/' },
      KeyboardEvent: class { type: string; key: string; constructor(type: string, init: { key: string }) { this.type = type; this.key = init.key; } },
      addEventListener: (type: string, fn: (e: any) => void) => { (listeners[type] ??= []).push(fn); },
    };
    const doc = { activeElement: { dispatchEvent: (e: { type: string; key: string }) => keys.push(`${e.type} ${e.key}`) }, body: null };
    const fire = (type: string, e: object) => listeners[type].forEach((fn) => fn(e));
    const back = installBackAsEscape(win, doc, () => score);
    // No score: a tap arms nothing, and Back is the browser's
    fire('pointerup', { pointerType: 'touch' });
    expect(pushed.length).toBe(0);
    score = true;
    fire('pointerup', { pointerType: 'mouse' });
    expect(pushed.length).toBe(0);
    fire('pointerup', { pointerType: 'touch' });
    expect(pushed).toEqual([{ notaviaBack: true }]);
    expect(back.armed()).toBe(true);
    fire('popstate', { state: null });
    expect(keys).toEqual(['keydown Escape', 'keyup Escape']);
    expect(back.armed()).toBe(false);
    // A second Back without a tap is the browser's (the way out)
    fire('popstate', { state: null });
    expect(keys.length).toBe(2);
    fire('pointerup', { pointerType: 'touch' });
    expect(pushed.length).toBe(2);
  });
});
