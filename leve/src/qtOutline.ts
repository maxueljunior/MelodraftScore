// A glyph's outline as the desktop's Qt puts it in a QPainterPath (items L6l, L4v and L4x of docs/LEVE.md), for the
// SVG and the PDF exports: the desktop (Qt 6.10 with FreeType) loads the glyph at the unscaled size, imitates a bold
// or an italic the file has not (FT_GlyphSlot_Embolden, FT_GlyphSlot_Oblique), scales each point to the pixel size
// with FreeType's rounding to 1/64 (scaleOutline) and reads the contours as QFreetypeFace::addGlyphToPath does.
// For the SVG export the points come from FreeType itself (ft.ts, item L6l2), hinted at the unscaled size as the
// desktop loads them. Elsewhere (an SVG image's text in the PDF and on the screen) the glyph comes from HarfBuzz
// (hb.ts), in font units, and goes back to FreeType's points first, without the hinting (points up to 6/64 off).
//
// Also imported by the Node tools in tools/leve/ (Node strips the types): only erasable TypeScript here.
import type { FtGlyph } from './ft.ts';

/** A path element as the draw commands have it: 0 move, 1 line, 2 curve (three in a row: two controls, the end). */
export type OutlineElement = [number, number, number];

/** FreeType's rounding multiplications (FT_MulFix, FT_MulDiv): to the nearest, half away from zero. */
export const ftRound = (v: number) => Math.sign(v) * Math.round(Math.abs(v));
export const mulFix = (a: number, b: number) => ftRound((a * b) / 65536);
export const mulDiv = (a: number, b: number, c: number) => (c === 0 ? 0x7fffffff : ftRound((a * b) / c));

/** A point of a FreeType outline, in 26.6: on the curve (1), a conic control (0) or a cubic one (2). */
interface Point {
  x: number;
  y: number;
  tag: 0 | 1 | 2;
}

/** HarfBuzz's outline (ops 0 move, 1 line, 2 quadratic, 3 cubic, 4 close; font units) as FreeType's contours at the
 *  unscaled size (font units in 26.6): the last point left out when it is the first again, and a TrueType contour's
 *  implied points (on the curve halfway between two conic controls) left out, as FreeType has them. */
function contoursOf(o: Float32Array): Point[][] {
  const contours: Point[][] = [];
  let contour: Point[] = [];
  const close = () => {
    if (!contour.length) return;
    const first = contour[0];
    const last = contour[contour.length - 1];
    if (contour.length > 1 && last.tag === 1 && last.x === first.x && last.y === first.y) contour.pop();
    const n = contour.length;
    const implied = contour.map((p, i) => {
      const a = contour[(i + n - 1) % n];
      const b = contour[(i + 1) % n];
      return p.tag === 1 && a.tag === 0 && b.tag === 0 && (a.x + b.x) / 2 === p.x && (a.y + b.y) / 2 === p.y;
    });
    const kept = contour.filter((_, i) => !implied[i]);
    if (kept.length) contours.push(kept);
    contour = [];
  };
  for (let i = 0; i < o.length; ) {
    const op = o[i];
    if (op === 4) {
      close();
      i += 1;
      continue;
    }
    const n = op === 3 ? 3 : op === 2 ? 2 : 1;
    if (op === 0) close();
    for (let j = 0; j < n; j += 1) contour.push({ x: o[i + 1 + 2 * j] * 64, y: o[i + 2 + 2 * j] * 64, tag: j === n - 1 ? 1 : op === 2 ? 0 : 2 });
    i += 1 + 2 * n;
  }
  close();
  return contours;
}

/** FT_GlyphSlot_Embolden at the unscaled size: FT_Outline_EmboldenXY by upem·0x0AAA/1024, in floating point (the
 *  error stays within 1/64 of a font unit, before the scale). */
