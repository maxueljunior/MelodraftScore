// The ink over the pages (docs/CANETA.md): the stroke being drawn, on a canvas over the desk with nothing between it and
// the pen, and the strokes that wait, as shapes laid over the page, which follow its scroll and its zoom by themselves.
// Every length kept is in the page's units, as the engine's drawing.
import type { ScoreView } from '../scoreView';
import type { InkPoint } from './inkInput';

export const SVG = 'http://www.w3.org/2000/svg';
export const svg = <K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  return el;
};
const round = (v: number): number => Math.round(v * 100) / 100;

export interface Nib {
  x: number;
  y: number;
  pressure: number;
  t: number;
}

/** The outline of a stroke, thicker with the pen's pressure, or thinner with speed when there is none; `size` is its usual
 *  thickness, in the points' own units, and `unit` what a pixel of the screen is in them. */
export function outline(points: Nib[], size: number, unit = 1): string {
  // (points nearer than this only make it tremble)
  const pts: Nib[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.6 * unit) pts.push(p);
  }
  const r0 = size / 2;
  if (pts.length < 2) {
    const { x, y } = points[0];
    const r = r0 * 1.35;
    return `M${round(x - r)} ${round(y)}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0Z`;
  }
  const pressed = pts.some((p) => p.pressure !== 0.5);
  const left: string[] = [];
  const right: string[] = [];
  let r = r0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const p = pts[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const speed = length / unit / Math.max(1, b.t - a.t);
    const want = r0 * (pressed ? 0.55 + 0.95 * p.pressure : 1.22 - 0.5 * Math.min(1, speed / 2.2));
    r += (want - r) * 0.35;
    // It starts and ends finer, as ink does
    const end = Math.min(i, pts.length - 1 - i);
    const w = r * Math.min(1, 0.72 + end * 0.14);
    const nx = (-(b.y - a.y) / length) * w;
    const ny = ((b.x - a.x) / length) * w;
    left.push(`${round(p.x + nx)} ${round(p.y + ny)}`);
    right.push(`${round(p.x - nx)} ${round(p.y - ny)}`);
  }
  const cap = round(r0 * 0.8);
  return `M${left.join('L')}A${cap} ${cap} 0 0 1 ${right[right.length - 1]}L${right.reverse().slice(1).join('L')}A${cap} ${cap} 0 0 1 ${left[0]}Z`;
}

/** The ink's thickness, in staff spaces: about a stem and a half, so that it reads as writing over the engraving */
export const NIB = 0.17;

/** What is over one page: the parts are in the order they cover each other, in the page's units */
export interface Sheet {
  svg: SVGSVGElement;
  paper: SVGGElement;
  marks: SVGGElement;
  ink: SVGGElement;
  over: SVGGElement;
}

export class InkLayer {
  readonly el = document.createElement('div');
  private readonly sheets = new Map<number, Sheet>();
  private readonly live = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly watched: () => void;
  private readonly view: ScoreView;
  private readonly desk: HTMLElement;
  /** Told after the pages moved or took another size */
  onPlace: (() => void) | null = null;
  /** How far the paper goes in each page, past its end too: the desk scrolls that far */
  room: { page: number; x: number }[] = [];
  private readonly spacer = document.createElement('div');

  constructor(view: ScoreView, desk: HTMLElement) {
    this.view = view;
    this.desk = desk;
    this.el.className = 'ink-layer';
    this.spacer.className = 'ink-room';
    this.el.append(this.spacer);
    this.live.className = 'ink-live';
    this.live.setAttribute('aria-hidden', 'true');
    // (not `desynchronized`: Chrome asks that nothing be over such a canvas, and the pen's bar is; on an Android tablet the
    // whole desk went black as the pen landed. And the canvas is there only while a stroke is drawn)
    this.live.hidden = true;
    this.ctx = this.live.getContext('2d');
    document.body.append(this.live);
    this.watched = view.watch((change) => {
      if (change.kind === 'layout' || change.kind === 'show') this.place();
    });
    this.place();
  }

