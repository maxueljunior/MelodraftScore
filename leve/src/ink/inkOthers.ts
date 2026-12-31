// What the pen does not read (docs/CANETA.md, L56b): dynamics, clefs, letters, numbers, accidentals by themselves, scribbles.
// To the reader a "p" is a half note with its stem down, and a treble clef a note with a head at its foot. Here what was read
// as a note or a rest is looked at once more, as a whole and where it stands: is it more like something else? Then it is not
// written; it is asked, with what was read as the answer. No DOM and no score here.
import { cloud, type Cloud } from './inkGlyphs';
import { headLook, sharpest } from './inkLook';
import type { Printed, ReadItem, ReadNote, ReadRest } from './inkRead';
import { TREES } from './inkOthersTrees';
import { singles } from './inkSingle';
import { reversals, splitAtStems, xAt, type Pt, type Shape } from './inkShapes';

/** Drawings of the notes and of what is no note, in the ways hands write them: lines of x y pairs, of any size */
const DRAWINGS: [string, string[]][] = [
  // Notes: a head and a stem, with flags
  ['note', ['0 3.2 .5 2.8 1 3 .9 3.4 .4 3.6 0 3.3', '1 3 1 0']],
  ['note', ['.1 3.5 .9 2.9', '1 3 1 0']],
  ['note', ['.1 3.5 .8 2.9 .3 3.1 .9 3.3 .2 3.4', '1 3 1 0']],
  ['note', ['0 .4 .5 0 1 .2 .9 .6 .4 .8 0 .5', '0 .5 0 3.5']],
  ['note', ['.1 .7 .9 .1', '0 .5 0 3.5']],
  ['note', ['.1 .7 .8 .1 .3 .3 .9 .5 .2 .6', '0 .5 0 3.5']],
  ['note', ['0 .4 .5 0 1 .2 .9 .6 .4 .8 0 .5', '1 .5 1 3.5']],
  ['flag', ['0 3.2 .5 2.8 1 3 .9 3.4 .4 3.6 0 3.3', '1 3 1 0', '1 0 1.8 1.1']],
  ['flag', ['.1 3.5 .9 2.9', '1 3 1 0', '1 0 1.4 .7 1.9 1 1.7 1.8']],
  ['flag', ['0 .4 .5 0 1 .2 .9 .6 .4 .8 0 .5', '0 .5 0 3.5', '0 3.5 .9 2.5']],
  ['flag', ['.1 .7 .9 .1', '0 .5 0 3.5', '0 3.5 .7 2.9 .8 2']],
  ['flags', ['.1 3.5 .9 2.9', '1 3 1 0', '1 0 1.9 .8', '1 .8 1.9 1.6']],
  ['flags', ['.1 .7 .9 .1', '0 .5 0 3.5', '0 3.5 .9 2.7', '0 2.7 .9 1.9']],
  // Rests
  ['crotchet', ['0 0 .75 .85 .3 1.45 .95 2.2 .45 2.05 .25 2.4 .55 2.9']],
  ['crotchet', ['.8 .2 .4 0 .1 .4 .3 .9 .7 1.3 .75 1.9 .4 2.4 0 2.2']],
  ['crotchet', ['0 0 .8 .7 .1 1.5 .9 2.3 .35 2.7']],
  ['hook', ['0 .1 .25 .4 1 0 .4 2']],
  ['hook', ['0 0 .95 .05 .35 2']],
  ['hooks', ['.2 .1 .4 .4 1.2 0 .3 3', '0 1.1 .25 1.4 .95 1.05']],
  // Dynamics and small letters
  ['p', ['0 .1 0 2.1', '0 .4 .4 0 .9 .2 .9 .8 .5 1.1 0 .9']],
  ['p', ['0 .1 0 2.1 0 .5 .4 0 .9 .2 .9 .8 .5 1.1 0 .9']],
  ['p', ['-.3 .4 0 0 .1 .2 -.3 2.1', '.05 .4 .5 0 .9 .2 .8 .8 .4 1.1 0 .9']],
  ['p', ['-.3 .4 .1 0 .1 .4 -.4 2.1', '-.7 2.1 0 2.1', '.05 .4 .5 0 .9 .2 .8 .8 .4 1.1 0 .9']],
  ['p', ['0 0 0 1.4', '0 .1 .5 0 .6 .4 .4 .7 0 .7']],
  ['f', ['.9 .2 .7 0 .45 .3 .4 2', '0 .8 .8 .8']],
  ['f', ['1.3 .2 1.1 0 .8 .3 .5 1.6 .3 2.2 0 2.3 -.1 2.1', '.3 .9 1.1 .9']],
  ['f', ['0 1.2 .5 .9 .8 .3 .6 0 .4 .4 .35 1.5 .35 2.4 .6 2 .4 1.3 .9 1.2']],
  ['f', ['.9 .2 .6 0 .4 .4 .4 1.6 .3 2.2 0 2', '.1 .9 .8 .9']],
  ['m', ['0 0 0 1 0 .3 .3 0 .5 .2 .5 1 .5 .3 .8 0 1.05 .2 1.05 1']],
  ['m', ['0 1 0 0 0 .3 .3 0 .5 .2 .5 1 .5 .3 .8 0 1.05 .2 1.05 1 1.3 .9']],
  ['n', ['0 0 0 1 0 .3 .4 0 .7 .2 .7 1']],
  ['s', ['.6 .1 .3 0 0 .2 .2 .45 .6 .65 .4 1 0 .9']],
  ['z', ['0 0 .7 0 0 1 .7 1']],
  ['a', ['.7 .2 .4 0 .05 .3 .05 .8 .4 1 .7 .6 .7 0 .7 .8 .9 1']],
  ['b', ['0 0 0 2 0 1.4 .4 1 .8 1.3 .8 1.7 .4 2 0 1.8']],
  ['d', ['.7 1.2 .4 1 .05 1.3 .05 1.8 .4 2 .7 1.6 .75 0 .7 1.8 .9 2']],
  ['d', ['.7 1.3 .4 1 0 1.3 .1 1.9 .5 2 .7 1.6', '.8 0 .75 2']],
  ['e', ['0 .55 .4 .55 .7 .3 .4 0 .1 .2 0 .6 .3 1 .8 .8']],
  ['g', ['.7 .2 .4 0 .05 .3 .1 .8 .5 .9 .7 .3 .7 1.5 .4 2 0 1.8']],
  ['g', ['.7 .2 .4 0 .05 .3 .1 .8 .5 .9 .7 .3 .7 1.5 .4 2 .1 1.7 .9 .9']],
  ['q', ['.7 .2 .4 0 .05 .3 .1 .8 .5 .9 .7 .3 .7 2']],
  ['h', ['0 0 0 2 0 1.4 .4 1 .7 1.2 .7 2']],
  ['l', ['0 1.5 .5 .7 .4 0 .15 .3 .15 1.6 .3 2 .6 1.7']],
  ['r', ['0 0 0 1 0 .4 .3 .05 .6 .1']],
  ['t', ['.3 0 .3 1.4 .5 1.6 .7 1.4', '0 .5 .7 .5']],
  ['u', ['0 0 0 .7 .3 1 .6 .7 .65 0 .65 1']],
  ['v', ['0 0 .4 1 .8 0']],
  ['y', ['0 0 .1 .6 .4 .8 .7 0 .7 1.4 .3 2 0 1.7']],
  ['y', ['0 0 .4 .9', '.8 0 0 2']],
  ['k', ['0 0 0 2', '.7 .9 0 1.4 .7 2']],
  // Capital letters and chord names
  ['A', ['0 2 .7 0 1.4 2', '.3 1.3 1.1 1.3']],
  ['A', ['0 2 .7 0 1.4 2 1.1 1.3 .3 1.3']],
  ['B', ['0 0 0 2', '0 0 .7 .1 .8 .7 0 .95 .9 1.1 .9 1.8 0 2']],
  ['C', ['1.1 .3 .7 0 .1 .5 0 1.2 .5 2 1.2 1.7']],
  ['D', ['0 0 0 2', '-.1 0 .8 .2 1.1 1 .7 1.8 -.1 2']],
  ['E', ['1 0 0 0 0 2 1 2', '0 1 .8 1']],
  ['F', ['0 0 0 2', '0 0 1 0', '0 .9 .8 .9']],
  ['G', ['1.1 .3 .7 0 .1 .5 0 1.2 .5 2 1.2 1.7 1.2 1.1 .7 1.1']],
  ['M', ['0 2 .1 0 .7 1.2 1.3 0 1.4 2']],
  ['R', ['0 0 0 2', '0 0 .8 .1 .8 .8 0 1 .9 2']],
  // Numbers
  ['2', ['0 .4 .5 0 .9 .4 .5 1.1 0 1.8 1 1.8']],
  ['3', ['0 .2 .5 0 .8 .4 .3 .8 .9 1.2 .6 1.8 0 1.7']],
  ['4', ['.6 0 0 1.1 1 1.1', '.8 .5 .75 1.8']],
  ['4', ['.1 0 0 1 .9 1', '.8 0 .75 1.8']],
  ['5', ['.1 0 .05 .8 .6 .7 .9 1.2 .6 1.8 0 1.7', '.1 0 .9 0']],
  ['6', ['.7 0 .2 .6 0 1.3 .3 1.8 .8 1.5 .7 1 .1 1.2']],
  ['8', ['.8 .2 .4 0 .1 .4 .5 .8 .9 1.4 .5 1.8 .05 1.4 .5 .8 .8 .2']],
  // Clefs
  ['G clef', ['1 4.6 .7 4.1 1 3.7 1.5 4 1.6 4.8 1 5.4 .3 5.1 0 4.3 .4 3.2 1.2 2.2 1.5 1.1 1.2 0 .8 .8 .85 2 1.2 6.2 1 7 .5 7 .4 6.5']],
  ['G clef', ['.5 6.5 .5 7 1 7 1.1 6.4 .8 1.4 1.2 .1 1.5 1 1.2 2.2 .3 3.4 0 4.4 .4 5.2 1.2 5.3 1.7 4.6 1.4 3.8 .8 3.9 .7 4.6']],
  ['G clef', ['1 3 .5 3.2 .5 4 1.2 4.2 1.7 3.4 1.2 2.4 .4 2.6 0 3.6 .4 4.7 1.4 4.8 2 4', '1.6 .4 1.2 0 .9 .8 1.2 6 .8 6.6 .3 6.2']],
  ['F clef', ['.2 1 .5 1.2 .6 .8 .2 .6 .3 .2 .9 0 1.5 .5 1.4 1.6 .8 2.6 0 3.2', '2 .5 2.05 .55', '2 1.4 2.05 1.45']],
  ['F clef', ['0 .8 .3 .1 1 0 1.5 .6 1.3 1.8 .7 2.7 0 3.2', '2 .5 2.05 .55', '2 1.4 2.05 1.45']],
  ['F clef', ['0 .8 .3 .1 1 0 1.5 .6 1.3 1.8 .7 2.7 0 3.2']],
  ['C clef', ['0 0 0 4', '.6 0 .6 4', '1 .3 1.6 0 2 .8 1.6 1.7 .8 2 1.6 2.2 2 3.1 1.6 4 1 3.7']],
  ['C clef', ['0 0 0 4', '.3 .2 1.2 0 1.4 1 .6 1.9', '.6 2 1.4 2.8 1.2 4 .3 3.8']],
  ['C clef', ['0 0 0 4', '.5 0 .5 4', '1.8 0 .5 2 1.8 4']],
  // Accidentals by themselves, and what else goes by a note
  ['sharp', ['.35 0 .3 3', '.95 -.15 .9 2.85', '0 1.15 1.3 .75', '0 2.15 1.3 1.75']],
  ['natural', ['0 0 0 2.1 .8 1.85', '0 .95 .8 .7 .8 2.9']],
  ['flat', ['0 0 0 2.5 .7 2 .6 1.5 0 1.7']],
  ['trill', ['.3 0 .3 1.4 .6 1.5', '0 .5 .7 .5', '.9 1.5 .9 .7 1.4 .6']],
  ['fermata', ['0 1 .3 .2 1 0 1.7 .2 2 1', '1 .8 1.05 .85']],
  ['hairpin', ['3 0 0 .5 3 1']],
  ['hairpin', ['0 0 3 .5 0 1']],
  ['scribble', ['0 0 1 .2 0 .5 1 .7 0 1 1 1.2 0 1.5']],
  ['scribble', ['0 1 .3 0 .6 1 .9 0 1.2 1 1.5 0 1.8 1']],
];

