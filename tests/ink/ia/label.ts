
// Strokes split as the reader splits them, each part with what it is
import { isArc } from '../../../leve/src/ink/inkLook';
import { corners, resample, shapeOf, splitAtStems, type Pt, type Shape } from '../../../leve/src/ink/inkShapes';
import type { Tag } from '../hands';
/** As inkPage.ts does (its `cut` is not exported) */
export const partsOf = (of: Shape): Shape[] => (of.straight > 0.95 ? [of] : splitAtStems(of, 1.15)).flatMap((p) => cut(p));
function cut(p: Shape): Shape[] {
  if (p.w < 1.6 || p.straight > 0.9 || p.L > 3 * Math.max(p.w, p.h) || p.rounds > 0.95) return [p];
  const at = corners(p.pts, 0.3);
  if (at.length < 3 || at.length > 5) return [p];
  const parts = at.slice(1).map((to, i) => shapeOf(p.stroke, p.pts.slice(at[i], to + 1))).filter((q) => q.L > 0.35);
  return parts.length > 1 && parts.some((q) => q.straight > 0.95 && q.w > 1.4 && q.angle < 45) && !isArc(p) ? parts : [p];
}
export interface Out { of: string; id: number; box: number[]; pts: number[][] }
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
export const pts24 = (p: Pt[]): number[][] => { const q = resample(p, 0.05); const n = 24; if (q.length <= n) return q.map((a) => [r3(a.x), r3(a.y)]); return Array.from({ length: n }, (_v, i) => { const a = q[Math.round((i * (q.length - 1)) / (n - 1))]; return [r3(a.x), r3(a.y)]; }); };
export const split = (i: number, p: Pt[]): { parts: Shape[]; one: boolean } => { const parts = partsOf(shapeOf(i, resample(p))); return { parts, one: parts.length < 2 }; };
const boxOf = (p: number[][]): number[] => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
export function label(strokes: Pt[][], tags: Tag[]): { strokes: Out[]; links: number[][] } {
  const ids = new Map<string, number>();
  const num = (s: string): number => { if (!ids.has(s)) ids.set(s, ids.size + 1); return ids.get(s)!; };
  const out: Out[] = [];
  const links: number[][] = [];
  const link = (a: number, to: string[]): void => to.forEach((t) => links.push([a, num(t)]));
  strokes.forEach((p, i) => {
    const tag = tags[i] as Tag & { ends?: string[][] };
    const { parts, one } = split(i, p);
    const push = (of: string, id: number, pts: Pt[]): void => { const q = pts24(pts); out.push({ of, id, box: boxOf(q), pts: q }); };
    if (tag.of.length === 1) { for (const q of one ? [p] : parts) push(tag.of[0], num(tag.id), one ? p : (q as Shape).pts); link(num(tag.id), tag.to); return; }
    const tall = one ? [] : parts.filter((q) => q.angle > 60 && q.straight > 0.8 && q.L > 0.9).sort((a, b) => b.L - a.L).slice(0, tag.of.length - 1).sort((a, b) => a.x0 - b.x0);
    if (tall.length !== tag.of.length - 1 || parts.length === tall.length) { (one ? [p] : parts.map((q) => q.pts)).forEach((q) => push('?', num(`?${i}`), q)); return; }
    parts.forEach((q) => {
      const k = tall.indexOf(q);
      if (k < 0) { push(tag.of[0], num(tag.id), q.pts); return; }
      const id = num(`${tag.id}|${k}`);
      push('stem', id, q.pts);
      link(id, tag.ends ? tag.ends[k] : tag.of[0].startsWith('note') ? [tag.id] : tag.to);
    });
    link(num(tag.id), tag.to);
  });
  return { strokes: out, links };
}
