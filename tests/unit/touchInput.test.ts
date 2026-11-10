import { describe, expect, it } from 'vitest';
import {
  AUDIO_START_EVENTS,
  FINE_POINTER,
  PHONE_SCALE,
  TABLET_SCALE,
  isAudioStartGesture,
  qtEnvironment,
  touchBarShown,
  touchBarShownOf,
  touchScale,
  touchScaleOf,
  turnUprightHint,
  turnUprightHintOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// A window with matchMedia answering the given queries, a screen and an address
function fakeWin({ queries = [] as string[], width = 1600, height = 1000, search = '' } = {}) {
  return {
    matchMedia: (q: string) => ({ matches: queries.includes(q) }),
    screen: { width, height },
    location: { search },
  };
}

describe('touchScale (item 2f4)', () => {
  it('keeps 1 with a mouse, a desktop or a screen with a trackpad as well', () => {
    expect(touchScale({ coarse: false, screenWidth: 1920, screenHeight: 1080 })).toBe(1);
    expect(touchScale({ coarse: true, finePointer: true, screenWidth: 820, screenHeight: 1180 })).toBe(1);
  });

  it('gives a tablet 1.5 (buttons of 45 px, item 4a) and a phone the same (item 4e), whichever way it is held', () => {
    expect(touchScale({ coarse: true, screenWidth: 820, screenHeight: 1180 })).toBe(TABLET_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 1180, screenHeight: 820 })).toBe(TABLET_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 393, screenHeight: 852 })).toBe(PHONE_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 852, screenHeight: 393 })).toBe(PHONE_SCALE);
    expect(TABLET_SCALE).toBe(1.5);
    // The tablet's buttons (30 px in the desktop app) reach the 44 px of the criterion of item 4a
    expect(30 * TABLET_SCALE).toBeGreaterThanOrEqual(44);
    // Item 4e: a finger is the same size on a phone; it was 1.2 (buttons of 36 px) until then
    expect(PHONE_SCALE).toBe(1.5);
    expect(30 * PHONE_SCALE).toBeGreaterThanOrEqual(44);
  });

  it('says to turn a phone upright while it is held sideways, and nothing to a tablet or a desktop (item 4e)', () => {
    const phone = { coarse: true, screenWidth: 393, screenHeight: 852 };
    expect(turnUprightHint({ ...phone, viewWidth: 852, viewHeight: 393 })).toBe(true);
    expect(turnUprightHint({ ...phone, viewWidth: 393, viewHeight: 852 })).toBe(false);
    // Some browsers turn screen.width and height with the phone, some don't
    expect(turnUprightHint({ coarse: true, screenWidth: 852, screenHeight: 393, viewWidth: 852, viewHeight: 393 })).toBe(true);
    expect(turnUprightHint({ coarse: true, screenWidth: 1024, screenHeight: 640, viewWidth: 1024, viewHeight: 640 })).toBe(false);
    expect(turnUprightHint({ coarse: true, finePointer: true, screenWidth: 852, screenHeight: 393, viewWidth: 852, viewHeight: 393 })).toBe(false);
    expect(turnUprightHint({ coarse: false, screenWidth: 1920, screenHeight: 1080, viewWidth: 1920, viewHeight: 1080 })).toBe(false);
    expect(turnUprightHintOf({ ...fakeWin({ queries: ['(pointer: coarse)'], width: 393, height: 852 }), innerWidth: 852, innerHeight: 393 })).toBe(true);
    expect(turnUprightHintOf({})).toBe(false);
  });

  it('takes the factor from the address, from 0.5 to 3, and ignores anything else', () => {
    expect(touchScale({ coarse: true, screenWidth: 393, screenHeight: 852, requested: '1' })).toBe(1);
    expect(touchScale({ coarse: false, requested: '1.5' })).toBe(1.5);
    expect(touchScale({ coarse: false, requested: 'big' })).toBe(1);
    expect(touchScale({ coarse: false, requested: '9' })).toBe(1);
    expect(touchScale({ coarse: true, screenWidth: 820, screenHeight: 1180, requested: '' })).toBe(TABLET_SCALE);
  });

  it('reads the page: pointers, screen and ?scale=', () => {
    expect(touchScaleOf(fakeWin())).toBe(1);
    expect(touchScaleOf(fakeWin({ queries: ['(pointer: coarse)'], width: 393, height: 852 }))).toBe(PHONE_SCALE);
    expect(touchScaleOf(fakeWin({ queries: ['(pointer: coarse)', FINE_POINTER], width: 820, height: 1180 }))).toBe(1);
    expect(touchScaleOf(fakeWin({ queries: ['(pointer: coarse)'], width: 820, height: 1180, search: '?scale=1' }))).toBe(1);
    expect(touchScaleOf({})).toBe(1);
  });

  it('takes a fine pointer without hover (a stylus on Android, item 4d) as the touch screen it is on', () => {
    // The emulated Android tablet: "any-pointer: fine" from its touch screen's STYLUS source, no hover anywhere
    const tablet = fakeWin({ queries: ['(pointer: coarse)', '(any-pointer: fine)', '(any-pointer: coarse)'], width: 640, height: 1024 });
    expect(touchScaleOf(tablet)).toBe(TABLET_SCALE);
    expect(touchBarShownOf(tablet)).toBe(true);
    // A mouse or trackpad hovers: the desktop's size, as before
    expect(FINE_POINTER).toBe('(any-pointer: fine) and (any-hover: hover)');
  });

  it('gives the app QT_SCALE_FACTOR only when it is not 1', () => {
    expect(qtEnvironment(1)).toEqual({});
    expect(qtEnvironment(1.4)).toEqual({ QT_SCALE_FACTOR: '1.4' });
  });

  it('gives the app NOTAVIA_TOUCH_BAR=1 when the touch bar is shown (item 2f5)', () => {
    expect(qtEnvironment(1, true)).toEqual({ NOTAVIA_TOUCH_BAR: '1' });
    expect(qtEnvironment(1.2, true)).toEqual({ QT_SCALE_FACTOR: '1.2', NOTAVIA_TOUCH_BAR: '1' });
    expect(qtEnvironment(1.2, false)).toEqual({ QT_SCALE_FACTOR: '1.2' });
  });
});

