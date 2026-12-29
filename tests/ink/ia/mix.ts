// Today's reader and the AI on the same strokes: when they agree it is written; when they do not, only what is likely right
import { snap } from '../../../leve/src/ink/inkRead';
export interface Opts { how: string; truth: any[]; arcs: any[]; w?: any; t: number; ta: number; rows?: any[]; open?: Set<number> }
const say = (t: string, base: number, dots: number, heads: [number, string][]): string => `${t}${base}.${dots}${heads.sort((a, b) => a[0] - b[0]).map((h) => h.join('')).join()}`;
export const sayA = (e: any): string => say(e.type, e.base, e.dots, e.type === 'note' ? e.heads.map((y: number, k: number) => [y, e.acc[k] ?? '']) : []);
export const sayR = (i: any): string => say(i.type, i.base, i.dots, i.type === 'note' ? i.heads.map((h: any) => [snap(h.y), h.sign ?? '']) : []);
const sayT = (t: any): string => say(t.type, t.base, t.dots, t.type === 'note' ? t.heads.map((y: number, k: number) => [y, t.acc[k] ?? '']) : []);
const free = (s: string): string => s.replace(/(?<=\.\d)-?\d+(\.5)?/g, 'y');
const lg = (p: number): number => Math.log(Math.max(1e-3, p) / Math.max(1e-3, 1.001 - p));
/** What tells how likely an item of the AI is to be right */
export function told(e: any, was: any): number[] {
  const s = [...e.sure].sort((a: number, b: number) => a - b);
  const mine = new Set(e.strokes);
  const over = was.items.filter((i: any) => i.type !== 'tie' && i.type !== 'slur' && i.strokes.some((q: number) => mine.has(q)));
  const agree = over.length === 1 && sayR(over[0]) === sayA(e) ? 1 : 0;
  const doubt = !agree && was.doubts.some((d: any) => d.choices.some((c: any) => c.type !== 'tie' && c.type !== 'slur' && sayR(c) === sayA(e)) && d.strokes.some((q: number) => mine.has(q))) ? 1 : 0;
  return [1, lg(s[0]) / 7, lg(s[1] ?? s[0]) / 7, s.reduce((t: number, v: number) => t + Math.log(Math.max(1e-3, v)), 0) / 3, agree, doubt, !agree && over.length ? 1 : 0, e.type === 'rest' ? 1 : 0, agree * lg(s[0]) / 7];
}
const isItem = (i: any): boolean => i.type === 'note' || i.type === 'rest';
/** The same for what today's reader read and the AI did not read the same */
export function toldWas(i: any, was: any, a: any): number[] {
  const mine = new Set(i.strokes);
  const over = a.items.filter((e: any) => e.strokes.some((q: number) => mine.has(q)));
  const s = over.length ? Math.min(...over.map((e: any) => Math.min(...e.sure))) : 0.03;
  const e = over[0];
  const one = over.length === 1 && e.type === i.type;
  return [1, lg(s) / 7, over.length === 1 ? 1 : 0, over.length ? 0 : 1, one && e.base === i.base ? 1 : 0, i.type === 'rest' ? 1 : 0, one && i.type === 'note' && e.heads.length === i.heads.length ? 1 : 0];
}

