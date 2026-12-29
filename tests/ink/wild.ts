// Every symbol the pen knows, drawn in the ways people draw it and badly (docs/CANETA.md): any size, wider or taller than it
// should be, leaning, the strokes in any order and either way, stopping short or going past, trembling.
//   node tests/ink/run.mjs wild [drawings of each] [only: names, separated by commas] [--why] [--from=9000: drawings the reader was not adjusted with]
// It tells how many are read as meant, what the others are read as, and what would be written if the person stopped half
// way for longer than the wait ("early"). By code too: NOT real handwriting.
import { readInk, type Printed, type ReadItem, type ReadNote } from '../../leve/src/ink/inkRead';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { between, rng } from './hands';

type R = () => number;
interface Drawing {
  /** The strokes, around (0, 0) */
  strokes: Pt[][];
  /** Which strokes must keep their places (a head at its stem): moved less one from the other */
  tight?: number;
}
interface Case {
  name: string;
  draw: (r: R) => Drawing;
  /** Where it goes: before a written note, by itself, after a written note, between two */
  at: 'before' | 'alone' | 'after' | 'rest' | 'arc';
  want: string;
  /** What it may be read as half way, and be corrected by the rest */
  half?: RegExp;
}

const line = (x0: number, y0: number, x1: number, y1: number, bend = 0): Pt[] => {
  const n = Math.max(7, Math.round(Math.hypot(x1 - x0, y1 - y0) * 9));
  const [nx, ny] = [-(y1 - y0), x1 - x0];
  return Array.from({ length: n + 1 }, (_v, i) => ({ x: x0 + ((x1 - x0) * i) / n + nx * bend * Math.sin((Math.PI * i) / n), y: y0 + ((y1 - y0) * i) / n + ny * bend * Math.sin((Math.PI * i) / n) }));
};
const way = (...p: [number, number][]): Pt[] => p.slice(1).flatMap((b, i) => line(p[i][0], p[i][1], b[0], b[1]).slice(i ? 1 : 0));
const oval = (x: number, y: number, w: number, h: number, from = -1.2, turn = 6.3): Pt[] => Array.from({ length: 34 }, (_v, i) => ({ x: x + w * Math.cos(from + (turn * i) / 33), y: y + h * Math.sin(from + (turn * i) / 33) }));
const blob = (x: number, y: number, w = 0.5, h = 0.38): Pt[] => Array.from({ length: 60 }, (_v, i) => ({ x: x + w * (1 - i / 75) * Math.cos(i * 0.36), y: y + h * (1 - i / 75) * Math.sin(i * 0.36) }));
const one = <T>(r: R, list: T[]): T => list[Math.floor(r() * list.length)];

