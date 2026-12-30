// What "Play and write" (item L71) draws over the pages: the frame of the measure, and the keys as they go down, each on
// its line. Lengths are in the page's units; the colours are the paper's, white in every theme.
import type { ScoreView } from '../scoreView';
import { svg } from '../svgElement';
import type { LiveBar, LiveStaff } from './liveWrite';

export interface LiveHead {
  staff: LiveStaff;
  /** Where in the measure, 0 to 1 */
  at: number;
  /** Half spaces under the top line */
  line: number;
  alt: number;
  shown: boolean;
}
interface Drawn {
  page: number;
  el: SVGGElement;
}
/** The signs, in staff spaces around the note's height: strokes, thick ones apart */
const SIGNS: Record<string, [thin: string, thick: string]> = {
  '1': ['M-.28 -1.15V1.4M.28 -1.4V1.15', 'M-.55 -.32 .55 -.62M-.55 .62 .55 .32'],
  '-1': ['M-.35 -1.75V.7C.1 .4 .5 .05 .45 -.35 .4 -.7 -.05 -.6 -.35 -.25', ''],
  '0': ['M-.3 -1.4V.65M.3 -.65V1.4', 'M-.3 -.35 .3 -.6M-.3 .6 .3 .35'],
};

export class LiveLayer {
  readonly el = document.createElement('div');
  private readonly view: ScoreView;
  private readonly sheets = new Map<number, SVGSVGElement>();
  private framed: (Drawn & { rects: SVGRectElement; said: SVGTextElement }) | null = null;
  /** Each measure's keys, by its tick: the one played, and the ones being written */
  private readonly bars = new Map<number, Drawn>();

  constructor(view: ScoreView) {
    this.view = view;
    this.el.className = 'live-layer';
    this.el.setAttribute('aria-hidden', 'true');
    this.place();
  }

  remove(): void {
    this.el.remove();
  }

  place(): void {
    this.view.layOver(this.el);
    for (const [page, sheet] of this.sheets) {
      const box = this.view.pageBox(page, [0, 0, 0, 0]);
      sheet.style.display = box ? '' : 'none';
      if (box) sheet.style.transform = `translate(${box.left}px, ${box.top}px) scale(${1 / this.view.pixelUnits})`;
    }
  }

  private sheet(page: number): SVGSVGElement {
    let sheet = this.sheets.get(page);
    if (!sheet) {
      sheet = svg('svg', { class: 'live-svg', width: 1, height: 1 });
      this.sheets.set(page, sheet);
      this.el.append(sheet);
      this.place();
    }
    return sheet;
  }

  /** The measure's box over these staves, with room around */
  private box(bar: LiveBar, staves: LiveStaff[]): { x: number; y: number; width: number; height: number } {
    const sp = staves[0].sp;
    const top = Math.min(...staves.map((s) => s.y));
    const foot = Math.max(...staves.map((s) => s.y + 4 * s.sp));
    return { x: bar.x0, y: top - 2 * sp, width: bar.x1 - bar.x0, height: foot - top + 4 * sp };
  }

  /** What the desk scrolls to see of a measure: a little more than its frame, and the panel's height under it */
  room(bar: LiveBar): [page: number, x: number, y: number, w: number, h: number] {
    if (!bar.staves.length) return [bar.page, bar.x0, 0, 1, 1];
    const { x, y, width, height } = this.box(bar, bar.staves);
    const sp = bar.staves[0].sp;
    return [bar.page, x - 2 * sp, y - 4 * sp, width + 4 * sp, height + 8 * sp + 130 * this.view.pixelUnits];
  }

