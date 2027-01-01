// The original next to the score (item L23n of docs/LEVE.md): where each measure is in the photo or the PDF, read from
// what the converter wrote in the MusicXML, and which measure is which after the score is edited. The pane itself is
// tested in the browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import { relink } from '../../leve/src/followed';
import { placeAt, readPlaces, shapesOf } from '../../leve/src/originalPlaces';
import { ORIGINAL_TEXTS } from '../../leve/src/originalTexts';

type At = [x: number, y: number];
const note = (at?: At, staff = 1) => `<note><pitch/><staff>${staff}</staff>${at ? `<!-- imgpos: ${at[0]}, ${at[1]} -->` : ''}</note>`;
const measure = (inside: string, start = '') => `<measure number="1">${start}${inside}</measure>`;
const part = (id: string, ...measures: string[]) => `<part id="${id}">${measures.join('')}</part>`;
const score = (...parts: string[]) => `<score-partwise><part-list><score-part id="P1"/></part-list>${parts.join('')}</score-partwise>`;
const SYSTEM = '<print new-system="yes"/>';

describe('the places of the measures', () => {
  const xml = score(
    part('P1', measure(note([100, 100]) + note([180, 110])), measure(note([260, 105]) + note([340, 95])), measure(note([110, 500]) + note([300, 510]), SYSTEM)),
    part(
      'P2',
      measure(`<attributes><staves>2</staves></attributes>${note([100, 200])}${note([110, 300], 2)}`),
      measure(note([260, 200]) + note([260, 300], 2)),
      measure(note([110, 600]) + note([300, 700], 2), SYSTEM),
    ),
  );

  it('are its systems, the columns just before the notes that begin each measure and the staves of every part', () => {
    const places = readPlaces(xml, true)!;
    expect(places.measures).toBe(3);
    expect(places.staves).toBe(3);
    expect(places.systems.map((s) => s.columns.map((c) => c.measure))).toEqual([[0, 1], [2]]);
    expect(places.systems[0].columns[0].right).toBe(249);
    expect(places.systems[0].columns[1].left).toBe(249);
    expect(placeAt(places, 0, 150, 105)).toEqual({ measure: 0, staff: 0 });
    expect(placeAt(places, 0, 250, 300)).toEqual({ measure: 1, staff: 2 });
    expect(placeAt(places, 0, 200, 600)).toEqual({ measure: 2, staff: 1 });
    expect(placeAt(places, 0, 200, 1200)).toBeNull();
    expect(placeAt(places, 1, 150, 105)).toBeNull();
  });

  it('give one shape for the staves that follow each other', () => {
    const places = readPlaces(xml, true)!;
    expect(shapesOf(places, 0, new Set([0]))!.quads).toHaveLength(1);
    expect(shapesOf(places, 0, new Set([0, 2]))!.quads).toHaveLength(2);
    expect(shapesOf(places, 0, new Set([1, 2]))!.quads).toHaveLength(1);
    expect(shapesOf(places, 0)!.quads).toHaveLength(1);
    expect(shapesOf(places, 9)).toBeNull();
  });

  it('follow the tilt of a photo', () => {
    const tilted = [0, 1, 2, 3].map((m) => measure([0, 50, 100].map((x) => note([100 + m * 200 + x, 100 + (100 + m * 200 + x) * 0.05])).join('')));
    const { slope } = readPlaces(score(part('P1', ...tilted)), true)!.systems[0];
    expect(slope).toBeCloseTo(0.05, 2);
  });

  it('do not follow the position of one note that is wrong', () => {
    // (the third measure's third note is where the first measure is)
    const row = [0, 1, 2].map((m) => measure([0, 40, 80].map((x) => note([m === 2 && x === 80 ? 105 : 100 + m * 200 + x, 100])).join('')));
    const { columns } = readPlaces(score(part('P1', ...row)), true)!.systems[0];
    expect(columns.map((c) => Math.round(c.left))).toEqual([columns[0].left, 296, 496].map(Math.round));
  });

  it('share the space between two measures with one that has no position', () => {
    const places = readPlaces(score(part('P1', measure(note([100, 100])), measure(note()), measure(note([500, 100])))), true)!;
    expect(places.systems[0].columns.map((c) => [c.left, c.right]).slice(1)).toEqual([[200, 400], [400, expect.any(Number)]]);
  });

  it('are one place for all the measures of a rest of many, unless another part plays there (item L44b)', () => {
    const rest = (n: number) => [measure(`<attributes><measure-style><multiple-rest>${n}</multiple-rest></measure-style></attributes>${note()}`), ...Array.from({ length: n - 1 }, () => measure(note()))];
    const places = readPlaces(score(part('P1', measure(note([100, 100])), ...rest(20), measure(note([500, 100])), ...rest(3))), true)!;
    expect(places.measures).toBe(25);
    const { columns } = places.systems[0];
    expect(columns.map((c) => c.measure)).toEqual([...Array(25).keys()]);
    expect(new Set(columns.slice(1, 21).map((c) => `${c.left} ${c.right}`))).toEqual(new Set(['200 400']));
    expect(columns[24]).toEqual({ ...columns[22], measure: 24 });
    expect(placeAt(places, 0, 300, 100)).toEqual({ measure: 1, staff: 0 });
    expect(shapesOf(places, 21)!.quads[0][0][0]).toBe(400);
    const other = part('P2', ...Array.from({ length: 25 }, (_, i) => measure(note([100 + 20 * i, 200]))));
    const both = readPlaces(score(part('P1', measure(note([100, 100])), ...rest(20), measure(note([500, 100])), ...rest(3)), other), true)!;
    expect(new Set(both.systems[0].columns.map((c) => c.left)).size).toBe(25);
  });

  it('count from the corner of each page’s crop, where the converter says the pages begin', () => {
    const page = (n: number, x: number, y: number) => `<!-- imgpage: ${n} ${x} ${y} 2480 3509 -->`;
    const places = readPlaces(score(part('P1', measure(note([100, 100]), page(0, 10, 20)), measure(note([100, 100]), page(2, 30, 40)))), false)!;
    expect(places.pages.get(2)).toEqual({ width: 2480, height: 3509 });
    expect(places.systems.map((s) => s.page)).toEqual([0, 2]);
    expect(placeAt(places, 2, 130, 140)).toEqual({ measure: 1, staff: 0 });
  });

  it('are each in its half of a sheet with two pages (item L60)', () => {
    const half = (x: number) => `<!-- imgpage: 3 ${x} 0 4000 2000 -->`;
    const places = readPlaces(score(part('P1', measure(note([500, 300]), half(0)), measure(note([500, 300]), half(2000)))), false)!;
    expect(places.pages).toEqual(new Map([[3, { width: 4000, height: 2000 }]]));
    expect([placeAt(places, 3, 500, 300)?.measure, placeAt(places, 3, 2500, 300)?.measure]).toEqual([0, 1]);
    expect(shapesOf(places, 1)!.quads[0].every(([x]) => x > 2000)).toBe(true);
  });

  it('are of the page as it was turned to be read (item L23o3)', () => {
    const places = readPlaces(score(part('P1', measure(note([100, 100]), '<!-- imgpage: 0 0 0 0 0 --><!-- imgturn: 2 -->'), measure(note([100, 100]), '<!-- imgpage: 1 0 0 0 0 -->'))), false)!;
    expect(places.pages.get(0)).toEqual({ width: 0, height: 0, turn: 2 });
    expect(places.pages.get(1)?.turn).toBeUndefined();
  });

  describe('where the converter saw the barlines (item L23n2)', () => {
    const bar = (x: number, y = 100) => `<!-- imgbar: ${x}, ${y} -->`;
    const four = (bars: (number | null)[]) => bars.map((x, m) => measure([0, 50, 100].map((at) => note([100 + m * 200 + at, 100])).join('') + (x === null ? '' : bar(x))));
    const rights = (...parts: string[]) => readPlaces(score(...parts), true)!.systems[0].columns.map((c) => Math.round(c.right));
    const plain = rights(part('P1', ...four([null, null, null, null])));

    it('are between them', () => {
      expect(rights(part('P1', ...four([270, 470, 670, 870])))).toEqual([270, 470, 670, 870]);
    });
    it('keep their places when one of the barlines was not seen', () => {
      expect(rights(part('P1', ...four([270, null, 670, 870])))).toEqual([270, plain[1], 670, 870]);
      // (and never cross the next one: an edge that would is half way)
      expect(rights(part('P1', ...four([450, null, 480, 870])))).toEqual([450, 465, 480, 870]);
    });
    it('end a rest just before the notes after it, when its barline was not seen', () => {
      const [, right] = rights(part('P1', measure(note([100, 100]) + note([180, 100]) + bar(200)), measure(note()), measure(note([500, 100]) + note([580, 100]) + bar(600))));
      expect(right).toBeGreaterThan(480);
      expect(right).toBeLessThan(500);
    });
    it('leave out one that is out of its order', () => {
      expect(rights(part('P1', ...four([270, 890, 670, 870])))).toEqual([270, plain[1], 670, 870]);
    });
    it('follow the staffs that agree', () => {
      expect(rights(part('P1', ...four([270, 470, 670, 870])), part('P2', ...four([272, 470, 670, 870])), part('P3', ...four([272, 620, 670, 870])))).toEqual([272, 470, 670, 870]);
    });
    it('take one of the staffs’ places, never one between two barlines, when half of them missed one', () => {
      expect(rights(part('P1', ...four([270, 470, 670, 870])), part('P2', ...four([470, 470, 670, 870])))[0]).toBe(270);
    });
    it('lean as the page does', () => {
      // (two staffs 400 apart on a page turned: 0.2 down for each to the right, and the barlines as much to the left)
      const row = (y: number) => [0, 1, 2].map((m) => measure([0, 50, 100].map((at) => note([100 + m * 200 + at, y + 0.2 * (100 + m * 200 + at)])).join('') + bar(270 + m * 200 - 0.2 * (y - 100), y)));
      const places = readPlaces(score(part('P1', ...row(100)), part('P2', ...row(500))), true)!;
      expect(places.systems[0].slope).toBeCloseTo(0.2, 2);
      const upper = shapesOf(places, 1, new Set([0]))!.quads[0];
      const lower = shapesOf(places, 1, new Set([1]))!.quads[0];
      expect(upper[0][0] - lower[3][0]).toBeGreaterThan(75);
      expect(placeAt(places, 0, 255, 153)?.measure).toBe(0);
      expect(placeAt(places, 0, 215, 543)).toEqual({ measure: 1, staff: 1 });
    });
    it('count from the corner of the page’s crop, and end a rest of many measures at its barline', () => {
      const rest = [measure(`<attributes><measure-style><multiple-rest>3</multiple-rest></measure-style></attributes>${note()}`), measure(note()), measure(note() + bar(380))];
      const places = readPlaces(score(part('P1', measure(note([100, 100]) + bar(190), '<!-- imgpage: 0 10 20 2480 3509 -->'), ...rest, measure(note([500, 100]) + bar(600)))), false)!;
      expect(places.systems[0].columns.map((c) => c.right)).toEqual([200, 390, 390, 390, 610]);
    });
  });

  it('are none when the converter wrote no position, or several pages without saying where they begin', () => {
    expect(readPlaces(score(part('P1', measure(note()))), true)).toBeNull();
    expect(readPlaces(xml, false)).toBeNull();
  });
});

