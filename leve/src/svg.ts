// A page as SVG, from the engine's draw commands (item L6b of docs/LEVE.md), for File > Export > SVG and for
// File > Print.
//
// The export follows the desktop's SvgWriter/SvgGenerator: one file per page, the page's size in millimetres with a
// viewBox in the engine's own units (1/1200 inch), the score's name as the title ("(2)" after it for page 2 of
// several), a white page behind unless "Transparent background", and text written as the outlines of its glyphs
// (Qt's paint engine has no text of its own there), so the file looks the same without the fonts. Elements whose
// transform is only a move get it added to their coordinates, as the desktop does.
// For printing, text stays text in the page's own fonts (the ones the canvas draws with): what prints is the same
// as the screen, and the printed text can be selected.
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.
import {
  capOf,
  cssWeight,
  fontSizeOf,
  joinOf,
  penDashes,
  penWidth,
  synthesized,
  syntheticBoldStroke,
  SYNTHETIC_SLANT,
  type DrawBrush,
  type DrawData,
  type DrawFont,
  type DrawItem,
  type DrawPage,
  type DrawPen,
  type DrawState,
} from './draw.ts';
import type { ExportFace } from './pdf.ts';

export interface SvgOptions {
  /** 'paths': text as glyph outlines (needs `faceOf`), as the desktop exports it; 'text': text elements. */
  text: 'paths' | 'text';
  faceOf?: (font: DrawFont) => ExportFace | null;
  title?: string;
  transparent?: boolean;
  /** Output units per inch: 1200 (the desktop's SVG) or 360 (the draw commands' own). */
  unitsPerInch?: number;
}

const UNIT = 1 / 1000;
const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const FILL = 1;
const STROKE = 0;
const POLYLINE = 3;
const ODD_EVEN = 0;

/** At most two decimals. */
function n(x: number): string {
  const r = Math.round(x * 100) / 100;
  return r === 0 ? '0' : String(r);
}
const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** fill="…" and fill-opacity, as the desktop writes them: black is SVG's default and is left out. */
function fillOf(color: string): string {
  const rgb = color.slice(0, 7).toLowerCase();
  const alpha = color.length >= 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
  return `${rgb === '#000000' ? '' : ` fill="${rgb}"`}${alpha < 1 ? ` fill-opacity="${n(alpha)}"` : ''}`;
}
function strokeOf(pen: DrawPen): string {
  const rgb = pen.color.slice(0, 7).toLowerCase();
  const alpha = pen.color.length >= 9 ? parseInt(pen.color.slice(7, 9), 16) / 255 : 1;
  let s = ` stroke="${rgb}"${alpha < 1 ? ` stroke-opacity="${n(alpha)}"` : ''}`;
  const width = penWidth(pen);
  if (width !== 1) s += ` stroke-width="${n(width)}"`;
  const cap = capOf(pen);
  if (cap !== 'butt') s += ` stroke-linecap="${cap}"`;
  const join = joinOf(pen);
  // The canvas's miter limit (10), not SVG's (4).
  s += join === 'miter' ? ' stroke-linejoin="miter" stroke-miterlimit="10"' : ` stroke-linejoin="${join}"`;
  const dashes = penDashes(pen);
  if (dashes.length) s += ` stroke-dasharray="${dashes.map(n).join(',')}"`;
  return s;
}

