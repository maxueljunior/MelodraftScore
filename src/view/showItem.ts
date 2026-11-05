/**
 * Port of the pan logic behind Find / Go to (MuseScore Studio v4.7.6):
 * NotationInteraction::showItem, then onShowItemRequested, adjustCanvasPosition and
 * alignToCurrentPageBorder in AbstractNotationPaintView. Everything here is in
 * logical score units, so it does not depend on zoom.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const right = (r: Rect): number => r.x + r.width;
const bottom = (r: Rect): number => r.y + r.height;

function contains(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && right(inner) <= right(outer) && bottom(inner) <= bottom(outer);
}

function containsPoint(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= right(rect) && y >= rect.y && y <= bottom(rect);
}

/** NotationInteraction::showItem: the target measure, padded by three spatiums. */
export function showRectForMeasure(measure: Rect, spatium: number): Rect {
  const border = spatium * 3;
  return {
    x: measure.x - border,
    y: measure.y - border,
    width: measure.width + border * 2,
    height: measure.height + border * 2,
  };
}

/** onShowItemRequested: a target larger than the view falls back to the item itself. */
export function fitShowRect(showRect: Rect, item: Rect, viewport: Rect): Rect {
  const result = { ...showRect };
  if (viewport.width < result.width) {
    result.x = item.x;
    result.width = item.width;
  }
  if (viewport.height < result.height) {
    result.y = item.y;
    result.height = item.height;
  }
  return result;
}

function alignToPageBorder(showRect: Rect, position: Point, viewport: Rect, pages: Rect[]): Point {
  const page = pages.find((candidate) => containsPoint(candidate, showRect.x, showRect.y));
  if (!page) return position;

  const result = { ...position };
  if (result.x < page.x || viewport.width >= page.width) {
    result.x = page.x;
  } else if (viewport.width < page.width && viewport.width + position.x > right(page)) {
    result.x = right(page) - viewport.width;
  }
  if (result.y < page.y || viewport.height >= page.height) {
    result.y = page.y;
  } else if (viewport.height < page.height && viewport.height + position.y > bottom(page)) {
    result.y = bottom(page) - viewport.height;
  }
  return result;
}

/**
 * adjustCanvasPosition: the new top-left of the viewport, or null when it should
 * stay put. A target already fully in view never moves the score.
 */
export function adjustCanvasPosition(showRect: Rect, viewport: Rect, spatium: number, pages: Rect[]): Point | null {
  if (viewport.width * viewport.height < showRect.width * showRect.height) return null;
  if (contains(viewport, showRect)) return null;

  const border = spatium * 3;
  const position: Point = { x: viewport.x, y: viewport.y };

  if (showRect.x < viewport.x) {
    position.x = showRect.x - border;
  } else if (showRect.x > right(viewport)) {
    position.x = right(showRect) - viewport.width + border;
  } else if (viewport.width >= showRect.width && right(showRect) > right(viewport)) {
    position.x = showRect.x - border;
  }

  if (showRect.y < viewport.y && bottom(showRect) < bottom(viewport)) {
    position.y = showRect.y - border;
  } else if (showRect.y > bottom(viewport)) {
    position.y = bottom(showRect) - viewport.height + border;
  } else if (viewport.height >= showRect.height && bottom(showRect) > bottom(viewport)) {
    position.y = showRect.y - border;
  }

  const aligned = alignToPageBorder(showRect, position, viewport, pages);
  return aligned.x === viewport.x && aligned.y === viewport.y ? null : aligned;
}