  remove(): void {
    this.watched();
    this.el.remove();
    this.live.remove();
  }

  /** CSS pixels for a unit of the page */
  get scale(): number {
    return 1 / this.view.pixelUnits;
  }

  sheet(page: number): Sheet {
    let sheet = this.sheets.get(page);
    if (!sheet) {
      const g = (name: string): SVGGElement => svg('g', { class: name });
      sheet = { svg: svg('svg', { class: 'ink-svg', 'aria-hidden': 'true', width: 1, height: 1 }), paper: g('ink-paper'), marks: g('ink-marks'), ink: g('ink-strokes'), over: g('ink-over') };
      sheet.svg.append(sheet.paper, sheet.marks, sheet.ink, sheet.over);
      this.sheets.set(page, sheet);
      this.el.append(sheet.svg);
      this.place();
    }
    return sheet;
  }

  /** Puts each page's ink at the page's place and zoom */
  place(): void {
    this.view.layOver(this.el);
    for (const [page, { svg: sheet }] of this.sheets) {
      const box = this.view.pageBox(page, [0, 0, 0, 0]);
      sheet.style.display = box ? '' : 'none';
      if (box) sheet.style.transform = `translate(${box.left}px, ${box.top}px) scale(${this.scale})`;
    }
    let far = 0;
    for (const { page, x } of this.room) far = Math.max(far, this.view.pageBox(page, [x, 0, 0, 0])?.left ?? 0);
    this.spacer.style.width = `${Math.round(far)}px`;
    this.onPlace?.();
  }

  // --- The stroke being drawn

  private box = { left: 0, top: 0, width: 0, height: 0 };
  /** The canvas over what the desk shows, ready for a stroke */
  begin(): void {
    const r = this.desk.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.live.hidden = false;
    this.box = { left: r.left, top: r.top, width: this.desk.clientWidth, height: this.desk.clientHeight };
    const width = Math.round(this.box.width * dpr);
    const height = Math.round(this.box.height * dpr);
    if (this.live.width !== width || this.live.height !== height) {
      this.live.width = width;
      this.live.height = height;
      this.live.style.width = `${this.box.width}px`;
      this.live.style.height = `${this.box.height}px`;
    }
    this.live.style.transform = `translate(${this.box.left}px, ${this.box.top}px)`;
    this.ctx?.setTransform(dpr, 0, 0, dpr, -this.box.left * dpr, -this.box.top * dpr);
  }

  draw(points: InkPoint[], ahead: InkPoint[], size: number, kind: 'pen' | 'lasso' | 'eraser'): void {
    const { ctx } = this;
    if (!ctx) return;
    ctx.clearRect(this.box.left, this.box.top, this.box.width, this.box.height);
    if (!points.length) return;
    const style = getComputedStyle(this.el);
    if (kind === 'pen') {
      ctx.fillStyle = style.getPropertyValue('--ink-pen').trim() || '#1f3e9e';
      ctx.fill(new Path2D(outline([...points, ...ahead], size)));
      return;
    }
    ctx.strokeStyle = style.getPropertyValue(kind === 'lasso' ? '--ink-pen' : '--ink-doubt').trim() || '#1f3e9e';
    ctx.globalAlpha = kind === 'lasso' ? 1 : 0.35;
    ctx.lineWidth = kind === 'lasso' ? 2 : size * 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(kind === 'lasso' ? [7, 6] : []);
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  clear(): void {
    this.ctx?.clearRect(this.box.left, this.box.top, this.box.width, this.box.height);
    this.live.hidden = true;
  }

  // --- Points

  /** A point of the screen in a page's units */
  toPage(page: number, x: number, y: number): { x: number; y: number } {
    const o = this.view.clientOf(page, 0, 0);
    const unit = this.view.pixelUnits;
    return o ? { x: (x - o.x) * unit, y: (y - o.y) * unit } : { x: 0, y: 0 };
  }
}