export function toldArc(e: any, a: any, was: any): number[] {
  const s = Math.min(...e.sure);
  const ends = (f: any, t: any): boolean => f && t && [[f, a.items[e.from]], [t, a.items[e.to]]].every(([r, q]: any) => r.strokes.some((k: number) => q.strokes.includes(k)));
  const same = e.from >= 0 && was.items.some((i: any) => (i.type === 'tie' || i.type === 'slur') && ends(was.items[i.from.item], was.items[i.to.item])) ? 1 : 0;
  const other = !same && was.items.some((i: any) => (i.type === 'tie' || i.type === 'slur') && i.strokes.some((k: number) => e.strokes.includes(k))) ? 1 : 0;
  return [1, lg(s) / 7, e.sure.reduce((t: number, v: number) => t + Math.log(Math.max(1e-3, v)), 0) / 3, same, other];
}
const logit = (f: number[], w: number[]): number => 1 / (1 + Math.exp(-f.reduce((t, v, i) => t + v * w[i], 0)));
export function mix(was: any, a: any, o: Opts): any {
  const items: any[] = [];
  const at = new Map<number, number>();
  if (o.rows) {
    const judged = (i: any): boolean => !o.open?.size || !i.strokes.some((q: number) => o.open!.has(q));
    const pairs = o.truth.flatMap((t, k) => a.items.map((i: any) => ({ k, i, d: Math.abs(i.x - t.x) }))).filter((p) => p.d < 0.95).sort((p, q) => p.d - q.d);
    const got = new Map<any, number>(); const taken = new Set<number>();
    for (const p of pairs) if (!got.has(p.i) && !taken.has(p.k)) { got.set(p.i, p.k); taken.add(p.k); }
    const near = o.truth.flatMap((t, k) => was.items.filter(isItem).map((i: any) => ({ k, i, d: Math.abs(i.x - t.x) }))).filter((p) => p.d < 0.95).sort((p, q) => p.d - q.d);
    const gotW = new Map<any, number>(); const takenW = new Set<number>();
    for (const p of near) if (!gotW.has(p.i) && !takenW.has(p.k)) { gotW.set(p.i, p.k); takenW.add(p.k); }
    for (const i of was.items.filter(isItem).filter(judged)) { if (a.items.some((e: any) => sayA(e) === sayR(i) && e.strokes.some((q: number) => i.strokes.includes(q)))) continue; const t = gotW.has(i) ? o.truth[gotW.get(i)!] : null; const f = (s: string): string => (t?.free ? free(s) : s); o.rows.push({ k: 'was', f: toldWas(i, was, a), y: t && f(sayT(t)) === f(sayR(i)) ? 1 : 0 }); }
    for (const e of a.items.filter(judged)) { const t = got.has(e) ? o.truth[got.get(e)!] : null; const f = (s: string): string => (t?.free ? free(s) : s); o.rows.push({ k: 'item', f: told(e, was), y: t && f(sayT(t)) === f(sayA(e)) ? 1 : 0 }); }
    for (const e of a.arcs) if (e.from >= 0) o.rows.push({ k: 'arc', f: toldArc(e, a, was), y: o.arcs.some((q) => got.get(a.items[e.from]) === q.from && got.get(a.items[e.to]) === q.to) ? 1 : 0 });
  }
  // Where today's reader is the likelier one
  const kept: any[] = [];
  const sureA = a.items.map((e: any) => (o.w ? logit(told(e, was), o.w.item) : 1));
  if (o.w) for (const i of was.items.filter(isItem)) {
    const over = a.items.map((e: any, k: number) => [e, k]).filter(([e]: any) => e.strokes.some((q: number) => i.strokes.includes(q)));
    if (over.some(([e]: any) => sayA(e) === sayR(i))) continue;
    const p = logit(toldWas(i, was, a), o.w.was);
    if (p < o.t || over.some(([, k]: any) => sureA[k] >= p)) continue;
    over.forEach(([, k]: any) => { sureA[k] = -1; });
    kept.push(i);
  }
  a.items.forEach((e: any, i: number) => {
    if (sureA[i] < o.t) return;
    at.set(i, items.length);
    items.push(e.type === 'rest' ? { type: 'rest', x: e.x, base: e.base, dots: e.dots, strokes: e.strokes } : { type: 'note', x: e.x, base: e.base, dots: e.dots, heads: e.heads.map((y: number, k: number) => ({ y, sign: e.acc[k] ?? undefined })), strokes: e.strokes });
  });
  items.push(...kept);
  a.arcs.forEach((e: any) => { if (at.has(e.from) && at.has(e.to) && (!o.w || logit(toldArc(e, a, was), o.w.arc) >= o.ta)) items.push({ type: 'slur', from: { item: at.get(e.from) }, to: { item: at.get(e.to) }, strokes: e.strokes }); });
  return { items, doubts: [], waiting: [], waits: [] };
}
