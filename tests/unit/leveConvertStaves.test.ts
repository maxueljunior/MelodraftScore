// Item L80 of docs/LEVE-REGISTRO.md: which pages of a PDF have staves, by drawings of them made here (convertStaves.ts).
import { describe, expect, it } from 'vitest';
import { LOOK_WIDE, hasStaves } from '../../leve/src/convertStaves';
import type { Gray } from '../../leve/src/photoCheck';

const page = (width = LOOK_WIDE, height = 1980): Gray => ({ width, height, data: new Uint8Array(width * height).fill(250) });
/** A line from one place to another, `lean` pixels down for each one across. */
function rule(to: Gray, x0: number, x1: number, y: number, lean = 0, ink = 60): void {
  for (let x = x0; x < x1; x += 1) to.data[Math.round(y + (x - x0) * lean) * to.width + x] = ink;
}
function box(to: Gray, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j += 1) to.data.fill(20, (y + j) * to.width + x, (y + j) * to.width + x + w);
}
function staff(to: Gray, y: number, { gap = 11, lines = 5, x0 = 100, x1 = 1300, lean = 0 } = {}): void {
  for (let i = 0; i < lines; i += 1) rule(to, x0, x1, y + i * gap, lean);
  for (let x = x0 + 60; x + 14 < x1; x += 90) box(to, x, Math.round(y + (x - x0) * lean) + gap, 14, gap);
}
/** Words: letters of a few sizes, in lines. */
function words(to: Gray, from = 200, step = 30): void {
  for (let y = from; y < 1800; y += step) for (let x = 140; x < 1250; x += 13) if ((x * 7 + y) % 5) box(to, x, y + ((x * 3) % 6), 3 + ((x + y) % 6), 14);
}
const on = (draw: (to: Gray) => void, to = page()): boolean => (draw(to), hasStaves(to));

describe('the staves of a page (item L80)', () => {
  it('sees them: many, one only, small, large, a tablature of 4 or 6 lines, leaning, short ones at the end, on its side', () => {
    expect(on((p) => [200, 400, 600, 800].forEach((y) => staff(p, y)))).toBe(true);
    expect(on((p) => staff(p, 300))).toBe(true);
    expect(on((p) => Array.from({ length: 20 }, (_, i) => staff(p, 100 + i * 60, { gap: 4 })))).toBe(true);
    expect(on((p) => staff(p, 300, { gap: 22 }))).toBe(true);
    for (const lines of [4, 6]) expect(on((p) => staff(p, 300, { lines })), String(lines)).toBe(true);
    for (const lean of [0.02, -0.02]) expect(on((p) => [400, 700].forEach((y) => staff(p, y, { lean }))), String(lean)).toBe(true);
    expect(on((p) => Array.from({ length: 12 }, (_, i) => staff(p, 200 + i * 100, { x0: 100, x1: 300 })))).toBe(true);
    const wide = page(1980, LOOK_WIDE);
    staff(wide, 300);
    staff(wide, 600);
    const side = page();
    for (let y = 0; y < wide.height; y += 1) for (let x = 0; x < wide.width; x += 1) side.data[x * side.width + y] = wide.data[y * wide.width + x];
    expect(hasStaves(side)).toBe(true);
  });

  it('says nothing of a blank page, words, a cover with a frame and a little staff drawn on it, ruled paper, a table or a shade', () => {
    expect(on(() => {})).toBe(false);
    expect(on(words)).toBe(false);
    expect(
      on((p) => {
        for (const d of [0, 8]) {
          rule(p, 100, 1300, 100 + d);
          rule(p, 100, 1300, 1800 - d);
          box(p, 100 + d, 100, 2, 1700);
          box(p, 1300 - d, 100, 2, 1700);
        }
        box(p, 400, 500, 600, 90);
        staff(p, 900, { x0: 560, x1: 860 });
      }),
    ).toBe(false);
    expect(on((p) => Array.from({ length: 30 }, (_, i) => rule(p, 0, 1400, 100 + i * 50)))).toBe(false);
    expect(on((p) => Array.from({ length: 40 }, (_, i) => rule(p, 100, 1300, 200 + i * 24)))).toBe(false);
    expect(on((p) => Array.from({ length: 200 }, (_, i) => rule(p, 100, 1300, 200 + i * 6)))).toBe(false);
  });
});
