// The pen, the finger and the mouse over the score while the pen mode is on (docs/CANETA.md, "Cada aparelho"). Its listeners
// are on the desk only while the mode is on, before the app's own, which never see a pointer this one took: with the mode
// off, nothing here exists.
//
//  - A pen draws; so does the mouse. Once a pen was seen on this device, the fingers only scroll, zoom, and hold a note.
//    With no pen, one finger draws and two scroll and zoom.
//  - Two fingers together only move the score, and a clear pinch zooms it: the app's own gesture (twoFingers.ts, main.ts).
//    One that comes while a stroke goes on is not for it: the page stays under what is being drawn.
//  - While the pen is down, and a moment after, the other touches are the palm; and so they are with the pen near the screen,
//    where it says so. Where a finger draws, the side of the hand is the touch much wider than the other.
//  - A touch on the app's buttons while something is drawn is the hand that rests there: it presses nothing.
//  - A stroke the browser took away (pointercancel) never was.

import { Rail } from '../twoFingers';

export interface InkPoint {
  x: number;
  y: number;
  /** 0 to 1; 0.5 when the device has none */
  pressure: number;
  t: number;
}
export type Tool = 'pen' | 'eraser' | 'lasso';
export interface Stroke {
  id: number;
  tool: Tool;
  touch: boolean;
  pen: boolean;
  points: InkPoint[];
}
export interface InkInputHost {
  desk: HTMLElement;
  /** A stroke starts: false leaves the pointer to the app (outside the pages, on a scroll bar) */
  start(stroke: Stroke, target: EventTarget | null): boolean;
  move(stroke: Stroke, ahead: InkPoint[]): void;
  end(stroke: Stroke): void;
  cancel(stroke: Stroke): void;
  /** A finger is held still where it touched: true when it takes something (a note's head) */
  hold(point: InkPoint, drawing: boolean): boolean;
  /** A finger touched and left, where fingers move the page */
  tap(point: InkPoint): void;
  /** A finger moved the page, where fingers do not draw */
  rolled(): void;
  /** Whether only the pen draws, and the first time one is seen on this device */
  penKnown(): boolean;
  penSeen(): void;
}

/** How long the touches are the palm's after the pen left */
const PALM_MS = 600;
/** The same, of a pen that only passes over the screen without touching it */
const NEAR_MS = 150;
/** The side of the hand: this wide (px), and this many times the finger it is with */
const PALM_PX = 64;
const PALM_TIMES = 2.2;
/** How long a finger is held to take a note */
const HOLD_MS = 250;
/** A finger that moved this far is not held */
const HOLD_PX = 8;
/** A touch shorter than this is a tap */
const TAP_MS = 320;
/** A second finger this soon takes the first one's stroke back: it was a pinch */
const PINCH_MS = 450;
const windows = (): boolean => /Windows/.test(navigator.userAgent);

const pointOf = (e: PointerEvent): InkPoint => ({ x: e.clientX, y: e.clientY, pressure: e.pointerType === 'mouse' || !e.pressure ? 0.5 : e.pressure, t: e.timeStamp });

/** How wide a touch is; 0 where the device does not say */
const wideOf = (e: PointerEvent): number => Math.max(e.width || 0, e.height || 0);
/** Whether of two touches the first is the side of the hand, and the other the finger that writes */
export const isSide = (one: number, other: number): boolean => one >= PALM_PX && one > PALM_TIMES * other;

export class InkInput {
  private stroke: Stroke | null = null;
  private pointer = -1;
  private penAt = -Infinity;
  private penDown = false;
  /** The pen was over the screen, not touching it */
  private nearAt = -Infinity;
  private readonly palms = new Set<number>();
  private readonly fingers = new Map<number, InkPoint>();
  /** The widest each of them was */
  private readonly wide = new Map<number, number>();
  /** The touches on what is not the page (the bar, the app's buttons), and the ones that turned out to be the hand */
  private readonly outside = new Set<number>();
  private readonly resting = new Set<number>();
  /** The finger that scrolls (on Windows, where the desk gives the browser no scroll in this mode) */
  private roll: { id: number; x: number; y: number; t: number; vx: number; vy: number; rail: Rail } | null = null;
  private rolling = 0;
  /** Where the only finger went down, while it may be a tap */
  private touched: InkPoint | null = null;
  private holdTimer = 0;
  /** The finger's stroke is of a note it took */
  private held = false;
  private next = 1;
  private readonly off = new AbortController();

