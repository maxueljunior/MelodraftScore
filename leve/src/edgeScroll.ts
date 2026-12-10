// Item L10g11: a list that rolls while something dragged is near its top or bottom (PaletteTree.qml's highlight range
// while a palette is dragged: preferredHighlightBegin, min(48, 10% of the height), from each edge). Used by the drags of
// the Palettes panel: a cell (cellDrag.ts, through the panel's drop zone) and a palette's header (paletteDrag.ts).
// Item L10g7: also sideways (the score, which rolls both ways, while a cell is dragged over it: cellDrag.ts, the host's
// scroller), with the same band from the left and right edges.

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

/** The band near each edge of `scroller` where the pointer rolls it: from the top and bottom, or (`across`) from the
 *  left and right */
export function edgeBand(scroller: HTMLElement, across = false): number {
  return Math.max(16, Math.min(48, Math.floor(0.1 * (across ? scroller.clientWidth : scroller.clientHeight))));
}

/** How deep a point at `at` (the screen's) is in the band of one axis from `start` to `end` (negative near the start,
 *  positive near the end, 0 outside it) */
function depthIn(at: number, start: number, end: number, band: number): number {
  if (at < start + band) return -(start + band - at);
  if (at > end - band) return at - (end - band);
  return 0;
}

/** Whether a point (the screen's) is inside `scroller`, away from the bands of its edges; with `x`, of all four */
export function awayFromEdges(scroller: HTMLElement, y: number, x?: number): boolean {
  const r = scroller.getBoundingClientRect();
  if (y < r.top || y > r.bottom || (x !== undefined && (x < r.left || x > r.right))) return false;
  if (depthIn(y, r.top, r.bottom, edgeBand(scroller))) return false;
  return x === undefined || !depthIn(x, r.left, r.right, edgeBand(scroller, true));
}

/** One step of the roll of `scroller` for a pointer at `y` (the screen's) over it, `ms` after the last step: faster
 *  nearer the edge. With `x`, sideways too. Gives whether it rolled. */
export function edgeScroll(scroller: HTMLElement, y: number, ms: number, x?: number): boolean {
  const r = scroller.getBoundingClientRect();
  if (y < r.top || y > r.bottom || (x !== undefined && (x < r.left || x > r.right))) return false;
  const step = (depth: number, band: number) => Math.sign(depth) * Math.max(1, (SPEED * Math.min(1, Math.abs(depth) / band) * ms) / 1000);
  let rolled = false;
  const band = edgeBand(scroller);
  const depth = depthIn(y, r.top, r.bottom, band);
  if (depth) {
    const before = scroller.scrollTop;
    scroller.scrollTop = before + step(depth, band);
    rolled = scroller.scrollTop !== before;
  }
  if (x !== undefined) {
    const across = edgeBand(scroller, true);
    const sideways = depthIn(x, r.left, r.right, across);
    if (sideways) {
      const before = scroller.scrollLeft;
      scroller.scrollLeft = before + step(sideways, across);
      rolled = rolled || scroller.scrollLeft !== before;
    }
  }
  return rolled;
}

/** A roll for as long as a drag lasts: each frame `find` gives the list under the pointer and the pointer's y (with
 *  `x`, sideways too; null: none), and `rolled` is told when it rolled. The function given back stops it. */
export function startEdgeScroll(find: () => { scroller: HTMLElement; y: number; x?: number } | null, rolled: () => void): () => void {
  let frame = 0;
  let last = 0;
  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    const ms = last ? Math.min(50, time - last) : 16;
    last = time;
    const at = find();
    if (at && edgeScroll(at.scroller, at.y, ms, at.x)) rolled();
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