const filled = (r: R, x: number, y: number): Pt[] => one(r, [() => line(x - 0.5, y + between(r, 0.1, 0.35), x + 0.5, y - between(r, 0.1, 0.35)), () => blob(x, y), () => blob(x, y, between(r, 0.35, 0.6), between(r, 0.3, 0.45))])();
const hollow = (r: R, x: number, y: number): Pt[] => oval(x, y, between(r, 0.45, 0.75), between(r, 0.35, 0.55), between(r, -3, 3), between(r, 5.5, 6.8) * (r() < 0.5 ? 1 : -1));
/** A note: its heads, its stem at either side and to either way, its flags */
const note = (r: R, flags: number, open: boolean, heads = [0]): Drawing => {
  const up = r() < 0.5;
  const side = r() < 0.75 ? (up ? 1 : -1) : up ? -1 : 1;
  const x = side * between(r, 0.4, 0.62);
  const ends = up ? [Math.max(...heads), Math.min(...heads) - between(r, 2.6, 4)] : [Math.min(...heads), Math.max(...heads) + between(r, 2.6, 4)];
  const [from, tip] = [ends[0] + (up ? -1 : 1) * between(r, -0.15, 0.4), ends[1] - (up ? 1 : -1) * flags * 0.25];
  const lean = between(r, -0.25, 0.25);
  const strokes = [...heads.map((y) => (open ? hollow : filled)(r, 0, y)), line(x, from, x + lean, tip, between(r, -0.03, 0.03))];
  const kind = r();
  for (let i = 0; i < flags; i += 1) {
    const y = tip + (up ? 1 : -1) * i * between(r, 0.6, 0.8);
    const fx = x + lean * (1 - (i * 0.7) / 3);
    const long = between(r, 0.7, 1.2);
    strokes.push(kind < 0.75 ? line(fx + between(r, -0.08, 0.1), y, fx + long, y + (up ? 1 : -1) * between(r, 0.5, 1.1), between(r, -0.15, 0.15)) : line(fx - 0.1, y, fx + long, y + (up ? 1 : -1) * between(r, 0.05, 0.3)));
  }
  return { strokes, tight: 0.35 };
};
const beamed = (r: R, bases: number[], open = false): Drawing => {
  const up = r() < 0.5;
  const step = between(r, 1.7, 3);
  const slope = between(r, -0.12, 0.12);
  const side = r() < 0.75 ? (up ? 1 : -1) : up ? -1 : 1;
  const tip = up ? -3.4 : 3.4;
  const sx = (i: number): number => i * step + side * 0.5;
  const ty = (x: number): number => tip + x * slope;
  const strokes: Pt[][] = [];
  bases.forEach((_b, i) => {
    const y = between(r, -0.8, 0.8);
    strokes.push((open ? hollow : filled)(r, i * step, y), line(sx(i), y + (up ? -1 : 1) * between(r, 0, 0.3), sx(i) + between(r, -0.1, 0.1), ty(sx(i)) + between(r, -0.15, 0.15)));
  });
  const last = bases.length - 1;
  strokes.push(line(sx(0) - between(r, -0.1, 0.25), ty(sx(0)), sx(last) + between(r, -0.1, 0.25), ty(sx(last))));
  if (bases.every((b) => b === 16)) strokes.push(line(sx(0) - 0.05, ty(sx(0)) + (up ? 0.7 : -0.7), sx(last) + 0.05, ty(sx(last)) + (up ? 0.7 : -0.7)));
  return { strokes, tight: 0.3 };
};
const flat = (r: R): Drawing => {
  const w = between(r, 0.6, 1);
  const belly: Pt[] = [...line(-0.35, -0.35, -0.35 + w * 0.6, -0.65).slice(0, -1), ...line(-0.35 + w * 0.6, -0.65, -0.35 + w, -0.2), ...line(-0.35 + w, -0.2, -0.35, 0.65).slice(1)];
  const up = belly.slice().reverse();
  return one(r, [
    () => ({ strokes: [[...line(-0.35, -1.9, -0.35, 0.65), ...up]] }),
    () => ({ strokes: [[...line(-0.35, -1.9, -0.35, 0.65), ...line(-0.35, 0.6, -0.3, -0.35), ...belly.slice(3)]] }),
    () => ({ strokes: [line(-0.35, -1.9, -0.35, 0.65), belly], tight: 0.4 }),
    () => ({ strokes: [line(-0.35, -1.9, -0.35, 0.6), oval(0.1, 0.15, 0.48, 0.5, 3.1, 6)], tight: 0.4 }),
  ])();
};
const natural = (r: R): Drawing =>
  one(r, [
    () => ({ strokes: [way([-0.4, -1.4], [-0.4, 0.65], [0.4, 0.4]), way([-0.4, -0.45], [0.4, -0.65], [0.4, 1.4])] }),
    () => ({ strokes: [line(-0.4, -1.4, -0.4, 0.7), line(0.4, -0.7, 0.4, 1.4), line(-0.4, -0.45, 0.4, -0.65), line(-0.4, 0.65, 0.4, 0.4)] }),
    () => ({ strokes: [line(-0.4, -1.4, -0.4, 0.7), way([-0.4, -0.45], [0.4, -0.65], [0.4, 1.4]), line(-0.4, 0.65, 0.4, 0.4)] }),
    () => ({ strokes: [way([-0.4, -1.4], [-0.4, 0.65], [0.4, 0.4]), line(-0.4, -0.45, 0.4, -0.65), line(0.4, -0.65, 0.4, 1.4)] }),
  ])();
