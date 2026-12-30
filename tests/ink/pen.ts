// A pen for the browser tests: trusted pointer events of the type "pen" (or "touch" fingers), by the DevTools protocol, over
// the app's pages; and where the music is on the screen. Lengths are in staff spaces, y 0 at the top line, 4 at the bottom.
import type { CDPSession, Page } from '@playwright/test';
import type { LookCell } from '../../leve/src/ink/inkWrite';
import type { Paper } from '../../leve/src/ink/inkBar';
import type { Pt } from '../../leve/src/ink/inkShapes';
import type { Frame } from './twoHands';

export interface InkState {
  cells: LookCell[];
  papers: Paper[];
  busy: number;
  ink: number;
  doubts: { why: string; choices: unknown[] }[];
  picked: number;
}
export interface NoteOnScreen {
  staff: number;
  measure: number;
  tick: number;
  line: number;
  pitch: number;
  x: number;
  y: number;
  sp: number;
}

export class Pen {
  private cdp: CDPSession | null = null;
  /** Milliseconds between two points: 0 draws as fast as it can */
  pace = 0;
  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }

  private async session(): Promise<CDPSession> {
    return (this.cdp ??= await this.page.context().newCDPSession(this.page));
  }
  state(): Promise<InkState | null> {
    return this.page.evaluate(() => {
      const layer = document.querySelector('.ink-layer') as unknown as { inkState(): unknown } | null;
      return (layer ? JSON.parse(JSON.stringify(layer.inkState())) : null) as never;
    });
  }
  /** Once nothing is being read nor written, and the page is still: it goes along with the writing, smoothly, and a place
   *  measured on the way is not where the pen lands (a person writes where they see the page) */
  async quiet(): Promise<InkState> {
    for (;;) {
      const state = await this.state();
      if (state && !state.busy) {
        await this.page.waitForTimeout(60);
        await this.page.evaluate(async () => {
          const desk = document.querySelector('#score')!;
          for (let still = 0, was = ''; still < 8; ) {
            await new Promise((done) => requestAnimationFrame(done));
            const now = `${desk.scrollLeft} ${desk.scrollTop}`;
            still = now === was ? still + 1 : 0;
            was = now;
          }
        });
        const again = await this.state();
        if (again && !again.busy) return again;
      }
      await this.page.waitForTimeout(20);
    }
  }
  /** A point of the page on the screen */
  private async screen(): Promise<{ left: number; top: number; scale: number }> {
    return this.page.evaluate(() => {
      const page = document.querySelector('.page')!.getBoundingClientRect();
      const svg = document.querySelector<SVGSVGElement>('.ink-svg')!;
      return { left: page.left, top: page.top, scale: new DOMMatrix(getComputedStyle(svg).transform).a };
    });
  }
  /** Where the writing goes: the screen's point of the space (0, 0) of the paper `at`, and a space there */
  async paper(at = -1): Promise<{ x: number; y: number; sp: number; w: number; cells: { x: number; w: number }[] }> {
    const state = (await this.state())!;
    const { left, top, scale } = await this.screen();
    const paper = state.papers.at(at)!;
    return {
      x: left + paper.x0 * scale,
      y: top + paper.y * scale,
      sp: paper.sp * scale,
      w: (paper.x1 - paper.x0) / paper.sp,
      cells: paper.cells.map((c) => ({ x: (c.x0 - paper.x0) / paper.sp, w: (c.x1 - c.x0) / paper.sp })),
    };
  }
  /** The notes printed, on the screen */
  async notes(): Promise<NoteOnScreen[]> {
    const state = (await this.state())!;
    const { left, top, scale } = await this.screen();
    return state.cells.flatMap((c) =>
      c.els.flatMap((e) => e.notes.map((n) => ({ staff: c.staff, measure: c.measure, tick: e.tick, line: n.line, pitch: n.pitch, x: left + (n.x + n.w / 2) * scale, y: top + (c.y + (n.line / 2) * c.sp) * scale, sp: c.sp * scale }))),
    );
  }

  /** A stroke through points of the screen */
  async stroke(points: Pt[], { button = 'left', pointer = 'pen' }: { button?: 'left' | 'right'; pointer?: 'pen' | 'mouse' } = {}): Promise<void> {
    const cdp = await this.session();
    let down = false;
    const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', p: Pt, i: number): Promise<unknown> =>
      cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button, buttons: type === 'mouseReleased' || !down ? 0 : button === 'left' ? 1 : 2, clickCount: 1, pointerType: pointer, force: 0.35 + 0.3 * Math.sin((Math.PI * i) / points.length) });
    await send('mouseMoved', points[0], 0).catch(() => {});
    down = true;
    await send('mousePressed', points[0], 0);
    if (this.pace) {
      for (const [i, p] of points.entries()) {
        await send('mouseMoved', p, i);
        await this.page.waitForTimeout(this.pace);
      }
    } else await Promise.all(points.slice(1).map((p, i) => send('mouseMoved', p, i + 1)));
    await send('mouseReleased', points[points.length - 1], points.length);
  }
  /** Strokes in spaces, from a place on the screen */
  async write(at: { x: number; y: number; sp: number }, strokes: Pt[][]): Promise<void> {
    for (const stroke of strokes) await this.stroke(stroke.map((p) => ({ x: at.x + p.x * at.sp, y: at.y + p.y * at.sp })));
  }
  async tap(x: number, y: number): Promise<void> {
    await this.stroke([{ x, y }, { x: x + 0.5, y }]);
  }
  /** Fingers down, along their ways, and up; `hold` ms still first */
  async fingers(ways: Pt[][], hold = 0): Promise<void> {
    const cdp = await this.session();
    const points = (i: number): { x: number; y: number; id: number }[] => ways.map((way, id) => ({ ...way[Math.min(i, way.length - 1)], id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
    if (hold) await this.page.waitForTimeout(hold);
    const steps = Math.max(...ways.map((w) => w.length));
    for (let i = 1; i < steps; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  /** The two fingers of a hand (twoHands.ts) in its own time. `made`: the events made in the page, for the browsers with no
   *  DevTools protocol, which gives the browser's own scroll nothing */
  async hand(frames: Frame[], made = false): Promise<void> {
    if (!made) {
      const cdp = await this.session();
      const points = ({ a, b }: Frame): { x: number; y: number; id: number }[] => [a, b].map(({ id, x, y }) => ({ id, x, y }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(frames[0]) });
      for (const [i, frame] of frames.slice(1).entries()) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(frame) });
        await this.page.waitForTimeout(Math.max(0, frame.t - frames[i].t - 4));
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await this.page.evaluate(async (frames) => {
      const el = document.elementFromPoint(frames[0].a.x, frames[0].a.y)!;
      const pointer = (type: string, f: { id: number; x: number; y: number }): boolean => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 40 + f.id, pointerType: 'touch', isPrimary: f.id === 1, clientX: f.x, clientY: f.y, buttons: type === 'pointerup' ? 0 : 1 }));
      const touch = (type: string, down: { id: number; x: number; y: number }[], changed = down): void => {
        const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
        const list = (all: typeof down): unknown[] => all.map((f) => ({ identifier: f.id, clientX: f.x, clientY: f.y, target: el }));
        Object.defineProperties(event, { touches: { value: list(down) }, changedTouches: { value: list(changed) } });
        el.dispatchEvent(event);
      };
      const [first] = frames;
      const last = frames[frames.length - 1];
      pointer('pointerdown', first.a);
      touch('touchstart', [first.a]);
      pointer('pointerdown', first.b);
      touch('touchstart', [first.a, first.b], [first.b]);
      const began = performance.now();
      for (const frame of frames.slice(1)) {
        while (performance.now() - began < frame.t - first.t) await new Promise((done) => requestAnimationFrame(done));
        pointer('pointermove', frame.a);
        pointer('pointermove', frame.b);
        touch('touchmove', [frame.a, frame.b]);
      }
      pointer('pointerup', last.a);
      touch('touchend', [last.b], [last.a]);
      pointer('pointerup', last.b);
      touch('touchend', [], [last.b]);
    }, frames);
  }
}
