// The Navigator (item L10n of docs/LEVE.md): the score's view on the band's pages, and the band's view moved to show it
// as NotationNavigator::moveCanvasToRect moves it (leve/src/navigatorLayout.ts).
import { describe, expect, it } from 'vitest';
import { mapPoint, scrollToShow, type Box } from '../../leve/src/navigatorLayout';

// Three A4 pages in a row at 100% (595 × 842 CSS pixels, 24 apart, 24 from the corner), and the same in the band at a
// tenth, 4 apart from its corner
const row = (scale: number, gap: number, margin: number): Box[] =>
  [0, 1, 2].map((i) => ({ left: margin + i * (595 * scale + gap), top: margin, width: 595 * scale, height: 842 * scale }));
const main = row(1, 24, 24);
const band = row(0.1, 4, 0);

describe('Navigator: mapPoint', () => {
  it('keeps a point on a page at its place on the same page', () => {
    expect(mapPoint(24, 24, main, band, false)).toEqual({ x: 0, y: 0 });
    const p = mapPoint(24 + 619 + 100, 24 + 200, main, band, false);
    expect(p.x).toBeCloseTo(59.5 + 4 + 10);
    expect(p.y).toBeCloseTo(20);
  });

  it('maps a point between two pages by its share of the gap', () => {
    const p = mapPoint(24 + 595 + 12, 24, main, band, false);
    expect(p.x).toBeCloseTo(59.5 + 2);
  });

  it('carries on past the first and the last page', () => {
    const start = mapPoint(0, 0, main, band, false);
    expect(start.x).toBeCloseTo(-2.4);
    expect(start.y).toBeCloseTo(-2.4);
    const end = 24 + 3 * 595 + 2 * 24;
    expect(mapPoint(end + 100, 24, main, band, false).x).toBeCloseTo(3 * 59.5 + 2 * 4 + 10);
  });

  it('goes back the other way', () => {
    for (const [x, y] of [
      [24, 24],
      [400, 300],
      [24 + 619 + 100, 500],
      [24 + 595 + 12, 24],
    ]) {
      const p = mapPoint(x, y, main, band, false);
      const back = mapPoint(p.x, p.y, band, main, false);
      expect(back.x).toBeCloseTo(x);
      expect(back.y).toBeCloseTo(y);
    }
  });

  it('follows the pages along y in a column, and across on the nearest page', () => {
    // A column of pages centered in a view 1000 wide at 100%, left-aligned in the band at a tenth
    const column = (scale: number, gap: number, left: (w: number) => number): Box[] =>
      [0, 1].map((i) => ({ left: left(595 * scale), top: i * (842 * scale + gap), width: 595 * scale, height: 842 * scale }));
    const from = column(1, 24, (w) => (1000 - w) / 2);
    const to = column(0.1, 4, () => 0);
    const p = mapPoint((1000 - 595) / 2 + 100, 842 + 24 + 50, from, to, true);
    expect(p.x).toBeCloseTo(10);
    expect(p.y).toBeCloseTo(84.2 + 4 + 5);
  });

  it('leaves the point as it is without the same pages', () => {
    expect(mapPoint(5, 6, main, band.slice(1), false)).toEqual({ x: 5, y: 6 });
  });
});

describe('Navigator: scrollToShow (moveCanvasToRect)', () => {
  it('does not move while the rectangle is in view', () => {
    expect(scrollToShow(0, 500, 100, 300, 0, 2000)).toBe(0);
  });

  it('moves to show the rectangle past either side', () => {
    expect(scrollToShow(0, 500, 600, 700, 0, 2000)).toBe(200);
    expect(scrollToShow(800, 500, 600, 700, 0, 2000)).toBe(-200);
  });

  it('shows the start of a rectangle longer than the view', () => {
    expect(scrollToShow(0, 500, 600, 1400, 0, 2000)).toBe(600);
  });

  it('does not move for a rectangle off the pages', () => {
    expect(scrollToShow(0, 500, 2100, 2200, 0, 2000)).toBe(0);
  });
});