const sharp = (r: R): Drawing => {
  const g = between(r, 0.2, 0.5);
  const o = between(r, 0.15, 0.55);
  const t = between(r, 0, 0.3);
  return { strokes: [line(-g, -1.35, -g, 1.45), line(g, -1.45, g, 1.35), line(-g - o, -0.45 + t / 2, g + o, -0.45 - t / 2), line(-g - o, 0.45 + t / 2, g + o, 0.45 - t / 2)] };
};
const cross = (r: R): Drawing => {
  const d = between(r, 0.4, 0.75);
  return { strokes: [line(-d, -d, d, d), line(d, -d, -d, d)] };
};
const quarterRest = (r: R): Drawing =>
  one(r, [
    () => ({ strokes: [way([-0.3, -1.4], [0.35, -0.6], [-0.25, 0], [0.4, 0.8])] }),
    () => ({ strokes: [[...way([-0.3, -1.4], [0.35, -0.6], [-0.25, 0], [0.4, 0.8]), ...line(0.4, 0.8, -0.2, 0.8, 0.2).slice(1), ...line(-0.2, 0.8, 0.15, 1.4, 0.2).slice(1)]] }),
    () => ({ strokes: [way([-0.35, -1.3], [0.35, -0.5], [-0.35, 0.3], [0.3, 1.2])] }),
    () => ({ strokes: [[...line(-0.2, -1.3, 0.3, -0.5, -0.1), ...line(0.3, -0.5, -0.25, 0.1, -0.1), ...line(-0.25, 0.1, 0.35, 0.7, -0.1), ...oval(0.1, 1, 0.3, 0.35, -0.9, -3.6)]] }),
  ])();
const hooked = (r: R, hooks: number): Drawing => {
  const high = 0.9 + 0.8 * hooks;
  const top = -high / 2;
  const lean = between(r, 0.25, 0.7);
  const xAt = (y: number): number => 0.4 - (lean * (y - top)) / high;
  const hook = (i: number, k: number): Pt[] => {
    const y = top + i * 0.8;
    return k < 0.4 ? line(xAt(y) - between(r, 0.6, 0.85), y - between(r, -0.05, 0.15), xAt(y), y, between(r, 0, 0.25)) : k < 0.7 ? line(xAt(y) - 0.65, y - 0.1, xAt(y), y) : [...blob(xAt(y) - 0.6, y - 0.05, 0.18, 0.16), ...line(xAt(y) - 0.5, y + 0.05, xAt(y), y, 0.15)];
  };
  const kind = r();
  const stem = line(xAt(top), top, xAt(-top), -top);
  if (r() < 0.6) return { strokes: [[...hook(0, kind), ...stem.slice(1)], ...Array.from({ length: hooks - 1 }, (_v, i) => hook(i + 1, kind))], tight: 0.3 };
  return { strokes: [stem, ...Array.from({ length: hooks }, (_v, i) => hook(i, kind))], tight: 0.3 };
};
const box = (r: R, y: number): Drawing => {
  const [w, h] = [between(r, 0.5, 0.85), between(r, 0.2, 0.32)];
  const rows = Array.from({ length: 7 }, (_v, i): [number, number] => [i % 2 ? w : -w, y - h + (i * h) / 3]);
  return one(r, [() => ({ strokes: [way([-w, y - h], [w, y - h], [w, y + h], [-w, y + h], [-w, y - h])] }), () => ({ strokes: [way([-w, y - h], [w, y - h], [w, y + h], [-w, y + h], [-w, y - h], ...rows)] }), () => ({ strokes: [way(...rows)] })])();
};
const arc = (r: R, wide: number, over: number): Pt[] => {
  const high = over * between(r, 0.12, 0.35) * Math.min(wide, 6) - 0.1;
  const k = between(r, 0.6, 1.4);
  const [a, b] = [between(r, -0.4, 0.4), between(r, -0.4, 0.4)];
  return Array.from({ length: 34 }, (_v, i) => ({ x: (wide * i) / 33, y: a + ((b - a) * i) / 33 + high * Math.sin(Math.PI * (i / 33) ** k) }));
};

