// The reader of what the pen drew (docs/CANETA.md): from strokes to notes, rests, accidentals, dots and ties. Rules of
// geometry written for this, with no model and no DOM. Everything is in spaces of the staff: y 0 is its top line and 4 the
// bottom one, x any origin.
//
// How it reads: strokes that touch or nearly do make a cluster. In a cluster, some strokes may be a sign (inkGlyphs.ts), and
// the others are heads, stems, beams and flags; each way of sharing them out has a cost, and the cheapest one is the reading.
// The next cheapest says how sure it is: when they are close, the strokes are not turned into anything, and the choices are
// given to the person instead. Dots, accidentals and ties then go to the notes near them.
import { glyphDistances, type Glyph } from './inkGlyphs';
import { bow, gapOf, headLook, humps, isArc, isDot, isStem, sharpest, spans, squared, type HeadLook } from './inkLook';
import { othersIn, unitsOf, type Unit } from './inkOthers';
import { readPage, type PageItem, type PagePart } from './inkPage';
import { singles, type Around, type Single } from './inkSingle';
import { tidy, type Ledgered } from './inkTidy';
import { corners, near, reversals, shape, shapeOf, splitAtStems, xAt, yAt, type Pt, type Shape } from './inkShapes';

export type { Pt } from './inkShapes';
export type Sign = 'sharp' | 'flat' | 'natural' | 'sharp2' | 'flat2';
export type Base = 1 | 2 | 4 | 8 | 16 | 32;

export interface InkStroke {
  id: number;
  points: Pt[];
}

/** A chord already printed near the ink, which the ink may change */
export interface Printed {
  id: number;
  x: number;
  heads: number[];
  up: boolean;
  /** Where its stem is and ends; null without one */
  stem: { x: number; tip: number } | null;
  base: Base;
  dots: number;
}

export interface ReadHead {
  y: number;
  sign?: Sign;
}
export interface ReadNote {
  type: 'note';
  x: number;
  heads: ReadHead[];
  base: Base;
  dots: number;
  up: boolean;
  /** The notes with the same number are under one beam */
  beam?: number;
  strokes: number[];
  /** A chord already printed that the ink changes: `heads` are then the heads added to it, or the ones given a sign */
  printed?: number;
}
export interface ReadRest {
  type: 'rest';
  x: number;
  base: Base;
  dots: number;
  strokes: number[];
}
/** An arc from a note to another, each one read now (its place in `items`) or printed before: a tie, between two notes in a
 *  row of the same height, or a slur */
interface ReadArc {
  from: { item?: number; printed?: number };
  to: { item?: number; printed?: number };
  y: number;
  strokes: number[];
}
export type ReadTie = (ReadArc & { type: 'tie' }) | (ReadArc & { type: 'slur' });
export type ReadItem = ReadNote | ReadRest | ReadTie;

/** What of the ink was not understood, for the person to be told exactly: a head with no stem, a stem with no head, a beam or
 *  a flag with no notes, an accidental, a dot or an arc with no note near, a stroke that is like nothing it knows, or what is
 *  likelier a letter, a clef or a scribble than the note it was read as */
export type Miss = 'head' | 'stem' | 'beam' | 'sign' | 'dot' | 'arc' | 'stroke' | 'other';

/** Strokes it is not sure of: what they may be, the likeliest first (none: it has no idea) */
export interface Doubt {
  strokes: number[];
  /** The ones of them that are the matter: what is shown to the person, and what is rubbed out */
  odd: number[];
  /** Null: two readings nearly as good */
  why: Miss | null;
  x: number;
  y: number;
  choices: (ReadNote | ReadRest)[];
  /** The notes under the same beam, read well: written with the choice */
  mates: ReadNote[];
}
/** Something not finished: it waits for more ink */
export interface Waiting {
  strokes: number[];
  why: Miss;
  sign?: Sign;
}
export interface Reading {
  items: ReadItem[];
  doubts: Doubt[];
  /** Strokes of something not finished: heads with no stem yet, a stem with no head, an accidental before its note */
  waiting: number[];
  /** The same, by what each of them lacks */
  waits: Waiting[];
}

/** What a stroke not explained costs, and one of something not finished */
const UNREAD = 3;
const WAIT = 0.9;
/** Below this difference between the two best readings, it asks */
const SURE = 0.42;
/** A stem at the side of the head where the rule does not put it: many people do. (A dash at that side is as much the hook
 *  of a rest, or a flag.) */
const otherSide = (s: Shape): number => (s.straight < 0.6 ? 0.15 : 0.35 + under(s.rises ? s.angle : 0, 20, 25));
/** A stem that stops before its head: nobody draws them to the millimetre */
const LOOSE = 0.65;

const over = (v: number, max: number, per = 1): number => Math.max(0, v - max) / per;
const under = (v: number, min: number, per = 1): number => Math.max(0, min - v) / per;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

interface Stem {
  s: Shape | null;
  printed: Printed | null;
  x: (y: number) => number;
  top: number;
  bottom: number;
  up: boolean;
  /** How much better its direction is than the other */
  margin: number;
  heads: { s: Shape; look: HeadLook }[];
  beams: Shape[];
  /** Short beams of this stem alone, and flags, with what each costs */
  extra: { s: Shape; cost: number }[];
  group: number;
}

interface NoteParse {
  cost: number;
  stems: Stem[];
  /** Hollow heads with no stem */
  wholes: { s: Shape; look: HeadLook }[];
  /** Heads that go to a printed chord */
  added: { s: Shape; to: Printed }[];
  waiting: Shape[];
  dots: Shape[];
  arcs: Shape[];
  ledgers: Shape[];
  unread: Shape[];
}