  private readonly host: InkInputHost;

  constructor(host: InkInputHost) {
    this.host = host;
    const { desk } = host;
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (event: HTMLElementEventMap[K]) => void): void =>
      desk.addEventListener(type, run, { capture: true, passive: false, signal: this.off.signal });
    on('pointerdown', this.down);
    on('pointermove', this.move);
    on('pointerup', this.up);
    on('pointercancel', this.cancel);
    on('lostpointercapture', this.lost);
    on('touchstart', this.touch);
    on('touchmove', this.touch);
    // (on the whole window: the bar and the app's buttons are out of the desk)
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(type, this.rest, { capture: true, passive: false, signal: this.off.signal });
    // (the S Pen's button, a finger held and the pen held on Windows open a menu in the middle of a stroke)
    on('contextmenu', (event) => {
      if (event.pointerType === 'mouse' && !this.stroke) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
    on('dragstart', (event) => event.preventDefault());
    on('selectstart' as 'dragstart', (event) => event.preventDefault());
    this.touchAction();
  }

  /** The finger's scroll is the browser's where it can tell it from the pen's (iPad and Android, by the touch events
   *  prevented below); on Windows, and where one finger draws, the desk gives it none. */
  touchAction(): void {
    this.host.desk.dataset.ink = this.host.penKnown() && !windows() ? 'scroll' : 'own';
  }

  stop(): void {
    this.off.abort();
    clearTimeout(this.holdTimer);
    cancelAnimationFrame(this.rolling);
    this.stroke = null;
    delete this.host.desk.dataset.ink;
  }

  /** The stroke being drawn is given up (another score, a window over it) */
  drop(): void {
    clearTimeout(this.holdTimer);
    const stroke = this.stroke;
    this.stroke = null;
    if (stroke) this.host.cancel(stroke);
  }

  private take(event: Event): void {
    event.stopImmediatePropagation();
  }

  private isPalm(event: PointerEvent): boolean {
    return this.penHere(event.timeStamp);
  }
  private penHere(now: number): boolean {
    return this.penDown || now - this.penAt < PALM_MS || now - this.nearAt < NEAR_MS;
  }

  /** The hand that rests on a button while the other touch, or the pen, draws: its touch never becomes a click. One that was
   *  there and gone before the stroke is a press as any other. */
  private readonly rest = (event: TouchEvent): void => {
    for (const touch of event.changedTouches) {
      const id = touch.identifier;
      if (event.type === 'touchstart') {
        const on = event.target as Element | null;
        // (a pen on the bar presses it; and what is on the page is the desk's)
        if ((touch as Touch & { touchType?: string }).touchType === 'stylus' || (on?.closest?.('.pages') && !on.closest('.ink-ui'))) continue;
        this.outside.add(id);
        if (this.stroke) this.resting.add(id);
      } else {
        this.outside.delete(id);
        if (this.resting.delete(id) && event.cancelable) event.preventDefault();
      }
    }
  };

  private readonly down = (event: PointerEvent): void => {
    cancelAnimationFrame(this.rolling);
    if (event.pointerType === 'touch') {
      this.finger(event);
      return;
    }
    const pen = event.pointerType === 'pen';
    // (the mouse's other buttons are the app's: its menu, the wheel)
    if (!pen && event.button !== 0) return;
    if (this.stroke) {
      // The pen takes the place of a finger's stroke: that was the hand
      if (!pen) return this.take(event);
      this.drop();
    }
    if (pen) {
      this.host.penSeen();
      this.penDown = true;
      this.fingers.forEach((_at, id) => this.palms.add(id));
      this.fingers.clear();
      this.touched = null;
      this.roll = null;
    }
    const eraser = pen && (event.button === 5 || (event.buttons & 32) !== 0);
    const side = pen && !eraser && (event.button === 2 || (event.buttons & 2) !== 0);
    this.begin(event, eraser ? 'eraser' : side ? 'lasso' : 'pen', false);
  };

  private begin(event: PointerEvent, tool: Tool, touch: boolean): boolean {
    const stroke: Stroke = { id: this.next++, tool, touch, pen: event.pointerType === 'pen', points: [pointOf(event)] };
    if (!this.host.start(stroke, event.target)) {
      if (event.pointerType === 'pen') this.penDown = false;
      return false;
    }
    this.stroke = stroke;
    this.pointer = event.pointerId;
    this.outside.forEach((id) => this.resting.add(id));
    this.take(event);
    event.preventDefault();
    try {
      this.host.desk.setPointerCapture(event.pointerId);
    } catch {
      // (a pointer already gone: its up or cancel is on the way)
    }
    return true;
  }

  private finger(event: PointerEvent): void {
    if (this.isPalm(event)) {
      this.palms.add(event.pointerId);
      this.take(event);
      return;
    }
    const point = pointOf(event);
    const wide = wideOf(event);
    this.wide.set(event.pointerId, wide);
    if (this.stroke?.touch && isSide(wide, this.wide.get(this.pointer) ?? 0)) {
      // The side of the hand came down after the finger, which goes on
      this.palms.add(event.pointerId);
      this.take(event);
      return;
    }
    if (!this.host.penKnown() && !this.held) for (const id of [...this.fingers.keys()]) {
      // It was there first: what it drew is nothing, and the finger draws now
      if (!isSide(this.wide.get(id) ?? 0, wide)) continue;
      if (this.stroke && id === this.pointer) this.drop();
      this.fingers.delete(id);
      this.palms.add(id);
    }
    this.fingers.set(event.pointerId, point);
    if (this.fingers.size > 1) {
      // Two fingers: the app's own pinch, by the touch events, goes on
      clearTimeout(this.holdTimer);
      this.touched = null;
      this.roll = null;
      // (a finger that only rested there drew nothing either)
      const [first, ...more] = this.stroke?.points ?? [];
      const still = !this.held && more.every((p) => Math.hypot(p.x - first.x, p.y - first.y) < HOLD_PX);
      if (this.stroke?.touch && (point.t - first.t < PINCH_MS || still)) this.drop();
      this.take(event);
      return;
    }
    const draws = !this.host.penKnown();
    if (draws && !this.begin(event, 'pen', true)) {
      this.fingers.delete(event.pointerId);
      return;
    }
    if (!draws) {
      if (!(event.target as Element).closest?.('.pages')) return;
      this.take(event);
      this.touched = point;
      if (this.host.desk.dataset.ink === 'own') this.roll = { id: event.pointerId, x: point.x, y: point.y, t: point.t, vx: 0, vy: 0, rail: new Rail() };
    }
    this.held = false;
    clearTimeout(this.holdTimer);
    this.holdTimer = window.setTimeout(() => {
      const now = this.fingers.get(event.pointerId);
      if (!now || this.fingers.size !== 1 || Math.hypot(now.x - point.x, now.y - point.y) > HOLD_PX) return;
      const drawing = this.stroke?.touch ?? false;
      if (!this.host.hold(point, drawing)) return;
      this.held = true;
      this.roll = null;
      if (!drawing) {
        this.stroke = { id: this.next++, tool: 'pen', touch: true, pen: false, points: [point] };
        this.pointer = event.pointerId;
      }
      navigator.vibrate?.(10);
    }, HOLD_MS);
  }

  private readonly move = (event: PointerEvent): void => {
    if (event.pointerType === 'pen' && !this.stroke) this.nearAt = event.timeStamp;
    if (this.palms.has(event.pointerId)) return this.take(event);
    if (this.fingers.has(event.pointerId)) {
      this.fingers.set(event.pointerId, pointOf(event));
      this.wide.set(event.pointerId, Math.max(this.wide.get(event.pointerId) ?? 0, wideOf(event)));
    }
    if (this.stroke && event.pointerId === this.pointer) {
      this.take(event);
      if (event.pointerType === 'pen') this.penAt = event.timeStamp;
      const all = event.getCoalescedEvents?.() ?? [];
      this.stroke.points.push(...(all.length ? all : [event]).map(pointOf));
      this.host.move(this.stroke, (event.getPredictedEvents?.() ?? []).slice(0, 2).map(pointOf));
      return;
    }
    if (this.roll?.id === event.pointerId) {
      const { desk } = this.host;
      const dt = Math.max(1, event.timeStamp - this.roll.t);
      const { dx, dy } = this.roll.rail.step(event.clientX - this.roll.x, event.clientY - this.roll.y);
      desk.scrollLeft -= dx;
      desk.scrollTop -= dy;
      const mix = Math.min(1, dt / 40);
      this.roll = { ...this.roll, x: event.clientX, y: event.clientY, t: event.timeStamp, vx: this.roll.vx * (1 - mix) + (dx / dt) * mix, vy: this.roll.vy * (1 - mix) + (dy / dt) * mix };
    }
    // (a pen or a mouse hovering is not the app's: it has no shadow note in this mode)
    if (this.fingers.has(event.pointerId) || event.pointerType !== 'touch') this.take(event);
  };

  private readonly up = (event: PointerEvent): void => {
    if (event.pointerType === 'pen') {
      this.penDown = false;
      this.penAt = event.timeStamp;
    }
    clearTimeout(this.holdTimer);
    this.wide.delete(event.pointerId);
    if (this.palms.delete(event.pointerId)) return this.take(event);
    const finger = this.fingers.delete(event.pointerId);
    const { touched } = this;
    this.touched = null;
    if (this.stroke && event.pointerId === this.pointer) {
      this.take(event);
      const stroke = this.stroke;
      this.stroke = null;
      const last = stroke.points[stroke.points.length - 1];
      if (last.x !== event.clientX || last.y !== event.clientY) stroke.points.push({ ...pointOf(event), pressure: last.pressure });
      this.host.end(stroke);
      return;
    }
    if (this.roll?.id === event.pointerId) {
      if (touched && Math.hypot(event.clientX - touched.x, event.clientY - touched.y) > 3 * HOLD_PX) this.host.rolled();
      this.throw_();
    }
    if (!finger) return;
    this.take(event);
    if (touched && event.timeStamp - touched.t < TAP_MS && Math.hypot(event.clientX - touched.x, event.clientY - touched.y) < HOLD_PX) this.host.tap(touched);
  };

  private readonly cancel = (event: PointerEvent): void => {
    if (event.pointerType === 'pen') {
      this.penDown = false;
      this.penAt = event.timeStamp;
    }
    clearTimeout(this.holdTimer);
    this.wide.delete(event.pointerId);
    if (this.palms.delete(event.pointerId)) return this.take(event);
    const finger = this.fingers.delete(event.pointerId);
    // (the browser takes the finger's pointer as it scrolls with it)
    if (finger && this.touched && this.host.desk.dataset.ink === 'scroll') this.host.rolled();
    this.touched = null;
    if (this.roll?.id === event.pointerId) this.roll = null;
    if (this.stroke && event.pointerId === this.pointer) {
      this.take(event);
      this.drop();
    } else if (finger) this.take(event);
  };

  /** The capture lost with no up nor cancel (a window over the page): the stroke never was */
  private readonly lost = (event: PointerEvent): void => {
    if (this.stroke && event.pointerId === this.pointer && event.pointerType === 'pen' && event.buttons === 0) {
      this.penDown = false;
      this.drop();
    }
  };

  /** iPad and Android scroll with the pen too, unless its touch is prevented; the palm's is as well */
  private readonly touch = (event: TouchEvent): void => {
    // (the mode's own buttons are over the page: a touch prevented would never click them)
    if (!this.stroke && (event.target as Element | null)?.closest?.('.ink-ui')) return;
    const stylus = [...event.changedTouches].some((t) => (t as Touch & { touchType?: string }).touchType === 'stylus');
    if (stylus || this.stroke || this.penHere(event.timeStamp)) {
      if (event.cancelable) event.preventDefault();
      // (two fingers go to the app's pinch, unless one is the palm's, or draws)
      if (stylus || this.stroke || this.penDown || this.palms.size) event.stopImmediatePropagation();
    }
  };

  /** The page goes on a little after the finger that rolled it */
  private throw_(): void {
    const roll = this.roll;
    this.roll = null;
    if (!roll || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let { vx, vy } = roll;
    let last = performance.now();
    if (last - roll.t > 80) return;
    const step = (now: number): void => {
      const dt = Math.min(32, now - last);
      last = now;
      this.host.desk.scrollLeft -= vx * dt;
      this.host.desk.scrollTop -= vy * dt;
      const slow = Math.exp(-dt / 220);
      vx *= slow;
      vy *= slow;
      if (Math.hypot(vx, vy) > 0.03) this.rolling = requestAnimationFrame(step);
    };
    this.rolling = requestAnimationFrame(step);
  }
}
