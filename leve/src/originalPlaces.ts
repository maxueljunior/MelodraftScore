// The original next to the score (item L23n of docs/LEVE.md): where each measure is in the photo or the PDF the score
// was converted from. The converter writes the position of each note in the image, <!-- imgpos: x y -->, and where each
// page begins, <!-- imgpage: page x y width height --> (tools/leve/conversao/servico/homr_patch.py, L23n): the page's
// number from 0, the corner of the crop its positions count from, and the size of the whole page as it was drawn (zeros
// for an image). Since item L23n2, also where the barline that ends each measure is, <!-- imgbar: x y -->, when homr saw it
// in the image. From them: the systems, the measures' columns in each, and the staves' bands, which follow the tilt of
// the photo. Nothing here touches the page: tests/unit/leveOriginal.test.ts.

export interface PlacePage {
  /** The size the positions of the page count in; 0 when they are the image's own pixels. */
  width: number;
  height: number;
  /** Item L23o3: how many quarters, counterclockwise, the original was turned to be read; the positions are of it turned. */
  turn?: number;
}
interface Column {
  measure: number;
  left: number;
  right: number;
}
interface Band {
  /** The band's edges at x = 0; at x they are `slope * x` lower. */
  top: number;
  bottom: number;
}
export interface System {
  page: number;
  slope: number;
  /** How the barlines lean: an edge at x is `lean * (y - level)` to the right of it at y (0 when none was seen). */
  lean: number;
  level: number;
  columns: Column[];
  /** By staff, from the top; null for a staff without notes in the system. */
  bands: (Band | null)[];
}
export interface Places {
  pages: Map<number, PlacePage>;
  systems: System[];
  measures: number;
  staves: number;
}
export type Quad = [x: number, y: number][];

interface Read {
  page: number;
  first: boolean;
  /** By staff: the notes' positions. */
  notes: Map<number, [number, number][]>;
  /** The barline that ends it, in each staff or brace where it was seen (item L23n2). */
  bars: [number, number][];
  /** Of a rest of many measures, after its first: the same place in the original (item L44b). */
  joined?: boolean;
}

const TOKEN =
  /<part\s|<measure[\s>]|<print\b[^>]*\bnew-(?:system|page)="yes"|<staves>\s*(\d+)|<note\b|<staff>\s*(\d+)|<!--\s*imgpos:\s*(-?\d+),?\s*(-?\d+)\s*-->|<!--\s*imgpage:\s*(\d+) (-?\d+) (-?\d+) (\d+) (\d+)\s*-->|<!--\s*imgturn:\s*([1-3])\s*-->|<multiple-rest>\s*(\d+)|<!--\s*imgbar:\s*(-?\d+),?\s*(-?\d+)\s*-->/g;

/** The places in a converted score, or null when it says none that can be trusted: a score of several images or of a
 *  PDF whose converter did not say where the pages begin (`single` is false then). */
export function readPlaces(xml: string, single: boolean): Places | null {
  const measures: Read[] = [];
  const pages = new Map<number, PlacePage>();
  let base = 0;
  let staves = 0;
  let at = -1;
  let staff = 1;
  let origin = { page: 0, x: 0, y: 0 };
  let marked = false;
  let any = false;
  /** The rests of many measures: the first one and how many. */
  const long: [number, number][] = [];
  for (const m of xml.matchAll(TOKEN)) {
    const token = m[0];
    if (token.startsWith('<part')) {
      base += staves;
      staves = 1;
      at = -1;
      staff = 1;
      origin = { page: 0, x: 0, y: 0 };
    } else if (token.startsWith('<measure')) {
      at += 1;
      measures[at] ??= { page: origin.page, first: at === 0, notes: new Map(), bars: [] };
    } else if (at < 0) continue;
    else if (token.startsWith('<print')) measures[at].first = true;
    else if (m[1]) staves = Math.max(staves, Number(m[1]));
    else if (token === '<note') staff = 1;
    else if (m[2]) staff = Number(m[2]);
    else if (m[3]) {
      any = true;
      const { notes } = measures[at];
      const key = base + staff - 1;
      if (!notes.has(key)) notes.set(key, []);
      notes.get(key)!.push([Number(m[3]) + origin.x, Number(m[4]) + origin.y]);
    } else if (m[5]) {
      marked = true;
      origin = { page: Number(m[5]), x: Number(m[6]), y: Number(m[7]) };
      pages.set(origin.page, { width: Number(m[8]), height: Number(m[9]) });
      measures[at].page = origin.page;
      measures[at].first = true;
    } else if (m[10]) pages.get(origin.page)!.turn = Number(m[10]);
    else if (m[11]) long.push([at, Number(m[11])]);
    else if (m[12]) measures[at].bars.push([Number(m[12]) + origin.x, Number(m[13]) + origin.y]);
  }
  for (const [first, count] of long) {
    // (another part may play there)
    const rest = measures.slice(first, first + count);
    if (rest.every(({ notes }, i) => !notes.size && (!i || !rest[i].first))) {
      for (const measure of rest.slice(1)) {
        measure.joined = true;
        rest[0].bars.push(...measure.bars);
      }
    }
  }
  if (!any || (!marked && !single)) return null;
  if (!marked) pages.set(0, { width: 0, height: 0 });
  const count = base + staves;
  const systems: System[] = [];
  for (let i = 0; i < measures.length; ) {
    let end = i + 1;
    while (end < measures.length && !measures[end].first) end += 1;
    const system = place(measures.slice(i, end), i, count);
    if (system) systems.push(system);
    i = end;
  }
  return { pages, systems, measures: measures.length, staves: count };
}

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

