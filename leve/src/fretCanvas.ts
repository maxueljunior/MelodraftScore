// Item L10f2: the fretboard diagram of the Properties panel, drawn and edited (FretCanvas, internal/fretcanvas.cpp): a
// string and a fret clicked, touched, or reached with the arrows and pressed with Enter or Space. The row above the first
// fret has the strings' marks (open and muted). What a click does is the engine's ("fret/click", leveinspector.cpp).
import { lang } from './i18n';
import type { InLanguages } from './propertiesData';
import type { InspectorFret } from './protocol';

/** FretDotType: the kinds of mark, in their order (a dot, a cross, a square and a triangle). */
export const FRET_MARKS = [0, 1, 2, 3] as const;

const CELL = 44;
const ROW = 40;
const SIDE = 26;
const DOT = 24;
const FINGERS = 30;

const TEXTS: Record<'at' | 'above' | 'nothing' | 'open' | 'muted' | 'dot' | 'cross' | 'square' | 'triangle' | 'barre', InLanguages> = {
  at: { en: 'String %1, fret %2', pt: 'Corda %1, traste %2', es: 'Cuerda %1, traste %2', fr: 'Corde %1, case %2', de: 'Saite %1, Bund %2', ja: '第%1弦、%2フレット', zh: '第%1弦，第%2品' },
  above: { en: 'String %1, above the frets', pt: 'Corda %1, acima dos trastes', es: 'Cuerda %1, encima de los trastes', fr: 'Corde %1, au-dessus des cases', de: 'Saite %1, über den Bünden', ja: '第%1弦、フレットの上', zh: '第%1弦，品格上方' },
  nothing: { en: 'empty', pt: 'vazio', es: 'vacío', fr: 'vide', de: 'leer', ja: 'なし', zh: '空' },
  open: { en: 'open', pt: 'solta', es: 'al aire', fr: 'à vide', de: 'leer gespielt', ja: '開放', zh: '空弦' },
  muted: { en: 'not played', pt: 'não tocada', es: 'no se toca', fr: 'non jouée', de: 'nicht gespielt', ja: '弾かない', zh: '不弹' },
  dot: { en: 'dot', pt: 'ponto', es: 'punto', fr: 'point', de: 'Punkt', ja: '点', zh: '圆点' },
  cross: { en: 'cross', pt: 'cruz', es: 'cruz', fr: 'croix', de: 'Kreuz', ja: '×印', zh: '叉' },
  square: { en: 'square', pt: 'quadrado', es: 'cuadrado', fr: 'carré', de: 'Quadrat', ja: '四角', zh: '方块' },
  triangle: { en: 'triangle', pt: 'triângulo', es: 'triángulo', fr: 'triangle', de: 'Dreieck', ja: '三角', zh: '三角' },
  barre: { en: 'barre', pt: 'pestana', es: 'cejilla', fr: 'barré', de: 'Barré', ja: 'セーハ', zh: '横按' },
};
const NAMES = ['dot', 'cross', 'square', 'triangle'] as const;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
  return el;
}

/** A mark with its middle at a point (FretCanvas::paintDotSymbol). */
export function fretMark(x: number, y: number, type: number, size = DOT): SVGElement {
  const r = size / 2;
  if (type === 1) return svg('path', { d: `M${x - r} ${y - r}l${size} ${size}m0 ${-size}l${-size} ${size}`, class: 'fret-mark' });
  if (type === 2) return svg('rect', { x: x - r, y: y - r, width: size, height: size, class: 'fret-mark fret-closed' });
  if (type === 3) return svg('path', { d: `M${x - r} ${y + r}L${x} ${y - r}L${x + r} ${y + r}Z`, class: 'fret-mark fret-closed' });
  return svg('circle', { cx: x, cy: y, r, class: 'fret-dot' });
}

export class FretCanvas {
  readonly el = svg('svg', { class: 'prop-fret', role: 'application', tabindex: 0 });
  private diagram: InspectorFret | null = null;
  /** Where the keyboard is, and where the mouse is: a string (from the left) and a fret (0 above the first). */
  private at: [number, number] = [0, 1];
  private over: [number, number] | null = null;
  /** The keyboard's place is said again once what it did came. */
  private pressed = false;
  private readonly said: HTMLElement;
  private readonly press: (string: number, fret: number, shift: boolean, ctrl: boolean) => void;

  constructor(label: string, said: HTMLElement, press: (string: number, fret: number, shift: boolean, ctrl: boolean) => void) {
    this.said = said;
    this.press = press;
    this.el.setAttribute('aria-label', label);
    this.el.addEventListener('click', (event) => {
      const cell = this.cellAt(event);
      if (!cell) return;
      this.at = cell;
      this.go(event);
    });
    this.el.addEventListener('pointermove', (event) => this.hover(event.pointerType === 'mouse' ? this.cellAt(event) : null));
    this.el.addEventListener('pointerleave', () => this.hover(null));
    this.el.addEventListener('keydown', (event) => this.key(event));
    this.el.addEventListener('focus', () => {
      if (this.el.matches(':focus-visible')) this.say();
    });
  }

  show(diagram: InspectorFret | null): void {
    this.diagram = diagram;
    if (!diagram) return;
    this.at = [Math.min(this.at[0], diagram.strings - 1), Math.min(this.at[1], diagram.frets)];
    if (this.over && (this.over[0] >= diagram.strings || this.over[1] > diagram.frets)) this.over = null;
    this.draw(diagram);
    if (this.pressed) this.say();
    this.pressed = false;
  }