const lineOf = (text: string): Pt[] => {
  const n = text.split(' ').map(Number);
  return Array.from({ length: n.length / 2 }, (_v, i) => ({ x: n[2 * i], y: n[2 * i + 1] }));
};
let known: { of: string; cloud: Cloud }[] | null = null;
/** The kinds of drawing a stroke is compared with, one distance for each */
export const KINDS = [...new Set(DRAWINGS.map(([of]) => of))];
const FAR = 0.2;
/** How far each point of one cloud is from the nearest of the other, both ways, and what is left when each may be used once */
function apart(a: Pt[], b: Pt[], most: number): number {
  let best = most;
  for (const [p, q] of [[a, b], [b, a]]) {
    for (const start of [0, 16]) {
      const free = new Array<boolean>(q.length).fill(true);
      let sum = 0;
      for (let k = 0; k < p.length && sum < best * p.length; k += 1) {
        const i = (start + k) % p.length;
        let [min, at] = [Infinity, 0];
        for (let j = 0; j < q.length; j += 1) {
          if (!free[j]) continue;
          const d = (p[i].x - q[j].x) ** 2 + (p[i].y - q[j].y) ** 2;
          if (d < min) [min, at] = [d, j];
        }
        free[at] = false;
        sum += Math.sqrt(min);
      }
      best = Math.min(best, sum / p.length);
    }
  }
  return best;
}
/** How far these strokes are from each kind of drawing: 0 the same, 1 nothing alike */
export function likeness(strokes: Pt[][]): number[] {
  known ??= DRAWINGS.map(([of, lines]) => ({ of, cloud: cloud(lines.map(lineOf)) }));
  const drawn = cloud(strokes);
  const out = new Map(KINDS.map((k) => [k, FAR]));
  for (const t of known) {
    const wide = Math.abs(Math.log(Math.max(0.12, drawn.shape) / Math.max(0.12, t.cloud.shape)));
    if (wide > 1.1) continue;
    out.set(t.of, apart(drawn.points, t.cloud.points, out.get(t.of)!));
  }
  return KINDS.map((k) => out.get(k)! / FAR);
}