/** The tilt of a system: one line for every staff, each about its own middle. */
function tilt(staves: [number, number][][], most: number): number {
  let xy = 0;
  let xx = 0;
  for (const points of staves) {
    const mx = points.reduce((sum, [x]) => sum + x, 0) / points.length;
    const my = points.reduce((sum, [, y]) => sum + y, 0) / points.length;
    for (const [x, y] of points) {
      xy += (x - mx) * (y - my);
      xx += (x - mx) ** 2;
    }
  }
  return xx > 0 ? Math.max(-most, Math.min(most, xy / xx)) : 0;
}

/** Where the notes up to a measure end and the next ones begin: the gap between two notes with the fewest on the wrong
 *  side, since a position in a few dozen is that of another note; of several, the widest. */
function between(before: number[], after: number[]): [number, number] {
  const all = [...before.map((x) => ({ x, late: 0 })), ...after.map((x) => ({ x, late: 1 }))].sort((a, b) => a.x - b.x);
  let wrong = before.length;
  let best = { wrong: Infinity, low: 0, high: 0 };
  for (let i = 0; i + 1 < all.length; i += 1) {
    wrong += all[i].late ? 1 : -1;
    const [low, high] = [all[i].x, all[i + 1].x];
    if (wrong < best.wrong || (wrong === best.wrong && high - low > best.high - best.low)) best = { wrong, low, high };
  }
  return [best.low, best.high];
}

/** Where most staves begin a measure that has notes. */
function begin({ notes }: Read): number {
  const firsts = [...notes.values()].map(([[x]]) => x).sort((p, q) => p - q);
  return firsts[(firsts.length - 1) >> 1];
}

/** How the barlines of a system lean, from the same one in several staves (square to the staves when none was), and the
 *  height where their places are told. */
