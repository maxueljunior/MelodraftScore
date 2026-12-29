// How well the reader did: what was written against what it read, item by item (docs/CANETA.md, "Como provar").
import { readInk, snap, type ReadNote, type ReadRest, type Reading } from '../../leve/src/ink/inkRead';
import type { Pt } from '../../leve/src/ink/inkShapes';
import type { Truth } from './hands';

/** The name of what an item is, whatever its height: what the counts are by */
export function nameOf(t: Truth): string {
  if (t.type === 'rest') return `rest 1/${t.base}${t.dots ? '.' : ''}`;
  return `${t.heads.length > 1 ? 'chord' : 'note'} 1/${t.base}${t.dots ? '.' : ''}${t.beam !== undefined ? ' beamed' : ''}${t.acc?.[0] ? ` ${t.acc[0]}` : ''}`;
}
const say = (t: Truth): string =>
  t.type === 'rest' ? `r${t.base}${'.'.repeat(t.dots)}` : `n${t.base}${'.'.repeat(t.dots)}[${t.heads.map((y, i) => `${y}${t.acc?.[i] ?? ''}`).join(',')}]`;
const sayRead = (t: ReadNote | ReadRest): string =>
  t.type === 'rest' ? `r${t.base}${'.'.repeat(t.dots)}` : `n${t.base}${'.'.repeat(t.dots)}[${t.heads.map((h) => `${snap(h.y)}${h.sign ?? ''}`).join(',')}]`;

export interface Count {
  right: number;
  wrong: number;
  asked: number;
}
export interface Result {
  counts: Map<string, Count>;
  errors: string[];
  ties: Count;
  slurs: Count;
  reading: Reading;
}

/** `strokes` were written from `truth`, which gives each item's x: an item read is of the nearest one written. */
export function check(truth: Truth[], strokes: Pt[][], arcs: { from: Truth; to: Truth }[] = []): Result {
  const reading = readInk(strokes.map((points, id) => ({ id, points })));
  const counts = new Map<string, Count>();
  const errors: string[] = [];
  const read = reading.items.filter((i): i is ReadNote | ReadRest => i.type !== 'tie' && i.type !== 'slur');
  const taken = new Set<ReadNote | ReadRest>();
  for (const t of truth) {
    const name = nameOf(t);
    const count = counts.get(name) ?? { right: 0, wrong: 0, asked: 0 };
    counts.set(name, count);
    const near = read.filter((r) => !taken.has(r) && Math.abs(r.x - t.x) < 0.95).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
    if (!near) {
      count.asked += 1;
      continue;
    }
    taken.add(near);
    if (say(t) === sayRead(near)) count.right += 1;
    else {
      count.wrong += 1;
      errors.push(`${say(t)} read as ${sayRead(near)}`);
    }
  }
  // Something read where nothing was written is an error of its own
  for (const r of read) {
    if (taken.has(r)) continue;
    const count = counts.get('nothing') ?? { right: 0, wrong: 0, asked: 0 };
    counts.set('nothing', count);
    count.wrong += 1;
    errors.push(`nothing read as ${sayRead(r)}`);
  }
  const ties: Count = { right: 0, wrong: 0, asked: 0 };
  const wanted = truth.filter((t) => t.type === 'note' && t.tie).length;
  const got = reading.items.filter((i) => i.type === 'tie').length;
  ties.right = Math.min(wanted, got);
  ties.wrong = Math.max(0, got - wanted);
  ties.asked = Math.max(0, wanted - got);
  // Slurs, from the note to the note they were drawn for
  const slurs: Count = { right: 0, wrong: 0, asked: 0 };
  const read2 = reading.items.filter((i) => i.type === 'slur');
  const at = (ref: { item?: number }): number => (reading.items[ref.item!] as ReadNote).x;
  for (const s of read2) {
    if (arcs.some((a) => Math.abs(at(s.from) - a.from.x) < 0.95 && Math.abs(at(s.to) - a.to.x) < 0.95)) slurs.right += 1;
    else {
      slurs.wrong += 1;
      errors.push('slur from or to another note');
    }
  }
  slurs.asked = Math.max(0, arcs.length - read2.length);
  return { counts, errors, ties, slurs, reading };
}