/** Heads, stems, beams and flags out of these shapes. */
function parseNotes(parts: Shape[], printed: Printed[]): NoteParse {
  const out: NoteParse = { cost: 0, stems: [], wholes: [], added: [], waiting: [], dots: [], arcs: [], ledgers: [], unread: [] };
  const left = new Set<Shape>();
  const stems: Stem[] = [];
  // (a steep flag is no stem: it hangs from the end of a longer one, to its right)
  const uprights = parts.filter(isStem);
  const onPrinted = (s: Shape): boolean =>
    s.L < 2.3 && s.angle < 74 && printed.some((p) => {
      if (!p.stem) return false;
      const { x, tip } = p.stem;
      const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
      const [root, free] = Math.abs(a.x - x) < Math.abs(b.x - x) ? [a, b] : [b, a];
      return Math.abs(root.x - x) < 0.6 && free.x - x > 0.35 && (p.up ? free.y > root.y && root.y > tip - 0.8 && root.y < tip + 2.4 : free.y < root.y && root.y < tip + 0.8 && root.y > tip - 2.4);
    });
  const hangs = (s: Shape): boolean =>
    onPrinted(s) || uprights.some((o) => {
      if (o === s || s.L > 0.8 * o.L) return false;
      return s.pts[0] && [s.pts[0], s.pts[s.pts.length - 1]].some((p, i, ends) => {
        const free = ends[1 - i];
        return p.y > o.y0 - 0.5 && p.y < o.y1 + 0.5 && Math.abs(p.x - xAt(o, p.y)) < 0.4 && free.x - xAt(o, free.y) > 0.38;
      });
    });
  for (const s of parts) {
    if (isDot(s)) out.dots.push(s);
    else if (isStem(s) && !hangs(s)) {
      stems.push({ s, printed: null, x: (y) => xAt(s, y), top: s.y0, bottom: s.y1, up: true, margin: 9, heads: [], beams: [], extra: [], group: -1 });
      out.cost += over(bow(s), 0.12, 0.2) + over(s.L, 7, 1);
    } else left.add(s);
  }
  for (const p of printed) {
    if (!p.stem) continue;
    const far = p.up ? Math.max(...p.heads) : Math.min(...p.heads);
    const { x, tip } = p.stem;
    stems.push({ s: null, printed: p, x: () => x, top: Math.min(far, tip), bottom: Math.max(far, tip), up: p.up, margin: 9, heads: [], beams: [], extra: [], group: -1 });
  }

  // Beams: lines over two stems or more, at the same end of them
  const votes = new Map<Stem, { top: number; bottom: number }>(stems.map((s) => [s, { top: 0, bottom: 0 }]));
  const beams: { s: Shape; of: Stem[] }[] = [];
  for (const s of [...left].sort((a, b) => b.w - a.w)) {
    if (s.straight < 0.88 || s.angle > 44 || s.w < 1.15 || bow(s) > 0.13) continue;
    const of = stems.filter((stem) => {
      const y = yAt(s, stem.x((stem.top + stem.bottom) / 2));
      const x = stem.x(y);
      return x > s.x0 - 0.7 && x < s.x1 + 0.7 && y > stem.top - 0.85 && y < stem.bottom + 0.85;
    });
    if (of.length < 2 || !of.some((stem) => stem.s)) {
      // (over printed stems only: at their free ends)
      if (of.length < 2 || !of.every((stem) => Math.abs(yAt(s, stem.x(0)) - (stem.up ? stem.top : stem.bottom)) < 1.4)) continue;
    }
    const ends = of.map((stem) => {
      const y = yAt(s, stem.x((stem.top + stem.bottom) / 2));
      return y - stem.top < stem.bottom - y ? 'top' : 'bottom';
    });
    const top = ends.filter((e) => e === 'top').length;
    // (a slanted dash between two stems close together is a head)
    if (s.w < 1.5 && s.angle > 20) continue;
    const end = top * 2 >= of.length ? 'top' : 'bottom';
    of.forEach((stem) => (votes.get(stem)![end] += 1));
    beams.push({ s, of });
    left.delete(s);
  }
  // The stems under one beam go the same way
  const group = new Map<Stem, number>();
  beams.forEach(({ of }, i) => {
    const known = [...new Set(of.map((s) => group.get(s)).filter((g): g is number => g !== undefined))];
    const g = known[0] ?? i;
    for (const [s, was] of group) if (known.includes(was)) group.set(s, g);
    of.forEach((s) => group.set(s, g));
  });

  // Which end of each stem has the head
  const looks = new Map<Shape, HeadLook | null>([...left].map((s) => [s, headLook(s)]));
  const atEnd = (stem: Stem, s: Shape, look: HeadLook, up: boolean): number => {
    const end = up ? stem.bottom : stem.top;
    const inward = up ? end - s.cy : s.cy - end;
    const x = stem.x(s.cy);
    const gap = Math.max(0, s.x0 - x, x - s.x1);
    // The head is at the left of a stem that goes up, at the right of one that goes down
    const side = up ? s.cx - x : x - s.cx;
    const wrong = side > 0.3 ? otherSide(s) : 0;
    return look.cost + over(gap, LOOSE, 0.4) + 0.2 * gap + (inward < 0 ? over(-inward, 0.6, 1.6) : over(inward, 0.6, 0.8)) + wrong;
  };
  const flagLook = (stem: Stem, s: Shape, up: boolean): number | null => {
    const tip = up ? stem.top : stem.bottom;
    const len = stem.bottom - stem.top;
    const ends = [s.pts[0], s.pts[s.pts.length - 1]];
    const [root, free] = Math.abs(ends[0].x - stem.x(ends[0].y)) <= Math.abs(ends[1].x - stem.x(ends[1].y)) ? ends : [ends[1], ends[0]];
    const x = stem.x(root.y);
    const inward = up ? root.y - tip : tip - root.y;
    if (Math.abs(root.x - x) > 0.75 || inward < -0.8 || inward > Math.min(3.2, len * 0.8) || s.L > 4.2 || s.L < 0.45) return null;
    const look = headLook(s);
    if (look && s.straight < 0.6 && s.gap < 0.4 && s.rounds > 0.9) return null;
    const right = s.x1 - x;
    const back = up ? free.y - root.y : root.y - free.y;
    return over(Math.abs(root.x - x), 0.3, 0.4) + under(right, 0.45, 0.3) + over(x - s.x0, 0.45, 0.5) + over(inward, len * 0.68, 0.8) + under(back, 0.05, 0.5);
  };
  const waysOf = (stem: Stem): [number, number] =>
    [true, false].map((up) => {
      let head = Infinity;
      for (const s of left) {
        const look = looks.get(s);
        if (look) head = Math.min(head, atEnd(stem, s, look, up));
      }
      const v = votes.get(stem)!;
      let cost = Math.min(head, 2.2) + 2.6 * Math.min(1, up ? v.bottom : v.top);
      // What is at the other end has to be flags
      for (const s of left) {
        const look = looks.get(s);
        const tip = up ? stem.top : stem.bottom;
        // (rings and scribbles are heads for sure, also a little away)
        const round = !!look && look.cost < 0.6 && s.straight < 0.6;
        if (Math.abs(s.cy - tip) > 1.1 || Math.max(0, s.x0 - stem.x(s.cy), stem.x(s.cy) - s.x1) > (round ? 0.8 : 0.5)) continue;
        const flag = flagLook(stem, s, up);
        cost += Math.min(1.8, flag ?? 1.8, look ? 9 : 1.8);
      }
      return cost;
    }) as [number, number];
  const ways = new Map(stems.filter((s) => s.s).map((s) => [s, waysOf(s)]));
  const decide = (of: Stem[]): void => {
    const fixed = of.find((s) => s.printed);
    const sum = of.reduce((a, s) => [a[0] + (ways.get(s)?.[0] ?? 0), a[1] + (ways.get(s)?.[1] ?? 0)], [0, 0]);
    const up = fixed ? fixed.up : sum[0] <= sum[1];
    for (const s of of) {
      if (!s.printed) s.up = up;
      s.margin = fixed ? 9 : Math.abs(sum[0] - sum[1]);
    }
  };
  for (const g of new Set(group.values())) decide(stems.filter((s) => group.get(s) === g));
  for (const s of stems) if (!group.has(s) && s.s) decide([s]);
  for (const s of stems) s.group = group.get(s) ?? -1;
  for (const { s, of } of beams) for (const stem of of) stem.beams.push(s);

  // Each shape left goes where it costs least: a head of a stem, a flag or a short beam, a ledger line, a tie, or alone
  // A flag and the head of a chord may be the same dash at the same side of a stem: the ones at the stem's ends say how
  // this hand draws each, and the ones between are what they look like
  const alike = (s: Shape, o: Shape): number => Math.abs(s.L - o.L) / 0.6 + Math.abs((s.rises ? s.angle : -s.angle) - (o.rises ? o.angle : -o.angle)) / 25 + Math.abs(s.straight - o.straight) * 2;
  const atEnds = new Map<Stem, { head: Shape | null; flag: Shape | null }>();
  for (const stem of stems) {
    if (stem.group >= 0) continue;
    const [end, tip] = stem.up ? [stem.bottom, stem.top] : [stem.top, stem.bottom];
    let [head, flag]: (Shape | null)[] = [null, null];
    let [h, f] = [1, 1];
    for (const s of left) {
      const x = stem.x(s.cy);
      if (Math.max(0, s.x0 - x, x - s.x1) > 0.7) continue;
      const root = Math.min(...[s.pts[0], s.pts[s.pts.length - 1]].map((p) => Math.abs(p.y - tip) + Math.abs(p.x - x)));
      if (looks.get(s) && Math.abs(s.cy - end) < h) [head, h] = [s, Math.abs(s.cy - end)];
      if (root < f && flagLook(stem, s, stem.up) !== null) [flag, f] = [s, root];
    }
    if (head !== flag) atEnds.set(stem, { head, flag });
  }
  /** What is added to calling s a flag (positive) or a head (negative) of this stem */
  const leaning = (stem: Stem, s: Shape): number => {
    const known = atEnds.get(stem);
    if (!known?.head || !known.flag || s === known.head) return 0;
    if (s === known.flag) return -0.8;
    // Flags follow one another closely; a chord's heads are a third apart at least
    const tip = stem.up ? stem.top : stem.bottom;
    const next = [...left].some((o) => o !== s && Math.abs(o.cy - tip) < Math.abs(s.cy - tip) && Math.abs(o.cy - s.cy) < 0.95 && Math.abs(o.cx - s.cx) < 0.5 && flagLook(stem, o, stem.up) !== null);
    return Math.max(-1.2, Math.min(1.2, alike(s, known.flag) - alike(s, known.head) - (next ? 0.7 : 0)));
  };
  type Way = { cost: number; put: () => void; of?: Stem; as?: 'head' | 'flag' };
  const pairs: { s: Shape; best: Way; choices: Way[] }[] = [];
  for (const s of left) {
    const look = looks.get(s) ?? null;
    const choices: Way[] = [];
    for (const stem of stems) {
      const len = stem.bottom - stem.top;
      if (look) {
        const end = stem.up ? stem.bottom : stem.top;
        const inward = stem.up ? end - s.cy : s.cy - end;
        // (a chord's other heads are along the stem, not near its free end)
        if (inward > -2.2 && inward < Math.max(1.2, len - 1.6)) {
          const x = stem.x(s.cy);
          const gap = Math.max(0, s.x0 - x, x - s.x1);
          const side = stem.up ? s.cx - x : x - s.cx;
          if (gap < 1.2) {
            const wrong = side > 0.3 ? otherSide(s) : 0;
            const cost = look.cost + over(gap, LOOSE, 0.4) + 0.2 * gap + (inward < 0 ? over(-inward, 0.6, 1.6) : 0) + wrong + Math.max(0, -leaning(stem, s));
            choices.push({
              cost: stem.printed ? cost + 0.15 : cost,
              of: stem,
              as: 'head',
              put: () => (stem.printed ? out.added.push({ s, to: stem.printed }) : stem.heads.push({ s, look })),
            });
          }
        }
      }
      const flag = flagLook(stem, s, stem.up);
      if (stem.group >= 0) {
        // In a beam, a short line at the free end, to either side
        const tip = stem.up ? stem.top : stem.bottom;
        const x = stem.x(s.cy);
        const inward = stem.up ? yAt(s, x) - tip : tip - yAt(s, x);
        if (s.straight > 0.85 && s.angle < 48 && s.w > 0.4 && s.w < 2 && inward > -0.7 && inward < Math.min(3, len * 0.7) && s.x0 < x + 0.7 && s.x1 > x - 0.7) {
          const cost = 0.1 + over(s.angle, 25, 25) + over(inward, len * 0.55, 0.5);
          choices.push({ cost, put: () => stem.extra.push({ s, cost }) });
        }
      } else if (flag !== null) choices.push({ cost: flag + 0.1 + Math.max(0, leaning(stem, s)), of: stem, as: 'flag', put: () => stem.extra.push({ s, cost: flag }) });
    }
    if (look) {
      for (const p of printed) {
        // A head in the column of a chord goes into it
        if (Math.abs(s.cx - p.x) < 0.75 && p.heads.every((y) => Math.abs(y - s.cy) > 0.3)) {
          choices.push({ cost: look.cost + 0.1 + over(Math.abs(s.cx - p.x), 0.4, 0.4), put: () => out.added.push({ s, to: p }) });
        }
      }
      // (a hollow head at the end of a stem is that stem's, not a whole note)
      const stemmed = stems.some((stem) => {
        const gap = Math.max(0, s.x0 - stem.x(s.cy), stem.x(s.cy) - s.x1);
        return !!stem.s && ((Math.min(Math.abs(s.cy - stem.top), Math.abs(s.cy - stem.bottom)) < 1 && gap < 1) || (s.cy > stem.top && s.cy < stem.bottom && gap < 0.3));
      });
      if (look.open > 0.5) choices.push({ cost: look.cost + (stemmed ? 1.6 : 0.35), put: () => out.wholes.push({ s, look }) });
      else choices.push({ cost: look.cost + WAIT, put: () => out.waiting.push(s) });
    }
    const off = s.cy < 0 ? -s.cy : s.cy - 4;
    if (s.angle < 13 && s.straight > 0.93 && s.w > 0.75 && s.w < 2.8 && off > 0.7 && Math.abs(s.cy - Math.round(s.cy)) < 0.32) {
      choices.push({ cost: 0.45, put: () => out.ledgers.push(s) });
    }
    const curve = bow(s);
    if (s.w > 1.1 && s.angle < 58 && curve > 0.055 && curve < 1.5 && s.rounds < 0.85 && s.h < 6 && humps(s) === 1) {
      choices.push({ cost: 0.5 + under(curve, 0.12, 0.1) + over(s.h, 2.6, 6) + over(s.angle, 45, 40), put: () => out.arcs.push(s) });
    }
    // A beam before its stems
    if (s.straight > 0.88 && s.angle < 40 && s.w > 1.6) choices.push({ cost: WAIT + 0.6, put: () => out.waiting.push(s) });
    choices.push({ cost: UNREAD, put: () => out.unread.push(s) });
    const best = choices.reduce((a, b) => (b.cost < a.cost ? b : a));
    // Head or flag of the same stem, nearly the same: the note is not sure
    if (best.as) {
      const other = choices.find((c) => c.of === best.of && c.as && c.as !== best.as);
      if (other) best.of!.margin = Math.min(best.of!.margin, other.cost - best.cost + 0.1);
    }
    pairs.push({ s, best, choices });
  }
  // Each stem has a head: between two stems, a head as near to one as to the other is of the one that has none
  const headsOf = (stem: Stem): typeof pairs => pairs.filter((p) => p.best.of === stem && p.best.as === 'head');
  const feed = (stem: Stem, seen: Set<Stem>): boolean => {
    seen.add(stem);
    const near_ = pairs
      .map((p) => ({ p, way: p.choices.find((c) => c.of === stem && c.as === 'head') }))
      .filter((o): o is { p: (typeof pairs)[0]; way: Way } => !!o.way && o.way !== o.p.best && o.way.cost - o.p.best.cost < 1.3)
      .sort((a, b) => a.way.cost - a.p.best.cost - b.way.cost + b.p.best.cost);
    for (const { p, way } of near_) {
      const owner = p.best.as === 'head' ? p.best.of! : null;
      if (p.best.as === 'flag' && p.best.cost < 0.5) continue;
      if (owner && (seen.has(owner) || (headsOf(owner).length < 2 && !feed(owner, seen)))) continue;
      p.best = way;
      return true;
    }
    return false;
  };
  for (const stem of stems) if (stem.s && !headsOf(stem).length) feed(stem, new Set());
  for (const { best: { cost, put } } of pairs) {
    put();
    out.cost += cost;
  }
  for (const stem of stems) {
    if (stem.printed) {
      if (stem.beams.length || stem.extra.length) out.stems.push(stem);
      continue;
    }
    if (!stem.heads.length) {
      // (a stem on a printed whole note makes it a half note)
      const whole = printed.find((p) => !p.stem && p.base === 1 && Math.abs(stem.x(p.heads[0]) - p.x) < 1.3 && p.heads.some((y) => Math.abs(y - stem.top) < 1 || Math.abs(y - stem.bottom) < 1));
      if (whole) {
        stem.printed = whole;
        stem.margin = 9;
        out.stems.push(stem);
        out.cost += 0.2;
      } else {
        out.waiting.push(stem.s!, ...stem.extra.map((e) => e.s));
        out.cost += 2;
      }
      continue;
    }
    // (stems of a note read as one: the shorter the line, the less it is a stem)
    out.cost += under(stem.bottom - stem.top, 2, 1);
    out.stems.push(stem);
  }
  // Two notes are never this close: two uprights side by side are of a sharp or of a natural
  const own = out.stems.filter((stem) => stem.s).sort((a, b) => a.s!.cx - b.s!.cx);
  own.forEach((stem, i) => {
    const next = own[i + 1];
    if (next && Math.min(stem.bottom, next.bottom) - Math.max(stem.top, next.top) > 0.8) out.cost += 2.5 * clamp((1.35 - (next.s!.cx - stem.s!.cx)) / 0.35);
  });
  // A beam whose stems have no heads yet waits with them
  for (const { s, of } of beams) if (of.every((stem) => !stem.printed && !stem.heads.length)) out.waiting.push(s);
  return out;
}

interface Hypothesis {
  strokes: Set<number>;
  glyph: Glyph | 'sharp2';
  cost: number;
  second: { glyph: Glyph; cost: number } | null;
  shapes: Shape[];
}

const SIZES: Record<Glyph, [number, number, number, number]> = {
  // The heights and widths that a hand gives them
  sharp: [1.9, 4.2, 0.8, 2.4],
  natural: [1.9, 4.2, 0.4, 1.5],
  flat: [1.7, 3.8, 0.45, 1.5],
  rest1: [0.25, 0.85, 0.8, 2.2],
  rest2: [0.25, 0.85, 0.8, 2.2],
  rest4: [1.9, 4.2, 0.5, 1.9],
  rest8: [1.3, 3.2, 0.5, 2.0],
  rest16: [2.2, 4.4, 0.7, 2.3],
  rest32: [3, 5.2, 0.8, 2.6],
};