const CASES: Case[] = [
  { name: 'sustenido', draw: sharp, at: 'before', want: 'sharp' },
  { name: 'bemol', draw: flat, at: 'before', want: 'flat' },
  { name: 'bequadro', draw: natural, at: 'before', want: 'natural' },
  { name: 'dobrado sustenido', draw: cross, at: 'before', want: 'sharp2' },
  { name: 'dobrado bemol', draw: (r) => { const [a, b] = [flat(r), flat(r)]; const d = between(r, 0.9, 1.3); return { strokes: [...a.strokes, ...b.strokes.map((s) => s.map((p) => ({ ...p, x: p.x + d })))], tight: 0.4 }; }, at: 'before', want: 'flat2', half: /^flat$/ },
  { name: 'ponto', draw: (r) => ({ strokes: [one(r, [() => line(0, 0, 0.05, 0.05), () => blob(0, 0, 0.14, 0.14), () => line(-0.1, 0, 0.12, 0.08)])()] }), at: 'after', want: 'dot' },
  { name: 'semibreve', draw: (r) => ({ strokes: [oval(0, 0, between(r, 0.6, 0.95), between(r, 0.4, 0.55), between(r, -3, 3), between(r, 5.6, 6.8))] }), at: 'alone', want: 'n1' },
  { name: 'mínima', draw: (r) => note(r, 0, true), at: 'alone', want: 'n2', half: /^n1$/ },
  { name: 'semínima', draw: (r) => note(r, 0, false), at: 'alone', want: 'n4' },
  { name: 'colcheia', draw: (r) => note(r, 1, false), at: 'alone', want: 'n8', half: /^n4$/ },
  { name: 'colcheia sem pintar', draw: (r) => note(r, 1, true), at: 'alone', want: 'n8', half: /^n[12]$/ },
  { name: 'semicolcheia', draw: (r) => note(r, 2, false), at: 'alone', want: 'n16', half: /^n[48]$/ },
  { name: 'fusa', draw: (r) => note(r, 3, false), at: 'alone', want: 'n32', half: /^n(4|8|16)$/ },
  { name: 'acorde de semínimas', draw: (r) => note(r, 0, false, one(r, [[0, 1], [0, 1.5], [0, 1, 2]])), at: 'alone', want: 'n4', half: /^n4$/ },
  { name: 'acorde de mínimas', draw: (r) => note(r, 0, true, one(r, [[0, 1], [0, 1.5], [0, 1, 2]])), at: 'alone', want: 'n2', half: /^n[12]$/ },
  { name: 'duas colcheias com barra', draw: (r) => beamed(r, [8, 8]), at: 'alone', want: 'n8 n8', half: /^n4( n4)?$/ },
  { name: 'três colcheias com barra', draw: (r) => beamed(r, [8, 8, 8]), at: 'alone', want: 'n8 n8 n8', half: /^(n4 ?)+$/ },
  { name: 'colcheias sem pintar', draw: (r) => beamed(r, [8, 8], true), at: 'alone', want: 'n8 n8', half: /^(n[12] ?)+$/ },
  { name: 'quatro semicolcheias', draw: (r) => beamed(r, [16, 16, 16, 16]), at: 'alone', want: 'n16 n16 n16 n16', half: /^(n[48] ?)+$/ },
  { name: 'pausa de semibreve', draw: (r) => box(r, 1.26 - 1.75), at: 'rest', want: 'r1' },
  { name: 'pausa de mínima', draw: (r) => box(r, 1.74 - 1.75), at: 'rest', want: 'r2' },
  { name: 'pausa de semínima', draw: quarterRest, at: 'rest', want: 'r4' },
  { name: 'pausa de colcheia', draw: (r) => hooked(r, 1), at: 'rest', want: 'r8' },
  { name: 'pausa de semicolcheia', draw: (r) => hooked(r, 2), at: 'rest', want: 'r16', half: /^r8$/ },
  { name: 'pausa de fusa', draw: (r) => hooked(r, 3), at: 'rest', want: 'r32', half: /^r(8|16)$/ },
  { name: 'ligadura de prolongamento', draw: (r) => ({ strokes: [arc(r, 0, r() < 0.5 ? -1 : 1)] }), at: 'arc', want: 'tie' },
  { name: 'ligadura de expressão', draw: (r) => ({ strokes: [arc(r, 0, r() < 0.5 ? -1 : 1)] }), at: 'arc', want: 'slur' },
];

