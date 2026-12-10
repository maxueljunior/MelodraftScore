// Item L10g5: a palette moved by its header ("Allow reordering palettes", PaletteTree.qml's drag of a palette on the Y
// axis, with a placeholder where it would go: PaletteTreeModel::moveRows). With the mouse and the pen the drag starts
// once the pointer has moved a few pixels; with a finger, after a press held still (a finger moving at once scrolls the
// panel). While it moves, the palette follows the pointer and a line shows where it would go; let go, it goes there;
// Esc puts it back. A click without moving is still the header's own.
// Item L10g11: the panel rolls while the palette is near its top or bottom (PaletteTree's highlight range while a palette
// is dragged: edgeScroll.ts).
import { scrollerOf, startEdgeScroll } from './edgeScroll';

/** How far the mouse or the pen moves before the drag starts, and how long a finger is held still (as cellDrag.ts) */
const START_DISTANCE = 6;
const HOLD_MS = 350;
const HOLD_SLOP = 8;

/** A press on the header of `section`, one of `sections` (the palettes shown, in their order): `moved` gets the place
 *  the palette is let go at, among them (its own place when it did not move). Called on the header's pointerdown. */
export function pressHeader(
  event: PointerEvent,
  section: HTMLElement,
  sections: () => HTMLElement[],
  moved: (to: number) => void,
): void {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const id = event.pointerId;
  const touch = event.pointerType === 'touch';
  const start = { x: event.clientX, y: event.clientY };
  let started = false;
  let timer = 0;
  let line: HTMLElement | null = null;
  let others: HTMLElement[] = [];
  let from = 0;
  let slot = 0;
  /** Item L10g11: the panel's list, how far it had rolled when the drag began, the pointer's y, and the roll's stop */
  let scroller: HTMLElement | null = null;
  let rolled0 = 0;
  let lastY = start.y;
  let stopRoll: (() => void) | null = null;

  const blockScroll = (e: TouchEvent) => {
    if (started) e.preventDefault();
  };
  const noMenu = (e: Event) => e.preventDefault();

  /** The place under the pointer: how many of the other palettes have their middle above it (the pointer's, not the
   *  palette's middle: an open palette is tall, and the line then shows where the pointer is) */
  const place = (y: number) => {
    section.style.transform = `translateY(${y - start.y + (scroller ? scroller.scrollTop - rolled0 : 0)}px)`;
    slot = others.filter((other) => {
      const r = other.getBoundingClientRect();
      return r.top + r.height / 2 < y;
    }).length;
    if (!line) return;
    const list = section.parentElement as HTMLElement;
    const box = list.getBoundingClientRect();
    const edge = slot < others.length ? others[slot].getBoundingClientRect().top : others.at(-1)!.getBoundingClientRect().bottom;
    line.style.transform = `translateY(${edge - box.top + list.scrollTop - 1}px)`;
  };

  const begin = () => {
    const all = sections();
    from = all.indexOf(section);
    if (from < 0 || all.length < 2) {
      end(false);
      return;
    }
    started = true;
    others = all.filter((s) => s !== section);
    try {
      section.setPointerCapture(id);
    } catch {
      // (the pointer is gone already)
    }
    section.classList.add('pal-dragged');
    line = document.createElement('div');
    line.className = 'pal-drop-line';
    line.setAttribute('aria-hidden', 'true');
    (section.parentElement as HTMLElement).append(line);
    if (touch) navigator.vibrate?.(10);
    scroller = scrollerOf(section.parentElement);
    rolled0 = scroller?.scrollTop ?? 0;
    stopRoll = startEdgeScroll(() => (scroller ? { scroller, y: lastY } : null), () => place(lastY));
    place(start.y);
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    if (!started) {
      const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (touch) {
        if (distance > HOLD_SLOP) end(false);
      } else if (distance > START_DISTANCE) begin();
      if (!started) return;
    }
    e.preventDefault();
    lastY = e.clientY;
    place(e.clientY);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId === id) end(started);
  };
  const cancel = (e: PointerEvent) => {
    if (e.pointerId === id) end(false);
  };
  const key = (e: KeyboardEvent) => {
    if (started && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      end(false);
    }
  };
  // (after a drag the click that follows is not the header's)
  const swallowClick = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  function end(drop: boolean): void {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('touchmove', blockScroll);
    window.removeEventListener('contextmenu', noMenu, true);
    if (!started) return;
    started = false;
    stopRoll?.();
    section.classList.remove('pal-dragged');
    section.style.transform = '';
    line?.remove();
    window.addEventListener('click', swallowClick, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallowClick, { capture: true }), 0);
    if (drop && slot !== from) moved(slot);
  }

  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('keydown', key, true);
  window.addEventListener('touchmove', blockScroll, { passive: false });
  if (touch) {
    window.addEventListener('contextmenu', noMenu, true);
    timer = window.setTimeout(begin, HOLD_MS);
  }
}