  frame(bar: LiveBar | null, staves: LiveStaff[], how: 'next' | 'aim' | 'count' | 'play' = 'next'): void {
    if (!bar || !staves.length || bar.page < 0) {
      this.framed?.el.remove();
      this.framed = null;
      return;
    }
    if (this.framed?.page !== bar.page) {
      this.framed?.el.remove();
      const el = svg('g', { class: 'live-frame' });
      const rects = svg('rect');
      const said = svg('text', { class: 'live-count', 'text-anchor': 'middle' });
      el.append(rects, said);
      this.sheet(bar.page).prepend(el);
      this.framed = { page: bar.page, el, rects, said };
    }
    const { el, rects, said } = this.framed;
    const box = this.box(bar, staves);
    for (const [name, value] of Object.entries(box)) rects.setAttribute(name, String(value));
    rects.setAttribute('stroke-width', String(staves[0].sp * 0.18));
    said.setAttribute('x', String(box.x + box.width / 2));
    said.setAttribute('y', String(box.y - 1.2 * staves[0].sp));
    said.setAttribute('font-size', String(staves[0].sp * 5));
    el.setAttribute('data-how', how);
    if (how !== 'count') said.textContent = '';
  }

  /** The count, big over the measure; 0 takes it away */
  beat(n: number): void {
    if (this.framed) this.framed.said.textContent = n && this.framed.el.dataset.how === 'count' ? String(n) : '';
  }

  /** The keys gone down in a measure; a staff with one is seen empty but for them */
  heads(bar: LiveBar, heads: LiveHead[]): void {
    this.bars.get(bar.tick)?.el.remove();
    this.bars.delete(bar.tick);
    if (!heads.length) return;
    const el = svg('g', { class: 'live-bar' });
    const room = bar.x1 - bar.start;
    for (const staff of bar.staves) {
      const mine = heads.filter((h) => h.staff.staff === staff.staff);
      if (!mine.length) continue;
      const { y, sp } = staff;
      const wide = room - 0.35 * sp;
      el.append(svg('rect', { class: 'live-paper', x: bar.start + 0.1 * sp, y: y - 3.5 * sp, width: wide, height: 11 * sp }));
      const lines = [0, 1, 2, 3, 4].map((i) => `M${bar.start} ${y + i * sp}H${bar.x1}`).join('');
      el.append(svg('path', { class: 'live-line', d: lines, 'stroke-width': 0.11 * sp }));
      for (const { at, line, alt, shown } of mine) {
        const x = bar.start + 1.3 * sp + at * Math.max(sp, room - 2.4 * sp);
        const height = y + (line * sp) / 2;
        let ledgers = '';
        for (let l = -2; l >= line; l -= 2) ledgers += `M${x - sp} ${y + (l * sp) / 2}h${2 * sp}`;
        for (let l = 10; l <= line; l += 2) ledgers += `M${x - sp} ${y + (l * sp) / 2}h${2 * sp}`;
        if (ledgers) el.append(svg('path', { class: 'live-line', d: ledgers, 'stroke-width': 0.14 * sp }));
        el.append(svg('ellipse', { class: 'live-head', cx: x, cy: height, rx: 0.64 * sp, ry: 0.45 * sp, transform: `rotate(-20 ${x} ${height})` }));
        const sign = shown ? SIGNS[String(alt)] : undefined;
        if (sign) {
          const g = svg('g', { class: 'live-sign', transform: `translate(${x - 1.3 * sp} ${height}) scale(${sp})` });
          g.append(svg('path', { d: sign[0], 'stroke-width': 0.14 }), svg('path', { d: sign[1], 'stroke-width': 0.3 }));
          el.append(g);
        }
      }
    }
    const sheet = this.sheet(bar.page);
    sheet.append(el);
    // (the frame stays in sight over the white under the keys)
    if (this.framed?.page === bar.page) sheet.append(this.framed.el);
    this.bars.set(bar.tick, { page: bar.page, el });
  }

  /** A measure ended: its keys stay until its notes are there */
  wait(bar: LiveBar): void {
    this.bars.get(bar.tick)?.el.setAttribute('data-wait', '');
  }
  waited(bar: LiveBar): void {
    const drawn = this.bars.get(bar.tick);
    // (the page is drawn again a moment after the change)
    setTimeout(() => {
      drawn?.el.remove();
      if (this.bars.get(bar.tick) === drawn) this.bars.delete(bar.tick);
    }, 90);
  }

  clear(): void {
    for (const { el } of this.bars.values()) el.remove();
    this.bars.clear();
    this.frame(null, []);
  }
}