function boxOf(shapes: Shape[]) {
  const x0 = Math.min(...shapes.map((s) => s.x0));
  const x1 = Math.max(...shapes.map((s) => s.x1));
  const y0 = Math.min(...shapes.map((s) => s.y0));
  const y1 = Math.max(...shapes.map((s) => s.y1));
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/** What sign these strokes may be together, and the next one */
function signOf(shapes: Shape[], heads: Pt[] | null = null): { glyph: Glyph; cost: number }[] {
  const box = boxOf(shapes);
  const out: { glyph: Glyph; cost: number }[] = [];
  const size = (glyph: Glyph): number => {
    const [h0, h1, w0, w1] = SIZES[glyph];
    return under(box.h, h0, 0.4) + over(box.h, h1, 0.5) + under(box.w, w0, 0.25) + over(box.w, w1, 0.3);
  };
  if (box.h < 1.1) {
    // The two rests that are a box: under the second line, or over the third
    if (shapes.length > 1 || box.w < 0.75 || shapes[0].straight > 0.8) return out;
    // (with four corners it may be as tall as it comes)
    const flat = squared(shapes[0]) ? under(box.w / box.h, 1.15, 0.3) : under(box.w / Math.max(box.h, 0.1), 1.85, 0.3);
    // (drawn once round, with no corners: a whole note)
    const oval = shapes[0].rounds < 1.35 && shapes[0].gap < 0.3 && shapes[0].fill < 0.85 && !squared(shapes[0]) ? 0.9 * clamp((box.h - 0.6) / 0.2) : 0;
    for (const [glyph, y] of [['rest1', 1.26], ['rest2', 1.74]] as const) {
      out.push({ glyph, cost: 0.15 + size(glyph) + flat + oval + over(Math.abs(box.cy - y), 0.1, 0.22) + (Math.abs(box.cy - 1.5) > 0.03 && (box.cy < 1.5) !== (y < 1.5) ? 0.35 : 0) });
    }
    return out.sort((a, b) => a.cost - b.cost);
  }
  if (box.h > 5.4 || box.w > 3 || box.h < 1.2) return out;
  const upright = shapes.flatMap((s) => splitAtStems(s, 1.4)).filter((s) => s.angle > 66 && s.straight > 0.88 && s.L > 1.2);
  for (const [glyph, d] of glyphDistances(shapes.map((s) => s.pts))) {
    let cost = over(d, 0.055, 0.035) + size(glyph);
    if (glyph === 'sharp') cost += upright.length === 2 ? 0 : 1.2;
    if (glyph === 'natural') cost += upright.length === 2 ? 0 : 1.2;
    if (glyph === 'sharp') cost += [0, 0.9, 0.7, 0.5, 0][shapes.length];
    if (glyph === 'natural' && shapes.length === 1) cost += 0.8;
    if (glyph === 'natural' && upright.length === 2) {
      // The left line starts higher, and the right one ends lower
      const [a, b] = upright[0].cx < upright[1].cx ? upright : [upright[1], upright[0]];
      cost += under(b.y0 - a.y0, 0.45, 0.3) + under(b.y1 - a.y1, 0.35, 0.3);
    }
    if (glyph === 'sharp' && upright.length === 2) {
      const [a, b] = upright[0].cx < upright[1].cx ? upright : [upright[1], upright[0]];
      cost += over(Math.abs(b.y0 - a.y0), 0.55, 0.4) + under(a.cx - box.x0, 0.12, 0.2) + under(box.x1 - b.cx, 0.12, 0.2);
    }
    if (glyph.startsWith('rest')) {
      // The rests are in the middle of the staff
      cost += over(Math.abs(box.cy - 2), 0.8, 0.5);
      if (shapes.length > (glyph === 'rest4' ? 1 : glyph === 'rest8' ? 2 : 4)) cost += 0.8;
      // A rest of two or three hooks is drawn with as many strokes, or one more
      if (glyph === 'rest16' && shapes.length === 1) cost += 0.7;
      if (glyph === 'rest32' && shapes.length < 3) cost += 0.9;
      if (glyph === 'rest8' && shapes.length > 1) cost += 0.25;
    }
    if (glyph === 'flat') {
      if (shapes.length > 2) cost += 1;
      // A "b" is also a hollow head with its stem at the left. A flat has a note at its right, at its height; its round
      // part is not a ring drawn on its own; and in one stroke it starts at the top, where a head's stroke ends
      const ring = shapes.some((s) => s.gap < 0.16 && s.fill > 0.5 && s.straight < 0.3 && s.turns > 0.8 && s.h < 1.7);
      const [only] = shapes;
      if (ring) cost += 0.9;
      else if (shapes.length === 1) cost += only.pts[0].y < only.pts[only.pts.length - 1].y - 0.8 ? 0 : 0.7;
      if (heads) {
        const y = box.y1 - 0.55 * Math.min(1.2, box.h / 2.5);
        const aimed = heads.some((p) => p.x - box.cx > 0.45 && p.x - box.x1 < 2.6 && Math.abs(p.y - y) < 0.95);
        cost += aimed ? (ring ? 0 : -0.45) : 0.6;
      }
    }
    // Rings and rows of heads are of notes, not of a rest
    if (glyph.startsWith('rest') && shapes.some((s) => s.gap < 0.16 && s.fill > 0.5 && s.turns > 0.8 && s.w > 0.75 && s.rounds < 1.5)) cost += 1.2;
    if (glyph === 'rest4' && shapes.length > 2) cost += 2;
    // (a line up that trembles is a stem, or the first one of an accidental)
    if (glyph === 'rest4' && box.w < 0.62 && shapes.some((s) => s.straight > 0.86 && s.angle > 60 && s.L > 1.2 && swell(s) < 0.15)) cost += 2;
    if (cost < 3) out.push({ glyph, cost });
  }
  return out.sort((a, b) => a.cost - b.cost);
}

interface Lattice {
  sign: 'sharp' | 'natural';
  shapes: Shape[];
  box: { x0: number; y0: number; x1: number; y1: number };
  y: number;
  /** All of its lines are there */
  whole: boolean;
}
/** Sharps (and naturals), by what they are and not by their proportions: two lines up crossed by two lines across, of any
 *  size, slant and order; and the ones half drawn, which are not notes: a line crossed in its middle is no stem with its head. */
function lattices(shapes: Shape[], printed: Printed[]): Lattice[] {
  type Line = { s: Shape; from: Shape };
  const ups: Line[] = [];
  const acrosses: Line[] = [];
  for (const from of shapes) {
    if (from.L > 26 || from.h > 7.5 || from.w > 6.5) continue;
    const at = from.straight > 0.93 ? [0, from.pts.length - 1] : corners(from.pts, 0.22);
    if (at.length > 9) continue;
    for (let i = 0; i + 1 < at.length; i += 1) {
      const s = at.length === 2 ? from : shapeOf(from.stroke, from.pts.slice(at[i], at[i + 1] + 1));
      if (s.straight < 0.8) continue;
      if (s.angle > 57 && s.L > 1) ups.push({ s, from });
      if (s.angle < 52 && s.L > 0.5 && s.L < 6) acrosses.push({ s, from });
    }
  }
  /** Where a line across meets a line up: its height, how much of it is at each side, and how much of the line up is over and under it */
  const meet = (u: Shape, a: Shape): { y: number; left: number; right: number; above: number; below: number } => {
    let x = xAt(u, a.cy);
    const y = yAt(a, x);
    x = xAt(u, y);
    return { y, left: x - a.x0, right: a.x1 - x, above: y - u.y0, below: u.y1 - y };
  };
  const others = (mine: Set<Shape>, x: number, y: number, far: number): boolean =>
    shapes.some((o) => !mine.has(o) && !isStem(o) && !isDot(o) && Math.hypot(Math.max(0, o.x0 - x, x - o.x1), Math.max(0, o.y0 - y, y - o.y1)) < far);
  const found: { of: Shape[]; cost: number; y: number; whole: boolean; sign?: 'natural' }[] = [];
  const pair = (a: Shape, b: Shape): boolean => {
    const gap = Math.abs(a.cx - b.cx);
    const both = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return gap > 0.18 && gap < 2.4 && both > 0.45 * Math.min(a.h, b.h) && Math.max(a.L, b.L) < 2.6 * Math.min(a.L, b.L);
  };
  const before = (s: Shape): boolean => printed.some((p) => p.x - s.cx > 0.7 && p.x - s.cx < 4 && p.heads.some((y) => y > s.y0 - 1.2 && y < s.y1 + 1.2));
  for (const [i, m] of ups.entries()) {
    for (const n of ups.slice(i + 1)) {
      if (!pair(m.s, n.s)) continue;
      const [l, r] = m.s.cx < n.s.cx ? [m, n] : [n, m];
      const gap = r.s.cx - l.s.cx;
      const bars = acrosses
        .map((a) => ({ a, l: meet(l.s, a.s), r: meet(r.s, a.s) }))
        .filter(({ l: p, r: q }) => p.left > -0.4 && q.right > -0.4 && p.left < 2.2 && q.right < 2.2 && [p, q].every((k) => k.above > -0.2 && k.below > -0.2))
        .sort((p, q) => p.l.y + p.r.y - q.l.y - q.r.y);
      // Heads at the ends of the lines: they are stems, under two beams
      const headed = (mine: Set<Shape>): boolean => {
        const ends = [l.s, r.s].flatMap((u) => [u.y0, u.y1].map((y) => others(mine, xAt(u, y), y, gap > 1.1 ? 0.7 : 0.3)));
        return (ends[0] && ends[2]) || (ends[1] && ends[3]);
      };
      for (const [j, a] of bars.entries()) {
        for (const b of bars.slice(j + 1)) {
          const apart = (b.l.y + b.r.y - a.l.y - a.r.y) / 2;
          if (apart < 0.22 || (a.l.y > b.l.y + 0.1 && a.r.y > b.r.y + 0.1)) continue;
          const mine = new Set([l, r, a.a, b.a].map((o) => o.from));
          const [top, bottom] = [[a.l.above, a.r.above], [b.l.below, b.r.below]];
          const out = (a.l.left + b.l.left + a.r.right + b.r.right) / 4;
          // A natural: its left line ends at the lower bar, its right one starts at the upper, and the bars stop at them
          if (bottom[0] + top[1] < 0.45 * (top[0] + bottom[1]) && out < 0.24 && Math.min(bottom[0], top[1]) < 0.3) {
            // (only by written notes: elsewhere its picture tells it better)
            if (gap < 1.7 && before(r.s) && !headed(mine)) found.push({ of: [...mine], cost: 0.3 + 0.02 * mine.size, y: (a.l.y + a.r.y + b.l.y + b.r.y) / 4, whole: true, sign: 'natural' });
            continue;
          }
          const middle = Math.min(top[0] + top[1], bottom[0] + bottom[1]) / 2;
          if (gap > 1.1 && (middle < 0.25 || out < 0.1 || headed(mine))) continue;
          if (headed(mine) && middle < 0.25) continue;
          const cost = over(gap, 1.1) + under(middle, 0.25) + under(out, 0.15) + (mine.size < 3 ? 0.2 : 0) + 0.02 * mine.size;
          found.push({ of: [...mine], cost, y: (a.l.y + a.r.y + b.l.y + b.r.y) / 4, whole: true });
        }
        const mine = new Set([l, r, a.a].map((o) => o.from));
        // (with its left line higher than its right one it may become a natural)
        const leans = r.s.y0 - l.s.y0 > 0.4 && r.s.y1 - l.s.y1 > 0.3;
        if (bars.length === 1 && !leans && gap < 1.5 && Math.min(a.l.above + a.r.above, a.l.below + a.r.below) > 0.7 && !headed(mine)) found.push({ of: [...mine], cost: 5, y: (l.s.cy + r.s.cy) / 2, whole: false });
      }
    }
    // One line up so far, with one or two across it
    // (right before a written note, where it is likelier an accidental of it than one more note)
    if (!before(m.s)) continue;
    const [side, end] = [0.1, -0.1];
    const bars = acrosses.map((a) => ({ a, m: meet(m.s, a.s) })).filter(({ a, m: k }) => a.from !== m.from && k.left > side && k.right > side && a.s.L < 4 && k.above > end && k.below > end);
    if (!bars.length || bars.length > 2 || ups.some((n) => n !== m && n.from !== m.from && pair(m.s, n.s)) || m.from.straight < 0.9 || m.s.L > 5) continue;
    const mine = new Set([m, ...bars.map((b) => b.a)].map((o) => o.from));
    const x = m.s.cx;
    if (others(mine, x, m.s.y0, 0.7) || others(mine, x, m.s.y1, 0.7)) continue;
    found.push({ of: [...mine], cost: 8 - bars.length, y: bars.reduce((t, b) => t + b.m.y, 0) / bars.length, whole: false });
  }
  const out: Lattice[] = [];
  const taken = new Set<Shape>();
  for (const f of found.sort((a, b) => a.cost - b.cost)) {
    if (f.of.some((o) => taken.has(o))) continue;
    f.of.forEach((o) => taken.add(o));
    out.push({ sign: f.sign ?? 'sharp', shapes: f.of, box: boxOf(f.of), y: f.y, whole: f.whole });
  }
  return out;
}

/** The longest line up of a stroke, and what of the stroke comes before and after it */
function spine(s: Shape): { line: Shape; rest: Shape[] } | null {
  const parts = s.straight > 0.93 ? [s] : splitAtStems(s, 1);
  const lines = parts.filter((q) => q.angle > 48 && q.straight > 0.84 && q.L > 1).sort((a, b) => b.L - a.L);
  return lines.length ? { line: lines[0], rest: parts.filter((q) => q !== lines[0]) } : null;
}
/** How far a path goes from the line between its ends */
function swell(s: Shape): number {
  const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
  const len = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y));
  return Math.max(...s.pts.map((p) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len));
}

/** Flats right before a written note: a line up with its belly at the right, below. Of any size, in a stroke or two. (By
 *  itself the same drawing may be a half note; there it is not: nobody writes one more note against another.) */
function flats(shapes: Shape[], printed: Printed[]): { shapes: Shape[]; y: number }[] {
  const out: { shapes: Shape[]; y: number }[] = [];
  const ahead = printed.map((p) => ({ x: p.x, heads: p.heads }));
  for (const a of [...shapes].sort((m, n) => n.cx - m.cx)) {
    if (out.some((f) => f.shapes.includes(a))) continue;
    const up = spine(a);
    if (!up || up.line.angle < 58 || up.line.L > 5.5) continue;
    const { line } = up;
    const at = xAt(line, line.y1);
    const belly = (parts: Shape[]): boolean => {
      if (!parts.length) return false;
      const b = boxOf(parts);
      // (it leaves the line and comes back to it, lower or higher)
      const touch = parts.flatMap((q) => q.pts).filter((p) => p.x - xAt(line, p.y) < 0.34).map((p) => p.y);
      if (touch.length < 2 || Math.max(...touch) - Math.min(...touch) < 0.3) return false;
      return b.x0 > at - 0.45 && b.x1 > at + 0.3 && b.x1 < at + 2 && b.h > 0.35 && b.h < 0.75 * line.h && b.y0 > line.y0 + 0.2 * line.h && b.y1 < line.y1 + 0.42 && b.y1 > line.y1 - 0.75 &&
        // (round, or out and back: not one more line)
        (parts.some((q) => q.straight < 0.8) || parts.length > 1);
    };
    const round = shapes.filter((o) => o !== a && !out.some((f) => f.shapes.includes(o)) && near(o, a) < 0.45 && belly([o]));
    const mine = belly(up.rest) ? [a] : up.rest.every((q) => q.L < 0.5) && round.length === 1 ? [a, round[0]] : null;
    if (!mine) continue;
    const box = boxOf(mine);
    const y = box.y1 - 0.55 * Math.min(1.2, box.h / 2.5);
    const to = ahead.filter((n) => n.x - box.x1 > -0.15 && n.x - box.cx > 0.4 && n.x - box.x1 < 2.8);
    const [head] = to.flatMap((n) => n.heads).sort((m, n) => Math.abs(m - y) - Math.abs(n - y));
    if (head === undefined || Math.abs(head - y) > 1.3) continue;
    out.push({ shapes: mine, y });
    ahead.push({ x: box.cx, heads: [y] });
  }
  return out;
}

/** Rests of a quaver and shorter: a leaning line in the middle of the staff with its hooks at the left, from its top down,
 *  told by how many they are. (A note's stem goes on much longer after its last head.) */
