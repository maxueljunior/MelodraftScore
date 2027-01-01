// Which measure of a converted score, as it was converted, each of its measures is while it is edited (items L23n, L23o
// and L42b of docs/LEVE.md): for the original beside it, the notes to check and the measures to check, all from here.
// Each state of the undo stack keeps its own (item L81): an undo or a redo finds the ones it had, and a change starts
// from the state it was done in, never from one that only looks like it. Nothing here touches the page:
// tests/unit/leveFollowed.test.ts.
import type { PartOp, TimelineData } from './protocol';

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

/** The Timeline's data, with what each measure was. */
export interface FollowedData extends TimelineData {
  links: Links;
  /** 0 while the staves are the ones it was converted with, in their order; otherwise a number for how they are now. */
  arranged: number;
}

interface State {
  /** The state it was made from. */
  from: number;
  /** As FollowedData's. */
  arranged: number;
  links?: Links;
  signature?: Signature;
  /** How many staves it has; none told while a part is shown. */
  staves?: number;
  /** The first measure selected and the last, when it was last looked at: where the change made from it was. */
  near: number;
  last: number;
  /** Where the change that made it put measures or took them, when the change says so by itself. */
  where?: number;
  /** That change makes the score longer only at its end, when it does not say. */
  grows?: boolean;
}

const UNDO = ['undo', 'redo', 'undoTo'];
const UNDO_CODES = ['action://notation/undo', 'action://notation/redo'];
/** The changes that move, add or take staves. */
const STAVES = ['scoreOrder', 'staffLinked', 'staffAdd', 'partsSet', 'layoutMove', 'layoutRemove'];

/** Where a change puts or takes measures, for the ones whose place is not the first measure selected. */
function placeOf(op: PartOp | null, { near, last }: State): number | undefined {
  if (op?.[0] !== 'edit') return undefined;
  switch (op[2]) {
    case 'insert-measures-after-selection':
      return last + 1;
    case 'insert-measures-at-start-of-score':
      return 0;
    // (the first part stays the measure it was)
    case 'split-measure':
    case 'join-measures':
      return near + 1;
    case 'append-measure':
    case 'append-measures':
    case 'del-empty-measures':
      return Infinity;
    default:
      return undefined;
  }
}
/** The changes that may put measures in the middle of the score. Any other that makes it longer wrote past its end. */
const ANYWHERE = ['insert-measure', 'insert-measures', 'plugin-run'];

export class Follower {
  /** The states of the undo stack, by their place in it. */
  private readonly stack: (number | undefined)[] = [];
  private readonly states: State[] = [{ from: -1, arranged: 0, near: 0, last: 0 }];
  private at: number;
  private seen = 0;

  /** `index`: the undo stack's place when the score was converted (PartsState). */
  constructor(index: number) {
    this.at = index;
    this.stack[index] = 0;
  }

  private add(from: number, op: PartOp | null = null): number {
    const id = this.states.length;
    const { arranged, near, last } = this.states[from];
    const where = placeOf(op, this.states[from]);
    this.states.push({ from, arranged: op && STAVES.includes(op[0]) ? id : arranged, near, last, where, grows: op?.[0] === 'edit' && !ANYWHERE.includes(op[2]) });
    return id;
  }

  /** A change was done, undone or redone, and left the undo stack at `index`. */
  step(op: PartOp | null, index: number): void {
    const now = this.stack[this.at]!;
    const back = !!op && (UNDO.includes(op[0]) || (op[0] === 'edit' && UNDO_CODES.includes(op[2])));
    if (back || index < this.at) this.stack[index] ??= this.add(now);
    else if (index > this.at) {
      // (what could be redone is gone)
      for (const gone of this.stack.splice(this.at + 1)) {
        if (gone !== undefined && gone !== this.seen) this.states[gone].links = this.states[gone].signature = undefined;
      }
      for (let i = this.at + 1; i <= index; i += 1) this.stack[i] = this.add(this.stack[i - 1]!, op);
    } else if (op?.[0] === 'edit' || op?.[0] === 'braille') this.stack[index] = this.add(now, op); // (joined to the change before)
    this.at = index;
  }

  /** What each measure is in the score as it is now; `whole`: the score is shown, not one of its parts. */
  follow(data: TimelineData, whole = true): FollowedData {
    const total = data.measures.length;
    const digit = (row: string, m: number) => Number(row[m] ?? 0);
    // (a part has other staves, so only the selection says where its measures came or went)
    let signature = Array.from({ length: total }, (_, m) => (whole ? data.cells.map((row) => digit(row, m) & 1).join('') : `part of ${total}`));
    const id = this.stack[this.at]!;
    const state = this.states[id];
    let from: State | undefined = state;
    while (from && !from.links) from = this.states[from.from];
    from ??= this.states[this.seen];
    const near = from === state ? from.near : (state.where ?? (state.grows && from.links && total > from.links.length ? Infinity : from.near));
    const links = from.links ? relink(from.links, from.signature!, signature, near) : Array.from({ length: total }, (_, m) => m);
    if (from.signature?.length === total && signature.every((one, m) => one === from.signature![m])) signature = from.signature;
    // (a state's own stay: with another length, the change that made it was not told of yet)
    if (!state.links || state.links.length === total) {
      if (whole && from.staves !== undefined && from.staves !== data.staves.length && state.staves === undefined && state.arranged === from.arranged) state.arranged = id;
      if (whole) state.staves = data.staves.length;
      else if (state.staves === undefined) state.staves = from.staves;
      Object.assign(state, { links, signature });
      const selected = signature.flatMap((_, m) => (data.cells.some((row) => digit(row, m) & 2) ? [m] : []));
      if (selected.length) Object.assign(state, { near: selected[0], last: selected.at(-1) });
      else if (from !== state) Object.assign(state, { near: from.near, last: from.last });
      this.seen = id;
    }
    return { ...data, links, arranged: state.arranged };
  }
}
