import { describe, expect, it } from 'vitest';
import {
  AUDIO_START_EVENTS,
  PHONE_SCALE,
  TABLET_SCALE,
  isAudioStartGesture,
  qtEnvironment,
  touchScale,
  touchScaleOf,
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

  it('gives a tablet 1.4 and a phone 1.2, whichever way it is held', () => {
    expect(touchScale({ coarse: true, screenWidth: 820, screenHeight: 1180 })).toBe(TABLET_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 1180, screenHeight: 820 })).toBe(TABLET_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 393, screenHeight: 852 })).toBe(PHONE_SCALE);
    expect(touchScale({ coarse: true, screenWidth: 852, screenHeight: 393 })).toBe(PHONE_SCALE);
    expect(TABLET_SCALE).toBe(1.4);
    expect(PHONE_SCALE).toBe(1.2);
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
    expect(touchScaleOf(fakeWin({ queries: ['(pointer: coarse)', '(any-pointer: fine)'], width: 820, height: 1180 }))).toBe(1);
    expect(touchScaleOf(fakeWin({ queries: ['(pointer: coarse)'], width: 820, height: 1180, search: '?scale=1' }))).toBe(1);
    expect(touchScaleOf({})).toBe(1);
  });

  it('gives the app QT_SCALE_FACTOR only when it is not 1', () => {
    expect(qtEnvironment(1)).toEqual({});
    expect(qtEnvironment(1.4)).toEqual({ QT_SCALE_FACTOR: '1.4' });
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

  it('listens to every event that may start it', () => {
    expect(AUDIO_START_EVENTS).toEqual(['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']);
  });
});