function hooks(shapes: Shape[]): { shapes: Shape[]; base: Base; half: boolean }[] {
  const out: { shapes: Shape[]; base: Base; half: boolean }[] = [];
  const taken = new Set<Shape>();
  for (const a of [...shapes].sort((m, n) => n.h - m.h)) {
    if (taken.has(a)) continue;
    const up = spine(a);
    if (!up || up.line.L > 6 || up.line.h < 0.95 || (up.line.rises ? false : up.line.angle < 78)) continue;
    const { line } = up;
    /** Where a hook meets the line, or null */
    const hook = (parts: Shape[]): number | null => {
      const b = boxOf(parts);
      // (a ring is a head)
      if (parts.some((q) => q.gap < 0.25 && q.fill > 0.5 && q.rounds < 1.5 && q.w > 0.65)) return null;
      if (b.w < 0.28 || b.w > 1.7 || b.h > 1.05 || parts.some((q) => q.angle > 66 && q.straight > 0.9 && q.L > 0.7)) return null;
      const right = parts.flatMap((q) => q.pts).reduce((m, p) => (p.x > m.x ? p : m));
      const x = xAt(line, right.y);
      return right.x - x < 0.38 && right.x - x > -0.5 && b.x0 < x - 0.3 && right.y > line.y0 - 0.5 ? right.y : null;
    };
    const own = up.rest.filter((q) => q.L > 0.3);
    const first = own.length ? hook(own) : null;
    if (own.length && first === null) continue;
    const others = shapes.filter((o) => o !== a && !taken.has(o) && !(isDot(o) && o.cx > xAt(line, o.cy) - 0.2) && near(o, line) < 0.55);
    const at = others.map((o) => hook([o]));
    if (at.some((y) => y === null)) continue;
    const ys = [...(first === null ? [] : [first]), ...(at as number[])].sort((m, n) => m - n);
    if (!ys.length || ys.length > 3) continue;
    const mine = [a, ...others];
    // (one more line up at its left: a natural)
    if (shapes.some((o) => !mine.includes(o) && o.h > 1 && line.cx - o.cx > 0.2 && line.cx - o.cx < 1.6 && o.y1 > line.y0 && o.y0 < line.y1 && (spine(o)?.line.angle ?? 0) > 66)) continue;
    const box = boxOf(mine);
    const tail = line.y1 - ys[ys.length - 1];
    if (ys[0] - line.y0 > 0.5 || tail < 0.45 || tail > 4.6 || Math.abs(box.cy - 1.75) > 1.2 || ys.some((y, i) => i > 0 && y - ys[i - 1] < 0.2)) continue;
    mine.forEach((o) => taken.add(o));
    out.push({ shapes: mine, base: (4 * 2 ** ys.length) as Base, half: tail > 2.5 });
  }
  return out;
}

/** A double sharp: two strokes that cross as an x, and the marks some draw at its ends */
function crossed(shapes: Shape[]): Hypothesis[] {
  const out: Hypothesis[] = [];
  const slanted = shapes.filter((s) => s.straight > 0.86 && s.angle > 18 && s.angle < 80 && s.L > 0.6 && s.L < 3.8);
  for (const a of slanted) {
    for (const b of slanted) {
      if (!a.rises || b.rises) continue;
      const box = boxOf([a, b]);
      const [ox, oy] = [Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)];
      if (ox < 0.5 * Math.min(a.w, b.w) || oy < 0.5 * Math.min(a.h, b.h) || near(a, b) > 0.15 || box.h > 3) continue;
      const cost = 0.1 + over(Math.hypot(a.cx - b.cx, a.cy - b.cy), 0.35, 0.3) + over(box.h / box.w, 2.2, 0.5) + over(Math.max(a.L, b.L) / Math.min(a.L, b.L), 1.7, 0.6);
      const marks = shapes.filter((s) => s !== a && s !== b && s.L < 1.5 && Math.max(s.w, s.h) < 0.75 && s.cx > box.x0 - 0.45 && s.cx < box.x1 + 0.45 && s.cy > box.y0 - 0.45 && s.cy < box.y1 + 0.45);
      const all = [a, b, ...marks];
      if (cost < 2) out.push({ strokes: new Set(all.map((s) => s.stroke)), glyph: 'sharp2', cost, second: null, shapes: all });
    }
  }
  return out;
}

function hypotheses(shapes: Shape[], heads: Pt[]): Hypothesis[] {
  const out: Hypothesis[] = crossed(shapes);
  const seen = new Set<string>();
  const add = (set: Shape[]): void => {
    const key = set.map((s) => s.stroke).sort((a, b) => a - b).join();
    if (seen.has(key)) return;
    seen.add(key);
    const [first, second] = signOf(set, heads.filter((h) => !set.some((s) => h.x > s.x0 - 0.05 && h.x < s.x1 + 0.05 && h.y > s.y0 - 0.1 && h.y < s.y1 + 0.1)));
    if (first && first.cost < 2.4) out.push({ strokes: new Set(set.map((s) => s.stroke)), glyph: first.glyph, cost: first.cost, second: second ?? null, shapes: set });
  };
  // Every set of up to four strokes that hold together, small enough to be a sign
  const grow = (set: Shape[]): void => {
    add(set);
    if (set.length === 4) return;
    for (const s of shapes) {
      if (s.stroke <= set[0].stroke || set.includes(s)) continue;
      const box = boxOf([...set, s]);
      if (box.w > 2.7 || box.h > 5.3 || !set.some((o) => near(o, s) < 0.4)) continue;
      grow([...set, s]);
    }
  };
  for (const s of shapes) if (!isDot(s)) grow([s]);
  return out;
}

interface Solved {
  cost: number;
  chosen: Hypothesis[];
  notes: NoteParse;
}

/** The cheapest way to share out a cluster's strokes, and what the next cheapest costs */
function solve(shapes: Shape[], printed: Printed[], heads: Pt[]): Solved & { others: (without: Hypothesis) => number } {
  const hyps = hypotheses(shapes, heads);
  const parts = new Map(shapes.map((s) => {
    // A stroke that is one clear thing stays whole
    const whole = isStem(s) || (s.straight > 0.93 && s.L < 9);
    return [s, whole ? [s] : splitAtStems(s)];
  }));
  const kept = new Map<string, NoteParse>();
  const parse = (chosen: Hypothesis[]): NoteParse => {
    const rest = shapes.filter((s) => !chosen.some((h) => h.strokes.has(s.stroke)));
    const key = rest.map((s) => s.stroke).join();
    let got = kept.get(key);
    if (!got) kept.set(key, (got = rest.length ? parseNotes(rest.flatMap((s) => parts.get(s)!), printed) : parseNotes([], [])));
    return got;
  };
  const apartFrom = (h: Hypothesis, chosen: Hypothesis[]): boolean => chosen.every((c) => [...h.strokes].every((s) => !c.strokes.has(s)));
  const search = (banned: Hypothesis | null): Solved => {
    let best: Solved | null = null;
    const usable = hyps.filter((h) => h !== banned && !(banned && h.glyph === banned.glyph && [...h.strokes].join() === [...banned.strokes].join()));
    const starts: Hypothesis[][] = [[], ...usable.map((h) => ({ h, cost: h.cost + parse([h]).cost })).sort((a, b) => a.cost - b.cost).slice(0, 4).map(({ h }) => [h])];
    for (const start of starts) {
      let chosen = start;
      let cost = chosen.reduce((a, h) => a + h.cost, 0) + parse(chosen).cost;
      for (;;) {
        let next: Hypothesis | null = null;
        let nextCost = cost - 0.02;
        for (const h of usable) {
          if (!apartFrom(h, chosen)) continue;
          const c = [...chosen, h].reduce((a, k) => a + k.cost, 0) + parse([...chosen, h]).cost;
          if (c < nextCost) [next, nextCost] = [h, c];
        }
        if (!next) break;
        chosen = [...chosen, next];
        cost = nextCost;
      }
      if (!best || cost < best.cost) best = { cost, chosen, notes: parse(chosen) };
    }
    return best!;
  };
  const best = search(null);
  return { ...best, others: (h) => search(h).cost };
}

const RESTS: Partial<Record<Glyph, Base>> = { rest1: 1, rest2: 2, rest4: 4, rest8: 8, rest16: 16, rest32: 32 };
/** The nearest line or space: heights are kept to the half space */
export const snap = (y: number): number => Math.round(y * 2) / 2;

/** Strokes that hold together: near enough for one to be a part of what the other is */
/** A head a good way past the end of a stem, in line with it */
const hungry = (a: Shape, b: Shape): boolean => {
  const [stem, head] = a.h > b.h ? [a, b] : [b, a];
  if (stem.angle < 63 || stem.straight < 0.88 || stem.L < 1.1 || isDot(head) || !headLook(head) || headLook(head)!.cost > 0.9) return false;
  const past = Math.max(stem.y0 - head.y1, head.y0 - stem.y1);
  const x = xAt(stem, head.cy);
  return past < 1.6 && Math.max(0, head.x0 - x, x - head.x1) < 0.7;
};
function clusters(shapes: Shape[], reach = 0.95): Shape[][] {
  const of = shapes.map((_s, i) => i);
  const root = (i: number): number => (of[i] === i ? i : (of[i] = root(of[i])));
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const [a, b] = [shapes[i], shapes[j]];
      if (Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) > Math.max(1, reach) || root(i) === root(j)) continue;
      if (near(a, b) < reach || (reach === 0.95 && hungry(a, b))) of[root(i)] = root(j);
    }
  }
  const out = new Map<number, Shape[]>();
  shapes.forEach((s, i) => out.set(root(i), [...(out.get(root(i)) ?? []), s]));
  return [...out.values()].sort((a, b) => Math.min(...a.map((s) => s.x0)) - Math.min(...b.map((s) => s.x0)));
}

/** A big zigzag, which takes out what is under it. The size is in spaces. */
export function isScratch(points: Pt[]): boolean {
  const s = shape(0, points);
  return Math.max(s.w, s.h) > 1.9 && s.L > 2.6 * Math.max(s.w, s.h) && reversals(s, Math.max(0.8, 0.35 * Math.max(s.w, s.h))) >= 4;
}

/** A loop big enough to go around notes, closed or nearly */
export function isLasso(points: Pt[]): boolean {
  const s = shape(0, points);
  return s.w > 2.6 && s.h > 1.8 && s.gap < 0.24 && s.fill > 0.45 && s.L > 6;
}

/** Reads the strokes drawn on one staff, over what is printed there. `done`: the person draws no more for now, and a sharp
 *  that lacks one of its lines is a sharp. */
export function readInk(strokes: InkStroke[], printed: Printed[] = [], done = false): Reading {
  const { reading, shapes } = readFirst(strokes, printed, done);
  return withoutOthers(reading, shapes, othersIn(reading.items, shapes, printed));
}
/** What is likelier no note (inkOthers.ts) leaves the reading and is asked, with what it was read as */
function withoutOthers(reading: Reading, shapes: Shape[], others: Unit[][]): Reading {
  if (!others.length) return reading;
  const asked = new Set<ReadItem>(others.flat().flatMap((u) => u.items));
  let { doubts, waits } = reading;
  const said = new Set<number>();
  for (const group of others) {
    const mine = group.flatMap((u) => u.shapes);
    const strokes = new Set(group.flatMap((u) => u.items.flatMap((i) => i.strokes)));
    // (what is left of the same drawing goes with it: one question, not three)
    const by = (ids: number[]): boolean => ids.every((id) => shapes.some((s) => s.stroke === id && mine.some((o) => near(o, s) < 0.6)));
    for (const w of waits) if (!w.sign && by(w.strokes)) w.strokes.forEach((id) => { strokes.add(id); said.add(id); });
    for (const d of doubts) if (!d.choices.length && by(d.strokes)) d.strokes.forEach((id) => strokes.add(id));
    waits = waits.filter((w) => !w.strokes.every((id) => strokes.has(id)));
    doubts = doubts.filter((d) => d.choices.length || !d.strokes.every((id) => strokes.has(id)));
    const [x0, x1, y0, y1] = [Math.min(...mine.map((s) => s.x0)), Math.max(...mine.map((s) => s.x1)), Math.min(...mine.map((s) => s.y0)), Math.max(...mine.map((s) => s.y1))];
    const [first, ...mates] = group.length === 1 ? group[0].items : [];
    doubts = [...doubts, { strokes: [...strokes], odd: [...strokes], why: first ? 'other' : 'stroke', x: (x0 + x1) / 2, y: (y0 + y1) / 2, choices: first ? [first] : [], mates: mates as ReadNote[] }];
  }
  const { items, later } = without(reading.items, asked);
  return { items, doubts, waiting: [...new Set([...reading.waiting.filter((id) => !said.has(id)), ...later])], waits };
}
/** The items but for the ones asked, and the arcs to those, which wait for the answer */
function without(items: ReadItem[], asked: Set<ReadItem>): { items: ReadItem[]; later: number[] } {
  const place = new Map<number, number>();
  const kept: ReadItem[] = [];
  const later: number[] = [];
  items.forEach((item, i) => {
    if (asked.has(item)) return;
    if ((item.type === 'tie' || item.type === 'slur') && [item.from.item, item.to.item].some((n) => n !== undefined && asked.has(items[n]))) {
      later.push(...item.strokes);
      return;
    }
    place.set(i, kept.length);
    kept.push(item);
  });
  for (const item of kept) {
    if (item.type !== 'tie' && item.type !== 'slur') continue;
    if (item.from.item !== undefined) item.from = { item: place.get(item.from.item) };
    if (item.to.item !== undefined) item.to = { item: place.get(item.to.item) };
  }
  return { items: kept, later };
}
/** As they were read, before asking whether they are notes at all, with what is told of each */
export function unitsRead(strokes: InkStroke[], printed: Printed[] = [], done = false): Unit[] {
  const { reading, shapes } = readFirst(strokes, printed, done);
  return unitsOf(reading.items, shapes, printed);
}
function readFirst(strokes: InkStroke[], printed: Printed[], done: boolean): { reading: Reading; shapes: Shape[] } {
  const { shapes, ledgered } = tidy(strokes.filter((s) => s.points.length).map((s) => shape(s.id, s.points)));
  return { reading: onLedgers(readAll(shapes, printed, done), ledgered, printed), shapes };
}
/** The notes out of the staff at the height their ledger lines give them, with these lines among their strokes; and the
 *  rests that are a box on a line, with this line */
