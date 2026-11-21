// An SVG image as paths in the PDF and the SVG (item L4s of docs/LEVE.md): svgImage.ts reads the file as QSvgHandler
// does, and the exports write its shapes as the desktop's QSvgRenderer paints them.
import { describe, expect, it } from 'vitest';
import type { DrawPage } from '../../leve/src/draw';
import { svgImagesOf, writePdf } from '../../leve/src/pdf';
import { writeSvg } from '../../leve/src/svg';
import { readSvgImage } from '../../leve/src/svgImage';

// tests/fixtures/canvas/svg-image.mscz's first picture, its root as the engine gives it (leveimages.cpp).
const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="150" viewBox="0 0 400 150" preserveAspectRatio="none">
  <rect x="5" y="5" width="390" height="140" fill="#2050c0" stroke="#000000" stroke-width="10"/>
  <circle cx="100" cy="75" r="50" fill="#ff8020"/>
  <path d="M200 20 L380 130 L200 130 Z" fill="#20a040"/>
</svg>`;

const svgOf = (body: string, box = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
const base64 = (text: string) => btoa(text);

/** A page with only the image, at (100, 200) and 400 × 150 of the state's units, in a state that scales by 2. */
function pageWith(svg: string): DrawPage {
  const pen = { style: 0, color: '#000000', width: 1, capStyle: 0, joinStyle: 0 };
  return {
    a_viewport: [0, 0, 2000000, 2000000],
    states: { 1: { pen, brush: { style: 0, color: '#000000' }, font: { family: 'x', pointSize: 10, weight: 50, italic: false }, transform: [2000, 0, 0, 0, 2000, 0, 0, 0, 1000] } },
    item: { datas: [{ state: 1, pixmaps: [{ point: [100000, 200000], pmSize: [400, 150], data: base64(svg) }] }] },
  };
}

describe('readSvgImage', () => {
  it('reads the fixture as the desktop paints it: the fill, then the stroke, as QPainterPath builds them', () => {
    const image = readSvgImage(FIXTURE)!;
    expect(image.box).toEqual([0, 0, 400, 150]);
    expect(image.shapes.map((s) => [s.fill?.color ?? null, s.stroke?.color ?? null, s.evenOdd])).toEqual([
      ['#2050c0', null, true],
      [null, '#000000', true],
      ['#ff8020', null, true],
      ['#20a040', null, false],
    ]);
    // The desktop's SVG: "M5,5 L395,5 L395,145 L5,145 L5,5" and "M200,20 L380,130 L200,130 L200,20".
    expect(image.shapes[0].elements).toEqual([[0, 5, 5], [1, 395, 5], [1, 395, 145], [1, 5, 145], [1, 5, 5]]);
    expect(image.shapes[3].elements).toEqual([[0, 200, 20], [1, 380, 130], [1, 200, 130], [1, 200, 20]]);
    // "M150,75 C150,102.614 127.614,125 100,125 …"
    expect(image.shapes[2].elements[0]).toEqual([0, 150, 75]);
    expect(image.shapes[2].elements[1][2]).toBeCloseTo(102.614, 3);
    expect(image.shapes[2].elements[3]).toEqual([2, 100, 125]);
    expect(image.shapes[1].stroke).toMatchObject({ width: 10, cap: 'butt', join: 'miter', miterLimit: 4, dashes: [] });
  });

  it('leaves to the pixels what it does not draw', () => {
    expect(readSvgImage(svgOf('<defs><linearGradient id="g"/></defs><rect width="1" height="1" fill="url(#g)"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<text>a</text>'))).toBeNull();
    expect(readSvgImage(svgOf('<style>rect{fill:red}</style><rect width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<rect width="1" height="1" clip-path="url(#c)"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<image href="a.png" width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>')).toBeNull();
    expect(readSvgImage('not svg')).toBeNull();
  });

  it('inherits paint and multiplies the opacities, per shape as Qt does', () => {
    const image = readSvgImage(
      svgOf(
        '<g fill="red" opacity="0.5" stroke="blue" stroke-width="2"><g style="opacity:.5; fill-opacity: 0.8">' +
          '<rect width="10" height="10"/><circle cx="5" cy="5" r="2" fill="currentColor" color="lime" stroke="none"/>' +
          '<rect width="1" height="1" display="none"/><rect width="1" height="1" visibility="hidden"/></g></g>',
      ),
    )!;
    expect(image.shapes.map((s) => [s.fill?.color ?? s.stroke!.color, (s.fill ?? s.stroke)!.alpha])).toEqual([
      ['#ff0000', 0.2],
      ['#0000ff', 0.25],
      ['#00ff00', 0.2],
    ]);
  });

  it('reads the path commands, closes and arcs as QSvgHandler does', () => {
    const [shape] = readSvgImage(svgOf('<path d="m10 10 h5 v5 z l5 0 Q20 0 30 10 T50 10 a5 5 0 0010 0"/>'))!.shapes;
    const els = shape.elements;
    // The close is the line back to the start, and the line after it starts a new subpath there.
    expect(els.slice(0, 6)).toEqual([[0, 10, 10], [1, 15, 10], [1, 15, 15], [1, 10, 10], [0, 10, 10], [1, 15, 10]]);
    // The quadratic as a cubic (QPainterPath::quadTo), the smooth one mirrored, the arc in two quarter turns.
    expect(els[6][1]).toBeCloseTo(15 + (2 / 3) * 5, 9);
    expect(els[8]).toEqual([2, 30, 10]);
    expect(els[9][1]).toBeCloseTo(30 + (2 / 3) * 10, 9);
    expect(els[11]).toEqual([2, 50, 10]);
    expect(els.length).toBe(18);
    expect(els[17][1]).toBeCloseTo(60, 9);
    expect(els[17][2]).toBeCloseTo(10, 9);
  });

  it('places what <use> refers to, under the transforms around it', () => {
    const image = readSvgImage(
      svgOf('<defs><rect id="r" width="2" height="1"/></defs><g transform="translate(10 20) scale(2)"><use href="#r" x="3" y="4" fill="#123456"/></g>'),
    )!;
    expect(image.shapes).toHaveLength(1);
    expect(image.shapes[0].matrix).toEqual([2, 0, 0, 2, 16, 28]);
    expect(image.shapes[0].fill!.color).toBe('#123456');
  });
});

describe('the exports', () => {
  it('write the SVG image as paths in the SVG, with the box in the matrix', async () => {
    const page = pageWith(FIXTURE);
    const svgImages = await svgImagesOf(page);
    const svg = writeSvg(page, { text: 'text', classes: true, svgImages });
    expect(svg).not.toContain('<image');
    const paths = svg.split('\n').filter((l) => l.includes('class=""') && l.includes('matrix'));
    expect(paths).toHaveLength(4);
    // 1/360 inch to 1/1200, the state's 2, and the box over 400 × 150 user units: 1/1200 inch per unit times 20/3.
    expect(paths[1]).toBe(
      '<path class="" fill="none" stroke="#000000" stroke-width="10.00" stroke-linejoin="miter" stroke-miterlimit="4"' +
        ' transform="matrix(6.66667,0,0,6.66667,666.667,1333.33)" fill-rule="evenodd" d="M5,5 L395,5 L395,145 L5,145 L5,5"/>',
    );
    // Without the shapes, the file in an <image>, as before.
    expect(writeSvg(page, { text: 'text' })).toContain('<image');
  });

  it('write the SVG image as paths in the PDF, closed where they end at their start', async () => {
    const pdf = new TextDecoder('latin1').decode(
      await writePdf(1, () => pageWith(FIXTURE), () => null, { title: 't', date: new Date(0) }, async (bytes) => bytes),
    );
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toContain('q 1 0 0 1 100 200 cm');
    expect(pdf).toContain('5 5 m 395 5 l 395 145 l 5 145 l 5 5 l h\nS');
    expect(pdf).toContain('0 0 0 RG 10 w 0 J 0 j 4 M [] 0 d');
    expect(pdf).toContain('200 20 m 380 130 l 200 130 l 200 20 l h\nf\nQ');
  });
});
