import { describe, expect, it } from 'vitest';
import { US_BASE, baseCharFor, installKeyBase } from '../../tools/engine-probe/overlay/src/web/appjs/distr/keybase.js';

// The unshifted character of a key, for Shift+<symbol> shortcuts on the web (item 5c).
describe('keybase', () => {
  it('uses a US keyboard without a layout map', () => {
    expect(baseCharFor('Minus', null)).toBe('-');
    expect(baseCharFor('Comma', undefined)).toBe(',');
    expect(baseCharFor('Period', null)).toBe('.');
    expect(baseCharFor('Semicolon', null)).toBe(';');
    expect(baseCharFor('Digit5', null)).toBe('5');
    expect(baseCharFor('KeyA', null)).toBe('');
    expect(baseCharFor('', null)).toBe('');
    expect(Object.keys(US_BASE)).toHaveLength(22);
  });

  it('prefers the layout map, as on a Brazilian ABNT2 keyboard', () => {
    // On ABNT2 the key right of the period (code "Slash") gives ";" and the one right of L (code
    // "Semicolon") gives "ç".
    const abnt2 = new Map([['Slash', ';'], ['Semicolon', 'ç'], ['Minus', '-']]);
    expect(baseCharFor('Slash', abnt2)).toBe(';');
    expect(baseCharFor('Semicolon', abnt2)).toBe('ç');
    expect(baseCharFor('Comma', abnt2)).toBe(',');
    // A dead key, or anything that is not one character, falls back to the US keyboard
    expect(baseCharFor('Quote', new Map([['Quote', 'Dead']]))).toBe("'");
    expect(baseCharFor('Minus', { get: () => { throw new Error('no'); } })).toBe('-');
  });

  it('follows the last key pressed and reads the layout again', async () => {
    const listeners: Record<string, (e: any) => void> = {};
    const target: any = { addEventListener: (type: string, fn: (e: any) => void, capture: boolean) => { expect(capture).toBe(true); listeners[type] = fn; } };
    let reads = 0;
    const keyboard = { getLayoutMap: () => { reads++; return Promise.resolve(new Map([['Slash', ';']])); } };
    const base = installKeyBase(target, keyboard);
    expect(target.parityKeyBase).toBe(base);
    expect(base()).toBe('');
    await Promise.resolve();
    listeners.keydown({ code: 'Slash' });
    expect(base()).toBe(';');
    listeners.keydown({ code: 'Minus' });
    expect(base()).toBe('-');
    expect(reads).toBe(3);
  });

  it('works without the Keyboard API, or when it throws', () => {
    const target: any = { addEventListener: (_t: string, fn: (e: any) => void) => { target.fn = fn; } };
    const base = installKeyBase(target, { getLayoutMap: () => { throw new Error('not allowed'); } });
    target.fn({ code: 'Period' });
    expect(base()).toBe('.');
    const other: any = { addEventListener: (_t: string, fn: (e: any) => void) => { other.fn = fn; } };
    const base2 = installKeyBase(other, undefined);
    other.fn({ code: 'Comma' });
    expect(base2()).toBe(',');
  });
});