function embolden(contours: Point[][], upem: number): void {
  const strength = Math.trunc(Math.trunc((upem * 0x0aaa) / 1024) / 2);
  // FT_Outline_Get_Orientation: the polygon's area.
  let area = 0;
  for (const c of contours) for (let i = 0, prev = c[c.length - 1]; i < c.length; prev = c[i], i += 1) area += (c[i].y - prev.y) * (c[i].x + prev.x);
  const truetype = area < 0;
  if (area === 0) return;
  for (const pts of contours) {
    const last = pts.length - 1;
    let inX = 0;
    let inY = 0;
    let lIn = 0;
    let anchorX = 0;
    let anchorY = 0;
    let lAnchor = 0;
    let i = last;
    let j = 0;
    let k = -1;
    const norm = (x: number, y: number): [number, number, number] => {
      const l = Math.hypot(x, y);
      return l ? [Math.round((x / l) * 65536), Math.round((y / l) * 65536), Math.round(l)] : [0, 0, 0];
    };
    while (j !== i && i !== k) {
      let outX: number;
      let outY: number;
      let lOut: number;
      let skip = false;
      if (j !== k) {
        [outX, outY, lOut] = norm(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
        if (lOut === 0) skip = true;
      } else {
        outX = anchorX;
        outY = anchorY;
        lOut = lAnchor;
      }
      if (!skip) {
        if (lIn !== 0) {
          if (k < 0) {
            k = i;
            anchorX = inX;
            anchorY = inY;
            lAnchor = lIn;
          }
          let d = mulFix(inX, outX) + mulFix(inY, outY);
          let sx = 0;
          let sy = 0;
          if (d > -0xf000) {
            d += 0x10000;
            sx = inY + outY;
            sy = inX + outX;
            if (truetype) sx = -sx;
            else sy = -sy;
            let q = mulFix(outX, inY) - mulFix(outY, inX);
            if (truetype) q = -q;
            const l = Math.min(lIn, lOut);
            sx = mulFix(strength, q) <= mulFix(l, d) ? mulDiv(sx, strength, d) : mulDiv(sx, l, q);
            sy = mulFix(strength, q) <= mulFix(l, d) ? mulDiv(sy, strength, d) : mulDiv(sy, l, q);
          }
          for (; i !== j; i = i < last ? i + 1 : 0) {
            pts[i].x += strength + sx;
            pts[i].y += strength + sy;
          }
        } else i = j;
        inX = outX;
        inY = outY;
        lIn = lOut;
      }
      j = j < last ? j + 1 : 0;
    }
  }
}

/** qFuzzyCompare for doubles. */
const fuzzy = (a: number, b: number) => Math.abs(a - b) * 1e12 <= Math.min(Math.abs(a), Math.abs(b));
/** QPointF's ==: fuzzy, and against zero within 1e-12. */
const same = (ax: number, ay: number, bx: number, by: number) =>
  (ax === 0 || bx === 0 ? Math.abs(ax - bx) <= 1e-12 : fuzzy(ax, bx)) && (ay === 0 || by === 0 ? Math.abs(ay - by) <= 1e-12 : fuzzy(ay, by));

/**
 * One glyph's outline (HarfBuzz's, in font units) into `out` as the desktop's QPainterPath has it: drawn at a font
 * of `size` whole pixels, its origin at (gx, gy) (y down); `bold` and `italic` are the ones the font engine imitates
 * (QFontEngineFT's embolden and obliquen). Without the hinting: qtGlyphOutlineFt has it.
 */
export function qtGlyphOutline(out: OutlineElement[], o: Float32Array, upem: number, size: number, gx: number, gy: number, bold = false, italic = false): void {
  const contours = contoursOf(o);
  if (bold) embolden(contours, upem);
  if (italic) for (const c of contours) for (const p of c) p.x += mulFix(p.y, 0x0366a);
  pathOf(out, contours, upem, size, gx, gy);
}

/**
 * The same with the glyph's points as the desktop's FreeType loads them (ft.ts: hinted at the size of the em, the
 * bold and the italic already imitated), item L6l2. A glyph without an outline (null) adds nothing.
 */
export function qtGlyphOutlineFt(out: OutlineElement[], glyph: FtGlyph | null, upem: number, size: number, gx: number, gy: number): void {
  if (!glyph) return;
  const contours: Point[][] = [];
  let from = 0;
  for (const end of glyph.ends) {
    const c: Point[] = [];
    for (let i = from; i <= end; i += 1) c.push({ x: glyph.x[i], y: glyph.y[i], tag: glyph.tags[i] as Point['tag'] });
    if (c.length) contours.push(c);
    from = end + 1;
  }
  pathOf(out, contours, upem, size, gx, gy);
}

/** Points at the size of the em (26.6) into `out`: scaled to `size` pixels as QFreetypeFace::scaleOutline does, and
 *  read as QFreetypeFace::addGlyphToPath does. */
function pathOf(out: OutlineElement[], contours: Point[][], upem: number, size: number, gx: number, gy: number): void {
  // scaleOutline: QFreetypeFace's xsize is the pixel size in 26.6.
  const scale = mulDiv(size * 64, 1 << 10, upem);
  const factor = 1 / 64;
  // QPainterPath's elements: lineTo and cubicTo skip what goes nowhere, moveTo after a moveTo takes its place.
  let startAt = out.length;
  const moveTo = (x: number, y: number) => {
    if (out.length && out[out.length - 1][0] === 0) out.pop();
    startAt = out.length;
    out.push([0, x, y]);
  };
  const lineTo = (x: number, y: number) => {
    const [, lx, ly] = out[out.length - 1];
    if (same(x, y, lx, ly)) return;
    out.push([1, x, y]);
  };
  const cubicTo = (c1: [number, number], c2: [number, number], e: [number, number]) => {
    const [, lx, ly] = out[out.length - 1];
    if (same(lx, ly, c1[0], c1[1]) && same(c1[0], c1[1], c2[0], c2[1]) && same(c2[0], c2[1], e[0], e[1])) return;
    out.push([2, c1[0], c1[1]], [2, c2[0], c2[1]], [2, e[0], e[1]]);
  };
  const closeSubpath = () => {
    const [, fx, fy] = out[startAt];
    const last = out[out.length - 1];
    if (fx !== last[1] || fy !== last[2]) {
      if (fuzzy(fx, last[1]) && fuzzy(fy, last[2])) {
        last[1] = fx;
        last[2] = fy;
      } else out.push([1, fx, fy]);
    }
  };
  for (const contour of contours) {
    const pts = contour.map((p) => ({ x: mulFix(p.x, scale) * factor, y: -mulFix(p.y, scale) * factor, on: p.tag === 1, tag: p.tag }));
    const last = pts.length - 1;
    let i = 0;
    let start: [number, number] = [pts[0].x, pts[0].y];
    if (!pts[0].on) {
      start = pts[last].on ? [pts[last].x, pts[last].y] : [(pts[last].x + start[0]) / 2, (pts[last].y + start[1]) / 2];
      i -= 1; // the first point a control below
    }
    start = [start[0] + gx, start[1] + gy];
    moveTo(start[0], start[1]);
    const c: [number, number][] = [start, [0, 0], [0, 0], [0, 0]];
    let n = 1;
    while (i < last) {
      i += 1;
      c[n] = [gx + pts[i].x, gy + pts[i].y];
      n += 1;
      const tag = pts[i].tag;
      if (tag === 2) {
        if (n < 4) continue;
        c[3] = [(c[3][0] + c[2][0]) / 2, (c[3][1] + c[2][1]) / 2];
        i -= 1;
      } else if (tag === 0) {
        if (n < 3) continue;
        c[3] = [(c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2];
        c[2] = [(2 * c[1][0] + c[3][0]) / 3, (2 * c[1][1] + c[3][1]) / 3];
        c[1] = [(2 * c[1][0] + c[0][0]) / 3, (2 * c[1][1] + c[0][1]) / 3];
        i -= 1;
      } else if (n === 2) {
        lineTo(c[1][0], c[1][1]);
        c[0] = c[1];
        n = 1;
        continue;
      } else if (n === 3) {
        c[3] = c[2];
        c[2] = [(2 * c[1][0] + c[3][0]) / 3, (2 * c[1][1] + c[3][1]) / 3];
        c[1] = [(2 * c[1][0] + c[0][0]) / 3, (2 * c[1][1] + c[0][1]) / 3];
      }
      cubicTo(c[1], c[2], c[3]);
      c[0] = c[3];
      n = 1;
    }
    if (n === 1) closeSubpath();
    else {
      c[3] = start;
      if (n === 2) {
        c[2] = [(2 * c[1][0] + c[3][0]) / 3, (2 * c[1][1] + c[3][1]) / 3];
        c[1] = [(2 * c[1][0] + c[0][0]) / 3, (2 * c[1][1] + c[0][1]) / 3];
      }
      cubicTo(c[1], c[2], c[3]);
    }
  }
}