describe('the measures of an edited score', () => {
  const links = [0, 1, 2, 3, 4];
  const full = ['11', '11', '11', '11', '11'];

  it('stay as they are while none comes or goes', () => {
    expect(relink(links, full, ['11', '01', '11', '11', '11'], 1)).toBe(links);
  });
  it('are found again where the empty ones came', () => {
    expect(relink(links, full, ['11', '11', '00', '11', '11', '11'], 4)).toEqual([0, 1, null, 2, 3, 4]);
    expect(relink(links, full, [...full, '00', '00'], 0)).toEqual([0, 1, 2, 3, 4, null, null]);
  });
  it('are found again where some went: by the selection when they are all alike', () => {
    expect(relink(links, full, full.slice(1), 2)).toEqual([0, 1, 3, 4]);
    expect(relink(links, ['11', '10', '01', '11', '00'], ['11', '01', '11', '00'], 4)).toEqual([0, 2, 3, 4]);
  });
});

describe('the texts of the pane', () => {
  it('are in the seven languages, with the same marks and without the name MuseScore', () => {
    expect(Object.keys(ORIGINAL_TEXTS).sort()).toEqual(['de', 'en', 'es', 'fr', 'ja', 'pt', 'zh']);
    for (const texts of Object.values(ORIGINAL_TEXTS)) {
      for (const [key, text] of Object.entries(texts)) {
        expect(text.trim()).not.toBe('');
        expect(text).not.toMatch(/MuseScore/i);
        // (the name of the file and which of its pages these are, item L43)
        expect((text.match(/%\d/g) ?? []).sort(), key).toEqual({ empty: ['%1'], page: ['%1'], somePages: ['%1', '%2'] }[key] ?? []);
      }
    }
  });
});
