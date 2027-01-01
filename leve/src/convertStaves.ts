/** Item L80: whether a page of a PDF has staves, to tell a page of music the converter gave nothing of from a cover, an
 *  index, a page of words or a blank one, which are as they should be and are not spoken of. It looks at a drawing of the
 *  page, here on the device. A staff is five or six thin lines as far from each other, at the same height over a good part
 *  of the page: looked for in narrow strips, so that a scan a little turned or bent has them too, and notes over some of
 *  them do no harm. Its numbers were measured on pages of music, scans among them, and on covers and pages of words
 *  (docs/LEVE-REGISTRO.md, L80). Plain logic: tests/unit/leveConvertStaves.test.ts. */
import { inkOf, type Gray } from './photoCheck';

/** The width a page is drawn at to be looked at, in pixels: the lines of a full score of an orchestra are 4 apart. */
export const LOOK_WIDE = 1400;
/** How wide the strips are, in the same pixels: 28 of them on a page. */
const STRIP = 50;
/** How far apart the lines of a staff are, in pixels of that width (0.5 to 4 mm on A4). */
const [NEAREST, FARTHEST] = [3.3, 27];

interface Staff {
  /** how many lines, the height of its middle, and how far apart the lines are */
  lines: number;
  y: number;
  gap: number;
}

/** The staves in the columns from `left` to `right`. */
function stavesIn(ink: Uint8Array, w: number, h: number, left: number, right: number): Staff[] {
  const need = (right - left) * 0.85;
  const lines: number[] = [];
  let from = -1;
  for (let y = 0; y < h; y += 1) {
    let n = 0;
    // (a line a little turned goes from one row to the next)
    if (y + 1 < h) for (let x = left; x < right; x += 1) n += ink[y * w + x] | ink[(y + 1) * w + x];
    if (n >= need && from < 0) from = y;
    if (n < need && from >= 0) {
      if (y - from <= FARTHEST / 2) lines.push((from + y) / 2);
      from = -1;
    }
  }
  const out: Staff[] = [];
  for (let i = 0; i + 3 < lines.length; ) {
    // (as many as go on at the same distance: more than six are no staff, but a shade or a table)
    let to = i + 1;
    const gap = () => (lines[to] - lines[i]) / (to - i);
    while (to + 1 < lines.length && Math.abs(lines[to + 1] - lines[to] - gap()) <= Math.max(1.3, gap() * 0.15)) to += 1;
    const count = to - i + 1;
    if (count >= 4 && count <= 6 && gap() >= NEAREST && gap() <= FARTHEST) out.push({ lines: count, y: (lines[i] + lines[to]) / 2, gap: gap() });
    i = count > 2 ? to : i + 1;
  }
  return out;
}

export interface StaffFacts {
  /** The strips one after the other (one may miss) that the longest staff goes over; the same, of one of four lines */
  long: number;
  four: number;
  /** The pieces of staves in all the strips that go on in the one beside */
  pieces: number;
}

function factsOf(page: Gray): StaffFacts {
  const { width: w, height: h } = page;
  const ink = inkOf(page);
  const strips = Math.max(1, Math.round(w / STRIP));
  const facts: StaffFacts = { long: 0, four: 0, pieces: 0 };
  // (the staves that reach each strip, and how long they are by then)
  let before: (Staff & { long: number; at: number })[] = [];
  for (let s = 0; s < strips; s += 1) {
    const now = stavesIn(ink, w, h, Math.round((s * w) / strips), Math.round(((s + 1) * w) / strips)).map((staff) => {
      const same = before.filter((b) => (b.lines === 4) === (staff.lines === 4) && Math.abs(b.y - staff.y) <= staff.gap * 1.2 && Math.abs(b.gap - staff.gap) <= Math.max(0.6, staff.gap * 0.12));
      return { ...staff, long: 1 + Math.max(0, ...same.map((b) => b.long)), at: s };
    });
    for (const { lines, long } of now) {
      if (lines === 4) facts.four = Math.max(facts.four, long);
      else {
        facts.long = Math.max(facts.long, long);
        if (long > 1) facts.pieces += 1;
      }
    }
    before = [...now, ...before.filter((b) => b.at === s - 1)];
  }
  return facts;
}

/** What the rule goes by, the page upright, or on its side when that has more (for the tests and the measures). */
export function staffFacts(page: Gray): StaffFacts {
  const upright = factsOf(page);
  if (isMusic(upright)) return upright;
  const { width, height, data } = page;
  const side: Gray = { width: height, height: width, data: new Uint8Array(data.length) };
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) side.data[x * height + y] = data[y * width + x];
  const turned = factsOf(side);
  return isMusic(turned) ? turned : upright;
}

/** One staff of less than half a page is a drawing on a cover, or an example in a page of words; short ones, one under the
 *  other, are the last notes of a score. Of 1225 pages, the ones with music had from 20 pieces up, or four lines over 20
 *  strips, and the 19 covers and pages of words 5 at most. */
const isMusic = ({ long, pieces, four }: StaffFacts): boolean => (long >= 3 && pieces >= 12) || four >= 12;

export const hasStaves = (page: Gray): boolean => isMusic(staffFacts(page));
