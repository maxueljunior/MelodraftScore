// Two fingers over the score (item L57): together they move it, and only a clear pinch zooms it. A hand that only moves
// never keeps the same distance between its fingers: one goes a little faster, or starts a little later, and each of those
// was a zoom. So the zoom waits until the distance changed by more than a hand's shake, and by more than the hand itself
// moved; the count starts again as the hand goes on, so fingers may move first and open later. From there the zoom starts
// at 1, with no jump. The numbers were chosen with tests/ink/twoHands.ts (docs/LEVE-REGISTRO.md, L57).

export interface Finger {
  id: number;
  x: number;
  y: number;
}
export interface Step {
  /** How much the score moves now */
  dx: number;
  dy: number;
  /** The zoom since the pinch began, or null while the fingers only move */
  ratio: number | null;
}

/** The distance between the fingers changed by this much (about 4 mm): more than a hand that only moves shakes */
export const PINCH_PX = 28;
/** …and by this many times what the hand moved meanwhile: 1 is one finger going three times as fast as the other */
export const PINCH_SHARE = 1;
/** …for this long, where one finger is still: it may only have started later. Fingers that go apart need no wait. */
export const PINCH_MS = 60;
/** The hand moved this far with no pinch: the count starts again from there */
export const AGAIN_PX = 40;

/** The first pixels say where the hand goes; they move nothing, as in the browser's own scroll */
const FIRST_PX = 16;
/** Up to 35 degrees off is straight at the start; later, the way it goes is looked at again every so many pixels */
const ASKEW = 1.4;
const LOOK_PX = 48;

/** Moving nearly straight goes straight: along the staves, or up and down */
export class Rail {
  axis: 'x' | 'y' | 'free' | null = null;
  private x = 0;
  private y = 0;

  /** The part of this movement that counts */
  step(dx: number, dy: number): { dx: number; dy: number } {
    this.x += dx;
    this.y += dy;
    const [ax, ay] = [Math.abs(this.x), Math.abs(this.y)];
    if (this.axis === null) {
      if (Math.hypot(ax, ay) < FIRST_PX) return { dx: 0, dy: 0 };
      this.axis = ax >= ASKEW * ay ? 'x' : ay >= ASKEW * ax ? 'y' : 'free';
      this.x = this.y = 0;
    } else if (Math.hypot(ax, ay) >= LOOK_PX) {
      // What the hand does now, not what it did at the start: it may turn, and it may have started askew
      if (this.axis === 'free') this.axis = ax >= 1.7 * ay ? 'x' : ay >= 1.7 * ax ? 'y' : 'free';
      else if (this.axis === 'x' ? ay > 1.5 * ax : ax > 1.5 * ay) this.axis = 'free';
      this.x = this.y = 0;
    }
    return { dx: this.axis === 'y' ? 0 : dx, dy: this.axis === 'x' ? 0 : dy };
  }
}

const apart = (a: Finger, b: Finger): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

export class TwoFingers {
  private a: Finger;
  private b: Finger;
  /** Where the fingers were when the count started */
  private from: [Finger, Finger];
  private since: number | null = null;
  private readonly rail = new Rail();
  /** Of the pinch: the distance that is a zoom of 1 */
  private one: number | null = null;
  private readonly canZoom: () => boolean;

  constructor(a: Finger, b: Finger, canZoom: () => boolean = () => true) {
    this.a = a;
    this.b = b;
    this.from = [a, b];
    this.canZoom = canZoom;
  }

  get mid(): { x: number; y: number } {
    return { x: (this.a.x + this.b.x) / 2, y: (this.a.y + this.b.y) / 2 };
  }

  move(a: Finger, b: Finger, now: number): Step {
    if (a.id !== this.a.id || b.id !== this.b.id) {
      // (a third finger came and another one left: the same gesture goes on from where these are)
      if (this.one !== null) this.one = apart(a, b) / (apart(this.a, this.b) / this.one);
      [this.a, this.b, this.from, this.since] = [a, b, [a, b], null];
    }
    const was = this.mid;
    [this.a, this.b] = [a, b];
    const { mid } = this;
    const [dx, dy] = [mid.x - was.x, mid.y - was.y];
    if (this.one !== null) return { dx, dy, ratio: apart(a, b) / this.one };
    if (this.pinched(now)) {
      this.one = apart(a, b);
      return { dx, dy, ratio: 1 };
    }
    return { ...this.rail.step(dx, dy), ratio: null };
  }

  private pinched(now: number): boolean {
    const { a, b, from } = this;
    const moves = [
      [a.x - from[0].x, a.y - from[0].y],
      [b.x - from[1].x, b.y - from[1].y],
    ];
    const moved = Math.hypot(moves[0][0] + moves[1][0], moves[0][1] + moves[1][1]) / 2;
    const change = Math.abs(apart(a, b) - apart(from[0], from[1]));
    if (change >= PINCH_PX && change >= PINCH_SHARE * moved) {
      this.since ??= now;
      const against = moves[0][0] * moves[1][0] + moves[0][1] * moves[1][1] < 0 && moves.every(([x, y]) => Math.hypot(x, y) > PINCH_PX / 4);
      return (against || now - this.since >= PINCH_MS) && this.canZoom();
    }
    this.since = null;
    if (moved >= AGAIN_PX) this.from = [a, b];
    return false;
  }
}