/** The drawing, badly: another size, leaning, its strokes apart, in another order, the other way round */
function spoil(r: R, d: Drawing, kind: Case): Pt[][] {
  const small = kind.name === 'ponto' || kind.name.startsWith('pausa de semib') || kind.name === 'pausa de mínima';
  const big = kind.want.startsWith('n') ? [0.8, 1.35] : kind.at === 'arc' ? [1, 1] : small ? [0.85, 1.25] : [0.7, 1.5];
  const [sx, sy] = [between(r, big[0], big[1]), between(r, big[0], big[1])];
  const lean = kind.at === 'arc' || small ? 0 : between(r, -0.18, 0.18);
  const turn = kind.at === 'arc' || small ? 0 : between(r, -0.12, 0.12);
  const apart = 0.18 * (d.tight ?? 0.7);
  const tremble = between(r, 0, small ? 0.02 : 0.05);
  const out = d.strokes.map((s) => {
    const [dx, dy, a, b] = [between(r, -apart, apart), between(r, -apart, apart), between(r, 0, 6), between(r, 0.5, 1.2)];
    const moved = s.map((p, i) => {
      const [x, y] = [p.x * sx + p.y * lean, p.y * sy];
      return { x: x * Math.cos(turn) - y * Math.sin(turn) + dx + tremble * Math.sin(a + i * b), y: x * Math.sin(turn) + y * Math.cos(turn) + dy + tremble * Math.cos(a + i * b) };
    });
    // (a stroke of more than one part is drawn from its start)
    return s.length < 30 && r() < 0.3 && !kind.want.startsWith('r') ? moved.reverse() : moved;
  });
  // The order people have: most as they come, some otherwise
  if (r() < 0.35 && kind.name !== 'dobrado bemol') for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const said = (items: ReadItem[]): string =>
  items
    .map((i) => {
      if (i.type === 'tie' || i.type === 'slur') return i.type;
      if (i.type === 'rest') return `r${i.base}${'.'.repeat(i.dots)}`;
      if (i.printed !== undefined) return [...i.heads.map((h) => h.sign ?? 'head'), ...(i.dots ? ['dot'] : []), ...(i.heads.length || i.dots ? [] : [`=n${i.base}`])].join('+');
      return `n${i.base}${'.'.repeat(i.dots)}${i.heads.map((h) => h.sign ?? '').join('')}`;
    })
    .join(' ');

const [many, only] = [Number(process.argv[2]) || 300, process.argv.slice(3).find((a) => !a.startsWith('--'))];
const show = process.argv.includes('--why');
const from = Number(process.argv.find((a) => a.startsWith('--from='))?.slice(7) ?? 0);
const printed = (id: number, x: number, y: number, base: Printed['base'] = 4): Printed => ({ id, x, heads: [y], up: false, stem: { x: x - 0.55, tip: y + 3.5 }, base, dots: 0 });
let [good, all] = [0, 0];
for (const c of CASES) {
  if (only && !only.split(',').some((o) => c.name.includes(o))) continue;
  let [right, wrong, asked, early] = [0, 0, 0, 0];
  const as = new Map<string, number>();
  const soon = new Map<string, number>();
  for (let n = 1; n <= many; n += 1) {
    const r = rng((from + n) * 9973 + c.name.length * 131 + c.name.charCodeAt(1));
    for (let i = 0; i < 4; i += 1) r();
    let strokes = spoil(r, c.draw(r), c);
    const pts = strokes.flat();
    const [x0, x1] = [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))];
    let on: Printed[] = [];
    let [x, y] = [6, between(r, 0, 4)];
    const line_ = Math.round(between(r, 0, 8)) / 2;
    if (c.at === 'before') {
      on = [printed(1, 2, 2), printed(2, 9, line_), printed(3, 12.5, 1)];
      [x, y] = [9 - 0.55 - between(r, 0.15, 1.6) - x1, line_ + between(r, -0.75, 0.75)];
    } else if (c.at === 'after') {
      on = [printed(1, 2, line_), printed(2, 8, 1)];
      [x, y] = [2 + between(r, 0.8, 1.8), line_ + between(r, -0.55, 0.55)];
    } else if (c.at === 'rest') y = 1.75 + (c.want === 'r1' || c.want === 'r2' ? between(r, -0.08, 0.08) : between(r, -0.5, 0.5));
    else if (c.at === 'arc') {
      const far = c.want === 'tie' ? 1 : 1 + Math.floor(r() * 3);
      const gap = between(r, 2, 4);
      const other = c.want === 'tie' ? line_ : far > 1 ? Math.round(between(r, 0, 8)) / 2 : line_ + one(r, [-1.5, -1, -0.5, 0.5, 1, 1.5]);
      on = Array.from({ length: far + 2 }, (_v, i) => printed(i + 1, 2 + i * gap, i === 0 ? line_ : i === far ? other : 2));
      const over = r() < 0.5 ? -1 : 1;
      const wide = far * gap + between(r, -0.8, 0.8);
      const [a, b] = [line_ + over * between(r, 0.2, 1.3), other + over * between(r, 0.2, 1.3)];
      strokes = [arc(r, wide, over).map((p) => ({ x: p.x + 2 + between(r, -0.02, 0.02), y: p.y + a + ((b - a) * p.x) / wide }))];
      const shift = between(r, -0.4, 0.4);
      strokes = strokes.map((s) => s.map((p) => ({ ...p, x: p.x + shift })));
      if (r() < 0.3) strokes[0].reverse();
      [x, y] = [0, 0];
    } else x = 6 - x0;
    const ink = strokes.map((points, id) => ({ id, points: points.map((p) => ({ x: p.x + x, y: p.y + y })) }));
    const out = readInk(ink, on, true);
    const got = said(out.items);
    const heads = c.name.startsWith('acorde') ? strokes.length - 1 : 0;
    const fine = got === c.want && !out.doubts.length && !out.waiting.length && (!heads || (out.items[0] as ReadNote).heads.length === heads) && (c.at !== 'before' || (out.items[0] as ReadNote).printed === 2);
    const cut = !!out.doubts.length || !!out.waiting.length || !got;
    if (fine) right += 1;
    else if (cut) asked += 1;
    else wrong += 1;
    if (!fine) {
      const key = `${got || '-'}${out.doubts.length ? ` ?${out.doubts.map((d) => said(d.choices).replace(/ /g, '/') || d.why).join(';')}` : ''}${out.waits.length ? ` ...${out.waits.map((w) => w.sign ?? w.why).join(',')}` : ''}`;
      as.set(key, (as.get(key) ?? 0) + 1);
    }
    for (let k = 1; k < ink.length; k += 1) {
      const part = said(readInk(ink.slice(0, k), on).items);
      if (part && !c.half?.test(part)) {
        early += 1;
        soon.set(part, (soon.get(part) ?? 0) + 1);
        break;
      }
    }
  }
  good += right;
  all += many;
  const pc = (v: number): string => `${((100 * v) / many).toFixed(1).padStart(5)}%`;
  console.log(`${c.name.padEnd(28)} right ${pc(right)}  asked ${pc(asked)}  wrong ${pc(wrong)}  early ${pc(early)}`);
  if (show) {
    const top = (m: Map<string, number>): string => [...m].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${v}× ${k}`).join(' | ');
    if (as.size) console.log(`      as: ${top(as)}`);
    if (soon.size) console.log(`      early: ${top(soon)}`);
  }
}
console.log(`\nAll: ${((100 * good) / all).toFixed(1)}% read as meant, of ${all}`);