function onLedgers(reading: Reading, ledgered: Ledgered[], printed: Printed[]): Reading {
  if (!ledgered.length) return reading;
  const { items, doubts, waits } = reading;
  const placed = new Set<number>();
  const done = new Set<ReadHead>();
  const add = (to: number[], of: Ledgered): void => {
    for (const id of of.lines) {
      placed.add(id);
      if (!to.includes(id)) to.push(id);
    }
  };
  const put = (item: ReadNote | ReadRest, strokes = item.strokes): void => {
    for (const of of ledgered) {
      if (!strokes.includes(of.stroke) || Math.abs(item.x - of.x) > 1) continue;
      add(item.strokes, of);
      if (item.type !== 'note' || of.y === null) continue;
      const head = item.heads.filter((h) => Math.abs(h.y - of.at) < 0.4 && !done.has(h)).sort((a, b) => Math.abs(a.y - of.at) - Math.abs(b.y - of.at))[0];
      if (!head) continue;
      done.add(head);
      head.y = of.y;
    }
  };
  for (const item of items) if (item.type === 'note' || item.type === 'rest') put(item);
  for (const d of doubts) {
    for (const c of [...d.choices, ...d.mates]) put(c, [...c.strokes, ...d.strokes]);
    for (const of of ledgered) if (d.strokes.includes(of.stroke)) add(d.strokes, of);
  }
  for (const w of waits) for (const of of ledgered) if (w.strokes.includes(of.stroke)) {
    add(w.strokes, of);
    add(reading.waiting, of);
  }
  for (const of of ledgered) if (!of.lines.every((id) => placed.has(id))) add(reading.waiting, of);
  // An arc between two notes of the same height is a tie, and only then
  const notes = [...items.flatMap((n, item) => (n.type === 'note' && n.printed === undefined ? [{ x: n.x, ys: n.heads.map((h) => snap(h.y)), item, printed: -1 }] : [])), ...printed.map((p) => ({ x: p.x, ys: p.heads.map(snap), item: -1, printed: p.id }))].sort((a, b) => a.x - b.x);
  for (const arc of items) {
    if (arc.type !== 'tie' && arc.type !== 'slur') continue;
    const [from, to] = [arc.from, arc.to].map((r) => notes.findIndex((n) => (r.item !== undefined ? n.item === r.item : n.printed === r.printed)));
    if (from < 0 || to < 0) continue;
    const same = to === from + 1 ? notes[from].ys.filter((y) => notes[to].ys.includes(y)) : [];
    const y = same.includes(arc.y) ? arc.y : same[0];
    Object.assign(arc, { type: y === undefined ? 'slur' : 'tie', y: y ?? notes[from].ys[0] });
  }
  return reading;
}
function readAll(shapes: Shape[], printed: Printed[], done: boolean): Reading {
  const first = readShapes(shapes, printed, done, []);
  const whole = wholes(shapes, printed, done, first);
  const near_ = whole.length ? readShapes(shapes, printed, done, whole) : first;
  const all = shapes.length > 3 ? together(shapes, printed, done, near_) : [];
  if (!all.length) return near_;
  const taken = new Set(all.flatMap((w) => w.shapes));
  return readShapes(shapes, printed, done, [...whole.filter((w) => !w.shapes.some((s) => taken.has(s))), ...all]);
}

const sayItem = (i: ReadNote | ReadRest): string => `${i.type}${i.base}.${i.dots}${i.type === 'note' ? [...i.heads].sort((a, b) => a.y - b.y).map((h) => `${snap(h.y)}${h.sign ?? ''}`).join() : ''}`;
/** The same strokes read all at once, as the page they are (inkPage.ts), and where that is to be believed instead */
function together(shapes: Shape[], printed: Printed[], done: boolean, was: Reading): Whole[] {
  const parts = readPage(shapes);
  const by = new Map(shapes.map((s) => [s.stroke, s]));
  const wholeOf = (part: PagePart, margin = 9): Whole => ({ shapes: part.strokes.map((id) => by.get(id)!), as: { kind: 'dot', cost: 0 }, part: { ...part, margin } });
  const now = readShapes(shapes, printed, done, parts.map((p) => wholeOf(p)));
  // What one reading or the other joins is told apart from the rest
  const root = new Map(shapes.map((s) => [s.stroke, s.stroke]));
  const top = (id: number): number => { while (root.get(id) !== id) id = root.get(id)!; return id; };
  const join = (ids: number[]): void => ids.forEach((id) => root.set(top(id), top(ids[0])));
  const isNote = (i: ReadItem): i is ReadNote | ReadRest => i.type === 'note' || i.type === 'rest';
  for (const r of [was, now]) {
    r.items.filter(isNote).forEach((i) => join(i.strokes));
    r.doubts.forEach((d) => join(d.strokes));
    r.waits.forEach((w) => join(w.strokes));
  }
  parts.forEach((p) => join(p.strokes));
  const out: Whole[] = [];
  for (const id of new Set(shapes.map((s) => top(s.stroke)))) {
    const mine = (ids: number[]): boolean => ids.length > 0 && top(ids[0]) === id;
    const [a, b] = [was, now].map((r) => r.items.filter(isNote).filter((i) => mine(i.strokes)).sort((m, n) => m.x - n.x));
    if (!b.length || a.some((i) => i.type === 'note' && i.printed !== undefined) || b.some((i) => i.type === 'note' && i.printed !== undefined)) continue;
    const [aOpen, bOpen] = [was, now].map((r) => r.waiting.filter((o) => mine([o])).length + r.doubts.filter((d) => mine(d.strokes)).reduce((t, d) => t + d.strokes.length, 0));
    const same = a.map(sayItem).join() === b.map(sayItem).join();
    const mineParts = parts.filter((p) => mine(p.strokes));
    const margin = Math.min(...mineParts.filter((p) => ['note', 'rest', 'sign'].includes(p.item.kind)).map((p) => p.margin));
    const ledger = mineParts.some((p) => p.item.kind === 'ledger');
    const how = choose({ a, b, aOpen, bOpen, same, margin, ledger, left: mineParts.some((p) => p.item.kind === 'none'), waits: !a.length && was.waits.some((w) => w.why === 'sign' && mine(w.strokes) && shapes.every((s) => top(s.stroke) !== id || w.strokes.includes(s.stroke))), worst: Math.max(...mineParts.map((p) => p.cost)) });
    // (a question that has its answers already stays; and of one note alone, also when the page is hardly surer)
    if (how === 'was' || ((how === 'ask' || (b.length === 1 && margin < 0.25)) && was.doubts.some((d) => mine(d.strokes) && d.choices.length > 1))) continue;
    out.push(...mineParts.map((p) => wholeOf(p, how === 'now' ? 9 : 0)));
  }
  return out;
}
interface Two { a: (ReadNote | ReadRest)[]; b: (ReadNote | ReadRest)[]; aOpen: number; bOpen: number; same: boolean; margin: number; ledger: boolean; left: boolean; worst: number; waits: boolean }
/** What a wrong note costs, against one written right: this much, and it is better to ask */
const WRONG = 1.5;
/** The two readings of the same strokes, stroke by stroke (`a`) and all at once (`b`): how likely each is to be right was measured
 *  on pages of real musicians and on people in a hurry (docs/CANETA.md), and these are the weights of what tells it */
function choose({ a, b, aOpen, bOpen, same, margin, ledger, left, worst, waits }: Two): 'was' | 'now' | 'ask' {
  // (a whole accidental waits for its note)
  if ((same && !aOpen) || waits) return 'was';
  type List = Two['a'];
  const heads = (list: List): number => list.reduce((t, i) => t + (i.type === 'note' ? i.heads.length : 0), 0);
  const rests = (list: List): number => list.filter((i) => i.type === 'rest').length;
  const flags = (list: List): number => list.filter((i) => i.type === 'note' && i.base > 4 && i.beam === undefined).length;
  const agree = b.filter((i) => a.some((o) => Math.abs(o.x - i.x) < 0.95 && sayItem(o) === sayItem(i))).length;
  const told: [number | boolean, number, number][] = [
    [Math.min(margin, 0.4) / 0.4, -1.17, 1.23], // how far the next reading of the page is
    [Math.min(Math.max(margin - 0.4, 0), 0.6) / 0.6, 0.05, 0.41],
    [Math.min(worst, 2), 0.49, -0.99], // its worst part
    [left, -0.87, 1.07], // strokes it could not explain
    [aOpen > 0, -1.38, 1.06],
    [bOpen > 0, 1.58, -1.44],
    [!a.length, 0.0, 0.04],
    [b.length === 1, -0.42, 1.39],
    [b.length > 2, -0.2, 0.75],
    [a.length ? over(b.length, a.length) : 0, 0.56, -0.36],
    [over(a.length, b.length), -0.56, 0.49],
    [heads(a) > heads(b), -0.54, 0.39],
    [Math.min(2, over(rests(a), rests(b))), -0.1, -0.51],
    [a.length ? Math.min(2, over(rests(b), rests(a))) : 0, 0.18, -0.34],
    [a.length > 0 && flags(a) > flags(b), 0.13, -0.27],
    [b.some((i) => i.type === 'note' && i.beam !== undefined), -1.05, 1.9],
    [ledger, -0.82, 0.83],
    [agree / Math.max(1, b.length), 4.29, 1.36], // of its notes and rests, how many the other reading has too
  ];
  const [sureA, sureB] = [1, 2].map((k) => 1 / (1 + Math.exp(-told.reduce((t, w) => t + Number(w[0]) * (k === 1 ? w[1] : w[2]), k === 1 ? 0.79 : -2.01))));
  const worth = (sure: number, n: number): number => n * (sure * (1 + WRONG) - WRONG);
  const [asWas, asNow] = [worth(sureA, a.length), worth(sureB, b.length)];
  if (asNow > 0 && asNow > asWas) return 'now';
  return asWas > 0 ? 'was' : 'ask';
}

/** Strokes read together as one symbol (inkSingle.ts) */
interface Whole {
  shapes: Shape[];
  as: Single;
  /** What the strokes one by one were read as, when it is as likely: it is asked */
  or?: ReadNote | ReadRest;
  /** Nothing is sure: it is asked, with what it is most like */
  ask?: Single[];
  /** Read with all the others at once (inkPage.ts) */
  part?: PagePart;
}
const itemOf = (as: Single, of: Shape[]): ReadNote | ReadRest | null => {
  const strokes = of.map((s) => s.stroke);
  if (as.kind === 'note') return { type: 'note', x: as.x, heads: [{ y: as.y }], base: as.base, dots: 0, up: as.up, strokes };
  return as.kind === 'rest' ? { type: 'rest', x: boxOf(of).cx, base: as.base, dots: 0, strokes } : null;
};
/** What was not understood stroke by stroke and is one symbol for sure when looked at as a whole */
function wholes(shapes: Shape[], printed: Printed[], done: boolean, first: Reading): Whole[] {
  const open = new Set([...first.waiting, ...first.doubts.flatMap((d) => d.strokes)]);
  const out: Whole[] = [];
  const odd = oddOnes(shapes, printed, done, first, open);
  odd.forEach((id) => open.add(id));
  // (a whole sharp with no note at its right waits for one)
  const kept = [
    ...first.waits.filter((w) => w.sign && w.strokes.length > 3).flatMap((w) => w.strokes),
    // (and a note read with its accidental is only asked how long it is)
    ...first.doubts.filter((d) => d.strokes.length > 2 && d.choices.length > 1 && d.choices.every((c) => c.type === 'note' && c.heads.some((h) => h.sign))).flatMap((d) => d.strokes),
  ];
  kept.forEach((id) => open.delete(id));
  const all_ = withLeft(shapes, printed, done, first, open);
  out.push(...all_, ...second(shapes, printed, done, first, open).filter((w) => !all_.some((o) => o.shapes.some((q) => w.shapes.includes(q)))));
  const settled = new Set([...out.flatMap((w) => w.shapes), ...shapes.filter((s) => kept.includes(s.stroke))]);
  if (!open.size) return out;
  // Notes under a beam, and what changes a written note, stay as they are
  const fixed = new Set(first.items.flatMap((i) => (i.type === 'tie' || i.type === 'slur' || (i.type === 'note' && (i.beam !== undefined || i.printed !== undefined || i.heads.length > 1)) ? i.strokes : [])).filter((id) => !odd.has(id)));
  /** One group as one symbol, or null when it is not sure */
  const read = (group: Shape[], beside: ReadItem[] = []): Single | null => {
    const ids = new Set(group.map((s) => s.stroke));
    const mine = first.items.filter((i) => i.strokes.some((id) => ids.has(id)));
    if (mine.some((i) => i.strokes.some((id) => !ids.has(id)))) return null;
    const near_ = aroundOf(group, printed, [...first.items.filter((i) => !mine.includes(i)), ...beside]);
    if (near_.on) return null;
    // (a box where the rests go was seen as one already: it is asked, and is no whole note)
    const box = first.doubts.some((d) => d.strokes.some((id) => ids.has(id)) && d.choices.some((c) => c.type === 'rest' && c.base < 4));
    const [best, next] = singles(group, near_);
    // (heads one over the other at one side of a stem are a chord, and none of them a flag)
    if (!(best?.kind === 'note' && best.base > 8 && best.cost < 0.15 && (!next || next.cost > 1)) && best?.kind === 'note' && best.base > 4 && [...mine, ...first.doubts.filter((d) => d.strokes.some((id) => ids.has(id))).flatMap((d) => d.choices.slice(0, 1))].some((i) => {
      if (i.type !== 'note' || i.heads.length < 2 || i.heads.some((h, n) => n > 0 && h.y - i.heads[n - 1].y < 0.42)) return false;
      const at = group.filter((s) => i.heads.some((h) => Math.abs(h.y - s.cy) < 0.01)).map((s) => s.cx);
      return Math.max(...at) - Math.min(...at) < 0.45;
    })) return null;
    // (far from perfect is enough when it is like nothing else)
    const only = !!best && !!next && best.cost < 1.2 && next.cost - best.cost > 1.2;
    if (!best || (best.cost > (mine.length ? 0.55 : 0.7) && !only) || (next && next.cost - best.cost < 0.15) || (box && best.kind === 'note' && best.base === 1)) return null;
    if (!done) {
      // (half an accidental looks like many things, and a rest with a long tail waits for its other hooks)
      if (near_.before) return null;
      const { h, w } = boxOf(group);
      // (beside a note, a dash is as much the head of the next one)
      const wait = group.filter((s) => open.has(s.stroke));
      if (mine.some((i) => i.type === 'note') && !group.some((s) => odd.has(s.stroke)) && wait.length && wait.every((s) => first.waits.some((q) => q.why === 'head' && q.strokes.includes(s.stroke)))) return null;
      if (best.kind === 'dot' && Math.max(h, w) > 0.55) return null;
      // (a head before its stem)
      if (best.kind === 'rest' && best.base < 4 && w < 1.6 && !mine.some((i) => i.type === 'rest' && i.base < 4)) return null;
      if (best.kind === 'rest' && ((best.base === 8 && h > 2.6) || (best.base === 16 && h > 3.6))) return null;
    }
    return best;
  };
  // What is near together is one symbol, or several with every one of them sure
  for (const all of clusters(shapes.filter((s) => !fixed.has(s.stroke) && !settled.has(s)), 1.5)) {
    let read_ = false;
    for (const reach of [1.5, 0.9, 0.45, 0.15]) {
      const groups = clusters(all, reach).filter((g) => g.some((s) => open.has(s.stroke)));
      if (!groups.length) break;
      // (from right to left: an accidental is told by the note it is before)
      const beside: ReadItem[] = [];
      const found = [...groups].reverse().map((g) => {
        const as = read(g, beside);
        const item = as && itemOf(as, g);
        if (item) beside.push(item);
        return { shapes: g, as };
      });
      if (found.some((f) => !f.as)) continue;
      out.push(...(found as Whole[]));
      read_ = true;
      break;
    }
    // (better a question with answers than one that says only that it was not understood)
    if (read_ || !done || first.doubts.some((d) => d.choices.length && all.some((s) => d.strokes.includes(s.stroke)))) continue;
    for (const g of clusters(all, 0.9)) {
      const ids = new Set(g.map((s) => s.stroke));
      if (!first.doubts.some((d) => d.strokes.some((id) => ids.has(id))) || first.items.some((i) => i.strokes.some((id) => ids.has(id)))) continue;
      const near_ = aroundOf(g, printed, first.items);
      if (near_.on || near_.before) continue;
      const like = singles(g, near_).filter((o) => o.cost < 1.6 && (o.kind === 'note' || o.kind === 'rest'));
      const some = like.filter((o, i) => like.findIndex((q) => q.kind === o.kind && (q as { base?: number }).base === (o as { base?: number }).base) === i).slice(0, 3);
      if (some.length) out.push({ shapes: g, as: some[0], ask: some.slice(1) });
    }
  }
  return out;
}
/** What was read, or waits, with the strokes left over beside it: one symbol, when together they are like nothing else (a stem
 *  with its flags taken for a sharp, and the head away from it; a natural and its last line) */
