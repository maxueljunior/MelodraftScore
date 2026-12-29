// When the ink is turned into notes (docs/CANETA.md, "Barra da caneta"): by itself after a wait, or when the person says so.
// No DOM; the clock is given, so the tests turn it by hand.
//
//  - "auto": each stroke starts the wait again; the pen on the screen holds it. At its end what is finished is converted;
//    what is not (heads with no stem yet) stays, and the wait does not start again until there is a new stroke.
//  - "bar": the measure waits for its barline: once it is drawn and the hand is still for a moment, the measure is converted.
//  - "hand": nothing happens until `now` is called (the button, or a tap outside the measure).

export type How = 'auto' | 'bar' | 'hand';
export type Wait = 'short' | 'normal' | 'long';
export const WAITS: Record<Wait, number> = { short: 650, normal: 1000, long: 1800 };

/** After a barline: long enough for a head at the end of what was a stem */
export const BAR_WAIT = 500;

export interface Clock {
  set(run: () => void, ms: number): number;
  clear(id: number): void;
}
export const realClock: Clock = { set: (run, ms) => window.setTimeout(run, ms), clear: (id) => window.clearTimeout(id) };

export class InkWhen {
  private timer: number | null = null;
  private down = false;
  /** There is ink the last conversion has not seen */
  private fresh = false;
  /** Among the ink there is a barline */
  private closed = false;

  private readonly convert: (why: 'wait' | 'asked') => void;
  /** The wait started (its length in ms) or stopped (null): for the button's outline */
  private readonly waiting: (ms: number | null) => void;
  private readonly clock: Clock;
  how: How;
  wait: Wait;

  constructor(convert: InkWhen['convert'], waiting: InkWhen['waiting'], how: How = 'auto', wait: Wait = 'normal', clock: Clock = realClock) {
    this.convert = convert;
    this.waiting = waiting;
    this.how = how;
    this.wait = wait;
    this.clock = clock;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** The pen touched the screen: whatever it draws, nothing is converted under it */
  penDown(): void {
    this.down = true;
    this.stop();
  }

  /** The pen left the screen; `drew` when it left a stroke that waits, `closed` when the ink has a barline */
  penUp(drew: boolean, closed = false): void {
    this.down = false;
    if (drew) this.fresh = true;
    if (drew) this.closed = closed;
    this.start();
  }

  /** The ink changed without the pen: a stroke undone or taken out, with `left` strokes waiting */
  changed(left: number, closed = false): void {
    if (!left) this.fresh = false;
    this.closed = closed;
    this.stop();
    this.start();
  }

  setHow(how: How): void {
    if (how === this.how) return;
    this.how = how;
    this.stop();
    // (the ink that waited for the button now waits for the clock; nothing is lost)
    this.start();
  }

  setWait(wait: Wait): void {
    this.wait = wait;
    if (this.running) {
      this.stop();
      this.start();
    }
  }

  /** The button, the tap outside, the end of the mode */
  now(): void {
    this.stop();
    this.fresh = false;
    this.convert('asked');
  }

  /** Nothing waits any more (the mode ended) */
  end(): void {
    this.down = false;
    this.fresh = false;
    this.stop();
  }

  private start(): void {
    if (this.how === 'hand' || (this.how === 'bar' && !this.closed) || this.down || !this.fresh || this.timer !== null) return;
    const ms = this.how === 'bar' ? BAR_WAIT : WAITS[this.wait];
    this.timer = this.clock.set(() => {
      this.timer = null;
      this.fresh = false;
      this.waiting(null);
      this.convert('wait');
    }, ms);
    this.waiting(ms);
  }

  private stop(): void {
    if (this.timer === null) return;
    this.clock.clear(this.timer);
    this.timer = null;
    this.waiting(null);
  }
}