/** What is told of something read as a note or a rest, to say whether it is one. `beside`: the other strokes near */
export const LOOKS = ['rest', 'base', 'heads', 'added', 'beam', 'w', 'h', 'out', 'lines', 'strokes', 'ink', 'stem', 'stems', 'past', 'headW', 'headH', 'headLook', 'open', 'own', 'best', 'turns', 'back', 'sharp', 'mid', 'column', 'gap', 'left', 'side', 'signs', 'dots', ...KINDS] as const;
export function looks(item: ReadNote | ReadRest, group: ReadNote[], shapes: Shape[], beside: Shape[], printed: Printed[], ledgers: number): number[] {
  const [x0, x1, y0, y1] = [Math.min(...shapes.map((s) => s.x0)), Math.max(...shapes.map((s) => s.x1)), Math.min(...shapes.map((s) => s.y0)), Math.max(...shapes.map((s) => s.y1))];
  const [w, h] = [x1 - x0, y1 - y0];
  const ink = shapes.reduce((t, s) => t + s.L, 0);
  const pieces = shapes.flatMap((s) => (s.straight > 0.95 ? [s] : splitAtStems(s, Math.max(0.6, 0.3 * h))));
  const steep = pieces.filter((p) => p.angle > 58 && p.straight > 0.82 && p.L > 0.3 * h).sort((a, b) => b.L - a.L);
  const [stem] = steep;
  const note = item.type === 'note' ? item : null;
  const ys = note ? group.flatMap((n) => n.heads.map((o) => o.y)) : [];
  const out = ys.length ? Math.max(...ys.map((y) => Math.max(-y, y - 4, 0))) : Math.max(0, Math.abs((y0 + y1) / 2 - 1.9) - 0.5);
  // The head: what is left of the ink once the stem is out, near the height that was read
  const heads = note ? pieces.filter((p) => p !== stem && ys.some((y) => y > p.y0 - 0.3 && y < p.y1 + 0.3)) : [];
  const head = heads.sort((a, b) => b.L - a.L)[0];
  const look = head ? headLook(head) : null;
  // How far the stem goes on at the side of the head where there is nothing
  const up = note?.up ?? false;
  const past = stem && ys.length ? (up ? stem.y1 - Math.max(...ys) : Math.min(...ys) - stem.y0) : 0;
  const all = singles(shapes, { before: false, after: false });
  const mine = all.find((s) => s.kind === item.type && 'base' in s && s.base === item.base);
  const by = printed.filter((p) => p.x > x0 - 0.7 && p.x < x1 + 0.7);
  const level = (p: Printed): number => Math.min(...[...p.heads, p.stem?.tip ?? p.heads[0]].map((y) => Math.max(0, y0 - y, y - y1)));
  const side = stem && head ? (up ? head.cx - xAt(stem, head.cy) : xAt(stem, head.cy) - head.cx) : 0;
  const cap = (v: number, most: number): number => Math.max(-most, Math.min(most, Number.isFinite(v) ? v : most));
  return [
    note ? 0 : 1, Math.log2(item.base), ys.length, note?.printed !== undefined ? 1 : 0, note?.beam !== undefined ? group.length : 0,
    cap(w, 9), cap(h, 9), cap(out, 6), ledgers, shapes.length, cap(ink / Math.max(0.3, w + h), 6),
    stem ? cap(stem.L / Math.max(0.3, h), 1.2) : 0, steep.length, cap(past, 3), head ? cap(head.w, 3) : 0, head ? cap(head.h / Math.max(0.3, h), 1) : 0, look ? cap(look.cost, 2) : 2, look ? look.open : -1,
    cap(mine?.cost ?? 2, 2), cap(all[0]?.cost ?? 2, 2),
    cap(shapes.reduce((t, s) => t + s.turns, 0), 4), Math.max(...shapes.map((s) => reversals(s, 0.3 * Math.max(s.w, s.h)))), Math.max(...shapes.map(sharpest)), cap((y0 + y1) / 2 - 2, 7),
    by.length ? 1 : 0, by.length ? cap(Math.min(...by.map(level)), 6) : -1,
    cap(Math.min(9, ...beside.map((o) => Math.hypot(Math.max(0, o.x0 - x1, x0 - o.x1), Math.max(0, o.y0 - y1, y0 - o.y1)))), 3), cap(side, 1.5),
    group.reduce((t, n) => t + n.heads.filter((o) => o.sign).length, 0), item.dots,
    ...likeness(shapes.map((s) => s.pts)),
  ];
}