function withLeft(shapes: Shape[], printed: Printed[], done: boolean, first: Reading, open: Set<number>): Whole[] {
  const out: Whole[] = [];
  const seeds = [
    ...first.items.flatMap((i) => (i.type === 'note' && i.beam === undefined ? [{ ids: i.strokes, on: i.printed !== undefined, item: i as ReadItem | null }] : [])),
    ...first.waits.filter((w) => w.sign && w.strokes.length > 2).map((w) => ({ ids: w.strokes, on: false, item: null })),
  ];
  // The hooks of a rest and its long line, told apart before: things close together that are one rest, and nothing else
  const free = first.items.filter((i): i is ReadNote | ReadRest => i.type === 'rest' || (i.type === 'note' && i.beam === undefined && i.printed === undefined));
  const loose = shapes.filter((s) => open.has(s.stroke) || first.waits.some((w) => w.why === 'sign' && w.strokes.includes(s.stroke)) || free.some((i) => i.strokes.includes(s.stroke)));
  for (const reach of [0.9, 0.45]) for (const group of clusters(loose, reach)) {
    const mine = free.filter((i) => i.strokes.some((id) => group.some((s) => s.stroke === id)));
    if (group.length > 7 || out.some((w) => w.shapes.some((s) => group.includes(s))) || mine.some((i) => i.strokes.some((id) => !group.some((s) => s.stroke === id)) || (i.type === 'note' && i.heads.some((h) => h.sign)))) continue;
    const near_ = aroundOf(group, printed, first.items.filter((i) => !mine.includes(i as ReadNote)));
    if (near_.on || near_.before) continue;
    const [best, next] = singles(group, near_);
    if (best?.kind !== 'rest' || best.base < 4 || best.cost > (best.base > 8 ? 0.05 : 0.1) || (next && next.cost - best.cost < 0.7)) continue;
    // (one that is so already, or that may still get its last hook)
    if ((mine.length === 1 && mine[0].type === 'rest' && (mine[0].base === best.base || best.base < 16) && !group.some((s) => open.has(s.stroke))) || (!done && ((best.base === 16 && boxOf(group).h > 3.6) || best.base === 8))) continue;
    out.push({ shapes: group, as: best });
  }
  for (const { ids, on, item } of seeds) {
    const group = shapes.filter((s) => ids.includes(s.stroke));
    if (!group.length) continue;
    const left = shapes.filter((s) => open.has(s.stroke) && !group.includes(s));
    for (let more = true; more;) {
      const next = left.find((s) => !group.includes(s) && group.some((o) => near(o, s) < (on ? 0.35 : 1.3)));
      more = !!next && group.length < 7;
      if (more) group.push(next!);
    }
    if (group.length === ids.length || out.some((w) => w.shapes.some((s) => group.includes(s)))) continue;
    group.sort((a, b) => shapes.indexOf(a) - shapes.indexOf(b));
    const near_ = aroundOf(group, printed, first.items.filter((i) => i !== item));
    if (near_.on) continue;
    const [best, next] = singles(group, near_);
    if (!best || best.cost > 0.2 || (next && next.cost - best.cost < 0.6)) continue;
    if (on ? best.kind === 'sign' : best.kind === 'note' && best.base > 8) out.push({ shapes: group, as: best });
  }
  return out;
}
/** Another look at what was read with no doubt: where the whole says something else, and says it clearly, it is right four
 *  times in five (measured with real handwriting, docs/CANETA.md). */
function second(shapes: Shape[], printed: Printed[], done: boolean, first: Reading, open: Set<number>): Whole[] {
  const out: Whole[] = [];
  for (const i of first.items) {
    if (i.type === 'tie' || i.type === 'slur' || !i.strokes.length || i.strokes.some((id) => open.has(id)) || i.dots) continue;
    const sign = i.type === 'note' && i.printed !== undefined ? i.heads.map((h) => h.sign).filter(Boolean) : [];
    if (i.type === 'note' && (i.beam !== undefined || (i.heads.length !== 1 && i.printed !== undefined) || (i.printed !== undefined ? sign.length !== 1 : !!i.heads[0].sign))) continue;
    const mine = shapes.filter((s) => i.strokes.includes(s.stroke));
    if (shapes.some((s) => !mine.includes(s) && mine.some((o) => near(o, s) < 0.6))) continue;
    const near_ = aroundOf(mine, printed, first.items.filter((o) => o !== i));
    if (near_.on || (near_.before && !sign.length && !done)) continue;
    const [best, next] = singles(mine, near_);
    // (two heads or more: only for more flags than a chord like that has)
    if (i.type === 'note' && i.heads.length > 1 && !(best?.kind === 'note' && best.base === 32 && best.base > i.base && best.cost < 0.1)) continue;
    if (!best || best.cost > 0.3 || (next && next.cost - best.cost < 0.3)) continue;
    const was = sign.length ? sign[0] : `${i.type}${i.base}`;
    const is = best.kind === 'sign' ? best.sign : best.kind === 'dot' ? 'dot' : `${best.kind}${best.base}`;
    // (hooks or flags it counted are there, and a box where the rests go is one)
    const fewer = best.kind !== 'sign' && best.kind !== 'dot' && best.kind === i.type && best.base > 4 && best.base < i.base;
    if (was === is || is === 'dot' || fewer || (i.type === 'rest' && i.base < 4 && is === 'note1') || (sign.length > 0) !== (best.kind === 'sign')) continue;
    const both = [was, is].sort().join(' ');
    const even = both === 'note2 note4' || both === 'rest4 rest8' || both === 'note1 note2';
    out.push({ shapes: mine, as: best, ...(even ? { or: i } : {}) });
  }
  return out;
}
/** Strokes that were read, but as what nobody writes: a rest over another, a chord of heads one over the other, a cross as
 *  heads of the chord it is before; and, with the hand still, one more note stuck to the left of a written one. */
function oddOnes(shapes: Shape[], printed: Printed[], done: boolean, first: Reading, open: Set<number>): Set<number> {
  const out = new Set<number>();
  const add = (ids: number[]): void => ids.forEach((id) => out.add(id));
  const own = first.items.flatMap((i) => (i.type === 'tie' || i.type === 'slur' || !i.strokes.length || (i.type === 'note' && (i.printed !== undefined || i.beam !== undefined)) ? [] : [{ i, b: boxOf(shapes.filter((s) => i.strokes.includes(s.stroke))) }]));
  own.forEach(({ i, b }, k) => {
    for (const o of own.slice(k + 1)) {
      const over_ = Math.min(b.x1, o.b.x1) - Math.max(b.x0, o.b.x0);
      if (over_ > 0.35 * Math.min(b.w, o.b.w) && gapOf(b, o.b) < 0.5) add([...i.strokes, ...o.i.strokes]);
    }
    if (i.type === 'note' && i.heads.some((h, n) => n > 0 && h.y - i.heads[n - 1].y < 0.42)) add(i.strokes);
    const mine = shapes.filter((s) => i.strokes.includes(s.stroke));
    const stem = mine.filter((s) => s.angle > 55 && s.straight > 0.8).sort((m, n) => n.h - m.h)[0];
    if (i.type === 'note' && stem) {
      // (a dot is not at the stem)
      if (i.dots && mine.some((s) => isDot(s) && s.cy > stem.y0 - 0.2 && s.cy < stem.y1 + 0.2 && Math.abs(s.cx - xAt(stem, s.cy)) < 0.5)) add(i.strokes);
    }
    if (done && !(i.type === 'note' && i.heads.some((h) => h.sign)) && !i.dots && printed.some((p) => p.x - b.x1 > 0.3 && p.x - b.x1 < 2.2 && p.heads.some((y) => y > b.y0 - 0.4 && y < b.y1 + 0.4))) add(i.strokes);
  });
  for (const i of first.items) {
    const p = i.type === 'note' && i.printed !== undefined ? printed.find((o) => o.id === i.printed) : undefined;
    if (!p || i.type !== 'note' || i.beam !== undefined) continue;
    const mine = shapes.filter((s) => i.strokes.includes(s.stroke));
    if (i.heads.some((h) => h.sign)) {
      // (an accidental with strokes left over beside it: they may all be one)
      const left = shapes.filter((s) => !mine.includes(s) && mine.some((o) => near(o, s) < 0.6));
      if (done && i.heads.length === 1 && left.length && left.every((s) => open.has(s.stroke))) add(i.strokes);
      continue;
    }
    if (done && mine.length && mine.every((s) => s.cx < p.x - 0.35) && !mine.some(isStem)) add(i.strokes);
  }
  return out;
}
/** What is written, or was just read, at the sides of these strokes */
function aroundOf(group: Shape[], printed: Printed[], items: ReadItem[]): Around & { on: boolean } {
  const b = boxOf(group);
  const notes = [...printed.map((p) => ({ x: p.x, ys: p.heads })), ...items.flatMap((i) => (i.type === 'note' && i.printed === undefined ? [{ x: i.x, ys: i.heads.map((h) => h.y) }] : []))];
  const level = (ys: number[], past: number): boolean => ys.some((y) => y > b.y0 - past && y < b.y1 + past);
  const right = notes.filter((n) => n.x - b.cx > 0.6 && n.x - b.x1 < 3 && n.x - b.x1 > -0.2 && level(n.ys, 0.6)).map((n) => n.x - b.x1);
  return {
    before: right.length > 0,
    close: right.length ? clamp((3 - Math.min(...right)) / 1) : 0,
    after: notes.some((n) => b.cx - n.x > 0.45 && b.cx - n.x < 2.4 && level(n.ys, 0.6)),
    on: notes.some((n) => n.x > b.x0 - 0.3 && n.x < b.x1 + 0.3 && level(n.ys, 1.2)),
  };
}

