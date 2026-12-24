// Item L23m: the advice for a photo of a page before it is converted (leve/src/photoCheck.ts). The numbers of each rule
// were measured on real photos (tools/leve/conversao/photo-check-measure.mjs, docs/LEVE-REGISTRO.md, L23m); here, drawn
// pages check that each rule speaks for its case and only for it.
import { describe, expect, it } from 'vitest';
import { grayFromRgba, photoAdvice, photoFacts, type Gray } from '../../leve/src/photoCheck';

interface Drawn {
  width?: number;
  height?: number;
  /** the gray of the table around the page, of the paper and of the ink */
  table?: number;
  paper?: number;
  ink?: number;
  /** where the paper is */
  page?: [number, number, number, number];
  /** the staff lines: from x to x, the space between lines, the first line's y, and how many staffs */
  from?: number;
  to?: number;
  space?: number;
  top?: number;
  staffs?: number;
}

/** A photo of a page: a table, the paper, staffs of five lines with a few note heads. */
function drawn(o: Drawn = {}): Gray {
  const { width = 600, height = 800, table = 90, paper = 215, ink = 35, space = 10, staffs = 8 } = o;
  const [px0, py0, px1, py1] = o.page ?? [30, 30, width - 30, height - 30];
  const from = o.from ?? px0 + 40;
  const to = o.to ?? px1 - 40;
  const top = o.top ?? py0 + 60;
  const data = new Uint8Array(width * height).fill(table);
  for (let y = py0; y < py1; y++) data.fill(paper, y * width + px0, y * width + px1);
  for (let s = 0; s < staffs; s++) {
    const y0 = top + s * space * 8;
    for (let l = 0; l < 5; l++) {
      const y = y0 + l * space;
      if (y >= 0 && y < height) data.fill(ink, y * width + Math.max(0, from), y * width + Math.min(width, to));
    }
    for (let x = from + 30; x < to - 10; x += 47) {
      const cy = y0 + ((x / 47) % 5) * space;
      for (let dy = -space / 2 + 1; dy < space / 2; dy++) {
        for (let dx = -space / 2 - 1; dx <= space / 2 + 1; dx++) {
          const y = Math.round(cy + dy);
          if (y >= 0 && y < height && x + dx >= 0 && x + dx < width) data[y * width + x + dx] = ink;
        }
      }
    }
  }
  return { width, height, data };
}

describe('the advice for a photo of a page (item L23m)', () => {
  it('says nothing for a good photo', () => {
    const photo = drawn();
    expect(photoAdvice(photo)).toEqual([]);
    const facts = photoFacts(photo);
    expect(facts.paper).toBe(215);
    expect(facts.edgeRows).toBe(0);
    expect(facts.edgeTopBottom).toBe(false);
  });

  it('says a dark photo is dark, and only that', () => {
    expect(photoAdvice(drawn({ table: 30, paper: 80, ink: 12 }))).toEqual(['dark']);
    // (a dark table around a bright page is not a dark photo)
    expect(photoAdvice(drawn({ table: 20 }))).toEqual([]);
  });

  it('says the music is cut when its staffs run into an edge of the photo', () => {
    // the page and its staffs go past the right edge
    expect(photoAdvice(drawn({ page: [30, 30, 600, 770], to: 600 }))).toEqual(['cut']);
    // the left edge
    expect(photoAdvice(drawn({ page: [0, 30, 570, 770], from: 0 }))).toEqual(['cut']);
    // a staff cut by the bottom edge: its lines right at it
    expect(photoAdvice(drawn({ page: [30, 30, 570, 800], space: 6, top: 446 }))).toEqual(['cut']);
    // the page fills the photo, but the music has its margins: nothing to say
    expect(photoAdvice(drawn({ page: [0, 0, 600, 800] }))).toEqual([]);
  });

  it('reads the gray of a canvas', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 128, 255, 255]);
    expect([...grayFromRgba(2, 2, rgba).data]).toEqual([255, 0, 76, 103]);
  });
});
