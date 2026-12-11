// Item L10g4: a cell of the Palettes panel or of Insert special characters dragged to the score and let go there, as
// the desktop's drag and drop does it (PaletteGridView's and PaletteWidget's drag, with the element's MIME data;
// NotationViewInputController's dragMoveEvent and dropEvent: NotationInteraction::updateDropSingle and dropSingle).
// With the mouse and the pen the drag starts once the pointer has moved a few pixels; with a finger, after a press held
// still (a finger moving at once scrolls the list, as before). While it moves, a picture of the cell follows the
// pointer and the score shows what the drop would do there (the engine draws it: leve_action_drop_target); let go over
// the score it is dropped ("palette-drop"), anywhere else, or with Esc, nothing happens. A click without moving is
// still the cell's own (applied to the selection).
// Item L10g8: the panels' own places that take a drop in place of the score (the palettes of the Palettes panel:
// addDropZone), and the element dragged out of the score with Ctrl+Shift (a picture of it as the cell's).
// Item L10g11: a zone's list that rolls while the drag is near its edge (edgeScroll.ts), and a zone that changes under a
// pointer kept still (a palette opened under it: dragMoved).
// Item L10g7: the score that rolls, both ways, while the drag is near its edges (the host's scroller), once the pointer
// has been over it away from them (a cell brought in from a panel at its side, or from below on a phone, crosses an
// edge first).
import './cellDrag.css';
import { awayFromEdges, startEdgeScroll } from './edgeScroll';

/** A point of a page of the score, in its units */
export interface ScorePoint {
  page: number;
  x: number;
  y: number;
}

export interface CellDragHost {
  /** The score's point under a point of the screen (the nearest page's between pages), or null off the score */
  pointAt(clientX: number, clientY: number): ScorePoint | null;
  /** What the cell would do there, shown over the score (null: hidden); gives whether it would be taken */
  preview(at: ScorePoint | null, source: string, keys: number): Promise<boolean>;
  /** The cell let go there ("palette-drop") */
  drop(at: ScorePoint, source: string, keys: number): void;
  /** Item L10g7: the score's element that rolls, when the point is over it and it may roll now (not during a pinch), or
   *  null */
  scroller?(clientX: number, clientY: number): HTMLElement | null;
}

/** How far the mouse or the pen moves before the drag starts (QStyleHints::startDragDistance's 10 at Qt's scale) */
const START_DISTANCE = 6;
/** How long a finger is held still on a cell to pick it up, and how far it may move meanwhile */
const HOLD_MS = 350;
const HOLD_SLOP = 8;

let dropHost: CellDragHost | null = null;
/** Set once by main.ts: where the cells are dropped */
export function setCellDragHost(value: CellDragHost): void {
  dropHost = value;
}

/** Item L10g8: a place of a panel that takes what is dragged there, in place of the score (a palette's DropArea) */
export interface DropZone {
  /** The drag is at that point: null when it is not over the zone; else whether the zone takes it there, which the zone
   *  shows (the place it would go) */
  over(clientX: number, clientY: number, source: string, keys: number): boolean | null;
  /** The drag left the zone, or ended: nothing shown any more */
  leave(): void;
  /** Let go where `over` last took it */
  drop(source: string, keys: number): void;
  /** Item L10g11: the list of the zone that rolls with the pointer near its edge there, or null */
  scroller?(clientX: number, clientY: number): HTMLElement | null;
  /** Item L10g11: every drag's end, over the zone or not */
  end?(): void;
}
const zones = new Set<DropZone>();
/** Item L10g8: a zone added; the function given back takes it away */
export function addDropZone(zone: DropZone): () => void {
  zones.add(zone);
  return () => zones.delete(zone);
}

export interface PressOptions {
  /** Item L10g8: on a phone the panel (which covers the score) steps aside while a cell is dragged; with `stay`, only once
   *  the pointer has left it (the palette the cell is in: its cells moved in it, or dropped into it from its "More") */
  stay?: HTMLElement;
}

const keysOf = (event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);

/** Whether a drag is under way (the cell's click after it is not the cell's) */
let dragging = false;
export const cellDragging = (): boolean => dragging;
/** Item L10g11: the drag under way asks again where it is (a zone changed under the pointer) */
let askAgain: (() => void) | null = null;
export function dragMoved(): void {
  askAgain?.();
}

