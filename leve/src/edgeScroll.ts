// Item L10g11: a list that rolls while something dragged is near its top or bottom (PaletteTree.qml's highlight range
// while a palette is dragged: preferredHighlightBegin, min(48, 10% of the height), from each edge). Used by the drags of
// the Palettes panel: a cell (cellDrag.ts, through the panel's drop zone) and a palette's header (paletteDrag.ts).

/** The fastest roll, in pixels a second, with the pointer at the edge (ListView's highlightMoveVelocity, 400) */
const SPEED = 400;

/** The element that rolls `element` (the nearest with a vertical scroll), or null */
export function scrollerOf(element: Element | null): HTMLElement | null {
  for (let at = element?.parentElement ?? null; at; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** The band near each edge of `scroller` where the pointer rolls it */
export function edgeBand(scroller: HTMLElement): number {
  return Math.max(16, Math.min(48, Math.floor(0.1 * scroller.clientHeight)));
}

/** One step of the roll of `scroller` for a pointer at `y` (the screen's) over it, `ms` after the last step: faster
 *  nearer the edge. Gives whether it rolled. */
export function edgeScroll(scroller: HTMLElement, y: number, ms: number): boolean {
  const r = scroller.getBoundingClientRect();
  if (y < r.top || y > r.bottom) return false;
  const band = edgeBand(scroller);
  const depth = y < r.top + band ? -(r.top + band - y) : y > r.bottom - band ? y - (r.bottom - band) : 0;
  if (!depth) return false;
  const before = scroller.scrollTop;
  const step = (SPEED * Math.min(1, Math.abs(depth) / band) * ms) / 1000;
  scroller.scrollTop = before + Math.sign(depth) * Math.max(1, step);
  return scroller.scrollTop !== before;
}

/** A roll for as long as a drag lasts: each frame `find` gives the list under the pointer and the pointer's y (null:
 *  none), and `rolled` is told when it rolled. The function given back stops it. */
export function startEdgeScroll(find: () => { scroller: HTMLElement; y: number } | null, rolled: () => void): () => void {
  let frame = 0;
  let last = 0;
  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    const ms = last ? Math.min(50, time - last) : 16;
    last = time;
    const at = find();
    if (at && edgeScroll(at.scroller, at.y, ms)) rolled();
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