/** The page's elements, without the <svg> around them, in units of `unitsPerInch`. */
export function svgElements(page: DrawPage, options: SvgOptions): string {
  const f = (options.unitsPerInch ?? 1200) / 360;
  const out: string[] = [];
  const [, , vw, vh] = page.a_viewport.map((v) => v * UNIT * f);
  if (!options.transparent) out.push(`<path fill="#ffffff" d="M0,0 L${n(vw)},0 L${n(vw)},${n(vh)} L0,${n(vh)} Z"/>`);

  const data = (d: DrawData): void => {
    const state = page.states[d.state];
    if (!state) return;
    const t = state.transform.map((v) => v * UNIT);
    const m = [t[0] * f, t[1] * f, t[3] * f, t[4] * f, t[6] * f, t[7] * f];
    // Only a move: added to the coordinates (SvgPaintEngine::updateState, to three decimals of the scale).
    const moveOnly = Math.abs(m[0] - 1) < 5e-4 && Math.abs(m[3] - 1) < 5e-4 && m[1] === 0 && m[2] === 0;
    const dx = moveOnly ? m[4] : 0;
    const dy = moveOnly ? m[5] : 0;
    const transform = moveOnly ? '' : ` transform="matrix(${m.map((v, i) => (i < 4 ? String(Math.round(v * 1e6) / 1e6) : n(v))).join(',')})"`;
    const pt = (x: number, y: number) => `${n(x * UNIT + dx)},${n(y * UNIT + dy)}`;

    for (const item of d.paths ?? []) {
      const fill = item.mode !== STROKE && item.brush.style !== 0;
      const stroke = item.mode !== FILL && item.pen.style !== 0;
      if (!fill && !stroke) continue;
      const parts: string[] = [];
      const els = item.path.elements;
      for (let i = 0; i < els.length; i += 1) {
        const [type, x, y] = els[i];
        if (type === MOVE) parts.push(`M${pt(x, y)}`);
        else if (type === LINE) parts.push(`L${pt(x, y)}`);
        else if (type === CURVE) {
          parts.push(`C${pt(x, y)} ${pt(els[i + 1][1], els[i + 1][2])} ${pt(els[i + 2][1], els[i + 2][2])}`);
          i += 2;
        }
      }
      out.push(
        `<path${transform}${fill ? fillOf(item.brush.color) : ' fill="none"'}${stroke ? strokeOf(item.pen) : ''}` +
          `${fill && item.path.fillRule === 0 ? ' fill-rule="evenodd"' : ''} d="${parts.join(' ')}"/>`,
      );
    }
    for (const item of d.polygons ?? []) {
      if (!item.polygon.length) continue;
      const stroke = state.pen.style !== 0;
      if (item.mode === POLYLINE) {
        if (stroke) out.push(`<polyline${transform} fill="none"${strokeOf(state.pen)} points="${item.polygon.map(([x, y]) => pt(x, y)).join(' ')}"/>`);
        continue;
      }
      const fill = brushOn(state.brush);
      if (!fill && !stroke) continue;
      const d2 = item.polygon.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${pt(x, y)}`).join(' ');
      out.push(
        `<path${transform}${fill ? fillOf(state.brush.color) : ' fill="none"'}${stroke ? strokeOf(state.pen) : ''}` +
          `${fill && item.mode === ODD_EVEN ? ' fill-rule="evenodd"' : ''} d="${d2} Z"/>`,
      );
    }
    for (const item of d.texts ?? []) {
      if (!item.text) continue;
      const [x0, y0] = item.point ?? item.rect ?? [0, 0];
      const x = x0 * UNIT + dx;
      const y = y0 * UNIT + dy;
      out.push(options.text === 'text' ? textElement(state, item.text, x, y, transform) : glyphPath(state, item.text, x, y, transform, options));
    }
  };
  const walk = (item: DrawItem): void => {
    for (const d of item.datas ?? []) data(d);
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  return out.filter(Boolean).join('\n');
}

const brushOn = (b: DrawBrush) => b.style !== 0;

function textElement(state: DrawState, text: string, x: number, y: number, transform: string): string {
  const font = state.font;
  const family = font.family.replace(/'/g, '');
  return (
    `<text${transform} x="${n(x)}" y="${n(y)}" font-family="'${escapeXml(family)}'" font-size="${n(fontSizeOf(font))}"` +
    ` font-weight="${cssWeight(font)}"${font.italic ? ' font-style="italic"' : ''}${fillOf(state.pen.color)}>${escapeXml(text)}</text>`
  );
}

function glyphPath(state: DrawState, text: string, x: number, y: number, transform: string, options: SvgOptions): string {
  const face = options.faceOf?.(state.font);
  if (!face) return '';
  const size = fontSizeOf(state.font);
  const s = size / face.font.info.upem;
  const style = synthesized(state.font, face.face);
  const k = style.italic ? SYNTHETIC_SLANT : 0;
  const parts: string[] = [];
  let pen = 0;
  for (const g of face.font.shape(text)) {
    const ox = pen + g.dx;
    const oy = g.dy;
    pen += g.advance;
    const o = face.font.outline(g.id);
    const p = (gx: number, gy: number) => `${n(x + (ox + gx + k * (oy + gy)) * s)},${n(y - (oy + gy) * s)}`;
    for (let i = 0; i < o.length; ) {
      const op = o[i];
      if (op === 4) {
        parts.push('Z');
        i += 1;
        continue;
      }
      const points = op === 3 ? 3 : op === 2 ? 2 : 1;
      const coords: string[] = [];
      for (let j = 0; j < points; j += 1) coords.push(p(o[i + 1 + 2 * j], o[i + 2 + 2 * j]));
      parts.push(`${'MLQC'[op]}${coords.join(' ')}`);
      i += 1 + 2 * points;
    }
  }
  if (!parts.length) return '';
  const bold = style.bold
    ? ` stroke="${state.pen.color.slice(0, 7).toLowerCase()}" stroke-width="${n(syntheticBoldStroke(size))}" stroke-linejoin="miter"`
    : '';
  return `<path${transform}${fillOf(state.pen.color)}${bold} d="${parts.join(' ')}"/>`;
}

/** A whole SVG file of one page, as the desktop's export writes it. */
export function writeSvg(page: DrawPage, options: SvgOptions): string {
  const f = (options.unitsPerInch ?? 1200) / 360;
  const [, , vw, vh] = page.a_viewport.map((v) => v * UNIT * f);
  const units = options.unitsPerInch ?? 1200;
  const mm = (v: number) => n((v / units) * 25.4);
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' +
    `<svg width="${mm(vw)}mm" height="${mm(vh)}mm" viewBox="0 0 ${n(vw)} ${n(vh)}"\n` +
    ' xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.2" baseProfile="full">\n' +
    (options.title ? `<title>${escapeXml(options.title)}</title>\n` : '') +
    `${svgElements(page, options)}\n</svg>\n`
  );
}
