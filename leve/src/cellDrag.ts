// Item L10g4: a cell of the Palettes panel or of Insert special characters dragged to the score and let go there, as
// the desktop's drag and drop does it (PaletteGridView's and PaletteWidget's drag, with the element's MIME data;
// NotationViewInputController's dragMoveEvent and dropEvent: NotationInteraction::updateDropSingle and dropSingle).
// With the mouse and the pen the drag starts once the pointer has moved a few pixels; with a finger, after a press held
// still (a finger moving at once scrolls the list, as before). While it moves, a picture of the cell follows the
// pointer and the score shows what the drop would do there (the engine draws it: leve_action_drop_target); let go over
// the score it is dropped ("palette-drop"), anywhere else, or with Esc, nothing happens. A click without moving is
// still the cell's own (applied to the selection).
import './cellDrag.css';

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

const keysOf = (event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  (event.shiftKey ? 1 : 0) | (event.ctrlKey || event.metaKey ? 2 : 0);

/** Whether a drag is under way (the cell's click after it is not the cell's) */
let dragging = false;
export const cellDragging = (): boolean => dragging;

/** A press on a cell (`icon` its picture, `source` what "palette-drop" takes): follows the pointer until it is let
 *  go. Called on the cell's pointerdown. Item L10g5: `held`, for a finger held on the cell and let go there without
 *  moving (a finger's right click: the cell's menu). Item L10g6: `over`, where this cell is dropped in place of the
 *  score (the Master palette's accidentals, which the key signature's canvas takes too). */
export function pressCell(
  event: PointerEvent,
  icon: HTMLElement,
  source: string | (() => string | null),
  held?: () => void,
  over?: CellDragHost,
): void {
  const host = over ?? dropHost;
  if (!host || dragging || (event.pointerType === 'mouse' && event.button !== 0)) return;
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

  const blockScroll = (e: TouchEvent) => {
    if (started) e.preventDefault();
  };
  // (a finger held still is the phone's long press too: no menu of its own)
  const noMenu = (e: Event) => e.preventDefault();

  /** What the drop would do at the pointer: one question at a time to the engine, the last place asked next */
  const ask = () => {
    if (!started || !host) return;
    if (asking) {
      pending = true;
      return;
    }
    const at = host.pointAt(last.x, last.y);
    asking = true;
    void host.preview(at, chosen, last.keys).then((accepted) => {
      asking = false;
      if (!started) {
        void host?.preview(null, chosen, 0);
        return;
      }
      document.documentElement.classList.toggle('cell-drop-no', !!at && !accepted);
      ghost?.classList.toggle('off', !at || !accepted);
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
    const copy = icon.cloneNode(true) as HTMLElement;
    copy.style.width = `${rect.width}px`;
    copy.style.height = `${rect.height}px`;
    ghost.append(copy);
    document.body.append(ghost);
    document.documentElement.classList.add('cell-dragging');
    if (touch) navigator.vibrate?.(10);
    place();
    ask();
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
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
    ask();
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
    ghost?.remove();
    ghost = null;
    document.documentElement.classList.remove('cell-dragging', 'cell-drop-no');
    void host?.preview(null, chosen, 0);
    const at = dropIt ? host?.pointAt(last.x, last.y) : null;
    if (at) host?.drop(at, chosen, last.keys);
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
