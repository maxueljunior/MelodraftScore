// Item L26b: where the notes of a phrase are in the score's drawing, for their flight from the band and their fresh ink. Each head is taken
// from the selection's drawing (the note alone) as it is written; the notes after it still push it along its measure, so its
// place is looked up again among the heads of its line when the whole phrase is in.
import type { DrawItem, DrawPage } from '../draw';
import type { DrawnPage } from '../protocol';
import type { ScoreView } from '../scoreView';

/** A head as it was written: its page, its place there and its drawing. */
export interface Spot {
  index: number;
  x: number;
  y: number;
  /** A staff space, in the page's units. */
  space: number;
  drawn: DrawnPage;
}

/** Where a head is on the screen now. */
export interface Landing {
  x: number;
  y: number;
  /** A staff space there, in pixels. */
  space: number;
  /** The head there in fresh ink, which dries. */
  ink(): void;
}

export interface ScorePages {
  view: ScoreView;
  /** The page and the height of the note input's cursor. */
  cursor(): { index: number; height: number } | null;
  /** What is selected on a page, drawn by itself, with its fonts ready. */
  selected(index: number): Promise<DrawnPage | null>;
  /** The part of a page in a rectangle of it. */
  part(index: number, region: [number, number, number, number]): Promise<DrawnPage>;
}

/** The noteheads of the music fonts (SMuFL): whole, half and black. */
const HEADS = /^[\uE0A2-\uE0A4]$/;

/** The head just written, which is selected. */
export async function spotNow(pages: ScorePages): Promise<Spot | null> {
  const cursor = pages.cursor();
  const drawn = cursor && (await pages.selected(cursor.index));
  const [head] = drawn ? headsOf(drawn.page) : [];
  // (the cursor is a space and a half taller than the staff)
  return cursor && drawn && head ? { index: cursor.index, ...head, space: cursor.height / 5.5, drawn } : null;
}

/** Where the heads of a phrase are now, null for one out of sight or not found (on another line now). */
export async function placesOf(spots: (Spot | null)[], pages: ScorePages): Promise<(Landing | null)[]> {
  const last = spots.findLast((spot) => !!spot);
  if (!last) return spots.map(() => null);
  const { index, space } = last;
  const { page } = await pages.part(index, [0, last.y - 14 * space, last.drawn.page.a_viewport[2] / 1000, 28 * space]);
  const heads = headsOf(page);
  const places: (Landing | null)[] = spots.map(() => null);
  // From the last, which nothing pushed: each is the nearest before the one after it, on its own line or space
  let after: { was: number; is: number } | null = null;
  for (let i = spots.length - 1; i >= 0; i -= 1) {
    const spot = spots[i];
    if (!spot || spot.index !== index) continue;
    let x = spot.x;
    if (after) {
      const { was, is } = after;
      const chord = Math.abs(was - spot.x) < 1.4 * space;
      const found = heads.filter((head) => Math.abs(head.y - spot.y) < 0.2 * space && (chord ? Math.abs(head.x - is) < 1.4 * space : head.x < is - 0.8 * space));
      if (!found.length) continue;
      x = Math.max(...found.map((head) => head.x));
    }
    after = { was: spot.x, is: x };
    places[i] = landingAt(spot, x, pages.view);
  }
  return places;
}

function landingAt(spot: Spot, x: number, view: ScoreView): Landing | null {
  const { index, y, space, drawn } = spot;
  const at = view.clientPoint(index, x, y);
  const box = view.scrollBox.getBoundingClientRect();
  if (!at || at.x < box.left || at.x > box.right || at.y < box.top || at.y > box.bottom) return null;
  return {
    ...at,
    space: space / view.pixelUnits,
    ink: () => {
      const fresh = getComputedStyle(document.documentElement).getPropertyValue('--sticker').trim();
      const page = structuredClone(drawn.page);
      for (const state of Object.values(page.states)) {
        if (state.pen) state.pen.color = fresh;
        if (state.brush) state.brush.color = fresh;
        if (state.transform) state.transform[6] += (x - spot.x) * 1000;
      }
      view.inkFresh({ ...drawn, page, index, rect: [x - space, y - 2 * space, 4 * space, 4 * space] });
    },
  };
}

function headsOf(page: DrawPage): { x: number; y: number }[] {
  const heads: { x: number; y: number }[] = [];
  const look = (item: DrawItem): void => {
    for (const { state, texts } of item.datas ?? []) {
      const by = page.states[state]?.transform;
      if (!by) continue;
      for (const { text, point = [0, 0] } of texts ?? []) {
        if (HEADS.test(text)) heads.push({ x: (by[6] + by[0] * point[0]) / 1000, y: (by[7] + by[4] * point[1]) / 1000 });
      }
    }
    item.children?.forEach(look);
  };
  look(page.item);
  return heads;
}
