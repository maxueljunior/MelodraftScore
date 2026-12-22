// Item L23x: the line breaks of a score converted from a photo or a PDF, when a system of the original does not fit in our
// page's width (leve/src/fitSystems.ts). The engine is played here by a page that takes so much of music on a line.
import { describe, expect, it } from 'vitest';
import { fitSystems, laidOut, overflows, systemStarts, withPageBreaks } from '../../leve/src/fitSystems';

/** A score of one part whose systems have these measures; a string begins a page without a break, as the converter's. */
const score = (...systems: (number | 'page')[]): string => {
  let measures = '';
  let n = 0;
  let mark = '<!-- imgpage: 0 0 0 0 0 -->';
  for (const system of systems) {
    if (system === 'page') mark = '<!-- imgpage: 1 0 0 0 0 -->';
    else {
      for (let i = 0; i < system; i += 1) {
        const before = mark || (i === 0 ? '<print new-system="yes" />' : '');
        mark = '';
        measures += `<measure number="${(n += 1)}">${before}<note><rest /></note></measure>`;
      }
    }
  }
  return `<score-partwise version="4.0"><defaults /><part-list/><part id="P1">${measures}</part><part id="P2">${measures}</part></score-partwise>`;
};

/** Lays the measures out as the engine does: a new line at a break, or when `room` measures of 1.75 mm are on it. */
function player(room: number) {
  const seen: number[][] = [];
  const lay = async (xml: string) => {
    const space = Number(/<millimeters>([\d.]+)/.exec(xml)?.[1] ?? 7) / 4;
    const most = Math.floor((room * 1.75) / space + 1e-6);
    const starts = new Set([.../<part id="P1">[\s\S]*?<\/part>/.exec(xml)![0].matchAll(/<measure[\s\S]*?<\/measure>/g)].flatMap(([m], i) => (m.includes('new-system') ? [i] : [])));
    const lines: number[] = [];
    let line = 0;
    let on = 0;
    for (let i = 0; i < [...xml.matchAll(/<measure\b/g)].length / 2; i += 1) {
      if (i > 0 && (starts.has(i) || on === most)) (line += 1), (on = 0);
      on += 1;
      lines.push(line);
    }
    seen.push(lines.reduce<number[]>((all, l) => ((all[l] = (all[l] ?? 0) + 1), all), []));
    return [(space / 25.4) * 1200, ...lines];
  };
  return { seen, lay };
}

describe('the systems of a converted score', () => {
  it('knows where the original begins a system or a page', () => {
    expect(systemStarts(score(6, 6))).toEqual([6]);
    expect(systemStarts(score(4, 3, 'page', 5, 2))).toEqual([4, 7, 12]);
    expect(systemStarts(score(5))).toEqual([]);
    expect(overflows([6], [0, 0, 0, 0, 0, 1, 2, 2])).toBe(true);
    expect(overflows([6], [0, 0, 0, 0, 0, 0, 1, 1])).toBe(false);
  });

  it('leaves alone what fits', async () => {
    const page = player(6);
    const xml = score(6, 4, 6);
    expect(await fitSystems(xml, page.lay)).toBe(xml);
    expect(page.seen).toEqual([[6, 4, 6]]);
  });

  it('makes the staff a little smaller for a system that nearly fits', async () => {
    // (the user's "Amazing Grace": systems of 6, room for 5)
    const page = player(5.7);
    const fitted = await fitSystems(score(6, 6), page.lay);
    expect(page.seen).toEqual([[5, 1, 5, 1], [6, 6]]);
    expect(fitted).toContain('<scaling><millimeters>6.580</millimeters><tenths>40</tenths></scaling>');
    expect(systemStarts(fitted)).toEqual([6]);
  });

  it('takes the breaks out when not even the smallest staff is enough', async () => {
    const page = player(4);
    const fitted = await fitSystems(score(7, 7), page.lay);
    expect(fitted).not.toContain('new-system');
    expect(fitted).not.toContain('<scaling>');
    expect(page.seen.at(-1)).toEqual([4, 4, 4, 2]);
    // (and a measure alone in the last line goes to the one before, when a little less is enough for that)
    const lone = player(4.8);
    const flowed = await fitSystems(score(9, 4), lone.lay);
    expect(flowed).not.toContain('new-system');
    expect(lone.seen.at(-1)).toEqual([5, 5, 3]);
  });

  it('begins a line where a page of the original begins', async () => {
    const page = player(6);
    const fitted = await fitSystems(score(5, 'page', 5, 3), page.lay);
    expect(page.seen).toEqual([[5, 5, 3]]);
    expect(fitted.match(/<print new-system="yes"\/><!-- imgpage: 1/g)).toHaveLength(2);
    expect(withPageBreaks(fitted)).toBe(fitted);
    expect(laidOut(fitted, null)).not.toContain('<print');
  });

  it('keeps the score as it came when the engine does not answer', async () => {
    const xml = score(6, 6);
    expect(await fitSystems(xml, async () => null)).toBe(xml);
  });
});