export interface Unit { items: (ReadNote | ReadRest)[]; shapes: Shape[]; looks: number[] }
/** What was read, one thing at a time (the notes under a beam are one), with what is told of it */
export function unitsOf(items: ReadItem[], shapes: Shape[], printed: Printed[]): Unit[] {
  const out: Unit[] = [];
  const seen = new Set<number>();
  for (const item of items) {
    if (item.type === 'tie' || item.type === 'slur' || (item.type === 'note' && item.printed !== undefined && item.heads.every((h) => h.sign))) continue;
    let group = item.type === 'note' ? [item] : [];
    if (item.type === 'note' && item.beam !== undefined) {
      if (seen.has(item.beam)) continue;
      seen.add(item.beam);
      group = items.filter((o): o is ReadNote => o.type === 'note' && o.beam === item.beam);
    }
    const ids = new Set((group.length ? group : [item]).flatMap((o) => o.strokes));
    const mine = shapes.filter((s) => ids.has(s.stroke));
    // (a rest among the notes of a beam is of their music)
    if (!mine.length || (item.type === 'rest' && items.some((a) => a.type === 'note' && a.beam !== undefined && a.x < item.x && items.some((b) => b.type === 'note' && b.beam === a.beam && b.x > item.x)))) continue;
    out.push({ items: group.length ? group : [item], shapes: mine, looks: looks(item, group, mine, shapes.filter((s) => !mine.includes(s)), printed, ids.size - new Set(mine.map((s) => s.stroke)).size) });
  }
  return out;
}