/** A press on a cell (`icon` its picture, `source` what "palette-drop" takes): follows the pointer until it is let
 *  go. Called on the cell's pointerdown. Item L10g5: `held`, for a finger held on the cell and let go there without
 *  moving (a finger's right click: the cell's menu). Item L10g6: `over`, where this cell is dropped in place of the
 *  score (the Master palette's accidentals, which the key signature's canvas takes too). Item L10g8: `icon` may be a
 *  canvas of its own, not on the page (the element dragged out of the score), its size in its style. */
export function pressCell(
  event: PointerEvent,
  icon: HTMLElement,
  source: string | (() => string | null),
  held?: () => void,
  over?: CellDragHost,
  options: PressOptions = {},
): void {
  const host = over ?? dropHost;
  if (!host || dragging || (event.pointerType === 'mouse' && event.button !== 0)) return;
  /** The zone the drag is over, if any (item L10g8) */
  let zone: DropZone | null = null;
  /** Whether the panel stepped aside on a phone (item L10g8: at once, or when the pointer leaves `stay`) */
  let away = false;
  const sourceOf = () => (typeof source === 'string' ? source : source());
  const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : icon;
  const id = event.pointerId;
  const touch = event.pointerType === 'touch';
  const start = { x: event.clientX, y: event.clientY };
  let started = false;
  let timer = 0;
  let ghost: HTMLElement | null = null;
  let last = { x: event.clientX, y: event.clientY, keys: keysOf(event) };
  let asking = false;
  let pending = false;
  let chosen = '';
  /** Item L10g11: the roll of a zone's list near its edge, stopped at the end */
  let stopRoll: (() => void) | null = null;
  /** Item L10g7: the score rolls only once the pointer has been over it away from its edges, since it came over it */
  let armed = false;

  const blockScroll = (e: TouchEvent) => {
    if (started) e.preventDefault();
  };
  // (a finger held still is the phone's long press too: no menu of its own)
  const noMenu = (e: Event) => e.preventDefault();

  /** What the drop would do at the pointer: one question at a time to the engine, the last place asked next */
  /** Whether the drag is taken where it is (the ghost and the cursor say so) */
  const taken = (yes: boolean, onSomething: boolean) => {
    document.documentElement.classList.toggle('cell-drop-no', onSomething && !yes);
    ghost?.classList.toggle('off', !onSomething || !yes);
  };

  /** Item L10g8: the zone under the pointer, which then has the drag in place of the score */
  const inZone = (): boolean => {
    let found: DropZone | null = null;
    let accepted = false;
    for (const candidate of zones) {
      const answer = candidate.over(last.x, last.y, chosen, last.keys);
      if (answer !== null) {
        found = candidate;
        accepted = answer;
        break;
      }
    }
    if (zone && zone !== found) zone.leave();
    const was = zone;
    zone = found;
    if (!zone) return false;
    // (the score shows nothing while a panel has the drag)
    if (!was) void host.preview(null, chosen, 0);
    taken(accepted, true);
    return true;
  };

  const ask = () => {
    if (!started || !host) return;
    if (inZone()) return;
    if (asking) {
      pending = true;
      return;
    }
    const at = host.pointAt(last.x, last.y);
    asking = true;
    void host.preview(at, chosen, last.keys).then((accepted) => {
      asking = false;
      if (!started || zone) {
        void host?.preview(null, chosen, 0);
        if (started && pending) {
          pending = false;
          ask();
        }
        return;
      }
      taken(accepted, !!at);
      if (pending) {
        pending = false;
        ask();
      }
    });
  };

  const place = () => {
    if (!ghost) return;
    // (under a finger the picture goes above it, to be seen)
    const lift = touch ? ghost.offsetHeight * 0.9 : 0;
    ghost.style.transform = `translate(${last.x - ghost.offsetWidth / 2}px, ${last.y - ghost.offsetHeight / 2 - lift}px)`;
  };

  const begin = () => {
    const picked = sourceOf();
    if (!picked) {
      end(false);
      return;
    }
    chosen = picked;
    started = true;
    dragging = true;
    try {
      target.setPointerCapture(id);
    } catch {
      // (the pointer is gone already)
    }
    ghost = document.createElement('div');
    ghost.className = 'cell-ghost off';
    ghost.setAttribute('aria-hidden', 'true');
    const rect = icon.getBoundingClientRect();
    const width = rect.width || parseFloat(icon.style.width) || 0;
    const height = rect.height || parseFloat(icon.style.height) || 0;
    const copy = icon.cloneNode(true) as HTMLElement;
    // (a canvas cloned has none of its pixels)
    if (icon instanceof HTMLCanvasElement && copy instanceof HTMLCanvasElement) copy.getContext('2d')?.drawImage(icon, 0, 0);
    copy.style.width = `${width}px`;
    copy.style.height = `${height}px`;
    ghost.append(copy);
    // (item L10h5: over a modal dialog, which is above everything else)
    (target.closest('dialog[open]') ?? document.body).append(ghost);
    document.documentElement.classList.add('cell-dragging');
    stepAside();
    if (touch) navigator.vibrate?.(10);
    place();
    ask();
    askAgain = ask;
    stopRoll = startEdgeScroll(() => {
      for (const candidate of zones) {
        const scroller = candidate.scroller?.(last.x, last.y);
        if (scroller) return { scroller, y: last.y };
      }
      // (item L10g7: the score, when no panel has the drag)
      const score = scoreUnder();
      return score ? { scroller: score, y: last.y, x: last.x } : null;
    }, ask);
  };

  /** Item L10g7: the score under the pointer when it rolls there (no panel has the drag, and the pointer has been over
   *  it away from its edges); asked at each move too, so a quick move through the middle arms it between two frames */
  const scoreUnder = (): HTMLElement | null => {
    const score = zone ? null : (host.scroller?.(last.x, last.y) ?? null);
    if (!score) {
      armed = false;
      return null;
    }
    armed ||= awayFromEdges(score, last.y, last.x);
    return armed ? score : null;
  };

  /** Item L10g8: the panel out of the way on a phone, once the pointer is off `stay` */
  const stepAside = () => {
    if (away) return;
    const r = options.stay?.getBoundingClientRect();
    if (r && last.x >= r.left && last.x <= r.right && last.y >= r.top && last.y <= r.bottom) return;
    away = true;
    document.documentElement.classList.add('cell-drag-away');
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    // (a mouse let go where no pointerup came, as off the window)
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      end(false);
      return;
    }
    last = { x: e.clientX, y: e.clientY, keys: keysOf(e) };
    if (!started) {
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (touch) {
        // (a finger moving before the hold is over scrolls the list, as before)
        if (moved > HOLD_SLOP) end(false);
      } else if (moved > START_DISTANCE) begin();
      return;
    }
    e.preventDefault();
    place();
    stepAside();
    ask();
    scoreUnder();
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    last = { x: e.clientX, y: e.clientY, keys: keysOf(e) };
    const still = touch && started && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= HOLD_SLOP;
    end(started && !still);
    if (still) held?.();
  };
  const cancel = (e: PointerEvent) => {
    if (e.pointerId === id) end(false);
  };
  const key = (e: KeyboardEvent) => {
    if (!started) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      end(false);
    } else if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Meta') {
      last.keys = keysOf(e);
      ask();
    }
  };
  // (after a drag the click that follows is not the cell's)
  const swallowClick = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  function end(dropIt: boolean): void {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('keyup', key, true);
    window.removeEventListener('touchmove', blockScroll);
    window.removeEventListener('contextmenu', noMenu, true);
    if (!started) return;
    started = false;
    stopRoll?.();
    stopRoll = null;
    askAgain = null;
    ghost?.remove();
    ghost = null;
    document.documentElement.classList.remove('cell-dragging', 'cell-drop-no', 'cell-drag-away');
    void host?.preview(null, chosen, 0);
    // (item L10g8: let go over a zone, the zone takes it, if it would)
    const over = zone;
    zone = null;
    if (over) {
      const yes = dropIt && over.over(last.x, last.y, chosen, last.keys) === true;
      over.leave();
      if (yes) over.drop(chosen, last.keys);
    } else {
      const at = dropIt ? host?.pointAt(last.x, last.y) : null;
      if (at) host?.drop(at, chosen, last.keys);
    }
    for (const candidate of zones) candidate.end?.();
    window.addEventListener('click', swallowClick, { capture: true, once: true });
    // (a click comes at once after the pointer is let go, or not at all)
    setTimeout(() => {
      window.removeEventListener('click', swallowClick, { capture: true });
      dragging = false;
    }, 0);
  }

  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('keydown', key, true);
  window.addEventListener('keyup', key, true);
  window.addEventListener('touchmove', blockScroll, { passive: false });
  if (touch) window.addEventListener('contextmenu', noMenu, true);
  if (touch) timer = window.setTimeout(begin, HOLD_MS);
}