describe('touchBarShown (item 2f5)', () => {
  it('shows the touch bar on a touch screen only', () => {
    expect(touchBarShown({ coarse: true })).toBe(true);
    expect(touchBarShown({ coarse: true, finePointer: true })).toBe(false);
    expect(touchBarShown({ coarse: false })).toBe(false);
    expect(touchBarShown()).toBe(false);
  });

  it('takes ?touchbar=1 and ?touchbar=0 from the address, and ignores anything else', () => {
    expect(touchBarShown({ coarse: false, requested: '1' })).toBe(true);
    expect(touchBarShown({ coarse: true, requested: '0' })).toBe(false);
    expect(touchBarShown({ coarse: true, requested: 'yes' })).toBe(true);
    expect(touchBarShown({ coarse: false, requested: '' })).toBe(false);
  });

  it('reads the page, and does not follow ?scale=', () => {
    expect(touchBarShownOf(fakeWin())).toBe(false);
    expect(touchBarShownOf(fakeWin({ queries: ['(pointer: coarse)'], width: 393, height: 852 }))).toBe(true);
    expect(touchBarShownOf(fakeWin({ queries: ['(pointer: coarse)'], width: 393, height: 852, search: '?scale=1' }))).toBe(true);
    expect(touchBarShownOf(fakeWin({ queries: ['(pointer: coarse)', FINE_POINTER] }))).toBe(false);
    expect(touchBarShownOf(fakeWin({ search: '?touchbar=1' }))).toBe(true);
    expect(touchBarShownOf(fakeWin({ queries: ['(pointer: coarse)'], search: '?scale=1&touchbar=0' }))).toBe(false);
    expect(touchBarShownOf({})).toBe(false);
  });
});

describe('isAudioStartGesture (item 2f4)', () => {
  it('starts on what the HTML standard counts as a user gesture', () => {
    expect(isAudioStartGesture({ type: 'pointerdown', pointerType: 'mouse' })).toBe(true);
    expect(isAudioStartGesture({ type: 'pointerdown', pointerType: 'touch' })).toBe(false);
    expect(isAudioStartGesture({ type: 'pointerdown', pointerType: 'pen' })).toBe(false);
    expect(isAudioStartGesture({ type: 'pointerup', pointerType: 'touch' })).toBe(true);
    expect(isAudioStartGesture({ type: 'pointerup', pointerType: 'pen' })).toBe(true);
    expect(isAudioStartGesture({ type: 'pointerup', pointerType: 'mouse' })).toBe(false);
    expect(isAudioStartGesture({ type: 'touchend' })).toBe(true);
    expect(isAudioStartGesture({ type: 'keydown' })).toBe(true);
    expect(isAudioStartGesture({ type: 'click' })).toBe(true);
    expect(isAudioStartGesture({ type: 'touchstart' })).toBe(false);
    expect(isAudioStartGesture(null)).toBe(false);
  });

  it('waits for a gesture the browser counts as an activation (item 4c)', () => {
    const touchUp = { type: 'pointerup', pointerType: 'touch' };
    expect(isAudioStartGesture(touchUp, { isActive: false })).toBe(false);
    expect(isAudioStartGesture({ type: 'touchend' }, { isActive: false })).toBe(false);
    expect(isAudioStartGesture(touchUp, { isActive: true })).toBe(true);
    expect(isAudioStartGesture({ type: 'touchend' }, { isActive: true })).toBe(true);
    // A browser without navigator.userActivation is taken at its word
    expect(isAudioStartGesture(touchUp, undefined)).toBe(true);
    expect(isAudioStartGesture(touchUp, null)).toBe(true);
  });

  it('listens to every event that may start it', () => {
    expect(AUDIO_START_EVENTS).toEqual(['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']);
  });
});