  /** What there is in a place of the diagram. */
  private what(string: number, fret: number): string {
    const { dots, markers, barres, strings } = this.diagram!;
    if (fret === 0) {
      const marker = markers.find(([of]) => of === string)?.[1];
      return TEXTS[marker === 1 ? 'open' : marker === 2 ? 'muted' : 'nothing'][lang];
    }
    const there = dots.filter(([of, at]) => of === string && at === fret).map(([, , type]) => TEXTS[NAMES[type] ?? 'dot'][lang]);
    if (barres.some(([at, from, to]) => at === fret && from <= string && string <= (to < 0 ? strings - 1 : to))) there.push(TEXTS.barre[lang]);
    return there.join(', ') || TEXTS.nothing[lang];
  }

  private say(): void {
    if (!this.diagram) return;
    const [string, fret] = this.at;
    const { strings, offset } = this.diagram;
    const place = TEXTS[fret ? 'at' : 'above'][lang].replace('%1', String(strings - string)).replace('%2', String(fret + offset));
    this.said.textContent = `${place}: ${this.what(string, fret)}`;
  }

  private x(string: number): number {
    return SIDE + (string + 0.5) * CELL;
  }
  private y(fret: number): number {
    return (fret + 0.5) * ROW;
  }

  private cellAt(event: MouseEvent): [number, number] | null {
    if (!this.diagram) return null;
    const box = this.el.getBoundingClientRect();
    const view = this.el.viewBox.baseVal;
    const string = Math.floor((((event.clientX - box.left) / box.width) * view.width - SIDE) / CELL);
    const fret = Math.floor((((event.clientY - box.top) / box.height) * view.height) / ROW);
    return string < 0 || string >= this.diagram.strings || fret < 0 || fret > this.diagram.frets ? null : [string, fret];
  }

  private hover(cell: [number, number] | null): void {
    if (String(cell) === String(this.over)) return;
    this.over = cell;
    if (this.diagram) this.draw(this.diagram);
  }

  private go({ shiftKey, ctrlKey, metaKey }: MouseEvent | KeyboardEvent): void {
    if (!this.diagram) return;
    this.pressed = true;
    this.draw(this.diagram);
    this.press(...this.at, shiftKey, ctrlKey || metaKey);
  }

  private key(event: KeyboardEvent): void {
    if (!this.diagram || event.altKey) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (by ? event.ctrlKey || event.metaKey : event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    if (!by) {
      if (!event.repeat) this.go(event);
      return;
    }
    const { strings, frets } = this.diagram;
    this.at = [Math.min(strings - 1, Math.max(0, this.at[0] + by[0])), Math.min(frets, Math.max(0, this.at[1] + by[1]))];
    this.draw(this.diagram);
    this.say();
  }

  /** FretCanvas::draw. */
  private draw({ strings, frets, offset, nut, slurs, barWidth, showFingers, dots, markers, barres, fingers }: InspectorFret): void {
    const width = 2 * SIDE + strings * CELL;
    const height = (frets + 1) * ROW + (showFingers ? FINGERS : 6);
    const [left, right] = [this.x(0), this.x(strings - 1)];
    const bottom = (frets + 1) * ROW;
    this.el.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.el.style.maxWidth = `${width}px`;
    const parts: SVGElement[] = [];
    if (this.over) parts.push(svg('rect', { x: SIDE + this.over[0] * CELL, y: this.over[1] * ROW, width: CELL, height: ROW, class: 'fret-over' }));
    for (let i = 0; i < strings; i++) parts.push(svg('line', { x1: this.x(i), x2: this.x(i), y1: ROW, y2: bottom, class: 'fret-line' }));
    for (let i = 1; i <= frets + 1; i++) {
      parts.push(svg('line', { x1: left, x2: right, y1: i * ROW, y2: i * ROW, class: i === 1 && nut && !offset ? 'fret-nut' : 'fret-line' }));
    }
    for (const [string, fret, type] of dots) if (fret <= frets) parts.push(fretMark(this.x(string), this.y(fret), type));
    for (const [string, marker] of markers) {
      const [x, y] = [this.x(string), ROW - 18];
      parts.push(marker === 2 ? fretMark(x, y, 1, 14) : svg('circle', { cx: x, cy: y, r: 8, class: 'fret-mark' }));
    }
    for (const [fret, from, to] of barres) {
      if (fret > frets) continue;
      const [x1, x2] = [this.x(from), to < 0 ? right : this.x(to)];
      if (slurs) {
        const [y, inset] = [fret * ROW - 3, (x2 - x1) * 0.2];
        parts.push(svg('path', { d: `M${x1} ${y}C${x1 + inset} ${y - 22} ${x2 - inset} ${y - 22} ${x2} ${y}C${x2 - inset} ${y - 15} ${x1 + inset} ${y - 15} ${x1} ${y}Z`, class: 'fret-slur' }));
      } else parts.push(svg('line', { x1, x2, y1: this.y(fret), y2: this.y(fret), class: 'fret-barre', 'stroke-width': Math.max(4, DOT * barWidth) }));
    }
    const text = (x: number, y: number, anchor: string, value: number): void => {
      // (in the drawing's units, scaled with it)
      const el = svg('text', { x, y, 'text-anchor': anchor, 'dominant-baseline': 'central', 'font-size': 18 });
      el.textContent = String(value);
      parts.push(el);
    };
    if (offset > 0) text(left - 16, this.y(1), 'end', offset + 1);
    if (showFingers) for (const [i, finger] of fingers.entries()) if (finger > 0 && i < strings) text(this.x(strings - 1 - i), bottom + FINGERS / 2 + 2, 'middle', finger);
    const [string, fret] = this.at;
    parts.push(svg('rect', { x: SIDE + string * CELL + 2, y: fret * ROW + 2, width: CELL - 4, height: ROW - 4, class: 'fret-at' }));
    this.el.replaceChildren(...parts);
  }
}
