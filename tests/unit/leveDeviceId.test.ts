// @vitest-environment jsdom
// Item L28 of docs/LEVE.md: the number a device sends with a file to be converted (leve/src/deviceId.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_STORE, deviceOfDay } from '../../leve/src/deviceId';
import { deviceKeyer } from '../../tools/leve/conversao/servico/address.mjs';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('the number of a device', () => {
  const morning = new Date('2026-12-22T09:00:00Z');
  it('is the same all day and another the next, and the service takes it', () => {
    const today = deviceOfDay(morning);
    expect(today).toMatch(/^[\w-]{22}$/);
    expect(deviceOfDay(new Date('2026-12-22T23:59:00Z'))).toBe(today);
    expect(deviceKeyer()(today)).toMatch(/^[\w-]{22}$/);
    const tomorrow = deviceOfDay(new Date('2026-12-23T00:01:00Z'));
    expect(tomorrow).not.toBe(today);
    expect(localStorage.getItem(DEVICE_STORE)).toBe(`2026-12-23 ${tomorrow}`);
  });

  it('makes another in place of one that is broken, and lasts while the page does where nothing is kept', () => {
    localStorage.setItem(DEVICE_STORE, '2026-12-22 <b>');
    expect(deviceOfDay(morning)).toMatch(/^[\w-]{22}$/);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); }, clear: () => {} });
    const one = deviceOfDay(morning);
    expect(deviceOfDay(morning)).toBe(one);
  });
});