function leaning(read: Read[], slope: number): { lean: number; level: number } {
  const ys = read.flatMap(({ bars }) => bars.map(([, y]) => y));
  const leans = read.flatMap(({ bars }) =>
    bars.flatMap(([x, y], i) => bars.slice(i + 1).filter((other) => Math.abs(other[1] - y) > 20).map((other) => (other[0] - x) / (other[1] - y))),
  );
  // (a staff that missed a barline tells of another one)
  const near = leans.filter((one) => Math.abs(one + slope) < 0.1);
  return { lean: near.length ? median(near) : -slope, level: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/** Of the places the staves give a barline, the one that most of them do; of several, the nearest to where the notes say. */
function agreed(xs: number[], expected: number, close: number): number {
  const near = (x: number) => xs.filter((other) => Math.abs(other - x) <= close);
  const best = [...xs].sort((a, b) => near(b).length - near(a).length || Math.abs(a - expected) - Math.abs(b - expected))[0];
  return median(near(best));
}

/** Puts the edges on the barlines seen in the image (item L23n2), where most staves saw each. One out of its order is left
 *  out, and the edges without one stay between their neighbours, so that none moves the measures after it. */
function onBarlines(edges: number[], read: Read[], lean: number, level: number, close: number): void {
  let seen = read.flatMap(({ bars }, i) => (bars.length ? [{ edge: i + 1, x: agreed(bars.map(([x, y]) => x - lean * (y - level)), edges[i + 1], close) }] : []));
  for (;;) {
    const wrong = seen.map((one) => seen.filter((other) => (other.edge - one.edge) * (other.x - one.x) < 0 || (other !== one && other.x === one.x)).length);
    const most = Math.max(0, ...wrong);
    if (!most) break;
    seen = seen.filter((_, k) => wrong[k] < most);
  }
  // After a rest, the notes before are far from the barline: a little before the next ones
  for (let i = 1; i < read.length; i += 1) if (!read[i - 1].notes.size && read[i].notes.size) edges[i] = begin(read[i]) - close;
  for (const { edge, x } of seen) edges[edge] = x;
  for (let k = 0; k < seen.length; k += 1) {
    const from = seen[k - 1];
    const to = seen[k];
    const first = from ? from.edge + 1 : 0;
    const between = edges.slice(first, to.edge);
    if (from && between.some((x) => x <= from.x || x >= to.x)) {
      between.forEach((_, i) => (edges[first + i] = from.x + ((to.x - from.x) * (i + 1)) / (between.length + 1)));
    } else if (!from) for (let i = to.edge - 1; i >= 0; i -= 1) edges[i] = Math.min(edges[i], edges[i + 1]);
  }
  const end = seen.at(-1)?.edge ?? edges.length;
  for (let i = end + 1; i < edges.length; i += 1) edges[i] = Math.max(edges[i], edges[i - 1]);
}

/** A system: its measures from `from`, their columns between the notes, and the staves' bands. */
function place(all: Read[], from: number, staves: number): System | null {
  const read = all.filter(({ joined }) => !joined);
  const across = read.map(({ notes }) => [...notes.values()].flat().map(([x]) => x));
  const known = across.flatMap((xs, i) => (xs.length ? [i] : []));
  if (!known.length) return null;

  // The staves' bands, from their notes; the positions far from their staff are left out
  let byStaff = Array.from({ length: staves }, (_, s) => read.flatMap(({ notes }) => notes.get(s) ?? []));
  // (one measure's notes say the melody's direction, not the tilt)
  const barred = read.some(({ bars }) => bars.length);
  // (no photo that is read leans more than this; the barlines say so surely, item L23n2)
  const most = barred ? 0.27 : 0.12;
  let slope = known.length > 1 ? tilt(byStaff, most) : 0;
  const levels = byStaff.map((points) => median(points.map(([x, y]) => y - slope * x)));
  const used = levels.filter((_, s) => byStaff[s].length);
  const apart = median(used.slice(1).map((y, i) => Math.abs(y - used[i])));
  if (apart) {
    byStaff = byStaff.map((points, s) => points.filter(([x, y]) => Math.abs(y - slope * x - levels[s]) < apart * 0.8));
    if (known.length > 1) slope = tilt(byStaff, most);
  }
  const xs = across.flat();
  const width = Math.max(1, Math.max(...xs) - Math.min(...xs));
  const pad = Math.max(8, apart ? apart * 0.22 : width * 0.02);
  const bands = byStaff.map((points): Band | null => {
    if (!points.length) return null;
    const ys = points.map(([x, y]) => y - slope * x);
    return { top: Math.min(...ys) - pad, bottom: Math.max(...ys) + pad };
  });
  // (two staves' bands meet half way between their notes)
  let above: Band | null = null;
  for (const band of bands) {
    if (above && band && above.bottom > band.top) above.bottom = band.top = (above.bottom + band.top) / 2;
    above = band ?? above;
  }

  // The barlines: between the last notes of a measure and the first of the next; the measures without a position between
  // them share what is left
  const edges: number[] = [];
  const gaps: number[] = [];
  for (let k = 0; k + 1 < known.length; k += 1) {
    const [a, b] = [known[k], known[k + 1]];
    const [low, high] = between(across.slice(0, a + 1).flat(), across.slice(b).flat());
    // (a barline is close to the note after it, and far from a long one before it: a little before where most staves
    // begin the measure, since one position in a few is off; measured in L23o)
    if (b === a + 1) {
      edges[b] = Math.max((low + high) / 2, begin(read[b]) - pad / 2);
    }
    else for (let i = a; i < b; i += 1) edges[i + 1] = low + ((high - low) * (i - a + 0.5)) / (b - a);
    if (b === a + 1) gaps.push((high - low) / 2);
  }
  const margin = Math.max(pad, median(gaps));
  const mean = width / known.length;
  const last = known.at(-1)!;
  edges[known[0]] = Math.min(...xs) - margin;
  for (let i = known[0] - 1; i >= 0; i -= 1) edges[i] = edges[i + 1] - mean;
  edges[last + 1] = Math.max(...xs) + margin;
  for (let i = last + 2; i <= read.length; i += 1) edges[i] = edges[i - 1] + mean;
  const { lean, level } = barred ? leaning(read, slope) : { lean: 0, level: 0 };
  if (barred) onBarlines(edges, read, lean, level, pad / 2);
  for (let i = 1; i <= read.length; i += 1) edges[i] = Math.max(edges[i], edges[i - 1]);
  let at = -1;
  const columns = all.map(({ joined }, i) => {
    if (!joined) at += 1;
    return { measure: from + i, left: edges[at], right: edges[at + 1] };
  });
  return { page: read[0].page, slope, lean, level, columns, bands };
}

/** The shapes that mark a measure: one for the staves asked that follow each other (all of them without `staves`). */
export function shapesOf(places: Places, measure: number, staves?: ReadonlySet<number>): { page: number; quads: Quad[] } | null {
  for (const system of places.systems) {
    const column = system.columns.find((c) => c.measure === measure);
    if (!column) continue;
    const runs: Band[] = [];
    let open: Band | null = null;
    system.bands.forEach((band, staff) => {
      if (staves && !staves.has(staff)) {
        open = null;
        return;
      }
      if (!band) return;
      if (open) open.bottom = band.bottom;
      else runs.push((open = { ...band }));
    });
    const { slope, lean, level } = system;
    // Where an edge (x at the level) meets a line of the staves (y at x = 0)
    const meet = (x: number, y: number): [number, number] => {
      const across = (x + lean * (y - level)) / (1 - lean * slope);
      return [across, y + slope * across];
    };
    const quads = runs.map(({ top, bottom }): Quad => [meet(column.left, top), meet(column.right, top), meet(column.right, bottom), meet(column.left, bottom)]);
    return { page: system.page, quads };
  }
  return null;
}

/** The measure and the staff at a point of a page (in its positions' size), or null away from the music. */
export function placeAt(places: Places, page: number, x: number, y: number): { measure: number; staff: number } | null {
  let best: { measure: number; staff: number } | null = null;
  let bestAway = Infinity;
  for (const system of places.systems) {
    if (system.page !== page) continue;
    const upright = x - system.lean * (y - system.level);
    const column = system.columns.find((c) => upright >= c.left && upright < c.right);
    if (!column) continue;
    const level = y - system.slope * x;
    system.bands.forEach((band, staff) => {
      if (!band) return;
      const away = Math.max(band.top - level, level - band.bottom, 0);
      if (away < bestAway && away <= (band.bottom - band.top) / 2) {
        bestAway = away;
        best = { measure: column.measure, staff };
      }
    });
  }
  return best;
}

/** Which measure of the original each measure of the score is, null for one written since. */
export type Links = (number | null)[];
/** What tells a score's measures from another's: by measure, the digits of its staves that have notes. */
export type Signature = string[];

/** The links after the score went from `before` to `after` measures long: the measures that came or went are where the
 *  two still agree on both sides, the nearest to `near` (the first measure selected before) when several places do. */
export function relink(links: Links, before: Signature, after: Signature, near: number): Links {
  const change = after.length - before.length;
  if (!change) return links;
  const shorter = change > 0 ? before : after;
  const longer = change > 0 ? after : before;
  const size = Math.abs(change);
  let head = 0;
  while (head < shorter.length && shorter[head] === longer[head]) head += 1;
  let tail = 0;
  while (tail < shorter.length && shorter[shorter.length - 1 - tail] === longer[longer.length - 1 - tail]) tail += 1;
  const low = shorter.length - tail;
  const wanted = Math.max(0, Math.min(shorter.length, near));
  const at = low <= head ? Math.max(low, Math.min(head, wanted)) : wanted;
  return change > 0
    ? [...links.slice(0, at), ...Array<null>(size).fill(null), ...links.slice(at)]
    : [...links.slice(0, at), ...links.slice(at + size)];
}

/** What follows the measures of a converted score while it is edited. */
export interface Followed {
  /** Which measure of the score as converted each measure of the score is. */
  links?: Links;
  signature?: Signature;
  /** The links by the score they were of: an undo finds its own again. */
  known: Map<string, Links>;
  /** The first measure selected, before the last change. */
  near: number;
}
/** The scores remembered for an undo. */
const KNOWN = 200;

/** The links of the score as it is now (`cells` is the Timeline's: a text per staff, a digit per measure, 1 with notes in
 *  it and 2 selected); `measures`, how many it had when it was converted. */
export function follow(followed: Followed, cells: string[], total: number, measures: number): Links {
  const digit = (row: string, m: number) => Number(row[m] ?? 0);
  const signature = Array.from({ length: total }, (_, m) => cells.map((row) => digit(row, m) & 1).join(''));
  const key = signature.join();
  followed.links ??= Array.from({ length: total }, (_, m) => (m < measures ? m : null));
  if (followed.signature && followed.signature.length !== total) {
    followed.links = followed.known.get(key) ?? relink(followed.links, followed.signature, signature, followed.near);
  }
  followed.signature = signature;
  if (!followed.known.has(key) && followed.known.size >= KNOWN) followed.known.delete(followed.known.keys().next().value!);
  followed.known.set(key, followed.links);
  const near = signature.findIndex((_, m) => cells.some((row) => digit(row, m) & 2));
  if (near >= 0) followed.near = near;
  return followed.links;
}
