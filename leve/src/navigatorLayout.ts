// The Navigator's sums (item L10n of docs/LEVE.md; navigator.ts): where a point of the score's view is on the band's
// pages, and how far the band's view scrolls to show the part of the score in view (NotationNavigator::moveCanvasToRect).
// Apart from navigator.ts, so that the unit tests need no page.

/** A page's box in a view's content, in CSS pixels (scoreView.ts's PageBox). */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Item L10n: the point (x, y) of the content of a view whose pages have the boxes `from`, in the content of a view
 *  whose same pages have the boxes `to`. Along the pages' line (x in a row, y in a column) a point on a page keeps its
 *  place on it, and one between two pages its share of the gap; across it, its place on the nearest page. */
export function mapPoint(x: number, y: number, from: Box[], to: Box[], column: boolean): Point {
  if (!from.length || from.length !== to.length) return { x, y };
  const along = (b: Box) => (column ? [b.top, b.height] : [b.left, b.width]);
  const across = (b: Box) => (column ? [b.left, b.width] : [b.top, b.height]);
  const v = column ? y : x;
  const c = column ? x : y;
  let page = 0;
  let mapped: number;
  const last = from.length - 1;
  const ratioOf = (i: number) => {
    const [, length] = along(from[i]);
    return length > 0 ? along(to[i])[1] / length : 1;
  };
  if (v < along(from[0])[0]) {
    mapped = along(to[0])[0] + (v - along(from[0])[0]) * ratioOf(0);
  } else {
    let i = 0;
    while (i < last && v >= along(from[i + 1])[0]) i += 1;
    const [start, length] = along(from[i]);
    const [toStart, toLength] = along(to[i]);
    page = i;
    if (v <= start + length || i === last) {
      mapped = toStart + (v - start) * ratioOf(i);
    } else {
      // In the gap after page i
      const gap = along(from[i + 1])[0] - (start + length);
      const share = gap > 0 ? (v - start - length) / gap : 0;
      const toEnd = toStart + toLength;
      mapped = toEnd + share * (along(to[i + 1])[0] - toEnd);
      if (share >= 0.5) page = i + 1;
    }
  }
  const [crossStart, crossLength] = across(from[page]);
  const [toCrossStart, toCrossLength] = across(to[page]);
  const crossRatio = crossLength > 0 ? toCrossLength / crossLength : 1;
  const crossed = toCrossStart + (c - crossStart) * crossRatio;
  return column ? { x: crossed, y: mapped } : { x: mapped, y: crossed };
}

/** Item L10n: NotationNavigator::moveCanvasToRect along the pages' line: how far the band's view (`start`, `length`)
 *  scrolls so that the rectangle from `rectStart` to `rectEnd` is in it (as much of it as fits, from its start); 0 when
 *  neither end of it is on the pages (from `contentStart` to `contentEnd`). */
export function scrollToShow(start: number, length: number, rectStart: number, rectEnd: number, contentStart: number, contentEnd: number): number {
  const end = rectStart + Math.min(length, rectEnd - rectStart);
  const onPages = (v: number) => v >= contentStart && v <= contentEnd;
  if (!onPages(rectStart) && !onPages(end)) return 0;
  if (start > rectStart) return rectStart - start;
  if (start + length < end) return end - (start + length);
  return 0;
}