type Tree = number | { look: number; most: number; no: Tree; yes: Tree };
/** Small trees, each adding to how much it is no note, out of how people write both (docs/CANETA.md, L56b); a rest has its own */
const trees: { note?: Tree[]; rest?: Tree[] } = {};
function treeOf(text: string): Tree {
  const parts = text.split(' ');
  const next = (): Tree => {
    const [look, most] = parts.shift()!.split(':').map(Number);
    return most === undefined ? look / 100 : { look, most, no: next(), yes: next() };
  };
  return next();
}
/** From here on it is asked, and from there when it is right beside something asked. Rests are all over the music, and a crotchet
    rest is the likest to a scribble: they are asked less */
const asked = (item: ReadNote | ReadRest): number => (item.type === 'note' ? 1.5 : item.base === 4 ? 2.5 : 2);
const beside = (item: ReadNote | ReadRest): number => (item.type === 'note' ? 0 : 1);

/** How much what was read is something else: under 0 a note, over 0 not */
export function strangeness(told: number[]): number {
  const of = told[0] ? 'rest' : 'note';
  return (trees[of] ??= TREES[of].trees.map(treeOf)).reduce<number>((sum, tree) => {
    let at = tree;
    while (typeof at !== 'number') at = told[at.look] <= at.most ? at.no : at.yes;
    return sum + at;
  }, TREES[of].start);
}
/** An accidental in its place, a dot, or a beam with all of its notes are hardly there by chance */
const music = (items: Unit['items']): number =>
  (items.length > 1 ? 1 : 0) + (items.some((i) => i.type === 'note' && i.heads.some((h) => h.sign)) ? 1.5 : 0) + (items.some((i) => i.dots) ? 0.5 : 0);
const gap = (a: Shape[], b: Shape[]): number => {
  let least = Infinity;
  for (const p of a) for (const q of b) least = Math.min(least, Math.hypot(Math.max(0, p.x0 - q.x1, q.x0 - p.x1), Math.max(0, p.y0 - q.y1, q.y0 - p.y1)));
  return least;
};
/** What was read as notes and is likelier something else, put together when it is one beside the other: a word, a clef */
export function othersIn(items: ReadItem[], shapes: Shape[], printed: Printed[]): Unit[][] {
  const units = unitsOf(items, shapes, printed).map((u) => ({ u, by: strangeness(u.looks) - music(u.items) }));
  const odd = units.filter(({ u, by }) => by > asked(u.items[0]));
  for (const o of odd) for (const n of units) if (!odd.includes(n) && n.by > beside(n.u.items[0]) && gap(o.u.shapes, n.u.shapes) < 0.8) odd.push(n);
  const out: Unit[][] = [];
  for (const { u } of odd) {
    const by = out.filter((g) => g.some((o) => gap(o.shapes, u.shapes) < 0.8));
    by.forEach((g) => out.splice(out.indexOf(g), 1));
    out.push([...by.flat(), u]);
  }
  return out;
}
