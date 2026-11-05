import { describe, expect, it } from 'vitest';
import { beatOf, nextDisplayedNumber } from '../../src/score/model';
import { filterContains, shortcutSearchKey } from '../../src/search/filter';
import { parseSearchCommand, qtToUInt } from '../../src/search/searchCommandsParser';
import { adjustCanvasPosition, fitShowRect, showRectForMeasure, type Rect } from '../../src/view/showItem';

describe('parseSearchCommand', () => {
  it.each([
    ['12', { type: 'measure', index: 12 }],
    ['3-7', { type: 'measureRange', start: 3, end: 7 }],
    ['p2', { type: 'page', index: 2 }],
    ['P2', { type: 'page', index: 2 }],
    ['p2 ', { type: 'page', index: 2 }],
    ['rA', { type: 'rehearsalMark', name: 'a', literalName: 'ra' }],
    ['A', { type: 'rehearsalMark', name: 'a' }],
    ['r', { type: 'rehearsalMark', name: 'r' }],
    ['refrain', { type: 'rehearsalMark', name: 'efrain', literalName: 'refrain' }],
    // Each of these falls through the measure and page parsers to a mark lookup.
    ['7-3', { type: 'rehearsalMark', name: '7-3' }],
    ['A-B', { type: 'rehearsalMark', name: 'a-b' }],
    ['2-', { type: 'rehearsalMark', name: '2-' }],
    ['p', { type: 'rehearsalMark', name: 'p' }],
    ['p 2', { type: 'rehearsalMark', name: 'p 2' }],
    ['', { type: 'invalid' }],
  ])('%j', (command, expected) => {
    expect(parseSearchCommand(command)).toEqual(expected);
  });
});

describe('qtToUInt', () => {
  it('accepts what QString::toUInt accepts', () => {
    expect(qtToUInt('5')).toBe(5);
    expect(qtToUInt(' 5 ')).toBe(5);
    expect(qtToUInt('+5')).toBe(5);
    expect(qtToUInt('05')).toBe(5);
    expect(qtToUInt('4294967295')).toBe(4294967295);
  });

  it('rejects what it rejects', () => {
    for (const text of ['-5', '0x10', '٣', '', '5a', '4294967296', '1.5']) {
      expect(qtToUInt(text)).toBeNull();
    }
  });
});

describe('printed measure numbers', () => {
  it('shows a pickup and the following bar as the same number', () => {
    const pickup = nextDisplayedNumber(0, true, '0');
    expect(pickup).toEqual({ displayed: 1, counter: 0 });
    expect(nextDisplayedNumber(pickup.counter, false, '1')).toEqual({ displayed: 1, counter: 1 });
  });

  it('counts on when a bar has no usable number', () => {
    expect(nextDisplayedNumber(4, false, 'X1')).toEqual({ displayed: 5, counter: 5 });
  });
});

describe('beatOf', () => {
  it('counts denominators from the start of the bar', () => {
    expect(beatOf(0, 4)).toBe(1);
    expect(beatOf(3, 4)).toBe(4);
    expect(beatOf(2.5, 8)).toBe(6);
  });
});

describe('list search', () => {
  it('is a case-insensitive substring match', () => {
    const names = ['Etude.mscz', 'Sonata in C.mscz'];
    expect(filterContains(names, 'ONATA', (name) => name)).toEqual(['Sonata in C.mscz']);
    expect(filterContains(names, '', (name) => name)).toEqual(names);
    expect(filterContains(names, 'zzz', (name) => name)).toEqual([]);
  });

  it('searches shortcuts by code, title, description and keys together', () => {
    const shortcut = { code: 'find', title: 'Find / Go to', description: 'Search', sequence: 'Ctrl+F' };
    for (const query of ['find', 'go to', 'search', 'ctrl+f']) {
      expect(filterContains([shortcut], query, shortcutSearchKey)).toHaveLength(1);
    }
  });
});

describe('panning', () => {
  const spatium = 7;
  const border = spatium * 3;
  const page = (x: number): Rect => ({ x, y: 0, width: 840, height: 1188 });
  const pages = [page(0), page(864), page(1728)];
  const viewport: Rect = { x: 0, y: 0, width: 1000, height: 600 };

  it('pads the target by three spatiums', () => {
    expect(showRectForMeasure({ x: 100, y: 100, width: 50, height: 40 }, spatium)).toEqual({
      x: 100 - border,
      y: 100 - border,
      width: 50 + border * 2,
      height: 40 + border * 2,
    });
  });

  it('leaves the view alone when the target is already visible', () => {
    expect(adjustCanvasPosition({ x: 50, y: 50, width: 100, height: 100 }, viewport, spatium, pages)).toBeNull();
  });

  it('does not move for a target larger than the whole view', () => {
    expect(adjustCanvasPosition({ x: 2000, y: 2000, width: 2000, height: 2000 }, viewport, spatium, pages)).toBeNull();
  });

  it('aligns to the top-left of the target page when jumping to another page', () => {
    const position = adjustCanvasPosition({ x: 1800, y: 100, width: 200, height: 100 }, viewport, spatium, pages);
    // Wider than the page, so x snaps to the page. y is unchanged: the target is in vertical range.
    expect(position).toEqual({ x: 1728, y: 0 });
  });

  it('scrolls down within the page, and keeps a page wider than the view inside it', () => {
    const narrow: Rect = { x: 0, y: 0, width: 400, height: 300 };
    const position = adjustCanvasPosition({ x: 100, y: 500, width: 200, height: 100 }, narrow, spatium, pages);
    expect(position).toEqual({ x: 0, y: 600 - 300 + border });
  });

  it('falls back to the item itself when the padded target does not fit', () => {
    const fitted = fitShowRect(
      { x: 0, y: 0, width: 1200, height: 100 },
      { x: 10, y: 10, width: 800, height: 50 },
      viewport,
    );
    expect(fitted).toEqual({ x: 10, y: 0, width: 800, height: 100 });
  });
});