function readShapes(shapes: Shape[], printed: Printed[], done: boolean, known: Whole[]): Reading {
  const items: ReadItem[] = [];
  const doubts: Doubt[] = [];
  const waiting: number[] = [];
  const signs: { sign: Sign; x: number; x1: number; y: number; strokes: number[]; margin: number; other: Sign | null; like?: boolean }[] = [];
  /** Sharps not finished */
  const halves: number[][] = [];
  const dots: Shape[] = [];
  const arcs: Shape[] = [];
  const margins = new Map<ReadItem, { margin: number; choices: (ReadNote | ReadRest)[]; odd?: number[] }>();
  let beams = 0;
  /** What a stroke not understood is like */
  const missOf = (s: Shape): Miss => {
    if (arcs.includes(s)) return 'arc';
    if (isDot(s)) return 'dot';
    if (isStem(s)) return 'stem';
    if ((headLook(s)?.cost ?? 9) < 0.9) return 'head';
    if (s.straight > 0.86 && s.angle < 45 && s.w > 1.1) return 'beam';
    if (s.w > 1.1 && s.rounds < 0.85 && bow(s) < 1.5 && humps(s) === 1) return 'arc';
    return 'stroke';
  };
  const doubt = (of: number[], choices: (ReadNote | ReadRest)[], more: { odd?: number[]; mates?: ReadNote[]; sure?: boolean } = {}): void => {
    const odd = more.odd?.length ? more.odd : of;
    const drawn = shapes.filter((s) => odd.includes(s.stroke));
    const box = boxOf(drawn);
    doubts.push({ strokes: [...new Set(of)], odd: [...new Set(odd)], why: more.sure ?? (choices.length > 0 && !more.odd?.length) ? null : missOf(drawn.reduce((a, b) => (b.L > a.L ? b : a))), x: box.cx, y: box.cy, choices: choices.slice(0, 3), mates: more.mates ?? [] });
  };

  // Where there may be heads, for the signs that go before one
  const heads: Pt[] = [
    ...printed.flatMap((p) => p.heads.map((y) => ({ x: p.x, y }))),
    ...shapes.flatMap((s) => (isStem(s) ? [] : splitAtStems(s))).filter((s) => !isStem(s) && !isDot(s) && s.h < 1.7 && (headLook(s)?.cost ?? 9) < 0.6).map((s) => ({ x: s.cx, y: s.cy })),
  ];
  // (from a written note to another, also a small one)
  const joins = (s: Shape): boolean => {
    if (s.w < 1.2 || s.angle > 60 || s.rounds > 0.85 || s.L > 3 * s.w || bow(s) < 0.07 || humps(s) !== 1 || sharpest(s) > 75) return false;
    const at = (p: Pt): Printed | undefined => printed.find((n) => Math.abs(n.x - p.x) < 0.95 && n.heads.some((y) => Math.abs(y - p.y) < 1.9));
    const [a, b] = [at(s.pts[0]), at(s.pts[s.pts.length - 1])];
    return !!a && !!b && a !== b;
  };
  const drawnHeads = shapes.filter((s) => !isStem(s) && !isDot(s) && s.h < 1.5 && (headLook(s)?.cost ?? 9) < 0.7);
  const held = new Set<Shape>();
  /** What was read with all the others at once */
  const lines: number[] = [];
  const take = ({ item, strokes, margin, or }: PagePart, of: Shape[]): void => {
    const made = (i: PageItem | null): ReadNote | ReadRest | null => {
      if (i?.kind === 'note') return { type: 'note', x: i.x, heads: i.heads.map((y) => ({ y })), base: i.base, dots: 0, up: i.up, strokes: [...strokes], ...(i.beam !== undefined ? { beam: i.beam + 1000 } : {}) };
      return i?.kind === 'rest' ? { type: 'rest', x: i.x, base: i.base, dots: 0, strokes: [...strokes] } : null;
    };
    const main = made(item);
    if (main) {
      items.push(main);
      const other = made(or);
      margins.set(main, { margin, choices: [main, ...(other ? [other] : [])] });
    } else if (item.kind === 'sign') signs.push({ sign: item.sign, x: item.x, x1: item.x1, y: item.y, strokes, margin, other: or?.kind === 'sign' ? or.sign : null });
    else if (item.kind === 'dot') dots.push(...of);
    else if (item.kind === 'arc') arcs.push(...of);
    else if (item.kind === 'ledger') lines.push(...strokes);
    else waiting.push(...strokes);
  };
  for (const { shapes: of, as, or, ask, part } of known) {
    const b = boxOf(of);
    const strokes = of.map((s) => s.stroke);
    of.forEach((s) => held.add(s));
    if (part) {
      take(part, of);
      continue;
    }
    const item = itemOf(as, of);
    if (item) items.push(item);
    else if (as.kind === 'sign') signs.push({ sign: as.sign, x: b.cx, x1: b.x1, y: as.y, strokes, margin: 9, other: null });
    else dots.push(...of);
    if (item && (or || ask)) margins.set(item, { margin: 0, choices: [item, ...(or ? [or] : ask!.map((o) => itemOf(o, of)!))] });
  }
  arcs.push(...shapes.filter((s) => !held.has(s) && (isArc(s) || joins(s) || spans(s, drawnHeads))));
  arcs.forEach((s) => held.add(s));
  const takeFlats = (found: ReturnType<typeof flats>): void => {
    for (const f of found) {
      f.shapes.forEach((s) => held.add(s));
      const b = boxOf(f.shapes);
      signs.push({ sign: 'flat', x: b.cx, x1: b.x1, y: f.y, strokes: f.shapes.map((s) => s.stroke), margin: 9, other: null });
    }
  };
  // (two flats side by side have two lines up and something across, but are no sharp)
  const pair = flats(shapes.filter((s) => !held.has(s)), printed);
  if (pair.length === 2 && Math.abs(boxOf(pair[0].shapes).cx - boxOf(pair[1].shapes).cx) < 2.6) takeFlats(pair);
  for (const g of lattices(shapes.filter((s) => !held.has(s)), printed)) {
    if (done && !g.whole && g.shapes.length < 3) continue;
    g.shapes.forEach((s) => held.add(s));
    // (a line gone over again)
    if (g.whole || done) {
      const more = shapes.filter((s) => !held.has(s) && s.x0 > g.box.x0 - 0.2 && s.x1 < g.box.x1 + 0.2 && s.y0 > g.box.y0 - 0.2 && s.y1 < g.box.y1 + 0.2);
      more.forEach((s) => held.add(s));
      g.shapes.push(...more);
    }
    if (g.whole || done) signs.push({ sign: g.sign, x: (g.box.x0 + g.box.x1) / 2, x1: g.box.x1, y: g.y, strokes: g.shapes.map((s) => s.stroke), margin: 9, other: null });
    else {
      waiting.push(...g.shapes.map((s) => s.stroke));
      halves.push(g.shapes.map((s) => s.stroke));
    }
  }
  takeFlats(flats(shapes.filter((s) => !held.has(s)), printed));
  for (const h of hooks(shapes.filter((s) => !held.has(s)))) {
    // (a long tail is for the hooks that did not come yet)
    if (h.half && done) continue;
    h.shapes.forEach((s) => held.add(s));
    if (h.half) waiting.push(...h.shapes.map((s) => s.stroke));
    else items.push({ type: 'rest', x: boxOf(h.shapes).cx, base: h.base, dots: 0, strokes: h.shapes.map((s) => s.stroke) });
  }
  for (const cluster of clusters(shapes.filter((s) => !held.has(s)))) {
    const box = boxOf(cluster);
    const around = printed.filter((p) => p.x > box.x0 - 2.2 && p.x < box.x1 + 2.2);
    const { chosen, notes, cost, others } = solve(cluster, around, heads);
    for (const h of chosen) {
      const of = [...h.strokes];
      const b = boxOf(h.shapes);
      // (a box, or a scribble as wide as one, is no head: only whether it hangs or sits is to be told)
      const boxed = (h.glyph === 'rest1' || h.glyph === 'rest2') && h.shapes.length === 1 && (squared(h.shapes[0]) || h.shapes[0].rounds > 1.6 || (b.w > 2 * b.h && h.shapes[0].gap > 0.3));
      const margin = Math.min(h.second ? h.second.cost - h.cost : 9, boxed ? 9 : others(h) - cost) - Math.max(0, h.cost - 1) * 0.5;
      const base = h.glyph === 'sharp2' ? undefined : RESTS[h.glyph];
      if (base) {
        const rest: ReadRest = { type: 'rest', x: b.cx, base, dots: 0, strokes: of };
        const other = h.second && RESTS[h.second.glyph];
        margins.set(rest, { margin, choices: [rest, ...(other ? [{ ...rest, base: other }] : [])] });
        items.push(rest);
      } else {
        const y = h.glyph === 'flat' ? b.y1 - 0.55 * Math.min(1.2, b.h / 2.5) : b.cy;
        signs.push({ sign: h.glyph as Sign, x: b.cx, x1: b.x1, y, strokes: of, margin, other: h.second && h.second.cost - h.cost < SURE && !h.second.glyph.startsWith('rest') ? (h.second.glyph as Sign) : null, like: h.glyph !== 'sharp2' });
      }
    }
    dots.push(...notes.dots);
    arcs.push(...notes.arcs);
    waiting.push(...notes.waiting.map((s) => s.stroke));
    const groups = new Map<number, number>();
    for (const stem of notes.stems) {
      const { beams: over_, extra, heads, printed: of } = stem;
      const levels = over_.length + extra.length;
      const used = [...new Set([...(stem.s ? [stem.s.stroke] : []), ...heads.map((h) => h.s.stroke), ...extra.map((e) => e.s.stroke), ...over_.map((s) => s.stroke)])];
      let beam: number | undefined;
      if (over_.length) {
        if (!groups.has(stem.group)) groups.set(stem.group, (beams += 1));
        beam = groups.get(stem.group);
      }
      const open = heads.length ? heads.reduce((a, h) => a + h.look.open, 0) / heads.length : 0;
      const hollow = levels ? false : heads.length ? open > 0.5 : of?.base === 1;
      const had = of && of.base > 4 ? Math.log2(of.base) - 2 : 0;
      const base = (hollow ? 2 : 4 * 2 ** Math.min(3, levels + (of?.stem && !over_.length ? had : 0))) as Base;
      const note: ReadNote = {
        type: 'note',
        x: of ? of.x : heads.reduce((a, h) => a + h.s.cx, 0) / heads.length,
        heads: of ? [] : heads.map((h) => ({ y: h.s.cy })).sort((a, b) => a.y - b.y),
        base, dots: 0, up: stem.up, beam, strokes: used, ...(of ? { printed: of.id } : {}),
      };
      const choices: ReadNote[] = [note];
      let margin = Math.min(9, stem.margin);
      if (levels > 3) margin = 0;
      // Hollow or filled in: how far from the middle
      if (heads.length && !levels) {
        const m = Math.abs(open - 0.5) * 2.2;
        if (m < SURE) choices.push({ ...note, base: hollow ? 4 : 2 });
        margin = Math.min(margin, m);
      } else if (levels && open > 0.7) {
        // (not painted, with a flag: a half note has none, unless the flag is hardly one)
        choices.push({ ...note, base: 2, beam: undefined });
        if (!over_.length && extra.every((e) => e.cost > 0.6)) margin = Math.min(margin, 0.2);
      }
      const worst = extra.reduce((a, e) => Math.max(a, e.cost), 0);
      if (worst > 1) {
        choices.push({ ...note, base: (note.base / 2) as Base });
        margin = Math.min(margin, 1.35 - worst);
      }
      margins.set(note, { margin, choices });
      items.push(note);
    }
    // Hollow heads one over the other are a chord of whole notes
    const wholes = [...notes.wholes].sort((a, b) => a.s.cx - b.s.cx);
    while (wholes.length) {
      const first = wholes.shift()!;
      const heads = [first, ...wholes.filter((w) => Math.abs(w.s.cx - first.s.cx) < 0.8)];
      heads.slice(1).forEach((w) => wholes.splice(wholes.indexOf(w), 1));
      const note: ReadNote = { type: 'note', x: first.s.cx, heads: heads.map((h) => ({ y: h.s.cy })).sort((a, b) => a.y - b.y), base: 1, dots: 0, up: false, strokes: heads.map((h) => h.s.stroke) };
      margins.set(note, { margin: Math.min(...heads.map((h) => (h.look.open - 0.5) * 2.2 + 0.1)) - Math.max(0, first.look.cost - 0.5), choices: [note] });
      items.push(note);
    }
    const added = new Map<Printed, Shape[]>();
    for (const { s, to } of notes.added) added.set(to, [...(added.get(to) ?? []), s]);
    for (const [p, heads] of added) {
      const note = items.find((i): i is ReadNote => i.type === 'note' && i.printed === p.id);
      const more = heads.map((s) => ({ y: s.cy }));
      if (note) {
        note.heads.push(...more);
        note.strokes.push(...heads.map((s) => s.stroke));
      } else items.push({ type: 'note', x: p.x, heads: more, base: p.base, dots: 0, up: p.up, strokes: heads.map((s) => s.stroke), printed: p.id });
    }
    // Ledger lines go with the note they are at
    for (const s of notes.ledgers) {
      const note = items.find((i): i is ReadNote => i.type === 'note' && Math.abs(i.x - s.cx) < 1.4);
      if (note) note.strokes.push(s.stroke);
      else waiting.push(s.stroke);
    }
    // Something it could not place, at a note it did: that note is not sure either
    const lost = [...notes.unread, ...notes.waiting];
    for (const item of items) {
      if (item.type !== 'note' || !margins.has(item)) continue;
      const mine = cluster.filter((s) => item.strokes.includes(s.stroke));
      if (!mine.length) continue;
      const at = lost.filter((s) => !item.strokes.includes(s.stroke) && mine.some((o) => near(o, s) < (item.base === 1 && isStem(s) ? 0.8 : 0.3)));
      if (!at.length) continue;
      item.strokes.push(...at.map((s) => s.stroke));
      const m = margins.get(item)!;
      m.margin = 0;
      m.odd = [...(m.odd ?? []), ...at.map((s) => s.stroke)];
      for (const s of at) {
        if (notes.unread.includes(s)) notes.unread.splice(notes.unread.indexOf(s), 1);
        while (waiting.includes(s.stroke)) waiting.splice(waiting.indexOf(s.stroke), 1);
      }
    }
    for (const id of new Set(notes.unread.map((s) => s.stroke))) doubt([id], []);
  }

  // (from left to right, as they were read cluster by cluster)
  items.sort((a, b) => (a as ReadNote).x - (b as ReadNote).x);
  // Whole notes one over the other, not near enough to be one cluster, are a chord too
  const single = items.filter((i): i is ReadNote => i.type === 'note' && i.base === 1 && i.printed === undefined);
  for (const a of single) {
    if (!items.includes(a)) continue;
    for (const b of single) {
      if (a === b || !items.includes(b) || Math.abs(a.x - b.x) > 0.8) continue;
      a.heads.push(...b.heads);
      a.heads.sort((m, n) => m.y - n.y);
      a.strokes.push(...b.strokes);
      margins.set(a, { margin: Math.min(margins.get(a)?.margin ?? 9, margins.get(b)?.margin ?? 9), choices: [a] });
      items.splice(items.indexOf(b), 1);
    }
  }

  const notesRead = () => items.filter((i): i is ReadNote => i.type === 'note');
  /** A printed chord as an item that changes it */
  const change = (p: Printed): ReadNote => {
    const known = notesRead().find((n) => n.printed === p.id);
    if (known) return known;
    const note: ReadNote = { type: 'note', x: p.x, heads: [], base: p.base, dots: 0, up: p.up, strokes: [], printed: p.id };
    items.push(note);
    return note;
  };

  for (const id of lines) {
    const s = shapes.find((o) => o.stroke === id)!;
    const note = notesRead().filter((n) => Math.abs(n.x - s.cx) < 1.6).sort((m, n) => Math.abs(m.x - s.cx) - Math.abs(n.x - s.cx))[0];
    if (note) note.strokes.push(id);
    else waiting.push(id);
  }

  // The accidentals: at the left of a head, at its height; and farther, when there is one note only it can be of
  for (const sign of signs) {
    // (`written`: by a written note, one that is only like its picture may be the first strokes of another, and waits)
    const at = (x: number, y: number, put: () => ReadNote, written = false) => ({ dx: x - sign.x, dy: Math.abs(y - sign.y), x, y, put, written });
    const all = [
      ...notesRead().flatMap((n) => n.heads.map((h) => at(n.x, h.y, () => ((h.sign = h.sign === 'flat' && sign.sign === 'flat' ? 'flat2' : sign.sign), n)))),
      ...printed.flatMap((p) => p.heads.map((y) => at(p.x, y, () => {
        const n = change(p);
        const had = n.heads.find((h) => h.y === y && h.sign);
        if (had) had.sign = had.sign === 'flat' && sign.sign === 'flat' ? 'flat2' : sign.sign;
        else n.heads.push({ y, sign: sign.sign });
        return n;
      }, true))),
    ];
    const cost = (o: { dx: number; dy: number }): number => o.dx * 0.5 + o.dy;
    let [best = null] = all.filter((o) => o.dx > 0.45 && o.dx < 3.6 && o.dy < 0.95).sort((m, n) => cost(m) - cost(n)) as ((typeof all)[0] | null)[];
    if (!best) {
      const right = all.filter((o) => o.dx > 0.25 && o.dx < 5 && o.dy < 2.1).sort((m, n) => m.dx - n.dx);
      // (a head with a sign already is there twice: as printed, and as what changes)
      const column = right.filter((o) => o.x - right[0].x < 0.6).filter((o, i, all_) => all_.findIndex((q) => Math.abs(q.y - o.y) < 0.2) === i).sort((m, n) => m.dy - n.dy);
      if (column.length === 1 || (column.length > 1 && column[1].dy - column[0].dy > 0.6)) [best] = column;
    }
    if (!best) {
      waiting.push(...sign.strokes);
      continue;
    }
    if (sign.like && !done && best.written) {
      waiting.push(...sign.strokes);
      continue;
    }
    const note = best.put();
    note.strokes.push(...sign.strokes);
    const known = margins.get(note);
    if (sign.margin < SURE) {
      const signs2 = (['sharp', 'natural', 'flat', 'sharp2'] as Sign[]).filter((s) => s === sign.sign || s === sign.other);
      const choices = signs2.map((s) => ({ ...note, heads: note.heads.map((h) => (h.sign === sign.sign ? { ...h, sign: s } : h)) }));
      margins.set(note, { margin: Math.min(sign.margin, known?.margin ?? 9), choices: choices.sort((a) => (a.heads.some((h) => h.sign === sign.sign) ? -1 : 1)) });
    }
  }

  // The dots: at the right of a head or a rest
  const dotted = new Map<ReadItem, number[]>();
  for (const s of dots) {
    let best: { cost: number; put: () => ReadNote | ReadRest } | null = null;
    const see = (dx: number, dy: number, put: () => ReadNote | ReadRest): void => {
      if (dx < 0.35 || dx > 2.4 || dy > 0.85) return;
      const cost = dx * 0.6 + dy;
      if (!best || cost < best.cost) best = { cost, put };
    };
    for (const n of notesRead()) for (const h of n.heads) see(s.cx - n.x, Math.abs(s.cy - h.y), () => n);
    for (const p of printed) for (const y of p.heads) see(s.cx - p.x, Math.abs(s.cy - y), () => change(p));
    for (const r of items) if (r.type === 'rest') see(s.cx - r.x - 0.15, Math.max(0, Math.abs(s.cy - 1.75) - 0.6), () => r);
    const to = best as { put: () => ReadNote | ReadRest } | null;
    if (!to) {
      doubt([s.stroke], []);
      continue;
    }
    const item = to.put();
    item.strokes.push(s.stroke);
    dotted.set(item, [...(dotted.get(item) ?? []), s.cy]);
  }
  for (const [item, ys] of dotted) {
    // One dot for each head of a chord is one dot
    ys.sort((a, b) => a - b);
    const rows = ys.filter((y, i) => i > 0 && y - ys[i - 1] < 0.35).length;
    const it = item as ReadNote | ReadRest;
    it.dots = 1;
    for (const choice of margins.get(it)?.choices ?? []) choice.dots = 1;
    if (rows) margins.set(it, { margin: 0, choices: [it] });
  }

  // The arcs: from a note to another. Their ends are near the heads or the ends of the stems, on either side; nobody aims well
  for (const s of arcs) {
    const [a, b] = s.pts[0].x <= s.pts[s.pts.length - 1].x ? [s.pts[0], s.pts[s.pts.length - 1]] : [s.pts[s.pts.length - 1], s.pts[0]];
    type End = { x: number; ys: number[]; tip: number; ref: { item?: number; printed?: number } };
    const tipOf = (n: ReadNote): number => (n.up ? Math.min(...n.heads.map((h) => h.y)) - 3 : Math.max(...n.heads.map((h) => h.y)) + 3);
    const all: End[] = [
      ...items.flatMap((n, item) => (n.type === 'note' && n.printed === undefined ? [{ x: n.x, ys: n.heads.map((h) => h.y), tip: n.base === 1 ? n.heads[0].y : tipOf(n), ref: { item } }] : [])),
      ...printed.map((p) => ({ x: p.x, ys: p.heads, tip: p.stem?.tip ?? p.heads[0], ref: { printed: p.id } })),
    ].sort((m, n) => m.x - n.x);
    const off = (n: End, y: number): number => Math.max(0, Math.min(n.tip, ...n.ys) - y, y - Math.max(n.tip, ...n.ys));
    // (an end that stops short, inside, is as much of the note as one that goes past it)
    const cost = (n: End, p: Pt, side: number): number => {
      const dx = (p.x - n.x) * side;
      return (dx > 0 ? dx * 0.8 : -dx) + off(n, p.y) * 0.45;
    };
    const pick = (p: Pt, side: number): End | undefined =>
      all.filter((n) => (p.x - n.x) * side < 1.9 && (p.x - n.x) * side > -1.3 && off(n, p.y) < 2.6).sort((m, n) => cost(m, p, side) - cost(n, p, side))[0];
    const from = pick(a, 1);
    const to = pick(b, -1);
    if (!from || !to || to.x - from.x < 0.5) {
      waiting.push(s.stroke);
      continue;
    }
    const next = all[all.indexOf(from) + 1] === to;
    const y = next ? from.ys.map(snap).filter((h) => to.ys.some((o) => snap(o) === h)).sort((m, n) => Math.abs(m - a.y) - Math.abs(n - a.y))[0] : undefined;
    items.push({ type: y === undefined ? 'slur' : 'tie', from: from.ref, to: to.ref, y: y ?? snap(from.ys[0]), strokes: [s.stroke] });
  }

  // What it is not sure of leaves the reading and is asked, with every note under the same beam
  const asked = new Set<ReadItem>();
  /** What waits only for the answer about its notes: there is nothing to say of it */
  const later = new Set<number>();
  // A whole note with nothing beside it, and not lying where the rests that are a box go
  const alone = (item: ReadItem): boolean => {
    if (item.type !== 'note' || item.base !== 1) return false;
    const b = boxOf(shapes.filter((s) => item.strokes.includes(s.stroke)));
    return !(b.w > 1.5 * b.h && Math.abs(b.cy - 1.5) < 0.6) && !shapes.some((s) => !item.strokes.includes(s.stroke) && gapOf(boxOf([s]), b) < 1);
  };
  for (const item of items) {
    const m = margins.get(item);
    if (!m || m.margin >= SURE || asked.has(item)) continue;
    // (one answer only is no question)
    if (m.choices.length === 1 && !m.odd && m.margin > (alone(item) ? 0 : 0.33)) continue;
    const it = item as ReadNote | ReadRest;
    const mates = it.type === 'note' && it.beam !== undefined ? items.filter((o) => o.type === 'note' && o.beam === it.beam) : [it];
    mates.forEach((o) => asked.add(o));
    // (the one of them it is least sure of is asked about, and the others are written with the answer)
    const least = mates.reduce((a, o) => ((margins.get(o)?.margin ?? 9) < (margins.get(a)?.margin ?? 9) ? o : a), it) as ReadNote;
    const { choices, odd } = margins.get(least)!;
    if (mates.length > 1) doubt(mates.flatMap((o) => o.strokes), choices, { odd: odd ?? least.strokes.filter((id) => !mates.some((o) => o !== least && o.strokes.includes(id))), mates: mates.filter((o) => o !== least) as ReadNote[], sure: !odd });
    else doubt(it.strokes, choices, { odd });
  }
  // Something not read right before a note, as tall as an accidental: the note waits for the answer with it
  for (const d of [...doubts]) {
    if (d.choices.length) continue;
    const mine = shapes.filter((s) => d.strokes.includes(s.stroke));
    const box = boxOf(mine);
    if (box.h < 1.5 || box.h > 4.4 || box.w > 2) continue;
    const note = notesRead().find((n) => !asked.has(n) && n.printed === undefined && n.beam === undefined && n.heads.some((h) => n.x - box.cx > 0.6 && n.x - box.cx < 2.8 && Math.abs(h.y - box.cy) < 1));
    if (!note) continue;
    const head = note.heads.reduce((a, b) => (Math.abs(b.y - box.cy) < Math.abs(a.y - box.cy) ? b : a));
    const strokes = [...note.strokes, ...d.strokes];
    const guess = signOf(mine).map((g) => g.glyph).filter((g) => !g.startsWith('rest')) as Sign[];
    asked.add(note);
    doubts.splice(doubts.indexOf(d), 1);
    doubt(strokes, [...guess.slice(0, 2), undefined].map((sign) => ({ ...note, strokes, heads: note.heads.map((h) => (h === head ? { ...h, sign } : h)) })));
  }
  if (!done) hold();
  if (asked.size) {
    // (a tie to a note that is asked waits for the answer)
    const { items: kept, later: arcs } = without(items, asked);
    waiting.push(...arcs);
    arcs.forEach((id) => later.add(id));
    return { items: kept, doubts, waiting: [...new Set(waiting)], waits: waits() };
  }
  return { items, doubts, waiting: [...new Set(waiting)], waits: waits() };

  /** Right before a written note, what looks like one more note or rest is most likely an accidental half drawn: it waits
   *  until the hand is still. (A natural starts as a stem with its head, a flat as a half note.) */
  function hold(): void {
    const half = (strokes: number[]): boolean => {
      const b = boxOf(shapes.filter((s) => strokes.includes(s.stroke)));
      return b.w < 3 && b.h < 5.5 && printed.some((p) => p.x - b.cx > 0.6 && p.x - b.x1 < 3.4 && p.heads.some((y) => y > b.y0 - 1 && y < b.y1 + 1));
    };
    // A dash at the side of a stem where no head goes is as much the start of a natural, or of a rest of two hooks
    const start = (item: ReadNote | ReadRest): boolean => {
      if (item.type !== 'note' || item.base !== 4 || item.beam !== undefined || item.printed !== undefined || item.strokes.length !== 2) return false;
      const mine = shapes.filter((s) => item.strokes.includes(s.stroke)).sort((a, b) => b.h - a.h);
      const [line, dash] = mine;
      if (mine.length !== 2 || dash.straight < 0.8 || line.angle < 45) return false;
      const x = xAt(line, dash.cy);
      return item.up ? dash.cx > x + 0.2 && line.L < 2.7 : dash.cx < x - 0.2 && line.rises && Math.abs(line.cy - 1.75) < 1.3;
    };
    const gone = new Set<number>();
    for (const item of items) {
      if (item.type === 'tie' || item.type === 'slur' || asked.has(item) || !item.strokes.length || !(half(item.strokes) || start(item))) continue;
      if (item.type === 'note' && (item.beam !== undefined || (item.printed !== undefined && item.heads.every((h) => h.sign)))) continue;
      asked.add(item);
      item.strokes.forEach((id) => gone.add(id));
    }
    for (const d of [...doubts]) if (half(d.strokes)) {
      doubts.splice(doubts.indexOf(d), 1);
      d.strokes.forEach((id) => gone.add(id));
    }
    waiting.push(...gone);
  }
  /** What waits, together when it is near and lacks the same */
  function waits(): Waiting[] {
    const out: Waiting[] = [];
    const left = new Set(waiting.filter((id) => !later.has(id)));
    // (an accidental or an arc by a note not finished waits with it)
    const unfinished = shapes.filter((s) => (left.has(s.stroke) || doubts.some((d) => d.strokes.includes(s.stroke))) && ['head', 'stem'].includes(missOf(s)) && !signs.some((g) => g.strokes.includes(s.stroke)));
    for (const { sign, strokes, x, y } of signs) {
      if (!strokes.every((id) => left.has(id))) continue;
      if (unfinished.some((s) => s.cx > x + 0.3 && s.cx < x + 4 && s.y0 < y + 1.5 && s.y1 > y - 1.5)) {
        strokes.forEach((id) => left.delete(id));
        continue;
      }
      out.push({ strokes, why: 'sign', sign });
      strokes.forEach((id) => left.delete(id));
    }
    for (const half of halves) {
      out.push({ strokes: half, why: 'sign', sign: 'sharp' });
      half.forEach((id) => left.delete(id));
    }
    for (const s of shapes) {
      if (!left.has(s.stroke)) continue;
      const why = missOf(s);
      if (why === 'arc' && [s.pts[0], s.pts[s.pts.length - 1]].some((p) => unfinished.some((o) => Math.abs(o.cx - p.x) < 1.6 && o.y0 < p.y + 2.5 && o.y1 > p.y - 2.5))) continue;
      const known = out.find((w) => w.why === why && !w.sign && shapes.some((o) => w.strokes.includes(o.stroke) && near(o, s) < 1.2));
      if (known) known.strokes.push(s.stroke);
      else out.push({ strokes: [s.stroke], why });
    }
    return out;
  }
}
